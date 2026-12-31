import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef } from "react";
import type { Approach, Visual, Paper } from "../../../player/formats/types.ts";
import { arrange } from "../../../player/layout/arrange.ts";
import type { Box } from "../../../player/layout/shapes.ts";
import type { SizeName } from "../../../player/layout/sizes.ts";
import { Controls, toggle } from "./Controls.tsx";
import { useMedia } from "./useMedia.ts";
import { usePlayer } from "./usePlayer.ts";
import "./visual.css";

/** What this screen needs of a finished visual. */
export type Shows = Pick<Visual, "concept" | "plan" | "papers"> & { approaches: Pick<Approach, "id" | "name" | "line" | "paper" | "record">[] };

/** Below this, the laptop's layout would have letters that are too small to read. */
export const WIDE = "(min-width: 1180px)";

/** The largest size that fits. A visual that's too much for the laptop's row may still fit in rows of two. */
function fitting({ plan, approaches }: Shows, wide: boolean) {
  const shown = approaches.map(({ name, record }) => ({ name, record }));
  const sizes: SizeName[] = wide ? ["laptop", "phone"] : ["phone"];
  for (const size of sizes) {
    const arranged = arrange(plan, shown, size);
    if (arranged.ok) return { size, arranged };
  }
  return { size: "phone" as const, arranged: undefined };
}

/** "back" is the way to the page before. The phone has it beside the title, because an app there has no back button. */
export function VisualScreen({ visual, back }: { visual: Shows; back?: ReactNode }) {
  const wide = useMedia(WIDE);
  const dark = useMedia("(prefers-color-scheme: dark)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { size, arranged } = useMemo(() => fitting(visual, wide), [visual, wide]);
  const { place, now, tell, pace } = usePlayer(arranged, dark ? "dark" : "light", still);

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
      if (event.key === " " && !own?.matches(tabbed ? "select, a, button" : "select")) tell(toggle);
      // A slider has arrow keys of its own
      else if (event.key === "ArrowRight" && !own?.matches("select, input")) tell((player) => player.forward());
      else if (event.key === "ArrowLeft" && !own?.matches("select, input")) tell((player) => player.back());
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", pressed);
    window.addEventListener("pointerdown", clicked);
    return () => {
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("pointerdown", clicked);
    };
  }, [tell]);

  const picture = arranged?.at(now.step);
  const papers = visual.approaches.flatMap(({ name, line, paper: wanted }) => visual.papers.filter(({ id }) => id === wanted).map((paper) => ({ name, line, paper })));
  if (!arranged || !picture) {
    return (
      <main className="visual phone">
        <header>
          {back}
          <h1>{visual.concept}</h1>
        </header>
        <p>This visual has too many parts for this screen.</p>
      </main>
    );
  }
  const laptop = size === "laptop";
  return (
    <main className={`visual ${size}`} style={vars({ "--ratio": picture.width / picture.height, "--row": picture.side ? picture.side.x / picture.width : 1 })}>
      <header>
        {back}
        <h1>{visual.concept}</h1>
        {!laptop && papers.length > 0 && <PaperSheet papers={papers} />}
      </header>
      <div className="stage">
        <div ref={place} className="picture" />
        <Controls now={now} steps={arranged.steps} tell={tell} pace={pace} />
        {picture.side && papers.length > 0 && <PaperColumn papers={papers} at={picture.side} of={picture} />}
      </div>
      {/* For people who can't see the picture. While it plays, every step would interrupt the one before */}
      <p className="unseen" aria-live="polite">
        {now.playing ? "" : picture.panels.map(({ spoken }) => spoken).join(" ")}
      </p>
    </main>
  );
}

const vars = (values: Record<`--${string}`, number>): CSSProperties => Object.fromEntries(Object.entries(values));

interface Source {
  name: string;
  line: string;
  paper: Paper;
}

const Link = ({ paper, children }: { paper: Paper; children: string }) => (
  <a href={paper.link} target="_blank" rel="noopener noreferrer" title={paper.title}>
    {children}
  </a>
);

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** On the laptop: always in view, under the sentences. */
function PaperColumn({ papers, at, of }: { papers: Source[]; at: Box; of: { width: number; height: number } }) {
  return (
    <aside style={{ left: percent(at.x, of.width), width: percent(at.width, of.width), "--top": at.y / of.width } as CSSProperties}>
      <h2>Papers</h2>
      <ul>
        {papers.map(({ name, paper }) => (
          <li key={name}>
            <Link paper={paper}>{`${name}, ${paper.year}`}</Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** On the phone: behind a tap, so there's room to say more. */
function PaperSheet({ papers }: { papers: Source[] }) {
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
      <button type="button" className="papers" onClick={() => sheet.current?.showModal()}>
        Papers
      </button>
      <dialog ref={sheet} aria-label="Papers">
        <form method="dialog">
          {papers.map(({ name, line, paper }) => (
            <section key={name}>
              <h2>{name}</h2>
              <p>{line}</p>
              <p>
                <Link paper={paper}>{paper.title}</Link>
                <small>
                  {paper.authors}, {paper.year}
                </small>
              </p>
            </section>
          ))}
          <button type="submit">Close</button>
        </form>
      </dialog>
    </>
  );
}
