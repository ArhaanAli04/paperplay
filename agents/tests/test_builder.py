"""The Builder by itself: what it's asked, what it reads from an answer, and the first try of its program."""

import asyncio
import json

import pytest

from paperplay_agents import sandbox
from paperplay_agents.builder import LONGEST_CODE, MOST_NOTES, Version, build, read_program, writing
from paperplay_agents.formats import NotRight
from paperplay_agents.models import Stopped
from paperplay_agents.sandbox import SandboxBroken
from tests.saved import TRIAL, program, task_of
from tests.test_checker import ENDLESS, PAPER, RIGHT, TASK, Said


def answer(code: str, *unclear: object) -> str:
    return f"```json\n{json.dumps({'unclear': unclear})}\n```\n```js\n{code}\n```"


# ------------------------------------------------ the question


def test_it_sees_its_own_approach_its_paper_the_example_and_what_a_step_is() -> None:
    question = writing(TASK, (PAPER,))
    assert (question.job, question.sources) == ("write", (PAPER,))
    for words in (
        'the method "Adding up"',
        "The problem: Add numbers.",
        "One step is the sum.",
        '{"numbers": [1, 2]}',
        '{"most": 30, "pace": 4}',
        '"numbers" has 0 to 20 entries',
        '"most" is a whole number from 10 to 40',
    ):
        assert words in question.prompt
    # The text of a paper only comes in as a source, where models.py marks it as quoted
    assert "We add all" not in question.prompt
    assert "last version" not in question.prompt


def test_no_builder_hears_of_another_approach() -> None:
    for concept, (one, other) in TRIAL.items():
        for mine, theirs in ((one, other), (other, one)):
            prompt = writing(task_of(concept, mine), ()).prompt
            assert task_of(concept, mine).name in prompt
            assert task_of(concept, theirs).name not in prompt, f"{mine} hears of {theirs}"


def test_the_next_try_gets_the_last_code_and_every_complaint_word_for_word() -> None:
    first = Version("function method() { return 'one'; }", "It forgot the last number. Expected: 5. Got: 2.")
    second = Version("function method() { return 'two'; }", "It went over the limit. Expected: 30. Got: 31.")
    once = writing(TASK, (PAPER,), [first]).prompt
    assert first.code in once and first.complaint in once
    assert "Don't make it again" not in once
    twice = writing(TASK, (PAPER,), [first, second]).prompt
    assert second.code in twice and second.complaint in twice
    # The older code is gone, but not what was wrong with it
    assert first.code not in twice and f"- {first.complaint}" in twice


# ------------------------------------------------ the answer


def test_the_notes_come_back_in_a_form_that_can_be_shown() -> None:
    read = read_program(answer(RIGHT, " The pace isn't given. I take 4. ", "", 7, "a" * 900, *"abcdefgh"))
    assert read.code == RIGHT
    assert read.unclear[0] == "The pace isn't given. I take 4."
    assert len(read.unclear) == MOST_NOTES and max(map(len, read.unclear)) == 300


@pytest.mark.parametrize("text", [f"```js\n{RIGHT}\n```", f'```json\n{{"unclear": "no"}}\n```\n```js\n{RIGHT}\n```'])
def test_without_notes_the_program_still_counts(text: str) -> None:
    assert read_program(text) == (RIGHT, ())


@pytest.mark.parametrize("text", ["I can't.", answer("function other() {}"), answer(RIGHT + " " * LONGEST_CODE + ";")])
def test_an_answer_without_a_usable_program_is_sent_back(text: str) -> None:
    with pytest.raises(NotRight):
        read_program(text)


# ------------------------------------------------ the first try


def test_a_program_that_runs_brings_its_record() -> None:
    made = asyncio.run(build(Said(answer(RIGHT, "The limit isn't given.")), TASK, (PAPER,)))
    assert made.complaint == ""
    assert made.record and made.record["result"] == {"sum": 3}
    assert made.program.unclear == ("The limit isn't given.",)


@pytest.mark.parametrize(
    ("code", "says"),
    [
        (RIGHT.replace("const sum", "nothing.here; const sum"), "'nothing' is not defined"),
        (RIGHT.replace("record('add'", "for (;;); record('add'"), "2 seconds"),
        (RIGHT.replace("record('add', { sum }, 1);", ""), "steps"),
    ],
)
def test_a_program_that_doesnt_manage_the_shown_example_has_a_complaint(code: str, says: str) -> None:
    made = asyncio.run(build(Said(answer(code)), TASK, (PAPER,)))
    assert made.record is None
    assert made.complaint.startswith("The program has to work with the example that people see.")
    assert says in made.complaint


def test_a_broken_sandbox_or_no_answer_isnt_the_programs_fault(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(Stopped):
        asyncio.run(build(Said("No.", "No."), TASK, (PAPER,)))
    ready = "process.stdout.write('\"ready\"\\n'); process.exit(1)"
    monkeypatch.setattr(sandbox, "SANDBOX", (*sandbox.SANDBOX[:-1], "-e", ready))
    with pytest.raises(SandboxBroken):
        asyncio.run(build(Said(answer(ENDLESS)), TASK, (PAPER,)))


@pytest.mark.parametrize("which", ["route-a-star", "route-dijkstra", "next-word-nucleus", "birds-vicsek"])
def test_real_answers_of_the_free_model_can_be_read_and_run(which: str) -> None:
    concept = next(one for one in TRIAL if which.startswith(one))
    approach = which.removeprefix(f"{concept}-")
    made = asyncio.run(build(Said(program(concept, approach)), task_of(concept, approach), ()))
    assert made.record and made.record["approach"] == approach
