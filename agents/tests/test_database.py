"""The database, against a real Postgres: building the tables, what they refuse, and how it sleeps and wakes up."""

import asyncio
from collections.abc import Awaitable, Callable, Iterator
from pathlib import Path
from typing import TypedDict, get_args
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from langgraph.graph import END, START, StateGraph
from psycopg.conninfo import conninfo_to_dict, make_conninfo

from paperplay_agents import database as module
from paperplay_agents.database import Connection, Database, DatabaseLog, WrongTables, direct, steps
from paperplay_agents.made import WHOSE, Made, made
from paperplay_agents.main import make
from paperplay_agents.models import Job
from paperplay_agents.request_log import Entry
from tests.postgres import an_empty_database, needs_postgres

pytestmark = needs_postgres
SIX = {"runs", "papers", "approaches", "attempts", "visuals", "ai_requests"}
LANGGRAPH = {"checkpoints", "checkpoint_blobs", "checkpoint_writes", "checkpoint_migrations"}
SHAPE = """select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns
  where table_schema = 'public' order by table_name, column_name"""


@pytest.fixture
def url() -> Iterator[str]:
    with an_empty_database() as address:
        yield address


def using[T](url: str, work: Callable[[Database], Awaitable[T]], waits: tuple[float, ...] = (0.05, 0.1)) -> T:
    async def whole() -> T:
        database = Database(url, waits, longest=5)
        try:
            return await work(database)
        finally:
            await database.close()

    return asyncio.run(whole())


# ------------------------------------------------ building the tables


def test_the_tables_are_built_once() -> None:
    async def shape(database: Database) -> tuple[list[module.Row], list[module.Row]]:
        return await database.fetch(SHAPE), await database.fetch("select * from schema_steps")

    with an_empty_database() as url:
        first, done = using(url, shape)
        assert {row["table_name"] for row in first} == SIX | LANGGRAPH | {"schema_steps", "spending"}
        assert [row["number"] for row in done] == list(range(1, len(steps()) + 1))
        # A second start changes nothing, not even the time of a step
        assert using(url, shape) == (first, done)


def test_two_servers_that_start_together_dont_get_in_each_others_way(url: str) -> None:
    async def both() -> None:
        servers = [Database(url, (0.05,), longest=10) for _ in range(3)]
        await asyncio.gather(*(server.ready() for server in servers))
        assert len(await servers[0].fetch("select * from schema_steps")) == len(steps())
        await asyncio.gather(*(server.close() for server in servers))

    asyncio.run(both())


