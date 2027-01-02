"""The web side of the agent server. Start it with `uvicorn paperplay_agents.main:app`.

Everything is closed unless it's in OPEN. So a new call can't be open because somebody forgot about the login.
"""

import asyncio
import logging
import os
from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import OperationalError
from pydantic import BaseModel
from starlette.middleware.cors import CORSMiddleware

from paperplay_agents.costs import Spending, add_cost_calls
from paperplay_agents.database import Database
from paperplay_agents.engine import Agents, Engine
from paperplay_agents.login import Login, Refused
from paperplay_agents.models import Outside
from paperplay_agents.problem import Problem
from paperplay_agents.providers import Keys
from paperplay_agents.run_calls import add_calls
from paperplay_agents.stand_ins import StandIns
from paperplay_agents.tracking import Tracker
from paperplay_agents.visuals import Store, add_visual_calls

log = logging.getLogger("uvicorn.error")
OPEN = {"/health"}


def make(
    settings: dict[str, str],
    agents: Agents | None = None,
    tracker: Tracker | None = None,
    outside: Outside | None = None,
) -> FastAPI:
    """The server with these settings. Each one that is missing closes something, and never opens it."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        """Builds the tables beside everything else. The server is up at once, and stays up if the database is away."""
        url = settings.get("DATABASE_URL", "")
        app.state.database = database = Database(url) if url else None
        app.state.engine = engine = (
            Engine(
                database,
                agents or StandIns(),
                tracker=tracker or Tracker.from_settings(settings),
                store=Store.of(settings),
            )
            if database
            else None
        )
        app.state.spending = Spending(database, Keys.of(settings), outside) if database else None
        building = asyncio.create_task(_build(database, engine)) if database and engine else None
        yield
        if database and engine and building:
            building.cancel()
            await asyncio.gather(building, return_exceptions=True)
            await engine.close()
            await database.close()
            app.state.database = app.state.engine = app.state.spending = None

    # Without its own pages about the calls, because nobody needs them who isn't signed in
    app = FastAPI(title="PaperPlay agents", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.database = app.state.engine = app.state.spending = None
    login = Login.from_environment(settings)

    @app.middleware("http")
    async def only_the_owner(request: Request, go_on: Callable[[Request], Awaitable[Response]]) -> Response:
        if request.url.path not in OPEN:
            try:
                request.state.email = await login.check(request.headers.get("authorization"))
            except Refused as refused:
                return _problem(refused.status, refused.says)
        answer = await go_on(request)
        answer.headers["Cache-Control"] = "no-store"
        return answer

    # Added last, so it comes first: a browser asks without a token if it may call at all
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.get("APP_ADDRESSES", "").replace(",", " ").split(),
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        max_age=3600,
    )
    app.get("/health")(health)
    app.get("/me")(me)
    add_calls(app)
    add_cost_calls(app)
    add_visual_calls(app)
    app.add_exception_handler(Problem, _say)
    app.add_exception_handler(RequestValidationError, _say)
    app.add_exception_handler(OperationalError, _say)
    return app


def _problem(status: int, says: str) -> JSONResponse:
    return JSONResponse({"problem": says}, status, {"Cache-Control": "no-store"})


async def _say(_: Request, trouble: Exception) -> JSONResponse:
    """Every answer that isn't the wanted one has one sentence for people, and never what was sent."""
    if isinstance(trouble, Problem):
        return _problem(trouble.status, trouble.says)
    if isinstance(trouble, RequestValidationError):
        return _problem(422, "The server didn't understand that.")
    log.error("The database didn't answer a call: %s", type(trouble).__name__)
    return _problem(503, "The database doesn't answer. Try again in a moment.")


async def _build(database: Database, engine: Engine) -> None:
    try:
        await database.ready()
        await engine.pick_up()
    except Exception as trouble:  # noqa: BLE001 - whatever it is, the next question to the database raises it again
        log.error("The database isn't ready: %s: %s", type(trouble).__name__, trouble)


class Health(BaseModel):
    status: Literal["ok"]
    database: Literal["ready", "not ready", "not set"]


async def health(request: Request) -> Health:
    """Says that the server is up. It needs no sign-in.

    Render asks this every few seconds. So it never asks the database, or Neon would never sleep and use up its hours.
    """
    database: Database | None = request.app.state.database
    if not database:
        return Health(status="ok", database="not set")
    return Health(status="ok", database="ready" if database.is_ready else "not ready")


class Me(BaseModel):
    email: str


async def me(request: Request) -> Me:
    """Who is signed in. The app asks this to see if its token is good here."""
    return Me(email=request.state.email)


app = make(dict(os.environ))
