import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { allow, originOf } from "./agents-address.ts";

const headers = readFileSync(new URL("public/_headers", import.meta.url), "utf8");

test("only the server itself counts, and never one without https", () => {
  expect(originOf(" https://agents.example/health ")).toBe("https://agents.example");
  expect(originOf("http://127.0.0.1:10000")).toBe("http://127.0.0.1:10000");
  expect([originOf(undefined), originOf(" ")]).toEqual(["", ""]);
  for (const bad of ["http://agents.example", "agents.example", "javascript:alert(1)", "https://"]) expect(() => originOf(bad), bad).toThrow();
});

test("the page may call that one server, and the sandbox still none", () => {
  const made = allow(headers, "https://agents.example");
  expect(made).toContain("connect-src 'self' https://agents.example;");
  expect(made.match(/agents\.example/g)).toHaveLength(1);
  expect(allow(headers, "")).toBe(headers);
  expect(() => allow("nothing", "")).toThrow();
});
