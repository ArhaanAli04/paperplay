import { readFileSync } from "node:fs";
import { test } from "@playwright/test";

/** On this branch only: pictures of the demo of the agents' look, which isn't part of the app. */
const folder = process.env.PICTURES;
test.skip(!folder, "only when PICTURES names a folder");
const asked = readFileSync(new URL("../../.github/ask/pictures.txt", import.meta.url), "utf8").trim().split("\n").slice(1);

for (const line of asked) {
  const [name = "", screen = "stopped", scene = "0", on = "1111", tab = "", after = "3000"] = line.split(" ");
  test(name, async ({ page }, info) => {
    await page.goto("http://127.0.0.1:4174/agents-look.html");
    await page.waitForTimeout(400);
    await page.evaluate(`demo.at("${screen}", ${scene}, [${on.split("").join(",")}], "${tab === "-" ? "" : tab}")`);
    await page.waitForTimeout(Number(after));
    await page.screenshot({ path: `${folder}/${name}-${info.project.name}.png`, scale: "css" });
  });
}
