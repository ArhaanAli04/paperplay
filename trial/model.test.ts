import { expect, test } from "vitest";
import { ALLOWED_USD, Model, mostUsd, type Outside, RunStops, type Saved, type Settings } from "./model.ts";

const KEY = "sk-or-v1-made-up-for-a-test";
const free: Settings = { provider: "openrouter", model: "some/model:free", dailyLimit: 45, paidUpToUsd: 0 };
const paid: Settings = { provider: "anthropic", model: "claude-haiku-5-5", dailyLimit: 45, paidUpToUsd: 0.25 };
const question = { id: "a/b/read", system: "Be short.", prompt: "Read <paper>THE WHOLE PAPER</paper> now.", paper: { id: "p", text: "THE WHOLE PAPER" } };

/** An outside world that gives these answers, one after the other, and keeps what was sent and saved. */
function world(answers: (() => Response | Promise<Response>)[], used: unknown = 3) {
  const sent: { url: string; body: string }[] = [];
  const saved: Saved[] = [];
  const waits: number[] = [];
  let clock = 0;
  const outside: Outside = {
    key: KEY,
    paidBefore: 0,
    save: (entry) => saved.push(entry),
    now: () => clock,
    wait: async (ms) => {
      waits.push(ms);
      clock += ms;
    },
    fetch: async (url, options) => {
      const address = url instanceof Request ? url.url : String(url);
      if (address.endsWith("/key")) return Response.json({ data: { free_model_daily_requests: { used } } });
      sent.push({ url: address, body: typeof options?.body === "string" ? options.body : "" });
      const next = answers.shift();
      if (!next) throw new Error("more requests than expected");
      return next();
    },
  };
  return { outside, sent, saved, waits };
}

const stream = (...events: unknown[]) =>
  new Response([": OPENROUTER PROCESSING", ...events.map((event) => `data: ${JSON.stringify(event)}`), "data: [DONE]", ""].join("\n\n"));
const says = (text: string, finish = "stop", cost = 0) =>
  stream(
    { choices: [{ delta: { content: text.slice(0, 2) } }] },
    { choices: [{ delta: { content: text.slice(2) }, finish_reason: finish }] },
    { choices: [], usage: { prompt_tokens: 10, completion_tokens: 4, cost } },
  );

test("a free answer is put together, counted and saved without the paper", async () => {
  const { outside, sent, saved } = world([() => says("Grüße")]);
  const model = new Model(free, outside);
  const answer = await model.ask(question);
  expect(answer).toMatchObject({ outcome: "ok", text: "Grüße", tokensIn: 10, tokensOut: 4, usd: 0, requests: 1 });
  expect(await model.today()).toBe(4);
  expect(sent[0]?.body).toContain("THE WHOLE PAPER");
  expect(saved[0]?.prompt).toBe("Read <paper>[the text of the paper p, 15 characters, not saved]</paper> now.");
  expect(JSON.stringify(saved)).not.toContain(KEY);
});

test("nothing is sent once the day's limit is reached, or when the number can't be read", async () => {
  const full = world([], 45);
  await expect(new Model(free, full.outside).ask(question)).rejects.toThrow(RunStops);
  const unknown = world([], "many");
  await expect(new Model(free, unknown.outside).ask(question)).rejects.toThrow("none is sent");
  expect([...full.sent, ...unknown.sent]).toEqual([]);
});

test("a model that costs money can't be used by mistake", () => {
  expect(() => new Model({ ...free, model: "some/model" }, world([]).outside)).toThrow("isn't a free model");
  expect(() => new Model({ ...paid, paidUpToUsd: 0 }, world([]).outside)).toThrow(RunStops);
});

test("everything stops if a free model costs something after all", async () => {
  const { outside, saved } = world([() => says("hi there", "stop", 0.01)]);
  await expect(new Model(free, outside).ask(question)).rejects.toThrow("cost $0.01");
  expect(saved).toHaveLength(1);
});

test("a busy provider gets one more try, and both count", async () => {
  const busy = () => Response.json({ error: { message: "slow down user_abcdefghij" } }, { status: 429, headers: { "retry-after": "7" } });
  const { outside, waits } = world([busy, () => says("fine")]);
  const model = new Model(free, outside);
  expect(await model.ask(question)).toMatchObject({ outcome: "ok", requests: 2 });
  expect(waits).toEqual([7000]);
  expect(await model.today()).toBe(5);

  const twice = world([busy, busy]);
  await expect(new Model(free, twice.outside).ask(question)).rejects.toThrow(RunStops);
  expect(twice.saved[0]).toMatchObject({ outcome: "error", requests: 2, problem: "429: slow down [hidden]" });

  const once = world([busy]);
  await expect(new Model(free, once.outside).ask({ ...question, once: true })).rejects.toThrow("429: slow down");
  expect(once.saved[0]).toMatchObject({ requests: 1 });
});

