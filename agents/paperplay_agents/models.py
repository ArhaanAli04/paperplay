"""The only place that talks to AI models. Every agent asks here, with Models.ask().

It picks the model for the job, checks the answer with plain code, asks once more if it's broken, and then turns to the
backup model if paid use is allowed. It stops at three ceilings, and says in one plain sentence why.
"""

import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta
from typing import Literal, NamedTuple

import httpx2

from paperplay_agents import tracking
from paperplay_agents.formats import NotRight
from paperplay_agents.providers import MOST_OUT, Back, Effort, Keys, Model, Picture, free_requests_today, send
from paperplay_agents.quoted import MOST_TOKENS, RULE, Source, quote, tokens
from paperplay_agents.request_log import Entry, Log, written

FREE = Model("nvidia/nemotron-3-ultra-550b-a55b:free")
# Can see. Only a guess until the live test of Day 29, see docs/briefs/day29.md
EYES = Model("nvidia/nemotron-3.5-super-vl:free", pictures=6)
HAIKU = Model("claude-haiku-5-5", price=(0.1, 0.5), long_price=(0.5, 2.5), long_from=MOST_TOKENS, pictures=20)

Job = Literal["find", "decide", "read", "write", "test", "draw", "look", "compare"]
# Which model does which job. To change one, change its line. Reading, writing and drawing were compared in trial/, and
# the owner chose the free model first. The other three start with it too, and are looked at when they're built.
# Haiku on Day 25: writing was right at once for 5 of 5 methods, and testing agreed. Testing is what costs, about five
# times as much as writing, because it thinks for 20,000 to 32,000 tokens. The free model's five programs were right at
# once too. Its tests held for 4 of 5 methods, so testing is where Haiku helps most
JOBS: dict[Job, Model] = {
    "find": FREE,
    "decide": FREE,
    "read": FREE,
    "write": FREE,
    "test": FREE,
    "draw": FREE,
    # Looks at the pictures of a drawing, and then somebody else compares what it saw with the papers
    "look": EYES,
    "compare": FREE,
}
# Takes over when a free model can't do it, and only if paid use is allowed
BACKUP = HAIKU

RUPEES_FOR_A_DOLLAR = 93
# OpenRouter allows 20 free requests a minute
PAUSE = 3.5
# Seconds for a busy model to calm down, or as long as it asks for, up to five minutes
BUSY = 60
LONGEST_WAIT = 300
# Tokens that one picture counts as. More than any of them needs
FOR_A_PICTURE = 5_000
# Characters of a broken answer that are shown to the model again
MOST_SHOWN = 20_000

# If the free requests are used up and Haiku can't help for one of these reasons, it's worth waiting for the next day
WAITS = ("day", "month", "paid is off", "no key", "unreachable")

Why = Literal["concept", "day", "month", "paid is off", "no key", "too long", "unreachable", "broken", "not free"]


class Stopped(Exception):
    """No answer, and why, in a sentence that the app can show. It never means that a method or a drawing is wrong."""

    def __init__(self, why: Why, says: str, until: datetime | None = None) -> None:
        super().__init__(says)
        self.why = why
        self.says = says
        # Only if it's worth waiting: then there are free requests again
        self.until = until


def next_free(at: float) -> datetime:
    """OpenRouter counts the free requests anew at midnight UTC."""
    return datetime.fromtimestamp(at, UTC).replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)


@dataclass(frozen=True)
class Question:
    """What an agent asks. A text from outside goes into "sources", never into the prompt, so it's always quoted."""

    job: Job
    system: str
    prompt: str
    sources: tuple[Source, ...] = ()
    pictures: tuple[Picture, ...] = ()


class Answered[T](NamedTuple):
    value: T
    model: str
    # What the answer cost, with everything that was tried on the way
    rupees: float
    requests: int


@dataclass(frozen=True)
class Ceilings:
    """Requests for one concept, free ones in one day, and rupees for Haiku in one month. With 0, Haiku is off."""

    concept: int = 40
    # OpenRouter allows 50. The rest is for whatever else the owner uses the key for
    day: int = 45
    rupees: float = 0


@dataclass(frozen=True)
class Outside:
    """The clock and the internet, so that a test can bring its own."""

    transport: httpx2.AsyncBaseTransport | None = None
    now: Callable[[], float] = time.time
    wait: Callable[[float], Awaitable[None]] = asyncio.sleep


@dataclass
class Shared:
    """What all runs of this server share, so that two of them can't spend the same rupee, or the same free request."""

    # Rupees that requests on their way may cost
    held: float = 0
    # When the next free request may go out
    next: float = 0
    # The day, and how many free requests it has had as far as we know
    today: tuple[str, int] = ("", 0)
    one: asyncio.Lock = field(default_factory=asyncio.Lock)


