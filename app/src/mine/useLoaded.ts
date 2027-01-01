import { useCallback, useEffect, useState } from "react";
import type { Loaded } from "./saved.ts";

/** Whoever sees something already doesn't lose it to a bad connection, and nothing starts again for the same thing. */
function newer<T>(old: Loaded<T> | undefined, found: Loaded<T>): Loaded<T> {
  if (!old?.ok) return found;
  return found.ok && JSON.stringify(found.value) !== JSON.stringify(old.value) ? found : old;
}

/**
 * Loads something, and again when asked. "loaded" is undefined while it loads. "start" has to stay the same function.
 * "known" is what the app has loaded a moment ago. The page shows that at once, and the new one when it's there and differs.
 */
export function useLoaded<T>(start: () => Promise<Loaded<T>>, known?: T): { loaded: Loaded<T> | undefined; again: () => void } {
  const [loaded, setLoaded] = useState<Loaded<T> | undefined>(() => (known === undefined ? undefined : { ok: true, value: known }));
  useEffect(() => {
    let wanted = true;
    void start().then((found) => wanted && setLoaded((old) => newer(old, found)));
    return () => {
      wanted = false;
    };
  }, [start]);
  const again = useCallback(() => {
    setLoaded(undefined);
    void start().then(setLoaded);
  }, [start]);
  return { loaded, again };
}
