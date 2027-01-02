"""The Reviewer's second half by itself: what somebody gets to see, what they may say, and who has the last word."""

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from paperplay_agents import pictures
from paperplay_agents.artist import Approved, trouble
from paperplay_agents.formats import NotRight
from paperplay_agents.models import FREE
from paperplay_agents.pictures import GAP, sheet
from paperplay_agents.providers import Model, Picture
from paperplay_agents.quoted import Source
from paperplay_agents.reviewer import (
    BEGINS,
    MOST_PUZZLES,
    SIX,
    Seen,
    compare,
    comparing,
    look,
    looking,
    read_compared,
    read_seen,
    six,
    without_names,
)
from tests.looked import FITS, SEES, UNCLEAR, Judges
from tests.reviewer_live import LOOKS, judged_again
from tests.saved import TRIAL, approved_of
from tests.test_artist import plan_of
from tests.unclear import DRAWINGS, GOOD

NAMES = ["Dijkstra", "A*"]
PAPERS = [Source("paper-one", "We always take the nearest one."), Source("paper-two", "We guess how far it is.")]
LINES = ["Always checks the nearest place next.", "Checks places toward the goal first."]


def size_of(picture: Picture) -> tuple[int, int]:
    assert picture.png.startswith(b"\x89PNG")
    return int.from_bytes(picture.png[16:20], "big"), int.from_bytes(picture.png[20:24], "big")


@pytest.mark.parametrize("concept", TRIAL)
def test_six_pictures_of_the_start_the_middle_and_the_end_at_both_sizes(concept: str) -> None:
    shown = asyncio.run(six(plan_of(concept), approved_of(concept), 6))
    assert [one.says for one in shown] == [
        "Picture 1: on a phone, at the start.",
        "Picture 2: on a phone, in the middle.",
        "Picture 3: on a phone, at the end.",
        "Picture 4: on a laptop, at the start.",
        "Picture 5: on a laptop, in the middle.",
        "Picture 6: on a laptop, at the end.",
    ]
    sizes = [size_of(one) for one in shown]
    # A phone is narrow. And no two moments look the same
    assert all(phone[0] < laptop[0] for phone, laptop in zip(sizes[:3], sizes[3:], strict=True))
    assert len({one.png for one in shown}) == SIX


def test_all_on_one_sheet_for_a_model_that_takes_only_one() -> None:
    plan, approved = plan_of("route"), approved_of("route")
    single = [size_of(one) for one in asyncio.run(six(plan, approved, 6))]
    (one,) = asyncio.run(six(plan, approved, 5))
    wide, high = size_of(one)
    assert wide == single[0][0] + single[3][0] + 3 * GAP
    assert high == pytest.approx(3 * max(single[0][1], single[3][1]) + 4 * GAP, abs=3)
    assert "on its right is the same film on a laptop" in one.says


def test_a_sheet_keeps_each_picture_as_it_is() -> None:
    small = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" width="10" height="20"><g/></svg>\n'
    drawn = sheet([[small, small], [small]])
    assert [f'x="{x}" y="{y}"' in drawn for x, y in ((40, 40), (90, 40), (40, 100))] == [True] * 3
    assert drawn.startswith('<svg xmlns="http://www.w3.org/2000/svg" width="140" height="160">')
    assert drawn.count("viewBox") == drawn.count("<g/>") == 3


def test_a_film_with_two_steps_has_no_middle() -> None:
    (task, record), *_ = approved_of("route")
    short = {**record, "steps": [record["steps"][0], {**record["steps"][-1], "n": 2}]}
    shown = asyncio.run(six(plan_of("route"), [Approved(task, short)], 6))
    assert [one.says for one in shown] == [
        "Picture 1: on a phone, at the start.",
        "Picture 2: on a phone, at the end.",
        "Picture 3: on a laptop, at the start.",
        "Picture 4: on a laptop, at the end.",
    ]


