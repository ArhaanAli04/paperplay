/** The colours of Night for the pictures of the player. */
import { type Figure, figure, paint, type View, type Visual, VISUALS } from "./scene.ts";
import { route } from "./town.ts";
import type { SizeName } from "../../../player/layout/sizes.ts";

const theme = paint("dark", "#0b0d0e", { ink: "#f3f5f1", soft: "#98a19d", parts: { waiting: "#69746f", active: "#ff8f52", seen: "#c79a45", result: "#9db8ff", rejected: "#69746f" } });

export const drawn = (visual: Visual, which: number, { margin = 22, size = "phone", box, among = false }: { margin?: number; size?: SizeName; box?: View; among?: boolean } = {}): Figure =>
  figure(visual, which, size, { theme, light: 0.9, margin, among, ...(box ? { box } : {}) });

export interface Saved {
  id: string;
  title: string;
  visual: Visual;
  /** The approach that its small picture shows. */
  which: number;
}
export const SAVED: Saved[] = [
  { id: "route", title: "Shortest route", visual: route(["dijkstra", "a-star"]), which: 1 },
  { id: "birds", title: "Birds in a flock", visual: VISUALS.birds, which: 1 },
  { id: "leader", title: "Choosing a leader", visual: VISUALS.leader, which: 1 },
  { id: "word", title: "The next word", visual: VISUALS.word, which: 0 },
  { id: "sorting", title: "Sorting", visual: VISUALS.sorting, which: 1 },
  { id: "memory", title: "Making room", visual: VISUALS.memory, which: 2 },
  { id: "words", title: "Two words apart", visual: VISUALS.words, which: 0 },
  { id: "search", title: "Binary search", visual: VISUALS.search, which: 0 },
];
export const savedAt = (id: string): Saved => {
  const found = SAVED.find((one) => one.id === id) ?? SAVED[0];
  if (!found) throw new Error("There is no saved visual.");
  return found;
};
/** The light of a method, used by dots that shine in the player's pictures. */
export const LIGHTS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[["active", "#ff8f52"], ["result", "#9db8ff"]].map(([name, ink]) => `<radialGradient id="light-${name}"><stop stop-color="${ink}" stop-opacity="0.75"/><stop offset="0.3" stop-color="${ink}" stop-opacity="0.32"/><stop offset="0.62" stop-color="${ink}" stop-opacity="0.09"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>`).join("")}</defs></svg>`;
