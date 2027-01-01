"""Are the tests sharp enough? Puts small mistakes into code that passed, and looks which ones the tests don't notice.

There's no AI in here. A changed program that does exactly the same as before proves nothing, so only those count that
do something else and are accepted all the same. This is known as mutation testing.
"""

import random
import re
import time
from collections.abc import Iterator
from typing import NamedTuple

from paperplay_agents.checks import Amount, check
from paperplay_agents.formats import Named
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


class Mutant(NamedTuple):
    """The code with one small mistake in it."""

    code: str
    line: int
    before: str
    after: str

    def says(self) -> str:
        return (
            f"Line {self.line}: {self.before} became {self.after}"
            if self.after
            else f"Line {self.line} is left out: {self.before}"
        )


class Sharpness(NamedTuple):
    """How many changed programs did something else, and the ones among them that the tests accepted."""

    tried: int
    missed: tuple[Mutant, ...]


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
    cases = [shown, *(Case(one["example"], one["settings"], one.get("seed", 1)) for one in sheet["worked"])]
    before = await run(sheet["approach"], code, cases)
    tried, missed, lines = 0, list[Mutant](), set[int]()
    for one in every:
        if tried >= most or time.monotonic() - start > seconds:
            break
        # One missed mistake in a line says enough about it
        if one.line in lines or not _differs(before, await run(sheet["approach"], one.code, cases)):
            continue
        tried += 1
        if (await check(sheet, one.code, EACH)).state == "passed":
            missed.append(one)
            lines.add(one.line)
    return Sharpness(tried, tuple(missed))


def _differs(before: list[Ran], after: list[Ran]) -> bool:
    """A program that stops with an error is no small mistake, so it doesn't count."""
    return all(ran.record for ran in after) and any(a.record != b.record for a, b in zip(before, after, strict=True))
