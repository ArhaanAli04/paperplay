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
| `layout/sizes.ts` | How large everything is on the phone and on the laptop |

Read part 4 of `PLAN.md`. The drawing starts on Day 9.
