"""The Artist by itself: what it's asked, what it may answer, and what the next try gets to read."""

import asyncio
import copy
import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from paperplay_agents import pictures
from paperplay_agents.artist import Approved, Plan, draw, own_numbers, planning, trouble
from paperplay_agents.formats import DEFINITIONS, MOST_WORDS
from paperplay_agents.models import Answered, Question, Stopped
from paperplay_agents.prompts import fill
from tests.artist_live import ARTIST, plans_for
from tests.saved import KNOWN, TRIAL, Gives, approved_of


def plan_of(concept: str) -> dict[str, Any]:
    plan: dict[str, Any] = json.loads((KNOWN / concept / "plan.json").read_text("utf-8"))
    return plan


def changed(concept: str, change: Callable[[dict[str, Any]], object]) -> dict[str, Any]:
    plan = copy.deepcopy(plan_of(concept))
    change(plan)
    return plan


def drawn(concept: str, *answers: object, earlier: tuple[Plan, ...] = ()) -> tuple[Plan, Gives]:
    model = Gives(*(one if isinstance(one, str) else json.dumps(one) for one in answers))
    return asyncio.run(draw(model, approved_of(concept), earlier)), model


# ------------------------------------------------ the question


def test_it_sees_every_name_that_exists_and_what_it_stands_for() -> None:
    question = planning(approved_of("route"))
    assert question.job == "draw" and not question.sources
    for words in (
        "There are 2 methods: Dijkstra, A*.",
        '- "example.places": 14 entries. Each entry has {name} (a word), {x} (a whole number), {y} (a whole number).',
        '- "example.roads": 18 entries. Each entry has {0} (a word), {1} (a word), {2} (a number). No single name',
        "{from}, here K; {to}, here L.",
        '- "check": {place} (a word), {distance} (a number)\n',
        '- "finish": {route} (a list, only as a "path"), {length} (a number)\n',
        'needs "one" and "many"',
    ):
        assert words in question.prompt
    assert "last plan" not in question.prompt


def test_only_names_that_all_approaches_have_are_offered() -> None:
    prompt = planning(approved_of("birds")).prompt
    lists = prompt[prompt.index("These names exist") :]
    moving = next(line for line in lists.splitlines() if "step.birds" in line)
    # One approach has a speed there, and the other one an angle
    assert moving.endswith(
        "Each entry has {id} (a whole number), {x} (a number), {y} (a number). Different in each entry: {id}."
    )
    assert '- "move": no name, only {n} and {count}' in lists
    assert 'needs "percent"' in lists


def test_a_kind_that_only_one_approach_has_says_so() -> None:
    dijkstra, a_star = approved_of("route")
    steps = [step | ({"kind": "skip"} if step["n"] == 3 else {}) for step in a_star.record["steps"]]
    prompt = planning([dijkstra, Approved(a_star.task, a_star.record | {"steps": steps})]).prompt
    assert '- "skip", only in A*: {place} (a word), {distance} (a number)' in prompt


def test_a_long_record_stays_small_in_the_question() -> None:
    # A flock has 24 birds in each of 82 steps, with up to 17 digits for each number
    record = approved_of("birds")[0].record
    assert len(json.dumps(record)) > 200_000
    question = planning(approved_of("birds"))
    assert len(question.prompt) + len(question.system) < 16_000


def test_the_next_try_gets_the_last_plan_and_every_complaint_word_for_word() -> None:
    first = Plan('{"first": 1}', 'a look for "check" is about "town-K", but there is no such part.')
    second = Plan('{"second": 2}', "On a phone: there's no room for all 14 labels beside their parts.")
    once = planning(approved_of("route"), [first]).prompt
    assert first.text in once and first.complaint in once and "Don't make it again" not in once
    twice = planning(approved_of("route"), [first, second]).prompt
    assert second.text in twice and second.complaint in twice
    assert first.text not in twice and f"- {first.complaint}" in twice
    # An answer without any form is no plan that could be shown
    empty = planning(approved_of("route"), [Plan("", "The free model gave no answer that can be used.")]).prompt
    assert "couldn't be used. The free model" in empty and "```" not in empty


