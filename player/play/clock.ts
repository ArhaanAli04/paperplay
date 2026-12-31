/**
 * Play, pause, one step forward, one step back, start again, and the speed. It only knows the time and the number of
 * steps. It never rests between two steps, so whoever stops it sees a picture that really happened.
 */
import type { Film } from "./film.ts";

export const SPEEDS = [0.5, 1, 2, 4] as const;

export class Clock {
  /** 3 is step 3, and 3.5 is on the way from 3 to 4. */
  moment = 1;
  playing = false;
  speed = 1;
  /** Where a single step, or a pause in the middle of one, comes to rest. */
  private goal: number | undefined;
  private readonly film: Pick<Film, "steps" | "step" | "moves">;
  private readonly still: boolean;

  constructor(film: Pick<Film, "steps" | "step" | "moves">, still = false) {
    this.film = film;
    this.still = still;
  }

  /** The step whose words and numbers are shown. */
  get step(): number {
    return Math.ceil(this.moment);
  }

  private get goingBack(): boolean {
    return this.goal !== undefined && this.goal < this.moment;
  }

  /** Does the picture change by itself right now? */
  get running(): boolean {
    return this.playing || this.goal !== undefined;
  }

  /** At the end, it starts from the beginning. */
  play(): void {
    if (this.moment >= this.film.steps) this.moment = 1;
    this.goal = undefined;
    this.playing = this.film.steps > 1;
  }

  /** What has started to move still arrives. */
  pause(): void {
    if (this.playing) this.slideTo(this.step);
  }

  /** Whoever presses this quickly gets on quickly: a movement that hasn't finished is over at once. */
  forward(): void {
    this.moment = this.goingBack ? (this.goal ?? 1) : this.step;
    this.slideTo(Math.min(this.film.steps, this.moment + 1));
  }

  back(): void {
    if (this.goingBack) this.moment = this.goal ?? 1;
    const goal = Math.max(1, this.step - 1);
    // Nothing moves in the last part of a step, so the way back leaves that out
    this.moment = Math.min(this.moment, goal + this.film.moves);
    this.slideTo(goal);
  }

  /** From the first step again, and it goes on playing if it was. */
  restart(): void {
    this.go(1);
  }

  /** Straight to a step, without the way there. */
  go(step: number): void {
    this.moment = Math.max(1, Math.min(this.film.steps, Math.round(step)));
    this.goal = undefined;
  }

  /** Some time has passed. */
  tick(milliseconds: number): void {
    const by = (Math.max(0, milliseconds) * this.speed) / this.film.step;
    if (this.playing) {
      this.moment = Math.min(this.film.steps, this.moment + by);
      if (this.moment === this.film.steps) this.playing = false;
    } else if (this.goal !== undefined) {
      const ahead = this.goal > this.moment;
      this.moment = ahead ? this.moment + by : this.moment - by;
      // Forward, everything has arrived when the moving part of the step is over
      if (ahead ? this.moment >= this.goal - 1 + this.film.moves : this.moment <= this.goal) this.rest(this.goal);
    }
  }

  private slideTo(goal: number): void {
    this.playing = false;
    if (this.still || goal === this.moment) this.rest(goal);
    else this.goal = goal;
  }

  private rest(goal: number): void {
    this.moment = goal;
    this.goal = undefined;
  }
}
