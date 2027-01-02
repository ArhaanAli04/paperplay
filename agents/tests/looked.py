"""Made-up answers of the two who judge a drawing: what somebody saw in the pictures, and how well that fits."""

import json
from collections.abc import Callable
from typing import Any

from paperplay_agents.models import Answered, Question, Stopped, Why

SEES: dict[str, Any] = {
    "about": "It looks for the shortest way from one dot to another on a small map.",
    "shapes": "Each dot is a place, and each line is a road between two places.",
    "sides": [
        {"name": "First", "does": "It goes straight toward the goal and looks at only a few dots on the way."},
        {"name": "Second", "does": "It spreads out on all sides, always from the nearest dot."},
    ],
    "difference": "The first side needs far fewer dots for the same blue way.",
    "puzzles": [],
}
FITS: dict[str, Any] = {
    "problem": {"fits": True, "said": "looks for the shortest way"},
    "sides": [
        {"name": "First", "fits": True, "said": "goes straight toward the goal"},
        {"name": "Second", "fits": True, "said": "always from the nearest dot"},
    ],
    "difference": {"fits": True, "said": "needs far fewer dots"},
    "puzzles": [],
    "complaint": "",
}
WHY = "All dots look the same to them, so they can't see where “First” is going. The goal needs another look."
UNCLEAR = {**FITS, "sides": [{"name": "First", "fits": False, "said": ""}, FITS["sides"][1]], "complaint": WHY}


class Judges:
    """Everybody sees the same, and the comparisons come in this order. After the last one, everything is clear."""

    def __init__(self, *compared: dict[str, Any] | Why, blind: Why | None = None) -> None:
        self.compared, self.blind = list(compared), blind
        self.questions: list[Question] = []

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        self.questions.append(question)
        if question.job == "look":
            if self.blind:
                raise Stopped(self.blind, "The free model can't see.")
            return Answered(read(json.dumps(SEES)), "made-up", 0, 1)
        said = self.compared.pop(0) if self.compared else FITS
        if isinstance(said, str):
            raise Stopped(said, "The free model can't compare.")
        return Answered(read(json.dumps(said)), "made-up", 0, 1)

    @property
    def jobs(self) -> list[str]:
        return [question.job for question in self.questions]
