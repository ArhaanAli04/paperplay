import { useCallback, useEffect, useRef, useState } from "react";
import { useOnline } from "../agents/useOnline.ts";
import { rupees } from "../agents/words.ts";
import { Link } from "../Link.tsx";
import { Icon } from "../look/Icon.tsx";
import { type Costs, freeSays, haikuSays, nextLimit, type Shown, type Wanted, watchCosts } from "./costs.ts";
import "./settings.css";

function useCosts(): { shown: Shown; change: (wanted: Wanted) => void } {
  const [shown, setShown] = useState<Shown>({});
  const watched = useRef<ReturnType<typeof watchCosts>>(undefined);
  useEffect(() => {
    const now = watchCosts(setShown);
    watched.current = now;
    return now.end;
  }, []);
  return { shown, change: useCallback((wanted) => watched.current?.change(wanted), []) };
}

/** One grain for each request of the day. Those that are left shine. */
function Free({ costs }: { costs: Costs }) {
  return (
    <section>
      <h2>Free models</h2>
      <strong>{costs.free ?? "–"}</strong>
      <span>{costs.free === 1 ? "request left today" : "requests left today"}</span>
      <i className="grains" aria-hidden="true">
        {Array.from({ length: costs.free_a_day }, (_, i) => <u key={i} className={i < (costs.free ?? 0) ? "left" : ""} />)}
      </i>
      <em>{freeSays(costs)}</em>
    </section>
  );
}

/** What Haiku has cost, how close that is to the limit, and the two things to choose. */
function Haiku({ costs, wanted, refused, change }: { costs: Costs; wanted: Wanted | undefined; refused: string | undefined; change: (wanted: Wanted) => void }) {
  const { paid, rupees_a_month: limit } = wanted ?? costs;
  const [less, more] = [nextLimit(limit, false), nextLimit(limit, true)];
  const spent = costs.rupees >= 100 ? Math.round(costs.rupees) : costs.rupees;
  const to = (rupees_a_month: number | undefined) => rupees_a_month !== undefined && change({ paid, rupees_a_month });
  return (
    <section>
      <h2>Claude Haiku</h2>
      <strong className="money">{rupees(spent)}</strong>
      <span>this month</span>
      <i className="bar-of" aria-hidden="true">
        <u style={{ width: `${costs.rupees_a_month ? Math.min(100, (costs.rupees / costs.rupees_a_month) * 100) : 0}%` }} />
      </i>
      <em>{haikuSays(costs)}</em>
      <ul>
        <li>
          <button
            type="button"
            role="switch"
            aria-checked={costs.paid}
            aria-disabled={limit === null}
            aria-busy={paid !== costs.paid}
            onClick={() => limit !== null && change({ paid: !paid, rupees_a_month: limit })}
          >
            <b>Paid use</b>
            {limit === null && <small>Choose a limit first</small>}
            <i>
              <u />
            </i>
          </button>
        </li>
        <li className={limit === costs.rupees_a_month ? "" : "sent"}>
          <b id="limit">Monthly limit</b>
          <button type="button" aria-label="Lower the limit" aria-disabled={less === undefined} onClick={() => to(less)}>
            <Icon of="less" />
          </button>
          <output aria-labelledby="limit">{limit === null ? "None" : rupees(limit)}</output>
          <button type="button" aria-label="Raise the limit" aria-disabled={more === undefined} onClick={() => to(more)}>
            <Icon of="more" />
          </button>
        </li>
      </ul>
      <output className="small">{refused ?? "It helps after two broken answers, or once the free requests are used up."}</output>
    </section>
  );
}

/** The settings: what the AI models cost, and what they may cost. */
export function SettingsPage() {
  const { shown, change } = useCosts();
  const online = useOnline();
  const { costs, wanted, away, refused } = shown;
  useEffect(() => {
    document.title = "Settings · PaperPlay";
    return () => {
      document.title = "PaperPlay";
    };
  }, []);
  const news = !online ? "There’s no internet." : away ? "Waking up. This takes about a minute." : refused;
  return (
    <main className="page settings">
      <header>
        <Link to="/" className="sign glass" label="All visuals">
          <Icon of="back" />
        </Link>
        <h1>Settings</h1>
      </header>
      {costs ? (
        <div className={`both${away || !online ? " old" : ""}`}>
          <Free costs={costs} />
          <Haiku costs={costs} wanted={wanted} refused={away || !online ? news : refused} change={change} />
        </div>
      ) : (
        <output className="message">{news ? <p>{news}</p> : "Opening…"}</output>
      )}
    </main>
  );
}
