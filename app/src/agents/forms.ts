/** The forms that the dust takes while the agents work. What is counted in them is what the server has counted. */
import type { Box } from "../../../player/layout/shapes.ts";
import { chance, type Dust, type Formation, GRAINS, INK, smooth } from "../look/dust.ts";
import { among, code, loose } from "../look/formations.ts";
import type { Run } from "./server.ts";

const inside = ({ x, y, width, height }: Box, by: number): Box => ({ x: x + by, y: y + by, width: width - 2 * by, height: height - 2 * by });

/** A paper is one white grain with lines of dark ones on it. */
const ROWS = 7;
/** More than this many get too small to be papers. */
const MOST = 12;

/** Papers side by side, in rows that fit the room. */
export function laid(many: number, room: Box): Box[] {
  const count = Math.min(MOST, many);
  const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt((count * room.width) / (room.height * 0.6)))));
  const rows = Math.ceil(count / columns);
  const [gap, below] = [Math.min(46, room.width * 0.08), 40];
  const width = Math.min((room.width - gap * (columns - 1)) / columns, (room.height / rows - below) * 0.76, 230);
  const height = width / 0.76;
  const top = room.y + (room.height - rows * (height + below) + below) / 2;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    return { x: room.x + room.width / 2 + ((i % columns) - (inRow - 1) / 2) * (width + gap) - width / 2, y: top + row * (height + below), width, height };
  });
}
/** "lit" says how bright a paper is, from 0 to 1. */
function papers(places: Box[], lit: (which: number, time: number) => number): Formation {
  const many = places.length;
  return (i, time) => {
    const which = i < many ? i : (i - many) % many;
    const place = places[which];
    if (!place) return { x: 0, y: 0, a: 0 };
    const { x, y, width, height } = place;
    const light = lit(which, time);
    if (i < many) return { x: x + width / 2, y: y + height / 2, w: width, h: height, round: 0.1, ink: INK.white, a: 0.14 + light * 0.82, glow: light * 0.22 };
    const row = Math.floor((i - many) / many);
    const [edge, line] = [width * 0.16, (height * 0.76) / ROWS];
    const long = (width - 2 * edge) * (row === 0 ? 0.7 : row === ROWS - 1 ? 0.5 : 0.86 + chance(i) * 0.14);
    return { x: x + edge + long / 2, y: y + height * 0.14 + line * (row + 0.5), w: long, h: Math.max(0.8, line * (row === 0 ? 0.42 : 0.2)), round: 0.4, ink: INK.night, a: row < ROWS ? 0.3 + light * 0.45 : 0 };
  };
}

/** One dot for each thing that was checked. They light up one after the other. */
export function dots(many: number, room: Box): Formation {
  const count = Math.min(GRAINS, Math.max(1, many));
  const columns = Math.max(1, Math.round(Math.sqrt((count * room.width) / room.height)));
  const rows = Math.ceil(count / columns);
  const step = Math.min(room.width / columns, room.height / rows, 84);
  const [left, top] = [room.x + (room.width - step * columns) / 2, room.y + (room.height - step * rows) / 2];
  return (i, time) => {
    const at = { x: left + ((i % columns) + 0.5) * step, y: top + (Math.floor(i / columns) + 0.5) * step };
    if (i >= count) return { x: left + chance(i) * step * columns, y: top + chance(i + 3) * step * rows, a: 0 };
    const since = time - 0.9 - (i / count) * 2;
    const now = since > 0 && since < 0.3;
    const size = step * (since > 0 ? 0.42 : 0.16) * (now ? 1.25 : 1);
    return { ...at, w: size, h: size, ink: now ? INK.active : since > 0 ? INK.result : INK.dim, a: 1, glow: now ? 1 : since > 0 ? 0.35 : 0 };
  };
}

/** One ring for each part of the drawing. They find their place from the middle outwards. */
function placing(many: number, room: Box): Formation {
  const count = Math.min(GRAINS, Math.max(1, many));
  const far = Math.min(room.width, room.height) / 2;
  const size = Math.min(26, (far * 1.1) / Math.sqrt(count));
  return (i, time) => {
    if (i >= count) return { ...loose(room)(i, time), a: 0.14, glow: 0 };
    const turn = (i + 0.5) * 2.39996 + time * 0.06;
    const out = Math.sqrt((i + 0.5) / count) * far * 0.92;
    const now = Math.floor((time * 5) % (count * 1.4)) === i;
    return { x: room.x + room.width / 2 + Math.cos(turn) * out, y: room.y + room.height / 2 + Math.sin(turn) * out, w: size, h: size, ink: now ? INK.active : INK.soft, a: 1, glow: now ? 1 : 0, ring: !now };
  };
}

