"""Shows in Langfuse what a run did: one trace for each run, each agent's step in it, and every AI request in its step.

It's only for looking. Nothing waits for it, and a run never notices when Langfuse is slow, full, or gone.

A trace never holds a key, an email address, or the text of a paper. Everything that's sent goes through Tracker.hide().
Langfuse shows a trace for 30 days. The short summary of each request stays in ai_requests.
"""

import asyncio
import contextlib
import json
import logging
import re
import time
from base64 import b64encode
from collections.abc import AsyncGenerator, Callable, Mapping
from contextvars import ContextVar
from dataclasses import dataclass, field
from secrets import token_hex
from typing import Any, NamedTuple
from uuid import UUID, uuid5

import httpx2

from paperplay_agents.request_log import SECRET, Entry

EUROPE = "https://cloud.langfuse.com"
PLACE = "/api/public/otel/v1/traces"
# These settings are secrets, or say who the owner is
HIDDEN = (
    "ALLOWED_EMAIL",
    "ANTHROPIC_API_KEY",
    "DATABASE_URL",
    "LANGFUSE_SECRET_KEY",
    "OPENALEX_API_KEY",
    "OPENROUTER_API_KEY",
    "VISUALS_SAVE_KEY",
)
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
TOKEN = re.compile(r"\beyJ[\w-]+\.[\w-]+\.[\w-]*")
# Seconds for others to join in before something is sent, and for Langfuse to answer
GATHER = 2.0
LONGEST = 10.0
# What doesn't fit any more is left out. Langfuse takes 5 MB at once
MOST_WAITING = 400
MOST_AT_ONCE = 20
LONGEST_TEXT = 40_000
log = logging.getLogger("uvicorn.error")

type Worth = str | int | float | bool


class Span(NamedTuple):
    """Something that began and ended."""

    trace: str
    id: str
    parent: str
    name: str
    began: float
    ended: float
    # "generation" is Langfuse's word for a request to a model
    kind: str
    about: Mapping[str, Worth]


@dataclass
class Step:
    """What an agent is doing. Whoever has it can say how it went."""

    output: object = None
    # Langfuse marks these in yellow and red
    level: str = "DEFAULT"
    trouble: str = ""


@dataclass
class Tracker:
    """Collects what happened and sends it, some at a time."""

    host: str
    public: str
    secret: str
    # Every setting that must never be seen
    hidden: tuple[str, ...] = ()
    # Where it runs, so that tests don't mix with the real thing
    place: str = "server"
    transport: httpx2.AsyncBaseTransport | None = None
    gather: float = GATHER
    now: Callable[[], float] = time.time
    _waiting: list[Span] = field(default_factory=list)
    _sending: asyncio.Task[None] | None = None

    @staticmethod
    def from_settings(
        settings: Mapping[str, str], place: str = "server", transport: httpx2.AsyncBaseTransport | None = None
    ) -> "Tracker | None":
        """Nothing if a key is missing. Then nobody tracks anything."""
        public, secret = (settings.get(f"LANGFUSE_{name}_KEY", "").strip() for name in ("PUBLIC", "SECRET"))
        host = settings.get("LANGFUSE_HOST", "").strip().rstrip("/") or EUROPE
        if not (public and secret):
            return None
        if not host.startswith("https://"):
            log.warning("LANGFUSE_HOST has to begin with https://, so nothing is tracked")
            return None
        hidden = [settings[name] for name in HIDDEN if settings.get(name)]
        # The password inside of an address is a secret by itself
        hidden += re.findall(r"//[^/@]*:([^/@]+)@", settings.get("DATABASE_URL", ""))
        return Tracker(host, public, secret, tuple(hidden), place, transport)

    def hide(self, text: str) -> str:
        for word in self.hidden:
            text = re.sub(re.escape(word), "[hidden]", text, flags=re.IGNORECASE)
        for pattern in (SECRET, TOKEN, EMAIL):
            text = pattern.sub("[hidden]", text)
        return text

    def add(self, span: Span) -> None:
        if len(self._waiting) >= MOST_WAITING:
            return
        self._waiting.append(span)
        if not self._sending:
            self._sending = asyncio.create_task(self._send_all())
            self._sending.add_done_callback(self._done)

    async def flush(self, longest: float = LONGEST) -> None:
        """Before the server goes away. It doesn't wait for long."""
        if self._sending:
            await asyncio.wait({self._sending}, timeout=longest)
        if self._sending:
            self._sending.cancel()

    def _done(self, task: asyncio.Task[None]) -> None:
        self._sending = None
        # Somebody may have come in the last moment
        if self._waiting and not task.cancelled():
            self._sending = asyncio.create_task(self._send_all())
            self._sending.add_done_callback(self._done)

    async def _send_all(self) -> None:
        who = b64encode(f"{self.public}:{self.secret}".encode()).decode()
        headers = {"Authorization": f"Basic {who}", "x-langfuse-ingestion-version": "4"}
        await asyncio.sleep(self.gather)
        async with httpx2.AsyncClient(transport=self.transport, timeout=LONGEST, headers=headers) as client:
            while self._waiting:
                some, self._waiting = self._waiting[:MOST_AT_ONCE], self._waiting[MOST_AT_ONCE:]
                try:
                    answer = await client.post(f"{self.host}{PLACE}", json=self._body(some))
                    trouble = "" if answer.status_code < 300 else str(answer.status_code)
                except (httpx2.HTTPError, httpx2.StreamError, httpx2.InvalidURL, ValueError) as error:
                    trouble = type(error).__name__
                if trouble:
                    # Never what was sent, and never the address with its keys
                    log.warning("Langfuse didn't take %s entries: %s", len(some) + len(self._waiting), trouble)
                    self._waiting.clear()

    def _body(self, spans: list[Span]) -> dict[str, Any]:
        """In the form of OpenTelemetry, which Langfuse reads."""
        return {
            "resourceSpans": [
                {
                    "resource": {"attributes": self._pairs({"service.name": "paperplay-agents"})},
                    "scopeSpans": [{"scope": {"name": "paperplay"}, "spans": [self._span(one) for one in spans]}],
                }
            ]
        }

    def _span(self, span: Span) -> dict[str, Any]:
        about = {"langfuse.observation.type": span.kind, "langfuse.environment": self.place, **span.about}
        return {
            "traceId": span.trace,
            "spanId": span.id,
            **({"parentSpanId": span.parent} if span.parent else {}),
            "name": self.hide(span.name),
            "kind": 1,
            "startTimeUnixNano": str(round(span.began * 1000) * 1_000_000),
            "endTimeUnixNano": str(round(span.ended * 1000) * 1_000_000),
            "attributes": self._pairs(about),
        }

    def _pairs(self, about: Mapping[str, Worth]) -> list[dict[str, Any]]:
        def worth(value: Worth) -> dict[str, Any]:
            if isinstance(value, bool):
                return {"boolValue": value}
            if isinstance(value, str):
                return {"stringValue": self.hide(value)}
            return {"intValue": str(value)} if isinstance(value, int) else {"doubleValue": value}

        return [{"key": name, "value": worth(value)} for name, value in about.items()]


