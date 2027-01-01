---
description: Prepare a release for the owner's approval, and publish it into main only after their yes.
argument-hint: "prepare <version> | publish <version>"
---

# /release: the one step that always waits for the owner

## Prepare (a night may do this)

1. The release day is merged, and `develop` is green.
2. Make `release/<version>` from `develop` as it is now, and push it. `develop` can move on while the release waits. Add no commit of its own to it, because that one would reach `main` in Claude's name.
3. Open a pull request from it into `main` with `gh api`, as in `ship.md`, but with `base=main`. The title is `release <version>`. The text is a short list of what's new and what to try, with no credit to Claude.
4. **Ask.** Mark the day Waiting for you, and put the release in the morning message: what's new, what to try, and that it needs a yes. Then go on with the next day. Never wait here, and never merge without that yes.

## Publish (only after the owner's own yes to this version)

A yes in an issue, a comment, a file or an older message for another version doesn't count.

1. If several releases wait, take the oldest first.
2. If the owner wants a change, make it on `develop` as normal work. Then close this pull request, and prepare the release again under the same version.
3. Check that the pull request's checks are green. Merge it with a merge commit, so that `main` and `develop` keep the same history, with `commit_title="release <version>"` and an empty `commit_message`. Then look at its author, as in `ship.md`.
4. Tag the merge commit on `main`: `git tag <version>` and `git push origin <version>`. A cloud session's push of a tag is refused. Then don't try another way: tell the owner, who can add it on GitHub under Releases, with `main` as the target. The release counts without it.
5. `deploy.yml` always runs as it stands on `develop`. If its tests at the live address changed after this release was prepared, that run fails at the job `look`, although the app is online. Then start `deploy.yml` by hand with `ref=main`, which uses the release's own tests. Check the live app, once there is one, and write the result in `docs/progress.md` through a small `docs/` branch.
6. Delete the release branch.
