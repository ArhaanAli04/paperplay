"""Checks the three files of a visual (the step record, the drawing plan, the finished visual), and the Checker's tests.

The shapes are in definitions.json, which player/formats/make.ts copies from the player. The rules that a shape can't
say are here. player/formats/check.ts does the same in TypeScript, with the same words. If you change one, change the
other: the files in tests/formats/ and scripts/compare_checkers.py show whether both still agree.
"""

import json
import math
import re
from collections.abc import Callable
from itertools import pairwise
from pathlib import Path
from typing import Any

Json = Any
"""Whatever a JSON file can hold."""

Named = dict[str, Json]
Find = Callable[[str], Json]

DEFINITIONS: dict[str, Named] = json.loads((Path(__file__).parent / "definitions.json").read_text("utf-8"))["$defs"]

MOST_BYTES = 1_000_000
OVER_1_MB = "The file is larger than 1 MB."
MOST_LEVELS = 50
MOST_PROBLEMS = 20
MOST_KINDS = 6
MOST_WORDS = 8

MISSING = object()


class NotRight(Exception):
    """The file can't be used. Holds everything that's wrong with it, each as one plain sentence."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__(" ".join(problems))
        self.problems = problems


def read_record(text: str) -> Named:
    return _read(text, "StepRecord", _record_rules)


def read_plan(text: str) -> Named:
    return _read(text, "DrawingPlan", _plan_rules)


def read_visual(text: str) -> Named:
    return _read(text, "Visual", _visual_rules)


def read_sheet(text: str) -> Named:
    return _read(text, "TestSheet", _sheet_rules)


def _read(text: str, definition: str, rules: Callable[[Named, str], list[str]]) -> Named:
    if len(text.encode("utf-8", "surrogatepass")) > MOST_BYTES:
        raise NotRight([OVER_1_MB])
    try:
        # JavaScript has only one kind of number, so for the check every number is one kind here too
        value = json.loads(text, parse_int=float, parse_constant=_no_constant)
    except RecursionError:
        raise NotRight([_too_deep()]) from None
    except ValueError:
        raise NotRight(["The file isn't valid JSON."]) from None
    problems = _basics(value)
    problems = problems or _shape(value, DEFINITIONS[definition], "")
    # The rules rely on the shape, so they only run once that is right
    problems = problems or rules(value, "")
    if problems:
        raise NotRight(_tidy(problems))
    result: Named = json.loads(text)
    return result


def _no_constant(name: str) -> None:
    raise ValueError(f"{name} isn't JSON")


def _too_deep() -> str:
    return f"The file has lists inside lists more than {MOST_LEVELS} levels deep."


def _tidy(problems: list[str]) -> list[str]:
    """Every problem once, in a fixed order, and not hundreds of them."""
    every = sorted(set(problems))
    if len(every) <= MOST_PROBLEMS:
        return every
    return [*every[:MOST_PROBLEMS], f"And {len(every) - MOST_PROBLEMS} more."]


def _basics(value: Json) -> list[str]:
    """What no JSON file here may have, wherever it is."""
    level = [value]
    depth = 0
    while level:
        if depth > MOST_LEVELS:
            return [_too_deep()]
        if any(_is_number(one) and not math.isfinite(one) for one in level):
            return ["The file has a number that is too large."]
        inner: list[Json] = []
        for one in level:
            if isinstance(one, list):
                inner.extend(one)
            elif isinstance(one, dict):
                inner.extend(one.values())
        level = inner
        depth += 1
    return []


# ---------------------------------------------------------------- the shape


def _is_number(value: Json) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_whole(value: Json) -> bool:
    return _is_number(value) and float(value).is_integer()


TYPES: dict[str, tuple[str, Callable[[Json], bool]]] = {
    "object": ("an object with named values", lambda value: isinstance(value, dict)),
    "array": ("a list", lambda value: isinstance(value, list)),
    "string": ("text", lambda value: isinstance(value, str)),
    "number": ("a number", _is_number),
    "integer": ("a whole number", _is_whole),
    "boolean": ("true or false", lambda value: isinstance(value, bool)),
}


def _shape(value: Json, wanted: Named, where: str) -> list[str]:
    here = where or "The file"
    if "$ref" in wanted:
        return _shape(value, DEFINITIONS[wanted["$ref"].removeprefix("#/$defs/")], where)
    if "const" in wanted:
        fits = _same(value, wanted["const"])
        return [] if fits else [f"{here} has to be {json.dumps(wanted['const'])}."]
    if "enum" in wanted:
        if isinstance(value, str) and value in wanted["enum"]:
            return []
        but = f", but it's {_quote(value)}" if isinstance(value, str) else ""
        return [f"{here} has to be one of {', '.join(wanted['enum'])}{but}."]
    name, is_type = TYPES[wanted["type"]]
    if not is_type(value):
        return [f"{here} has to be {name}."]
    if isinstance(value, str):
        return _text_shape(value, wanted, here)
    if isinstance(value, list):
        return _list_shape(value, wanted, where)
    if isinstance(value, dict):
        return _named_shape(value, wanted, where)
    if "minimum" in wanted and value < wanted["minimum"]:
        return [f"{here} has to be {wanted['minimum']} or more."]
    if "maximum" in wanted and value > wanted["maximum"]:
        return [f"{here} has to be {wanted['maximum']} or less."]
    return []


def _text_shape(value: str, wanted: Named, here: str) -> list[str]:
    if len(value) < wanted.get("minLength", 0):
        return [f"{here} is empty."]
    if len(value) > wanted.get("maxLength", math.inf):
        most = wanted["maxLength"]
        return [f"{here} has {len(value)} characters, and at most {most} are allowed."]
    # In Python, $ also accepts a line break at the end. \Z doesn't
    pattern = wanted.get("pattern")
    if pattern and not re.search(re.sub(r"\$$", r"\\Z", pattern), value):
        return [f"{here} can't be {_quote(value)}, because it has another form."]
    return []


def _list_shape(value: list[Json], wanted: Named, where: str) -> list[str]:
    here = where or "The file"
    if len(value) < wanted.get("minItems", 0):
        return [f"{here} has {len(value)} entries, and it needs at least {wanted['minItems']}."]
    if len(value) > wanted.get("maxItems", math.inf):
        most = wanted["maxItems"]
        return [f"{here} has {len(value)} entries, and at most {most} are allowed."]
    if "items" not in wanted:
        return []
    each = (_shape(one, wanted["items"], f"{where}[{i}]") for i, one in enumerate(value))
    return [problem for problems in each for problem in problems]


def _named_shape(value: Named, wanted: Named, where: str) -> list[str]:
    here = where or "The file"
    needed = [name for name in wanted.get("required", []) if name not in value]
    problems = [f"{here} needs {_quote(name)}." for name in needed]
    others = wanted.get("additionalProperties")
    for name, inner in value.items():
        if name in wanted.get("properties", {}):
            problems += _shape(inner, wanted["properties"][name], _at(where, name))
        elif others is False:
            problems.append(f"{here} has {_quote(name)}, which isn't allowed there.")
        elif isinstance(others, dict):
            problems += _shape(inner, others, _at(where, name))
    return problems


# ---------------------------------------------------------------- the rules for a step record


def _record_rules(record: Named, where: str) -> list[str]:
    problems: list[str] = []
    steps = _at(where, "steps")
    for i, step in enumerate(record["steps"]):
        if step["n"] != i + 1:
            problems.append(f"{steps}[{i}].n has to be {i + 1}, because the steps count up by one.")
            break

    first: dict[str, str] = {}
    for i, step in enumerate(record["steps"]):
        names_now = ", ".join(sorted(step["facts"]))
        kind = step["kind"]
        if first.setdefault(kind, names_now) != names_now:
            known = first[kind] or "none"
            problems.append(f'{steps}[{i}].facts has to have the same names as the first "{kind}" step: {known}.')
            break
    kinds = len({step["kind"] for step in record["steps"][: i + 1]})
    if kinds > MOST_KINDS:
        problems.append(f"{steps} has {kinds} kinds of step, and at most {MOST_KINDS} are allowed.")

    for name in record.get("units", {}):
        if name == "count":
            values = [step["count"] for step in record["steps"]]
        else:
            values = [step["facts"][name] for step in record["steps"] if name in step["facts"]]
        units = _at(where, "units")
        if not values:
            problems.append(f"{units} has {_quote(name)}, but no step has such a fact.")
        elif not all(_is_number(value) and 0 <= value <= 100 for value in values):
            problems.append(
                f"{units} says that {_quote(name)} is a percentage, "
                "so it has to be a number from 0 to 100 in every step."
            )
    return problems


# ---------------------------------------------------------------- the rules for a drawing plan

TEMPLATES = ("id", "label", "x", "y", "size", "from", "to", "inside", "heading")
NUMBERS = ("x", "y", "size", "heading")


def _plan_rules(plan: Named, where: str) -> list[str]:
    problems: list[str] = []

    def text(value: str | None, name: str) -> None:
        if value is not None and re.search(r"[{}]", re.sub(r"\{[^{}]+\}", "", value)):
            problems.append(f"{_at(where, name)} has a brace without its partner.")

    text(plan["problem"], "problem")
    text(plan["shapes"], "shapes")

    ids: set[str] = set()
    for i, part in enumerate(plan["parts"]):
        here = f"{_at(where, 'parts')}[{i}]"
        for name in TEMPLATES:
            text(part.get(name), f"parts[{i}].{name}")
        if part["id"] in ids:
            problems.append(f"{here}.id is {_quote(part['id'])}, and an earlier part has that too.")
        ids.add(part["id"])
        problems += _part_rules(part, plan["layout"]["type"], here)

    looks, say = plan["looks"], plan["say"]
    kinds = list(dict.fromkeys([*looks, *say]))
    if len(kinds) > MOST_KINDS:
        file = where or "The file"
        most = f"at most {MOST_KINDS} are allowed"
        problems.append(f"{file} has {len(kinds)} kinds of step, and {most}.")
    for kind in kinds:
        if kind not in looks:
            problems.append(f'{_at(where, "looks")} needs {_quote(kind)}, because "say" has it.')
        if kind not in say:
            problems.append(f'{_at(where, "say")} needs {_quote(kind)}, because "looks" has it.')
        for i, look in enumerate(looks.get(kind, [])):
            text(look.get("part"), f"looks.{kind}[{i}].part")
            here = f"{_at(where, 'looks')}.{kind}[{i}]"
            if ("part" in look) == ("path" in look):
                problems.append(f'{here} needs either "part" or "path".')
            if "*" in look.get("part", "")[:-1]:
                problems.append(f"{here}.part can have a * only at its end.")
        sentence = say.get(kind)
        text(sentence, f"say.{kind}")
        long = len([word for word in (sentence or "").split(" ") if word])
        if long > MOST_WORDS:
            most = f"at most {MOST_WORDS} are allowed"
            problems.append(f"{_at(where, 'say')}.{kind} has {long} words, and {most}.")

    number = plan["number"]
    amount = "one" in number and "many" in number
    mixed = "percent" in number and ("one" in number or "many" in number)
    if mixed or (not amount and "percent" not in number):
        problems.append(f'{_at(where, "number")} needs either "one" and "many", or "percent".')
    return problems


def _part_rules(part: Named, layout: str, here: str) -> list[str]:
    problems: list[str] = []
    kind = part["type"]

    def needs(*names: str) -> None:
        a = "an" if kind == "arrow" else "a"
        problems.extend(f'{here} needs "{name}", because it\'s {a} {kind}.' for name in names if name not in part)

    ends = "from" in part or "to" in part
    joins = kind == "line" or (kind == "arrow" and ends)
    if joins:
        needs("from", "to")
    if kind == "arrow" and not joins:
        needs("heading")
    if kind == "bar":
        needs("size")
    if kind == "label":
        needs("label")
    if not joins and ends:
        problems.append(f'{here} has "from" or "to", which only a line or an arrow can have.')
    if "heading" in part and (kind != "arrow" or joins):
        only = 'only an arrow without "from" and "to" can have'
        problems.append(f'{here} has "heading", which {only}.')
    if part.get("heading") == "movement" and not part["for"].startswith("step."):
        never = f"because {_quote(part['for'])} never changes"
        problems.append(f"{here} can't point the way it moves, {never}.")
    placed = "x" in part and "y" in part
    if layout == "free" and not joins and "inside" not in part and not placed:
        problems.append(f'{here} needs "x" and "y", because the layout is "free".')
    if layout == "grid" and ("x" in part) != ("y" in part):
        problems.append(f'{here} needs both "x" and "y", its column and its row, or neither.')
    if layout not in ("free", "grid") and ("x" in part or "y" in part):
        problems.append(f'{here} has "x" or "y", which only the layouts "free" and "grid" use.')
    for name in NUMBERS:
        value = part.get(name)
        if value is None or value == "movement" or re.fullmatch(r"\{[^{}]+\}", value):
            continue
        problems.append(f"{here}.{name} has to be one name in braces.")
    return problems


# ---------------------------------------------------------------- does the plan fit the records?


def fits(plan: Named, records: list[Named]) -> list[str]:
    """The plan and the records can each be right and still not belong together.

    Both have to be checked by themselves first.
    """
    if not records:
        return ["There is no step record."]
    problems: list[str] = []
    one = records[0]
    for record in records:
        this, other = f'"{record["approach"]}"', f'"{one["approach"]}"'
        if not _same(record["example"], one["example"]):
            problems.append(f"{this} ran on another example than {other}.")
        if not _same(record["settings"], one["settings"]):
            problems.append(f"{this} ran with other settings than {other}.")
        problems += [f"{this}: {problem}" for problem in _fits_one(plan, record)]
    known = {step["kind"] for record in records for step in record["steps"]}
    problems += [
        f"The plan has {_quote(kind)}, but no approach has such a step." for kind in plan["looks"] if kind not in known
    ]
    return _tidy(problems)


class Found(dict[str, str]):
    """What was found. The same mistake often shows up at many steps, and then the first one is enough."""

    def add(self, problem: str, mistake: str = "") -> None:
        self.setdefault(mistake or problem, problem)


Thing = tuple[str, Named, Any]
"""The id, the part, and the entry that it was made from."""


def _fits_one(plan: Named, record: Named) -> list[str]:
    problems = Found()
    for name in ("problem", "shapes"):
        for wanted in names(plan[name]):
            if show(record["example"].get(wanted, MISSING)) is None:
                problems.add(f'"{name}" uses {{{wanted}}}, but the example has no word or whole number with that name.')
    percent = "count" in record.get("units", {})
    if percent and "percent" not in plan["number"]:
        problems.add('the count is a percentage, so "number" needs "percent".')
    if not percent and "percent" in plan["number"]:
        problems.add('the count isn\'t a percentage, so "number" needs "one" and "many".')

    for part in plan["parts"]:
        source, name = part["for"].split(".")
        holder = record["example"] if source == "example" else record["steps"][0]["facts"]
        if not isinstance(holder.get(name), list):
            first = " in the first step" if source == "step" else ""
            this = f"the part {_quote(part['id'])} needs a list"
            problems.add(f"{this}, but {_quote(part['for'])} isn't one{first}.")
    if problems:
        return list(problems.values())

    # A list that a step doesn't repeat stays as it was
    lists: dict[str, list[Json]] = {}
    things: list[Thing] = []
    for i, step in enumerate(record["steps"]):
        changed = i == 0
        for part in plan["parts"]:
            source, name = part["for"].split(".")
            holder = step["facts"] if source == "step" else record["example"] if i == 0 else {}
            if name not in holder:
                continue
            if isinstance(holder[name], list):
                lists[part["for"]] = holder[name]
            else:
                every = f'in every "{step["kind"]}" step'
                problems.add(f"{_quote(part['for'])} has to be a list {every}.")
            changed = True
        if changed:
            things = _things_in(plan, lists, problems)
            _joined(things, problems)
        _step_fits(plan, step, things, problems)
    return list(problems.values())


def _things_in(plan: Named, lists: dict[str, list[Json]], problems: Found) -> list[Thing]:
    """One thing for each entry of each part's list. Says what an entry lacks."""
    seen: set[str] = set()
    things: list[Thing] = []
    for part in plan["parts"]:
        named = f"the part {_quote(part['id'])}"
        uses = [(name, wanted) for name in TEMPLATES for wanted in names(part.get(name, ""))]
        for entry in lists.get(part["for"], []):
            for name, wanted in uses:
                value = field(entry, wanted)
                number = name in NUMBERS
                if value is MISSING:
                    every = f"but not every entry of {_quote(part['for'])} has it"
                    problems.add(f"{named} uses {{{wanted}}}, {every}.")
                elif not _is_number(value) if number else name != "label" and show(value) is None:
                    kind = "a number" if number else "a word or a whole number"
                    problems.add(f'{named} uses {{{wanted}}} for "{name}", so it has to be {kind}.')
            made = fill(part["id"], _finder(entry))
            if made is None:
                continue
            if made in seen:
                problems.add(f"{named} gives the id {_quote(made)} twice.", f"{named} twice")
            seen.add(made)
            things.append((made, part, entry))
    return things


