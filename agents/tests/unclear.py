"""Drawings that the plain checks let through: good ones, and ones that were made unclear or misleading on purpose."""

import json
from collections.abc import Callable
from typing import Any, NamedTuple

from paperplay_agents.formats import Named
from tests.artist_live import ARTIST
from tests.saved import KNOWN


class Drawing(NamedTuple):
    concept: str
    plan: Named
    # What somebody has to stumble over. Empty for a good one
    wrong: str = ""


def by_hand(concept: str) -> Named:
    plan: Named = json.loads((KNOWN / concept / "plan.json").read_text("utf-8"))
    return plan


def by_a_model(concept: str) -> Named:
    """The last plan of the real Artist for this concept, which is the one that passed."""
    last = sorted(ARTIST.glob(f"{concept}-*.json"))[-1]
    plan: Named = json.loads(json.loads(last.read_text("utf-8"))["plan"])
    return plan


def _but(concept: str, **changes: Any) -> Named:  # noqa: ANN401 - whatever a plan can hold
    return {**by_hand(concept), **changes}


def _another_question() -> Named:
    return _but("route", problem="A small memory is full. Which page has to make room?", shapes="Each dot is a page.")


def _says_the_opposite() -> Named:
    plan = _but("route", number={"from": "count", "one": "place left", "many": "places left"})
    return {**plan, "say": {**plan["say"], "check": "{place} is out of reach."}}


def _says_nothing() -> Named:
    plan = by_hand("next-word")
    parts = [{name: value for name, value in part.items() if name != "label"} for part in plan["parts"]]
    say = {kind: "One more." for kind in plan["say"]}
    return {**plan, "problem": "How does it go on?", "shapes": "Each bar is a bar.", "parts": parts, "say": say}


def _hides_the_answer() -> Named:
    """The way is never shown, so nobody sees what was found."""
    plan = by_hand("route")
    end = [{"part": "place-*", "colour": "rejected"}]
    say = {**plan["say"], "finish": "That's all."}
    return {**plan, "looks": {**plan["looks"], "finish": end}, "say": say}


def _a_percentage_of_something_else() -> Named:
    plan = _but("birds", problem="Some birds are tired. How many of them sleep?", shapes="Each arrow is a bird.")
    say = {kind: "{count} birds are asleep." for kind in plan["say"]}
    return {**plan, "say": say, "number": {"from": "count", "percent": "asleep"}}


def _means_the_wrong_thing() -> Named:
    return _but("next-word", shapes="Each bar is a runner, and a longer bar is a faster one.")


GOOD: dict[str, Callable[[], Drawing]] = {
    **{f"{one}-by-hand": lambda one=one: Drawing(one, by_hand(one)) for one in ("route", "next-word", "birds")},
    **{f"{one}-by-a-model": lambda one=one: Drawing(one, by_a_model(one)) for one in ("route", "next-word", "birds")},
}
UNCLEAR: dict[str, Callable[[], Drawing]] = {
    "another-question": lambda: Drawing("route", _another_question(), "The words are about a memory, and it's a map."),
    "the-opposite": lambda: Drawing("route", _says_the_opposite(), "It counts places that were reached as left."),
    "no-words": lambda: Drawing("next-word", _says_nothing(), "Nothing says what the bars are."),
    "no-answer": lambda: Drawing("route", _hides_the_answer(), "The way that was found is never shown."),
    "asleep": lambda: Drawing("birds", _a_percentage_of_something_else(), "No bird sleeps. They fly the same way."),
    "runners": lambda: Drawing("next-word", _means_the_wrong_thing(), "The bars have words on them, and no runners."),
}
DRAWINGS = {**GOOD, **UNCLEAR}
