# Day 26: What it costs, and the switch

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day26-cost-and-switch`

## Scope

1. The three rules for when Haiku steps in: two broken answers in a row, the free requests are used up, or the table of models says that it does the job
2. A monthly limit and a switch, kept in the database and changed in the app
3. A Settings screen for phone and laptop: free requests left today, Haiku's month, the limit and the switch
4. Each run and each visual says if Haiku helped and what it cost
5. When the free requests are used up and paid use is off, the run waits and says when they come back

No AI requests today, free or paid. Everything is tested with saved and made-up answers.

## Current behavior

Since Day 18, the code has a limit in rupees that is zero, and nobody can set it. What a run has cost is in the log and nowhere else. A run stops for good once the free requests of the day are used up, and everything that was still open is lost.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| A switch on the server | Money is spent that the owner never agreed to |
| A limit that is read before each request | Two runs at once, or a loop at night, spend it twice |
| Waiting | On every busy day, a half-finished run has to begin again, and pays with more free requests |
| The cost on each run | “A few rupees” stays a guess |

## The concept

**A limit has to be checked before the money is spent, and by whoever spends it.** Most services only send a warning once it's gone. So each paid request first adds the most that it could cost to what was spent this month, and doesn't go out if that is above the limit. Nobody else can send one, so there's one place to get right.

**Usual mistakes:** a switch that only hides a button in the app. A limit that is read once at the start, so that switching it off doesn't stop what is running. Two requests that both see the last rupee and both spend it.

## Decisions

**1. Where are the switch and the limit?**
- A. In the server's settings on Render. Each change is a new start of the server, and the app can't show it.
- B. In the database, in a table with one row, read again before each paid request.
- **Taken:** B. If the database doesn't answer, nothing paid goes out. The table itself refuses a switch that is on without a limit, and a limit above ₹500.

**2. What is the limit at the beginning?**
- **Taken:** none, and the switch can't be turned on before one is chosen. What may be spent is the owner's own choice, so the app suggests nothing.

**3. What happens when the free requests are used up?**
- A. The run stops, and “Try again” begins a new one.
- B. It waits. All that was finished stays, and it goes on with the step that is open.
- **Taken:** B. They come back at midnight in London, which is 5:30 AM in India. The free server sleeps, so nothing happens on its own: the run goes on when the app is opened after that. The screen says exactly this. If paid use is switched on meanwhile, it goes on at once.

**4. Two cases of Day 18 also bring Haiku: an answer that was refused, and a model that can't be reached. Do they stay?**
- **Taken:** yes, for both are an answer that can't be used. Like all others, they only count with paid use on.

**5. What if the table says Haiku, and paid use is off?**
- **Taken:** the free model does it. The table says who is best, and the switch says what's allowed.

**6. Where does a visual say what it cost?**
- **Taken:** on the finished run, and later on the sheet with its papers, as one quiet line. The three visuals of the trial have no such line, because nobody counted for them. From Day 30 on, a saved visual takes its cost along.

## UI integration

- **Settings,** behind the new sign at the top of the start page. Two numbers, one grain for each free request of the day, and a bar for the month. On the laptop, both stand side by side. The switch turns only once the server has it.
- **The numbers** were as large as an agent's at first. The owner found them too big, so they're 52 pixels on the phone and 72 on the laptop now. After a look at a sketch, the owner chose the same for all agents' screens.
- **Waiting,** as the agents' screen with the hours to go, and a way to the settings.
