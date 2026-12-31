import { usePath } from "./Link.tsx";
import { SignInFirst } from "./mine/SignInFirst.tsx";
import { pageAt } from "./pages.ts";
import { ListPage } from "./public/ListPage.tsx";
import { WatchPage } from "./public/WatchPage.tsx";

export function App() {
  const page = pageAt(usePath());
  if (page.for === "owner") return <SignInFirst />;
  return page.name === "list" ? <ListPage /> : <WatchPage key={page.id} id={page.id} />;
}
