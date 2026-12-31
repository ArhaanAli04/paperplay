---
description: Check the uncommitted changes before a commit. Run the checks, review the diff against PaperPlay's rules, fix what today's work broke. Makes no git writes.
---

# /pre-commit: checks before every commit

GitHub Actions runs the full set on every push. This runs what it can here first, and adds a review that Actions can't do.

- **A failure in today's work:** fix it and run that step again.
- **A failure that was there before, or has nothing to do with today:** don't fix it. Write it under "Known issues" in `CLAUDE.md`, name it in the report, and go on. The exception is one that keeps the checks on GitHub from going green, because nothing can be merged then. Fix that first, on its own `chore/` branch.
- **A tool or package that isn't here:** install it if the day's brief names it. If that isn't possible, mark the step "on GitHub".

## 1. What changed

`git status --short`, `git diff --stat HEAD`, then `git diff HEAD`. Group the files: agents (Python), app, player, sandbox, worker (TypeScript), tests, workflows, containers, package lists, docs.

## 2. Python, if `.py` files changed

The lint, form, type check and tests, as `CLAUDE.md` names them. Tests use saved AI answers and no internet, so they need no key.

## 3. TypeScript, if `.ts` or `.tsx` files changed

`npm run check`: lint, type check, unit tests and build. The screen tests run on GitHub.

## 4. Review the added and changed lines

Report each finding with file:line, and fix it before the commit.

| Look for | Rule |
| --- | --- |
| A key, token or password, or any `.env` file but `.env.example` | Keys live only in secret settings |
| Credit, build costs, account or personal details, chat quotes, or a real email address | The repository is public |
| AI-written code that runs outside `sandbox/`, tests included | It runs only in the sandbox |
| The sandbox process getting a key, the internet, files or a clock | It gets nothing but the example, the settings and a fixed starting number |
| Text from a paper or a model inside an instruction, or not marked as quoted | Papers can't give orders |
| A request to a model that isn't made by the one shared function | Every request is counted, limited and logged there |
| A paid request that ignores the switch or the monthly limit | Nothing is spent without the owner |
| A picture that shows a number or move that isn't in the step record | The method runs first, and the picture only shows it |
| Drawing or layout rules outside `player/` | One player for every screen and for the Reviewer |
| A copy of the step record's or drawing plan's definition | One definition, with checkers made from it |
| A server call without the check for the token and the owner's email, unless it's meant to be public | Login on every call |
| A paper's PDF or full text that is saved, logged or committed | Papers are linked, never stored |
| A new or changed call, field, status or feature that no screen uses, unless the brief says backend only | No backend work without its screen |
| A screen without its loading, empty or error state, or in one layout only | Phone and laptop, light and dark |
| A screen that looks basic, crowded or like a ready-made template, at either size | The rule for the look, in `TIMELINE.md` under “During the day” |
| More words on a visual than its name, one sentence for a step and one number | Almost no text |
| `print(` or `console.log(` left in app code | Use the logger |
| Bare `except:`, or an error that's caught and hidden | Errors are handled or shown |
| Python functions without type hints, or `any` in TypeScript | Types everywhere |
| `TODO`, commented-out code, or a stand-in that silently does nothing | Finish it, delete it, or raise a clear error |
| A test that was skipped, loosened or deleted to get green | Never |

## 5. Package lists, if one changed

- Only the packages from the brief were added, each with its reason.
- Lock files are made by the workflow, never by hand. If the list changed and the lock file didn't, wait for the workflow.
- No other package changed its version. List any that did.

## 6. Containers and workflows, if one changed

Run `scripts/check_workflows.py`, as `CLAUDE.md` names it. Then check that no job that runs AI-written code holds a key, and that no step prints a key. The container itself is built on GitHub.

## 7. Private words

Run `bash scripts/safety-scan.sh`. `ship.md` runs it again.

## Report

Keep it short, and put it in the day's brief under "Outcome":

1. A table: step, result (pass, fail, on GitHub, not needed), note.
2. What the review found and how it was fixed.
3. What wasn't covered, such as live models, the real phone or the live server.
4. The commit message for `ship.md`: one short line, `day NN - description`, that makes sense without any context.
