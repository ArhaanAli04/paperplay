/** Every form that the dust takes on its way through the app. */
import type { Meaning, Shape } from "../../../player/layout/shapes.ts";
import { chance, type Formation, type Grain, GRAINS, INK, type Ink, smooth } from "./dust.ts";
import type { View } from "./scene.ts";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export const middle = ({ x, y, width, height }: Rect) => ({ x: x + width / 2, y: y + height / 2 });
type Placed = Partial<Grain> & { x: number; y: number };

/** Loose in the dark. With more "stir", it's brighter and pulled towards one point. */
export const loose = (room: Rect, stir: () => { much: number; x: number; y: number } = () => ({ much: 0, x: 0, y: 0 })): Formation => (i, time) => {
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
  pen.font = `${style.fontWeight} ${style.fontSize} "Archivo Variable"`;
  pen.textBaseline = "middle";
  // A canvas can't set every width of the letters, so the word is stretched to the width that it has on the page
  pen.scale(width / Math.max(1, pen.measureText(word).width), 1);
  pen.fillText(word, 0, height / 2 + 1);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  return (x, y) => (data[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] ?? 0) > 120;
}

// ---------------------------------------------------------------- the papers

export const READ = 128;
const KEPT = 5;
/** A paper is one white grain with a few dark ones on it. */
const ROWS = 7;
function sheet(i: number, at: (which: number) => Rect & { lit: number }): Placed {
  if (i < KEPT) {
    const { x, y, width, height, lit } = at(i);
    return { ...middle({ x, y, width, height }), w: width, h: height, round: 0.1, ink: INK.white, a: 0.16 + lit * 0.84, glow: lit * 0.75 };
  }
  const which = (i - KEPT) % KEPT;
  const row = Math.floor((i - KEPT) / KEPT);
  const { x, y, width, height, lit } = at(which);
  const [edge, line] = [width * 0.16, (height * 0.76) / ROWS];
  const long = (width - 2 * edge) * (row === 0 ? 0.7 : row === ROWS - 1 ? 0.5 : 0.86 + chance(i) * 0.14);
  return { x: x + edge + long / 2, y: y + height * 0.14 + line * ((row % ROWS) + 0.5), w: long, h: Math.max(0.8, line * (row === 0 ? 0.42 : 0.2)), round: 0.4, ink: INK.night, a: row < ROWS ? 0.35 + lit * 0.4 : 0 };
}

/** The Finder reads outwards from the middle, wider and wider. The ones worth keeping light up. */
export const reading = (room: Rect, long: number): Formation => (i, time) => {
  if (i >= READ) return { ...loose(room)(i, time), a: i > 320 ? 0 : 0.14, glow: 0 };
  const turn = (i + 0.5) * 2.39996;
  const far = Math.sqrt((i + 0.5) / READ);
  const at = { x: room.x + room.width / 2 + Math.cos(turn) * far * room.width * 0.5, y: room.y + room.height / 2 + Math.sin(turn) * far * room.height * 0.5 + Math.sin(time * 0.8 + i) * 2.5 };
  const since = time - 0.7 - found(i) * (long - 1.6);
  const size = Math.max(8, room.width / 38);
  const kept = i < KEPT;
  const now = since > 0 && since < 0.32;
  return { ...at, w: size * (now ? 1.5 : kept && since > 0 ? 1.7 : 1), h: size * 1.32 * (now ? 1.5 : kept && since > 0 ? 1.7 : 1), round: 0.14, ink: now ? INK.active : since < 0 ? INK.dim : kept ? INK.white : INK.soft, a: since < 0 ? 0.55 : kept ? 1 : 0.8 - far * 0.35, glow: now ? 0.9 : kept && since > 0 ? 0.6 : 0 };
};
/** The first grains are the ones that are kept, so they're spread over the whole search. */
const found = (i: number) => (i < KEPT ? [0.08, 0.3, 0.5, 0.68, 0.86][i] ?? 0 : i / READ);

