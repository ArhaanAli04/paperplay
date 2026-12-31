/** Made-up pictures that show every part in every meaning, and halfway between two steps. For the tests and to look at. */
import { widthOf } from "../../player/font/measure.ts";
import type { Label, Meaning, Picture, Shape, Word } from "../../player/layout/shapes.ts";
import { type SizeName, SIZES } from "../../player/layout/sizes.ts";

export const MEANINGS: Meaning[] = ["waiting", "active", "seen", "result", "rejected"];

/** Two halves, because all of them beside each other don't fit on a phone. */
export const HALVES = {
  small: { Dot: "dot", Line: "line", Arrow: "arrow", Turned: "turned", Label: "label" },
  large: { Box: "box", Holds: "holds", Field: "field", Bar: "bar", Upright: "upright" },
} as const;
export type Half = keyof typeof HALVES;

const text = (words: string, x: number, y: number, size: number, weight: 400 | 600): Word => ({ text: words, x, y, size, weight, width: widthOf(words, size, weight) });

interface Row {
  colour: Meaning;
  grown?: boolean;
  along?: number;
  fade?: number;
}

export function everyPart(sizeName: SizeName, half: Half): Picture {
  const { width, dot: r, stroke, letters } = SIZES[sizeName];
  const left = 78;
  const columns = Object.entries(HALVES[half]);
  const [step, high] = [(width - left) / columns.length, r * (half === "small" ? 6 : 7.4)];
  const [shapes, labels, sentences]: [Shape[], Label[], Word[]] = [[], [], []];

  const middle = (column: number) => left + step * (column + 0.5);
  const row = (name: string, y: number, all: Row) => {
    const shown = { grown: false, ...all, values: { name } };
    const at = (x: number, wide: number, tall: number) => ({ x: x - wide / 2, y: y - tall / 2, width: wide, height: tall });
    const label = (of: string, words: string, x: number, down: number, stands: Label["stands"]) => {
      const word = text(words, x, y + down + letters.label * 0.35, letters.label, 600);
      labels.push({ ...word, x: word.x - word.width / 2, of, colour: all.colour, stands, ...(all.fade === undefined ? {} : { fade: all.fade }) });
    };
    const forms: Record<string, (id: string, x: number) => Shape[]> = {
      dot: (id, x) => [{ ...shown, id, type: "dot", x, y, r }],
      line: (id, x) => [{ ...shown, id, type: "line", x1: x - step * 0.32, y1: y, x2: x + step * 0.32, y2: y, head: false }],
      arrow: (id, x) => [{ ...shown, id, type: "line", x1: x - step * 0.32, y1: y, x2: x + step * 0.32, y2: y, head: true }],
      turned: (id, x) => [{ ...shown, id, type: "pointer", x, y, r, angle: -30 }],
      label: (id, x) => {
        label(id, "12", x, 0, "alone");
        return [];
      },
      box: (id, x) => {
        label(id, "12", x, 0, "inside");
        return [{ ...shown, id, type: "box", open: false, ...at(x, r * 4.4, r * 3.6) }];
      },
      holds: (id, x) => {
        const held = { ...at(x, r * 3, r * 2.4), y: y - r * 0.2 };
        label(id, "A", x, -r * 1.5, "beside");
        return [
          { ...shown, id, type: "box", open: true, ...at(x, r * 5, r * 6) },
          { ...shown, id: `${id}-1`, colour: "waiting", grown: false, inside: id, type: "box", open: false, ...held },
        ];
      },
      field: (id, x) => {
        label(id, "12", x - r * 1.7, 0, "inside");
        const field = at(x - r * 1.7, r * 3.4, r * 3.4);
        return [
          { ...shown, id: `${id}-1`, colour: "waiting", grown: false, type: "cell", ...field, x: field.x + field.width },
          { ...shown, id, type: "cell", ...field },
        ];
      },
      bar: (id, x) => [{ ...shown, id, type: "bar", grows: "right", ...at(x, step * 0.7, r * 2) }],
      upright: (id, x) => [{ ...shown, id, type: "bar", grows: "up", ...at(x, r * 2.4, r * 5) }],
    };
    for (const [i, [, type]] of columns.entries()) shapes.push(...(forms[type]?.(`${type}-${name}`, middle(i)) ?? []));
    sentences.push(text(name, 8, y + letters.sentence * 0.35, letters.sentence, 400));
  };

  const top = letters.sentence * 1.5;
  for (const [i, colour] of MEANINGS.entries()) row(colour, top + high * (i + 0.5), { colour });
  row("grown", top + high * 5.5, { colour: "result", grown: true });
  row("half there", top + high * 6.5, { colour: "active", along: 0.5, fade: 0.5 });
  const height = Math.ceil(top + high * 7);
  const names = columns.map(([name], i) => text(name, left + step * (i + 0.5) - widthOf(name, letters.sentence, 600) / 2, letters.sentence * 1.4, letters.sentence, 600));
  return { width, height, stroke, lines: [], panels: [{ approach: "parts", n: 1, count: 0, spoken: "Every part.", x: 0, y: 0, width, height, shapes, labels }], names, numbers: [], sentences };
}
