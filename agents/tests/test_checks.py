"""The Checker's tools: correct methods pass, planted mistakes are caught, and a broken test is told apart."""

import asyncio
import json
import os
from typing import Any

import pytest

from paperplay_agents import sandbox
from paperplay_agents.checks import ON_GITHUB, ON_THE_SERVER, Amount, Verdict, check
from paperplay_agents.formats import NotRight, read_sheet
from paperplay_agents.nodes import ROOT
from paperplay_agents.sandbox import SandboxBroken

KNOWN = ROOT / "tests" / "known-concepts"
METHODS = [(path.parent.name, path.name.removesuffix(".tests.json")) for path in sorted(KNOWN.glob("*/*.tests.json"))]
MISTAKES: list[dict[str, Any]] = json.loads((ROOT / "trial" / "mistakes.json").read_text("utf-8"))
# 1,000 random examples on GitHub. While somebody waits for the tests, what the server tries at least is enough
MANY = ON_GITHUB if os.environ.get("GITHUB_ACTIONS") else Amount(ON_THE_SERVER.least)
FEW = Amount(ON_THE_SERVER.least)


def sheet_of(concept: str, approach: str) -> dict[str, Any]:
    """The hand-made tests of a known concept. Their code is a file of its own, so that people can read it."""
    sheet = json.loads((KNOWN / concept / f"{approach}.tests.json").read_text("utf-8"))
    code = (KNOWN / concept / "tests.js").read_text("utf-8")
    return read_sheet(json.dumps({"version": 1, **sheet, "code": code}))


def verdict(sheet: dict[str, Any], code: str, amount: Amount = FEW, start: int = 1) -> Verdict:
    return asyncio.run(check(sheet, code, amount, start))


def planted(code: str, change: list[list[str]]) -> str:
    for old, new in change:
        assert code.count(old) == 1
        code = code.replace(old, new)
    return code


# ------------------------------------------------ the known concepts


@pytest.mark.parametrize(("concept", "approach"), METHODS)
def test_a_correct_method_passes(concept: str, approach: str) -> None:
    found = verdict(sheet_of(concept, approach), (KNOWN / concept / f"{approach}.js").read_text("utf-8"), MANY)
    assert (found.texts(), found.trouble) == ([], ())
    assert (found.state, found.random) == ("passed", MANY.most)
    # Only for the birds, there's no other way to the same answer
    assert found.compared > found.random / 3 or concept == "birds"


@pytest.mark.parametrize(("concept", "approach"), [one for one in METHODS if one[0] != "cache"])
def test_a_correct_method_made_by_hand_passes_too(concept: str, approach: str) -> None:
    code = (ROOT / "trial" / "hand" / f"{approach}.js").read_text("utf-8")
    assert verdict(sheet_of(concept, approach), code).texts() == []


def test_there_are_fifteen_planted_mistakes() -> None:
    assert len(MISTAKES) == 15


@pytest.mark.parametrize("mistake", MISTAKES, ids=lambda one: f"{one['approach']} {one['what']}")
def test_every_planted_mistake_is_caught(mistake: dict[str, Any]) -> None:
    code = (ROOT / "trial" / "hand" / f"{mistake['approach']}.js").read_text("utf-8")
    sheet = sheet_of(mistake["concept"], mistake["approach"])
    found = verdict(sheet, planted(code, mistake["change"]))
    assert found.state == "failed"
    # Caught by a test, and not only because the planted code breaks down
    assert any("without an error" not in one.says for one in found.complaints)
    for one, text in zip(found.complaints, found.texts(), strict=True):
        assert one.expected != one.got
        assert "Expected: " in text
        assert "Got: " in text
        assert len(text) < 3000


