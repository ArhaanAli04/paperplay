import type { Loaded } from "./saved.ts";

type Problem = Extract<Loaded<unknown>, { ok: false }>["why"];

const WORDS: Record<Problem, string> = {
  offline: "There’s no internet, and this hasn’t been opened here before.",
  missing: "There’s no such visual.",
  broken: "This couldn’t be opened. The mistake is on our side.",
};

export function Problem({ why, again }: { why: Problem; again: () => void }) {
  return (
    <div className="message" role="alert">
      <p>{WORDS[why]}</p>
      {why !== "missing" && (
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
