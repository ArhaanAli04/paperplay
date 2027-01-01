/** Signs in as the owner of the test copy once, for every test that isn't about signing in. */
import { expect, test as setup } from "@playwright/test";
import { OWNERS } from "../../playwright.config.ts";
import { OWNER } from "../copy/neon.ts";

setup("the owner signs in", async ({ request, baseURL }) => {
  const app = baseURL ?? "";
  const started = await request.post("/api/login", { headers: { Origin: app }, data: { back: "/" } });
  const { url }: { url: string } = await started.json();
  const back = await request.get(url.replace("/google?", "/google/as?").concat(`&who=${OWNER}`), { maxRedirects: 0 });
  const verifier = new URL(back.headers().location ?? "").searchParams.get("neon_auth_session_verifier");
  expect((await request.get(`/api/session?verifier=${verifier}`)).status()).toBe(200);
  const { cookies } = await request.storageState();
  const localStorage = [{ name: "signed-in", value: OWNER }, { name: "started", value: "yes" }];
  const { writeFile, mkdir } = await import("node:fs/promises");
  await mkdir("test-results", { recursive: true });
  await writeFile(OWNERS, JSON.stringify({ cookies, origins: [{ origin: app, localStorage }] }));
});