class Trace(NamedTuple):
    """The run that somebody works on, and the step that it's in."""

    tracker: Tracker
    run: UUID
    concept: str
    step: str = ""

    @property
    def root(self) -> str:
        """It follows from the run, so that a server which goes on with it finds the same trace."""
        return uuid5(self.run, "root").hex[:16]

    def add(self, span: str, name: str, began: float, kind: str, about: Mapping[str, Worth]) -> None:
        parent = "" if span == self.root else self.step or self.root
        known = {"langfuse.trace.name": self.concept, **about}
        self.tracker.add(Span(self.run.hex, span, parent, name, began, self.tracker.now(), kind, known))


_here: ContextVar[Trace | None] = ContextVar("trace", default=None)


def _new() -> str:
    return token_hex(8)


@contextlib.asynccontextmanager
async def step(trace: Trace | None, name: str, **about: Worth) -> AsyncGenerator[Step]:
    """An agent's work. Every request to a model inside of it belongs to it, without having to know."""
    what = Step()
    if not trace:
        yield what
        return
    span, began = _new(), trace.tracker.now()
    before = _here.set(trace._replace(step=span))
    try:
        yield what
    except asyncio.CancelledError:
        what.level, what.trouble = "WARNING", "It was cut off."
        raise
    except Exception as trouble:
        # Only what was written for people. Anything else may repeat words of a paper
        what.level, what.trouble = "ERROR", getattr(trouble, "says", type(trouble).__name__)
        raise
    finally:
        _here.reset(before)
        trace.add(
            span,
            name,
            began,
            "agent",
            {
                "langfuse.observation.level": what.level,
                **({"langfuse.observation.status_message": what.trouble} if what.trouble else {}),
                **({"langfuse.observation.output": _json(what.output)} if what.output is not None else {}),
                **{f"langfuse.observation.metadata.{key}": value for key, value in about.items()},
            },
        )


def whole(trace: Trace, began: float, output: object, trouble: str = "") -> None:
    """The run itself, once it's over."""
    trace.add(
        trace.root,
        trace.concept,
        began,
        "span",
        {
            "langfuse.observation.input": _json({"concept": trace.concept}),
            "langfuse.observation.output": _json(output),
            "langfuse.observation.level": "WARNING" if trouble else "DEFAULT",
            **({"langfuse.observation.status_message": trouble} if trouble else {}),
        },
    )


def request(entry: Entry, asked: Mapping[str, object], answer: str, began: float, dollars: float) -> None:
    """One request to a model. Papers are only named in "asked". Without a trace, nothing happens."""
    trace = _here.get()
    if not trace:
        return
    good = entry.result == "ok"
    trace.add(
        _new(),
        f"{entry.job}: {entry.result}",
        began,
        "generation",
        {
            "langfuse.observation.model.name": entry.model,
            "langfuse.observation.input": _json({name: _short(text) for name, text in asked.items()}),
            "langfuse.observation.output": _json(_short(answer)),
            "langfuse.observation.usage_details": _json({"input": entry.tokens_in, "output": entry.tokens_out}),
            "langfuse.observation.cost_details": _json({"total": dollars}),
            "langfuse.observation.level": "DEFAULT" if good else "WARNING",
            **({"langfuse.observation.status_message": entry.trouble or entry.result} if not good else {}),
            # The same one as in ai_requests
            "langfuse.observation.metadata.request": entry.id,
        },
    )


def _short(text: object) -> object:
    if not isinstance(text, str) or len(text) <= LONGEST_TEXT:
        return text
    return f"{text[:LONGEST_TEXT]} [... {len(text):,} characters in all]"


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)
