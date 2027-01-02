"""The Artist: an agent that plans how the recorded steps are drawn, in one plan for all approaches.

It gets the approved step records and the names of everything in them. It answers with a drawing plan, which only has
names in braces where a fact belongs. So it can't change a number or a step: it never gets to write one. Plain code
checks the plan against every step of every record, and the player tries it on both sizes. What they find goes back
word for word.
"""

import json
import re
from collections.abc import Sequence
from functools import partial
from itertools import pairwise
from typing import NamedTuple

from paperplay_agents import pictures
from paperplay_agents.answers import json_in
from paperplay_agents.checker import Asks
from paperplay_agents.formats import Json, Named, field, fits, names, read_plan, show
from paperplay_agents.formats import fill as fill_in
from paperplay_agents.models import Question, Stopped
from paperplay_agents.prompts import fill
from paperplay_agents.task import Task

# Plans for one visual. After that, it can't be drawn clearly
MOST_TRIES = 3
# Entries of a list and steps at each end that the Artist gets to see. The names stand in a list of their own
MOST_SHOWN = 5
ENDS = 2
# So many times does something have to stay or move before "always" means anything
ALWAYS = 20


class Approved(NamedTuple):
    """An approach whose code passed its tests, and what that code recorded."""

    task: Task
    record: Named


class Plan(NamedTuple):
    """One try, and what was wrong with it. It has no text if no answer had the right form."""

    text: str
    complaint: str


async def draw(models: Asks, approved: Sequence[Approved], earlier: Sequence[Plan] = ()) -> Plan:
    try:
        text = (await models.ask(planning(approved, earlier), read)).value
    except Stopped as reason:
        if reason.why != "broken":
            raise
        return Plan("", reason.says)
    return Plan(text, "\n".join(await trouble(json.loads(text), approved)))


def read(answer: str) -> str:
    """The plan as text, once its form is right. Whether it fits the records is the next question."""
    text = json_in(answer)
    read_plan(text)
    return text


async def trouble(plan: Named, approved: Sequence[Approved]) -> list[str]:
    """Everything that's wrong with a plan whose form is right. Nothing is drawn if the names don't fit."""
    records = [record for _, record in approved]
    found = [*own_numbers(plan), *(fits(plan, records) or [*nameless(plan, records), *aimless(plan, records)])]
    return found or await pictures.problems(plan, [{"name": task.name, "record": record} for task, record in approved])


def own_numbers(plan: Named) -> list[str]:
    """A number that people read has to come from the record. Only what a percentage goes from and to may be said."""
    number = plan["number"]
    texts = {
        "problem": plan["problem"],
        "shapes": plan["shapes"],
        **{f"say.{kind}": sentence for kind, sentence in plan["say"].items()},
        **{f"parts[{i}].label": part["label"] for i, part in enumerate(plan["parts"]) if "label" in part},
        **{f"number.{name}": number[name] for name in ("one", "many", "percent") if name in number},
    }
    found = []
    for where, text in texts.items():
        written = re.sub(r"\{[^{}]+\}", "", text)
        if "percent" in number:
            written = re.sub(r"\b(0|100) ?%", "", written)
        for digits in dict.fromkeys(re.findall(r"\d+", written)):
            found.append(f'"{where}" has the number {digits}. Name a fact in braces in its place, or leave it out.')
    return found


def nameless(plan: Named, records: Sequence[Named]) -> list[str]:
    """What a text calls by its name has to have that name in the picture, or nobody can find it.

    Only words count as names. A number in a text can be an amount that is the same as some other number by chance.
    """
    spoken: dict[tuple[str, str], set[str]] = {}
    for record in records:
        for where in ("problem", "shapes"):
            for name in names(plan[where]):
                spoken.setdefault((where, name), set()).add(str(field(record["example"], name)))
        for step in record["steps"]:
            for name in names(plan["say"][step["kind"]]):
                if isinstance(word := step["facts"].get(name), str):
                    spoken.setdefault((f"say.{step['kind']}", name), set()).add(word)
    shown, hidden = set(), {}
    for part in plan["parts"]:
        entries = [entry for record in records for entry in _entries(part["for"], record)]
        for entry in entries:
            if "label" in part:
                shown.add(fill_in(part["label"], partial(field, entry)))
            elif part["type"] != "line" and "from" not in part and len(names(part["id"])) == 1:
                hidden[field(entry, names(part["id"])[0])] = part["id"]
    found = []
    for (where, name), words in spoken.items():
        lost = sorted(word for word in words if word in hidden and not any(word in str(text) for text in shown))
        if lost:
            found.append(
                f'"{where}" speaks of {{{name}}}, such as {lost[0]}, and nobody can find it in the picture. '
                f'Give the part "{hidden[lost[0]]}" a "label" with its name.'
            )
    return found


