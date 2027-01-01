/**
 * Where the agent server is. It comes from the setting AGENTS_ADDRESS, so that no address stands in the repository. The app
 * gets it, and the rule in _headers allows the page to call that one server beside its own.
 * Without the setting, the app is built as before and shows nothing about agents.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

/** Only its beginning counts: https:// and the name. On this computer, it may be one without the s. */
export function originOf(setting: string | undefined): string {
  if (!setting?.trim()) return "";
  const { protocol, hostname, origin } = new URL(setting.trim());
  if (protocol !== "https:" && !(protocol === "http:" && hostname === "127.0.0.1")) throw new Error("AGENTS_ADDRESS has to begin with https://");
  return origin;
}

/** The rules of _headers, with one more server that the page may call. */
export function allow(headers: string, origin: string): string {
  const old = "connect-src 'self';";
  if (headers.split(old).length !== 2) throw new Error(`_headers has to say ${old} exactly once.`);
  return origin ? headers.replace(old, `connect-src 'self' ${origin};`) : headers;
}

export function agentsAddress(): Plugin {
  const origin = originOf(process.env["AGENTS_ADDRESS"]);
  return {
    name: "agents-address",
    config: () => ({ define: { "import.meta.env.VITE_AGENTS_ADDRESS": JSON.stringify(origin) } }),
    writeBundle({ dir = "" }) {
      // Vite has copied it there by now
      const file = join(dir, "_headers");
      writeFileSync(file, allow(readFileSync(file, "utf8"), origin));
    },
  };
}
