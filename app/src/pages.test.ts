import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { pageAt } from "./pages.ts";

test("only the list and finished visuals are for anyone", () => {
  expect(pageAt("/")).toEqual({ for: "anyone", name: "list" });
  expect(pageAt("/watch/next-word")).toEqual({ for: "anyone", name: "watch", id: "next-word" });
  expect(pageAt("/watch/next-word/")).toEqual({ for: "anyone", name: "watch", id: "next-word" });
  for (const path of ["/mine", "/watch", "/watch/", "/watch/../mine", "/watch/a/b", "/watch/%2e%2e", "/new", "//", "/public"]) expect(pageAt(path), path).toEqual({ for: "owner" });
});

test("public pages and pages of the owner never import from each other", () => {
  for (const [folder, other] of [["public", "mine"], ["mine", "public"]] as const) {
    const names = readdirSync(new URL(folder, import.meta.url)).filter((name) => /\.tsx?$/.test(name));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(readFileSync(new URL(`${folder}/${name}`, import.meta.url), "utf8"), name).not.toContain(`${other}/`);
  }
});
