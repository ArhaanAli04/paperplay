# Day 25: Tracking, and Builders on real models

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day25-tracking-live-builders`

## Scope

1. Langfuse: one trace for each run, every agent's step in it, and every AI request inside its step
2. No trace holds the owner's email or a key, and a run never notices if Langfuse is off, slow or gone
3. The 40 requests of a concept are counted across a restart of the server
4. Live runs of shortest route and cache clearing with the real Builders and the real Checker, on the free model. Haiku waits for Day 31
5. The Checker's open questions of Day 20 asked again with a real model

Parts 1 to 3 and the way to do part 4 need no AI requests. Parts 4 and 5 waited for the free ones of the next day.

## Current behavior

Each AI request is a line in `ai_requests`, without its text. If a run goes wrong, nobody can see what was asked and what came back. The Builders have only seen saved answers.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| A trace for each run | “The A* was wrong three times”, and no way to see what the model was told |
| Hiding keys and addresses | A record at another company holds the one thing that lets somebody in |
| A live run before the app is live | The first real run is the owner's, and it's the first time that anybody sees what a real model does in the loop |

## The concept

**A trace is a tree with times.** At its root is the run. Below it is each agent's step, and below that every request the agent made, with its question, its answer and its cost. A log is a list of lines, and with four Builders at work, their lines are mixed up. In a tree, each one is where it belongs.

**Usual mistakes:** waiting for the tracking service, so that its bad day is ours too. Sending all that's there and hoping that no secret is among it. Trusting the service to keep the records, which Langfuse's free plan does for 30 days.

## Decisions

**1. With Langfuse's own package, or without?**
- A. Its package: a few lines less, and about ten more packages in 512 MB.
- B. Its address for OpenTelemetry, an open standard, with the client for the web that is already there.
- **Taken:** B.

**2. What may be in a trace?**
- **Taken:** the concept, what each agent did, and each question and answer, because that's what one looks for. Of a paper, only its name and how long it was. Before anything goes out, every secret setting's value, everything that looks like a key, a login or an email address is replaced with “[hidden]”.

**3. What if it doesn't work?**
- **Taken:** entries are sent in the background, two seconds after the first one. If that fails, they're thrown away and one line in the log says why. Sending them again could show them twice.

**4. How can AI-written code be tested in a live run, if the job that runs it must not have a key?**
- A. One job for both, with the key well hidden.
- B. In turns. One job plays the run with all answers that are there, until somebody has a new question. Another one asks the model and runs nothing. Then the first one plays the run again, one answer further.
- **Taken:** B. The rule about keys has no exceptions. It also means that every live run is a saved test afterwards.

**5. Which papers for cache clearing?**
- A. The original ones, of 1966, 1969 and 1970. In a rehearsal on GitHub, none of them could be read: one address didn't answer, one refused, and one only had a page of a few words.
- B. “On the Smoothness of Paging Algorithms” by Reineke and Salinger, 2015, on arXiv. Its second chapter describes all three methods in one sentence each.
- **Taken:** B, for all three. Each Builder still hears only the name and the facts of its own method. The app's picture names the original papers, because those are where the methods come from.

## UI integration

None. The screens of Day 24 already show what the Builders do.

## Outcome

**The part without AI requests:**

- A whole run with the real way to the models, where only the internet was made up, gives one trace, and each of its six requests is inside the right step of the right agent.
- In that run, a model repeated a key and the owner's address on purpose. Neither of them left the server, and no text of a paper did.
- A run finishes in the same way without Langfuse, and with one that can't be reached, never answers, refuses the key, is busy or breaks.
- A server that goes on with a run knows its requests so far. Before, it began at zero.
- The live run was played through with made-up answers, and then three times on GitHub with 0 requests. That showed in time that the old papers about caches can’t be read there, and that the job with the key asked for a database it doesn’t have.
- Found on the way: the saved picture of cache clearing named the wrong file for the paper of 1970.

**The live run with Haiku,** which the owner allowed this evening with at most $0.25, was `day25-haiku-1`. The limit is in code: before each request, the most that it could cost is added to what was spent. A test with very expensive made-up answers stops by itself below it.

| Method | Tries | The Checker's tests | A person's tests, 1,000 random examples |
| --- | --- | --- | --- |
| Dijkstra | right at once | held at once | all pass |
| A* | right at once | held at once, after one answer that was too long | all pass |
| Oldest goes | right at once | held at once | all pass |
| Longest unused goes | right at once | held at once | all pass |
| Knows the future | right at once | held at once | all pass |

- 11 requests and $0.118 for both concepts, so ₹4.8 for shortest route and ₹6.2 for cache clearing. Writing a program took about 9 seconds and ₹0.4, and writing its tests about 100 seconds and ₹1.8.
- **The Checker's two open questions of Day 20,** with what was left: the tests for the most likely words now hold and also notice the planted mistakes, on the third version. It was told its earlier mistakes, and none of them came back.
- **The tests for the three bird rules got sharper, and now call the right program wrong.** The paper gives each bird a limit for how much it may change in one move, and weights near birds more. The Checker's second look said that the program had made this up, because the description doesn't mention it. So it looked at the description and not at the paper. To do in the free run: tell it to look for it in the paper before it says that.
- **Our own mistake, fixed:** after an answer that was too long, the same question was asked again in the same way, and was too long again. Most of it was thinking. Now the second try thinks less, and the next one came through.
- In all 17 requests and $0.211. The run is closed in code, so nothing more can be spent on it.

**The live run on the free model** was `day25-free-1`, on January 2, with the same two concepts. It's the model that the app asks first.

| Method | Tries | The Checker's tests | A person's tests, 1,000 random examples |
| --- | --- | --- | --- |
| Dijkstra | right at once | held at once | all pass |
| A* | right at once | held on the third version | all pass |
| Oldest goes | right at once | held on the third version | all pass |
| Longest unused goes | wrong, then right | held at once | all pass, for both versions |
| Knows the future | right at once | never held, so it was left out | all pass |

- **All five programs were right at once by a person's tests,** like Haiku's. Four of five methods made it through.
- **The whole loop worked with a real model for the first time.** The Checker shuffled the places of the cache. “Longest unused goes” took the first free one, and not the one with the smallest number, as the description says. The second look agreed with the test, the Builder got the complaint, and its second version was right. A person's tests had not noticed this.
- **Writing tests is what the free model finds hard.** For “Knows the future”, the first version wasn't usable, the second had an error in its code, and the third had the very mistake that it should catch. The second look noticed that, and it was right. Haiku wrote good tests for the same method at once.
- **The plain checks of Day 17 did their part:** in one worked example for “Oldest goes”, the model twice wrote the result of another method. The slow version said something else, so nobody had to notice it by hand.
- **The Checker's two open questions of Day 20 are answered.** The tests for the most likely words hold. The second look now takes back two wrong tests for the birds, with a sentence from the description for each. Afterwards, the tests still call the right program wrong in 9 of 202 examples: the program limits how much a bird may change in one move, which is in the paper and not in our description of the method. The second look still only went by the description.
- **Three of our own mistakes, fixed:** an answer with good tests was refused because one sentence had 213 letters, and now such a sentence is cut. It was also refused for a wrong name beside a mistake, which says little about the tests. And two unusable answers in a row ended the method at once. Now they cost one of its three tries.
- 30 requests and $0. Writing a program took 10 to 130 seconds, and writing tests 40 to 170.

**What this means:** the free model stays first for writing. For testing, it's good enough to begin with, and Haiku is the better second choice, as it is now.

**Not checked yet:** that Langfuse itself shows all this, which needs the account of Day 21.
