/** The picture on a card of the start page: it stands still in the middle of its steps, and plays while its card is the chosen one. */
import type { Visual } from "../../../player/formats/types.ts";
import { arrange } from "../../../player/layout/arrange.ts";
import { cutOf } from "../../../player/layout/cut.ts";
import { Player } from "../../../player/play/player.ts";

/** Where it stands before it plays: that's where there is most to see. */
const SHARE = 0.6;
/** Milliseconds between its end and its next start. */
const REST = 2400;

export interface CardPicture {
  element: Element;
  play: () => void;
  pause: () => void;
  end: () => void;
}

/** The last approach of a visual by itself, or nothing if it doesn't fit. "found" says whether it's at its end. */
export function cardPicture({ plan, approaches }: Pick<Visual, "plan" | "approaches">, still: boolean, found: (yes: boolean) => void): CardPicture | undefined {
  const own = approaches.at(-1);
  const arranged = own && arrange(plan, [own], "phone");
  if (!arranged?.ok) return undefined;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let chosen = false;
  const player: Player = new Player(arranged, {
    theme: "dark",
    still,
    cut: cutOf(arranged),
    changed: ({ step, steps, playing }) => {
      found(step === steps);
      if (playing || step < steps || !chosen) return;
      rest = setTimeout(() => player.play(), REST);
    },
  });
  player.go(still ? arranged.steps : Math.max(1, Math.ceil(arranged.steps * SHARE)));
  return {
    element: player.element,
    play: () => {
      chosen = !still;
      if (chosen) player.play();
    },
    pause: () => {
      chosen = false;
      clearTimeout(rest);
      player.pause();
    },
    end: () => {
      chosen = false;
      clearTimeout(rest);
      player.end();
    },
  };
}
