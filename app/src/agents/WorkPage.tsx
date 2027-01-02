import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Visual } from "../../../player/formats/types.ts";
import { goTo, Link } from "../Link.tsx";
import { smooth } from "../look/dust.ts";
import { Icon } from "../look/Icon.tsx";
import { lessMotion, SOFT } from "../look/spring.ts";
import { loadVisual } from "../mine/saved.ts";
import { SixPictures, Whole } from "./Drawn.tsx";
import { begin, isOver, remember, remembered } from "./follow.ts";
import { Hands } from "./Hands.tsx";
import { smallOf, testedOf } from "./log.ts";
import { type Made, nowDrawn, type Pictures, picturesOf, sentBackNow } from "./made.ts";
import { Panes } from "./Panes.tsx";
import { AGENTS, type Approach, type Run } from "./server.ts";
import { Tech } from "./Tech.tsx";
import { Tries } from "./Tries.tsx";
import { useDust } from "./useDust.ts";
import { useMade } from "./useMade.ts";
import { useOnline } from "./useOnline.ts";
import { useRun } from "./useRun.ts";
import { costSays, leftOut, NAMES, sentBackSays, stepsDone, tryOf, wordsFor } from "./words.ts";
import "./agents.css";

/** Full seconds since "on" became true. */
function useSeconds(on: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 250);
    return () => {
      clearInterval(timer);
      setSeconds(0);
    };
  }, [on]);
  return seconds;
}

