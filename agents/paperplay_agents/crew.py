"""The real agents, as far as they're built: the Builders, the Checker, the Artist and the Reviewer.

The Finder and the Decider are still stand-ins. The Reviewer's first half asks no model, so the stand-ins have it too.

It isn't in the live run yet. The real agents need the papers' texts, and the Finder that brings them comes on Day 34.
"""

import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

from paperplay_agents.artist import MOST_TRIES, Approved, Plan, draw
from paperplay_agents.builder import Version, build
from paperplay_agents.checker import Asks, CantCheck, Checker
from paperplay_agents.checks import ON_THE_SERVER, Amount
from paperplay_agents.costs import Spending
from paperplay_agents.database import Database, DatabaseLog, Row
from paperplay_agents.engine import Drop, Stop
from paperplay_agents.models import Ceilings, Models, Outside, Shared, Stopped
from paperplay_agents.providers import Keys
from paperplay_agents.quoted import Source
from paperplay_agents.reviewer import SIX, Seen, compare, look
from paperplay_agents.runs import Desk, Fault
from paperplay_agents.stand_ins import Looked, StandIns, fault_of, judged, told_to
from paperplay_agents.task import Task

NTH = {2: "second", 3: "third"}
NO_ANSWER = "No model gave an answer that can be used."
NO_PICTURE = "The code is tested and right, but nobody found a picture that shows it clearly."
NOBODY_LOOKED = "The code is tested and right, and the drawing is finished. But no model could look at it."
# In the place of an approach, when somebody asks for the models
ARTIST = "artist"
REVIEWER = "reviewer"
NO_TESTS = "Nobody found tests for it that hold, so nobody can say if it's right."


class OneForEachRun:
    """The real models. All agents of a run share one of these, so that its requests are counted together.

    What Haiku may cost is the owner's choice on the Settings screen, and nothing until then.
    """

    def __init__(
        self, database: Database, keys: Keys, ceilings: Ceilings | None = None, outside: Outside | None = None
    ) -> None:
        self.database, self.keys = database, keys
        self.ceilings, self.outside = ceilings or Ceilings(), outside or Outside()
        self.spending, self.shared = Spending(database, keys, self.outside), Shared()
        self._one = asyncio.Lock()
        self._last: tuple[tuple[UUID, object], Models] | None = None

    async def __call__(self, desk: Desk, _: str) -> Models:
        async with self._one:
            # Once the owner says “Try the drawing again”, the run has all its requests again
            row = await self.database.fetch("select redrawn_at from runs where id = %s", desk.run)
            since = row[0]["redrawn_at"] if row else None
            if not self._last or self._last[0] != (desk.run, since):
                # After a restart, the run has used some of them already
                used = await self.database.fetch(
                    "select count(*) as requests from ai_requests where run = %s and at >= coalesce(%s, at)",
                    str(desk.run),
                    since,
                )
                log = DatabaseLog(self.database)
                models = Models(
                    str(desk.run),
                    self.keys,
                    log,
                    self.ceilings,
                    self.outside,
                    requests=used[0]["requests"],
                    allowed=self.spending.allowed,
                    shared=self.shared,
                )
                self._last = (desk.run, since), models
            return self._last[1]


