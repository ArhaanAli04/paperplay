---
description: Run a test with real AI models on GitHub. Checks how many free requests are left, starts the workflow, waits, and writes down the results.
argument-hint: "<name of the run>"
---

# /live-test: a test with real models

Only for days with a **Live requests** line in `TIMELINE.md`. The keys are on GitHub, so the test runs there. A session never sees a key.

**Never on a night:** Haiku. It costs money, so it waits for the owner's message "run the Haiku tests". Free models are fine at any time.

## 1. Before

1. The code of the test is pushed, and its checks are green. A live test isn't the place to find a typing mistake.
2. Decide what to run and how many requests it needs at most. The day's limit is 45, and it starts again at midnight UTC. The model function asks OpenRouter how many were used today and stops by itself, so a test can't go past it.
3. Say in the brief what the test should show.

**Before a run that costs money,** also check that the last paid run's save job is green and that its results are on the branch. The limit counts what's in the saved requests, so a result that wasn't saved isn't counted.

## 2. Start

**A few requests through the agents' own function** run with `live.yml`. Change `.github/ask/live.json` on the day's branch and push it alone, after the checks of the commit before are green:

```json
{
  "run": "day19-1",
  "what": "checker",
  "requests": 5
}
```

`requests` is the most that it may send. `run` only makes the file different, so that it starts again. It only gets the key for free models.

| `what` | Does |
| --- | --- |
| `small` | Three small requests with `scripts/live.py`. What came back is in the log of the job `ask`, and nothing is committed |
| `checker` | Runs each Checker with its saved answers, asks the model what is still missing, and commits the answers to `tests/saved-answers/checker/`. Do it again until nothing is missing. To see what's next without asking, run `uv run python ../scripts/live_checker.py questions ../out/questions.json` in `agents/` |
| `artist` | Asks for a drawing plan of each trial concept, up to three times with what was wrong, and commits the answers to `tests/saved-answers/artist/`. Ten requests are enough in most cases. If they run out, the next start goes on from there. With 0, it's a rehearsal |
| `reviewer` | Shows pictures of the drawings in `agents/tests/unclear.py` to models that can see, and commits what they saw to `tests/saved-answers/reviewer/`. Besides `requests`, it needs `"models": {"<id>": <most pictures at once>}`, `"drawings": "all"` or a list of names, and `"compare": true` if the second request should judge it. With 0, it only lists the free models that can see |

A changed instruction makes all its saved answers out of date, and asking for them again costs requests. So change several things at once.

**Whole runs, with the Builders and the Checker together,** run with `live-run.yml`. Change `.github/ask/run.json` and push it alone:

```json
{
  "run": "day25-free-1",
  "concepts": ["route", "cache"],
  "requests": 30,
  "model": "free"
}
```

`requests` is the most for all concepts of this run together, also when it goes on later. With 0, everything happens but the questions, which is a good rehearsal. Do one before the first real request of a day. It takes up to eight turns: one job plays the run with the answers that are there until somebody has a new question, and the next one asks. The job `save` commits `tests/saved-answers/runs/<run>/`, whose `summary.md` says how it went. If it stopped early, start the same name again. To see the next questions without asking, run `uv run python ../scripts/live_run.py questions <run> ../out/questions.json route cache` in `agents/`, with a Postgres in `DATABASE_FOR_TESTS`.

`"checker"` among the concepts tests the Checker with the right programs of the trial, one answer further than its saved ones.

**With `"model": "haiku"` it costs money.** That only works for a run whose name stands in `PAID` in `agents/tests/live.py` with its limit in dollars. Add a name there only after the owner said yes to that run and that amount. Before each request, the most that it could cost is added to what was spent, and if that goes over the limit, it isn’t sent.

A concept can be used here if its folder in `tests/known-concepts/` has a `task.json`, and its papers are in `trial/papers.json`.

**A whole trial with the known concepts** uses `trial/`. Change `.github/ask/trial.json` on the day's branch and push it with the rest of the commit:

```json
{
  "run": "day04-free-1",
  "mode": "trial",
  "provider": "openrouter",
  "model": "z-ai/glm-5.3:free",
  "concepts": ["route", "next-word", "birds"],
  "dailyLimit": 45,
  "paidUpToUsd": 0
}
```

| Setting | Means |
| --- | --- |
| `run` | A new name starts from the beginning. The same name carries on where that run stopped, with the same model |
| `mode` | `papers` only fetches the papers and sends nothing to a model. `hello` sends one small request. `trial` does everything |
| `provider`, `model` | `openrouter` with a model that ends in `:free`, or `anthropic` with `claude-haiku-5-5` |
| `paidUpToUsd` | The most that **all Haiku requests together** may cost, over every step and every saved run. 0 for free models. For Haiku, only what the owner said yes to, which is also written into `trial/model.ts` as `ALLOWED_USD` |

Without a change in that file, start it by hand: `gh api -X POST "repos/$R/actions/workflows/trial.yml/dispatches" -f ref=<branch>`.

## 3. Wait

Look every minute or two with the first command under "The workflows on GitHub" in `CLAUDE.md`, and do other work meanwhile. A trial with all three concepts takes 15 to 30 requests, and a slow model needs minutes for each.

If a job fails, read its log. **Don't start it again before the cause is known**, because each start can use up requests.

## 4. After

1. `git pull`. The save job has committed `trial/runs/<run>/`:
   - `summary.md`: right or wrong for each method, how many tries, and what was wrong
   - `requests/`: every question and answer, with tokens, cost and time. Paper text is left out
   - one folder for each concept, with every version of the code and the step records of the correct ones
2. Read the answers yourself, not only the summary. A wrong result can also be a mistake in our check or in our question, as on Day 4. Then correct it, judge the same answers again, ask once more from the start, and show both results.
3. Write in the day's brief, under "Outcome": what ran, the results, the number of requests used, and the cost.
4. That commit has no finished checks. Push the next commit, or start `tests.yml` by hand.

## If it stops early

Two things stop a run: the day's limit, and a model that can't be reached. Neither counts as a wrong answer, and `summary.md` then says "Stopped before the end" with the reason.

**The model is busy (429, "rate-limited upstream").** Free models are shared by everybody, so this is normal. On Days 3 and 4, OpenRouter didn't count the requests that were turned away. Start the same run again after half an hour. If it's still busy after three tries, use the next free model, under a new run name.

**The day's limit is reached.** Mark the day Waiting for requests, and write in `docs/progress.md` which run has to go on. After midnight UTC, start the same run again. It skips everything that's already done.

If OpenRouter refuses a request because of an account setting, such as its privacy page, write down which setting it names. Only the owner can change that.
