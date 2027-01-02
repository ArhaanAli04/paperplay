"""The run with stand-ins, against a real Postgres: whole, cut off at every step, cancelled, and broken."""

import asyncio
import json
import sys
from collections import Counter
from collections.abc import AsyncIterator, Callable, Coroutine, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from paperplay_agents import engine as module
from paperplay_agents import nodes, pictures
from paperplay_agents.checks import Verdict
from paperplay_agents.database import Database, Row
from paperplay_agents.engine import BROKEN, TOO_MUCH, Agents, Engine, Stop
from paperplay_agents.main import make
from paperplay_agents.models import Stopped
from paperplay_agents.nodes import ROOT
from paperplay_agents.runs import CANCELLED, Busy, Desk, Lost
from paperplay_agents.stand_ins import CONCEPT, KNOWN, StandIns, wrong_at_first
from paperplay_agents.visuals import name_of
from tests.one_run import FEW, Watched
from tests.postgres import an_empty_database, needs_postgres
from tests.test_login import NEON, OWNER, SETTINGS, Neon, neon

__all__ = ["neon"]
pytestmark = needs_postgres
# What stands for the first code of A* in the answers that the app's tests use
WRONG = "a-star.js, with its mistake"
ANSWERS = ROOT / "tests" / "copy" / "stages.json"
MADE = ROOT / "tests" / "copy" / "made.json"
STAGES = ["finding", "deciding", "waiting_for_you", "building", "checking", "drawing", "reviewing", "ready"]
# Who works at which stage. The first version of A* has a mistake, so it comes back
AGENTS = {
    "find": 0,
    "decide": 1,
    "ask_you": 2,
    "build a-star 1": 3,
    "build dijkstra 1": 3,
    "check a-star 1": 4,
    "check dijkstra 1": 4,
    "build a-star 2": 3,
    "check a-star 2": 4,
    "draw": 5,
    "review": 6,
}


@pytest.fixture(autouse=True)
def a_sandbox_of_its_own(monkeypatch: pytest.MonkeyPatch) -> None:
    """Each test has its own loop, and whoever waits for the sandbox waits in the loop of the one before."""
    monkeypatch.setattr(nodes, "_one_at_a_time", asyncio.Semaphore(1))


@pytest.fixture(scope="module")
def url() -> Iterator[str]:
    """The runs of this file don't know of each other, so they can share it."""
    with an_empty_database() as address:
        yield address


@asynccontextmanager
async def server(url: str, agents: Agents | None = None, lease: float = 5) -> AsyncIterator[Engine]:
    database = Database(url, (0.05, 0.1), longest=5)
    engine = Engine(database, agents or StandIns(0, FEW), lease, waits=(0.05, 0.1))
    try:
        yield engine
    finally:
        await engine.close()
        await database.close()


async def new(engine: Engine, concept: str = CONCEPT) -> UUID:
    """Without the rule that only one is made at a time."""
    run = uuid4()
    await engine.database.fetch("insert into runs (id, concept) values (%s, %s)", run, concept)
    return run


async def until(engine: Engine, run: UUID, *stages: str) -> Row:
    async with asyncio.timeout(20):
        while True:
            row = await engine.runs.one(run)
            assert row
            if row["stage"] in stages:
                return row
            await asyncio.sleep(0.01)


async def handed_on(engine: Engine, run: UUID) -> dict[str, Any]:
    """Everything that a run leaves, without the times."""
    tables: dict[str, list[Row]] = {
        "papers": await engine.database.fetch(
            "select id, title, authors, year, link, found_in from papers where run_id = %s order by id", run
        ),
        "approaches": await engine.database.fetch(
            "select id, slug, name, line, paper_id, kept from approaches where run_id = %s order by id", run
        ),
        "attempts": await engine.database.fetch(
            "select id, approach_id, kind, number, content, complaint from attempts where run_id = %s "
            "order by approach_id, number",
            run,
        ),
        "checkpoints": await engine.database.fetch("select 1 from checkpoint_writes where thread_id = %s", str(run)),
    }
    return {name: rows for name, rows in tables.items()}


