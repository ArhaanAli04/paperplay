/**
 * The light around what a method looks at right now, and around what it has found. Nothing else shines.
 * It's made of plain forms and two gradients that the page holds, because filters are slow on phones.
 */
import type { Shape } from "../layout/shapes.ts";
import { type El, el } from "./element.ts";
import { type Theme, THEMES } from "./theme.ts";

/** Light around every bird of a flock would be fog. */
const MOST = 12;
const STRENGTH = 0.9;
const shines = ({ colour }: Shape) => colour === "active" || colour === "result";

export function lightOf(shapes: Shape[], theme: Theme, stroke: number): El[] {
  const bright = shapes.filter(shines);
  if (bright.filter(({ type }) => type !== "line").length > MOST) return [];
  return bright.flatMap((shape) => around(shape, theme.parts[shape.colour], stroke));
}

function around(shape: Shape, ink: string, stroke: number): El[] {
  const seen = STRENGTH * Math.max(0, Math.min(1, (shape.fade ?? 1) * (shape.along ?? 1)));
  if (shape.type === "line") return [3, 6, 10].map((wide) => el("path", { d: `M${shape.x1} ${shape.y1} L${shape.x2} ${shape.y2}`, stroke: ink, "stroke-width": stroke * wide, "stroke-linecap": "round", opacity: seen / wide, fill: "none" }));
  if ("r" in shape) return [el("circle", { cx: shape.x, cy: shape.y, r: shape.r * 6, fill: `url(#light-${shape.colour})`, opacity: seen })];
  return [el("rect", { x: shape.x - 5, y: shape.y - 5, width: shape.width + 10, height: shape.height + 10, rx: 5, fill: ink, opacity: seen / 9 })];
}

/** The page has to hold these once:  <radialGradient id="light-active">  with these stops. */
export const GRADIENTS = (["active", "result"] as const).map((name) => ({ id: `light-${name}`, ink: THEMES.dark.parts[name], stops: [[0, 0.75], [0.3, 0.32], [0.62, 0.09], [1, 0]] as const }));
