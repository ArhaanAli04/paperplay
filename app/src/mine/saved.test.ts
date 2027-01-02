import { beforeEach, expect, test, vi } from "vitest";
import { files } from "../../first-visuals.ts";
import { signOut, start } from "../login/session.ts";
import { deleteVisual, known, loadList, loadNew, loadVisual } from "./saved.ts";

const made = files();
let copies: Map<string, string>;
let online: (address: string, how?: string) => Promise<Response>;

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
  vi.stubGlobal("fetch", (address: string, { headers, method }: RequestInit = {}) => {
    if (address === "/api/session") return online === gone ? gone() : Promise.resolve(Response.json({ email: "owner@example.com", seconds: 900, token: "good" }));
    if (address === "/api/logout") return Promise.resolve(Response.json({}));
    return new Headers(headers).get("Authorization") === "Bearer good" ? online(address, method) : Promise.resolve(Response.json({ problem: "Sign in first." }, { status: 401 }));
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
  // What a test has made or deleted is nothing for the next one
  vi.unstubAllEnvs();
  await signOut();
  localStorage.setItem("signed-in", "owner@example.com");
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

// ------------------------------------------------ what the agent server has just made, and what is deleted

const AGENTS = "https://agents.test";
const NEW = { id: "shortest-route-0c5b6f0e", concept: "Shortest route", approaches: ["Dijkstra", "A*"] };
const text = JSON.stringify({ ...JSON.parse(made.get("visuals/route.json") ?? ""), id: NEW.id });
/** The store doesn't have the new one yet, and the agent server does. "asked" has every question. */
function justMade(asked: string[] = []): string[] {
  vi.stubEnv("VITE_AGENTS_ADDRESS", AGENTS);
  online = (address, how = "GET") => {
    asked.push(`${how} ${address}`);
    if (how === "DELETE") return Promise.resolve(Response.json({ status: "ok" }));
    if (address === `${AGENTS}/visuals`) return Promise.resolve(Response.json([NEW]));
    if (address === `${AGENTS}/visuals/${NEW.id}`) return Promise.resolve(new Response(text));
    return address.startsWith(AGENTS) ? Promise.resolve(Response.json({ problem: "no" }, { status: 404 })) : served(address);
  };
  return asked;
}
const ids = async (loads = loadList) => {
  const list = await loads();
  return list.ok ? list.value.map(({ id }) => id) : list.why;
};
const OLD = ["route", "next-word", "birds"];

test("a new visual opens from the agent server, and is the first in the list, until the store has it", async () => {
  const asked = justMade();
  expect((await loadVisual(NEW.id, true)).ok).toBe(true);
  expect(asked).toEqual([`GET ${AGENTS}/visuals/${NEW.id}`]);
  // At once, without asking the agent server again
  expect(await ids()).toEqual([NEW.id, ...OLD]);
  // On another device, or after a new start
  await signOut();
  localStorage.setItem("signed-in", "owner@example.com");
  await start();
  expect(await ids()).toEqual(OLD);
  expect(await ids(loadNew)).toEqual([NEW.id, ...OLD]);
  expect((await loadVisual(NEW.id)).ok).toBe(true);
  // Once the store has it, it's there once
  online = (address) => (address === "/api/visuals" ? Promise.resolve(Response.json([NEW])) : served(address));
  expect(await ids()).toEqual([NEW.id]);
  // It was kept, so it opens without the internet too
  online = gone;
  expect((await loadVisual(NEW.id)).ok).toBe(true);
});

test("an agent server that sleeps holds nothing up", async () => {
  justMade();
  const awake = online;
  online = (address, how) => (address.startsWith(AGENTS) ? gone() : awake(address, how));
  expect(await ids()).toEqual(OLD);
  expect(await loadNew()).toEqual({ ok: false, why: "missing" });
  expect((await loadVisual("route", true)).ok).toBe(true);
  expect(await loadVisual("nothing")).toEqual({ ok: false, why: "missing" });
});

test("what is deleted is gone everywhere, also while the store still shows it", async () => {
  const asked = justMade();
  await loadList();
  await loadVisual("route");
  await loadVisual(NEW.id, true);
  expect(await deleteVisual("route")).toBeUndefined();
  expect(await deleteVisual(NEW.id)).toBeUndefined();
  // The agent server is only woken for one that it may save again
  expect(asked.filter((one) => one.startsWith("DELETE"))).toEqual(["DELETE /api/visuals/route", `DELETE /api/visuals/${NEW.id}`, `DELETE ${AGENTS}/visuals/${NEW.id}`]);
  const left = ["next-word", "birds"];
  expect([known.list?.map(({ id }) => id), known.visuals.has("route")]).toEqual([left, false]);
  expect(await ids()).toEqual(left);
  expect(await ids(loadNew)).toEqual(left);
  for (const id of ["route", NEW.id]) expect(await loadVisual(id)).toEqual({ ok: false, why: "missing" });
  online = gone;
  expect(await ids()).toEqual(left);
  expect([...copies.keys()]).toEqual(["/api/visuals"]);
});

test("without the internet or with a broken store, nothing is deleted, and the app says why", async () => {
  await loadList();
  await loadVisual("route");
  online = gone;
  expect(await deleteVisual("route")).toBe("offline");
  online = (address, how) => (how === "DELETE" ? Promise.resolve(Response.json({ problem: "no" }, { status: 503 })) : served(address));
  expect(await deleteVisual("route")).toBe("broken");
  expect(await ids()).toEqual(OLD);
  expect((await loadVisual("route")).ok).toBe(true);
});