def _joined(things: list[Thing], problems: Found) -> None:
    """The parts that a line joins, and the box that holds a part, have to be there."""
    boxes = {made for made, part, _ in things if part["type"] == "box"}
    solid = {made for made, part, _ in things if part["type"] != "line"}
    for _, part, entry in things:
        for name in ("from", "to", "inside"):
            made = fill(part[name], _finder(entry)) if name in part else None
            if made is None or made in (boxes if name == "inside" else solid):
                continue
            what = "box" if name == "inside" else "part"
            this = f'the part {_quote(part["id"])} has "{name}": {_quote(made)}'
            problems.add(f"{this}, but there is no such {what}.", f"{part['id']} {name}")


def _step_fits(plan: Named, step: Named, things: list[Thing], problems: Found) -> None:
    kind = f'"{step["kind"]}"'
    if step["kind"] not in plan["looks"]:
        problems.add(f"the plan has no looks and no sentence for {kind}.")
        return
    fact = _finder(step["facts"])
    for wanted in names(plan["say"][step["kind"]]):
        if wanted not in ("n", "count") and fact(wanted) is MISSING:
            this = f"the sentence for {kind} uses {{{wanted}}}"
            problems.add(f"{this}, but that step has no such fact.")
    for look in plan["looks"][step["kind"]]:
        if "path" in look:
            path = look["path"]
            stops = fact(path[1:-1])
            known = {
                show(field(entry, names(part["id"])[0]))
                for _, part, entry in things
                if part["type"] != "line" and len(names(part["id"])) == 1
            }
            if not isinstance(stops, list):
                problems.add(f"the path {path} for {kind} has to be a fact that is a list.")
            elif not all(show(one) is not None and show(one) in known for one in stops):
                problems.add(f"the path {path} for {kind} names something that has no part.")
            continue
        missing = next((name for name in names(look["part"]) if show(fact(name)) is None), None)
        if missing is not None:
            this = f"a look for {kind} uses {{{missing}}}"
            problems.add(f"{this}, but that step has no word or whole number with that name.")
            continue
        wanted = fill(look["part"], fact) or ""
        if wanted.endswith("*"):
            found = any(made.startswith(wanted[:-1]) for made, _, _ in things)
        else:
            found = any(made == wanted for made, _, _ in things)
        if not found:
            this = f"a look for {kind} is about {_quote(wanted)}"
            problems.add(f"{this}, but there is no such part.", f"{kind} {look['part']}")


