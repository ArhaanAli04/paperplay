import { expect, test } from "vitest";
import { pageAt } from "./pages.ts";

test("there are the list and the visuals, and nothing else", () => {
  expect(pageAt("/")).toEqual({ name: "list" });
  expect(pageAt("/watch/next-word")).toEqual({ name: "watch", id: "next-word" });
  expect(pageAt("/watch/next-word/")).toEqual({ name: "watch", id: "next-word" });
  for (const path of ["/mine", "/watch", "/watch/", "/watch/../mine", "/watch/a/b", "/watch/%2e%2e", "/new", "//", "/public"]) expect(pageAt(path), path).toEqual({ name: "nowhere" });
});
