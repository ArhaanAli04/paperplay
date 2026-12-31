/** The way from a card into the visual and back, as in the App Store: the card itself grows, and shrinks again. */
import type { Box } from "../../../player/layout/shapes.ts";
import { CALM, less, SOFT } from "./spring.ts";

const place = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}.`);
  return found;
};
const inside = (box: Box, whole: DOMRect, round: number) => `inset(${box.y - whole.y}px ${whole.right - box.x - box.width}px ${whole.bottom - box.y - box.height}px ${box.x - whole.x}px round ${round}px)`;
const ROUND = 32;

function copy(main: HTMLElement, into: string): HTMLElement {
  const layer = place(into);
  const twin = main.cloneNode(true);
  if (!(twin instanceof HTMLElement)) throw new Error("A page is an element.");
  twin.inert = true;
  twin.setAttribute("aria-hidden", "true");
  const { x, y, width, height } = main.getBoundingClientRect();
  if (main.style.transform === "") Object.assign(twin.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
  else Object.assign(twin.style, { left: "0", top: `${main.offsetParent?.getBoundingClientRect().y ?? 0}px`, width: `${main.offsetWidth}px`, height: `${main.offsetHeight}px` });
  Object.assign(twin.style, { position: "fixed", animation: "none" });
  layer.replaceChildren(twin);
  return twin;
}

/** The start page steps back behind the card that opens. */
export function stepBack(main: HTMLElement): void {
  if (less()) return;
  const feed = main.querySelector(".feed");
  const twin = copy(main, "under");
  const same = twin.querySelector(".feed");
  if (feed && same) same.scrollTop = feed.scrollTop;
  // It stays there, because it shows again around a visual that is pulled down
  twin.animate([{ transform: "none", opacity: 1 }, { transform: "scale(0.94)", opacity: 0.4 }], { duration: 460, easing: CALM, fill: "forwards" });
}
export function grow(main: HTMLElement, from: Box): void {
  if (less()) return;
  const whole = main.getBoundingClientRect();
  main.animate([{ clipPath: inside(from, whole, ROUND), backgroundColor: "#171a1c" }, { clipPath: "inset(0px 0px 0px 0px round 0px)", backgroundColor: "#0b0d0e" }], { duration: 720, easing: CALM });
}
export const nobody = () => place("under").replaceChildren();
/** Leaves a copy of the visual over the page, which then shrinks into its card. */
export function lift(main: HTMLElement): (to: Box | undefined) => void {
  if (less()) return () => undefined;
  const twin = copy(main, "over");
  const from = { transform: main.style.transform || "none", clipPath: main.style.clipPath || "inset(0px 0px 0px 0px round 0px)" };
  return (to) => {
    const layer = place("app").getBoundingClientRect();
    const last = to ? { transform: "none", clipPath: inside(to, layer, ROUND) } : { transform: "translateY(30px) scale(0.96)", clipPath: from.clipPath };
    twin.style.transform = "none";
    twin.animate([{ ...from, opacity: 1 }, { opacity: 1, offset: 0.35 }, { ...last, opacity: 0 }], { duration: 560, easing: SOFT, fill: "forwards" }).addEventListener("finish", () => twin.remove());
  };
}