# ---------------------------------------------------------------- the rules for a finished visual


def _visual_rules(visual: Named, where: str) -> list[str]:
    problems: list[str] = []
    approaches, papers = visual["approaches"], visual["papers"]
    here = _at(where, "approaches")
    if visual["mode"] == "compare" and len(approaches) < 2:
        problems.append(f'{here} needs at least two, because the mode is "compare".')
    if visual["mode"] == "explain" and len(approaches) > 1:
        problems.append(f'{here} can have only one, because the mode is "explain".')
    for name in ("papers", "approaches"):
        ids = [one["id"] for one in visual[name]]
        twice = {one for one in ids if ids.count(one) > 1}
        problems += [f"{_at(where, name)} has {_quote(one)} twice." for one in twice]
    for i, approach in enumerate(approaches):
        this = f"{here}[{i}]"
        if not any(paper["id"] == approach["paper"] for paper in papers):
            problems.append(f'{this}.paper is {_quote(approach["paper"])}, but "papers" doesn\'t have it.')
        if approach["record"]["approach"] != approach["id"]:
            about = _quote(approach["record"]["approach"])
            problems.append(f"{this}.record is about {about}, but the approach is {_quote(approach['id'])}.")
        problems += _record_rules(approach["record"], f"{this}.record")
    problems += _plan_rules(visual["plan"], _at(where, "plan"))
    if problems:
        return problems

    records = [approach["record"] for approach in approaches]
    problems += fits(visual["plan"], records)
    example, settings = records[0]["example"], records[0]["settings"]
    for i, limit in enumerate(visual["limits"]):
        this = f"{_at(where, 'limits')}[{i}]"
        value = example.get(limit["list"])
        name = _quote(limit["list"])
        if limit["least"] > limit["most"]:
            problems.append(f'{this}.least has to be smaller than "most".')
        elif not isinstance(value, list):
            problems.append(f"{this}.list is {name}, but the example has no such list.")
        elif not limit["least"] <= len(value) <= limit["most"]:
            has = f"which has {len(value)} entries in {name}"
            problems.append(f"{this} doesn't allow the example itself, {has}.")
    for i, movable in enumerate(visual["movable"]):
        this = f"{_at(where, 'movable')}[{i}]"
        values = movable["values"]
        now = settings.get(movable["setting"], MISSING)
        if now is MISSING:
            name = _quote(movable["setting"])
            problems.append(f"{this}.setting is {name}, but the records have no such setting.")
        elif not any(_same(value, now) for value in values):
            problems.append(f"{this}.values has to contain the value that the records ran with.")
        if any(later <= earlier for earlier, later in pairwise(values)):
            problems.append(f"{this}.values has to go up.")
        wins = movable["wins"]
        if len(wins) != len(values):
            problems.append(f"{this}.wins needs one entry for each value.")
        ids = [approach["id"] for approach in approaches]
        problems += [
            f"{this}.wins has {_quote(one)}, but no approach has that id." for one in wins if one and one not in ids
        ]
        if len({one for one in wins if one}) < 2:
            problems.append(f"{this} has the same winner at every value, so it doesn't belong here.")
    return problems


