# Second design day: Apple-like, with round numbers

Date: 2026-12-31 · Phase 4: Sandbox and Checker · Branch: `feature/day16c-apple-look`

## Scope

The owner compared Night with an Apple-like version of it on a page of its own, and chose the second one, with round numbers. The theme stays as it is: the dark room, the orange and blue light, the dust and the moving pictures. Everything around them changes, in the screens that the app has. The timeline and `docs/design.md` say it for the later ones.

## Choices

| Question | Taken | Not taken, and why |
| --- | --- | --- |
| Letters | `-apple-system`, then Inter | Sending San Francisco along: Apple doesn't allow it. `system-ui`: it's Segoe on Windows |
| Where is glass? | On the buttons that float, and on the sheet | On cards and behind text: Apple advises against it, and every piece costs a phone work |
| Bending light at the edge of the glass | A bright line at two corners | A real bend: Safari can't do that with what lies behind an element |
| How a card opens | The visual is cut to the card and grows | The browser's own page transitions: they can't be caught or pulled with a finger |
| Pulling down | By finger and pen | By mouse too, as on the page for the choice: it marks words then |

## What the tests can't show

The browsers on GitHub have no Apple letters, and their Safari doesn't draw the blur. So everything has to read well without both, and the last look is on a real iPhone.
