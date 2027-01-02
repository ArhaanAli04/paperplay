"""The runs in the database, and who may write to them.

A run belongs to one server at a time. That server says every few seconds that it's still there. If it goes silent,
another one takes over, and from then on whatever the first one still sends is thrown away. Render starts a new version
before it stops the old one, so for a moment there really are two.

A step that was cut off is done again from its beginning. So every row has an id that follows from the run and its
place in it: the second time, it's there already.
"""

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, NamedTuple
from uuid import UUID, uuid5

from psycopg.types.json import Jsonb

from paperplay_agents.database import Connection, Database, Row
from paperplay_agents.formats import Named

type Stage = Literal[
    "finding", "deciding", "waiting_for_you", "building", "checking", "drawing", "reviewing", "ready", "stopped"
]
type Mode = Literal["compare", "explain"]
OVER = ("ready", "stopped")
CANCELLED = "You cancelled it."
# Any number will do, as long as nothing else in this database uses it
STARTING = 2027_01_02


class Lost(Exception):
    """The run isn't this server's any more: another one has it, or it was cancelled."""


class Busy(Exception):
    """Something else is being made. The free server has room for one at a time."""

    def __init__(self, concept: str) -> None:
        super().__init__(concept)
        self.concept = concept


class NoDrawing(Exception):
    """This run has no drawing to try again: it's still going, it's ready, or its code isn't tested and right."""


class Paper(NamedTuple):
    title: str
    authors: list[str]
    year: int | None
    link: str
    found_in: Literal["arxiv", "openalex", "upload", "known"]


class Approach(NamedTuple):
    slug: str
    name: str
    line: str
    # Which of the run's papers it comes from, counted from 0
    paper: int
    # What it has to do, as in task.py
    task: Named | None = None


class Fault(NamedTuple):
    """What was wrong with a version, for the app. An agent gets the whole complaint instead."""

    says: str
    # Who sent a drawing back: the Artist's own try, the plain checks, or somebody who looked at it
    by: Literal["", "artist", "checks", "look"] = ""
    # Of code
    expected: str = ""
    got: str = ""
    wrong: tuple[int, ...] = ()