def _without_what_changes(answer: dict[str, Any]) -> dict[str, Any]:
    """An answer of the server, without its time and its id, and with the file's name in place of the code."""
    files = {wrong_at_first(): WRONG, **{path.read_text("utf-8"): path.name for path in KNOWN.glob("*.js")}}
    shown = [{**one, "code": files.get(one["code"], "")} for one in answer["approaches"]]
    kept = {name: value for name, value in answer.items() if name not in ("id", "started_at")}
    # Its name belongs to this one run. The app's tests open one that is always there
    return {**kept, "approaches": shown, "visual": answer["visual"] and "route"}


def _with_names(made: dict[str, Any]) -> dict[str, Any]:
    """How a run was made, with the files' names in place of the code and the plan."""
    files = {wrong_at_first(): WRONG, **{path.read_text("utf-8"): path.name for path in KNOWN.glob("*.js")}}
    plan = json.loads((KNOWN / "plan.json").read_text("utf-8"))
    assert all(one["plan"] == plan for one in made["drawings"])
    return {
        **made,
        "tries": [{**one, "code": files[one["code"]]} for one in made["tries"]],
        "drawings": [{**one, "plan": "plan.json"} for one in made["drawings"]],
    }


def moment(answer: dict[str, Any]) -> tuple[str, int]:
    """A stage, and which try it is. Two approaches that were wrong once are built and checked a second time."""
    return answer["stage"], max((one["attempt"] for one in answer["approaches"]), default=0)


def go(work: Callable[[], Coroutine[Any, Any, None]]) -> None:
    asyncio.run(asyncio.wait_for(work(), 60))


# ------------------------------------------------ from start to finish


def test_it_goes_through_all_stages_in_their_order(url: str) -> None:
    async def work() -> None:
        seen: list[str] = []
        lines: list[int] = []

        class Seen(StandIns):
            async def _says(self, desk: Desk, number: int, unit: str, sentence: str) -> None:
                await super()._says(desk, number, unit, sentence)
                row = await engine.runs.one(desk.run)
                assert row and row["progress"] == {"number": number, "unit": unit, "says": sentence}
                seen.append(row["stage"])

            async def check(self, desk: Desk, approach: str, number: int) -> bool:
                # Of both Builders together, whoever was last
                written = (await handed_on(engine, desk.run))["attempts"]
                newest = {row["approach_id"]: row["content"] for row in written}
                lines.append(sum(len(content.splitlines()) for content in newest.values()))
                return await super().check(desk, approach, number)

            async def build(self, desk: Desk, approach: str, number: int) -> None:
                await super().build(desk, approach, number)
                await asyncio.sleep(0.1)
                row = await engine.runs.one(desk.run)
                assert row
                seen.append(row["stage"])
                lines.append(row["progress"]["number"])

        async with server(url, Seen(0, FEW)) as engine:
            run = await new(engine)
            engine.wake(run)
            row = await until(engine, run, "ready", "stopped")
            assert (row["stage"], row["reason"], row["mode"], row["visual"]) == (
                "ready",
                "",
                "compare",
                name_of(CONCEPT, run),
            )
            assert (row["held_by"], row["free"], row["progress"]) == (None, False, {})
            await engine.close()
            # If the server had to stop right at the end, the next one puts that away
            await asyncio.wait({asyncio.create_task(engine.pick_up())}, timeout=0.3)
            made = await handed_on(engine, run)
        assert list(dict.fromkeys([*seen, "ready"])) == [one for one in STAGES if one != "checking"]
        assert lines[0] > 100
        assert {name: len(rows) for name, rows in made.items()} == {
            "papers": 2,
            "approaches": 2,
            # Three times code, and one drawing
            "attempts": 4,
            # What LangGraph wrote down is gone once it isn't needed
            "checkpoints": 0,
        }
        assert made["papers"][0]["link"].startswith("https://")
        assert {row["kept"] for row in made["approaches"]} == {True}
        assert {row["paper_id"] for row in made["approaches"]} == {row["id"] for row in made["papers"]}

    go(work)


