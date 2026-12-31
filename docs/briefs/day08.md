# Day 8: Layouts, where everything goes

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day08-layouts`

## Scope

1. The seven layouts: free places, row, column, grid, tree, circle and network, worked out once for a phone and once for a laptop
2. One free font in the repository, used everywhere, so that a text has the same width on a phone, on a laptop and on the server
3. Labels that never cover each other or leave the picture. What doesn't fit is said, not squeezed
4. One plain list of what to draw and where, for drawing and for checking

## Current behavior

A drawing plan names a layout, and nothing works out its places. The rough sheets in `trial/` guess the width of a text and let labels lie where they fall.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Places from plain code | A model would have to guess coordinates, and models are bad at that |
| Known letter widths | A label fits on the laptop and runs out of its box on the phone |
| Saying that it doesn't fit | A picture full of tiny, overlapping words that nobody can read |
| One list for both uses | The Reviewer checks something else than what a person sees |

## The concept

**Layout is a search under rules.** Hard rules may never break: inside the picture, off each other. Soft ones cost points: a label may cross a line if there's no better place. Each label has a few candidate places, and the code goes back and tries another when one gets stuck. This is called backtracking.

**A network has no given places.** So each pair of dots gets a wish: as far apart in the picture as they are in steps along the lines. The code moves the dots until all wishes together are met as well as possible. This is called stress majorization.

**The same input has to give the same picture.** So nothing here uses chance or a clock. Where a search needs several starts, they are fixed ones.

**Usual mistakes:** letting the browser measure text, which a server without a browser can't do. Making letters smaller until everything fits. Testing only the three examples that one knows.

## Decisions

### Where the width of a text comes from
- **A, the browser measures:** exact, but the server has no browser.
- **B, a table of letter widths from the font file:** the same everywhere, as long as the font has no rules for pairs of letters.
- **Taken:** B, with Inter and without its pair rules. A screen test compares the table with real browsers.

### What happens when there's too little room
- **A, shrink everything:** always fits, and can't be read on a phone.
- **B, only the parts may shrink, down to 55 percent, never the letters. If that isn't enough, say so:** the Artist then gets a plain sentence and can choose another layout.
- **Taken:** B.

### Long rows
Six boxes with two digits fit in half a phone. Sorting eight numbers is a natural example, so a longer row takes the whole width and the pictures go below each other. A row is low, so they still fit on one screen.

### Who does what
The timeline proposes subagents. The layouts share their room, their letter sizes and their labels, so the main agent did all of it.

## Plan

- `player/font/`: the font, its licence, its widths and `measure.ts`
- `player/layout/`: `sizes.ts`, `shapes.ts`, `places.ts`, `labels.ts`, `arrange.ts`
- `tests/layouts/`: random examples and the sheet to look at
- `app/src/App.css`: the same font in the app

No new packages in the app, no live requests.

## UI integration

The app's only page uses the font now. The pictures reach the screen on Day 12.

## Verification

A sheet with all seven layouts at both sizes, looked at by eye.

## Outcome

| What | Result |
| --- | --- |
| Random examples | 60 for each of the seven layouts, at both sizes and with one to four pictures: 3,360 in all. In the 3,340 that fit, nothing overlaps and nothing leaves the picture |
| Refused among them | 20 times eleven or twelve bars in a quarter of a phone, with a plain reason. Planted misfits, such as 20 boxes in a row, are refused too |
| Known concepts | All three fit at both sizes, with one to four pictures, at every step, and nothing jumps between steps |
| The same input | Always the same places |
| Does the test notice? | Yes. With the rule for the picture's edge switched off, seven tests failed |

**Looked at by eye:** make the sheets with `node tests/layouts/sheet.ts <folder>`. The first look led to four changes: a row no longer stands in an empty square, lines of text break evenly, labels in a circle stay outside it, and nothing touches the edge.

**Still weak:** in a crowded map a label can stand a little away from its dot. Colours will help there, because the active part stands out.

**Moved to another day:** boxes that hold other parts, for Day 10, when boxes get drawn.
