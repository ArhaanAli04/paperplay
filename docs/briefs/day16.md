# Day 16: The same sandbox on the phone and laptop

Date: 2026-12-31 · Phase 4: Sandbox and Checker · Branch: `feature/day16-sandbox-browser`

## Scope

1. The same engine and the same rules in the browser, in a background worker that the page can stop at any moment
2. A button “Run it again”, which runs the method on this device and plays the new record
3. The engine is loaded only when it's needed, so the app opens as fast as before

**Added:** the light behind a picture that stands beside its words ended in a faint straight edge on a laptop. It's mended here.

## Current behavior

The app plays saved records. The code of each approach is in every visual, but nothing on the device can run it.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| The sandbox in the browser | On Days 40 and 41, your own example would need the server for every change, which sleeps, and the internet |
| The same record everywhere | A visual shows one thing on the laptop and another on the phone, and nobody knows which is right |
| “Run it again” | Nobody sees that the picture comes from code that really runs |

## The concept

**A worker is a second program beside the page.** While it computes, the page goes on. If it doesn't come back, the page ends it, and everything in it is gone.

**A wall that the browser keeps.** A site can send a rule with each of its files that says what this file may load. The worker's file gets a rule of its own: it may start its engine, and load or send nothing at all. So the page loads the engine and hands it over.

**Why the results are the same.** Phones and laptops have different engines for JavaScript, and those may round a sine differently. Here, all of them run QuickJS, the same file as on the server. So even the last digit is the same.

**Usual mistake:** running the code in the page itself, with a list of forbidden names. Then an endless loop freezes the app, and the code can read what the page can.

## Decisions

### How is time limited in a browser?
- **A, 2 seconds like on the server.** But a browser says only how much time passed, not how long the processor worked. Code that's fine on the server would fail on a slow phone.
- **B, five times as much.** What runs here has passed on the server already.
- **Taken:** B, 10 seconds, and the page ends the worker after 15. All known methods take less than half a second.

### Where does the seed come from?
- **Taken:** the step record has one more entry, `seed`, the number that all random numbers of the run started from. Without it, nobody could run a saved visual again. It may be missing, and then it's 1.

### What does a person see?
- **A, a line such as “done in 38 ms”.** It says it, and nobody feels it.
- **B, the picture turns into its code.** The design of Night has this form already: the parts fall apart into dust, and the dust becomes the lines of the real code. A light runs through them, the number of recorded steps stands where the count was, and the lines become the picture again.
- **Taken:** B, in the way that everyone else speaks in this app: a name, one huge number, one small line, one sentence.

### Which number is shown?
- **A, the milliseconds of each approach.** Tried first, and wrong: Dijkstra took 28 and A\* 3, because the first one also starts the engine. In an app that compares, that's a false result.
- **B, the steps that each one recorded,** and one time for all of them together.
- **Taken:** B.

### Where does the button stand?
- **Taken:** at the right of the controls on the phone, near the thumb, and behind the step buttons on the laptop. It has a thin frame, as in the design. On Day 40, “Try yours” needs this place too.

### When is the engine loaded?
- **Taken:** at the first press, 236 KB. The service worker keeps it then, so from the second time on it works without the internet too.

## Plan

- `sandbox/browser/`: the worker, how it's built, and `runHere()`, the only way in
- `sandbox/bad-code.json`: Day 15's bad code in one list, for Python, Node and the browsers
- `app/src/visual/useRerun.ts` and `carry.ts`, and the form of code in `app/src/look/formations.ts`
- `app/public/_headers`, `app/src/offline/sw.ts`, and `tests/screens/sandbox.spec.ts`

## Verification

The server, a phone-sized Safari engine and a laptop Chrome give the same record, character for character, for all three concepts.

## Outcome

**They're the same, to the last character,** for all six methods, on six test machines. The test also starts the server's own process and compares with what it answers right then.

| Tried in both browsers | What happens |
| --- | --- |
| Day 15's 31 kinds of bad code | Each is stopped with the same reason as on the server, and good code runs right after it |
| Five endless loops at once | The page answers every click while they run, and each loop is stopped by itself |
| Stopping in the middle | The worker is gone at once |
| No internet at the first press | “No internet to run it.”, and the saved picture goes on |

| Change | Screen | What a person sees |
| --- | --- | --- |
| “Run it again” | Visual | The pictures become their code, run, show how many steps they recorded, and play from the start |
| “Stop” | Visual | Only if it takes longer than a moment |
| Any other button meanwhile | Visual | The picture is back at once |
| Less motion | Visual | The numbers and words change, and nothing flies |
| The light | Visual, on a laptop | It ends softly |

**Numbers:** on the test machines, a method takes 7 to 250 milliseconds. The app's code grew by 6 KB, and the engine isn't loaded before somebody presses the button.

**At the preview address,** the button works in a real browser. That's where the unfair times showed.

**Not checked:** a real iPhone.
