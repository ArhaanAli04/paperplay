"""Ten planted mistakes, and the tests that the Checker wrote for the six methods. It has to notice at least nine.

The mistakes are small ones that still run, and they stand in tests/known-concepts/planted.json. Nobody showed them to
the Checker. What it wrote is saved, so this runs without any AI.
"""

import asyncio
import json

from paperplay_agents.checker import Checker
from paperplay_agents.checks import Amount, check
from paperplay_agents.formats import Named
from tests.saved import KNOWN, TRIAL, Saved, paper_of, task_of

PLANTED = json.loads((KNOWN / "planted.json").read_text("utf-8"))
METHODS = [(concept, approach) for concept, approaches in TRIAL.items() for approach in approaches]
FEWEST_CAUGHT = 9


async def caught(concept: str, approach: str) -> dict[str, list[str]]:
    """For each mistake in this method, the tests that noticed it."""
    name = f"{concept}-{approach}"
    one = Checker(Saved(name), task_of(concept, approach), (paper_of(concept, approach),), Amount(40), plant=8)
    code = (KNOWN / concept / f"{approach}.js").read_text("utf-8")
    assert (await one.check(code)).mistakes == ()
    mine = [mistake for mistake in PLANTED if (mistake["concept"], mistake["approach"]) == (concept, approach)]
    return {mistake["what"]: await _noticed(await one.prepare(), code, mistake) for mistake in mine}


async def _noticed(sheet: Named, code: str, mistake: Named) -> list[str]:
    for before, after in mistake["change"]:
        assert code.count(before) == 1, f"{before} has to stand there exactly once"
        code = code.replace(before, after)
    verdict = await check(sheet, code, Amount(200))
    assert verdict.state != "broken"
    return [complaint.test for complaint in verdict.complaints]


def test_every_method_has_its_planted_mistakes() -> None:
    assert len(PLANTED) == 10
    assert {(one["concept"], one["approach"]) for one in PLANTED} == set(METHODS)


def test_the_checker_notices_at_least_nine_of_the_ten() -> None:
    async def every() -> list[dict[str, list[str]]]:
        return await asyncio.gather(*(caught(*method) for method in METHODS))

    found = {what: tests for one in asyncio.run(every()) for what, tests in one.items()}
    assert len(found) == 10
    missed = [what for what, tests in found.items() if not tests]
    assert len(found) - len(missed) >= FEWEST_CAUGHT, missed
