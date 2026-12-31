import { Link } from "../Link.tsx";

/** What stands on every page of the owner until there's a login, on Day 22. */
export function SignInFirst() {
  return (
    <main className="page">
      <header>
        <h1>PaperPlay</h1>
      </header>
      <div className="message">
        <p>This page needs a login, and there isn’t one yet.</p>
        <Link to="/" className="solid">
          See the visuals
        </Link>
      </div>
    </main>
  );
}
