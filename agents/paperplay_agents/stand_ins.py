"""Simple stand-ins for the six agents, until each real one is built. Day 36 takes the last one out of the live run.

They know one concept, the shortest route, and hand on what is in tests/known-concepts/route: real papers and code that
passed every test. They ask no model. Whatever number they show is counted, and they don't claim to have done more.

Two things are real already. The Checker's stand-in runs real tests in the sandbox, which a person wrote. And so that
there is something to find, the first version of A* has a small mistake in it, and the screen says that it's on purpose.
"""

import asyncio
import json
import time
from dataclasses import asdict
from functools import cache
from pathlib import Path
from typing import Any, NamedTuple

from paperplay_agents import pictures
from paperplay_agents.checks import Amount, Verdict, Watch, check, shown
from paperplay_agents.database import Row
from paperplay_agents.engine import Decision, Stop
from paperplay_agents.formats import read_sheet
from paperplay_agents.nodes import ROOT
from paperplay_agents.runs import Approach, Desk, Fault, Paper
from paperplay_agents.sandbox import SandboxBroken
from paperplay_agents.task import Task
from paperplay_agents.visuals import put_together

KNOWN = ROOT / "tests" / "known-concepts" / "route"
CONCEPT = "Shortest route"
LINES = {"dijkstra": "Always checks the nearest place next.", "a-star": "Checks places toward the goal first."}
# Seconds that each one takes, so that there's time to see it
PACE = 4.0
# The sandbox needs some seconds to start on the small server, and nobody should wait for long
SHORT = Amount(most=200, least=40, seconds=15, longest=60, fewest=5)
# Whose first version has the mistake: it keeps its first guess for a place, also when a shorter way turns up
WRONG_AT_FIRST = "a-star"
RIGHT = "fScore[neighbor] = tentativeG + h(neighbor);"
MISTAKE = f"if (!(neighbor in fScore)) {RIGHT}"
# Seconds between two numbers on the screen
OFTEN = 1.0


class Looked(NamedTuple):
    """What somebody didn't understand in a drawing: all of it for the Artist, and a sentence or two for the app."""

    complaint: str
    fault: Fault | None


