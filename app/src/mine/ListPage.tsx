import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Visual } from "../../../player/formats/types.ts";
import { agents } from "../agents/server.ts";
import { Work } from "../agents/Work.tsx";
import { type CardPicture, cardPicture } from "../home/play.ts";
import { Link } from "../Link.tsx";
import { signOut } from "../login/session.ts";
import { land, leave } from "../look/fly.ts";
import { hold } from "../look/hold.ts";
import { Icon } from "../look/Icon.tsx";
import { CALM, lessMotion, SOFT } from "../look/spring.ts";
import { useMedia } from "../visual/useMedia.ts";
import { WIDE } from "../visual/VisualScreen.tsx";
import { Delete } from "./Delete.tsx";
import { Loading, Problem } from "./Message.tsx";
import { known, type Listed, loadList, loadNew, loadVisual } from "./saved.ts";
import { useLoaded } from "./useLoaded.ts";

const list = new Intl.ListFormat("en", { type: "conjunction" });
/** The card that was opened last, and how far the page was scrolled. Whoever comes back finds both as they were. */
const last = { id: "", scrolled: 0 };

interface Shown {
  visual: Listed;
  chosen: boolean;
  still: boolean;
  held: (visual: Listed) => void;
}

/** One visual: its picture, its name, and its approaches. */
function Card({ visual: listed, chosen, still, held }: Shown) {
  const { id, concept, approaches } = listed;
  const room = useRef<HTMLSpanElement>(null);
  const [visual, setVisual] = useState<Visual | "none" | undefined>(() => known.visuals.get(id));
  const [picture, setPicture] = useState<CardPicture>();
  const [found, setFound] = useState(false);

  useEffect(() => {
    if (!room.current || visual) return undefined;
    // A long list doesn't load everything at once
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        near.disconnect();
        void loadVisual(id).then((got) => setVisual(got.ok ? got.value : "none"));
      },
      { rootMargin: "50%" },
    );
    near.observe(room.current);
    return () => near.disconnect();
  }, [id, visual]);

  useLayoutEffect(() => {
    if (!room.current || !visual) return undefined;
    const made = visual === "none" ? undefined : cardPicture(visual, still, setFound);
    // Without the internet, or if it doesn't fit, the card has its name and its light
    room.current.replaceChildren(...(made ? [made.element] : []));
    setPicture(made);
    return () => made?.end();
  }, [visual, still]);

  useEffect(() => {
    if (!chosen || !picture) return undefined;
    picture.play();
    return picture.pause;
  }, [chosen, picture]);

  useEffect(() => {
    const card = room.current?.closest<HTMLElement>(".card");
    return card ? hold(card, () => held(listed)) : undefined;
  }, [held, listed]);

  const leaves = (card: HTMLElement) => {
    Object.assign(last, { id, scrolled: window.scrollY });
    const page = card.closest("main");
    if (page && room.current) leave(page, card, room.current);
  };
  return (
    <Link to={`/watch/${id}`} className={`card${chosen ? " on" : ""}${found ? " done" : ""}`} leaves={leaves}>
      <i className="light" />
      <i className="light found" />
      <span ref={room} className="art" aria-hidden="true" />
      <b>{concept}</b>
      <span className="ways">{list.format(approaches)}</span>
    </Link>
  );
}

/** When one is gone or a new one is there, the others go to their new places. */
function useMoves(cards: RefObject<HTMLUListElement | null>, visuals: Listed[]): void {
  const places = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const before = places.current;
    places.current = new Map();
    for (const [i, row] of [...(cards.current?.children ?? [])].entries()) {
      const id = visuals[i]?.id ?? "";
      const { x, y } = row.getBoundingClientRect();
      const now = { x, y: y + window.scrollY };
      places.current.set(id, now);
      const old = before.get(id);
      if (before.size === 0 || lessMotion()) continue;
      if (!old) row.animate([{ transform: "scale(0.92)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: SOFT });
      else if (old.x !== now.x || old.y !== now.y) row.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: "none" }], { duration: 520, easing: SOFT });
    }
  }, [cards, visuals]);
}

