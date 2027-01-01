# known-concepts

Concepts whose right answer is known. Every later part of the build is tested against them: the drawing on Days 7 to 14, the sandbox on Days 15 and 16, and the Checker on Days 17 to 20.

| File in each folder | Holds |
| --- | --- |
| `about.json` | The concept, what a right answer looks like, each approach with its paper, where its code came from, and the number that all random numbers start from |
| `task.json` | What each approach has to do, in the words that an agent gets, its limits, and the paper that it comes from. Only for the three concepts of the trial |
| `<approach>.js` | A correct method. It takes an example and records its steps |
| `<approach>.record.json` | What that code recorded for the example that people see |
| `plan.json` | A drawing plan written by hand, one for all approaches |
| `<approach>.tests.json` | The tests for that method, in the form `TestSheet` of `player/formats/definitions.json`, without their code |
| `tests.js` | The code of these tests: it makes random examples, and holds the rules and the slow ways |

`planted.json` has ten small mistakes for the six methods of the trial, each with the place in the code. `agents/tests/test_planted.py` tries if the Checker notices them. Don't tell it about them in its instructions.

**Where they come from.** The six methods for the route, the next word and the birds were written by a free AI model on Day 5, from the papers. They passed every check in `trial/`, and were read by hand. `trial/hand/` has correct versions of the same methods written without a model. The three methods for cache clearing and all the tests were written without one too.

**They're AI-written code.** Only run them in the sandbox, like any other.

**What to expect from each**

| Concept | Worth knowing |
| --- | --- |
| `route` | 14 places. Dijkstra checks 9 of them and A* checks 5, and both find the same route |
| `next-word` | 9 words. Top-k keeps 3 and nucleus keeps 6. Both happen to pick the same word |
| `birds` | 24 birds, 40 moves. Everything moves in every step, so these are the largest records, up to 200 KB. The flock that follows three rules reaches 71 percent at most and ends at 54. The other one reaches 95. The percentage says how well they're lined up: at 100, all fly the same way. No approach is the winner |
| `cache` | Twelve requests that textbooks use, and three places. The three ways load 9, 10 and 7 pages. With four places it's 10, 8 and 6: the first way gets worse with more room |

`tests/unit/known-concepts.test.ts` runs each method again and compares it with its record, and so do the tests of `sandbox/` and `agents/`. `agents/tests/test_checks.py` runs the tests. If you change a check or the sandbox, that test says whether these still hold.

Five more concepts from part 8 of `PLAN.md` join on the days that need them.
