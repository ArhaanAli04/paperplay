# Day 7: The step record and the drawing plan

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day07-formats`

## Scope

1. One exact definition of the step record, the drawing plan and the finished visual, with checkers for TypeScript and Python
2. The rules from part 4 of `PLAN.md`: a version, at most six kinds of step, at most 300 steps, under 1 MB, `count`, `facts`, a result, settings
3. The trial's correct records in this format, with drawing plans written by hand, and the plan's example with four places
4. At least 20 broken files, each refused with a message that names the problem

**Added, because the owner asked for a better picture of the birds:** a direction for things that move, a plain line about the problem and one about the shapes, and a number that says what it counts.

## Current behavior

The trial has a loose check of a drawing plan in `trial/answers.ts`. It knows only what the rough pictures needed. Nothing checks a step record's shape, and Python has no check at all.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| One definition | The Artist hands on a plan that the player can't draw, and nobody knows which of the two is right |
| The same answer in both languages | An agent says a file is fine, and the app then shows an empty picture |
| `units` | "95 birds fly as one", with 24 birds. That really happened on Day 6 |
| The two lines | Somebody sees nine grey bars and asks what they are. That really happened on Day 5 |

## The concept

**A contract between programs.** When one program writes a file and another reads it, the file's form is a contract. It should be written down once, in a form that machines can read. JSON Schema is the common way.

**Shape and meaning are two checks.** A shape says "`n` is a whole number". It can't say "`n` goes up by one", or "this part exists". Real systems check the shape first and the meaning after it, because the second check may then rely on the first.

**Two programs that have to agree.** When the same rule is written twice, both slowly drift apart. Two things help: shared test files with the expected answer, and random files that go through both programs, with every difference counted as a mistake. This is called differential testing.

**Usual mistakes:** stopping at the first problem, so that a model needs one repair for each mistake. Messages that only the programmer understands. Trusting that two languages see the same number: in Python, true equals 1, and 2.0 isn't 2.

## Decisions

### Where the definition lives
- **A, in code (Zod or Pydantic):** comfortable in one language, and a translation in the other.
- **B, as JSON Schema, read by both:** a little more to write.
- **Recommendation:** B.
- **Taken:** B, by the main agent.

### Ready-made checkers or our own
- **A, Ajv and jsonschema:** tested by many, but each words its complaints in its own way, and rules like "this part exists" need our own code anyway.
- **B, our own small ones:** about 400 lines in each language, the same words, every mistake at once.
- **Recommendation:** B, as long as something proves that both agree.
- **Taken:** B. `scripts/compare_checkers.py` is that proof. No new package.

### Where a percentage is marked
- **A, in the drawing plan:** then a model can get it wrong.
- **B, in the step record:** it's a fact about the number, and a wrong plan gets refused.
- **Taken:** B, as `units`.

### Who does what
The timeline proposes two subagents. The definitions, the messages and the broken files depend on each other word by word, so the main agent did all of it.

## Plan

- `player/formats/`: `definitions.json`, `make.ts`, `types.ts`, `check.ts`, `answers.ts`
- `agents/paperplay_agents/`: `definitions.json`, `formats.py`
- `tests/formats/`, `tests/known-concepts/*/plan.json`
- `scripts/compare_checkers.py`
- `trial/known.ts`: rough sheets from the hand-written plans

No new packages, no live requests.

## UI integration

Backend only: definitions and checks. Day 8 places the two plain lines, Day 9 draws the first part, and Day 12 builds the screen.

## Verification

The same broken file gets the same answer from TypeScript and from Python.

## Outcome

| What | Result |
| --- | --- |
| Broken files | 45, each refused with the same words in both languages. The timeline asked for 20 |
| Files broken at random | 80,000, and not one with two different answers. A difference planted on purpose was noticed at once |
| Known concepts | Three drawing plans written by hand. All fit their records |
| Tests | 118 in TypeScript, 56 of them new. 54 new ones in Python |

**The birds, drawn again from the same record:** each bird is an arrow now, so the end shows what the numbers say. On one side the birds still fly in several directions, at 54 percent. On the other they nearly all point the same way, at 95. Before, both sides were dots, and nobody could see that. The rough sheet is made with `node trial/known.ts <folder>`.

**What a still picture can't show:** which way the flock is going as a whole. That comes with movement on Day 11.

**Moved to another day:** nothing.
