"""What Langfuse gets to see of a run, and what happens if it doesn't answer. Nothing here reaches the internet."""

import asyncio
import json
import logging
from base64 import b64decode
from collections.abc import Callable
from typing import Any, NoReturn
from uuid import uuid4

import httpx2
import pytest

from paperplay_agents.crew import Crew, OneForEachRun
from paperplay_agents.database import Database
from paperplay_agents.engine import Decision, Engine
from paperplay_agents.models import HAIKU, Ceilings, Outside
from paperplay_agents.providers import Keys
from paperplay_agents.quoted import Source
from paperplay_agents.runs import Approach, Desk
from paperplay_agents.stand_ins import StandIns
from paperplay_agents.tracking import EUROPE, MOST_WAITING, Trace, Tracker, step, whole
from tests.four import GOOD
from tests.looked import FITS, SEES
from tests.one_run import FEW
from tests.postgres import needs_postgres
from tests.saved import AS_MANY, KNOWN, Saved, task_of
from tests.test_crew import said
from tests.test_models import NOON, free, haiku
from tests.test_run import a_sandbox_of_its_own, go, new, server, until, url

__all__ = ["a_sandbox_of_its_own", "url"]
# All made up, and too short to be taken for real ones
LOGIN = "someone:a-password"
SETTINGS = {
    "LANGFUSE_PUBLIC_KEY": "pk-lf-made-up",
    "LANGFUSE_SECRET_KEY": "sk-lf-made-up",
    "OPENROUTER_API_KEY": "sk-or-made-up",
    "ANTHROPIC_API_KEY": "an-odd-made-up",
    "DATABASE_URL": f"postgresql://{LOGIN}@ep-made-up.neon.tech/db",
    "ALLOWED_EMAIL": "Owner@Example.com",
}
PAPER = "These words stand only in the paper, and nobody else has to read them."


class Langfuse:
    """Takes what it's sent, as the real one does. "answers" can be anything else."""

    def __init__(self, answers: Callable[[httpx2.Request], httpx2.Response] | None = None) -> None:
        self.answers = answers or (lambda _: httpx2.Response(200, json={}))
        self.asked: list[httpx2.Request] = []

    def reply(self, request: httpx2.Request) -> httpx2.Response:
        self.asked.append(request)
        return self.answers(request)

    def tracker(self, **settings: str) -> Tracker:
        made = Tracker.from_settings({**SETTINGS, **settings}, "test", httpx2.MockTransport(self.reply))
        assert made
        made.gather = 0.01
        return made

    @property
    def text(self) -> str:
        return "\n".join(request.content.decode() for request in self.asked)

    @property
    def spans(self) -> list[dict[str, Any]]:
        bodies = [json.loads(request.content) for request in self.asked]
        return [span for body in bodies for span in body["resourceSpans"][0]["scopeSpans"][0]["spans"]]


def about(span: dict[str, Any]) -> dict[str, Any]:
    return {one["key"]: next(iter(one["value"].values())) for one in span["attributes"]}


def refuses(_: httpx2.Request) -> NoReturn:
    raise httpx2.ConnectError("nobody is there")


# ------------------------------------------------ what it sends


def test_without_its_keys_nothing_is_tracked(caplog: pytest.LogCaptureFixture) -> None:
    for missing in ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY"):
        assert Tracker.from_settings({**SETTINGS, missing: " "}) is None
    assert Tracker.from_settings({**SETTINGS, "LANGFUSE_HOST": "http://cloud.langfuse.com"}) is None
    assert "sk-lf" not in caplog.text
    made = Tracker.from_settings(SETTINGS)
    assert made and made.host == EUROPE
    other = Tracker.from_settings({**SETTINGS, "LANGFUSE_HOST": "https://us.cloud.langfuse.com/ "})
    assert other and other.host == "https://us.cloud.langfuse.com"


