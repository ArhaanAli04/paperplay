"""The finished visual: put together from what the agents of its run handed on, and taken to the app's own store.

It isn't written down a second time in the database. Everything in it is there already, so it's put together again
whenever somebody asks, and is the same each time.

It's saved by PaperPlay's small Cloudflare service, which also lists, opens and deletes visuals. So the key here opens
nothing else at Cloudflare. If the service can't be reached, the run is ready all the same: the app gets the visual from
this server, and it's saved later.
"""

import asyncio
import contextlib
import json
import logging
import re
from collections.abc import Mapping
from typing import Any
from uuid import UUID

import httpx2
from fastapi import FastAPI, Request, Response
from psycopg import OperationalError
from pydantic import BaseModel

from paperplay_agents.costs import cost_of
from paperplay_agents.database import Database, Row
from paperplay_agents.formats import MOST_BYTES, Named, read_visual
from paperplay_agents.problem import Problem

# The version of the player that the Reviewer's checks belong to
PLAYER = "0.2.0"
# As the app's addresses allow it: a part of the concept, a hyphen, and eight letters of the run
LONGEST_NAME = 31
# As a visual allows it
LONGEST_CONCEPT = 90
# Next to the approaches there's the drawing plan, and it's small
ROOM = MOST_BYTES * 9 // 10
# Seconds before each new try to save. After the last one, the next start of the server tries again
WAITS = (5.0, 20.0, 60.0)
LONGEST = 30.0
# A key that somebody could guess is none
SHORTEST_KEY = 12
log = logging.getLogger("uvicorn.error")


def name_of(concept: str, run: UUID) -> str:
    """Two runs of the same concept are two visuals."""
    words = re.sub(r"[^a-z0-9]+", "-", concept.lower())[:LONGEST_NAME].strip("-") or "visual"
    return f"{words}-{run.hex[:8]}"


async def visual_of(database: Database, run: UUID) -> Named | None:
    """Only what passed: the newest code of each approach that is still in the run, and the newest drawing."""
    rows = await database.fetch("select concept, mode from runs where id = %s", run)
    approaches = await database.fetch(
        "select slug, name, line, content, record, papers.id as paper, title, authors, year, link "
        "from approaches join papers on papers.id = paper_id join lateral (select content, record, passed "
        "from attempts where approach_id = approaches.id and kind = 'code' order by number desc limit 1) as newest "
        "on passed and record is not null where approaches.run_id = %s and kept is not false and dropped = '' "
        "order by slug",
        run,
    )
    plans = await database.fetch(
        "select content from attempts where run_id = %s and kind = 'drawing' and passed order by number desc limit 1",
        run,
    )
    if not rows or not approaches or not plans:
        return None
    papers = {one: f"paper-{i}" for i, one in enumerate(dict.fromkeys(row["paper"] for row in approaches), 1)}
    cost = await cost_of(database, run)
    return {
        "version": 1,
        "id": name_of(rows[0]["concept"], run),
        "concept": _short(rows[0]["concept"]),
        "mode": rows[0]["mode"],
        "papers": [_paper(papers[one], next(row for row in approaches if row["paper"] == one)) for one in papers],
        "approaches": [
            {
                "id": row["slug"],
                "name": row["name"],
                "line": row["line"],
                "paper": papers[row["paper"]],
                "code": row["content"],
                "record": row["record"],
            }
            for row in approaches
        ],
        "plan": json.loads(plans[0]["content"]),
        "limits": [],
        "movable": [],
        "rivals": [],
        "player": PLAYER,
        "public": False,
        # If nobody asked a model, there's nothing to count
        **({"cost": cost.model_dump()} if cost.requests else {}),
    }


def _paper(name: str, row: Row) -> Named:
    return {
        "id": name,
        "title": row["title"],
        "authors": ", ".join(row["authors"]),
        "year": row["year"],
        "link": row["link"],
    }


def _short(concept: str) -> str:
    if len(concept) <= LONGEST_CONCEPT:
        return concept
    return concept[: LONGEST_CONCEPT - 1].rsplit(" ", 1)[0] + "…"


async def put_together(database: Database, run: UUID) -> str:
    """Its name, once it holds by the same rules as in the app. What doesn't never gets there, and NotRight says why."""
    visual = await visual_of(database, run)
    if not visual:
        raise RuntimeError("Something of the finished visual isn't there.")
    # It can take a second on the small server, and other questions shouldn't wait for that
    await asyncio.to_thread(read_visual, written(visual))
    return str(visual["id"])


def written(visual: Named) -> str:
    return json.dumps(visual, ensure_ascii=False, separators=(",", ":"))


async def too_large(database: Database, run: UUID) -> bool:
    """Known before anything is drawn, so that no request is spent on a visual that can't be saved."""
    rows = await database.fetch(
        "select coalesce(sum(octet_length(content) + octet_length(record::text)), 0) as bytes from approaches "
        "join lateral (select content, record, passed from attempts where approach_id = approaches.id "
        "and kind = 'code' order by number desc limit 1) as newest on passed "
        "where run_id = %s and kept is not false and dropped = ''",
        run,
    )
    return bool(rows[0]["bytes"] > ROOM)


