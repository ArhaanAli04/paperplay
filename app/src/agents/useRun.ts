import { useCallback, useEffect, useRef, useState } from "react";
import { follow, type Followed, type Seen } from "./follow.ts";

/** Everything that is known about a run, as long as somebody looks at it. */
export function useRun(id: string | undefined): { seen: Seen; cancel: () => void; redraw: () => void } {
  const [seen, setSeen] = useState<Seen & { id?: string }>({});
  const followed = useRef<Followed>(undefined);
  useEffect(() => {
    if (!id) return undefined;
    const now = follow(id, (said) => setSeen({ ...said, id }));
    followed.current = now;
    return now.end;
  }, [id]);
  const cancel = useCallback(() => void followed.current?.cancel(), []);
  const redraw = useCallback(() => void followed.current?.redraw(), []);
  return { seen: seen.id === id ? seen : {}, cancel, redraw };
}
