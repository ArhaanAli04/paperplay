"""The Artist with a real model, for the three concepts of the trial. scripts/live_artist.py starts it on GitHub.

Every answer is saved with what was found in it. If the free requests run out, the next time goes on from there.
"""

import json
from collections.abc import Callable
from pathlib import Path

from paperplay_agents.artist import MOST_TRIES, Plan, draw, planning
from paperplay_agents.checker import Asks
from paperplay_agents.models import Answered, Question
from tests.saved import approved_of, asked

ARTIST = Path(__file__).parents[2] / "tests" / "saved-answers" / "artist"


class Listens:
    """Passes everything on, and keeps what the model wrote word for word, also if it couldn't be used."""

    def __init__(self, models: Asks) -> None:
        self.models = models
        self.heard: list[str] = []
        self.model = ""

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        def listen(answer: str) -> T:
            self.heard.append(answer)
            return read(answer)

        answered = await self.models.ask(question, listen)
        self.model = answered.model
        return answered


async def plans_for(concept: str, models: Asks, folder: Path = ARTIST) -> list[Plan]:
    """Goes on until a plan is right or the tries are used up, as in a run. Saved answers to the same question count."""
    approved = approved_of(concept)
    plans: list[Plan] = []
    while len(plans) < MOST_TRIES and (not plans or plans[-1].complaint):
        question = asked(planning(approved, plans))
        file = folder / f"{concept}-{len(plans) + 1}.json"
        saved = json.loads(file.read_text("utf-8")) if file.exists() else {}
        if saved.get("asked") == question:
            plans.append(Plan(saved["plan"], saved["complaint"]))
            continue
        _forget(folder, concept, len(plans) + 1)
        listens = Listens(models)
        plan = await draw(listens, approved, plans)
        _save(
            file,
            {
                "what": "Written by an AI model in a live test.",
                "asked": question,
                "model": listens.model,
                "plan": plan.text,
                "complaint": plan.complaint,
                "answers": listens.heard,
            },
        )
        plans.append(plan)
    return plans


def _save(file: Path, entry: dict[str, object]) -> None:
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(entry, ensure_ascii=False, indent=2) + "\n", "utf-8")


def _forget(folder: Path, concept: str, first: int) -> None:
    """Answers that came after this one belong to an older question."""
    for number in range(first, MOST_TRIES + 1):
        (folder / f"{concept}-{number}.json").unlink(missing_ok=True)
