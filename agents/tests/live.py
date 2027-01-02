"""Whole runs with real answers that were saved, and the next questions of one that still has open ones.

scripts/live_run.py asks those on GitHub. The code in the answers is AI-written, so it only ever runs in the sandbox.
"""

import asyncio
import json
import shutil
from collections.abc import Callable
from pathlib import Path
from typing import Any
from uuid import uuid4

from paperplay_agents.builder import read_program
from paperplay_agents.checker import Asks, CantCheck, Checker, ReadJudged, ReadTests
from paperplay_agents.checks import Amount
from paperplay_agents.crew import Crew
from paperplay_agents.database import Database, Row
from paperplay_agents.engine import Decision, Engine
from paperplay_agents.models import HAIKU, RUPEES_FOR_A_DOLLAR, Answered, Ceilings, Models, Outside, Question, Stopped
from paperplay_agents.nodes import ROOT
from paperplay_agents.providers import Keys
from paperplay_agents.quoted import Source
from paperplay_agents.request_log import FileLog
from paperplay_agents.runs import OVER, Approach, Desk, Mode
from paperplay_agents.stand_ins import paper_from
from paperplay_agents.task import Task
from tests.saved import ANSWERS, AS_MANY, KNOWN, TRIAL, NotSaved, Saved, asked, task_of

RUNS = ROOT / "tests" / "saved-answers" / "runs"


# The runs that the owner has allowed to cost money, and the most dollars for each in all. All others are free.
# An allowed run is taken out when it's done, so that nothing more is spent: day25-haiku-1 was allowed $0.25
PAID: dict[str, float] = {}
# Not a concept: the Checker with the right programs of the trial, one answer further than its saved ones
CHECKER = "checker"
# Seconds for playing all answers that are there. The sandbox tests every version again each time
LONGEST = 900
WRITTEN = "Written by an AI model in a live test. Only run its code in the sandbox."


def about(concept: str) -> dict[str, Any]:
    found: dict[str, Any] = json.loads((KNOWN / concept / "about.json").read_text("utf-8"))
    return found


def source_of(concept: str, approach: str, text: str) -> Source:
    paper = json.loads((KNOWN / concept / "task.json").read_text("utf-8"))["papers"][approach]
    return Source(paper, text, tuple(task_of(concept, approach).name.split()))


def quoted_in(folder: Path, name: str) -> str:
    """Only the sentences that an answer has quoted. The papers themselves are never saved."""
    files = sorted(folder.glob(f"{name}-*.json"))
    return "\n".join(quote for file in files for quote in json.loads(file.read_text("utf-8"))["quotes"])


class Waits:
    """Gives the saved answers of one approach, in their order. At a new question, it writes that down and waits."""

    def __init__(self, folder: Path, concept: str, approach: str, strict: bool) -> None:
        self.saved = Saved(f"{concept}-{approach}", strict=strict, folder=folder)
        self.open: NotSaved | None = None

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        file = self.saved.folder / f"{self.saved.name}-{len(self.saved.questions) + 1}.json"
        try:
            if file.exists() and (gave_up := json.loads(file.read_text("utf-8")).get("stopped")):
                # Counted as an answer, but only if it's still the same question
                await self.saved.ask(question, lambda _: None)
                raise Stopped(gave_up["why"], gave_up["says"])
            return await self.saved.ask(question, read)
        except NotSaved as new:
            self.open = new
            # Somebody stops the whole run once all of them wait
            await asyncio.Event().wait()
            raise


class Live(Crew):
    """The real Builders and the real Checker for a known concept, whose papers were looked for by hand."""

    def __init__(self, folder: Path, concept: str, strict: bool, amount: Amount = AS_MANY) -> None:
        self.concept, self.about = concept, about(concept)
        self.names = [one["id"] for one in self.about["approaches"]]
        self.models_of = {approach: Waits(folder, concept, approach, strict) for approach in self.names}
        self.folder, self.at_work = folder, 0
        super().__init__(self.model, self.paper, amount)

    async def model(self, _: Desk, approach: str) -> Asks:
        return self.models_of[approach]

    async def paper(self, _: Desk, approach: str) -> tuple[Source, ...]:
        return (source_of(self.concept, approach, quoted_in(self.folder, f"{self.concept}-{approach}")),)

    async def find(self, desk: Desk) -> None:
        await desk.papers([paper_from(one["paper"]) for one in self.about["approaches"]])

    async def decide(self, desk: Desk) -> Decision:
        tasks: list[Task] = [task_of(self.concept, approach) for approach in self.models_of]
        mode: Mode = "compare" if len(tasks) > 1 else "explain"
        await desk.approaches(mode, [Approach(one.approach, one.name, "", i, vars(one)) for i, one in enumerate(tasks)])
        return Decision(mode, [one.approach for one in tasks])

    async def draw(self, desk: Desk, approaches: list[str]) -> None:
        """The Artist comes on Day 27."""

    async def review(self, desk: Desk, approaches: list[str]) -> bool:
        return True

    async def put_together(self, desk: Desk) -> str:
        return f"live-{self.concept}-{desk.run.hex[:8]}"

    async def build(self, desk: Desk, approach: str, number: int) -> None:
        self.at_work += 1
        try:
            await super().build(desk, approach, number)
        finally:
            self.at_work -= 1

    async def check(self, desk: Desk, approach: str, number: int) -> bool:
        self.at_work += 1
        try:
            return await super().check(desk, approach, number)
        finally:
            self.at_work -= 1

    @property
    def open(self) -> dict[str, NotSaved]:
        return {approach: one.open for approach, one in self.models_of.items() if one.open}


