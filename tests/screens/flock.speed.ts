import { type CDPSession, expect, type Page, test } from "@playwright/test";

const FRAMES = 120;
/** A film has 24 pictures a second, one every 42 milliseconds. */
const FILM = 42;
/** Our picture may cost this many times what the browser needs for the same arrows, painted in the shortest possible way. On Day 12 it was 1.0 to 1.3. */
const MOST = 1.5;
/** What the plain picture costs on a usual GitHub machine, in milliseconds of work. A slower machine is slowed down less, a faster one more. */
const USUAL = 3.9;

const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? Infinity;

/** The time from one picture to the next while the birds fly. */
const fly = (page: Page) =>
  page.evaluate(async (frames) => {
    const [play, slider] = [document.querySelector<HTMLButtonElement>("button.play"), document.querySelector<HTMLInputElement>('input[type="range"]')];
    // It may play by itself already. The slider stops it and takes it back to the start
    for (const step of ["2", "1"]) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(slider, step);
      slider?.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise(requestAnimationFrame);
    }
    if (play?.ariaLabel !== "Play") throw new Error("it isn't at its start");
    play.click();
    const found: number[] = [];
    let before = await new Promise<number>(requestAnimationFrame);
    for (let i = 0; i < frames; i++) {
      const now = await new Promise<number>(requestAnimationFrame);
      found.push(now - before);
      before = now;
    }
    play.click();
    return found.toSorted((a, b) => a - b);
  }, FRAMES);

/** The same number of arrows on a canvas of the same size, without anything of ours. */
const plain = (page: Page) =>
  page.evaluate(async (frames) => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: 716, height: 760 });
    canvas.style.width = "358px";
    document.body.replaceChildren(canvas);
    const context = canvas.getContext("2d");
    const arrow = new Path2D("M7.7 0 L-6.16 5.54 L-3.08 0 L-6.16 -5.54 Z");
    for (let frame = 0; frame < frames; frame++) {
      await new Promise(requestAnimationFrame);
      context?.setTransform(1, 0, 0, 1, 0, 0);
      context?.clearRect(0, 0, 716, 760);
      for (let i = 0; i < 300; i++) {
        const angle = i + frame / 50;
        const [cos, sin] = [2 * Math.cos(angle), 2 * Math.sin(angle)];
        context?.setTransform(cos, sin, -sin, cos, 20 + ((i * 53 + frame) % 676), 200 + ((i * 97 + frame) % 400));
        if (context) Object.assign(context, { strokeStyle: "#f0f2f1", fillStyle: "#c2410c", lineWidth: 1.2, lineJoin: "round" });
        context?.stroke(arrow);
        context?.fill(arrow);
      }
    }
  }, FRAMES);

const OURS = "http://127.0.0.1:4174/visual.html?concept=flock";
const list = (times?: number[]) => times?.map((time) => time.toFixed(0)).join(", ");
const say = (text: string) => process.stdout.write(`300 birds: ${text}\n`);

/** How long the page works for one picture, in milliseconds. It doesn't matter how much it waits. */
async function workFor(page: Page, session: CDPSession, run: (page: Page) => Promise<unknown>): Promise<number> {
  const busy = async () => (await session.send("Performance.getMetrics")).metrics.find(({ name }) => name === "TaskDuration")?.value ?? 0;
  await page.goto(OURS);
  await expect(page.locator(".pic canvas")).toHaveCount(2);
  await run(page);
  const before = await busy();
  await run(page);
  return ((await busy()) - before) * (1000 / FRAMES);
}

// These two run alone, after all others, so that nothing else takes their time away. Machines on GitHub aren't equally
// fast: some need twice as long as others. So both compare with the plain picture, on the same machine in the same minute

