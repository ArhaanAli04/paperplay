import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { design, next, screens } from "./screens";

/** Takes a picture of every screen. Runs only when the pictures workflow asks for it. */
const folder = process.env.PICTURES;
// As the owner sees them
test.use({ timezoneId: "Asia/Kolkata" });
test.skip(!folder, "only when PICTURES names a folder");

const asked = readFileSync(new URL("../../.github/ask/pictures.txt", import.meta.url), "utf8");

for (const screen of [...screens, ...(asked.includes("design") ? design : []), ...(asked.includes("next screens") ? next : [])]) {
  test(screen.name, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await screen.open(page);
    await page.screenshot({ path: `${folder}/${screen.name}-${info.project.name}.png`, scale: "css", fullPage: screen.whole ?? false });
  });
}