def test_the_instructions_know_the_whole_form() -> None:
    """If the form of a drawing plan ever changes, the instructions have to change with it."""
    said = fill("artist-write-system.md")
    part, look, plan = (DEFINITIONS[name]["properties"] for name in ("Part", "Look", "DrawingPlan"))
    layout = DEFINITIONS["Layout"]["properties"]["type"]["enum"]
    for name in (*part, *look, *plan, *part["type"]["enum"], *look["colour"]["enum"], *layout):
        assert f'"{name}"' in said, name
    assert f"at most {DEFINITIONS['Line']['maxLength']} characters" in said
    assert f"1 to {plan['parts']['maxItems']} parts" in said
    assert f"up to {plan['looks']['additionalProperties']['maxItems']} changes" in said
    assert f"at most {MOST_WORDS} words" in said


# ------------------------------------------------ what it may answer


@pytest.mark.parametrize("concept", TRIAL)
def test_a_good_plan_passes_at_once(concept: str) -> None:
    plan, model = drawn(concept, f"Here is the plan:\n```json\n{json.dumps(plan_of(concept))}\n```")
    assert plan.complaint == "" and json.loads(plan.text) == plan_of(concept)
    assert len(model.questions) == 1


def looks(kind: str, *these: dict[str, object]) -> Callable[[dict[str, Any]], object]:
    return lambda plan: plan["looks"].update({kind: list(these)})


def dots(plan: dict[str, Any]) -> None:
    plan["parts"][0]["type"] = "dot"
    del plan["parts"][0]["heading"]


def say(kind: str, sentence: str) -> Callable[[dict[str, Any]], object]:
    return lambda plan: plan["say"].update({kind: sentence})


@pytest.mark.parametrize(
    ("concept", "change", "says"),
    [
        # A part that doesn't exist
        ("route", looks("check", {"part": "town-{place}", "colour": "active"}), "there is no such part"),
        ("route", lambda plan: plan["parts"][0].update({"to": "town-{1}"}), "there is no such part"),
        # A fact that doesn't exist, also if only one of the two has it
        ("route", say("check", "Checks {town}."), "has no such fact"),
        ("birds", lambda plan: plan["parts"][0].update({"heading": "{angle}"}), "not every entry"),
        # A kind of step that nobody draws, and one that nobody took
        ("route", lambda plan: [plan[name].pop("finish") for name in ("looks", "say")], 'no sentence for "finish"'),
        ("route", lambda plan: [plan[name].update(rest=plan[name]["check"]) for name in ("looks", "say")], "no appr"),
        # A number of its own, where people would read it
        ("route", say("finish", "Found the way after 7 steps."), '"say.finish" has the number 7.'),
        ("next-word", lambda plan: plan.update(problem="Pick 1 of 9 words."), '"problem" has the number 9.'),
        ("next-word", lambda plan: plan["parts"][0].update(label="{word}, 42%"), 'label" has the number 42.'),
        ("birds", lambda plan: plan["number"].update(percent="of 24 birds"), '"number.percent" has the number 24.'),
        # A name that nobody can find in the picture. A real model left the labels of a map out
        ("route", lambda plan: plan["parts"][1].pop("label"), 'Give the part "place-{name}" a "label"'),
        # A bird that shows no direction. A real model drew dots
        ("birds", dots, 'Make it an "arrow" with "heading": "movement".'),
        # An amount that isn't one
        ("birds", lambda plan: plan.update(number={"from": "count", "one": "bird", "many": "birds"}), "percentage"),
        # The player tries it on both sizes
        ("route", lambda plan: plan["parts"][1].update(label="the place with the name {name}"), "On a phone: "),
        ("route", lambda plan: plan.update(shapes="Each dot is a " + "place" * 14 + "."), "On a phone: a word in"),
        ("next-word", looks("look"), 'Nothing in the picture changes in a "look" step'),
    ],
)
def test_a_plan_that_doesnt_fit_has_an_exact_complaint(
    concept: str, change: Callable[[dict[str, Any]], object], says: str
) -> None:
    plan, model = drawn(concept, changed(concept, change))
    assert says in plan.complaint
    # It's written down with its complaint. Asking again is up to whoever counts the tries
    assert json.loads(plan.text) and len(model.questions) == 1


def own(where: str, name: str, value: object) -> dict[str, Any]:
    def add(plan: dict[str, Any]) -> None:
        place = {"plan": plan, "number": plan["number"], "part": plan["parts"][0], "look": plan["looks"]["check"][0]}
        place[where][name] = value

    return changed("route", add)


