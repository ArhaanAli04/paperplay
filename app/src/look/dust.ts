/**
 * The dust: a few hundred grains of light that run through the whole app. They are letters, papers, lines of code,
 * tests and at last the parts of the visual, so that one screen becomes the next. A formation says where each grain is.
 */
export type Ink = readonly [number, number, number];
export const INK = {
  white: [243, 245, 241],
  soft: [128, 138, 134],
  dim: [70, 78, 76],
  active: [255, 143, 82],
  seen: [199, 154, 69],
  result: [157, 184, 255],
  night: [11, 13, 14],
} as const satisfies Record<string, Ink>;

export interface Grain {
  /** Its middle. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 is a dot, and 0 has sharp corners. */
  round: number;
  ink: Ink;
  /** How much of it can be seen, from 0 to 1. */
  a: number;
  /** Light around it, from 0 to 1. */
  glow: number;
  /** A ring, as a part that waits. */
  ring: boolean;
}
/** time is in seconds since the formation began. */
export type Formation = (i: number, time: number) => Partial<Grain> & { x: number; y: number };

export const GRAINS = 520;
const nothing: Grain = { x: 0, y: 0, w: 3, h: 3, round: 1, ink: INK.dim, a: 0, glow: 0, ring: false };

/** The same numbers every time, so that a picture can be taken twice. */
export function chance(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
export const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Move {
  /** Seconds that one grain needs. */
  during?: number;
  /** Seconds between the first grain and the last. */
  spread?: number;
  /** When a grain leaves, from 0 to 1. By chance, if it's left out. */
  order?: (i: number) => number;
  /** How far it swings out on its way. */
  swing?: number;
}

export class Dust {
  private now: Grain[] = Array.from({ length: GRAINS }, () => ({ ...nothing }));
  private old = this.now;
  private form: Formation = () => ({ x: 0, y: 0 });
  private began = 0;
  private move: Required<Move> = { during: 0, spread: 0, order: () => 0, swing: 0 };
  private readonly lights = new Map<Ink, HTMLCanvasElement>();
  /** Draws something over the grains, such as a frame. */
  over: ((pen: CanvasRenderingContext2D, time: number) => void) | undefined;

  private readonly canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  /** From wherever the grains are now. */
  to(form: Formation, time: number, { during = 1.1, spread = 0.5, order = (i) => chance(i + 9), swing = 0.14 }: Move = {}): void {
    this.old = this.now.map((grain) => ({ ...grain }));
    this.form = form;
    this.began = time;
    this.move = { during, spread, order, swing };
    this.over = undefined;
  }

  tick(time: number): void {
    const past = time - this.began;
    const { during, spread, order, swing } = this.move;
    this.now = this.old.map((from, i) => {
      const to: Grain = { ...nothing, ...this.form(i, past) };
      const t = during === 0 ? 1 : smooth((past - order(i) * spread) / during);
      if (t >= 1) return to;
      // One that nobody has seen yet starts where it will be
      const start = from.a < 0.01 && from.x === 0 && from.y === 0 ? { ...to, a: 0 } : from;
      const out = Math.sin(Math.PI * t) * swing * (chance(i) - 0.5) * 2;
      return {
        x: mix(start.x, to.x, t) + (to.y - start.y) * out,
        y: mix(start.y, to.y, t) - (to.x - start.x) * out,
        w: mix(start.w, to.w, t),
        h: mix(start.h, to.h, t),
        round: mix(start.round, to.round, t),
        ink: [mix(start.ink[0], to.ink[0], t), mix(start.ink[1], to.ink[1], t), mix(start.ink[2], to.ink[2], t)],
        a: mix(start.a, to.a, t),
        glow: mix(start.glow, to.glow, t),
        ring: t > 0.8 ? to.ring : false,
      };
    });
  }

  draw(time: number): void {
    const pen = this.canvas.getContext("2d");
    if (!pen) return;
    const sharp = Math.min(2, devicePixelRatio || 1);
    const [wide, high] = [this.canvas.clientWidth, this.canvas.clientHeight];
    if (this.canvas.width !== Math.round(wide * sharp) || this.canvas.height !== Math.round(high * sharp)) {
      this.canvas.width = Math.round(wide * sharp);
      this.canvas.height = Math.round(high * sharp);
    }
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, wide, high);
    for (const { x, y, w, h, ink, a, glow } of this.now) {
      if (glow < 0.02 || a < 0.02) continue;
      const size = Math.max(w, h) * 3 + 46;
      pen.globalAlpha = Math.min(1, glow * a);
      pen.drawImage(this.light(ink), x - size / 2, y - size / 2, size, size);
    }
    for (const { x, y, w, h, round, ink, a, ring } of this.now) {
      if (a < 0.02 || w < 0.2 || h < 0.2) continue;
      const colour = `rgb(${ink.map(Math.round).join(" ")})`;
      pen.globalAlpha = a;
      pen.beginPath();
      pen.roundRect(x - w / 2, y - h / 2, w, h, (Math.min(w, h) / 2) * round);
      if (ring) {
        pen.fillStyle = `rgb(${INK.night.join(" ")})`;
        pen.fill();
        pen.strokeStyle = colour;
        pen.lineWidth = 1.5;
        pen.stroke();
      } else {
        pen.fillStyle = colour;
        pen.fill();
      }
    }
    pen.globalAlpha = 1;
    this.over?.(pen, time - this.began);
  }

  /** Drawn once for each of the few colours that shine. */
  private light(ink: Ink): HTMLCanvasElement {
    const name = ink[0] > 240 && ink[2] > 200 ? INK.white : ink[2] > ink[0] ? INK.result : INK.active;
    const old = this.lights.get(name);
    if (old) return old;
    const made = document.createElement("canvas");
    made.width = made.height = 128;
    const pen = made.getContext("2d");
    if (pen) {
      const light = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [at, much] of [[0, 0.7], [0.25, 0.3], [0.6, 0.07], [1, 0]] as const) light.addColorStop(at, `rgb(${name.join(" ")} / ${much})`);
      pen.fillStyle = light;
      pen.fillRect(0, 0, 128, 128);
    }
    this.lights.set(name, made);
    return made;
  }
}
