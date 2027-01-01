"""Are the tests sharp enough? Puts small mistakes into code that passed, and looks which ones the tests don't notice.

What the tests miss is only told by its effect: which fact of which step can change without any complaint. Nobody gets
to see the code, because whoever writes tests would copy it, and then they'd say that it's right whatever it does.

There's no AI in here. A changed program that does exactly the same as before proves nothing, so only those count that
do something else and are accepted all the same. This is known as mutation testing.
"""

import json
import random
import re
import time
from collections.abc import Iterator
from typing import NamedTuple

from paperplay_agents.checks import Amount, check
from paperplay_agents.formats import Json, Named
from paperplay_agents.sandbox import Case, Ran, run

# Each pattern with what goes in its place. They need the spaces that models put around signs
SWAPS = (
    (re.compile(r" \+ "), " - "),
    (re.compile(r" - "), " + "),
    (re.compile(r" \* "), " / "),
    (re.compile(r" \+= "), " -= "),
    (re.compile(r" -= "), " += "),
    (re.compile(r" < "), " > "),
    (re.compile(r" > "), " < "),
    (re.compile(r" <= "), " > "),
    (re.compile(r" >= "), " < "),
    (re.compile(r" === "), " !== "),
    (re.compile(r" !== "), " === "),
    (re.compile(r" && "), " || "),
    (re.compile(r" \|\| "), " && "),
    (re.compile(r"\bMath\.min\("), "Math.max("),
    (re.compile(r"\bMath\.max\("), "Math.min("),
    (re.compile(r"\bMath\.sin\("), "Math.cos("),
)
# One whole line that only changes a value
SETS = re.compile(r"^\s*[\w.\[\]]+ [+-]?= [^;{]*;\s*$")
# A few random examples are enough, because a mistake that matters shows often
EACH = Amount(25, 25)
# Characters of an example that is shown, changes that are named, and values of a list that stay together
MOST_EXAMPLE = 700
MOST_CHANGES = 8
MOST_TOGETHER = 3


class Mutant(NamedTuple):
    """The code with one small mistake in it."""

    code: str
    line: int
    before: str
    after: str


class Missed(NamedTuple):
    """A mistake that no test noticed, told only by what it changes in the record."""

    mutant: Mutant
    says: str


class Sharpness(NamedTuple):
    """How many changed programs did something else, and the ones among them that the tests accepted."""

    tried: int
    missed: tuple[Missed, ...]

    @property
    def share(self) -> float:
        """Which part of the mistakes got through, from 0 to 1."""
        return len(self.missed) / max(self.tried, 1)


def mutants(code: str) -> Iterator[Mutant]:
    """Every small mistake that this file knows, in the order of the code."""
    lines = code.split("\n")
    for i, line in enumerate(lines):
        # A comment isn't run, and a change to the recorded facts is easy to notice
        if line.strip().startswith(("//", "*", "/*")):
            continue
        changed = [
            line[: found.start()] + new + line[found.end() :] for old, new in SWAPS for found in old.finditer(line)
        ]
        if SETS.match(line):
            changed.append("")
        for after in changed:
            whole = "\n".join([*lines[:i], after, *lines[i + 1 :]])
            yield Mutant(whole, i + 1, line.strip(), after.strip())


async def sharpness(sheet: Named, code: str, shown: Case, most: int = 24, seconds: float = 60) -> Sharpness:
    """Tries so many mistakes, spread over the whole code. It stops early when the time is over."""
    start = time.monotonic()
    every = list(mutants(code))
    # The same code always gets the same mistakes
    random.Random(1).shuffle(every)  # noqa: S311
    worked = [Case(one["example"], one["settings"], one.get("seed", 1)) for one in sheet["worked"]]
    # The small ones first, because a difference is easier to understand there
    cases = [*worked, shown]
    before = await run(sheet["approach"], code, cases)
    tried, missed, lines = 0, list[Missed](), set[int]()
    for one in every:
        if tried >= most or time.monotonic() - start > seconds:
            break
        # One missed mistake in a line says enough about it
        if one.line in lines:
            continue
        says = _difference(before, await run(sheet["approach"], one.code, cases))
        if not says:
            continue
        tried += 1
        if (await check(sheet, one.code, EACH)).state == "passed":
            missed.append(Missed(one, says))
            lines.add(one.line)
    return Sharpness(tried, tuple(missed))


def _difference(before: list[Ran], after: list[Ran]) -> str:
    """The first thing that's different in the records, in one sentence. Nothing if they're all the same."""
    # A program that stops with an error is no small mistake, so it doesn't count
    if not all(ran.record for ran in (*before, *after)):
        return ""
    for old, new in zip(before, after, strict=True):
        if old.record and new.record and old.record != new.record:
            return _told(old.record, new.record)
    return ""


def _told(old: Named, new: Named) -> str:
    example = json.dumps(old["example"], ensure_ascii=False)
    settings = f" and the settings {json.dumps(old['settings'], ensure_ascii=False)}" if old["settings"] else ""
    where = f"With the example {example}{settings}, " if len(example) <= MOST_EXAMPLE else "With a large example, "
    if len(old["steps"]) != len(new["steps"]):
        return f"{where}there are {len(new['steps'])} steps instead of {len(old['steps'])}."
    for a, b in zip(old["steps"], new["steps"], strict=True):
        if a != b:
            parts = [{name: step[name] for name in ("kind", "facts", "count")} for step in (a, b)]
            return f'{where}step {a["n"]} ("{a["kind"]}") is different: {_listed(*parts)}.'
    return f"{where}only the result is different: {_listed(old['result'], new['result'])}."


def _listed(old: Json, new: Json) -> str:
    changed = list(_changes(old, new))
    # Of a list, the first entry that's different is enough
    entry = changed[0][0].split("]")[0]
    same = [one for one in changed if one[0].split("]")[0] == entry or "]" not in one[0]]
    return "; ".join(f"{name} was {was} and is now {now}" for name, was, now in same[:MOST_CHANGES])


def _changes(old: Json, new: Json, name: str = "") -> Iterator[tuple[str, str, str]]:
    """Every value that isn't the same, with its place."""
    if isinstance(old, dict) and isinstance(new, dict) and old.keys() == new.keys():
        for key in old:
            yield from _changes(old[key], new[key], f"{name}.{key}".lstrip("."))
    elif isinstance(old, list) and isinstance(new, list) and len(old) == len(new) and len(old) > MOST_TOGETHER:
        for i, (one, other) in enumerate(zip(old, new, strict=True)):
            yield from _changes(one, other, f"{name}[{i}]")
    elif old != new:
        yield name, _short(old), _short(new)


def _short(value: Json) -> str:
    """Four digits are enough to see what happened."""
    if isinstance(value, float):
        return f"{value:.4g}"
    if isinstance(value, list):
        return f"[{', '.join(_short(one) for one in value)}]"
    return json.dumps(value, ensure_ascii=False)