def aimless(plan: Named, records: Sequence[Named]) -> list[str]:
    """Something that is always on the move, such as a bird, has to show which way. A dot can't."""
    found = []
    for part in plan["parts"]:
        where, _, name = part["for"].partition(".")
        if part["type"] not in ("dot", "box") or where != "step" or "x" not in part or "inside" in part:
            continue
        moved = [_moved(part, name, before, after) for r in records for before, after in pairwise(r["steps"])]
        there = [one for step in moved for one in step]
        if len(there) >= ALWAYS and sum(there) >= 0.9 * len(there):
            found.append(
                f'The part "{part["id"]}" moves in every step, and a {part["type"]} doesn\'t show which way. '
                'Make it an "arrow" with "heading": "movement".'
            )
    return found


def _moved(part: Named, name: str, before: Named, after: Named) -> list[bool]:
    """For every entry that is there in both steps: is it somewhere else now?"""
    ways = [str(part[way]) for way in ("x", "y")]
    places = [
        {
            fill_in(part["id"], partial(field, entry)): [field(entry, names(way)[0]) for way in ways]
            for entry in step["facts"].get(name, [])
        }
        for step in (before, after)
    ]
    return [place != places[1][one] for one, place in places[0].items() if one in places[1]]


def _entries(wanted: str, record: Named) -> list[Json]:
    """Every entry that a part is ever made from."""
    where, _, name = wanted.partition(".")
    lists = (
        [record["example"][name]] if where == "example" else [step["facts"].get(name, []) for step in record["steps"]]
    )
    return [entry for one in lists for entry in one]


# ---------------------------------------------------------------- the question


def planning(approved: Sequence[Approved], earlier: Sequence[Plan] = ()) -> Question:
    """Asks for a plan, or for a better one. It shows the last plan, and everything that was found so far."""
    records = [record for _, record in approved]
    first = approved[0].task
    names = [task.name for task, _ in approved]
    own = [f"Only for {task.name}: {task.facts}" for task, _ in approved if task.facts]
    percent = any("count" in record.get("units", {}) for record in records)
    prompt = fill(
        "artist-write.md",
        problem=first.problem,
        one_step=first.one_step,
        many=f"There are {len(names)} methods: {', '.join(names)}. They run on the same example, side by side."
        if len(names) > 1
        else f"There is one method: {names[0]}.",
        form="\n".join([first.form, *own]),
        example=_short(records[0]["example"]),
        steps="\n\n".join(_steps(task.name, record) for task, record in approved),
        lists=_lists(records),
        values=_values(records[0]["example"]),
        kinds=_kinds(approved),
        number='"count" is a percentage, so "number" needs "percent".'
        if percent
        else '"count" is an amount, so "number" needs "one" and "many".',
    )
    if earlier:
        *older, last = earlier
        prompt += "\n\n" + _again(older, last)
    return Question("draw", fill("artist-write-system.md"), prompt)


def _again(older: Sequence[Plan], last: Plan) -> str:
    found = "\n".join(f"- {one.complaint}" for one in older)
    before = f"\nAn earlier plan had this mistake. Don't make it again:\n{found}\n" if found else ""
    if not last.text:
        return f"Your last answer couldn't be used. {last.complaint}\n{before}"
    return fill("artist-again.md", plan=last.text, complaint=last.complaint, before=before)


def _steps(name: str, record: Named) -> str:
    steps = record["steps"]
    few = steps if len(steps) <= 2 * ENDS else [*steps[:ENDS], *steps[-ENDS:]]
    which = "all of them" if few is steps else f"the first {ENDS} and the last {ENDS}"
    return "\n".join([f"{name}, {len(steps)} steps, {which}:", *map(_short, few)])


def _short(value: Json) -> str:
    """Long lists are cut and long numbers rounded, so that a question stays small. The record itself stays as it is."""

    def cut(one: Json) -> Json:
        if isinstance(one, float):
            return round(one, 3)
        if isinstance(one, dict):
            return {name: cut(inner) for name, inner in one.items()}
        if isinstance(one, list):
            more = [f"and {len(one) - MOST_SHOWN} more"] if len(one) > MOST_SHOWN + 1 else []
            return [*map(cut, one[:MOST_SHOWN] if more else one), *more]
        return one

    return json.dumps(cut(value), ensure_ascii=False)


