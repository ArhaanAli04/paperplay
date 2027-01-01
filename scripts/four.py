"""Four approaches at the same time on the free server: each Builder writes, and the Checker tests them all.

The models' answers are saved ones, and everything else is as on the server. It fails at 400 of the 512 MB.
container.sh runs it inside the server's container, with Render's limits:  python /test/four.py
"""

import asyncio
import os
import resource
import sys
import time
from uuid import uuid4

# The whole server is loaded too, because it's there while all of this happens
from paperplay_agents import main as server
from paperplay_agents.checks import Amount
from paperplay_agents.database import Database
from paperplay_agents.engine import Engine
from paperplay_agents.stand_ins import CONCEPT
from tests.four import GOOD, Four

LIMIT = 400
# More examples don't need more memory, only more time
FEW = Amount(most=60, least=20, seconds=12)


async def main() -> int:
    print(server.app.title, flush=True)
    database = Database(os.environ["DATABASE_URL"])
    crew = Four({approach: (answer,) for approach, answer in GOOD.items()}, FEW)
    engine = Engine(database, crew)
    run, began = uuid4(), time.monotonic()
    await engine.runs.start(run, CONCEPT)
    engine.wake(run)
    row, stage = None, ""
    while not row or row["stage"] not in ("ready", "stopped"):
        await asyncio.sleep(0.5)
        row = await engine.runs.one(run)
        if row and row["stage"] != stage:
            stage = row["stage"]
            print(f"{time.monotonic() - began:.0f} s  {stage}", flush=True)
    made = await engine.runs.approaches(run)
    await asyncio.gather(*engine.working)
    await engine.close()
    await database.close()
    for one in made:
        print(f"{one['name']}: {'right' if one['passed'] else one['dropped']}, with {one['tested']} examples")
    # In MB. Python's and Node's largest moments never came together, so their sum is more than was ever used
    python, node = (
        resource.getrusage(who).ru_maxrss // 1024 for who in (resource.RUSAGE_SELF, resource.RUSAGE_CHILDREN)
    )
    print(f"at most {python} MB for Python and {node} MB for Node, {python + node} of {LIMIT}")
    good = stage == "ready" and len(made) == 4 and all(one["passed"] for one in made) and python + node < LIMIT
    print("four approaches fit on the server" if good else f"this isn't good: {row}")
    return 0 if good else 1


sys.exit(asyncio.run(main()))
