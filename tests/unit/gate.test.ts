import { expect, test } from "vitest";

test("fails on purpose, to see that GitHub blocks the merge", () => {
  expect("red").toBe("green");
});
