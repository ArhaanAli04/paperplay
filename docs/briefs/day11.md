# Day 11: Movement

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day11-movement`

## Scope

1. Smooth movement from one step to the next, with Play, Pause, step forward, step back, restart and speed
2. Several panels in step with each other. One that finishes early stays on its result
3. Canvas drawing for pictures with hundreds of moving parts, from the same list as SVG
4. With "reduce motion" on the device, steps change without sliding

**Added, because the owner said yes to it:** the cache clearing example counts "pages loaded". "Pages missing" sounded as if they were gone.

## Current behavior

Any step can be drawn. Nothing moves: the gallery jumps from step to step.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Sliding by id | When two bars change places, you see a new order but not what happened |
| The same moment is the same picture | Whoever plays up to step 40 sees something else than whoever jumps there, and one of them is wrong |
| A pause that lets things arrive | A picture stops halfway, and shows a state that never existed |
| Canvas | A flock stutters on a phone |

## The concept

**A film as a function of time.** The tempting way is to change the picture a little at a time, and to keep what's on the screen as the truth. Then every jump, pause and step back needs its own code, and small mistakes add up. Here, a picture is worked out from one number, the moment: 3 is step 3, and 3.5 is on the way to 4. Nothing is remembered, so nothing can drift.

**Three small pieces that don't know each other.** The clock knows the time and the number of steps. The film turns a moment into a picture. The player puts it on the screen. The first two need no browser, so they're tested in milliseconds.

**One list, two ways to paint.** The same elements go into the page or onto a canvas. A page looks after every single part, which is handy for checks and slow for hundreds. A canvas only knows coloured dots.

**Usual mistakes:** updating words and buttons for every picture, although they change once a step. Our own first try did that, and it halved the speed.

## Decisions

### When does a part change its meaning?
- **A, at the end of a movement:** then two bars change places before you know why.
- **B, at its start:** first you see which two it is about, then they move.
- **Taken:** B. For a moment both forms lie over each other, so a part never looks half gone.

### Where does Pause stop?
- **A, at once:** exact, but the picture may show two bars in one place.
- **B, at the end of the step:** half a second later at most, and always a state that really existed.
- **Taken:** B.

### How long does a step take?
- **A, one fixed time:** a flock stutters, because it stops after every step.
- **B, it depends on the record:** if most parts move at most steps, it runs without stops. Otherwise there's time to read after each step, and a whole film takes about a minute at most.
- **Taken:** B. It looks only at how many parts move, never at the concept.

### SVG or canvas?
- **Taken:** SVG up to 150 parts, canvas above that. The player decides by itself.

## Plan

- `player/play/`: `between.ts`, `film.ts`, `clock.ts`, `player.ts`
- `player/draw/canvas.ts`, and `change` in `page.ts`
- `tests/gallery/`: buttons for every concept, and a flock of 300 birds in two pictures
- `tests/draw/film.ts`: the pictures of a film, for a video
- `tests/screens/movement.spec.ts` and `flock.speed.ts`

No new packages, no live requests.

## UI integration

The buttons in the gallery are plain ones, for testing. The real ones come on Day 12, and they call the same player.

## Verification

300 birds move smoothly in a phone-sized window with the processor slowed down four times.

## Outcome

| What | Result |
| --- | --- |
| Playing and jumping | The same picture at every step of all eight concepts, also at step 40 of the birds |
| Four pictures | Stay in step, and one that has finished doesn't change any more |
| Between two steps | Nothing leaves the picture, and no name, number or sentence is made up |
| Buttons | Work in Chromium and in WebKit, at both sizes. Pressed quickly, every press counts |
| Reduce motion | A bar is at its new place at once |
| Canvas and page | Fewer than 1 in 100 dots differ, for every part in every meaning |
| 300 birds, processor four times slower | Half of the pictures come within 16.7 ms, which is 60 a second. 95 of 100 come within 33.4 ms |

**What the measurement showed:** at first it was 30 pictures a second. Our own code needed 7 ms, and the browser 29 ms, because the page around the picture was laid out again each time. Now the page only hears about a new step.

**Look at it:** `npm run gallery`.

**Moved to another day:** nothing.
