"""Asks a real model the Checker's questions, on GitHub. In agents/, and started by live.yml:

uv run python ../scripts/live_checker.py questions <file>
    Runs each Checker with the saved answers until one is missing, and writes down what it wants to know.
    This runs AI-written code, in the sandbox, so its job has no key.
uv run python ../scripts/live_checker.py ask <file> <folder with the papers' texts> <most requests>
    Asks these questions and saves the answers. Nothing runs here.
"""

import asyncio
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "agents"))

from paperplay_agents.checker import CantCheck, Checker, ReadJudged, ReadTests  # noqa: E402
from paperplay_agents.checks import Amount  # noqa: E402
from paperplay_agents.models import Ceilings, Models, Question, Stopped  # noqa: E402
from paperplay_agents.providers import Keys  # noqa: E402
from paperplay_agents.request_log import FileLog  # noqa: E402
from tests.saved import ANSWERS, KNOWN, TRIAL, NotSaved, Saved, asked, paper_of, task_of  # noqa: E402

WRITTEN = "Written by an AI model in a live test. Only run its code in the sandbox."


async def questions() -> list[dict[str, Any]]:
    """The next question of each Checker. Those that have everything they need say how it went."""
    open_ones = []
    for concept, approaches in TRIAL.items():
        for approach in approaches:
            name = f"{concept}-{approach}"
            checker = Checker(
                Saved(name, strict=True), task_of(concept, approach), (paper_of(concept, approach),), Amount(200)
            )
            code = (KNOWN / concept / f"{approach}.js").read_text("utf-8")
            try:
                found = await checker.check(code)
                print(f"{name}: the right code {found.verdict.state}, tests written {checker.written} times")
                for one in (*(reason.test for reason in checker.rewrites), *found.mistakes):
                    print(f"   {one}")
            except CantCheck as error:
                print(f"{name}: {error}")
            except NotSaved as new:
                print(f"{new.name}: to be asked. So far: {[reason.test for reason in checker.rewrites]}")
                errors = list(new.read.errors) if isinstance(new.read, ReadJudged) else None
                open_ones.append(
                    {
                        "name": new.name,
                        "concept": concept,
                        "approach": approach,
                        "system": new.question.system,
                        "prompt": new.question.prompt,
                        "errors": errors,
                    }
                )
    return open_ones


async def ask(open_ones: list[dict[str, Any]], texts: Path, most: int) -> None:
    log = FileLog(ROOT / "out" / "live.jsonl")
    models = Models("live", Keys.from_environment(), log, Ceilings(concept=most))

    async def one(new: dict[str, Any]) -> None:
        task, paper = task_of(new["concept"], new["approach"]), paper_of(new["concept"], new["approach"], texts)
        question = Question("test", new["system"], new["prompt"], (paper,))
        text = ""

        def read(answer: str) -> list[str]:
            nonlocal text
            text = answer
            if new["errors"] is None:
                ReadTests(task)(answer)
                return []
            judging = ReadJudged(task, (paper,), tuple(new["errors"]))
            return [one.quote for one in judging(answer) if one.wrong == "test" and judging.stands(one.quote)]

        try:
            answered = await models.ask(question, read)
        except Stopped as stopped:
            print(f"{new['name']}: {stopped.says}\nThe last answer was:\n{text}\n")
            return
        saved = {
            "what": WRITTEN,
            "asked": asked(question),
            "model": answered.model,
            "requests": answered.requests,
            "quotes": answered.value,
            "text": text,
        }
        ANSWERS.mkdir(parents=True, exist_ok=True)
        # Answers that came after this one belong to an older question
        number = int(new["name"].rsplit("-", 1)[1])
        for file in ANSWERS.glob(f"{new['concept']}-{new['approach']}-*.json"):
            if file.stem.rsplit("-", 1)[1].isdigit() and int(file.stem.rsplit("-", 1)[1]) >= number:
                file.unlink()
        (ANSWERS / f"{new['name']}.json").write_text(json.dumps(saved, ensure_ascii=False, indent=2) + "\n", "utf-8")
        print(f"{new['name']}: saved, after {answered.requests} requests")

    await asyncio.gather(*(one(new) for new in open_ones))
    print(f"{models.requests} requests of {most}")
    print(log.path.read_text("utf-8") if log.path.exists() else "")


if __name__ == "__main__":
    command, file = sys.argv[1], Path(sys.argv[2])
    if command == "questions":
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(asyncio.run(questions())), "utf-8")
    else:
        # A model without a good answer isn't a failed run, so nobody gets a mail for it
        asyncio.run(ask(json.loads(file.read_text("utf-8")), Path(sys.argv[3]), int(sys.argv[4])))
