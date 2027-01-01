"""The real agents, as far as they're built: the Builders and the Checker. Everybody else is still a stand-in.

It isn't in the live run yet. The real agents need the papers' texts, and the Finder that brings them comes on Day 34.
"""

from collections.abc import Awaitable, Callable

from paperplay_agents.builder import Version, build
from paperplay_agents.checker import Asks, CantCheck, Checker
from paperplay_agents.checks import ON_THE_SERVER, Amount
from paperplay_agents.engine import Drop
from paperplay_agents.models import Stopped
from paperplay_agents.quoted import Source
from paperplay_agents.runs import Desk
from paperplay_agents.stand_ins import StandIns, judged, told_to
from paperplay_agents.task import Task

NTH = {2: "second", 3: "third"}
NO_ANSWER = "No model gave an answer that can be used."
NO_TESTS = "Nobody found tests for it that hold, so nobody can say if it's right."


class Crew(StandIns):
    """ "models" gives whoever answers the questions about an approach, and "papers" the text that it comes from."""

    def __init__(
        self,
        models: Callable[[Desk, str], Asks],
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
            models = self.models(desk, approach)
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
            self.models(desk, approach),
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
        await desk.judge(approach, number, verdict.tried, "\n".join(found.mistakes), judged(name, rule))
        return not found.mistakes


def _begins(name: str, number: int) -> str:
    return "Each writes one approach from its paper." if number == 1 else f"{name}: {NTH[number]} try."


def _dropped(reason: Stopped) -> Exception:
    """An answer that can't be used ends one approach. No requests left, or no connection, ends the run."""
    return Drop(NO_ANSWER) if reason.why in {"broken", "too long"} else reason
