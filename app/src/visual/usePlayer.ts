import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { Arranged } from "../../../player/layout/arrange.ts";
import type { Box } from "../../../player/layout/shapes.ts";
import { Player } from "../../../player/play/player.ts";

export interface Now {
  step: number;
  playing: boolean;
}

const START: Now = { step: 1, playing: false };

export interface Films {
  arranged: Extract<Arranged, { ok: true }>;
  cut: Box;
}

/**
 * Puts one picture for each approach into the elements ".pic" of "place". A new size or motion setting makes a new
 * player, which goes on where the old one was. "moved" is called for every picture, with how far it is.
 */
export function usePlayer(films: Films | undefined, still: boolean, moved: (share: number) => void) {
  const place: RefObject<HTMLDivElement | null> = useRef(null);
  const player = useRef<Player>(null);
  const last = useRef(START);
  const speed = useRef(1);
  const [now, setNow] = useState(START);

  useEffect(() => {
    if (!films) return undefined;
    const { step, playing } = last.current;
    const changed = (next: Now) => {
      last.current = { step: next.step, playing: next.playing };
      setNow(last.current);
    };
    const one = new Player(films.arranged, { theme: "dark", still, changed, moved, cut: films.cut });
    one.pace(speed.current);
    one.go(step);
    if (playing) one.play();
    player.current = one;
    place.current?.querySelectorAll(".pic").forEach((room, i) => room.replaceChildren(...one.elements.slice(i, i + 1)));
    return () => one.end();
  }, [films, still, moved]);

  const tell = useCallback((what: (player: Player) => void) => {
    if (player.current) what(player.current);
  }, []);
  const pace = useCallback(
    (next: number) => {
      speed.current = next;
      tell((one) => one.pace(next));
    },
    [tell],
  );
  return { place, now, tell, pace };
}
