/** The signs of the app, drawn on a field of 24 by 24. The full ones are for play and pause. */
const SIGNS = {
  play: "M8 4.6v14.8a.6.6 0 0 0 .92.5l11.4-7.4a.6.6 0 0 0 0-1L8.92 4.1a.6.6 0 0 0-.92.5z",
  pause: "M7 4.5h2.2a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM14.8 4.5H17a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-2.2a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z",
  again: "M5 12a7 7 0 1 0 2.3-5.2M5 4.5v4h4",
  back: "M19.5 12H5M11 6l-6 6 6 6",
  before: "M15.5 5.5 9 12l6.5 6.5M6 6v12",
  next: "M8.5 5.5 15 12l-6.5 6.5M18 6v12",
  paper: "M6 3.5h8l4.5 4.5v12.5H6zM13.8 3.5v4.7h4.7M9.5 12.5H15M9.5 16H15",
};

export function Icon({ of }: { of: keyof typeof SIGNS }) {
  const full = of === "play" || of === "pause";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={full ? "icon full" : "icon"}>
      <path d={SIGNS[of]} />
    </svg>
  );
}
