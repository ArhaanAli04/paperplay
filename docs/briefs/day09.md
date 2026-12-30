# Day 9: Parts, first half: dots, lines, arrows, labels

Date: 2026-12-30 · Phase 3: Player · Branch: `feature/day09-parts-1`

## Scope

1. Draw any single step as SVG: record, plan, step number, size and theme go in, and a picture comes out, with and without a browser
2. Dots, lines, arrows and labels, with everything they can do
3. Colours by meaning, in light and dark, that differ in more than colour
4. Every drawn part carries its id and its values
5. Text from a paper or a model is always drawn as text

**Added, because the owner asked for it:** in a crowded map it wasn't clear which dot a letter belongs to. Every label has to be plainly beside its own dot.

## Current behavior

`arrange()` gives every shape and word its place, but not what a part means at a step. Only rough drawings exist, in one colour. A label may stand up to 9 pixels away from its dot, and another dot may be closer.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| One function for browser and server | The Reviewer looks at another picture than the owner |
| A form for each meaning | One man in twelve can't tell some of the colours apart |
| Ids and values in the picture | A check would have to guess from pixels what a dot stands for |
| Text as text | A paper with web code in its title runs that code in the app |
| Labels beside their own dot | "Checks N" lights up a dot, and the letter N seems to belong to another one |

## The concept

**Drawing is a function.** The same step gives the same picture, with nothing remembered from before. So any step can be drawn without playing the ones before it, and a saved picture can be compared letter by letter.

**A picture as data, before it is a file.** The code builds a small tree of elements. Text is a value in that tree, never a piece of code. Only one function turns the tree into a file, so there is one place where signs like `<` have to be written out. This is how web pages are kept safe from injected code too.

**Never by colour alone.** Accessibility rules ask for a second sign besides the colour. Here it's the form: hollow, ringed, full, with an eye, crossed out.

**Saved pictures as tests.** The first run saves a picture, and every later run compares with it. The weak point is that a person has to look when a saved picture changes on purpose.

**Usual mistakes:** building SVG by putting strings together all over the code. Letting a meaning live only in a colour. Making a ring for every active part when everything is active, which then says nothing.

## Decisions

### Where the meaning of a part is worked out
- **A, while drawing:** simple, but then a check that reads the list doesn't know it.
- **B, in the plain list that `arrange()` gives:** drawing and checking see the same.
- **Taken:** B, in `player/layout/looks.ts`.

### How a picture is made
- **A, React components:** natural in the app, but the server would need React too.
- **B, a small tree of our own:** about 40 lines, no package, works everywhere. The app shows the same tree on Day 12.
- **Taken:** B.

### Where a label goes
Any of 16 directions around its dot, always right next to it. No other dot may come within 3 pixels of being as close. It may cross a line if it must, because a light edge keeps the letters readable. If a map is too crowded for that, the dots get smaller first. After that, the layout says there's no room.

### Saved pictures: files or pixels
- **A, pictures of the screen in both browsers:** finds more, but they'd have to be made on GitHub, and every update of a browser changes them.
- **B, the SVG text:** exact and quick, and its changes can be read in a pull request.
- **Taken:** B, plus two tests in real browsers: every word stays in its place, and web code in a name never runs.

### Who does what
The timeline proposes subagents. Four kinds of parts that share one set of forms are a small piece of work, so the main agent did it all.

## Plan

- `player/layout/`: `looks.ts` is new, `labels.ts` is written again, and shapes carry their meaning and values
- `player/draw/`: `element.ts`, `theme.ts`, `parts.ts`, `draw.ts`
- `tests/draw/`: every part in every meaning, a sheet to look at, 16 saved pictures
- `tests/screens/drawing.spec.ts`

No new packages, no live requests.

## UI integration

Nothing to see in the app yet. The visual screen comes on Day 12 and shows these pictures.

## Verification

The shortest route draws its first, middle and last step correctly.

## Outcome

| What | Result |
| --- | --- |
| Shortest route | Right at the first, middle and last step, at both sizes, in light and dark. In the middle step A\* has arrived, and Dijkstra is still searching the other way |
| Labels | In all 3,340 random pictures and all known concepts, every label is clearly closer to its own dot than to any other. No picture is refused that fitted before |
| Meanings | Five, each with its own colour and its own form for dots, lines, both kinds of arrows and labels |
| Contrast | Every part at least 3 to 1 against its ground, every word at least 4.5 to 1, in both themes |
| Web code in a name | Shows up as plain letters |

**Look at them:** `node tests/draw/sheet.ts <folder>`.

**Found while looking:** with a ring around every active bird, a flock became a heap of circles. The ring is now left out when all parts of a kind are active at once.

**What "can do" means today:** a line that is half there, an arrow on its way and a part that fades can be drawn, and tests check them. Day 11 makes them move.

**Moved to another day:** nothing.
