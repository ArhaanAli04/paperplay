/**
 * The owner's visuals: loads them, deletes them, and keeps a copy of each one that was opened, so it opens without the
 * internet too. They come from the app's own store, which never sleeps. Only for its first minutes may a new one be
 * missing there. Then the agent server has it, which is awake because it has just made it.
 */
import { type Checked, readVisual } from "../../../player/formats/check.ts";
import type { Visual } from "../../../player/formats/types.ts";
import { agents } from "../agents/server.ts";
import { ask } from "../login/ask.ts";
import { current, listen } from "../login/session.ts";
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
/** What the agent server has just made, and when it said so. The store may not have it yet, but after some minutes it does. */
let fresh: { list: Listed[]; at: number } = { list: [], at: 0 };
const freshOnes = () => (Date.now() - fresh.at < MINUTES ? fresh.list : []);

const COPIES = "visuals";
/** So long a bad connection may take before a copy opens. */
const PATIENCE = 4000;
/** And so long may the agent server take. If it needs longer, it was asleep, so it has nothing new. */
const AWAKE = 8000;
/** After these, in milliseconds, the store shows everywhere what is new, and nothing any more that was deleted. */
const MINUTES = 5 * 60_000;
const LIST = "/api/visuals";
const addressOf = (id: string) => `${LIST}/${encodeURIComponent(id)}`;

/** A browser in private mode may refuse to keep anything. Then it only works with the internet. */
const copies = () => caches.open(COPIES).catch(() => undefined);

const isIn = () => current().state === "in";

const after = (time: number) => new Promise<undefined>((done) => setTimeout(done, time));

/** "from" asks for it. That's the store, unless it may not have it yet. */
async function load<T>(address: string, read: (text: string) => Checked<T>, from = () => ask(address)): Promise<Loaded<T>> {
  const cache = "caches" in globalThis ? await copies() : undefined;
  const kept = await cache?.match(address);
  const answer = await (kept ? Promise.race([from(), after(PATIENCE)]) : from());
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
  fresh = { list: [], at: 0 };
  forgetDeleted();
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

const DELETED = "deleted";
const deleted = (): Record<string, number> => {
  try {
    const all: Record<string, number> = JSON.parse(localStorage.getItem(DELETED) ?? "{}");
    return Object.fromEntries(Object.entries(all).filter(([, at]) => Date.now() - at < MINUTES));
  } catch {
    return {};
  }
};
function forgetDeleted(): void {
  try {
    localStorage.removeItem(DELETED);
  } catch {
    // Nothing was remembered
  }
}
/** The newest first, and nothing that was deleted a moment ago. */
function together(saved: Listed[]): Listed[] {
  const gone = deleted();
  return [...freshOnes().filter(({ id }) => !saved.some((one) => one.id === id)), ...saved].filter(({ id }) => !(id in gone));
}

export async function loadList(): Promise<Loaded<Listed[]>> {
  const loaded = await load(LIST, readList);
  if (!loaded.ok) return loaded;
  const value = together(loaded.value);
  if (isIn()) known.list = value;
  return { ok: true, value };
}

/** Asks the agent server what it has just made. Nothing if it sleeps. */
const newAt = (path: string) => (agents() ? Promise.race([ask(`${agents()}/visuals${path}`), after(AWAKE)]) : Promise.resolve(undefined));

/** The list once more, with what the agent server has just made. It may take a while, so nobody waits for it. */
export async function loadNew(): Promise<Loaded<Listed[]>> {
  const answer = await newAt("");
  const said = readList(answer?.ok ? await answer.text().catch(() => "") : "[]");
  if (answer?.ok && said.ok && isIn()) fresh = { list: said.value, at: Date.now() };
  return freshOnes().length > 0 ? loadList() : { ok: false, why: "missing" };
}

/** One visual. "isNew" means that the agent server has just made it, so it's asked first. */
export async function loadVisual(id: string, isNew = false): Promise<Loaded<Visual>> {
  if (id in deleted()) return { ok: false, why: "missing" };
  const address = addressOf(id);
  let first: Response | undefined;
  const loaded = await load(address, readVisual, async () => {
    first = isNew ? await newAt(`/${id}`) : undefined;
    if (first?.ok) return first;
    const saved = await ask(address);
    if (saved?.status !== 404 || isNew) return saved;
    const made = await newAt(`/${id}`);
    return made?.ok ? made : saved;
  });
  if (!loaded.ok || !isIn()) return loaded;
  known.visuals.set(id, loaded.value);
  if (first?.ok && !freshOnes().some((one) => one.id === id)) {
    fresh = { list: [{ id, concept: loaded.value.concept, approaches: loaded.value.approaches.map(({ name }) => name) }, ...freshOnes()], at: Date.now() };
    if (known.list) known.list = together(known.list);
  }
  return loaded;
}

/** Deletes it in the store, and everywhere else. Gives back what was in the way, if it's still there. */
export async function deleteVisual(id: string): Promise<"offline" | "broken" | undefined> {
  const answer = await ask(addressOf(id), { method: "DELETE" });
  // One that isn't there any more is as good as deleted
  if (!answer?.ok && answer?.status !== 404) return answer ? "broken" : "offline";
  // Or it would be saved once more, if it wasn't saved yet
  if (freshOnes().some((one) => one.id === id)) void ask(`${agents()}/visuals/${id}`, { method: "DELETE" });
  try {
    localStorage.setItem(DELETED, JSON.stringify({ ...deleted(), [id]: Date.now() }));
  } catch {
    // Then it may show up once more, for a minute
  }
  fresh = { ...fresh, list: freshOnes().filter((one) => one.id !== id) };
  known.visuals.delete(id);
  known.list = known.list?.filter((one) => one.id !== id);
  const cache = "caches" in globalThis ? await copies() : undefined;
  await cache?.delete(addressOf(id));
  // Without the internet, the list has to be right too
  if (known.list && isIn()) await cache?.put(LIST, new Response(JSON.stringify(known.list))).catch(() => undefined);
  return undefined;
}
