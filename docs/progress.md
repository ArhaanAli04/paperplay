# Progress

Every session reads this right after `CLAUDE.md` and keeps it true.

## Where things stand

- **Day:** Day 16 is done. Day 17 is next
- **Finished:** Days 1 to 16 and the Design day. Release v0.2.0 is on `main` and online at the permanent address
- **Half done:** nothing. The design of the screens that come later is in `tests/gallery/night/` and `docs/design/`, and `docs/design.md` says which day needs which
- **Next step:** Day 17, when the owner says so
- **Waiting for the owner:** nothing that holds up a day. The rule for `develop` and `main` doesn't ask for the job `container` yet, so look at it before every merge. The tags v0.1.0 (`ff480ea`) and v0.2.0 (`e03dabc`) can be added on GitHub, because a cloud session may not push one

## Docs to refresh

Changes made here that the owner's own copies of the plan and the timeline don't have yet. A session that the owner started brings them up to date, then clears the list.

None.

## All days

Status is one of: Not started, In progress, Waiting for you, Waiting for requests, Done. What each one means is in `TIMELINE.md`, under “How every day runs”.

| Day | Status | Branch | What changed | Numbers | Waits for the owner | Note for the next day |
| --- | --- | --- | --- | --- | --- | --- |
| 1 The repository and its memory | Done | `develop` | The plan, the timeline, `CLAUDE.md`, six commands, the safety scan, the day check, and an empty folder for each part | 46 days checked, 6 commands, 0 packages | | `develop` has no checks yet, so “green on `develop`” starts with Day 2's own. Leave `reference/` out of every lint and test. This computer has Node 22 and `.nvmrc` says 26, so GitHub has the last word |
| 2 Tests that run on every change | Done | `feature/day02-tests` | One workspace, the first page, `GET /health`, and the workflows for tests, lock files and pictures | 8 screen tests, 1 unit test, 1 Python test. All three jobs take under two minutes | | This computer can't download browsers or a workflow's files. `CLAUDE.md` says what to do for both. Install with `--ignore-scripts` |
| 3 The trial kit | Done | `feature/day03-trial-kit` | `trial/` with the three concepts, their known answers, a small sandbox and the one function for models. `trial.yml` and `live-test.md` | 6 correct methods pass, 15 of 15 planted mistakes caught, 6 of 6 papers readable, 3 live requests | | The key works. `z-ai/glm-5.3:free` was busy both times. If it still is, use `nvidia/nemotron-3-ultra-550b-a55b:free`, which answered at once. Two papers are scans with spelling mistakes in their text |
| 4 The free model, first run | Done | `feature/day04-free-run-1` | `trial/results.md`, three runs, and a fairer check for the three bird rules | 3 of 3 concepts right, 5 of 6 methods on the first try, 21 requests, $0 | | The model is `nvidia/nemotron-3-ultra-550b-a55b:free`. Code is very good, drawing plans are weak. Change the sample plan before the next run |
| 5 Second run and rough pictures | Done | `feature/day05-free-run-2` | The second run, three rough sheets, and a clearer drawing question with a stricter check. Ran on the same day as Day 4, not on a new one as the timeline says, because enough free requests were left and the owner said to start | 3 of 3 concepts right again, 5 of 6 methods on the first try, 2 of 3 drawings clear, 19 requests, $0 | | The owner understood the shortest route sheet. For next word and birds there's no verdict of the owner's own: noted as clear and as not clear, and not objected to |
| 6 Haiku, the comparison and your decision, release v0.1.0 | Done | `feature/day06-free-half`, then `feature/day06-haiku` | `tests/known-concepts/` with six correct methods and their records, two runs with Haiku, `trial/comparison.md` with both models, and a money limit over all runs | Free: 10 of 12 methods right on the first try, 12 of 12 within three, ₹0. Haiku: 12 of 12 on the first try, ₹1.10 a concept | The tag v0.1.0, if wanted | The owner chose: free models first, Haiku as the backup. Released as v0.1.0. Haiku's key works. Before any more paid requests, ask the owner for a new amount |
| 7 The step record and the drawing plan | Done | `feature/day07-formats` | `player/formats/` with one definition of the three files, a checker in TypeScript and one in Python, and hand-written drawing plans for the three known concepts. A plan now has two plain lines, arrows that point where they fly, and a number that says what it counts | 45 broken files refused with the same words in both languages. 80,000 files broken at random: no different answer | | The birds read clearly in the rough sheet now. Arrows that lie on top of each other need a light edge, and the last picture shows where they fly only because they move, so Day 11 will help most |
| 8 Layouts: where everything goes | Done | `feature/day08-layouts` | `player/layout/` with the seven layouts and `arrange()`, `player/font/` with Inter and its letter widths, and the font in the app | 3,340 of 3,360 random pictures fit, and in none does anything overlap or leave it. The other 20 say what doesn't fit. All three known concepts fit with one to four pictures | | `arrange(plan, shown, size).at(step)` gives every shape and word with its place. Draw exactly that, and work out no places again |
| 9 Parts, first half: dots, lines, arrows, labels | Done | `feature/day09-parts-1` | `player/draw/` draws any step as SVG in light and dark. Parts carry their meaning, id and values. Labels stand right beside their own dot | 16 saved pictures, 5 meanings with a form of their own, every label in 3,340 random pictures closest to its own dot | | `drawStep(plan, shown, n, size, theme)`. The forms for each meaning are in the table on top of `parts.ts` |
| 10 Parts, second half: boxes, bars, grids | Done | `feature/day10-parts-2` | Every part can be drawn, boxes hold other parts, and a grid can be a table. `tests/draw/made.ts` with five made concepts, and the gallery | Next word, cache clearing (9, 10 and 7 misses) and binary search can be drawn, and so can sorting, a table and a ring | | Nothing in `player/` knows a concept. If something can't be drawn, change the parts, never add a shape for one concept |
| 11 Movement | Done | `feature/day11-movement` | `player/play/`: a clock, a film and a player with Play, Pause, step, restart and speed. Canvas for pictures with more than 150 parts | Playing and jumping give the same picture at every step of eight concepts. 300 birds on a processor slowed down four times: 60 pictures a second for half of the time, 30 at worst for 95 of 100 | | The page may only change when `changed` is called, never for every picture |
| 12 The visual screen, in both layouts | Done | `feature/day12-visual-screen` | `app/src/visual/` with the screen for phone and laptop, its controls, keys and papers. A dot that the question names has a filled label. `try.yml` for unfinished work | One to four pictures fit both sizes without scrolling, in light and dark. About 40 words around the shortest route, the sample had 94. 300 birds: 1.2 to 1.3 times the work of plain drawing | | Push unfinished work to `try/dayNN` first. The screen isn't linked in the app before Day 14: `tests/gallery/visual.html` shows it. On Day 11, 60 pictures a second was the best case, and 30 to 60 is what all machines show |
| 13 The server on Render, and the memory test | Done | `feature/day13-render` | The agent server as a container, pictures without a browser, the settings for Render, and a deploy after green tests | At most 257 of 512 MB with Render's limits, for a 21 MB PDF and six pictures. On Render itself: at most 239. Fewer than 1 in 1000 dots differ from the browsers | | `pictures()` in `pictures.py` draws any steps at any size. Every new package adds to the memory, so watch the job `container` |
| 14 The app goes live, release v0.2.0 | Done | `feature/day14-app-live` | The app and the service beside it on Cloudflare, sent by `deploy.yml`: `develop` to a preview address, `main` to the real one. A public list with the three visuals, installing, and opening without the internet. A rule for how screens look | 24 screen tests pass at the preview address. The app is 102 KB of code and 94 KB of fonts to load, and birds is the largest visual with 108 KB | | Released as v0.2.0 on Dec 31, and all three visuals play at the permanent address. A page is private unless `app/src/pages.ts` says otherwise, and so is a call to `/api/`. `npm run service` runs the built app as Cloudflare does |
| Design day: one look for every screen | Done | `feature/day14b-design` | `docs/design.md`, the rule for every screen. In the app: the start, the visual, the messages and the icon, in `app/src/look/`, `home/` and `visual/`. Designed, for their own days: everything else, in `tests/gallery/night/` | Every step of ten visuals with one to four approaches, at both sizes: no words touch, and nothing moves but the parts. 300 birds cost 0.9 times what plain drawing costs | Adding the app to the Home Screen again, for the new icon | Read `docs/design.md` before any screen |
| 15 The sandbox on the server | Done | `feature/day15-sandbox-server` | `sandbox/` with the box and the process around it, `sandbox.py` as the only way in, and the same sandbox for the trial. The container has it, and tests it at a tenth of a processor | 31 kinds of bad code stopped with a plain reason. The six known methods give their saved records, on this computer and in the container. At worst 320 of 512 MB, and an endless loop ends after 22 real seconds there | | `run(approach, code, cases)` gives a checked record or a reason for each case. `Box` in `box.ts` takes an engine and a clock, so a browser gives it its own. A worker has no processor time, so Day 16 needs another clock and has to say what a slow phone does |
| 16 The same sandbox on the phone and laptop | Done | `feature/day16-sandbox-browser` | `sandbox/browser/` with a worker that can load and send nothing, “Run it again” on every visual that has its code, and `seed` in the step record. The light on a laptop ends softly | The same records as the server, character for character, in both browser engines. 31 kinds of bad code stopped there too, while the page answers. A method takes 7 to 250 ms. The app grew by 6 KB, and the engine of 236 KB comes only at the first press | | `runHere(jobs, stop)` gives a checked record or a reason for each job. A saved record needs its `seed`, or it can't be run again |
| 17 The Checker’s tools | Not started | `feature/day17-check-tools` | | |  | |
| 18 The one place that talks to AI models | Not started | `feature/day18-model-client` | | |  | |
| 19 The Checker agent | Not started | `feature/day19-checker` | | |  | |
| 20 Planted bugs and settings, release v0.3.0 | Not started | `feature/day20-planted-bugs` | | | The release | |
| 21 The database | Not started | `feature/day21-database` | | | Neon, Langfuse and OpenAlex accounts, with their keys | |
| 22 Login, for you only | Not started | `feature/day22-login` | | |  | |
| 23 The run: from start to finish with stand-in agents | Not started | `feature/day23-run-engine` | | |  | |
| 24 The Builders | Not started | `feature/day24-builders` | | |  | When a paper leaves a number open, try a few values and keep one that shows what the paper describes. Haiku's three bird rules were right twice, and once only 21 percent of the birds flew the same way |
| 25 Tracking, and Builders on real models | Not started | `feature/day25-tracking-live-builders` | | |  | |
| 26 What it costs, and the switch | Not started | `feature/day26-cost-and-switch` | | |  | |
| 27 The Artist | Not started | `feature/day27-artist` | | |  | Read before you start: the end of `docs/briefs/day05.md`. `tests/draw/made.ts` has five drawing plans for very different concepts, good as samples. A picture doesn't explain itself, so the Artist also writes the one line about the problem and the shapes |
| 28 The Reviewer, part one: plain checks | Not started | `feature/day28-reviewer-checks` | | |  | |
| 29 The Reviewer, part two: an AI looks | Not started | `feature/day29-reviewer-looks` | | |  | It has to read the words under the picture too. “95 birds fly as one” was wrong, because 95 is a percentage and there are 24 birds. Plant this mistake in its test |
| 30 Saving and opening visuals | Not started | `feature/day30-saved-visuals` | | |  | |
| 31 Three concepts, all by AI, release v0.4.0 | Not started | `feature/day31-phase5-live` | | | First sign-in, a look at three visuals, “run the Haiku tests”, the release | |
| 32 Searching for papers | Not started | `feature/day32-paper-search` | | |  | |
| 33 Reading papers safely | Not started | `feature/day33-paper-reading` | | |  | |
| 34 The Finder | Not started | `feature/day34-finder` | | |  | |
| 35 The Decider, and “can’t draw this” | Not started | `feature/day35-decider` | | |  | |
| 36 Your check, and the whole run joined up | Not started | `feature/day36-your-check` | | |  | |
| 37 The Compare button | Not started | `feature/day37-compare` | | |  | |
| 38 Any concept, for real, release v0.5.0 | Not started | `feature/day38-phase6-live` | | | Two or three concepts to try, the release | |
| 39 Uploading a paper | Not started | `feature/day39-pdf-upload` | | |  | |
| 40 Your own example: lists, words and numbers | Not started | `feature/day40-own-example-1` | | |  | “Run it again” stands where the design has “Try yours”. Decide where both go, or whether one takes over the other |
| 41 Your own example: maps, and settings that change the winner | Not started | `feature/day41-own-example-2` | | |  | |
| 42 Every way it can go wrong | Not started | `feature/day42-states` | | |  | |
| 43 All nine known concepts, with real AI | Not started | `feature/day43-nine-concepts` | | |  | |
| 44 Safety and comfort | Not started | `feature/day44-safety-review` | | |  | |
| 45 Ready for later, and written down, release v0.9.0 | Not started | `feature/day45-docs-and-later` | | | The release, then a week of use | |
| 46 What the week showed, release v1.0.0 | Not started | `feature/day46-week-fixes` | | | The list from the week, the release | |