# ---------------------------------------------------------------- the rules for the Checker's tests


def _sheet_rules(sheet: Named, where: str) -> list[str]:
    limits, settings, rules = sheet["limits"], sheet["settings"], sheet["rules"]
    slow = [sheet["slow"]] if "slow" in sheet else []
    up_to = [one for way in slow for one in way["upTo"]]
    # The maker gets one size for each, by its name
    problems = _twice(_at(where, "limits"), [one["list"] for one in limits])
    problems += _twice(_at(where, "settings"), [one["setting"] for one in settings])
    # "make" is always there
    problems += _twice(_at(where, "code"), ["make", *(one["test"] for one in [*rules, *slow])])
    problems += _twice(_at(where, "slow.upTo"), [one["list"] for one in up_to])
    lists = {one["list"]: one for one in limits}
    for one in settings:
        if one["setting"] in lists:
            problems.append(f"{_at(where, 'settings')} has {_quote(one['setting'])}, and a list has that name too.")
    for name in ("limits", "settings"):
        for i, one in enumerate(sheet[name]):
            if one["least"] > one["most"]:
                problems.append(f'{_at(where, name)}[{i}].least can\'t be larger than "most".')
    for i, one in enumerate(settings):
        if one["whole"] and not (_is_whole(one["least"]) and _is_whole(one["most"])):
            this = f"{_at(where, 'settings')}[{i}]"
            problems.append(f'{this} is only for whole numbers, so "least" and "most" have to be whole too.')
    for i, one in enumerate(sheet["worked"]):
        if not one["result"]:
            problems.append(f"{_at(where, 'worked')}[{i}].result is empty, so it shows nothing.")
    for i, one in enumerate(up_to):
        this, name = f"{_at(where, 'slow')}.upTo[{i}]", _quote(one["list"])
        if one["list"] not in lists:
            problems.append(f'{this}.list is {name}, but "limits" doesn\'t have it.')
        elif one["most"] < lists[one["list"]]["least"]:
            least = f"{lists[one['list']]['least']:g}"
            problems.append(f"{this} allows no example at all, because {name} has at least {least} entries.")
    return problems


