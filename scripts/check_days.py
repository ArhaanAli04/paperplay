#!/usr/bin/env python3
"""Checks that every day from 1 to 46 has a section in TIMELINE.md and a row in docs/progress.md.

Days that were split later, such as 12a or 12b, are allowed. Exit 0: fine. Exit 1: something is missing.
"""

import re
import sys
from pathlib import Path

DAYS = range(1, 47)
STATUSES = {"Not started", "In progress", "Waiting for you", "Waiting for requests", "Done"}


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    timeline = (root / "TIMELINE.md").read_text(encoding="utf-8")
    progress = (root / "docs" / "progress.md").read_text(encoding="utf-8")

    sections = re.findall(r"^### Day (\d+)([a-z]?) — ", timeline, re.MULTILINE)
    rows = re.findall(r"^\| (\d+)([a-z]?)(?: [^|]*)?\| ([^|]+?) \|", progress, re.MULTILINE)
    problems: list[str] = []

    for name, found in (("TIMELINE.md", sections), ("docs/progress.md", [r[:2] for r in rows])):
        have = {int(number) for number, _ in found}
        problems += [f"{name}: Day {day} is missing" for day in DAYS if day not in have]
        problems += [f"{name}: Day {n}{s} is there twice" for n, s in sorted(set(found)) if found.count((n, s)) > 1]
        problems += [f"{name}: Day {day} doesn't exist" for day in sorted(have) if day not in DAYS]
    problems += [
        f"docs/progress.md: Day {n}{s} has the status '{status}'" for n, s, status in rows if status not in STATUSES
    ]

    for problem in problems:
        print(problem)
    if not problems:
        print(f"all {len(DAYS)} days are in the timeline and in the progress table")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
