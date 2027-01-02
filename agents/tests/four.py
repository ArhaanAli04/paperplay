"""The real Builders and the real Checker for up to four approaches, with saved answers in place of the models.

scripts/four.py runs it in the server's container too, so nothing in here may need pytest.
"""

from collections.abc import Mapping

from paperplay_agents.checker import Asks
from paperplay_agents.checks import Amount
from paperplay_agents.crew import ARTIST, REVIEWER, Crew
from paperplay_agents.engine import Decision
from paperplay_agents.quoted import Source
from paperplay_agents.runs import Approach, Desk, Mode
from paperplay_agents.stand_ins import StandIns
from tests.looked import Judges
from tests.saved import AS_MANY, Both, Gives, paper_of, program, task_of

CONCEPTS = {"a-star": "route", "dijkstra": "route", "nucleus": "next-word", "vicsek": "birds"}
# What the free model wrote for them on Day 5. All four are right
GOOD = {approach: program(concept, approach) for approach, concept in CONCEPTS.items()}


class Four(Crew):
    """Decides for these approaches, each with the answers that its Builder gets."""

    def __init__(
        self,
        programs: Mapping[str, tuple[str, ...]],
        amount: Amount = AS_MANY,
        plans: tuple[str, ...] = (),
        judges: Judges | None = None,
    ) -> None:
        self.judges = judges or Judges()
        self.artist = Gives(*plans) if plans else None
        self.told = {approach: Both(CONCEPTS[approach], approach, *said) for approach, said in programs.items()}
        super().__init__(self.model, self.paper, amount, plant=0)

    async def model(self, _: Desk, approach: str) -> Asks:
        if approach == REVIEWER:
            return self.judges
        return self.artist if self.artist and approach == ARTIST else self.told[approach]

    async def paper(self, _: Desk, approach: str) -> tuple[Source, ...]:
        return (paper_of(CONCEPTS[approach], approach),)

    async def decide(self, desk: Desk) -> Decision:
        tasks = {approach: task_of(CONCEPTS[approach], approach) for approach in self.told}
        mode: Mode = "compare" if len(tasks) > 1 else "explain"
        await desk.approaches(
            mode,
            [Approach(approach, task.name, "In one plain line.", 0, vars(task)) for approach, task in tasks.items()],
        )
        await desk.says(len(tasks), "approaches", "These.")
        return Decision(mode, list(tasks))

    async def draw(self, desk: Desk, approaches: list[str]) -> None:
        """Approaches to different problems have no drawing in common, so without a plan the stand-in's has to do."""
        if self.artist:
            await super().draw(desk, approaches)
        else:
            await StandIns.draw(self, desk, approaches)

    async def review(self, desk: Desk, approaches: list[str]) -> bool:
        return await super().review(desk, approaches) if self.artist else True

    async def put_together(self, desk: Desk) -> str:
        return await super().put_together(desk) if self.artist else f"four-{desk.run.hex[:8]}"

    def jobs(self, approach: str) -> list[str]:
        return [question.job for question in self.told[approach].questions]
