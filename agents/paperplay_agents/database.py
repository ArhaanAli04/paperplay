"""The one way to the database, which is Neon's Postgres on the live server.

Neon sleeps after 5 quiet minutes. It then closes every connection, and the next question has to wait until it's up
again. So a question that gets cut off is asked again. That's only safe because every row gets its id before it's sent:
write `insert ... on conflict (id) do nothing`, and a row that did arrive the first time isn't doubled.

The tables are made by the numbered files in migrations/, each once and in their order.
"""

import asyncio
import hashlib
import logging
import re
from collections.abc import Awaitable, Callable
from datetime import datetime
from pathlib import Path
from typing import Any, LiteralString, cast

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg import AsyncConnection, OperationalError
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool, PoolTimeout

from paperplay_agents.request_log import Entry

type Row = dict[str, Any]
type Connection = AsyncConnection[Row]

MIGRATIONS = Path(__file__).with_name("migrations")
# Seconds before each new try
WAITS = (0.5, 2, 5)
# Neon usually needs less than a second to wake up. This is for a bad day
LONGEST = 20
# A server that does one or two things at a time needs no more, and each one costs memory on both sides
MOST_CONNECTIONS = 4
# Shorter than Neon's 5 minutes, so that it's us who hangs up
IDLE = 240
# Any number will do, as long as nothing else in this database uses it
BUILDING = 2027_01_01
log = logging.getLogger("uvicorn.error")


class WrongTables(Exception):
    """The tables don't fit this version of the server. Only a person can say what's right."""


class Database:
    """Opens itself and builds its tables at the first question."""

    def __init__(self, url: str, waits: tuple[float, ...] = WAITS, longest: float = LONGEST) -> None:
        self.waits = waits
        # Everything that's read has names, and a statement is never kept on the other side, because Neon forgets it
        kwargs = {"autocommit": True, "row_factory": dict_row, "prepare_threshold": None, "connect_timeout": 10}
        self.pool: AsyncConnectionPool[Connection] = AsyncConnectionPool(
            direct(url),
            kwargs=kwargs,
            open=False,
            min_size=0,
            max_size=MOST_CONNECTIONS,
            max_idle=IDLE,
            timeout=longest,
            check=AsyncConnectionPool.check_connection,
        )
        self.is_ready = False
        self._one = asyncio.Lock()

    async def ready(self) -> None:
        """Builds what's missing. If that fails, the next question tries it again."""
        async with self._one:
            if self.is_ready:
                return
            await self.pool.open()
            await self._again(self._build)
            self.is_ready = True

    async def run[T](self, work: Callable[[Connection], Awaitable[T]]) -> T:
        """Everything in `work` happens, or nothing of it. It may be called more than once."""
        await self.ready()

        async def whole(connection: Connection) -> T:
            async with connection.transaction():
                return await work(connection)

        return await self._again(whole)

    async def fetch(self, question: LiteralString, *values: object) -> list[Row]:
        """One question, and all its rows."""

        async def work(connection: Connection) -> list[Row]:
            found = await connection.execute(question, values)
            return await found.fetchall() if found.description else []

        return await self.run(work)

    def saver(self) -> AsyncPostgresSaver:
        """Where LangGraph keeps the progress of a run."""
        return AsyncPostgresSaver(cast(Any, self.pool))

    async def close(self) -> None:
        await self.pool.close()

    async def _again[T](self, work: Callable[[Connection], Awaitable[T]]) -> T:
        for wait in (*self.waits, None):
            used: Connection | None = None
            try:
                async with self.pool.connection() as used:
                    return await work(used)
            except OperationalError as trouble:
                # A question that the database understood and turned down gets the same answer every time
                cut_off = isinstance(trouble, PoolTimeout) or (used is not None and used.broken)
                if wait is None or not cut_off:
                    raise
                log.warning("The database didn't answer, so it's asked again: %s", type(trouble).__name__)
            await asyncio.sleep(wait)
        raise AssertionError("The last try either gives something back or raises")

    async def _build(self, connection: Connection) -> None:
        # Two servers can start at the same time, when a new version takes over from an old one. One of them waits.
        # It asks again and again, because LangGraph's index waits for every question that is still open, even for this
        while not await _take(connection):  # noqa: ASYNC110 - the other server can't tell this one anything
            await asyncio.sleep(0.2)
        try:
            new = await _take_steps(connection, steps())
            await AsyncPostgresSaver(cast(Any, connection)).setup()
        finally:
            if not connection.broken:
                await connection.execute("select pg_advisory_unlock(%s)", [BUILDING])
        log.info("The database is ready. New steps: %s", ", ".join(new) or "none")


class DatabaseLog:
    """One row in ai_requests for each request."""

    def __init__(self, database: Database) -> None:
        self.database = database

    async def add(self, entry: Entry) -> None:
        await self.database.fetch(
            "insert into ai_requests "
            "(id, at, run, job, model, result, seconds, tokens_in, tokens_out, rupees, trouble) "
            "values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) on conflict (id) do nothing",
            entry.id,
            datetime.fromisoformat(entry.at),
            entry.run,
            entry.job,
            entry.model,
            entry.result,
            entry.seconds,
            entry.tokens_in,
            entry.tokens_out,
            entry.rupees,
            entry.trouble,
        )

    async def rupees_in(self, month: str) -> float:
        start = datetime.fromisoformat(f"{month}-01T00:00:00+00:00")
        rows = await self.database.fetch(
            "select coalesce(sum(rupees), 0) as rupees from ai_requests "
            "where at >= %s and at < %s + interval '1 month'",
            start,
            start,
        )
        return float(rows[0]["rupees"])


def direct(url: str) -> str:
    """Neon shows an address with a pooler in front. That's for many servers, and a lock doesn't work through it."""
    return re.sub(r"(@ep-[a-z0-9-]+?)-pooler\.", r"\1.", url)


def steps(folder: Path = MIGRATIONS) -> list[tuple[int, str, str]]:
    """Each step's number, its name and its SQL."""
    found = [(int(file.stem[:3]), file.stem, file.read_text("utf-8")) for file in sorted(folder.glob("*.sql"))]
    if [number for number, *_ in found] != list(range(1, len(found) + 1)):
        raise WrongTables(f"The steps have to be numbered from 1, without a gap: {[name for _, name, _ in found]}")
    return found


async def _take(connection: Connection) -> bool:
    found = await connection.execute("select pg_try_advisory_lock(%s) as mine", [BUILDING])
    return bool((await found.fetchall())[0]["mine"])


async def _take_steps(connection: Connection, wanted: list[tuple[int, str, str]]) -> list[str]:
    await connection.execute(
        "create table if not exists schema_steps (number integer primary key, name text not null, "
        "sha256 text not null, at timestamptz not null default now())"
    )
    rows = await (await connection.execute("select number, sha256 from schema_steps")).fetchall()
    done = {row["number"]: row["sha256"] for row in rows}
    new = []
    for number, name, sql in wanted:
        sha256 = hashlib.sha256(sql.encode()).hexdigest()
        if done.get(number, sha256) != sha256:
            raise WrongTables(f"The step {name} was changed after it ran. Undo that, and write a new step.")
        if number in done:
            continue
        async with connection.transaction():
            await connection.execute(sql.encode())
            await connection.execute(
                "insert into schema_steps (number, name, sha256) values (%s, %s, %s)", [number, name, sha256]
            )
        new.append(name)
    return new
