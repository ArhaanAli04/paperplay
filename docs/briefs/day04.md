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
- **Taken:** B, by the main agent. A was busy again, an hour after Day 3. A model that can't be reached is no use to the app, however strong it is. Day 5 can try A once more.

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

### What to do with a check that was too strict
Found while reading the failed bird method by hand.

- **A, correct the check, judge the same answers again, and stop there:** no more requests. But the model's third try was led astray by our wrong complaint, and there's no drawing plan.
- **B, correct it, and ask for the birds again from the start:** five to eight more requests, and a fair result.
- **Recommendation:** B, and show both results.
- **Taken:** B, by the main agent.

## Outcome

Everything in the scope is built. The results are in `trial/results.md`.

| What | Result |
| --- | --- |
| Shortest route | Right, both methods on the first try |
| Next word | Right, both methods on the first try |
| Birds | Right on the second try by the corrected check, and on the first try when asked again |
| Drawing plans | All three have the right shape. One of them makes full sense |
| Requests | 21 of the day's 45, $0. Two more were turned away by a busy model, and OpenRouter didn't count them |
| Verify | Each result links to its code, its test output and the saved answer |

**Files:** `trial/results.md`, three run folders, the corrected check in `trial/concepts/birds.ts` with two new tests, test output saved beside each version, and a table of requests, tokens and time in each `summary.md`.

**One slip:** the first push of the day had a test that didn't expect the new files. The next push followed within two minutes and stopped that run before it finished. The checks here now run through one script that ends with an error, so a push can't follow a red check.

**For Day 5:**
- The new run has to start after midnight UTC, which is 5:30 AM in India.
- The rough pictures will show what the drawing plans are worth. Expect the route's end and the birds' direction to look wrong.
- Before that run, change the sample plan in `trial/requests.ts`, so that its end shows one result and not everything.

**For Day 7:** a drawing plan needs a clear way to say that a thing moves with a fact of each step, as the birds do.

**For Days 17 to 20:** a method can follow every rule and still show nothing, when its strengths are badly chosen. The Checker needs a test for "does the example show the point?".

**Moved to another day:** nothing.
