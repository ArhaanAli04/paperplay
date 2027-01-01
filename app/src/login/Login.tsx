import { useState } from "react";
import { Opening } from "./Opening.tsx";
import { type Session, signIn, type Why } from "./session.ts";

const WORDS: Record<Why | "first", { says: string; button?: string }> = {
  first: { says: "See how any idea works.", button: "Continue with Google" },
  again: { says: "That didn’t work.", button: "Try again" },
  stranger: { says: "This account can’t open PaperPlay.", button: "Use another account" },
  offline: { says: "There’s no internet.", button: "Try again" },
  broken: { says: "Signing in doesn’t work right now.", button: "Try again" },
  closed: { says: "Signing in isn’t set up yet." },
};

/** The only screen for whoever isn't signed in. */
export function Login({ session }: { session: Exclude<Session, { state: "in" }> }) {
  const [waits, setWaits] = useState(false);
  const { says, button } = WORDS[(session.state === "out" && session.why) || "first"];
  const press = () => {
    setWaits(true);
    void signIn().finally(() => setWaits(false));
  };
  if (session.state === "asking") return <Opening words="Signing you in…" />;
  return (
    <Opening words={says} writes={!session.why}>
      {button && (
        <button type="button" className="solid" onClick={press} disabled={waits}>
          {button}
        </button>
      )}
    </Opening>
  );
}
