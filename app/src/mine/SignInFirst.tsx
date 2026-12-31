import { Link } from "../Link.tsx";

/** What stands on every page of the owner until there's a login, on Day 22. */
export function SignInFirst() {
  return (
    <main className="list">
      <h1>PaperPlay</h1>
      <div className="message">
        <p>This page needs a login, and there isn’t one yet.</p>
        <Link to="/">See the visuals</Link>
      </div>
    </main>
  );
}
