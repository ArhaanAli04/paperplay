import { type ReactNode, type RefObject, useState } from "react";
import type { Player } from "../../../player/play/player.ts";
import { Icon } from "../look/Icon.tsx";
import type { Now } from "./usePlayer.ts";

interface Props {
  now: Now;
  steps: number;
  tell: (what: (player: Player) => void) => void;
  pace: (speed: number) => void;
  /** What fills the line that shows how far it is. The player moves it, because the page changes only from step to step. */
  line: RefObject<HTMLElement | null>;
  /** One more button, at the right. */
  children?: ReactNode;
}

const SPEEDS = [1, 2, 4, 0.5];
const written = (speed: number) => `${speed === 0.5 ? "½" : speed}×`;

export function Controls({ now, steps, tell, pace, line, children }: Props) {
  const [speed, setSpeed] = useState(1);
  const faster = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;
    setSpeed(next);
    pace(next);
  };
  const over = now.step === steps && !now.playing;
  return (
    <footer className="controls">
      <div className="line">
        <i className="track">
          <i ref={line} className="way" />
        </i>
        <input
          type="range"
          aria-label="Step"
          min={1}
          max={steps}
          value={now.step}
          onChange={(event) => {
            const step = Number(event.target.value);
            tell((player) => {
              player.pause();
              player.go(step);
            });
          }}
        />
        <span aria-hidden="true">{now.step}</span>
        <span aria-hidden="true">{steps}</span>
      </div>
      <div className="keys">
        <button type="button" className="speed glass" aria-label={`Speed ${written(speed)}`} onClick={faster}>
          {written(speed)}
        </button>
        <div className="trio glass">
          <button type="button" className="sign" aria-label="One step back" aria-keyshortcuts="ArrowLeft" aria-disabled={now.step === 1} onClick={() => tell((player) => player.back())}>
            <Icon of="before" />
          </button>
          <button type="button" className="play" aria-label={now.playing ? "Pause" : over ? "Play again" : "Play"} aria-keyshortcuts="Space" onClick={() => tell(toggle)}>
            <Icon of={now.playing ? "pause" : over ? "again" : "play"} />
          </button>
          <button type="button" className="sign" aria-label="One step forward" aria-keyshortcuts="ArrowRight" aria-disabled={now.step === steps} onClick={() => tell((player) => player.forward())}>
            <Icon of="next" />
          </button>
        </div>
        {children}
      </div>
      <output className="unseen">
        {now.step} of {steps}
      </output>
    </footer>
  );
}

export const toggle = (player: Player) => (player.playing ? player.pause() : player.play());
