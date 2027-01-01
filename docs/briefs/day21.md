# Day 21: The database

Date: 2027-01-01 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day21-database`

## Scope

1. The six tables of `PLAN.md`, part 5, made by numbered steps that run by themselves when the server starts
2. LangGraph's own tables for saved progress
3. The request log of Day 18 moves into the database
4. After a pause, the first question is asked again instead of failing

The accounts aren't there yet. So everything is built and tested with the test copy: a real Postgres 17 that GitHub starts and throws away.

## Current behavior

The server forgets everything when it sleeps. The request log is a file, and Render deletes files with every restart.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Numbered steps | Somebody has to change tables by hand, and the test copy slowly becomes another database than the live one |
| Asking again | The first thing that happens after every pause is an error |
| The log in the database | The month's limit for paid requests starts at zero after every restart |

## The concept

**Migrations.** The tables change over the months, and the data in them stays. So each change is a file with a number, which runs once. The database itself remembers which ones it has had. A file that ran is never edited: whoever does that gets an error instead of two different databases.

**Asking twice without writing twice.** If a connection breaks, nobody knows if the last row arrived. Asking again could double it. So every row gets its id before it's sent, and “already there” counts as done. That property is called idempotent.

**Usual mistakes:** letting the database pick the id. Asking again after an error that will never go away, such as a typing mistake. Keeping a serverless database awake with a health check every few seconds.

## Decisions

**1. Which tool for the steps?**
- A. Alembic with SQLAlchemy. Made for many people and many databases, with two more packages in 512 MB.
- B. SQL files and forty lines of Python.
- **Taken:** B.

**2. When are the tables built?**
- A. Before the server answers anything. If Neon is away, Render restarts the server forever.
- B. Beside everything else, and again at the next question if it didn't work.
- **Taken:** B.

**3. What may `/health` ask?**
- **Taken:** nothing. Render calls it every few seconds, and a question to Neon each time would use up its 100 free hours. It only says what the server already knows: `ready`, `not ready` or `not set`.

**4. What happens to the requests of a deleted run?**
- **Taken:** they stay, because money that was spent still counts. Everything else goes with the run.

**5. Neon's address with a pooler, or without?**
- **Taken:** without, and if the other one is typed in, the server changes it. A lock that lasts as long as a connection doesn't work through a pooler, and one small server doesn't need it.

## UI integration

Backend only.

## Outcome

- Ten tables and the list of steps, built once. A second start changes nothing, and three servers that start at once don't get in each other's way.
- **A test found a real trap:** LangGraph builds an index in a way that waits for every open question, also for a second server that waits for its turn. Both would have waited for each other. Now the second one asks again and again instead of waiting in the database.
- In the container with Render's limits, the tables are ready as soon as the server is up. A row that was written before a restart is there afterwards.
- Memory: at most 326 of 512 MB, 6 more than before.
- 24 new tests.
- **Waits for the accounts:** the same check on Render with Neon. `/health` says `"database": "ready"` once `DATABASE_URL` is set there.
