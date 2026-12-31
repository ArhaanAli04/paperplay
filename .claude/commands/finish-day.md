---
description: Finish a day. Prove the Verify line, check that every change has its screen, write the outcome and the learning notes, and merge.
argument-hint: "<day number>"
---

# /finish-day: prove it, write it down, merge it

1. **Everything in the brief is built.** Go through "Scope" line by line. What isn't built is either finished now, or written under "Outcome" with the reason and given to a named later day. Never drop a point silently.
2. **Checks are green** on the newest commit of the day's branch.
3. **Verify.** Do what the day's Verify line says, for real, and write the result in the brief. What needs the owner's phone or Google account is checked on the test copy, and the real check joins the owner's next look. What needs the live server is done right after the merge, in step 9.
4. **UI integration.** For each new or changed call, field, status or feature from today, find the screen that uses it, by searching for its name in `app/`. If there's none and the brief doesn't say backend only, the day isn't finished: build it now.
5. **Outcome.** Add `## Outcome` to the brief: files changed, one line each, checks and results, a table (change, screen, what a person sees), points moved to another day and why, and measured numbers.
6. **Learning notes.** Open `learning/ai-concepts.md` in the project notes. For each concept that today's work used or changed:
   - If it still says "Not covered yet", replace that with: **What it is** (2 to 4 plain lines), **Why this project needed it**, **How we used it** (files, approach, decisions, Day N), **What it's doing** (step by step at runtime), **Results** (numbers measured today, or "none yet").
   - If it's already filled, add `#### Day N update` with only what changed. Never rewrite an earlier day.
   - Write only what was built and measured, never what's planned. If no concept was touched, write nothing.
   - If the project notes can't be opened, write "Learning notes owed: Day N" under "Where things stand". The next session catches up from the brief.
7. **Bring the records up to date.**
   - `docs/progress.md`: "Where things stand", and the day's row with its status, what was built, what turned out differently, numbers, what waits for the owner, and what the next day needs to know.
   - `docs/decisions.md`: every choice that the plan didn't cover.
   - `CLAUDE.md`: a new command, convention or known issue.
   - `PLAN.md` or `TIMELINE.md`, if today changed something in them that isn't marked Decided. Add it to "Docs to refresh". Then change the Claude Doc and the project-files copy straight away if you can, and clear the list.
8. **Save and merge.** Run `pre-commit.md`, then `ship.md commit`, then `ship.md merge`. The whole day becomes one commit in the owner's name, and `ship.md` has you look at it.
9. **After the merge.** If the Verify line needs the live server, check it now, and add the result through a small `docs/dayNN-verify` branch with its own pull request.
10. **Status.** Done, or one of these: Waiting for you (only a key, a look, a decision or an approval is missing), Waiting for requests (only a live test is left), In progress (Claude still has work to do).
11. On a release day, go on with `release.md`. Then, at night, go back to "Go on or stop" in `run-night.md`. In work that the owner started, stop here unless they asked for more.
