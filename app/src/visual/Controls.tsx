import type { ReactNode } from "react";
import { SPEEDS } from "../../../player/play/clock.ts";
import type { Player } from "../../../player/play/player.ts";
import type { Now } from "./usePlayer.ts";

interface Props {
  now: Now;
  steps: number;
  tell: (what: (player: Player) => void) => void;
  pace: (speed: number) => void;
}

/** The signs on the buttons, drawn on a field of 24 by 24. */
const SIGNS = {
  play: "M8 5.5v13l10.5-6.5z",
  pause: "M7 5.5h3.6v13H7zM13.4 5.5H17v13h-3.6z",
  forward: "M6 5.5v13l8.5-6.5zM15.5 5.5h2.8v13h-2.8z",
  back: "M18 5.5v13L9.5 12zM5.7 5.5h2.8v13H5.7z",
  restart: "M12 5a7 7 0 1 1-6.7 5h2.3A4.8 4.8 0 1 0 12 7.2V10L7.5 6.1 12 2.2z",
};

function Sign({ name }: { name: keyof typeof SIGNS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={SIGNS[name]} />
    </svg>
  );
}

function Button({ says, keys, pressed, className, off, children }: { says: string; keys?: string; pressed: () => void; className?: string; off?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={className} aria-label={says} aria-keyshortcuts={keys} title={says} aria-disabled={off} onClick={pressed}>
      {children}
    </button>
  );
}

export function Controls({ now, steps, tell, pace }: Props) {
  return (
    <div className="controls">
      <input type="range" aria-label="Step" min={1} max={steps} value={now.step} onChange={(event) => { const step = Number(event.target.value); tell((player) => player.go(step)); }} />
      <output>
        {now.step} of {steps}
      </output>
      <Button says="Start again" pressed={() => tell((player) => player.restart())}>
        <Sign name="restart" />
      </Button>
      <Button says="One step back" keys="ArrowLeft" off={now.step === 1} pressed={() => tell((player) => player.back())}>
        <Sign name="back" />
      </Button>
      <button type="button" className="play" aria-keyshortcuts="Space" onClick={() => tell(toggle)}>
        <Sign name={now.playing ? "pause" : "play"} />
        {now.playing ? "Pause" : "Play"}
      </button>
      <Button says="One step forward" keys="ArrowRight" off={now.step === steps} pressed={() => tell((player) => player.forward())}>
        <Sign name="forward" />
      </Button>
      <select aria-label="Speed" defaultValue={1} onChange={(event) => pace(Number(event.target.value))}>
        {SPEEDS.map((speed) => (
          <option key={speed} value={speed}>
            {speed}×
          </option>
        ))}
      </select>
    </div>
  );
}

export const toggle = (player: Player) => (player.playing ? player.pause() : player.play());
