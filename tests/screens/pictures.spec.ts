import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { design, looks, screens } from "./screens";

/** Takes a picture of every screen. Runs only when the pictures workflow asks for it. */
const folder = process.env.PICTURES;
test.skip(!folder, "only when PICTURES names a folder");

const asked = readFileSync(new URL("../../.github/ask/pictures.txt", import.meta.url), "utf8");

for (const screen of asked.includes("two looks") ? looks : asked.includes("design") ? [...screens, ...design] : screens) {
  test(screen.name, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await screen.open(page);
    await page.screenshot({ path: `${folder}/${screen.name}-${info.project.name}.png`, scale: "css", fullPage: screen.whole ?? false, timeout: 9000 }).catch((error: unknown) => console.log("PICTURE", screen.name, String(error)));
  });
}