class Runs:
    """Everything that is asked about runs from the outside."""

    def __init__(self, database: Database) -> None:
        self.database = database

    async def start(self, run: UUID, concept: str) -> None:
        """The app makes up the id. So if it asks twice because an answer got lost, there's still one run."""

        async def work(connection: Connection) -> None:
            busy = await _others(connection, run)
            if await _rows(connection, "select 1 from runs where id = %s", run):
                return
            if busy:
                raise Busy(busy[0]["concept"])
            await connection.execute("insert into runs (id, concept) values (%s, %s)", [run, concept])

        await self.database.run(work)

    async def redraw(self, run: UUID) -> None:
        """Goes on with the drawing of a run that stopped. Its code stays as it is, and asking twice changes nothing."""

        async def work(connection: Connection) -> None:
            busy = await _others(connection, run)
            if await _rows(
                connection,
                "select 1 from runs where id = %s and redrawn_at is not null and stage in ('drawing', 'reviewing')",
                run,
            ):
                return
            if not await _rows(connection, "select 1 from runs where id = %s and can_redraw(runs)", run):
                raise NoDrawing
            if busy:
                raise Busy(busy[0]["concept"])
            await connection.execute(
                "update runs set stage = 'drawing', reason = '', progress = '{}', lost = 0, waits_until = null, "
                "held_by = null, held_until = null, redrawn_at = now(), changed_at = now(), "
                "drawn = (select count(*) from attempts where run_id = runs.id and kind = 'drawing') where id = %s",
                [run],
            )

        await self.database.run(work)

    async def one(self, run: UUID) -> Row | None:
        """Also says if nobody works on it, and if its drawing can be tried again. "free" is never true at the end."""
        rows = await self.database.fetch(
            "select *, stage not in ('ready', 'stopped') and (held_by is null or held_until < now()) "
            "and (waits_until is null or waits_until <= now()) as free, "
            "can_redraw(runs) as redraw, "
            "(select id from visuals where run_id = runs.id) as visual from runs where id = %s",
            run,
        )
        return rows[0] if rows else None

    async def unfinished(self) -> list[Row]:
        return await self.database.fetch(
            "select * from runs where stage not in ('ready', 'stopped') order by started_at desc"
        )

    async def approaches(self, run: UUID) -> list[Row]:
        """The ones that the owner kept, each with its newest try. Also those that were dropped since then."""
        return await self.database.fetch(
            "select slug, name, dropped, trying, coalesce(number, 0) as number, passed, "
            "coalesce(content, '') as code, coalesce(tested, 0) as tested "
            "from approaches left join lateral (select * from attempts "
            "where approach_id = approaches.id and kind = 'code' order by number desc limit 1) as newest on true "
            "where approaches.run_id = %s and kept is not false order by slug",
            run,
        )

    async def stop(self, run: UUID, reason: str) -> None:
        """Ends it, whoever has it. One that is finished stays as it is."""
        await self.database.fetch(
            "update runs set stage = 'stopped', reason = %s, held_by = null, held_until = null, changed_at = now() "
            "where id = %s and stage not in ('ready', 'stopped')",
            reason,
            run,
        )

    async def wait(self, run: UUID, server: UUID, until: datetime) -> None:
        """Puts it down until there are free requests again. Everything that is done stays as it is."""
        await self.database.fetch(
            "update runs set waits_until = %s, held_by = null, held_until = null, changed_at = now() "
            "where id = %s and held_by = %s and stage not in ('ready', 'stopped')",
            until,
            run,
            server,
        )

    async def wait_no_longer(self) -> list[Row]:
        return await self.database.fetch(
            "update runs set waits_until = null where waits_until is not null "
            "and stage not in ('ready', 'stopped') returning id"
        )

    async def take(self, run: UUID, server: UUID, seconds: float) -> Row | None:
        """Gives the run to this server, unless another one has it or it's finished."""
        rows = await self.database.fetch(
            "update runs set lost = lost + (held_by is not null and held_by <> %s)::int, held_by = %s, "
            "held_until = now() + make_interval(secs => %s), waits_until = null "
            "where id = %s and stage not in ('ready', 'stopped') "
            "and (waits_until is null or waits_until <= now()) "
            "and (held_by is null or held_by = %s or held_until < now()) returning *",
            server,
            server,
            seconds,
            run,
            server,
        )
        return rows[0] if rows else None

    async def keep(self, run: UUID, server: UUID, seconds: float) -> bool:
        """Says that the server is still there. False: the run isn't its own any more."""
        rows = await self.database.fetch(
            "update runs set held_until = now() + make_interval(secs => %s) where id = %s and held_by = %s returning 1",
            seconds,
            run,
            server,
        )
        return bool(rows)

    async def release(self, run: UUID, server: UUID) -> None:
        """Leaves it for whoever asks next."""
        await self.database.fetch(
            "update runs set held_by = null, held_until = null where id = %s and held_by = %s", run, server
        )


