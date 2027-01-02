"""The finished visual: that it's whole and true to its run, and that it gets to the store, also if that is away."""

import asyncio
import json
from collections.abc import Iterator
from typing import Any
from uuid import UUID, uuid4

import httpx2
import pytest
from fastapi.testclient import TestClient

from paperplay_agents import visuals
from paperplay_agents.database import Database
from paperplay_agents.engine import TOO_LARGE, Engine
from paperplay_agents.formats import read_visual
from paperplay_agents.main import make
from paperplay_agents.stand_ins import CONCEPT, KNOWN, StandIns
from paperplay_agents.visuals import Saver, Store, name_of
from tests.one_run import FEW
from tests.postgres import an_empty_database, needs_postgres
from tests.test_login import NEON, SETTINGS, Neon, neon
from tests.test_run import a_sandbox_of_its_own, go, until

__all__ = ["NEON", "a_sandbox_of_its_own", "neon"]
KEY = "k" * 40
APP = "https://app.example.com"


class Service:
    """The small service at Cloudflare. "answers" are what it says next, and after that it takes everything."""

    def __init__(self, *answers: int) -> None:
        self.answers, self.asked, self.kept = list(answers), 0, dict[str, Any]()

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        self.asked += 1
        status = self.answers.pop(0) if self.answers else 200
        assert (request.method, request.headers["authorization"]) == ("PUT", f"Bearer {KEY}")
        if status == 0:
            raise httpx2.ConnectError("nobody is there")
        if status == 200:
            self.kept[str(request.url)] = json.loads(request.content)
        return httpx2.Response(status, json={})

    def store(self, *addresses: str) -> Store:
        return Store(list(addresses) or [APP], KEY, httpx2.MockTransport(self.handle))


@pytest.fixture
def url() -> Iterator[str]:
    """Of each test alone, because what isn't saved yet is saved by whoever comes next."""
    with an_empty_database() as address:
        yield address


async def a_run(database: Database, store: Store | None, concept: str = CONCEPT) -> UUID:
    """From its beginning until it's ready."""
    engine = Engine(database, StandIns(0, FEW), store=store)
    engine.saver.waits = ()
    run = uuid4()
    await database.fetch("insert into runs (id, concept) values (%s, %s)", run, concept)
    engine.wake(run)
    assert (await until(engine, run, "ready", "stopped"))["reason"] == ""
    await asyncio.gather(*engine.working)
    await engine.saver.wait()
    await engine.close()
    return run


async def stored(database: Database) -> list[bool]:
    return [row["there"] for row in await database.fetch("select stored_at is not null as there from visuals")]


# ------------------------------------------------ its name


def test_every_name_fits_into_the_apps_addresses() -> None:
    run = UUID("0c5b6f0e-0d7c-4a8e-9f0a-111111111111")
    for concept, name in {
        "Shortest route": "shortest-route-0c5b6f0e",
        "  A* & Dijkstra?! ": "a-dijkstra-0c5b6f0e",
        "सबसे छोटा रास्ता": "visual-0c5b6f0e",
        "x" * 300: f"{'x' * 31}-0c5b6f0e",
        "why does the sun never rise in the west": "why-does-the-sun-never-rise-in-0c5b6f0e",
    }.items():
        assert name_of(concept, run) == name
        assert len(name) <= 40


def test_without_a_good_key_or_a_safe_address_nothing_is_sent() -> None:
    both = {"APP_ADDRESSES": f"{APP}/, http://127.0.0.1:4173", "VISUALS_SAVE_KEY": KEY}
    store = Store.of(both)
    assert store and store.addresses == [APP, "http://127.0.0.1:4173"]
    for missing in (
        {"VISUALS_SAVE_KEY": ""},
        {"VISUALS_SAVE_KEY": "short"},
        {"APP_ADDRESSES": "http://app.example.com"},
    ):
        assert Store.of({**both, **missing}) is None
    assert Store.of({}) is None


# ------------------------------------------------ what is in it


@needs_postgres
def test_it_has_what_the_run_made_and_nothing_else(url: str) -> None:
    service = Service()

    async def work() -> None:
        database = Database(url)
        run = await a_run(database, service.store())
        name = name_of(CONCEPT, run)
        ((address, visual),) = service.kept.items()
        assert address == f"{APP}/api/visuals/{name}"
        assert read_visual(json.dumps(visual)) == visual
        assert (visual["id"], visual["concept"], visual["mode"], visual["public"]) == (name, CONCEPT, "compare", False)
        # The second version of A*, because the first one was wrong
        for approach in visual["approaches"]:
            slug = approach["id"]
            assert approach["code"] == (KNOWN / f"{slug}.js").read_text("utf-8")
            assert approach["record"] == json.loads((KNOWN / f"{slug}.record.json").read_text("utf-8"))
        assert [one["name"] for one in visual["approaches"]] == ["A*", "Dijkstra"]
        titles = {one["id"]: one["title"] for one in visual["papers"]}
        known = {
            one["name"]: one["paper"]["title"] for one in json.loads((KNOWN / "about.json").read_text())["approaches"]
        }
        assert {one["name"]: titles[one["paper"]] for one in visual["approaches"]} == known
        # Nobody asked a model, so it says nothing about costs. As soon as one was asked, it does
        assert "cost" not in visual
        await database.fetch(
            "insert into ai_requests (id, at, run, job, model, result, seconds, tokens_in, tokens_out, rupees) "
            "values (%s, now(), %s, 'write', 'a/free-one:free', 'good', 1, 1, 1, 0)",
            uuid4(),
            str(run),
        )
        counted = await visuals.visual_of(database, run)
        assert counted and counted["cost"] == {"requests": 1, "paid": 0, "rupees": 0.0}
        assert await stored(database) == [True]
        await database.close()

    go(work)


