"""Writes down every AI request: the job, the model, its size, what it cost, how long it took, and how it went.

No question, no answer and no key is ever in it. The server writes to the database, and live tests to a file.
"""

import json
import re
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol
from uuid import uuid4

# Keys of both providers, and the numbers of accounts that they put into error messages
SECRET = re.compile(r"\bsk-[A-Za-z]+-[\w-]{6,}|\b(user|org|key|req)_[A-Za-z0-9]{8,}")
MOST_TROUBLE = 300


@dataclass(frozen=True)
class Entry:
    at: str
    run: str
    job: str
    model: str
    result: str
    seconds: float
    tokens_in: int = 0
    tokens_out: int = 0
    rupees: float = 0
    trouble: str = ""
    # Made here and not by the database, so that a line that is sent twice is still one line
    id: str = field(default_factory=lambda: str(uuid4()))


class Log(Protocol):
    async def add(self, entry: Entry) -> None: ...

    async def rupees_in(self, month: str) -> float:
        """What was spent in a month such as "2027-01"."""
        ...


class FileLog:
    """One line for each request. A line that can't be read stops everything, because it may be money that was spent."""

    def __init__(self, path: Path) -> None:
        self.path = path

    async def add(self, entry: Entry) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as file:
            file.write(json.dumps(asdict(entry), ensure_ascii=False) + "\n")

    async def rupees_in(self, month: str) -> float:
        if not self.path.exists():
            return 0
        entries = [json.loads(line) for line in self.path.read_text("utf-8").splitlines() if line]
        return float(sum(entry["rupees"] for entry in entries if entry["at"].startswith(month)))


def clean(text: str, *keys: str) -> str:
    """Without keys and account numbers, on one line, and not endless."""
    for key in keys:
        if key:
            text = text.replace(key, "[key]")
    return " ".join(SECRET.sub("[hidden]", text).split())[:MOST_TROUBLE]


def written(at: float) -> str:
    return datetime.fromtimestamp(at, UTC).isoformat(timespec="seconds")