@pytest.mark.parametrize(
    ("approach", "old", "new", "says"),
    [
        ("least-used", "there.used = now;", "", "wasn't used for the longest time"),
        ("first-in", "there.used = now;", "there.since = now;", "loaded the longest ago"),
        ("best", "indexOf(one, now + 1)", "lastIndexOf(one)", "needed again the latest"),
        ("best", "missing++;", "missing += 2;", "number of pages loaded"),
    ],
)
def test_mistakes_in_cache_clearing_are_caught(approach: str, old: str, new: str, says: str) -> None:
    code = (KNOWN / "cache" / f"{approach}.js").read_text("utf-8")
    found = verdict(sheet_of("cache", approach), planted(code, [[old, new]]))
    assert found.state == "failed"
    assert says in " ".join(found.texts())


def test_the_known_counts_tell_the_three_ways_apart() -> None:
    codes = {name: (KNOWN / "cache" / f"{name}.js").read_text("utf-8") for name in ("first-in", "least-used", "best")}
    for approach, count in (("first-in", 9), ("least-used", 10), ("best", 7)):
        sheet = sheet_of("cache", approach)
        assert sheet["worked"][0]["result"] == {"missing": count}
        # Nothing but the worked examples
        for name, code in codes.items():
            assert (verdict(sheet, code, Amount(0)).state == "passed") == (name == approach)


# ------------------------------------------------ a small example, to break in many ways

ADD = "function method({ numbers }, { most }, record) { SUM record('add', { sum }, 1); return { sum }; }"
RIGHT = ADD.replace("SUM", "const sum = Math.min(most, numbers.reduce((a, b) => a + b, 0));")
PARTS = {
    "make": """function make({ numbers, most }, random) {
      return { example: { numbers: Array.from({ length: numbers }, () => Math.floor(random() * 9)) },
        settings: { most } };
    }""",
    "small": """function small({ settings: { most }, result: { sum } }) {
      if (sum > most) return { expected: most, got: sum };
    }""",
    "slowly": """function slowly({ numbers }, { most }) {
      let sum = 0;
      for (const one of numbers) sum += one;
      return { sum: Math.min(sum, most) };
    }""",
}


def small_sheet(**changed: str | list[dict[str, str]]) -> dict[str, Any]:
    code = "\n".join({**PARTS, **{name: str(changed.pop(name)) for name in PARTS if name in changed}}.values())
    sheet = {
        "version": 1,
        "approach": "add",
        "limits": [{"list": "numbers", "least": 0, "most": 20}],
        "settings": [{"setting": "most", "least": 10, "most": 40, "whole": True}],
        "worked": [
            {"says": "2 and 3 are 5.", "example": {"numbers": [2, 3]}, "settings": {"most": 9}, "result": {"sum": 5}}
        ],
        "rules": [{"says": "The sum is never larger than allowed.", "test": "small"}],
        "slow": {"says": "It adds one after the other.", "test": "slowly", "upTo": [{"list": "numbers", "most": 6}]},
        "code": code,
    }
    return read_sheet(json.dumps({**sheet, **changed}))


def test_all_four_kinds_of_test_are_used() -> None:
    found = verdict(small_sheet(), RIGHT)
    assert (found.state, found.tried, found.random) == ("passed", 101, 100)
    assert 50 <= found.compared < 101


def test_a_complaint_says_what_went_in_what_was_expected_and_what_came_out() -> None:
    code = ADD.replace("SUM", "const sum = Math.min(most, numbers.slice(1).reduce((a, b) => a + b, 0));")
    found = verdict(small_sheet(), code)
    worked, slow = sorted(found.complaints, key=lambda one: one.says)
    assert (worked.says, worked.example, worked.settings) == ("2 and 3 are 5.", {"numbers": [2, 3]}, {"most": 9})
    assert (worked.expected, worked.got, worked.times) == ({"sum": 5}, {"sum": 3}, 1)
    # The smallest example of all that show it
    assert len(slow.example["numbers"]) == 1
    assert slow.times > 20
    assert worked.text(101) == (
        '2 and 3 are 5. Expected: {"sum": 5}. Got: {"sum": 3}. This was with the example {"numbers": [2, 3]} and the '
        'settings {"most": 9}, and random numbers from the seed 1. It went wrong in 1 of 101 examples.'
    )


