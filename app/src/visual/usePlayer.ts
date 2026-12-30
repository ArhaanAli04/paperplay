import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { ThemeName } from "../../../player/draw/theme.ts";
import type { Arranged } from "../../../player/layout/arrange.ts";
import { Player } from "../../../player/play/player.ts";

export interface Now {
  step: number;
  playing: boolean;
}

const START: Now = { step: 1, playing: false };

/** Puts a player into "place". A new size, theme or motion setting makes a new one, which goes on where the old one was. */
export function usePlayer(arranged: Extract<Arranged, { ok: true }> | undefined, theme: ThemeName, still: boolean) {
  const place: RefObject<HTMLDivElement | null> = useRef(null);
  const player = useRef<Player>(null);
  const last = useRef(START);
  const speed = useRef(1);
  const [now, setNow] = useState(START);

  useEffect(() => {
    if (!arranged) return undefined;
    const { step, playing } = last.current;
    const changed = (next: Now) => {
      last.current = { step: next.step, playing: next.playing };
      setNow(last.current);
    };
    const one = new Player(arranged, { theme, still, changed });
    one.pace(speed.current);
    one.go(step);
    if (playing) one.play();
    player.current = one;
    place.current?.replaceChildren(one.element);
    return () => one.end();
  }, [arranged, theme, still]);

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
