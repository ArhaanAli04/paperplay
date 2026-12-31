import { type MouseEvent, type ReactNode, useSyncExternalStore } from "react";

const listen = (changed: () => void) => {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
};

/** Where the app is now. It changes with a link, and with the browser's own back and forward. */
export const usePath = () => useSyncExternalStore(listen, () => window.location.pathname, () => "/");

/** A link inside the app. It changes the page without loading everything again. */
export function Link({ to, children, className, label }: { to: string; children: ReactNode; className?: string; label?: string }) {
  const go = (event: MouseEvent) => {
    // A new tab or window is the browser's own work
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState(undefined, "", to);
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  };
  return (
    <a href={to} onClick={go} className={className} aria-label={label}>
      {children}
    </a>
  );
}
