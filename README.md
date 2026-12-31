# PaperPlay

**See how any concept works, and how rival approaches differ, as a moving picture with almost no text.**

You type a concept, such as "shortest route", or upload a research paper. PaperPlay finds the papers, picks up to four approaches, and plays them side by side on the same example. So you can watch the difference instead of reading about it.

> **Status:** in the making. The player and the first screens work, and the agents come next. [docs/progress.md](docs/progress.md) shows how far it is.

## How it will work

Six AI agents, each with one job:

1. **Finder** searches for papers that describe a method for the concept.
2. **Decider** chooses the approaches and one example that they can all run on. Then the app stops, so that you can remove or swap one.
3. **Builders** write each method as real code, all at the same time.
4. **Checker** tests that code against the paper, inside a locked sandbox.
5. **Artist** decides how the recorded steps should look.
6. **Reviewer** checks that the picture matches what the code really did.

**Why you can trust the picture:** the method runs first and every step is recorded. The picture only shows recorded steps, so the AI never makes up the animation.

## What it's made of

React, Vite and TypeScript on Cloudflare. Python, FastAPI and LangGraph on Render. Postgres on Neon. QuickJS as the sandbox. OpenRouter's free models, with Claude Haiku as the backup. Tests with pytest, Vitest and Playwright on GitHub Actions.

## Find your way

- [PLAN.md](PLAN.md): the whole design, with the reason for every choice
- [TIMELINE.md](TIMELINE.md): what gets built on each of the 46 days
- [docs/briefs](docs/briefs): what each day set out to do and how it went
- [reference/shortest-route](reference/shortest-route): the hand-made sample that sets the style. Download the folder and open `index.html`

PaperPlay is made for one person's studying, so it isn't open for sign-ups.
