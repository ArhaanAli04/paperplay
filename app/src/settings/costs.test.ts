/** The Settings screen's numbers, against an agent server that sleeps, loses answers, and says no. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { money } from "../../../tests/copy/costs.ts";

vi.stubEnv("VITE_AGENTS_ADDRESS", "https://agents.example");
vi.mock("../login/session.ts", () => ({ current: () => ({ state: "in" }), listen: () => undefined, token: () => Promise.resolve("good"), refused: () => Promise.resolve() }));
const { freeSays, haikuSays, nextLimit, watchCosts } = await import("./costs.ts");

const page = { hidden: false, back: () => undefined as void };
let asked: string[] = [];
let server = money();
let answer: (() => Response | Promise<Response>) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  [asked, server, answer, page.hidden] = [[], money(), undefined, false];
  vi.stubGlobal("document", {
    get hidden() {
      return page.hidden;
    },
    addEventListener: (_: string, back: () => void) => (page.back = back),
    removeEventListener: () => (page.back = () => undefined),
  });
  vi.stubGlobal("fetch", async (address: string, { method = "GET", body }: RequestInit = {}) => {
    expect(address).toBe("https://agents.example/costs");
    asked.push(typeof body === "string" ? `${method} ${body}` : method);
    await new Promise((done) => setTimeout(done, 100));
    if (answer) return answer();
    if (typeof body !== "string") return Response.json(server.now());
    const [status, said] = server.change(JSON.parse(body));
    return Response.json(said, { status });
  });
});
afterEach(() => vi.useRealTimers());

function watch() {
  const told: string[] = [];
  const watched = watchCosts(({ costs, wanted, away, refused }) =>
    told.push([costs && `${costs.paid ? "on" : "off"} ${costs.rupees_a_month}`, wanted && `wants ${wanted.paid ? "on" : "off"} ${wanted.rupees_a_month}`, away && "away", refused].filter(Boolean).join(", ")),
  );
  return { told, ...watched };
}

test("only what the server has confirmed counts, and of several quick taps only the last one has to arrive", async () => {
  const { told, change, end } = watch();
  await vi.advanceTimersByTimeAsync(150);
  expect(told).toEqual(["off null"]);
  change({ paid: false, rupees_a_month: 10 });
  change({ paid: false, rupees_a_month: 25 });
  change({ paid: false, rupees_a_month: 50 });
  await vi.advanceTimersByTimeAsync(50);
  expect(told.at(-1)).toBe("off null, wants off 50");
  await vi.advanceTimersByTimeAsync(300);
  expect(told.at(-1)).toBe("off 50");
  expect(asked).toEqual(["GET", 'POST {"paid":false,"rupees_a_month":10}', 'POST {"paid":false,"rupees_a_month":50}']);
  change({ paid: true, rupees_a_month: 50 });
  expect(told.at(-1)).toBe("off 50, wants on 50");
  await vi.advanceTimersByTimeAsync(150);
  expect(told.at(-1)).toBe("on 50");
  end();
});

test("a sleeping server is asked until it's awake, and the change that got lost is sent again", async () => {
  answer = () => new Response("Service waking up", { status: 503 });
  const { told, change, end } = watch();
  await vi.advanceTimersByTimeAsync(200);
  expect(told).toEqual(["away"]);
  answer = undefined;
  await vi.advanceTimersByTimeAsync(4200);
  expect(told.at(-1)).toBe("off null");
  answer = () => Promise.reject(new TypeError("gone"));
  change({ paid: false, rupees_a_month: 75 });
  await vi.advanceTimersByTimeAsync(300);
  expect(told.at(-1)).toBe("off null, wants off 75, away");
  answer = undefined;
  await vi.advanceTimersByTimeAsync(4300);
  expect(told.at(-1)).toBe("off 75");
  end();
});

test("a slow answer is mentioned, a no is explained, and nobody is asked while the page is hidden or closed", async () => {
  let wake: (said: Response) => void = () => undefined;
  const slow = new Promise<Response>((done) => (wake = done));
  answer = () => slow;
  const { told, change, end } = watch();
  await vi.advanceTimersByTimeAsync(3700);
  expect(told).toEqual(["away"]);
  wake(Response.json(server.now()));
  answer = undefined;
  await vi.advanceTimersByTimeAsync(10);
  expect(told.at(-1)).toBe("off null");
  change({ paid: true, rupees_a_month: null });
  await vi.advanceTimersByTimeAsync(150);
  expect(told.at(-1)).toBe("off null, Choose a monthly limit first.");
  const before = asked.length;
  page.hidden = true;
  page.back();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(asked).toHaveLength(before);
  page.hidden = false;
  page.back();
  await vi.advanceTimersByTimeAsync(150);
  expect(asked).toHaveLength(before + 1);
  end();
  change({ paid: false, rupees_a_month: 10 });
  await vi.advanceTimersByTimeAsync(20_000);
  expect(asked).toHaveLength(before + 1);
});

test("the limit goes up and down in steps, and ends where the server's does", () => {
  const up: number[] = [];
  for (let one = nextLimit(null, true); one !== undefined; one = nextLimit(one, true)) up.push(one);
  expect(up).toEqual([10, 25, 50, 75, 100, 150, 200, 300, 400, 500]);
  expect([nextLimit(null, false), nextLimit(10, false), nextLimit(60, false), nextLimit(60, true), nextLimit(500, false)]).toEqual([undefined, undefined, 50, 75, 400]);
});

test("one sentence says how it stands", () => {
  const costs = server.now();
  const again = new Date(2027, 0, 2, 5, 30).toISOString();
  expect([null, 45, 31, 0].map((free) => freeSays({ ...costs, free, free_again: again }))).toEqual(["OpenRouter doesn’t say right now.", "None used yet.", ...Array(2).fill("All 45 are back at 5:30\u00A0AM.")]);
  const says = (more: Partial<typeof costs>) => haikuSays({ ...costs, rupees: 4.79, rupees_a_month: 50, paid: true, ...more });
  expect([says({ haiku: false }), says({ paid: false }), says({}), says({ rupees: 50 })]).toEqual(["Its key isn’t on the server yet.", "Paid use is off, so it can’t cost anything.", "₹45.21 left of your ₹50.", "Your limit is reached. It can help again next month."]);
});
