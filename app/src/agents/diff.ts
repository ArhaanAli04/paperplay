/** A program as rows, and what a new version of it changed. */
export interface Row {
  text: string;
  /** Its number in the new version. A row that is gone has none. */
  n?: number;
  how: "" | "old" | "fresh" | "gap";
}

export const rowsOf = (code: string): Row[] => code.trimEnd().split("\n").map((text, i) => ({ text, n: i + 1, how: "" }));

/** The rows of both versions in their order. With "near", only what has changed, and the row before and after it. */
export function changes(old: string, fresh: string, near: boolean): Row[] {
  const [a, b] = [old, fresh].map((code) => code.trimEnd().split("\n"));
  if (!a || !b) return [];
  // How many rows both still have in common from here on
  const long = Array.from({ length: a.length + 1 }, () => Array.from({ length: b.length + 1 }, () => 0));
  const from = (i: number, j: number) => long[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    const row = long[i];
    if (row) for (let j = b.length - 1; j >= 0; j--) row[j] = a[i] === b[j] ? from(i + 1, j + 1) + 1 : Math.max(from(i + 1, j), from(i, j + 1));
  }
  const all: Row[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    const [was, is] = [a[i], b[j]];
    if (was !== undefined && is !== undefined && was === is) {
      i += 1;
      j += 1;
      all.push({ text: is, n: j, how: "" });
    } else if (was !== undefined && (is === undefined || from(i + 1, j) >= from(i, j + 1))) {
      i += 1;
      all.push({ text: was, how: "old" });
    } else {
      j += 1;
      all.push({ text: is ?? "", n: j, how: "fresh" });
    }
  }
  if (!near) return all;
  const shown = all.map((_, at) => all.slice(Math.max(0, at - 1), at + 2).some(({ how }) => how));
  return all.flatMap((row, at): Row[] => {
    if (shown[at]) return [row];
    return shown[at - 1] ? [{ text: "…", how: "gap" }] : [];
  });
}

const KEYS = /\b(function|const|let|for|while|if|else|return|new|break|continue|of|in|null|true|false)\b/;
/** A row in pieces: words of the language, notes, and everything else. */
export function pieces(text: string): { text: string; is: "" | "key" | "note" }[] {
  const at = text.search(/\/\/(?![^"]*")/);
  const [code, note] = at < 0 ? [text, ""] : [text.slice(0, at), text.slice(at)];
  const words = code.split(KEYS).map((word, i) => ({ text: word, is: i % 2 === 1 ? ("key" as const) : ("" as const) }));
  return [...words, { text: note, is: "note" as const }].filter((one) => one.text !== "");
}
