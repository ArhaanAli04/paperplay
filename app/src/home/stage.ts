/** The stage of the start page: one visual plays on it, and the dust carries one over into the next. */
import type { Visual } from "../../../player/formats/types.ts";
import { arrange } from "../../../player/layout/arrange.ts";
import { cutOf } from "../../../player/layout/cut.ts";
import type { Box, Shape } from "../../../player/layout/shapes.ts";
import { Player } from "../../../player/play/player.ts";
import { Dust, smooth } from "../look/dust.ts";
import { placeOf } from "../look/fly.ts";
import { parts } from "../look/formations.ts";

/** Seconds until the dust is in place, and until the picture has taken over from it. */
const [CARRIED, SHOWN] = [1.05, 0.4];
/** Milliseconds between the end of a visual and its next start. */
const REST = 3000;

export class Stage {
  private readonly place: HTMLElement;
  private readonly dust: Dust;
  private readonly still: boolean;
  private player: Player | undefined;
  private frame: number | undefined;
  private rest: ReturnType<typeof setTimeout> | undefined;

  constructor(place: HTMLElement, canvas: HTMLCanvasElement, still: boolean) {
    [this.place, this.dust, this.still] = [place, new Dust(canvas), still];
  }

  /** Shows the last approach of a visual by itself. No, if it doesn't fit. */
  show({ plan, approaches }: Pick<Visual, "plan" | "approaches">): boolean {
    const own = approaches.at(-1);
    const arranged = own && arrange(plan, [own], "phone");
    if (!arranged?.ok) return false;
    this.end();
    const cut = cutOf(arranged);
    const player = new Player(arranged, {
      theme: "dark",
      still: this.still,
      cut,
      changed: ({ step, steps, playing }) => {
        if (playing || step < steps || this.player !== player || this.still) return;
        this.rest = setTimeout(() => {
          player.play();
        }, REST);
      },
    });
    this.player = player;
    this.place.replaceChildren(player.element);
    if (this.still) player.go(arranged.steps);
    else this.carry(arranged.at(1).panels[0]?.shapes ?? [], cut, player);
    return true;
  }

  /** A picture that has no visual behind it right now, because there's no internet. */
  picture(address: string): void {
    this.end();
    const image = new Image();
    image.alt = "";
    image.src = address;
    this.place.replaceChildren(image);
    this.place.style.opacity = "1";
  }

  end(): void {
    clearTimeout(this.rest);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.player?.end();
    this.player = undefined;
    this.frame = undefined;
  }

  private carry(shapes: Shape[], cut: Box, player: Player): void {
    const began = performance.now();
    const time = () => (performance.now() - began) / 1000;
    const room = placeOf(this.place);
    this.dust.to(parts(shapes, cut, () => room), 0, { during: 0.8, spread: 0.25, swing: 0.25 });
    let gone = false;
    const next = () => {
      const now = time();
      if (now > CARRIED && !gone) {
        gone = true;
        this.dust.to(parts(shapes, cut, () => room, { hidden: 1 }), now, { during: SHOWN, spread: 0, swing: 0 });
        player.play();
      }
      this.place.style.opacity = String(smooth((now - CARRIED + 0.25) / SHOWN));
      this.dust.tick(now);
      this.dust.draw(now);
      this.frame = now < CARRIED + SHOWN + 0.1 ? requestAnimationFrame(next) : undefined;
    };
    this.place.style.opacity = "0";
    next();
  }
}
