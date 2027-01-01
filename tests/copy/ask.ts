/**
 * Asks both servers of the test copy who gets in, as the app and as somebody with bad intentions would:
 *   node tests/copy/ask.ts <app> <agent server> <sign-in>
 * It walks through the whole sign-in itself, once as the owner and once as somebody else. scripts/test-copy.sh starts the three.
 */
import { fakeNeon, OWNER, STRANGER } from "./neon.ts";

const [app = "", agents = "", neon = ""] = process.argv.slice(2);
let wrong = 0;
function check(what: string, got: unknown, wanted: unknown): void {
  const same = JSON.stringify(got) === JSON.stringify(wanted);
  if (!same) wrong += 1;
  process.stdout.write(`${same ? "ok   " : "WRONG"} ${what}${same ? "" : `: ${JSON.stringify(got)} instead of ${JSON.stringify(wanted)}`}\n`);
}

/** What the app does, with a person who picks an account on Google's page. */
async function signIn(who: string) {
  const started = await fetch(`${app}/api/login`, { method: "POST", headers: { Origin: app }, body: JSON.stringify({ back: "/" }) });
  const { url }: { url: string } = await started.json();
  const google = await fetch(url.replace("/google?", "/google/as?").concat(`&who=${who}`), { redirect: "manual" });
  const verifier = new URL(google.headers.get("Location") ?? "").searchParams.get("neon_auth_session_verifier");
  const cookie = started.headers.getSetCookie()[0]?.split(";")[0] ?? "";
  return fetch(`${app}/api/session?verifier=${verifier}`, { headers: { Cookie: cookie } });
}
const asks = { "the app's service": `${app}/api/visuals`, "the agent server": `${agents}/me` };
const ask = async (address: string, token?: string) => (await fetch(address, { headers: { Origin: app, ...(token && { Authorization: `Bearer ${token}` }) } })).status;
const made = async (kind: string, who = OWNER) => (await fetch(`${neon}/token?kind=${kind}&who=${who}`)).text();

const owner: { email: string; token: string } = await (await signIn(OWNER)).json();
check("the owner is let in by the app", owner.email, OWNER);
const stranger = await signIn(STRANGER);
check("somebody else isn't", [stranger.status, await stranger.json()], [403, { problem: "This account can't open PaperPlay." }]);

const another = await fakeNeon(`${neon}/auth`);
for (const [server, address] of Object.entries(asks)) {
  check(`${server}: the owner gets an answer`, await ask(address, owner.token), 200);
  check(`${server}: no token`, await ask(address), 401);
  check(`${server}: an old token`, await ask(address, await made("old")), 401);
  check(`${server}: a changed token`, await ask(address, await made("changed", STRANGER)), 401);
  check(`${server}: a real token with another email`, await ask(address, await made("good", STRANGER)), 403);
  check(`${server}: a token with the owner's email that nobody has checked`, await ask(address, await made("unproven")), 403);
  // As with a token of this test copy on the live servers
  check(`${server}: a token with the key of another copy`, await ask(address, await another.token(OWNER)), 401);
}
check("the agent server knows who asks", await (await fetch(`${agents}/me`, { headers: { Authorization: `Bearer ${owner.token}` } })).json(), { email: OWNER });
for (const [from, allowed] of [[app, app], ["https://evil.example", null]] as const) {
  const answer = await fetch(`${agents}/me`, { method: "OPTIONS", headers: { Origin: from, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" } });
  check(`a page at ${from === app ? "the app's address" : "another address"} ${allowed ? "may" : "may not"} call the agent server`, answer.headers.get("Access-Control-Allow-Origin"), allowed);
}
process.stdout.write(wrong > 0 ? `${wrong} wrong\n` : "only the owner gets in\n");
process.exitCode = wrong > 0 ? 1 : 0;
