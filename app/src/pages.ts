/**
 * Every page of the app, and who may see it. A page that isn't here for anyone needs the login.
 * Pages for anyone are in public/, and pages of the owner in mine/. The two never import from each other.
 */
export type Page = { for: "anyone"; name: "list" } | { for: "anyone"; name: "watch"; id: string } | { for: "owner" };

export function pageAt(path: string): Page {
  if (path === "/") return { for: "anyone", name: "list" };
  const id = /^\/watch\/([a-z0-9-]{1,40})\/?$/.exec(path)?.[1];
  return id ? { for: "anyone", name: "watch", id } : { for: "owner" };
}
