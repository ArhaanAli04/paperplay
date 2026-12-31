# Design day: One look for every screen

Date: 2026-12-31 · Phase 3: Player · Branch: `feature/day14b-design`

## Scope

First half: three clearly different looks, as pictures at phone and laptop size. The owner chooses one, or mixes parts. Second half: the chosen look goes into the app.

## The three looks

They show real visuals, drawn by the player, in `tests/gallery/looks.html`. None of it is in the app.

| Look | Idea | Letters | Colour | Time |
| --- | --- | --- | --- | --- |
| Figure | The page of a paper whose figures move | Source Serif 4, large and light | Black on white, with one marker pen | The marker fills a ruler |
| Night | A stage in the dark, where the method is the only light. The room is orange while it searches and blue once it's found | Host Grotesk, light | Near black. By day, a pale grey | A thin line with a light on it |
| Two sides | One approach on white, the other on black | Archivo, very wide for names and very narrow for numbers | Black and white only, so the colours of the meanings stand out | The line between the two sides |

**Recommended:** Two sides. Comparing is what the app does, and this is the only look that is made of it. Three or four approaches become a chessboard, and one fills the screen.

## What every look keeps

Very little text, a colour and a form for each meaning, “reduce motion”, free fonts, and no slow effects.

## Outcome

First half done. The choice is open.

## What was chosen, and the second round

The owner chose Night, with bold white letters for names and huge heavy numbers, and wants the screens themselves designed, not only the look.

- **One idea for every screen:** a few hundred grains of light. They are the letters you type, then the papers, the lines of code, the tests, and at last the parts of the visual. `tests/gallery/night/dust.ts` moves them, and `formations.ts` has every form.
- **One way to say things:** whoever acts has a name, one huge number, one small line and one sentence. That holds for the six agents and for the approaches.
- **One light:** orange while something works, blue once it's found. Nothing else shines.
- **Home:** a list of huge names. The one at the top plays above it. The bar to type stays at the thumb.
- **Your check:** every way that was found stands in one list, and a tap puts it in or takes it out. So nobody needs "swap" and "remove".
- **Your example:** isn't a screen of its own. The visual itself can be moved, and the numbers change while you drag.
- **Real in the design:** every visual, the five methods for the shortest route, dragging the start and the goal. **Made up:** the login, the papers, and what the agents say and count.
- **To decide with the owner:** the look stays dark when the phone is in light mode.

## The yes, and what went into the app

The owner said yes to all of it, the dark in light mode included.

- **In the app:** the start with the three visuals, the visual for one to four approaches, the papers in a sheet, all messages, the icon, and the colours for the Home Screen.
- **Not in the app:** the login, typing, the agents, your check, your example, Compare and "nothing to draw". Their design waits in `tests/gallery/night/`, and their days in `TIMELINE.md` have a line "Design".
- **The pictures stay the tested ones.** `arrange()` works out the same places as before, and the app cuts out the part of each approach that is drawn in. The words around it are part of the page now, so they can be as large as the room allows.
- **The server** still draws the whole picture with its words, because the Reviewer reads them there.
- **Left out on purpose:** dragging, although the design can do it. It needs the sandbox of Day 16 to be safe.
