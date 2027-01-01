# Day 25: Tracking, and Builders on real models

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day25-tracking-live-builders`

## Scope

1. Langfuse: one trace for each run, every agent's step in it, and every AI request inside its step
2. No trace holds the owner's email or a key, and a run never notices if Langfuse is off, slow or gone
3. The 40 requests of a concept are counted across a restart of the server
4. Live runs of shortest route and cache clearing with the real Builders and the real Checker, on the free model. Haiku waits for Day 31
5. The Checker's open questions of Day 20 asked again with a real model

Parts 1 to 3 and the way to do part 4 need no AI requests. Parts 4 and 5 wait for the free ones of the next day.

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

**Not checked yet:** that Langfuse itself shows all this, which needs the account of Day 21.