class Played(Exception):
    """Something is wrong with the test itself."""


async def play(database: Database, folder: Path, concept: str, *, strict: bool = True) -> tuple[Row, list[Row], Live]:
    """One run, as far as it gets with the answers that are there: the run, its versions of code, and who still asks."""
    crew = Live(folder, concept, strict)
    engine = Engine(database, crew)
    run = uuid4()
    await database.fetch("insert into runs (id, concept) values (%s, %s)", run, crew.about["title"])
    engine.wake(run)
    still = 0
    # Everybody who works has an open question, and that for a second. Or it's over
    async with asyncio.timeout(LONGEST):
        while still < 5:
            await asyncio.sleep(0.2)
            row = await engine.runs.one(run)
            if not row or row["stage"] in OVER:
                break
            still = still + 1 if crew.at_work and crew.at_work == len(crew.open) else 0
    await engine.close()
    tries = await database.fetch(
        "select slug, name, dropped, number, passed, tested, complaint, unclear from attempts "
        "join approaches on approaches.id = approach_id where attempts.run_id = %s order by slug, number",
        run,
    )
    row = await engine.runs.one(run)
    if not row:
        raise Played("The run is gone.")
    return row, tries, crew


async def open_checkers(folder: Path) -> tuple[list[dict[str, Any]], list[str]]:
    """The next question of each Checker that has a right program to test, and how the others went."""
    open_ones, said = [], []
    for concept, approaches in TRIAL.items():
        for approach in approaches:
            name = f"{concept}-{approach}"
            paper = source_of(concept, approach, quoted_in(folder, name))
            answers = Saved(name, strict=True, folder=folder)
            checker = Checker(answers, task_of(concept, approach), (paper,), AS_MANY)
            try:
                found = await checker.check((KNOWN / concept / f"{approach}.js").read_text("utf-8"))
                said.append(f"- {name}: the right code {found.verdict.state}, tests written {checker.written} times")
                said += [f"  - {one}" for one in (*(reason.test for reason in checker.rewrites), *found.mistakes)]
            except CantCheck as error:
                said.append(f"- {name}: {error}")
            except NotSaved as new:
                said.append(f"- {new.name}: to be asked. So far: {[reason.test for reason in checker.rewrites]}")
                open_ones.append(as_question(new.name, concept, approach, new))
    return open_ones, said


def as_question(name: str, concept: str, approach: str, new: NotSaved) -> dict[str, Any]:
    """Written down for the job that has the key. What reads the answer is only named."""
    errors = list(new.read.errors) if isinstance(new.read, ReadJudged) else None
    return {
        "name": name,
        "concept": concept,
        "approach": approach,
        "job": new.question.job,
        "system": new.question.system,
        "prompt": new.question.prompt,
        "errors": errors,
    }


def reader(new: dict[str, Any], paper: Source) -> Callable[[str], list[str]]:
    """Checks an answer as the agent will, without running anything, and gives back what it quoted from the paper."""
    task = task_of(new["concept"], new["approach"])

    def read(answer: str) -> list[str]:
        if new["job"] == "write":
            read_program(answer)
        elif new["errors"] is None:
            ReadTests(task)(answer)
        else:
            judging = ReadJudged(task, (paper,), tuple(new["errors"]))
            return [one.quote for one in judging(answer) if one.wrong == "test" and judging.stands(one.quote)]
        return []

    return read


def requests_in(folder: Path) -> int:
    log = folder / "requests.jsonl"
    return len(log.read_text("utf-8").splitlines()) if log.exists() else 0


def save(file: Path, text: str) -> None:
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text, "utf-8")


def text_of(file: Path) -> str:
    return file.read_text("utf-8") if file.exists() else ""


