/**
 * The Reviewer's first part: plain checks, without any AI. It looks at the finished picture at every step, on the phone
 * and on the laptop, and compares it with the record. Each mistake is told once, with the size, the step and what's wrong.
 */
import { draw } from "../draw/draw.ts";
import type { El } from "../draw/element.ts";
import { type ThemeName, THEMES } from "../draw/theme.ts";
import type { DrawingPlan } from "../formats/types.ts";
import { arrange, type Shown } from "../layout/arrange.ts";
import type { Picture } from "../layout/shapes.ts";
import { type SizeName, SIZES } from "../layout/sizes.ts";
import { checkDrawing, type Looks } from "./drawn.ts";
import { linesOf, momentsOf } from "./expected.ts";
import { checkParts, checkWords, type Say } from "./facts.ts";
import { Places, sceneOf } from "./places.ts";
import { checkRoom, checkWhole } from "./room.ts";

/** A picture at one step: the list of what to draw, and what was drawn from it. */
export interface Made {
  picture: Picture;
  drawing: El;
}

export type Pictures = { ok: true; steps: number; at: (n: number) => Made } | { ok: false; problems: string[] };

/** Where the pictures come from. A test hands in some with a mistake in them. */
export type Maker = (plan: DrawingPlan, shown: Shown[], size: SizeName, theme: ThemeName) => Pictures;

const real: Maker = (plan, shown, size, theme) => {
  const arranged = arrange(plan, shown, size);
  if (!arranged.ok) return arranged;
  const at = (n: number): Made => {
    const picture = arranged.at(n);
    return { picture, drawing: draw(picture, theme) };
  };
  return { ok: true, steps: arranged.steps, at };
};

export interface Review {
  /** Complete sentences, and none if everything is right. */
  mistakes: string[];
  /** How many pictures were compared with the record: one for each approach, step and size. */
  compared: number;
}

/** More than this tells nobody anything new. */
const MOST = 20;

interface Found {
  where: string;
  mistake: string;
  /** The steps at which it was seen. */
  steps: Set<number>;
}

/** The plan and the records have to be checked before, each by itself and together. The app is always dark. */
export function review(plan: DrawingPlan, shown: Shown[], make: Maker = real, theme: ThemeName = "dark"): Review {
  const [mistakes, moments] = [[] as string[], shown.map(({ record }) => momentsOf(plan, record))];
  let compared = 0;
  for (const size of ["phone", "laptop"] as const) {
    const pictures = make(plan, shown, size, theme);
    if (!pictures.ok) {
      mistakes.push(...pictures.problems);
      continue;
    }
    const found = new Map<string, Found>();
    const sayAt = (n: number) => (approach?: number): Say => (about, mistake) => {
      const key = `${approach} ${about}`;
      const known = found.get(key) ?? { where: `step ${n}${approach === undefined ? "" : ` of “${shown[approach]?.name}”`}`, mistake, steps: new Set() };
      known.steps.add(n);
      found.set(key, known);
    };
    const [places, looks]: [Places, Looks] = [new Places(plan), new Map()];
    const steps = Math.max(...shown.map(({ record }) => record.steps.length));
    if (pictures.steps !== steps) mistakes.push(`${SIZES[size].on}: there are ${pictures.steps} steps to see, and the record has ${steps}.`);
    // One that has finished stays at its last step
    const stepOf = (i: number, n: number) => Math.min(n, shown[i]?.record.steps.length ?? 1) - 1;
    const scenes = (n: number, { panels }: Picture) => panels.map((panel, i) => sceneOf(moments[i] ?? [], stepOf(i, n), panel));
    for (let n = 1; n <= steps; n++) for (const scene of scenes(n, pictures.at(n).picture)) if (scene) places.measure(scene);
    let first: Picture | undefined;
    for (let n = 1; n <= steps; n++) {
      const { picture, drawing } = pictures.at(n);
      const say = sayAt(n);
      if (picture.width !== SIZES[size].width) say()("width", "the whole picture has another width than the screen");
      if (picture.panels.length !== shown.length) say()("approaches", `there are ${picture.panels.length} pictures, and there have to be ${shown.length}`);
      for (const [i, scene] of scenes(n, picture).entries()) {
        const panel = picture.panels[i];
        if (!scene || !panel) continue;
        compared++;
        if (panel.approach !== shown[i]?.record.approach) say(i)("approach", "it's the picture of another approach");
        checkParts(scene.wanted, panel, say(i));
        places.check(scene, say(i));
        checkRoom(scene, panel.labels, panel, plan.layout.type === "free", say(i));
      }
      const now = shown.flatMap(({ name }, i) => {
        const moment = moments[i]?.[stepOf(i, n)];
        return moment ? [{ name, moment }] : [];
      });
      checkWords(picture, shown[0] ? linesOf(plan, shown[0].record) : [], now, say);
      checkWhole(picture, say());
      checkDrawing(drawing, picture, THEMES[theme], looks, say);
      first ??= picture;
      if (rooms(first) !== rooms(picture)) say()("jumps", "the pictures don't stay where they were at the first step");
    }
    places.ring(sayAt(1)());
    mistakes.push(...[...found.values()].map(({ where, mistake, steps: all }) => `${SIZES[size].on}, ${where}: ${mistake}${all.size > 1 ? `, and ${all.size === 2 ? "at one more step" : `at ${all.size - 1} more steps`}` : ""}.`));
  }
  const more = mistakes.length - MOST;
  return { mistakes: more > 0 ? [...mistakes.slice(0, MOST), `And ${more} more.`] : mistakes, compared };
}

const rooms = ({ height, panels }: Picture) => JSON.stringify([height, panels.map(({ x, y, width, height: high }) => [x, y, width, high])]);
