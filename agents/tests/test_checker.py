"""The Checker agent, with made-up answers for a small problem and with real ones for three concepts."""

import asyncio
import json
from collections.abc import Callable

import pytest

from paperplay_agents.answers import json_in
from paperplay_agents.checker import CantCheck, Checked, Checker, ReadJudged, ReadTests, Rewrite
from paperplay_agents.checks import Amount
from paperplay_agents.formats import NotRight
from paperplay_agents.models import Answered, Question, Stopped
from paperplay_agents.prompts import fill
from paperplay_agents.quoted import Source
from paperplay_agents.task import Task
from tests.saved import AS_MANY, KNOWN, TRIAL, Saved, paper_of, task_of

FEW = Amount(40)
PAPER = Source("sums", "We add all num-\nbers, one after the other. The sum never grows beyond the limit.")
TASK = Task(
    approach="add",
    name="Adding up",
    problem="Add numbers.",
    one_step="One step is the sum.",
    form='The example is { numbers }. Record "add" once, with { sum }. Return { sum }.',
    facts="",
    example={"numbers": [1, 2]},
    settings={"most": 30, "pace": 4},
    limits=({"list": "numbers", "least": 0, "most": 20},),
    ranges=({"setting": "most", "least": 10, "most": 40, "whole": True},),
)
ADD = "function method({ numbers }, { most }, record) { const sum = SUM; record('add', { sum }, 1); return { sum }; }"
RIGHT = ADD.replace("SUM", "Math.min(most, numbers.reduce((a, b) => a + b, 0))")
WRONG = ADD.replace("SUM", "Math.min(most, numbers.slice(1).reduce((a, b) => a + b, 0))")
ENDLESS = ADD.replace("SUM", "numbers.reduce((a, b) => a + b, 0)")
MAKE = """function make({ numbers, most }, random) {
  return { example: { numbers: Array.from({ length: numbers }, () => Math.floor(random() * 9)) },
    settings: { ...FIXED, most } };
}"""
RULE = """function small({ settings: { most }, result: { sum } }) {
  if (sum > most) return differ(most, sum);
}"""


def form(five: int = 5, code: str = f"{MAKE}\n{RULE}", **more: object) -> str:
    worked = {"says": "2 and 3 are 5.", "example": {"numbers": [2, 3]}, "result": {"sum": five}}
    rules = [{"says": "The sum is never larger than allowed.", "test": "small"}]
    mistakes = [{"mistake": f"It forgets number {i}.", "caughtBy": "worked 1"} for i in range(5)]
    sheet = json.dumps({"mistakes": mistakes, "worked": [worked], "rules": rules, **more})
    return f"Here they are.\n```json\n{sheet}\n```\n```js\n{code}\n```"


def judged(*wrong: str, quote: str = "") -> str:
    said = [{"complaint": i, "wrong": one, "why": "So it is.", "quote": quote} for i, one in enumerate(wrong, 1)]
    return json.dumps({"judged": said})


class Said:
    """Answers in this order. Like the real function, it asks twice and then gives up."""

    def __init__(self, *answers: str) -> None:
        self.answers = list(answers)
        self.questions: list[Question] = []

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        self.questions.append(question)
        for _ in range(2):
            try:
                return Answered(read(self.answers.pop(0)), "made-up", 0, 1)
            except NotRight as wrong:
                trouble = " ".join(wrong.problems)
        raise Stopped("broken", trouble)


def checker(*answers: str, plant: int = 0) -> tuple[Checker, Said]:
    said = Said(*answers)
    return Checker(said, TASK, (PAPER,), FEW, plant), said


def checked(one: Checker, code: str) -> Checked:
    return asyncio.run(one.check(code))


# ------------------------------------------------ writing the tests


def test_the_tests_are_written_once_and_without_seeing_the_code() -> None:
    one, said = checker(form())
    assert checked(one, RIGHT).verdict.state == "passed"
    assert checked(one, RIGHT + "// again").mistakes == ()
    assert len(said.questions) == 1
    question = said.questions[0]
    assert "reduce" not in question.prompt
    assert question.sources == (PAPER,)
    assert "We add all" not in question.prompt
    for words in ('"numbers" has 0 to 20 entries', '"most" is a whole number from 10 to 40', '{"pace": 4}'):
        assert words in question.prompt


def test_another_one_goes_on_with_what_the_first_has_written_down() -> None:
    one, _ = checker(form(code=MAKE), form(), plant=3)
    asyncio.run(one.prepare())
    # As the database keeps it
    memory = json.loads(json.dumps(one.memory()))
    other, said = checker()
    other.remember(memory)
    assert other.memory() == one.memory() and other.rewrites == one.rewrites
    assert other.sheet == one.sheet and other.plant == 3
    other.plant = 0
    assert checked(other, RIGHT).verdict.state == "passed"
    assert said.questions == []


