# player

The one piece of drawing code. It takes a step record and a drawing plan, and draws any step. The app and the Reviewer's checks use the same code.

It also holds the definitions of the step record and the drawing plan. Nobody copies those: the other folders use checkers made from them.

| File | Holds |
| --- | --- |
| `formats/definitions.json` | The one definition of the step record, the drawing plan and the finished visual |
| `formats/types.ts` | Made from it by `make.ts` |
| `formats/check.ts` | Checks a file, and whether a plan fits its records. `agents/paperplay_agents/formats.py` gives the same answers |
| `font/` | Inter in two weights, for the app (`.woff2`) and the server (`.otf`), with the width of every letter |
| `layout/arrange.ts` | Works out where every shape and every word goes, for a phone or a laptop, at any step. If something doesn't fit, it says what |
| `layout/places.ts` | The seven layouts |
| `layout/labels.ts` | Finds a place for each label |
| `layout/cut.ts` | The part of an approach's room that anything is ever drawn in, for a page that shows it as large as possible |
| `layout/sizes.ts` | How large everything is on the phone and on the laptop |
| `layout/looks.ts` | What each part means at each step, from the drawing plan |
| `draw/draw.ts` | Draws any step: plan, records, step number, size and theme go in, and a picture comes out |
| `draw/parts.ts` | How each part looks in each meaning. The table at its top lists all forms |
| `draw/theme.ts` | The colours. The app uses the dark ones, light is for pictures outside of it |
| `draw/light.ts` | The light around what a method looks at, and around what it has found |
| `draw/element.ts` | A picture as plain data, and as an SVG file |
| `draw/page.ts` | Puts a picture into a web page, and changes it into the next one |
| `draw/canvas.ts` | Paints the same picture on a canvas, for hundreds of moving parts |
| `server/draw.ts` | Draws pictures for the agent server |
| `review/expected.ts` | What has to be in the picture at each step, worked out from the record a second time, without the layout |
| `review/facts.ts` | Compares parts, names, colours, numbers and sentences with it |
| `review/places.ts` | Compares places, lengths, directions and moves with it |
| `review/room.ts` | Nothing leaves the picture, and nothing lies on anything else |
| `review/drawn.ts` | Reads the finished drawing back: the forms and the paints that really came out |
| `review/review.ts` | All of these at every step on both sizes, with each mistake named once |
| `server/review.ts` | The same for the agent server |
| `server/try.ts` | Tries a drawing plan at every step on both sizes, and says what doesn't fit and which kind of step nobody would see |
| `play/between.ts` | The picture between two steps: parts slide, appear and fade |
| `play/film.ts` | Any moment of a visual as a picture, and how fast it goes |
| `play/clock.ts` | Play, pause, step, restart and speed, without a screen |
| `play/player.ts` | Plays a visual in a web page, as one picture or one for each approach. Whoever has buttons calls it |

**Nothing in here may know a concept.** The app has to draw any of them, so a wall is solved with a better part or layout, never with a shape for one example.

Read part 4 of `PLAN.md`.