/** A number that counts up to its new value. */
function Counting({ to }: { to: number }) {
  const place = useRef<HTMLElement>(null);
  const last = useRef(0);
  // Something has to stand there before the page is measured, or the dust would think that there's more room
  useLayoutEffect(() => {
    const [shown, from] = [place.current, last.current];
    last.current = to;
    if (!shown) return undefined;
    const write = (number: number) => {
      shown.textContent = String(Math.round(number));
    };
    if (lessMotion() || Math.abs(to - from) < 2) {
      write(to);
      return undefined;
    }
    write(from);
    let frame = 0;
    const began = performance.now();
    const tick = (at: number) => {
      const t = Math.min(1, (at - began) / 900);
      write(from + (to - from) * smooth(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <strong ref={place} />;
}

/** Ends the run. It asks once, because nothing brings it back. */
function Cancel({ cancel }: { cancel: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return undefined;
    const late = setTimeout(() => setSure(false), 5000);
    return () => clearTimeout(late);
  }, [sure]);
  return (
    <button type="button" className={sure ? "sure" : ""} onClick={() => (sure ? cancel() : setSure(true))}>
      {sure ? "Yes, cancel it" : "Cancel"}
    </button>
  );
}

/** The six agents: who hands the work to whom, or a list with their names. */
function Six({ run, made, cancel }: { run: Run | undefined; made: Made | undefined; cancel: () => void }) {
  const [open, setOpen] = useState(false);
  const island = useRef<HTMLDivElement>(null);
  const before = useRef(0);
  const done = stepsDone(run);
  const working = run?.agent ? done : undefined;
  useLayoutEffect(() => {
    const [now, old] = [island.current, before.current];
    before.current = 0;
    if (now && old > 0 && !lessMotion()) now.animate([{ height: `${old}px` }, { height: `${now.getBoundingClientRect().height}px` }], { duration: 520, easing: SOFT });
  });
  const turn = () => {
    before.current = island.current?.getBoundingClientRect().height ?? 0;
    setOpen(!open);
  };
  return (
    <div ref={island} className={`island glass${open ? " all" : ""}`}>
      <button type="button" className="open" aria-expanded={open} aria-controls="six" onClick={turn}>
        <span>
          {run ? `Step ${Math.min(AGENTS.length, done + (run.stage === "waiting_for_you" ? 0 : 1))} of ${AGENTS.length}` : "Six agents"}
        </span>
        <Icon of="up" />
      </button>
      {!open && <Hands run={run} made={made} />}
      <ol id="six" aria-label="The six agents" hidden={!open}>
        {AGENTS.map((agent, i) => (
          <li key={agent} className={i < done ? "past" : i === working ? "on" : ""} aria-current={i === working ? "step" : undefined}>
            <span>{NAMES[agent]}</span>
            <i>
              <u />
            </i>
            {i < done && (
              <b>
                <Icon of="tick" />
                <span className="unseen">done</span>
              </b>
            )}
          </li>
        ))}
      </ol>
      {open && (
        <div className="more">
          <p>You can close this. Every step is saved.</p>
          <Cancel cancel={cancel} />
        </div>
      )}
    </div>
  );
}

/** What is worked on: the code, the tests, the drawing, or the pictures that somebody looks at. Or who had to leave. */
function Each({ run, made, phone, laptop }: { run: Run; made: Made | undefined; phone: Pictures | undefined; laptop: Pictures | undefined }) {
  const out = leftOut(run);
  const left = out && !isOver(run) && <p className="out">{out}</p>;
  if (run.stage === "building" && run.approaches.length > 0) return <Panes run={run} made={made} />;
  if (run.stage !== "checking" || run.approaches.length === 0) {
    return (
      <>
        {left}
        {run.stage === "reviewing" && phone && laptop ? <SixPictures phone={phone} laptop={laptop} /> : phone && <Whole pictures={phone} />}
      </>
    );
  }
  return (
    <ul className={`each many-${run.approaches.length}`} aria-label="The approaches">
      {run.approaches.map((approach) => (
        <li key={approach.name} className={approach.state}>
          <i data-cell />
          <b>{approach.name}</b>
          <span>{testedNow(approach, made) || tryOf(approach)}</span>
        </li>
      ))}
    </ul>
  );
}

/** What the Checker found in the version that is there now. */
function testedNow({ name, attempt, state }: Approach, made: Made | undefined): string {
  const version = made?.tries.find((one) => one.name === name && one.number === attempt);
  return version && (state === "passed" || state === "failed") ? testedOf(version) : "";
}

/** One run while it's made: who works on it, as large as the screen, until the visual is there. */
export function WorkPage({ id }: { id: string }) {
  const { seen, cancel, redraw } = useRun(id);
  const { run, away, problem } = seen;
  const [visual, setVisual] = useState<Visual>();
  const concept = run?.concept ?? remembered()?.concept ?? "";
  const words = wordsFor(seen, useOnline(), useSeconds(away !== undefined));
  const over = run && isOver(run);
  const stands = away !== undefined || words.title === "Waiting";
  const { made, shown, pending } = useMade(run);
  // The newest plan of the Artist. One that was sent back shows on the “Stopped” screen only
  const plan = made && run && ["drawing", "reviewing", "ready"].includes(run.stage) ? nowDrawn(made).findLast(({ passed }) => passed !== false)?.plan : undefined;
  const [phone, laptop] = useMemo(() => [picturesOf(plan, shown, "phone"), picturesOf(plan, shown, "laptop")], [plan, shown]);
  const tries = run?.stage === "stopped" && run.redraw && made && nowDrawn(made).some(({ passed }) => passed === false) ? made : undefined;
  const { canvas, stage } = useDust(stands ? undefined : run, { made, phone, visual, quiet: tries !== undefined });
  const small = run && !stands ? smallOf(run, made) : [];
  const cost = run?.stage === "ready" ? costSays(run.cost) : "";
  const ready = run?.visual ?? undefined;
  const rejected = tries && sentBackSays(nowDrawn(tries).length, sentBackNow(tries).length);
  // Nothing for a moment, rather than one sentence that turns into another one
  const line = run?.stage === "stopped" && run.redraw && pending ? "" : (rejected ?? words.line);

  useEffect(() => {
    if (!ready) return undefined;
    let wanted = true;
    void loadVisual(ready, true).then((loaded) => wanted && loaded.ok && setVisual(loaded.value));
    return () => {
      wanted = false;
    };
  }, [ready]);
  useEffect(() => {
    // It was seen, so the start page doesn't have to bring it up again
    if (over && remembered()?.id === id) remember(undefined);
  }, [over, id]);
  useEffect(() => {
    if (!concept) return undefined;
    document.title = `${concept} · PaperPlay`;
    return () => {
      document.title = "PaperPlay";
    };
  }, [concept]);

  const six = <Six run={run} made={made} cancel={cancel} />;
  let foot: ReactNode = six;
  if (run?.visual) foot = (
    <Link to={`/watch/${run.visual}`} className="solid">
      Watch it
    </Link>
  );
  else if (away) foot = six;
  // The code is right, and writing it again would take the longest
  else if (run?.redraw) foot = (
    <div className="waits">
      <button type="button" className="solid" onClick={redraw}>
        Try the drawing again
      </button>
      <button type="button" onClick={() => goTo(begin(run.concept))}>
        Start over
      </button>
    </div>
  );
  else if (over) foot = (
    <button type="button" className="solid" onClick={() => goTo(begin(run.concept))}>
      Try again
    </button>
  );
  else if (problem) foot = (
    <Link to="/" className="solid">
      All visuals
    </Link>
  );
  // Nothing happens until tomorrow, unless the owner lets Haiku help
  else if (!away && stands) foot = (
    <div className="waits">
      <Link to="/settings" className="solid">
        Settings
      </Link>
      <Cancel cancel={cancel} />
    </div>
  );
  return (
    <main className={`working ${words.tone}${tries ? " stopped" : ""}${foot === six ? " at-work" : ""}`}>
      <i className="light" />
      <i className="light found" />
      <canvas ref={canvas} aria-hidden="true" />
      <header>
        <Link to="/" className="sign glass" label="Close">
          <Icon of="shut" />
        </Link>
        <b>{concept}</b>
        {run && made && <Tech run={run} made={made} />}
      </header>
      <div ref={stage} className="stage">
        {run && !stands && !tries && <Each run={run} made={made} phone={phone} laptop={laptop} />}
        {tries && <Tries made={tries} shown={shown} />}
      </div>
      <section>
        <h1>{words.title}</h1>
        {words.number !== undefined && (
          <p className="count">
            <Counting to={words.number} />
            <span>{words.unit}</span>
          </p>
        )}
        <em className={words.number === undefined ? "large" : ""}>{line}</em>
        {rejected && <p className="right">The code is tested and right.</p>}
        {small.length > 0 && (
          <p className="small">
            {small.map((one) => (
              <span key={one}>{one}</span>
            ))}
          </p>
        )}
        {cost && <p className="cost">{cost}</p>}
      </section>
      {/* Read out once for each agent, and not for every number on the way */}
      <output className="unseen">{away ? `${words.title}. ${line}` : `${words.title}. ${words.number ?? ""} ${words.unit ?? ""}. ${line}`}</output>
      <footer>{foot}</footer>
    </main>
  );
}