def test_a_sentence_that_is_too_long_is_cut_and_no_reason_to_give_up() -> None:
    """In the first live run on the free model, one rule had 213 letters, and the answer was refused for it."""
    rules = [one | {"says": "word " * 60} for one in json.loads(json_in(form()))["rules"]]
    read = ReadTests(TASK)(form(rules=rules))
    assert len(read["rules"]) == len(rules)
    assert all(one["says"].endswith("word…") and 190 < len(one["says"]) <= 200 for one in read["rules"])


def test_a_wrong_name_beside_a_mistake_is_no_reason_to_refuse_good_tests() -> None:
    assert ReadTests(TASK)(form(mistakes=[{"mistake": "It stops too early.", "caughtBy": "luck"}] * 5))["rules"]


def test_an_answer_without_the_right_form_costs_one_of_three_tries() -> None:
    one, said = checker("No.", "Still no.", form())
    assert checked(one, RIGHT).verdict.state == "passed"
    assert (one.written, len(said.questions)) == (2, 2)
    assert (
        "couldn't be used:\n- the tests: " in said.questions[1].prompt and "no JSON object" in said.questions[1].prompt
    )
    # Three times are enough
    never, said = checker(*["No."] * 8)
    with pytest.raises(Stopped):
        checked(never, RIGHT)
    assert len(said.questions) == 3


def test_what_is_settled_stays_settled() -> None:
    sheet = ReadTests(TASK)(form(limits=[{"list": "numbers", "least": 0, "most": 900}], approach="other"))
    assert (sheet["approach"], sheet["limits"], sheet["settings"]) == ("add", list(TASK.limits), list(TASK.ranges))
    # It may only be asked for small lists, and a setting isn't one
    slow = {
        "says": "Other way.",
        "test": "other",
        "upTo": [{"list": "most", "most": 9}, {"list": "numbers", "most": 3}],
    }
    code = f"{MAKE}\n{RULE}\nfunction other() {{}}"
    assert ReadTests(TASK)(form(code=code, slow=slow))["slow"]["upTo"] == [{"list": "numbers", "most": 3}]
    del slow["upTo"]
    assert ReadTests(TASK)(form(code=code, slow=slow))["slow"]["upTo"] == [{"list": "numbers", "most": 20}]
    # Settings that it left out are filled in
    assert sheet["worked"][0]["settings"] == {"most": 30, "pace": 4}


@pytest.mark.parametrize(
    ("answer", "says"),
    [
        ("I can't do that.", "no JSON object"),
        ('```json\n{"worked": 1/3}\n```', "isn't valid: Expecting ',' delimiter, near this place: {\"worked\": 1/3}"),
        (form(code="function other() {}"), "function called make"),
        (form(rules=[]), "rules"),
        (form(worked=["2 and 3"]), "worked"),
        (form(slow="try all"), "slow"),
        (form(mistakes=[]), "at least 5 entries"),
        (form(worked=[{"says": "5", "example": {"n": [5]}, "result": {"sum": 5}}]), "needs exactly the names numbers"),
    ],
)
def test_an_answer_in_the_wrong_form_says_whats_wrong(answer: str, says: str) -> None:
    with pytest.raises(NotRight) as wrong:
        ReadTests(TASK)(answer)
    assert says in " ".join(wrong.value.problems)


def test_tests_that_dont_run_are_mended_before_there_is_any_code() -> None:
    one, said = checker(form(code=MAKE), form())
    asyncio.run(one.prepare())
    assert one.rewrites == [Rewrite("the tests", "The code has no function called small.")]
    again = said.questions[1].prompt
    assert "- the tests: The code has no function called small." in again
    # It sees its own code again, but not the lines that were put before it
    assert MAKE in again.split("Your last tests were these:")[1]
    assert "globalThis" not in again


def test_a_setting_with_the_name_of_a_helper_hides_nothing() -> None:
    rule = """function small({ settings: near, result }) {
      if (!near(result.sum, result.sum) || result.sum > near.most) return differ(near.most, result.sum);
    }"""
    one, _ = checker(form(code=f"{MAKE}\n{rule}"))
    assert checked(one, RIGHT).verdict.state == "passed"
    # Its own function with that name stays its own
    own = "function near(a, b) { return a > b; }"
    assert "help.near" not in ReadTests(TASK)(form(code=f"{MAKE}\n{RULE}\n{own}"))["code"].split("FIXED = ")[1]


def test_after_three_times_nobody_can_say_if_the_code_is_right() -> None:
    one, _ = checker(*[form(code=MAKE)] * 3)
    with pytest.raises(CantCheck, match="were wrong 3 times"):
        checked(one, RIGHT)


# ------------------------------------------------ who's wrong?


