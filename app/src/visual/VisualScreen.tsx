import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Approach, DrawingPlan, Paper, StepRecord, Visual } from "../../../player/formats/types.ts";
import { amount, arrange, linesAbout, sentence } from "../../../player/layout/arrange.ts";
import { cutOf } from "../../../player/layout/cut.ts";
import type { SizeName } from "../../../player/layout/sizes.ts";
import { arrive, fly } from "../look/fly.ts";
import { Icon } from "../look/Icon.tsx";
import { Controls, toggle } from "./Controls.tsx";
import { useMedia } from "./useMedia.ts";
import { usePlayer } from "./usePlayer.ts";
import { type Rerun, SENTENCES, useRerun } from "./useRerun.ts";
import "./visual.css";

/** What this screen needs of a finished visual. With the code of every approach, it can also run it again. */
export type Shows = Pick<Visual, "concept" | "plan" | "papers"> & { approaches: (Pick<Approach, "id" | "name" | "line" | "paper" | "record"> & Partial<Pick<Approach, "code">>)[] };

/** From here on, there's room for the laptop's layout. */
export const WIDE = "(min-width: 1000px)";
/** Milliseconds before a visual starts by itself, with and without a picture that flies in. */
const [FLIES, WAITS] = [1100, 700];

/** The largest size that fits. A visual that's too much for the laptop's rooms may still fit in those of a phone. */
function fitting({ plan, approaches }: Shows, wide: boolean) {
  const sizes: SizeName[] = wide ? ["laptop", "phone"] : ["phone"];
  for (const size of sizes) {
    const arranged = arrange(plan, approaches, size);
    if (arranged.ok) return { arranged, cut: cutOf(arranged) };
  }
  return undefined;
}

const sceneOf = (films: ReturnType<typeof fitting>, step: number) => films && { shapes: films.arranged.at(step).panels.map(({ shapes }) => shapes), cut: films.cut };

/** The words beside the picture or above it: whichever leaves more room for this picture. The numbers are usual sizes of both. */
function wordsAt(ratio: number, count: number, wide: boolean): "side" | "top" | "under" {
  if (wide && count > 2) return "under";
  if (!wide && count === 4) return "top";
  if (count === 1) return wide ? "side" : "under";
  const [width, height] = wide ? [630, 540] : [360, count === 2 ? 290 : 190];
  const [aside, above] = wide ? [190, 170] : [112, 96];
  const large = (w: number, h: number) => Math.min(w / ratio, h);
  return large(width - aside, height) >= large(width, height - above) ? "side" : "top";
}

const vars = (values: Record<`--${string}`, number>): CSSProperties => Object.fromEntries(Object.entries(values));

