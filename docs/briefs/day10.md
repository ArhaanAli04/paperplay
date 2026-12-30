# Day 10: Parts, second half: boxes, bars, grids

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day10-parts-2`

## Scope

1. Boxes that fill, open, change colour and hold other parts. Bars that grow, shrink and change places. Grids with single fields that change colour and show a value
2. Parts connected to each other, and parts inside parts
3. A gallery page for testing that shows every part doing everything it can. It isn't in the live app
4. Hand-made records for next word (bars), cache clearing (boxes) and binary search (a row), drawn with these parts and nothing else

**Added, because the owner asked for it:** a rejected part that is used again has to go back to rejected. And the player has to stay free of any single concept.

## Current behavior

Boxes, bars and grids have places since Day 8, but no drawing. `inside` is allowed in a drawing plan, and the layouts ignore it. A part that is rejected, then active, ends up as seen.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Parts inside parts | A memory with three places can't show what is in which place |
| Fields that touch, with a column and a row | Every method that fills a table, or plays on a board, can't be drawn |
| Rejected stays rejected | In a ring where weaker computers drop out, a computer that passes on a message looks as if it were back in the race |
| Hand-made concepts that differ | The AI meets on Day 27 a wall that nobody has seen before |

## The concept

**A small language, tested by what it can say.** The drawing plan is a language with seven words for shapes and seven for arrangements. Whether that's enough can't be seen from the language itself. So people write very different things in it, and every wall they hit shows a missing word. Today two were missing: a column and a row for the fields of a table, and boxes that really hold something.

**Sizes from the inside, places from the outside.** A box that holds others has to know how large they are before it gets its own place. So the code goes from the inside out for the sizes, and from the outside in for the places. Browsers do the same with web pages.

**Room for the most, from the start.** A box is as large as it has to be for its fullest moment. So nothing jumps when a part comes or goes.

**State that remembers one step back.** "Active" lasts for one step. To end it correctly, each part has to remember what it was before.

**Usual mistakes:** adding a special shape for one example. Sizes that depend on the current step. A selected row in a table with five thick frames beside each other.

## Decisions

### How a table says where its fields are
- **A, a number of columns in the layout:** simple, but a table with a gap or with letters at its edge can't be described.
- **B, `x` and `y` in the layout "grid" are the column and the row:** no new name, and gaps and headings work.
- **Taken:** B. Both checkers know the rule.

### Where the hand-made concepts live
- **A, in `tests/known-concepts/`:** then they'd need papers and checked code today, which is the work of Days 17 to 20.
- **B, in `tests/draw/made.ts`:** they only prove what can be drawn.
- **Taken:** B. Cache clearing joins the known concepts on its own day.

### Where the gallery lives
- **A, a hidden page of the app:** then somebody finds it one day.
- **B, a small page of its own in `tests/gallery/`:** the app can't contain it by accident.
- **Taken:** B, with `npm run gallery`.

### Who does what
The timeline proposes three subagents, for box, bar and grid. They share one table of forms, so the main agent did all of it.

## Plan

- `player/layout/`: boxes that hold others, tables, looks that go back
- `player/draw/`: boxes, fields and bars in `parts.ts`, and `page.ts`, which puts a picture into a web page
- `player/formats/` and `agents/`: the rule for `x` and `y` in a grid
- `tests/draw/made.ts`, `tests/gallery/`, `tests/screens/gallery.spec.ts`

No new packages, no live requests.

## UI integration

The gallery is a page for testing, at both sizes, in light and dark. The app itself gets its visual screen on Day 12.

## Verification

Next word, cache clearing and binary search are drawn with these parts and nothing else.

## Outcome

| What | Result |
| --- | --- |
| Next word, cache clearing, binary search | All three can be drawn. Cache clearing misses 9, 10 and 7 times, as it should |
| Three more, as different as possible | Sorting (bars that change places), how different two words are (a table with letters at its edge), and choosing a leader (a ring). All can be drawn, without a line of code for any of them |
| Rejected parts | Go back to rejected after they were used again. The same goes for a result. A part that left the picture starts again when it comes back |
| Boxes that hold others | 24 random examples in each of six layouts: every part stays in its box, and no box moves or changes its size |
| Forms | Boxes, open boxes, fields and both kinds of bars have a form of their own for each of the five meanings |
| The two checkers | 47 broken files get the same answer in both languages, and so do 20,000 files broken at random |

**Walls that were hit, and are gone:** fields of a table had gaps between them and no way to name their column. Wide boxes on a circle left the picture. Two groups of high boxes in one row weren't checked for their height.

**A wall that stays:** one picture has one arrangement. A list of requests above a memory, for example, needs a grid in which both have their rows.

**Look at them:** `npm run gallery`, or `node tests/draw/sheet.ts <folder>`.

**Moved to another day:** nothing.
