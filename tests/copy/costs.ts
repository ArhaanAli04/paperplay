/** What the agent server says about money, for the tests. agents/tests/test_costs.py compares its first answer with that of the real one. */
import { readFileSync } from "node:fs";
import type { Costs, Wanted } from "../../app/src/settings/costs.ts";

const FIRST: Costs = JSON.parse(readFileSync(new URL("costs.json", import.meta.url), "utf8"));

/** A server with its own switch and limit. "change" answers as the real one does. */
export function money(more: Partial<Costs> = {}): { now: () => Costs; change: (wanted: Wanted) => [number, object] } {
  let costs: Costs = { ...FIRST, ...more };
  return {
    now: () => costs,
    change: ({ paid, rupees_a_month }) => {
      if (paid && rupees_a_month === null) return [409, { problem: "Choose a monthly limit first." }];
      costs = { ...costs, paid, rupees_a_month };
      return [200, costs];
    },
  };
}
