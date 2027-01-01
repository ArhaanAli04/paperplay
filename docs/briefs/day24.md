# Day 24: The Builders

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day24-builders`

## Scope

1. One Builder for each approach, all at the same time. Each sees only its own approach, its paper, the example, and what counts as one step
2. The loop with the Checker: up to three tries, each with the exact complaint
3. Every version, its complaint, its record and what the paper left unclear go into the database
4. An approach that fails three times is out, and the app says so. If one is left, the run explains it. If none is left, it stops with a reason
5. The Working screen: a place for each approach, with its code, its tests and its try
6. Saved answers for every way this can go, and four approaches at once with the server's limits

## Current behavior

The run goes through its nine stages with stand-ins. Code is handed on once, and nobody tests it. The Checker of Days 17 to 20 works, but only tests call it.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| The exact complaint for the next try | “It's wrong” makes a model change anything at all. On Day 5, one look at the failed example was enough |
| A Builder that hears only of its own approach | It writes what the other method does, and the comparison shows the same thing twice |
| An end after three tries | The free requests of a day are gone, and nothing is there to see |

## The concept

**A loop of a maker and a critic.** One agent writes, another one looks for what's wrong, and its findings go back word for word. It works because the two have different jobs and never see each other's work: the Checker writes its tests before it has seen any code, and the Builder never sees the tests, only what they found. The third voice is not a model at all. The sandbox runs the code, and what came out is a fact.

**Cheap checks first.** A new program first has to run on the example that people will see. That takes a moment and no question to a model. Only a program that manages it goes to the Checker.

**Usual mistakes:** letting one model write the code and judge it. Sending back a summary in place of the failed example. Showing the writer the tests, so that it writes code for the tests. Going round without an end.

## Decisions

**1. Does each approach go round by itself, or all together?**
- A. By itself: whoever is done early waits for nobody. Then the Builders and the Checker work at the same time, and the screen has no stage that is true for all.
- B. In rounds: all that are still open are written, then all are tested, and whoever was wrong is written again.
- **Taken:** B. The stages stay true, and only one sandbox fits into the memory anyway.

**2. What does a Builder get for its second and third try?**
- A. Everything that was ever said.
- B. Its last program, all that was found in it, and a short list of what was wrong before that.
- **Taken:** B. Old code would only confuse it. Old mistakes come back if nobody mentions them.

**3. What happens if the server goes away in the middle of the loop?**
- **Taken:** programs, complaints, and the Checker's own tests are in the database, each as soon as it's there. The next server asks no model again for anything that was written down. Questions cost a part of the few free ones of a day.

**4. When is an approach out, and when the whole run?**
- **Taken:** out is whoever was wrong three times, whoever got no usable answer, and whoever has no tests that hold. If the free requests are used up, or nobody can be reached, the whole run stops, because that's the same for all.

**5. What about right code that is very slow?** This was open since Day 17: with at least 100 examples, it could have taken half an hour.
- **Taken:** after 5 minutes it's over in any case. With at least 20 random examples, the code can still pass. With fewer, it has to get quicker, and the complaint says that. If the tests are what's slow, the tests are to blame. Waiting for the sandbox doesn't count.

**6. What does the live run do until the real papers are there?**
- A. The real agents, with nothing to read.
- B. The stand-ins, but with the real loop: a person's tests run for real, and the first A* has a small mistake in it. The screen says that it's on purpose.
- **Taken:** B. The real Builders and Checker are in `crew.py` and wait for the Finder's papers. Day 25 tries them with real models.

## UI integration

- **Builders:** each approach has a place of its own, with its name and its try under it. Its code stands there once it's written. Until then, the dust is loose. Two stand side by side, and four on a phone stand two by two.
- **Checker:** one dot for each example that was tested, piled up from the bottom. They turn blue if all was right. If a rule was broken, they're hollow, and the sentence says which rule.
- **The tries:** “Second try”, “First try failed”, “Right, second try”, “Out”.
- **Whoever had to leave** is mentioned as long as the run goes on, and at its end.

## Outcome

Pictures of every screen: `docs/pictures/day24/`. The new ones are `run-building`, `run-checking`, `run-second`, `run-four`, `run-tested`, `run-left` and `run-explained`.

- **Every way it can go works with saved answers:** right at once, right on the third try, one out, all out, no usable answer, no requests left, no tests that hold.
- **Real answers of the free model from Day 5** for four approaches are right at once, side by side.
- **Killed in the middle of every step,** now 22 times, because the loop has more steps: nothing is lost or there twice, and nobody is asked the same again.
- **Four approaches at once with Render's limits** need at most 208 of 512 MB. With about 60 examples each, that takes a minute and a half, without the models' own time.
- **What came up in testing, and is fixed:** time that an approach spends waiting for the sandbox counted as time of its tests. Of two Checkers, whoever was done last hid what the other one had found. And since Day 23, a server that had just finished a run could take it for lost and stop itself while it wrote down the last step.
- **The job `container`** now takes about 11 minutes, most of them for the real times of the small server. Its limit is 20.
- **Not checked yet:** the Builders with a real model, which is Day 25. And the live app, which needs the accounts of Day 21.
