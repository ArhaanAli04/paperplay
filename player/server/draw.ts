/**
 * Draws steps for the agent server, which has no browser:  node player/server/draw.ts < wanted.json
 * It reads one question, writes a list of SVG files as JSON, and ends. The server has checked the plan and the records before.
 */
import { text } from "node:stream/consumers";
import { draw, file } from "../draw/draw.ts";
import type { ThemeName } from "../draw/theme.ts";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import { arrange, type Arranged } from "../layout/arrange.ts";
import type { SizeName } from "../layout/sizes.ts";

export interface Question {
  plan: DrawingPlan;
  approaches: { name: string; record: StepRecord }[];
  pictures: { step: number; size: SizeName; theme: ThemeName }[];
  /** How many dots there are for one pixel of the layout. */
  scale: number;
}

export type Answer = { ok: true; svgs: string[] } | { ok: false; problems: string[] };

export function answer({ plan, approaches, pictures, scale }: Question): Answer {
  const known = new Map<SizeName, Arranged>();
  const svgs: string[] = [];
  for (const { step, size, theme } of pictures) {
    const arranged = known.get(size) ?? arrange(plan, approaches, size);
    known.set(size, arranged);
    if (!arranged.ok) return arranged;
    svgs.push(file(draw(arranged.at(step), theme), theme, scale));
  }
  return { ok: true, svgs };
}

if (import.meta.main) process.stdout.write(JSON.stringify(answer(JSON.parse(await text(process.stdin)))));
