import { type RefObject, useEffect, useRef } from "react";
import type { Visual } from "../../../player/formats/types.ts";
import { arrange } from "../../../player/layout/arrange.ts";
import { cutOf } from "../../../player/layout/cut.ts";
import { Dust, type Formation } from "../look/dust.ts";
import { placeOf } from "../look/fly.ts";
import { parts } from "../look/formations.ts";
import { lessMotion } from "../look/spring.ts";
import { formOf } from "./forms.ts";
import type { Run } from "./server.ts";

/** Seconds into a form at which everything in it has happened. It stands like that for whoever wants less motion. */
const STILL = 5.5;

/** The end of a visual, with its last approach, as on its card. */
function endOf({ plan, approaches }: Visual): ((room: () => DOMRect) => Formation) | undefined {
  const own = approaches.at(-1);
  const arranged = own && arrange(plan, [own], "phone");
  if (!arranged?.ok) return undefined;
  const shapes = arranged.at(arranged.steps).panels.flatMap((panel) => panel.shapes);
  return (room) => parts(shapes, cutOf(arranged), room);
}

/** The dust of the Working screen. It takes a new form whenever somebody else works, or something new was counted. */
export function useDust(run: Run | undefined, visual: Visual | undefined): { canvas: RefObject<HTMLCanvasElement | null>; stage: RefObject<HTMLDivElement | null> } {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const takes = useRef<(first: boolean) => void>(undefined);
  const shown = useRef<{ run: Run | undefined; before: Run | undefined; visual: Visual | undefined; key: string }>({ run: undefined, before: undefined, visual: undefined, key: "" });
  const key = JSON.stringify([run?.stage, run?.number, run?.approaches.map(({ code, state, tested }) => [code.length, state, tested]), visual?.id]);

  useEffect(() => {
    const old = shown.current;
    shown.current = { run, before: old.run, visual, key };
    if (old.key !== key) takes.current?.(false);
  }, [run, visual, key]);

  useEffect(() => {
    if (!canvas.current || !stage.current) return undefined;
    const [paper, place] = [canvas.current, stage.current];
    const dust = new Dust(paper);
    const still = lessMotion();
    const began = performance.now();
    const time = () => (performance.now() - began) / 1000;
    const inside = (element: HTMLElement) => {
      const [{ x, y }, box] = [placeOf(paper), placeOf(element)];
      return new DOMRect(box.x - x, box.y - y, box.width, box.height);
    };
    const room = () => inside(place);
    let frame = 0;
    takes.current = (first) => {
      const { run: of, before, visual: made } = shown.current;
      const box = room();
      const end = made && endOf(made);
      const { form, over } = end ? { form: end(() => box) } : formOf(of, box, Array.from(place.querySelectorAll<HTMLElement>("[data-cell]"), inside), before);
      dust.to(form, still ? 0 : time(), first || still ? { during: 0 } : { during: 1, spread: 0.5, swing: 0.4 });
      dust.over = over;
      if (still) {
        dust.tick(STILL);
        dust.draw(STILL);
      }
    };
    const tick = () => {
      dust.tick(time());
      dust.draw(time());
      frame = requestAnimationFrame(tick);
    };
    takes.current(true);
    if (!still) frame = requestAnimationFrame(tick);
    // Turning the phone, a narrower window, or a longer sentence below it
    const size = () => `${place.clientWidth} ${place.clientHeight}`;
    let was = size();
    const watches = new ResizeObserver(() => {
      if (size() === was) return;
      was = size();
      takes.current?.(false);
    });
    watches.observe(place);
    return () => {
      cancelAnimationFrame(frame);
      watches.disconnect();
    };
  }, []);

  return { canvas, stage };
}
