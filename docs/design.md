# How PaperPlay looks

The look is Night, in the way of Apple's own apps. The owner chose Night on Dec 31, 2026, and later that day the Apple-like version of it, with round numbers. On Jan 2, 2027, the owner added that the agents have to lead their screens, and chose all four ideas for that. It holds for each screen that is still to come, on phone and laptop. A screen that only works isn't finished.

## The idea

**It's dark, and the method is the only light.** The light is orange while something works, and blue once it's found. Nothing else has a colour, and nothing else shines.

**The content fills the screen, and the controls float over it as glass.** Everything can be touched: a card opens into its visual, a visual is pulled down and becomes its card again, and a button gives way under the finger.

**A few hundred grains of dust show the agents' work.** They are the letters that you type, then the papers, the lines of code, the tests, and at last the parts of the visual. In a visual, they turn the pictures into their code and back.

**The agents lead their screens.** Whoever looks sees six agents at work, and not a progress bar: who hands the work to whom, what comes back, the real code, the real tests, the real drawings, and a log of it all. Each of these things comes from the run itself. What a run doesn't have is left out, and nothing is ever made up or rounded up to look better. The owner's rule for the finished app, of Jan 2, 2027: the data has to be real and belong to the concept, and may not be any random static data. Until Day 36, stand-ins with prepared data play some of the agents, and their sentences say so. Days 36 and 38 check that none of it is left.

**Whoever acts speaks in the same way.** A name, one number, one small line that says what is counted, and one sentence. That goes for an approach in a visual, and for each of the six agents. Only in a visual is the number huge.

## The rules

| What | How |
| --- | --- |
| Colours | Page `#0b0d0e`, cards `#15181a`, words white, quiet words `#9aa1a6`. Light: `#ff8f52` while it works, `#9db8ff` once it's found |
| Light and dark mode | Always dark, also when the phone is in light mode |
| Letters | `--letters`: San Francisco on Apple's devices, and Inter on all others. Never `system-ui`, which would be Segoe on Windows. Apple's letters may not be sent along with a website, so they're only named |
| Numbers | `--digits-font`, weight 700. Huge only inside a visual, and there as large as the room allows. Everywhere else `--number`: 52 pixels on the phone and 72 on the laptop, with what it counts beside it. That goes for all six agents, the settings, and every screen that is still to come. The owner found larger ones too big. They're round in Safari, and plain Inter anywhere else |
| Code and exact values | `--code`: the device's own letters for code, and JetBrains Mono where it has none. For code, the log, and the one small line of 13 pixels under an agent's sentence. Never for a sentence, a name or a button |
| Sizes | Large name of a page 34 pixels, name of a card 28, of an approach 20, words 17, quiet words 15 and 13. Weights are 400, 600 and 700. Larger on the laptop |
| Words inside a picture | Always Inter, because the server and the layouts know how wide each letter is |
| Glass | Class `glass`: only for what floats over the page and can be pressed. A few still pieces on a screen, never a piece on another one, and never under text that is read |
| Main button | One on a page: class `solid`, a white capsule with black words |
| Other buttons | A sign of `Icon.tsx` in a field of at least 44 by 44 pixels, with a name for people who can't see it. What belongs together shares one piece of glass |
| Signs | Drawn here, with round ends. Apple's own signs may not be used on a website |
| Cards | For something that opens. Corners of 32 pixels, no frame and no shadow, and its picture is the largest thing on it |
| Sheets | For something short beside the screen, such as the papers. It floats 8 pixels inside the edge, with corners of 38 pixels, and is pulled down to close it. On the laptop, it stands in the middle. The log, the code and the facts hang at the upper right there, under the button that opens them, so the work stays in sight |
| Switches | A capsule that is white when it's on, and has no colour. It turns once the server has it, and not when it's pressed |
| Lists | Rows on a ground of their own with corners of 24 pixels, a hairline between them, and the whole row can be pressed |
| Text | As little as possible. If a picture or a number can say it, no sentence does. No text explains the screen itself. On the agents' screens, more is welcome if it's their real work: code, a complaint, a log line |
| Handoffs | The six are round points on a line, each with a sign of its own: blue once it's done, orange and glowing while it works. A light runs along the line when one hands its work on. It runs back over an arc when something is sent back, and the arc stays |
| Work sent back | Orange, with the exact words of whoever sent it back. What a new version changed: the old row orange, the new one blue |
| Place | On the phone, whatever you press is at the bottom, near your thumb. On the laptop, the picture gets the room, and the words stand at its side or under it |

## Movement

- Things move to say where they come from: a card grows into its visual, and shrinks back into its place.
- It slows down as a spring does. `CALM` is for large things, `SOFT` for small ones. Nothing swings more than once.
- A finger leads: what is pulled follows it, goes back if it wasn't far enough, and can be caught on its way.
- What is deleted shrinks away where it stands, and the others glide into its place. A new card comes the same way.
- Nothing moves for its own sake. While a visual plays, only its parts, its numbers and the line of time change, and no word pushes anything away.
- Each frame changes only transforms, opacity, a clip or a canvas.
- Glass costs work only while something moves behind it. So a visual pauses while a sheet is open, and glass never lies over a picture that plays. The bar on the start page is the one exception, and stays small.
- With "reduce motion", nothing flies, no dust shows, and a visual waits for Play.
- Where a device can't blur, or its owner wants less transparency, glass gets a ground that is dark enough to read on.

## Every screen has to pass this

