import { expect, test } from "vitest";
import service from "./index.ts";

const app = { ASSETS: { fetch: (address: URL) => Promise.resolve(new Response(`the file ${address.pathname}`)) } };
const ask = (path: string, { method = "GET", accept = "*/*" } = {}) => service.fetch(new Request(`https://paperplay.test${path}`, { method, headers: { Accept: accept } }), app);
const page = "text/html,application/xhtml+xml,*/*;q=0.8";

test("says that it's there", async () => {
  expect(await (await ask("/api/health")).json()).toEqual({ status: "ok" });
});

test("everything else under /api/ is closed until there's a login", async () => {
  for (const path of ["/api", "/api/", "/api/visuals", "/api/visuals/route", "/api/health/more"]) {
    for (const method of ["GET", "POST", "DELETE"]) expect((await ask(path, { method, accept: page })).status, `${method} ${path}`).toBe(401);
  }
});

test("every page is the app, which knows its pages", async () => {
  for (const path of ["/watch/route", "/mine", "/nowhere"]) expect(await (await ask(path, { accept: page })).text(), path).toBe("the file /");
});

test("a file that doesn't exist is said not to exist", async () => {
  expect((await ask("/public/visuals/nothing.json")).status).toBe(404);
  expect((await ask("/watch/route", { method: "POST", accept: page })).status).toBe(404);
});
