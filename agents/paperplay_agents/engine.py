"""The run: from a concept to a visual, one agent after the other, with the Builders side by side.

LangGraph knows the order, and writes down after each step which ones are done. So a run that was cut off goes on with
the step that wasn't. That step begins again, and runs.py makes sure that nothing of it is there twice.

The agents themselves come from outside. stand_ins.py holds simple ones, until each real one is built.
"""

import asyncio
import contextlib
import logging
import traceback
from contextlib import AbstractAsyncContextManager
from typing import Annotated, Any, NamedTuple, Protocol, TypedDict
from uuid import UUID, uuid4

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime
from langgraph.types import Send
from psycopg import OperationalError

from paperplay_agents.builder import MOST_TRIES
from paperplay_agents.database import Database
from paperplay_agents.formats import OVER_1_MB, NotRight
from paperplay_agents.models import Stopped
from paperplay_agents.runs import CANCELLED, OVER, Desk, Lost, Mode, Runs
from paperplay_agents.tracking import Step, Trace, Tracker, step, whole
from paperplay_agents.visuals import Saver, Store, too_large

# Seconds after which a server that says nothing counts as gone. It says something three times as often
LEASE = 30.0
# So many servers may go away without a word in one stage. After that, it's probably the run that ends them
MOST_LOST = 3
# Seconds before the run tries again by itself, if the database doesn't answer
WAITS = (5.0, 20.0, 60.0)
THREE_TIMES = "It was wrong three times in a row."
BROKEN = "Something broke on the server. That's our mistake, and not your concept's."
TOO_LARGE = "What they did is more than 1 MB, and a visual can't be larger. A smaller example would fit."
TOO_MUCH = "The server went down three times at the same place, so it stopped trying."
log = logging.getLogger("uvicorn.error")


class Stop(Exception):
    """The run can't go on, and why, in a sentence that the app can show."""

    def __init__(self, says: str) -> None:
        super().__init__(says)
        self.says = says


class Drop(Exception):
    """One approach can't go on, and why, in a sentence that the app can show. The others do."""

    def __init__(self, says: str) -> None:
        super().__init__(says)
        self.says = says


class Decision(NamedTuple):
    mode: Mode
    approaches: list[str]


class Agents(Protocol):
    """Who does the work. Each one reads what it needs, and puts what it hands on onto the desk.

    Any of them may be cut off at any moment, and is then called again from its beginning.
    """

    async def find(self, desk: Desk) -> None: ...
    async def decide(self, desk: Desk) -> Decision: ...
    async def ask_you(self, desk: Desk, approaches: list[str]) -> list[str]: ...
    async def build(self, desk: Desk, approach: str, number: int) -> None: ...

    # Says if this try is right
    async def check(self, desk: Desk, approach: str, number: int) -> bool: ...
    async def draw(self, desk: Desk, approaches: list[str]) -> None: ...

    # Says if the drawing is right. If not, the Artist has to go on with it
    async def review(self, desk: Desk, approaches: list[str]) -> bool: ...

    # Makes the finished visual, and says its name
    async def put_together(self, desk: Desk) -> str: ...


def _both(old: list[str], new: list[str]) -> list[str]:
    return sorted({*old, *new})


class State(TypedDict, total=False):
    """What one step tells the next. Everything larger is in the tables."""

    approaches: list[str]
    # Only for one Builder or one Checker: whose turn it is
    approach: str
    # Which try it is. All that are still open are at the same one, because the Checker waits for the last Builder
    number: int
    passed: Annotated[list[str], _both]
    out: Annotated[list[str], _both]
    # The Reviewer found something in the newest drawing
    again: bool


type Graph = CompiledStateGraph[State, Desk, State, State]


