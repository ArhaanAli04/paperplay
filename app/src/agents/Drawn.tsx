import { type CSSProperties, useEffect, useRef } from "react";
import { drawPanel } from "../../../player/draw/draw.ts";
import { toPage } from "../../../player/draw/page.ts";
import { lessMotion } from "../look/spring.ts";
import type { Pictures } from "./made.ts";

/** One approach of a drawing at one step, drawn by the same player as a finished visual. */
export function Picture({ pictures, which, step }: { pictures: Pictures; which: number; step: number }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    place.current?.replaceChildren(toPage(drawPanel(pictures.at(step), which, pictures.cut, "dark")));
  }, [pictures, which, step]);
  return <div ref={place} className="picture" />;
}

/** Milliseconds until the dust has become the picture, and for each step after that. With many steps, some are left out. */
export const BECOMES = 1250;
const [STEP, AT_MOST] = [260, 36];

/** The drawing for each approach. The dust takes its form first, and then it plays from the start to the end, once. */
export function Whole({ pictures }: { pictures: Pictures }) {
  const places = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const { at, steps, cut } = pictures;
    const draw = (n: number) => {
      for (const [i, place] of places.current.entries()) place?.replaceChildren(toPage(drawPanel(at(n), i, cut, "dark")));
    };
    draw(steps);
    if (lessMotion()) return undefined;
    const later = (yes: boolean) => {
      for (const place of places.current) place?.classList.toggle("later", yes);
    };
    later(true);
    const by = Math.ceil(steps / AT_MOST);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const play = (n: number) => {
      draw(Math.min(steps, n));
      if (n < steps) timer = setTimeout(() => play(n + by), STEP);
    };
    timer = setTimeout(() => {
      later(false);
      timer = setTimeout(() => play(1), 2 * STEP);
    }, BECOMES);
    return () => clearTimeout(timer);
  }, [pictures]);
  const ratio: CSSProperties & { "--ratio": number } = { "--ratio": pictures.cut.width / pictures.cut.height };
  return (
    <div className={`whole many-${pictures.shown.length}`}>
      {pictures.shown.map(({ name }, i) => (
        <figure key={name}>
          <div
            ref={(place) => {
              places.current[i] = place;
            }}
            data-part
            style={ratio}
          />
          <figcaption>{name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** What the Reviewer gets: the start, the middle and the end, on a phone and on a laptop. Each picture has room for one approach, so they take turns. */
export function SixPictures({ phone, laptop }: { phone: Pictures; laptop: Pictures }) {
  const looks = [phone, laptop].flatMap((pictures, size) => [1, Math.floor((1 + pictures.steps) / 2), pictures.steps].map((step, i) => ({ pictures, step, which: (size + i) % pictures.shown.length, name: `${size} ${i}` })));
  return (
    <ol className="six-pictures" aria-label="The pictures">
      {looks.map(({ pictures, step, which, name }, i) => (
        <li key={name} style={{ animationDelay: `${300 + i * 420}ms` }}>
          <Picture pictures={pictures} which={which} step={step} />
        </li>
      ))}
    </ol>
  );
}
