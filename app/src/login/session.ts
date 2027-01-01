/**
 * Who is signed in, for the whole app. The service beside the app decides that, and the app only remembers it, so that it
 * opens at once and also without the internet. Whatever is the owner's own is refused by the servers, and not by this file.
 */
export type Why = "again" | "stranger" | "offline" | "closed" | "broken";
export type Session = { state: "out"; why?: Why } | { state: "asking" } | { state: "in"; email: string };

/** What this device remembers: the email of whoever is signed in. Never a token. */
const KEPT = "signed-in";
/** In seconds. A token this close to its end is renewed before it's used. */
const SOON = 60;
/** So long a bad connection may take, in milliseconds. */
const LONGEST = 15_000;

let now: Session = { state: "out" };
/** Only in memory, so it's gone when the app is closed. "until" goes by this device's own clock, whatever it says. */
let held: { token: string; until: number } | undefined;
let asked: Promise<void> | undefined;
/** How often somebody signed out here. An answer from before that doesn't count any more. */
let outs = 0;
const listeners = new Set<() => void>();

const remembered = () => {
  try {
    return localStorage.getItem(KEPT) ?? undefined;
  } catch {
    // A browser may refuse to remember anything
    return undefined;
  }
};
const remember = (email: string | undefined) => {
  try {
    if (email) localStorage.setItem(KEPT, email);
    else localStorage.removeItem(KEPT);
  } catch {
    // Then it's asked again next time
  }
};

function set(next: Session): void {
  if (next.state === now.state && JSON.stringify(next) === JSON.stringify(now)) return;
  now = next;
  for (const listener of listeners) listener();
}
const leave = (why?: Why) => {
  held = undefined;
  remember(undefined);
  set(why ? { state: "out", why } : { state: "out" });
};

export const current = () => now;
export function listen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const whyNot = (answer: Response | undefined): Why => (!answer ? "offline" : answer.status === 503 ? "closed" : "broken");

/** Asks the service who is signed in. With "verifier", a sign-in with Google comes to its end. */
async function ask(verifier?: string): Promise<void> {
  const before = outs;
  let answer: Response | undefined;
  let said: unknown;
  try {
    answer = await fetch(`/api/session${verifier ? `?verifier=${encodeURIComponent(verifier)}` : ""}`, { signal: AbortSignal.timeout(LONGEST) });
    said = await answer.json();
  } catch {
    // No internet, or something else stands between us and the service
  }
  if (before !== outs) return;
  if (answer?.ok && typeof said === "object" && said && "token" in said && "seconds" in said && "email" in said) {
    held = { token: String(said.token), until: Date.now() / 1000 + Number(said.seconds) };
    const email = String(said.email);
    remember(email);
    set({ state: "in", email });
    return;
  }
  // Only the service itself can end a sign-in. Something between us and it, like a hotel's own page, can't
  const service = typeof said === "object" && said && "problem" in said;
  if (service && answer?.status === 401) leave(verifier ? "again" : undefined);
  else if (service && answer?.status === 403) leave("stranger");
  // Whoever was signed in stays so while the service can't be asked. Everything that was opened before still opens
  else if (now.state !== "in") leave(whyNot(answer));
}

/** Never two at the same time. */
function askOnce(verifier?: string): Promise<void> {
  asked ??= ask(verifier).finally(() => {
    asked = undefined;
  });
  return asked;
}

/** Called once, before anything is shown. */
export function start(): Promise<void> {
  const address = new URL(location.href);
  const verifier = address.searchParams.get("neon_auth_session_verifier");
  const failed = address.searchParams.has("error");
  if (address.search) history.replaceState(undefined, "", address.pathname);
  const email = remembered();
  if (verifier) set({ state: "asking" });
  else if (failed) leave("again");
  else if (email) set({ state: "in", email });
  return verifier || (email && !failed) ? askOnce(verifier ?? undefined) : Promise.resolve();
}

/** A token that is good for at least another minute, or nothing if there's none to be had now. */
export async function token(): Promise<string | undefined> {
  if (now.state !== "in") return undefined;
  if (held && held.until - Date.now() / 1000 > SOON) return held.token;
  held = undefined;
  await askOnce();
  // "held" was set while it waited
  return (held as { token: string } | undefined)?.token;
}

/** A server didn't take the token. Then only asking again can tell if the sign-in has ended. */
export function refused(): Promise<void> {
  held = undefined;
  return askOnce();
}

/** Off to Google. The page is left, unless something goes wrong. */
export async function signIn(go: (address: string) => void = (address) => location.assign(address)): Promise<void> {
  let answer: Response | undefined;
  try {
    answer = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ back: location.pathname }), signal: AbortSignal.timeout(LONGEST) });
    const said: unknown = await answer.json();
    if (answer.ok && typeof said === "object" && said && "url" in said) {
      go(String(said.url));
      return;
    }
  } catch {
    // Said below
  }
  leave(whyNot(answer));
}

/** This device forgets everything at once, also if nobody can be told. */
export async function signOut(): Promise<void> {
  outs += 1;
  leave();
  const late = asked;
  await tell();
  // A question that was on its way may have brought the cookie back
  if (late) await late.then(tell);
}
/** Arrives also if the app is closed at once. */
const tell = () => fetch("/api/logout", { method: "POST", keepalive: true }).catch(() => undefined);
