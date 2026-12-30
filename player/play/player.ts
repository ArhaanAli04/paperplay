/**
 * Plays a visual in a web page. The buttons belong to whoever uses it: they call play, pause, forward, back, restart,
 * go and pace, and "changed" tells them what to show.
 */
import { paint } from "../draw/canvas.ts";
import { draw } from "../draw/draw.ts";
import type { El } from "../draw/element.ts";
import { change, toPage } from "../draw/page.ts";
import type { ThemeName } from "../draw/theme.ts";
import type { Arranged } from "../layout/arrange.ts";
import { Clock } from "./clock.ts";
import { type Film, filmOf } from "./film.ts";

export interface Options {
  theme: ThemeName;
  /** Steps change without sliding. */
  still?: boolean;
  changed?: (now: { step: number; steps: number; playing: boolean }) => void;
}

/** With more parts than this, a picture is painted on a canvas. Below it, every part is an element of its own. */
const MANY = 150;
/** Whoever comes back to a page after a while goes on where they were. */
const LONGEST = 100;
/** Sharper than this, nobody sees a difference on a moving part, but every one costs time. */
const SHARPEST = 2;

export class Player {
  readonly element: SVGElement | HTMLCanvasElement;
  readonly film: Film;
  private readonly clock: Clock;
  private readonly options: Options;
  private shown: El;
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
    this.shown = draw(this.film.at(1), options.theme);
    const parts = Math.max(...[1, arranged.steps].map((n) => arranged.at(n).panels.reduce((sum, { shapes }) => sum + shapes.length, 0)));
    this.element = parts > MANY ? canvasFor(this.shown) : toPage(this.shown);
    this.show();
    if (!(this.element instanceof HTMLCanvasElement)) return;
    // A canvas has as many dots as it is large on the screen, or it would look blurred
    const width = Number(this.shown.attrs.width);
    this.watcher = new ResizeObserver(([entry]) => {
      const scale = (entry?.contentRect.width ?? 0) / width;
      if (scale === 0 || Math.abs(scale - this.scale) < 0.01) return;
      this.scale = scale;
      this.show();
    });
    this.watcher.observe(this.element);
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
    const next = draw(this.film.at(this.clock.moment), this.options.theme);
    if (this.element instanceof HTMLCanvasElement) {
      paint(this.element, next, Math.min(SHARPEST, window.devicePixelRatio * this.scale));
      const spoken = String(next.attrs["aria-label"]);
      if (this.element.getAttribute("aria-label") !== spoken) this.element.setAttribute("aria-label", spoken);
    } else change(this.element, this.shown, next);
    this.shown = next;
    // Only when there's something new to show, or the whole page would be laid out again for every picture
    const now = `${this.step} ${this.playing}`;
    if (this.told === now) return;
    this.told = now;
    this.options.changed?.({ step: this.step, steps: this.film.steps, playing: this.playing });
  }
}

function canvasFor({ attrs }: El): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  // Like an SVG, it's as wide as planned, unless the page says otherwise
  Object.assign(canvas.style, { width: "100%", maxWidth: `var(--widest, ${attrs.width}px)`, display: "block" });
  canvas.setAttribute("role", "img");
  return canvas;
}
