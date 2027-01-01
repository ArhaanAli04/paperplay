/**
 * A card opens into its visual, and a visual shrinks into its card again. The page that somebody leaves stays as a copy,
 * behind the new one or in front of it, because React has taken the page itself away by then.
 */
import type { Box } from "../../../player/layout/shapes.ts";
import { CALM, lessMotion, SOFT } from "./spring.ts";

export const placeOf = (element: Element): Box => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

/** Corners of a card, as in pages.css. */
const ROUND = 32;
/** The whole page, with the ground at its sides if it's narrower than the window. */
const whole = ({ x }: Box) => `inset(0px ${-x}px 0px ${-x}px round 0px)`;
/** Milliseconds. What isn't picked up by then was meant for a page that never came. */
const SOON = 3000;

let left: { card: Box; picture: Box; at: number } | undefined;
let lifted: { twin: HTMLElement; from: Keyframe } | undefined;

/** Where a card is within a page, as something that cuts away everything else. */
const only = (card: Box, page: Box) => `inset(${card.y - page.y}px ${page.x + page.width - card.x - card.width}px ${page.y + page.height - card.y - card.height}px ${card.x - page.x}px round ${ROUND}px)`;

function layer(name: "under" | "over"): HTMLElement {
  const old = document.querySelector<HTMLElement>(`.layer.${name}`);
  if (old) return old;
  const made = document.createElement("div");
  made.className = `layer ${name}`;
  made.inert = true;
  made.setAttribute("aria-hidden", "true");
  document.body.append(made);
  return made;
}

/** The page as it is right now, in a layer of its own that nobody can press. */
function copy(page: HTMLElement, name: "under" | "over"): HTMLElement {
  // A page that's being pulled is measured without the pull, which the copy has too
  const { transform } = page.style;
  page.style.transform = "";
  const { x, y, width, height } = page.getBoundingClientRect();
  page.style.transform = transform;
  const twin = page.cloneNode(true);
  if (!(twin instanceof HTMLElement)) throw new Error("A page is an element.");
  // A copy of a canvas is empty
  const drawn = page.querySelectorAll("canvas");
  for (const [i, canvas] of twin.querySelectorAll("canvas").entries()) {
    const from = drawn[i];
    if (from && from.width > 0 && from.height > 0) canvas.getContext("2d")?.drawImage(from, 0, 0);
  }
  Object.assign(twin.style, { position: "absolute", left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, minHeight: "0", margin: "0" });
  layer(name).replaceChildren(twin);
  return twin;
}

/** Right before a card opens. */
export function leave(page: HTMLElement, card: Element, picture: Element): void {
  if (lessMotion()) return;
  left = { card: placeOf(card), picture: placeOf(picture), at: performance.now() };
  // It stays there, because it can be seen again behind a visual that is pulled down
  copy(page, "under").animate([{ transform: "none", opacity: 1 }, { transform: "scale(0.94)", opacity: 0.4 }], { duration: 460, easing: CALM, fill: "forwards" });
}

/** The visual grows out of its card, and its pictures out of the one on the card. Yes, if there was a card. */
export function arrive(page: HTMLElement, pictures: HTMLElement[]): boolean {
  const from = left && performance.now() - left.at < SOON ? left : undefined;
  left = undefined;
  if (!from) return false;
  page.animate([{ clipPath: only(from.card, placeOf(page)), backgroundColor: "#171a1c" }, { clipPath: whole(placeOf(page)), backgroundColor: "#0b0d0e" }], { duration: 720, easing: CALM });
  for (const picture of pictures) {
    const to = placeOf(picture);
    if (to.width === 0 || to.height === 0) continue;
    const scale = Math.min(from.picture.width / to.width, from.picture.height / to.height);
    const [x, y] = [from.picture.x + from.picture.width / 2 - to.x - to.width / 2, from.picture.y + from.picture.height / 2 - to.y - to.height / 2];
    picture.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: "none" }], { duration: 760, easing: CALM });
  }
  return true;
}

/** Right before a visual closes. */
export function lift(page: HTMLElement): void {
  if (lessMotion()) return;
  const { transform, clipPath } = page.style;
  const twin = copy(page, "over");
  const mine = { twin, from: { transform: transform || "none", clipPath: clipPath || whole(placeOf(page)) } };
  lifted = mine;
  // The start page may need the internet first
  setTimeout(() => {
    if (lifted === mine) land(undefined);
  }, SOON / 4);
}

/** The start page is there: the visual shrinks into its card, or fades if the card can't be seen. */
export function land(card: Element | undefined): void {
  layer("under").replaceChildren();
  if (!lifted) return;
  const { twin, from } = lifted;
  lifted = undefined;
  const place = card && placeOf(card);
  const seen = place && place.y < innerHeight && place.y + place.height > 0;
  twin.style.transform = "";
  const to = seen ? { transform: "none", clipPath: only(place, placeOf(twin)) } : { transform: "translateY(30px) scale(0.96)", clipPath: from.clipPath };
  const falls = twin.animate([{ ...from, opacity: 1 }, { opacity: 1, offset: 0.35 }, { ...to, opacity: 0 }], { duration: 560, easing: SOFT, fill: "forwards" });
  falls.addEventListener("finish", () => twin.remove());
}
