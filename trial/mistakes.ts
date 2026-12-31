/**
 * Known mistakes, planted in the correct methods. The checks have to catch every one, or they can't be trusted.
 * They're in mistakes.json, because the Checker's tools in agents/ are tested with the same ones.
 */
import known from "./mistakes.json" with { type: "json" };

export interface Mistake {
  concept: string;
  approach: string;
  what: string;
  /** What to replace, and with what. Some need a second change to stay valid code. */
  change: string[][];
}

export const mistakes: Mistake[] = known;

export const plant = (code: string, { change }: Mistake): string => change.reduce((changed, [from = "", to = ""]) => replaceOnce(changed, from, to), code);

function replaceOnce(code: string, from: string, to: string): string {
  if (code.split(from).length !== 2) throw new Error(`the place for this mistake isn't in the code once: ${from}`);
  return code.replace(from, () => to);
}
