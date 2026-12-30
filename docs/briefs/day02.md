# Day 2: Tests that run on every change

Date: 2026-12-30 · Phase 1: Setup · Branch: `feature/day02-tests`

## Scope

1. One TypeScript workspace for `app/`, `player/`, `sandbox/` and `worker/`, with strict types and a linter.
2. `app/`: a React and Vite app with one page that shows the name PaperPlay, in light and dark.
3. `agents/`: a FastAPI app with one call, `GET /health`.
4. Test tools: Vitest, pytest, and Playwright at two sizes. Phone is 390 pixels wide with touch, in WebKit. Laptop is 1366 by 768 with mouse and keyboard, in Chromium.
5. `tests.yml` with the jobs app, agents and screens. It runs on every pull request, on pushes to `develop`, `main` and `feature/` branches, and by hand.
6. `lock.yml`: when a package list changes on a `feature/` branch, it makes the lock files and commits them.
7. A way for a session to see pictures and reports: a workflow commits them to the day's branch, in a job that holds no keys.
8. Try out what a session may do on GitHub, and write it in `CLAUDE.md` with the exact commands.
9. Every GitHub Action pinned to an exact commit.
10. Branch protection for `main` and `develop`.

Also today, because it changes how every day runs: the documents say that the owner starts each build with a message. They used to say that builds start by themselves.

## Current behavior

There is no code yet. `app/`, `player/`, `sandbox/`, `worker/`, `agents/` and `tests/` hold only a `README.md`. `develop` has no checks, so "green on `develop`" can't be asked for before today.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Tests on every change | A night merges code that breaks an earlier day, and nobody notices until the owner opens the app |
| Two browser engines | A layout that works in Chrome breaks on an iPhone, which always uses WebKit |
| Lock files | The same commit installs other package versions a week later, and a test fails for no visible reason |
| Pictures in the branch | A session builds a screen and never sees it |
| Pinned Actions | Someone moves a tag of a popular Action to bad code, and it runs here with our access. This has happened to real projects |
| Branch protection | A rule in a document can be missed. GitHub doesn't miss it |

## The concept

**Continuous integration.** Every change is tested by a machine that starts from nothing, not by the computer it was written on. That catches the usual "works on my computer" mistakes: a package that was never listed, a file that was never committed, another version of Node.

**Required checks as a gate.** A test only protects something if it can stop a merge. So the checks are required on GitHub itself. For an AI that merges its own work this matters more than for a team, because no second person looks.

**The test pyramid.** Many small, quick tests for single functions (Vitest, pytest), few slow ones that open a browser (Playwright). The slow ones find what the quick ones can't, such as text that runs off the screen.

**Least access.** Each job says what it may do. The test jobs can only read. Only the two jobs that commit something can write, and none of them has a key. A bot's commit doesn't start new workflows, which is how GitHub prevents endless loops. So after such a commit the tests have to be started by hand.

**Usual mistakes:** tests that depend on the internet, checks that are skipped when only documents change and then block the merge forever, and caches that hide a missing package.

## Decisions

### TypeScript version and linter

- **A, TypeScript 6 with ESLint:** the best-known pair, with rules for nearly everything. `typescript-eslint` doesn't accept TypeScript 7 yet, so the project would start on the old line and move later.
- **B, TypeScript 7 with Oxlint:** the current compiler, and a much faster linter that has the rules we need: no `any`, no forgotten promises, React hooks, accessibility. It has fewer rules for special cases.
- **Recommendation:** B, because moving a finished app to a new compiler later costs more than a few missing rules.
- **Taken:** B, by the main agent. If a rule that we need is missing, ESLint can be added beside it.

### One set of settings, or one for each folder

- **A, settings for each folder:** each folder can differ, such as no browser features in `worker/`. A new folder is easy to forget, and nobody notices that it isn't checked.
- **B, one set at the top for all folders:** a new file anywhere is checked from its first day. Folders can't differ until one gets its own settings.
- **Recommendation:** B now. A folder that needs its own settings gets them on its own day.
- **Taken:** B, by the main agent.

### Where pictures go

- **A, kept as downloads on GitHub (artifacts):** nothing is added to the repository, but a cloud session may not be able to fetch them.
- **B, committed to the day's branch when a session asks for it:** always readable, and later days can compare. It adds some files.
- **Recommendation:** B for pictures, and A as well for the full report when a test fails.
- **Taken:** B and A, by the main agent. The commit happens only when asked for, because a bot's commit on every push would leave the newest commit without checks.

### Who does what

- **A, main and two subagents,** as the timeline proposes. It's quicker when the parts are big.
- **B, main alone:** the app is one page and the server one call, so writing the instructions for a subagent takes longer than the work.
- **Recommendation:** B.
- **Taken:** B, by the main agent.

## Plan

**Files**

