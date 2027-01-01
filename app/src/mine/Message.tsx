import type { Loaded } from "./saved.ts";

type Why = Extract<Loaded<unknown>, { ok: false }>["why"] | "nowhere";

const WORDS: Record<Why, string> = {
  offline: "There’s no internet, and this hasn’t been opened here before.",
  missing: "There’s no such visual.",
  nowhere: "There’s no such page.",
  broken: "This couldn’t be opened. The mistake is on our side.",
};

export function Problem({ why, again }: { why: Why; again?: () => void }) {
  return (
    <div className="message" role="alert">
      <p>{WORDS[why]}</p>
      {again && why !== "missing" && (
        <button type="button" className="solid" onClick={again}>
          Try again
        </button>
      )}
    </div>
  );
}

export const Loading = () => (
  <output className="message">Opening…</output>
);
