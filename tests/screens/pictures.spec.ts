import { test } from "@playwright/test";
import { screens } from "./screens";

/** Takes a picture of every screen, in light and dark. Runs only when the pictures workflow asks for it. */
const folder = process.env.PICTURES;
test.skip(!folder, "only when PICTURES names a folder");

for (const screen of screens) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${screen.name} in ${colorScheme}`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await screen.open(page);
      await page.screenshot({
        path: `${folder}/${screen.name}-${info.project.name}-${colorScheme}.png`,
        scale: "css",
        fullPage: screen.whole ?? false,
      });
    });
  }
}
