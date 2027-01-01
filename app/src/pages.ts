/** Every page of the app. All of them are behind the login, so App.tsx shows the sign-in screen first, at any address. */
export type Page = { name: "list" } | { name: "watch"; id: string } | { name: "nowhere" };

export function pageAt(path: string): Page {
  if (path === "/") return { name: "list" };
  const id = /^\/watch\/([a-z0-9-]{1,40})\/?$/.exec(path)?.[1];
  return id ? { name: "watch", id } : { name: "nowhere" };
}
