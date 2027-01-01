import { useCallback, useEffect } from "react";
import { goTo, Link } from "../Link.tsx";
import { lift } from "../look/fly.ts";
import { Icon } from "../look/Icon.tsx";
import { VisualScreen } from "../visual/VisualScreen.tsx";
import { Loading, Problem } from "./Message.tsx";
import { known, loadVisual } from "./saved.ts";
import { useLoaded } from "./useLoaded.ts";

/** The visual gets small again, and becomes its card. */
const close = () => {
  const page = document.querySelector<HTMLElement>("main.visual");
  if (page) lift(page);
};
const Back = () => (
  <Link to="/" className="sign glass" label="All visuals" leaves={close}>
    <Icon of="back" />
  </Link>
);

/** An address that isn't a page. */
export function Nowhere() {
  return (
    <main className="page">
      <header>
        <Back />
      </header>
      <Problem why="nowhere" />
    </main>
  );
}

/** One finished visual. */
export function WatchPage({ id }: { id: string }) {
  const { loaded, again } = useLoaded(useCallback(() => loadVisual(id), [id]), known.visuals.get(id));
  const concept = loaded?.ok ? loaded.value.concept : undefined;
  useEffect(() => {
    if (!concept) return undefined;
    document.title = `${concept} · PaperPlay`;
    return () => {
      document.title = "PaperPlay";
    };
  }, [concept]);
  if (loaded?.ok) return (
    <VisualScreen
      visual={loaded.value}
      back={<Back />}
      close={() => {
        close();
        goTo("/");
      }}
    />
  );
  return (
    <main className="page">
      <header>
        <Back />
      </header>
      {loaded ? <Problem why={loaded.why} again={again} /> : <Loading />}
    </main>
  );
}
