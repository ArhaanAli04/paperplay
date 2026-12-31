/**
 * The small service beside the app. Cloudflare sends the app's own files by itself, so only what isn't a file gets here:
 * the app's pages, calls to /api/, and addresses that don't exist.
 * Everything under /api/ is closed until there's a login, on Day 22.
 */
export interface Env {
  /** The files of the app, as wrangler.jsonc names them. */
  ASSETS: { fetch: (address: URL) => Promise<Response> };
}

const say = (body: Record<string, string>, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

export default {
  async fetch(request: Request, { ASSETS }: Env): Promise<Response> {
    const address = new URL(request.url);
    const { pathname } = address;
    if (pathname === "/api/health") return say({ status: "ok" }, 200);
    if (pathname === "/api" || pathname.startsWith("/api/")) return say({ problem: "Sign in first." }, 401);
    // Whoever opens a page gets the app, which knows its pages. Whoever asks for a file that isn't there is told so
    if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html")) return ASSETS.fetch(new URL("/", address));
    return say({ problem: "There's nothing here." }, 404);
  },
};
