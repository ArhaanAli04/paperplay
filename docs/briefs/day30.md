# Day 30: Saving and opening visuals

Date: 2027-01-02 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day30-saved-visuals`

## Scope

1. A finished run makes a visual of its own, from what its agents handed on and nothing else
2. The small Cloudflare service lists, opens, saves and deletes visuals. Only the agent server may save, with `VISUALS_SAVE_KEY`, and only the owner does the rest
3. A saved visual plays without the agent server and the database
4. Home shows the owner's own visuals first. A long press or a right click offers Delete, which asks once
5. The owner's rule on real data goes into the timeline and `docs/design.md`, with a check on Days 36 and 38

**From earlier days:** the form of a visual and its checks (Day 7), the service and the login (Days 14 and 22), the run and its tables (Days 21 and 23), and Home with its cards (the second design day).

## Current behavior

Every run opens the same prepared visual. Home shows three visuals that are files of the build, and nothing can be added or taken away.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| A visual from the run itself | The owner watches six agents work, and then sees something that they didn't make |
| A store that never sleeps | Each visual would take a minute to open, until the free server is awake |
| A key that only saves | Whoever got into the agent server would have the owner's whole Cloudflare account |
| A mark for what was deleted | A server that wakes up later would bring it back |

## The concept

**Two places with two jobs.** The database on Neon knows how a visual was made. The store at Cloudflare has the finished thing, and hands it out in an instant all over the world. The price is that it isn't the same everywhere at once: something new can take a minute to show up, and something deleted can stay as long.

**Eventually consistent, and what to do about it.** The app doesn't wait for the store. Whoever has just made or deleted something knows it for sure, so that one is asked first: the agent server for a new visual, and the device itself for a deleted one. After five minutes, only the store counts.

**Usual mistakes:** making the run wait until the store has it, so that a hiccup at Cloudflare spoils 30 good AI requests. Giving the server the key of the whole account, because that's quicker to set up. Trusting the app to hide what it may not open.

## Decisions

**1. Where does the finished visual come from?** It's put together from the run's rows whenever somebody asks, and is the same each time. Writing it down once more would double the largest thing in a small free database.

**2. When is a run ready?** As soon as the visual passes the same checks as in the app. Saving comes after that, in the background: at once, after 5, 20 and 60 seconds, and at every start of the server.

**3. What's the name of a visual?** A part of the concept and eight letters of the run, such as `shortest-route-0c5b6f0e`. So two runs of the same concept are two visuals.

**4. One store or two?** One for the preview address and the real one, because there is one agent server. The deploy makes it the first time. If the key for Cloudflare may not do that, the app goes online all the same, and the log says which right is missing.

**5. What about the three first visuals?** They stay, at the end of the list, as files of the build. Deleting one leaves a mark in the store, like for any other.

**6. What if a visual is over 1 MB?** The size is known before the drawing begins, so the run stops there and says why, and no request is wasted. The service refuses it as well.

**7. How does somebody delete without a finger or a mouse?** With Delete on a chosen card, or with a button that only shows up when the keyboard gets to it. It's also there for whoever has the page read out.

## UI integration

- **Home:** the newest visual comes first. When one is deleted, its card shrinks away and the others move into place. With none left, one large sentence says what will be there.
- **The sheet:** the name of the visual, and Delete. Then “Delete it for good?” with one white button, and a way out below it. Without the internet, it says so and deletes nothing.
- **After a run:** “Watch it” opens the new visual from the agent server, and Home has it at once.

## What to watch

- Nobody has seen it with the real accounts yet. Until `VISUALS_SAVE_KEY` is set at Render and at Cloudflare, a new visual is only on the agent server.
- Papers without a year or a link can't be in a visual yet. arXiv and OpenAlex always have both. An uploaded PDF may not, so Day 39 has to change the form.

## Outcome

| Change | Screen | What a person sees |
| --- | --- | --- |
| Each run makes its own visual | Working, then the visual | “Watch it” opens what the six agents have just made |
| `GET /api/visuals` and `/api/visuals/<name>` | Home and the visual | Their own visuals, the newest first, also while the agent server is off |
| `DELETE /api/visuals/<name>` | Home, the small sheet | Delete, asked once, and the card shrinks away |
| `PUT /api/visuals/<name>` | None, it's for the agent server alone | |
| `GET /visuals` and `/visuals/<name>` on the agent server | Home and the visual | A new visual is there at once, and not after a minute |
| A visual over 1 MB | Working, “Stopped” | One sentence that says so, before the drawing begins |

- **Verify:** on the test copy, a whole run was killed in its middle and went on, its visual was in the store, opened while the agent server's container was off, and was deleted there. With the owner's real accounts and phone, this joins the owner's next look.
- **Tests from the timeline:** no token, somebody else's token, a wrong save key, a visual over 1 MB, and opening one while the server is off. All of them pass.
- **Numbers:** 574 tests of the server, 455 without a browser, 215 in real browsers on six machines, 0 AI requests, $0.
- **Found while looking at the pictures:** the sheet lay see-through over the glass button of the start page, so it's solid now. On an empty start page, the email stood behind that button.
- **Pictures:** `docs/pictures/day30/`, with `home-mine`, `home-many`, `home-none`, `home-delete` and `home-delete-sure` at both sizes.