def test_nobody_who_looks_gets_to_know_what_it_is() -> None:
    """Not the concept, not the paper, and not what the approaches are called, also if the plan gives it away."""
    plan = plan_of("route")
    plan["problem"] = "Dijkstra or A*: who finds {from} faster?"
    plan["say"]["check"] = "A* checks {place}, and {A*} stays."
    hidden = without_names(plan, NAMES)
    assert hidden["problem"] == "First or Second: who finds {from} faster?"
    assert hidden["say"]["check"] == "Second checks {place}, and {A*} stays."
    assert plan["problem"].startswith("Dijkstra")
    question = looking((Picture("One", b""), Picture("Two", b"")), 2)
    told = f"{question.system}\n{question.prompt}".casefold()
    assert not any(word in told for word in ("dijkstra", "a*", "shortest", "route", "graph", "paper", "algorithm"))
    assert question.sources == () and len(question.pictures) == 2
    assert "“First” and “Second”" in question.prompt and "only one side: “First”" in looking((), 1).prompt


# ------------------------------------------------ what somebody may say who looks


def seen(**other: object) -> str:
    return json.dumps({**SEES, **other})


def test_what_somebody_saw_is_read_and_kept_short() -> None:
    said = read_seen(f"Here it is:\n```json\n{seen(puzzles=['“95 birds” is odd. ' * 99] * 9)}\n```", 2)
    assert said["about"] == SEES["about"] and [one["name"] for one in said["sides"]] == ["First", "Second"]
    assert len(said["puzzles"]) == MOST_PUZZLES and all(len(one) <= 900 for one in said["puzzles"])
    alone = read_seen(seen(sides=SEES["sides"][:1], difference="None."), 1)
    assert alone["difference"] == ""


@pytest.mark.parametrize(
    ("other", "says"),
    [
        ({"about": ""}, '"about" is empty'),
        ({"about": 5}, '"about" has to be a text'),
        ({"difference": ""}, "more than one side"),
        ({"puzzles": "None"}, '"puzzles" has to be a list'),
        ({"puzzles": [""]}, '"puzzles" has to be a list'),
        ({"sides": SEES["sides"][:1]}, "First, Second"),
        ({"sides": [SEES["sides"][1], SEES["sides"][0]]}, "in this order"),
        ({"sides": [{"name": "First", "does": ""}, {"name": "Second", "does": "x"}]}, 'needs "does"'),
        ({"more": 1}, "exactly these names"),
    ],
)
def test_an_answer_in_another_form_isnt_taken(other: dict[str, Any], says: str) -> None:
    with pytest.raises(NotRight, match=says):
        read_seen(seen(**other), 2)


# ------------------------------------------------ who compares


def compared(**other: object) -> str:
    return json.dumps({**FITS, **other})


SAW = read_seen(json.dumps(SEES), 2)
PUZZLED: Seen = {**SAW, "puzzles": ["It says “95 birds”, and I count 24.", "I don't like the orange."]}


def test_whoever_compares_knows_everything_but_the_pictures() -> None:
    question = comparing(SAW, approved_of("route"), LINES, PAPERS)
    assert question.job == "compare" and question.pictures == () and list(question.sources) == PAPERS
    for part in (
        *LINES,
        *NAMES,
        SEES["about"],
        "First is Dijkstra, from the paper paper-one.",
        "its count at the end is",
    ):
        assert part in question.prompt
    birds = comparing(SAW, approved_of("birds"), ["", ""], [PAPERS[0], PAPERS[0]])
    assert "95 percent." in birds.prompt and birds.sources == (PAPERS[0],)


def test_everything_has_to_fit() -> None:
    clear = read_compared(compared(), SAW, NAMES)
    assert clear.complaint == "" and [one.what for one in clear.fits] == ["the question", *NAMES, "the difference"]
    # A complaint about a drawing that is clear counts for nothing
    assert read_compared(compared(complaint="I'd like it green."), SAW, NAMES).complaint == ""


def test_the_artist_hears_what_nobody_understood_with_the_real_names() -> None:
    said = read_compared(json.dumps(UNCLEAR), SAW, NAMES).complaint
    assert said.startswith(f"{BEGINS} They couldn't tell this from it: Dijkstra. All dots look the same")
    assert "where Dijkstra is going" in said and "First" not in said