export const sheets = (places: () => Rect[], lit: (which: number, time: number) => number): Formation => {
  let [last, now]: [number, Rect[]] = [-1, []];
  return (i, time) => {
    if (last !== time) [last, now] = [time, places()];
    return sheet(i, (which) => ({ ...(now[which] ?? { x: 0, y: 0, width: 0, height: 0 }), lit: lit(which, time) }));
  };
};

// ---------------------------------------------------------------- the code

interface Token {
  line: number;
  from: number;
  long: number;
  word: boolean;
}
/** Real code, seen from so far away that only its shape is left. */
export function tokens(code: string): { tokens: Token[]; lines: number } {
  const lines = code.split("\n").filter((line) => line.trim() !== "" && !line.trim().startsWith("//"));
  return { lines: lines.length, tokens: lines.flatMap((line, i) => [...line.matchAll(/[\w.]+|[^\w\s]+/g)].map((part) => ({ line: i, from: part.index, long: part[0].length, word: /^(function|const|let|for|while|if|return|new|break|continue|of)$/.test(part[0]) }))) };
}
export function writing(room: Rect, codes: Token[][], long: number): Formation {
  const each = Math.floor(GRAINS / codes.length);
  const gap = Math.min(44, room.width * 0.1);
  const wide = (room.width - gap * (codes.length - 1)) / codes.length;
  const line = room.height / 26;
  const letter = wide / 48;
  return (i, time) => {
    const column = Math.min(codes.length - 1, Math.floor(i / each));
    const code = codes[column] ?? [];
    const nth = i - column * each;
    const token = code[nth];
    const left = room.x + column * (wide + gap);
    if (!token || token.line >= 26) return { x: left, y: room.y, a: 0 };
    const all = Math.min(each, code.filter((one) => one.line < 26).length);
    const done = ((time - 0.7) / (long - 1.4)) * (1 - column * 0.05) * all - nth;
    const [from, to] = [left + token.from * letter, left + Math.min(48, token.from + token.long) * letter];
    const now = done > 0 && done < 9;
    return { x: (from + to) / 2, y: room.y + (token.line + 0.5) * line, w: done > 0 ? Math.max(1.6, to - from - letter * 0.5) : 1.6, h: Math.max(2.4, line * 0.36), round: 0.7, ink: now ? INK.active : token.word ? INK.white : INK.soft, a: done > 0 ? 1 : 0, glow: done > 0 && done < 1.6 ? 1 : 0 };
  };
}

// ---------------------------------------------------------------- the tests

export const TESTS = 360;
const WRONG = 211;
/** Goes on, stops at the one that fails, and goes on once it's fixed. */
export const tested = (time: number, long: number) => {
  const t = Math.max(0, (time - 0.8) / (long - 1.5));
  return Math.floor(TESTS * (t < 0.42 ? t * 1.3 : t < 0.62 ? 0.546 : Math.min(1, 0.546 + (t - 0.62) * 1.6)));
};
export const failing = (time: number, long: number) => tested(time, long) === Math.floor(TESTS * 0.546);
export function testing(room: Rect, long: number): Formation {
  const columns = Math.round(Math.sqrt((TESTS * room.width) / room.height));
  const rows = Math.ceil(TESTS / columns);
  const step = Math.min(room.width / columns, room.height / rows);
  const [left, top] = [room.x + (room.width - step * columns) / 2, room.y + (room.height - step * rows) / 2];
  const order = Array.from({ length: TESTS }, (_, i) => i).toSorted((a, b) => chance(a + 31) - chance(b + 31));
  const nth = new Map(order.map((i, n) => [i, n]));
  return (i, time) => {
    if (i >= TESTS) return { x: left + chance(i) * step * columns, y: top + chance(i + 3) * step * rows, a: 0 };
    const at = { x: left + ((i % columns) + 0.5) * step, y: top + (Math.floor(i / columns) + 0.5) * step };
    const [done, stuck] = [tested(time, long), failing(time, long)];
    const since = done - (nth.get(i) ?? 0);
    const wrong = i === WRONG && stuck;
    const size = step * (wrong ? 0.9 + Math.sin(time * 9) * 0.12 : since > 0 ? 0.5 : 0.24);
    return { ...at, w: size, h: size, ink: wrong ? INK.active : since > 0 ? INK.result : INK.dim, a: wrong ? 1 : since > 0 ? (stuck ? 0.45 : 0.95) : 0.8, glow: wrong ? 1 : since > 0 && since < 12 && !stuck ? 0.8 : 0 };
  };
}

