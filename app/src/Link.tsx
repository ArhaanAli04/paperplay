import { type MouseEvent, type ReactNode, useSyncExternalStore } from "react";

const listen = (changed: () => void) => {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
};

/** Where the app is now. It changes with a link, and with the browser's own back and forward. */
export const usePath = () => useSyncExternalStore(listen, () => window.location.pathname, () => "/");

/** Goes to another page of the app without loading everything again. */
export function goTo(address: string): void {
  window.history.pushState(undefined, "", address);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}

interface Props {
  to: string;
  children: ReactNode;
  className?: string;
  label?: string;
  /** Called right before the page changes. */
  leaves?: (link: HTMLElement) => void;
}

/** A link inside the app. */
export function Link({ to, children, className, label, leaves }: Props) {
  const go = (event: MouseEvent<HTMLElement>) => {
    // A new tab or window is the browser's own work
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    leaves?.(event.currentTarget);
    goTo(to);
  };
  return (
    <a href={to} onClick={go} className={className} aria-label={label}>
      {children}
    </a>
  );
}
