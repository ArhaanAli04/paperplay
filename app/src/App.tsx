import { useState } from "react";
import { agents } from "./agents/server.ts";
import { WorkPage } from "./agents/WorkPage.tsx";
import { usePath } from "./Link.tsx";
import { Login } from "./login/Login.tsx";
import { useSession } from "./login/useSession.ts";
import { Lights } from "./look/Lights.tsx";
import { First, hasStarted } from "./mine/First.tsx";
import { ListPage } from "./mine/ListPage.tsx";
import { Nowhere, WatchPage } from "./mine/WatchPage.tsx";
import { pageAt } from "./pages.ts";
import { SettingsPage } from "./settings/SettingsPage.tsx";

export function App() {
  const session = useSession();
  return (
    <>
      <Lights />
      {session.state === "in" ? <Mine email={session.email} /> : <Login session={session} />}
    </>
  );
}

/** Everything behind the login. */
function Mine({ email }: { email: string }) {
  const page = pageAt(usePath());
  const [started, setStarted] = useState(hasStarted);
  if (page.name === "nowhere") return <Nowhere />;
  if (page.name === "watch") return <WatchPage key={page.id} id={page.id} />;
  if (page.name === "run") return agents() ? <WorkPage key={page.id} id={page.id} /> : <Nowhere />;
  if (page.name === "settings") return agents() ? <SettingsPage /> : <Nowhere />;
  return started ? <ListPage email={email} /> : <First done={() => setStarted(true)} />;
}
