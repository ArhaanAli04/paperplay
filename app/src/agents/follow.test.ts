/** Following a run, against an agent server that sleeps, loses answers, and comes back. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.stubEnv("VITE_AGENTS_ADDRESS", "https://agents.example");
const session = vi.hoisted(() => ({ state: "in", listeners: [] as (() => void)[], refused: 0 }));
vi.mock("../login/session.ts", () => ({
  current: () => ({ state: session.state }),
  listen: (listener: () => void) => session.listeners.push(listener),
  token: () => Promise.resolve("good"),
  refused: () => Promise.resolve((session.refused += 1)),
}));

const { begin, follow, remembered, remember } = await import("./follow.ts");
const { cancel, unfinished } = await import("./server.ts");

const ID = "0c5b6f0e-0d7c-4a8e-9f0a-111111111111";
const run = (stage: string, more = {}) => ({ id: ID, concept: "Shortest route", stage, agent: null, reason: "", number: 2, unit: "papers", says: "", approaches: [], visual: null, redraw: false, waits_until: null, cost: { requests: 0, paid: 0, rupees: 0 }, ...more });
let asked: string[] = [];
let answer: (method: string, path: string, body: string) => Response | Promise<Response>;
const kept = new Map<string, string>();
const page = { hidden: false, back: () => undefined as void };

beforeEach(() => {
  vi.useFakeTimers();
  [asked, session.state, page.hidden] = [[], "in", false];
  kept.clear();
  remember(undefined);
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) });
  vi.stubGlobal("document", {
    get hidden() {
      return page.hidden;
    },
    addEventListener: (_: string, back: () => void) => (page.back = back),
    removeEventListener: () => (page.back = () => undefined),
  });
  vi.stubGlobal("fetch", async (address: string, { method = "GET", body, headers }: RequestInit = {}) => {
    expect(address.startsWith("https://agents.example/runs")).toBe(true);
    expect(new Headers(headers).get("Authorization")).toBe("Bearer good");
    const path = address.slice("https://agents.example".length);
    asked.push(`${method} ${path}`);
    return answer(method, path, typeof body === "string" ? body : "");
  });
});
afterEach(() => vi.useRealTimers());

/** Everything that was told, in short. */
function watch(id = ID) {
  const told: string[] = [];
  const followed = follow(id, ({ run: now, away, problem }) => told.push(problem ?? [now?.stage, away && `away${away.says ? `: ${away.says}` : ""}`].filter(Boolean).join(" ")));
  return { told, ...followed };
}

test("a start is repeated until the server has it, and then it's only looked at", async () => {
  const path = begin("Shortest route");
  const id = path.slice("/run/".length);
  let tries = 0;
  answer = (method, _, body) => {
    if (method === "GET") return Response.json(run("ready"));
    expect(JSON.parse(body)).toEqual({ id, concept: "Shortest route" });
    tries += 1;
    // First nothing at all, then the page of whoever stands in front of a sleeping server
    if (tries === 1) throw new TypeError("no connection");
    return tries === 2 ? new Response("<html>", { status: 502 }) : Response.json(run("finding"));
  };
  const { told } = watch(id);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(asked).toEqual(["POST /runs", "POST /runs", "POST /runs", `GET /runs/${id}`]);
  expect(told).toEqual(["away", "away", "finding", "ready"]);
  expect(remembered()).toEqual({ id, concept: "Shortest route", there: true });
});

