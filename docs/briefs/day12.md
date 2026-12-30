# Day 12: The visual screen, in both layouts

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day12-visual-screen`

## Scope

1. Phone: two pictures side by side, three or four in two rows of two, one at full width. Large buttons under them, papers behind a tap
2. Laptop: one row for up to four pictures, a bar with the controls under it, a side column with the sentences and the papers. The space bar plays, the arrow keys step
3. On screen, only the approach's name, one short sentence for a step, and one number
4. The layout follows the window's width, so a narrow window on a laptop gets the phone's
5. Tests at both sizes with one to four pictures, in light and dark, with touch, mouse and keyboard

**Added, because the owner got a mail for every failed run:** unfinished work is tried out without failing runs, and the speed test can't fail by chance any more.

## Current behavior

The player can play every concept, but only on a test page with plain buttons.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Two real layouts | One of the two devices gets a page that was made for the other |
| A sentence right at its own picture | You look back and forth, and miss the step |
| Papers out of the way | A page to read, and not a picture to look at |
| Tests with keys and touch | A button works with the mouse, and nobody notices that the thumb misses it |

## The concept

**The picture brings its words.** Names, numbers and sentences come from the same list as the shapes, so the page around them can stay small: a title, the controls and the papers. The page never works out where something in the picture is. It only asks how much room the side column has left.

**The window decides, not the device.** One width separates the two layouts. And if a visual doesn't fit into the laptop's row, it gets the rows of two by itself.

**Usual mistakes:** keys that work twice. The space bar presses a focused button, and it also plays. Both at once would start and stop in the same moment.

## Decisions

### Where does the sentence stand on a phone?
- **A, below the buttons, as the timeline says:** the sentences of four pictures would stand in a list far away from them.
- **B, right under its own picture:** and the buttons come below all pictures.
- **Taken:** B. The buttons are always in view, also with four pictures.

### Where do the two layouts part?
- **Taken:** at 1180 pixels. Below that, the letters in the laptop's row would be too small to read.

### What does the space bar do on a button?
- **Taken:** after a click it plays, as a video does. Whoever goes from button to button with Tab presses the button, as they're used to.

### Do the start and the goal have to be marked?
- **A, only in the question:** you search for the letters K and L on the map. In the hand-made sample, “Home” and “College” stood out at once.
- **B, a dot that the question names gets a filled label.**
- **Taken:** B. It follows from the question alone, so it works for every concept with named dots, and needs nothing new in the drawing plan. Only words count, because a number in the question could be a dot by chance.

### How can unfinished work be tried out?
- **A, push it to the day's branch:** every mistake is a failed run and a mail.
- **B, a branch `try/dayNN` with a workflow of its own.** It runs the same tests, and says in its log what doesn't work.
- **Taken:** B. It replaces no check: before a merge, `tests.yml` has to be green, and no test was switched off.

### How is speed measured on machines that aren't equally fast?
- **What went wrong:** the test asked for a picture every 21 ms. A screen shows one every 17 or 33 ms and never between, so a slightly slower machine jumped over the limit. The same code passed, failed and passed again.
- **Tried first:** several tries, and one good one is enough. That could hide a real slowdown.
- **Taken, in two parts.** The strict one counts the work for a picture, and compares it with the same arrows drawn by a few lines without our code, on the same machine in the same minute. Ours may need at most 1.5 times as much. The test then draws everything three times on purpose, and fails if that isn't noticed. The second one looks at what a person sees: on a phone four times slower, half of the pictures have to come at least as fast as in a film. How much a machine is slowed down depends on how fast it is.
- **Is it as strict as before?** On a usual machine the old limit allowed about 5.2 ms of work, and the new one allows 5.8. Unlike the old one, it says the same on every machine.

## Plan

- `app/src/visual/`: the screen, its controls, and two small hooks
- `tests/gallery/visual.html`: the real screen with any known concept. The app itself links to it on Day 14
- `tests/screens/visual.spec.ts`, and pictures of four visuals in `screens.ts`
- `player/draw/canvas.ts`: faster, without saving and restoring for each arrow
- `.github/workflows/try.yml`

No new packages, no live requests.

## Verification

Compared with the hand-made sample of the shortest route that the owner liked.

## Outcome

| What | Result |
| --- | --- |
| One, two, three and four pictures | Fit without scrolling on 390 × 844 and on 1366 × 768, in light and dark |
| Words around the shortest route | About 40 on the phone. The sample had 94 |
| Compared with the sample | The start and the goal are marked in both. Ours shows every step, can go back, and says which place it checks. The sample also explained in two sentences how each side decides. Ours has that behind Papers, on the phone |
| Touch, mouse, keyboard | All work, and the space bar never starts and stops at once |
| 300 birds, work for one picture | 1.2 to 1.3 times the plain drawing. Drawn slowly on purpose: 2.1 to 2.5 times |
| 300 birds, on a phone four times slower | Half of the pictures come within 17 ms, 95 of 100 within 33 ms. So it's between 30 and 60 pictures a second |
| The speed test, repeated | Passed 42 of 42 times on twelve machines, of which some needed 1.7 times as long as others |
| Download of the test browsers | What they need is kept between runs, so a slow server can't stop the tests |

**Correction to Day 11:** “60 pictures a second” was what a fast test machine showed. “Between 30 and 60” is true for all of them.

**One more failed run:** the first push of the day's branch failed at the same limit once more, because one part of the new test still measured time. That part is gone.

**Look at it:** `docs/pictures/day12/`, or `npm run gallery` and then `/visual.html?concept=route`.

**Moved to another day:** nothing.
