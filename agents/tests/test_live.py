"""The live test of the Builders, before it costs a request: it takes turns until every question has its answer."""

import asyncio
import json
from pathlib import Path

import httpx2
import pytest

from paperplay_agents.builder import read_program
from paperplay_agents.checks import Amount, check
from paperplay_agents.database import Database
from paperplay_agents.formats import read_sheet
from paperplay_agents.models import HAIKU, Outside
from paperplay_agents.providers import Keys
from tests.live import PAID, RUNS, about, ask, play, questions, requests_in, source_of
from tests.postgres import an_empty_database, needs_postgres
from tests.saved import KNOWN, Saved
from tests.test_crew import said
from tests.test_models import NOON, free, haiku
from tests.test_run import a_sandbox_of_its_own

__all__ = ["a_sandbox_of_its_own"]


@needs_postgres
def test_it_asks_in_turns_until_nothing_is_open(tmp_path: Path) -> None:
    run, texts = tmp_path / "day00-made-up", tmp_path / "texts"
    texts.mkdir()
    for approach in ("dijkstra", "a-star"):
        (texts / f"{source_of('route', approach, '').id}.txt").write_text("The shortest way.", "utf-8")
    tests = {
        approach: json.loads((Saved("").folder / f"route-{approach}-1.json").read_text("utf-8"))["text"]
        for approach in ("dijkstra", "a-star")
    }
    good = {approach: said((KNOWN / "route" / f"{approach}.js").read_text("utf-8")) for approach in tests}
    # Dijkstra's Builder never gives an answer in the right form, and the one for A* needs a second try
    code = {"dijkstra": ["No.", "Still no."], "a-star": [said("function method() { nowhere(); }"), good["a-star"]]}

    def reply(request: httpx2.Request) -> httpx2.Response:
        if request.url.path.endswith("/key"):
            return httpx2.Response(200, json={"data": {"free_model_daily_requests": {"used": 0}}})
        prompt = json.loads(request.content)["messages"][1]["content"]
        assert "The shortest way." in prompt
        which = "a-star" if "A*" in prompt else "dijkstra"
        answer = code[which].pop(0) if "The program is one function:" in prompt else tests[which]
        return free(answer)(request)

    async def nobody(_: float) -> None:
        await asyncio.sleep(0)

    async def work(url: str) -> list[list[str]]:
        outside = Outside(httpx2.MockTransport(reply), lambda: NOON, nobody)
        turns = []
        while open_ones := await questions(url, run, ["route"]):
            turns.append([one["name"] for one in open_ones])
            keys = Keys(openrouter="sk-or-v1-made-up-for-a-test")
            # What is asked is a file between two jobs
            assert await ask(run, json.loads(json.dumps(open_ones)), texts, 20, keys, outside) == len(open_ones)
        return turns

    with an_empty_database() as url:
        turns = asyncio.run(asyncio.wait_for(work(url), 300))
    assert [sorted(turn) for turn in turns] == [
        ["route-a-star-1", "route-dijkstra-1"],
        ["route-a-star-2"],
        ["route-a-star-3"],
    ]
    summary = (run / "summary.md").read_text("utf-8")
    assert "## Shortest route: ready, explain" in summary
    assert "A*, try 1: wrong" in summary and "A*, try 2: right, with" in summary
    assert "5 requests so far for $0.0000, and 0 open questions." in summary and requests_in(run) == 5


@needs_postgres
def test_a_changed_question_is_asked_again_and_the_limit_holds(tmp_path: Path) -> None:
    async def work(url: str) -> None:
        open_ones = await questions(url, tmp_path, ["route"])
        new = open_ones[0]
        for number in (1, 2):
            old = {"asked": "another question", "text": "", "model": "", "quotes": []}
            (tmp_path / f"{new['name'][:-2]}-{number}.json").write_text(json.dumps(old), "utf-8")
        assert [one["name"] for one in await questions(url, tmp_path, ["route"])] == [one["name"] for one in open_ones]
        # Without a paper, and without a request left, nobody is asked
        assert await ask(tmp_path, open_ones, tmp_path, 20, Keys(openrouter="made-up")) == 0
        for approach in ("dijkstra", "a-star"):
            (tmp_path / f"{source_of('route', approach, '').id}.txt").write_text("The shortest way.", "utf-8")
        assert await ask(tmp_path, open_ones, tmp_path, 0, Keys(openrouter="made-up")) == 0

    with an_empty_database() as url:
        asyncio.run(asyncio.wait_for(work(url), 120))