def test_the_builders_work_side_by_side(url: str) -> None:
    async def work() -> None:
        both = asyncio.Barrier(2)

        class Together(StandIns):
            async def build(self, desk: Desk, approach: str, number: int) -> None:
                # If one waited for the other, this would never end
                if number == 1:
                    await both.wait()
                await super().build(desk, approach, number)

        async with server(url, Together(0, FEW)) as engine:
            run = await new(engine)
            engine.wake(run)
            assert (await until(engine, run, "ready", "stopped"))["stage"] == "ready"

    go(work)


# ------------------------------------------------ cut off


def test_a_server_that_dies_in_the_middle_of_any_step_loses_nothing_and_doubles_nothing(url: str) -> None:
    """Real programs that are killed the hard way: as soon as a step begins, and right before it's written down."""

    async def program(*words: str) -> tuple[int, list[str]]:
        made = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "tests.one_run", url, *words, stdout=-1, stderr=-1, cwd=Path(__file__).parents[1]
        )
        out, trouble = await made.communicate()
        assert made.returncode in (0, -9), trouble.decode()[-2000:]
        return made.returncode, out.decode().splitlines()

    async def work() -> None:
        room = asyncio.Semaphore(4)
        async with server(url) as engine:

            async def one(agent: str, when: str) -> None:
                run = await new(engine)
                async with room:
                    died, first = await program(str(run), agent, when)
                    there = await engine.runs.one(run)
                    ended, second = await program(str(run))
                what = f"{agent}, {when}"
                assert (died, ended) == (-9, 0), what
                assert there and there["stage"] == STAGES[AGENTS[agent]], what
                assert (await engine.runs.one(run) or {})["stage"] == "ready", what
                # Whoever was done isn't asked again, and only the one that was cut off is
                assert Counter(first + second) == Counter([*AGENTS, agent]), what
                assert agent in first, what
                made = await handed_on(engine, run)
                assert {name: len(rows) for name, rows in made.items()} == {
                    "papers": 2,
                    "approaches": 2,
                    "attempts": 4,
                    "checkpoints": 0,
                }, what
                assert all(row["content"] for row in made["attempts"]), what
                assert {row["kept"] for row in made["approaches"]} == {True}, what

            await engine.database.ready()
            await asyncio.gather(*(one(agent, when) for agent in AGENTS for when in ("begin", "end")))

    asyncio.run(asyncio.wait_for(work(), 120))


def test_a_server_that_is_told_to_stop_leaves_the_run_to_the_next_one_at_once(url: str) -> None:
    async def work() -> None:
        begun = asyncio.Event()

        class Slow(StandIns):
            async def check(self, desk: Desk, approach: str, number: int) -> bool:
                begun.set()
                await asyncio.sleep(60)
                return True

        async with server(url, Slow(0, FEW), lease=60) as old, server(url) as following:
            run = await new(old)
            old.wake(run)
            await begun.wait()
            # Nobody takes it away from a server that is still there
            assert not await following.runs.take(run, following.me, 5)
            await old.close()
            row = await following.runs.one(run)
            assert row and (row["stage"], row["free"], row["lost"]) == ("checking", True, 0)
            following.wake(run)
            assert (await until(following, run, "ready", "stopped"))["stage"] == "ready"

    go(work)


def test_what_a_silent_server_still_sends_is_thrown_away(url: str) -> None:
    async def work() -> None:
        async with server(url) as engine:
            run = await new(engine)
            await engine.runs.take(run, old := uuid4(), 0)
            late = Desk(engine.database, run, CONCEPT, old)
            await late.attempt(None, 1, "before")
            taken = await engine.runs.take(run, engine.me, 5)
            assert taken and taken["lost"] == 1
            for write in (
                late.enter("drawing"),
                late.attempt(None, 2, "after"),
                late.says(1, "", ""),
                late.finish("x"),
            ):
                with pytest.raises(Lost):
                    await write
            assert not await engine.runs.keep(run, old, 5)
            await engine.runs.release(run, old)
            row = await engine.runs.one(run)
            assert row and (row["stage"], row["held_by"]) == ("finding", engine.me)
            assert [one["content"] for one in (await handed_on(engine, run))["attempts"]] == ["before"]

    go(work)


