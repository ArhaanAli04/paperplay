/**
 * Stands in for Neon Auth and for Google in the tests, because no test can sign in as the owner. It answers like the real
 * one, and signs with a key that it makes when it starts. So the key is gone when the test ends, and no real server knows it.
 *
 * As a program, it's the sign-in of the test copy:  node tests/copy/neon.ts [port]
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

export const OWNER = "owner@example.com";
export const STRANGER = "stranger@example.com";
const DAY = 24 * 3600;
const PREFIX = "__Secure-neon-auth.";

const cookies = (request: Request) => new Map((request.headers.get("Cookie") ?? "").split(/;\s*/).map((one) => [one.slice(0, one.indexOf("=")), one.slice(one.indexOf("=") + 1)] as const));
const set = (name: string, value: string, age = 7 * DAY) => `${PREFIX}${name}=${value}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`;
const html = (body: string) => new Response(`<!doctype html><title>Not Google</title>${body}`, { headers: { "Content-Type": "text/html" } });

/** What may be wrong with a token. "good" is a real one for this person. */
export const KINDS = ["good", "old", "changed", "unproven"] as const;
export type Kind = (typeof KINDS)[number];

export async function fakeNeon(address: string) {
  const { origin, pathname: base } = new URL(address);
  const { publicKey, privateKey } = await generateKeyPair("Ed25519", { extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), alg: "EdDSA", kid: crypto.randomUUID() };
  const begun = new Map<string, { back: string; who?: string }>();
  const verifiers = new Map<string, string>();
  const sessions = new Map<string, string>();

  async function token(email: string, kind: Kind = "good"): Promise<string> {
    const now = Math.floor(Date.now() / 1000) - (kind === "old" ? 3600 : 0);
    const made = await new SignJWT({ id: email, email, emailVerified: kind !== "unproven", role: "authenticated" })
      .setProtectedHeader({ alg: "EdDSA", kid: jwk.kid })
      .setSubject(email)
      .setIssuer(origin)
      .setAudience(origin)
      .setIssuedAt(now)
      .setExpirationTime(now + 900)
      .sign(privateKey);
    if (kind !== "changed") return made;
    const [head, body = "", signature] = made.split(".");
    const claims: object = JSON.parse(Buffer.from(body, "base64url").toString());
    return [head, Buffer.from(JSON.stringify({ ...claims, email: OWNER })).toString("base64url"), signature].join(".");
  }

  async function handle(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    const jar = cookies(request);
    const path = pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : undefined;
    if (path === "/.well-known/jwks.json") return Response.json({ keys: [jwk] });
    if (path && request.method === "POST" && !request.headers.get("Origin")) return Response.json({ code: "MISSING_ORIGIN" }, { status: 400 });
    if (path === "/sign-in/social" && request.method === "POST") {
      const { provider, callbackURL }: { provider: string; callbackURL: string } = await request.json();
      if (provider !== "google" || new URL(callbackURL).origin !== request.headers.get("Origin")) return Response.json({ code: "INVALID_CALLBACK_URL" }, { status: 403 });
      const state = crypto.randomUUID();
      begun.set(state, { back: callbackURL });
      return Response.json({ url: `${origin}/google?state=${state}`, redirect: false }, { headers: { "Set-Cookie": set("session_challenge", state, 600) } });
    }
    if (path === "/get-session") {
      const headers = new Headers();
      const verifier = searchParams.get("neon_auth_session_verifier");
      let session = jar.get(`${PREFIX}session_token`);
      if (verifier) {
        // Only the browser that began the sign-in can end it, and only once
        const state = verifiers.get(verifier);
        if (!state || state !== jar.get(`${PREFIX}session_challenge`)) return Response.json({ code: "INVALID_VERIFIER" }, { status: 401 });
        verifiers.delete(verifier);
        session = crypto.randomUUID();
        sessions.set(session, begun.get(state)?.who ?? "");
        headers.append("Set-Cookie", set("session_token", session));
        headers.append("Set-Cookie", set("session_challenge", "", 0));
      }
      const email = sessions.get(session ?? "");
      if (!email) return Response.json(null);
      headers.set("set-auth-jwt", await token(email));
      return Response.json({ session: { token: "not shown" }, user: { email } }, { headers });
    }
    if (path === "/sign-out" && request.method === "POST") {
      sessions.delete(jar.get(`${PREFIX}session_token`) ?? "");
      return Response.json({ success: true }, { headers: { "Set-Cookie": set("session_token", "", 0) } });
    }
    // What a person sees at Google
    const state = searchParams.get("state") ?? "";
    const sign = begun.get(state);
    if (pathname === "/google" && sign) return html([OWNER, STRANGER].map((who) => `<p><a href="/google/as?state=${state}&who=${who}">${who}</a></p>`).join(""));
    if (pathname === "/google/as" && sign) {
      const verifier = crypto.randomUUID();
      verifiers.set(verifier, state);
      sign.who = searchParams.get("who") ?? "";
      const back = new URL(sign.back);
      back.searchParams.set("neon_auth_session_verifier", verifier);
      return Response.redirect(back, 302);
    }
    // Only for the tests: a token of any kind
    if (pathname === "/token") return new Response(await token(searchParams.get("who") ?? OWNER, KINDS.find((kind) => kind === searchParams.get("kind"))));
    return new Response("nothing", { status: 404 });
  }
  return { handle, token, end: () => sessions.clear() };
}

/** One question from the web, as the program below gets it, answered by the stand-in. */
async function serve(neon: Awaited<ReturnType<typeof fakeNeon>>, here: string, asked: IncomingMessage, answer: ServerResponse): Promise<void> {
  const parts: Uint8Array[] = [];
  for await (const part of asked) parts.push(part);
  const headers = new Headers();
  for (const [name, value] of Object.entries(asked.headers)) headers.set(name, String(value));
  const body = parts.length > 0 ? { body: Buffer.concat(parts) } : {};
  const made = await neon.handle(new Request(`${here}${asked.url ?? "/"}`, { method: asked.method ?? "GET", headers, ...body }));
  for (const [name, value] of made.headers) if (name !== "set-cookie") answer.setHeader(name, value);
  answer.setHeader("set-cookie", made.headers.getSetCookie());
  answer.writeHead(made.status).end(Buffer.from(await made.arrayBuffer()));
}

if (import.meta.main) {
  const port = Number(process.argv[2] ?? 4175);
  const here = `http://127.0.0.1:${port}`;
  const neon = await fakeNeon(`${here}/auth`);
  createServer((asked, answer) => void serve(neon, here, asked, answer).catch(() => answer.writeHead(500).end())).listen(port, "127.0.0.1");
}
