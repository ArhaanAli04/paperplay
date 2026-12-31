# Decisions made during the build

Choices that `PLAN.md` doesn't cover, made while building. The owner can change any of them by saying so. Decisions that the owner made are in part 11 of `PLAN.md`, and only the owner changes those. Newest at the bottom.

| Date | Day | Question | Chosen, and why | How to change it |
| --- | --- | --- | --- | --- |
| 2026-12-30 | 1 | Which Node and Python? | Node 26, the current long-term version, and Python 3.13. Python 3.14 is newer, but the computer that nights run on has 3.13, so Python checks give the same result there and on GitHub | Change `.nvmrc` or `.python-version` |
| 2026-12-30 | 1 | Which hand-made files go into `reference/`? | The shortest-route sample with its three check scripts, and the one script that tried out the other concepts. An earlier sample about merging search results stays out, because its style was turned down | Copy it in from the project notes |
| 2026-12-30 | 1 | Is there a licence file? | No, not yet. A licence tells others what they may do with the code, so that's for the owner to choose. Without one, people can read the code but not reuse it | The owner picks one, at the latest on Day 45 with the README |
| 2026-12-30 | 2 | Which TypeScript and which linter? | TypeScript 7 with Oxlint. ESLint's TypeScript rules don't accept version 7 yet, and moving a finished app to a new compiler costs more later | Add ESLint beside Oxlint if a rule is missing |
| 2026-12-30 | 2 | Settings for each TypeScript folder, or one set? | One set at the top, so that no new file goes unchecked | Give a folder its own `tsconfig.json` on the day it needs one, such as `worker/` on Day 30 |
| 2026-12-30 | 2 | How does a session see pictures? | A workflow commits them to the day's branch, only when asked. Downloading a workflow's file is refused in a cloud session | Change `pictures.yml` |
| 2026-12-30 | 2 | May package install scripts run? | No. Everything is installed with `--ignore-scripts`, because bad packages mostly use them to do harm. Nothing we use needs one | Allow a single package if it needs its script, with the reason |
| 2026-12-30 | 3 | Which language is the trial kit in? | TypeScript, because the methods and the sandbox are JavaScript too. The real function for models comes in Python on Day 18 | It's only used on Days 3 to 6 |
| 2026-12-30 | 3 | How is a model held to the shape of an answer? | It's asked for JSON in words, and our own code checks it, with one repair. Not every free model supports the provider's own setting | Decide again on Day 18 |
| 2026-12-30 | 3 | How strict are the known answers? | Exact where the paper has a formula. Where it only has words, as for Reynolds' three rules, the direction has to be right and the strength is free | Change `trial/concepts/birds.ts` |
| 2026-12-30 | 3 | What happens when a model can't be reached? | The run stops and keeps its place. It never counts as a wrong answer, because that would make a busy model look like a bad one | `trial/model.ts` |
| 2026-12-30 | 3 | How many jobs does the trial have? | Up to seven that take turns, so that a method can be corrected twice. The rule stays: no job has both a key and AI-written code, and a check enforces it | `trial.yml` |
| 2026-12-30 | 4 | Which free model does the trial use? | `nvidia/nemotron-3-ultra-550b-a55b:free`. GLM 5.3 is rated higher, but was busy every time | `model` in `.github/ask/trial.json` |
| 2026-12-30 | 4 | What if our own check was wrong? | Correct it, judge the saved answers again, ask again from the start, and show both results | |
| 2026-12-30 | 5 | May the second run be on the same day? | Yes. The timeline's reason was the free requests, and a run needs only 16 to 20. The owner said to start | |
| 2026-12-30 | 5 | How exact are the rough pictures? | They show only what the model's drawing plan says, also when that looks weak, because that's what the trial has to find out | |
| 2026-12-30 | 6 | Which correct code do later days use? | The free model's own, all six from its second run. The hand-made versions stay in `trial/hand/` | `tests/known-concepts/` |
| 2026-12-30 | 6 | What counts in the comparison? | Every first try, also when our own check was changed afterwards. So 10 of 12, not 11 | `COMPARED` in `trial/compare.ts` |
| 2026-12-30 | 6 | What does the money limit cover? | All paid requests of all saved runs together, not each run by itself. Before a request goes out, there has to be room for the most that it could cost. The amount is the owner's, and it's written into the code, so a changed order can't raise it | `ALLOWED_USD` in `trial/model.ts`, only after the owner's yes |
| 2026-12-30 | 7 | How are the three files defined? | Once, as JSON Schema in `player/formats/definitions.json`. The types and the copy for Python are made from it | Change it there, and run `node player/formats/make.ts` |
| 2026-12-30 | 7 | A ready-made checker or our own? | Our own, one in each language, with the same words. A ready-made one words its complaints differently in each language, and can't say that a part doesn't exist. An agent gets one repair, so it needs every mistake at once, in plain words | `check.ts` and `formats.py`, and `scripts/compare_checkers.py` to see if they agree |
| 2026-12-30 | 7 | Who says that a number is a percentage? | The step record, in `units`, because that's a fact and not a look. Then a drawing plan that shows it as an amount is refused | `StepRecord` in the definitions |
| 2026-12-30 | 7 | How does a picture explain itself? | Two lines of at most 90 characters in the drawing plan: the problem, and what the shapes stand for | `Line` in the definitions |
| 2026-12-30 | 8 | Which font? | Inter, in two weights, with only the letters we need and without its rules for pairs of letters. So a text is exactly as wide as its letters together, on every device | `python3 player/font/make.py <folder with Inter>` |
| 2026-12-30 | 8 | What gets smaller when there's little room? | Only the parts, down to 55 percent. Letters never do. If that isn't enough, the layout says what doesn't fit | `SCALES` in `player/layout/arrange.ts` |
| 2026-12-30 | 8 | Where do the sentences stand? | Under each picture on the phone, in a column at the side on the laptop. Their room is kept free from the start, so nothing jumps | `side` in `player/layout/sizes.ts` |
| 2026-12-30 | 8 | What if a row is too long for half a phone? | It gets the whole width, and the pictures go below each other. Only rows do that, because they are low | `roomsFor` in `player/layout/sizes.ts` |
| 2026-12-30 | 8 | May parts lie on each other? | Parts that stand still may not. Parts that move may, because birds do | `player/layout/places.ts` |
| 2026-12-30 | 9 | Which dot does a label belong to? | Always the one it stands right beside. No other dot may come within 3 pixels of being as close. In a crowded map the dots get smaller, a label may cross a line, and if that isn't enough, the layout says there's no room | `CLEARER` and `AWAY` in `player/layout/labels.ts` |
| 2026-12-30 | 9 | How is a picture made? | As a small tree of elements, which the server writes as a file and the app shows as it is. Text in it can only be text | `player/draw/element.ts` |
| 2026-12-30 | 9 | How do the five meanings differ besides colour? | Hollow, full with a ring, full, full with an eye, and crossed out. The ring is left out when all parts of a kind are active at once | `player/draw/parts.ts` |
| 2026-12-30 | 9 | What are pictures compared with? | Saved SVG files, letter by letter. Pictures of the screen would change with every browser update | `npx vitest run player/draw -u`, then look at the difference |
| 2026-12-30 | 10 | How does a table say where its fields are? | With `x` and `y`, which are the column and the row in the layout "grid". So gaps and headings work too | `partRules` in `check.ts` and `_part_rules` in `formats.py` |
| 2026-12-30 | 10 | What does a part look like after its active step? | Seen, or what it was before if that was rejected or a result. A part that left the picture starts again when it comes back | `player/layout/looks.ts` |
| 2026-12-30 | 10 | How large is a box that holds other parts? | As large as its fullest moment needs, and the same as every other box beside it. So nothing jumps | `sizesOfOpen` in `player/layout/places.ts` |
| 2026-12-30 | 10 | Where is the gallery? | On a page of its own in `tests/gallery/`, so that the app can't contain it | `npm run gallery` |
| 2026-12-30 | 11 | What is the truth while something moves? | One number, the moment. Every picture is worked out from it, so playing and jumping can't differ | `player/play/film.ts` |
| 2026-12-30 | 11 | Where does Pause stop? | At the end of the step, so the picture always shows a state that really existed | `player/play/clock.ts` |
| 2026-12-30 | 11 | How fast is a step? | Without stops if most parts move at most steps, as in a flock. Otherwise with time to read, and about a minute for a whole film | `filmOf` in `player/play/film.ts` |
| 2026-12-30 | 11 | SVG or canvas? | SVG up to 150 parts, canvas above that | `MANY` in `player/play/player.ts` |
| 2026-12-30 | 12 | Where does a step's sentence stand on a phone? | Right under its own picture. The buttons come below all pictures and are always in view | `player/layout/sizes.ts` |
| 2026-12-30 | 12 | Which layout does a window get? | The laptop's from 1180 pixels on, if the visual fits into one row. Otherwise the phone's | `WIDE` in `app/src/visual/VisualScreen.tsx` |
| 2026-12-30 | 12 | How do you find the start and the goal? | A dot that the question names gets a filled label, in every concept | `named` in `player/layout/arrange.ts` |
| 2026-12-30 | 12 | How is unfinished work tried out? | On a branch `try/dayNN`, with the same tests, in a run that never fails. A merge still needs `tests.yml` | `.github/workflows/try.yml` |
| 2026-12-30 | 12 | How is speed tested on machines that aren't equally fast? | By comparing our work with plain drawing on the same machine. The test also has to notice drawing that is slow on purpose | `tests/screens/flock.speed.ts` |
| 2026-12-30 | 13 | How does the server make pictures? | A short Node process runs the player, and resvg for Python makes the image. Node ends after each question | `agents/paperplay_agents/pictures.py` |
| 2026-12-30 | 13 | What does the container hold? | Only what `.dockerignore` names. The layout models that PyMuPDF brings along stay out | `agents/Dockerfile` |
| 2026-12-30 | 13 | When does Render build? | When `deploy.yml` asks for it, after green tests on `develop`, and only if the server changed | `.github/workflows/deploy.yml` |
| 2026-12-31 | 14 | How does the app open without the internet? | With a service worker of our own, 70 lines. It keeps the app, and `saved.ts` keeps each visual that was opened. The internet is asked first, for four seconds at most | `app/src/offline/sw.ts` and `app/src/public/saved.ts` |
| 2026-12-31 | 14 | Which pages are public? | Only those that `pages.ts` names: the list, and a finished visual by its address. Everything else, calls included, is closed until the login | `app/src/pages.ts` and `worker/src/index.ts` |
| 2026-12-31 | 14 | What may the page load? | Only what comes from its own address. Styles may stand in the page, because React and the pictures set some. Search engines don't list it | `app/public/_headers` |
| 2026-12-31 | 14 | Two addresses in one project, or two projects? | Two, `paperplay` and `paperplay-preview`, from one settings file. So a try can never touch what the owner uses | `worker/wrangler.jsonc` |
| 2026-12-31 | 14b | Who writes the words of a visual? | In the app, the page does, so the numbers can be huge. In a picture for the server, `draw()` still does | `drawPanel` in `player/draw/draw.ts` |
| 2026-12-31 | 14b | Where do the words of an approach stand? | At the side of its picture or above it, whichever leaves the larger picture. Alone or on a laptop with three or four: under it | `wordsAt` in `app/src/visual/VisualScreen.tsx` |
| 2026-12-31 | 14b | Which layout does a window get? | The laptop's from 1000 pixels on. It was 1180, but the papers no longer need a column | `WIDE` in `app/src/visual/VisualScreen.tsx` |
| 2026-12-31 | 14b | Does a visual start by itself? | Yes, after a moment, unless somebody wants less motion or was faster | `app/src/visual/VisualScreen.tsx` |
| 2026-12-31 | 14b | How do the moving light and the line of time stay cheap? | Gradients that the page holds once, and transforms. No filter, no blur | `player/draw/light.ts` and `visual.css` |