/** This is the strict one: it notices when our drawing gets half as slow again. */
test("300 birds cost little more than the browser needs for them, and slow drawing is noticed", async ({ page, context }) => {
  test.setTimeout(120_000);
  const session = await context.newCDPSession(page);
  await session.send("Performance.enable");
  const [least, ours, slowed]: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < 5; i++) {
    least.push(await workFor(page, session, plain));
    ours.push(await workFor(page, session, fly));
  }
  // The same once more, with every form painted five times: this is what a mistake in the drawing looks like.
  // With three times, it was between 1.4 and 1.7 on GitHub's machines, and so sometimes below the limit
  await page.addInitScript(() => {
    for (const name of ["fill", "stroke"] as const) {
      const once = CanvasRenderingContext2D.prototype[name];
      CanvasRenderingContext2D.prototype[name] = function (...given: unknown[]) {
        for (let i = 0; i < 5; i++) Reflect.apply(once, this, given);
      };
    }
  });
  for (let i = 0; i < 3; i++) slowed.push(await workFor(page, session, fly));
  const [one, now, bad] = [median(least), median(ours) / median(least), median(slowed) / median(least)];
  say(`plain ${one.toFixed(2)} ms of work, ours ${now.toFixed(2)} times as much, drawn slowly on purpose ${bad.toFixed(2)} times`);
  expect(now).toBeLessThan(MOST);
  expect(bad).toBeGreaterThan(MOST);
});

/** The time from one picture to the next while somebody scrolls the start page, opens a card, or pulls a visual down. */
const during = (page: Page, what: "scrolls" | "opens" | "pulls", frames: number) =>
  page.evaluate(async ([doing, many]) => {
    const on = document.querySelector<HTMLElement>(doing === "pulls" ? ".panels" : ".card.on");
    if (!on) throw new Error("there is nothing to do this with");
    const finger = (type: string, down: number) => on.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", bubbles: true, clientX: 200, clientY: 200 + down }));
    if (doing === "opens") on.click();
    if (doing === "pulls") finger("pointerdown", 0);
    const found: number[] = [];
    let before = await new Promise<number>(requestAnimationFrame);
    for (let i = 0; i < many; i++) {
      if (doing === "scrolls") window.scrollBy(0, 9);
      if (doing === "pulls") finger("pointermove", 60 + 50 * Math.sin(i / 8));
      const now = await new Promise<number>(requestAnimationFrame);
      found.push(now - before);
      before = now;
    }
    // Not far enough, so it springs back
    if (doing === "pulls") finger("pointerup", 20);
    return found.toSorted((a, b) => a - b);
  }, [what, frames] as const);

test("the cards, and a visual that opens or is pulled down, are as smooth as a film on that phone", async ({ page, context }) => {
  const session = await context.newCDPSession(page);
  await session.send("Performance.enable");
  const rate = Math.max(1, (4 * USUAL) / (await workFor(page, session, plain)));
  const times: Record<"scrolls" | "opens" | "pulls", number[]> = { scrolls: [], opens: [], pulls: [] };
  for (let i = 0; i < 3; i++) {
    await session.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await page.goto("/");
    await expect(page.locator(".card.on svg")).toBeVisible();
    await session.send("Emulation.setCPUThrottlingRate", { rate });
    times.scrolls.push(median(await during(page, "scrolls", 70)));
    times.opens.push(median(await during(page, "opens", 60)));
    await expect(page.locator(".pic > *")).toHaveCount(2);
    times.pulls.push(median(await during(page, "pulls", 60)));
  }
  process.stdout.write(`the page: slowed down ${rate.toFixed(1)} times, half of the pictures within ${list(times.scrolls)} ms while it scrolls, ${list(times.opens)} ms while a visual opens, and ${list(times.pulls)} ms while it's pulled\n`);
  for (const one of Object.values(times)) expect(median(one)).toBeLessThan(FILM);
});

/** And this one is what a person sees. A screen shows a picture every 17, 33 or 50 milliseconds, never between, so it can't be as strict. */
test("300 birds fly at least as smoothly as a film on a phone that is four times slower", async ({ page, context }) => {
  test.setTimeout(60_000);
  const session = await context.newCDPSession(page);
  await session.send("Performance.enable");
  const machine: number[] = [];
  for (let i = 0; i < 3; i++) machine.push(await workFor(page, session, plain));
  const rate = Math.max(1, (4 * USUAL) / median(machine));
  await page.goto(OURS);
  await expect(page.locator(".pic canvas")).toHaveCount(2);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
  const tries: number[][] = [];
  for (let i = 0; i < 5; i++) tries.push(await fly(page));
  const [middle, slow] = [0.5, 0.95].map((share) => tries.map((times) => times[Math.floor(FRAMES * share)] ?? Infinity));
  say(`slowed down ${rate.toFixed(1)} times, half of the pictures within ${list(middle)} ms, 95 of 100 within ${list(slow)} ms`);
  // The usual try counts, not the best one
  expect(median(middle ?? [])).toBeLessThan(FILM);
});