// ---------------------------------------------------------------- the picture

const MEANS: Record<Meaning, Ink> = { waiting: [95, 105, 102], active: INK.active, seen: INK.seen, result: INK.result, rejected: [95, 105, 102] };

/** Where a picture's own places are on the page, if it's as large as possible in a rectangle. */
export function fit([left, top, width, height]: View, room: Rect) {
  const scale = Math.min(room.width / width, room.height / height);
  const [x, y] = [room.x + (room.width - width * scale) / 2 - left * scale, room.y + (room.height - height * scale) / 2 - top * scale];
  return { x, y, scale };
}

/** Every part of a picture. A line is a string of small grains. */
export function parts(shapes: Shape[], box: View, room: (time: number) => Rect, { ink, hidden = 0 }: { ink?: (shape: Shape, time: number) => Meaning; hidden?: number } = {}): Formation {
  const lines = shapes.filter((shape) => shape.type === "line");
  const solid = shapes.filter((shape) => shape.type !== "line");
  const length = lines.reduce((sum, { x1, y1, x2, y2 }) => sum + Math.hypot(x2 - x1, y2 - y1), 0);
  const left = Math.max(0, GRAINS - solid.length);
  const beads = lines.flatMap((line) => {
    const many = Math.max(2, Math.floor((left * Math.hypot(line.x2 - line.x1, line.y2 - line.y1)) / Math.max(1, length)));
    return Array.from({ length: many }, (_, i) => ({ line, at: (i + 0.5) / many }));
  });
  return (i, time) => {
    const { x, y, scale } = fit(box, room(time));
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
      const at = other ? ("r" in other ? put(other.x, other.y) : put(other.x + other.width / 2, other.y + other.height / 2)) : middle(room(time));
      return { ...at, w: 2, h: 2, a: 0 };
    }
    const { line, at } = bead;
    const means = ink?.(line, time) ?? line.colour;
    const size = (means === "result" ? 5 : 1.9) * Math.max(0.8, Math.min(1.6, scale));
    return { ...put(line.x1 + (line.x2 - line.x1) * at, line.y1 + (line.y2 - line.y1) * at), w: size, h: size, ink: MEANS[means], a: 1 - hidden, glow: 0 };
  };
}

// ---------------------------------------------------------------- when there is nothing to draw

/** It falls, and lies on the ground. */
export const fallen = (room: Rect): Formation => {
  const ground = room.y + room.height;
  return (i, time) => {
    const wide = i % 4 === 0 ? chance(i) : (chance(i) + chance(i + 40)) / 2;
    const x = room.x + wide * room.width;
    const high = Math.exp(-(((wide - 0.46) * 4.6) ** 2)) * Math.min(66, room.height * 0.13) * (0.8 + 0.2 * Math.sin(wide * 31));
    const lands = ground - chance(i + 200) * high;
    const t = Math.max(0, time - chance(i + 60) * 0.9);
    const from = room.y + chance(i + 500) * room.height * 0.5;
    const falls = from + 420 * t * t;
    const hop = falls > lands ? Math.abs(Math.sin((t - Math.sqrt(Math.max(0, lands - from) / 420)) * 9)) * 16 * Math.exp(-(t - Math.sqrt(Math.max(0, lands - from) / 420)) * 6) : 0;
    const size = 2 + chance(i + 5) * 3.4;
    return { x, y: Math.min(falls, lands) - hop, w: size, h: size, ink: i % 11 === 0 ? INK.seen : INK.soft, a: 0.35 + chance(i + 8) * 0.55 };
  };
};
export { smooth };
