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
