"""The Checker's tools: they run the tests for one approach, and say what's wrong with its code. There's no AI in here.

The tests come as a TestSheet, whose form is in definitions.json. It has four sources: worked examples, rules that must
always hold, a slow and simple version to compare with, and many random examples. All code runs in the sandbox, the
test's own code too. Here it's only decided who's at fault, and what the Builder gets to read.
"""

import json
import math
import random
import time
from collections.abc import Awaitable, Callable, Iterator
from contextlib import aclosing
from itertools import count
from typing import Literal, NamedTuple

from paperplay_agents.formats import Json, Named
from paperplay_agents.sandbox import SandboxBroken, run_tests

# Characters of a value in a complaint, and of an example. A larger example doesn't help anybody
MOST_SHOWN = 400
MOST_EXAMPLE = 1500
# Different complaints at once. With more, a Builder tends to repair one thing and break another
MOST_COMPLAINTS = 3
# Two numbers are the same if they differ by less than this, for each 1 of their size
CLOSE = 1e-6


class Amount(NamedTuple):
    """How many random examples to try. After the seconds, it stops as soon as there were at least so many.

    After "longest", it stops in any case. The fewest examples have to be done by then, or nobody can say much.
    """

    most: int = 1000
    least: int = 100
    seconds: float = math.inf
    longest: float = math.inf
    fewest: int = 20


# Code that does nothing, so only the tests themselves can go wrong
NO_METHOD = "function method() { throw new Error('there is no method yet'); }"

ON_GITHUB = Amount()
# Several approaches wait for each other there, because only one sandbox fits into the memory
ON_THE_SERVER = Amount(seconds=60, longest=300)


class Complaint(NamedTuple):
    """One thing that's wrong with the code, with the smallest example that shows it."""

    says: str
    example: Named
    settings: Named
    seed: int
    expected: Json
    got: Json
    times: int = 1
    # Which test found it: the name of its function, or a name such as "worked 1" or "time"
    test: str = ""

    def text(self, tried: int) -> str:
        """For the Builder, in plain sentences."""
        example = json.dumps(self.example, ensure_ascii=False)
        size = f"an example of {len(example)} characters, which is too long to show"
        where = f"the example {example}" if len(example) <= MOST_EXAMPLE else size
        settings = f" and the settings {json.dumps(self.settings, ensure_ascii=False)}" if self.settings else ""
        return (
            f"{self.says} Expected: {shown(self.expected)}. Got: {shown(self.got)}. "
            f"This was with {where}{settings}, and random numbers from the seed {self.seed}. "
            f"It went wrong in {self.times} of {tried} examples."
        )


class Verdict(NamedTuple):
    """Either the code passed, or it failed, or the tests themselves are broken and say nothing about the code."""

    state: Literal["passed", "failed", "broken"]
    complaints: tuple[Complaint, ...] = ()
    # For whoever wrote the tests. A test that stopped with an error may be wrong, or the record it read was
    trouble: tuple[str, ...] = ()
    # Examples that were tried, how many of them were random, and how many were compared with the slow version
    tried: int = 0
    random: int = 0
    compared: int = 0
    # Which examples went wrong, counted from 0
    wrong: tuple[int, ...] = ()

    def texts(self) -> list[str]:
        """What the Builder gets to read."""
        return [complaint.text(self.tried) for complaint in self.complaints]


type Watch = Callable[[int], Awaitable[None]]


class _TestIsWrong(Exception):
    """What's wrong with the test itself, in one plain sentence."""


async def check(
    sheet: Named, code: str, amount: Amount = ON_THE_SERVER, start: int = 1, watch: Watch | None = None
) -> Verdict:
    """Tests one approach's code. "sheet" has to be read with formats.read_sheet() first.

    "watch" hears after each example how many there were.
    """
    worked = sheet["worked"]
    asked = [{"example": one["example"], "settings": one["settings"], "seed": one.get("seed", 1)} for one in worked]
    sizes = _sizes(sheet, start)
    asked += [{"sizes": next(sizes), "seed": start + i} for i in range(amount.most)]
    job = {
        "approach": sheet["approach"],
        "method": code,
        "tests": sheet["code"],
        "rules": [rule["test"] for rule in sheet["rules"]],
        "questions": asked,
    }
    if "slow" in sheet:
        job["slow"] = {"test": sheet["slow"]["test"], "upTo": sheet["slow"]["upTo"]}

    found = _Found(sheet)
    began = 0.0
    try:
        async with aclosing(run_tests(job)) as examples:
            async for tested in examples:
                # Waiting for the sandbox doesn't count. Others may be in it before
                began = began or time.monotonic() - tested.get("seconds", 0)
                found.add(tested, asked[found.tried])
                if watch:
                    await watch(found.tried)
                took = time.monotonic() - began
                # Code that failed already doesn't get better with more examples
                if took > amount.seconds and (found.random >= amount.least or found.complaints):
                    break
                if took > amount.longest:
                    if found.random < amount.fewest:
                        found.takes_too_long(tested, took, amount.fewest)
                    break
        found.at_the_end()
    except _TestIsWrong as wrong:
        return Verdict("broken", (), (str(wrong),), found.tried, found.random, found.compared)
    counts = (found.tried, found.random, found.compared)
    return Verdict(
        "failed" if found.complaints else "passed", found.worst(), found.trouble(), *counts, tuple(found.wrong)
    )


