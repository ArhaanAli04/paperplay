import { type Ref, useImperativeHandle, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../look/Icon.tsx";
import { useSheet } from "../look/useSheet.ts";
import { deleteVisual, type Listed } from "./saved.ts";
import "../visual/visual.css";

const names = new Intl.ListFormat("en", { type: "conjunction" });
const WORDS = { offline: "There’s no internet.", broken: "That didn’t work. Try it again in a moment." } as const;

/** A small sheet with Delete, which asks once. It opens for one visual at a time, and says which one is gone. */
export function Delete({ ref, gone }: { ref: Ref<(visual: Listed) => void>; gone: (id: string) => void }) {
  const [visual, setVisual] = useState<Listed>();
  const [now, setNow] = useState<"first" | "sure" | "works" | keyof typeof WORDS>("first");
  const { dialog, sheet, veil, open, close } = useSheet();
  useImperativeHandle(ref, () => (chosen) => {
    setVisual(chosen);
    setNow("first");
    open();
  });
  const go = async () => {
    if (!visual) return;
    setNow("works");
    const why = await deleteVisual(visual.id);
    if (why) {
      setNow(why);
      return;
    }
    close();
    gone(visual.id);
  };
  return createPortal(
    <dialog ref={dialog} className="papers-dialog delete" aria-label={visual?.concept}>
      <div ref={veil} className="veil" />
      <div ref={sheet} className="sheet" tabIndex={-1}>
        <b>{now === "first" ? visual?.concept : now === "offline" || now === "broken" ? WORDS[now] : "Delete it for good?"}</b>
        <span>{now === "first" ? names.format(visual?.approaches ?? []) : visual?.concept}</span>
        {now === "first" ? (
          <button type="button" className="row" onClick={() => setNow("sure")}>
            Delete
            <Icon of="bin" />
          </button>
        ) : (
          <button type="button" className="solid" disabled={now === "works"} onClick={() => void go()}>
            {now === "sure" ? "Delete" : now === "works" ? "Deleting…" : "Try again"}
          </button>
        )}
        <button type="button" className="keep" onClick={close}>
          {now === "first" ? "Close" : "Keep it"}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
