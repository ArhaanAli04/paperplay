# player

The one piece of drawing code. It takes a step record and a drawing plan, and draws any step. The app and the Reviewer's checks use the same code.

It also holds the definitions of the step record and the drawing plan. Nobody copies those: the other folders use checkers made from them.

| File | Holds |
| --- | --- |
| `formats/definitions.json` | The one definition of the step record, the drawing plan and the finished visual |
| `formats/types.ts` | Made from it by `make.ts` |
| `formats/check.ts` | Checks a file, and whether a plan fits its records. `agents/paperplay_agents/formats.py` gives the same answers |

Read part 4 of `PLAN.md`. The drawing starts on Day 8.
