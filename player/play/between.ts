/**
 * The picture between two steps. Parts are matched by their id: one that is in both slides from its old place to its new
 * one, one that is new appears, and one that is gone fades away. Nothing is made up: the numbers, the names and the
 * sentences are always those of a real step.
 */
import type { Label, Panel, Picture, Shape } from "../layout/shapes.ts";
import { tidy } from "../layout/shapes.ts";

/** How far the movement is, from 0, which is the step before, to 1, which is the step after. */
export type Between = (t: number) => Picture;

/** What is matched once is used for every moment between the two steps. */
export function between(before: Picture, after: Picture): Between {
  const panels = after.panels.map((panel, i) => {
    const old = before.panels[i];
    // One that has finished stays as it is while the others go on
    return old && old.n !== panel.n ? moving(old, panel) : () => panel;
  });
  return (t) => (t <= 0 ? before : t >= 1 ? after : { ...after, panels: panels.map((at) => at(t)) });
}

type Moment<T> = (t: number) => T[];

function moving(old: Panel, next: Panel): (t: number) => Panel {
  const room = Math.max(next.width, next.height);
  const shapes = matched(old.shapes, next.shapes, ({ id }) => id, (a, b) => shapeBetween(a, b, room), appearing);
  const labels = matched(old.labels, next.labels, ({ of }) => of, labelBetween, faded);
  return (t) => ({ ...next, shapes: shapes(t), labels: labels(t) });
}

function matched<T extends object>(old: T[], next: T[], name: (one: T) => string, both: (a: T, b: T) => Moment<T>, arrives: (one: T, much: number) => T): Moment<T> {
  const was = new Map(old.map((one) => [name(one), one]));
  const stays = new Set(next.map(name));
  const gone = old.filter((one) => !stays.has(name(one)));
  const moments = next.map((one) => {
    const from = was.get(name(one));
    return from ? both(from, one) : (t: number) => [arrives(one, late(t))];
  });
  // What leaves is gone before anything takes its place
  return (t) => [...gone.map((one) => faded(one, 1 - early(t))), ...moments.flatMap((at) => at(t))];
}

/** The first and the second half of a movement, each from 0 to 1. */
const early = (t: number) => Math.min(1, t * 2);
const late = (t: number) => Math.max(0, t * 2 - 1);

/** A part changes its meaning at the start of a movement, so that you see who moves before it has arrived. */
const turned = (t: number) => Math.min(1, t * 3);

const faded = <T extends object>(one: T, fade: number): T => Object.assign({}, one, { fade });

/** An arrow grows from its start to its end, and a bar from its foot. Everything else fades in. */
const appearing = (shape: Shape, much: number): Shape => (shape.type === "bar" || (shape.type === "line" && shape.head) ? Object.assign({}, shape, { along: much }) : faded(shape, much));

/** The old meaning stays until the new one can be seen, so that a part never looks half gone. */
function changing<T extends object>(a: T, b: T, t: number): T[] {
  const much = turned(t);
  return much < 1 ? [faded(a, 1 - late(much)), faded(b, early(much))] : [b];
}

const mix = (a: number, b: number, t: number) => tidy(a + (b - a) * t);

/** The shorter way round. */
const turn = (a: number, b: number, t: number) => tidy(a + (((((b - a) % 360) + 540) % 360) - 180) * t);

function shapeBetween(a: Shape, b: Shape, room: number): Moment<Shape> {
  const place = placeBetween(a, b);
  if (!place) return (t) => [faded(a, 1 - early(t)), faded(b, late(t))];
  // An arrow that leaves on one side and comes back on the other doesn't fly through the whole picture
  if (a.type === "pointer" && b.type === "pointer" && Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) > room / 2) return (t) => [faded(a, 1 - early(t)), faded(b, late(t))];
  if (a.colour === b.colour && a.grown === b.grown && a.everyone === b.everyone) return (t) => [Object.assign({}, b, place(t))];
  // Another meaning is another form, so for a moment both are there, one over the other
  return (t) => changing(Object.assign({}, a, place(t)), Object.assign({}, b, place(t)), t);
}

function placeBetween(a: Shape, b: Shape): ((t: number) => object) | undefined {
  if (a.type === "line" && b.type === "line") return (t) => ({ x1: mix(a.x1, b.x1, t), y1: mix(a.y1, b.y1, t), x2: mix(a.x2, b.x2, t), y2: mix(a.y2, b.y2, t) });
  if (a.type === "pointer" && b.type === "pointer") return (t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), angle: turn(a.angle, b.angle, t) });
  if (a.type === "dot" && b.type === "dot") return (t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
  if (a.type !== b.type || !("width" in a) || !("width" in b)) return undefined;
  return (t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), width: mix(a.width, b.width, t), height: mix(a.height, b.height, t) });
}

function labelBetween(a: Label, b: Label): Moment<Label> {
  // The middle goes from place to place, since a longer text would seem to jump otherwise
  const at = (one: Label) => (t: number): Label => Object.assign({}, one, { x: tidy(mix(a.x + a.width / 2, b.x + b.width / 2, t) - one.width / 2), y: mix(a.y, b.y, t) });
  const [old, next] = [at(a), at(b)];
  if (a.text !== b.text) return (t) => [faded(old(t), 1 - early(t)), faded(next(t), late(t))];
  if (looks(a) === looks(b)) return (t) => [next(t)];
  return (t) => changing(old(t), next(t), t);
}

/** Labels beside or inside a part look the same for most meanings. */
const looks = ({ stands, colour }: Label) => `${stands} ${stands === "alone" || colour === "rejected" || (stands === "inside" && colour === "result") ? colour : ""}`;