/** The screen that the Reviewer looks at: first a phone, then a laptop, and again. */
function screenAt(time: number, room: Box): Box & { laptop: number } {
  const turn = time % 7;
  const laptop = smooth((turn - 2.4) / 0.9) - smooth((turn - 6.1) / 0.9);
  const high = Math.min(room.height - 24, 470);
  const phone = { width: high * 0.48, height: high };
  const wide = Math.min(room.width - 20, high * 1.5);
  const [width, height] = [phone.width + (wide - phone.width) * laptop, phone.height + (Math.min(high, wide / 1.55) - phone.height) * laptop];
  return { x: room.x + (room.width - width) / 2, y: room.y + (room.height - height) / 2, width, height, laptop };
}

/** The dust for what happens now. The second one is drawn over it. */
export function formOf(run: Run | undefined, room: Box): { form: Formation; over?: NonNullable<Dust["over"]> } {
  const many = run?.number ?? 0;
  if (run && many > 0 && run.stage === "finding") return { form: papers(laid(many, inside(room, 8)), (which, time) => smooth((time - 0.5 - which * 0.5) / 0.6)) };
  const names = run?.approaches.map(({ name }) => name) ?? [];
  if (run && many > 0 && (run.stage === "deciding" || run.stage === "waiting_for_you")) {
    const places = laid(many, inside(room, 8));
    return {
      form: papers(places, () => 1),
      over: (pen, time) => {
        pen.textAlign = "center";
        pen.font = `600 ${room.width > 500 ? 19 : 16}px ${getComputedStyle(document.body).fontFamily}`;
        pen.fillStyle = `rgb(${INK.white.join(" ")})`;
        pen.globalAlpha = smooth((time - 0.6) / 0.5);
        for (const [i, { x, y, width, height }] of places.entries()) pen.fillText(names[i] ?? "", x + width / 2, y + height + 28);
        pen.globalAlpha = 1;
      },
    };
  }
  const written = run?.approaches.filter((approach) => approach.code) ?? [];
  if (run?.stage === "building" && written.length > 0) {
    const all = inside(room, 6);
    const [gap, each] = [34, (all.width - 34 * (written.length - 1)) / written.length];
    return { form: among(written.map((approach, i) => code(approach.code, { ...all, x: all.x + i * (each + gap), width: each }, false))) };
  }
  if (run && many > 0 && run.stage === "checking") return { form: dots(many, inside(room, 20)) };
  if (run && many > 0 && run.stage === "drawing") return { form: placing(many, room) };
  if (run?.stage === "reviewing") {
    const seed = placing(32, { x: 0, y: 0, width: 1, height: 1 });
    return {
      form: (i, time) => {
        const { x, y, width, height } = screenAt(time, room);
        const grain = seed(i, time);
        if (i >= 32) return { ...grain, x: x + chance(i) * width, y: y + chance(i + 9) * height, a: 0 };
        // The same parts fit into both
        return { ...grain, x: x + width / 2 + (grain.x - 0.5) * width * 0.8, y: y + height / 2 + (grain.y - 0.5) * height * 0.8, w: 11, h: 11, ink: INK.result, glow: 0.3, ring: false };
      },
      over: (pen, time) => {
        const { x, y, width, height, laptop } = screenAt(time, room);
        pen.globalAlpha = smooth(time / 0.6);
        pen.strokeStyle = `rgb(${INK.white.join(" ")})`;
        pen.lineWidth = 2;
        pen.beginPath();
        pen.roundRect(x, y, width, height, 30 - 16 * laptop);
        if (laptop > 0.02) {
          pen.moveTo(x + width / 2 - (width / 2 + 10) * laptop, y + height + 9);
          pen.lineTo(x + width / 2 + (width / 2 + 10) * laptop, y + height + 9);
        }
        pen.stroke();
        pen.globalAlpha = 1;
      },
    };
  }
  return { form: loose(room) };
}
