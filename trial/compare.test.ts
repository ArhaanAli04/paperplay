import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { comparison } from "./compare.ts";

test("the comparison page fits the saved runs", () => {
  // If this fails, run: node trial/compare.ts
  expect(readFileSync(new URL("comparison.md", import.meta.url), "utf8")).toBe(comparison());
});
