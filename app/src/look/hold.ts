/** A long press with a finger, a right click with a mouse, and with a keyboard the menu key or Delete. */

/** Milliseconds that a finger has to rest, and pixels that it may move meanwhile. */
const [RESTS, STILL] = [480, 10];

/** Gives back what ends it. Whoever lets go after a long press doesn't press what's under the finger. */
export function hold(what: HTMLElement, held: () => void): () => void {
  const end = new AbortController();
  const { signal } = end;
  let finger: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined;
  let was = false;
  const gone = () => {
    clearTimeout(finger?.timer);
    finger = undefined;
  };
  const found = () => {
    gone();
    // Android says it too, a moment after the timer
    if (was) return;
    was = true;
    held();
  };
  what.addEventListener(
    "pointerdown",
    (event) => {
      gone();
      was = false;
      if (event.pointerType !== "mouse" && event.isPrimary) finger = { id: event.pointerId, x: event.clientX, y: event.clientY, timer: setTimeout(found, RESTS) };
    },
    { signal },
  );
  what.addEventListener(
    "contextmenu",
    (event) => {
      event.preventDefault();
      found();
    },
    { signal },
  );
  what.addEventListener(
    "keydown",
    (event) => {
      if (event.target !== what || !["Delete", "Backspace", "ContextMenu"].includes(event.key)) return;
      event.preventDefault();
      was = false;
      found();
    },
    { signal },
  );
  what.addEventListener(
    "click",
    (event) => {
      // A keyboard's click has no finger before it
      if (!was || event.detail === 0) return;
      was = false;
      event.preventDefault();
      event.stopPropagation();
    },
    { signal, capture: true },
  );
  window.addEventListener("pointermove", (event) => event.pointerId === finger?.id && Math.hypot(event.clientX - finger.x, event.clientY - finger.y) > STILL && gone(), { signal });
  for (const over of ["pointerup", "pointercancel"] as const) window.addEventListener(over, gone, { signal });
  signal.addEventListener("abort", gone);
  return () => end.abort();
}
