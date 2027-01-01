# tests

Tests that belong to more than one folder, the known concepts with their right answers, and the saved AI answers that keep tests free and repeatable.

| Folder | Holds |
| --- | --- |
| `copy/` | The test copy: `neon.ts` stands in for Neon Auth and Google with a key of its own, `ask.ts` asks both servers who gets in, and `run.ts` kills the agent server in the middle of a run. `agents.ts` stands in for the agent server in the tests of the screens, with the answers in `stages.json`. `agents/tests/test_run.py` compares those with the real server's |
| `draw/` | Every part in every meaning, five concepts made by hand, a large flock, saved pictures to compare with, `sheet.ts`, which draws them to look at, and `film.ts`, which writes every picture of a film for a video |
| `formats/` | One good step record, drawing plan and visual, and 58 broken ones with the answer that each has to get |
| `gallery/` | A page that shows every part and plays every concept, and `visual.html`, the app's real screen with any of these concepts. `still.html` shows one picture as the server draws it. `night.html` is the design of the whole app, to tap through. None of it is in the app |
| `known-concepts/` | Concepts with their right answers: correct code, step records and hand-written drawing plans |
| `layouts/` | Random examples for the seven layouts, and `sheet.ts`, which draws them to look at |
| `saved-answers/` | AI answers that were saved, so that tests are free |
| `settings/` | Two ways to switch traffic lights, written by hand, where a setting changes the winner |
| `screens/` | Tests that open the app at both sizes. They are signed in as the owner of the test copy, by `sign-in.setup.ts`. `online.spec.ts` also runs at the live address, where no test can sign in. `*.speed.ts` runs alone and measures speed, always compared with something on the same machine |
| `gallery/sandbox.html` | An empty page that gives the tests `runHere()` |
| `server/` | Pictures that the agent server drew without a browser. The screen tests compare them with what the browsers show |
| `unit/` | Tests that need more than one folder |

Every PDF in here is made up for a test. Real papers are linked, never stored.

Starts on Day 2. Read part 8 of `PLAN.md`.
