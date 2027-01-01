"""The only way for AI-written code to run on the server: in QuickJS, in a Node process of its own.

That process has no keys, may read nothing but its own program, and can't reach the internet. It stops code by itself
after 2 seconds of work or 64 MB. If it doesn't, this file stops the process from outside. What comes back is checked
with the same rules as every step record before anything else sees it.
"""

import asyncio
import contextlib
import json
from asyncio.subprocess import Process
from collections.abc import AsyncGenerator, Sequence
from typing import Any, Literal, NamedTuple

from paperplay_agents.formats import NotRight, read_record
from paperplay_agents.nodes import ROOT, node, small

Why = Literal["time", "memory", "error", "record", "sandbox"]
Facts = dict[str, Any]

SANDBOX = (
    *small(64),
    # So that it can throw an engine away at once
    "--expose-gc",
    "--permission",
    f"--allow-fs-read={ROOT / 'sandbox'}",
    f"--allow-fs-read={ROOT / 'node_modules'}",
    "--disable-warning=ExperimentalWarning",
    str(ROOT / "sandbox" / "server" / "child.ts"),
)
# The same, for the Checker's tests. It checks each record by itself, so it also has to read the shared rules
TESTS = (
    *SANDBOX[:-1],
    f"--allow-fs-read={ROOT / 'player' / 'formats'}",
    str(ROOT / "sandbox" / "server" / "tests.ts"),
)
# Real seconds for one example. The free server has a tenth of a processor, so 2 seconds of work are 20 there. This is
# for the rare code that keeps the engine so busy that it can't stop by itself
HARD_STOP = 60
# Real seconds until the process is ready. On the free server, Node alone needs some of them
START = 60
# A record of 1 MB, written as text inside of JSON, where a sign can take up two
LONGEST_LINE = 2_500_000


class Case(NamedTuple):
    """What the code gets. All its random numbers start from the seed, so the same case always gives the same record."""

    example: Facts
    settings: Facts
    seed: int = 1


class Ran(NamedTuple):
    """How one case went: either a record that passed every check, or why there's none, in plain sentences."""

    record: Facts | None = None
    why: Why | None = None
    problems: tuple[str, ...] = ()


class SandboxBroken(Exception):
    """The sandbox itself doesn't work. That's never the fault of the code in it."""


async def run(approach: str, code: str, cases: Sequence[Case]) -> list[Ran]:
    """Runs one approach's code on each case, in this order."""
    job = json.dumps({"code": code, "cases": [case._asdict() for case in cases]}, allow_nan=False)
    done: list[Ran] = []
    async with node(*SANDBOX, longest_line=LONGEST_LINE) as sandbox:
        await _start(sandbox, job)
        for case in cases:
            try:
                async with asyncio.timeout(HARD_STOP):
                    line = await _line(sandbox)
            except TimeoutError:
                done.append(Ran(why="time", problems=(f"It was stopped from outside after {HARD_STOP} seconds.",)))
                break
            except ValueError:
                done.append(Ran(why="record", problems=("What came back is far too large.",)))
                break
            if not line:
                done.append(Ran(why="sandbox", problems=("The sandbox ended while this code was running.",)))
                break
            # Checking a large record takes a moment, and the server has other things to answer meanwhile
            done.append(await asyncio.to_thread(_checked, approach, case, line))
    left = len(cases) - len(done)
    return (
        done
        + [Ran(why=done[-1].why, problems=("It wasn't tried, because the case before it stopped the sandbox.",))] * left
    )


async def run_tests(job: Facts) -> AsyncGenerator[Facts]:
    """Runs one approach's code on the examples of its tests, and says for each what happened.

    It stops as soon as nobody asks for the next one. Whoever reads it decides who's at fault: see checks.py.
    """
    async with node(*TESTS, longest_line=LONGEST_LINE) as sandbox:
        await _start(sandbox, json.dumps(job, allow_nan=False))
        while True:
            try:
                # The example is made, the method runs, and then the rules and the slow version look at it
                async with asyncio.timeout(4 * HARD_STOP):
                    line = await _line(sandbox)
            except (TimeoutError, ValueError):
                raise SandboxBroken("The sandbox didn't answer as it should while it ran the tests.") from None
            if not line:
                if await sandbox.wait() == 0:
                    return
                raise SandboxBroken("The sandbox ended while it ran the tests.")
            tested: Facts = json.loads(line)
            yield tested


async def _start(sandbox: Process, job: str) -> None:
    if not sandbox.stdin or not sandbox.stderr:
        raise SandboxBroken("The sandbox has no way in.")
    try:
        async with asyncio.timeout(START):
            sandbox.stdin.write(job.encode())
            await sandbox.stdin.drain()
            sandbox.stdin.close()
            line = await _line(sandbox)
    except (TimeoutError, ConnectionError):
        line = b""
    if line.strip() != b'"ready"':
        if sandbox.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                sandbox.kill()
        trouble = await sandbox.stderr.read(2000)
        raise SandboxBroken(f"The sandbox didn't start: {trouble.decode(errors='replace')[-500:]}")


async def _line(sandbox: Process) -> bytes:
    return await sandbox.stdout.readline() if sandbox.stdout else b""


def _checked(approach: str, case: Case, line: bytes) -> Ran:
    """The example and the settings come from us, never from the code. So it can't change what it was asked."""
    try:
        said = json.loads(line)
        if not said["ok"]:
            return Ran(why=said["why"], problems=(str(said["problem"]),))
        answer = json.loads(said["answer"])
        steps, result = answer["steps"], answer["result"]
    except (ValueError, KeyError, TypeError, RecursionError):
        return Ran(why="record", problems=("What came back isn't a record.",))
    record = {
        "version": 1,
        "approach": approach,
        "example": case.example,
        "settings": case.settings,
        "seed": case.seed,
        "steps": steps,
        "result": result,
    }
    try:
        return Ran(record=read_record(json.dumps(record)))
    except NotRight as wrong:
        return Ran(why="record", problems=tuple(wrong.problems))
