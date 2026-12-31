import { useCallback, useEffect, useState } from "react";
import type { Loaded } from "./saved.ts";

/** Loads something, and again when asked. "loaded" is undefined while it loads. "start" has to stay the same function. */
export function useLoaded<T>(start: () => Promise<Loaded<T>>): { loaded: Loaded<T> | undefined; again: () => void } {
  const [loaded, setLoaded] = useState<Loaded<T>>();
  useEffect(() => {
    let wanted = true;
    void start().then((found) => wanted && setLoaded(found));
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
