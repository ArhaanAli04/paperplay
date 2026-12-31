import { useCallback, useEffect } from "react";
import { Link } from "../Link.tsx";
import { Icon } from "../look/Icon.tsx";
import { VisualScreen } from "../visual/VisualScreen.tsx";
import { Loading, Problem } from "./Message.tsx";
import { loadVisual } from "./saved.ts";
import { useLoaded } from "./useLoaded.ts";

const Back = () => (
  <Link to="/" className="sign" label="All visuals">
    <Icon of="back" />
  </Link>
);

/** One finished visual, for anyone. */
export function WatchPage({ id }: { id: string }) {
  const { loaded, again } = useLoaded(useCallback(() => loadVisual(id), [id]));
  const concept = loaded?.ok ? loaded.value.concept : undefined;
  useEffect(() => {
    if (!concept) return undefined;
    document.title = `${concept} · PaperPlay`;
    return () => {
      document.title = "PaperPlay";
    };
  }, [concept]);
  if (loaded?.ok) return <VisualScreen visual={loaded.value} back={<Back />} />;
  return (
    <main className="page">
      <header>
        <Back />
      </header>
      {loaded ? <Problem why={loaded.why} again={again} /> : <Loading />}
    </main>
  );
}