def test_each_entry_has_the_form_that_langfuse_reads() -> None:
    async def work() -> None:
        tracker = langfuse.tracker()
        trace = Trace(tracker, run, "Shortest route")
        async with step(trace, "Builder", approach="a-star", number=2) as what:
            what.output = {"passed": True}
        whole(trace, tracker.now() - 60, {"stage": "ready"})
        await tracker.flush()

    langfuse, run = Langfuse(), uuid4()
    asyncio.run(work())
    (request,) = langfuse.asked
    assert str(request.url) == "https://cloud.langfuse.com/api/public/otel/v1/traces"
    assert b64decode(request.headers["authorization"].removeprefix("Basic ")) == b"pk-lf-made-up:sk-lf-made-up"
    assert request.headers["x-langfuse-ingestion-version"] == "4"
    builder, root = langfuse.spans
    assert builder["traceId"] == root["traceId"] == run.hex
    assert builder["parentSpanId"] == root["spanId"] and "parentSpanId" not in root
    assert len(builder["spanId"]) == 16 and builder["spanId"] != root["spanId"]
    assert int(builder["startTimeUnixNano"]) <= int(builder["endTimeUnixNano"])
    assert int(root["endTimeUnixNano"]) - int(root["startTimeUnixNano"]) >= 60 * 10**9
    found = about(builder)
    assert found["langfuse.observation.type"] == "agent"
    assert found["langfuse.observation.metadata.approach"] == "a-star"
    assert found["langfuse.observation.metadata.number"] == "2"
    assert json.loads(found["langfuse.observation.output"]) == {"passed": True}
    assert found["langfuse.environment"] == "test"


def test_keys_and_addresses_are_hidden_wherever_they_stand() -> None:
    hide = Langfuse().tracker().hide
    for secret in (*SETTINGS.values(), "a-password", "owner@example.com", "OWNER@EXAMPLE.COM"):
        if not secret.startswith("pk-"):
            assert hide(f'{{"a": "x {secret} y"}}') == '{"a": "x [hidden] y"}', secret
    assert hide("ask somebody.else+1@mail.example.org!") == "ask [hidden]!"
    assert hide("sk-ant-api03-abcdefgh and eyJhbGciOi.eyJzdWIi.c2ln") == "[hidden] and [hidden]"
    assert hide("A* checks 5 places @ once, user_a is fine") == "A* checks 5 places @ once, user_a is fine"


def test_what_goes_wrong_is_marked_without_its_words() -> None:
    async def work() -> None:
        tracker = langfuse.tracker()
        trace = Trace(tracker, uuid4(), "a")
        for trouble in (ValueError("words of a paper"), asyncio.CancelledError()):
            with pytest.raises(type(trouble)):
                async with step(trace, "Checker"):
                    raise trouble
        await tracker.flush()

    langfuse = Langfuse()
    asyncio.run(work())
    levels = [about(one) for one in langfuse.spans]
    assert [one["langfuse.observation.level"] for one in levels] == ["ERROR", "WARNING"]
    assert levels[0]["langfuse.observation.status_message"] == "ValueError"
    assert "words of a paper" not in langfuse.text


def test_many_entries_go_out_in_parts_and_too_many_are_left_out() -> None:
    async def work() -> None:
        tracker = langfuse.tracker()
        for _ in range(MOST_WAITING + 50):
            whole(Trace(tracker, uuid4(), "a"), 0, {})
        await tracker.flush()
        # And afterwards it still works
        whole(Trace(tracker, uuid4(), "last"), 0, {})
        await tracker.flush()

    langfuse = Langfuse()
    asyncio.run(work())
    assert len(langfuse.spans) == MOST_WAITING + 1
    assert all(len(request.content) < 5_000_000 for request in langfuse.asked)
    assert langfuse.spans[-1]["name"] == "last"


# ------------------------------------------------ whole runs