def graph_of(agents: Agents, saver: AsyncPostgresSaver, tracker: Tracker | None = None) -> Graph:
    def tracked(desk: Desk, name: str, **about: str | int) -> AbstractAsyncContextManager[Step]:
        return step(Trace(tracker, desk.run, desk.concept) if tracker else None, name, **about)

    async def finder(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("finding")
        async with tracked(runtime.context, "Finder"):
            await agents.find(runtime.context)
        return {}

    async def decider(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("deciding")
        async with tracked(runtime.context, "Decider") as said:
            decision = await agents.decide(runtime.context)
            said.output = decision._asdict()
        return {"approaches": decision.approaches}

    async def your_check(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("waiting_for_you")
        kept = await agents.ask_you(runtime.context, state["approaches"])
        await runtime.context.keep(kept)
        return {"approaches": kept, "number": 1}

    def open_ones(state: State) -> list[str]:
        return [one for one in state["approaches"] if one not in state["passed"] and one not in state["out"]]

    def each(state: State, who: str) -> list[Send]:
        return [Send(who, State(approach=one, number=state["number"])) for one in open_ones(state)]

    async def builder(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("building")
        await runtime.context.begin(state["approach"], state["number"])
        try:
            async with tracked(runtime.context, "Builder", approach=state["approach"], number=state["number"]) as said:
                await agents.build(runtime.context, state["approach"], state["number"])
                await _how(said, tracker, runtime.context, state)
        except Drop as why:
            return await _out(runtime.context, state["approach"], why.says)
        return {}

    async def built(state: State) -> State:
        """Waits for the last Builder."""
        return {}

    def to_check(state: State) -> list[Send] | str:
        # Maybe every one of them was dropped
        return each(state, "checker") or "checked"

    async def checker(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("checking")
        try:
            async with tracked(runtime.context, "Checker", approach=state["approach"], number=state["number"]) as said:
                right = await agents.check(runtime.context, state["approach"], state["number"])
                await _how(said, tracker, runtime.context, state)
        except Drop as why:
            return await _out(runtime.context, state["approach"], why.says)
        return {"passed": [state["approach"]]} if right else {}

    async def all_checked(state: State, runtime: Runtime[Desk]) -> State:
        """Waits for the last Checker, and decides who gets another try."""
        left = open_ones(state)
        if left and state["number"] < MOST_TRIES:
            return {"number": state["number"] + 1}
        for one in left:
            await runtime.context.drop(one, THREE_TIMES)
        if not state["passed"]:
            raise Stop(await _nothing_left(runtime.context, state))
        if len(state["passed"]) == 1 and len(state["approaches"]) > 1:
            await runtime.context.explain()
        return {"out": left}

    def to_go_on(state: State) -> list[Send] | str:
        return each(state, "builder") or "artist"

    async def artist(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("drawing")
        # Before any request goes out for it
        if await too_large(runtime.context.database, runtime.context.run):
            raise Stop(TOO_LARGE)
        async with tracked(runtime.context, "Artist") as said:
            await agents.draw(runtime.context, state["passed"])
            if tracker:
                plans = await runtime.context.drawings()
                said.output = [{name: plan[name] for name in ("content", "complaint")} for plan in plans]
        return {}

    async def reviewer(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("reviewing")
        async with tracked(runtime.context, "Reviewer") as said:
            said.output = right = await agents.review(runtime.context, state["passed"])
            if not right:
                said.output = (await runtime.context.drawings())[-1]["complaint"]
                said.level, said.trouble = "WARNING", "This drawing is wrong."
        if not right:
            return {"again": True}
        try:
            visual = await agents.put_together(runtime.context)
        except NotRight as wrong:
            if wrong.problems == [OVER_1_MB]:
                raise Stop(TOO_LARGE) from wrong
            raise
        await runtime.context.finish(visual)
        return {"again": False}

    graph = StateGraph(State, context_schema=Desk)
    graph.add_node("finder", finder)
    graph.add_node("decider", decider)
    graph.add_node("your_check", your_check)
    graph.add_node("builder", builder)
    graph.add_node("built", built)
    graph.add_node("checker", checker)
    graph.add_node("checked", all_checked)
    graph.add_node("artist", artist)
    graph.add_node("reviewer", reviewer)
    # If only the drawing is tried again, everything before it is there already
    graph.add_conditional_edges(START, lambda state: "artist" if state["passed"] else "finder", ["finder", "artist"])
    graph.add_edge("finder", "decider")
    graph.add_edge("decider", "your_check")
    graph.add_conditional_edges("your_check", lambda state: each(state, "builder"), ["builder"])
    graph.add_edge("builder", "built")
    graph.add_conditional_edges("built", to_check, ["checker", "checked"])
    graph.add_edge("checker", "checked")
    graph.add_conditional_edges("checked", to_go_on, ["builder", "artist"])
    graph.add_edge("artist", "reviewer")
    graph.add_conditional_edges("reviewer", lambda state: "artist" if state["again"] else END, ["artist", END])
    return graph.compile(checkpointer=saver)


async def _how(said: Step, tracker: Tracker | None, desk: Desk, state: State) -> None:
    """What a trace says about a version of the code: if it's right, and what was wrong."""
    if not tracker:
        return
    row = (await desk.tries(state["approach"]))[state["number"] - 1]
    said.output = {name: row[name] for name in ("passed", "tested", "complaint", "unclear")}
    if row["passed"] is False:
        said.level, said.trouble = "WARNING", "This version is wrong."


async def _out(desk: Desk, approach: str, why: str) -> State:
    await desk.drop(approach, why)
    return {"out": [approach]}


async def _nothing_left(desk: Desk, state: State) -> str:
    rows = [await desk.approach(one) for one in state["approaches"]]
    if len(rows) == 1:
        return f"{rows[0]['name']} can't be shown. {rows[0]['dropped']}"
    return f"None of them can be shown. {' '.join(f'{row["name"]}: {row["dropped"]}' for row in rows)}"


class Engine:
    """Carries the runs on that are this server's."""

    def __init__(
        self,
        database: Database,
        agents: Agents,
        lease: float = LEASE,
        waits: tuple[float, ...] = WAITS,
        tracker: Tracker | None = None,
        store: Store | None = None,
    ) -> None:
        self.database = database
        self.agents = agents
        self.lease = lease
        self.waits = waits
        self.tracker = tracker
        self.runs = Runs(database)
        self.saver = Saver(database, store)
        # A new one for each start, so a server never takes its own old self for somebody who is still there
        self.me = uuid4()
        self._tasks: dict[UUID, asyncio.Task[None]] = {}
        self._made: tuple[AsyncPostgresSaver, Graph] | None = None
        # Runs whose end was tracked. A trace must not get it twice
        self._tracked: set[UUID] = set()

    @property
    def working(self) -> list[asyncio.Task[None]]:
        """The runs that this server carries on right now."""
        return list(self._tasks.values())

    def wake(self, run: UUID) -> None:
        """Goes on with a run, unless somebody does that already."""
        if run not in self._tasks:
            self._tasks[run] = task = asyncio.create_task(self._carry(run))
            task.add_done_callback(lambda _: self._tasks.pop(run, None))

    async def pick_up(self) -> None:
        """After a start: goes on with what an earlier server left. One that died holds its runs for a moment longer."""
        self.saver.wake()
        for row in await self.database.fetch(
            "select id from runs where stage in ('ready', 'stopped') "
            "and id::text in (select thread_id from checkpoints union select thread_id from checkpoint_writes)"
        ):
            await self._tidy(row["id"])
        for wait in (self.lease + 1, 0):
            for row in await self.runs.unfinished():
                self.wake(row["id"])
            await asyncio.sleep(wait)

    async def cancel(self, run: UUID) -> None:
        await self.runs.stop(run, CANCELLED)
        if task := self._tasks.get(run):
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        await self._tidy(run)

    async def redraw(self, run: UUID) -> None:
        """Three more tries for the drawing of a run that stopped."""
        row, task = await self.runs.one(run), self._tasks.get(run)
        if row and row["stage"] in OVER and task:
            # It's still clearing up behind the last time
            await asyncio.wait({task})
        await self.runs.redraw(run)
        self.wake(run)

    async def wait_no_longer(self) -> None:
        """Haiku may help now, so nobody has to wait for free requests."""
        for row in await self.runs.wait_no_longer():
            self.wake(row["id"])

    async def close(self) -> None:
        """Puts down what it has, so that the next server can go on at once."""
        tasks = self.working
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await self.saver.close()
        if self.tracker:
            await self.tracker.flush()

    async def _carry(self, run: UUID) -> None:
        alive: asyncio.Task[None] | None = None
        try:
            row = await self.runs.take(run, self.me, self.lease)
            if not row:
                return
            alive = asyncio.create_task(self._say_so(run, asyncio.current_task()))
            if row["lost"] >= MOST_LOST:
                await self.runs.stop(run, TOO_MUCH)
            else:
                try:
                    await self._through(Desk(self.database, run, row["concept"], self.me))
                    self.saver.wake()
                finally:
                    alive.cancel()
        except Lost:
            log.info("A run went to another server, or it was cancelled")
        except Stopped as why:
            if why.until:
                await self.runs.wait(run, self.me, why.until)
            else:
                await self.runs.stop(run, why.says)
        except Stop as why:
            await self.runs.stop(run, why.says)
        except OperationalError as trouble:
            log.error("The database is away, so a run waits: %s", type(trouble).__name__)
        except Exception as trouble:  # noqa: BLE001 - whatever it is, the owner has to hear that it's over
            # Without its words, because they could come from a paper
            ours = [one for one in traceback.extract_tb(trouble.__traceback__) if __package__ in one.filename]
            where = ours[-1]
            log.error("A run broke: %s in %s, line %s", type(trouble).__name__, where.filename, where.lineno)
            await self.runs.stop(run, BROKEN)
        finally:
            if alive:
                alive.cancel()
            with contextlib.suppress(OperationalError):
                await self.runs.release(run, self.me)
                await self._tidy(run)

    async def _through(self, desk: Desk) -> None:
        for wait in (*self.waits, None):
            try:
                saver, graph = await self._graph()
                config: RunnableConfig = {"configurable": {"thread_id": str(desk.run)}}
                # Nothing as its input means: go on where it was
                begin = None if await saver.aget_tuple(config) else await self._from(desk.run)
                # Each step is written down before the next one begins
                await graph.ainvoke(begin, config, context=desk, durability="sync")
                return
            except OperationalError:
                if wait is None:
                    raise
            await asyncio.sleep(wait)

    async def _from(self, run: UUID) -> State:
        """Where a run begins. One that gets a new drawing already has approaches that are right."""
        row = await self.runs.one(run)
        if not row or not row["redrawn_at"]:
            return State(passed=[], out=[])
        return State(passed=[one["slug"] for one in await self.runs.approaches(run) if not one["dropped"]], out=[])

    async def _say_so(self, run: UUID, task: asyncio.Task[Any] | None) -> None:
        while True:
            await asyncio.sleep(self.lease / 3)
            with contextlib.suppress(OperationalError):
                if await self.runs.keep(run, self.me, self.lease):
                    continue
                row = await self.runs.one(run)
                # If it's ready, it was this server that finished it, and LangGraph still writes down the last step
                if task and not (row and row["stage"] == "ready"):
                    task.cancel()
                return

    async def _tidy(self, run: UUID) -> None:
        """A finished run never goes on, so what LangGraph wrote down about it can go."""
        row = await self.runs.one(run)
        if row and row["stage"] in OVER:
            saver, _ = await self._graph()
            await saver.adelete_thread(str(run))
            if self.tracker and run not in self._tracked:
                self._tracked.add(run)
                shown = {name: row[name] for name in ("stage", "mode", "visual")}
                left = [
                    {name: one[name] for name in ("name", "passed", "number", "tested", "dropped")}
                    for one in await self.runs.approaches(run)
                ]
                began, output = row["started_at"].timestamp(), {**shown, "approaches": left}
                whole(Trace(self.tracker, run, row["concept"]), began, output, row["reason"])

    async def _graph(self) -> tuple[AsyncPostgresSaver, Graph]:
        await self.database.ready()
        if not self._made:
            saver = self.database.saver()
            self._made = saver, graph_of(self.agents, saver, self.tracker)
        return self._made
