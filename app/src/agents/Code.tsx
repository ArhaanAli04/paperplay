import { useEffect, useRef } from "react";
import { lessMotion } from "../look/spring.ts";
import { pieces, type Row } from "./diff.ts";

const MARKS = { "": "", old: "–", fresh: "+", gap: "" } as const;
/** Milliseconds for a whole program, and the rows that are there from the start. */
const [WRITES, AT_ONCE] = [4300, 7];

/** Code as it is. With "writes", it's written row by row, as if somebody typed it. */
export function Code({ rows, writes = false }: { rows: Row[]; writes?: boolean }) {
  const place = useRef<HTMLPreElement>(null);
  const all = rows.map(({ text }) => text).join("\n");
  useEffect(() => {
    const pane = place.current;
    if (!pane || !writes || !all || lessMotion()) return undefined;
    const lines = [...pane.children].filter((one) => one instanceof HTMLElement);
    const began = performance.now();
    let frame = 0;
    const write = () => {
      const n = Math.min(lines.length, Math.floor(((performance.now() - began) / WRITES) * lines.length) + AT_ONCE);
      for (const [i, line] of lines.entries()) {
        line.classList.toggle("later", i >= n);
        line.classList.toggle("now", i === n - 1 && n < lines.length);
      }
      const last = lines[n - 1];
      if (last) pane.scrollTop = last.offsetTop - pane.clientHeight + 30;
      if (n < lines.length) frame = requestAnimationFrame(write);
    };
    write();
    return () => {
      cancelAnimationFrame(frame);
      for (const line of lines) line.classList.remove("later", "now");
    };
  }, [all, writes]);
  return (
    <pre ref={place} className="code">
      {rows.map(({ text, n, how }, i) => (
        // A row has nothing else that tells it from the others
        // oxlint-disable-next-line react/no-array-index-key
        <span key={i} className={`row ${how}`}>
          <u>{MARKS[how] || n}</u>
          {pieces(text).map((piece, k) =>
            // oxlint-disable-next-line react/no-array-index-key
            piece.is === "key" ? <b key={k}>{piece.text}</b> : piece.is === "note" ? <i key={k}>{piece.text}</i> : piece.text,
          )}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}
