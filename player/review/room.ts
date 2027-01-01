/**
 * Is there room for everything? Nothing leaves the picture, and nothing lies on anything else, at one step. Only parts
 * that the method itself moves through a room may touch each other, because the record really puts them there.
 */
import { DOWN, UP, widthOf } from "../font/measure.ts";
import { type Box, inside, type Label, lengthIn, meet, type Picture, type Word } from "../layout/shapes.ts";
import { GROWN } from "../layout/sizes.ts";
import type { Say } from "./facts.ts";
import type { Scene } from "./places.ts";

/** Measured once more from the letters themselves, so that a wrong width in the list can't hide anything. */
export const boxOfLabel = ({ x, y, text, size, weight }: Word): Box => ({ x, y: y - size * UP, width: widthOf(text, size, weight), height: size * (UP + DOWN) });
/** Only the letters, without the air above and below them. */
const TALL = 0.73;
const lettersOf = ({ x, y, text, size, weight }: Word): Box => ({ x, y: y - size * TALL, width: widthOf(text, size, weight), height: size * TALL });

/** Rounding, in pixels. */
const ROUNDED = -0.5;
/** How much further away any other part is than the own one. */
const CLEARER = 2;

export function checkRoom({ shapes, boxes, wanted }: Scene, labels: Label[], room: Box, free: boolean, say: Say): void {
  const holder = (id: string) => shapes.get(id)?.inside;
  const holds = (outer: string, id: string | undefined, deep = 0): boolean => id !== undefined && deep < 9 && (holder(id) === outer || holds(outer, holder(id), deep + 1));
  const all = [...boxes];
  for (const [id, box] of all) {
    if (!inside(box, room, ROUNDED)) say(`leaves ${id}`, `"${id}" leaves the picture`);
    const home = boxes.get(holder(id) ?? "");
    if (home && !inside({ ...box, x: box.x - home.x, y: box.y - home.y }, home, ROUNDED)) say(`leaves ${id}`, `"${id}" leaves its box`);
  }
  for (const shape of shapes.values()) {
    if (shape.type !== "line") continue;
    const box = { x: Math.min(shape.x1, shape.x2), y: Math.min(shape.y1, shape.y2), width: Math.abs(shape.x2 - shape.x1), height: Math.abs(shape.y2 - shape.y1) };
    if (!inside(box, room, ROUNDED)) say(`leaves ${shape.id}`, `"${shape.id}" leaves the picture`);
  }
  const flies = (id: string) => free && wanted.parts.get(id)?.changes === true;
  for (const [i, [a, one]] of all.entries()) {
    for (const [b, other] of all.slice(i + 1)) {
      if (meet(one, other, ROUNDED) && !(flies(a) && flies(b)) && !holds(a, b) && !holds(b, a)) say(`on ${a} ${b}`, `"${a}" and "${b}" lie on each other`);
    }
  }
  const words = labels.map((label) => ({ label, box: boxOfLabel(label) }));
  for (const [i, { label, box }] of words.entries()) {
    if (!inside(box, room, ROUNDED)) say(`name leaves ${label.of}`, `the name "${label.text}" leaves the picture`);
    for (const { label: other, box: there } of words.slice(i + 1)) if (meet(box, there, ROUNDED)) say(`names ${label.of} ${other.of}`, `the names "${label.text}" and "${other.text}" lie on each other`);
    checkName(label, box);
  }

  function checkName(label: Label, box: Box): void {
    for (const shape of shapes.values()) {
      if (shape.type === "line" && lengthIn(shape.x1, shape.y1, shape.x2, shape.y2, lettersOf(label)) > 0) say(`name line ${label.of} ${shape.id}`, `the name "${label.text}" lies on the line "${shape.id}"`);
    }
    if (label.stands === "alone") return;
    const own = boxes.get(label.of);
    if (label.stands === "inside") {
      if (own && !inside({ ...box, x: box.x - own.x, y: box.y - own.y }, own, ROUNDED)) say(`name out ${label.of}`, `the name "${label.text}" doesn't stand inside of "${label.of}"`);
    }
    const mine = own ? apart(box, own, shapes.get(label.of)) : 0;
    for (const [id, there] of all) {
      if ((id === label.of && label.stands === "inside") || holds(id, label.of) || (id === label.of && opens(id))) continue;
      if (meet(box, there, ROUNDED)) say(`name on ${label.of} ${id}`, `the name "${label.text}" lies on "${id}"`);
      else if (id !== label.of && round(id) && round(label.of) && apart(box, there, shapes.get(id)) < mine + CLEARER) say(`whose ${label.of}`, `the name "${label.text}" stands as close to "${id}" as to "${label.of}"`);
    }
    if (own && round(label.of) && mine > 4 * label.size) say(`far ${label.of}`, `the name "${label.text}" is too far away from "${label.of}"`);
  }

  function opens(id: string): boolean {
    const shape = shapes.get(id);
    return shape?.type === "box" && shape.open;
  }
  function round(id: string): boolean {
    const shape = shapes.get(id);
    return shape !== undefined && "r" in shape;
  }
}

/** From a text to the edge of a part. A round one counts at its largest. */
function apart(text: Box, part: Box, shape: object | undefined): number {
  const [x, y, r] = [part.x + part.width / 2, part.y + part.height / 2, part.width / 2];
  const [w, h] = shape && "r" in shape ? [0, 0] : [r, part.height / 2];
  return Math.hypot(Math.max(0, x - w - text.x - text.width, text.x - x - w), Math.max(0, y - h - text.y - text.height, text.y - y - h)) - (w === 0 ? r * GROWN : 0);
}

/** The pictures and all the words around them: everything inside, and nothing on anything else. */
export function checkWhole(picture: Picture, say: Say): void {
  const words = [...picture.lines, ...picture.names, ...picture.numbers, ...picture.sentences].map((one) => ({ id: `the text "${one.text}"`, box: boxOfLabel(one) }));
  const all = [...words, ...picture.panels.map((panel, i) => ({ id: `picture ${i + 1}`, box: panel }))];
  for (const [i, { id, box }] of all.entries()) {
    if (!inside(box, picture, ROUNDED)) say(`outside ${id}`, `${id} is cut off at the edge`);
    for (const { id: other, box: there } of all.slice(i + 1)) if (meet(box, there, ROUNDED)) say(`over ${id} ${other}`, `${id} and ${other} lie on each other`);
  }
}
