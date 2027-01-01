/**
 * The small service beside the app. Cloudflare sends the app's own files by itself, so only the rest gets here:
 * the app's pages, calls to /api/, the visuals, and addresses that don't exist.
 * Everything under /api/ is closed but the login itself. It's checked here, and not only in the app.
 */
import { login, refuses, type Settings } from "./login.ts";
import { say } from "./say.ts";

export interface Env extends Settings {
  /** The files of the app, as wrangler.jsonc names them. */
  ASSETS: { fetch: (address: URL) => Promise<Response> };
}

/** A visual's file, by the name that the app asks for. Until Day 30, they're files of the build. */
const VISUAL = /^\/api\/(visuals(?:\/[a-z0-9-]{1,80})?)$/;

async function visual(name: string, address: URL, ASSETS: Env["ASSETS"]): Promise<Response> {
  const file = await ASSETS.fetch(new URL(`/${name}.json`, address));
  // Cloudflare may answer with a page, if there's no such file
  if (!file.ok || !file.headers.get("Content-Type")?.includes("json")) return say({ problem: "There's no such visual." }, 404);
  return new Response(file.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const address = new URL(request.url);
    const { pathname } = address;
    if (pathname === "/api/health") return say({ status: "ok" }, 200);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      const answer = (await login(request, env)) ?? (await refuses(request, env));
      if (answer) return answer;
      const name = request.method === "GET" && VISUAL.exec(pathname)?.[1];
      return name ? visual(name, address, env.ASSETS) : say({ problem: "There's nothing here." }, 404);
    }
    // The visuals' own files are only for the call above. wrangler.jsonc sends whoever asks for one of them here first
    if (pathname.startsWith("/visuals")) return say({ problem: "There's nothing here." }, 404);
    // Whoever opens a page gets the app, which knows its pages. Whoever asks for a file that isn't there is told so
    if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html")) return env.ASSETS.fetch(new URL("/", address));
    return say({ problem: "There's nothing here." }, 404);
  },
};
