# worker

The small Cloudflare service beside the app. Both are one project there: `wrangler.jsonc` sends the built app from `app/dist` along with it.

Cloudflare sends the app's files by itself. What isn't a file gets here:

- a page of the app: it gets the app, which knows its pages
- `/api/health`: says that it's there
- every other call to `/api/`: refused, until there's a login on Day 22
- a file that doesn't exist: a plain “not there”

`npm run service` runs it here, after `npm run build`. `deploy.yml` sends it online. From Day 30 on, it lists, opens, saves and deletes saved visuals, also while the agent server is asleep. Its calls are in part 5 of `PLAN.md`.
