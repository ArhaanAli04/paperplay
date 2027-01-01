"""Small mistakes are put into correct code, and only those count that change what it does."""

import asyncio
from typing import Any

from paperplay_agents.mutants import Sharpness, mutants, sharpness
from paperplay_agents.sandbox import Case
from tests.test_checks import PARTS, small_sheet

CODE = """function method({ numbers }, { most }, record) {
  // one + two - three
  let sum = 0;
  for (let i = 0; i < numbers.length; i++) {
    sum += numbers[i];
  }
  const unused = most + 1;
  sum = Math.min(sum, most);
  record('add', { sum }, 1);
  return { sum };
}"""


def sharp(sheet: dict[str, Any], code: str = CODE, seconds: float = 60) -> Sharpness:
    return asyncio.run(sharpness(sheet, code, Case({"numbers": [5, 20, 30]}, {"most": 40}), seconds=seconds))


def test_every_small_mistake_is_one_change_in_one_line() -> None:
    made = list(mutants(CODE))
    assert [(one.line, one.after) for one in made] == [
        (4, "for (let i = 0; i > numbers.length; i++) {"),
        (5, "sum -= numbers[i];"),
        (5, ""),
        (7, "const unused = most - 1;"),
        (8, "sum = Math.max(sum, most);"),
        (8, ""),
    ]
    for one in made:
        assert sum(a != b for a, b in zip(CODE.split("\n"), one.code.split("\n"), strict=True)) == 1


def test_good_tests_notice_all_of_them() -> None:
    found = sharp(small_sheet())
    # The one with "unused" does the same as before, so it isn't tried
    assert (found.tried, found.missed) == (5, ())


def test_weak_tests_are_told_what_they_miss() -> None:
    weak = small_sheet()
    weak["worked"] = [{"says": "Nothing.", "example": {"numbers": []}, "settings": {"most": 9}, "result": {"sum": 0}}]
    del weak["slow"]
    weak["code"] = "\n".join([PARTS["make"], PARTS["small"]])
    found = sharp(weak)
    assert {one.line for one in found.missed} == {4, 5}


def test_it_stops_when_the_time_is_over() -> None:
    assert sharp(small_sheet(), seconds=0).tried <= 1
