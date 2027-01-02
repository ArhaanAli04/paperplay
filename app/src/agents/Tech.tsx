import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../look/Icon.tsx";
import { useSheet } from "../look/useSheet.ts";
import { Code } from "./Code.tsx";
import { changes, rowsOf } from "./diff.ts";
import { isOver } from "./follow.ts";
import { factsOf, logOf, modelOf } from "./log.ts";
import type { Made } from "./made.ts";
import type { Run } from "./server.ts";
import "../visual/visual.css";

const TABS = ["Log", "Code", "Facts"] as const;
type Tab = (typeof TABS)[number];

function Log({ run, made }: { run: Run; made: Made }) {
  const lines = logOf(run, made);
  const end = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // The newest line is the last one
    if (lines.length > 0) end.current?.parentElement?.scrollTo(0, end.current.scrollHeight);
  }, [lines.length]);
  return (
    <ol ref={end} className="log" aria-label="Log">
      {lines.map(({ who, what, end: went, how = "" }, i) => (
        // Lines are only ever added at the end
        // oxlint-disable-next-line react/no-array-index-key
        <li key={i} className={how}>
          <b>{who}</b>
          <span>{what}</span>
          <em>{went}</em>
        </li>
      ))}
      {!isOver(run) && (
        <li className="live" aria-hidden="true">
          <b />
          <span>
            <s />
          </span>
        </li>
      )}
    </ol>
  );
}

/** The newest code of each approach. What its last version changed stands out. */
function Files({ run, made }: { run: Run; made: Made }) {
  const [chosen, setChosen] = useState(0);
  const files = run.approaches.flatMap(({ name }) => {
    const mine = made.tries.filter((one) => one.name === name);
    const [last, before] = [mine.at(-1), mine.at(-2)];
    return last ? [{ name: `${last.slug}.js`, rows: before?.code && last.code ? changes(before.code, last.code) : rowsOf(last.code) }] : [];
  });
  const file = files[chosen] ?? files[0];
  if (!file) return <p className="none">No code yet.</p>;
  return (
    <>
      <div className="files">
        {files.map(({ name }, i) => (
          <button key={name} type="button" aria-pressed={file.name === name} onClick={() => setChosen(i)}>
            {name}
          </button>
        ))}
      </div>
      <Code key={file.name} rows={file.rows} />
    </>
  );
}

function Facts({ run, made }: { run: Run; made: Made }) {
  const { sum, models, agents } = factsOf(run, made);
  return (
    <>
      <dl className="sum">
        {sum.map(([number, of]) => (
          <div key={of}>
            <dt>{of}</dt>
            <dd>{number}</dd>
          </div>
        ))}
      </dl>
      {models.length > 0 && <p className="model">{models.map(modelOf).join(", ")}</p>}
      <ol className="facts">
        {agents.map(({ name, did, requests, took }) => (
          <li key={name}>
            <b>{name}</b>
            <span>{did}</span>
            {requests && <span>{requests}</span>}
            {took && <em>{took}</em>}
          </li>
        ))}
      </ol>
    </>
  );
}

const INSIDE = { Log, Code: Files, Facts } as const;
function Inside({ tab, run, made }: { tab: Tab; run: Run; made: Made }) {
  const What = INSIDE[tab];
  return <What run={run} made={made} />;
}

/** What happened in a run, line by line, its code, and its numbers: one tap away, on a sheet. */
export function Tech({ run, made }: { run: Run; made: Made }) {
  const { dialog, sheet, veil, open, close } = useSheet(undefined, "header");
  const [tab, setTab] = useState<Tab>("Log");
  const [shows, setShows] = useState(false);
  const inside = useRef<HTMLDivElement>(null);
  const choose = (name: Tab) => {
    setTab(name);
    inside.current?.scrollTo(0, 0);
  };
  return (
    <>
      <button
        type="button"
        className="sign glass tech-open"
        aria-label="Log, code and facts"
        title="Log, code and facts"
        onClick={() => {
          setShows(true);
          open();
        }}
      >
        <Icon of="prompt" />
      </button>
      {/* Beside the page and not in it, because the page has its own way to show words */}
      {createPortal(
        <dialog ref={dialog} className="papers-dialog tech" aria-label="Log, code and facts">
          <div ref={veil} className="veil" />
          <div ref={sheet} className="sheet" tabIndex={-1}>
            <header>
              <div className="tabs">
                {TABS.map((name) => (
                  <button key={name} type="button" aria-pressed={name === tab} onClick={() => choose(name)}>
                    {name}
                  </button>
                ))}
              </div>
              <button type="button" className="sign shut" aria-label="Close" onClick={close}>
                <Icon of="shut" />
              </button>
            </header>
            <div ref={inside} className="inside">
              {shows && <Inside tab={tab} run={run} made={made} />}
            </div>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
