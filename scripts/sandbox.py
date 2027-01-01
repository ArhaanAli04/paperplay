"""Runs the sandbox where it's slowest: in the server's own container, with a tenth of a processor. See container.sh.

The known code has to give its saved records, and bad code has to be stopped by the sandbox itself, for the same reasons
as on a fast computer.   python scripts/sandbox.py tests/known-concepts
"""

import asyncio
import json
import sys
import time
from pathlib import Path

from paperplay_agents.sandbox import HARD_STOP, Case, Ran, run

BAD = {
    "time": "while (true) {}",
    "memory": "const all = []; while (true) all.push({})",
    "error": "return process.env.MADE_UP_KEY",
}


def timed(code: str, case: Case) -> tuple[Ran, float]:
    before = time.monotonic()
    [ran] = asyncio.run(run("test", code, [case]))
    return ran, time.monotonic() - before


def main(folder: Path) -> int:
    problems = []
    for about in sorted(folder.glob("*/about.json")):
        concept = json.loads(about.read_text("utf-8"))
        for one in concept["approaches"]:
            saved = json.loads((about.parent / f"{one['id']}.record.json").read_text("utf-8"))
            code = (about.parent / f"{one['id']}.js").read_text("utf-8")
            ran, took = timed(code, Case(saved["example"], saved["settings"], concept["seed"]))
            same = ran.record is not None and all(ran.record[part] == saved[part] for part in ("steps", "result"))
            print(f"{one['id']}: {'the saved steps' if same else 'OTHER STEPS'}, after {took:.1f} seconds")
            if not same:
                problems.append(f"{one['id']}: {ran.problems}")
    for why, body in BAD.items():
        ran, took = timed(f"function method() {{ {body} }}", Case({}, {}))
        print(f"{why}: stopped after {took:.1f} seconds. {' '.join(ran.problems)}")
        # The sandbox has to stop by itself. The hard stop is for what nobody thought of
        if ran.why != why or took > HARD_STOP / 2:
            problems.append(f"{why}: it ended as {ran.why} after {took:.1f} seconds")
    print("\n".join(problems) or "the sandbox holds")
    return 1 if problems else 0


sys.exit(main(Path(sys.argv[1])))