@pytest.mark.parametrize(
    ("answer", "says"),
    [
        (own("number", "value", 5), '"value", which isn\'t allowed'),
        (own("number", "from", "{length}"), "number.from"),
        (own("plan", "steps", [{"n": 1, "kind": "check", "count": 99}]), '"steps", which isn\'t allowed'),
        (own("part", "x", "120"), "x"),
        (own("look", "count", 3), '"count", which isn\'t allowed'),
        # The free model's own mistake, from the first trial
        (own("part", "for", "step.facts.roads"), "another form"),
    ],
)
def test_it_cant_write_a_number_or_a_step(answer: dict[str, Any], says: str) -> None:
    """The form has no place for one, so the model hears that right away, and its second answer counts."""
    plan, model = drawn("route", answer, plan_of("route"))
    assert plan.complaint == "" and len(model.questions) == 2
    twice, _ = drawn("route", answer, answer)
    assert twice.text == "" and says in twice.complaint


def test_every_mistake_is_named_at_once() -> None:
    def wrong(plan: dict[str, Any]) -> None:
        plan["looks"]["check"][0]["part"] = "town-{place}"
        plan["say"] = {"check": "Checks {town}.", "finish": "Found it after 7."}

    said = drawn("route", changed("route", wrong))[0].complaint.splitlines()
    # The number once, and two wrong names for each of the two methods. Not once more for each place on the map
    assert len(said) == 1 + 2 * 2


def test_a_percentage_may_say_what_it_goes_to() -> None:
    plan = plan_of("birds")
    assert "100%" in plan["shapes"] and own_numbers(plan) == []
    plan["shapes"] = "100% is good, and 95% is not."
    assert own_numbers(plan) == ['"shapes" has the number 95. Name a fact in braces in its place, or leave it out.']
    assert own_numbers(plan_of("cache")) == [
        '"problem" has the number 3. Name a fact in braces in its place, or leave it out.'
    ]


def test_three_approaches_share_one_plan() -> None:
    plan = plan_of("cache") | {"problem": "A small memory is full. Which page has to make room?"}
    assert asyncio.run(trouble(plan, approved_of("cache"))) == []


def test_no_requests_left_isnt_the_plans_fault() -> None:
    class Empty:
        async def ask[T](self, _: Question, __: Callable[[str], T]) -> Answered[T]:
            raise Stopped("day", "Used up.")

    with pytest.raises(Stopped):
        asyncio.run(draw(Empty(), approved_of("route")))


# ------------------------------------------------ with a real model


def test_a_live_test_goes_on_where_it_stopped(tmp_path: Path) -> None:
    async def work() -> None:
        wrong, right = changed("route", say("check", "Checks {town}.")), plan_of("route")
        with pytest.raises(IndexError):
            await plans_for("route", Gives(json.dumps(wrong)), tmp_path)
        model = Gives("No.", json.dumps(right))
        plans = await plans_for("route", model, tmp_path)
        assert [bool(plan.complaint) for plan in plans] == [True, False]
        assert plans[0].complaint in model.questions[0].prompt
        saved = json.loads((tmp_path / "route-2.json").read_text("utf-8"))
        assert saved["answers"] == ["No.", json.dumps(right)] and saved["complaint"] == ""
        # Everything is there now, so nobody is asked
        assert await plans_for("route", Gives(), tmp_path) == plans

    asyncio.run(work())


@pytest.mark.parametrize("file", sorted(ARTIST.glob("*.json")), ids=lambda file: file.stem)
def test_a_saved_plan_of_a_real_model_is_still_judged_the_same(file: Path) -> None:
    saved = json.loads(file.read_text("utf-8"))
    if saved["plan"]:
        found = asyncio.run(trouble(json.loads(saved["plan"]), approved_of(file.stem.rsplit("-", 1)[0])))
        assert "\n".join(found) == saved["complaint"]


@pytest.mark.parametrize("concept", ["route", "next-word", "birds"])
def test_a_real_models_last_plan_is_drawn_right(concept: str) -> None:
    """Every picture of it on both sizes, as the Reviewer compares them. The birds grow at the end, all of them."""
    file = sorted(ARTIST.glob(f"{concept}-*.json"))[-1]
    plan = json.loads(json.loads(file.read_text("utf-8"))["plan"])
    shown = [{"name": task.name, "record": record} for task, record in approved_of(concept)]
    compared = asyncio.run(pictures.compared(plan, shown))
    assert compared.mistakes == [] and compared.pictures >= 2 * 2 * 5