def test_a_puzzle_only_counts_if_its_real() -> None:
    none = {"puzzles": [{"real": False}, {"real": False}]}
    assert read_compared(compared(**none), PUZZLED, NAMES).complaint == ""
    one = {"puzzles": [{"real": True}, {"real": False}], "complaint": "It's a percentage, not a number of birds"}
    found = read_compared(compared(**one), PUZZLED, NAMES)
    assert found.puzzles == PUZZLED["puzzles"][:1]
    assert found.complaint.endswith(
        "They stumbled over this: It says “95 birds”, and I count 24. It's a percentage, not a number of birds."
    )
    assert "orange" not in found.complaint


@pytest.mark.parametrize(
    ("other", "says"),
    [
        # Words that nobody wrote don't show that somebody understood it
        ({"problem": {"fits": True, "said": "they find the shortest path"}}, "word for word"),
        ({"problem": {"fits": True, "said": ""}}, "word for word"),
        ({"difference": {"fits": "yes", "said": "needs far fewer dots"}}, "true or false"),
        ({"sides": FITS["sides"][:1]}, "First, Second"),
        ({"puzzles": [{"real": True}]}, "0 entries"),
        ({"difference": {"fits": False, "said": ""}}, '"complaint" has to say'),
        ({"more": 1}, "exactly these names"),
    ],
)
def test_a_comparison_has_to_show_what_it_says(other: dict[str, Any], says: str) -> None:
    with pytest.raises(NotRight, match=says):
        read_compared(compared(**other), SAW, NAMES)


def test_copied_words_may_have_other_marks() -> None:
    said = {"problem": {"fits": True, "said": "“Looks for the shortest way” … from one dot"}}
    assert read_compared(compared(**said), SAW, NAMES).complaint == ""


def test_with_one_approach_there_is_no_difference() -> None:
    alone = read_seen(seen(sides=SEES["sides"][:1], difference=""), 1)
    answer = compared(sides=FITS["sides"][:1], difference={"fits": True, "said": ""})
    assert read_compared(answer, alone, NAMES[:1]).complaint == ""


def test_both_requests_one_after_the_other() -> None:
    async def work() -> None:
        judges, approved = Judges(UNCLEAR), approved_of("route")
        saw = await look(judges, plan_of("route"), approved)
        found = await compare(judges, saw, approved, LINES, PAPERS)
        assert judges.jobs == ["look", "compare"] and "Dijkstra" in found.complaint
        assert len(judges.questions[0].pictures) in {1, SIX}

    asyncio.run(work())


def test_a_model_without_eyes_says_so() -> None:
    assert FREE.pictures == 0 and Model("any").pictures == 0


# ------------------------------------------------ drawings that are unclear on purpose


@pytest.mark.parametrize("name", DRAWINGS)
def test_plain_checks_cant_tell_if_a_drawing_is_clear(name: str) -> None:
    """Every number is right in all of them. So only somebody who looks can find what is wrong with the unclear ones."""
    drawing = DRAWINGS[name]()
    approved = approved_of(drawing.concept)
    assert asyncio.run(trouble(drawing.plan, approved)) == []
    shown = [{"name": task.name, "record": record} for task, record in approved]
    assert asyncio.run(pictures.compared(drawing.plan, shown)).mistakes == []
    assert (drawing.wrong == "") == (name in GOOD)


# ------------------------------------------------ with real models

SAVED = sorted(LOOKS.glob("*/*.json"))


@pytest.mark.parametrize("file", SAVED, ids=lambda file: f"{file.parent.name}-{file.stem}")
def test_what_a_real_model_saw_is_still_read_the_same(file: Path) -> None:
    saved, concept = json.loads(file.read_text("utf-8")), DRAWINGS[file.stem]().concept
    sides = len(approved_of(concept))
    assert read_seen(json.dumps(saved["seen"]), sides) == saved["seen"]
    if "compared" in saved:
        assert judged_again(saved, concept) == saved["complaint"]
