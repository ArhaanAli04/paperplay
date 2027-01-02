"""What may cost money, and what doesn't. No request leaves this computer: every answer is saved or made up."""

import asyncio
import json
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import get_args
from uuid import UUID, uuid4

import httpx2
import pytest
from fastapi.testclient import TestClient

from paperplay_agents import models
from paperplay_agents.costs import Spending, cost_of
from paperplay_agents.crew import OneForEachRun
from paperplay_agents.database import Database, DatabaseLog
from paperplay_agents.engine import Engine
from paperplay_agents.main import make
from paperplay_agents.models import (
    EYES,
    FREE,
    HAIKU,
    JOBS,
    Ceilings,
    Job,
    Models,
    Outside,
    Question,
    Stopped,
    next_free,
)
from paperplay_agents.request_log import Entry
from paperplay_agents.runs import Desk
from paperplay_agents.stand_ins import StandIns
from tests.four import GOOD
from tests.one_run import FEW
from tests.postgres import an_empty_database, needs_postgres
from tests.saved import KNOWN
from tests.test_login import OWNER, SETTINGS, Neon, neon
from tests.test_models import KEYS, NOON, Answer, free, haiku, number, says
from tests.test_run import a_sandbox_of_its_own, go, new, server, until, url
from tests.test_tracking import Real, sheet_for

__all__ = ["a_sandbox_of_its_own", "neon", "url"]
pytestmark = needs_postgres
ANTHROPIC = "api.anthropic.com"
# What stands in for this server in the tests of the app
COPY = Path(__file__).parents[2] / "tests/copy/costs.json"


class World:
    """Both providers. Each gives its answers one after the other, and everything that was sent is kept."""

    def __init__(self, used: object = 0, free: list[Answer] | None = None, paid: list[Answer] | None = None) -> None:
        self.used, self.free, self.paid = used, free or [], paid or []
        self.sent: list[str] = []
        self.outside = Outside(httpx2.MockTransport(self.reply), lambda: NOON, self.wait)

    async def wait(self, _: float) -> None:
        await asyncio.sleep(0)

    def reply(self, request: httpx2.Request) -> httpx2.Response:
        if request.url.path.endswith("/key"):
            return httpx2.Response(200, json={"data": {"free_model_daily_requests": {"used": self.used}}})
        at = request.url.host
        self.sent.append("Haiku" if at == ANTHROPIC else "free")
        answers = self.paid if at == ANTHROPIC else self.free
        return (answers.pop(0) if len(answers) > 1 else answers[0])(request)

    def models(self, database: Database) -> Models:
        """As a run has them."""
        spending = Spending(database, KEYS, self.outside)
        log = DatabaseLog(database)
        return Models(str(uuid4()), KEYS, log, Ceilings(), self.outside, allowed=spending.allowed)


def ask(job: Job = "read") -> Question:
    return Question(job, "Be short.", "What is this about?")


def with_database(work: object) -> None:
    """A month of its own for each test, because they spend made-up money."""

    async def whole(address: str) -> None:
        database = Database(address, (0.05, 0.1), longest=5)
        try:
            await work(database)  # type: ignore[operator]
        finally:
            await database.close()

    with an_empty_database() as address:
        asyncio.run(asyncio.wait_for(whole(address), 60))


# ------------------------------------------------ the three rules, and the switch


