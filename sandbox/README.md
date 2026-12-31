# sandbox

The only place where AI-written code runs, tests included. It uses QuickJS on the server, the phone and the laptop, with no internet, no files, no keys and no clock. Each run has a time limit and a memory limit.

What comes back is untrusted until plain code has checked it.

| File | Does |
| --- | --- |
| `box.ts` | Runs one method on one example: the limits, what the code can use, and the plain sentence if something is wrong. It knows no server and no browser |
| `server/child.ts` | The process around it on the server. It reads one job from its input, and writes one line for each example |

**On the server,** `agents/paperplay_agents/sandbox.py` is the only way in. It starts the process without keys, with `--permission`, and ends it if it doesn't answer. Then it checks each record. Never start `child.ts` in another way outside of `trial/`.

**The limits**

| Limit | Value | If it's reached |
| --- | --- | --- |
| Work | 2 seconds of the processor for each example. On the free server that's 20 real seconds | Stopped, and after three times the other examples aren't tried |
| Memory | 64 MB, and 96 MB for the engine as a whole | Stopped, and the engine is replaced |
| Calls inside each other | About 1,400 | An error that says so |
| Steps, and size of the record | 300, and 1 MB, as in `player/formats/` | An error that says so |
| From outside | 60 real seconds for each example | The process ends |

**What a method can use:** the language itself, without dates. `example`, `settings`, `record(kind, facts, count)` and `random()`. `Math.random()` gives the same numbers as `random()`.

Started on Day 15. Read part 7 of `PLAN.md`.
