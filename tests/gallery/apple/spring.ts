/** What the app has in app/src/look/: its springs, and buttons that give way under a finger. */
export { SOFT } from "../../../app/src/look/spring.ts";

export const less = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A button of glass gives way under the finger: it grows a little, and light comes from where it's touched. */
export function touchable(root: HTMLElement): void {
  root.addEventListener("pointerdown", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>(".glass button, button.glass, .card") : null;
    if (!button) return;
    const { x, y } = button.getBoundingClientRect();
    button.style.setProperty("--tx", `${event.clientX - x}px`);
    button.style.setProperty("--ty", `${event.clientY - y}px`);
    button.classList.add("down");
    const up = () => {
      button.classList.remove("down");
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });
}
