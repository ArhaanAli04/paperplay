# Day 13: The server on Render, and the memory test

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day13-render`

## Scope

1. One container for the agent server: Python, FastAPI, Node, PyMuPDF and the player
2. Pictures without a browser: the player writes SVG, and resvg turns it into an image at both sizes
3. A test call that reads a 20 MB PDF, draws six pictures, and reports memory and time
4. The settings file for Render. The server follows `develop` until Day 45

The accounts aren't there yet, so everything that needs them stays open: the measurement on Render, and the call's removal after it.

## Current behavior

The agent server answers `/health` on a developer's computer. Nothing says whether it fits on a free server.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| The memory test, early | Weeks of agents get built for a server that stops as soon as somebody uploads a paper |
| Pictures without a browser | The Reviewer sees nothing, or a browser fills the whole memory |
| The same player in both places | The Reviewer approves a picture that the owner never gets to see |
| A deploy only after green tests | A mistake is live before anybody noticed it |

## The concept

**A container is the program with its whole surroundings.** The same Python, the same Node and the same fonts run here, on GitHub and on Render. Both starting images are pinned by their fingerprint, so the same commit always gives the same container.

**A limit can be tested anywhere.** Linux can give a container 512 MB and a tenth of a processor on any computer. If it needs more, it's stopped, exactly as on Render.

**Usual mistakes:** measuring the memory at the end. It's the largest moment that counts, and Linux remembers it for every process.

## Decisions

### Which resvg?
- **A, for Node:** six pictures added about 60 MB to a small Node process.
- **B, for Python:** they added about 26 MB, and took longer, 0.6 seconds of work in place of 0.2.
- **Taken:** B, because memory is what's short.

### Does Node keep running?
- **A, all the time:** pictures come faster, and about 100 MB are always gone.
- **B, one short process for each question:** each one costs a few seconds on the small server.
- **Taken:** B. It gets nothing but the question, and none of the server's keys.

### How is the test call protected?
- **Taken:** the settings file holds only the SHA-256 of a one-time code. Without it, the address doesn't exist, and each code works once. So nobody has to store another secret.

### When does Render build?
- **A, by itself after every change to `develop`:** also when only a document changed.
- **B, when `deploy.yml` asks for it:** after every test is green, and only if the server changed.
- **Taken:** B, because building minutes are limited on the free plan.

## Plan

- `agents/Dockerfile`, `.dockerignore`, `render.yaml`
- `player/server/draw.ts` and `agents/paperplay_agents/pictures.py`
- `agents/paperplay_agents/memory_test.py`, `scripts/make_pdf.py`, `scripts/container.sh`, `scripts/measure.sh`
- `.github/workflows/`: the job `container` in `tests.yml`, `deploy.yml` and `measure.yml`

One new package: `resvg-py`, as the plan names it. `pymupdf` moves from testing to the server.

## Verification

The peak has to be under 400 of the 512 MB. The server's pictures have to match the browsers'.

## Outcome

| What | Result |
| --- | --- |
| Memory with Render's limits, a 21 MB PDF and six pictures | At most 231 to 257 MB in seven runs, here and on GitHub |
| The same with four real papers of 8 to 22 MB | At most 233 to 243 MB |
| What “at most” means | Python's and Node's largest moments added up, though they never came together. The container's own counter says 111 to 122 MB |
| Time with a tenth of a processor | 8 to 9 seconds to start, 1 to read, 11 for six pictures |
| The server's pictures and the browsers' | 0.2 to 0.9 dots of 1000 differ, in WebKit and in Chromium. One step earlier is at least 1.6 |
| The test call | A wrong code gets 404, and so does the right one the second time |

**Found on the way:** PyMuPDF now brings models for page layouts along, with 170 MB that we don't use. They stay out.

**Look at it:** `tests/server/`.

**Still open, until the accounts are there:**
1. Put the SHA-256 of a new one-time code into `render.yaml`, merge, and let Render build.
2. Start `measure.yml` with the server's address and the code. The peak has to be under 400 MB.
3. Write the numbers into `PLAN.md`.
4. Remove `memory_test.py` and its test, its two lines in `main.py`, `MEMORY_TEST_HASH`, `measure.yml`, and the known concept in the Dockerfile. Then `container.sh` needs another question to ask, or only checks that the server starts.
