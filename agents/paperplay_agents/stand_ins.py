"""Simple stand-ins for the six agents, until each real one is built. Day 36 takes the last one out of the live run.

They know one concept, the shortest route, and hand on what is in tests/known-concepts/route: real papers and code that
passed every test. They ask no model. Whatever number they show is counted, and they don't claim to have done more.
"""

import asyncio
import json
from functools import cache
from pathlib import Path
from typing import Any

from paperplay_agents.engine import Decision, Stop
from paperplay_agents.nodes import ROOT
from paperplay_agents.runs import Approach, Desk, Paper

KNOWN = ROOT / "tests" / "known-concepts" / "route"
CONCEPT = "Shortest route"
LINES = {"dijkstra": "Always checks the nearest place next.", "a-star": "Checks places toward the goal first."}
# Seconds that each one takes, so that there's time to see it
PACE = 4.0


class StandIns:
    def __init__(self, pace: float = PACE) -> None:
        self.pace = pace

    async def find(self, desk: Desk) -> None:
        if desk.concept.casefold() != CONCEPT.casefold():
            raise Stop(f"The agents are still stand-ins, and they only know “{CONCEPT}”.")
        papers = [_paper(approach["paper"]) for approach in _about()]
        await desk.papers(papers)
        await self._says(desk, len(papers), "papers", "Brings two papers that were ready.")

    async def decide(self, desk: Desk) -> Decision:
        approaches = [Approach(one["id"], one["name"], LINES[one["id"]], i) for i, one in enumerate(_about())]
        await desk.approaches("compare", approaches)
        await self._says(desk, len(approaches), "approaches", "Takes both. They can run on the same map.")
        return Decision("compare", [approach.slug for approach in approaches])

    async def ask_you(self, desk: Desk, approaches: list[str]) -> list[str]:
        await self._says(desk, len(approaches), "approaches", "Later, you choose here. For now, it goes on by itself.")
        return approaches

    async def build(self, desk: Desk, approach: str) -> None:
        await desk.attempt(approach, 1, _read(f"{approach}.js"))
        await desk.says_lines("Brings code that was ready.")
        await asyncio.sleep(self.pace)

    async def check(self, desk: Desk, approaches: list[str]) -> None:
        steps = sum(len(json.loads(_read(f"{approach}.record.json"))["steps"]) for approach in approaches)
        await self._says(desk, steps, "recorded steps", "Reads the steps that were ready.")

    async def draw(self, desk: Desk, approaches: list[str]) -> None:
        await desk.attempt(None, 1, _read("plan.json"))
        town = json.loads(_read(f"{approaches[0]}.record.json"))["example"]
        parts = len(town["places"]) + len(town["roads"])
        await self._says(desk, parts, "places and roads", "Brings a drawing that was ready.")

    async def review(self, desk: Desk, approaches: list[str]) -> str:
        await self._says(desk, len(approaches), "approaches", "Lets them through for now.")
        return "route"

    async def _says(self, desk: Desk, number: int, unit: str, sentence: str) -> None:
        await desk.says(number, unit, sentence)
        await asyncio.sleep(self.pace)


@cache
def _read(name: str) -> str:
    return Path(KNOWN, name).read_text("utf-8")


def _about() -> list[dict[str, Any]]:
    approaches: list[dict[str, Any]] = json.loads(_read("about.json"))["approaches"]
    return approaches


def _paper(paper: dict[str, Any]) -> Paper:
    return Paper(
        paper["title"], paper["authors"].replace(" and ", ", ").split(", "), paper["year"], paper["link"], "known"
    )
