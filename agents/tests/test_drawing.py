"""The Artist and the Reviewer in a whole run, with made-up plans: right at once, in the end, never, and cut off."""

import asyncio
import json
from collections.abc import Callable
from typing import Any
from uuid import UUID

import pytest

from paperplay_agents import pictures
from paperplay_agents.checker import Asks
from paperplay_agents.crew import ARTIST, NO_PICTURE, NOBODY_LOOKED
from paperplay_agents.database import Row
from paperplay_agents.engine import Engine
from paperplay_agents.made import made as how_it_was_made
from paperplay_agents.models import Answered, Question, Stopped
from paperplay_agents.pictures import Compared
from paperplay_agents.runs import Busy, Desk, NoDrawing
from tests.four import GOOD, Four
from tests.looked import SEES, UNCLEAR, WHY, Judges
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
            (1, True, "", None)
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
        assert [(one["number"], one["passed"]) for one in made] == [(1, False), (2, False), (3, True)]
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
            shown = (await how_it_was_made(engine.database, run)).drawings
            assert [(one.plan is None, one.passed, one.fault and one.fault.by) for one in shown] == [
                (False, False, "artist"),
                (True, False, "artist"),
                (False, False, "artist"),
            ]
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
        assert [one["passed"] for one in made] == [False, True]
        assert following.artist and made[0]["complaint"] in following.artist.questions[0].prompt
        assert following.jobs("a-star") == following.jobs("dijkstra") == []

    go(work)


# ------------------------------------------------ what the Reviewer finds

WRONG = "On a phone, step 4 of “Dijkstra”: its number is made up for this test."


def finds(monkeypatch: pytest.MonkeyPatch, *mistakes: str) -> list[dict[str, Any]]:
    """The player makes no such mistakes. So each look finds the next one of these, and after that nothing any more."""
    left, asked = list(mistakes), []

    async def compared(plan: dict[str, Any], approaches: list[dict[str, Any]]) -> Compared:
        asked.append({"plan": plan, "approaches": approaches})
        return Compared([left.pop(0)] if left else [], 40)

    monkeypatch.setattr(pictures, "compared", compared)
    return asked


