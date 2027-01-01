"""Plays a model with saved answers, so that a whole agent can be tested for free and always in the same way."""

import hashlib
import json
from collections.abc import Callable
from pathlib import Path

from paperplay_agents.checks import Amount
from paperplay_agents.models import Answered, Question
from paperplay_agents.nodes import ROOT
from paperplay_agents.quoted import Source
from paperplay_agents.task import Task

KNOWN = ROOT / "tests" / "known-concepts"
ANSWERS = ROOT / "tests" / "saved-answers" / "checker"
# The answers only fit if the code is tested with as many examples as when they were asked for
AS_MANY = Amount(200)
# The concepts whose papers can be fetched, each with its approaches
TRIAL = {"route": ("dijkstra", "a-star"), "next-word": ("top-k", "nucleus"), "birds": ("reynolds", "vicsek")}


class NotSaved(Exception):
    """Nobody has asked a model this yet."""

    def __init__(self, name: str, question: Question, read: object) -> None:
        super().__init__(f"{name} has no saved answer")
        self.name, self.question, self.read = name, question, read


class Saved:
    """Gives the saved answers of one approach in their order. With "strict", a changed question counts as a new one."""

    def __init__(self, name: str, *, strict: bool = False, folder: Path = ANSWERS) -> None:
        self.name, self.strict, self.folder = name, strict, folder
        self.questions: list[Question] = []

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        self.questions.append(question)
        name = f"{self.name}-{len(self.questions)}"
        file = self.folder / f"{name}.json"
        saved = json.loads(file.read_text("utf-8")) if file.exists() else {}
        if not saved or (self.strict and saved["asked"] != asked(question)):
            raise NotSaved(name, question, read)
        return Answered(read(saved["text"]), saved["model"], 0, 1)


def asked(question: Question) -> str:
    """Says if a question is still the same one. The papers' texts aren't part of it, because they're never saved."""
    return hashlib.sha256(f"{question.system}\n{question.prompt}".encode()).hexdigest()[:16]


def task_of(concept: str, approach: str) -> Task:
    about, plan = (json.loads((KNOWN / concept / f"{name}.json").read_text("utf-8")) for name in ("about", "task"))
    one = next(one for one in about["approaches"] if one["id"] == approach)
    shown = json.loads((KNOWN / concept / f"{approach}.record.json").read_text("utf-8"))
    return Task.read(one, plan, shown)


def paper_of(concept: str, approach: str, texts: Path | None = None) -> Source:
    """With the text from the folder, or only with the sentences that were quoted from it in saved answers."""
    paper = json.loads((KNOWN / concept / "task.json").read_text("utf-8"))["papers"][approach]
    if texts:
        text = (texts / f"{paper}.txt").read_text("utf-8")
    else:
        files = sorted(ANSWERS.glob(f"{concept}-{approach}-*.json"))
        text = "\n".join(quote for file in files for quote in json.loads(file.read_text("utf-8"))["quotes"])
    return Source(paper, text, tuple(task_of(concept, approach).name.split()))
