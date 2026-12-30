import { expect, type Page, test } from "@playwright/test";

/** What a usual machine on GitHub needs for the same small calculation, in milliseconds. Measured on Day 12: 38 to 58, mostly 45. */
const USUAL = 45;

/** A film has 24 pictures a second, one every 42 milliseconds. Most of ours have to come twice as fast. */
const [SLOW, MIDDLE] = [42, 21];

/** Machines on GitHub aren't equally fast. A phone that is four times slower than the usual one has to be the same everywhere. */
const speedOf = (page: Page) =>
  page.evaluate(() => {
    const times = Array.from({ length: 7 }, () => {
      const start = performance.now();
      let sum = 0;
      for (let i = 0; i < 1_500_000; i++) sum += Math.sqrt(i) * Math.sin(i);
      return sum > 0 ? performance.now() - start : Infinity;
    });
    return Math.min(...times);
  });

/** The time from one picture to the next, for two seconds of flying. */
const fly = (page: Page) =>
  page.evaluate(async () => {
    const again = document.querySelector<HTMLButtonElement>('button[aria-label="Start again"]');
    const play = document.querySelector<HTMLButtonElement>("button.play");
    again?.click();
    play?.click();
    const found: number[] = [];
    let before = await new Promise<number>(requestAnimationFrame);
    for (let i = 0; i < 120; i++) {
      const now = await new Promise<number>(requestAnimationFrame);
      found.push(now - before);
      before = now;
    }
    play?.click();
    await new Promise((done) => setTimeout(done, 500));
    return found.toSorted((a, b) => a - b);
  });

/** Runs alone, after all others, so that nothing else takes its time away. */
test("300 birds fly smoothly on a slow phone", async ({ page, context }) => {
  await page.goto("http://127.0.0.1:4174/visual.html?concept=flock");
  await expect(page.locator("canvas")).toBeVisible();
  const machine = await speedOf(page);
  const rate = Math.max(1, (4 * USUAL) / machine);
  const session = await context.newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
  // Whatever else the machine does can only make it slower, so one good try out of six shows what the code can do
  const tries: { middle: number; slow: number }[] = [];
  const good = () => tries.some(({ middle, slow }) => middle < MIDDLE && slow < SLOW);
  while (tries.length < 6 && !good()) {
    const times = await fly(page);
    tries.push({ middle: times[60] ?? Infinity, slow: times[114] ?? Infinity });
  }
  const said = `machine ${machine.toFixed(1)} ms, ${rate.toFixed(1)} times slower, ${tries.map(({ middle, slow }) => `middle ${middle.toFixed(1)} and 95 of 100 under ${slow.toFixed(1)} ms`).join("; ")}`;
  process.stdout.write(`300 birds: ${said}\n`);
  expect(good(), said).toBe(true);
});
