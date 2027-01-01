"""Does a setting change who wins? Runs every approach at each sensible value of a setting. No AI is needed for that.

A single run can show the wrong winner, so a visual says it if a setting decides. Only what was tried here is offered.
"""

from collections.abc import Mapping, Sequence
from itertools import pairwise
from typing import Literal, NamedTuple

from paperplay_agents.formats import Named
from paperplay_agents.sandbox import Case, run

# The winner has to be better by more than this part of the number, or it's even
EVEN = 1e-9
MOST_SETTINGS = 2
FEWEST_VALUES = 3


class Try(NamedTuple):
    """A setting that could change the winner, with a few sensible values that go up."""

    setting: str
    name: str
    values: tuple[float, ...]
    unit: str = ""


class Tried(NamedTuple):
    """How each approach did at each value. None if its code gave no record there."""

    about: Try
    numbers: dict[str, tuple[float | None, ...]]
    # The id of the winner at each value, or nothing if it's even
    wins: tuple[str, ...]

    @property
    def changes(self) -> bool:
        return len({one for one in self.wins if one}) > 1


async def try_settings(
    codes: Mapping[str, str], shown: Case, tries: Sequence[Try], better: Literal["less", "more"]
) -> list[Tried]:
    """Only for code that passed its tests already. Each setting moves alone, and all others stay as they're shown."""
    found = []
    for one in tries[:MOST_SETTINGS]:
        cases = [shown._replace(settings={**shown.settings, one.setting: value}) for value in one.values]
        numbers: dict[str, tuple[float | None, ...]] = {}
        for approach, code in codes.items():
            ran = await run(approach, code, cases)
            # The number that the visual compares is the count of the last step
            numbers[approach] = tuple(way.record["steps"][-1]["count"] if way.record else None for way in ran)
        # A value with which one of them doesn't work isn't a sensible one
        good = [i for i in range(len(cases)) if all(all_of[i] is not None for all_of in numbers.values())]
        kept = {approach: tuple(all_of[i] for i in good) for approach, all_of in numbers.items()}
        about = one._replace(values=tuple(one.values[i] for i in good))
        wins = tuple(_winner({name: all_of[i] or 0 for name, all_of in kept.items()}, better) for i in range(len(good)))
        found.append(Tried(about, kept, wins))
    return found


def _winner(numbers: Mapping[str, float], better: Literal["less", "more"]) -> str:
    sign = 1 if better == "less" else -1
    ranked = sorted(numbers, key=lambda name: sign * numbers[name])
    if len(ranked) < 2:
        return ""
    first, second = (numbers[name] for name in ranked[:2])
    return "" if abs(first - second) <= EVEN * max(1, abs(first), abs(second)) else ranked[0]


def movable(tried: Sequence[Tried], names: Mapping[str, str]) -> list[Named]:
    """For the visual: only settings that change the winner, each with one line that says so."""
    return [
        {
            "setting": one.about.setting,
            "name": one.about.name,
            "values": list(one.about.values),
            "wins": list(one.wins),
            "line": says(one, names),
        }
        for one in tried
        if one.changes and len(one.about.values) >= FEWEST_VALUES
    ]


def says(tried: Tried, names: Mapping[str, str]) -> str:
    """Names the setting and the value where the winner changes."""
    about, wins = tried.about, tried.wins
    decided = [(value, winner) for value, winner in zip(about.values, wins, strict=True) if winner]
    turns = [(later[0], later[1]) for earlier, later in pairwise(decided) if earlier[1] != later[1]]
    if len(turns) != 1:
        return f"{about.name} decides who wins."
    value, winner = turns[0]
    unit = f" {about.unit}" if about.unit else ""
    # A visual allows 90 characters for a line
    line = f"{about.name}: from {value:g}{unit} on, {names[winner]} wins."
    return line if len(line) <= 90 else f"{about.name} decides who wins."