@pytest.mark.parametrize(
    ("body", "says", "got"),
    [
        ("while (numbers.length > 3) {}", "come to an end", "Does it ever end?"),
        ("numbers[0].size.x;", "without an error", "TypeError"),
        ("const all = []; while (numbers.length > 3) all.push(new Array(1000).fill(7));", "little memory", "64 MB"),
        ("for (let i = 0; i < 400; i++) record('add', {}, i);", "without an error", "300 steps"),
        ("record(7, {}, 1); return;", "agreed form", "another form"),
    ],
)
def test_code_that_breaks_down_gets_a_complaint(body: str, says: str, got: str) -> None:
    found = verdict(small_sheet(), ADD.replace("SUM", f"{body} const sum = 0;"))
    assert found.state == "failed"
    [one] = [one for one in found.complaints if says in one.says]
    assert got in one.got


def test_endless_code_is_given_up_after_three_examples() -> None:
    found = verdict(small_sheet(), ADD.replace("SUM", "while (true) {}"))
    assert (found.state, found.tried) == ("failed", 3)


def test_a_result_that_a_rule_cant_read_is_a_complaint_and_the_checker_hears_of_it() -> None:
    sheet = small_sheet(small="function small({ result }) { result.parts.length; }")
    found = verdict(sheet, RIGHT)
    assert found.state == "failed"
    assert "couldn't read the record. It stopped" not in found.texts()[0]
    assert "TypeError" in found.complaints[0].got
    assert found.trouble[0].startswith("small stopped 101 times.")


@pytest.mark.parametrize(
    ("changed", "says"),
    [
        ({"make": "function make( {"}, "SyntaxError"),
        ({"make": "const make = 7;"}, "no function called make"),
        ({"small": ""}, "no function called small"),
        ({"rules": [{"says": "No name for a function.", "test": "delete"}]}, "no function can have"),
        ({"make": "function make() { return []; }"}, "{ example, settings }"),
        ({"make": "function make() { while (true) {} }"}, "Does it ever end?"),
        ({"make": "function make() { return { example: {}, settings: { most: 10 } }; }"}, 'no list called "numbers"'),
        (
            {"make": "function make(s) { return { example: { numbers: Array(21).fill(1) }, settings: s }; }"},
            "21 entries",
        ),
        (
            {"make": "function make() { return { example: { numbers: [] }, settings: {} }; }"},
            "no number for the setting",
        ),
        (
            {"make": "function make() { return { example: { numbers: [] }, settings: { most: 10.5 } }; }"},
            "isn't allowed",
        ),
        (
            {"make": "function make() { return { example: { numbers: [1] }, settings: { most: 10 } }; }"},
            "are different",
        ),
        ({"small": "function small() { return true; }"}, "give back nothing"),
        ({"small": "function small() { return { expected: 5, got: 5 }; }"}, "what it expected is what it got"),
        ({"slowly": "function slowly() { throw new Error('mine'); }"}, "mine"),
        ({"slowly": "function slowly() { return 5; }"}, "values of the result"),
        ({"slowly": "function slowly() { return { sum: 6 }; }"}, "don't agree"),
    ],
)
def test_a_broken_test_is_never_blamed_on_the_method(changed: dict[str, Any], says: str) -> None:
    found = verdict(small_sheet(**changed), RIGHT)
    assert (found.state, found.complaints) == ("broken", ())
    assert says in found.trouble[0]


def test_the_same_start_tries_the_same_examples() -> None:
    sheet, code = small_sheet(), ADD.replace("SUM", "const sum = numbers.length;")
    assert verdict(sheet, code) == verdict(sheet, code)
    assert verdict(sheet, code) != verdict(sheet, code, start=2)


