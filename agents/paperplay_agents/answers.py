"""Finds the JSON or the code in what a model wrote. Models often put a sentence before it, or marks around it."""

import json
import re

from paperplay_agents.formats import NotRight

BLOCK = re.compile(r"```([a-z]*)[ \t]*\n(.*?)```", re.DOTALL | re.IGNORECASE)


def json_in(text: str) -> str:
    """The JSON object, still as text. Whoever asked reads it with the rules of its own form."""
    blocks = [block for language, block in BLOCK.findall(text) if language.lower() in {"", "json"} and "{" in block]
    # The whole answer first, because a text inside the JSON may have marks of its own
    places = (text, *blocks[::-1]) if text.lstrip().startswith("{") else (*blocks[::-1], text)
    trouble = ""
    for place in places:
        start = place.find("{")
        if start < 0:
            continue
        try:
            # Whatever stands behind the object doesn't matter, such as a second block
            _, end = json.JSONDecoder().raw_decode(place, start)
        except ValueError as error:
            # Code can stand in a block without a name too, so the next one may be the right one
            trouble = trouble or _where(place, error)
        else:
            return place[start:end]
    raise NotRight([trouble or "There is no JSON object in the answer."])


def _where(text: str, error: ValueError) -> str:
    """A model repairs its JSON much better if it knows the place."""
    at = error.pos if isinstance(error, json.JSONDecodeError) else 0
    reason = error.msg if isinstance(error, json.JSONDecodeError) else str(error)
    around = " ".join(text[max(0, at - 60) : at + 40].split())
    return f"The JSON isn't valid: {reason}, near this place: {around}"


def code_in(text: str, function: str = "method") -> str:
    """The last block of JavaScript with this function."""
    named = re.compile(rf"\b{re.escape(function)}\b")
    blocks = [block for language, block in BLOCK.findall(text) if language.lower() in {"", "js", "javascript"}]
    for block in blocks[::-1]:
        if named.search(block):
            return str(block.strip())
    if re.match(rf"\s*function {re.escape(function)}\b", text):
        return text.strip()
    raise NotRight([f"There is no code block with a function called {function} in the answer."])
