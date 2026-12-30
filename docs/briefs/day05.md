# Day 5: Second run and rough pictures

Date: 2026-12-30 · Phase 2: Trial · Branch: `feature/day05-free-run-2`

## Scope

1. Change the sample drawing plan first, as Day 4's brief asks.
2. Run all three concepts again with the same model.
3. A rough picture of each concept, made from the step record and the model's own drawing plan: start, middle and end.
4. A second free model, only if the first one misses the bar in both runs.

The timeline puts this run on a new calendar day because of the free requests. A run turned out to need only 16 to 20 of them, and 28 were left, so the owner said to go on the same day.

## Current behavior

`trial/requests.ts` asks for a drawing plan, and `planFrom` in `trial/answers.ts` checks its shape. Nothing draws it. On Day 4, only one of three plans made full sense.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Second run | One lucky run decides which model the app uses |
| Pictures | The code is right, but nobody notices that the drawing explains nothing. A list of parts and colours looks fine until it's drawn |
| A better question | We'd blame the model for something that we never told it |

## The concept

**Variance.** A model can give another answer each time. One run says what's possible, several runs say what to expect. Two are few, but enough to see a gap as large as "always right" against "never right".

**Changing one thing at a time.** Reading and coding were asked in exactly the same words, so the second run can be compared with the first. Only the drawing question changed, so only the drawings can be better because of it.

**A sample teaches more than a rule.** The model copied the end of our sample plan, although it made no sense for a map. Samples in a prompt have to show the behaviour that you want, also in the details.

**Checking references.** An answer can have the right shape and still point to things that don't exist. So plain code looks up every name: does this list exist, does each entry have this field, and in both methods?

**Repair needs the whole list.** With one repair, a check that stops at the first mistake wastes it. It should name everything that's wrong.

**Usual mistakes:** looking at a plan as text and not as a picture, making the picture prettier than the plan so that its weakness is hidden, and drawing both methods on different scales.

## Decisions

### How a sheet becomes a picture on a phone
- **A, a browser on GitHub:** draws SVG perfectly, but each look takes a push and a few minutes.
- **B, PyMuPDF:** already here for the papers, and draws simple SVG into a PNG in a second.
- **Recommendation:** B, because these pictures are thrown away after the trial.
- **Taken:** B, by the main agent. No new package.

### What to do when the drawing plan is weak
- **A, improve the picture by hand:** nicer to look at, but it hides what we want to find out.
- **B, draw exactly what the plan says:** honest.
- **Recommendation:** B.
- **Taken:** B. Only the line under the title is ours.

### Who does what
The timeline proposes a subagent for the pictures. They depend on the same plan format that was being corrected, so the main agent did both.

## Plan

- `trial/requests.ts`, `trial/answers.ts`: a clearer question, and a check that looks up every name
- `trial/sketch.ts`, `trial/pictures.ts`, `trial/png.py`: the rough pictures
- `trial/results.md`

## UI integration

Backend only: rough pictures for the trial. The real player starts on Day 7 and shares no code with them.

## Verification

Three sheets with both methods side by side on the same example, at the start, in the middle and at the end.

## Outcome

Everything in the scope is built. The results are in `trial/results.md`.

| What | Result |
| --- | --- |
| Second run | 3 of 3 concepts right, 5 of 6 methods on the first try, the sixth on the second |
| Pictures | Three sheets. Shortest route and next word are clear, the birds are weak |
| A second model | Not needed |
| Requests | 19, $0. The day's count is 41 of 50 |
| Tests | 45 in TypeScript, of which 4 are for the pictures |

**The owner's look:** the shortest route was understood. For the other two, the first question was what they are and what they're for. There's no verdict of the owner's own on them: next word is noted as clear and the birds as not clear, and the owner didn't object. `trial/results.md` has more.

**For Day 6:**
- Haiku gets exactly the same questions as today, with the new drawing question.
- The free half is done: this model passed the bar twice. What's left without a key is keeping the correct code and records in `tests/known-concepts/`.

**For Day 7:**
- A drawing plan needs: a path to mark, a list from the example or from each step, and a direction for things that move.
- "active" that turns into "seen" by itself works well and keeps plans short.
- The number needs a word for one and a word for many, or the app says "1 places checked".

**For Days 7 and 27:** a sheet doesn't explain itself. The drawing plan needs one plain line that says what the problem is, and what the shapes stand for.

**For Day 27, the Artist:** show which names exist, use a sample whose end marks only the result, and name every mistake at once.

**Moved to another day:** nothing.
