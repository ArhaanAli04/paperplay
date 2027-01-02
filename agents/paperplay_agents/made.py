"""How a run was made, for the log, the code, the drawings and the facts that the app shows beside its stages.

Nothing here is written down for the app alone. It's read from what the agents handed on and from the log of the AI
requests, so a number that isn't there was never counted, and the app leaves it out.
"""

import json
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from paperplay_agents.database import Database, Row

type Agent = Literal["finder", "decider", "builders", "checker", "artist", "reviewer"]
# Whose work each kind of AI request is
WHOSE: dict[str, Agent] = {
    "find": "finder",
    "read": "finder",
    "decide": "decider",
    "write": "builders",
    "test": "checker",
    "draw": "artist",
    "look": "reviewer",
    "compare": "reviewer",
}


class Paper(BaseModel):
    title: str
    authors: list[str]
    year: int | None


class Fault(BaseModel):
    """What was wrong with a version."""

    says: str
    by: str
    expected: str
    got: str
    # Which of its examples went wrong, counted from 0
    wrong: list[int]


class Try(BaseModel):
    """A version of an approach's code."""

    slug: str
    name: str
    number: int
    code: str
    tested: int
    # Nothing until the Checker is done with it
    passed: bool | None
    fault: Fault | None


class Drawing(BaseModel):
    """A plan of the one drawing for all approaches."""

    number: int
    # As the Artist wrote it. Nothing, if that isn't even JSON
    plan: dict[str, Any] | None
    passed: bool | None
    fault: Fault | None
    # What it's about, in the words of somebody who only saw the pictures
    about: str
    # From before the owner said “Try the drawing again”
    old: bool


class Asked(BaseModel):
    """The AI requests of one agent."""

    agent: Agent
    requests: int
    models: list[str]
    tokens: int
    # The quickest and the slowest one
    shortest: float
    longest: float
    # The last one
    seconds: float
    wrote: int


class Made(BaseModel):
    papers: list[Paper]
    tries: list[Try]
    drawings: list[Drawing]
    asked: list[Asked]


class Recorded(BaseModel):
    """What the tested code of one approach did, step by step. The app draws the pictures from it."""

    name: str
    record: dict[str, Any]


async def made(database: Database, run: UUID) -> Made:
    papers = await database.fetch("select title, authors, year from papers where run_id = %s order by year, title", run)
    versions = await database.fetch(
        "select attempts.*, slug, name, drawn from attempts join runs on runs.id = run_id "
        "left join approaches on approaches.id = approach_id "
        "where attempts.run_id = %s order by kind, attempts.number, slug",
        run,
    )
    asked = await database.fetch(
        "select job, model, result, seconds, tokens_in, tokens_out from ai_requests where run = %s order by at",
        str(run),
    )
    return Made(
        papers=[Paper(**row) for row in papers],
        tries=[_try(row) for row in versions if row["kind"] == "code"],
        drawings=[_drawing(row) for row in versions if row["kind"] == "drawing"],
        asked=_asked(asked),
    )


async def records(database: Database, run: UUID) -> list[Recorded]:
    """Of each approach that is still in the run and whose newest code is right."""
    rows = await database.fetch(
        "select name, record from approaches join lateral (select record, passed from attempts "
        "where approach_id = approaches.id and kind = 'code' order by number desc limit 1) as newest on true "
        "where run_id = %s and kept is not false and dropped = '' and passed and record is not null order by slug",
        run,
    )
    return [Recorded(**row) for row in rows]


def _try(row: Row) -> Try:
    kept = {name: row[name] for name in ("slug", "name", "number", "tested", "passed")}
    return Try(**kept, code=row["content"], fault=_fault(row))


def _drawing(row: Row) -> Drawing:
    try:
        plan = json.loads(row["content"])
    except ValueError:
        plan = None
    return Drawing(
        number=row["number"],
        plan=plan if isinstance(plan, dict) else None,
        passed=row["passed"],
        fault=_fault(row),
        about=(row["seen"] or {}).get("about", ""),
        old=row["number"] <= row["drawn"],
    )


def _fault(row: Row) -> Fault | None:
    if row["passed"] is not False:
        return None
    # A version from before migration 006 only has the long complaint
    empty: dict[str, Any] = {"says": "", "by": "", "expected": "", "got": "", "wrong": []}
    return Fault(**(empty | row["fault"]))


def _asked(rows: list[Row]) -> list[Asked]:
    found: dict[Agent, list[Row]] = {}
    for row in rows:
        if agent := WHOSE.get(row["job"]):
            found.setdefault(agent, []).append(row)
    return [
        Asked(
            agent=agent,
            requests=len(mine),
            models=list(dict.fromkeys(row["model"] for row in mine)),
            tokens=sum(row["tokens_in"] + row["tokens_out"] for row in mine),
            shortest=min(row["seconds"] for row in mine),
            longest=max(row["seconds"] for row in mine),
            seconds=mine[-1]["seconds"],
            wrote=mine[-1]["tokens_out"],
        )
        for agent, mine in found.items()
    ]
