"""Starts the small Node programs that the server needs: the player, which draws, and the sandbox, which runs code.

Python and Node together have to fit in 512 MB, so there's never more than one at a time. None of them gets a key.
"""

import asyncio
import contextlib
import os
from asyncio.subprocess import DEVNULL, PIPE, Process
from collections.abc import AsyncIterator, Sequence
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

_one_at_a_time = asyncio.Semaphore(1)


@contextlib.asynccontextmanager
async def node(*words: str, longest_line: int = 65_536, keep_trouble: bool = True) -> AsyncIterator[Process]:
    """A Node process with these words behind "node". It's gone at the end, whatever happened."""
    async with _one_at_a_time:
        process = await asyncio.create_subprocess_exec(
            "node",
            *words,
            stdin=PIPE,
            stdout=PIPE,
            stderr=PIPE if keep_trouble else DEVNULL,
            env={"PATH": os.environ.get("PATH", "")},
            limit=longest_line,
        )
        try:
            yield process
        finally:
            # It may have ended by itself a moment ago
            with contextlib.suppress(ProcessLookupError):
                process.kill()
            await process.wait()


def small(megabytes: int) -> Sequence[str]:
    """With little memory to begin with, Node cleans up more often. That costs hardly any time and saves about 13 MB."""
    return ("--max-semi-space-size=1", f"--max-old-space-size={megabytes}")
