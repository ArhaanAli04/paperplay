/** Movement slows down as a spring does: fast at first, and soft at the end. */

/** The way of a spring as a CSS easing. "bounce" is 0 for none, and 0.3 for a lively one. */
export function spring(bounce: number): string {
  const [damping, speed] = [1 - bounce, 9];
  const at = (t: number) => {
    if (damping >= 1) return 1 - Math.exp(-speed * t) * (1 + speed * t);
    const swing = speed * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * speed * t) * (Math.cos(swing * t) + ((damping * speed) / swing) * Math.sin(swing * t));
  };
  return `linear(${Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : Number(at(i / 40).toFixed(4)))).join(", ")})`;
}
export const CALM = spring(0);
export const SOFT = spring(0.16);

export const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
