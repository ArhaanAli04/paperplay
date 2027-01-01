# app

The React app: every screen, in a phone layout and a laptop layout, in the look of `docs/design.md`. Built with Vite and TypeScript, and hosted on Cloudflare.

It never draws a visual itself. Drawing belongs to `player/`, and AI-written code runs only through `sandbox/`.

| Folder | Holds |
| --- | --- |
| `src/pages.ts` | Every page. All of them are behind the login |
| `src/login/` | The sign-in screen, and `session.ts`, which knows who is signed in and gets a fresh token when one is needed |
| `src/agents/` | The agents at work: `server.ts` asks the agent server, `follow.ts` follows a run until it's over, and `WorkPage.tsx` shows it |
| `src/look/` | The look: colours, letters, glass, signs, the dust, springs, pulling something down, and cards that open into a page |
| `src/home/` | The picture on a card of the start page, which plays while its card is the chosen one |
| `src/mine/` | The owner's pages: the first start, the list, and a finished visual. `saved.ts` loads visuals and keeps a copy of each one that was opened |
| `src/offline/` | The service worker, which opens the app without the internet |
| `public/` | The icons, what a phone needs for its Home Screen, and the safety rules that Cloudflare sends along |
| `agents-address.ts` | Tells the app where the agent server is, from the setting `AGENTS_ADDRESS`, and allows the page to call it |
| `first-visuals.ts` | Makes the three visuals of the trial at every build. It goes away on Day 30 |
| `src/visual/` | The screen that plays a finished visual, with its controls and papers. It gets a finished visual, and loads nothing itself. `useRerun.ts` runs its code again on this device, and `carry.ts` turns the pictures into their code and back |

Starts on Day 2. The six screens are in part 2 of `PLAN.md`.
