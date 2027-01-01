"""How many random examples fit in one minute on the free server, whose processor is a tenth of a normal one.

Three correct methods have to pass, each with at least 100 random examples. See container.sh.
python scripts/checks.py tests/known-concepts
"""

import asyncio
import json
import sys
import time
from pathlib import Path

from paperplay_agents.checks import ON_THE_SERVER, check
from paperplay_agents.formats import read_sheet

# The birds are the slowest to check, by far
METHODS = (("route", "a-star"), ("cache", "best"), ("birds", "reynolds"))
# Real seconds that the last example may take after the minute is over
MORE = 30


def main(folder: Path) -> int:
    problems = []
    for concept, approach in METHODS:
        sheet = json.loads((folder / concept / f"{approach}.tests.json").read_text("utf-8"))
        tests = (folder / concept / "tests.js").read_text("utf-8")
        read = read_sheet(json.dumps({"version": 1, **sheet, "code": tests}))
        before = time.monotonic()
        found = asyncio.run(check(read, (folder / concept / f"{approach}.js").read_text("utf-8")))
        took = time.monotonic() - before
        print(f"{approach}: {found.state}, with {found.random} random examples in {took:.0f} seconds", flush=True)
        if found.state != "passed" or found.random < ON_THE_SERVER.least:
            problems.append(f"{approach}: {found.state}. {found.texts()} {found.trouble}")
        if took > ON_THE_SERVER.seconds + MORE:
            problems.append(f"{approach}: it took {took:.0f} seconds, and one minute was planned")
    print("\n".join(problems) or "the Checker's tools fit on the server")
    return 1 if problems else 0


sys.exit(main(Path(sys.argv[1])))
