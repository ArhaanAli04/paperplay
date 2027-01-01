"""The run: from a concept to a visual, one agent after the other, with the Builders side by side.

LangGraph knows the order, and writes down after each step which ones are done. So a run that was cut off goes on with
the step that wasn't. That step begins again, and runs.py makes sure that nothing of it is there twice.

The agents themselves come from outside. stand_ins.py holds simple ones, until each real one is built.
"""

import asyncio
import contextlib
import logging
import traceback
from typing import Annotated, Any, NamedTuple, Protocol, TypedDict
from uuid import UUID, uuid4

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime
from langgraph.types import Send
from psycopg import OperationalError

from paperplay_agents.database import Database
from paperplay_agents.models import Stopped
from paperplay_agents.runs import CANCELLED, Desk, Lost, Mode, Runs

# Seconds after which a server that says nothing counts as gone. It says something three times as often
LEASE = 30.0
# So many servers may go away without a word in one stage. After that, it's probably the run that ends them
MOST_LOST = 3
# Seconds before the run tries again by itself, if the database doesn't answer
WAITS = (5.0, 20.0, 60.0)
BROKEN = "Something broke on the server. That's our mistake, and not your concept's."
TOO_MUCH = "The server went down three times at the same place, so it stopped trying."
log = logging.getLogger("uvicorn.error")


class Stop(Exception):
    """The run can't go on, and why, in a sentence that the app can show."""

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
    async def build(self, desk: Desk, approach: str) -> None: ...
    async def check(self, desk: Desk, approaches: list[str]) -> None: ...
    async def draw(self, desk: Desk, approaches: list[str]) -> None: ...
    async def review(self, desk: Desk, approaches: list[str]) -> str: ...


def _both(old: list[str], new: list[str]) -> list[str]:
    return sorted({*old, *new})


class State(TypedDict, total=False):
    """What one step tells the next. Everything larger is in the tables."""

    approaches: list[str]
    approach: str
    built: Annotated[list[str], _both]


type Graph = CompiledStateGraph[State, Desk, State, State]


def graph_of(agents: Agents, saver: AsyncPostgresSaver) -> Graph:
    async def finder(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("finding")
        await agents.find(runtime.context)
        return {}

    async def decider(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("deciding")
        decision = await agents.decide(runtime.context)
        return {"approaches": decision.approaches}

    async def your_check(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("waiting_for_you")
        kept = await agents.ask_you(runtime.context, state["approaches"])
        await runtime.context.keep(kept)
        return {"approaches": kept}

    def each(state: State) -> list[Send]:
        return [Send("builder", State(approach=approach)) for approach in state["approaches"]]

    async def builder(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("building")
        await agents.build(runtime.context, state["approach"])
        return {"built": [state["approach"]]}

    async def checker(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("checking")
        await agents.check(runtime.context, state["built"])
        return {}

    async def artist(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("drawing")
        await agents.draw(runtime.context, state["built"])
        return {}

    async def reviewer(state: State, runtime: Runtime[Desk]) -> State:
        await runtime.context.enter("reviewing")
        await runtime.context.finish(await agents.review(runtime.context, state["built"]))
        return {}

    graph = StateGraph(State, context_schema=Desk)
    graph.add_node("finder", finder)
    graph.add_node("decider", decider)
    graph.add_node("your_check", your_check)
    graph.add_node("builder", builder)
    graph.add_node("checker", checker)
    graph.add_node("artist", artist)
    graph.add_node("reviewer", reviewer)
    graph.add_edge(START, "finder")
    graph.add_edge("finder", "decider")
    graph.add_edge("decider", "your_check")
    graph.add_conditional_edges("your_check", each, ["builder"])
    graph.add_edge("builder", "checker")
    graph.add_edge("checker", "artist")
    graph.add_edge("artist", "reviewer")
    graph.add_edge("reviewer", END)
    return graph.compile(checkpointer=saver)


class Engine:
    """Carries the runs on that are this server's."""

    def __init__(
        self, database: Database, agents: Agents, lease: float = LEASE, waits: tuple[float, ...] = WAITS
    ) -> None:
        self.database = database
        self.agents = agents
        self.lease = lease
        self.waits = waits
        self.runs = Runs(database)
        # A new one for each start, so a server never takes its own old self for somebody who is still there
        self.me = uuid4()
        self._tasks: dict[UUID, asyncio.Task[None]] = {}
        self._made: tuple[AsyncPostgresSaver, Graph] | None = None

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

    async def close(self) -> None:
        """Puts down what it has, so that the next server can go on at once."""
        tasks = self.working
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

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
                await self._through(Desk(self.database, run, row["concept"], self.me))
        except Lost:
            log.info("A run went to another server, or it was cancelled")
        except (Stop, Stopped) as why:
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
                begin: State | None = None if await saver.aget_tuple(config) else State(built=[])
                # Each step is written down before the next one begins
                await graph.ainvoke(begin, config, context=desk, durability="sync")
                return
            except OperationalError:
                if wait is None:
                    raise
            await asyncio.sleep(wait)

    async def _say_so(self, run: UUID, task: asyncio.Task[Any] | None) -> None:
        while True:
            await asyncio.sleep(self.lease / 3)
            with contextlib.suppress(OperationalError):
                if not await self.runs.keep(run, self.me, self.lease) and task:
                    task.cancel()
                    return

    async def _tidy(self, run: UUID) -> None:
        """A finished run never goes on, so what LangGraph wrote down about it can go."""
        row = await self.runs.one(run)
        if row and row["stage"] in ("ready", "stopped"):
            saver, _ = await self._graph()
            await saver.adelete_thread(str(run))

    async def _graph(self) -> tuple[AsyncPostgresSaver, Graph]:
        await self.database.ready()
        if not self._made:
            saver = self.database.saver()
            self._made = saver, graph_of(self.agents, saver)
        return self._made
