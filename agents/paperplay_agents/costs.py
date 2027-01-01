"""What the AI models cost, and what they may cost: the free requests of the day, Haiku's month, limit and switch.

The switch and the limit are in the database, and they're read again before every paid request. So turning paid use off
counts from the next request on, also in the middle of a run. If the database doesn't answer, nothing paid goes out.
"""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import FastAPI, Request
from pydantic import BaseModel, Field

from paperplay_agents.database import Database, DatabaseLog
from paperplay_agents.models import HAIKU, Ceilings, Outside, next_free
from paperplay_agents.problem import Problem
from paperplay_agents.providers import Keys, free_requests_today
from paperplay_agents.request_log import written

# As the table has it. 500 rupees are a little more than the smallest amount that one can put on Anthropic's account
MOST_A_MONTH = 500


class Cost(BaseModel):
    """What one run needed."""

    requests: int
    # How many of them went to Haiku, and what those cost
    paid: int
    rupees: float


class Costs(BaseModel):
    """What the Settings screen shows."""

    # Free requests left today. Nothing if OpenRouter doesn't say
    free: int | None
    free_a_day: int
    # When all of them are there again
    free_again: datetime
    # What Haiku has cost this month
    rupees: float
    rupees_a_month: int | None
    paid: bool
    # Without its key on the server, Haiku can't be asked, whatever the switch says
    haiku: bool


class Wanted(BaseModel):
    """What the owner has chosen on the Settings screen. Both at once, so that the switch never means another limit."""

    paid: bool
    rupees_a_month: Annotated[int, Field(ge=1, le=MOST_A_MONTH)] | None


class Spending:
    """What the owner allows, and what was spent."""

    def __init__(self, database: Database, keys: Keys | None = None, outside: Outside | None = None) -> None:
        self.database, self.keys, self.outside = database, keys or Keys(), outside or Outside()
        self.log = DatabaseLog(database)

    async def allowed(self) -> float:
        """The rupees that Haiku may cost this month. Nothing if the switch is off."""
        rows = await self.database.fetch("select rupees_a_month from spending where paid")
        return float(rows[0]["rupees_a_month"]) if rows else 0

    async def change(self, paid: bool, rupees_a_month: int | None) -> None:
        await self.database.fetch(
            "update spending set paid = %s, rupees_a_month = %s, changed_at = now()", paid, rupees_a_month
        )

    async def now(self) -> Costs:
        row = (await self.database.fetch("select paid, rupees_a_month from spending"))[0]
        used = await free_requests_today(self.keys, self.outside.transport) if self.keys.openrouter else None
        a_day = Ceilings().day
        return Costs(
            free=None if used is None else max(0, a_day - used),
            free_a_day=a_day,
            free_again=next_free(self.outside.now()),
            rupees=round(await self.log.rupees_in(written(self.outside.now())[:7]), 2),
            rupees_a_month=row["rupees_a_month"],
            paid=row["paid"],
            haiku=bool(self.keys.anthropic),
        )


async def cost_of(database: Database, run: UUID) -> Cost:
    rows = await database.fetch(
        "select count(*) as requests, count(*) filter (where model = %s) as paid, "
        "coalesce(sum(rupees), 0)::float as rupees from ai_requests where run = %s",
        HAIKU.id,
        str(run),
    )
    return Cost(requests=rows[0]["requests"], paid=rows[0]["paid"], rupees=round(rows[0]["rupees"], 2))


def add_cost_calls(app: FastAPI) -> None:
    app.get("/costs")(look)
    app.post("/costs")(change)


async def look(request: Request) -> Costs:
    return await _spending(request).now()


async def change(wanted: Wanted, request: Request) -> Costs:
    """The switch and the limit. Runs that wait for free requests go on at once if Haiku may help now."""
    if wanted.paid and wanted.rupees_a_month is None:
        raise Problem(409, "Choose a monthly limit first.")
    spending = _spending(request)
    await spending.change(wanted.paid, wanted.rupees_a_month)
    if wanted.paid and spending.keys.anthropic:
        await request.app.state.engine.wait_no_longer()
    return await spending.now()


def _spending(request: Request) -> Spending:
    spending: Spending | None = request.app.state.spending
    if not spending:
        raise Problem(503, "The database isn't set up yet.")
    return spending
