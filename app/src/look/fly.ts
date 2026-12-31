/** A picture that you open moves from its place on one page to its places on the next. */
import type { Box } from "../../../player/layout/shapes.ts";

export const placeOf = (element: Element): Box => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

let left: { from: Box; at: number } | undefined;
/** What isn't picked up soon was meant for a page that never came. */
const SOON = 3000;

export const leave = (from: Box) => {
  left = { from, at: performance.now() };
};
export function arrive(): Box | undefined {
  const found = left && performance.now() - left.at < SOON ? left.from : undefined;
  left = undefined;
  return found;
}

export function fly(element: HTMLElement, from: Box, delay = 0): void {
  const to = placeOf(element);
  if (to.width === 0 || to.height === 0) return;
  const scale = Math.min(from.width / to.width, from.height / to.height);
  const [x, y] = [from.x + from.width / 2 - to.x - to.width / 2, from.y + from.height / 2 - to.y - to.height / 2];
  element.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: "none" }], { duration: 900, delay, easing: "cubic-bezier(0.6, 0, 0.1, 1)", fill: "backwards" });
}