/** "back" is the way to the page before. An app on the Home Screen has no back button of its own. */
export function VisualScreen({ visual: given, back }: { visual: Shows; back?: ReactNode }) {
  const [records, setRecords] = useState<StepRecord[]>();
  const visual = useMemo(() => (records ? withRecords(given, records) : given), [given, records]);
  const wide = useMedia(WIDE);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const films = useMemo(() => fitting(visual, wide), [visual, wide]);
  const line = useRef<HTMLDivElement>(null);
  const moved = useCallback((share: number) => {
    const [way, here] = line.current?.children ?? [];
    // Only transforms, so the page isn't laid out again for every picture
    if (way instanceof HTMLElement) way.style.transform = `scaleX(${share})`;
    if (here instanceof HTMLElement) here.style.transform = `translateX(${share * 100}%)`;
  }, []);
  const { place, now, tell, pace } = usePlayer(films, still, moved);
  const touched = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const jobs = given.approaches.flatMap(({ id, code, record: { example, settings, seed } }) => (code ? [{ approach: id, code, example, settings, seed }] : []));
  const { rerun, press, stop } = useRerun({
    jobs,
    place,
    canvas,
    still,
    tell,
    here: () => sceneOf(films, now.step),
    first: (fresh) => sceneOf(fitting(withRecords(given, fresh), wide), 1),
    put: setRecords,
  });

  const told = useCallback(
    (what: Parameters<typeof tell>[0]) => {
      touched.current = true;
      // Whoever wants to see a step doesn't want to wait for the code
      stop();
      tell(what);
    },
    [stop, tell],
  );

  useEffect(() => {
    const from = arrive();
    if (still) return undefined;
    const rooms = [...(place.current?.querySelectorAll<HTMLElement>(".pic") ?? [])];
    if (from) for (const [i, room] of rooms.entries()) fly(room, from, i * 70);
    // It starts by itself, unless somebody was faster
    const wait = setTimeout(() => {
      if (!touched.current) tell((player) => player.play());
    }, from ? FLIES : WAITS);
    return () => clearTimeout(wait);
  }, [place, still, tell]);

  useEffect(() => {
    // Whoever goes from button to button with Tab presses the button with the space bar. After a click, it plays
    let tabbed = false;
    const clicked = () => {
      tabbed = false;
    };
    const pressed = (event: KeyboardEvent) => {
      tabbed ||= event.key === "Tab";
      if (event.altKey || event.ctrlKey || event.metaKey || document.querySelector("dialog[open]")) return;
      const own = event.target instanceof Element ? event.target : undefined;
      if (event.key === " " && !(tabbed && own?.matches("a, button"))) told(toggle);
      // A slider has arrow keys of its own
      else if (event.key === "ArrowRight" && !own?.matches("input")) told((player) => player.forward());
      else if (event.key === "ArrowLeft" && !own?.matches("input")) told((player) => player.back());
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", pressed);
    window.addEventListener("pointerdown", clicked);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("pointerdown", clicked);
    };
  }, [told]);

  const papers = visual.approaches.flatMap(({ name, line: about, paper: wanted }) => visual.papers.filter(({ id }) => id === wanted).map((paper) => ({ name, line: about, paper })));
  const header = (
    <header>
      {back}
      <h1>{visual.concept}</h1>
      {films && papers.length > 0 && <Papers papers={papers} />}
    </header>
  );
  if (!films) {
    return (
      <main className="page">
        {header}
        <div className="message">
          <p>This visual has too many parts for this screen.</p>
        </div>
      </main>
    );
  }
  const { plan, approaches } = visual;
  const { arranged, cut } = films;
  const { problem, shapes } = linesAbout(plan, approaches[0]?.record.example);
  const words = wordsAt(cut.width / cut.height, approaches.length, wide);
  const spoken = [problem, shapes, ...arranged.at(now.step).panels.map((panel) => panel.spoken)].join(" ");
  const over = now.step === arranged.steps && !rerun;
  const runs = approaches.length > 0 && jobs.length === approaches.length;
  return (
    <main className={`visual n${approaches.length} ${words}${over ? " over" : ""}`}>
      {header}
      <p className="question">{problem}</p>
      <div ref={place} className="panels">
        {approaches.map(({ id, name, record }, i) => (
          <Panel key={id} name={name} plan={plan} record={record} step={now.step} runs={runs} rerun={rerun} recorded={rerun?.recorded[i]} />
        ))}
      </div>
      {runs && <canvas ref={canvas} className="dust" aria-hidden="true" />}
      <p className="legend">{shapes}</p>
      <Controls now={now} steps={arranged.steps} tell={told} pace={pace} line={line}>
        {runs && (
          <button
            type="button"
            className="ring"
            onClick={() => {
              touched.current = true;
              press();
            }}
          >
            {rerun?.long ? "Stop" : "Run it again"}
          </button>
        )}
      </Controls>
      {/* For people who can't see the picture. While it plays, every step would interrupt the one before */}
      <p className="unseen" aria-live="polite">
        {rerun ? heard(rerun, approaches) : now.playing ? "" : spoken}
      </p>
    </main>
  );
}