/** Large cards. One plays: on a phone the one in the middle, and on a laptop the one you point at. */
function Cards({ visuals, show }: { visuals: Listed[]; show: (visuals: Listed[]) => void }) {
  const [wide, still] = [useMedia(WIDE), useMedia("(prefers-reduced-motion: reduce)")];
  const [chosen, setChosen] = useState(() => Math.max(0, visuals.findIndex(({ id }) => id === last.id)));
  const cards = useRef<HTMLUListElement>(null);
  const held = useRef<(visual: Listed) => void>(null);
  const holds = useCallback((visual: Listed) => held.current?.(visual), []);
  useMoves(cards, visuals);

  const gone = (id: string) => {
    const left = () => show(visuals.filter((one) => one.id !== id));
    const row = cards.current?.children[visuals.findIndex((one) => one.id === id)];
    if (!row || lessMotion()) left();
    else row.animate([{ transform: "none", opacity: 1 }, { transform: "scale(0.86)", opacity: 0 }], { duration: 360, easing: CALM, fill: "forwards" }).addEventListener("finish", left);
  };

  useLayoutEffect(() => {
    window.scrollTo(0, last.scrolled);
    land([...(cards.current?.querySelectorAll(".card") ?? [])].find((card) => card.getAttribute("href") === `/watch/${last.id}`));
  }, []);

  useEffect(() => {
    const all = cards.current;
    if (!all) return undefined;
    const end = new AbortController();
    const listens = { signal: end.signal, passive: true };
    const pointed = ({ target }: Event) => {
      const at = [...all.children].findIndex((row) => target instanceof Node && row.contains(target));
      if (at >= 0) setChosen(at);
    };
    // Coming back scrolls the page too, and then the card that was open stays the chosen one
    let stood = last.scrolled;
    const looked = () => {
      if (Math.abs(window.scrollY - stood) < 2) return;
      stood = Number.NaN;
      // The eyes go down with the page: at its top they're on the first card, and at its end on the last one
      const eyes = (window.scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) * innerHeight;
      const offs = [...all.children].map((row) => {
        const { top, height } = row.getBoundingClientRect();
        return Math.abs(top + height / 2 - eyes);
      });
      setChosen(offs.indexOf(Math.min(...offs)));
    };
    all.addEventListener("focusin", pointed, listens);
    if (wide) all.addEventListener("pointerover", pointed, listens);
    else window.addEventListener("scroll", looked, listens);
    return () => end.abort();
  }, [wide]);

  return (
    <>
      <ul ref={cards} className="cards">
        {visuals.map((visual, i) => (
          <li key={visual.id}>
            <Card visual={visual} chosen={i === Math.min(chosen, visuals.length - 1)} still={still} held={holds} />
            {/* For a keyboard, and for whoever has the page read out */}
            <button type="button" className="glass reach" onClick={() => holds(visual)}>
              Delete {visual.concept}
            </button>
          </li>
        ))}
      </ul>
      <Delete ref={held} gone={gone} />
    </>
  );
}

/** The start: the owner's saved visuals, the newest first. The three of the trial are at the end, until they're deleted. */
export function ListPage({ email }: { email: string }) {
  const { loaded, again, show } = useLoaded(loadList, known.list, loadNew);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The large name goes up with the cards, and a small one takes its place
    const scrolled = () => bar.current?.classList.toggle("on", window.scrollY > 46);
    scrolled();
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => window.removeEventListener("scroll", scrolled);
  }, []);
  return (
    <main className="home">
      <div ref={bar} className="bar" aria-hidden="true">
        PaperPlay
      </div>
      <header>
        <h1>PaperPlay</h1>
        {agents() !== "" && (
          <Link to="/settings" className="sign glass" label="Settings">
            <Icon of="settings" />
          </Link>
        )}
      </header>
      {!loaded && <Loading />}
      {loaded?.ok === false && <Problem why={loaded.why} again={again} />}
      {loaded?.ok && loaded.value.length > 0 && <Cards visuals={loaded.value} show={show} />}
      {loaded?.ok && loaded.value.length === 0 && (
        <div className="message">
          <p>Your visuals will be here.</p>
        </div>
      )}
      <Work />
      <footer>
        <span>{email}</span>
        <button type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </footer>
    </main>
  );
}
