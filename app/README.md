# app

The React app: every screen, in a phone layout and a laptop layout, in light and dark. Built with Vite and TypeScript, and hosted on Cloudflare.

It never draws a visual itself. Drawing belongs to `player/`, and AI-written code runs only through `sandbox/`.

| Folder | Holds |
| --- | --- |
| `src/visual/` | The screen that plays a finished visual, with its controls and papers. It gets a finished visual, and loads nothing itself |

Starts on Day 2. The six screens are in part 2 of `PLAN.md`.
