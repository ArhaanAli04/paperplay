/**
 * The small service beside the app. Cloudflare sends the app's own files by itself, so only the rest gets here:
 * the app's pages, calls to /api/, the visuals, and addresses that don't exist.
 * Everything under /api/ is closed but the login itself, and the call with which the agent server saves. It's checked here, and not only in the app.
 */
import { login, refuses, type Settings } from "./login.ts";
import { say } from "./say.ts";
import { type Saves, save, visualAt, visuals } from "./visuals.ts";

export interface Env extends Settings, Saves {
  /** The files of the app, as wrangler.jsonc names them. */
  ASSETS: { fetch: (address: URL) => Promise<Response> };
}

/** A file of the first visuals. They belong to the build, and the service gives them only to the owner. */
const firstOnes = (address: URL, ASSETS: Env["ASSETS"]) => async (name: string): Promise<Response | undefined> => {
  const file = await ASSETS.fetch(new URL(`/${name}.json`, address));
  // Cloudflare may answer with a page, if there's no such file
  return file.ok && file.headers.get("Content-Type")?.includes("json") ? file : undefined;
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const address = new URL(request.url);
    const { pathname } = address;
    if (pathname === "/api/health") return say({ status: "ok" }, 200);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      const id = visualAt(pathname);
      // The agent server isn't the owner. It has a key of its own, which opens nothing else
      if (request.method === "PUT" && id !== undefined) return save(request, id, env);
      const answer = (await login(request, env)) ?? (await refuses(request, env));
      if (answer) return answer;
      return id === undefined ? say({ problem: "There's nothing here." }, 404) : visuals(request.method, id, env, firstOnes(address, env.ASSETS));
    }
    // The visuals' own files are only for the call above. wrangler.jsonc sends whoever asks for one of them here first
    if (pathname.startsWith("/visuals")) return say({ problem: "There's nothing here." }, 404);
    // Whoever opens a page gets the app, which knows its pages. Whoever asks for a file that isn't there is told so
    if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html")) return env.ASSETS.fetch(new URL("/", address));
    return say({ problem: "There's nothing here." }, 404);
  },
};
