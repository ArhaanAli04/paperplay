/**
 * The login, for one person. The app only talks to this service, and this service talks to Neon Auth, which does the
 * sign-in with Google. So the cookie of the sign-in belongs to the app's own address. Safari on a phone would throw away
 * one that comes from Neon's address.
 *
 * Neon gives a signed token for each session, good for 15 minutes. Every call for the owner's things needs it, and here
 * it's checked each time: its signature, its end, who made it, and the email in it. agents/paperplay_agents/login.py does
 * the same on the agent server.
 */
import { createRemoteJWKSet, type JWTPayload, jwtVerify } from "jose";
import { say } from "./say.ts";

export interface Settings {
  NEON_AUTH_URL?: string;
  ALLOWED_EMAIL?: string;
}

const NOBODY = () => say({ problem: "Sign in first." }, 401);
const SOMEBODY_ELSE = () => say({ problem: "This account can't open PaperPlay." }, 403);
const NOT_SET_UP = () => say({ problem: "Signing in isn't set up yet." }, 503);
const NEON_IS_AWAY = () => say({ problem: "Signing in can't be checked right now. Try again in a moment." }, 502);

/** In seconds, because two clocks are never quite the same. */
const LEEWAY = 30;
/** How long Neon may take for an answer, in milliseconds. */
const LONGEST = 10_000;
/** So long the browser keeps the sign-in, in seconds. Neon ends it earlier if it wants to. */
const WEEK = 7 * 24 * 3600;
/** Neon's own cookies that matter. Any other one is left out. */
const NEONS = /^__Secure-neon-auth\.(session_token|session_challenge|session_challange)$/;
/** Where Google sends people back to: a page of the app, and never another address. */
const PAGE = /^\/(?:[a-z0-9-]+\/?)*$/;

/** The address of Neon Auth, if it's a safe one. Only the test copy has its own sign-in, on the same computer. */
export function neon({ NEON_AUTH_URL = "", ALLOWED_EMAIL = "" }: Settings): { base: string; origin: string; owner: string } | undefined {
  const owner = ALLOWED_EMAIL.trim().toLowerCase();
  if (!owner || !URL.canParse(NEON_AUTH_URL)) return undefined;
  const { protocol, hostname, origin, pathname } = new URL(NEON_AUTH_URL);
  if (protocol !== "https:" && !(protocol === "http:" && hostname === "127.0.0.1")) return undefined;
  return { base: `${origin}${pathname.replace(/\/+$/, "")}`, origin, owner };
}