test("a server that wakes up slowly is mentioned, and what was known stays", async () => {
  let wakes: (now: Response) => void = () => undefined;
  let first = true;
  answer = () => {
    if (!first) return new Promise((done) => (wakes = done));
    first = false;
    return Response.json(run("building"));
  };
  const { told, end } = watch();
  await vi.advanceTimersByTimeAsync(5000);
  expect(told).toEqual(["building"]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(told).toEqual(["building", "building away"]);
  wakes(Response.json(run("checking")));
  await vi.advanceTimersByTimeAsync(10);
  expect(told.at(-1)).toBe("checking");
  end();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(asked).toHaveLength(2);
});

test("one lost answer in the middle isn't mentioned", async () => {
  let many = 0;
  answer = () => {
    many += 1;
    if (many === 2) throw new TypeError("lost");
    return Response.json(run(many > 2 ? "ready" : "drawing"));
  };
  const { told } = watch();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(told).toEqual(["drawing", "ready"]);
});

test("nobody is asked while the app is hidden, and at once when it's back", async () => {
  answer = () => Response.json(run("finding"));
  const { end } = watch();
  await vi.advanceTimersByTimeAsync(10);
  page.hidden = true;
  await vi.advanceTimersByTimeAsync(20 * 60_000);
  expect(asked).toHaveLength(1);
  page.hidden = false;
  page.back();
  await vi.advanceTimersByTimeAsync(10);
  expect(asked).toHaveLength(2);
  // And from then on as before, not twice as often
  await vi.advanceTimersByTimeAsync(2600);
  expect(asked).toHaveLength(3);
  end();
});

test("what the server explains is shown, and only asked again if that can help", async () => {
  answer = () => Response.json({ problem: "The database doesn't answer." }, { status: 503 });
  const away = watch();
  await vi.advanceTimersByTimeAsync(10);
  expect(away.told).toEqual(["away: The database doesn't answer."]);
  away.end();
  asked = [];
  for (const [status, problem] of [[404, "There's no such run."], [409, "One at a time."], [422, "No."]] as const) {
    remember({ id: ID, concept: "a", there: status === 404 });
    answer = () => Response.json({ problem }, { status });
    const { told } = watch();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(told).toEqual([problem]);
    expect(remembered()).toBeUndefined();
  }
  expect(asked).toHaveLength(3);
});

test("the drawing can be tried again, and then it's followed once more", async () => {
  const stages = ["reviewing", "ready"];
  answer = (_, path) => Response.json(path.endsWith("/redraw") ? run("drawing") : stages.length === 2 && asked.length === 1 ? run("stopped", { redraw: true }) : run(stages.shift() ?? "ready"));
  const { told, redraw } = watch();
  await vi.advanceTimersByTimeAsync(20_000);
  expect([told, asked]).toEqual([["stopped"], [`GET /runs/${ID}`]]);
  // Pressed twice, and asked once
  await Promise.all([redraw(), redraw()]);
  expect(remembered()).toEqual({ id: ID, concept: "Shortest route", there: true });
  await vi.advanceTimersByTimeAsync(20_000);
  expect(told).toEqual(["stopped", "drawing", "reviewing", "ready"]);
  expect(asked.slice(1)).toEqual([`POST /runs/${ID}/redraw`, `GET /runs/${ID}`, `GET /runs/${ID}`]);
});

test("if something else is being made, the drawing has to wait, and nobody is asked again", async () => {
  answer = (method) => (method === "POST" ? Response.json({ problem: "“Sorting” is still being made." }, { status: 409 }) : Response.json(run("stopped", { redraw: true })));
  const { told, redraw } = watch();
  await vi.advanceTimersByTimeAsync(100);
  await redraw();
  await vi.advanceTimersByTimeAsync(20_000);
  expect([told, asked.length]).toEqual([["stopped", "“Sorting” is still being made."], 2]);
});

test("a server that went to sleep wakes up first, and whoever left isn't told anything", async () => {
  answer = (method) => (method === "POST" ? new Promise((done) => setTimeout(() => done(Response.json(run("drawing"))), 30_000)) : Response.json(run("stopped", { redraw: true })));
  const first = watch();
  await vi.advanceTimersByTimeAsync(100);
  const pressed = first.redraw();
  await vi.advanceTimersByTimeAsync(4000);
  expect(first.told).toEqual(["stopped", "stopped away"]);
  first.end();
  await vi.advanceTimersByTimeAsync(60_000);
  await pressed;
  expect([first.told.length, asked.length]).toEqual([2, 2]);
});

test("cancel ends it", async () => {
  answer = (method) => Response.json(run(method === "POST" ? "stopped" : "building", { reason: "You cancelled it." }));
  const followed = watch();
  await vi.advanceTimersByTimeAsync(10);
  await followed.cancel();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(followed.told).toEqual(["building", "stopped"]);
  expect(asked).toEqual([`GET /runs/${ID}`, `POST /runs/${ID}/cancel`]);
});

test("an answer that isn't a run is none", async () => {
  answer = () => Response.json({ hello: "hotel" });
  expect([await cancel(ID), await unfinished()]).toEqual([{ ok: false, why: "away" }, { ok: false, why: "away" }]);
  answer = () => Response.json([]);
  expect(await unfinished()).toEqual({ ok: true, value: [] });
});

test("whoever signs out takes the run along", () => {
  begin("Shortest route");
  session.state = "out";
  for (const listener of session.listeners) listener();
  expect([remembered(), kept.size]).toEqual([undefined, 0]);
});

test("a run that waits for tomorrow's free requests is asked about once a minute, and then as often as before", async () => {
  vi.setSystemTime("2027-01-01T18:00:00Z");
  let until: string | null = "2027-01-02T00:00:00Z";
  answer = () => Response.json(run("building", { waits_until: until }));
  const { end } = watch();
  await vi.advanceTimersByTimeAsync(59_000);
  expect(asked).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1100);
  expect(asked).toHaveLength(2);
  until = null;
  await vi.advanceTimersByTimeAsync(60_100);
  expect(asked).toHaveLength(3);
  await vi.advanceTimersByTimeAsync(5100);
  expect(asked).toHaveLength(5);
  end();
});
