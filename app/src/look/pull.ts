/** Something that a finger pulls down to close it. Let go too early, and it springs back. A finger can catch it on its way. */
import { lessMotion, SOFT } from "./spring.ts";

interface Pull {
  /** What moves. */
  what: HTMLElement;
  /** Where the finger may begin, and what in there has a use of its own. */
  from: HTMLElement[];
  not: string;
  /** Does it have to stay right now, such as a page that scrolls? */
  stays?: () => boolean;
  /** How it looks when it's pulled down so far, in pixels. */
  look: (down: number) => Record<string, string>;
  /** Pulled far enough, or fast enough. */
  closed: () => void;
}

/** Pixels before it's a pull and not a tap, that a slow pull needs, and pixels in a millisecond of a fast one. */
const [BEGINS, FAR, FAST] = [8, 130, 0.5];

/** Gives back what ends it. */
export function pull({ what, from, not, stays, look, closed }: Pull): () => void {
  const end = new AbortController();
  const { signal } = end;
  let finger: { id: number; x: number; y: number; at: number } | undefined;
  let [down, speed, moves] = [0, 0, false];
  let back: Animation | undefined;

  const began = (event: PointerEvent) => {
    // A mouse has the buttons, and marks words when it's pulled
    if (event.pointerType === "mouse" || finger || stays?.()) return;
    if (event.target instanceof Element && event.target.closest(not)) return;
    moves = back?.playState === "running";
    // Caught on its way back, it goes on from where it is
    if (moves) down *= 1 - (back?.effect?.getComputedTiming().progress ?? 1);
    back?.cancel();
    speed = 0;
    finger = { id: event.pointerId, x: event.clientX, y: event.clientY - (moves ? down : 0), at: event.timeStamp };
    if (moves) Object.assign(what.style, look(down));
  };
  const moved = (event: PointerEvent) => {
    if (event.pointerId !== finger?.id) return;
    const far = event.clientY - finger.y;
    if (!moves) {
      if (Math.abs(event.clientX - finger.x) > 1.5 * BEGINS || far < -BEGINS) finger = undefined;
      else if (far > BEGINS) {
        moves = true;
        finger.y += BEGINS;
      }
      return;
    }
    // Upwards it gives way less and less
    const next = far > 0 ? far : -1.6 * Math.sqrt(-far);
    speed = (speed + (next - down) / Math.max(1, event.timeStamp - finger.at)) / 2;
    [down, finger.at] = [next, event.timeStamp];
    Object.assign(what.style, look(down));
  };
  const letGo = (event: PointerEvent) => {
    if (event.pointerId !== finger?.id) return;
    finger = undefined;
    if (!moves) return;
    moves = false;
    if (event.type === "pointerup" && (down > FAR || (speed > FAST && down > 3 * BEGINS))) {
      closed();
      return;
    }
    const now = look(down);
    for (const name of Object.keys(now)) what.style.removeProperty(name.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`));
    back = what.animate([now, look(0)], { duration: lessMotion() ? 0 : 480, easing: SOFT });
  };
  for (const one of from) one.addEventListener("pointerdown", began, { signal });
  window.addEventListener("pointermove", moved, { signal });
  window.addEventListener("pointerup", letGo, { signal });
  window.addEventListener("pointercancel", letGo, { signal });
  return () => end.abort();
}
