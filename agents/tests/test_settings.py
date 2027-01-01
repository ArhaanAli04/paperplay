"""Traffic lights, where the shortest green light is known to change the winner, and small made-up cases."""

import asyncio
import json

import pytest

from paperplay_agents.formats import read_visual
from paperplay_agents.nodes import ROOT
from paperplay_agents.sandbox import Case
from paperplay_agents.settings import Tried, Try, movable, says, try_settings

TRAFFIC = ROOT / "tests" / "settings" / "traffic"
ABOUT = json.loads((TRAFFIC / "about.json").read_text("utf-8"))
NAMES = {one["id"]: one["name"] for one in ABOUT["approaches"]}
GREEN = ABOUT["tries"][0]
GREEN = Try(GREEN["setting"], GREEN["name"], tuple(GREEN["values"]), GREEN["unit"])


def traffic() -> list[Tried]:
    codes = {name: (TRAFFIC / f"{name}.js").read_text("utf-8") for name in NAMES}
    shown = Case(json.loads((TRAFFIC / "example.json").read_text("utf-8")), {"shortestGreen": 5}, 1)
    return asyncio.run(try_settings(codes, shown, [GREEN], ABOUT["number"]["better"]))


def test_the_shortest_green_light_changes_the_winner() -> None:
    [found] = traffic()
    # Worked out before by another program, with the same cars
    assert found.numbers == {"planned": (16.5, 16.5, 16.5, 16.5, 19.4), "longest-queue": (23.3, 12.9, 13.4, 13.8, 17)}
    assert found.wins == ("planned", *["longest-queue"] * 4)
    [entry] = movable([found], NAMES)
    assert entry["line"] == "Shortest green light: from 8 seconds on, Longest queue first wins."
    assert entry["values"] == [5, 8, 10, 15, 20]


def test_a_visual_keeps_it() -> None:
    visual = json.loads((ROOT / "tests" / "formats" / "good" / "four-places.visual.json").read_text("utf-8"))
    numbers: dict[str, tuple[float | None, ...]] = {"dijkstra": (1, 2, 3), "a-star": (2, 2, 2)}
    bends = Tried(Try("bends", "Bends", (0, 1, 2)), numbers, ("dijkstra", "", "a-star"))
    visual["movable"] = movable([bends], {"dijkstra": "Dijkstra", "a-star": "A*"})
    for approach in visual["approaches"]:
        approach["record"]["settings"] = {"bends": 1}
    kept = read_visual(json.dumps(visual))["movable"][0]
    assert kept["line"] == "Bends: from 2 on, A* wins."


# ------------------------------------------------ made-up code

ONE = "function method(example, { x, y }, record) { const n = NUMBER; record('end', { n }, n); return { n }; }"


def made(first: str, second: str, *tries: Try, better: str = "less") -> list[Tried]:
    codes = {"a": ONE.replace("NUMBER", first), "b": ONE.replace("NUMBER", second)}
    shown = Case({"list": [1]}, {"x": 1, "y": 1}, 1)
    return asyncio.run(try_settings(codes, shown, tries, "less" if better == "less" else "more"))


X = Try("x", "X", (1, 2, 3))


def test_a_setting_that_changes_nothing_isnt_offered() -> None:
    found = made("x", "x + 1", X)
    assert found[0].wins == ("a", "a", "a")
    assert movable(found, {"a": "A", "b": "B"}) == []


def test_more_can_be_better_and_even_is_even() -> None:
    assert made("x", "2", X, better="more")[0].wins == ("b", "", "a")
    assert made("x", "2", X)[0].wins == ("a", "", "b")


def test_each_setting_moves_alone_and_at_most_two_are_tried() -> None:
    found = made("x + 10 * y", "12", X, Try("y", "Y", (0, 1, 2)), Try("x", "X again", (1, 2, 3)))
    assert [one.numbers["a"] for one in found] == [(11, 12, 13), (1, 11, 21)]


def test_a_value_that_breaks_the_code_isnt_offered() -> None:
    found = made(
        "x", "(() => { if (x === 2) throw new Error('no'); return 3 - x; })()", X._replace(values=(0, 1, 2, 3))
    )
    assert found[0].about.values == (0, 1, 3)
    # With too few values left, there's nothing to move
    few = made("x", "(() => { if (x === 2) throw new Error('no'); return 3 - x; })()", X)
    assert few[0].changes
    assert movable(few, {"a": "A", "b": "B"}) == []


@pytest.mark.parametrize(
    ("wins", "line"),
    [
        (("a", "b", "a"), "X decides who wins."),
        (("a", "", "b"), "X: from 3 on, B wins."),
        (("", "b", "a"), "X: from 3 on, A wins."),
    ],
)
def test_the_line_names_the_value_if_the_winner_changes_once(wins: tuple[str, ...], line: str) -> None:
    assert says(Tried(X, {}, wins), {"a": "A", "b": "B"}) == line


def test_a_line_is_never_too_long() -> None:
    long = Tried(X._replace(name="n" * 40), {}, ("a", "a", "b"))
    assert len(says(long, {"a": "A", "b": "B" * 40})) <= 90
