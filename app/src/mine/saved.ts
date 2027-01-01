/** The owner's visuals: loads them, and keeps a copy of each one that was opened, so it opens without the internet too. */
import { type Checked, readVisual } from "../../../player/formats/check.ts";
import type { Visual } from "../../../player/formats/types.ts";
import { current, listen, refused, token } from "../login/session.ts";
import { forgetStart } from "./First.tsx";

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

const isIn = () => current().state === "in";

/** What the service says, with a token of whoever is signed in. */
async function ask(address: string): Promise<Response | undefined> {
  for (const last of [false, true]) {
    const key = await token();
    if (!key) return undefined;
    const answer = await fetch(address, { headers: { Authorization: `Bearer ${key}` } }).catch(() => undefined);
    // A token can end while it's on its way
    if (answer?.status !== 401 || last) return answer;
    await refused();
  }
  return undefined;
}

const after = (time: number) => new Promise<undefined>((done) => setTimeout(done, time));

async function load<T>(address: string, read: (text: string) => Checked<T>): Promise<Loaded<T>> {
  const cache = "caches" in globalThis ? await copies() : undefined;
  const kept = await cache?.match(address);
  const answer = await (kept ? Promise.race([ask(address), after(PATIENCE)]) : ask(address));
  if (answer?.status === 404) {
    await cache?.delete(address);
    return { ok: false, why: "missing" };
  }
  if (answer?.ok) {
    const checked = read(await answer.text().catch(() => ""));
    if (!checked.ok) return kept ? good(read(await kept.text())) : { ok: false, why: "broken" };
    // A full disk is no reason not to show it. And whoever signed out meanwhile leaves no copy behind
    if (isIn()) await cache?.put(address, new Response(JSON.stringify(checked.value))).catch(() => undefined);
    return checked;
  }
  if (!kept) return { ok: false, why: answer ? "broken" : "offline" };
  return good(read(await kept.text()));
}
const good = <T>(checked: Checked<T>): Loaded<T> => (checked.ok ? checked : { ok: false, why: "broken" });

// Whoever signs out takes everything along
listen(() => {
  if (current().state !== "out") return;
  known.list = undefined;
  known.visuals.clear();
  forgetStart();
  if ("caches" in globalThis) void caches.delete(COPIES).catch(() => undefined);
});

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
  const loaded = await load("/api/visuals", readList);
  if (loaded.ok && isIn()) known.list = loaded.value;
  return loaded;
}
export async function loadVisual(id: string): Promise<Loaded<Visual>> {
  const loaded = await load(`/api/visuals/${encodeURIComponent(id)}`, readVisual);
  if (loaded.ok && isIn()) known.visuals.set(id, loaded.value);
  return loaded;
}
