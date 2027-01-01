# Day 20: Planted bugs and settings

Date: 2027-01-01 · Phase 4: Sandbox and Checker · Branch: `feature/day20-planted-bugs`

## Scope

1. Ten planted mistakes across the known concepts, small ones that still run. The Checker has to catch at least nine
2. If it doesn't, better instructions, and the same again
3. Every approach at each sensible value of at most two settings, and whether the winner changes. The result stands inside the visual
4. Release v0.3.0 with a report of one page. It waits for the owner's yes, and nothing else waits for it

## Current behavior

The Checker of Day 19 writes tests that accept correct code. Nobody knows yet how much wrong code they accept too. And no visual can say that a setting changes the winner.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Planted mistakes | Tests that are always green look the same as good ones |
| Tests that test themselves | For a new concept there are no planted mistakes, so weak tests would stay unnoticed |
| The winner at each value | “Longest queue first wins” would be half of the truth |

## The concept

**Who tests the tests?** Put a small mistake into code that is right, and look if a test complains. That's called mutation testing. Plain code can do it with every new concept: it turns a plus into a minus, a “smaller than” into a “larger than”, or takes out a line. If the record changes and no test complains, something isn't being looked at.

**Never show the code to whoever tests it.** To make the tests sharper, the Checker first got to read the lines that were missed. It then wrote tests that were the program once more, down to a number that stands nowhere in the paper. They caught everything, and would have called every other right program wrong. Now it only hears which fact of which step can change unnoticed, and that either value may be the wrong one.

**Usual mistakes:** counting tests instead of what they notice. Writing tests from the code. Throwing away tests that work, because the new ones look better.

## Decisions

**1. How does the app find weak tests for a concept that nobody knows?**
- A. Trust the instructions.
- B. Put up to 24 small mistakes into the first code that passes, for at most a minute. If some get through, ask for sharper tests, once.
- **Taken:** B. It costs one request at least and four at most, and only when it's needed.

**2. What does the Checker hear about a missed mistake?**
- A. The line of code. Tried, and refused for the reason above.
- B. Only its effect on the record.
- **Taken:** B.

**3. What if the sharper tests don't hold?**
- A. Back to the old ones.
- B. The old ones stay, and those new rules that were right join them.
- **Taken:** B. Nothing that was noticed before gets lost.

**4. What does a visual say about a setting?**
- **Taken:** for each setting that a person can move, who wins at each value. A tie is an empty place. A setting that never changes the winner isn't shown, because it has nothing to tell.

**5. Does this look at every pair of two settings?**
- **Taken:** no, one setting at a time, with the other at its usual value. Two at once is a table, and the picture on Day 41 has one slider.

## UI integration

Nothing to see yet. The line and the slider come on Day 41.

## Outcome

`docs/reports/v0.3.0.md` has every mistake and the test that caught it.

- **Nine of ten caught**, which is the goal. The missed one is in the three rules of the birds: a bird adds the speed of its neighbours, not the difference to it.
- Top-k's tests missed 4 of 7 small mistakes before, and none after the sharper ones. The three rules still miss 16 of 40.
- Traffic lights: with a shortest green light of 5 seconds the fixed plan wins, and from 8 seconds on the longest queue wins.
- 9 free requests, nothing paid.
- **Found and fixed on the way:** the Checker forgot what it had already learned. In its third bird test, it expected again what it had taken back in the second. Now it hears all earlier reasons. That fix is tested with made-up answers only, because the day's free requests were used up. Day 25 asks the real model again.
