/** Puts a picture into a web page. Text becomes text there too, and never web code. */
import type { El } from "./element.ts";

const SVG = "http://www.w3.org/2000/svg";

export function toPage({ tag, attrs, children, text }: El): SVGElement {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) if (name !== "xmlns") element.setAttribute(name, String(value));
  if (text === undefined) element.append(...children.map(toPage));
  else element.textContent = text;
  return element;
}
