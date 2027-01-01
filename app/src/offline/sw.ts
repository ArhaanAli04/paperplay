/**
 * The app itself, without the internet: its page, code, fonts and small pictures.
 * Visuals aren't handled here. saved.ts keeps a copy of each one that was opened.
 * It imports nothing, because the browser loads it as one file.
 */
interface Later extends Event {
  waitUntil: (done: Promise<unknown>) => void;
}
interface Asked extends Later {
  request: Request;
  respondWith: (answer: Promise<Response>) => void;
}
/** The types for service workers can't be loaded beside the ones for pages. */
declare const self: {
  addEventListener: ((type: "install" | "activate", listener: (event: Later) => void) => void) & ((type: "fetch", listener: (event: Asked) => void) => void);
  clients: { claim: () => Promise<void> };
  location: Location;
};
/** The build writes all three in. */
declare const FILES_OF_BUILD: string[];
declare const ENGINE_OF_BUILD: string[];
declare const NAME_OF_BUILD: string;

const FILES = new Set(FILES_OF_BUILD);
/** The sandbox and its engine. They're kept once somebody has used them, and not before, because they're large. */
const ENGINE = new Set(ENGINE_OF_BUILD);
const NAME = `app-${NAME_OF_BUILD}`;
/** So long a bad connection may take before the page opens from its copy. */
const PATIENCE = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(NAME).then((cache) => cache.addAll([...FILES])));
});

// A new version waits until the old one is closed everywhere, so a page never loses the files it was built with
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith("app-") && name !== NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

const copy = (address: string) => caches.open(NAME).then((cache) => cache.match(address));

async function keep(request: Request): Promise<Response> {
  const fresh = await fetch(request);
  if (fresh.ok) {
    const cache = await caches.open(NAME);
    // A full disk is no reason not to run it
    await cache.put(request, fresh.clone()).catch(() => undefined);
  }
  return fresh;
}

/** The newest page, or the copy if the internet or the server isn't there. */
async function page(request: Request): Promise<Response> {
  const kept = await copy("/");
  try {
    const fresh = await fetch(request, kept ? { signal: AbortSignal.timeout(PATIENCE) } : {});
    return fresh.status >= 500 && kept ? kept : fresh;
  } catch (problem) {
    if (kept) return kept;
    throw problem;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin || pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") event.respondWith(page(request));
  else if (FILES.has(pathname)) event.respondWith(copy(pathname).then((kept) => kept ?? fetch(request)));
  else if (ENGINE.has(pathname)) event.respondWith(copy(pathname).then((kept) => kept ?? keep(request)));
});
