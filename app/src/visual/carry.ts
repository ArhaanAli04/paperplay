/** Pictures that turn into the code behind them, and back. It's the dust that carries them, as on the start page. */
import type { Box, Shape } from "../../../player/layout/shapes.ts";
import { Dust, type Formation, GRAINS, type Move, smooth } from "../look/dust.ts";
import { placeOf } from "../look/fly.ts";
import { among, code, parts } from "../look/formations.ts";

/** One step of a visual: the shapes of each picture, and the part of its room that is shown. */
export interface Scene {
  shapes: Shape[][];
  cut: Box;
}
/** Seconds until the dust is where it goes, and until the picture has taken over from it. */
const [CARRIED, SHOWN] = [1, 0.35];

export class Carry {
  private readonly dust: Dust;
  private readonly rooms: HTMLElement[];
  private readonly boxes: Box[];
  private readonly began = performance.now();
  private frame: number | undefined;
  /** How much of the pictures can be seen, at a time. */
  private seen: (time: number) => number = () => 1;

  constructor(canvas: HTMLCanvasElement, rooms: HTMLElement[]) {
    [this.dust, this.rooms] = [new Dust(canvas), rooms];
    const { x, y } = placeOf(canvas);
    this.boxes = rooms.map((room) => {
      const box = placeOf(room);
      return { ...box, x: box.x - x, y: box.y - y };
    });
  }

  private time = () => (performance.now() - this.began) / 1000;
  private each = (form: (i: number, room: Box) => Formation) => among(this.boxes.map((room, i) => form(i, room)));
  private picture = ({ shapes, cut }: Scene, hidden: number) => this.each((i, room) => parts(shapes[i] ?? [], cut, () => room, { hidden, grains: Math.floor(GRAINS / this.boxes.length) }));

  private to(form: Formation, move: Move): void {
    this.dust.to(form, this.time(), move);
  }

  /** The pictures fall apart, and become the lines of their code. */
  toCode(from: Scene, codes: string[]): void {
    this.to(this.picture(from, 0), { during: 0 });
    this.dust.tick(this.time());
    this.to(this.each((i, room) => code(codes[i] ?? "", room, false)), { during: 0.7, spread: 0.3, swing: 0.2 });
    const start = this.time();
    this.seen = (time) => 1 - smooth((time - start) / 0.25);
    this.next();
  }

  /** The code has done its work. */
  found(codes: string[]): void {
    this.to(this.each((i, room) => code(codes[i] ?? "", room, true)), { during: 0.3, spread: 0.2, swing: 0 });
  }

  /** The lines become the parts of the pictures, and then the pictures take over. */
  async toPicture(to: Scene): Promise<void> {
    this.to(this.picture(to, 0), { during: 0.75, spread: 0.25, swing: 0.25 });
    const start = this.time() + CARRIED;
    this.seen = (time) => smooth((time - start + 0.2) / SHOWN);
    await new Promise((done) => setTimeout(done, CARRIED * 1000));
    this.to(this.picture(to, 1), { during: SHOWN, spread: 0, swing: 0 });
    await new Promise((done) => setTimeout(done, SHOWN * 1000));
  }

  /** The pictures are there again, wherever the dust was. */
  end(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    for (const room of this.rooms) room.style.opacity = "";
    this.dust.to(() => ({ x: 0, y: 0, a: 0 }), 0, { during: 0 });
    this.dust.tick(1);
    this.dust.draw(1);
  }

  private readonly next = (): void => {
    const time = this.time();
    for (const room of this.rooms) room.style.opacity = String(this.seen(time));
    this.dust.tick(time);
    this.dust.draw(time);
    this.frame = requestAnimationFrame(this.next);
  };
}