async def try_out(sheet: Named) -> str:
    """Looks for mistakes in the tests before there's any code to test. Gives back the first one, or nothing."""
    found = await check(sheet, NO_METHOD, Amount(20, 20))
    return found.trouble[0] if found.state == "broken" else ""


def _sizes(sheet: Named, start: int) -> Iterator[Named]:
    """How large each random example shall be: the smallest, the largest, and then all kinds, more often small ones.

    Small examples find most mistakes, are quick, and are easy to understand in a complaint.
    """
    dice = random.Random(start)  # noqa: S311
    small = {one["list"]: one["most"] for one in sheet.get("slow", {}).get("upTo", [])}
    for i in count():
        # Every other one is small enough for the slow version
        most = small if i % 2 else {}
        lists = {
            one["list"]: _between(
                one["least"],
                min(one["most"], most.get(one["list"], math.inf)) if i > 1 else one["most"],
                True,
                i if i < 2 else dice.random() ** 1.5,
            )
            for one in sheet["limits"]
        }
        # And now and then, the settings are at an edge
        settings = {
            one["setting"]: _between(
                one["least"],
                one["most"],
                one["whole"],
                i if i < 2 else dice.choice((0, 1)) if i % 6 == 5 else dice.random(),
            )
            for one in sheet["settings"]
        }
        yield {**lists, **settings}


def _between(least: float, most: float, whole: bool, share: float) -> float:
    """The least for the share 0, the most for 1, and evenly in between."""
    if whole:
        return int(least) + min(int(most - least), int((most - least + 1) * share))
    # Rounding must not lead over the edge
    return min(max(round(least + (most - least) * share, 4), least), most)


