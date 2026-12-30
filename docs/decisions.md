# Decisions made during the build

Choices that `PLAN.md` doesn't cover, made while building. The owner can change any of them by saying so. Decisions that the owner made are in part 11 of `PLAN.md`, and only the owner changes those. Newest at the bottom.

| Date | Day | Question | Chosen, and why | How to change it |
| --- | --- | --- | --- | --- |
| 2026-12-30 | 1 | Which Node and Python? | Node 26, the current long-term version, and Python 3.13. Python 3.14 is newer, but the computer that nights run on has 3.13, so Python checks give the same result there and on GitHub | Change `.nvmrc` or `.python-version` |
| 2026-12-30 | 1 | Which hand-made files go into `reference/`? | The shortest-route sample with its three check scripts, and the one script that tried out the other concepts. An earlier sample about merging search results stays out, because its style was turned down | Copy it in from the project notes |
| 2026-12-30 | 1 | Is there a licence file? | No, not yet. A licence tells others what they may do with the code, so that's for the owner to choose. Without one, people can read the code but not reuse it | The owner picks one, at the latest on Day 45 with the README |