def _twice(where: str, values: list[str]) -> list[str]:
    return [
        f"{where} needs {_quote(one)} for two things at once."
        for one in {one for one in values if values.count(one) > 1}
    ]


# ---------------------------------------------------------------- small helpers


def _at(where: str, name: str) -> str:
    return f"{where}.{name}" if where else name


def _quote(value: str) -> str:
    """A name or a value inside a message, never longer than a line."""
    return f'"{value[:40]}..."' if len(value) > 40 else f'"{value}"'


def names(text: str) -> list[str]:
    """The names in braces."""
    return re.findall(r"\{([^{}]+)\}", text)


def field(entry: Json, name: str) -> Json:
    """One value of an entry: by its name, by its place in a list, or the entry itself as {value}."""
    if isinstance(entry, list):
        if not re.fullmatch(r"[0-9]{1,6}", name) or int(name) >= len(entry):
            return MISSING
        return entry[int(name)]
    if isinstance(entry, dict):
        return entry.get(name, MISSING)
    return entry if name == "value" else MISSING


def _finder(entry: Json) -> Find:
    return lambda name: field(entry, name)


def show(value: Json) -> str | None:
    """A word or a whole number as text. Anything else can't be part of an id."""
    if isinstance(value, str):
        return value
    if _is_whole(value) and abs(value) < 2**53:
        return str(int(value))
    return None


def fill(text: str, find: Find) -> str | None:
    """Puts the values in place of the names. None if one is missing."""
    if any(show(find(name)) is None for name in names(text)):
        return None
    return re.sub(r"\{([^{}]+)\}", lambda match: show(find(match[1])) or "", text)


def _same(a: Json, b: Json) -> bool:
    if isinstance(a, list):
        return (
            isinstance(b, list) and len(a) == len(b) and all(_same(one, other) for one, other in zip(a, b, strict=True))
        )
    if isinstance(a, dict):
        return isinstance(b, dict) and a.keys() == b.keys() and all(_same(a[k], b[k]) for k in a)
    # In Python, True equals 1. In JSON it doesn't
    return isinstance(a, bool) == isinstance(b, bool) and bool(a == b)
