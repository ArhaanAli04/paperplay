# sandbox

The only place where AI-written code runs, tests included. It uses QuickJS on the server, the phone and the laptop, with no internet, no files, no keys and no clock. Each run has a time limit and a memory limit.

What comes back is untrusted until plain code has checked it.

| File | Does |
| --- | --- |
| `box.ts` | Runs one method on one example: the limits, what the code can use, and the plain sentence if something is wrong. It knows no server and no browser |
| `browser/run.ts` | The only way in for a browser. It loads the engine, starts the worker, watches it, and checks each record |
| `browser/worker.ts` | The worker around the box in a browser. `build.ts` says how it's built, as one file |
| `tests.ts` | Tests one method on one example: makes the example, runs the method, and lets the rules and the slow way of a `TestSheet` look at it. The method and the test never share a box |
| `bad-code.json` | 31 kinds of bad code, and the reason that each has to get. Python, Node and both browsers are tested with it |
| `server/child.ts` | The process around it on the server. It reads one job from its input, and writes one line for each example |
| `server/tests.ts` | The same process for the Checker's tests |
| `server/engine.ts` | What both have in common: the engine, the clock, and how they speak |

**On the server,** `agents/paperplay_agents/sandbox.py` is the only way in. It starts the process without keys, with `--permission`, and ends it if it doesn't answer. Then it checks each record. Never start `child.ts` or `tests.ts` in another way outside of `trial/`.

**In a browser,** `runHere()` is the only way in. The worker's file gets a rule of its own from `app/public/_headers`: it can load and send nothing.

**The limits**

| Limit | Value | If it's reached |
| --- | --- | --- |
| Work | 2 seconds of the processor for each example. On the free server that's 20 real seconds. A browser can't measure work, so there it's 10 real seconds | Stopped, and after three times the other examples aren't tried |
| Memory | 64 MB, and 96 MB for the engine as a whole | Stopped, and the engine is replaced |
| Calls inside each other | About 1,400 | An error that says so |
| Steps, and size of the record | 300, and 1 MB, as in `player/formats/` | An error that says so |
| From outside | 60 real seconds for each example, and 15 in a browser | The process ends |

**What a method can use:** the language itself, without dates. `example`, `settings`, `record(kind, facts, count)` and `random()`. `Math.random()` gives the same numbers as `random()`.

The same code with the same example and seed gives the same record everywhere, character for character.

Started on Day 15. Read part 7 of `PLAN.md`.