def test_wrong_code_gets_its_mistakes_and_a_test_is_only_looked_at_once() -> None:
    one, said = checker(form(), judged("code"))
    found = checked(one, WRONG)
    assert found.verdict.state == "failed"
    assert found.mistakes[0].startswith('2 and 3 are 5. Expected: {"sum": 5}. Got: {"sum": 3}.')
    assert WRONG in said.questions[1].prompt
    # The next version fails the same test, and then it's known already
    assert checked(one, WRONG + "// second").verdict.state == "failed"
    assert len(said.questions) == 2
    assert checked(one, RIGHT).verdict.state == "passed"


def test_a_new_complaint_is_looked_at_again() -> None:
    one, said = checker(form(), judged("code"), judged("code"))
    checked(one, WRONG)
    assert checked(one, ENDLESS).mistakes[0].startswith("The sum is never larger than allowed.")
    assert len(said.questions) == 3


def test_a_wrong_test_is_written_again_and_the_reason_is_kept() -> None:
    quote = "We add all numbers, one after the other."
    one, said = checker(form(six := 6), judged("test", quote=quote), form())
    assert six == 6
    found = checked(one, RIGHT)
    assert found.verdict.state == "passed"
    assert one.rewrites == [Rewrite("worked 1", "So it is.", quote)]
    assert f'- worked 1: So it is. The text says: "{quote}"' in said.questions[2].prompt


def test_what_was_wrong_before_is_told_again() -> None:
    wrong = judged("test", quote="The sum never grows beyond the limit.")
    one, said = checker(form(6), wrong, form(code=MAKE), form())
    assert checked(one, RIGHT).verdict.state == "passed"
    first, second = said.questions[2].prompt, said.questions[3].prompt
    assert "Earlier versions" not in first
    assert "- the tests: The code has no function called small.\n\nEarlier versions had these mistakes." in second
    assert second.count("- worked 1: So it is. The text says:") == 1


def test_without_a_sentence_that_stands_in_the_paper_the_test_stays() -> None:
    made_up = judged("test", quote="The first number never counts for the sum.")
    one, _ = checker(form(), made_up, made_up)
    assert checked(one, WRONG).verdict.state == "failed"
    assert one.rewrites == []


def test_a_test_that_stops_with_an_error_needs_no_sentence() -> None:
    broken = "function small({ result }) { return differ(result.nothing.at(0), 1); }"
    one, _ = checker(form(code=f"{MAKE}\n{broken}"), judged("test"), form())
    assert checked(one, RIGHT).verdict.state == "passed"
    assert one.rewrites[0].test == "small"
    assert "The error was: small stopped 41 times. TypeError: cannot read property" in one.rewrites[0].why


@pytest.mark.parametrize(
    ("answer", "says"),
    [
        (judged("code"), "one entry for each of the 2"),
        (judged("code", "both"), 'has to be "code" or "test"'),
        (judged("code", "test", quote="the limit"), "Complaint 2: the quote doesn't stand"),
        ('{"judged": "code"}', "one entry"),
        ("{code}", "The JSON isn't valid"),
    ],
)
def test_a_judgement_is_checked_too(answer: str, says: str) -> None:
    with pytest.raises(NotRight) as wrong:
        ReadJudged(TASK, (PAPER,), (False, False))(answer)
    assert says in " ".join(wrong.value.problems)


def test_a_text_for_a_model_needs_exactly_its_values() -> None:
    assert fill("checker-rewrite.md", tests="<<reasons>>", reasons="R").count("<<reasons>>") == 1
    with pytest.raises(ValueError, match="needs"):
        fill("checker-rewrite.md", tests="T")


# ------------------------------------------------ tests that are too weak

# It adds one after the other, so there's something to get wrong
LOOP = """function method({ numbers }, { most }, record) {
  let sum = 0;
  for (const one of numbers) {
    sum += one;
  }
  sum = Math.min(sum, most);
  record('add', { sum }, 1);
  return { sum };
}"""
SLOW = {"says": "Another way.", "test": "other", "upTo": [{"list": "numbers", "most": 20}]}
SHARP = """function other({ numbers }, { most }) {
  return { sum: Math.min(most, numbers.reduce((a, b) => a + b, 0)) };
}"""
# Without the worked example that gives most mistakes away
WEAK = [{"says": "Nothing is 0.", "example": {"numbers": []}, "result": {"sum": 0}}]


def test_mistakes_that_nobody_notices_lead_to_sharper_tests() -> None:
    sharp = form(code=f"{MAKE}\n{RULE}\n{SHARP}", slow=SLOW)
    one, said = checker(form(worked=WEAK), sharp, plant=10)
    assert checked(one, LOOP).verdict.state == "passed"
    assert [reason.test for reason in one.rewrites] == ["all tests together"]
    again = said.questions[1].prompt
    assert 'step 1 ("add") is different: facts.sum was 3 and is now' in again
    # It never sees the program
    assert "const one of numbers" not in again
    # Only once, and now they notice it
    wrong = LOOP.replace("+=", "-=")
    one.models = Said(judged("code"), judged("code"))
    assert checked(one, wrong).verdict.state == "failed"


