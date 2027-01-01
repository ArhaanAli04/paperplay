import { Opening } from "../login/Opening.tsx";

const STARTED = "started";

/** Was the app used on this device since the last sign-in? */
export const hasStarted = () => {
  try {
    return localStorage.getItem(STARTED) !== null;
  } catch {
    return true;
  }
};
export const forgetStart = () => {
  try {
    localStorage.removeItem(STARTED);
  } catch {
    // Nothing was remembered
  }
};

/** The first start, when nothing of the owner's own is saved yet. */
export function First({ done }: { done: () => void }) {
  const start = () => {
    try {
      localStorage.setItem(STARTED, "yes");
    } catch {
      // Then this comes once more next time
    }
    done();
  };
  return (
    <Opening words="Pick an idea, and watch how it works.">
      <button type="button" className="solid" onClick={start}>
        Start
      </button>
    </Opening>
  );
}
