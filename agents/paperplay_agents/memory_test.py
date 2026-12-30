"""Reads a large PDF, draws six pictures, and says how much memory and time that took.

Only for the memory test of Day 13. It answers once, to whoever knows the one-time code. The server knows only the
code's SHA-256 in MEMORY_TEST_HASH, so it can stand in the open. Without it, this address doesn't exist.
Remove this file, its line in main.py and the known concept in the Dockerfile once Render has been measured.
"""

import asyncio
import hashlib
import hmac
import os
import resource
import tempfile
import time
from pathlib import Path
from typing import Annotated, Any

import pymupdf
from fastapi import APIRouter, Header, HTTPException, Request

from .formats import read_plan, read_record
from .pictures import ROOT, Wanted, pictures

MOST_BYTES = 25 * 1024 * 1024
MB = 1024 * 1024
CONCEPT = ROOT / "tests" / "known-concepts" / "birds"

router = APIRouter()
used: set[str] = set()


@router.post("/memory-test")
async def memory_test(request: Request, code: Annotated[str, Header()] = "") -> dict[str, Any]:
    wanted = os.environ.get("MEMORY_TEST_HASH", "")
    given = hashlib.sha256(code.encode()).hexdigest()
    if not wanted or given in used or not hmac.compare_digest(given, wanted):
        raise HTTPException(404)
    used.add(given)

    before = memory()
    started = time.monotonic()
    with tempfile.NamedTemporaryFile(suffix=".pdf") as pdf:
        size = 0
        async for piece in request.stream():
            size += len(piece)
            if size > MOST_BYTES:
                raise HTTPException(413)
            pdf.write(piece)
        pdf.flush()
        received = time.monotonic()
        pages, letters = await asyncio.to_thread(read, Path(pdf.name))
    after_pdf = memory()
    read_it = time.monotonic()

    records = [read_record((CONCEPT / f"{name}.record.json").read_text("utf-8")) for name in ("vicsek", "reynolds")]
    last = max(len(record["steps"]) for record in records)
    made = await pictures(
        read_plan((CONCEPT / "plan.json").read_text("utf-8")),
        [{"name": record["approach"], "record": record} for record in records],
        [Wanted(step, size_name) for size_name in ("phone", "laptop") for step in (1, last // 2, last)],
    )
    return {
        "pdf": {"megabytes": round(size / MB, 1), "pages": pages, "letters": letters},
        "pictures": [len(picture) for picture in made],
        "seconds": {
            "receive": round(received - started, 1),
            "read": round(read_it - received, 1),
            "draw": round(time.monotonic() - read_it, 1),
        },
        "memory": {"before": before, "after the PDF": after_pdf, "at the end": memory()},
    }


def read(path: Path) -> tuple[int, int]:
    """All text of a PDF, one page after the other. Nothing of a page is kept."""
    with pymupdf.open(path) as pdf:  # type: ignore[no-untyped-call]
        pages, letters = 0, 0
        for page in pdf:
            pages += 1
            letters += len(str(page.get_text()))
        pymupdf.TOOLS.store_shrink(100)  # type: ignore[no-untyped-call]
    return pages, letters


def memory() -> dict[str, float | None]:
    """In MB. Python's and Node's largest moments never came together, so their sum is more than was ever used."""
    python = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    node = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024
    return {"python": round(python), "node": round(node), "at most": round(python + node), "container": _container()}


def _container() -> float | None:
    """The largest moment as the container's own limit counts it, with files that Linux keeps in memory for speed."""
    for name in ("memory.peak", "memory/memory.max_usage_in_bytes"):
        try:
            return round(int(Path("/sys/fs/cgroup", name).read_text()) / MB)
        except (OSError, ValueError):
            continue
    return None
