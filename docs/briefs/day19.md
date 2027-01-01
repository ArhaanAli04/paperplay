# Day 19: The Checker agent

Date: 2027-01-01 · Phase 4: Sandbox and Checker · Branch: `feature/day19-checker`

## Scope

1. An agent that reads the paper and writes its own tests in the form of Day 17
2. It sees the Builder's code, and never what the Builder thought about it
3. The tests are written once. They're rewritten only if one turns out to contradict the paper, and the reason is kept
4. The verdict: the code passed, or a list of mistakes

## Current behavior

The tests of Day 17 are written by hand for four known concepts. For any other concept there are none, so nobody could say if its code is right.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Tests from the paper alone | If the Builder misreads the paper, and the Checker reads the Builder, both are wrong together |
| A dispute that needs a quote | A model that wants to please takes back every test that somebody complains about |
| Mistakes first, tests second | Tests that run well and notice nothing |

## The concept

**Who checks the checker?** The tests are written by an AI as well, so they can be wrong. Plain code finds the simple cases: a maker that never ends, a slow way that contradicts a worked example, a rule that isn't there. For the rest there's a second look. When a test complains, the agent gets the test, the code and the example, and says who's wrong.

**No quote, no excuse.** Taking a test back is the easy way out. So it only counts with a sentence that stands word for word in the paper or in the task, and plain code looks that up. A test that stopped with an error is the exception, because no text speaks against a typing mistake.

**Usual mistakes:** letting the Checker see the Builder's explanation. Writing the tests after a look at the code. Rewriting all tests because of one.

## Decisions

**1. When is a complaint looked at again?**
- A. Only if the Builder's next version fails the same test. That saves requests, but a wrong test costs one of three tries.
- B. At the first time, and each test only once.
- **Taken:** B. A correct method never goes back because of a wrong test.

**2. How does an answer look?**
- A. One JSON object with the code inside. Long code in JSON breaks easily.
- B. Two blocks: the JSON, then the code.
- **Taken:** B.

**3. How do the tests get sharper?**
- **Taken:** before it writes a test, the agent lists small mistakes that could happen in this method, and names the test that catches each. Plain code checks that these tests exist. Before that, its tests for A* accepted Dijkstra under another name. Afterwards they noticed it.

**4. What does plain code repair by itself?**
- **Taken:** what has only one meaning. JSON without marks around it, a setting that was left out, a slow way without a size, and a variable called `near` that hides the helper of that name. Everything else goes back to the model with the exact place.

**5. How is it tested for free?**
- **Taken:** the real answers are saved in `tests/saved-answers/checker/`, and every test run plays them again. `scripts/live_checker.py` asks for the next missing one. Code that the model wrote only runs in a job without a key.

**6. Where do the long instructions live?**
- **Taken:** in files of their own, in `agents/paperplay_agents/prompts/`, so that a change to them is easy to read.

## UI integration

Backend only. The Working screen shows the Checker from Day 23 on.

## Outcome

The Checker's own tests accept the correct code of all six methods.

| Method | Tests written | What happened |
| --- | --- | --- |
| Dijkstra | once | |
| A* | once | |
| Top-k | twice | A worked example said which word is picked, although that hangs on a random number. Plain code saw that it contradicts the slow way |
| Nucleus | once | |
| Three rules | twice | A test measured distances across an edge wrongly. The agent noticed it in the dispute and quoted the sentence that it broke |
| Copy the neighbours | once | |

- 36 free requests in all, nothing paid. The first 19 taught us how this model really answers, and led to decisions 3 and 4.
- The Vicsek test insists that a bird flies in its new direction. The paper's formula can also be read as the old one. Code that does that would go to a dispute.
- **Still open:** the tests for the three rules are too weak. They accept birds that fly away from the middle of their flock. The other five sets catch every one of the 13 mistakes that were planted in their methods in the trial. Day 20 has to solve this.
