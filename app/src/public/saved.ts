/** Finished visuals: loads them, and keeps a copy of each one that was opened, so it opens without the internet too. */
import { type Checked, readVisual } from "../../../player/formats/check.ts";
import type { Visual } from "../../../player/formats/types.ts";

/** What the list says about a visual. The size is that of its small picture. */
export interface Listed {
  id: string;
  concept: string;
  approaches: string[];
  width: number;
  height: number;
}

export type Loaded<T> = { ok: true; value: T } | { ok: false; why: "offline" | "missing" | "broken" };

const COPIES = "visuals";
/** So long a bad connection may take before a copy opens. */
const PATIENCE = 4000;

/** A browser in private mode may refuse to keep anything. Then it only works with the internet. */
const copies = () => caches.open(COPIES).catch(() => undefined);

async function load<T>(address: string, read: (text: string) => Checked<T>): Promise<Loaded<T>> {
  const cache = "caches" in globalThis ? await copies() : undefined;
  const kept = await cache?.match(address);
  let answer: Response | undefined;
  try {
    answer = await fetch(address, kept ? { signal: AbortSignal.timeout(PATIENCE) } : {});
    if (answer.status === 404) {
      await cache?.delete(address);
      return { ok: false, why: "missing" };
    }
    if (answer.ok) {
      const text = await answer.text();
      const checked = read(text);
      if (!checked.ok) return { ok: false, why: "broken" };
      // A full disk is no reason not to show it
      await cache?.put(address, new Response(text)).catch(() => undefined);
      return checked;
    }
  } catch {
    // No internet, or it took too long
  }
  if (!kept) return { ok: false, why: answer ? "broken" : "offline" };
  const checked = read(await kept.text());
  return checked.ok ? checked : { ok: false, why: "broken" };
}

const isListed = (one: unknown): one is Listed =>
  typeof one === "object" && one !== null && "id" in one && "concept" in one && "approaches" in one && Array.isArray(one.approaches) && "width" in one && "height" in one;

function readList(text: string): Checked<Listed[]> {
  try {
    const value: unknown = JSON.parse(text);
    if (Array.isArray(value) && value.every(isListed)) return { ok: true, value };
  } catch {
    // Said below
  }
  return { ok: false, problems: ["This isn't a list of visuals."] };
}

export const loadList = () => load("/public/visuals.json", readList);
export const loadVisual = (id: string): Promise<Loaded<Visual>> => load(`/public/visuals/${encodeURIComponent(id)}.json`, readVisual);
