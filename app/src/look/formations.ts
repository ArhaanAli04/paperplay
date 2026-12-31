/** The dust in the form of a picture: that's how one visual becomes the next. The forms of later screens are in tests/gallery/night. */
import type { Box, Meaning, Shape } from "../../../player/layout/shapes.ts";
import { type Formation, GRAINS, INK, type Ink } from "./dust.ts";

const middle = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 });

const MEANS: Record<Meaning, Ink> = { waiting: [95, 105, 102], active: INK.active, seen: INK.seen, result: INK.result, rejected: [95, 105, 102] };

/** Where a picture's own places are on the page, if it's as large as possible in a rectangle. */
export function fit({ x: left, y: top, width, height }: Box, room: Box) {
  const scale = Math.min(room.width / width, room.height / height);
  const [x, y] = [room.x + (room.width - width * scale) / 2 - left * scale, room.y + (room.height - height * scale) / 2 - top * scale];
  return { x, y, scale };
}

/** Every part of a picture. A line is a string of small grains. */
export function parts(shapes: Shape[], box: Box, room: (time: number) => Box, { ink, hidden = 0 }: { ink?: (shape: Shape, time: number) => Meaning; hidden?: number } = {}): Formation {
  const lines = shapes.filter((shape) => shape.type === "line");
  const solid = shapes.filter((shape) => shape.type !== "line");
  const length = lines.reduce((sum, { x1, y1, x2, y2 }) => sum + Math.hypot(x2 - x1, y2 - y1), 0);
  const left = Math.max(0, GRAINS - solid.length);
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