class Crew(StandIns):
    """ "models" gives whoever answers the questions about an approach, and "papers" the text that it comes from.

    The Artist works for all approaches together, so it asks for the models with a name of its own.
    """

    def __init__(
        self,
        models: Callable[[Desk, str], Awaitable[Asks]],
        papers: Callable[[Desk, str], Awaitable[tuple[Source, ...]]],
        amount: Amount = ON_THE_SERVER,
        plant: int = 24,
        pace: float = 0,
    ) -> None:
        super().__init__(pace, amount)
        self.models, self.papers, self.plant = models, papers, plant

    async def build(self, desk: Desk, approach: str, number: int) -> None:
        one, tries = await desk.approach(approach), await desk.tries(approach)
        # It was written before the server went away, and asking again would cost a request
        if len(tries) < number:
            await desk.says_lines(_begins(one["name"], number))
            earlier = [Version(row["content"], row["complaint"]) for row in tries]
            models = await self.models(desk, approach)
            try:
                made = await build(models, Task(**one["task"]), await self.papers(desk, approach), earlier)
            except Stopped as reason:
                raise _dropped(reason) from reason
            program = made.program
            await desk.attempt(approach, number, program.code, made.record, program.unclear, made.complaint)
        await desk.says_lines(_begins(one["name"], number))

    async def check(self, desk: Desk, approach: str, number: int) -> bool:
        mine = (await desk.tries(approach))[number - 1]
        if mine["passed"] is not None:
            return bool(mine["passed"])
        one = await desk.approach(approach)
        name = one["name"]
        watch = told_to(desk, approach, number, f"Tests {name} with examples that nobody has seen before.")
        checker = Checker(
            await self.models(desk, approach),
            Task(**one["task"]),
            await self.papers(desk, approach),
            self.amount,
            self.plant,
            watch,
        )
        if one["checker"]:
            checker.remember(one["checker"])
        else:
            await desk.tested(approach, number, 0, f"Writes the tests for {name}, without having seen its code.")
        try:
            await checker.prepare()
            # Tests are written once. If the server goes away now, they're still there
            await desk.remember(approach, checker.memory())
            found = await checker.check(mine["content"])
        except Stopped as reason:
            raise _dropped(reason) from reason
        except CantCheck as reason:
            raise Drop(NO_TESTS) from reason
        await desk.remember(approach, checker.memory())
        verdict = found.verdict
        rule = verdict.complaints[0].says if found.mistakes else ""
        fault = fault_of(verdict) if found.mistakes else None
        await desk.judge(approach, number, verdict.tried, "\n".join(found.mistakes), judged(name, rule), fault)
        return not found.mistakes

    async def draw(self, desk: Desk, approaches: list[str]) -> None:
        """Goes on until nothing is wrong with the newest plan. The Reviewer sends it back here."""
        approved, earlier = await self.approved(desk, approaches), await desk.drawn()
        steps = sum(len(record["steps"]) for _, record in approved)
        # Plans from before the server went away are still there
        plans = [Plan(row["content"], row["complaint"]) for row in await desk.drawings()]
        while not plans or plans[-1].complaint:
            if len(plans) - earlier >= MOST_TRIES:
                raise Stop(NO_PICTURE)
            number = len(plans) + 1
            await desk.says(steps, "steps to show", _draws(number - earlier, again=earlier > 0))
            try:
                made = await draw(await self.models(desk, ARTIST), approved, plans)
            except Stopped as reason:
                raise (Stop(NO_PICTURE) if reason.why == "too long" else reason) from reason
            await desk.attempt(None, number, made.text, complaint=made.complaint)
            plans.append(made)

    async def look(self, desk: Desk, approaches: list[str], drawing: Row) -> Looked:
        """Somebody who isn't told what it's about looks at six pictures. Then another request compares."""
        approved, models = await self.approved(desk, approaches), await self.models(desk, REVIEWER)
        lines = [(await desk.approach(approach))["line"] for approach in approaches]
        papers = [paper for approach in approaches for paper in (await self.papers(desk, approach))[:1]]
        await desk.says(SIX, "pictures to look at", "Somebody looks at them who wasn't told what they show.")
        try:
            seen: Seen | None = drawing["seen"]
            if not seen:
                seen = await look(models, json.loads(drawing["content"]), approved)
                await desk.saw(drawing["number"], dict(seen))
            await desk.says(SIX, "pictures looked at", "Compares what was seen in them with the papers.")
            found = await compare(models, seen, approved, lines, papers)
        except Stopped as reason:
            raise (Stop(NOBODY_LOOKED) if reason.why in {"broken", "too long"} else reason) from reason
        return Looked(found.complaint, Fault(found.says, "look") if found.complaint else None)

    async def approved(self, desk: Desk, approaches: list[str]) -> list[Approved]:
        """What each approach has to do, and what its tested code recorded."""
        return [
            Approved(Task(**(await desk.approach(one))["task"]), (await desk.tries(one))[-1]["record"])
            for one in approaches
        ]

    async def recorded(self, desk: Desk, approaches: list[str]) -> list[dict[str, Any]]:
        return [
            {"name": (await desk.approach(one))["name"], "record": (await desk.tries(one))[-1]["record"]}
            for one in approaches
        ]


def _draws(number: int, again: bool = False) -> str:
    if number == 1:
        return "Plans the picture anew." if again else "Decides what stands for what, and how it moves."
    return f"Plans the picture a {NTH[number]} time. The last one had a mistake in it."


def _begins(name: str, number: int) -> str:
    return "Each writes one approach from its paper." if number == 1 else f"{name}: {NTH[number]} try."


def _dropped(reason: Stopped) -> Exception:
    """An answer that can't be used ends one approach. No requests left, or no connection, ends the run."""
    return Drop(NO_ANSWER) if reason.why in {"broken", "too long"} else reason
