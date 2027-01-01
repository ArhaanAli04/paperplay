/** The dust in the form of a picture, and of the code behind it: that's how one becomes the other. The login uses the last two. The forms of later screens are in tests/gallery/night. */
import type { Box, Meaning, Shape } from "../../../player/layout/shapes.ts";
import { chance, type Formation, GRAINS, INK, type Ink } from "./dust.ts";

const middle = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 });

const MEANS: Record<Meaning, Ink> = { waiting: [95, 105, 102], active: INK.active, seen: INK.seen, result: INK.result, rejected: [95, 105, 102] };

/** Where a picture's own places are on the page, if it's as large as possible in a rectangle. */
export function fit({ x: left, y: top, width, height }: Box, room: Box) {
  const scale = Math.min(room.width / width, room.height / height);
  const [x, y] = [room.x + (room.width - width * scale) / 2 - left * scale, room.y + (room.height - height * scale) / 2 - top * scale];
  return { x, y, scale };
}

/** Every part of a picture. A line is a string of small grains. */
export function parts(shapes: Shape[], box: Box, room: (time: number) => Box, { ink, hidden = 0, grains = GRAINS }: { ink?: (shape: Shape, time: number) => Meaning; hidden?: number; grains?: number } = {}): Formation {
  const lines = shapes.filter((shape) => shape.type === "line");
  const solid = shapes.filter((shape) => shape.type !== "line");
  const length = lines.reduce((sum, { x1, y1, x2, y2 }) => sum + Math.hypot(x2 - x1, y2 - y1), 0);
  const left = Math.max(0, grains - solid.length);
  const beads = lines.flatMap((line) => {
    const many = Math.max(2, Math.floor((left * Math.hypot(line.x2 - line.x1, line.y2 - line.y1)) / Math.max(1, length)));
    return Array.from({ length: many }, (_, i) => ({ line, at: (i + 0.5) / many }));
  });
  // Where it is on the page is asked once for every picture, not once for every grain
  let [asked, at] = [NaN, { x: 0, y: 0, scale: 1 }];
  return (i, time) => {
    if (asked !== time) [asked, at] = [time, fit(box, room(time))];
    const { x, y, scale } = at;
    const put = (px: number, py: number) => ({ x: x + px * scale, y: y + py * scale });
    const shape = solid[i];
    if (shape) {
      const means = ink?.(shape, time) ?? shape.colour;
      const lit = { ink: MEANS[means], a: 1 - hidden, glow: means === "active" || means === "result" ? 0.8 : 0, ring: means === "waiting" };
      if ("r" in shape) return { ...put(shape.x, shape.y), w: shape.r * 2 * scale, h: shape.r * 2 * scale, ...lit, ring: lit.ring && shape.type === "dot" };
      return { ...put(shape.x + shape.width / 2, shape.y + shape.height / 2), w: shape.width * scale, h: shape.height * scale, round: 0.15, ...lit, glow: 0 };
    }
    const bead = beads[i - solid.length];
    if (!bead) {
      const other = solid[i % Math.max(1, solid.length)];
      const near = other ? ("r" in other ? put(other.x, other.y) : put(other.x + other.width / 2, other.y + other.height / 2)) : middle(room(time));
      return { ...near, w: 2, h: 2, a: 0 };
    }
    const { line, at: along } = bead;
    const means = ink?.(line, time) ?? line.colour;
    const size = (means === "result" ? 5 : 1.9) * Math.max(0.8, Math.min(1.6, scale));
    return { ...put(line.x1 + (line.x2 - line.x1) * along, line.y1 + (line.y2 - line.y1) * along), w: size, h: size, ink: MEANS[means], a: 1 - hidden, glow: 0 };
  };
}

/** Several forms side by side, each made of its share of the grains. */
export const among = (forms: Formation[]): Formation => (i, time) => forms[i % forms.length]?.(Math.floor(i / forms.length), time) ?? { x: 0, y: 0, a: 0 };

const WORDS = /^(function|const|let|for|while|if|else|return|new|break|continue|of)$/;
/** Longer lines are cut, and more of them than fit aren't shown. */
const [WIDEST, MOST] = [48, 26];

