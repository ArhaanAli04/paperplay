"""The long texts that go to the models, each in a file of its own. In a text, <<name>> is filled in."""

import re
from functools import cache
from pathlib import Path


@cache
def _text(file: str) -> str:
    return (Path(__file__).parent / file).read_text("utf-8").strip()


def fill(file: str, **values: str) -> str:
    """In one go, so that a value with such marks in it stays as it is. A missing or needless value is an error."""
    text = _text(file)
    names = set(re.findall(r"<<(\w+)>>", text))
    if names != set(values):
        raise ValueError(f"{file} needs {sorted(names)}, and not {sorted(values)}")
    return re.sub(r"<<(\w+)>>", lambda found: values[found[1]], text)
