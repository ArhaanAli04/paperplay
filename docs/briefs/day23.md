# Day 23: The run engine

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day23-run-engine`

## Scope

1. The whole run in LangGraph with all nine stages, and simple stand-ins for the six agents
2. The calls: start a run, look at one, list the unfinished ones, cancel one
3. Progress is saved after every step, and a stopped run always has a plain reason
4. The Working screen: who works now, with one huge number and one sentence. The six agents as a short list, and Cancel
5. The way back to a run from the start page, also hours later
6. Tests that kill the server in the middle of every stage

## Current behavior

The agents that exist, the Checker so far, can only be called from tests. The server has tables for runs, and nobody writes into them. The app knows nothing about the agent server.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Progress after every step | Render's free server sleeps, restarts, and gets new versions. Each time, a run of several minutes and its free AI requests would be lost |
| Ids that follow from a row's place | A step that is done again writes its papers or its code a second time |
| One server for a run | While a new version starts, there are two servers. Both would work on the same run |

## The concept

**A graph with a memory.** LangGraph knows which step follows which, and writes down after each one that it's done. That's called a checkpoint. Whoever finds the run later gives the graph no new input, only its name, and it goes on with the first step that isn't done.

**At least once, and not exactly once.** A step that was cut off begins again, because nobody knows how far it came. So every step must be able to run twice and leave the same things behind. Here, each row's id is computed from the run and its place in it, and a row that's there already is left alone.

**A lease.** A server takes a run for 30 seconds and says every 10 that it's still there. If it goes silent, the next one may take the run. And every write first asks if the run is still the writer's own. So a server that was only slow, and not dead, can't spoil anything when it comes back.

**Usual mistakes:** keeping the progress in memory. Believing that a server says goodbye before it dies. Checking who has the run once at the start, and not at every write. Trying forever, when it's the run itself that brings the server down.

## Decisions

**1. What does the graph remember?**
- A. Everything: papers, code, records. Then each checkpoint copies all of it, and Neon's free storage fills up.
- B. Only small things, such as which approaches are in it. Everything else is in our own tables.
- **Taken:** B. And once a run is over, its checkpoints go.

**2. Who wakes a run up?**
- A. A timer on the server. It doesn't run while the server sleeps.
- B. Whoever asks about the run, and the server itself when it starts.
- **Taken:** B. The app asks every few seconds anyway, and that also keeps Render awake.

**3. How does the app talk to the agent server?**
- A. Through the service beside the app, which would pass everything on.
- B. Directly, with the same token. The server has checked it since Day 22.
- **Taken:** B, as in part 5 of the plan. The server's address is a setting of the build, `AGENTS_ADDRESS`, so it isn't in the repository. Without it, the app shows nothing about agents.

**4. What do the stand-ins do?**
- A. Make something up. Then the screen tells stories.
- B. Hand on what has been right since Day 6: the papers, code and drawing of the shortest route. They say that it was ready, and count what is really there.
- **Taken:** B. They know this one concept, and say so about any other.

**5. What if an answer on the way to the server gets lost?**
- **Taken:** the app makes up the run's id and sends the start again until it's heard. Two starts with one id are one run.

**6. What if a run brings the server down each time?**
- **Taken:** after three times in the same stage it stops, and says so.

## UI integration

- **Working:** as `next-finder`, `next-checker` and `next-agents`. The dust takes the form of what is handed on: the papers, the two programs, one dot for each recorded step, one ring for each part of the drawing, a phone that becomes a laptop. At the end it becomes the picture itself, and one white capsule says “Watch it”.
- **While the server wakes up:** “Waking up”, the seconds so far, and “About a minute.”
- **The start page:** one capsule of glass near the thumb. It says “Watch the agents work”, or how far the unfinished run is. The bar for typing a concept takes this place on Day 34.
- **Cancel** is in the open list, and asks once more.

## Outcome

Pictures of every screen: `docs/pictures/day23/`. The new ones begin with `run-`, and there is `home-run`.

- **A run goes through all nine stages** and ends with a visual that can be watched, in about half a minute with the stand-ins.
- **Killed in the middle of every step,** as soon as it begins and right before it's written down: each time, a new server goes on with exactly that step. Whoever was done isn't asked again, and nothing is missing or there twice.
- **Killed as a whole container,** with Render's limits and over the web: the run goes on after about half a minute, as soon as the old server's 30 seconds are over. A server that is told to stop, as Render does, hands over at once.
- **What came up in testing, and is fixed:** the lines of two Builders who finished together were counted wrong. A server that had to stop right at the end left LangGraph's notes behind, and the next start now clears them. On a laptop, the button Cancel couldn't be pressed. The dust didn't know how much room the huge number takes.
- **Not checked yet:** the live app with a server that really fell asleep. That needs the accounts of Day 21.
