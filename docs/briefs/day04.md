# Day 4: The free model, first run

Date: 2026-12-30 · Phase 2: Trial · Branch: `feature/day04-free-run-1`

## Scope

1. Choose the free model, and write down why.
2. Run all three concepts once: read, write with up to three tries, then the drawing description.
3. `trial/results.md`: for each concept, right or wrong, tries, requests, tokens, and every mistake in plain words.

## Current behavior

The kit from Day 3 works with made-up answers and with one tiny live request. No model has read a paper or written a method yet.

## Why it matters

The whole app rests on one question: can a free model get a concept right? If it can't, it's better to know before Day 7 than on Day 24.

## The concept

**Reading a failure.** A wrong result can have three causes: the model was wrong, our question was unclear, or our check was wrong. Only the first says something about the model. So every failure is read by hand before it goes into the results, with the code, the complaint and the paper side by side.

**Not changing the exam during the exam.** If a question or a check turns out to be wrong, it's corrected and the result is marked. It isn't changed quietly to make a model pass. The next run uses the corrected exam for every model.

**The usual mistakes:** counting a busy server as a wrong answer, judging a model by one lucky run, and giving hints in the second try that the first one didn't have, then reporting only the second.

## Decisions

### Which free model
OpenRouter's [free list](https://openrouter.ai/collections/free-models) had 16 models on 2026-12-29. Many are for one narrow job, such as sorting or moderating.

- **A, `z-ai/glm-5.3:free`:** made for hard programming, takes about a million tokens of text, and the plan names it first. It was busy on Day 3.
- **B, `nvidia/nemotron-3-ultra-550b-a55b:free`:** a large general model for reasoning and programming, takes a million tokens too, and answered at once on Day 3.
- **Recommendation:** A, and B when A stays busy.
- **Taken:** see "Outcome".

## Plan

- `trial/run.ts`: saves what the tests found beside each version of the code
- `.github/ask/trial.json`: the run
- `trial/results.md`

No new packages. Main alone.

## UI integration

Backend only: a trial. The pictures come on Day 5.

## Verification

Every result in the table has its saved answer in `requests/` and its test output beside the code.

## Risks and open questions

- A model can be lucky or unlucky once. Day 5 runs everything a second time.
- A long answer can break off at 32,000 tokens.