def test_a_server_that_lost_its_run_notices_and_stops_working(url: str) -> None:
    async def work() -> None:
        ended = asyncio.Event()

        class Slow(StandIns):
            async def find(self, desk: Desk) -> None:
                try:
                    await asyncio.sleep(60)
                finally:
                    ended.set()

        async with server(url, Slow(0, FEW), lease=0.3) as engine:
            run = await new(engine)
            engine.wake(run)
            await asyncio.sleep(0.5)
            # It says often enough that it's there
            assert not await engine.runs.take(run, uuid4(), 5)
            await engine.database.fetch("update runs set held_by = %s where id = %s", uuid4(), run)
            await asyncio.wait_for(ended.wait(), 2)

    go(work)


def test_a_server_that_has_just_finished_a_run_isnt_stopped_while_it_writes_down_the_last_step(
    url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def work() -> None:
        ended: list[bool] = []
        finish = Desk.finish

        async def slowly(self: Desk, visual: str) -> None:
            await finish(self, visual)
            # Long enough for the server to notice that it doesn't have this run any more
            await asyncio.sleep(0.5)
            ended.append(True)

        monkeypatch.setattr(Desk, "finish", slowly)
        async with server(url, lease=0.3) as engine:
            run = await new(engine)
            engine.wake(run)
            await until(engine, run, "ready")
            await asyncio.gather(*engine.working)
            assert ended == [True]
            assert (await handed_on(engine, run))["checkpoints"] == []

    go(work)


def test_a_run_that_takes_the_server_down_again_and_again_is_stopped(url: str) -> None:
    async def work() -> None:
        async with server(url) as engine:
            run = await new(engine)
            for _ in range(module.MOST_LOST):
                await engine.runs.take(run, uuid4(), 0)
            engine.wake(run)
            assert (await until(engine, run, "ready", "stopped"))["reason"] == TOO_MUCH

            # Each stage begins to count anew
            run = await new(engine)
            await engine.runs.take(run, uuid4(), 0)
            taken = await engine.runs.take(run, engine.me, 5)
            assert taken and taken["lost"] == 1
            desk = Desk(engine.database, run, CONCEPT, engine.me)
            await desk.enter("finding")
            assert (await engine.runs.one(run) or {})["lost"] == 1
            await desk.enter("deciding")
            assert (await engine.runs.one(run) or {})["lost"] == 0

    go(work)


def test_after_a_start_the_server_goes_on_with_what_is_left(url: str) -> None:
    async def work() -> None:
        async with server(url, lease=0.3) as engine:
            free = await new(engine)
            held = await new(engine)
            await engine.runs.take(held, uuid4(), 0.5)
            picking = asyncio.create_task(engine.pick_up())
            await until(engine, free, "ready")
            await until(engine, held, "ready")
            picking.cancel()

    go(work)


def test_when_the_database_goes_away_for_a_moment_the_run_goes_on(url: str) -> None:
    async def work() -> None:
        class Cut(Watched):
            async def _says(self, desk: Desk, number: int, unit: str, sentence: str) -> None:
                # As Neon does when it goes to sleep: every connection is closed from the other side
                await desk.database.fetch(
                    "select pg_terminate_backend(pid) from pg_stat_activity "
                    "where datname = current_database() and pid <> pg_backend_pid() and state = 'idle'"
                )
                await super()._says(desk, number, unit, sentence)

        async with server(url, Cut()) as engine:
            run = await new(engine)
            engine.wake(run)
            assert (await until(engine, run, "ready", "stopped"))["stage"] == "ready"
            assert {name: len(rows) for name, rows in (await handed_on(engine, run)).items()}["attempts"] == 4

    go(work)


# ------------------------------------------------ stopped


def test_cancelling_stops_it_wherever_it_runs_and_only_once(url: str) -> None:
    async def work() -> None:
        ended = asyncio.Event()

        class Slow(StandIns):
            async def build(self, desk: Desk, approach: str, number: int) -> None:
                try:
                    await asyncio.sleep(60)
                finally:
                    ended.set()

        async with server(url, Slow(0, FEW), lease=0.3) as engine, server(url) as other:
            for canceller in (engine, other):
                ended.clear()
                run = await new(engine)
                engine.wake(run)
                await until(engine, run, "building")
                await canceller.cancel(run)
                await asyncio.wait_for(ended.wait(), 2)
                row = await engine.runs.one(run)
                assert row and (row["stage"], row["reason"], row["free"]) == ("stopped", CANCELLED, False)
                await canceller.cancel(run)
                engine.wake(run)
                await asyncio.sleep(0.1)
                assert (await engine.runs.one(run) or {})["stage"] == "stopped"
            await engine.close()
            assert (await handed_on(engine, run))["checkpoints"] == []

            done = await new(other)
            other.wake(done)
            await until(other, done, "ready")
            await other.cancel(done)
            assert (await other.runs.one(done) or {})["stage"] == "ready"

    go(work)


@pytest.mark.parametrize(
    ("trouble", "reason"),
    [
        (Stop("No paper was found."), "No paper was found."),
        (Stopped("day", "The free requests of today are used up."), "The free requests of today are used up."),
        (ValueError("words of a paper"), BROKEN),
    ],
)
def test_a_stopped_run_always_has_a_plain_reason(
    url: str, trouble: Exception, reason: str, caplog: pytest.LogCaptureFixture
) -> None:
    async def work() -> None:
        class Breaks(StandIns):
            async def check(self, desk: Desk, approach: str, number: int) -> bool:
                raise trouble

        async with server(url, Breaks(0, FEW)) as engine:
            run = await new(engine)
            engine.wake(run)
            row = await until(engine, run, "ready", "stopped")
            assert (row["stage"], row["reason"]) == ("stopped", reason)
            assert "words of a paper" not in caplog.text

    go(work)


def test_if_the_tests_themselves_dont_work_nobody_says_that_the_code_is_right(
    url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def broken(*_: object, **__: object) -> Verdict:
        return Verdict("broken", (), ("make: it doesn't run.",), 0, 0, 0)

    async def work() -> None:
        async with server(url) as engine:
            run = await new(engine)
            engine.wake(run)
            row = await until(engine, run, "ready", "stopped")
            assert (row["stage"], row["reason"]) == ("stopped", BROKEN)
            assert {one["passed"] for one in await engine.runs.approaches(run)} == {None}

    monkeypatch.setattr("paperplay_agents.stand_ins.check", broken)
    go(work)


def test_the_stand_ins_say_that_they_know_only_one_concept(url: str) -> None:
    async def work() -> None:
        async with server(url) as engine:
            run = await new(engine, "How birds flock")
            engine.wake(run)
            assert "stand-ins" in (await until(engine, run, "stopped"))["reason"]

    go(work)


# ------------------------------------------------ the calls


def test_asking_twice_starts_one_run_and_only_one_is_made_at_a_time() -> None:
    async def work(url: str) -> None:
        async with server(url) as engine:
            run = uuid4()
            await asyncio.gather(*(engine.runs.start(run, CONCEPT) for _ in range(3)))
            assert [row["id"] for row in await engine.runs.unfinished()] == [run]
            tries = await asyncio.gather(*(engine.runs.start(uuid4(), "b") for _ in range(3)), return_exceptions=True)
            assert [type(one) for one in tries] == [Busy] * 3
            # One that waits for its owner needs no room
            await engine.database.fetch("update runs set stage = 'waiting_for_you' where id = %s", run)
            tries = await asyncio.gather(*(engine.runs.start(uuid4(), "b") for _ in range(3)), return_exceptions=True)
            assert sorted(str(one) for one in tries) == ["None", "b", "b"]

    with an_empty_database() as url:
        asyncio.run(work(url))


def test_the_calls_from_the_first_to_the_last(neon: Neon) -> None:
    headers = {"Authorization": f"Bearer {neon.token()}"}
    run = str(uuid4())
    with (
        an_empty_database() as url,
        TestClient(make({**SETTINGS, "DATABASE_URL": url}, StandIns(0.2, FEW)), headers=headers) as client,
    ):
        started = client.post("/runs", json={"id": run, "concept": f"  {CONCEPT} "})
        assert started.status_code == 200
        assert started.headers["cache-control"] == "no-store"
        assert started.json()["concept"] == CONCEPT
        # Asked again because the answer got lost
        assert client.post("/runs", json={"id": run, "concept": CONCEPT}).json()["id"] == run
        other = client.post("/runs", json={"id": str(uuid4()), "concept": "Something else"})
        assert (other.status_code, other.json()) == (
            409,
            {"problem": f"“{CONCEPT}” is still being made. One at a time."},
        )
        assert [one["id"] for one in client.get("/runs").json()] == [run]

        seen = [client.get(f"/runs/{run}").json()]
        while seen[-1]["stage"] not in ("ready", "stopped"):
            seen.append(client.get(f"/runs/{run}").json())
        assert list(dict.fromkeys(one["stage"] for one in seen)) == STAGES
        # The app's tests get exactly these answers from tests/copy/agents.ts, so both sides speak of the same thing
        last = {moment(one): _without_what_changes(one) for one in seen if one["number"] or one["stage"] == "ready"}
        assert list(last.values()) == json.loads(ANSWERS.read_text("utf-8"))
        building = [one for one in seen if one["stage"] == "checking"][-1]
        assert [one["name"] for one in building["approaches"]] == ["A*", "Dijkstra"]
        assert all("function" in one["code"] for one in building["approaches"])
        visual = seen[-1]["visual"]
        assert (visual, seen[0]["visual"]) == (name_of(CONCEPT, UUID(run)), None)
        assert client.get("/runs").json() == []

        made = client.get(f"/runs/{run}/made").json()
        assert _with_names(made) == json.loads(MADE.read_text("utf-8"))
        first = made["tries"][0]
        assert (first["slug"], first["number"], first["passed"]) == ("a-star", 1, False)
        assert first["fault"]["says"] == "No other route is shorter."
        # Exactly these examples went wrong, and no more of them than were tested
        assert 0 < len(first["fault"]["wrong"]) < first["tested"] > max(first["fault"]["wrong"])
        # What the pictures are drawn from, and what the saved visual has in it too
        known = [
            {"name": name, "record": json.loads((KNOWN / f"{slug}.record.json").read_text("utf-8"))}
            for name, slug in (("A*", "a-star"), ("Dijkstra", "dijkstra"))
        ]
        assert client.get(f"/runs/{run}/records").json() == known
        for what in ("made", "records"):
            assert client.get(f"/runs/{uuid4()}/{what}").status_code == 404

        second = str(uuid4())
        client.post("/runs", json={"id": second, "concept": CONCEPT})
        stopped = client.post(f"/runs/{second}/cancel").json()
        assert (stopped["stage"], stopped["reason"]) == ("stopped", CANCELLED)
        assert client.get("/health").json() == {"status": "ok", "database": "ready"}


def test_the_app_can_ask_for_another_drawing(neon: Neon, monkeypatch: pytest.MonkeyPatch) -> None:
    """Also by pressing twice. The code stays, and only the last two agents work again."""
    wrong = ["On a phone, step 4 is wrong in this test."]
    compared = pictures.compared

    async def finds(plan: dict[str, Any], approaches: list[dict[str, Any]]) -> pictures.Compared:
        return pictures.Compared([wrong.pop()], 40) if wrong else await compared(plan, approaches)

    async def draws(_: StandIns, desk: Desk, __: list[str]) -> None:
        made = await desk.drawings()
        if made and len(made) == await desk.drawn() + 1:
            raise Stop("Nobody found a picture.")
        await desk.attempt(None, len(made) + 1, (KNOWN / "plan.json").read_text("utf-8"))

    monkeypatch.setattr(pictures, "compared", finds)
    monkeypatch.setattr(StandIns, "draw", draws)
    headers = {"Authorization": f"Bearer {neon.token()}"}
    run = str(uuid4())

    def go_on(client: TestClient) -> list[dict[str, Any]]:
        seen = [client.get(f"/runs/{run}").json()]
        while seen[-1]["stage"] not in ("ready", "stopped"):
            seen.append(client.get(f"/runs/{run}").json())
        return seen

    with (
        an_empty_database() as url,
        TestClient(make({**SETTINGS, "DATABASE_URL": url}, StandIns(0.2, FEW)), headers=headers) as client,
    ):
        client.post("/runs", json={"id": run, "concept": CONCEPT})
        last = go_on(client)[-1]
        assert (last["stage"], last["redraw"]) == ("stopped", True)
        (drawn,) = client.get(f"/runs/{run}/made").json()["drawings"]
        said = {"says": "On a phone, step 4 is wrong in this test.", "by": "checks"}
        assert (drawn["passed"], drawn["fault"], drawn["old"]) == (
            False,
            {**said, "expected": "", "got": "", "wrong": []},
            False,
        )
        for _ in range(2):
            again = client.post(f"/runs/{run}/redraw").json()
            assert (again["stage"] in {"drawing", "reviewing"}, again["reason"], again["redraw"]) == (True, "", False)
            assert again["approaches"] == last["approaches"]
        seen = go_on(client)
        assert {one["stage"] for one in seen} <= {"drawing", "reviewing", "ready"}
        assert (seen[-1]["stage"], seen[-1]["visual"]) == ("ready", name_of(CONCEPT, UUID(run)))
        drawings = client.get(f"/runs/{run}/made").json()["drawings"]
        assert [(one["number"], one["passed"], one["old"]) for one in drawings] == [(1, False, True), (2, True, False)]
        refused = client.post(f"/runs/{run}/redraw")
        assert (refused.status_code, refused.json()) == (
            409,
            {"problem": "There's no drawing here that could be tried again."},
        )


def test_an_answer_that_isnt_the_wanted_one_has_one_sentence(neon: Neon) -> None:
    headers = {"Authorization": f"Bearer {neon.token()}"}
    good = {"id": str(uuid4()), "concept": CONCEPT}
    with an_empty_database() as url, TestClient(make({**SETTINGS, "DATABASE_URL": url}), headers=headers) as client:
        assert client.get(f"/runs/{uuid4()}").status_code == 404
        assert client.post(f"/runs/{uuid4()}/cancel").status_code == 404
        assert client.post(f"/runs/{uuid4()}/redraw").status_code == 404
        bad: list[dict[str, object]] = [
            {**good, "concept": "  "},
            {**good, "concept": "a" * 301},
            {**good, "concept": "a\x00b"},
            {**good, "id": "1"},
            {"concept": CONCEPT},
        ]
        for body in bad:
            answer = client.post("/runs", json=body)
            assert (answer.status_code, answer.json()) == (422, {"problem": "The server didn't understand that."}), body
        assert client.get("/runs/1").status_code == 422
    with TestClient(make(SETTINGS), headers=headers) as client:
        assert client.get("/runs").json() == {"problem": "The database isn't set up yet."}
    # And without the owner's token, none of them answers at all
    with TestClient(make(SETTINGS)) as client:
        after = [client.post(f"/runs/{good['id']}/{what}") for what in ("cancel", "redraw")]
        for answer in (client.get("/runs"), client.post("/runs", json=good), *after):
            assert answer.status_code == 401
    assert NEON and OWNER