@needs_postgres
def test_a_visual_that_would_be_too_large_stops_before_anything_is_drawn(
    url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def work() -> None:
        database = Database(url)
        engine = Engine(database, StandIns(0, FEW))
        run = uuid4()
        await database.fetch("insert into runs (id, concept) values (%s, %s)", run, CONCEPT)
        monkeypatch.setattr(visuals, "ROOM", 1000)
        engine.wake(run)
        assert (await until(engine, run, "ready", "stopped"))["reason"] == TOO_LARGE
        assert await database.fetch("select 1 from attempts where kind = 'drawing'") == []
        await engine.close()
        await database.close()

    go(work)


# ------------------------------------------------ on its way to the store


@needs_postgres
def test_one_that_couldnt_be_saved_is_saved_later_and_once(url: str) -> None:
    async def work() -> None:
        database = Database(url)
        # Nobody is there, then the key is wrong, then the store has a problem. The run is ready all the same
        for trouble in (0, 401, 503):
            service = Service(trouble)
            await a_run(database, service.store())
            assert (service.asked, service.kept) == (1, {})
            await database.fetch("update visuals set saved_at = saved_at - interval '1 hour'")
            # The next server, or the same one a moment later
            saver = Saver(database, service.store(), waits=(0.01,))
            saver.wake()
            saver.wake()
            await saver.wait()
            assert (service.asked, len(service.kept)) == (2, 1)
            assert all(await stored(database))
        # With two addresses, one is enough
        service = Service(404)
        await a_run(database, service.store("https://old.example.com", APP))
        assert [address.split("/api")[0] for address in service.kept] == [APP]
        await database.close()

    go(work)


@needs_postgres
def test_one_that_the_owner_deleted_isnt_sent_again(url: str) -> None:
    async def work() -> None:
        database = Database(url)
        service = Service(410)
        await a_run(database, service.store())
        assert await stored(database) == [True]
        saver = Saver(database, service.store(), waits=())
        saver.wake()
        await saver.wait()
        assert (service.asked, service.kept) == (1, {})
        # Without a store, nothing is lost: it waits until there is one
        await a_run(database, None)
        assert sorted(await stored(database)) == [False, True]
        await database.close()

    go(work)


# ------------------------------------------------ the calls


@needs_postgres
def test_the_app_gets_a_new_visual_from_here_and_an_old_one_only_from_the_store(url: str, neon: Neon) -> None:
    async def made() -> str:
        database = Database(url)
        run = await a_run(database, None)
        await database.close()
        return name_of(CONCEPT, run)

    async def later(how: str) -> None:
        database = Database(url)
        await database.fetch("update visuals set stored_at = now() - %s::interval", how)
        await database.close()

    name = asyncio.run(made())
    headers = {"Authorization": f"Bearer {neon.token()}"}
    with TestClient(make({**SETTINGS, "DATABASE_URL": url}, StandIns(0, FEW)), headers=headers) as client:
        for age in (None, "1 minute"):
            if age:
                asyncio.run(later(age))
            listed = [{"id": name, "concept": CONCEPT, "approaches": ["A*", "Dijkstra"]}]
            assert client.get("/visuals").json() == listed
            answer = client.get(f"/visuals/{name}")
            assert answer.headers["content-type"] == "application/json"
            assert read_visual(answer.text)["id"] == name
        asyncio.run(later("1 hour"))
        assert client.get("/visuals").json() == []
        missing = client.get(f"/visuals/{name}")
        assert (missing.status_code, missing.json()) == (404, {"problem": "There's no such visual."})
        asyncio.run(later("1 minute"))
        assert client.delete(f"/visuals/{name}").json() == {"status": "ok"}
        assert client.get("/visuals").json() == []
        assert client.get(f"/visuals/{name}").status_code == 404
        # The run knows that its visual is gone
        for path in ("/visuals", f"/visuals/{name}"):
            assert client.get(path, headers={"Authorization": "Bearer nonsense"}).status_code == 401
    with TestClient(make(SETTINGS), headers=headers) as client:
        assert client.get("/visuals").status_code == 503
