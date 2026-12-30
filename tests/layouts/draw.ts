/** Draws the plain list with the simplest shapes, to look at a layout by eye. The real drawing starts on Day 9. */
import type { Panel, Picture, Word } from "../../player/layout/shapes.ts";

const INK = "#15201f";
const PART = "#1546d8";

const safe = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function word({ text, x, y, size, weight }: Omit<Word, "width">, colour = INK): string {
  return `<text x="${x}" y="${y}" font-family="Inter" font-size="${size}" font-weight="${weight}" fill="${colour}">${safe(text)}</text>`;
}

export function room({ x, y, width, height, shapes, labels }: Panel): string {
  const drawn = shapes.map((shape) => {
    if (shape.type === "line") {
      const angle = (Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1) * 180) / Math.PI;
      const head = shape.head ? `<path d="M0 0 L-8 4 L-8 -4 Z" fill="#8a9694" transform="translate(${shape.x2} ${shape.y2}) rotate(${angle})"/>` : "";
      return `<line x1="${shape.x1}" y1="${shape.y1}" x2="${shape.x2}" y2="${shape.y2}" stroke="#c3ccca" stroke-width="2.5" stroke-linecap="round"/>${head}`;
    }
    if (shape.type === "dot") return `<circle cx="${shape.x}" cy="${shape.y}" r="${shape.r}" fill="${PART}"/>`;
    if (shape.type === "pointer") {
      return `<path d="M1 0 L-0.8 0.7 L-0.4 0 L-0.8 -0.7 Z" fill="${PART}" stroke="#fff" stroke-width="0.12" transform="translate(${shape.x} ${shape.y}) rotate(${shape.angle}) scale(${shape.r * 1.25})"/>`;
    }
    const bar = shape.type === "bar";
    const round = shape.type === "cell" ? 0 : Math.min(5, shape.width / 2);
    return `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="${round}" fill="${bar ? PART : "#dfe7ff"}"${bar ? "" : ` stroke="${PART}" stroke-width="1"`}/>`;
  });
  return `<g transform="translate(${x} ${y})"><rect width="${width}" height="${height}" rx="8" fill="#f4f6f5"/>${drawn.join("")}${labels.map((label) => word(label)).join("")}</g>`;
}

export function drawing(picture: Picture): string {
  const words = [
    ...picture.lines.map((one) => word(one, "#53615f")),
    ...picture.names.map((one) => word(one)),
    ...picture.numbers.map((one) => word(one, "#a85200")),
    ...picture.sentences.map((one) => word(one)),
  ];
  return `${picture.panels.map(room).join("")}${words.join("")}`;
}

export const svg = (width: number, height: number, inner: string, scale = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#ffffff"/>${inner}</svg>\n`;
