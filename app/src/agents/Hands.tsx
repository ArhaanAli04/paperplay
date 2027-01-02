import { type RefObject, useEffect, useMemo, useRef } from "react";
import { type Graph, graph as drawGraph, type Look, type Loop } from "./graph.ts";
import { type Made, sentBackNow } from "./made.ts";
import { AGENTS, type Run } from "./server.ts";
import { stepsDone } from "./words.ts";

const at = (agent: (typeof AGENTS)[number]) => AGENTS.indexOf(agent);
/** The two ways back: wrong code to the Builders, and an unclear drawing to the Artist. */
const LOOPS: Loop[] = [{ from: at("checker"), to: at("builders") }, { from: at("reviewer"), to: at("artist") }];

/** Draws the graph into its place, and again whenever that gets wider or narrower. */
function useGraph(place: RefObject<HTMLDivElement | null>, loops: Loop[], names: boolean, drawn: (graph: Graph) => void): void {
  const tell = useRef(drawn);
  useEffect(() => {
    tell.current = drawn;
  });
  useEffect(() => {
    const host = place.current;
    if (!host) return undefined;
    let now: Graph | undefined;
    let wide = 0;
    const draw = () => {
      if (host.clientWidth === wide || host.clientWidth === 0) return;
      wide = host.clientWidth;
      now?.end();
      now = drawGraph(host, { loops, names, rise: names ? (wide > 560 ? 24 : 15) : 20 });
      tell.current(now);
    };
    draw();
    const watches = new ResizeObserver(draw);
    watches.observe(host);
    return () => {
      watches.disconnect();
      now?.end();
    };
  }, [place, loops, names]);
}

/** Who works now, and how the work goes from one to the next. */
export function Hands({ run, made }: { run: Run | undefined; made: Made | undefined }) {
  const place = useRef<HTMLDivElement>(null);
  const hands = useRef<Graph>(undefined);
  const look: Look = {
    done: stepsDone(run),
    on: run?.agent ? at(run.agent) : undefined,
    seen: [...(run?.approaches.some(({ attempt, state }) => attempt > 1 || state === "failed") ? [0] : []), ...(made && sentBackNow(made).length > 0 ? [1] : [])],
  };
  const now = useRef(look);
  const known = useRef(false);
  const there = run !== undefined;
  const key = JSON.stringify(look);
  useGraph(place, LOOPS, false, (graph) => {
    hands.current = graph;
    graph.show(now.current);
  });
  useEffect(() => {
    const to: Look = JSON.parse(key);
    const before = now.current;
    now.current = to;
    let wanted = true;
    const go = async () => {
      const graph = hands.current;
      // Whoever opens the page sees at once how far it is. After that, the work goes from one to the next
      if (!known.current) {
        known.current = there;
        graph?.show(to);
        return;
      }
      const [from, next] = [before.on ?? before.done, to.on ?? to.done];
      const back = LOOPS.findIndex((loop) => loop.from === from && loop.to === next);
      if (graph && back >= 0) {
        graph.show({ ...to, done: next, on: undefined, lit: back, seen: [...to.seen, back] });
        await graph.send(from, back);
      } else if (graph) {
        for (let i = from; i < next; i++) {
          if (!wanted) return;
          graph.show({ ...to, done: i + 1, on: undefined });
          await graph.send(i);
        }
      }
      if (wanted) hands.current?.show(to);
    };
    void go();
    return () => {
      wanted = false;
    };
  }, [key, now, there]);
  return <div ref={place} className="hands" />;
}

const after = (time: number) => new Promise((done) => setTimeout(done, time));

/** The six with their names, and one way back for each drawing that the Reviewer didn't understand. "lit" is the one that somebody looks at. */
export function SentBack({ times, lit }: { times: number; lit: number | undefined }) {
  const place = useRef<HTMLDivElement>(null);
  const hands = useRef<Graph>(undefined);
  const first = useRef(true);
  const now = useRef<Look>({ done: 4, over: [4, 5], seen: [] });
  const loops = useMemo(() => Array.from({ length: times }, () => ({ from: at("reviewer"), to: at("artist") })), [times]);
  useGraph(place, loops, true, (graph) => {
    hands.current = graph;
    graph.show(now.current);
  });
  useEffect(() => {
    let wanted = true;
    const show = (look: Partial<Look>) => {
      now.current = { ...now.current, ...look };
      hands.current?.show(now.current);
    };
    const all = Array.from({ length: times }, (_, i) => i);
    const go = async () => {
      // Once from the start: each drawing goes to the Reviewer, and comes back
      if (first.current) {
        await after(350);
        for (const i of all) {
          if (!wanted) return;
          await hands.current?.send(at("artist"));
          if (!wanted) return;
          show({ seen: all.slice(0, i + 1), lit: i });
          await hands.current?.send(at("reviewer"), i);
        }
        if (!wanted) return;
        first.current = false;
      }
      show({ seen: all, lit });
      if (lit !== undefined) await hands.current?.send(at("reviewer"), lit);
    };
    void go();
    return () => {
      wanted = false;
    };
  }, [times, lit]);
  return <div ref={place} className="hands" />;
}
