import { useCallback, useEffect } from "react";
import { Link } from "../Link.tsx";
import { VisualScreen } from "../visual/VisualScreen.tsx";
import { Loading, Problem } from "./Message.tsx";
import { loadVisual } from "./saved.ts";
import { useLoaded } from "./useLoaded.ts";

const Back = () => (
  <Link to="/" className="back" label="All visuals">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 4.5 7.5 12l7.5 7.5" />
    </svg>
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
    <main className="list">
      <Back />
      {loaded ? <Problem why={loaded.why} again={again} /> : <Loading />}
    </main>
  );
}
