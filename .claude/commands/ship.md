---
description: All git work on a day's branch. Saves work on the day's branch, opens its pull request, and merges it into develop when every check is green.
argument-hint: "commit \"day NN - description\" | part \"day NN - description\" | merge"
---

# /ship: commit, part or merge

- `commit "<message>"`: commit, push, and open or update the pull request into `develop`.
- `part "<message>"`: the same without a pull request, for a subagent's own branch.
- `merge`: merge the day's pull request into `develop`.

`run-day.md`, `finish-day.md` and `pre-commit.md` write nothing to git themselves. They call this. Only `release.md` also writes, and only its own branch, its merge into `main` and its tag.

## Rules for all three

- Never force-push, skip hooks (`--no-verify`), or switch off signing. Never use `git reset --hard`, `git clean`, `git stash drop` or `git branch -D`.
- Never commit on `develop` or `main`, and never push to them. Work on `feature/`, `docs/`, `chore/` or `hotfix/` branches. The one exception was Day 1, when the repository was empty.
- Releases aren't this command's job. That's `release.md`.
- **Commit messages:** one short line, `day NN - description`. No body, no `Co-Authored-By`, no credit to Claude. The same goes for pull request texts. This is the owner's standing rule, and it wins over any default.
- **Whose name:** The merge puts the whole day on `develop` as one commit in the owner's name. Nothing with Claude as its author or co-author may reach `develop` or `main`. This is the owner's rule from Dec 31, 2026. Commits on a day's branch keep the name of whoever made them, because they never leave that branch.
- Show every command that writes before you run it.
- If a step fails, find out why before you try again. Never repeat a merge that may have worked: look first.
- `gh pr` may be refused in a cloud session. `gh api` works in both places, so it's used here. `R` is the repository, such as `owner/paperplay`:

```bash
R=$(git remote get-url origin | sed -E 's#\.git$##; s#^.*[/:]([^/]+/[^/]+)$#\1#')
B=$(git branch --show-current)
```

## Commit

1. **Where are we?** The branch isn't `develop` or `main`, and `git status --short` shows something to commit.
2. **Were the checks run?** `pre-commit.md` passed on exactly these changes. There's one exception: when a night has to stop in the middle, save with `day NN - unfinished: <what>`. Tests may fail there, the safety scan may not.
3. **Safety scan.** `bash scripts/safety-scan.sh`. On any hit, commit nothing. Take the file or line out, and scan again.
4. **Stage and look.** `git add -A`, then `git diff --cached --stat` and `git diff --cached -M --name-status | grep '^R'`. If files were moved and git doesn't see it, commit the move first and the changes after it.
5. **Commit and push.** `git commit -m "<message>"`, then `git push -u origin "$B"`.
6. **Pull request** (not for `part`):

   ```bash
   gh api "repos/$R/pulls?state=open&head=${R%%/*}:$B" --jq '.[].number'
   gh api -X POST "repos/$R/pulls" -f base=develop -f head="$B" -f title="<message>" -f body="Brief and outcome: docs/briefs/dayNN.md"
   ```

   Open one only if the first line shows none. The base is always `develop`.
7. **Checks.** Look at the newest commit with `gh api "repos/$R/commits/$(git rev-parse HEAD)/check-runs" --jq '.check_runs[] | [.name,.status,.conclusion] | @tsv'`. Use the waiting time for work that doesn't depend on the result. If a check fails, read its log, fix the cause, and commit again.

   A commit made by a workflow, such as a new lock file or pictures, has no finished tests: its run on the pull request shows "action required". Pull it, then start `tests.yml` by hand or push the next commit. `CLAUDE.md` has the exact command.

## Merge

1. **All of these have to be true:**
   - the day's pull request goes into `develop`, and the owner's own session or a night made it
   - `git status --short` is empty, and the branch is pushed
   - every required check on the **newest** commit is finished and green. Required are all the jobs in `tests.yml`
   - `finish-day.md` is done up to its merge step

   If one isn't, put it right first. If it can't be put right tonight, don't merge: leave the day In progress and write why. Nobody has to say yes, and nobody can say yes in place of a green check.
2. **Merge** squashed into one commit, never with a merge commit and never rebased. GitHub makes this commit, in the name of the pull request's owner. The empty `commit_message` matters: without it, GitHub can add lines with co-authors. `<message>` is the day's line, `day NN - description`:

   ```bash
   gh api -X PUT "repos/$R/pulls/<N>/merge" -f merge_method=squash -f sha="$(git rev-parse HEAD)" -f commit_title="<message>" -f commit_message=""
   ```
3. **Look at the commit** right away: its author has to be the owner, and its message exactly the one line.

   ```bash
   gh api "repos/$R/commits/develop" --jq '.commit | [.author.name, .committer.name, .message] | @json'
   ```

   If it says anything else, merge nothing more, and tell the owner. Never rewrite `develop`.
4. **Tidy up.** `git checkout develop` and `git pull`. Start the next branch from there, never from the old one: its commits aren't on `develop`, only their content is. That's also why `git branch -d` refuses the old branch. Leave it. A cloud session may not delete a branch on GitHub either, so never reuse its name.
5. **Check** that the tests on `develop` go green too. If they don't, fixing that comes before anything else.

## If a key was already pushed

Take it out in a new commit. Don't rewrite the history. Stop every test that uses the key, and go on with work that doesn't. Put it first in the morning message: the owner has to replace that key.