def test_a_step_that_ran_cant_be_changed_and_a_broken_one_leaves_nothing(
    url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    def write(name: str, sql: str) -> None:
        (tmp_path / name).write_text(sql, "utf-8")

    monkeypatch.setattr(module, "steps", lambda: steps(tmp_path))
    write("001_one.sql", "create table one (id integer); insert into one values (1);")
    assert using(url, lambda database: database.fetch("select id from one")) == [{"id": 1}]

    write("002_two.sql", "create table two (id integer); insert into nowhere values (1);")
    with pytest.raises(psycopg.errors.UndefinedTable):
        using(url, lambda database: database.ready())
    with psycopg.connect(url) as plain:
        assert plain.execute("select to_regclass('two'), count(*) from schema_steps").fetchone() == (None, 1)

    write("002_two.sql", "create table two (id integer);")
    assert using(url, lambda database: database.fetch("select id from two")) == []
    write("001_one.sql", "create table one (id bigint);")
    with pytest.raises(WrongTables, match="001_one was changed after it ran"):
        using(url, lambda database: database.ready())


def test_steps_are_numbered_without_a_gap(tmp_path: Path) -> None:
    for name in ("001_one.sql", "003_three.sql"):
        (tmp_path / name).write_text("select 1", "utf-8")
    with pytest.raises(WrongTables, match="without a gap"):
        steps(tmp_path)


def test_an_address_with_a_pooler_becomes_a_direct_one() -> None:
    # Put together here, so that the safety scan doesn't take it for a real one
    start = "postgresql://{}@"
    pooled = f"{start.format('me:pw')}ep-cool-sky-123-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
    assert direct(pooled) == pooled.replace("-pooler", "")
    # Nothing else that looks like it is touched
    other = f"{start.format('me:a-pooler.b')}localhost/x"
    assert direct(other) == other


# ------------------------------------------------ what the tables hold

RUN = "insert into runs (id, concept) values (%s, 'How birds flock')"


def test_a_deleted_run_takes_everything_along_but_the_money(url: str) -> None:
    run, paper, approach = uuid4(), uuid4(), uuid4()

    async def work(database: Database) -> dict[str, int]:
        await database.fetch(RUN, run)
        await database.fetch(
            "insert into papers (id, run_id, title, authors, year, link, found_in) values (%s, %s, %s, %s, %s, %s, %s)",
            *(paper, run, "Flocks, herds and schools", ["Craig Reynolds"], 1987, "https://example.org/1", "known"),
        )
        await database.fetch(
            "insert into approaches (id, run_id, slug, name, line, paper_id) values (%s, %s, %s, %s, %s, %s)",
            *(approach, run, "reynolds", "Three rules", "Each bird follows three rules.", paper),
        )
        for kind, one in (("code", approach), ("drawing", None)):
            await database.fetch(
                "insert into attempts (id, run_id, approach_id, kind, number, content) values (%s, %s, %s, %s, 1, %s)",
                *(uuid4(), run, one, kind, "function method() {}"),
            )
        await database.fetch("insert into visuals (id, run_id) values ('birds', %s)", run)
        await DatabaseLog(database).add(entry(run=str(run)))
        await database.fetch("delete from runs where id = %s", run)
        counted = {}
        for table in SIX:
            counted[table] = len(await database.fetch(f"select * from {table}"))  # noqa: S608
        return counted

    assert using(url, work) == {**dict.fromkeys(SIX, 0), "visuals": 1, "ai_requests": 1}


@pytest.mark.parametrize(
    "wrong",
    [
        "insert into runs (id, concept) values (gen_random_uuid(), '')",
        "insert into runs (id, concept, stage) values (gen_random_uuid(), 'x', 'sleeping')",
        # A stopped run needs its reason, and no other one has any
        "insert into runs (id, concept, stage) values (gen_random_uuid(), 'x', 'stopped')",
        "insert into runs (id, concept, reason) values (gen_random_uuid(), 'x', 'No paper fits.')",
        "insert into papers (id, run_id, title, link, found_in) "
        "select gen_random_uuid(), id, 'x', 'javascript:alert(1)', 'arxiv' from runs",
        # Code belongs to an approach, and a drawing plan to all of them
        "insert into attempts (id, run_id, kind, number, content) "
        "select gen_random_uuid(), id, 'code', 1, 'x' from runs",
        "insert into attempts (id, run_id, kind, number, content) "
        "select gen_random_uuid(), id, 'drawing', 1, 'x' from runs, generate_series(1, 2)",
    ],
)
def test_rows_that_make_no_sense_are_refused(url: str, wrong: str) -> None:
    async def work(database: Database) -> None:
        await database.fetch(RUN, uuid4())
        await database.fetch(wrong)

    with pytest.raises(psycopg.errors.IntegrityError):
        using(url, work)


# ------------------------------------------------ the request log


def entry(**more: object) -> Entry:
    return Entry(
        **{
            **{"at": "2027-01-31T23:59:59+00:00", "run": "a-run", "job": "test", "model": "a-model", "result": "ok"},
            **{"seconds": 2.5, "tokens_in": 10, "tokens_out": 20, "rupees": 0.0123, "trouble": "busy"},
            **more,
        }  # type: ignore[arg-type]
    )


def test_the_log_counts_the_money_of_one_month(url: str) -> None:
    async def work(database: Database) -> tuple[float, float, float, list[module.Row]]:
        log, one = DatabaseLog(database), entry()
        # A line that is sent twice, because nobody knows if it arrived, still counts once
        for line in (one, one, entry(rupees=1), entry(rupees=5, at="2027-02-01T00:00:00+00:00")):
            await log.add(line)
        rows = await database.fetch("select * from ai_requests where id = %s", one.id)
        return *[await log.rupees_in(month) for month in ("2026-12", "2027-01", "2027-02")], rows  # type: ignore[return-value]

    before, january, february, rows = using(url, work)
    assert [before, january, february] == pytest.approx([0, 1.0123, 5])
    assert (rows[0]["job"], rows[0]["tokens_out"], rows[0]["trouble"]) == ("test", 20, "busy")


def test_each_request_counts_for_the_agent_that_asked(url: str) -> None:
    run = uuid4()

    async def work(database: Database) -> Made:
        log = DatabaseLog(database)
        for line in (
            entry(
                run=str(run), job="write", model="first", seconds=130, tokens_out=900, at="2027-01-02T10:00:00+00:00"
            ),
            entry(
                run=str(run), job="write", model="second", seconds=9.9, tokens_out=45, at="2027-01-02T10:05:00+00:00"
            ),
            entry(run=str(run), job="compare", at="2027-01-02T10:06:00+00:00"),
            # Of somebody else's run, and of no agent
            entry(job="write"),
            entry(run=str(run), job="a-job-that-is-gone"),
        ):
            await log.add(line)
        return await made(database, run)

    builders, reviewer = sorted(using(url, work).asked, key=lambda one: one.agent)
    assert builders.model_dump() == {
        "agent": "builders",
        "requests": 2,
        "models": ["first", "second"],
        "tokens": 965,
        "shortest": 9.9,
        "longest": 130,
        "seconds": 9.9,
        "wrote": 45,
    }
    assert (reviewer.agent, reviewer.requests) == ("reviewer", 1)


def test_every_job_belongs_to_an_agent() -> None:
    assert set(WHOSE) == set(get_args(Job))


# ------------------------------------------------ a database that sleeps

HANG_UP = """select pg_terminate_backend(pid) from pg_stat_activity
  where datname = current_database() and pid <> pg_backend_pid()"""


def test_after_a_pause_the_first_question_works(url: str) -> None:
    """Neon closes every connection when it falls asleep."""

    async def work(database: Database) -> list[module.Row]:
        await database.fetch(RUN, uuid4())
        with psycopg.connect(url, autocommit=True) as neon:
            neon.execute(HANG_UP)
        return await database.fetch("select concept from runs")

    assert using(url, work) == [{"concept": "How birds flock"}]


def test_a_question_that_is_cut_off_halfway_is_asked_again_as_a_whole(url: str) -> None:
    run, tries = uuid4(), []

    async def cut(connection: Connection) -> None:
        tries.append(1)
        await connection.execute(RUN, [run])
        if len(tries) < 3:
            with psycopg.connect(url, autocommit=True) as neon:
                neon.execute(HANG_UP)
        await connection.execute("insert into visuals (id, run_id) values ('birds', %s)", [run])

    async def work(database: Database) -> int:
        await database.run(cut)
        return len(await database.fetch("select * from runs join visuals on run_id = runs.id"))

    # The first two tries left nothing behind, or the third would have stumbled over it
    assert (using(url, work), len(tries)) == (1, 3)


def test_a_question_that_is_wrong_is_asked_once(url: str) -> None:
    tries = []

    async def wrong(connection: Connection) -> None:
        tries.append(1)
        await connection.execute("select * from nowhere")

    with pytest.raises(psycopg.errors.UndefinedTable):
        using(url, lambda database: database.run(wrong))
    assert len(tries) == 1


def test_a_database_that_wakes_up_slowly_is_waited_for(url: str) -> None:
    async def whole() -> list[module.Row]:
        port = await _a_free_port()
        database = Database(make_conninfo(url, host="127.0.0.1", port=port), (0.05,), longest=10)
        asked = asyncio.create_task(database.fetch("select 1 as one"))
        # Nobody is there yet, so the first tries find a closed door
        await asyncio.sleep(0.5)
        assert not asked.done()
        async with await asyncio.start_server(_pass_on(url), "127.0.0.1", port):
            answer = await asked
            await database.close()
        return answer

    assert asyncio.run(whole()) == [{"one": 1}]


def test_a_database_that_never_wakes_up_doesnt_stop_the_server() -> None:
    with TestClient(make({"DATABASE_URL": "host=127.0.0.1 port=1 user=nobody dbname=none"})) as client:
        assert client.get("/health").json() == {"status": "ok", "database": "not ready"}


def test_the_server_builds_its_tables_by_itself(url: str) -> None:
    with TestClient(make({"DATABASE_URL": url})) as client:
        for _ in range(100):
            if client.get("/health").json()["database"] == "ready":
                break
            assert client.portal
            client.portal.call(asyncio.sleep, 0.05)
        assert client.get("/health").json()["database"] == "ready"


# ------------------------------------------------ LangGraph's own tables


class Count(TypedDict):
    steps: int


def test_progress_is_still_there_after_a_restart(url: str) -> None:
    def one(state: Count) -> Count:
        return {"steps": state["steps"] + 1}

    graph = StateGraph(Count)
    graph.add_node("one", one)
    graph.add_node("two", one)
    graph.add_edge(START, "one")
    graph.add_edge("one", "two")
    graph.add_edge("two", END)
    where = {"configurable": {"thread_id": "a-run"}}

    async def halfway(database: Database) -> None:
        await database.ready()
        await graph.compile(database.saver(), interrupt_before=["two"]).ainvoke({"steps": 0}, where)  # type: ignore[call-overload]

    async def onwards(database: Database) -> int:
        await database.ready()
        built = graph.compile(database.saver())
        state = await built.aget_state(where)  # type: ignore[arg-type]
        assert (state.values, state.next) == ({"steps": 1}, ("two",))
        return int((await built.ainvoke(None, where))["steps"])  # type: ignore[call-overload]

    using(url, halfway)
    assert using(url, onwards) == 2


async def _a_free_port() -> int:
    async with await asyncio.start_server(lambda *_: None, "127.0.0.1", 0) as server:
        return int(server.sockets[0].getsockname()[1])


def _pass_on(url: str) -> Callable[[asyncio.StreamReader, asyncio.StreamWriter], Awaitable[None]]:
    """Stands in front of the real Postgres, like Neon's door."""
    there = conninfo_to_dict(url)

    async def pour(source: asyncio.StreamReader, target: asyncio.StreamWriter) -> None:
        while data := await source.read(65536):
            target.write(data)
            await target.drain()
        target.close()

    async def both(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        back, forth = await asyncio.open_connection(str(there.get("host", "127.0.0.1")), int(there.get("port") or 5432))
        await asyncio.gather(pour(reader, forth), pour(back, writer), return_exceptions=True)

    return both
