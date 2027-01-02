"""The Reviewer's look with a real model, on good drawings and on unclear ones. scripts/live_reviewer.py starts it.

What came back is saved, and nobody is asked the same twice. First, several models only look. Then the best of them
looks at the rest, and what it saw is compared with the papers.
"""

import hashlib
import json
import re
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from paperplay_agents.checker import Asks
from paperplay_agents.formats import Named
from paperplay_agents.models import Question
from paperplay_agents.nodes import ROOT
from paperplay_agents.providers import Picture
from paperplay_agents.quoted import Source
from paperplay_agents.reviewer import Seen, compare, comparing, look, looking, read_compared
from paperplay_agents.stand_ins import LINES as ROUTE
from tests.saved import approved_of, asked
from tests.unclear import DRAWINGS, Drawing

LOOKS = ROOT / "tests" / "saved-answers" / "reviewer"
WRITTEN = "Written by an AI model in a live test."
# What each approach does, in one line. The Decider writes these from Day 34 on
LINES = {
    **ROUTE,
    "top-k": "Always keeps the same number of the likeliest words, and then picks one of them by chance.",
    "nucleus": "Keeps the likeliest words until their chances add up to enough, and then picks one of them by chance.",
    "reynolds": "Each bird keeps its distance, flies the way its neighbours fly, and stays close to them.",
    "vicsek": "Each bird only takes the average direction of its neighbours, with a little chance in it.",
}


def folder_of(model: str) -> Path:
    return LOOKS / re.sub(r"[^a-z0-9.-]+", "-", model.lower())


def lines_of(concept: str) -> list[str]:
    return [LINES[task.approach] for task, _ in approved_of(concept)]


def question_of(drawing: Drawing) -> str:
    """Says if it's still the same question. The pictures follow from the plan and the record."""
    sides = len(approved_of(drawing.concept))
    words = asked(looking((Picture("", b""),), sides))
    return hashlib.sha256(f"{words}\n{json.dumps(drawing.plan, sort_keys=True)}".encode()).hexdigest()[:16]


async def looked_at(name: str, models: Asks, model: str, most: int) -> Seen:
    """Asks only if nobody has asked this model the same before. "most" is how many pictures it takes at once."""
    file, drawing = folder_of(model) / f"{name}.json", DRAWINGS[name]()
    saved = _read(file)
    if saved.get("asked") == question_of(drawing):
        seen: Seen = saved["seen"]
        return seen
    seen = await look(models, drawing.plan, approved_of(drawing.concept), most)
    _save(file, {"what": WRITTEN, "asked": question_of(drawing), "model": model, "seen": dict(seen)})
    return seen


async def compared_with(name: str, models: Asks, model: str, papers: Sequence[Source]) -> str:
    """What the Artist would hear about it. Empty if it's clear."""
    file, drawing = folder_of(model) / f"{name}.json", DRAWINGS[name]()
    saved, approved = _read(file), approved_of(drawing.concept)
    question = _without_papers(comparing(saved["seen"], approved, lines_of(drawing.concept), papers))
    if saved.get("compared_asked") == asked(question):
        complaint: str = saved["complaint"]
        return complaint
    heard = Hears(models)
    found = await compare(heard, saved["seen"], approved, lines_of(drawing.concept), papers)
    _save(
        file,
        {
            **saved,
            "compared_asked": asked(question),
            "compared_by": heard.model,
            "compared": heard.text,
            "complaint": found.complaint,
        },
    )
    return found.complaint


def judged_again(saved: Named, concept: str) -> str:
    """The same answer once more, with the rules as they are now."""
    names = [task.name for task, _ in approved_of(concept)]
    return read_compared(saved["compared"], saved["seen"], names).complaint


class Hears:
    """Passes everything on, and keeps the last answer word for word."""

    def __init__(self, models: Asks) -> None:
        self.models, self.text, self.model = models, "", ""

    async def ask(self, question: Question, read: Any) -> Any:  # noqa: ANN401 - whatever "read" makes of it
        def listen(answer: str) -> object:
            self.text = answer
            return read(answer)

        answered = await self.models.ask(question, listen)
        self.model = answered.model
        return answered


def _without_papers(question: Question) -> Question:
    return Question(question.job, question.system, question.prompt)


def _read(file: Path) -> dict[str, Any]:
    saved: dict[str, Any] = json.loads(file.read_text("utf-8")) if file.exists() else {}
    return saved


def _save(file: Path, entry: dict[str, Any]) -> None:
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(entry, ensure_ascii=False, indent=2) + "\n", "utf-8")
