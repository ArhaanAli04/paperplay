import { beforeEach, expect, test, vi } from "vitest";
import { files } from "../../first-visuals.ts";
import { signOut, start } from "../login/session.ts";
import { known, loadList, loadVisual } from "./saved.ts";

const made = files();
let copies: Map<string, string>;
let online: (address: string) => Promise<Response>;

const served = (address: string) => {
  const text = made.get(`${address.slice("/api/".length)}.json`);
  return Promise.resolve(text === undefined ? new Response("nothing", { status: 404 }) : new Response(text));
};
const gone = () => Promise.reject(new TypeError("no internet"));

beforeEach(async () => {
  copies = new Map();
  online = served;
  const kept = new Map([["signed-in", "owner@example.com"]]);
  vi.stubGlobal("localStorage", { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, value: string) => kept.set(name, value), removeItem: (name: string) => kept.delete(name) });
  vi.stubGlobal("location", { href: "https://app.test/", pathname: "/" });
  vi.stubGlobal("fetch", (address: string, { headers }: { headers?: Record<string, string> } = {}) => {
    if (address === "/api/session") return online === gone ? gone() : Promise.resolve(Response.json({ email: "owner@example.com", until: Date.now() / 1000 + 900, token: "good" }));
    if (address === "/api/logout") return Promise.resolve(Response.json({}));
    return headers?.Authorization === "Bearer good" ? online(address) : Promise.resolve(Response.json({ problem: "Sign in first." }, { status: 401 }));
  });
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (address: string) => (copies.has(address) ? new Response(copies.get(address)) : undefined),
      put: async (address: string, answer: Response) => void copies.set(address, await answer.text()),
      delete: async (address: string) => copies.delete(address),
    }),
    delete: async () => {
      copies.clear();
      return true;
    },
  });
  await start();
});

test("the list names three visuals, and each one is a complete, checked file", async () => {
  const list = await loadList();
  if (!list.ok) throw new Error(list.why);
  expect(list.value.map(({ id }) => id)).toEqual(["route", "next-word", "birds"]);
  for (const { id, concept, approaches } of list.value) {
    const visual = await loadVisual(id);
    if (!visual.ok) throw new Error(visual.why);
    expect(visual.value).toMatchObject({ id, concept, public: true });
    expect(visual.value.approaches.map(({ name }) => name)).toEqual(approaches);
  }
});

test("without the internet, only what was opened before still opens", async () => {
  await loadVisual("route");
  online = gone;
  expect((await loadVisual("route")).ok).toBe(true);
  expect(await loadVisual("birds")).toEqual({ ok: false, why: "offline" });
});

test("a server with a problem is no reason not to open a copy", async () => {
  await loadVisual("route");
  online = () => Promise.resolve(new Response("oh no", { status: 500 }));
  expect((await loadVisual("route")).ok).toBe(true);
  expect(await loadVisual("birds")).toEqual({ ok: false, why: "broken" });
});

test("a visual that was taken away doesn't open from its copy", async () => {
  await loadVisual("route");
  online = () => Promise.resolve(new Response("gone", { status: 404 }));
  expect(await loadVisual("route")).toEqual({ ok: false, why: "missing" });
  online = gone;
  expect(await loadVisual("route")).toEqual({ ok: false, why: "offline" });
});

test("a broken file is said to be broken, and never kept", async () => {
  online = () => Promise.resolve(new Response(`{"version":1}`));
  expect(await loadVisual("route")).toEqual({ ok: false, why: "broken" });
  expect(await loadList()).toEqual({ ok: false, why: "broken" });
  expect(copies.size).toBe(0);
});

test("a browser that keeps nothing still shows everything", async () => {
  vi.stubGlobal("caches", { open: () => Promise.reject(new Error("private")) });
  expect((await loadVisual("route")).ok).toBe(true);
});

test("whoever signs out leaves nothing behind, not even from a call that was on its way", async () => {
  await loadList();
  await loadVisual("route");
  expect([copies.size, known.visuals.size > 0]).toEqual([2, true]);
  let arrives: (answer: Response) => void = () => undefined;
  online = () => new Promise((done) => (arrives = done));
  const late = loadVisual("birds");
  await vi.waitFor(() => expect(arrives.length).toBe(1));
  await signOut();
  arrives(await served("/api/visuals/birds"));
  await late;
  expect([copies.size, known.visuals.size, known.list]).toEqual([0, 0, undefined]);
  // And without a sign-in, nothing is asked for
  expect(await loadVisual("route")).toEqual({ ok: false, why: "offline" });
});
