# Day 1: The repository and its memory

Date: 2026-12-30 · Phase 1: Setup · Branch: `develop` (the only day without its own branch)

## Scope

1. `PLAN.md` and `TIMELINE.md` at the top level, in their public form.
2. `CLAUDE.md`, the first file that every session reads.
3. Six command files in `.claude/commands/`, and `scripts/safety-scan.sh`.
4. `docs/progress.md` with a row for each of the 46 days, `docs/decisions.md`, `docs/later.md` and `docs/briefs/`.
5. The folders from part 5 of the plan, each with a short `README.md`, plus `trial/`.
6. `reference/` with the shortest-route sample and the hand-made test script.
7. `README.md`, `.gitignore`, `.env.example`, `.nvmrc` and `.python-version`.
8. A small check that all 46 days are in the timeline and in the progress table.
9. `develop` pushed first, so that it's the default branch, then `main` made from it.

Changed from the timeline as it was first written: the step for post material is gone, because the owner doesn't need it.

## Current behavior

None. The repository was empty, with no branch and no commit.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Plan and timeline in the repository | A session with no memory of earlier work builds from guesses, or stops to ask |
| `CLAUDE.md` | Each session spends its first part finding out where things are, and breaks a rule that it never saw |
| Commands | Two nights commit, test and merge in two different ways |
| Safety scan | One key in one commit is public within seconds, and deleting it later doesn't take it back |
| Progress table | A night that starts after a sudden stop builds the same thing twice, or skips a half-done day |
| `develop` as the default branch | GitHub shows no button and accepts no call for a manual workflow, so the trial on Day 3 can't be started |

## The concept

**Memory outside the model.** An AI session forgets everything when it ends, and it can only hold a limited amount of text while it works. So long projects keep their memory in files. The usual split is:

- **Stable knowledge:** what we're building and why. It changes rarely (`PLAN.md`, `TIMELINE.md`).
- **State:** where we are now. It changes many times a day (`docs/progress.md`).
- **History:** what was tried and decided, and why. It only grows (`docs/briefs/`, `docs/decisions.md`).
- **Instructions:** how to work. They change when something goes wrong (`CLAUDE.md`, `.claude/commands/`).

Real systems do the same. A server that can crash keeps its state in a database and not in memory, and any copy of it can carry on. Here the sessions are the servers, and the repository is the database.

**Loading only what's needed.** `CLAUDE.md` is read every time, so it has to be short and point to the rest. A command is read only when it's used. This is called context engineering: giving a model the right text at the right moment, not all of it.

**Checks in code, not in words.** "Never commit a key" is an instruction, and a model can miss it. `safety-scan.sh` stops the commit, whatever the model thinks. Rules that matter most get both.

**Usual mistakes**

- One huge instructions file that nobody can follow, or that contradicts another file. Here each fact has one home, and `CLAUDE.md` says which file wins.
- State that's only written at the end. A session that stops halfway then leaves nothing behind.
- Instructions that say what to do but not why, so that the model can't judge a case that they don't cover.

## Decisions

### Node and Python versions

- **A, the newest long-term versions of both:** Node 26 and Python 3.14. It's the longest support, but the computer that nights run on has Python 3.13, so checks there could differ from GitHub.
- **B, Node 26 and Python 3.13:** the same Python in both places. It's one version behind, with years of support left.
- **Recommendation:** B, because an error that shows up in only one place costs the most time.
- **Taken:** B, by the main agent. A package that needs 3.14 would change it.

That computer has Node 22, so the difference does exist for TypeScript. GitHub Actions has the last word there.

### What goes into `reference/`

- **A, everything that was made by hand before the build:** complete, but it includes a sample whose style was turned down, and a later session could copy that style.
- **B, only the accepted sample and the script with the other concepts:** smaller, and everything in it can be followed.
- **Recommendation:** B.
- **Taken:** B, by the main agent.

### A licence

