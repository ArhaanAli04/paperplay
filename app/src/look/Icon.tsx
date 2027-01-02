/**
 * The signs of the app, drawn on a field of 24 by 24, with round ends. We draw them ourselves, because Apple's own signs are
 * only for apps on its devices.
 */
const SIGNS = {
  back: "M14.6 5.2 7.9 12l6.7 6.8",
  up: "m6.2 14.6 5.8-5.8 5.8 5.8",
  tick: "m5.6 12.6 4.3 4.3 8.5-9.3",
  shut: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  out: "M7.5 16.5l9-9M9 7.5h7.5V15",
  again: "M5.2 12.6a6.9 6.9 0 1 0 2.2-5.3M8.7 3.3 7.2 7.5l4.3 1.2",
  code: "m8 7-5 5 5 5M16 7l5 5-5 5M13.6 5l-3.2 14",
  prompt: "m5 7.5 4.6 4.5L5 16.5M12.4 17h6.8",
  settings: "M4 7.8h7.2M16.6 7.8H20M4 16.2h3.4M12.8 16.2H20M16.6 7.8a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0zM12.8 16.2a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0z",
  less: "M6 12h12",
  more: "M6 12h12M12 6v12",
  bin: "M4.8 7h14.4M9.4 6.8V5.6c0-.9.7-1.6 1.6-1.6h2c.9 0 1.6.7 1.6 1.6v1.2M6.8 7.2l.7 10.9a2 2 0 0 0 2 1.9h5a2 2 0 0 0 2-1.9l.7-10.9M10.4 11v5M13.6 11v5",
  paper: "M7.6 3.2h5.9l5.3 5.3v9.7a2.6 2.6 0 0 1-2.6 2.6H7.6A2.6 2.6 0 0 1 5 18.2V5.8a2.6 2.6 0 0 1 2.6-2.6zM13.3 3.5v3.4a1.9 1.9 0 0 0 1.9 1.9h3.3",
};
const FULL = {
  play: "M7 4.9v14.2c0 1.1 1.2 1.8 2.2 1.2l11.5-7.1a1.4 1.4 0 0 0 0-2.4L9.2 3.7C8.2 3.1 7 3.8 7 4.9z",
  pause: "M7.1 4h1.7a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 8.8 20H7.1a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 7.1 4zM15.2 4h1.7a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-1.7a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 15.2 4z",
  before: "M19 6v12c0 1-1.1 1.6-1.9 1L8.9 13a1.2 1.2 0 0 1 0-2l8.2-6c.8-.6 1.9 0 1.9 1zM5.85 4.8A1.25 1.25 0 0 1 7.1 6.05v11.9a1.25 1.25 0 0 1-2.5 0V6.05A1.25 1.25 0 0 1 5.85 4.8z",
  next: "M5 6v12c0 1 1.1 1.6 1.9 1l8.2-6a1.2 1.2 0 0 0 0-2L6.9 5C6.1 4.4 5 5 5 6zM18.15 4.8A1.25 1.25 0 0 1 19.4 6.05v11.9a1.25 1.25 0 0 1-2.5 0V6.05a1.25 1.25 0 0 1 1.25-1.25z",
};

export function Icon({ of }: { of: keyof typeof SIGNS | keyof typeof FULL }) {
  const full = of in FULL;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={full ? "icon full" : "icon"}>
      <path d={{ ...SIGNS, ...FULL }[of]} />
    </svg>
  );
}
