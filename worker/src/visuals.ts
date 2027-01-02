/**
 * The owner's saved visuals, in Cloudflare's own store. They open from here alone, also while the agent server is asleep.
 *
 * Only the agent server saves one, with a key that is good for this and nothing else. Only the owner sees, opens and
 * deletes them. What was deleted leaves a small mark behind, so that nothing brings it back: neither a server that
 * wanted to save it once more, nor the first visuals, which are files of the build.
 */
import { say } from "./say.ts";

/** As much of Cloudflare's store as this needs. */
export interface Store {
  get: (key: string, as: "stream") => Promise<ReadableStream | null>;
  put: (key: string, value: string, more?: { metadata: About }) => Promise<void>;
  delete: (key: string) => Promise<void>;
  list: (where: { cursor?: string }) => Promise<{ keys: { name: string; metadata?: unknown }[]; list_complete: boolean; cursor?: string }>;
}

export interface Saves {
  /** Missing until the store is there. Then only the first visuals show. */
  VISUALS?: Store;
  /** What the agent server has to say to save something. */
  VISUALS_SAVE_KEY?: string;
}

/** What the list shows of a visual. It stands beside it in the store, so the list doesn't have to open any. */
interface About {
  concept: string;
  approaches: string[];
  saved: string;
}
type Listed = Pick<About, "concept" | "approaches"> & { id: string };
/** Gives a file of the build, or nothing. */
type Files = (name: string) => Promise<Response | undefined>;

const PLACE = /^\/api\/visuals(?:\/([a-z0-9-]{1,80}))?$/;
/** The same limit as in player/formats, in bytes. */
const MOST = 1_000_000;
/** A key that somebody could guess is none. */
const SHORTEST_KEY = 12;
const [KEPT, GONE] = ["visual:", "gone:"];

const MISSING = () => say({ problem: "There's no such visual." }, 404);
const NO_STORE = () => say({ problem: "There's no store for visuals yet." }, 503);
const json = (body: ReadableStream | string | null) => new Response(body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

/** Which visual an address is about. "" is the list, and nothing is another address. */
export const visualAt = (path: string): string | undefined => {
  const found = PLACE.exec(path);
  return found ? (found[1] ?? "") : undefined;
};

/** Everything that the owner may do. Whoever calls this has checked who asks. */
export async function visuals(method: string, id: string, { VISUALS: store }: Saves, files: Files): Promise<Response> {
  if (method === "GET") return id ? open(id, store, files) : json(JSON.stringify(await list(store, files)));
  if (method !== "DELETE" || !id) return say({ problem: "There's nothing here." }, 404);
  if (!store) return NO_STORE();
  // The mark comes first. If something breaks off in between, it can't come back half
  await store.put(`${GONE}${id}`, "deleted");
  await store.delete(`${KEPT}${id}`);
  return say({ status: "ok" }, 200);
}

async function open(id: string, store: Store | undefined, files: Files): Promise<Response> {
  const kept = await store?.get(`${KEPT}${id}`, "stream");
  if (kept) return json(kept);
  const first = await files(`visuals/${id}`);
  if (!first || (await store?.get(`${GONE}${id}`, "stream"))) return MISSING();
  return json(first.body);
}

/** Everything in the store, without opening anything. Cloudflare gives a thousand at a time. */
async function entries(store: Store): Promise<{ name: string; metadata?: unknown }[]> {
  const all = [];
  for (let cursor: string | undefined; ; ) {
    const part = await store.list(cursor === undefined ? {} : { cursor });
    all.push(...part.keys);
    if (part.list_complete || part.cursor === undefined) return all;
    cursor = part.cursor;
  }
}

/** The newest first, and the first visuals at the end. */
async function list(store: Store | undefined, files: Files): Promise<Listed[]> {
  const all = store ? await entries(store) : [];
  const gone = new Set(all.filter(({ name }) => name.startsWith(GONE)).map(({ name }) => name.slice(GONE.length)));
  const kept = all.flatMap(({ name, metadata }) => (name.startsWith(KEPT) && isAbout(metadata) ? [{ id: name.slice(KEPT.length), ...metadata }] : []));
  const first: Listed[] = (await (await files("visuals"))?.json()) ?? [];
  // What was deleted a moment ago can still be in the list. Its mark is there too, or a moment later
  const newest = kept.toSorted((a, b) => (a.saved < b.saved ? 1 : -1)).map(({ id, concept, approaches }) => ({ id, concept, approaches }));
  return [...newest, ...first].filter(({ id }) => !gone.has(id));
}

const isAbout = (one: unknown): one is About => typeof one === "object" && one !== null && "concept" in one && "approaches" in one && "saved" in one;

/** For the agent server alone: puts a visual into the store. The same one once more changes nothing. */
export async function save(request: Request, id: string, { VISUALS: store, VISUALS_SAVE_KEY = "" }: Saves): Promise<Response> {
  const key = VISUALS_SAVE_KEY.trim();
  if (key.length < SHORTEST_KEY || !store) return NO_STORE();
  if (!(await same(request.headers.get("Authorization") ?? "", `Bearer ${key}`))) return say({ problem: "This key is wrong." }, 401);
  if (!id) return say({ problem: "There's nothing here." }, 404);
  const text = await upTo(MOST, request);
  if (text === undefined) return say({ problem: "A visual can't be larger than 1 MB." }, 413);
  const about = read(text, id);
  if (!about) return say({ problem: "This isn't a visual with this name." }, 422);
  if (await store.get(`${GONE}${id}`, "stream")) return say({ problem: "This visual was deleted." }, 410);
  await store.put(`${KEPT}${id}`, text, { metadata: about });
  return say({ status: "ok" }, 200);
}

/** Takes as long for a key that is nearly right as for any other. */
async function same(a: string, b: string): Promise<boolean> {
  const [one = new Uint8Array(), other = new Uint8Array()] = await Promise.all([a, b].map(async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))));
  return one.reduce((differs, byte, i) => differs | (byte ^ (other[i] ?? 0)), 0) === 0;
}

/** The text of a request, and nothing if it's longer. It stops reading there, whatever the request says about its length. */
async function upTo(most: number, request: Request): Promise<string | undefined> {
  const parts: Uint8Array[] = [];
  let length = 0;
  for await (const part of request.body ?? []) {
    length += part.length;
    if (length > most) return undefined;
    parts.push(part);
  }
  const all = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return new TextDecoder().decode(all);
}

/** The agent server has checked every rule already, and the app does it again. This only looks if the list can name it. */
function read(text: string, id: string): About | undefined {
  try {
    const visual: { id?: unknown; concept?: unknown; approaches?: { name?: unknown }[] } = JSON.parse(text);
    const names = visual.approaches?.map(({ name }) => name) ?? [];
    if (visual.id !== id || typeof visual.concept !== "string" || names.length === 0 || names.length > 4) return undefined;
    const about = { concept: visual.concept, approaches: names.map(String), saved: new Date().toISOString() };
    // Cloudflare keeps no more than this beside an entry
    return new TextEncoder().encode(JSON.stringify(about)).length > 1024 ? undefined : about;
  } catch {
    return undefined;
  }
}
