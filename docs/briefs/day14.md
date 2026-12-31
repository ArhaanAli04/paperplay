# Day 14: The app goes live

Date: 2026-12-31 · Phase 3: Player · Branch: `feature/day14-app-live`

## Scope

1. The app on Cloudflare, sent there by GitHub: `develop` to a preview address, `main` to the real one
2. The app and the service in `worker/` are one project there, so its secret settings exist from today
3. It can be installed on the phone's Home Screen, with an icon and a name
4. Pages for anyone and pages of the owner are apart from the start. For now there's one public test page, with the three visuals of the trial
5. A visual that was opened before opens without the internet too

**Added:** the rest of Day 13, the measurement on Render itself. And a rule for how screens look, which the owner asked for. This day doesn't redesign anything.

## Current behavior

The visual screen is finished, but only a test page shows it. The app itself has only its name.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| A preview address | A mistake that only shows online is found on the real address |
| Public and private apart | On Day 22 the login has to be put around pages that were never meant to have one, and one gets forgotten |
| Copies of opened visuals | On a train, the app is an empty page |

## The concept

**Closed unless it's opened.** A page is private unless `pages.ts` names it as public, and a call to `/api/` is refused unless the service names it. So a forgotten entry hides something, and never shows it.

**Two kinds of copies.** The service worker keeps the app itself: its page, code, fonts and small pictures, all from one build. `saved.ts` keeps each visual that was opened. They're apart because the app changes with every release, and a visual doesn't.

**Usual mistakes:** a new version that takes the old one's files away while a page is still open. Here the new one waits until the old one is closed. And a copy that hides what's new: here the internet is always asked first, for four seconds at most.

## Decisions

### Who makes the service worker?
- **A, a package.** It can do much more than needed here, and brings hundreds of others along.
- **B, 70 lines of our own.** The build writes the list of its files into it.
- **Taken:** B.

### Where do the three visuals come from?
- **Taken:** the build makes them from the known concepts of Day 6, as complete, checked files in the format of Day 7. From Day 30 on, they come from the store. Until then nothing has to be saved anywhere.

### What answers when an address doesn't exist?
- **A, always the app.** Then a visual that's gone looks like a broken one.
- **B, the service decides.** Whoever opens a page gets the app, and whoever asks for a file gets a plain “not there”.
- **Taken:** B.

### May search engines list it?
- **Taken:** no, and no other page may show it in a frame. It's a test page.

## Plan

- `app/src/public/`, `app/src/mine/`, `app/src/pages.ts`, `app/src/offline/sw.ts`, `app/first-visuals.ts`, `app/public/`
- `worker/src/index.ts` and `worker/wrangler.jsonc`
- `scripts/send-app.sh`, the jobs `app` and `look` in `deploy.yml`, and `scripts/icons.py`
- New package: `wrangler`, Cloudflare's own tool. It also runs the app in the screen tests, just as Cloudflare does

## Verification

The screen tests pass against the preview address. The shortest route plays on the owner's phone and laptop, each in its own layout.

## Outcome

**It works at the preview address.** All 24 tests of the app pass there, at phone and laptop size: the list, playing to the end, back, opening by address, installing, and everything without the internet.

| Change | Screen | What a person sees |
| --- | --- | --- |
| The list | Home | The name, and three cards with a picture of the last step, the concept and its approaches |
| A visual by its address | Visual | The screen of Day 12, with an arrow back to the list |
| Without the internet | Both | The list, and every visual that was opened before. For another one: “There’s no internet, and this hasn’t been opened here before.”, and a button to try again |
| Something is wrong | Both | One plain line, and a button to try again |
| A page of the owner | Every other address | “This page needs a login, and there isn’t one yet.” |
| Installing | Home Screen | An icon with two ways to the same goal, and the name PaperPlay |

**Safety:** the page may load only what comes from its own address. The keys for Cloudflare are only in the step that sends the app, and the tests afterwards run without them.

**Pictures:** `docs/pictures/day14/`, with “home”, “watch-route” and “needs-login” new. They look plain on purpose: the Design day comes next.

**Left for the owner:** trying it on a real phone and laptop, and the release v0.2.0.

**Moved:** nothing.
