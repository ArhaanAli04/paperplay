"""How a question gets to OpenRouter or to Claude Haiku, and how the answer comes back. Only models.py uses this.

Each sends one request and nothing twice. What to do about trouble is decided in models.py.
"""

import asyncio
import json
import os
from base64 import b64encode
from collections.abc import AsyncIterator, Callable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from typing import Any, Literal, NamedTuple

import httpx2

from paperplay_agents.request_log import clean

# How much a model thinks before it answers. What it thinks counts as a part of the answer
Effort = Literal["high", "medium"]

# "wrong form" is said by whoever reads the answer, and all the others here
Result = Literal["ok", "wrong form", "empty", "cut", "refused", "error", "missing", "busy"]

OPENROUTER = "https://openrouter.ai/api/v1"
# Tokens of an answer, with the thinking before it. The longest one of the trial had 24,443
MOST_OUT = 32_000
# Real seconds for one request. The slowest one of the trial took 87
LONGEST = 300


class Picture(NamedTuple):
    """A PNG file, and what the model is told about it."""

    says: str
    png: bytes


class Model(NamedTuple):
    """Free models are at OpenRouter. The prices are dollars for a million tokens in and out."""

    id: str
    price: tuple[float, float] = (0, 0)
    # Haiku costs more when the question is longer than this
    long_price: tuple[float, float] = (0, 0)
    long_from: int = 0
    # How many pictures it takes in one question. Not every model can see
    pictures: int = 0

    @property
    def paid(self) -> bool:
        return self.price != (0, 0)

    def dollars(self, tokens_in: int, tokens_out: int) -> float:
        a, b = self.long_price if self.long_from and tokens_in > self.long_from else self.price
        return (tokens_in * a + tokens_out * b) / 1_000_000


@dataclass(frozen=True)
class Back:
    """What came back from one request."""

    result: Result
    text: str = ""
    tokens_in: int = 0
    tokens_out: int = 0
    # As the provider says it, or None if nobody knows because the request broke off
    dollars: float | None = 0
    trouble: str = ""
    # Seconds that a busy model asked for
    wait: float = 0


@dataclass(frozen=True)
class Keys:
    """They never show in a printed object or an error message."""

    openrouter: str = field(default="", repr=False)
    anthropic: str = field(default="", repr=False)

    @staticmethod
    def from_environment() -> "Keys":
        """The only place that reads them. A key that isn't set is empty, and then its model isn't asked."""
        return Keys.of(os.environ)

    @staticmethod
    def of(settings: Mapping[str, str]) -> "Keys":
        return Keys(settings.get("OPENROUTER_API_KEY", "").strip(), settings.get("ANTHROPIC_API_KEY", "").strip())

    def hide(self, text: str) -> str:
        return clean(text, self.openrouter, self.anthropic)


async def send(
    model: Model,
    system: str,
    prompt: str,
    keys: Keys,
    transport: httpx2.AsyncBaseTransport | None = None,
    effort: Effort = "high",
    pictures: Sequence[Picture] = (),
) -> Back:
    """One request. Trouble on the way is an answer too, and never an error that somebody has to catch."""
    ask = _haiku if model.paid else _openrouter
    try:
        async with asyncio.timeout(LONGEST):
            back = await ask(model, system, prompt, keys, transport, effort, pictures)
    except TimeoutError:
        back = Back("error", trouble=f"There was no answer after {LONGEST} seconds.", dollars=None)
    except (httpx2.HTTPError, httpx2.StreamError, ValueError) as error:
        back = Back("error", trouble=f"{type(error).__name__}: {error}", dollars=None)
    return replace(back, trouble=keys.hide(back.trouble))


async def free_requests_today(keys: Keys, transport: httpx2.AsyncBaseTransport | None = None) -> int | None:
    """How many free requests OpenRouter has counted since midnight UTC. None if it doesn't say."""
    try:
        async with httpx2.AsyncClient(transport=transport, timeout=20) as client:
            answer = await client.get(f"{OPENROUTER}/key", headers=_who(keys))
            used = answer.json()["data"]["free_model_daily_requests"]["used"]
    except (httpx2.HTTPError, ValueError, KeyError, TypeError):
        return None
    return used if isinstance(used, int) and not isinstance(used, bool) else None


def _who(keys: Keys) -> dict[str, str]:
    return {"Authorization": f"Bearer {keys.openrouter}"}


def _failed(status: int, trouble: str, wait: str | None) -> Back:
    # OpenRouter answers 400 for a name that it never had, and 404 for a model that has no provider any more
    gone = status == 404 or "not a valid model" in trouble
    result: Result = "missing" if gone else "busy" if status in {408, 429} or status >= 500 else "error"
    seconds = float(wait) if wait and wait.replace(".", "", 1).isdigit() else 0
    return Back(result, trouble=f"{status}: {trouble}", wait=seconds)


