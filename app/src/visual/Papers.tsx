import type { Paper } from "../../../player/formats/types.ts";
import { Icon } from "../look/Icon.tsx";
import { useSheet } from "../look/useSheet.ts";

interface Source {
  name: string;
  line: string;
  paper: Paper;
}

/** The papers and what the visual cost, one tap away, on a sheet of glass that you pull down to close. "opened" gives back what to do once it's closed. */
export function Papers({ papers, cost, opened }: { papers: Source[]; cost: string; opened: () => () => void }) {
  const { dialog, sheet, veil, open, close } = useSheet(opened);
  return (
    <>
      <button type="button" className="sign glass papers" aria-label="Papers" title="Papers" onClick={open}>
        <Icon of="paper" />
      </button>
      <dialog ref={dialog} className="papers-dialog" aria-label="Papers">
        <div ref={veil} className="veil" />
        <div ref={sheet} className="sheet" tabIndex={-1}>
          <header>
            <b>Papers</b>
            <button type="button" className="sign shut" aria-label="Close" onClick={close}>
              <Icon of="shut" />
            </button>
          </header>
          <ol>
            {papers.map(({ name, line, paper }) => (
              <li key={name}>
                <a href={paper.link} target="_blank" rel="noopener noreferrer">
                  <b>{name}</b> <span className="year">{paper.year}</span>
                  <p>{line}</p>
                  <cite>{paper.title}</cite>
                  <small>{paper.authors}</small>
                  <Icon of="out" />
                </a>
              </li>
            ))}
          </ol>
          {cost && <p className="cost">{cost}</p>}
        </div>
      </dialog>
    </>
  );
}
