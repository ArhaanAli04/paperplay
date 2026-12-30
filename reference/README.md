# reference

**To look at only.** Nothing in here is part of the app, no other folder may use its code, and it isn't tested or kept up to date. It was made by hand before the build started.

| Folder | What it is | Why it's kept |
| --- | --- | --- |
| `shortest-route/` | One town map shown twice, with Dijkstra on the left and A\* on the right. Open `index.html` in a browser and press Play | It sets the style for every visual: side by side, in step, almost no text, one number |
| `hand-tests/` | One quick script, `tryout.py`, that tries out choosing the next word, traffic lights, bird flocks, a Merkle tree and more | It shows how the known answers in part 8 of `PLAN.md` were found |

In `shortest-route/`, `gen.js` makes 5,000 random maps, `check.py` checks both methods on them in a separate way, and `taps.js` presses the page's buttons. `check.py` needs the file that `gen.js` writes.

The page loads its font from the internet and uses older drawing code. Take the look from it, not the code.
