import { test } from "@playwright/test";

test("bench", async ({ page, context }) => {
  await page.goto("http://127.0.0.1:4174/visual.html?concept=flock");
  const session = await context.newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const found = await page.evaluate(async () => {
    const d = "M7.7 0 L-6.16 5.54 L-3.08 0 L-6.16 -5.54 Z";
    const birds = Array.from({ length: 300 }, () => ({ x: Math.random() * 350, y: Math.random() * 200 + 60, a: Math.random() * 6.28 }));
    const run = async (sharp: number, options: CanvasRenderingContext2DSettings, how: string) => {
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width: 358 * sharp, height: 380 * sharp });
      canvas.style.width = "358px";
      document.querySelector(".picture")?.replaceChildren(canvas);
      const c = canvas.getContext("2d", options);
      if (!c) return 0;
      const path = new Path2D(d);
      const sprites = new Map<number, HTMLCanvasElement>();
      const sprite = (a: number) => {
        const k = Math.round((a * 180) / Math.PI / 3) * 3;
        const known = sprites.get(k);
        if (known) return known;
        const s = document.createElement("canvas");
        Object.assign(s, { width: 24 * sharp, height: 24 * sharp });
        const x = s.getContext("2d");
        x?.setTransform(sharp, 0, 0, sharp, 12 * sharp, 12 * sharp);
        x?.rotate((k * Math.PI) / 180);
        if (x) Object.assign(x, { fillStyle: "#c2410c", strokeStyle: "#f0f2f1", lineWidth: 1.2 });
        x?.stroke(path);
        x?.fill(path);
        sprites.set(k, s);
        return s;
      };
      const draw = () => {
        c.setTransform(sharp, 0, 0, sharp, 0, 0);
        c.fillStyle = "#fbfaf7";
        c.fillRect(0, 0, 358, 380);
        for (const b of birds) {
          b.x = (b.x + Math.cos(b.a)) % 350;
          b.y = 60 + ((b.y - 60 + Math.sin(b.a) + 200) % 200);
          if (how === "sprite") {
            c.drawImage(sprite(b.a), b.x - 12, b.y - 12, 24, 24);
            continue;
          }
          const [cos, sin] = [Math.cos(b.a) * sharp, Math.sin(b.a) * sharp];
          if (how === "save") {
            c.save();
            c.translate(b.x, b.y);
            c.rotate(b.a);
          } else c.setTransform(cos, sin, -sin, cos, b.x * sharp, b.y * sharp);
          if (how !== "fill") {
            c.strokeStyle = "#f0f2f1";
            c.lineWidth = 1.2;
            c.lineJoin = how === "miter" ? "miter" : "round";
            c.stroke(path);
          }
          c.fillStyle = "#c2410c";
          c.fill(path);
          if (how === "save") c.restore();
        }
      };
      const times: number[] = [];
      let before = await new Promise<number>(requestAnimationFrame);
      const start = performance.now();
      for (let i = 0; i < 90; i++) {
        draw();
        // Twice the work, so that the difference can be seen above 60 pictures a second
        draw();
        draw();
        const now = await new Promise<number>(requestAnimationFrame);
        times.push(now - before);
        before = now;
      }
      return (performance.now() - start) / 90;
    };
    const out: Record<string, number> = {};
    for (const [name, sharp, options, how] of [["now", 2, {}, "save"], ["direct", 2, {}, "direct"], ["miter", 2, {}, "miter"], ["fill only", 2, {}, "fill"], ["sprite", 2, {}, "sprite"], ["direct, no alpha", 2, { alpha: false }, "direct"], ["direct, read often", 2, { willReadFrequently: true }, "direct"], ["sprite, no alpha", 2, { alpha: false }, "sprite"], ["direct 1.5", 1.5, {}, "direct"]] as const) out[name] = await run(sharp, options, how);
    return out;
  });
  for (const [name, time] of Object.entries(found)) process.stdout.write(`300 birds: BENCH ${name} ${time.toFixed(1)} ms for three\n`);
});
