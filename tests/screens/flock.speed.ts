import { expect, test } from "@playwright/test";

/** Runs alone, after all others, so that nothing else takes its time away. */
test("300 birds fly smoothly on a slow phone", async ({ page, context }) => {
  await page.goto("http://127.0.0.1:4174/");
  const flock = page.locator("section", { has: page.getByRole("heading", { name: "150 birds", exact: true }) });
  await expect(flock.locator("canvas")).toBeVisible();
  await flock.scrollIntoViewIfNeeded();
  const session = await context.newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await session.send("Profiler.enable");
  await session.send("Profiler.start");
  const times = await flock.evaluate(async (section) => {
    [...section.querySelectorAll("button")].find((one) => one.textContent === "Play")?.click();
    const found: number[] = [];
    let before = await new Promise<number>(requestAnimationFrame);
    for (let i = 0; i < 240; i++) {
      const now = await new Promise<number>(requestAnimationFrame);
      found.push(now - before);
      before = now;
    }
    return found;
  });
  const { profile } = await session.send("Profiler.stop");
  const own = new Map<string, number>();
  const names = new Map(profile.nodes.map(({ id, callFrame }) => [id, `${callFrame.functionName} ${callFrame.url.split("/").at(-1)}:${callFrame.lineNumber}`]));
  for (const [i, id] of (profile.samples ?? []).entries()) own.set(names.get(id) ?? "", (own.get(names.get(id) ?? "") ?? 0) + (profile.timeDeltas?.[i] ?? 0));
  for (const [name, time] of [...own].toSorted((a, b) => b[1] - a[1]).slice(0, 25)) process.stdout.write(`PROFILE ${(time / 240_000).toFixed(2)} ms a frame  ${name}\n`);
  const sorted = times.toSorted((a, b) => a - b);
  const [middle = 0, slow = 0, slowest = 0] = [sorted[120], sorted[228], sorted.at(-1)];
  process.stdout.write(`300 birds: middle ${middle.toFixed(1)} ms, 95 of 100 under ${slow.toFixed(1)} ms, slowest ${slowest.toFixed(1)} ms\n`);
  // A film has 24 pictures a second, one every 42 milliseconds
  expect(slow).toBeLessThan(42);
});
