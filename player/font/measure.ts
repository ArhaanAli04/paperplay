/** How wide a text is. The font has no rules for pairs of letters, so a text is as wide as its letters together. */
import table from "./widths.json" with { type: "json" };

export type Weight = 400 | 600;

const letters = (groups: Record<string, string>) => new Map(Object.entries(groups).flatMap(([width, all]) => Array.from(all, (letter) => [letter, Number(width)] as const)));
const WIDTHS: Record<Weight, Map<string, number>> = { 400: letters(table["400"]), 600: letters(table["600"]) };

/** For a letter that the font doesn't have, such as an emoji. It's drawn by another font, so this is on the safe side. */
const OTHER = 1300;

/** How far letters reach above and below the line they stand on, for a size of 1. */
export const UP = 0.97;
export const DOWN = 0.25;

export function widthOf(text: string, size: number, weight: Weight): number {
  let sum = 0;
  for (const letter of text) sum += WIDTHS[weight].get(letter) ?? OTHER;
  return (sum * size) / 1000;
}

/** Breaks a text into as few lines as possible, all about equally long, so that no word stands alone at the end. */
export function linesOf(text: string, room: number, size: number, weight: Weight): string[] | undefined {
  const lines = broken(text, room, size, weight);
  if (!lines || lines.length < 2) return lines;
  let [low, high] = [room / 2, room];
  while (high - low > 1) {
    const half = (low + high) / 2;
    if ((broken(text, half, size, weight)?.length ?? Infinity) > lines.length) low = half;
    else high = half;
  }
  return broken(text, high, size, weight);
}

/** Undefined if a single word is wider than the room. */
function broken(text: string, room: number, size: number, weight: Weight): string[] | undefined {
  const lines: string[] = [];
  for (const word of text.split(" ").filter((one) => one !== "")) {
    if (widthOf(word, size, weight) > room) return undefined;
    const longer = `${lines.at(-1) ?? ""} ${word}`;
    if (lines.length > 0 && widthOf(longer, size, weight) <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}