def forget_from(folder: Path, name: str) -> None:
    """Answers that came after this one belong to an older question."""
    start, number = name.rsplit("-", 1)
    for old in folder.glob(f"{start}-*.json"):
        last = old.stem.removeprefix(f"{start}-")
        if last.isdigit() and int(last) >= int(number):
            old.unlink()


async def questions(url: str, folder: Path, concepts: list[str]) -> list[dict[str, Any]]:
    """Plays each run as far as it gets, writes down how it stands, and gives back what has to be asked next."""
    database = Database(url)
    open_ones: list[dict[str, Any]] = []
    summary = [f"# {folder.name}", ""]
    try:
        for concept in concepts:
            if concept == CHECKER:
                if not (folder / CHECKER).exists():
                    shutil.copytree(ANSWERS, folder / CHECKER)
                new_ones, said = await open_checkers(folder / CHECKER)
                open_ones += [one | {"folder": CHECKER} for one in new_ones]
                summary += ["## The Checker with the right programs", "", *said, ""]
                continue
            row, tries, crew = await play(database, folder, concept)
            how = f"{row['stage']}, {row['mode']}. {row['reason']}".strip(" .")
            summary += [f"## {about(concept)['title']}: {how}", ""]
            for one in tries:
                found = {True: f"right, with {one['tested']} examples", False: "wrong", None: "not tested yet"}
                summary.append(f"- {one['name']}, try {one['number']}: {found[one['passed']]}")
                summary += [f"  - {line}" for line in one["complaint"].splitlines()]
                summary += [f"  - Left open by the paper: {note}" for note in one["unclear"]]
            out = {one["name"]: one["dropped"] for one in tries if one["dropped"]}
            summary += [f"- {name} is out. {why}" for name, why in out.items()] + [""]
            for approach, new in crew.open.items():
                open_ones.append(as_question(new.name, concept, approach, new))
                print(f"{new.name}: to be asked ({new.question.job})")
    finally:
        await database.close()
    lines = [json.loads(line) for line in text_of(folder / "requests.jsonl").splitlines()]
    cost = sum(line["rupees"] for line in lines)
    dollars = f"${cost / RUPEES_FOR_A_DOLLAR:.4f}"
    summary += [f"{len(lines)} requests so far for {dollars}, and {len(open_ones)} open questions.", ""]
    save(folder / "summary.md", "\n".join(summary))
    print("\n".join(summary))
    return open_ones


async def ask(
    folder: Path, open_ones: list[dict[str, Any]], texts: Path, most: int, keys: Keys, outside: Outside | None = None
) -> int:
    """Asks the open questions, and says how many of them have an answer now. It never runs what came back."""
    log = FileLog(folder / "requests.jsonl")
    # Checked before each request with the most that it could cost, and a request that broke off counts as that
    ceilings = Ceilings(concept=most, rupees=PAID.get(folder.name, 0) * RUPEES_FOR_A_DOLLAR)
    paid = HAIKU if folder.name in PAID else None
    models = Models(folder.name, keys, log, ceilings, outside or Outside(), requests_in(folder), paid)

    async def one(new: dict[str, Any]) -> bool:
        paper = source_of(new["concept"], new["approach"], "")
        text = text_of(texts / f"{paper.id}.txt")
        if not text:
            print(f"{new['name']}: its paper has no text, so nobody is asked")
            return False
        paper = paper._replace(text=text)
        question = Question(new["job"], new["system"], new["prompt"], (paper,))
        saved: dict[str, Any] = {"what": WRITTEN, "asked": asked(question), "quotes": [], "text": ""}
        read = reader(new, paper)

        def keep(answer: str) -> list[str]:
            saved["text"] = answer
            return read(answer)

        try:
            answered = await models.ask(question, keep)
            saved |= {"model": answered.model, "requests": answered.requests, "quotes": answered.value}
        except Stopped as stopped:
            print(f"{new['name']}: {stopped.why}. {stopped.says}")
            if stopped.why not in {"broken", "too long"} or new.get("folder"):
                # Nobody was asked, or nobody is waiting to hear that there's no answer. So this question is still open
                return False
            saved |= {"model": "", "stopped": {"why": stopped.why, "says": stopped.says}}
        place = folder / new.get("folder", "")
        forget_from(place, new["name"])
        save(place / f"{new['name']}.json", json.dumps(saved, ensure_ascii=False, indent=2) + "\n")
        print(f"{new['name']}: saved")
        return True

    done = await asyncio.gather(*(one(new) for new in open_ones))
    spent = sum(json.loads(line)["rupees"] for line in text_of(folder / "requests.jsonl").splitlines())
    print(f"{models.requests} requests of {most}, and ₹{spent:.2f} of ₹{ceilings.rupees:.2f}")
    return sum(done)
