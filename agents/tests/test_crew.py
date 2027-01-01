"""The real Builders and the real Checker in a whole run, with saved answers: every way that it can go."""

import asyncio
import json
from collections.abc import Callable
from uuid import UUID

import pytest

from paperplay_agents.checker import Asks
from paperplay_agents.crew import NO_ANSWER, NO_TESTS
from paperplay_agents.database import Row
from paperplay_agents.engine import THREE_TIMES, Engine
from paperplay_agents.models import Answered, Question, Stopped, Why
from paperplay_agents.runs import Desk
from paperplay_agents.stand_ins import MISTAKE, RIGHT
from tests.four import CONCEPTS, GOOD, Four
from tests.postgres import needs_postgres
from tests.saved import KNOWN, Both
from tests.test_run import a_sandbox_of_its_own, go, new, server, until, url

__all__ = ["a_sandbox_of_its_own", "url"]
pytestmark = needs_postgres


def known(approach: str) -> str:
    return (KNOWN / CONCEPTS[approach] / f"{approach}.js").read_text("utf-8")


def said(code: str, unclear: str = "") -> str:
    return f"```json\n{json.dumps({'unclear': [unclear]})}\n```\n```js\n{code}\n```"


# It finds its way, but not always the shortest one
WRONG = said(known("a-star").replace(RIGHT, MISTAKE))
# It doesn't even manage the example that people see
BROKEN = said(known("a-star").replace("places", "nowhere", 1))


async def attempts(engine: Engine, run: UUID) -> list[Row]:
    return await engine.database.fetch(
        "select slug, number, content, complaint, passed, tested, record, unclear from attempts "
        "join approaches on approaches.id = approach_id where attempts.run_id = %s order by slug, number",
        run,
    )


async def through(engine: Engine, run: UUID) -> Row:
    engine.wake(run)
    return await until(engine, run, "ready", "stopped")


# ------------------------------------------------ every way that it can go


def test_four_real_answers_are_right_at_once_and_side_by_side(url: str) -> None:
    async def work() -> None:
        crew = Four({approach: (answer,) for approach, answer in GOOD.items()})
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["reason"], row["mode"]) == ("ready", "", "compare")
            made = await attempts(engine, run)
        assert [(one["slug"], one["number"], one["passed"], one["complaint"]) for one in made] == [
            (approach, 1, True, "") for approach in sorted(GOOD)
        ]
        assert all(one["tested"] > 200 and one["record"]["steps"] for one in made)
        # One question for the program, and one for its tests
        assert all(crew.jobs(approach) == ["write", "test"] for approach in GOOD)

    go(work)


def test_right_on_the_third_try_with_each_exact_complaint(url: str) -> None:
    async def work() -> None:
        third = said(known("a-star"), "The paper doesn't say what happens in a tie.")
        crew = Four({"a-star": (BROKEN, WRONG, third), "dijkstra": (GOOD["dijkstra"],)})
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["mode"]) == ("ready", "compare")
            made = [one for one in await attempts(engine, run) if one["slug"] == "a-star"]
        assert [(one["number"], one["passed"]) for one in made] == [(1, False), (2, False), (3, True)]
        assert made[0]["tested"] == 0 and "the example that people see" in made[0]["complaint"]
        assert "Expected:" in made[1]["complaint"] and "It went wrong in" in made[1]["complaint"]
        assert made[2]["unclear"] == ["The paper doesn't say what happens in a tie."]
        # The Checker isn't needed for a program that doesn't run, and its tests are only written once
        assert crew.jobs("a-star") == ["write", "write", "test", "test", "write"]
        writes = [question.prompt for question in crew.told["a-star"].questions if question.job == "write"]
        for prompt, one in zip(writes[1:], made, strict=False):
            assert one["content"] in prompt and one["complaint"] in prompt
        assert made[0]["complaint"] in writes[2]
        # Whoever is right isn't asked again
        assert crew.jobs("dijkstra") == ["write", "test"]

    go(work)


def test_after_three_wrong_tries_one_is_out_and_the_other_is_explained(url: str) -> None:
    async def work() -> None:
        crew = Four({"a-star": (WRONG, BROKEN, WRONG), "dijkstra": (GOOD["dijkstra"],)})
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            assert (row["stage"], row["mode"]) == ("ready", "explain")
            out = {one["name"]: one["dropped"] for one in await engine.runs.approaches(run)}
            assert out == {"A*": THREE_TIMES, "Dijkstra": ""}
            assert len([one for one in await attempts(engine, run) if one["slug"] == "a-star"]) == 3

    go(work)


