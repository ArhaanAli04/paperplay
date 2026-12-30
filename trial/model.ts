import Anthropic, { APIError } from "@anthropic-ai/sdk";

/**
 * The one function in the trial that talks to an AI model. One setting switches between OpenRouter and Claude Haiku.
 * It saves every question and answer, counts requests, and refuses to spend money or to go past the day's limit.
 */
export type Provider = "openrouter" | "anthropic";

export interface Settings {
  provider: Provider;
  model: string;
  /** Free requests that may be used in one day. OpenRouter allows 50, and failed ones count. */
  dailyLimit: number;
  /** Haiku costs money. It only runs when the owner asked for it, and never past this many dollars in one run. */
  paidUpToUsd: number;
}

export interface Question {
  /** What it's for, such as "route/dijkstra/write-2". It becomes the name of the saved file. */
  id: string;
  system: string;
  prompt: string;
  /** Paper text inside the prompt. It's sent, but never saved. */
  paper?: { id: string; text: string };
  /** Send it once, and not again when the model is busy. */
  once?: boolean;
}

export type Outcome = "ok" | "empty" | "cut" | "refused" | "error";

export interface Answer {
  outcome: Outcome;
  text: string;
  tokensIn: number;
  tokensOut: number;
  usd: number;
  seconds: number;
  /** Tries that were sent, failed ones included. */
  requests: number;
  problem?: string;
}

export interface Saved extends Answer {
  id: string;
  provider: Provider;
  model: string;
  at: string;
  system: string;
  prompt: string;
}

/**
 * Thrown when a request isn't allowed, or when the model can't be reached. The run stops there and can be carried on
 * later. It isn't an answer, so it must never count as a wrong one.
 */
export class RunStops extends Error {}

export interface Outside {
  key: string;
  fetch: typeof fetch;
  save: (entry: Saved) => void;
  now: () => number;
  wait: (ms: number) => Promise<void>;
}

const BASE = "https://openrouter.ai/api/v1";
const MOST_OUT = 32_000;
const LONGEST_MS = 12 * 60_000;
/** OpenRouter allows 20 free requests a minute. */
const PAUSE_MS = 3_500;
/** A busy model gets a minute to calm down, or as long as it asks for, up to five minutes. */
const BUSY_MS = 60_000;
const LONGEST_WAIT_MS = 5 * 60_000;

/** Dollars for a million tokens in and out. Haiku costs five times as much when the question is over 100,000 tokens. */
const HAIKU = { short: [0.1, 0.5], long: [0.5, 2.5], longFrom: 100_000 } as const;

type Raw = Omit<Answer, "seconds" | "requests"> & { again?: boolean; waitMs?: number };

export class Model {
  requests = 0;
  usd = 0;
  readonly settings: Settings;
  readonly outside: Outside;
  private usedToday: number | null = null;
  private lastAt = -Infinity;

  constructor(settings: Settings, outside: Outside) {
    if (!outside.key) throw new Error("the key for this provider isn't set");
    if (settings.provider === "openrouter" && !settings.model.endsWith(":free")) {
      throw new Error(`${settings.model} isn't a free model. On OpenRouter, only models that end in ":free" are allowed.`);
    }
    if (settings.provider === "anthropic" && !(settings.paidUpToUsd > 0)) {
      throw new RunStops("Haiku costs money, and this run isn't allowed to spend any.");
    }
    this.settings = settings;
    this.outside = outside;
  }

  /** Free requests used since midnight UTC, as OpenRouter counts them. */
  async today(): Promise<number> {
    if (this.usedToday !== null) return this.usedToday;
    const answer = await this.outside.fetch(`${BASE}/key`, { headers: { Authorization: `Bearer ${this.outside.key}` } });
    if (!answer.ok) throw new Error(`OpenRouter doesn't accept the key: ${await this.explain(answer)}`);
    const body = (await answer.json()) as { data?: { free_model_daily_requests?: { used?: unknown } } };
    const used = body.data?.free_model_daily_requests?.used;
    if (typeof used !== "number") throw new Error("OpenRouter doesn't say how many free requests were used today, so none is sent.");
    this.usedToday = used;
    return used;
  }

  async ask(question: Question): Promise<Answer> {
    const started = this.outside.now();
    const free = this.settings.provider === "openrouter";
    const most = question.once ? 1 : 2;
    let requests = 0;
    let raw: Raw;
    do {
      await this.allowed(free);
      requests++;
      this.requests++;
      if (this.usedToday !== null) this.usedToday++;
      this.lastAt = this.outside.now();
      raw = await (free ? this.openRouter(question) : this.haiku(question)).catch(
        (error: unknown): Raw => ({ ...nothing("error"), problem: this.clean(String(error)), again: true }),
      );
      this.usd += raw.usd;
      // One more try, and only for trouble on the way, not for a bad answer
      if (raw.again && requests < most) await this.outside.wait(Math.min(raw.waitMs ?? BUSY_MS, LONGEST_WAIT_MS));
    } while (raw.again && requests < most);

    const answer: Answer = {
      outcome: raw.outcome,
      text: raw.text,
      tokensIn: raw.tokensIn,
      tokensOut: raw.tokensOut,
      usd: raw.usd,
      seconds: Math.round((this.outside.now() - started) / 100) / 10,
      requests,
      ...(raw.problem ? { problem: raw.problem } : {}),
    };
    this.outside.save({
      id: question.id,
      provider: this.settings.provider,
      model: this.settings.model,
      at: new Date(this.outside.now()).toISOString(),
      ...answer,
      text: this.clean(answer.text),
      system: question.system,
      prompt: withoutPaper(question),
    });
    if (free && raw.usd > 0) throw new RunStops(`A free model cost $${raw.usd}. Nothing more is sent.`);
    if (answer.outcome === "error") throw new RunStops(`The model can't be reached. ${answer.problem ?? ""}`);
    return answer;
  }

