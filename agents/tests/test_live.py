"""The live test of the Builders, before it costs a request: it takes turns until every question has its answer."""

import asyncio
import json
from pathlib import Path

import httpx2
import pytest

from paperplay_agents.database import Database
from paperplay_agents.models import Outside
from paperplay_agents.providers import Keys
from tests.live import RUNS, about, ask, play, questions, requests_in, source_of
from tests.postgres import an_empty_database, needs_postgres
from tests.saved import KNOWN, Saved
from tests.test_crew import said
from tests.test_models import NOON, free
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
    assert "5 requests so far, and 0 open questions." in summary and requests_in(run) == 5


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


@needs_postgres
@pytest.mark.parametrize("run", sorted(path.name for path in RUNS.glob("*")))
def test_what_a_real_model_answered_still_ends_in_the_same_way(run: str) -> None:
    """Every saved run again, as far as it came, without asking anybody."""
    summary = (RUNS / run / "summary.md").read_text("utf-8")

    async def work(url: str) -> None:
        database = Database(url)
        try:
            for folder in sorted(KNOWN.iterdir()):
                how = f"## {about(folder.name)['title']}: "
                if how not in summary:
                    continue
                row, _, _ = await play(database, RUNS / run, folder.name, strict=False)
                assert f"{how}{row['stage']}, {row['mode']}" in summary
        finally:
            await database.close()

    with an_empty_database() as url:
        asyncio.run(work(url))
