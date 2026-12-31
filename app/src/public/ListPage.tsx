import { Link } from "../Link.tsx";
import { Loading, Problem } from "./Message.tsx";
import { type Listed, loadList } from "./saved.ts";
import { useLoaded } from "./useLoaded.ts";

const list = new Intl.ListFormat("en", { type: "conjunction" });

function Card({ visual: { id, concept, approaches, width, height } }: { visual: Listed }) {
  const picture = (theme: string) => `/public/visuals/${id}-${theme}.svg`;
  return (
    <li>
      <Link to={`/watch/${id}`}>
        <picture>
          <source srcSet={picture("dark")} media="(prefers-color-scheme: dark)" />
          <img src={picture("light")} alt="" width={width} height={height} />
        </picture>
        <h2>{concept}</h2>
        <p>{list.format(approaches)}</p>
      </Link>
    </li>
  );
}

/** The public test page: the three visuals of the trial. It moves behind the login on Day 22. */
export function ListPage() {
  const { loaded, again } = useLoaded(loadList);
  return (
    <main className="list">
      <h1>PaperPlay</h1>
      {!loaded && <Loading />}
      {loaded?.ok === false && <Problem why={loaded.why} again={again} />}
      {loaded?.ok && (
        <ul>
          {loaded.value.map((visual) => (
            <Card key={visual.id} visual={visual} />
          ))}
        </ul>
      )}
    </main>
  );
}