- **A, add an open licence now:** others could reuse the code from the first day. It can't be taken back for code that's already out.
- **B, none for now:** people can read the code but not reuse it. One can be added any day.
- **Recommendation:** B, because it can still be changed, and the choice belongs to the owner.
- **Taken:** B, by the main agent. The PDF reader's licence, in part 5 of the plan, matters for this choice too.

## Plan

- New files only, all by the main agent, in one checkpoint.
- No packages.
- This is more than 10 files, but nearly all of them are copies or a few lines long.

## UI integration

Backend only: documents and scripts. Nothing that a person sees in the app.

## Verification

- `scripts/check_days.py` passes, and fails when a row is taken out or a status is misspelled.
- `scripts/safety-scan.sh` passes on the whole first commit, and stops when a made-up key is put into a file.
- The sample's own checks still pass after copying.
- Clone into an empty folder. With only that, follow `run-day.md` for Day 2 up to the brief, and write down what Day 2 has to do. Then read the other five commands, and look for every file and step that they name.
- GitHub says that `develop` is the default branch, and that `main` points to the same commit.

## Risks and open questions

- The safety scan reads its private words from the project notes. A session that can't open them runs only the general checks, and the scan says so.
- Until Day 2 switches on branch protection, only the rules in `ship.md` keep `develop` and `main` safe.
- Whether a night's own session can push here hasn't been proved yet. Only a session that the owner started has done it.

## Outcome

Everything in the scope is built. Nothing moved to another day.

**Checks**

| Step | Result | Note |
| --- | --- | --- |
| What changed | pass | New files only, 34 in the first commit |
| Python | pass | `ruff` and strict types on `scripts/check_days.py` |
| TypeScript | not needed | None yet |
| Day check | pass | All 46 days in both files. It fails when a row is missing or a status is misspelled |
| Safety scan | pass | Clean on the whole first commit. It stopped a made-up OpenRouter key and named the file and line |
| The sample's checks | pass | 5,000 random maps, no mistakes, with the copied files |
| Review of the lines | pass | No key, private word or real email address |

**Verify: a fresh clone, read cold**

`develop` is the default branch, and a clone into an empty folder opens on it. Following `run-day.md` for Day 2 from that clone gives this list:

1. Branch `feature/day02-tests` from `develop`.
2. One TypeScript workspace for `app/`, `player/`, `sandbox/` and `worker/`, with strict types and a linter.
3. `app/`: one page with the name PaperPlay, in light and dark. `agents/`: FastAPI with `GET /health`.
4. Vitest, pytest, and Playwright at 390 pixels with touch and at 1366 by 768 with mouse and keyboard.
5. `tests.yml` with the jobs app, agents and screens, and `lock.yml` for the lock files. Every Action pinned to an exact commit.
6. Try out what a session may do on GitHub: start a workflow, read a failed log, merge. Write it in `CLAUDE.md` with the exact commands.
7. Branch protection, or the exact clicks for the owner if a session can't set it.
8. Verify with a pull request that fails on purpose.
9. Split: main does the workspace and the workflows, A the app and its screen tests, B the agent server and its tests.

Every file and heading that the six commands name is there, apart from two that later days add: `tests.yml` on Day 2 and `live-test.md` on Day 3.

**Gaps found by reading cold, and fixed today**

- `run-night.md` began with a fetch and didn't say what to do on a computer without a copy of the repository. Now it does, and it stops cleanly when access is refused.
- `run-day.md` asks for green checks on `develop`, and there are none before Day 2. The note for Day 2 in `docs/progress.md` says so.
- `ruff check .` would also look at `reference/`, which isn't kept clean. The same note tells Day 2 to leave that folder out of every lint.

**What a person sees**

| Change | Screen | What they see |
| --- | --- | --- |
| The repository's front page on GitHub | none in the app | What PaperPlay is, how it will work, and that it's still being made |

**Numbers:** 46 days in both files, 6 commands, 0 packages.

**Not covered:** a push by a session that started by itself, and a merge through a pull request. Day 2 does the merge.
