"""The Reviewer's second half: would somebody who knows nothing about the concept understand the drawing?

An AI gets six pictures, from the start, the middle and the end, for the phone and for the laptop. It isn't told what
they are about, and the approaches are only called "First" and "Second" in them. It says what it sees.

Another request, without the pictures, compares that with the papers. Whoever looked can't be led by the right answer,
and whoever knows the right answer can't talk themselves into seeing it. If the two don't fit, the Artist hears why.

The plain checks come before this, in player/review/. They know if a number is right. This one only asks if it's clear.
"""

import json
import re
from collections.abc import Sequence
from typing import Any, NamedTuple, TypedDict

from paperplay_agents import pictures
from paperplay_agents.answers import json_in
from paperplay_agents.artist import Approved
from paperplay_agents.checker import Asks
from paperplay_agents.formats import Named, NotRight
from paperplay_agents.models import JOBS, Question
from paperplay_agents.pictures import Size, Theme, Wanted
from paperplay_agents.prompts import fill
from paperplay_agents.providers import Picture
from paperplay_agents.quoted import Source

# What the approaches are called in the pictures
SIDES = ("First", "Second", "Third", "Fourth")
PARTS = ("at the start", "in the middle", "at the end")
SIZES: tuple[Size, ...] = ("phone", "laptop")
# The app shows its visuals in this one until somebody changes it
THEME: Theme = "dark"
SIX = len(PARTS) * len(SIZES)
# Dots for one pixel. The laptop's pictures are wide enough as they are
SHARP: dict[Size, float] = {"phone": 2, "laptop": 1.25}
MOST_PUZZLES = 5
# Characters of one answer to one question
LONGEST = 900
BEGINS = "Somebody who knows nothing about it looked at six pictures of this drawing, from a phone and from a laptop."


class Side(TypedDict):
    name: str
    does: str


class Seen(TypedDict):
    """What somebody saw who wasn't told anything."""

    about: str
    shapes: str
    sides: list[Side]
    difference: str
    puzzles: list[str]


class Fits(NamedTuple):
    """One thing that somebody should have seen, and the words that show it."""

    what: str
    fits: bool


class Compared(NamedTuple):
    fits: list[Fits]
    # Those that are really wrong in the drawing
    puzzles: list[str]
    # For the Artist. Empty if the drawing is clear
    complaint: str
    # The same for people, in a sentence or two
    says: str = ""


# ---------------------------------------------------------------- the first request: look


