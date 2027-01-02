import { type RefObject, useCallback, useEffect, useRef } from "react";
import { pull } from "./pull.ts";
import { CALM, lessMotion, SOFT } from "./spring.ts";

const pulled = (down: number) => ({ transform: down === 0 ? "none" : `translateY(${down}px)` });
/** Milliseconds. It goes faster than it comes. */
const [COMES, GOES] = [520, 360];
/** Where it comes from and goes to. */
const away = (): Keyframe => (matchMedia("(min-width: 1000px)").matches ? { transform: "translateY(-14px) scale(0.92)", opacity: 0 } : { transform: "translateY(110%)", opacity: 1 });

interface Sheet {
  dialog: RefObject<HTMLDialogElement | null>;
  sheet: RefObject<HTMLDivElement | null>;
  veil: RefObject<HTMLDivElement | null>;
  open: () => void;
  close: () => void;
}

/**
 * A sheet of glass that is pulled down to close it. A tap beside it and Escape close it too. "opened" gives back what to do
 * once it's closed. A finger can pull it by "handle", or anywhere if it has none.
 */
export function useSheet(opened?: () => () => void, handle?: string): Sheet {
  const [dialog, sheet, veil] = [useRef<HTMLDialogElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const after = useRef<() => void>(undefined);
  const open = () => {
    if (!sheet.current || dialog.current?.open) return;
    dialog.current?.showModal();
    // Not its first button, which would get a ring that nobody asked for
    sheet.current.focus();
    after.current = opened?.();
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
  }, [dialog, sheet, veil]);

  useEffect(() => {
    const [here, glass, behind] = [dialog.current, sheet.current, veil.current];
    if (!here || !glass || !behind) return undefined;
    const end = new AbortController();
    const listens = { signal: end.signal };
    behind.addEventListener("click", close, listens);
    here.addEventListener(
      "cancel",
      (event) => {
        event.preventDefault();
        close();
      },
      listens,
    );
    const from = handle ? [...glass.querySelectorAll<HTMLElement>(handle)] : [glass];
    const stop = pull({ what: glass, from, not: ".shut", stays: () => !handle && glass.scrollTop > 0, look: pulled, closed: close });
    return () => {
      end.abort();
      stop();
    };
  }, [close, dialog, sheet, veil, handle]);

  return { dialog, sheet, veil, open, close };
}
