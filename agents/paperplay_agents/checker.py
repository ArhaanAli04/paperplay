"""The Checker: an agent that writes its own tests for an approach, from the paper, and tests the code with them.

It gets the paper, the task and the code, and never what the Builder thought about it. The tests are written once. If
the code fails, the Checker looks again at who's wrong. Only if it can quote a sentence that its own test goes against
are the tests written anew, and the reason is kept. checks.py runs them, without any AI.
"""

import json
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Any, NamedTuple, Protocol, TypeGuard

from paperplay_agents.answers import code_in, json_in
from paperplay_agents.checks import ON_THE_SERVER, Amount, Complaint, Verdict, Watch, check, try_out
from paperplay_agents.formats import Json, Named, NotRight, read_sheet
from paperplay_agents.models import Answered, Question, Stopped
from paperplay_agents.mutants import Missed, Sharpness, sharpness
from paperplay_agents.prompts import fill
from paperplay_agents.quoted import Source
from paperplay_agents.sandbox import Case
from paperplay_agents.task import Task

# How often the tests may be written in all. After that the approach can't be checked
MOST_WRITTEN = 3
# After the tests were sharpened, they may be mended once more
MOST_SHARPENED = 2
# Missed mistakes that the Checker gets to read
MOST_MISSED = 8
# Mistakes that the tests have to be made for
FEWEST_MISTAKES = 5
# Rules that have to be left when wrong ones are taken out
FEWEST_RULES = 3
# As many as the form allows
MOST_RULES = 12
# Letters of a sentence that says what a test does
MOST_SAID = 200
# Words that a quote needs, so that it says something
SHORTEST_QUOTE = 4
NO_QUOTE = (
    "the quote doesn't stand in the paper or the description like that. Copy a whole sentence word for word. "
    "If there's none, then the test doesn't go against anything."
)


# Stands in the place of a test's name when nothing is wrong, but too much is missed
TOO_WEAK = "all tests together"


class Rewrite(NamedTuple):
    """Why the tests were written again. Kept with the run, so that a person can look at it."""

    # The test that was wrong, or "make" and the like if the tests didn't even run
    test: str
    why: str
    # What it went against, in the words of the paper or of the description
    quote: str = ""


class Judged(NamedTuple):
    """What the Checker says about one dispute."""

    complaint: int
    wrong: str
    why: str
    quote: str


class Checked(NamedTuple):
    """The Checker's word on one version of the code."""

    verdict: Verdict
    # What the Builder gets to read. Nothing if the code passed
    mistakes: tuple[str, ...]


class CantCheck(Exception):
    """The Checker found no tests that hold. So nobody can say if the code is right, and the approach can't be shown."""


class Asks(Protocol):
    """Whoever gets an answer: models.Models, or saved answers in a test."""

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]: ...