@dataclass
class Models:
    """The models for one concept. Agents that work at the same time share one of these."""

    run: str
    keys: Keys
    log: Log
    ceilings: Ceilings = field(default_factory=Ceilings)
    outside: Outside = field(default_factory=Outside)
    # A run that goes on after a restart says how many requests it had already
    requests: int = 0
    # A live test may try one model in all jobs, and then no other one takes over
    only: Model | None = None
    # The rupees that Haiku may cost this month, asked anew before each paid request. Without it, the ceiling holds
    allowed: Callable[[], Awaitable[float]] | None = None
    shared: Shared = field(default_factory=Shared)

    async def ask[T](self, question: Question, read: Callable[[str], T]) -> Answered[T]:
        """Asks until "read" accepts the answer. It gives back the value, or raises NotRight with what's wrong.

        Haiku is asked in three cases, and only if the owner allows paid use: a free model gave two broken answers in a
        row or can't be reached, the free requests of the day are used up, or JOBS says that this job is Haiku's.
        """
        first = self.only or JOBS[question.job]
        if first.paid and not self.only and not await self._may_pay():
            first = EYES if question.pictures else FREE
        bill = _Bill()
        reasons: list[Stopped] = []
        for model in [first] if first in (BACKUP, self.only) else [first, BACKUP]:
            if reasons and not await self._may_pay():
                break
            try:
                value = await self._with(model, question, read, bill)
                return Answered(value, model.id, bill.rupees, bill.requests)
            except Stopped as reason:
                reasons.append(reason)
                # These hold for every model
                if reason.why in {"concept", "too long", "not free"}:
                    break
        says = " ".join(reason.says for reason in reasons)
        until = next((reason.until for reason in reasons if reason.until), None)
        if until and reasons[-1].why in WAITS:
            raise Stopped("day", says, until)
        raise Stopped(reasons[-1].why, says)

    async def _with[T](self, model: Model, question: Question, read: Callable[[str], T], bill: "_Bill") -> T:
        """One model gets two tries, and the second one with what was wrong."""
        again = trouble = ""
        effort: Effort = "high"
        for _ in range(2):
            back, value = await self._send(model, question, again, read, bill, effort)
            if back.result == "ok" and value:
                return value[0]
            if back.result in {"busy", "error", "missing"}:
                raise Stopped("unreachable", f"{_name(model)} can't be reached. {back.trouble}")
            trouble = {
                "empty": "It was empty.",
                "cut": "It was too long and broke off. Answer in fewer words.",
                "refused": "The model refused to answer.",
            }.get(back.result, back.trouble)
            if back.result == "refused":
                break
            if back.result == "cut":
                # It's nearly always the thinking that got too long, and the same once more would break off again
                effort = "medium"
            shown = f"Your last answer was this:\n\n{back.text[:MOST_SHOWN]}"
            again = f"\n\n{shown}\n\nIt can't be used. {trouble}\n\nWrite the whole answer again."
        raise Stopped("broken", f"{_name(model)} gave no answer that can be used. {trouble}")

    async def _send[T](
        self,
        model: Model,
        question: Question,
        again: str,
        read: Callable[[str], T],
        bill: "_Bill",
        effort: Effort,
    ) -> tuple[Back, tuple[T] | None]:
        """One question, read at once. If the model is only busy, it's sent once more."""
        system, prompt = _put_together(question, again)
        for last in (False, True):
            held = await self._allowed(model, system, prompt, len(question.pictures))
            bill.requests += 1
            started = self.outside.now()
            value: tuple[T] | None = None
            # This stands if somebody stops the run while the request is on its way
            back = Back("error", trouble="It was stopped on the way.", dollars=None)
            try:
                back = await send(model, system, prompt, self.keys, self.outside.transport, effort, question.pictures)
                if back.result == "ok":
                    value = (read(back.text),)
            except NotRight as wrong:
                back = replace(back, result="wrong form", trouble=" ".join(wrong.problems))
            finally:
                # Nobody knows what a paid request cost that broke off, so the most is counted
                cost = held if back.dollars is None else back.dollars * RUPEES_FOR_A_DOLLAR
                bill.rupees += cost
                # Written down first and let go after that, so that no other request finds the money in neither place
                entry = await self._write(model, question, back, cost, self.outside.now() - started)
                # With the papers' names only. Their texts never go anywhere but to the model
                papers = [f"{one.id}, {len(one.text):,} characters" for one in question.sources]
                shown = [one.says for one in question.pictures]
                asked = {
                    "system": question.system,
                    "papers": papers,
                    "pictures": shown,
                    "prompt": question.prompt + again,
                }
                tracking.request(entry, asked, back.text, started, cost / RUPEES_FOR_A_DOLLAR)
                self.shared.held -= held
            if cost and not model.paid:
                raise Stopped("not free", f"{_name(model)} should be free, but it cost money. Nothing more is sent.")
            # An error without a price was trouble on the way. One with a price was turned away for good
            if last or not (back.result == "busy" or (back.result == "error" and back.dollars is None)):
                break
            await self.outside.wait(min(back.wait or BUSY, LONGEST_WAIT))
        return back, value

    async def _allowed(self, model: Model, system: str, prompt: str, pictures: int) -> float:
        """Raises Stopped, or counts the request and gives back the rupees that it may cost at most."""
        async with self.shared.one:
            if self.requests >= self.ceilings.concept:
                says = f"This concept has used its {self.ceilings.concept} AI requests."
                raise Stopped("concept", says)
            if not (self.keys.anthropic if model.paid else self.keys.openrouter):
                raise Stopped("no key", f"{_name(model)} has no key.")
            size = tokens(system + prompt) + pictures * FOR_A_PICTURE
            if size > MOST_TOKENS:
                raise Stopped(
                    "too long", f"The question is longer than {MOST_TOKENS:,} tokens, even without its papers."
                )
            held = await (self._pay(model, size) if model.paid else self._free())
            self.requests += 1
            self.shared.held += held
            return held

    async def _free(self) -> float:
        day = written(self.outside.now())[:10]
        said = await free_requests_today(self.keys, self.outside.transport)
        if said is None:
            says = "OpenRouter doesn't say how many free requests are left today, so none is sent."
            raise Stopped("unreachable", says)
        # OpenRouter may count a moment later than we do
        counted = self.shared.today[1] if self.shared.today[0] == day else 0
        used = max(said, counted)
        if used >= self.ceilings.day:
            says = f"Today's {self.ceilings.day} free AI requests are used up. New ones come at midnight UTC."
            raise Stopped("day", says, next_free(self.outside.now()))
        self.shared.today = (day, used + 1)
        pause = self.shared.next - self.outside.now()
        if pause > 0:
            await self.outside.wait(pause)
        self.shared.next = self.outside.now() + PAUSE
        return 0

    async def _most(self) -> float:
        return await self.allowed() if self.allowed else self.ceilings.rupees

    async def _may_pay(self) -> bool:
        return await self._most() > 0

    async def _pay(self, model: Model, size: int) -> float:
        """Checked before sending, with the most that it could cost, because afterwards it's too late."""
        limit = await self._most()
        if limit <= 0:
            raise Stopped("paid is off", f"{_name(model)} costs money, and paid use is switched off.")
        most = model.dollars(size, MOST_OUT) * RUPEES_FOR_A_DOLLAR
        spent = await self.log.rupees_in(written(self.outside.now())[:7]) + self.shared.held
        if spent + most > limit:
            says = (
                f"{_name(model)} has cost ₹{spent:.2f} this month. The next request could cost up to ₹{most:.2f}, "
                f"and the limit is ₹{limit:g}."
            )
            raise Stopped("month", says)
        return most

    async def _write(self, model: Model, question: Question, back: Back, rupees: float, seconds: float) -> Entry:
        entry = Entry(
            at=written(self.outside.now()),
            run=self.run,
            job=question.job,
            model=model.id,
            result=back.result,
            seconds=round(seconds, 1),
            tokens_in=back.tokens_in,
            tokens_out=back.tokens_out,
            rupees=round(rupees, 4),
            # What's wrong with a form may repeat words of the answer, and those don't belong here
            trouble="" if back.result == "wrong form" else back.trouble,
        )
        await self.log.add(entry)
        return entry


@dataclass
class _Bill:
    """What one question needed, with everything that was tried on the way."""

    requests: int = 0
    rupees: float = 0


def _name(model: Model) -> str:
    return "Claude Haiku" if model.paid else "The free model"


def _put_together(question: Question, again: str) -> tuple[str, str]:
    """The papers come first and the question last. All of them together get the room that the rest leaves."""
    if not question.sources:
        return question.system, question.prompt + again
    system = f"{question.system}\n{RULE}"
    # Each of the pieces is rounded up a little, so there are a few tokens left over
    room = MOST_TOKENS - tokens(system + question.prompt + again) - 10 * len(question.sources)
    papers = [quote(source, room // len(question.sources)) for source in question.sources]
    return system, "\n\n".join([*papers, question.prompt]) + again
