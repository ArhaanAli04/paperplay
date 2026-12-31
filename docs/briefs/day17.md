# Day 17: The Checker's tools

Date: 2027-01-01 · Phase 4: Sandbox and Checker · Branch: `feature/day17-check-tools`

## Scope

With no AI yet:

1. One fixed form for a test, with the four sources of the plan: worked examples, rules that must always hold, a slow and simple version to compare with, and many random inputs
2. Random examples that respect the size limits of the concept
3. The test's own code runs in the sandbox too, because an AI writes it from Day 19 on
4. Complaints that a Builder can act on: the input, what was expected, and what came out
5. 1,000 random inputs on GitHub. On the server as many as fit in a minute, and at least 100
6. Tests written by hand for the route, the next word, the birds and cache clearing, which joins the known concepts today

## Current behavior

The trial has checks for three concepts, written in TypeScript for these three and nothing else. The app could never use them for a concept that somebody types in.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| The fixed form | On Day 19 the Checker would invent a new kind of test each time, and nobody could run it |
| Who's at fault | A broken test would send a Builder looking for a mistake that isn't there |
| Small examples in a complaint | A Builder gets a map with 14 places, and no idea where to look |

## The concept

**Four witnesses.** A worked example comes from the paper, so it's right even if everybody here misunderstood something. A rule needs no answer: a route has to join its two ends, whatever the shortest one is. The slow version gets there in another way, so it doesn't share the method's mistakes. And random examples find what nobody thought of.

**A test can be wrong too.** If the slow version contradicts a worked example, if a rule complains about nothing, or if an example breaks its own limits, then the test is broken, and the method hears nothing of it.

**Usual mistakes:** random examples that are all large, so a complaint can't be read. A slow version that is the method once more. A maker that always gives the same example, so everything passes.

## Decisions

**1. Where do the test's rules run?**
- A. In the same process as the method, each time in a new box: the example is made, the method runs, and then the rules look at the checked record.
- B. In a process of their own, after the method. Every record would travel to Python and back, up to 200 KB each.
- **Taken:** A. One process starts once, and 1,000 examples take 4 to 20 seconds. The two codes never share a box.

**2. What does a rule say if it doesn't hold?**
- A. A sentence of its own.
- B. Only `expected` and `got`. The rule's own sentence stands in the form, and plain code puts all of it together.
- **Taken:** B. Every complaint has the same four parts, whoever wrote the test.

**3. A rule stops with an error. Whose fault is it?**
- **Taken:** the method gets the complaint, because most often something is missing in its record. The Checker hears of it as well, in `trouble`, so on Day 19 it can look at its own test.

**4. Which random examples come first?**
- **Taken:** the smallest and the largest, then all kinds, more often small ones. Every other one is small enough for the slow version. A complaint shows the smallest example that went wrong, and how many did.

**5. When does it stop on the server?**
- **Taken:** after a minute, as soon as there were 100. A method that has failed already is stopped after the minute in any case, and one that never ends after three examples.

## Plan

| Step | Check |
| --- | --- |
| `TestSheet` in `player/formats/definitions.json`, checked in both languages | 9 broken files, and 15,000 random ones with the same answer from both |
| The sandbox can call single functions, and tell which are missing | Its tests, and the bad code again |
| `sandbox/tests.ts` and `server/tests.ts` | One example after the other, in new boxes |
| `checks.py` decides who's at fault, and writes the complaints | A small made-up method, broken in many ways |
| Tests by hand for four concepts | All correct methods pass, and all mistakes are caught |
| `scripts/checks.py` | The container with a tenth of a processor |

## UI integration

Backend only. Nobody sees any of this until Day 24.

## Verification

- All 15 planted mistakes of Day 3 are caught, each with 100 random examples, and also with three other sets of them
- 4 more mistakes in cache clearing are caught
- The nine known methods pass with 1,000 random examples each, and so do the six written by hand for the trial
- In the container with a tenth of a processor, a minute is enough for 1,000 examples of A* and of the best cache clearing, and for 242 of the birds with three rules, the slowest of all
- The known counts 9, 10 and 7 tell the three ways of cache clearing apart
- 16 kinds of broken tests are noticed, and none is blamed on the method

## Risks

- A correct but very slow method could need up to half an hour on the server for its 100 examples. No known one comes near it. If one ever does, limit it on Day 24, when several approaches wait for each other.
- One Node process at a time means that no picture is drawn while a method is tested.
- The tests here were written by a developer who knew the mistakes. How good an AI's tests are shows on Days 19 and 20.
