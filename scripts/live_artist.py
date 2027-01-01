"""Asks a real model for the drawings of the three trial concepts, on GitHub. In agents/, and started by live.yml:

uv run python ../scripts/live_artist.py <most requests>

An answer is a drawing plan, which is no program. Plain code checks it, and the player tries it, as in a run.
"""

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "agents"))

from paperplay_agents.models import Ceilings, Models, Stopped  # noqa: E402
from paperplay_agents.providers import Keys  # noqa: E402
from paperplay_agents.request_log import FileLog  # noqa: E402
from tests.artist_live import plans_for  # noqa: E402
from tests.saved import TRIAL  # noqa: E402


async def main(most: int) -> None:
    log = FileLog(ROOT / "out" / "live.jsonl")
    models = Models("live", Keys.from_environment(), log, Ceilings(concept=most))
    # One after the other, so that the first ones are finished if the requests run out
    for concept in TRIAL:
        try:
            plans = await plans_for(concept, models)
        except Stopped as stopped:
            # That's no failed run, so nobody gets a mail for it
            print(f"{concept}: {stopped.says}")
            break
        print(f"{concept}: {'not right yet' if plans[-1].complaint else 'right'}, after {len(plans)} plans")
        for plan in plans:
            print(f"  {plan.complaint or 'Nothing was found.'}\n{plan.text}\n")
    print(f"{models.requests} requests of {most}")
    print(log.path.read_text("utf-8") if log.path.exists() else "")


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1])))
