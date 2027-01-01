import { expect, test } from "vitest";
import { pageAt } from "./pages.ts";

test("there are the list, the visuals and the settings, and nothing else", () => {
  expect(pageAt("/")).toEqual({ name: "list" });
  expect(pageAt("/watch/next-word")).toEqual({ name: "watch", id: "next-word" });
  expect(pageAt("/watch/next-word/")).toEqual({ name: "watch", id: "next-word" });
  expect(pageAt("/settings")).toEqual({ name: "settings" });
  for (const path of ["/mine", "/settings/a", "/setting", "/watch", "/watch/", "/watch/../mine", "/watch/a/b", "/watch/%2e%2e", "/new", "//", "/public"]) expect(pageAt(path), path).toEqual({ name: "nowhere" });
});
