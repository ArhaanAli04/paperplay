"""Plays a model with saved answers, so that a whole agent can be tested for free and always in the same way."""

import asyncio
import hashlib
import json
import re
from collections.abc import Callable
from pathlib import Path

from paperplay_agents.artist import Approved
from paperplay_agents.checks import Amount
from paperplay_agents.formats import NotRight
from paperplay_agents.models import Answered, Question, Stopped
from paperplay_agents.nodes import ROOT
from paperplay_agents.prompts import fill
from paperplay_agents.quoted import Source
from paperplay_agents.task import Task

KNOWN = ROOT / "tests" / "known-concepts"
ANSWERS = ROOT / "tests" / "saved-answers" / "checker"
BUILT = ROOT / "tests" / "saved-answers" / "builder"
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


def program(concept: str, approach: str) -> str:
    """What the free model answered when it was asked for the code of an approach."""
    text: str = json.loads((BUILT / f"{concept}-{approach}-1.json").read_text("utf-8"))["text"]
    return text


class Both:
    """Plays the models for one approach: these programs for its Builder, and the saved tests for its Checker."""

    def __init__(self, concept: str, approach: str, *programs: str) -> None:
        self.tests = Saved(f"{concept}-{approach}")
        self.programs = list(programs)
        self.questions: list[Question] = []

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        self.questions.append(question)
        # Like a real one, it takes a moment, so that the others can begin too
        await asyncio.sleep(0.01)
        if question.system == fill("checker-review-system.md"):
            return Answered(read(the_program_is_wrong(question)), "made-up", 0, 1)
        if question.job != "write":
            return await self.tests.ask(question, read)
        try:
            return Answered(read(self.programs.pop(0)), "made-up", 0, 1)
        except NotRight as wrong:
            # A real one asks once more, and then gives up
            raise Stopped("broken", " ".join(wrong.problems)) from wrong


class Gives:
    """Plays a model with these answers, one after the other. Like a real one, it gets a second try if one is broken."""

    def __init__(self, *answers: str) -> None:
        self.answers = list(answers)
        self.questions: list[Question] = []

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        trouble = ""
        for _ in range(2):
            self.questions.append(question)
            try:
                return Answered(read(self.answers.pop(0)), "made-up", 0, 1)
            except NotRight as wrong:
                trouble = " ".join(wrong.problems)
        raise Stopped("broken", f"The free model gave no answer that can be used. {trouble}")


def the_program_is_wrong(question: Question) -> str:
    """The tests are right about every complaint."""
    many = len(re.findall(r"^\d+\. \(", question.prompt, re.MULTILINE))
    judged = [{"complaint": i, "wrong": "code", "why": "So it is.", "quote": ""} for i in range(1, many + 1)]
    return json.dumps({"judged": judged})


def asked(question: Question) -> str:
    """Says if a question is still the same one. The papers' texts aren't part of it, because they're never saved."""
    return hashlib.sha256(f"{question.system}\n{question.prompt}".encode()).hexdigest()[:16]


def task_of(concept: str, approach: str) -> Task:
    about, plan = (json.loads((KNOWN / concept / f"{name}.json").read_text("utf-8")) for name in ("about", "task"))
    one = next(one for one in about["approaches"] if one["id"] == approach)
    shown = json.loads((KNOWN / concept / f"{approach}.record.json").read_text("utf-8"))
    return Task.read(one, plan, shown)


def approved_of(concept: str) -> list[Approved]:
    """All approaches of a known concept, with what their right code recorded."""
    about = json.loads((KNOWN / concept / "about.json").read_text("utf-8"))
    names = [one["id"] for one in about["approaches"]]
    records = [json.loads((KNOWN / concept / f"{one}.record.json").read_text("utf-8")) for one in names]
    return [Approved(task_of(concept, one), record) for one, record in zip(names, records, strict=True)]


def paper_of(concept: str, approach: str, texts: Path | None = None) -> Source:
    """With the text from the folder, or only with the sentences that were quoted from it in saved answers."""
    paper = json.loads((KNOWN / concept / "task.json").read_text("utf-8"))["papers"][approach]
    if texts:
        text = (texts / f"{paper}.txt").read_text("utf-8")
    else:
        files = sorted(ANSWERS.glob(f"{concept}-{approach}-*.json"))
        text = "\n".join(quote for file in files for quote in json.loads(file.read_text("utf-8"))["quotes"])
    return Source(paper, text, tuple(task_of(concept, approach).name.split()))
