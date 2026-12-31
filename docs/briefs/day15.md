# Day 15: The sandbox on the server

Date: 2026-12-31 · Phase 4: Sandbox and Checker · Branch: `feature/day15-sandbox-server`

## Scope

1. QuickJS in its own Node process, started by the Python server, with no keys in its settings
2. Method code can use its example, its settings, a way to record a step, and random numbers from a fixed starting point. No internet, no files, no clock
3. Limits of 64 MB and 2 seconds of work, the same on a fast and on a slow processor, and a hard stop from outside
4. What comes back is untrusted, and Day 7's rules check its size and shape before anything reads it

**Added:** the trial uses this sandbox too, so there's only one. The container holds it and tests it at a tenth of a processor.

## Current behavior

`trial/` has a small sandbox of its own, which only the trial can use. The server can't run any code.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| A closed-off process | Code from a model could read the server's keys, or send them away |
| A limit on work, not on time | The same code passes on a laptop and fails on the free server |
| A check on what comes back | A made-up record of 100 MB takes the server down, or a picture shows something that never ran |

## The concept

**Walls inside walls.** Each wall would do alone, and the next one is there for the day when one has a hole.

1. **The engine:** QuickJS is a complete JavaScript engine that knows nothing but the language. There's no `fetch` or `process` in it, because nobody put one in.
2. **The process:** the engine runs in a Node process that may read two folders of our own program and nothing else. It can't write, start programs or open a connection.
3. **Its settings:** that process gets none of the server's. Even code that breaks out of both finds no key.
4. **The parent:** Python waits with a clock of its own, and ends the process if it doesn't answer.
5. **The check:** the example and the settings in the record come from us, and only the steps come from the code.

**Usual mistakes:** a list of forbidden words, which code can always write in another way. And a time limit measured in real seconds, which is a different limit on every machine.

## Decisions

### How is work counted?
- **A, the engine's own ticks.** QuickJS asks from time to time if it should stop. But how often it asks depends on the code: between 1 and 39,000 times in the same two seconds.
- **B, the time that the processor really worked on this.** The system keeps it for every thread. A slow machine takes longer in real time, and the limit stays the same amount.
- **Taken:** B. The timeline asked for a count of work, and this is one that holds for all code.

### When does the hard stop come?
- **A, after 20 real seconds,** as the timeline said. But two seconds of work take 22 real seconds on a tenth of a processor, so slow code that is right would be stopped from outside.
- **B, after 60.**
- **Taken:** B. In every test so far the sandbox stopped the code by itself, and this wall is for what nobody thought of.

### Which package?
- **A, `quickjs-emscripten`,** which the trial used. It brings four versions of the engine.
- **B, two parts of the same package:** the core, and the one version that we use.
- **Taken:** B. The container installs these and nothing else.

### One process for each example, or for each approach?
- **Taken:** one for each approach, with a fresh box for each example. Starting Node takes almost two seconds on the free server, and the Checker will run hundreds of examples. After a memory failure even the engine is replaced, because an engine never gives memory back.

### What does the author of the code hear?
- **Taken:** one plain sentence, such as “It used more than 64 MB of memory.”, and one word for the kind. From Day 24 on, a Builder gets it to repair its code. Nothing about our own files is in it.

## Plan

- `sandbox/box.ts`, which runs one method on one example. It knows no server and no browser, because Day 16 uses it in both
- `sandbox/server/child.ts`, the process around it
- `agents/paperplay_agents/sandbox.py`, the only way in for the server, and `nodes.py`, which starts Node for the pictures and the sandbox, one at a time
- `scripts/sandbox.py` in the job `container`

## Verification

The correct trial code gives exactly the records it gave on Day 6, on this computer, on GitHub and in the server's container.

## Outcome

**It holds.** The six known methods give their saved records again. 31 kinds of bad code are stopped, each with one plain sentence, and the server goes on answering meanwhile.

| Tried | What happens |
| --- | --- |
| Endless loops, also ones that catch their own stop | “It worked for more than 2 seconds. Does it ever end?” |
| Taking all memory, in four ways | “It used more than 64 MB of memory.” |
| The internet, files, programs, keys | These don't exist in the engine. In the process around it, the system refuses them |
| A record of 2 MB, 301 steps | Stopped, each with its own reason |
| A result in the wrong shape | The words of Day 7's check |
| Changing the example, the tools of the engine, or the next run | No effect |

**With Render's limits,** 512 MB and a tenth of a processor:

| What | Result |
| --- | --- |
| A known method | 2 to 5 seconds, most of it for starting Node |
| An endless loop | Stopped after 22 seconds, by the sandbox itself |
| Memory of the server and the sandbox together, at worst | 320 of 512 MB |

**For whoever comes next**

- **A wall that's only on the server:** Node 26 refuses connections by itself, older versions don't. The test looks at which one it runs on.
- **Render gets a new build,** because the server changed. No page uses the sandbox yet, so nobody sees a difference.
