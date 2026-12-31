/** What both looks share: which one is shown, and what goes on when you switch between them. */
import type { Box } from "../../../player/layout/shapes.ts";

export type Look = "now" | "apple";
export const state = {
  look: "apple" as Look,
  /** How far the visual is, so that a switch goes on at the same step. */
  moment: undefined as number | undefined,
  /** The card on the start page that was opened, and how far the page was scrolled. */
  card: undefined as number | undefined,
  /** Where its picture was. */
  art: undefined as Box | undefined,
  scroll: 0,
  /** The agent that works. */
  agent: 0,
};
export const apple = () => state.look === "apple";