class Real(Crew):
    """The real Builder, Checker and Artist with the real way to the models. Only the internet is made up."""

    def __init__(self, database: Database, answers: dict[str, list[str]]) -> None:
        self.answers = answers
        # Free requests that were used today, and who was asked for an answer
        self.used = 0
        self.asked: list[str] = []
        outside = Outside(httpx2.MockTransport(self.reply), lambda: NOON, self.wait)
        keys = Keys.of(SETTINGS)
        self.for_runs = OneForEachRun(database, keys, Ceilings(), outside)
        super().__init__(self.for_runs, self.paper, AS_MANY, plant=0)

    async def wait(self, seconds: float) -> None:
        await asyncio.sleep(0)

    async def paper(self, _: Desk, approach: str) -> tuple[Source, ...]:
        return (Source(f"paper-of-{approach}", PAPER),)

    async def decide(self, desk: Desk) -> Decision:
        tasks = [task_of("route", approach) for approach in ("a-star", "dijkstra")]
        await desk.approaches(
            "compare", [Approach(one.approach, one.name, "In one plain line.", 0, vars(one)) for one in tasks]
        )
        return Decision("compare", [one.approach for one in tasks])

    def reply(self, request: httpx2.Request) -> httpx2.Response:
        if request.url.path.endswith("/key"):
            return httpx2.Response(200, json={"data": {"free_model_daily_requests": {"used": self.used}}})
        asked = json.loads(request.content)
        self.asked.append(asked["model"])
        prompt = asked["messages"][-1]["content"]
        answer = haiku if asked["model"] == HAIKU.id else free
        if isinstance(prompt, list):
            # Whoever looks at the pictures gets nothing else
            assert PAPER not in str(prompt) and "route" not in str(prompt[-1])
            return answer(json.dumps(SEES))(request)
        if "Compare the two." in prompt:
            assert PAPER in prompt
            return answer(json.dumps(FITS))(request)
        if "Plan the picture." in prompt:
            # The Artist gets what was recorded, and no paper
            assert PAPER not in prompt
            which = "drawing"
        else:
            assert PAPER in prompt
            approach = "a-star" if "paper-of-a-star" in prompt else "dijkstra"
            which = f"{approach} {'code' if 'The program is one function:' in prompt else 'tests'}"
        text = self.answers[which].pop(0)
        return answer(text)(request)


def sheet_for(approach: str) -> str:
    file = Saved(f"route-{approach}").folder / f"route-{approach}-1.json"
    text: str = json.loads(file.read_text("utf-8"))["text"]
    return text


