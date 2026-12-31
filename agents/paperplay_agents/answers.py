"""Finds the JSON or the code in what a model wrote. Models often put a sentence before it, or marks around it."""

import re

from paperplay_agents.formats import NotRight

BLOCK = re.compile(r"```([a-z]*)[ \t]*\n(.*?)```", re.DOTALL | re.IGNORECASE)


def json_in(text: str) -> str:
    """The JSON object, still as text. Whoever asked reads it with the rules of its own form."""
    blocks = [block for language, block in BLOCK.findall(text) if language.lower() in {"", "json"} and "{" in block]
    # The whole answer first, because a text inside the JSON may have marks of its own
    for place in (text, *blocks[::-1]) if text.lstrip().startswith("{") else (*blocks[::-1], text):
        start, end = place.find("{"), place.rfind("}")
        if 0 <= start < end:
            return place[start : end + 1]
    raise NotRight(["There is no JSON object in the answer."])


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
