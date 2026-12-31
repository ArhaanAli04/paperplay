"""The server's pictures that the browser's are compared with, in tests/screens/server.spec.ts.

After a change that is meant:  uv run python -m tests.server_pictures  and then look at them.
"""

import asyncio
import json
from pathlib import Path
from typing import Any

from paperplay_agents.nodes import ROOT
from paperplay_agents.pictures import Wanted, pictures

FOLDER = ROOT / "tests" / "server"
# As sharp as the two devices of the browser tests
SCALE = {"phone": 3, "laptop": 1}
CASES = [
    (concept, one)
    for concept, step in (("route", 5), ("route", 10), ("next-word", 3), ("birds", 20))
    for one in (Wanted(step, "phone", "light"), Wanted(step, "laptop", "dark"))
]


def name(concept: str, one: Wanted) -> str:
    return f"{concept}-{one.step}-{one.size}-{one.theme}.png"


def known(concept: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    folder = ROOT / "tests" / "known-concepts" / concept

    def read(file: str) -> dict[str, Any]:
        found: dict[str, Any] = json.loads((folder / file).read_text("utf-8"))
        return found

    shown = [
        {"name": one["name"], "record": read(f"{one['id']}.record.json")} for one in read("about.json")["approaches"]
    ]
    return read("plan.json"), shown


async def draw(concept: str, one: Wanted) -> bytes:
    plan, shown = known(concept)
    return (await pictures(plan, shown, [one], SCALE[one.size]))[0]


def main(folder: Path = FOLDER) -> None:
    folder.mkdir(exist_ok=True)
    for concept, one in CASES:
        (folder / name(concept, one)).write_bytes(asyncio.run(draw(concept, one)))


if __name__ == "__main__":
    main()