def test_neither_code_can_change_what_the_other_one_sees() -> None:
    spoil = "function small(record) { record.result.sum = 99; record.example.numbers.length = 0; Math.min = () => 7; }"
    look = "function look({ result: { sum } }) { if (sum === 99) return { expected: 'its own copy', got: sum }; }"
    rules = [{"says": "Spoils it.", "test": "small"}, {"says": "Looks at it.", "test": "look"}]
    assert verdict(small_sheet(small=f"{spoil}\n{look}", rules=rules), RIGHT).state == "passed"
    # The method runs in a box of its own, so nothing that it breaks is broken for the test
    trick = "Array.isArray = () => { throw 1; }; Math.min = () => 7; JSON.stringify = () => '{}';"
    assert (
        verdict(small_sheet(), ADD.replace("SUM", f"const sum = numbers.reduce((a, b) => a + b, 0); {trick}")).state
        == "failed"
    )


def test_after_the_time_is_over_there_are_still_enough_examples() -> None:
    assert verdict(small_sheet(), RIGHT, Amount(most=500, least=30, seconds=0)).random == 30
    # Code that's wrong for sure doesn't need any more
    wrong = verdict(small_sheet(), ADD.replace("SUM", "const sum = 41;"), Amount(most=500, least=30, seconds=0))
    assert (wrong.state, wrong.tried) == ("failed", 1)


def test_slow_code_gets_more_time_but_not_forever() -> None:
    # It's right, but each example takes it a while
    busy = RIGHT.replace("record(", "for (let i = 0; i < 4e5; i++) Math.sqrt(i); record(", 1)
    few = verdict(small_sheet(), busy, Amount(most=500, least=400, seconds=0, longest=1, fewest=5))
    assert few.state == "passed" and 5 <= few.random < 400
    none = verdict(small_sheet(), busy, Amount(most=500, least=400, seconds=0, longest=0.3, fewest=300))
    assert none.state == "failed"
    assert "has to be quick" in none.texts()[0] and "Expected: at least 300 examples" in none.texts()[0]
    # If the test takes the time, it's the test's fault
    wait = "function small() { for (let i = 0; i < 4e5; i++) Math.sqrt(i); }"
    slow = verdict(small_sheet(small=wait), RIGHT, Amount(most=500, least=400, seconds=0, longest=0.3, fewest=300))
    assert slow.state == "broken" and "The tests take too long" in slow.trouble[0]


def test_whoever_watches_hears_of_each_example() -> None:
    heard: list[int] = []

    async def watch(count: int) -> None:
        heard.append(count)

    found = asyncio.run(check(small_sheet(), RIGHT, Amount(30, 30), watch=watch))
    assert heard == list(range(1, found.tried + 1))


def test_the_server_has_one_minute_and_github_does_a_thousand() -> None:
    assert (ON_THE_SERVER.seconds, ON_THE_SERVER.longest, ON_THE_SERVER.least) == (60, 300, 100)
    assert (ON_GITHUB.most, ON_GITHUB.seconds) == (1000, float("inf"))


@pytest.mark.parametrize("script", ["process.exit(1)", "process.stdout.write('x'.repeat(5e6))"])
def test_a_sandbox_that_breaks_is_nobodys_fault(monkeypatch: pytest.MonkeyPatch, script: str) -> None:
    ready = "process.stdout.write('\"ready\"\\n');"
    monkeypatch.setattr(sandbox, "TESTS", (*sandbox.TESTS[:-1], "-e", ready + script))
    with pytest.raises(SandboxBroken):
        verdict(small_sheet(), RIGHT)


def test_the_form_of_a_test_is_checked_before_anything_runs() -> None:
    with pytest.raises(NotRight, match="two things at once"):
        small_sheet(rules=[{"says": "Uses the maker as a rule.", "test": "make"}])