async def six(plan: Named, approved: Sequence[Approved], most: int | None = None) -> tuple[Picture, ...]:
    """The start, the middle and the end at both sizes, without the names of the approaches.

    "most" is how many pictures the model takes at once. If that's too few, they're all on one sheet.
    """
    last = max(len(record["steps"]) for _, record in approved)
    # A short film may have no middle
    steps = dict(sorted({(1 + last) // 2: PARTS[1], last: PARTS[2], 1: PARTS[0]}.items()))
    shown = [{"name": SIDES[i], "record": record} for i, (_, record) in enumerate(approved)]
    nameless = without_names(plan, [task.name for task, _ in approved])
    svgs = {
        (size, step): svg
        for size in SIZES
        for step, svg in zip(
            steps,
            await pictures.drawings(nameless, shown, [Wanted(step, size, THEME) for step in steps], SHARP[size]),
            strict=True,
        )
    }
    if len(svgs) > (JOBS["look"].pictures if most is None else most):
        # Nearly as high as it's wide, because a model makes a large picture smaller before it looks
        rows = [[svgs[size, step] for size in SIZES] for step in steps]
        said = "One sheet. On its left is the film on a phone, and on its right is the same film on a laptop. "
        said += f"From top to bottom: {', '.join(steps.values())}."
        return (Picture(said, await pictures.as_png(pictures.sheet(rows))),)
    return tuple(
        [
            Picture(f"Picture {i}: on a {size}, {steps[step]}.", await pictures.as_png(svg))
            for i, ((size, step), svg) in enumerate(svgs.items(), 1)
        ]
    )


def without_names(plan: Named, names: Sequence[str]) -> Named:
    """The plan shouldn't have the name of a method in any text. If it does, whoever looks doesn't get to see it."""

    def hide(text: str) -> str:
        for name, side in zip(names, SIDES, strict=False):
            text = re.sub(rf"(?<![\w{{]){re.escape(name)}(?![\w}}])", side, text)
        return text

    hidden = {
        **plan,
        "problem": hide(plan["problem"]),
        "shapes": hide(plan["shapes"]),
        "say": {kind: hide(sentence) for kind, sentence in plan["say"].items()},
    }
    return hidden


def looking(shown: tuple[Picture, ...], sides: int) -> Question:
    names = " and ".join(f"“{name}”" for name in SIDES[:sides]) if sides < 3 else ", ".join(SIDES[:sides])
    return Question(
        "look",
        fill("reviewer-look-system.md"),
        fill(
            "reviewer-look.md",
            these="These pictures are from one film. First it ran on a phone, and then the same film ran on a laptop."
            if len(shown) > 1
            else "This sheet has pictures from one film, which ran on a phone and on a laptop.",
            sides=f"are {sides} sides, next to each other: {names}." if sides > 1 else f"is only one side: {names}.",
        ),
        pictures=shown,
    )


def read_seen(text: str, sides: int) -> Seen:
    said = _object(json_in(text), {"about", "shapes", "sides", "difference", "puzzles"})
    wrong = [f'"{name}" has to be a text.' for name in ("about", "shapes", "difference") if not _is_text(said[name])]
    wrong += [f'"{name}" is empty.' for name in ("about", "shapes") if said[name] == ""]
    if sides > 1 and said["difference"] == "":
        wrong.append('"difference" is empty, and there is more than one side.')
    if not isinstance(said["puzzles"], list) or not all(_is_text(one) and one.strip() for one in said["puzzles"]):
        wrong.append('"puzzles" has to be a list of texts.')
    names = [one.get("name") if isinstance(one, dict) else None for one in _list(said["sides"])]
    if names != list(SIDES[:sides]):
        wrong.append(f'"sides" has to have these names, in this order: {", ".join(SIDES[:sides])}.')
    elif not all(_is_text(one.get("does")) and one["does"].strip() for one in said["sides"]):
        wrong.append('Each entry of "sides" needs "does", a text.')
    if wrong:
        raise NotRight(wrong)
    return Seen(
        about=_short(said["about"]),
        shapes=_short(said["shapes"]),
        sides=[Side(name=one["name"], does=_short(one["does"])) for one in said["sides"]],
        difference=_short(said["difference"]) if sides > 1 else "",
        puzzles=[_short(one) for one in said["puzzles"][:MOST_PUZZLES]],
    )


async def look(models: Asks, plan: Named, approved: Sequence[Approved], most: int | None = None) -> Seen:
    sides = len(approved)
    answered = await models.ask(looking(await six(plan, approved, most), sides), lambda text: read_seen(text, sides))
    return answered.value


# ---------------------------------------------------------------- the second request: compare


def comparing(seen: Seen, approved: Sequence[Approved], lines: Sequence[str], papers: Sequence[Source]) -> Question:
    """Here the names are known. "lines" says in one line what each approach does, as the Decider wrote it."""
    first = approved[0].task
    parts = [f"The problem: {first.problem}"]
    for (task, record), side, line, paper in zip(approved, SIDES, lines, papers, strict=False):
        steps = record["steps"]
        about = " ".join(part for part in (line, task.facts) if part)
        parts.append(
            f"{side} is {task.name}, from the paper {paper.id}. {about}".strip()
            + f" In this film it takes {len(steps)} steps, and its count at the end is {steps[-1]['count']:g}"
            + (" percent." if record.get("units", {}).get("count") == "percent" else ".")
        )
    parts.append(f"How the film counts and what its steps are:\n{first.one_step}\n{first.form}")
    return Question(
        "compare",
        fill("reviewer-compare-system.md"),
        fill("reviewer-compare.md", truth="\n\n".join(parts), seen=json.dumps(seen, ensure_ascii=False, indent=2)),
        # Two approaches may come from the same paper
        sources=tuple({paper.id: paper for paper in papers}.values()),
    )


def read_compared(text: str, seen: Seen, names: Sequence[str]) -> Compared:
    """Plain code has the last word: it's only clear if everything fits, and if the words that show it are real."""
    said = _object(json_in(text), {"problem", "sides", "difference", "puzzles", "complaint"})
    wrong: list[str] = []
    theirs = _plain(
        " ".join([seen["about"], seen["shapes"], *(one["does"] for one in seen["sides"]), seen["difference"]])
    )

    def fits(where: str, what: str, one: object, alone: bool = False) -> Fits:
        if not isinstance(one, dict) or not isinstance(one.get("fits"), bool) or not _is_text(one.get("said", "")):
            wrong.append(f'{where} needs "fits", true or false, and "said", a text.')
            return Fits(what, False)
        words = _plain(one.get("said", ""))
        if one["fits"] and not alone and not (words and words in theirs):
            wrong.append(f'"said" in {where} has to be copied word for word from what this person wrote.')
        return Fits(what, one["fits"])

    found = [fits('"problem"', "the question", said["problem"])]
    sides = _list(said["sides"])
    if [one.get("name") if isinstance(one, dict) else None for one in sides] != list(SIDES[: len(names)]):
        wrong.append(f'"sides" has to have these names, in this order: {", ".join(SIDES[: len(names)])}.')
    else:
        found += [fits(f'"{side["name"]}"', name, side) for side, name in zip(sides, names, strict=True)]
    found.append(fits('"difference"', "the difference", said["difference"], alone=len(names) == 1))
    judged = _list(said["puzzles"])
    if len(judged) != len(seen["puzzles"]) or not all(isinstance(_field(one, "real"), bool) for one in judged):
        wrong.append(f'"puzzles" has to have {len(seen["puzzles"])} entries, each with "real", true or false.')
        judged = []
    real = [puzzle for puzzle, one in zip(seen["puzzles"], judged, strict=False) if one["real"]]
    clear = all(one.fits for one in found) and not real
    if not _is_text(said["complaint"]) or (not clear and not said["complaint"].strip()):
        wrong.append('"complaint" has to say what somebody failed to see, because not everything fits.')
    if wrong:
        raise NotRight(wrong)
    if clear:
        return Compared(found, real, "")
    return Compared(
        found, real, _complaint(found, real, said["complaint"], names), _named(_short(said["complaint"]), names)
    )


def _complaint(found: Sequence[Fits], puzzles: Sequence[str], why: str, names: Sequence[str]) -> str:
    """In the words that the Artist knows: with the real names, and what wasn't understood first."""
    lost = [one.what for one in found if not one.fits]
    parts = [BEGINS]
    if lost:
        parts.append(f"They couldn't tell this from it: {', '.join(lost)}.")
    parts += [f"They stumbled over this: {puzzle}" for puzzle in puzzles]
    parts.append(_short(why))
    return _named(" ".join(part if part.endswith((".", "!", "?", "”", '"')) else f"{part}." for part in parts), names)


def _named(text: str, names: Sequence[str]) -> str:
    for side, name in zip(SIDES, names, strict=False):
        # Only in quotation marks. Without them, "First" may just be the beginning of a sentence
        text = re.sub(rf"[“\"']{side}[”\"']", name, text)
    return text


async def compare(
    models: Asks, seen: Seen, approved: Sequence[Approved], lines: Sequence[str], papers: Sequence[Source]
) -> Compared:
    names = [task.name for task, _ in approved]
    question = comparing(seen, approved, lines, papers)
    return (await models.ask(question, lambda text: read_compared(text, seen, names))).value


# ---------------------------------------------------------------- reading what they wrote


def _object(text: str, names: set[str]) -> dict[str, Any]:
    said = json.loads(text)
    if not isinstance(said, dict) or set(said) != names:
        raise NotRight([f"The object needs exactly these names: {', '.join(sorted(names))}."])
    return said


def _list(value: object) -> list[Any]:
    return value if isinstance(value, list) else []


def _field(value: object, name: str) -> object:
    return value.get(name) if isinstance(value, dict) else None


def _is_text(value: object) -> bool:
    return isinstance(value, str)


def _short(text: str) -> str:
    text = " ".join(text.split())
    return text if len(text) <= LONGEST else f"{text[: LONGEST - 1].rstrip()}…"


def _plain(text: str) -> str:
    """Only the words, because a model changes quotation marks and full stops when it copies."""
    return " ".join(re.findall(r"[^\W_]+", text.casefold()))
