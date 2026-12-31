/** Movement as Apple's own apps have it: a spring that slows down by itself, and that a finger can catch at any time. */

/** The way of a spring as a CSS easing. "bounce" is 0 for none, and 0.3 for a lively one. */
export function spring(bounce: number): string {
  const damping = 1 - bounce;
  const w = 9;
  const at = (t: number) => {
    if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
    const d = w * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w * t) * (Math.cos(d * t) + ((damping * w) / d) * Math.sin(d * t));
  };
  return `linear(${Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : Number(at(i / 40).toFixed(4)))).join(", ")})`;
}
export const CALM = spring(0);
export const SOFT = spring(0.16);
export const LIVELY = spring(0.36);

export const less = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Pull {
  /** What the finger moves. */
  what: HTMLElement;
  /** Where the finger may begin. */
  from: HTMLElement;
  /** How it looks when it was pulled down so far. */
  look: (down: number) => Keyframe;
  /** Pulled far or fast enough. Gets how far it is, so that the rest goes on from there. */
  gone: (down: number) => void;
  /** Something in there that is dragged itself. */
  not?: string;
}
/** Pull something down to close it. Let go too early, and it springs back. */
export function pull({ what, from, look, gone, not }: Pull): void {
  let [start, down, speed, last, side] = [0, 0, 0, 0, 0];
  let held: number | undefined;
  let moves = false;
  let back: Animation | undefined;
  const put = () => Object.assign(what.style, look(down));
  from.addEventListener("pointerdown", (event) => {
    if (not !== undefined && event.target instanceof Element && event.target.closest(not)) return;
    [held, start, side, speed, last, moves] = [event.pointerId, event.clientY, event.clientX, 0, event.timeStamp, back?.playState === "running"];
    if (moves) {
      start -= down;
      back?.cancel();
    }
  });
  addEventListener("pointermove", (event) => {
    if (event.pointerId !== held) return;
    const to = event.clientY - start;
    if (!moves) {
      if (Math.abs(event.clientX - side) > 12) held = undefined;
      if (to < 8 || held === undefined) return;
      moves = true;
      start += 8;
      return;
    }
    const next = to > 0 ? to : -Math.sqrt(-to) * 1.6;
    speed = speed * 0.5 + (0.5 * (next - down)) / Math.max(1, event.timeStamp - last);
    [down, last] = [next, event.timeStamp];
    put();
  });
  const free = (event: PointerEvent) => {
    if (event.pointerId !== held) return;
    held = undefined;
    if (!moves) return;
    if (event.type === "pointerup" && (down > 130 || (speed > 0.5 && down > 24))) {
      gone(down);
      return;
    }
    const now = look(down);
    down = 0;
    put();
    back = what.animate([now, look(0)], { duration: less() ? 0 : 480, easing: SOFT });
  };
  addEventListener("pointerup", free);
  addEventListener("pointercancel", free);
}

/** A button of glass gives way under the finger: it grows a little, and light comes from where it's touched. */
export function touchable(root: HTMLElement): void {
  root.addEventListener("pointerdown", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>(".glass button, button.glass, .card") : null;
    if (!button) return;
    const { x, y } = button.getBoundingClientRect();
    button.style.setProperty("--tx", `${event.clientX - x}px`);
    button.style.setProperty("--ty", `${event.clientY - y}px`);
    button.classList.add("down");
    const up = () => {
      button.classList.remove("down");
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });
}
