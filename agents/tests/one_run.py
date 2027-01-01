# ruff: noqa: T201 - what it prints is its answer
"""One server that works on one run, and nothing else. test_run.py starts it as a program of its own, and lets it die.

python -m tests.one_run <address of the database> <run> [<agent> begin|end]

With an agent, it kills itself the hard way as soon as that agent begins, or once it has done everything except come
back. It prints who was called.
"""

import asyncio
import os
import signal
import sys
from uuid import UUID

from paperplay_agents.checks import Amount
from paperplay_agents.database import Database
from paperplay_agents.engine import Engine
from paperplay_agents.stand_ins import StandIns

LEASE = 1.0
# Enough to find the mistake in the first version of A*
FEW = Amount(most=12, least=12)


class Watched(StandIns):
    """The stand-ins, without their pauses. "dies" is who ends this program, and when."""

    def __init__(self, dies: tuple[str, str] | None = None) -> None:
        super().__init__(pace=0, amount=FEW)
        self.dies = dies
        self.at_work = 0

    def __getattribute__(self, name: str) -> object:
        found = super().__getattribute__(name)
        if name not in ("find", "decide", "ask_you", "build", "check", "draw", "review"):
            return found

        async def watched(*values: object) -> object:
            who = " ".join([name, *map(str, values[1:])]) if name in ("build", "check") else name
            print(who, flush=True)
            self.at_work += 1
            if self.dies == (who, "begin"):
                await self.end()
            handed = await found(*values)
            if self.dies == (who, "end"):
                await self.end()
            self.at_work -= 1
            return handed

        return watched

    async def end(self) -> None:
        """Of two that work side by side, only one dies, and only once it's written down that the other one is done."""
        while True:
            await asyncio.sleep(0.3)
            if self.at_work == 1:
                await asyncio.sleep(0.3)
                os.kill(os.getpid(), signal.SIGKILL)


async def main(url: str, run: UUID, dies: tuple[str, str] | None) -> None:
    database = Database(url)
    engine = Engine(database, Watched(dies), LEASE)
    try:
        while (row := await engine.runs.one(run)) and row["stage"] not in ("ready", "stopped"):
            if row["free"]:
                engine.wake(run)
            await asyncio.sleep(0.05)
        # It still puts away what LangGraph wrote down. If it couldn't, the next start would
        await asyncio.gather(*engine.working)
    finally:
        await engine.close()
        await database.close()


if __name__ == "__main__":
    address, which, *rest = sys.argv[1:]
    asyncio.run(main(address, UUID(which), (rest[0], rest[1]) if rest else None))