/** The same visual with what the code has just recorded. What a number means isn't in there, because that comes from the concept. */
const withRecords = (visual: Shows, records: StepRecord[]): Shows => ({
  ...visual,
  approaches: visual.approaches.map((one, i) => ({ ...one, record: { ...one.record, ...records[i] } })),
});

const recordedSteps = (many: number) => `${many} ${many === 1 ? "step" : "steps"} recorded`;
const heard = (rerun: Rerun, approaches: { name: string }[]) => [rerun.sentence, ...rerun.recorded.map((many, i) => `${approaches[i]?.name}: ${recordedSteps(many)}.`)].join(" ");

interface Shown {
  name: string;
  plan: DrawingPlan;
  record: StepRecord;
  step: number;
  /** Its code can run here, so there has to be room for what is said about that. */
  runs: boolean;
  rerun: Rerun | undefined;
  recorded: number | undefined;
}

/** One approach: its name, one huge number, what it counts, and what happens right now. */
function Panel({ name, plan, record, step, runs, rerun, recorded }: Shown) {
  // Room for the longest number and the longest sentence, so that nothing moves while it plays
  const { digits, most, widest } = useMemo(() => {
    const amounts = record.steps.map(({ count }) => splitAt(amount(plan, record, count)));
    const long = [0, 1].map((i) => amounts.map((one) => one[i] ?? "").toSorted((a, b) => b.length - a.length)[0]);
    return { widest: long, digits: Math.max(2, (long[0] ?? "").replace(".", "").length), most: Math.max(...record.steps.map((_, n) => sentence(plan, record, n).length), ...(runs ? Object.values(SENTENCES).map(({ length }) => length) : [])) };
  }, [plan, record, runs]);
  const at = Math.min(step, record.steps.length);
  const counts = rerun && rerun.state !== "failed" ? recordedSteps(recorded ?? 0) : amount(plan, record, record.steps[at - 1]?.count ?? 0);
  const [number, unit] = splitAt(counts);
  const done = rerun ? rerun.state === "ran" : step >= record.steps.length;
  return (
    <section className={done ? "done" : undefined} style={vars({ "--digits": Math.max(digits, number.length), "--most": most })}>
      <i className="light" />
      <i className="light found" />
      <div className="pic" />
      <div className="say" aria-hidden="true">
        <h2>{name}</h2>
        <strong data-widest={widest[0]}>{number}</strong>
        <span data-widest={widest[1]}>{unit}</span>
        <em>{rerun?.sentence ?? sentence(plan, record, at - 1)}</em>
      </div>
    </section>
  );
}

function splitAt(text: string): [number: string, unit: string] {
  const gap = text.indexOf(" ");
  return gap < 0 ? [text, ""] : [text.slice(0, gap), text.slice(gap + 1)];
}

interface Source {
  name: string;
  line: string;
  paper: Paper;
}

/** The papers, one tap away. The year is the largest, because that's what differs most. */
function Papers({ papers }: { papers: Source[] }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = sheet.current;
    // A tap beside the sheet closes it too, as Escape does
    const tapped = (event: MouseEvent) => event.target === dialog && dialog?.close();
    dialog?.addEventListener("click", tapped);
    return () => dialog?.removeEventListener("click", tapped);
  }, []);
  return (
    <>
      <button type="button" className="sign papers" aria-label="Papers" title="Papers" onClick={() => sheet.current?.showModal()}>
        <Icon of="paper" />
      </button>
      <dialog ref={sheet} className="sheet" aria-label="Papers">
        <form method="dialog">
          <button type="submit" className="shut" aria-label="Close" />
          <ol>
            {papers.map(({ name, line, paper }) => (
              <li key={name}>
                <strong>{paper.year}</strong>
                <div>
                  <h2>{name}</h2>
                  <p>{line}</p>
                  <a href={paper.link} target="_blank" rel="noopener noreferrer">
                    {paper.title}
                  </a>
                  <small>{paper.authors}</small>
                </div>
              </li>
            ))}
          </ol>
        </form>
      </dialog>
    </>
  );
}
