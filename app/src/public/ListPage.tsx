import { useEffect, useRef, useState } from "react";
import { Stage } from "../home/stage.ts";
import { Link } from "../Link.tsx";
import { leave, placeOf } from "../look/fly.ts";
import { Icon } from "../look/Icon.tsx";
import { useMedia } from "../visual/useMedia.ts";
import { WIDE } from "../visual/VisualScreen.tsx";
import { Loading, Problem } from "./Message.tsx";
import { type Listed, loadList, loadVisual } from "./saved.ts";
import { useLoaded } from "./useLoaded.ts";

const list = new Intl.ListFormat("en", { type: "conjunction" });
/** Milliseconds that a name has to stay chosen before its visual comes. Whoever scrolls past it doesn't want it. */
const STAYS = 180;

/** Huge names. The chosen one plays on the stage: the one at the top of the list, or on a laptop the one you point at. */
function Names({ visuals, wide, still }: { visuals: Listed[]; wide: boolean; still: boolean }) {
  const [chosen, setChosen] = useState(0);
  const place = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLUListElement>(null);
  const stage = useRef<Stage>(null);
  const id = visuals[chosen]?.id;

  useEffect(() => {
    if (!place.current || !canvas.current) return undefined;
    const one = new Stage(place.current, canvas.current, still);
    stage.current = one;
    return () => one.end();
  }, [still]);

  useEffect(() => {
    const all = names.current;
    if (!all) return undefined;
    const look = ({ type, target }: Event) => {
      const rows = [...all.children];
      const offs = rows.map((row) => Math.abs(row.getBoundingClientRect().top - all.getBoundingClientRect().top));
      const at = type === "scroll" ? offs.indexOf(Math.min(...offs)) : rows.findIndex((row) => target instanceof Node && row.contains(target));
      if (at >= 0) setChosen(at);
    };
    const kinds = ["focusin", wide ? "pointerover" : "scroll"];
    for (const kind of kinds) all.addEventListener(kind, look, { passive: true });
    return () => {
      for (const kind of kinds) all.removeEventListener(kind, look);
    };
  }, [wide]);

  useEffect(() => {
    if (id === undefined) return undefined;
    let wanted = true;
    const wait = setTimeout(() => {
      void (async () => {
        const found = await loadVisual(id);
        if (wanted && !(found.ok && stage.current?.show(found.value))) stage.current?.picture(`/public/visuals/${id}.svg`);
      })();
    }, STAYS);
    return () => {
      wanted = false;
      clearTimeout(wait);
    };
  }, [id]);

  return (
    <>
      <canvas ref={canvas} className="dust" aria-hidden="true" />
      <div ref={place} className="stage" aria-hidden="true" />
      <ul ref={names} className="names">
        {visuals.map((visual, i) => (
          <li key={visual.id} className={i === chosen ? "on" : undefined}>
            <Link to={`/watch/${visual.id}`} leaves={() => i === chosen && place.current && leave(placeOf(place.current))}>
              <b>{visual.concept}</b>
              <span>
                <Icon of="play" />
                {list.format(visual.approaches)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The start: until there's a login, on Day 22, it holds the three visuals of the trial. */
export function ListPage() {
  const { loaded, again } = useLoaded(loadList);
  const [wide, still] = [useMedia(WIDE), useMedia("(prefers-reduced-motion: reduce)")];
  return (
    <main className="home">
      <header>
        <h1>PaperPlay</h1>
      </header>
      {!loaded && <Loading />}
      {loaded?.ok === false && <Problem why={loaded.why} again={again} />}
      {loaded?.ok && <Names key={`${wide} ${still}`} visuals={loaded.value} wide={wide} still={still} />}
    </main>
  );
}