/** Neon's public keys. They're fetched once, and again when a token names one that isn't among them, at most twice a minute. */
const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
function keysOf(base: string) {
  const old = keys.get(base);
  if (old) return old;
  const made = createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`), { timeoutDuration: LONGEST, cooldownDuration: 30_000 });
  keys.set(base, made);
  return made;
}

/** Who a token belongs to, or the answer for whoever sent it. */
async function read(token: string, settings: Settings): Promise<{ email: string; until: number } | Response> {
  const there = neon(settings);
  if (!there) return NOT_SET_UP();
  let claims: JWTPayload;
  try {
    ({ payload: claims } = await jwtVerify(token, keysOf(there.base), {
      algorithms: ["EdDSA"],
      issuer: there.origin,
      audience: there.origin,
      clockTolerance: LEEWAY,
      requiredClaims: ["exp", "iat", "sub"],
    }));
  } catch (problem) {
    // Neon didn't answer, or it isn't a good token. What exactly is wrong with it, nobody is told
    const code = problem instanceof Error && "code" in problem ? problem.code : undefined;
    return typeof code === "string" && code.startsWith("ERR_J") && code !== "ERR_JWKS_TIMEOUT" ? NOBODY() : NEON_IS_AWAY();
  }
  const { email, emailVerified, exp = 0 } = claims;
  // A real token isn't enough, because anybody can have an account there. And Neon has to know that the email is theirs
  if (typeof email !== "string" || email.trim().toLowerCase() !== there.owner || emailVerified !== true) return SOMEBODY_ELSE();
  return { email, until: exp };
}

/** For every call to the owner's things: nothing if it's the owner, or the answer that refuses. */
export async function refuses(request: Request, settings: Settings): Promise<Response | undefined> {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return neon(settings) ? NOBODY() : NOT_SET_UP();
  const who = await read(token, settings);
  return who instanceof Response ? who : undefined;
}

// ------------------------------------------------ the cookie

/** The prefix makes the browser keep it for this one address. It needs a safe connection, which the test copy doesn't have. */
const nameFor = ({ protocol }: URL) => (protocol === "https:" ? "__Host-paperplay" : "paperplay");

/** Neon's cookies, all in one of our own. No script can read it, and no other page can send it along. */
function cookie(address: URL, jar: Map<string, string>): string {
  const inside = encodeURIComponent(JSON.stringify([...jar]));
  return `${nameFor(address)}=${inside}; Path=/; Max-Age=${jar.size > 0 ? WEEK : 0}; HttpOnly; SameSite=Lax${address.protocol === "https:" ? "; Secure" : ""}`;
}

function jarOf(request: Request): Map<string, string> {
  const name = nameFor(new URL(request.url));
  const found = (request.headers.get("Cookie") ?? "").split(/;\s*/).find((one) => one.startsWith(`${name}=`));
  try {
    const inside: unknown = JSON.parse(decodeURIComponent(found?.slice(name.length + 1) ?? "[]"));
    const pairs = Array.isArray(inside) ? inside.filter((one): one is [string, string] => Array.isArray(one) && one.length === 2 && one.every((part) => typeof part === "string")) : [];
    // Somebody may have changed it, so only what Neon would send goes back there
    return new Map(pairs.filter(([key, value]) => NEONS.test(key) && /^[\w%.~+/=-]{1,2000}$/.test(value)));
  } catch {
    return new Map();
  }
}

/** One question to Neon Auth, with the cookies that it set before. What it sets now goes into the jar. */
async function ask(base: string, path: string, request: Request, jar: Map<string, string>, body?: object): Promise<Response> {
  const headers = new Headers({ Origin: new URL(request.url).origin, Accept: "application/json" });
  if (jar.size > 0) headers.set("Cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
  if (body) headers.set("Content-Type", "application/json");
  const answer = await fetch(`${base}${path}`, {
    method: body ? "POST" : "GET",
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(LONGEST),
    ...(body && { body: JSON.stringify(body) }),
  });
  for (const line of answer.headers.getSetCookie()) {
    const [pair = "", ...rules] = line.split(/;\s*/);
    const at = pair.indexOf("=");
    const [name, value] = [pair.slice(0, at).trim(), pair.slice(at + 1).trim()];
    if (!NEONS.test(name)) continue;
    const ended = value === "" || rules.some((rule) => /^max-age=(0|-\d+)$/i.test(rule));
    if (ended) jar.delete(name);
    else jar.set(name, value);
  }
  return answer;
}

// ------------------------------------------------ the three calls

/** Starts a sign-in: gives the address at Google where the app goes next. */
async function start(request: Request, base: string, origin: string): Promise<Response> {
  const here = new URL(request.url);
  const wanted: unknown = await request.json().catch(() => undefined);
  const back = typeof wanted === "object" && wanted && "back" in wanted ? String(wanted.back) : "/";
  const jar = new Map<string, string>();
  const callbackURL = `${here.origin}${PAGE.test(back) ? back : "/"}`;
  const answer = await ask(base, "/sign-in/social", request, jar, { provider: "google", callbackURL, errorCallbackURL: callbackURL, disableRedirect: true });
  const said: unknown = answer.ok ? await answer.json() : undefined;
  const url = typeof said === "object" && said && "url" in said && typeof said.url === "string" && URL.canParse(said.url) ? new URL(said.url) : undefined;
  // Only to Google, or to Neon itself. Whatever else stands there, nobody is sent to it
  if (!url || ![origin, "https://accounts.google.com"].includes(url.origin)) return NEON_IS_AWAY();
  return say({ url: url.href }, 200, { "Set-Cookie": cookie(here, jar) });
}

/** Who is signed in, with a fresh token. After Google, the address has a "verifier", which ends the sign-in. */
async function session(request: Request, settings: Settings, base: string): Promise<Response> {
  const here = new URL(request.url);
  const jar = jarOf(request);
  const verifier = here.searchParams.get("verifier");
  if (jar.size === 0) return NOBODY();
  const answer = await ask(base, `/get-session${verifier ? `?neon_auth_session_verifier=${encodeURIComponent(verifier)}` : ""}`, request, jar);
  // Too many questions, or a problem there. That's no reason to sign anybody out
  if (answer.status >= 500 || answer.status === 429) return NEON_IS_AWAY();
  const token = answer.ok ? answer.headers.get("set-auth-jwt") : null;
  // No session, or one that has ended
  if (!token) return say({ problem: "Sign in first." }, 401, { "Set-Cookie": cookie(here, new Map()) });
  const who = await read(token, settings);
  if (who instanceof Response) {
    // Somebody else isn't kept signed in, so that the next try can be with another account
    if (who.status === 403) await end(request, base);
    if (who.status === 403) who.headers.set("Set-Cookie", cookie(here, new Map()));
    return who;
  }
  // How long it's still good, and not until when, because the clock of a phone may be wrong
  const seconds = Math.floor(who.until - Date.now() / 1000);
  return say({ email: who.email, seconds, token }, 200, { "Set-Cookie": cookie(here, jar) });
}

/** Signs out at Neon too. If that fails, this browser has forgotten it all the same. */
async function end(request: Request, base: string): Promise<Response> {
  await ask(base, "/sign-out", request, jarOf(request), {}).catch(() => undefined);
  return say({ status: "out" }, 200, { "Set-Cookie": cookie(new URL(request.url), new Map()) });
}

/** The calls of the login itself. Nobody has to be signed in for them. Nothing, if it's another call. */
export async function login(request: Request, settings: Settings): Promise<Response | undefined> {
  const { pathname, origin } = new URL(request.url);
  const call = `${request.method} ${pathname}`;
  if (!["POST /api/login", "GET /api/session", "POST /api/logout"].includes(call)) return undefined;
  // Another page may not start or end a sign-in here
  if (request.method === "POST" && request.headers.get("Origin") !== origin) return say({ problem: "This only works in PaperPlay." }, 403);
  const there = neon(settings);
  if (!there) return NOT_SET_UP();
  try {
    if (pathname === "/api/login") return await start(request, there.base, there.origin);
    return await (pathname === "/api/session" ? session(request, settings, there.base) : end(request, there.base));
  } catch {
    return NEON_IS_AWAY();
  }
}