def test_if_nobody_is_left_it_stops_with_a_reason(url: str) -> None:
    async def work() -> None:
        async with server(url, Four({"a-star": (BROKEN,) * 3})) as engine:
            row = await through(engine, await new(engine))
            assert (row["stage"], row["reason"]) == ("stopped", f"A* can't be shown. {THREE_TIMES}")
        async with server(url, Four({"a-star": (BROKEN,) * 3, "dijkstra": ("No.",)})) as engine:
            row = await through(engine, await new(engine))
            assert row["stage"] == "stopped"
            assert row["reason"] == f"None of them can be shown. A*: {THREE_TIMES} Dijkstra: {NO_ANSWER}"

    go(work)


# ------------------------------------------------ when something is missing


class Refuses:
    def __init__(self, why: Why, job: str, other: Both) -> None:
        self.why, self.job, self.other = why, job, other

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        if question.job == self.job:
            raise Stopped(self.why, "The free requests of today are used up.")
        return await self.other.ask(question, read)


@pytest.mark.parametrize(
    ("why", "job", "stage", "says"),
    [
        ("broken", "write", "ready", NO_ANSWER),
        ("too long", "write", "ready", NO_ANSWER),
        ("broken", "test", "ready", NO_ANSWER),
        # No more requests for one means no more requests for anybody
        ("day", "write", "stopped", "The free requests of today are used up."),
        ("day", "test", "stopped", "The free requests of today are used up."),
    ],
)
def test_an_answer_that_cant_be_used_ends_one_and_no_requests_end_all(
    url: str, why: Why, job: str, stage: str, says: str
) -> None:
    async def work() -> None:
        crew = Four({approach: (GOOD[approach],) for approach in ("a-star", "dijkstra")})
        refuses = Refuses(why, job, crew.told["a-star"])

        async def models(_: Desk, approach: str) -> Asks:
            return refuses if approach == "a-star" else crew.told[approach]

        crew.models = models
        async with server(url, crew) as engine:
            run = await new(engine)
            row = await through(engine, run)
            dropped = [one["dropped"] for one in await engine.runs.approaches(run)]
            assert row["stage"] == stage
            assert says == (dropped[0] if stage == "ready" else row["reason"])
            assert dropped[1] == ""

    go(work)


def test_without_tests_that_hold_nobody_says_that_its_right(url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    async def work() -> None:
        async with server(url, Four({"a-star": (GOOD["a-star"],)})) as engine:
            row = await through(engine, await new(engine))
            assert (row["stage"], row["reason"]) == ("stopped", f"A* can't be shown. {NO_TESTS}")

    monkeypatch.setattr("paperplay_agents.checker.try_out", _never_holds)
    monkeypatch.setattr(Both, "ask", _the_same_tests(Both.ask))
    go(work)


async def _never_holds(_: object) -> str:
    return "make: it doesn't run."


def _the_same_tests(ask: Callable[..., object]) -> object:
    async def again(self: Both, question: Question, read: Callable[[str], object]) -> object:
        self.tests.questions.clear()
        return await ask(self, question, read)  # type: ignore[misc]

    return again


# ------------------------------------------------ cut off


def test_after_the_server_was_gone_nobody_is_asked_the_same_twice(url: str) -> None:
    """A question costs one of the few free requests of a day, or money."""

    async def work() -> None:
        begun = asyncio.Event()

        class Cut(Four):
            async def check(self, desk: Desk, approach: str, number: int) -> bool:
                if number == 2:
                    begun.set()
                    await asyncio.sleep(60)
                return await super().check(desk, approach, number)

        first = Cut({"a-star": (WRONG, said(known("a-star"))), "dijkstra": (GOOD["dijkstra"],)})
        following = Four({"a-star": (), "dijkstra": ()})
        async with server(url, first) as old, server(url, following) as now:
            run = await new(old)
            old.wake(run)
            await begun.wait()
            await old.close()
            assert (await through(now, run))["stage"] == "ready"
            made = [one["passed"] for one in await attempts(now, run)]
        assert made == [False, True, True]
        assert first.jobs("a-star") == ["write", "test", "test", "write"]
        assert following.jobs("a-star") == following.jobs("dijkstra") == []

    go(work)
