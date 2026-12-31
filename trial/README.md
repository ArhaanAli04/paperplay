# trial

The early trial: can a free AI model get a concept right? Three concepts with known answers go through a free model and then Claude Haiku, before weeks of work depend on the answer. Used on Days 3 to 6. The correct code and records are kept in `tests/known-concepts/`.

**How a run goes**

1. **Read:** the model reads the paper and fills in a form about the method.
2. **Write:** it writes the method as JavaScript that records its steps.
3. **Test:** the code runs in the sandbox on hundreds of examples, and plain code compares it with the known answer. If something is wrong, the model gets the exact complaint and tries again, three times at most.
4. **Draw:** once both methods of a concept are right, the model says how to draw the steps.

**Files**

| File | Does |
| --- | --- |
| `concepts/` | The three concepts: examples, what the model is told about inputs and steps, and the known answers as code |
| `hand/` | The six methods, written by hand and correct |
| `mistakes.ts`, `mistakes.json` | 15 planted mistakes. The checks have to catch every one, and so do the Checker's tools in `agents/` |
| `judge.ts` | Runs a method on many examples and says what's wrong with it |
| `sandbox.ts` | Runs the methods in the app's sandbox. Until Day 15, the trial had a small one of its own with the same limits |
| `model.ts` | The one function that talks to a model. It counts requests, saves every answer, and refuses to spend money that wasn't allowed. Before a paid request, it keeps room for the most that this request could cost |
| `requests.ts`, `answers.ts` | What the model is asked, and the checks on what it says |
| `papers.json`, `papers.py` | The six papers. They're fetched on GitHub when a run starts, and never saved |
| `sketch.ts`, `pictures.ts`, `png.py` | Rough pictures, drawn exactly as the model's own plan says. Thrown away after the trial |
| `run.ts`, `cli.ts` | One run with its saved place, and the command that the workflow calls |
| `runs/` | What came out of real runs. Beside each version of the code, `<method>-<try>.test.json` says what the tests found |
| `results.md` | What the runs showed, in plain words |
| `compare.ts`, `comparison.md` | One table for all models, written from the saved runs. `node trial/compare.ts` brings it up to date |

`.claude/commands/live-test.md` says how to start one.
