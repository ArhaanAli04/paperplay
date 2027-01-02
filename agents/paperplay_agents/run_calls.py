"""The calls about runs: start one, see how far it is, stop it, try its drawing again, and list the unfinished ones."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import FastAPI, Request
from pydantic import BaseModel, StringConstraints

from paperplay_agents.costs import Cost, cost_of
from paperplay_agents.database import Row
from paperplay_agents.engine import Engine
from paperplay_agents.made import Agent, Made, Recorded, made, records
from paperplay_agents.problem import Problem
from paperplay_agents.runs import Busy, Mode, NoDrawing, Stage

AGENT_OF: dict[Stage, Agent] = {
    "finding": "finder",
    "deciding": "decider",
    "building": "builders",
    "checking": "checker",
    "drawing": "artist",
    "reviewing": "reviewer",
}


class Wanted(BaseModel):
    """The app makes up the id, so that asking twice starts one run."""

    id: UUID
    concept: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300, pattern=r"^[^\x00-\x1f]*$")
    ]


class Short(BaseModel):
    """A run in a list."""

    id: UUID
    concept: str
    stage: Stage
    # Who works on it now. Nobody, while it waits for the owner and once it's over
    agent: Agent | None
    started_at: datetime
    # It waits for the free requests of the next day, which are there from then on
    waits_until: datetime | None


# "written" means that nobody has tested it yet
type State = Literal["waiting", "writing", "written", "testing", "passed", "failed", "dropped"]


class Shown(BaseModel):
    """An approach, with the newest version of its code."""

    name: str
    code: str
    # Which try is being written or tested, from 1 to 3
    attempt: int
    state: State
    # How many examples this code was tested with so far
    tested: int
    # Why it's out of the run
    dropped: str


class Seen(Short):
    """A run with everything that the Working screen shows."""

    mode: Mode | None
    reason: str
    number: int | None
    unit: str
    says: str
    approaches: list[Shown]
    # Only once it's ready
    visual: str | None
    # It stopped at the drawing, or later. Its code is tested and right, so only the drawing has to be made again
    redraw: bool
    cost: Cost


def add_calls(app: FastAPI) -> None:
    app.get("/runs")(unfinished)
    app.post("/runs")(start)
    app.get("/runs/{run}")(look)
    app.get("/runs/{run}/made")(how)
    app.get("/runs/{run}/records")(recorded)
    app.post("/runs/{run}/cancel")(cancel)
    app.post("/runs/{run}/redraw")(redraw)


async def unfinished(request: Request) -> list[Short]:
    engine = _engine(request)
    rows = await engine.runs.unfinished()
    for row in rows:
        engine.wake(row["id"])
    return [Short(**_short(row)) for row in rows]


async def start(wanted: Wanted, request: Request) -> Seen:
    engine = _engine(request)
    try:
        await engine.runs.start(wanted.id, wanted.concept)
    except Busy as busy:
        raise _one_at_a_time(busy) from busy
    return await _seen(engine, wanted.id)


async def look(run: UUID, request: Request) -> Seen:
    """This is also what wakes a run up: if nobody works on it, this server does from now on."""
    return await _seen(_engine(request), run)


async def how(run: UUID, request: Request) -> Made:
    """Everything behind the stages: the papers, each version of the code and of the drawing, and the AI requests."""
    engine = _engine(request)
    await _there(engine, run)
    return await made(engine.database, run)


async def recorded(run: UUID, request: Request) -> list[Recorded]:
    """What the drawings are drawn from. It can be large and never changes, so it has a call of its own."""
    engine = _engine(request)
    await _there(engine, run)
    return await records(engine.database, run)


async def cancel(run: UUID, request: Request) -> Seen:
    engine = _engine(request)
    await engine.cancel(run)
    return await _seen(engine, run)


async def redraw(run: UUID, request: Request) -> Seen:
    """Keeps the tested code, and lets the Artist and the Reviewer begin anew. They get three more tries."""
    engine = _engine(request)
    await _there(engine, run)
    try:
        await engine.redraw(run)
    except Busy as busy:
        raise _one_at_a_time(busy) from busy
    except NoDrawing as none:
        raise Problem(409, "There's no drawing here that could be tried again.") from none
    return await _seen(engine, run)


async def _there(engine: Engine, run: UUID) -> None:
    if not await engine.runs.one(run):
        raise Problem(404, "There's no such run.")


def _one_at_a_time(busy: Busy) -> Problem:
    return Problem(409, f"“{busy.concept}” is still being made. One at a time.")


async def _seen(engine: Engine, run: UUID) -> Seen:
    row = await engine.runs.one(run)
    if not row:
        raise Problem(404, "There's no such run.")
    if row["free"]:
        engine.wake(run)
    shown = await engine.runs.approaches(run)
    progress = row["progress"]
    return Seen(
        **_short(row),
        mode=row["mode"],
        reason=row["reason"],
        number=progress.get("number"),
        unit=progress.get("unit", ""),
        says=progress.get("says", ""),
        approaches=[_shown(one, row["stage"]) for one in shown],
        visual=row["visual"] if row["stage"] == "ready" else None,
        redraw=row["redraw"],
        cost=await cost_of(engine.database, run),
    )


def _shown(one: Row, stage: Stage) -> Shown:
    kept = {name: one[name] for name in ("name", "code", "tested", "dropped")}
    return Shown(attempt=max(1, one["trying"]), state=_state(one, stage), **kept)


def _state(one: Row, stage: Stage) -> State:
    if one["dropped"]:
        return "dropped"
    if one["trying"] > one["number"]:
        return "writing"
    if not one["number"]:
        return "waiting"
    if one["passed"] is not None:
        return "passed" if one["passed"] else "failed"
    return "testing" if stage == "checking" else "written"


def _short(row: Row) -> Row:
    kept = {name: row[name] for name in ("id", "concept", "stage", "started_at")}
    return {**kept, "agent": AGENT_OF.get(row["stage"]), "waits_until": row["waits_until"]}


def _engine(request: Request) -> Engine:
    engine: Engine | None = request.app.state.engine
    if not engine:
        raise Problem(503, "The database isn't set up yet.")
    return engine
