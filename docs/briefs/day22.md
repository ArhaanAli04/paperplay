# Day 22: Login, for you only

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day22-login`

## Scope

1. The sign-in screen and the first start, in the look of `docs/design.md`, on phone and laptop
2. Sign in with Google through Neon Auth, with a token that lasts 15 minutes and is renewed quietly
3. Both servers check every call: the signature, the end, and the email. Everything but the sign-in is behind it
4. Only the app's own addresses may call the agent server
5. The test copy: the app, the agent server with Render's limits, and Postgres, with a sign-in of its own

The accounts aren't there yet. So all of it is tested with a stand-in for Neon and Google.

## Current behavior

Anybody can open the three visuals. The agent server answers only `/health`. There is no way to tell who asks.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| A check at every call | Somebody finds the server's address and uses up the month's AI requests |
| A check of the email | Anybody with a Google account can sign in at Neon, and gets a real token |
| The test copy | Nobody notices when a change opens a door, because no test can sign in as the owner |

## The concept

**A signed token.** Neon writes down who signed in and until when, and signs it with a key that only Neon has. Everybody can check the signature with a second key that is public. So both servers can tell who asks without asking Neon each time. The price: a token can't be taken back before its end, so it ends after 15 minutes.

**Who you are is not what you may do.** A good signature only says that it's really this person. If this person may come in is a second question, and here the answer is one email.

**Usual mistakes:** letting the token say how it wants to be checked. Trusting an email that nobody has checked. Hiding a button on the screen and leaving the call behind it open. Letting everybody in when a setting is missing.

## Decisions

**1. Who talks to Neon?**
- A. The app itself, as Neon's own package does. Its cookie then belongs to Neon's address, and Safari throws such cookies away. The sign-in would end with every start of the app.
- B. The service beside the app.
- **Taken:** B.

**2. Where does the token stay?**
- A. In the browser's storage, where it survives a restart, and any script that gets in can read it.
- B. In the app's memory. After a restart, the service gives a new one.
- **Taken:** B. The cookie behind it can't be read by any script.

**3. What does the app show while the service can't be asked?**
- **Taken:** everything that this device has a copy of. Only the service's own answer ends a sign-in, and not an error or a page of a hotel's network.

**4. What if nothing is set up yet?**
- **Taken:** nobody gets in, and the sign-in says so.

**5. How can a test sign in?**
- A. With a door in the real servers that only tests know. One day, somebody else knows it too.
- B. With the real servers, and a stand-in for Neon. The address of Neon is a setting anyway.
- **Taken:** B. The stand-in makes its key when it starts, and keeps it in its memory.

## UI integration

- **The sign-in:** the dust writes the name and lets it go again. One sentence in the middle, one white capsule at the bottom. The same place says what's wrong, in one sentence: no internet, another account, not set up yet.
- **The first start:** the same page with “Pick an idea, and watch how it works.” and “Start”. Once after each sign-in.
- **The start page:** the email and “Sign out” stand quietly at its end.

## Outcome

Pictures of every screen: `docs/pictures/day22/`. The new ones are `login`, `login-writes`, `login-stranger`, `login-closed`, `first` and `home-end`.

- **Nobody but the owner gets in.** No token, an old one, a changed one, a real one of somebody else, one whose email nobody has checked, and one with the key of another copy: both servers refuse each of them. In the test copy, the owner gets in, and a second person doesn't.
- The whole test copy starts in under 15 seconds and runs in the job `container` before every merge.
- **Four things that came up in testing:** whoever signed out while the app was just renewing its token was signed in again. A visual that was still loading while somebody signed out stayed in the app's memory. Too many questions at Neon would have signed the owner out. And on a phone with a wrong clock, the app would have asked for a new token at every call. All four are fixed.
- The files of the visuals can't be had by their address any more.
- More than 60 new tests.
- **Waits for the accounts:** signing in with the real Google account, and with a second one that has to stay out. That's Day 31.