# ---------------------------------------------------------------- the names that exist


def _lists(records: Sequence[Named]) -> str:
    """Every list that a part can be made from, with the fields that all its entries have, in all approaches."""
    lines = []
    for name, value in records[0]["example"].items():
        if isinstance(value, list) and value:
            lines.append(f'- "example.{name}": {_many([value])}. {_fields([value])}')
    # A list of a step has to be there from the first step on, and always be a list
    firsts = [record["steps"][0]["facts"] for record in records]
    for name in firsts[0]:
        facts = [step["facts"] for record in records for step in record["steps"]]
        every = [one[name] for one in facts if name in one]
        if all(name in one for one in firsts) and all(isinstance(one, list) for one in every) and any(every):
            lines.append(f'- "step.{name}": {_many(every)}, another list in each step. {_fields(every)}')
    return "\n".join(["Lists for the parts:", *lines]) if lines else "There is no list that parts could be made from."


def _many(lists: Sequence[list[Json]]) -> str:
    sizes = sorted({len(one) for one in lists})
    return f"{sizes[0]} entries" if len(sizes) == 1 else f"{sizes[0]} to {sizes[-1]} entries"


def _fields(lists: Sequence[list[Json]]) -> str:
    """What the braces can name in an entry, and which of these names can tell the entries of a list apart."""
    entries = [entry for one in lists for entry in one]
    if all(isinstance(entry, dict) for entry in entries):
        names = [name for name in entries[0] if all(name in entry for entry in entries)]
    elif all(isinstance(entry, list) for entry in entries):
        names = [str(i) for i in range(min(map(len, entries)))]
    else:
        names = ["value"]
    known = {name: _what([field(entry, name) for entry in entries]) for name in names}
    said = [f"{{{name}}} {what}" for name, what in known.items() if what]
    if not said:
        return "Its entries have nothing that a part could use."
    alone = [f"{{{name}}}" for name in names if known[name] and all(_differ(one, name) for one in lists)]
    tells = f"Different in each entry: {', '.join(alone)}." if alone else "No single name is different in each entry."
    return f"Each entry has {', '.join(said)}. {tells}"


def _differ(entries: Sequence[Json], name: str) -> bool:
    shown = [show(field(entry, name)) for entry in entries]
    return None not in shown and len(set(shown)) == len(shown)


def _what(values: Sequence[Json]) -> str:
    """What a name stands for, in the words of the instructions. Nothing, if no part and no sentence could use it."""
    if all(isinstance(value, str) for value in values):
        return "(a word)"
    if all(show(value) is not None for value in values):
        whole = not any(isinstance(value, str) for value in values)
        return "(a whole number)" if whole else "(a word or a whole number)"
    if all(isinstance(value, (int, float)) and not isinstance(value, bool) for value in values):
        return "(a number)"
    return ""


def _values(example: Named) -> str:
    known = [f"{{{name}}}, here {show(value)}" for name, value in example.items() if show(value) is not None]
    return 'Only for "problem" and "shapes": ' + ("; ".join(known) + "." if known else "no name at all.")


def _kinds(approved: Sequence[Approved]) -> str:
    """The kinds of step, and what each one has in every approach that knows it."""
    lines = ['Kinds of step. "looks" and "say" need an entry for each, and these names of it can stand in braces:']
    steps = [(task.name, step) for task, record in approved for step in record["steps"]]
    for kind in dict.fromkeys(step["kind"] for _, step in steps):
        these = [(name, step["facts"]) for name, step in steps if step["kind"] == kind]
        who = list(dict.fromkeys(name for name, _ in these))
        only = "" if len(who) == len(approved) else f", only in {' and '.join(who)}"
        shared = [name for name in these[0][1] if all(name in facts for _, facts in these)]
        said = [f"{{{name}}} {what}" for name in shared if (what := _fact([facts[name] for _, facts in these]))]
        lines.append(f'- "{kind}"{only}: {", ".join(said) or "no name, only {n} and {count}"}')
    lines.append('"say" can also use {n}, the number of the step, and {count}.')
    return "\n".join(lines)


def _fact(values: Sequence[Json]) -> str:
    if all(isinstance(value, list) for value in values):
        plain = all(show(entry) is not None for value in values for entry in value)
        return '(a list, only as a "path")' if plain and any(values) else ""
    return _what(values)