test("a setting that the provider refuses stops the run and isn't tried again", async () => {
  const refuse = () => Response.json({ error: { message: `No endpoints found. Key ${KEY}` } }, { status: 404 });
  const { outside, saved } = world([refuse]);
  await expect(new Model(free, outside).ask(question)).rejects.toThrow("404: No endpoints found. Key [key]");
  expect(saved[0]).toMatchObject({ outcome: "error", requests: 1 });
});

test("broken-off, refused and empty answers aren't taken for good ones", async () => {
  const { outside } = world([() => says("half an", "length"), () => says("no no", "content_filter"), () => says("", "stop")]);
  const model = new Model(free, outside);
  expect((await model.ask(question)).outcome).toBe("cut");
  expect((await model.ask(question)).outcome).toBe("refused");
  expect((await model.ask(question)).outcome).toBe("empty");
});

const haiku = (tokensIn: number, stop = "end_turn") => () => {
  const events = [
    {
      type: "message_start",
      message: { id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, usage: { input_tokens: tokensIn, output_tokens: 1 } },
    },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "hello" } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stop }, usage: { output_tokens: 1000 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });
};

test("Haiku's price is worked out", async () => {
  const { outside } = world([haiku(20_000), haiku(200_000)]);
  const model = new Model(paid, outside);
  expect(await model.ask(question)).toMatchObject({ outcome: "ok", text: "hello", usd: 0.0025 });
  // Over 100,000 tokens it costs five times as much
  expect((await model.ask(question)).usd).toBeCloseTo(0.1025, 6);
});

test("the dollar limit counts what earlier steps and runs have cost", async () => {
  const { outside, sent } = world([haiku(20_000), haiku(20_000)]);
  const most = mostUsd(question);
  // Room for one request at its highest price, and not for a second one
  const model = new Model(paid, { ...outside, paidBefore: 0.25 - most });
  expect((await model.ask(question)).outcome).toBe("ok");
  await expect(model.ask(question)).rejects.toThrow("the limit for everything together is $0.25");
  expect(sent).toHaveLength(1);
});

test("a request isn't sent when it could go past the limit, even if it probably wouldn't", async () => {
  const { outside, sent } = world([]);
  const model = new Model(paid, { ...outside, paidBefore: 0.25 - mostUsd(question) + 0.0001 });
  await expect(model.ask(question)).rejects.toThrow(RunStops);
  // Without a number for what was spent, nothing is sent either
  await expect(new Model(paid, { ...outside, paidBefore: NaN }).ask(question)).rejects.toThrow(RunStops);
  expect(sent).toEqual([]);
});

test("the most that a request could cost is never too low", () => {
  // 32,000 tokens out are $0.016. Every byte in counts as a token
  expect(mostUsd({ ...question, system: "", prompt: "é".repeat(20_000) })).toBeCloseTo(0.016 + 0.0041, 6);
  // Long questions cost five times as much, in and out
  expect(mostUsd({ ...question, system: "", prompt: "a".repeat(120_000) })).toBeCloseTo(0.08 + 0.0605, 6);
});

test("a paid request that breaks off counts with the most it could have cost, and one that's turned away with nothing", async () => {
  const cut = () => new Response("event: message_start\ndata: {", { headers: { "content-type": "text/event-stream" } });
  const { outside, saved } = world([cut, haiku(20_000)]);
  const model = new Model(paid, outside);
  expect((await model.ask(question)).usd).toBeCloseTo(mostUsd(question) + 0.0025, 6);
  expect(saved[0]?.usd).toBeCloseTo(model.usd, 9);

  const poor = () => Response.json({ type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } }, { status: 400 });
  const refused = world([poor]);
  await expect(new Model(paid, refused.outside).ask(question)).rejects.toThrow("credit balance is too low");
  expect(refused.saved[0]).toMatchObject({ usd: 0, requests: 1 });
});

test("nobody can allow more than the owner did", () => {
  expect(ALLOWED_USD).toBe(0.25);
  expect(() => new Model({ ...paid, paidUpToUsd: 0.26 }, world([]).outside)).toThrow("The owner allowed $0.25 in all");
});

test("a refusal from Haiku is seen as one", async () => {
  expect((await new Model(paid, world([haiku(10, "refusal")]).outside).ask(question)).outcome).toBe("refused");
});