class StandIns:
    def __init__(self, pace: float = PACE, amount: Amount = SHORT) -> None:
        self.pace = pace
        self.amount = amount

    async def find(self, desk: Desk) -> None:
        if desk.concept.casefold() != CONCEPT.casefold():
            raise Stop(f"The agents are still stand-ins, and they only know “{CONCEPT}”.")
        papers = [paper_from(approach["paper"]) for approach in _about()]
        await desk.papers(papers)
        await self._says(desk, len(papers), "papers", "Brings two papers that were ready.")

    async def decide(self, desk: Desk) -> Decision:
        approaches = [
            Approach(one["id"], one["name"], LINES[one["id"]], i, asdict(_task(one))) for i, one in enumerate(_about())
        ]
        await desk.approaches("compare", approaches)
        await self._says(desk, len(approaches), "approaches", "Takes both. They can run on the same map.")
        return Decision("compare", [approach.slug for approach in approaches])

    async def ask_you(self, desk: Desk, approaches: list[str]) -> list[str]:
        await self._says(desk, len(approaches), "approaches", "Later, you choose here. For now, it goes on by itself.")
        return approaches

    async def build(self, desk: Desk, approach: str, number: int) -> None:
        planted = approach == WRONG_AT_FIRST and number == 1
        code = wrong_at_first() if planted else _read(f"{approach}.js")
        # What the wrong one records for the example that people see, nobody has tried
        await desk.attempt(approach, number, code, None if planted else json.loads(_read(f"{approach}.record.json")))
        again = "A*: second try, now without the mistake."
        await desk.says_lines(again if number > 1 else "The code was ready. A* has a mistake in it, on purpose.")
        await asyncio.sleep(self.pace)

    async def check(self, desk: Desk, approach: str, number: int) -> bool:
        mine = (await desk.tries(approach))[number - 1]
        if mine["passed"] is None:
            name = (await desk.approach(approach))["name"]
            watch = told_to(desk, approach, number, f"Tests {name} with maps that nobody has seen before.")
            sheet = {**json.loads(_read(f"{approach}.tests.json")), "version": 1, "code": _read("tests.js")}
            verdict = await check(read_sheet(json.dumps(sheet)), mine["content"], self.amount, watch=watch)
            if verdict.state == "broken":
                raise SandboxBroken(" ".join(verdict.trouble))
            found = verdict.complaints
            says = judged(name, found[0].says if found else "")
            await desk.judge(approach, number, verdict.tried, "\n".join(verdict.texts()), says, fault_of(verdict))
            await asyncio.sleep(self.pace)
            return not found
        return mine["passed"] is True

    async def draw(self, desk: Desk, approaches: list[str]) -> None:
        if any(one["complaint"] for one in await desk.drawings()):
            raise Stop("The drawing that was ready has a mistake in it, and the stand-in has no other one.")
        await desk.attempt(None, 1, _read("plan.json"))
        town = json.loads(_read(f"{approaches[0]}.record.json"))["example"]
        parts = len(town["places"]) + len(town["roads"])
        await self._says(desk, parts, "places and roads", "Brings a drawing that was ready.")

    async def review(self, desk: Desk, approaches: list[str]) -> bool:
        """First the plain checks, which are real, then a look by an AI."""
        *_, last = await desk.drawings()
        if last["passed"] is None:
            found = await pictures.compared(json.loads(last["content"]), await self.recorded(desk, approaches))
            if found.mistakes:
                # The word comes first. If the server goes away before the sentence, nothing is lost
                fault = Fault(found.mistakes[0], "checks")
                await desk.judge_drawing(last["number"], "\n".join(found.mistakes), fault)
            await self._says(desk, found.pictures, "pictures compared", _reviewed(len(found.mistakes)))
            if found.mistakes:
                return False
            unclear = await self.look(desk, approaches, last)
            await desk.judge_drawing(last["number"], unclear.complaint, unclear.fault)
            return not unclear.fault
        return bool(last["passed"])

    async def put_together(self, desk: Desk) -> str:
        """Nobody's work, so it's the same for all: what the run has handed on, and nothing else."""
        return await put_together(desk.database, desk.run)

    async def look(self, desk: Desk, approaches: list[str], drawing: Row) -> Looked:
        """Says what nobody could understand. A stand-in asks no model, so it finds nothing and claims nothing."""
        return Looked("", None)

    async def recorded(self, desk: Desk, approaches: list[str]) -> list[dict[str, Any]]:
        """The names, and what the code of each approach recorded. Here it was ready, like the code."""
        names = [(await desk.approach(one))["name"] for one in approaches]
        records = [json.loads(_read(f"{one}.record.json")) for one in approaches]
        return [{"name": name, "record": record} for name, record in zip(names, records, strict=True)]

    async def _says(self, desk: Desk, number: int, unit: str, sentence: str) -> None:
        await desk.says(number, unit, sentence)
        await asyncio.sleep(self.pace)


def _reviewed(mistakes: int) -> str:
    if mistakes == 0:
        return "Every number and every move in them is right."
    return f"Found {'one mistake' if mistakes == 1 else 'mistakes'} in the drawing. The Artist tries again."


def judged(name: str, rule: str) -> str:
    """What the app shows once a version was tested."""
    return f"{name} broke a rule: “{rule}”" if rule else f"{name} is right."


def fault_of(verdict: Verdict) -> Fault | None:
    """The worst complaint, for the app."""
    if not verdict.complaints:
        return None
    worst = verdict.complaints[0]
    return Fault(worst.says, expected=shown(worst.expected), got=shown(worst.got), wrong=verdict.wrong)


def told_to(desk: Desk, approach: str, number: int, sentence: str) -> Watch:
    """Writes down how many examples were tested, but not after each single one."""
    last = time.monotonic()

    async def watch(count: int) -> None:
        nonlocal last
        if time.monotonic() - last >= OFTEN:
            last = time.monotonic()
            await desk.tested(approach, number, count, sentence)

    return watch


@cache
def _read(name: str) -> str:
    return Path(KNOWN, name).read_text("utf-8")


def _about() -> list[dict[str, Any]]:
    approaches: list[dict[str, Any]] = json.loads(_read("about.json"))["approaches"]
    return approaches


def _task(approach: dict[str, Any]) -> Task:
    return Task.read(approach, json.loads(_read("task.json")), json.loads(_read(f"{approach['id']}.record.json")))


def wrong_at_first() -> str:
    return _read(f"{WRONG_AT_FIRST}.js").replace(RIGHT, MISTAKE)


def paper_from(paper: dict[str, Any]) -> Paper:
    return Paper(
        paper["title"], paper["authors"].replace(" and ", ", ").split(", "), paper["year"], paper["link"], "known"
    )