class Store:
    """The small service at Cloudflare, as far as this server may use it: it can put a visual there, and that's all."""

    def __init__(self, addresses: list[str], key: str, transport: httpx2.AsyncBaseTransport | None = None) -> None:
        self.addresses, self.transport = addresses, transport
        self._key = key

    @staticmethod
    def of(settings: Mapping[str, str]) -> "Store | None":
        """The service has the address of the app. If there's more than one, they all have the same store."""
        addresses = [
            one.rstrip("/")
            for one in settings.get("APP_ADDRESSES", "").replace(",", " ").split()
            # The key never goes over an open line. Only the test copy is on the same computer
            if one.startswith(("https://", "http://127.0.0.1:"))
        ]
        key = settings.get("VISUALS_SAVE_KEY", "").strip()
        return Store(addresses, key) if addresses and len(key) >= SHORTEST_KEY else None

    async def save(self, name: str, text: str) -> bool:
        """True if nobody has to try again: it's there, or the owner has deleted it in the meantime."""
        for address in self.addresses:
            try:
                async with httpx2.AsyncClient(transport=self.transport, timeout=LONGEST) as client:
                    answer = await client.put(
                        f"{address}/api/visuals/{name}",
                        content=text.encode(),
                        headers={"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"},
                    )
            except httpx2.HTTPError as trouble:
                log.warning("A visual couldn't be saved yet: %s", type(trouble).__name__)
                continue
            if answer.status_code in {200, 410}:
                return True
            log.warning("A visual couldn't be saved yet: the service answered %s", answer.status_code)
        return False


class Saver:
    """Takes every finished visual to the store, and doesn't forget one that couldn't be saved yet."""

    def __init__(self, database: Database, store: Store | None, waits: tuple[float, ...] = WAITS) -> None:
        self.database, self.store, self.waits = database, store, waits
        self._task: asyncio.Task[None] | None = None
        self._more = False

    def wake(self) -> None:
        if not self.store:
            return
        if self._task:
            # It may have looked already, just before the newest one was there
            self._more = True
            return
        self._task = task = asyncio.create_task(self._work(self.store))
        task.add_done_callback(self._over)

    async def wait(self) -> None:
        """Until nothing is left to do."""
        while self._task:
            await asyncio.wait({self._task})
            await asyncio.sleep(0)

    async def close(self) -> None:
        self._more = False
        if self._task:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)

    def _over(self, task: asyncio.Task[None]) -> None:
        self._task = None
        if not task.cancelled() and (trouble := task.exception()):
            log.error("Saving visuals broke: %s", type(trouble).__name__)
        elif self._more:
            self._more = False
            self.wake()

    async def _work(self, store: Store) -> None:
        for wait in (*self.waits, None):
            with contextlib.suppress(OperationalError):
                if await self._all(store):
                    return
            if wait is not None:
                await asyncio.sleep(wait)

    async def _all(self, store: Store) -> bool:
        rows = await self.database.fetch(
            "select id, run_id from visuals where stored_at is null and run_id is not null order by saved_at"
        )
        done = True
        for row in rows:
            visual = await visual_of(self.database, row["run_id"])
            if visual and await store.save(row["id"], written(visual)):
                await self.database.fetch("update visuals set stored_at = now() where id = %s", row["id"])
            else:
                done = False
        return done


class Listed(BaseModel):
    """As in the list of the service."""

    id: str
    concept: str
    approaches: list[str]


def add_visual_calls(app: FastAPI) -> None:
    app.get("/visuals")(new_ones)
    app.get("/visuals/{name}")(new_one)
    app.delete("/visuals/{name}")(forget)


async def new_ones(request: Request) -> list[Listed]:
    """The visuals that the store may not have yet, the newest first. Everything older comes from there alone.

    A new one needs up to a minute there until every device finds it.
    """
    rows = await _database(request).fetch(
        "select visuals.id, concept, array(select name from approaches where run_id = runs.id "
        "and kept is not false and dropped = '' order by slug) as approaches "
        "from visuals join runs on runs.id = run_id "
        "where stored_at is null or stored_at > now() - interval '5 minutes' order by saved_at desc"
    )
    return [Listed(**{**row, "concept": _short(row["concept"])}) for row in rows]


async def new_one(name: str, request: Request) -> Response:
    database = _database(request)
    rows = await database.fetch(
        "select run_id from visuals where id = %s and run_id is not null "
        "and (stored_at is null or stored_at > now() - interval '5 minutes')",
        name,
    )
    visual = await visual_of(database, rows[0]["run_id"]) if rows else None
    if not visual:
        raise Problem(404, "There's no such visual.")
    return Response(written(visual), media_type="application/json")


async def forget(name: str, request: Request) -> dict[str, Any]:
    """The owner has deleted it at the service, so it isn't saved again, and this server doesn't show it any more."""
    await _database(request).fetch("delete from visuals where id = %s", name)
    return {"status": "ok"}


def _database(request: Request) -> Database:
    database: Database | None = request.app.state.database
    if not database:
        raise Problem(503, "The database isn't set up yet.")
    return database