@dataclass(frozen=True)
class Desk:
    """Where the agents put what they hand on. It only takes something as long as the run is this server's."""

    database: Database
    run: UUID
    concept: str
    server: UUID

    async def write[T](self, work: Callable[[Connection], Awaitable[T]]) -> T:
        """Everything in `work` happens, or nothing of it, and nothing if the run is lost."""

        async def mine(connection: Connection) -> T:
            held = await _rows(
                connection,
                "select 1 from runs where id = %s and held_by = %s and stage not in ('ready', 'stopped') for update",
                self.run,
                self.server,
            )
            if not held:
                raise Lost
            return await work(connection)

        return await self.database.run(mine)

    async def enter(self, stage: Stage) -> None:
        """A new stage begins without the old one's number. Coming back to the same one changes nothing."""
        await self.write(
            lambda connection: connection.execute(
                "update runs set progress = '{}', lost = 0, stage = %s, changed_at = now() "
                "where id = %s and stage <> %s",
                [stage, self.run, stage],
            )
        )

    async def says(self, number: int, unit: str, sentence: str) -> None:
        """What the app shows while the agent works. The number has to be something that has happened."""
        await self.write(lambda connection: self._say(connection, number, unit, sentence))

    async def says_lines(self, sentence: str) -> None:
        """The same, with the lines of code of all Builders. Counted while the others wait, so none is left out."""

        async def work(connection: Connection) -> None:
            written = await _rows(
                connection,
                "select distinct on (approach_id) content from attempts where run_id = %s and kind = 'code' "
                "order by approach_id, number desc",
                self.run,
            )
            lines = sum(len(row["content"].splitlines()) for row in written)
            await self._say(connection, lines, "lines of code", sentence)

        await self.write(work)

    async def papers(self, papers: Sequence[Paper]) -> None:
        async def work(connection: Connection) -> None:
            for number, paper in enumerate(papers):
                await connection.execute(
                    "insert into papers (id, run_id, title, authors, year, link, found_in) "
                    "values (%s, %s, %s, %s, %s, %s, %s) on conflict (id) do nothing",
                    [self._id("paper", number), self.run, *paper],
                )

        await self.write(work)

    async def approaches(self, mode: Mode, approaches: Sequence[Approach]) -> None:
        async def work(connection: Connection) -> None:
            await connection.execute("update runs set mode = %s where id = %s", [mode, self.run])
            for slug, name, line, paper, task in approaches:
                await connection.execute(
                    "insert into approaches (id, run_id, slug, name, line, paper_id, task) "
                    "values (%s, %s, %s, %s, %s, %s, %s) on conflict (id) do nothing",
                    [
                        self._id("approach", slug),
                        self.run,
                        slug,
                        name,
                        line,
                        self._id("paper", paper),
                        Jsonb(task) if task else None,
                    ],
                )

        await self.write(work)

    async def keep(self, slugs: Sequence[str]) -> None:
        """The owner's choice: these stay, and the others are out."""
        await self.write(
            lambda connection: connection.execute(
                "update approaches set kept = slug = any(%s) where run_id = %s", [list(slugs), self.run]
            )
        )

    async def approach(self, slug: str) -> Row:
        """Its name, its task, and what the Checker wrote down about it."""
        return (await self.database.fetch("select * from approaches where id = %s", self._id("approach", slug)))[0]

    async def tries(self, slug: str) -> list[Row]:
        """Every version of its code so far, the first one first."""
        return await self.database.fetch(
            "select * from attempts where approach_id = %s and kind = 'code' order by number",
            self._id("approach", slug),
        )

    async def drawings(self) -> list[Row]:
        """Every drawing plan so far, the first one first."""
        return await self.database.fetch(
            "select * from attempts where run_id = %s and kind = 'drawing' order by number", self.run
        )

    async def begin(self, slug: str, number: int) -> None:
        """A Builder begins with a new version."""
        await self.write(
            lambda connection: connection.execute(
                "update approaches set trying = %s where id = %s", [number, self._id("approach", slug)]
            )
        )

    async def attempt(
        self,
        slug: str | None,
        number: int,
        content: str,
        record: Named | None = None,
        unclear: Sequence[str] = (),
        complaint: str = "",
    ) -> None:
        """A version of an approach's code, or of the one drawing plan if there's no approach.

        With a complaint, it's wrong already, and the Checker doesn't have to look at it.
        """
        kind = "code" if slug else "drawing"
        fault = Fault(complaint.split("\n")[0], "" if slug else "artist") if complaint else None
        values = [
            self._id(kind, slug or "", number),
            self.run,
            self._id("approach", slug) if slug else None,
            kind,
            number,
            content,
            Jsonb(record) if record else None,
            Jsonb(list(unclear)),
            complaint,
            False if complaint else None,
            _written(fault),
        ]
        await self.write(
            lambda connection: connection.execute(
                "insert into attempts (id, run_id, approach_id, kind, number, content, record, unclear, "
                "complaint, passed, fault) values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) "
                "on conflict (id) do nothing",
                values,
            )
        )

    async def tested(self, slug: str, number: int, count: int, sentence: str) -> None:
        """How many examples a version was tested with so far."""
        await self._tested(slug, number, count, sentence)

    async def judge(
        self, slug: str, number: int, count: int, complaint: str, sentence: str, fault: Fault | None = None
    ) -> None:
        """The Checker's word on a version, after so many examples. Without a complaint, it's right."""
        await self._tested(slug, number, count, sentence, complaint, fault)

    async def saw(self, number: int, seen: Named) -> None:
        """What somebody saw in the pictures of a drawing who wasn't told what it's about."""
        await self.write(
            lambda connection: connection.execute(
                "update attempts set seen = %s where id = %s", [Jsonb(seen), self._id("drawing", "", number)]
            )
        )

    async def drawn(self) -> int:
        """How many drawing plans belong to an earlier time, before the owner said “Try the drawing again”."""
        return int((await self.database.fetch("select drawn from runs where id = %s", self.run))[0]["drawn"])

    async def judge_drawing(self, number: int, complaint: str, fault: Fault | None = None) -> None:
        """The Reviewer's word on a drawing plan. Without a complaint, it's right. With one, the Artist has to go on."""
        await self.write(
            lambda connection: connection.execute(
                "update attempts set passed = %s, complaint = %s, fault = %s where id = %s",
                [not complaint, complaint, _written(fault), self._id("drawing", "", number)],
            )
        )

    async def _tested(
        self,
        slug: str,
        number: int,
        count: int,
        sentence: str,
        complaint: str | None = None,
        fault: Fault | None = None,
    ) -> None:
        """The app shows the examples of all newest versions together, and the sentence of the first that was wrong."""

        async def work(connection: Connection) -> None:
            await connection.execute(
                "update attempts set tested = %s, passed = %s, complaint = %s, fault = %s where id = %s",
                [
                    count,
                    None if complaint is None else not complaint,
                    complaint or "",
                    _written(fault),
                    self._id("code", slug, number),
                ],
            )
            rows = await _rows(
                connection,
                "select sum(tested) as tested, (select progress from runs where id = %s) as progress from "
                "(select distinct on (approach_id) tested from attempts where run_id = %s and kind = 'code' "
                "order by approach_id, number desc) as newest",
                self.run,
                self.run,
            )
            before = rows[0]["progress"]
            says = before["says"] if before.get("stays") else sentence
            await self._say(
                connection, int(rows[0]["tested"]), "examples tested", says, bool(complaint or before.get("stays"))
            )

        await self.write(work)

    async def remember(self, slug: str, memory: Named) -> None:
        """What the Checker knows about an approach."""
        await self.write(
            lambda connection: connection.execute(
                "update approaches set checker = %s where id = %s", [Jsonb(memory), self._id("approach", slug)]
            )
        )

    async def drop(self, slug: str, why: str) -> None:
        """An approach that can't be shown. The run goes on without it."""
        await self.write(
            lambda connection: connection.execute(
                "update approaches set dropped = %s where id = %s", [why, self._id("approach", slug)]
            )
        )

    async def explain(self) -> None:
        """Only one approach is left, so there's nothing to compare any more."""
        await self.write(
            lambda connection: connection.execute("update runs set mode = 'explain' where id = %s", [self.run])
        )

    async def finish(self, visual: str) -> None:
        """The visual is there, and the run is over. Both happen, or neither."""

        async def work(connection: Connection) -> None:
            await connection.execute(
                "insert into visuals (id, run_id) values (%s, %s) "
                "on conflict (id) do update set run_id = excluded.run_id, saved_at = now()",
                [visual, self.run],
            )
            await connection.execute(
                "update runs set stage = 'ready', progress = '{}', held_by = null, held_until = null, "
                "changed_at = now() where id = %s",
                [self.run],
            )

        await self.write(work)

    async def _say(self, connection: Connection, number: int, unit: str, sentence: str, stays: bool = False) -> None:
        """A sentence that stays can't be replaced by another Checker's in this stage."""
        progress = {"number": number, "unit": unit, "says": sentence, **({"stays": True} if stays else {})}
        await connection.execute(
            "update runs set progress = %s, changed_at = now() where id = %s", [Jsonb(progress), self.run]
        )

    def _id(self, *place: object) -> UUID:
        return uuid5(self.run, "/".join(map(str, place)))


def _written(fault: Fault | None) -> Jsonb:
    return Jsonb(fault._asdict() if fault else {})


async def _others(connection: Connection, run: UUID) -> list[Row]:
    """What else is being made. Whoever asks this first is the only one who begins something until the end of `work`."""
    await connection.execute("select pg_advisory_xact_lock(%s)", [STARTING])
    return await _rows(
        connection,
        "select concept from runs where stage not in ('ready', 'stopped', 'waiting_for_you') and id <> %s",
        run,
    )


async def _rows(connection: Connection, question: str, *values: object) -> list[Row]:
    return await (await connection.execute(question.encode(), values)).fetchall()
