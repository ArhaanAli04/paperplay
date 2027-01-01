/**
 * The Reviewer's plain checks for the agent server:  node player/server/review.ts < wanted.json
 * It compares every picture of a visual with the record, on the phone and on the laptop. The server has checked the plan
 * and the records before.
 */
import { text } from "node:stream/consumers";
import { review } from "../review/review.ts";
import type { Question } from "./try.ts";

if (import.meta.main) {
  const { plan, approaches }: Question = JSON.parse(await text(process.stdin));
  process.stdout.write(JSON.stringify(review(plan, approaches)));
}