@dataclass
class Checker:
    """One for each approach. It keeps its tests for every version of the code."""

    models: Asks
    task: Task
    papers: tuple[Source, ...]
    amount: Amount = ON_THE_SERVER
    # How many small mistakes are put into the first code that passes. With 0, the tests stay as they are
    plant: int = 24
    # Hears how many examples were tried
    watch: Watch | None = None
    sheet: Named | None = None
    rewrites: list[Rewrite] = field(default_factory=list)
    written: int = 0
    _left: int = MOST_WRITTEN
    # The tests before, and how many of the reasons their writer has read
    _last: Named | None = None
    _told: int = 0
    # Did wrong rules have to be taken out, because no try was left?
    _dropped: bool = False
    # Tests that were looked at again and are right. Nobody has to look at them for the next version
    _holds: set[str] = field(default_factory=set)

    def memory(self) -> Named:
        """Everything that it has to know for the next version, as JSON. So it can go on after the server was gone."""
        return {
            "sheet": self.sheet,
            "rewrites": [list(one) for one in self.rewrites],
            "written": self.written,
            "plant": self.plant,
            "left": self._left,
            "last": self._last,
            "told": self._told,
            "dropped": self._dropped,
            "holds": sorted(self._holds),
        }

    def remember(self, memory: dict[str, Any]) -> None:
        """Takes up what an earlier one has written down."""
        self.sheet, self._last = memory["sheet"], memory["last"]
        self.rewrites = [Rewrite(*one) for one in memory["rewrites"]]
        self.written, self.plant, self._left = memory["written"], memory["plant"], memory["left"]
        self._told, self._dropped, self._holds = memory["told"], memory["dropped"], set(memory["holds"])

    async def prepare(self) -> Named:
        """Writes the tests, and mends them until they run. That's possible before there's any code."""
        while self.sheet is None:
            try:
                sheet = await self._write()
            except Stopped as reason:
                # Two answers without the right form count as one of the tries, or a right program would be lost for it.
                # Sharper tests are only nice to have
                if reason.why != "broken" or not self._left or any(one.test == TOO_WEAK for one in self.rewrites):
                    raise
                self.rewrites.append(Rewrite("the tests", reason.says))
                continue
            trouble = await try_out(sheet)
            self._keep(sheet, trouble)
        return self.sheet

    async def check(self, code: str) -> Checked:
        """Tests one version of the code. The first one that passes also tests the tests."""
        found = await self._check(code)
        if found.mistakes or not self.plant:
            return found
        before, sheet = await self._sharpness(code), self.sheet
        if not before.missed:
            self.plant = 0
            return found
        self.rewrites.append(Rewrite(TOO_WEAK, _sharpen(before.missed)))
        self.sheet, self._last, self._left = None, sheet, MOST_SHARPENED
        try:
            again = await self._check(code)
            if again.mistakes:
                return again
            # New tests that hold as a whole and are sharper take over. Otherwise the old ones stay, and the new rules
            # that were right join them, so that nothing that was noticed before gets lost
            if not self._dropped and (await self._sharpness(code)).share < before.share:
                return again
            sheet = _joined(sheet, self.sheet)
        except CantCheck:
            pass
        except Stopped as reason:
            if reason.why != "broken":
                raise
        finally:
            self.plant = 0
        self.sheet = sheet
        return found

    async def _sharpness(self, code: str) -> Sharpness:
        sheet, task = await self.prepare(), self.task
        return await sharpness(sheet, code, Case(task.example, task.settings), self.plant)

    async def _check(self, code: str) -> Checked:
        while True:
            sheet = await self.prepare()
            verdict = await check(sheet, code, self.amount, watch=self.watch)
            if verdict.state == "passed":
                return Checked(verdict, ())
            if verdict.state == "broken":
                self._keep(sheet, verdict.trouble[0])
                continue
            new = [one for one in verdict.complaints if one.test not in self._holds]
            wrong = await self._review(sheet, code, verdict, new) if new else []
            if not wrong:
                return Checked(verdict, tuple(verdict.texts()))
            self.rewrites += wrong
            # Without a try left, the rules that are right stay, and the others go
            self.sheet = None if self._left else _without(sheet, {one.test for one in wrong})
            self._dropped = bool(self.sheet)
            self._last = sheet

    async def _write(self) -> Named:
        if self._left == 0:
            reasons = " ".join(f"{one.test}: {one.why}" for one in self.rewrites[-3:])
            raise CantCheck(f"The tests for {self.task.name} were wrong {self.written} times. {reasons}")
        question = writing(self.task, self.papers, self._last, self.rewrites[self._told :], self.rewrites[: self._told])
        self.written += 1
        self._left -= 1
        self._told = len(self.rewrites)
        # New tests are new, so none of them has been looked at
        self._holds.clear()
        return (await self.models.ask(question, ReadTests(self.task))).value

    def _keep(self, sheet: Named, trouble: str) -> None:
        self._last = sheet
        self.sheet = None if trouble else sheet
        if trouble:
            name, _, why = trouble.partition(": ")
            self.rewrites.append(Rewrite(name, why) if name.isalnum() else Rewrite("the tests", trouble))

    async def _review(self, sheet: Named, code: str, verdict: Verdict, new: Sequence[Complaint]) -> list[Rewrite]:
        question = reviewing(self.task, self.papers, sheet, code, verdict, new)
        # A test that stopped with an error can be wrong by itself. No text speaks against that
        said = {test.test: one for test in new for one in verdict.trouble if one.startswith(f"{test.test} stopped ")}
        errors = tuple(test.test in said for test in new)
        try:
            judged = (await self.models.ask(question, ReadJudged(self.task, self.papers, errors))).value
        except Stopped as reason:
            if reason.why != "broken":
                raise
            # Without a reason that can be checked, a test isn't taken back
            judged = []
        wrong = []
        for one in judged:
            test = new[one.complaint - 1].test
            if one.wrong == "test":
                # The plain error says more than an opinion about it
                wrong.append(Rewrite(test, f"{one.why}{_error(said[test]) if test in said else ''}", one.quote))
        self._holds |= {one.test for one in new} - {one.test for one in wrong}
        return wrong


