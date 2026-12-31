/** What every screen gets: the dust behind it, the light in the room, one clock, and a way to the next screen. */
import { Dust, type Formation, type Move } from "../../../app/src/look/dust.ts";
import type { Rect } from "./formations.ts";

export type Tone = "off" | "search" | "found" | "low";
export interface Ways {
  ids: string[];
}
export type Go =
  | { to: "login" | "first" | "home" | "typing" | "cannot" }
  | { to: "working"; from: number; ids: string[] }
  | { to: "check"; ids: string[] }
  | { to: "watch"; visual: string; ids: string[]; from?: Rect; yours?: boolean };
export interface Screen {
  /** Gets the seconds since the screen began. */
  tick?: (time: number) => void;
  leave?: () => void;
}
export type Build = (app: App, go: Go) => Screen;

export class App {
  readonly dust: Dust;
  /** The dust stays out of the way while a visual plays. */
  asleep = false;
  private screen: Screen = {};
  private began = 0;
  private now = 0;

  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly room: HTMLElement;
  private readonly builders: Record<Go["to"], Build>;
  /** Stands still after so many seconds, for a picture. */
  private readonly still: number | undefined;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, room: HTMLElement, builders: Record<Go["to"], Build>, still?: number) {
    [this.root, this.canvas, this.room, this.builders, this.still] = [root, canvas, room, builders, still];
    this.dust = new Dust(canvas);
  }
  get wide(): boolean {
    return matchMedia("(min-width: 1000px)").matches;
  }
  get calm(): boolean {
    return !this.stands && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  get stands(): boolean {
    return this.still !== undefined;
  }

  go(next: Go): void {
    this.screen.leave?.();
    this.began = this.now;
    this.asleep = false;
    this.root.replaceChildren();
    window.scrollTo(0, 0);
    this.root.dataset["screen"] = next.to;
    this.screen = this.builders[next.to](this, next);
    if (this.still === undefined) return;
    for (let time = 0; time <= this.still; time += 0.04) this.step(this.began + time);
    this.dust.draw(this.now);
  }
  start(): void {
    if (this.still !== undefined) return;
    const frame = (time: number) => {
      this.step(time / 1000);
      if (!this.asleep) this.dust.draw(this.now);
      requestAnimationFrame(frame);
    };
    this.now = performance.now() / 1000;
    requestAnimationFrame(frame);
  }
  private step(time: number): void {
    this.now = time;
    this.screen.tick?.(time - this.began);
    if (!this.asleep) this.dust.tick(time);
  }

  /** Sends the dust into another form. People who asked for less motion see it change at once. */
  form(form: Formation, move: Move = {}): void {
    this.dust.to(form, this.now, this.calm ? { ...move, during: 0 } : move);
  }
  sleep(): void {
    this.asleep = true;
    this.canvas.getContext("2d")?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  tone(tone: Tone, x = 50, y = 38): void {
    this.room.dataset["tone"] = tone;
    this.room.style.setProperty("--x", `${x}%`);
    this.room.style.setProperty("--y", `${y}%`);
  }
}

export const html = (text: string): DocumentFragment => {
  const template = document.createElement("template");
  template.innerHTML = text;
  return template.content;
};
export const part = (within: ParentNode, selector: string): HTMLElement => partOf(within, selector, HTMLElement);
export function partOf<E extends Element>(within: ParentNode, selector: string, kind: new () => E): E {
  const found = within.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`The page has no ${selector}.`);
  return found;
}
export const write = (element: Element, text: string) => {
  if (element.textContent !== text) element.textContent = text;
};
export const rect = (element: Element): Rect => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};
/** Moves an element from where something stood to its own place. */
export function fly(element: HTMLElement, from: Rect, app: App, delay = 0): void {
  if (app.stands || app.calm) return;
  const to = rect(element);
  const scale = Math.min(from.width / to.width, from.height / to.height);
  const [dx, dy] = [from.x + from.width / 2 - to.x - to.width / 2, from.y + from.height / 2 - to.y - to.height / 2];
  element.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }], { duration: 900, delay, easing: "cubic-bezier(0.6, 0, 0.1, 1)", fill: "backwards" });
}
