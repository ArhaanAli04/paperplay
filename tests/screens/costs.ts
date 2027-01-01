import type { Page } from "@playwright/test";
import type { Costs } from "../../app/src/settings/costs.ts";
import { OPEN } from "../copy/agents.ts";
import { money } from "../copy/costs.ts";

/** From now on, the page has an agent server of its own for money. "away" is one that sleeps. */
export async function costs(page: Page, more: Partial<Costs> | "away" = {}): Promise<ReturnType<typeof money>> {
  const server = money(more === "away" ? {} : more);
  await page.unroute("http://127.0.0.1:4176/costs");
  await page.route("http://127.0.0.1:4176/costs", (route) => {
    const asked = route.request();
    if (asked.method() === "OPTIONS") return route.fulfill({ status: 204, headers: OPEN });
    if (more === "away") return route.abort();
    const [status, json] = asked.method() === "POST" ? server.change(asked.postDataJSON()) : ([200, server.now()] as const);
    return route.fulfill({ status, headers: OPEN, json });
  });
  return server;
}
