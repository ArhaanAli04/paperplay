# How PaperPlay looks

The look is called Night. The owner chose it on Dec 31, 2026, and said yes to every screen in it. It holds for each screen that is still to come, on phone and laptop. A screen that only works isn't finished.

## The idea

**It's dark, and the method is the only light.** The light is orange while something works, and blue once it's found. Nothing else has a colour, and nothing else shines.

**A few hundred grains of dust run through the whole app.** They are the letters that you type, then the papers, the lines of code, the tests, and at last the parts of the visual. So one screen becomes the next, and nothing is only decoration.

**Whoever acts speaks in the same way.** A name, one huge number, one small line that says what is counted, and one sentence. That goes for an approach in a visual, and for each of the six agents.

## The rules

| What | How |
| --- | --- |
| Colours | Page `#0b0d0e`, words `#f3f5f1`, quiet words `#98a19d`, large names that aren't chosen `#66706c`. Light: `#ff8f52` while it works, `#9db8ff` once it's found |
| Light and dark mode | Always dark, also when the phone is in light mode |
| Names | Archivo, as wide as it gets (125), weight 750, letters close together |
| Numbers | Archivo, as narrow as it gets (62), weight 780, as large as the room allows |
| Other words | Archivo, usual width, 13 to 20 pixels |
| Words inside a picture | Inter, because the server and the layouts know how wide each letter is |
| Main button | One on a page: white, black letters, corners of 16 pixels. "Play" is the only round one |
| Other buttons | A sign without a frame, in a field of at least 44 by 44 pixels, with a name for people who can't see it. If it needs words, they stand in a thin frame, class `ring` |
| Frames, shadows, cards | None. Space and size do that work. Only the sheet with the papers has a ground of its own, `#171b1c` |
| Text | As little as possible. If a picture or a number can say it, no sentence does. No text explains the screen itself |
| Place | On the phone, whatever you press is at the bottom, near your thumb. On the laptop, the picture gets the room, and the words stand at its side or under it |

## Movement

- Things move to say where they come from: a picture flies from the start page into its place, and the dust of one visual becomes the next one.
- Nothing moves for its own sake. While a visual plays, only its parts, its numbers and the line of time change, and no word pushes anything away.
- Each frame changes only transforms, opacity or a canvas. No blur and no filter, because they are slow on phones.
- With "reduce motion", nothing flies, no dust shows, and a visual waits for Play.

## Every screen has to pass this

1. Its pictures were looked at, at 390 by 844 and 1366 by 768, and it doesn't look like a template.
2. No words lie on a picture or on each other, with one to four approaches, at every step (`tests/screens/visual.spec.ts`).
3. Small words have a contrast of at least 4.5, large ones of at least 3.
4. It works with a finger, a mouse and the keyboard, and everything on it has a name.
5. It also works in a low window. If something doesn't fit, the page scrolls, and the buttons stay.
6. Loading, empty and error look like the rest: one large sentence, and at most one button.

## Where it is

| What | File |
| --- | --- |
| Colours, letters, buttons | `app/src/look/look.css` |
| Signs | `app/src/look/Icon.tsx` |
| The dust, and how it becomes a picture | `app/src/look/dust.ts`, `app/src/look/formations.ts`, and `app/src/visual/carry.ts` for the way into the code and back |
| A picture that flies to its place | `app/src/look/fly.ts` |
| The colours of a picture, and its light | `player/draw/theme.ts`, `player/draw/light.ts` |
| Start, and messages | `app/src/home/stage.ts`, `app/src/public/ListPage.tsx`, `app/src/pages.css` |
| The visual, with its controls and papers | `app/src/visual/` |

## The screens that come later

Their design is ready, and isn't in the app before it works. It runs as a page to tap through: `npm run gallery`, then `night.html`. `night.html?screen=4&at=4.6` opens one screen at one second. The pictures are in `docs/design/`.

Take the layout, the sizes, the words and the movement from there. The code around it is a sketch: it has no real data, so write the screen anew in React, with the files above. What it shows of papers, code, tries and counts is made up, and the app shows only what really happened.

| Day | Screen | Design | Pictures |
| --- | --- | --- | --- |
| 22 | Login, and the first start with nothing saved | `login` and `first` in `tests/gallery/night/start.ts` | `login`, `first` |
| 23 | Working: one agent at a time fills the screen, with its name, number and sentence. The dust does what the agent does | `working` in `night/work.ts`, forms in `night/formations.ts` | `finder` to `reviewer` |
| 24 | The Builders and the Checker, one column of code for each approach | `writing` and `testing` in `night/formations.ts` | `builders`, `checker` |
| 30 | Home with your own saved visuals, as huge names | Already in the app: `ListPage.tsx`. Deleting has no design yet | `home` |
| 34 | The bar "Type a concept", and typing, where the letters are made of dust | `home` and `typing` in `night/start.ts` | `home`, `typing` |
| 35 | Can't draw this: one sentence, and one concept to try instead | `cannot` in `night/start.ts` | `cannot` |
| 36 | Your check: every approach that was found stands in one list, and a tap takes it in or out, up to four. So "remove" and "swap" are the same tap | `check` in `night/work.ts` | `check` |
| 37 | Compare, on a visual with one approach | In `night/watch.ts` | `one` |
| 39 | The paper sign in the bar on Home | `home` in `night/start.ts` | `home` |
| 40, 41 | Your example: not a screen of its own. "Try yours" stands on the visual, its parts can be dragged there, and the numbers change while you drag | In `night/watch.ts`, with the rings to drag | `example` |

A picture is called `<name>-phone.png` or `<name>-laptop.png`.
