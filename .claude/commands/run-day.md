---
description: Build one day of the timeline. Read it, write the brief with its decisions, then build it in checkpoints with subagents where they help.
argument-hint: "<day number> [ask]"
---

# /run-day: brief first, then build

Target: **Day $ARGUMENTS** of `TIMELINE.md`. `NN` below is the day's number in two digits.

- **Normal:** nothing here waits for an answer. Where there's a choice, you take the recommended option and write down why.
- **With `ask`:** only for someone who sits at the computer. You stop after the brief and after every checkpoint, and wait for a yes. A night never uses this.
- **No number given:** take the day named in "Where things stand" in `docs/progress.md`.

## Phase 1. Look (read only)

1. Read `CLAUDE.md` in full, also its "Known issues", then `docs/progress.md`.
2. Run `git status`, `git branch --show-current` and `git log --oneline -5`. If uncommitted work is there, find out which day it belongs to before you go on.
3. Check that every earlier day is Done, waiting, or held back by a **Meanwhile** line, and that the newest checks on `develop` are green. If a day is In progress, finish that one first.
4. Read the day's section in `TIMELINE.md`, its phase, its row under "How each day splits", and the parts of `PLAN.md` that it names.
5. If `docs/briefs/dayNN.md` is already there, read it and carry on from it. Keep what's still true and correct the rest.
6. Read the real files that today touches, the code that calls them, and their tests. Don't rely on what a document says about the code.
7. If something that an earlier day should have delivered isn't in the code, write the gap in the brief, build the missing part first, and correct that day's row in `docs/progress.md`.
8. If the day says **Needs you** and the thing isn't there, plan everything that doesn't need it.
9. Make the branch from `develop` with the name that the day gives, and push it. If it exists, go on with it. Never work on `develop` or `main`.

## Phase 2. Brief

Write `docs/briefs/dayNN.md`. Change no other file yet.

```markdown
# Day N: <title from the timeline>
Date: YYYY-MM-DD · Phase P: <phase name> · Branch: <branch>

## Scope
The day's points as a numbered list of deliverables. Mark anything that the code makes unnecessary, already done or impossible as written, with the reason.

## Current behavior
What the code does today for each deliverable, with file:line.

## Why it matters
For each deliverable, one concrete case: what goes wrong without it.

## The concept
The AI engineering, backend or DevOps ideas behind today's work, how real systems handle them, and the usual mistakes. Written to be studied later.

## Decisions
For every real choice:
### <name>
- **A, <name>:** two sentences, with the main trade-off.
- **B, <name>:** two sentences, with the main trade-off.
- **Recommendation:** A or B, and why.
- **Taken:** A or B, by the main agent or the owner, and what would change it later.
Write "None" if there are none.

## Plan
- Files to change or add, one line each, grouped by deliverable
- New packages, each with its reason
- Checkpoints of at most about 10 file changes
- Who does what: main, A, B, C, and which files each may change

## UI integration
For every new or changed call, field, status or feature: which screen shows it, and its loading, empty and error states, in both layouts. Work that nobody sees is listed as "backend only", with the reason. If the work can be seen but the day names no screen, add the screen.

## Verification
The day's Tests and Verify lines made concrete. For a change to a prompt, a model or a check: what to measure before and after.

## Risks and open questions
What could break, and what it means for later days.
```

**Decisions.** Take the recommended option, fill in "Taken", and add one line to `docs/decisions.md`. An option that spends money, changes something marked Decided, or releases to `main` can't be taken. Take the best other option. If there's none, leave that part out, mark it Waiting for you, and build the rest.

**Packages.** Those named in `PLAN.md` or `TIMELINE.md` are fine. Any other has to be widely used, with its reason in the brief and a line in `docs/decisions.md`.

With `ask`, stop here: sum up the brief in 5 to 10 lines, list the decisions, and wait for a yes.

## Phase 3. Build

1. Do the shared pieces first: definitions, package lists, workflows. Then start the subagents.
2. After each file, run the check that fits:

   | Changed | Check |
   | --- | --- |
   | Python | lint and types, as `CLAUDE.md` names them, then the tests that cover it |
   | TypeScript | the type check and the tests that cover it |
   | Workflow or container file | read it as YAML, and check it with the tool that's here |
   | Prompt or AI request | its tests with saved answers |

   If a package list changed, make the lock files here and commit them together: `npm install --package-lock-only --ignore-scripts`, and `uv lock` in `agents/`. Use the Node version in `.nvmrc`, or `lock.yml` tidies the file with a commit of its own. If that's refused, `lock.yml` makes them.

   Don't push what is sure to fail, because GitHub mails the owner for every failed run.

   Some checks need packages that this computer doesn't have. Push the checkpoint, and GitHub Actions runs them. Start no new checkpoint on top of a red one.
3. End every checkpoint with `pre-commit.md` and `ship.md commit`, and bring "Where things stand" up to date in the same commit. A night can stop at any moment, so nothing is saved up for the end.
4. Stay inside the brief. A new idea goes into `docs/later.md`. A problem that has nothing to do with today goes under "Known issues" in `CLAUDE.md`.

## Subagents

- At most three at a time, and only for parts that don't change the same files.
- Each gets a written brief: its part, the files it may change, the files to read, the tests that have to pass, and the rules in `CLAUDE.md`. It knows nothing else.
- Each works in its own copy of the repository, on a branch named after the day's branch with `--a`, `--b` or `--c` at the end, and saves with `ship.md part`.
- Definitions, package lists, lock files, workflows, `docs/` and `CLAUDE.md` belong to the main agent.
- A subagent asks the main agent, never the owner. The main agent answers from the plan, and otherwise as under "Decisions".
- The main agent reads every change, joins the parts one at a time, and waits for green checks after each.

## When you're stuck

If the same problem has beaten three different fixes, give it to a subagent that hasn't seen them. If that fails too, finish and merge what works, give the stuck part a day of its own, such as 12b, with what was tried, and mark that day Waiting for you. Then go on with days that don't need it.

When everything in the brief is built, follow `finish-day.md`.
