/** Draws the same pictures once with elements and once on a canvas, and says how much they differ. A test asks for it. */
import { paint } from "../../player/draw/canvas.ts";
import { draw } from "../../player/draw/draw.ts";
import { type El, write } from "../../player/draw/element.ts";
import { everyPart } from "../draw/parts.ts";

declare global {
  interface Window {
    compare: () => Promise<Record<string, number>>;
  }
}

/** A picture that isn't part of the page has no fonts, so letters are left out here. */
const silent = (one: El): El => Object.assign({}, one, { children: one.children.filter(({ tag }) => tag !== "text").map(silent) });

const SHARP = 2;

/** The share of the dots whose colour is clearly another one. */
async function differ(picture: El): Promise<number> {
  const [width, height] = [Number(picture.attrs.width) * SHARP, Number(picture.attrs.height) * SHARP];
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(write(Object.assign({}, picture, { attrs: { ...picture.attrs, width, height } })))}`;
  await image.decode();
  const dots = (fill: (canvas: HTMLCanvasElement) => void) => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width, height });
    fill(canvas);
    return canvas.getContext("2d")?.getImageData(0, 0, width, height).data ?? new Uint8ClampedArray();
  };
  const [one, other] = [dots((canvas) => canvas.getContext("2d")?.drawImage(image, 0, 0)), dots((canvas) => paint(canvas, picture, SHARP))];
  let count = 0;
  for (let i = 0; i < one.length; i += 4) if ([0, 1, 2, 3].some((k) => Math.abs((one[i + k] ?? 0) - (other[i + k] ?? 0)) > 60)) count++;
  return count / (one.length / 4);
}

export async function compare(): Promise<Record<string, number>> {
  const found: Record<string, number> = {};
  for (const size of ["phone", "laptop"] as const) {
    for (const half of ["small", "large"] as const) {
      for (const theme of ["light", "dark"] as const) found[`${half} parts, ${size}, ${theme}`] = await differ(silent(draw(everyPart(size, half), theme)));
    }
  }
  return found;
}
