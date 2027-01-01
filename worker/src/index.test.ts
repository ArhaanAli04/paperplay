import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeNeon, OWNER, STRANGER } from "../../tests/copy/neon.ts";
import service from "./index.ts";
import { neon as settingsOf } from "./login.ts";

const APP = "https://paperplay.test";
const PAGE = "text/html,application/xhtml+xml,*/*;q=0.8";

const files = new Map([["/", "the app"], ["/visuals.json", "[]"], ["/visuals/route.json", "{}"]]);
const ASSETS = {
  fetch: async ({ pathname }: URL) => new Response(files.get(pathname) ?? "the app", { headers: { "Content-Type": files.has(pathname) && pathname.endsWith(".json") ? "application/json" : "text/html" } }),
};
let NEON: string;
let env: { ASSETS: typeof ASSETS; NEON_AUTH_URL: string; ALLOWED_EMAIL: string };
let neon: Awaited<ReturnType<typeof fakeNeon>>;
let asked: string[];
beforeEach(async () => {
  // The service keeps the keys by their address, so each test has one of its own
  NEON = `https://${crypto.randomUUID()}.neonauth.example.com/neondb/auth`;
  env = { ASSETS, NEON_AUTH_URL: NEON, ALLOWED_EMAIL: OWNER };
  neon = await fakeNeon(NEON);
  asked = [];
  vi.stubGlobal("fetch", (address: string | URL, more?: RequestInit) => {
    const request = new Request(address, more);
    asked.push(`${request.method} ${new URL(request.url).pathname}`);
    return neon.handle(request);
  });
});
afterEach(() => vi.unstubAllGlobals());

interface Ask {
  method?: string;
  accept?: string;
  token?: string;
  cookie?: string;
  origin?: string;
  body?: string;
}
const ask = (path: string, { method = "GET", accept = "*/*", token, cookie, origin, body }: Ask = {}, settings: object = {}) => {
  const headers = new Headers({ Accept: accept });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (cookie) headers.set("Cookie", cookie);
  if (origin) headers.set("Origin", origin);
  return service.fetch(new Request(`${APP}${path}`, { method, headers, ...(body !== undefined && { body }) }), { ...env, ...settings });
};
/** Keeps what the service sets, as a browser does. */
const kept = (answer: Response) => answer.headers.getSetCookie()[0]?.split(";")[0] ?? "";

/** Goes through the whole sign-in, as the app and a person would. */
async function signIn(who: string) {
  const started = await ask("/api/login", { method: "POST", origin: APP, body: JSON.stringify({ back: "/watch/route" }) });
  const { url }: { url: string } = await started.json();
  const google = await neon.handle(new Request(url.replace("/google?", "/google/as?").concat(`&who=${who}`)));
  const back = new URL(google.headers.get("Location") ?? "");
  const cookie = kept(started);
  const verifier = back.searchParams.get("neon_auth_session_verifier") ?? "";
  return { back, cookie, verifier, done: await ask(`/api/session?verifier=${verifier}`, { cookie }) };
}

// ------------------------------------------------ what was there before

test("says that it's there", async () => {
  expect(await (await ask("/api/health")).json()).toEqual({ status: "ok" });
});

test("every page is the app, which knows its pages", async () => {
  for (const path of ["/", "/watch/route", "/mine", "/nowhere"]) expect(await (await ask(path, { accept: PAGE })).text(), path).toBe("the app");
});

test("a file that doesn't exist is said not to exist", async () => {
  expect((await ask("/nothing.json")).status).toBe(404);
  expect((await ask("/watch/route", { method: "POST", accept: PAGE })).status).toBe(404);
});

// ------------------------------------------------ who gets in

test("without a token, everything is closed", async () => {
  for (const path of ["/api", "/api/", "/api/visuals", "/api/visuals/route", "/api/health/more", "/api/login", "/api/session/more", "/api/login/"])
    for (const method of ["GET", "POST", "DELETE"]) {
      if (`${method} ${path}` === "POST /api/login") continue;
      expect((await ask(path, { method, accept: PAGE })).status, `${method} ${path}`).toBe(401);
    }
});

