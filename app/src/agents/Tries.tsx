import { useMemo, useRef, useState } from "react";
import { amount, type Shown } from "../../../player/layout/arrange.ts";
import { Picture } from "./Drawn.tsx";
import { SIGNS } from "./graph.ts";
import { SentBack } from "./Hands.tsx";
import { type Drawing, type Made, nowDrawn, picturesOf, sentBackNow } from "./made.ts";

/** A drawing that nobody can use, with what was said about it. Of several approaches, it shows the one that is meant. */
function Card({ drawing, shown, number, lit, looked }: { drawing: Drawing; shown: Shown[] | undefined; number: number; lit: boolean; looked: () => void }) {
  const { plan, fault } = drawing;
  const pictures = useMemo(() => picturesOf(plan, shown, "phone"), [plan, shown]);
  const says = fault?.says ?? "";
  const meant = Math.max(0, pictures?.shown.findIndex(({ name }) => says.includes(name)) ?? 0);
  const record = pictures?.shown[meant]?.record;
  const last = record?.steps.at(-1);
  return (
    <li className={lit ? "lit" : ""} onPointerEnter={(event) => event.pointerType === "mouse" && looked()}>
      <div className="top">
        <span>Drawing {number}</span>
        {pictures && record && last && <span>{amount(pictures.plan, record, last.count)}</span>}
      </div>
      {pictures ? <Picture pictures={pictures} which={meant} step={pictures.steps} /> : <div className="picture" />}
      <p>
        <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
          <path d={SIGNS[fault?.by === "artist" ? "artist" : "reviewer"]} />
        </svg>
        <q>{says}</q>
      </p>
    </li>
  );
}

/** What was drawn in a run that ended without a picture: who sent it back, how often, and why. */
export function Tries({ made, shown }: { made: Made; shown: Shown[] | undefined }) {
  const drawings = nowDrawn(made).filter(({ passed }) => passed === false);
  const back = sentBackNow(made);
  const [front, setFront] = useState<number>();
  const list = useRef<HTMLOListElement>(null);
  const scrolled = () => {
    const [first, second] = list.current?.children ?? [];
    if (!list.current || !(first instanceof HTMLElement) || !(second instanceof HTMLElement) || list.current.scrollWidth <= list.current.clientWidth) return;
    setFront(Math.round(list.current.scrollLeft / (second.offsetLeft - first.offsetLeft)));
  };
  // Not every one of them got as far as the Reviewer
  const looked = drawings[front ?? -1];
  const lit = looked && back.includes(looked) ? back.indexOf(looked) : undefined;
  return (
    <>
      {back.length > 0 && <SentBack key={back.length} times={back.length} lit={lit} />}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, so the keyboard has to reach it */}
      <ol ref={list} className={`tries many-${drawings.length}`} tabIndex={0} aria-label="The drawings" onScroll={scrolled}>
        {drawings.map((drawing, i) => (
          <Card key={drawing.number} drawing={drawing} shown={shown} number={i + 1} lit={i === front} looked={() => setFront(i)} />
        ))}
      </ol>
    </>
  );
}
