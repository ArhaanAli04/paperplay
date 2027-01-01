import { beforeEach, expect, test, vi } from "vitest";

/** A fresh start of the app, with what the device remembers and with the address it was opened at. */
async function opened({ remembers, address = "https://app.test/" }: { remembers?: string; address?: string } = {}) {
  vi.resetModules();
  const kept = new Map(remembers ? [["signed-in", remembers]] : []);
  const place = { href: address, pathname: new URL(address).pathname, search: new URL(address).search };
  const replaced: string[] = [];
  vi.stubGlobal("localStorage", { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, value: string) => kept.set(name, value), removeItem: (name: string) => kept.delete(name) });
  vi.stubGlobal("location", place);
  vi.stubGlobal("history", { replaceState: (_: unknown, __: unknown, to: string) => replaced.push(to) });
  return { ...(await import("./session.ts")), kept, replaced };
}

let asked: string[];
let answer: () => Promise<Response>;
let count: number;
const good = (minutes = 15) => () => Promise.resolve(Response.json({ email: "owner@example.com", seconds: minutes * 60, token: `token ${++count}` }));
const says = (status: number) => () => Promise.resolve(Response.json({ problem: "No." }, { status }));
const gone = () => Promise.reject(new TypeError("no internet"));

beforeEach(() => {
  asked = [];
  count = 0;
  answer = good();
  vi.stubGlobal("fetch", (address: string) => {
    asked.push(address);
    return answer();
  });
});

test("a device that remembers nobody shows the sign-in, and asks nobody", async () => {
  const app = await opened();
  await app.start();
  expect([app.current(), asked, await app.token()]).toEqual([{ state: "out" }, [], undefined]);
});

test("one that remembers the owner is open at once, also without the internet", async () => {
  answer = gone;
  const app = await opened({ remembers: "owner@example.com" });
  const started = app.start();
  expect(app.current()).toEqual({ state: "in", email: "owner@example.com" });
  await started;
  expect(app.current()).toEqual({ state: "in", email: "owner@example.com" });
  expect(await app.token()).toBeUndefined();
  // And it works again by itself once the internet is back
  answer = good();
  expect(await app.token()).toBe("token 1");
});

test("coming back from Google ends the sign-in, and nothing of it stays in the address", async () => {
  const app = await opened({ address: "https://app.test/watch/route?neon_auth_session_verifier=once%2Bonly" });
  const started = app.start();
  expect([app.current(), app.replaced]).toEqual([{ state: "asking" }, ["/watch/route"]]);
  await started;
  expect(asked).toEqual(["/api/session?verifier=once%2Bonly"]);
  expect([app.current(), app.kept.get("signed-in")]).toEqual([{ state: "in", email: "owner@example.com" }, "owner@example.com"]);
  expect(JSON.stringify([...app.kept])).not.toContain("token");
});

test("a sign-in that Google or Neon ended says so", async () => {
  const app = await opened({ address: "https://app.test/?error=access_denied", remembers: "owner@example.com" });
  await app.start();
  expect([app.current(), app.replaced, asked]).toEqual([{ state: "out", why: "again" }, ["/"], []]);
});

test.each([[401, "again"], [403, "stranger"], [503, "closed"], [502, "broken"]] as const)("after Google, an answer of %i means: %s", async (status, why) => {
  answer = says(status);
  const app = await opened({ address: "https://app.test/?neon_auth_session_verifier=a" });
  await app.start();
  expect([app.current(), app.kept.size]).toEqual([{ state: "out", why }, 0]);
});

test("many calls at once ask for one token, and it's used until a minute before its end", async () => {
  const app = await opened({ remembers: "owner@example.com" });
  const all = await Promise.all([app.start().then(app.token), app.token(), app.token()]);
  expect([all, asked.length]).toEqual([["token 1", "token 1", "token 1"], 1]);
  answer = good(0.9);
  await app.refused();
  expect([await app.token(), await app.token()]).toEqual(["token 3", "token 4"]);
});

test("the owner is signed out when the service says so, and by nobody else", async () => {
  const app = await opened({ remembers: "owner@example.com" });
  const states: string[] = [];
  app.listen(() => states.push(app.current().state));
  await app.start();
  // A hotel's own page, a service with a problem, one without its settings
  for (const other of [() => Promise.resolve(new Response("<h1>Hotel</h1>", { status: 401 })), () => Promise.resolve(Response.json({}, { status: 403 })), says(502), says(503), gone]) {
    answer = other;
    await app.refused();
    expect(app.current().state).toBe("in");
  }
  answer = says(401);
  await app.refused();
  expect([app.current(), app.kept.size, await app.token()]).toEqual([{ state: "out" }, 0, undefined]);
  expect(states).toEqual(["in", "out"]);
});

test("the button goes to where the service says, or says why not", async () => {
  const app = await opened({ address: "https://app.test/watch/birds" });
  const went: string[] = [];
  answer = () => Promise.resolve(Response.json({ url: "https://accounts.example.com/" }));
  await app.signIn((to) => went.push(to));
  expect([went, app.current()]).toEqual([["https://accounts.example.com/"], { state: "out" }]);
  for (const [other, why] of [[says(503), "closed"], [says(502), "broken"], [gone, "offline"], [() => Promise.resolve(new Response("<h1>Hotel</h1>")), "broken"]] as const) {
    answer = other;
    await app.signIn((to) => went.push(to));
    expect(app.current()).toEqual({ state: "out", why });
  }
  expect(went.length).toBe(1);
});

test("signing out counts on this device at once, whether the service can be told or not", async () => {
  const app = await opened({ remembers: "owner@example.com" });
  await app.start();
  answer = gone;
  const out = app.signOut();
  expect([app.current(), app.kept.size]).toEqual([{ state: "out" }, 0]);
  await out;
  expect(asked.at(-1)).toBe("/api/logout");
});

test("signing out while a question is on its way stays signed out", async () => {
  const app = await opened({ remembers: "owner@example.com" });
  let arrives: (answer: Response) => void = () => undefined;
  answer = () => new Promise((done) => (arrives = done));
  const started = app.start();
  const late = arrives;
  answer = () => Promise.resolve(Response.json({}));
  const out = app.signOut();
  late(await good()());
  await Promise.all([started, out]);
  expect([app.current(), app.kept.size, asked]).toEqual([{ state: "out" }, 0, ["/api/session", "/api/logout", "/api/logout"]]);
});
