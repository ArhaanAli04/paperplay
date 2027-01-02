import { beforeEach, expect, test, vi } from "vitest";
import { files as firstFiles } from "../../app/first-visuals.ts";
import { fakeNeon, OWNER, STRANGER } from "../../tests/copy/neon.ts";
import service from "./index.ts";
import type { Store } from "./visuals.ts";

const KEY = "k".repeat(40);
const made = firstFiles();
const ASSETS = {
  fetch: async ({ pathname }: URL) => {
    const text = made.get(pathname.slice(1));
    return new Response(text ?? "the app", { headers: { "Content-Type": text === undefined ? "text/html" : "application/json" } });
  },
};
/** Cloudflare's store, with two entries on each page of its list. */
class Kept implements Store {
  all = new Map<string, { value: string; metadata?: unknown }>();
  get = async (key: string) => new Response(this.all.get(key)?.value ?? null).body ?? (this.all.has(key) ? new Response(" ").body : null);
  put = async (key: string, value: string, more?: { metadata: object }) => void this.all.set(key, { value, ...more });
  delete = async (key: string) => void this.all.delete(key);
  list = async ({ cursor = "0" }: { cursor?: string }) => {
    const [names, from] = [[...this.all.keys()].toSorted(), Number(cursor)];
    const keys = names.slice(from, from + 2).map((name) => ({ name, metadata: this.all.get(name)?.metadata }));
    return from + 2 < names.length ? { keys, list_complete: false, cursor: String(from + 2) } : { keys, list_complete: true };
  };
}

let store: Kept;
let token: string;
let stranger: string;
let env: { ASSETS: typeof ASSETS; NEON_AUTH_URL: string; ALLOWED_EMAIL: string; VISUALS?: Store; VISUALS_SAVE_KEY: string };
beforeEach(async () => {
  const address = `https://${crypto.randomUUID()}.neonauth.example.com/neondb/auth`;
  const neon = await fakeNeon(address);
  vi.stubGlobal("fetch", (to: string | URL, more?: RequestInit) => neon.handle(new Request(to, more)));
  [token, stranger, store] = [await neon.token(OWNER), await neon.token(STRANGER), new Kept()];
  env = { ASSETS, NEON_AUTH_URL: address, ALLOWED_EMAIL: OWNER, VISUALS: store, VISUALS_SAVE_KEY: KEY };
  return () => vi.unstubAllGlobals();
});

const ask = (method: string, path: string, key?: string, body?: string, settings: object = {}) =>
  service.fetch(new Request(`https://paperplay.test/api/visuals${path}`, { method, headers: key === undefined ? {} : { Authorization: `Bearer ${key}` }, ...(body !== undefined && { body }) }), { ...env, ...settings });
/** A real visual with another name. */
const visual = (id: string, more: object = {}): string => JSON.stringify({ ...JSON.parse(made.get("visuals/route.json") ?? ""), id, ...more });
const listed = async (): Promise<string[]> => {
  const all: { id: string }[] = await (await ask("GET", "", token)).json();
  return all.map(({ id }) => id);
};
const FIRST = ["route", "next-word", "birds"];

test("what the agent server saves, the owner finds first in the list, and opens", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  for (const [i, id] of ["sorting-1", "cache-2", "sorting-3"].entries()) {
    vi.setSystemTime(new Date(2027, 0, 3, 10, i));
    expect((await ask("PUT", `/${id}`, KEY, visual(id, { concept: `Visual ${i}` }))).status).toBe(200);
  }
  vi.useRealTimers();
  const answer = await ask("GET", "", token);
  const all: unknown[] = await answer.json();
  expect(all[0]).toEqual({ id: "sorting-3", concept: "Visual 2", approaches: ["Dijkstra", "A*"] });
  expect(await listed()).toEqual(["sorting-3", "cache-2", "sorting-1", ...FIRST]);
  const one = await ask("GET", "/cache-2", token);
  expect([one.status, one.headers.get("Content-Type"), one.headers.get("Cache-Control")]).toEqual([200, "application/json", "no-store"]);
  expect(await one.text()).toBe(visual("cache-2", { concept: "Visual 1" }));
});

test("only the agent server's key saves, and it opens nothing else", async () => {
  for (const key of [undefined, "", "k", `${KEY}k`, KEY.slice(1), KEY.toUpperCase(), token]) expect((await ask("PUT", "/mine", key, visual("mine"))).status, key).toBe(401);
  expect(store.all.size).toBe(0);
  for (const [method, path] of [["GET", ""], ["GET", "/route"], ["DELETE", "/route"]] as const) expect((await ask(method, path, KEY)).status, method).toBe(401);
  // Without a good key of its own, or without the store, the service saves nothing at all
  for (const settings of [{ VISUALS_SAVE_KEY: "" }, { VISUALS_SAVE_KEY: undefined }, { VISUALS_SAVE_KEY: "short" }, { VISUALS: undefined }]) expect((await ask("PUT", "/mine", KEY, visual("mine"), settings)).status).toBe(503);
  expect((await ask("PUT", "/mine", "", visual("mine"), { VISUALS_SAVE_KEY: "" })).status).toBe(503);
});

test("nobody but the owner sees, opens or deletes", async () => {
  await ask("PUT", "/mine", KEY, visual("mine"));
  for (const [key, status] of [[undefined, 401], ["a.b.c", 401], [stranger, 403]] as const)
    for (const [method, path] of [["GET", ""], ["GET", "/mine"], ["DELETE", "/mine"]] as const) expect((await ask(method, path, key)).status, `${method} ${path}`).toBe(status);
  expect(await listed()).toContain("mine");
});

test("a visual over 1 MB isn't taken, and neither is anything that isn't one", async () => {
  const large = visual("mine", { concept: "x".repeat(1_000_000) });
  expect((await ask("PUT", "/mine", KEY, large)).status).toBe(413);
  for (const text of ["", "{", "null", "[]", "{}", visual("another"), visual("mine", { approaches: [] }), visual("mine", { concept: 7 }), visual("mine", { concept: "x".repeat(2000) })]) expect((await ask("PUT", "/mine", KEY, text)).status, text.slice(0, 60)).toBe(422);
  for (const path of ["", "/", "/Mine", "/mine/more", `/${"x".repeat(81)}`]) expect((await ask("PUT", path, KEY, visual("mine"))).status, path).not.toBe(200);
  expect(store.all.size).toBe(0);
});

test("what the owner deletes is gone, and nothing brings it back", async () => {
  await ask("PUT", "/mine", KEY, visual("mine"));
  // One that was saved, and one of the first three, which are files
  for (const id of ["mine", "route"]) {
    expect((await ask("DELETE", `/${id}`, token)).status).toBe(200);
    expect((await ask("GET", `/${id}`, token)).status).toBe(404);
    // A second time does no harm
    expect((await ask("DELETE", `/${id}`, token)).status).toBe(200);
  }
  expect(await listed()).toEqual(["next-word", "birds"]);
  expect((await ask("PUT", "/mine", KEY, visual("mine"))).status).toBe(410);
  expect(await listed()).toEqual(["next-word", "birds"]);
  expect((await ask("DELETE", "", token)).status).toBe(404);
});

test("until the store is there, the first visuals open, and nothing can be deleted", async () => {
  const without = { VISUALS: undefined };
  expect(await (await ask("GET", "", token, undefined, without)).json()).toHaveLength(3);
  expect((await ask("GET", "/birds", token, undefined, without)).status).toBe(200);
  expect((await ask("DELETE", "/birds", token, undefined, without)).status).toBe(503);
});
