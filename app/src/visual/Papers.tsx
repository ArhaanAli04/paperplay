import { useCallback, useEffect, useRef } from "react";
import type { Paper } from "../../../player/formats/types.ts";
import { Icon } from "../look/Icon.tsx";
import { pull } from "../look/pull.ts";
import { CALM, lessMotion, SOFT } from "../look/spring.ts";

interface Source {
  name: string;
  line: string;
  paper: Paper;
}

const pulled = (down: number) => ({ transform: down === 0 ? "none" : `translateY(${down}px)` });
/** Milliseconds. It goes faster than it comes. */
const [COMES, GOES] = [520, 360];

/** The papers and what the visual cost, one tap away, on a sheet of glass that you pull down to close. "opened" gives back what to do once it's closed. */
export function Papers({ papers, cost, opened }: { papers: Source[]; cost: string; opened: () => () => void }) {
  const [dialog, sheet, veil] = [useRef<HTMLDialogElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const after = useRef<() => void>(undefined);

  const away = useCallback((): Keyframe => (matchMedia("(min-width: 1000px)").matches ? { transform: "translateY(-14px) scale(0.92)", opacity: 0 } : { transform: "translateY(110%)", opacity: 1 }), []);
  const open = () => {
    if (!sheet.current || dialog.current?.open) return;
    dialog.current?.showModal();
    // Not its first button, which would get a ring that nobody asked for
    sheet.current.focus();
    after.current = opened();
    if (lessMotion()) return;
    sheet.current.animate([away(), { transform: "none", opacity: 1 }], { duration: COMES, easing: SOFT });
    veil.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COMES, easing: CALM });
  };
  const close = useCallback(() => {
    const [here, glass] = [dialog.current, sheet.current];
    if (!here?.open || !glass || here.classList.contains("goes")) return;
    const done = () => {
      here.classList.remove("goes");
      glass.style.transform = "";
      here.close();
      after.current?.();
      after.current = undefined;
    };
    if (lessMotion()) {
      done();
      return;
    }
    here.classList.add("goes");
    veil.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GOES, easing: CALM, fill: "forwards" }).addEventListener("finish", ({ target }) => target instanceof Animation && target.cancel());
    const falls = glass.animate([{ transform: glass.style.transform || "none", opacity: 1 }, away()], { duration: GOES, easing: CALM, fill: "forwards" });
    falls.addEventListener("finish", () => {
      done();
      falls.cancel();
    });
  }, [away, dialog, sheet, veil]);

  useEffect(() => {
    const [here, glass, behind] = [dialog.current, sheet.current, veil.current];
    if (!here || !glass || !behind) return undefined;
    const end = new AbortController();
    const listens = { signal: end.signal };
    // A tap beside the sheet closes it, and so does Escape
    behind.addEventListener("click", close, listens);
    here.addEventListener(
      "cancel",
      (event) => {
        event.preventDefault();
        close();
      },
      listens,
    );
    const stop = pull({ what: glass, from: [glass], not: ".shut", stays: () => glass.scrollTop > 0, look: pulled, closed: close });
    return () => {
      end.abort();
      stop();
    };
  }, [close, dialog, sheet, veil]);

  return (
    <>
      <button type="button" className="sign glass papers" aria-label="Papers" title="Papers" onClick={open}>
        <Icon of="paper" />
      </button>
      <dialog ref={dialog} className="papers-dialog" aria-label="Papers">
        <div ref={veil} className="veil" />
        <div ref={sheet} className="sheet" tabIndex={-1}>
          <header>
            <b>Papers</b>
            <button type="button" className="sign shut" aria-label="Close" onClick={close}>
              <Icon of="shut" />
            </button>
          </header>
          <ol>
            {papers.map(({ name, line, paper }) => (
              <li key={name}>
                <a href={paper.link} target="_blank" rel="noopener noreferrer">
                  <b>{name}</b> <span className="year">{paper.year}</span>
                  <p>{line}</p>
                  <cite>{paper.title}</cite>
                  <small>{paper.authors}</small>
                  <Icon of="out" />
                </a>
              </li>
            ))}
          </ol>
          {cost && <p className="cost">{cost}</p>}
        </div>
      </dialog>
    </>
  );
}
