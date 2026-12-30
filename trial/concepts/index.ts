import type { Concept } from "../types.ts";
import { birds } from "./birds.ts";
import { nextWord } from "./next-word.ts";
import { route } from "./route.ts";

export const concepts: Concept[] = [route, nextWord, birds];

export function conceptBy(id: string): Concept {
  const found = concepts.find((concept) => concept.id === id);
  if (!found) throw new Error(`there is no concept called ${id}`);
  return found;
}
