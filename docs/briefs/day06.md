# Day 6: Haiku, the comparison and the decision

Date: 2026-12-30 · Phase 2: Trial · Branch: `feature/day06-free-half` for the first half. `feature/day06-haiku` is for the second

## Scope

| Point | Half | State |
| --- | --- | --- |
| Keep the correct code and step records in `tests/known-concepts/` | Free | Built |
| One comparison table, split by concept and by job | Free | Built, with the free model's results |
| The same three concepts, twice, with Claude Haiku 5.5, and its rough pictures | Haiku | Built |
| The measured cost in part 6 of `PLAN.md` | Haiku | Built |
| The owner's decision after the trial | Haiku | Waits for the owner |
| Release v0.1.0 | Haiku | Prepared, waits for the owner |

The owner said to start the free half, and later the other half, with 25 cents at most for all paid requests together.

## Current behavior

The correct methods are spread over the folders in `trial/runs/`. `trial/results.md` tells the story, but has no place for a second model.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Known concepts | Day 7 has nothing real to draw, and each later day picks another version of the same method |
| A test that runs them again | Somebody changes the sandbox or a check, and the saved records quietly stop being true |
| A table written by code | Numbers are copied by hand, and one of them is wrong when it counts |

## The concept

**Golden files.** A golden file is a saved result that's known to be right. A test makes the result again and compares. It catches changes that nobody meant to make. The price is that every wanted change has to update the file too, so golden files should be few and easy to make again.

**Reports made from data.** The comparison page is written by code from the saved answers, and a test makes sure that it still fits them. So nobody can forget to update it, and nobody can make a model look better by accident.

**Choosing what to count.** The birds were asked for three times. Taking only the best round would have given the free model 11 of 12 on the first try. The honest number is 10 of 12, because its first try on Day 4 really was wrong. Decide what counts before looking at which choice looks best.

**Usual mistakes:** comparing models that got different questions, keeping golden files that nobody can make again, and averaging over jobs, so that a model that codes well and draws badly just looks mediocre.

## Decisions

### Which correct version to keep
- **A, the hand-made ones from Day 3:** short and tidy.
- **B, the model's own from the second run:** what the app will really meet, with its habits and its length.
- **Recommendation:** B, as the timeline says. The hand-made ones stay in `trial/hand/`.
- **Taken:** B, by the main agent. All six come from the same run. For the birds with three rules, that version also shows the flocking best of the four correct ones.

### What happens to the checks in `trial/`
- **A, move them to `tests/known-concepts/` now:** tidier, but the Haiku half still uses them.
- **B, leave them until the trial is over:** the new test reads them from `trial/`.
- **Recommendation:** B.
- **Taken:** B. Day 17 builds the real Checker and can take over what it needs.

### Which branch
- The free half gets a branch of its own, so that it can be merged now. The branch that the timeline names stays free for the Haiku half.

## Plan

- `tests/known-concepts/`, `tests/unit/known-concepts.test.ts`
- `trial/compare.ts`, `trial/compare.test.ts`, `trial/comparison.md`
- `trial/results.md` and `docs/briefs/day05.md`: what the owner said about the pictures

No new packages, no live requests. Main alone.

## UI integration

Backend only: test files and a page for the decision.

## Verification

- Each of the six methods is run again, passes every check, and gives exactly the saved record.
- The comparison page fits the saved runs.

## Outcome of the free half

| What | Result |
| --- | --- |
| Known concepts | 3 concepts, 6 methods with their records, 360 KB. All six give the same record again |
| Comparison | By concept and by job. Claude Haiku's rows say "not run yet" |
| The timeline's question, for the free model | Yes, it can get a concept right: 3 of 3, twice. 10 of 12 methods on the first try, all 12 within three |
| Tests | 56 in TypeScript, 11 of them new |
| Live requests | None |

**For the Haiku half**
1. Ask exactly the same questions. In `.github/ask/trial.json`: a new run name, `"provider": "anthropic"`, `"model": "claude-haiku-5-5"`, and in `paidUpToUsd` only what the owner said yes to.
2. Put the two runs into `COMPARED` in `trial/compare.ts` and run it. Rewrite the sentence after "So far".
3. Draw its sheets with `trial/pictures.ts`.
4. Then the cost in `PLAN.md`, the owner's decision, and the release.

## Outcome of the Haiku half

| What | Result |
| --- | --- |
| The money limit | It used to count each step by itself. Now it counts every saved run, and keeps room for the dearest request |
| Methods | 12 of 12 right on the first try, and each one read by hand |
| Quotes | 24 of 24 word for word |
| Drawings | 4 of 6 clear. The birds aren't, as with the free model |
| Cost | $0.07 for 32 requests, so ₹6.60. One concept with two methods costs ₹1.10 |
| The timeline's question | Yes, a free model can get a concept right. Haiku does it with fewer mistakes |
| Tests | 62 in TypeScript, 6 of them new |

**Carried on to later days,** also written into `docs/progress.md`:
- **Day 24:** when a paper leaves a number open, try a few values, and keep one that shows what the paper describes.
- **Day 29:** the Reviewer reads the words under the picture too. "95 birds fly as one" was wrong, because 95 is a percentage.