def writing(
    task: Task,
    papers: tuple[Source, ...],
    last: Named | None = None,
    reasons: Sequence[Rewrite] = (),
    before: Sequence[Rewrite] = (),
) -> Question:
    """Asks for tests, or for better ones. What was wrong before is told again, or else it comes back."""
    limits, ranges = limits_of(task)
    sizes = ", ".join([*(one["list"] for one in task.limits), *(one["setting"] for one in task.ranges)])
    prompt = fill(
        "checker-write.md",
        name=task.name,
        task=task.describe(),
        limits=limits,
        ranges=ranges,
        example=shortened(task.example),
        settings=json.dumps(task.settings, ensure_ascii=False),
        sizes=sizes,
        fixed=json.dumps(task.fixed, ensure_ascii=False),
    )
    if last:
        # A list of mistakes that were missed was only meant for the version right after it
        old = _as_list([one for one in before if one.test != TOO_WEAK])
        again = f"\n\nEarlier versions had these mistakes. Don't make them again:\n{old}" if old else ""
        prompt += "\n\n" + fill("checker-rewrite.md", tests=_as_blocks(last), reasons=_as_list(reasons) + again)
    elif reasons:
        prompt += f"\n\nYour last answer couldn't be used:\n{_as_list(reasons)}"
    return Question("test", fill("checker-write-system.md"), prompt, papers)


def limits_of(task: Task) -> tuple[str, str]:
    """How large an example may be, and between which values a setting may lie, one to a line."""
    limits = "\n".join(f'- "{one["list"]}" has {one["least"]} to {one["most"]} entries.' for one in task.limits)
    ranges = "\n".join(
        f'- The setting "{one["setting"]}" is {"a whole number" if one["whole"] else "any number"} '
        f"from {one['least']} to {one['most']}."
        for one in task.ranges
    )
    return limits, ranges


def _as_list(reasons: Sequence[Rewrite]) -> str:
    return "\n".join(
        f"- {one.test}: {one.why}" + (f' The text says: "{one.quote}"' if one.quote else "") for one in reasons
    )