class _Found:
    """Collects what went wrong, each thing once."""

    def __init__(self, sheet: Named) -> None:
        self.sheet = sheet
        self.complaints: dict[str, Complaint] = {}
        self.stopped: dict[str, tuple[int, str]] = {}
        self.different: set[str] = set()
        self.wrong: list[int] = []
        self.tried = self.random = self.compared = 0
        # Seconds that the method itself needed
        self.busy = 0.0

    def add(self, tested: Named, asked: Named) -> None:
        if "broken" in tested:
            says = str(tested["broken"])
            if says.startswith("make: ") and "sizes" in asked:
                # Most often two sizes don't go together, such as two places with ten roads between them
                says += f" It was asked for {json.dumps(asked['sizes'])}. If that isn't possible, it has to come close."
            raise _TestIsWrong(says)
        self.busy += tested["seconds"]
        seed = asked["seed"]
        worked = self.sheet["worked"]
        known = worked[self.tried] if self.tried < len(worked) else None
        self.tried += 1
        if not known:
            self.random += 1
            self._keeps_the_limits(tested)
        if "slow" in tested:
            self.compared += 1
            if not isinstance(tested["slow"], dict) or not tested["slow"]:
                raise _TestIsWrong(
                    f"{self.sheet['slow']['test']}: it has to give back an object with values of the result."
                )
            if known and _apart(known["result"], tested["slow"], both=True):
                raise _TestIsWrong(
                    f"The slow version and a worked example don't agree. {known['says']} "
                    f"Worked: {shown(known['result'])}. Slow: {shown(tested['slow'])}."
                )
        method = tested["method"]
        if "why" in method:
            self._method_stopped(tested, seed)
            return
        if known:
            self._compare(f"worked {self.tried}", known["says"], known["result"], tested, seed)
        for rule, said in zip(self.sheet["rules"], tested["rules"], strict=True):
            self._rule(rule, said, tested, seed)
        if "slow" in tested:
            says = f"The result has to be the same as from a slow and simple way. {self.sheet['slow']['says']}"
            self._compare("slow", says, tested["slow"], tested, seed)

    def at_the_end(self) -> None:
        # A maker that always gives the same example would let nearly everything pass
        if self.random >= 20 and len(self.different) < self.random / 4:
            raise _TestIsWrong(f"make: only {len(self.different)} of its {self.random} examples are different.")
        if "slow" in self.sheet and self.random >= 20 and self.compared == 0:
            raise _TestIsWrong("make: none of its examples was small enough for the slow version.")

    def takes_too_long(self, tested: Named, took: float, fewest: int) -> None:
        """Right, but too slow to be tested well, and so for a phone too. Or it's the tests that are slow."""
        if self.busy < took / 2:
            raise _TestIsWrong(f"The tests take too long: {self.random} examples in {took:.0f} seconds.")
        says = (
            "The code has to be quick, so that many examples can be tried. Look for work that it does again and again."
        )
        self._complain(
            "time", says, f"at least {fewest} examples in that time", f"only {self.random}", tested, self.tried
        )

    def worst(self) -> tuple[Complaint, ...]:
        """The ones with the smallest examples first, because those are the easiest to understand."""
        return tuple(sorted(self.complaints.values(), key=_weight)[:MOST_COMPLAINTS])

    def trouble(self) -> tuple[str, ...]:
        return tuple(f"{name} stopped {times} times. {error}" for name, (times, error) in self.stopped.items())

    def _keeps_the_limits(self, tested: Named) -> None:
        example, settings = tested["example"], tested["settings"]
        self.different.add(json.dumps([example, settings], sort_keys=True))
        for limit in self.sheet["limits"]:
            name, value = limit["list"], example.get(limit["list"])
            if not isinstance(value, list):
                raise _TestIsWrong(f'make: its example has no list called "{name}".')
            if not limit["least"] <= len(value) <= limit["most"]:
                allowed = f"{limit['least']:g} to {limit['most']:g}"
                raise _TestIsWrong(
                    f'make: its example has {len(value)} entries in "{name}", and {allowed} are allowed.'
                )
        for one in self.sheet["settings"]:
            name, value = one["setting"], settings.get(one["setting"])
            if not _is_number(value):
                raise _TestIsWrong(f'make: it gave no number for the setting "{name}".')
            if not one["least"] <= value <= one["most"] or (one["whole"] and value != int(value)):
                raise _TestIsWrong(f'make: it gave {value} for the setting "{name}", which isn\'t allowed.')

    def _method_stopped(self, tested: Named, seed: int) -> None:
        why, problems = tested["method"]["why"], tested["method"]["problems"]
        if why == "sandbox":
            raise SandboxBroken(" ".join(problems))
        says = {
            "time": "The code has to come to an end with every example.",
            "memory": "The code has to get by with little memory.",
            "error": "The code has to work with every example, without an error.",
        }.get(why, "The code has to record its steps in the agreed form.")
        self._complain(why, says, "a full record", " ".join(problems[:3]), tested, seed)

    def _rule(self, rule: Named, said: Named, tested: Named, seed: int) -> None:
        name = rule["test"]
        if "error" in said:
            times, first = self.stopped.get(name, (0, said["error"]))
            self.stopped[name] = (times + 1, first)
            # Most often something is missing in the record. If it's the test after all, "trouble" says so too
            got = f"The test for it couldn't read the record. {said['error']}"
            self._complain(name, rule["says"], "a record in the agreed form", got, tested, seed)
            return
        value = said["value"]
        if value is None:
            return
        if not isinstance(value, dict) or value.keys() != {"expected", "got"}:
            raise _TestIsWrong(f"{name}: it has to give back nothing, or {{ expected, got }}. It gave {shown(value)}.")
        if _near(value["expected"], value["got"]):
            raise _TestIsWrong(f"{name}: it complains, but what it expected is what it got: {shown(value['got'])}.")
        self._complain(name, rule["says"], value["expected"], value["got"], tested, seed)

    def _compare(self, name: str, says: str, wanted: Named, tested: Named, seed: int) -> None:
        result = tested["method"]["result"]
        wrong = _apart(wanted, result)
        if wrong:
            got = {key: result.get(key) for key in wrong}
            self._complain(name, says, {key: wanted[key] for key in wrong}, got, tested, seed)

    def _complain(self, name: str, says: str, expected: Json, got: Json, tested: Named, seed: int) -> None:
        new = Complaint(says, tested["example"], tested["settings"], seed, expected, got, test=name)
        old = self.complaints.get(name)
        best = min(old, new, key=_weight) if old else new
        self.complaints[name] = best._replace(times=old.times + 1 if old else 1)
        if self.tried - 1 not in self.wrong[-1:]:
            self.wrong.append(self.tried - 1)


def _weight(complaint: Complaint) -> int:
    return len(json.dumps([complaint.example, complaint.settings]))


def _apart(wanted: Named, result: Named, *, both: bool = False) -> list[str]:
    """The names whose values differ. With "both", a name that only one of them has doesn't count."""
    return [
        name
        for name, value in wanted.items()
        if not (both and name not in result) and not _near(value, result.get(name))
    ]


def _is_number(value: Json) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _near(a: Json, b: Json) -> bool:
    if _is_number(a) and _is_number(b):
        return bool(abs(a - b) <= CLOSE * max(1, abs(a), abs(b)))
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(_near(one, other) for one, other in zip(a, b, strict=True))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(_near(a[name], b[name]) for name in a)
    return type(a) is type(b) and bool(a == b)


def shown(value: Json) -> str:
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
    text = text.strip().removesuffix(".")
    return f"{text[:MOST_SHOWN]}..." if len(text) > MOST_SHOWN else text
