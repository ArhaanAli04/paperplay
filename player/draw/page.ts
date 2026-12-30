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

/** Changes a picture that is in the page already into the next one. Only what differs is touched, since this happens many times a second. */
export function change(element: Element, old: El, next: El): void {
  if (old === next) return;
  if (old.tag !== next.tag) {
    element.replaceWith(toPage(next));
    return;
  }
  for (const name of Object.keys(old.attrs)) if (!(name in next.attrs)) element.removeAttribute(name);
  for (const [name, value] of Object.entries(next.attrs)) if (old.attrs[name] !== value && name !== "xmlns") element.setAttribute(name, String(value));
  if (next.text !== undefined) {
    if (old.text !== next.text) element.textContent = next.text;
    return;
  }
  const there = [...element.children];
  for (const [i, child] of next.children.entries()) {
    const [was, at] = [old.children[i], there[i]];
    if (was && at) change(at, was, child);
    else element.append(toPage(child));
  }
  for (const extra of there.slice(next.children.length)) extra.remove();
}
