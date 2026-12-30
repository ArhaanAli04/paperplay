"""The web side of the agent server. Start it with `uvicorn paperplay_agents.main:app`."""

from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel

from . import memory_test

app = FastAPI(title="PaperPlay agents")
app.include_router(memory_test.router)


class Health(BaseModel):
    status: Literal["ok"]


@app.get("/health")
def health() -> Health:
    """Says that the server is up. It needs no sign-in, and it tells nothing else."""
    return Health(status="ok")
