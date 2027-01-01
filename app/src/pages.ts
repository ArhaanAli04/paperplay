/** Every page of the app. All of them are behind the login, so App.tsx shows the sign-in screen first, at any address. */
export type Page = { name: "list" } | { name: "watch"; id: string } | { name: "run"; id: string } | { name: "settings" } | { name: "nowhere" };

export function pageAt(path: string): Page {
  if (path === "/") return { name: "list" };
  if (/^\/settings\/?$/.test(path)) return { name: "settings" };
  const run = /^\/run\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/.exec(path)?.[1];
  if (run) return { name: "run", id: run };
  const id = /^\/watch\/([a-z0-9-]{1,40})\/?$/.exec(path)?.[1];
  return id ? { name: "watch", id } : { name: "nowhere" };
}
