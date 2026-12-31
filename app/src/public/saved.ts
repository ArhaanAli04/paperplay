/** Finished visuals: loads them, and keeps a copy of each one that was opened, so it opens without the internet too. */
import { type Checked, readVisual } from "../../../player/formats/check.ts";
import type { Visual } from "../../../player/formats/types.ts";

/** What the list says about a visual. */
export interface Listed {
  id: string;
  concept: string;
  approaches: string[];
}

export type Loaded<T> = { ok: true; value: T } | { ok: false; why: "offline" | "missing" | "broken" };

/** What was loaded since the app was opened. A page that needs it again shows it at once, and still asks for a newer one. */
export const known: { list: Listed[] | undefined; visuals: Map<string, Visual> } = { list: undefined, visuals: new Map() };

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
  typeof one === "object" && one !== null && "id" in one && "concept" in one && "approaches" in one && Array.isArray(one.approaches);

function readList(text: string): Checked<Listed[]> {
  try {
    const value: unknown = JSON.parse(text);
    if (Array.isArray(value) && value.every(isListed)) return { ok: true, value };
  } catch {
    // Said below
  }
  return { ok: false, problems: ["This isn't a list of visuals."] };
}

export async function loadList(): Promise<Loaded<Listed[]>> {
  const loaded = await load("/public/visuals.json", readList);
  if (loaded.ok) known.list = loaded.value;
  return loaded;
}
export async function loadVisual(id: string): Promise<Loaded<Visual>> {
  const loaded = await load(`/public/visuals/${encodeURIComponent(id)}.json`, readVisual);
  if (loaded.ok) known.visuals.set(id, loaded.value);
  return loaded;
}
