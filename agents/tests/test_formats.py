import json
from pathlib import Path

import pytest

from paperplay_agents.formats import NotRight, fits, read_plan, read_record, read_sheet, read_visual

TESTS = Path(__file__).parents[2] / "tests"
READERS = {"record": read_record, "plan": read_plan, "visual": read_visual, "sheet": read_sheet}
BROKEN = json.loads((TESTS / "formats/broken.json").read_text("utf-8"))
CONCEPTS = sorted(path.parent.name for path in TESTS.glob("known-concepts/*/about.json"))


def file(path: str) -> str:
    return (TESTS / path).read_text("utf-8")


@pytest.mark.parametrize("kind", READERS)
def test_the_four_places_are_right(kind: str) -> None:
    text = file(f"formats/good/four-places.{kind}.json")
    assert READERS[kind](text) == json.loads(text)


@pytest.mark.parametrize("concept", CONCEPTS)
def test_the_plan_of_a_known_concept_fits_its_records(concept: str) -> None:
    about = json.loads(file(f"known-concepts/{concept}/about.json"))
    names = [f"known-concepts/{concept}/{one['id']}.record.json" for one in about["approaches"]]
    records = [read_record(file(name)) for name in names]
    assert len(records) > 1
    assert fits(read_plan(file(f"known-concepts/{concept}/plan.json")), records) == []


@pytest.mark.parametrize("name", BROKEN)
def test_a_broken_file_gets_the_same_answer_as_in_typescript(name: str) -> None:
    with pytest.raises(NotRight) as found:
        READERS[BROKEN[name]["file"]](file(f"formats/broken/{name}.json"))
    assert found.value.problems == BROKEN[name]["says"]


def test_larger_than_a_megabyte() -> None:
    words = f'"settings": {{ "words": "{"ä" * 500_000}" }}'
    with pytest.raises(NotRight, match=r"larger than 1 MB"):
        read_record(file("formats/good/four-places.record.json").replace('"settings": {}', words))


def test_what_python_reads_but_json_does_not_have() -> None:
    with pytest.raises(NotRight, match=r"isn't valid JSON"):
        read_record('{ "version": NaN }')
