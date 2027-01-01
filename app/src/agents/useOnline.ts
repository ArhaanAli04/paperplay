import { useSyncExternalStore } from "react";

const internet = (changed: () => void) => {
  for (const name of ["online", "offline"]) window.addEventListener(name, changed);
  return () => {
    for (const name of ["online", "offline"]) window.removeEventListener(name, changed);
  };
};

/** Does this device have the internet? */
export const useOnline = () => useSyncExternalStore(internet, () => navigator.onLine, () => true);
