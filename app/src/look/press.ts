/** Glass gives way under a finger: look.css lets it grow, and light comes from where it's touched. */
export function feelPresses(): void {
  // Without this, Safari on a phone never shows that something is pressed
  document.addEventListener("touchstart", () => undefined, { passive: true });
  document.addEventListener("pointerdown", ({ target, clientX, clientY }) => {
    const pressed = target instanceof Element ? target.closest<HTMLElement>(".glass:is(a, button), .glass button") : null;
    if (!pressed) return;
    const { x, y } = pressed.getBoundingClientRect();
    pressed.style.setProperty("--tx", `${clientX - x}px`);
    pressed.style.setProperty("--ty", `${clientY - y}px`);
  });
}