  private async allowed(free: boolean): Promise<void> {
    if (free) {
      const used = await this.today();
      if (used >= this.settings.dailyLimit) {
        throw new RunStops(`${used} free requests were used today, and the limit here is ${this.settings.dailyLimit}.`);
      }
      const pause = this.lastAt + PAUSE_MS - this.outside.now();
      if (pause > 0) await this.outside.wait(pause);
    } else if (this.usd >= this.settings.paidUpToUsd) {
      throw new RunStops(`This run has cost $${this.usd.toFixed(4)}, and its limit is $${this.settings.paidUpToUsd}.`);
    }
  }

  private async openRouter(question: Question): Promise<Raw> {
    const answer = await this.outside.fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.outside.key}`, "Content-Type": "application/json", "X-Title": "PaperPlay" },
      body: JSON.stringify({
        model: this.settings.model,
        messages: [
          { role: "system", content: question.system },
          { role: "user", content: question.prompt },
        ],
        max_tokens: MOST_OUT,
        reasoning: { effort: "high" },
        stream: true,
        usage: { include: true },
      }),
      signal: AbortSignal.timeout(LONGEST_MS),
    });
    if (!answer.ok || !answer.body) {
      const again = answer.status === 429 || answer.status >= 500;
      const waitMs = Number(answer.headers.get("retry-after")) * 1000;
      return { ...nothing("error"), problem: await this.explain(answer), again, ...(waitMs > 0 ? { waitMs } : {}) };
    }

    const raw: Raw = nothing("empty");
    let finish = "";
    for await (const event of events(answer.body)) {
      if (event.error) return { ...raw, outcome: "error", problem: this.clean(`${event.error.code}: ${event.error.message}`), again: true };
      const choice = event.choices?.[0];
      raw.text += choice?.delta?.content ?? "";
      finish = choice?.finish_reason ?? finish;
      if (event.usage) {
        raw.tokensIn = event.usage.prompt_tokens ?? 0;
        raw.tokensOut = event.usage.completion_tokens ?? 0;
        raw.usd = event.usage.cost ?? 0;
      }
    }
    if (finish === "error") return { ...raw, outcome: "error", problem: "The model broke off with an error.", again: true };
    if (finish === "content_filter") return { ...raw, outcome: "refused" };
    if (finish === "length") return { ...raw, outcome: "cut", problem: `The answer was longer than ${MOST_OUT} tokens.` };
    return { ...raw, outcome: raw.text.trim() ? "ok" : "empty" };
  }

  private async haiku(question: Question): Promise<Raw> {
    const client = new Anthropic({ apiKey: this.outside.key, fetch: this.outside.fetch, maxRetries: 0, timeout: LONGEST_MS });
    try {
      const message = await client.messages
        .stream({
          model: this.settings.model,
          max_tokens: MOST_OUT,
          output_config: { effort: "high" },
          system: question.system,
          messages: [{ role: "user", content: question.prompt }],
        })
        .finalMessage();
      const { input_tokens: tokensIn, output_tokens: tokensOut } = message.usage;
      const [priceIn, priceOut] = tokensIn > HAIKU.longFrom ? HAIKU.long : HAIKU.short;
      const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      const raw = { text, tokensIn, tokensOut, usd: (tokensIn * priceIn + tokensOut * priceOut) / 1_000_000 };
      if (message.stop_reason === "refusal") return { ...raw, outcome: "refused" };
      if (message.stop_reason === "max_tokens") {
        return { ...raw, outcome: "cut", problem: `The answer was longer than ${MOST_OUT} tokens.` };
      }
      return { ...raw, outcome: text.trim() ? "ok" : "empty" };
    } catch (error) {
      if (!(error instanceof APIError)) throw error;
      const status = typeof error.status === "number" ? error.status : 0;
      return { ...nothing("error"), problem: this.clean(error.message), again: status === 0 || status === 429 || status >= 500 };
    }
  }

  private async explain(answer: Response): Promise<string> {
    const text = await answer.text();
    try {
      const { error } = JSON.parse(text) as { error?: { message?: string; metadata?: { raw?: unknown } } };
      const raw = typeof error?.metadata?.raw === "string" ? ` ${error.metadata.raw}` : "";
      return this.clean(`${answer.status}: ${error?.message ?? "no reason given"}${raw}`);
    } catch {
      return `${answer.status}: ${answer.statusText}`;
    }
  }

  /** The repository is public, so no key and no account number ever gets into a file or a log. */
  private clean(text: string): string {
    return text
      .replaceAll(this.outside.key, "[key]")
      .replaceAll(/\b(sk-[a-z]+-[\w-]{6,}|(user|org|key)_[A-Za-z0-9]{8,})/g, "[hidden]")
      .slice(0, 100_000);
  }
}

const nothing = (outcome: Outcome): Raw => ({ outcome, text: "", tokensIn: 0, tokensOut: 0, usd: 0 });

export function withoutPaper({ prompt, paper }: Question): string {
  return paper ? prompt.replaceAll(paper.text, `[the text of the paper ${paper.id}, ${paper.text.length} characters, not saved]`) : prompt;
}

type StreamEvent = {
  error?: { code?: number | string; message?: string };
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
};

/** Reads a stream of server-sent events. Lines that start with a colon only keep the connection open. */
async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = body.pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (data && data !== "[DONE]") yield JSON.parse(data) as StreamEvent;
    }
    if (done) return;
  }
}
