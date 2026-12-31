/**
 * A picture as plain data: elements with attributes, and text that is only ever text. Nothing in here is web code, so a
 * name that a paper or a model wrote can't become any. The server turns it into a file, and the app into a page.
 */
export interface El {
  tag: "svg" | "g" | "rect" | "circle" | "line" | "path" | "text";
  attrs: Record<string, string | number>;
  children: El[];
  /** Only a text has it. */
  text?: string;
}

/** Attributes without a value are left out, so that a part can say "only if". */
export function el(tag: El["tag"], attrs: Record<string, string | number | undefined>, ...children: (El | undefined)[]): El {
  // Plain loops, since a moving picture makes thousands of these for every frame
  const known: El["attrs"] = {};
  for (const name in attrs) {
    const value = attrs[name];
    if (value !== undefined) known[name] = value;
  }
  return { tag, attrs: known, children: children.filter((child) => child !== undefined) };
}

/** The picture as an SVG file. */
export function write({ tag, attrs, children, text }: El): string {
  const inside = text === undefined ? children.map(write).join("") : plain(text);
  const start = `<${tag}${Object.entries(attrs).map(([name, value]) => ` ${name}="${plain(String(value))}"`).join("")}`;
  return inside === "" ? `${start}/>` : `${start}>${inside}</${tag}>`;
}

const SAFE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Signs that mean something in SVG are written out. Signs that an SVG file may not hold are replaced. */
function plain(text: string): string {
  return Array.from(text, (sign) => SAFE[sign] ?? (allowed(sign.codePointAt(0) ?? 0) ? sign : "\uFFFD")).join("");
}

const allowed = (code: number) => code === 9 || code === 10 || code === 13 || (code >= 0x20 && code < 0xd800) || (code >= 0xe000 && code < 0xfffe) || code >= 0x1_0000;
