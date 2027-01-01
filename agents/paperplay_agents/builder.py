"""The Builder: an agent that writes one approach as a real program, from its paper.

There's one for each approach. It gets its own task and its own paper, and never what the others write. Its program has
to run on the example that people see before anybody tests it. What the Checker finds after that comes back to it word
for word, and it writes the program again.
"""

import json
from collections.abc import Sequence
from typing import NamedTuple

from paperplay_agents.answers import code_in, json_in
from paperplay_agents.checker import Asks, limits_of, shortened
from paperplay_agents.formats import Named, NotRight
from paperplay_agents.models import Question
from paperplay_agents.prompts import fill
from paperplay_agents.quoted import Source
from paperplay_agents.sandbox import Case, SandboxBroken, run
from paperplay_agents.task import Task

# Versions of one approach. After that, it's out
MOST_TRIES = 3
# Notes on what the paper leaves open, and letters of each
MOST_NOTES = 6
LONGEST_NOTE = 300
# Letters of a program. The longest known one has 6,000
LONGEST_CODE = 30_000
SHOWN = "The program has to work with the example that people see."


class Version(NamedTuple):
    """One try, and what was wrong with it."""

    code: str
    complaint: str


class Program(NamedTuple):
    """What a model wrote."""

    code: str
    # What the paper leaves open, and what was chosen
    unclear: tuple[str, ...]


class Built(NamedTuple):
    """A program that was tried on the example that people see. Either there's a record, or a complaint."""

    program: Program
    record: Named | None
    complaint: str = ""


async def build(models: Asks, task: Task, papers: tuple[Source, ...], earlier: Sequence[Version] = ()) -> Built:
    program = (await models.ask(writing(task, papers, earlier), read_program)).value
    ran = (await run(task.approach, program.code, [Case(task.example, task.settings)]))[0]
    if ran.record:
        return Built(program, ran.record)
    if ran.why == "sandbox":
        raise SandboxBroken(" ".join(ran.problems))
    return Built(program, None, f"{SHOWN} {' '.join(ran.problems[:3])}")


def writing(task: Task, papers: tuple[Source, ...], earlier: Sequence[Version] = ()) -> Question:
    """Asks for the program, or for a better one. It shows the last version, and everything that was found so far."""
    limits, ranges = limits_of(task)
    prompt = fill(
        "builder-write.md",
        name=task.name,
        task=task.describe(),
        limits=limits,
        ranges=ranges,
        example=shortened(task.example),
        settings=json.dumps(task.settings, ensure_ascii=False),
    )
    if earlier:
        *older, last = earlier
        again = "\n".join(f"- {one.complaint}" for one in older)
        before = f"\nAn earlier version had this mistake. Don't make it again:\n{again}\n" if again else ""
        prompt += "\n\n" + fill("builder-again.md", code=last.code, complaint=last.complaint, before=before)
    return Question("write", fill("builder-write-system.md"), prompt, papers)


def read_program(text: str) -> Program:
    code = code_in(text)
    if len(code) > LONGEST_CODE:
        raise NotRight([f"The program has {len(code):,} characters. Write a shorter one."])
    try:
        said = json.loads(json_in(text)).get("unclear")
    except NotRight:
        # The program is what counts. Without notes, it's still worth a test
        said = None
    notes = [one.strip()[:LONGEST_NOTE] for one in said if isinstance(one, str)] if isinstance(said, list) else []
    return Program(code, tuple(note for note in notes if note)[:MOST_NOTES])