/** Real code, seen from so far away that only its shape is left. A light runs down the lines until it's "done". */
export function code(text: string, room: Box, done: boolean): Formation {
  const all = text.split("\n").filter((line) => line.trim() !== "" && !line.trim().startsWith("//"));
  const lines = all.slice(0, Math.min(MOST, Math.max(8, Math.floor(room.height / 10))));
  const words = lines.flatMap((line, at) => [...line.matchAll(/[\w.]+|[^\w\s]+/g)].flatMap((found) => (found.index < WIDEST ? [{ at, from: found.index, to: Math.min(WIDEST, found.index + found[0].length), known: WORDS.test(found[0]) }] : [])));
  // With some air above and below, so that the code of two approaches never looks like one
  const high = Math.min(17, (room.height * 0.86) / lines.length);
  const letter = Math.min(room.width / WIDEST, high * 0.55);
  const left = room.x + (room.width - letter * Math.max(...words.map(({ to }) => to))) / 2;
  const top = room.y + (room.height - high * lines.length) / 2;
  return (i, time) => {
    const word = words[i];
    if (!word) return { ...middle(room), a: 0 };
    const since = ((time * 0.9) % 1) * (lines.length + 3) - word.at;
    const lit = !done && since > 0 && since < 2.2;
    const [from, to] = [left + word.from * letter, left + word.to * letter];
    const ink = lit ? INK.active : done ? INK.result : word.known ? INK.white : INK.soft;
    return { x: (from + to) / 2, y: top + (word.at + 0.5) * high, w: Math.max(1.6, to - from - letter * 0.5), h: Math.max(1.8, high * 0.36), round: 0.7, ink, a: 1, glow: lit && since < 1.2 ? 0.7 : 0 };
  };
}

/** Loose in the dark. With more "stir", it's brighter and pulled towards one point. */
export const loose = (room: Box, stir: () => { much: number; x: number; y: number } = () => ({ much: 0, x: 0, y: 0 })): Formation => (i, time) => {
  const { much, x, y } = stir();
  const [far, slow] = [chance(i + 77), 0.08 + chance(i + 5) * 0.2];
  const at = { x: room.x + chance(i) * room.width + Math.sin(time * slow + i) * 14, y: room.y + chance(i + 500) * room.height + Math.cos(time * slow * 1.3 + i) * 14 };
  const pull = much * 0.22 * far;
  const size = 1.4 + far * far * 3;
  return { x: at.x + (x - at.x) * pull, y: at.y + (y - at.y) * pull, w: size, h: size, ink: i % 9 === 0 ? INK.active : INK.soft, a: i > 300 ? 0 : 0.16 + far * 0.4 + much * 0.35, glow: i % 27 === 0 ? 0.35 + much * 0.4 : 0 };
};

/** The words of an element, made of dust. */
export function letters(element: Element, ink: Ink = INK.white, glow = 0): Formation {
  const words: { word: string; at: DOMRect }[] = [];
  const range = document.createRange();
  const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const style = getComputedStyle(element);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    for (const found of (node.textContent ?? "").matchAll(/[^\s\u200b]+/g)) {
      range.setStart(node, found.index);
      range.setEnd(node, found.index + found[0].length);
      words.push({ word: found[0], at: range.getBoundingClientRect() });
    }
  }
  const inks = words.map(({ word, at }) => ({ at, full: inked(word, at, style) }));
  // As close together as there are grains for
  let gap = 2.5;
  let places: { x: number; y: number }[] = [];
  do {
    gap += 0.5;
    places = [];
    for (const { at, full } of inks) for (let y = gap / 2; y < at.height; y += gap) for (let x = gap / 2; x < at.width; x += gap) if (full(x, y)) places.push({ x: at.x + x, y: at.y + y });
  } while (places.length > GRAINS);
  const mixed = places.map((place, i) => ({ place, by: chance(i + 1) })).toSorted((a, b) => a.by - b.by);
  return (i) => {
    const place = mixed[i % Math.max(1, mixed.length)]?.place ?? { x: 0, y: 0 };
    return { ...place, w: gap * 0.62, h: gap * 0.62, ink, a: i < mixed.length ? 1 : 0, glow: i % 14 === 0 ? glow : 0 };
  };
}
/** Tells whether a word has ink at a place. */
function inked(word: string, { width, height }: DOMRect, style: CSSStyleDeclaration): (x: number, y: number) => boolean {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen || width < 1) return () => false;
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  pen.textBaseline = "middle";
  // A canvas can't set every width of the letters, so the word is stretched to the width that it has on the page
  pen.scale(width / Math.max(1, pen.measureText(word).width), 1);
  pen.fillText(word, 0, height / 2 + 1);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  return (x, y) => (data[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] ?? 0) > 120;
}