1. Its pictures were looked at, at 390 by 844 and 1366 by 768, and it doesn't look like a template.
2. No words lie on a picture or on each other, with one to four approaches, at every step (`tests/screens/visual.spec.ts`).
3. Small words have a contrast of at least 4.5, large ones of at least 3, also on a card and on glass.
4. It works with a finger, a mouse and the keyboard, and everything on it has a name. Whatever a finger can pull has a button too.
5. It also works in a low window. If something doesn't fit, the page scrolls, and the buttons stay.
6. Loading, empty and error look like the rest: one large sentence in the middle, and at most one button.
7. On a slow phone, it moves as smoothly as a film (`tests/screens/flock.speed.ts`).

The browsers on GitHub don't show everything: Safari's own blur is missing there, and so are Apple's letters. So a new piece of glass has to read well without the blur, and is looked at on a real iPhone.

## Where it is

| What | File |
| --- | --- |
| Colours, letters, glass, buttons | `app/src/look/look.css` |
| Signs | `app/src/look/Icon.tsx` |
| Springs, pulling something down, and buttons that give way | `app/src/look/spring.ts`, `pull.ts`, `press.ts` |
| A card that opens into a page, and a page that becomes its card again | `app/src/look/fly.ts` |
| The dust, and how it becomes a picture | `app/src/look/dust.ts`, `app/src/look/formations.ts`, and `app/src/visual/carry.ts` for the way into the code and back |
| The colours of a picture, and its light | `player/draw/theme.ts`, `player/draw/light.ts` |
| Start with its cards, and messages | `app/src/mine/ListPage.tsx`, `app/src/home/play.ts`, `app/src/pages.css` |
| The login and a first start | `app/src/login/Opening.tsx`, with the dust behind the name |
| The visual, with its controls | `app/src/visual/` |
| A sheet | `app/src/look/useSheet.ts`. The papers are in `app/src/visual/Papers.tsx`, and the small one of a card in `app/src/mine/Delete.tsx` |
| A long press, which a right click and the keyboard can do too | `app/src/look/hold.ts` |
| The six agents as points, and the light between them | `app/src/agents/graph.ts`, `Hands.tsx` |
| The code as it's written, and what a new version changed | `app/src/agents/Panes.tsx`, `Code.tsx`, `diff.ts` |
| The drawing that comes out of the dust, the Reviewer's pictures, and the drawings that came back | `app/src/agents/Drawn.tsx`, `Tries.tsx` |
| The log, the code and the facts on their sheet, and every word in them | `app/src/agents/Tech.tsx`, `log.ts` |
| A switch, a choice in steps, and a number as a field of grains | `app/src/settings/` |

## The screens that come later

Two pages show them, with `npm run gallery`:

- `night.html` has every screen, in the first version of Night. **Its layout, its words, and what the dust does still hold.** `night.html?screen=4&at=4.6` opens one screen at one second. Its pictures are in `docs/design/`.
- `apple.html` has the two that change most in the new look: the bar on the start page, and the agents at work. `apple.html?screen=working-3&at=3.4` opens the fourth agent. Its pictures are `next-…` in `docs/pictures/day16c/`.

Their numbers are larger than the app's now: also for the Finder, the Decider, the Artist and the Reviewer, take `--number`. Where they differ, the rules on this page win: letters, numbers, buttons, cards, sheets and movement come from here, never from `night.html`. The code around both is a sketch: it has no real data, so write the screen anew in React, with the files above. What it shows of papers, code, tries and counts is made up, and the app shows only what really happened.

| Day | Screen | Take from Night | In the new look |
| --- | --- | --- | --- |
| 23 (in the app) | Working: one agent at a time fills the screen | `working` in `night/work.ts`, forms in `night/formations.ts`; `finder` to `reviewer` | `next-finder`, `next-checker`, `next-agents`: a cross on glass closes it. The six agents are one capsule of glass at the bottom that opens into a list, with a tick for each one that is done. Since the third design day, the handoffs are on that capsule while it's closed |
| 24 (in the app) | The Builders and the Checker, one column of code for each approach | `writing` and `testing` in `night/formations.ts`; `builders`, `checker` | As on Day 23. Since the third design day, the code itself is there to be read, and each dot of the Checker is one example, with a ring for a wrong one |
| 30 (in the app) | Home with your own saved visuals | | Cards, the newest one first. A long press or a right click opens a small sheet with Delete, which asks once. The card shrinks away, and the others move into its place |
| 34 | The bar “Type a concept”, and typing | `home`, `typing` in `night/start.ts` | `next-home`: a capsule of glass at the bottom, over the cards. It grows into the field, and the letters are made of dust |
| 34 | The Finder with real papers, and the log while it searches | `finder` | In the app already, for the papers that it brings. Each place where it looked becomes a line of the log, with how many papers came from there |
| 35 | Can't draw this | `cannot` in `night/start.ts` | A message as in the app: one large sentence in the middle, and one capsule with a concept to try instead. The button for the log, the code and the facts stays at the top, so it also says what the Finder found and what the Decider said |
| 36 | Your check: a tap takes an approach in or out, up to four | `check` in `night/work.ts` | One list on a ground of its own, with a round tick at the right of each row, and one white capsule under it. The handoffs stay in sight: the Decider is done, and nobody glows, because it's your turn |
| 37 | Compare, on a visual with one approach | `one` | The capsule “Compare” stands where “Run” is on the phone |
| 39 | The paper sign beside the bar | `home` | `next-home`: a round piece of glass beside the bar, for the file |
| 40, 41 | Your example, on the visual itself | `example` in `night/watch.ts` | “Try yours” is a capsule of glass. The rings to drag follow the finger, and give way like a button. Run and “Try yours” want the same place, so Day 40 decides |

A picture is called `<name>-phone.png` or `<name>-laptop.png`.
