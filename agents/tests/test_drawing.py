"""The Artist in a whole run, with made-up plans: right at once, right in the end, never right, and cut off."""

import asyncio
import json
from uuid import UUID

import pytest

from paperplay_agents.checker import Asks
from paperplay_agents.crew import ARTIST, NO_PICTURE
from paperplay_agents.database import Row
from paperplay_agents.engine import Engine
from paperplay_agents.models import Stopped
from paperplay_agents.runs import Desk
from tests.four import GOOD, Four
from tests.postgres import needs_postgres
from tests.saved import Gives
from tests.test_artist import changed, looks, plan_of, say
from tests.test_crew import attempts, through
from tests.test_run import a_sandbox_of_its_own, go, new, server, url

__all__ = ["a_sandbox_of_its_own", "url"]
pytestmark = needs_postgres

ROUTE = {approach: (GOOD[approach],) for approach in ("dijkstra", "a-star")}
RIGHT = json.dumps(plan_of("route"))
# One names a part that isn't there, one writes a number of its own, and one is no plan at all
NO_SUCH_PART = json.dumps(changed("route", looks("check", {"part": "town-{place}", "colour": "active"})))
OWN_NUMBER = json.dumps(changed("route", say("finish", "Found the way after 7 steps.")))
NO_PLAN = "I would draw a map."


async def drawings(engine: Engine, run: UUID) -> list[Row]:
    return await engine.database.fetch(
        "select number, content, complaint, passed, approach_id from attempts "
        "where run_id = %s and kind = 'drawing' order by number",
        run,
    )


def test_one_plan_for_both_from_what_their_code_recorded(url: str) -> None:
    async def work() -> None:
        crew = Four(ROUTE, plans=(RIGHT,))
        async with server(url, crew) as engine:
            run = await new(engine)
            assert (await through(engine, run))["stage"] == "ready"
            made = await drawings(engine, run)
            codes = await attempts(engine, run)
        assert [(one["number"], one["passed"], one["complaint"], one["approach_id"]) for one in made] == [
            (1, None, "", None)
        ]
        assert json.loads(made[0]["content"]) == plan_of("route")
        assert crew.artist
        (question,) = crew.artist.questions
        # Exactly what the two programs recorded in this run, in the sandbox
        for name, code in zip(("A*", "Dijkstra"), codes, strict=True):
            steps = code["record"]["steps"]
            assert f"{name}, {len(steps)} steps, the first 2 and the last 2:\n{json.dumps(steps[0])}" in question.prompt
        # It doesn't get the code, and nobody who writes code gets the plan
        assert "function" not in question.prompt

    go(work)


def test_the_third_plan_is_right_and_each_one_got_the_exact_complaint(url: str) -> None:
    async def work() -> None:
        crew = Four(ROUTE, plans=(NO_SUCH_PART, OWN_NUMBER, RIGHT))
        async with server(url, crew) as engine:
            run = await new(engine)
            assert (await through(engine, run))["stage"] == "ready"
            made = await drawings(engine, run)
        assert [(one["number"], one["passed"]) for one in made] == [(1, False), (2, False), (3, None)]
        assert "there is no such part" in made[0]["complaint"] and "has the number 7" in made[1]["complaint"]
        assert crew.artist
        first, second, third = (question.prompt for question in crew.artist.questions)
        assert made[0]["complaint"] not in first
        assert made[0]["content"] in second and made[0]["complaint"] in second
        assert made[1]["content"] in third and made[1]["complaint"] in third and made[0]["complaint"] in third

    go(work)


def test_after_three_wrong_plans_it_stops_and_keeps_the_tested_code(url: str) -> None:
    async def work() -> None:
        # An answer without any form gets one more chance at once. Then it counts as one of the three
        crew = Four(ROUTE, plans=(OWN_NUMBER, NO_PLAN, NO_PLAN, NO_SUCH_PART, RIGHT))
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["reason"]) == ("stopped", NO_PICTURE)
            made = await drawings(engine, run)
            assert [one["passed"] for one in made] == [False] * 3
            assert made[1]["content"] == "" and "no JSON object" in made[1]["complaint"]
            assert all(one["passed"] and one["code"] for one in await engine.runs.approaches(run))
        assert crew.artist and len(crew.artist.questions) == 4

    go(work)


def test_after_the_server_was_gone_only_the_missing_plan_is_asked_for(url: str) -> None:
    async def work() -> None:
        begun = asyncio.Event()

        class Cut(Four):
            async def model(self, desk: Desk, approach: str) -> Asks:
                if approach == ARTIST and await desk.drawings():
                    begun.set()
                    await asyncio.sleep(60)
                return await super().model(desk, approach)

        first = Cut(ROUTE, plans=(NO_SUCH_PART,))
        following = Four({"a-star": (), "dijkstra": ()}, plans=(RIGHT,))
        async with server(url, first) as old, server(url, following) as now:
            run = await new(old)
            old.wake(run)
            await begun.wait()
            await old.close()
            assert (await through(now, run))["stage"] == "ready"
            made = await drawings(now, run)
        assert [one["passed"] for one in made] == [False, None]
        assert following.artist and made[0]["complaint"] in following.artist.questions[0].prompt
        assert following.jobs("a-star") == following.jobs("dijkstra") == []

    go(work)


@pytest.mark.parametrize(
    ("why", "reason"), [("too long", NO_PICTURE), ("unreachable", "The free model can't be reached.")]
)
def test_without_an_answer_it_stops_and_says_why(url: str, why: str, reason: str) -> None:
    class Nobody(Gives):
        async def ask(self, *_: object) -> object:  # type: ignore[override]
            raise Stopped(why, "The free model can't be reached.")  # type: ignore[arg-type]

    async def work() -> None:
        crew = Four(ROUTE, plans=(RIGHT,))
        crew.artist = Nobody()
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["reason"]) == ("stopped", reason)
            assert await drawings(engine, run) == []

    go(work)
