"""The web side of the agent server. Start it with `uvicorn paperplay_agents.main:app`."""

import asyncio
import logging
import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request
from pydantic import BaseModel

from paperplay_agents.database import Database

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    """Builds the tables beside everything else. The server is up at once, and doesn't end if the database is away."""
    url = os.environ.get("DATABASE_URL", "")
    app.state.database = database = Database(url) if url else None
    building = asyncio.create_task(_build(database)) if database else None
    yield
    if database and building:
        building.cancel()
        await asyncio.gather(building, return_exceptions=True)
        await database.close()
        app.state.database = None


async def _build(database: Database) -> None:
    try:
        await database.ready()
    except Exception as trouble:  # noqa: BLE001 - whatever it is, the next question to the database raises it again
        log.error("The database isn't ready: %s: %s", type(trouble).__name__, trouble)


app = FastAPI(title="PaperPlay agents", lifespan=lifespan)
app.state.database = None


class Health(BaseModel):
    status: Literal["ok"]
    database: Literal["ready", "not ready", "not set"]


@app.get("/health")
async def health(request: Request) -> Health:
    """Says that the server is up. It needs no sign-in.

    Render asks this every few seconds. So it never asks the database, or Neon would never sleep and use up its hours.
    """
    database: Database | None = request.app.state.database
    if not database:
        return Health(status="ok", database="not set")
    return Health(status="ok", database="ready" if database.is_ready else "not ready")
