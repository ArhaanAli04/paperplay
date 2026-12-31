/**
 * Plays a visual in a web page. The buttons belong to whoever uses it: they call play, pause, forward, back, restart,
 * go and pace, and "changed" tells them what to show.
 */
import { paint } from "../draw/canvas.ts";
import { draw, drawPanel } from "../draw/draw.ts";
import type { El } from "../draw/element.ts";
import { change, toPage } from "../draw/page.ts";
import type { ThemeName } from "../draw/theme.ts";
import type { Arranged } from "../layout/arrange.ts";
import type { Box } from "../layout/shapes.ts";
import { Clock } from "./clock.ts";
import { type Film, filmOf } from "./film.ts";

export interface Options {
  theme: ThemeName;
  /** Steps change without sliding. */
  still?: boolean;
  /** One picture for each approach, with only this part of its room and without the words. */
  cut?: Box;
  /** For every picture: how far it is, from 0 to 1. It may only change what costs the page nothing, such as a transform. */
  moved?: (share: number) => void;
  changed?: (now: { step: number; steps: number; playing: boolean }) => void;
}

/** With more parts than this, a picture is painted on a canvas. Below it, every part is an element of its own. */
const MANY = 150;
/** Whoever comes back to a page after a while goes on where they were. */
const LONGEST = 100;
/** Sharper than this, nobody sees a difference on a moving part, but every one costs time. */
const SHARPEST = 2;

export class Player {
  /** The whole picture, or one for each approach. */
  readonly elements: (SVGElement | HTMLCanvasElement)[];
  readonly film: Film;
  private readonly clock: Clock;
  private readonly options: Options;
  private shown: El[];
  private waiting: number | undefined;
  private before: number | undefined;
  private told = "";
  /** How much larger than planned the page shows a canvas. */
  private scale = 1;
  private readonly watcher: ResizeObserver | undefined;

  constructor(arranged: Extract<Arranged, { ok: true }>, options: Options) {
    this.options = options;
    this.film = filmOf(arranged, options.still);
    this.clock = new Clock(this.film, options.still);
    this.shown = this.drawn(1);
    const parts = Math.max(...[1, arranged.steps].map((n) => arranged.at(n).panels.reduce((sum, { shapes }) => sum + shapes.length, 0)));
    this.elements = this.shown.map((picture) => (parts > MANY ? canvasFor(picture, options.cut !== undefined) : toPage(picture)));
    this.show();
    const [first] = this.elements;
    if (!(first instanceof HTMLCanvasElement)) return;
    // A canvas has as many dots as it is large on the screen, or it would look blurred
    const { width, height } = this.shown[0]?.attrs ?? {};
    this.watcher = new ResizeObserver(([entry]) => {
      const room = entry?.contentRect;
      const scale = room ? Math.min(room.width / Number(width), options.cut ? room.height / Number(height) : Infinity) : 0;
      if (scale === 0 || Math.abs(scale - this.scale) < 0.01) return;
      this.scale = scale;
      this.show();
    });
    this.watcher.observe(first);
  }

  /** The whole picture, or the first one. */
  get element(): SVGElement | HTMLCanvasElement {
    const [first] = this.elements;
    if (!first) throw new Error("There is no picture.");
    return first;
  }

  private drawn(moment: number): El[] {
    const { theme, cut } = this.options;
    const picture = this.film.at(moment);
    return cut ? picture.panels.map((_, i) => drawPanel(picture, i, cut, theme)) : [draw(picture, theme)];
  }

  play(): void {
    this.does(() => this.clock.play());
  }
  pause(): void {
    this.does(() => this.clock.pause());
  }
  forward(): void {
    this.does(() => this.clock.forward());
  }
  back(): void {
    this.does(() => this.clock.back());
  }
  restart(): void {
    this.does(() => this.clock.restart());
  }
  go(step: number): void {
    this.does(() => this.clock.go(step));
  }
  /** 1 is the usual speed, and 2 is twice as fast. */
  pace(speed: number): void {
    this.does(() => {
      this.clock.speed = speed;
    });
  }

  get step(): number {
    return this.clock.step;
  }
  get playing(): boolean {
    return this.clock.playing;
  }

  /** Nothing moves any more once the visual has left the page. */
  end(): void {
    this.watcher?.disconnect();
    if (this.waiting !== undefined) cancelAnimationFrame(this.waiting);
    this.waiting = undefined;
    this.before = undefined;
  }

  private does(what: () => void): void {
    what();
    this.show();
    if (this.clock.running && this.waiting === undefined) this.waiting = requestAnimationFrame(this.next);
  }

  private readonly next = (now: number): void => {
    this.waiting = undefined;
    this.clock.tick(Math.min(LONGEST, this.before === undefined ? 0 : now - this.before));
    this.before = now;
    this.show();
    if (this.clock.running) this.waiting = requestAnimationFrame(this.next);
    else this.before = undefined;
  };

  private show(): void {
    const next = this.drawn(this.clock.moment);
    for (const [i, element] of this.elements.entries()) {
      const [picture, old] = [next[i], this.shown[i]];
      if (!picture || !old) continue;
      if (element instanceof HTMLCanvasElement) {
        paint(element, picture, Math.min(SHARPEST, window.devicePixelRatio * this.scale));
        const spoken = String(picture.attrs["aria-label"]);
        if (element.getAttribute("aria-label") !== spoken) element.setAttribute("aria-label", spoken);
      } else change(element, old, picture);
    }
    this.shown = next;
    this.options.moved?.((this.clock.moment - 1) / Math.max(1, this.film.steps - 1));
    // Only when there's something new to show, or the whole page would be laid out again for every picture
    const now = `${this.step} ${this.playing}`;
    if (this.told === now) return;
    this.told = now;
    this.options.changed?.({ step: this.step, steps: this.film.steps, playing: this.playing });
  }
}

function canvasFor({ attrs }: El, fills: boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  // The page gives the room, and the picture is as large as it can be in there
  if (fills) {
    Object.assign(canvas.style, { width: "100%", height: "100%", objectFit: "contain", display: "block" });
    return canvas;
  }
  // Like an SVG, it's as wide as planned, unless the page says otherwise
  Object.assign(canvas.style, { width: "100%", maxWidth: `var(--widest, ${attrs.width}px)`, display: "block" });
  return canvas;
}