- Top level: `package.json`, `package-lock.json`, `tsconfig.json`, `.oxlintrc.json`, `vitest.config.ts`, `playwright.config.ts`, `ruff.toml`
- `app/`: `package.json`, `index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/App.css`, `src/App.test.tsx`
- `player/`, `sandbox/`, `worker/`: a `package.json` each
- `agents/`: `pyproject.toml`, `uv.lock`, `paperplay_agents/main.py`, `tests/test_health.py`
- `tests/screens/home.spec.ts`
- `.github/workflows/`: `tests.yml`, `lock.yml`, `pictures.yml`
- `scripts/check_workflows.py`: every Action pinned, no job without its own access rules
- `scripts/save-to-branch.sh`: commits what a workflow made to the day's branch

**New packages**

| Package | Why |
| --- | --- |
| react, react-dom, vite, typescript, fastapi, vitest, @playwright/test, pytest | Named in the plan or the timeline |
| @vitejs/plugin-react, @types/react, @types/react-dom, @types/node | React and Node support for Vite and TypeScript, from their own makers |
| oxlint, oxlint-tsgolint | The linter, and the part of it that knows types |
| uvicorn | Runs FastAPI |
| httpx2 | FastAPI's own test client needs it |
| ruff, mypy, pyyaml | Lint and types for Python, and reading the workflow files |

**Checkpoints:** 1. workspace, app and server. 2. workflows and screen tests. 3. what a session may do, protection and the records.

**Who does what:** main alone.

## UI integration

| Change | Screen | States |
| --- | --- | --- |
| The page with the name | Home, both layouts, light and dark | It loads nothing, so it has no loading, empty or error state yet |
| `GET /health` | Backend only. Render uses it to see whether the server is alive | |

## Verification

- Every job is green on the day's pull request.
- A pull request with a test that fails on purpose can't be merged. After the test is fixed, it can.
- `lock.yml` makes both lock files from the package lists alone.
- A session starts a workflow, reads the log of a failed check, and merges, or `CLAUDE.md` says how to do it another way.
- Pictures of the page in both sizes, in light and dark, are looked at.

## Risks and open questions

- This computer can't download browsers, so the screen tests run only on GitHub.
- Branch protection may need the owner.

## Outcome

Everything in the scope is built. A session may not change branch protection, so the owner imported the rules from `.github/branch-protection.json`.

**Checks**

| Step | Result | Note |
| --- | --- | --- |
| TypeScript: lint, types, unit test, build | pass | Here and on GitHub |
| Python: lint, form, types, test | pass | Here and on GitHub |
| Screen tests | pass, on GitHub | 4 in WebKit as a phone, 4 in Chromium as a laptop |
| Workflow rules | pass | 3 workflows, every Action pinned |
| Safety scan | pass | |
| Planted mistakes | all caught | The linter found all 5 in a bad component: a hook inside an if, `any`, a forgotten promise, a picture without a description, `console.log`. The workflow check found all 7 in a bad workflow |

**What each job took on GitHub:** app about 18 seconds, agents about 15, screens about 85 the first time and 57 with the browsers saved.

**What was seen working on GitHub**

- `lock.yml` made both lock files from the package lists alone, and committed them.
- `pictures.yml` committed four pictures. They're in `docs/pictures/day02/`: the name in the middle, readable in light and dark, at both sizes.
- The first push had no lock files, so its tests were red. The log of the failed job could be read, and the next push was green.
- A workflow could be started by hand on the day's branch.
- The day's pull request was merged by the session itself. Deleting its branch on GitHub was refused.
- Downloading a workflow's file was refused, so pictures and reports have to come through the branch.

**What a person sees**

| Change | Screen | What they see |
| --- | --- | --- |
| The first page | Home, phone and laptop, light and dark | The name PaperPlay in the middle |
| `GET /health` | none, backend only | |

**Numbers:** 57 npm packages installed on this computer, 1 unit test, 1 Python test, 8 screen tests. The app is 68 KB when sent, nearly all of it React.

**Changed from the plan above:** nothing. The subagents weren't needed, as decided.

**Verify: the gate holds**

- The live rules are the same as the file, for `develop` and for `main`, and nobody can bypass them.
- A pull request with a test that failed on purpose had the job app red, and GitHub said `blocked`.
- After the test was fixed in the same pull request, GitHub said `clean`. It was then closed without merging.

**Found while closing the day:** the browser download on GitHub hung once, for over five minutes instead of the usual 34 to 53 seconds. `scripts/install-browsers.sh` now stops a try after 150 seconds and starts again, up to three times.

**A lesson for later days.** GitHub mails the owner for every failed run. The first push had no lock files yet, so its runs were sure to fail, and three mails went out. From now on the lock files are made before the push wherever that's possible, and no push goes out that is sure to be red.
