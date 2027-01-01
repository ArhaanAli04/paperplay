"""Breaks good files at random, and asks both checkers what's wrong. In agents/:

uv run python ../scripts/compare_checkers.py [how many] [seed]

The checker in TypeScript is for the app, the one in Python for the agents. If they ever disagree, an agent hands on
something that the app then can't show. The same seed always gives the same files.
"""

import copy
import json
import random
import subprocess
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "agents"))

from paperplay_agents.formats import NotRight, read_plan, read_record, read_sheet, read_visual  # noqa: E402

Json = Any

READERS = {"record": read_record, "plan": read_plan, "visual": read_visual, "sheet": read_sheet}
WORDS = ["", "A", "place-A", "{place}", "{", "constructor", "__proto__", "toString", "ä" * 45, "😀", "count", "step.x"]
WORDS += ["movement", "percent", "free", "arrow", "box", "0", "1", "a\n", "example.roads", "{0}", "{value}", "place-*"]
VALUES: list[Json] = [None, True, False, 0, 1, -1, 2.5, 1.0, 1e21, -0.0, 101, 10**400, [], {}, [1], ["A"], *WORDS]


def places(value: Json, path: tuple[Any, ...] = ()) -> list[tuple[Any, ...]]:
    """The way to everything in a file."""
    inner = value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ()
    return [path, *(way for name, one in inner for way in places(one, (*path, name)))]


def broken(value: Json, dice: random.Random) -> Json:
    value = copy.deepcopy(value)
    for _ in range(dice.choice([1, 1, 1, 2, 3])):
        *way, last = dice.choice(places(value)[1:])
        holder = value
        for name in way:
            holder = holder[name]
        match dice.randrange(6):
            case 0:
                del holder[last]
            case 1 if isinstance(holder, list):
                holder.insert(last, copy.deepcopy(dice.choice(holder)))
            case 2 if isinstance(holder, dict):
                holder[dice.choice(WORDS)] = holder[last]
            case 3:
                other = dice.choice(places(value)[1:])
                found = value
                for name in other:
                    found = found[name]
                holder[last] = copy.deepcopy(found)
            case _:
                holder[last] = copy.deepcopy(dice.choice(VALUES))
        if not value:
            break
    return value


def answer(kind: str, text: str) -> list[str]:
    try:
        READERS[kind](text)
    except NotRight as wrong:
        return wrong.problems
    return []


def main() -> int:
    how_many = int(sys.argv[1]) if len(sys.argv) > 1 else 5000
    dice = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 1)  # noqa: S311
    good = {
        kind: json.loads((ROOT / f"tests/formats/good/four-places.{kind}.json").read_text("utf-8")) for kind in READERS
    }
    files = []
    for _ in range(how_many):
        kind = dice.choice(list(good))
        files.append({"kind": kind, "text": json.dumps(broken(good[kind], dice), ensure_ascii=dice.random() < 0.5)})
    node = ["node", str(ROOT / "player/formats/answers.ts")]
    done = subprocess.run(node, input=json.dumps(files), capture_output=True, text=True, check=True)  # noqa: S603
    theirs = json.loads(done.stdout)
    ours = [answer(file["kind"], file["text"]) for file in files]
    apart = [i for i in range(how_many) if ours[i] != theirs[i]]
    for i in apart[:5]:
        print(f"{files[i]['kind']}: {files[i]['text']}\n  Python:     {ours[i]}\n  TypeScript: {theirs[i]}\n")
    refused = sum(1 for one in ours if one)
    print(f"{how_many} files, {refused} of them refused, {len({p for one in ours for p in one})} different complaints")
    print(f"{len(apart)} files with two different answers")
    return 1 if apart else 0


if __name__ == "__main__":
    sys.exit(main())