def test_a_paid_run_stops_by_itself_before_its_limit_and_no_other_run_may_pay(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With answers that are as expensive as they can be, and never in the right form, so that each is asked twice."""
    sent: list[str] = []
    paper = tmp_path / f"{source_of('route', 'dijkstra', '').id}.txt"
    paper.write_text("The shortest way. " * 6_000, "utf-8")

    def reply(request: httpx2.Request) -> httpx2.Response:
        sent.append(json.loads(request.content)["model"])
        answer = haiku("No.", tokens_in=50_000)(request)
        return httpx2.Response(200, text=answer.text.replace("1000}", "32000}"), headers=answer.headers)

    async def nobody(_: float) -> None:
        await asyncio.sleep(0)

    async def work(run: str, most: int) -> float:
        """Asks five things at once, again and again, for as long as anybody gets an answer."""
        new = {"concept": "route", "approach": "dijkstra", "job": "write", "system": "", "prompt": "?", "errors": None}
        outside = Outside(httpx2.MockTransport(reply), lambda: NOON, nobody)
        keys = Keys(anthropic="sk-ant-made-up-for-a-test")
        for turn in range(20):
            open_ones = [new | {"name": f"route-dijkstra{i}-{turn}"} for i in range(5)]
            await ask(tmp_path / run, open_ones, tmp_path, most, keys, outside)
        log = tmp_path / run / "requests.jsonl"
        lines = [json.loads(line) for line in log.read_text("utf-8").splitlines()] if log.exists() else []
        return float(sum(line["rupees"] for line in lines)) / 93

    assert not PAID
    run = "day00-paid"
    monkeypatch.setitem(PAID, run, 0.25)
    cost = asyncio.run(work(run, 40))
    # Each costs $0.021, and the next one would have gone over the limit
    assert 0.25 - 0.03 < cost <= 0.25
    assert set(sent) == {HAIKU.id} and len(sent) == requests_in(tmp_path / run) == 11
    # The number of requests holds too, also when it goes on later
    assert asyncio.run(work(run, 11)) == cost and len(sent) == 11
    # A run that nobody allowed never asks Haiku, even if it has the key
    assert asyncio.run(work("day00-not-paid", 40)) == 0 and len(sent) == 11


@needs_postgres
@pytest.mark.parametrize("run", sorted(path.name for path in RUNS.glob("*")))
def test_what_a_real_model_answered_still_ends_in_the_same_way(run: str) -> None:
    """Every saved run again, as far as it came, without asking anybody."""
    summary = (RUNS / run / "summary.md").read_text("utf-8")

    async def work(url: str) -> None:
        database = Database(url)
        try:
            for file in sorted(KNOWN.glob("*/about.json")):
                concept = file.parent.name
                how = f"## {about(concept)['title']}: "
                if how not in summary:
                    continue
                row, _, _ = await play(database, RUNS / run, concept, strict=False)
                assert f"{how}{row['stage']}, {row['mode']}" in summary
        finally:
            await database.close()

    with an_empty_database() as url:
        asyncio.run(work(url))


@pytest.mark.parametrize(
    "file", [pytest.param(file, id=f"{file.parent.name} {file.stem}") for file in sorted(RUNS.glob("*/*-1.json"))]
)
def test_the_first_programs_of_a_real_model_pass_a_persons_tests_too(file: Path) -> None:
    """The Checker's tests came from the same model as the program. So this asks somebody else."""
    concept, approach = file.stem.removesuffix("-1").split("-", 1)
    sheet = json.loads((KNOWN / concept / f"{approach}.tests.json").read_text("utf-8"))
    tests = read_sheet(json.dumps({"version": 1, **sheet, "code": (KNOWN / concept / "tests.js").read_text("utf-8")}))
    code = read_program(json.loads(file.read_text("utf-8"))["text"]).code
    found = asyncio.run(check(tests, code, Amount(1_000)))
    assert (found.state, found.random) == ("passed", 1_000), found.texts()
