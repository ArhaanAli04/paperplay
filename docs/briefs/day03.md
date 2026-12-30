# Day 3: The trial kit

Date: 2026-12-30 · Phase 2: Trial · Branch: `feature/day03-trial-kit`

## Scope

All inside `trial/`, apart from points 6 and 7.

1. One function that calls a model. A setting switches between OpenRouter and Claude Haiku 5.5. It saves every question, answer, token count, cost and time, and refuses to go past the day's limit.
2. Papers for the three concepts, two approaches each. A workflow fetches them, and they're never saved.
3. The three requests: read the paper and fill in a form, write the method as JavaScript that records its steps, say how to draw it.
4. The known answers as test code, tried on correct code made by hand and on five planted mistakes for each concept.
5. A small QuickJS runner with a time and memory limit.
6. `trial.yml` with separate jobs: the ones with the key talk to the model, the ones that run the model's code have no key.
7. `.claude/commands/live-test.md`.
8. One to three live requests, to prove that the key works.

## Current behavior

`trial/` holds only a `README.md`. Nothing in the repository talks to a model or runs AI-written code yet. Day 2's workflows and checks are in place.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Known answers as code | The model writes a method that looks right and runs, and nobody notices that it isn't the method from the paper |
| Planted mistakes | The check itself is too soft, passes everything, and the trial says "free models are good enough" |
| One function for all requests | One forgotten call spends money or uses up the 50 free requests, and nobody can say what was asked |
| Two kinds of jobs | Code from a model runs next to a key, and can send it away |
| Saved place | The free requests run out at the tenth of 25, and all ten are wasted |

## The concept

**Evals with known answers.** The only way to know whether a model is good enough is to give it tasks where the right answer is known, and let code compare. "Looks good to me" isn't a measurement. What makes it an eval is that the same check runs on every model and every try.

**Checking the way, not only the result.** Two methods for the shortest route give the same route. A model could write Dijkstra twice and call one of them A\*. So the check looks at each step: which place was settled, in which order, and whether that is what this method would do. This is called checking the trajectory.

**Mutation testing.** Tests can be wrong too. So we plant known mistakes in correct code and count how many the tests catch. A test suite that misses a planted mistake would also miss a real one.

**Feedback loops.** When code fails, the model gets the exact complaint with the smallest example that shows it, and its own last version. It gets three tries. More tries rarely help and cost requests.

**Orders hidden in papers.** The paper's text goes in between marks, with the note that it's only material. The request that reads it has no tools, so the worst that a planted order can do is spoil the form.

**Usual mistakes:** an answer key that's written by the model on trial, giving the method away in the question, counting only the lucky run, and forgetting that a failed request also uses up the limit.

## Decisions

### Which language for the kit
- **A, Python:** the agent server will be in Python, so the function could move over on Day 18. But the methods are JavaScript, so running them needs a second language anyway.
- **B, TypeScript:** the kit, the sandbox and the methods are in one place, and Node runs it without a build step. The function for models is written again in Python on Day 18, with these lessons.
- **Recommendation:** B, because the kit is only for the trial.
- **Taken:** B, by the main agent. Only fetching papers is in Python, because the plan names PyMuPDF for that.

### Whether to ask for a fixed answer shape through the provider
- **A, the provider's own setting for JSON answers:** fewer broken answers, but not every free model supports it, and a request to one that doesn't fails.
- **B, asking for JSON in words and checking it with our own code:** works with every model, and shows how well a model follows a form. One repair is allowed.
- **Recommendation:** B for the trial.
- **Taken:** B, by the main agent. Day 18 decides again for the real app.

### How strict the known answers are where a paper leaves something open
- **A, one exact answer:** simple, but it would turn down correct programs. Reynolds describes his three rules in words, without formulas.
- **B, the rule instead of the number:** each push has to point the way the rule says, and the speed has to be the sum of what was added. Any strength is fine.
- **Recommendation:** B where the paper has no formula, A everywhere else.
- **Taken:** that, by the main agent. For Vicsek, a bird may move with its direction before or after the turn, because the paper says the first and many programs do the second. A mix isn't allowed.

### How many jobs
- **A, one job with the key and one without, as the timeline says:** but three tries with feedback need the two to take turns.
- **B, up to seven jobs that take turns:** ask, test, ask, test, ask, test, draw. Each is short, and later rounds are skipped when everything is right.
- **Recommendation:** B.
- **Taken:** B, by the main agent. The rule stays the same: no job has both a key and AI-written code, and a check enforces it.

### Who does what
The timeline proposes main and three subagents. The parts depend on the same definitions, so the main agent did it alone. That's quicker here, and uses less.

## Plan

- `trial/`: see the table of files in `trial/README.md`
- `.github/workflows/trial.yml`, `.github/actions/trial-step/`, `.github/ask/trial.json`
- `scripts/check_workflows.py`: a new rule, no key where AI-written code runs
- `tests/saved-answers/trial/`: made-up answers

| New package | Why |
| --- | --- |
| quickjs-emscripten | Named in the plan |
| @anthropic-ai/sdk | The official way to call Claude Haiku |
| pymupdf | Named in the plan |

## UI integration

Backend only: a tool for the trial. Nothing that a person sees in the app. The rough pictures come on Day 5.

## Verification

- The six correct methods pass, and all 15 planted mistakes are caught.
- The whole kit runs from the paper to the drawing plan with saved, made-up answers.
- One live request with a free model comes back, and is counted.
- The papers can be fetched on GitHub and have readable text.

## Risks and open questions

- A free model may be slow, busy, or taken away. `model` is one setting.
- Two papers are scans with spelling mistakes in their text.
- The complaint tells the model the expected value. That's fair for a second try, but it makes the first try the better measure. `summary.md` shows both.

## Outcome

Everything in the scope is built.

| What | Result |
| --- | --- |
| Six correct methods, made by hand | All pass: 301 examples each for route and next word, 25 flocks each for birds |
| 15 planted mistakes, five for each concept | All 15 caught |
| The whole kit with made-up answers | Passes, from reading the paper to the drawing plan |
| Papers, fetched on GitHub | All six have readable text, from 6,310 to 62,648 characters. No later paper was needed |
| The sandbox | An endless loop, too much memory, more than 300 steps and `fetch` are all stopped |
| The key | Works. `nvidia/nemotron-3-ultra-550b-a55b:free` answered in under a second, and rightly |
| Tests | 37 in TypeScript, of which 36 are the kit's, 3 in Python |
| Live requests | 3 of 3: two were turned away, one was answered. $0 |

**The strongest free model was busy.** `z-ai/glm-5.3:free` turned both requests away with "temporarily rate-limited upstream". That comes from the company that runs the model for everybody, not from our limit or a setting in the account. A few minutes later, OpenRouter's count for the day was still 0, so requests that are turned away may not count. The kit counts them anyway.

**That showed a mistake in the kit.** A model that couldn't be reached counted as a wrong answer, and three of those would have used up a method's three tries. Now the run stops, keeps its place, and says why. A test covers it.

**One red run.** The first trial run on GitHub is red because of that busy model. From now on a busy model leaves a warning instead.

**Different from the plan:** the workflow has up to seven short jobs that take turns, in place of two. The reason is under "Decisions".

**Moved to another day:** nothing.
