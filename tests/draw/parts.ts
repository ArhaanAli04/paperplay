/** A made-up picture that shows every part in every meaning, and halfway between two steps. For the tests and to look at. */
import { widthOf } from "../../player/font/measure.ts";
import type { Label, Meaning, Picture, Shape, Word } from "../../player/layout/shapes.ts";
import { type SizeName, SIZES } from "../../player/layout/sizes.ts";

export const MEANINGS: Meaning[] = ["waiting", "active", "seen", "result", "rejected"];

const COLUMNS = ["Dot", "Line", "Arrow", "Turned", "Label"];

const text = (words: string, x: number, y: number, size: number, weight: 400 | 600): Word => ({ text: words, x, y, size, weight, width: widthOf(words, size, weight) });

export function everyPart(sizeName: SizeName): Picture {
  const { width, dot: r, stroke, letters } = SIZES[sizeName];
  const left = 78;
  const [step, high] = [(width - left) / COLUMNS.length, r * 6];
  const [shapes, labels, sentences]: [Shape[], Label[], Word[]] = [[], [], []];

  const row = (name: string, y: number, all: { colour: Meaning; grown?: boolean; along?: number; fade?: number }) => {
    const shown = { grown: false, ...all, values: { name } };
    const middle = (column: number) => left + step * (column + 0.5);
    const [start, end] = [-step * 0.32, step * 0.32];
    const id = (type: string) => `${type}-${name}`;
    shapes.push(
      { ...shown, id: id("dot"), type: "dot", x: middle(0), y, r },
      { ...shown, id: id("line"), type: "line", x1: middle(1) + start, y1: y, x2: middle(1) + end, y2: y, head: false },
      { ...shown, id: id("arrow"), type: "line", x1: middle(2) + start, y1: y, x2: middle(2) + end, y2: y, head: true },
      { ...shown, id: id("turned"), type: "pointer", x: middle(3), y, r, angle: -30 },
    );
    const word = text("12", middle(4), y + letters.label * 0.35, letters.label, 600);
    labels.push({ ...word, x: word.x - word.width / 2, of: id("label"), colour: all.colour, alone: true, ...(all.fade === undefined ? {} : { fade: all.fade }) });
    sentences.push(text(name, 8, y + letters.sentence * 0.35, letters.sentence, 400));
  };
  const top = letters.sentence * 1.5;
  for (const [i, colour] of MEANINGS.entries()) row(colour, top + high * (i + 0.5), { colour });
  row("grown", top + high * 5.5, { colour: "result", grown: true });
  row("half there", top + high * 6.5, { colour: "active", along: 0.5, fade: 0.5 });
  const height = Math.ceil(top + high * 7);
  const names = COLUMNS.map((name, i) => text(name, left + step * (i + 0.5) - widthOf(name, letters.sentence, 600) / 2, letters.sentence * 1.4, letters.sentence, 600));
  return { width, height, stroke, lines: [], panels: [{ approach: "parts", n: 1, count: 0, spoken: "Every part.", x: 0, y: 0, width, height, shapes, labels }], names, numbers: [], sentences };
}