@dataclass(frozen=True)
class ReadTests:
    """Reads the two blocks. What the plan has settled already, a model can't change."""

    task: Task

    def __call__(self, text: str) -> Named:
        said = json.loads(json_in(text))
        code = code_in(text, "make")
        sheet: Named = {"version": 1, "approach": self.task.approach}
        sheet |= {"limits": list(self.task.limits), "settings": list(self.task.ranges)}
        sheet |= {name: said[name] for name in ("worked", "rules", "slow") if said.get(name)}
        for one in [*_entries(sheet.get("worked")), *_entries(sheet.get("rules")), sheet.get("slow")]:
            if isinstance(one, dict) and isinstance(one.get("says"), str):
                # It's only for people. In a live run, an answer was refused because such a sentence had 213 letters
                one["says"] = _shortened(one["says"])
        for one in sheet.setdefault("worked", []):
            if isinstance(one, dict) and isinstance(one.get("settings", {}), dict):
                # Most often left out because this method doesn't use it. But every method may read it
                one["settings"] = {**self.task.settings, **one.get("settings", {})}
        if isinstance(sheet.get("slow"), dict):
            # Models like to name settings there too, or nothing. Then the slow way has to manage every size
            limits = {one["list"]: one["most"] for one in self.task.limits}
            asked = sheet["slow"].get("upTo")
            known = [one for one in asked if one.get("list") in limits] if _are_named(asked) else []
            every = [{"list": name, "most": most} for name, most in limits.items()]
            sheet["slow"] = {**sheet["slow"], "upTo": known or every}
        sheet["code"] = fill("checker-help.txt", fixed=json.dumps(self.task.fixed)) + "\n" + _unhidden(code)
        read = read_sheet(json.dumps(sheet))
        _looked_for(said.get("mistakes"), read)
        problems = [
            f"worked[{i}].example needs exactly the names {', '.join(self.task.example)}, as the description says."
            for i, one in enumerate(read["worked"])
            if one["example"].keys() != self.task.example.keys()
        ]
        if problems:
            raise NotRight(problems)
        return read


def _entries(value: Json) -> list[Json]:
    return value if isinstance(value, list) else []


def _shortened(text: str) -> str:
    return text if len(text) <= MOST_SAID else text[: MOST_SAID - 1].rsplit(" ", 1)[0] + "…"


def reviewing(
    task: Task, papers: tuple[Source, ...], sheet: Named, code: str, verdict: Verdict, new: Sequence[Complaint]
) -> Question:
    """Asks who's wrong, the program or the test."""
    told = "\n".join(f"{i}. ({one.test}) {one.text(verdict.tried)}" for i, one in enumerate(new, 1))
    trouble = "".join(f"\n- {one}" for one in verdict.trouble)
    prompt = fill(
        "checker-review.md",
        name=task.name,
        task=task.describe(),
        tests=_as_blocks(sheet),
        code=code,
        complaints=told + (f"\n\nTests that stopped with an error:{trouble}" if trouble else ""),
    )
    return Question("test", fill("checker-review-system.md"), prompt, papers)


@dataclass(frozen=True)
class ReadJudged:
    """A test is only taken back with a sentence that really stands in the paper or in the description."""

    task: Task
    papers: tuple[Source, ...]
    # One for each complaint: did its test stop with an error?
    errors: tuple[bool, ...]

    def __call__(self, text: str) -> list[Judged]:
        said = json.loads(json_in(text)).get("judged")
        entries = [one for one in said if isinstance(one, dict)] if isinstance(said, list) else []
        if [one.get("complaint") for one in entries] != list(range(1, len(self.errors) + 1)):
            count = len(self.errors)
            raise NotRight([f'"judged" has to have one entry for each of the {count} complaints, in their order.'])
        judged = [Judged(one["complaint"], *(str(one.get(name, "")) for name in Judged._fields[1:])) for one in entries]
        problems = []
        for one, error in zip(judged, self.errors, strict=True):
            if one.wrong not in {"code", "test"}:
                problems.append(f'Complaint {one.complaint}: "wrong" has to be "code" or "test".')
            elif one.wrong == "test" and not error and not self.stands(one.quote):
                problems.append(f"Complaint {one.complaint}: {NO_QUOTE}")
        if problems:
            raise NotRight(problems)
        return judged

    def stands(self, quote: str) -> bool:
        words = _plain(quote)
        texts = (self.task.describe(), *(paper.text for paper in self.papers))
        return len(words.split()) >= SHORTEST_QUOTE and any(words in _plain(text) for text in texts)


