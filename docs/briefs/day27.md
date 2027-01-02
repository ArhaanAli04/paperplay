# Day 27: The Artist

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day27-artist`

## Scope

1. The Artist gets what the approved code recorded and the names of everything in it, and answers with one drawing plan for all approaches
2. Its plan is checked with Day 7's rules, and the real player tries it at every step on the phone and on the laptop
3. Style rules in its instructions: almost no text, no terms to look up, colours by meaning, bigger parts for what matters
4. Up to three tries, each with the exact complaint. After that the run stops, says so, and keeps the tested code
5. Saved and made-up answers for every way this can go, and a live test that is ready to start

**From earlier days:** show which names exist, use samples whose end marks only the result, and name every mistake at once (Day 5). Let the Artist write the two plain lines about the problem and the shapes (Day 7).

## Current behavior

The run hands on a drawing plan that a person wrote, for one concept. The trial asked models for plans on Days 4 to 6, with an older form: 3 of 6 from the free model were clear. Nothing tries a plan before it's shown.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| The list of names that exist | On Day 4, a model wrote `step.facts.birds` and `{aligned}` where neither exists. It can't know better if nobody shows it |
| Only names in braces, never numbers | “Found after 7 steps” stands under a picture with 11 |
| The player tries it | The plan is right in every rule, and the labels don't fit on a phone |
| A mistake is named once | One wrong word gives a complaint for each of 14 places, and the second mistake drowns in them |

## The concept

**Let the model choose, and let code do the rest.** A model that writes a drawing itself can get every number in it wrong, and nobody notices. Here it only says which ready-made part stands for which fact. Plain code then fills in the facts. Whatever the model can't write, it can't get wrong.

**Grounding.** A model knows the form of an answer from its instructions, but not the names in this one record. So plain code reads the record and lists them: every list, every field, what it holds, and whether it tells the entries apart. It costs a few lines in the question, and it's the difference between guessing and choosing.

**Checks from cheap to dear.** First the form, then the names, then the player on two sizes. Each one relies on the one before. An AI that looks at pictures comes last, on Day 29, and only sees what passed all of these.

**Usual mistakes:** samples from the same concept, so that the model copies in place of thinking. Samples that break the rules they stand for. One complaint at a time, so that five mistakes need five tries.

## Decisions

**1. What does a plan have to pass?**
- A. Day 7's rules.
- B. These, and the player's own word on both sizes, and every kind of step has to change something in the picture.
- **Taken:** B. Both are quick, and a try that fails here costs no look by an AI.

**2. What about a number in a sentence?** The form has no place for a number, but “Found after 7 steps” is just text.
- **Taken:** digits outside of braces are refused in everything that people read. Only 0% and 100% may be said, where the big number is a percentage. Number words pass, because “one leader” is no count.

**3. What is a try, if an answer has no form at all?**
- **Taken:** the model hears that at once and gets a second chance, as everywhere. If that fails too, it counts as one of the three. So a plan never needs more than six requests.

**4. What does the Artist see?**
- A. All steps of all records.
- B. The first two and the last two of each, with long lists cut and numbers rounded, and the complete list of names.
- **Taken:** B. The birds alone have more than 200,000 characters. The question has about 14,000.

**5. Who counts the tries?** They're in the database, so a run that goes on after a restart doesn't ask again. Days 28 and 29 write their complaints to the same place and send the run back to the Artist, and the three tries are shared.

**6. Which samples?** Three from `tests/draw/made.ts`, none of them from the live test: a row of fields, boxes that hold pages, and a ring. A test draws each of them with its real record.

## UI integration

Nothing new to see. The Artist's screen of Day 23 shows how many steps there are to show, and says it when a plan didn't fit and another one is on its way. If all three fail, the run ends with: “The code is tested and right, but nobody found a picture that shows it clearly.”

## Live requests

None on the first evening, because the day's free ones were used up. On January 2, 10 requests to the free model in three rounds, $0. `"what": "artist"` in `.github/ask/live.json` starts it again.

| Concept | Plans until one passed | What the code sent back |
| --- | --- | --- |
| Shortest route | 1, then 1 again with names on the map | Round one passed, although it had no names. That was a hole in our check |
| Next word | 1, then 2 | 9 bars didn't fit on a phone one above the other |
| Bird flocks | 2, then 2 | Nothing changed in the last step. In the next round, dots that don't show where a bird flies |

## Outcome

- **Every way it can go works with saved answers:** right at once, right on the third try, three times wrong, no answer with a form, no requests left, and a server that goes away between two tries.
- **Refused, each with an exact complaint:** a part that doesn't exist, a fact that only one approach has, a kind of step that nobody draws, a number of its own in any text or in any place of the form, steps of its own, an amount where the record has a percentage, a label that doesn't fit on a phone, and a step that changes nothing in the picture.
- **Nine plans by hand for nine concepts** pass in the player at every step on both sizes, and the three samples in the instructions draw their own records.
- **With Render's limits,** trying a plan takes about 6 seconds and no more memory than drawing does.
- **Changed on the way:** a wrong name was reported once for each place on the map, 14 times for one mistake, and the list of complaints ends at 20. Now it's named once, in both checkers. 20,000 broken files still get the same answer from both.
- **A test that failed by chance** is mended: the speed test slows the drawing down on purpose, to prove that it notices, and on one of ten machines on GitHub that wasn't slow enough.

On January 2, with the free model:

- **Every concept got a plan that passes,** never with more than two tries. Every complaint was understood at once. All 232 pictures match their records.
- **Looking at the pictures found what no check had asked for.** Each of these is now a check or is mended by code:
  - The problem said “from K to L”, and no place on the map had a name. What a text names has to be in the picture now.
  - Birds as dots show no direction, and direction is what the concept is about. Whatever moves in every step has to be an arrow now.
  - “alignment 67%%”, because the plan and the code both wrote the sign. It's written once now, also where the plan says “percent”.
  - “bed is kept.” A sentence that begins with a word from the record gets its capital letter now.
- **A false alarm is gone:** when all birds grew at the end, the checks of Day 28 called their longer tails another size.
- **The live plans are saved** in `tests/saved-answers/artist/`. Tests judge them again after every change, and draw the last plan of each concept at every step on both sizes.