test("the visuals' own files can't be had without the call for them", async () => {
  for (const path of ["/visuals.json", "/visuals/route.json", "/visuals/"]) for (const accept of ["*/*", PAGE]) expect((await ask(path, { accept })).status, path).toBe(404);
});

test("the owner gets the visuals, and only what is one", async () => {
  const token = await neon.token(OWNER);
  for (const path of ["/api/visuals", "/api/visuals/route"]) {
    const answer = await ask(path, { token });
    expect([answer.status, answer.headers.get("Content-Type"), answer.headers.get("Cache-Control")], path).toEqual([200, "application/json", "no-store"]);
  }
  for (const path of ["/api/visuals/nothing", "/api/visuals/../index", "/api/visuals/route/more", "/api/other"]) expect((await ask(path, { token })).status, path).toBe(404);
  expect((await ask("/api/visuals", { token, method: "DELETE" })).status).toBe(404);
});

test("an old token, a changed one, a made-up one, and one of another key are refused", async () => {
  // A key that exists only in the test copy is such another one for the live service
  const other = await fakeNeon(NEON);
  const bad = { old: await neon.token(OWNER, "old"), changed: await neon.token(STRANGER, "changed"), cut: (await neon.token(OWNER)).slice(0, -4), "another key": await other.token(OWNER), nonsense: "a.b.c" };
  for (const [what, token] of Object.entries(bad)) {
    const answer = await ask("/api/visuals", { token });
    expect([answer.status, await answer.json()], what).toEqual([401, { problem: "Sign in first." }]);
  }
});

test("a real token of somebody else is refused, and so is one whose email nobody has checked", async () => {
  for (const token of [await neon.token(STRANGER), await neon.token(OWNER, "unproven")]) expect((await ask("/api/visuals", { token })).status).toBe(403);
});

test("without its settings, or with an unsafe one, nobody gets in", async () => {
  const token = await neon.token(OWNER);
  for (const settings of [{ NEON_AUTH_URL: undefined }, { ALLOWED_EMAIL: undefined }, { ALLOWED_EMAIL: " " }, { NEON_AUTH_URL: NEON.replace("https", "http") }]) {
    for (const path of ["/api/visuals", "/api/session"]) expect((await ask(path, { token }, settings)).status).toBe(503);
    for (const [origin, status] of [[APP, 503], ["https://evil.example", 403]] as const) expect((await ask("/api/login", { method: "POST", origin, body: "{}" }, settings)).status).toBe(status);
  }
  expect(settingsOf({ NEON_AUTH_URL: "http://127.0.0.1.example.com/auth", ALLOWED_EMAIL: OWNER })).toBeUndefined();
  expect(settingsOf({ NEON_AUTH_URL: "http://127.0.0.1:4175/auth/", ALLOWED_EMAIL: " Owner@Example.com " })).toEqual({ base: "http://127.0.0.1:4175/auth", origin: "http://127.0.0.1:4175", owner: OWNER });
});

// ------------------------------------------------ the sign-in

test("the owner signs in, stays signed in, and gets a fresh token each time", async () => {
  const { back, done } = await signIn(OWNER);
  expect(back.pathname).toBe("/watch/route");
  expect(done.status).toBe(200);
  const said: { email: string; token: string; seconds: number } = await done.json();
  expect(said.email).toBe(OWNER);
  expect(said.seconds).toBeGreaterThan(890);
  expect(said.seconds).toBeLessThanOrEqual(900);
  expect((await ask("/api/visuals", { token: said.token })).status).toBe(200);
  // The app asks again before the token ends, and only has its cookie for that
  const later = await ask("/api/session", { cookie: kept(done) });
  expect(later.status).toBe(200);
  expect(await later.json()).toMatchObject({ email: OWNER });
});