def test_the_artist_gets_what_the_reviewer_found(url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    asked = finds(monkeypatch, WRONG)

    async def work() -> None:
        crew = Four(ROUTE, plans=(OWN_NUMBER, RIGHT, RIGHT))
        async with server(url, crew) as engine:
            run = await new(engine)
            assert (await through(engine, run))["stage"] == "ready"
            made = await drawings(engine, run)
            codes = await attempts(engine, run)
        # The first one never got to the Reviewer. All three count together
        assert [(one["number"], one["passed"]) for one in made] == [(1, False), (2, False), (3, True)]
        assert made[1]["complaint"] == WRONG
        assert crew.artist and WRONG in crew.artist.questions[2].prompt
        # It compares with what this run recorded, and not with anything that was ready
        records = {code["slug"]: code["record"] for code in codes}
        assert [one["plan"] for one in asked] == [plan_of("route")] * 2
        assert [one["record"] for one in asked[0]["approaches"]] == [records["a-star"], records["dijkstra"]]
        assert [one["name"] for one in asked[0]["approaches"]] == ["A*", "Dijkstra"]

    go(work)


def test_three_drawings_with_mistakes_are_enough(url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    asked = finds(monkeypatch, WRONG, WRONG, WRONG)

    async def work() -> None:
        crew = Four(ROUTE, plans=(RIGHT,) * 4)
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["reason"]) == ("stopped", NO_PICTURE)
            assert all(one["passed"] and one["code"] for one in await engine.runs.approaches(run))
        assert len(asked) == 3 and crew.artist and len(crew.artist.questions) == 3

    go(work)


def test_a_drawing_isnt_looked_at_twice_after_the_server_was_gone(url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    asked = finds(monkeypatch, WRONG)

    async def work() -> None:
        found = asyncio.Event()

        class Cut(Four):
            async def review(self, desk: Desk, approaches: list[str]) -> str | None:
                await super().review(desk, approaches)
                found.set()
                await asyncio.sleep(60)
                return None

        following = Four({"a-star": (), "dijkstra": ()}, plans=(RIGHT,))
        async with server(url, Cut(ROUTE, plans=(RIGHT,))) as old, server(url, following) as now:
            run = await new(old)
            old.wake(run)
            await found.wait()
            await old.close()
            assert (await through(now, run))["stage"] == "ready"
            made = await drawings(now, run)
        assert [(one["passed"], one["complaint"]) for one in made] == [(False, WRONG), (True, "")]
        # Once for each of the two drawings
        assert len(asked) == 2

    go(work)


def test_a_stand_in_has_no_second_drawing(url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    finds(monkeypatch, WRONG)

    async def work() -> None:
        async with server(url) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert row["stage"] == "stopped" and "has a mistake in it" in row["reason"]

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


# ------------------------------------------------ somebody looks who wasn't told anything


async def looked(engine: Engine, run: UUID) -> list[tuple[bool | None, str, object]]:
    rows = await engine.database.fetch(
        "select passed, complaint, seen from attempts where run_id = %s and kind = 'drawing' order by number", run
    )
    return [(row["passed"], row["complaint"], row["seen"]) for row in rows]


def test_a_clear_drawing_is_looked_at_once_and_is_ready(url: str) -> None:
    async def work() -> None:
        crew = Four(ROUTE, plans=(RIGHT,))
        async with server(url, crew) as engine:
            run = await new(engine)
            assert (await through(engine, run))["stage"] == "ready"
            assert await looked(engine, run) == [(True, "", SEES)]
        assert crew.judges.jobs == ["look", "compare"]
        # Whoever looks isn't told anything, and whoever compares doesn't see anything
        look, compare = crew.judges.questions
        assert look.pictures and not look.sources and "Dijkstra" not in look.system + look.prompt
        assert compare.sources and not compare.pictures and "First is A*" in compare.prompt

    go(work)


def test_an_unclear_drawing_goes_back_with_what_nobody_understood(url: str) -> None:
    async def work() -> None:
        crew = Four(ROUTE, plans=(RIGHT, RIGHT), judges=Judges(UNCLEAR))
        async with server(url, crew) as engine:
            run = await new(engine)
            assert (await through(engine, run))["stage"] == "ready"
            (first, complaint, _), second = await looked(engine, run)
            fault, nothing = [
                row["fault"]
                for row in await engine.database.fetch(
                    "select fault from attempts where run_id = %s and kind = 'drawing' order by number", run
                )
            ]
        # People get only the last sentence or two of it, with the names in place of First and Second
        assert (fault["by"], nothing) == ("look", {})
        assert fault["says"] and complaint.endswith(fault["says"]) and len(fault["says"]) < len(complaint)
        assert (first, second) == (False, (True, "", SEES))
        assert "couldn't tell this from it: A*." in complaint and WHY.split("“")[0] in complaint
        assert crew.artist and complaint in crew.artist.questions[1].prompt
        assert crew.judges.jobs == ["look", "compare"] * 2

    go(work)


def test_after_three_unclear_drawings_it_stops_and_can_be_drawn_again(url: str) -> None:
    async def work() -> None:
        crew = Four(ROUTE, plans=(RIGHT,) * 5, judges=Judges(UNCLEAR, UNCLEAR, UNCLEAR, UNCLEAR))
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["reason"], row["redraw"]) == ("stopped", NO_PICTURE, True)
            code = await attempts(engine, run)
            await engine.redraw(run)
            # Pressing twice is the same as pressing once
            await engine.redraw(run)
            row = await through(engine, run)
            assert (row["stage"], row["reason"], row["redraw"]) == ("ready", "", False)
            assert [passed for passed, _, _ in await looked(engine, run)] == [False] * 4 + [True]
            # Nobody wrote or tested anything again
            assert await attempts(engine, run) == code
            with pytest.raises(NoDrawing):
                await engine.redraw(run)
        assert all(crew.jobs(approach) == ["write", "test"] for approach in ROUTE)
        # The Artist still knows what was wrong before
        assert crew.artist and len(crew.artist.questions) == 5 and WHY.split("“")[0] in crew.artist.questions[3].prompt

    go(work)


def test_drawing_it_again_has_three_tries_too(url: str) -> None:
    async def work() -> None:
        crew = Four(ROUTE, plans=(OWN_NUMBER,) * 7)
        async with server(url, crew) as engine:
            run = await new(engine)
            await through(engine, run)
            await engine.redraw(run)
            row = await through(engine, run)
            assert (row["stage"], row["reason"], row["redraw"]) == ("stopped", NO_PICTURE, True)
        assert crew.artist and len(crew.artist.questions) == 6

    go(work)


def test_what_somebody_saw_is_kept_if_the_server_goes_away(url: str) -> None:
    async def work() -> None:
        begun = asyncio.Event()

        class Cut(Judges):
            async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
                if question.job == "compare":
                    begun.set()
                    await asyncio.sleep(60)
                return await super().ask(question, read)

        first = Four(ROUTE, plans=(RIGHT,), judges=Cut())
        following = Four({"a-star": (), "dijkstra": ()}, plans=(RIGHT,))
        async with server(url, first) as old, server(url, following) as now:
            run = await new(old)
            old.wake(run)
            await begun.wait()
            await old.close()
            assert (await through(now, run))["stage"] == "ready"
        assert first.judges.jobs == ["look"] and following.judges.jobs == ["compare"]
        assert following.artist and following.artist.questions == []

    go(work)


@pytest.mark.parametrize("who", ["look", "compare"])
def test_if_no_model_can_look_the_drawing_waits_for_another_time(url: str, who: str) -> None:
    async def work() -> None:
        judges = Judges(blind="broken") if who == "look" else Judges("broken")
        crew = Four(ROUTE, plans=(RIGHT,), judges=judges)
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["reason"], row["redraw"]) == ("stopped", NOBODY_LOOKED, True)
            judges.blind = None
            await engine.redraw(run)
            assert (await through(engine, run))["stage"] == "ready"
            # Nothing was wrong with the drawing, so it's still the same one
            assert await looked(engine, run) == [(True, "", SEES)]
        assert judges.jobs == (["look"] if who == "look" else ["look", "compare"]) + (
            ["look", "compare"] if who == "look" else ["compare"]
        )

    go(work)


def test_only_a_run_with_tested_code_can_be_drawn_again(url: str) -> None:
    async def work() -> None:
        async with server(url, Four(ROUTE, plans=(OWN_NUMBER,) * 3)) as engine:
            other = await new(engine)
            await engine.cancel(other)
            with pytest.raises(NoDrawing):
                await engine.redraw(other)
            run = await new(engine)
            with pytest.raises(NoDrawing):
                await engine.redraw(run)
            await through(engine, run)
            # Something else is being made now
            await new(engine)
            with pytest.raises(Busy):
                await engine.redraw(run)
            assert (await engine.runs.one(run) or {})["stage"] == "stopped"

    go(work)
