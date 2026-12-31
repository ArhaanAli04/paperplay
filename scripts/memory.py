"""Reads a large PDF, draws six pictures and stops greedy code, as the server will, and says how much memory that took.

container.sh runs it inside the server's container, with Render's limits. It fails at 400 of the 512 MB.
"""

import asyncio
import json
import resource
import sys
import time
from pathlib import Path

import pymupdf

# The whole server is loaded too, because it's there while all of this happens
from paperplay_agents import main as server
from paperplay_agents.formats import read_plan, read_record
from paperplay_agents.pictures import Wanted, pictures
from paperplay_agents.sandbox import Case, run

LIMIT = 400


def used() -> dict[str, int]:
    """In MB. Python's and Node's largest moments never came together, so their sum is more than was ever used."""
    python = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024
    node = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss // 1024
    return {"python": python, "node": node, "at most": python + node}


def read(path: Path) -> tuple[int, int]:
    """All text of a PDF, one page after the other. Nothing of a page is kept."""
    with pymupdf.open(path) as pdf:  # type: ignore[no-untyped-call]
        lengths = [len(str(page.get_text())) for page in pdf]
    return len(lengths), sum(lengths)


def main(pdf: Path, concept: Path) -> int:
    def said(what: str, **more: object) -> None:
        print(json.dumps({"after": what, "seconds": round(time.monotonic() - started, 1), **more, "memory": used()}))

    started = time.monotonic()
    said(server.app.title)
    pages, letters = read(pdf)
    said("the PDF", megabytes=round(pdf.stat().st_size / 1024 / 1024, 1), pages=pages, letters=letters)
    records = [read_record((concept / f"{name}.record.json").read_text("utf-8")) for name in ("vicsek", "reynolds")]
    last = max(len(record["steps"]) for record in records)
    made = asyncio.run(
        pictures(
            read_plan((concept / "plan.json").read_text("utf-8")),
            [{"name": record["approach"], "record": record} for record in records],
            [Wanted(step, size) for size in ("phone", "laptop") for step in (1, last // 2, last)],
        )
    )
    said("the pictures", kilobytes=[len(one) // 1024 for one in made])
    greedy = "function method() { const all = []; while (true) all.push('x'.repeat(1e6) + all.length); }"
    for times in (1, 2, 4, 8):
        stopped = asyncio.run(run("greedy", greedy, [Case({}, {})] * times))
        said(f"code that wants all memory, {times} times", stopped=[one.why for one in stopped])
    most = used()["at most"]
    print(f"at most {most} MB of 512, and the limit for this test is {LIMIT}")
    return int(most >= LIMIT or letters == 0 or len(made) != 6 or {one.why for one in stopped} != {"memory"})


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
