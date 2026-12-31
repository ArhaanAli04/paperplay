import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { StepRecord } from "../../../player/formats/types.ts";
import type { Player } from "../../../player/play/player.ts";
import { type Job, runHere } from "../../../sandbox/browser/run.ts";
import { Carry, type Scene } from "./carry.ts";

/** What stands beside the pictures while their code runs on this device. */
export interface Rerun {
  state: "runs" | "ran" | "failed";
  sentence: string;
  /**
   * How many steps each approach has recorded. Not how long each took: on such a small example, that says more about the
   * device than about the method, and the first one always looks slower.
   */
  recorded: number[];
  /** It takes so long that somebody may want to stop it. */
  long: boolean;
}

/** "ran" with the longest time that's likely, so that there's room for it. */
export const SENTENCES = { runs: "Runs on this device.", ran: "Ran here in 1000\u00A0ms.", failed: "It couldn’t run here.", offline: "No internet to run it." };

/** The time is for all approaches together. */
const ranIn = (took: number) => SENTENCES.ran.replace("1000", String(Math.max(1, Math.round(took))));

/** Milliseconds that the code is seen at least, that the result stays, and until the button offers to stop it. */
const [SEEN, STAYS, LONG] = [1100, 1300, 1500];
const wait = (time: number, stop: AbortSignal) =>
  new Promise<void>((done) => {
    const end = setTimeout(done, time);
    stop.addEventListener("abort", () => {
      clearTimeout(end);
      done();
    });
  });

interface Props {
  jobs: Job[];
  place: RefObject<HTMLDivElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  still: boolean;
  tell: (what: (player: Player) => void) => void;
  /** The pictures as they are now. */
  here: () => Scene | undefined;
  /** Where the pictures of new records would start, or nothing if they don't fit. */
  first: (records: StepRecord[]) => Scene | undefined;
  /** Puts new records in place of the old ones. */
  put: (records: StepRecord[]) => void;
}

/** Runs the code behind the pictures on this device, and plays what it recorded. */
export function useRerun(props: Props): { rerun: Rerun | undefined; press: () => void; stop: () => void } {
  const [rerun, setRerun] = useState<Rerun>();
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const running = useRef<{ control: AbortController; carry: Carry | undefined }>(undefined);

  const stop = useCallback(() => {
    const now = running.current;
    if (!now) return;
    running.current = undefined;
    now.control.abort();
    now.carry?.end();
    setRerun(undefined);
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    const { jobs, place, canvas, still, tell, here } = latest.current;
    const from = here();
    if (!from) return;
    const control = new AbortController();
    const { signal } = control;
    const rooms = [...(place.current?.querySelectorAll<HTMLElement>(".pic") ?? [])];
    const carry = still || !canvas.current ? undefined : new Carry(canvas.current, rooms);
    running.current = { control, carry };
    const say = (state: Rerun["state"], more: Partial<Rerun> = {}) => setRerun({ state, sentence: SENTENCES[state], recorded: [], long: false, ...more });
    const codes = jobs.map(({ code }) => code);

    tell((player) => player.pause());
    say("runs");
    carry?.toCode(from, codes);
    const slow = setTimeout(() => {
      if (!signal.aborted) say("runs", { long: true });
    }, LONG);
    const [ran] = await Promise.all([runHere(jobs, signal), wait(SEEN, signal)]);
    clearTimeout(slow);
    if (signal.aborted) return;

    const good = ran.flatMap((one) => (one.ok ? [one] : []));
    const records = good.map(({ record }) => record);
    const to = good.length === jobs.length ? latest.current.first(records) : undefined;
    if (to) {
      say("ran", { sentence: ranIn(good.reduce((sum, { took }) => sum + took, 0)), recorded: records.map(({ steps }) => steps.length) });
      carry?.found(codes);
    } else say("failed", ran.some((one) => !one.ok && one.why === "offline") ? { sentence: SENTENCES.offline } : {});
    await wait(to ? STAYS : 2 * STAYS, signal);
    if (signal.aborted) return;

    if (to) {
      tell((player) => player.go(1));
      latest.current.put(records);
    }
    setRerun(undefined);
    await carry?.toPicture(to ?? from);
    if (signal.aborted) return;
    stop();
    // After a failure, the saved one goes on where it was
    latest.current.tell((player) => {
      if (to || player.step < player.film.steps) player.play();
    });
  }, [stop]);

  const press = useCallback(() => {
    if (running.current) stop();
    else void start();
  }, [start, stop]);
  return { rerun, press, stop };
}