async def _openrouter(
    model: Model,
    system: str,
    prompt: str,
    keys: Keys,
    transport: httpx2.AsyncBaseTransport | None,
    effort: Effort,
    pictures: Sequence[Picture],
) -> Back:
    question = {
        "model": model.id,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": _with(pictures, prompt, _as_link)},
        ],
        "max_tokens": MOST_OUT,
        "reasoning": {"effort": effort},
        "stream": True,
        "usage": {"include": True},
    }
    async with (
        httpx2.AsyncClient(transport=transport, timeout=LONGEST) as client,
        client.stream("POST", f"{OPENROUTER}/chat/completions", json=question, headers=_who(keys)) as answer,
    ):
        if answer.status_code != 200:
            return _failed(answer.status_code, _reason(await answer.aread()), answer.headers.get("retry-after"))
        text, finish = "", ""
        usage: dict[str, Any] = {}
        async for event in _events(answer):
            if event.get("error"):
                said = event["error"]
                return Back("busy", trouble=f"{said.get('code')}: {said.get('message')}")
            for choice in event.get("choices") or []:
                text += (choice.get("delta") or {}).get("content") or ""
                finish = choice.get("finish_reason") or finish
            usage = event.get("usage") or usage
    results: dict[str, Result] = {"content_filter": "refused", "length": "cut", "stop": "ok"}
    if finish not in results:
        # Without a reason to stop, the connection may have ended in the middle of a sentence
        return Back("busy", trouble=f"The answer broke off ({finish or 'no reason given'}).")
    return Back(
        _empty(results[finish], text),
        text,
        usage.get("prompt_tokens") or 0,
        usage.get("completion_tokens") or 0,
        usage.get("cost") or 0,
    )


def _with(
    pictures: Sequence[Picture], prompt: str, form: Callable[[str], dict[str, Any]]
) -> str | list[dict[str, Any]]:
    """The question, behind its pictures. Each of them stands behind a few words that say which one it is."""
    if not pictures:
        return prompt
    shown = [part for says, png in pictures for part in (_words(says), form(b64encode(png).decode()))]
    return [*shown, _words(prompt)]


def _words(text: str) -> dict[str, Any]:
    return {"type": "text", "text": text}


def _as_link(png: str) -> dict[str, Any]:
    return {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{png}"}}


def _as_source(png: str) -> dict[str, Any]:
    return {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": png}}


def _empty(result: Result, text: str) -> Result:
    return "empty" if result == "ok" and not text.strip() else result


def _reason(body: bytes) -> str:
    try:
        error = json.loads(body)["error"]
        more = (error.get("metadata") or {}).get("raw")
        return f"{error.get('message')}{f' {more}' if isinstance(more, str) else ''}"
    except (ValueError, KeyError, TypeError, AttributeError):
        return "no reason given"


async def _events(answer: httpx2.Response) -> AsyncIterator[dict[str, Any]]:
    """Reads a stream of server-sent events. Lines that start with a colon only keep the connection open."""
    async for line in answer.aiter_lines():
        data = line.removeprefix("data:").strip() if line.startswith("data:") else ""
        if data and data != "[DONE]":
            yield json.loads(data)


async def _haiku(
    model: Model,
    system: str,
    prompt: str,
    keys: Keys,
    transport: httpx2.AsyncBaseTransport | None,
    effort: Effort,
    pictures: Sequence[Picture],
) -> Back:
    # Anthropic's package needs 55 MB of the server's 512, so it's only loaded when Haiku is really asked
    import anthropic

    http = anthropic.DefaultAsyncHttpxClient(transport=transport) if transport else None
    async with anthropic.AsyncAnthropic(
        api_key=keys.anthropic, max_retries=0, timeout=LONGEST, http_client=http
    ) as client:
        begun = False
        content: Any = _with(pictures, prompt, _as_source)
        try:
            async with client.messages.stream(
                model=model.id,
                max_tokens=MOST_OUT,
                output_config={"effort": effort},
                system=system,
                messages=[{"role": "user", "content": content}],
            ) as stream:
                begun = True
                message = await stream.get_final_message()
        except anthropic.APIStatusError as error:
            # A request that was turned away costs nothing. One that broke off in the middle may cost something
            back = _failed(error.status_code, error.message, error.response.headers.get("retry-after"))
            return replace(back, dollars=None if begun else 0)
        except anthropic.APIError as error:
            return Back("error", trouble=f"{type(error).__name__}: {error.message}", dollars=None)
    text = "".join(block.text for block in message.content if block.type == "text")
    results: dict[str | None, Result] = {"refusal": "refused", "max_tokens": "cut"}
    tokens_in, tokens_out = message.usage.input_tokens, message.usage.output_tokens
    result = _empty(results.get(message.stop_reason, "ok"), text)
    return Back(result, text, tokens_in, tokens_out, model.dollars(tokens_in, tokens_out))