def test_sharp_tests_are_left_alone() -> None:
    one, said = checker(form(code=f"{MAKE}\n{RULE}\n{SHARP}", slow=SLOW), plant=10)
    assert checked(one, LOOP).verdict.state == "passed"
    assert len(said.questions) == 1


def test_sharper_tests_that_dont_hold_are_given_up_again() -> None:
    one, _ = checker(form(worked=WEAK), *[form(code=MAKE)] * 2, plant=10)
    assert checked(one, LOOP).verdict.state == "passed"
    assert one.sheet
    assert one.sheet["worked"][0]["says"] == "Nothing is 0."


def test_new_tests_that_arent_sharper_are_given_up_too() -> None:
    other = [{"says": "Still nothing.", "example": {"numbers": []}, "result": {"sum": 0}}]
    one, said = checker(form(worked=WEAK), form(worked=other), plant=10)
    assert checked(one, LOOP).verdict.state == "passed"
    assert len(said.questions) == 2
    assert one.sheet
    assert one.sheet["worked"][0]["says"] == "Nothing is 0."


def test_right_rules_of_a_new_version_join_the_old_tests() -> None:
    # Both have a helper of the same name that does something else
    old = form(worked=WEAK, code=f"{MAKE}\n{RULE}\nconst helper = () => 1;")
    rule = """function oneStep({ steps }) {
  const helper = () => 2;
  if (steps.length !== 1) return differ("one step", helper());
}"""
    new = form(worked=WEAK, code=f"{MAKE}\n{rule}", rules=[{"says": "There's one step.", "test": "oneStep"}])
    one, _ = checker(old, new, plant=10)
    assert checked(one, LOOP).verdict.state == "passed"
    assert one.sheet
    assert [rule["test"] for rule in one.sheet["rules"]] == ["small", "oneStep"]
    one.models = Said(judged("code"))
    assert checked(one, LOOP.replace("record(", "record('add', { sum }, 1); record(")).mistakes


def test_without_a_try_left_only_the_wrong_rule_goes() -> None:
    # Four rules that say the same, and one that's wrong
    names = ("small", "low", "tiny", "little")
    code = "\n".join(
        [MAKE, *(RULE.replace("small", name) for name in names), 'function odd() { return differ("odd", 1); }']
    )
    rules = [{"says": "The sum is never larger than allowed.", "test": name} for name in (*names, "odd")]
    bad, wrong = form(code=code, rules=rules), judged("test", quote="The sum never grows beyond the limit.")
    one, said = checker(bad, wrong, bad, wrong, bad, wrong)
    assert checked(one, RIGHT).verdict.state == "passed"
    assert len(said.questions) == 6
    assert one.sheet
    assert [rule["test"] for rule in one.sheet["rules"]] == list(names)
    # The reason is kept, as always
    assert one.rewrites[-1] == Rewrite("odd", "So it is.", "The sum never grows beyond the limit.")
    assert checked(one, RIGHT).verdict.state == "passed"


# ------------------------------------------------ what a real model wrote

REAL = [(concept, approach) for concept, approaches in TRIAL.items() for approach in approaches]


@pytest.mark.parametrize(("concept", "approach"), REAL)
def test_the_real_tests_accept_the_correct_code(concept: str, approach: str) -> None:
    saved = Saved(f"{concept}-{approach}")
    one = Checker(saved, task_of(concept, approach), (paper_of(concept, approach),), AS_MANY, plant=8)
    found = checked(one, (KNOWN / concept / f"{approach}.js").read_text("utf-8"))
    assert found.verdict.state == "passed"
    # Every answer is used, so none is left from an older question
    assert len(saved.questions) == len(list(saved.folder.glob(f"{saved.name}-[0-9].json")))
    sheet = asyncio.run(one.prepare())
    assert len(sheet["rules"]) >= 4
    assert sheet["worked"]


def test_the_real_checker_took_back_a_test_of_its_own() -> None:
    """Its first bird test measured distances across an edge wrongly. It saw that, and quoted the sentence."""
    one = Checker(
        Saved("birds-reynolds"), task_of("birds", "reynolds"), (paper_of("birds", "reynolds"),), AS_MANY, plant=8
    )
    checked(one, (KNOWN / "birds" / "reynolds.js").read_text("utf-8"))
    reasons = {reason.test: reason for reason in one.rewrites}
    assert reasons["simultaneousUpdate"].quote.startswith("The way between two birds is always the shortest one")