@needs_postgres
def test_a_trace_holds_every_request_in_the_step_it_belongs_to_and_no_secret(url: str) -> None:
    async def work() -> None:
        async with server(url) as engine:
            broken = said((KNOWN / "route" / "a-star.js").read_text("utf-8").replace("places", "nowhere", 1))
            # A model that repeats what it must never have seen
            leak = f"{GOOD['dijkstra']}\n{SETTINGS['OPENROUTER_API_KEY']} owner@example.com"
            crew = Real(
                engine.database,
                {
                    "a-star code": ["I can't.", broken, GOOD["a-star"]],
                    "a-star tests": [sheet_for("a-star")],
                    "dijkstra code": [leak],
                    "dijkstra tests": [sheet_for("dijkstra")],
                    "drawing": [(KNOWN / "route" / "plan.json").read_text("utf-8")],
                },
            )
            engine.agents, engine.tracker = crew, langfuse.tracker()
            run = await new(engine)
            engine.wake(run)
            assert (await until(engine, run, "ready", "stopped"))["stage"] == "ready"
            await asyncio.gather(*engine.working)
            await engine.tracker.flush()
            rows = await engine.database.fetch("select * from ai_requests where run = %s", str(run))
            # A server that goes on with this run knows how many requests it has had
            desk = Desk(engine.database, run, "", engine.me)
            again = OneForEachRun(engine.database, Keys())
            assert (await again(desk, "")).requests == len(rows) == 9
            assert await again(desk, "") is await again(desk, "")

        spans = {span["spanId"]: span for span in langfuse.spans}
        assert {span["traceId"] for span in spans.values()} == {run.hex}
        kinds = {key: about(span)["langfuse.observation.type"] for key, span in spans.items()}
        asked = [span for key, span in spans.items() if kinds[key] == "generation"]
        assert {about(one)["langfuse.observation.metadata.request"] for one in asked} == {
            str(row["id"]) for row in rows
        }
        # Each one is inside of its agent's step, and each step inside of the run
        places = []
        for one in asked:
            parent = spans[one["parentSpanId"]]
            found = about(parent)
            at = (parent["name"], found.get("langfuse.observation.metadata.approach", "both"))
            places.append((one["name"], *at, int(found.get("langfuse.observation.metadata.number", 1))))
        assert sorted(places) == [
            ("compare: ok", "Reviewer", "both", 1),
            ("draw: ok", "Artist", "both", 1),
            ("look: ok", "Reviewer", "both", 1),
            ("test: ok", "Checker", "a-star", 2),
            ("test: ok", "Checker", "dijkstra", 1),
            ("write: ok", "Builder", "a-star", 1),
            ("write: ok", "Builder", "a-star", 2),
            ("write: ok", "Builder", "dijkstra", 1),
            ("write: wrong form", "Builder", "a-star", 1),
        ]
        (root,) = [span for span in spans.values() if "parentSpanId" not in span]
        assert root["name"] == "Shortest route"
        steps = [span["name"] for key, span in spans.items() if kinds[key] == "agent"]
        assert all(span["parentSpanId"] == root["spanId"] for key, span in spans.items() if kinds[key] == "agent")
        assert sorted(steps) == sorted(["Finder", "Decider", *["Builder"] * 3, *["Checker"] * 3, "Artist", "Reviewer"])
        artist = next(span for span in spans.values() if span["name"] == "Artist")
        (plan,) = json.loads(about(artist)["langfuse.observation.output"])
        assert plan["complaint"] == "" and "place-{name}" in plan["content"]
        # Nothing of the owner's, no key, and no text of a paper
        for secret in (*SETTINGS.values(), "a-password", PAPER):
            if secret != SETTINGS["LANGFUSE_PUBLIC_KEY"]:
                assert secret.casefold() not in langfuse.text.casefold(), secret
        # The pictures are only named
        assert "Picture 6: on a laptop, at the end." in langfuse.text and "base64" not in langfuse.text
        assert "[hidden]" in langfuse.text and "paper-of-a-star, 70 characters" in langfuse.text

    langfuse = Langfuse()
    go(work)


def slow(_: httpx2.Request) -> NoReturn:
    raise httpx2.ReadTimeout("still thinking")


@needs_postgres
@pytest.mark.parametrize(
    ("answers", "says"),
    [
        (refuses, "ConnectError"),
        (slow, "ReadTimeout"),
        (lambda _: httpx2.Response(401), "401"),
        (lambda _: httpx2.Response(429, headers={"Retry-After": "60"}), "429"),
        (lambda _: httpx2.Response(500, text="<html>"), "500"),
        (None, ""),
    ],
)
def test_a_run_doesnt_notice_that_langfuse_is_gone(
    url: str,
    answers: Callable[[httpx2.Request], httpx2.Response] | None,
    says: str,
    caplog: pytest.LogCaptureFixture,
) -> None:
    async def work() -> None:
        # Once without any tracking, too
        tracker = Langfuse(answers).tracker() if answers else None
        async with server(url) as engine:
            engine = Engine(engine.database, StandIns(0, FEW), tracker=tracker)
            run = await new(engine)
            engine.wake(run)
            row = await until(engine, run, "ready", "stopped")
            assert (row["stage"], row["reason"]) == ("ready", "")
            await engine.close()

    with caplog.at_level(logging.WARNING):
        go(work)
    told = [record.getMessage() for record in caplog.records if "Langfuse" in record.getMessage()]
    assert bool(told) == bool(says) and all(one.endswith(f": {says}") for one in told)
    assert "sk-lf" not in caplog.text