@pytest.mark.parametrize(
    ("used", "answers", "haikus", "asked"),
    [
        # Two broken answers in a row. One isn't enough
        (0, [free("seven"), free("eight")], False, ["free", "free", "Haiku"]),
        (0, [free("seven"), free("7")], False, ["free", "free"]),
        # The free requests of the day are used up
        (45, [], False, ["Haiku"]),
        (44, [free("7")], False, ["free"]),
        # The table says that this job is Haiku's
        (0, [], True, ["Haiku"]),
    ],
)
def test_each_rule_for_haiku(
    used: int, answers: list[Answer], haikus: bool, asked: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    async def work(database: Database) -> None:
        if haikus:
            monkeypatch.setitem(JOBS, "read", HAIKU)
        world = World(used, answers, [haiku("7")])
        await Spending(database).change(True, 50)
        answered = await world.models(database).ask(ask(), number)
        assert (answered.value, world.sent) == (7, asked)
        assert (answered.rupees > 0) == ("Haiku" in asked)

    with_database(work)


def test_with_paid_use_off_not_one_paid_request_can_go_out(monkeypatch: pytest.MonkeyPatch) -> None:
    """Everything that leads to Haiku, for every job, and once by force."""
    bad: list[tuple[object, Answer]] = [
        (0, free("seven")),
        (0, free(" ")),
        (0, free("half an", "length")),
        (0, free("no no", "content_filter")),
        (0, says(503)),
        (0, says(404)),
        (45, free("7")),
        ("many", free("7")),
    ]

    async def work(database: Database) -> None:
        spending = Spending(database)
        # Never touched, then switched on and off again. The limit stays, and still means nothing
        for switched in (False, True):
            if switched:
                await spending.change(True, 50)
                await spending.change(False, 50)
            for job in get_args(Job):
                for table in (FREE, HAIKU):
                    monkeypatch.setitem(JOBS, job, table)
                    for used, answer in bad:
                        world = World(used, [answer], [haiku("7")])
                        with pytest.raises(Stopped):
                            await world.models(database).ask(ask(job), number)
                        assert "Haiku" not in world.sent, (job, table.id, used)
            world = World(0, [free("7")], [haiku("7")])
            forced = world.models(database)
            forced.only = HAIKU
            with pytest.raises(Stopped, match="paid use is switched off") as refused:
                await forced.ask(ask(), number)
            assert (refused.value.why, world.sent) == ("paid is off", [])
            # What's Haiku's job in the table is done by the free model then
            monkeypatch.setitem(JOBS, "read", HAIKU)
            assert (await world.models(database).ask(ask(), number)).value == 7 and world.sent == ["free"]
        assert await database.fetch("select 1 from ai_requests where rupees > 0 or model = %s", HAIKU.id) == []

    with_database(work)


def test_the_only_way_to_haiku_leads_past_the_switch() -> None:
    """If somebody writes a second one, this says so."""
    package = Path(models.__file__).parent
    code = {file.name: file.read_text("utf-8") for file in package.glob("*.py")}
    assert [name for name, text in code.items() if re.search(r"import anthropic|from anthropic", text)] == [
        "providers.py"
    ]
    sends = [name for name, text in code.items() if re.search(r"import .*\bsend\b|providers\.send", text)]
    assert sends == ["models.py"]
    assert code["models.py"].count("await send(") == 1
    assert code["models.py"].index("await self._allowed(") < code["models.py"].index("await send(")


def test_the_switch_counts_from_the_next_request_on() -> None:
    async def work(database: Database) -> None:
        spending = Spending(database)
        await spending.change(True, 50)
        world = World(45, [], [haiku("7")])
        asked = world.models(database)
        await asked.ask(ask(), number)
        await spending.change(False, 50)
        with pytest.raises(Stopped) as off:
            await asked.ask(ask(), number)
        assert off.value.why == "day" and world.sent == ["Haiku"]
        # And so does a smaller limit
        await spending.change(True, 1)
        with pytest.raises(Stopped, match="the limit is ₹1"):
            await asked.ask(ask(), number)
        assert world.sent == ["Haiku"]

    with_database(work)


def test_two_runs_cant_spend_the_same_rupee() -> None:
    async def work(database: Database) -> None:
        # Each request may cost up to ₹1.49, so there is room for one
        await Spending(database).change(True, 2)
        world = World(45, [], [haiku("7")])

        async def slowly(request: httpx2.Request) -> httpx2.Response:
            if request.url.host == ANTHROPIC:
                await asyncio.sleep(0.3)
            return world.reply(request)

        outside = Outside(httpx2.MockTransport(slowly), lambda: NOON, world.wait)
        crew = OneForEachRun(database, KEYS, outside=outside)
        both = [await crew(Desk(database, uuid4(), "", uuid4()), "") for _ in range(2)]
        assert both[0] is not both[1]
        done = await asyncio.gather(*(one.ask(ask(), number) for one in both), return_exceptions=True)
        assert sorted(type(one).__name__ for one in done) == ["Answered", "Stopped"]
        assert world.sent == ["Haiku"]

    with_database(work)


# ------------------------------------------------ a run without free requests waits


def crew(engine: Engine) -> Real:
    """A* is written by the time the free requests are used up."""
    return Real(
        engine.database,
        {
            "a-star code": [GOOD["a-star"]],
            "a-star tests": [sheet_for("a-star")],
            "dijkstra code": [GOOD["dijkstra"]],
            "dijkstra tests": [sheet_for("dijkstra")],
            "drawing": [(KNOWN / "route" / "plan.json").read_text("utf-8")],
        },
    )


async def waits(engine: Engine, run: UUID) -> datetime:
    async with asyncio.timeout(20):
        while True:
            row = await engine.runs.one(run)
            assert row and row["stage"] not in ("ready", "stopped"), row
            if row["waits_until"]:
                assert not row["free"]
                found: datetime = row["waits_until"]
                return found
            await asyncio.sleep(0.01)


@pytest.mark.parametrize("way", ["a new day", "Haiku"])
def test_a_run_without_free_requests_waits_and_then_goes_on_where_it_was(url: str, way: str) -> None:
    async def work() -> None:
        async with server(url) as engine:
            engine.agents = real = crew(engine)
            await Spending(engine.database).change(False, 100)
            run = await new(engine)
            real.used = 43
            engine.wake(run)
            # The tests' clock stands still at noon, and the database has the real time
            assert await waits(engine, run) == next_free(NOON) == datetime(2099, 1, 2, tzinfo=UTC)
            await asyncio.gather(*engine.working)
            await engine.database.fetch("update runs set waits_until = now() + interval '1 hour' where id = %s", run)
            assert len(real.asked) == 2
            # Looking at it changes nothing, and it's still there for its owner
            engine.wake(run)
            await asyncio.sleep(0.2)
            assert len(real.asked) == 2 and await waits(engine, run)
            assert run in [row["id"] for row in await engine.runs.unfinished()]

            if way == "Haiku":
                await Spending(engine.database).change(True, 100)
                await engine.wait_no_longer()
            else:
                real.used, real.for_runs.shared.today = 0, ("", 0)
                await engine.database.fetch("update runs set waits_until = now() where id = %s", run)
                engine.wake(run)
            row = await until(engine, run, "ready", "stopped")
            assert (row["stage"], row["waits_until"]) == ("ready", None)
            # Nothing was asked twice: two programs, two sets of tests, a drawing, a look at it, and the comparison
            assert len(real.asked) == 7 and not any(real.answers.values())
            assert real.asked[2:] == ([HAIKU.id] * 5 if way == "Haiku" else [FREE.id] * 3 + [EYES.id, FREE.id])
            cost = await cost_of(engine.database, run)
            assert (cost.requests, cost.paid, cost.rupees > 0) == (7, 5 * (way == "Haiku"), way == "Haiku")
            await Spending(engine.database).change(False, 100)

    go(work)


def test_a_waiting_run_can_be_cancelled(url: str) -> None:
    async def work() -> None:
        class Waits(StandIns):
            async def build(self, desk: Desk, approach: str, number: int) -> None:
                raise Stopped("day", "Used up.", datetime.now(UTC) + timedelta(hours=5))

        async with server(url, Waits(0, FEW)) as engine:
            run = await new(engine)
            engine.wake(run)
            await waits(engine, run)
            await engine.cancel(run)
            row = await engine.runs.one(run)
            assert row and (row["stage"], row["free"]) == ("stopped", False)
            await engine.wait_no_longer()
            assert engine.working == []

    go(work)


# ------------------------------------------------ the calls


def test_the_settings_from_the_first_look_to_the_switch(neon: Neon) -> None:
    async def spent(address: str) -> None:
        database = Database(address)
        for at, rupees in (("2099-01-01T05:00:00+00:00", 4.794), ("2098-12-31T23:59:00+00:00", 80.0)):
            await DatabaseLog(database).add(Entry(at, "a", "read", HAIKU.id, "ok", 1, 10, 10, rupees))
        await database.close()

    world = World(used=14)
    headers = {"Authorization": f"Bearer {neon.token()}"}
    keys = {"OPENROUTER_API_KEY": KEYS.openrouter, "ANTHROPIC_API_KEY": KEYS.anthropic}
    with an_empty_database() as address:
        settings = {**SETTINGS, "DATABASE_URL": address}
        with TestClient(make({**settings, **keys}, outside=world.outside), headers=headers) as client:
            first = client.get("/costs")
            assert first.json() == {**json.loads(COPY.read_text("utf-8")), "rupees": 0}
            assert KEYS.anthropic not in first.text and KEYS.openrouter not in first.text
            asyncio.run(spent(address))
            # December is over
            assert client.get("/costs").json()["rupees"] == 4.79

            refused = client.post("/costs", json={"paid": True, "rupees_a_month": None})
            assert (refused.status_code, refused.json()) == (409, {"problem": "Choose a monthly limit first."})
            for wrong in (0, 501, 2.5, "a lot", -5):
                assert client.post("/costs", json={"paid": True, "rupees_a_month": wrong}).status_code == 422, wrong
            for half in ({"paid": True}, {"rupees_a_month": 50}, {}):
                assert client.post("/costs", json=half).status_code == 422
            assert client.get("/costs").json()["paid"] is False

            on = client.post("/costs", json={"paid": True, "rupees_a_month": 50}).json()
            assert (on["paid"], on["rupees_a_month"]) == (True, 50)
            assert client.get("/costs").json() == on
            off = client.post("/costs", json={"paid": False, "rupees_a_month": 50}).json()
            assert (off["paid"], off["rupees_a_month"]) == (False, 50)
            world.used = 48
            assert client.get("/costs").json()["free"] == 0
            world.used = "many"
            assert client.get("/costs").json()["free"] is None
        # It's kept, and without keys the server says so
        with TestClient(make(settings, outside=world.outside), headers=headers) as client:
            again = client.get("/costs").json()
            assert (again["rupees_a_month"], again["free"], again["haiku"]) == (50, None, False)
    with TestClient(make(SETTINGS), headers=headers) as client:
        assert client.get("/costs").json() == {"problem": "The database isn't set up yet."}
    with TestClient(make(SETTINGS)) as client:
        body = {"paid": True, "rupees_a_month": 500}
        assert (client.get("/costs").status_code, client.post("/costs", json=body).status_code) == (401, 401)
    assert world.sent == [] and OWNER


def test_the_database_itself_allows_no_switch_without_a_limit() -> None:
    async def work(database: Database) -> None:
        for paid, limit in ((True, None), (True, 501), (False, 0)):
            with pytest.raises(Exception, match="check constraint"):
                await Spending(database).change(paid, limit)
        with pytest.raises(Exception, match="unique constraint"):
            await database.fetch("insert into spending default values")
        assert await Spending(database).allowed() == 0

    with_database(work)