test("the cookie is only for this address, and no script can read it", async () => {
  const { done } = await signIn(OWNER);
  const [line = ""] = done.headers.getSetCookie();
  expect(line).toMatch(/^__Host-paperplay=[^;]+; Path=\/; Max-Age=604800; HttpOnly; SameSite=Lax; Secure$/);
  expect(line).not.toContain("Domain");
});

test("somebody else is signed out again at once", async () => {
  const { done } = await signIn(STRANGER);
  expect([done.status, await done.json()]).toEqual([403, { problem: "This account can't open PaperPlay." }]);
  expect(done.headers.getSetCookie()[0]).toContain("Max-Age=0");
  expect(asked).toContain("POST /neondb/auth/sign-out");
});

test("a sign-in can't be ended by another browser, and not twice", async () => {
  const { verifier, cookie } = await signIn(OWNER);
  expect((await ask(`/api/session?verifier=${verifier}`)).status).toBe(401);
  expect((await ask(`/api/session?verifier=${verifier}`, { cookie })).status).toBe(401);
  expect((await ask("/api/session?verifier=made-up", { cookie })).status).toBe(401);
});

test("after signing out, the cookie is worth nothing", async () => {
  const cookie = kept((await signIn(OWNER)).done);
  const out = await ask("/api/logout", { method: "POST", origin: APP, cookie });
  expect([out.status, out.headers.getSetCookie()[0]?.includes("Max-Age=0")]).toEqual([200, true]);
  expect((await ask("/api/session", { cookie })).status).toBe(401);
});

test("another page can't start or end a sign-in", async () => {
  for (const path of ["/api/login", "/api/logout"]) for (const origin of ["https://evil.example", "null", undefined]) expect((await ask(path, { method: "POST", body: "{}", ...(origin && { origin }) })).status, `${path} ${origin}`).toBe(403);
  expect(asked).toEqual([]);
});

test("nobody is sent anywhere but to Google and back to a page of the app", async () => {
  for (const back of ["https://evil.example", "//evil.example", "/\\evil.example", "/?a=b", "", 7]) {
    const started = await ask("/api/login", { method: "POST", origin: APP, body: JSON.stringify({ back }) });
    const { url }: { url: string } = await started.json();
    const google = await neon.handle(new Request(url.replace("/google?", "/google/as?").concat(`&who=${OWNER}`)));
    expect(new URL(google.headers.get("Location") ?? "").pathname, String(back)).toBe("/");
    expect(new URL(google.headers.get("Location") ?? "").origin, String(back)).toBe(APP);
  }
  vi.stubGlobal("fetch", async () => Response.json({ url: "https://evil.example/google" }));
  expect((await ask("/api/login", { method: "POST", origin: APP, body: "{}" })).status).toBe(502);
});

test("a changed cookie brings nothing to Neon that it wouldn't have sent", async () => {
  const sent: (string | null)[] = [];
  vi.stubGlobal("fetch", async (address: string, more?: RequestInit) => {
    sent.push(new Request(address, more).headers.get("Cookie"));
    return Response.json(null);
  });
  const jar = [["other", "1"], ["__Secure-neon-auth.session_token", "a; b=c"], ["__Secure-neon-auth.session_token", "good"], "x"];
  await ask("/api/session", { cookie: `__Host-paperplay=${encodeURIComponent(JSON.stringify(jar))}` });
  expect(sent).toEqual(["__Secure-neon-auth.session_token=good"]);
  for (const inside of ["%7B", "%ZZ", "null", ""]) expect((await ask("/api/session", { cookie: `__Host-paperplay=${inside}` })).status).toBe(401);
});

test("while Neon is away, it says so, and nobody is signed out", async () => {
  const cookie = kept((await signIn(OWNER)).done);
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("nobody is there")));
  const answer = await ask("/api/session", { cookie });
  expect([answer.status, answer.headers.getSetCookie()]).toEqual([502, []]);
  for (const status of [500, 503, 429]) {
    vi.stubGlobal("fetch", async () => new Response("oh no", { status }));
    expect((await ask("/api/session", { cookie })).status).toBe(502);
  }
});
