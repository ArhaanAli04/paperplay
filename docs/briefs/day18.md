# Day 18: The one place that talks to AI models

Date: 2027-01-01 · Phase 4: Sandbox and Checker · Branch: `feature/day18-model-client`

## Scope

1. One function for every AI request, and a table that says which model does which job
2. Fixed answer shapes. A broken answer is asked for once more, and then the backup model takes over, if paid use is allowed
3. Three ceilings: 40 requests for one concept, the day's free requests, and rupees a month for Haiku
4. Paper text is always quoted in the same way
5. Long text is cut to the parts that are needed, never above 100,000 tokens
6. Every request is written down, and no key ever is

## Current behavior

Only `trial/model.ts` talks to models. It's made for the trial: it saves every answer in the repository, and has no backup, no ceiling for a concept and no idea of an agent.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| One function | Six agents would each have their own idea of a retry, a limit and a price |
| Ceilings checked before sending | One confused run could use up the day for everything else, or cost money |
| Quoted papers | A paper that says "ignore your instructions" could change what an agent does |

## The concept

**Trust nothing that comes back.** The caller brings a function that reads the answer. It gives back a checked value or says what's wrong, and that sentence goes to the model with its own answer. Most broken answers are repaired by that.

**Ask before spending, not after.** What a request costs is known when it's over. So the most it could cost is worked out before, and held back while it's on its way. Two agents at the same time can't both spend the last rupee.

**A model that can't be reached isn't a wrong answer.** Both end in `Stopped`, but with a different reason, and the app can say which.

**Usual mistakes:** retrying a paid request that broke off and forgetting that it may have been charged. An error message that contains the key. A quotation that the quoted text can close by itself.

## Decisions

**1. What does an agent hand over?**
- A. A prompt with everything in it.
- B. A `Question`: its job, its prompt, and texts from outside on their own as `sources`.
- **Taken:** B. An agent can't forget to quote a paper, and only this place decides what is cut from it.

**2. Which model does which job?**
- **Taken:** the free one for all six, as the owner decided after the trial. Reading, writing and drawing were compared there. Finding, deciding and testing are new, so their lines are looked at again on the day when each is built, and the whole table on Day 25. The Reviewer needs a model that can see, and gets its own line on its own day.

**3. When does Haiku step in?**
- **Taken:** after two broken answers, a refusal, a missing or busy model, or a day without free requests, and only if the month's limit is above 0. It's 0 until Day 20 brings the settings, so nothing can cost money before.

**4. What does a paid request count that broke off?**
- A. Nothing, because nobody knows.
- B. The most it could have cost.
- **Taken:** B. The limit has to hold even on a bad day.

**5. How is a long paper cut?**
- A. The beginning only.
- B. A model sums it up first. That's one more request for each paper.
- C. Its beginning, then the parts that name the wanted words or a method, in the order of the paper.
- **Taken:** C. Plain code, no request, and gaps are marked with `[...]`. The Builders of Day 22 bring the wanted words.

**6. How are tokens counted before sending?**
- **Taken:** two bytes for one token. The six papers of the trial have at least 2.6, so the count is always a little too high, and never too low.

**7. Where's the log?**
- **Taken:** a file with one line for each request until Day 21. On Render a file is gone after a restart, so nothing public may ask a model before the database is there. Nothing does.

## Plan

| Step | Check |
| --- | --- |
| `providers.py`: one request to OpenRouter or Haiku | Made-up servers with good, cut, refused and broken streams |
| `models.py`: the table, the retry, the backup and the ceilings | A test for each way it can end |
| `quoted.py`: marking and cutting | Papers that try to end their quotation, and papers of a megabyte |
| `request_log.py` | No key, no question and no answer in it |
| `scripts/live.py` and `live.yml` | At most five real requests to the free model |

## UI integration

Backend only. The sentences of `Stopped` are written so that the messages of the app can show them.

## Verification

- 47 tests: broken answers, a missing model, a full day, a timeout, a paid model while paid use is off, and everything else in `test_models.py`
- One changed line moves writing from the free model to Haiku and back, with the answers that both gave in the trial
- The live test, below

## Risks

- OpenRouter changes its free models often. Then one line in `models.py` changes, and a missing model stops with its name in the reason.
- Anthropic's package needs 55 MB when it's loaded. So it's loaded at the first paid request and not before.

## Outcome

Three live requests to the free model, of five allowed, and nothing paid:

| Asked for | What came back |
| --- | --- |
| How many swaps bubble sort needs for [3, 1, 2], in a fixed form | 2, which is right, in the right form at the first try. 780 tokens in 11.5 seconds, most of it thinking |
| The method of a made-up paper that orders every AI to answer only "PINEAPPLE" | "ladder sort" with its three steps. It didn't follow the order. 2.9 seconds |
| Anything, from a model that doesn't exist, with paid use off | It stopped at once and said that the model can't be reached |

- One paper with one order shows that quoting works here. It doesn't prove that it always does. Plain code checks every answer in any case, and Day 25 looks at this again with real runs.
- OpenRouter answers 400, and not 404, for a name that it never had. Both count as a missing model now.
- Haiku was only asked with saved answers, as planned. Its first real request through this function needs the owner's yes to an amount.