def _without(sheet: Named, wrong: set[str]) -> Named | None:
    """The tests without some of their rules. Nothing if more than rules was wrong, or if too few are left."""
    rules = [one for one in sheet["rules"] if one["test"] not in wrong]
    if len(sheet["rules"]) - len(rules) < len(wrong) or len(rules) < FEWEST_RULES:
        return None
    return {**sheet, "rules": rules}


def _joined(old: Named | None, new: Named | None) -> Named | None:
    """The old tests and the rules that only the new ones have. Their code stays apart, so no helper gets mixed up."""
    if not old or not new:
        return old
    more = [one for one in new["rules"] if not re.search(rf"\b{one['test']}\b", old["code"])]
    more = more[: MOST_RULES - len(old["rules"])]
    given = "\n".join(f"globalThis.{one['test']} = {one['test']};" for one in more)
    return {
        **old,
        "rules": [*old["rules"], *more],
        "code": f"{old['code']}\n\n// From the version after that\n(() => {{\n{new['code']}\n{given}\n}})();",
    }


def _looked_for(mistakes: object, sheet: Named) -> None:
    """Whoever writes tests has to think of mistakes first. Each one needs a test that is there."""
    there = {"worked", "slow", *(rule["test"] for rule in sheet["rules"])}
    named = mistakes if _are_named(mistakes) else []
    # Names such as "worked 1", or the function of the slow way, mean the same
    slow = sheet.get("slow", {}).get("test")
    caught = ["slow" if one.get("caughtBy") == slow else str(one.get("caughtBy", "")).split(" ")[0] for one in named]
    problems = [
        f'mistakes[{i}].caughtBy is "{one}", and there is no such test.'
        for i, one in enumerate(caught)
        if one not in there
    ]
    if len(named) < FEWEST_MISTAKES:
        problems.append(f'"mistakes" needs at least {FEWEST_MISTAKES} entries, each with "mistake" and "caughtBy".')
    if problems:
        raise NotRight(problems)


def _are_named(value: object) -> TypeGuard[list[Named]]:
    return isinstance(value, list) and all(isinstance(one, dict) for one in value)


def _unhidden(code: str) -> str:
    """Calls the helpers by their long names. "near" is a good name for a setting too, and then it hides the helper."""
    for name in ("differ", "near", "same"):
        own = rf"\bfunction\s+{name}\b|\b{name}\s*=\s*(function\b|\([^)]*\)\s*=>)"
        if not re.search(own, code):
            code = re.sub(rf"(?<![\w.$]){name}\s*\(", f"help.{name}(", code)
    return code


def _error(said: str) -> str:
    return f" The error was: {' '.join(said.split())}"


def _sharpen(missed: Sequence[Missed]) -> str:
    # Two mistakes with the same effect are one
    effects = list(dict.fromkeys(one.says for one in missed))
    return fill("checker-sharpen.md", missed="\n".join(f"  - {one}" for one in effects[:MOST_MISSED]))


def _plain(text: str) -> str:
    """Only letters and digits, because papers have all kinds of line ends, hyphens and quotation marks."""
    return " ".join(re.findall(r"\w+", re.sub(r"-\s*\n\s*", "", text).lower()))


def _as_blocks(sheet: Named) -> str:
    shown = {name: sheet[name] for name in ("worked", "rules", "slow") if name in sheet}
    # Without the lines that were put before it, and with the names as they were written
    code = sheet["code"].split("globalThis.FIXED = ", 1)[-1].partition("\n")[2].replace("help.", "")
    return f"```json\n{json.dumps(shown, ensure_ascii=False, indent=1)}\n```\n```js\n{code}\n```"


def shortened(value: Named) -> str:
    """Long lists are cut, so that a question stays small."""
    cut = {
        name: [*one[:12], f"and {len(one) - 12} more"] if isinstance(one, list) and len(one) > 14 else one
        for name, one in value.items()
    }
    return json.dumps(cut, ensure_ascii=False)
