# worker

The small Cloudflare service beside the app. Both are one project there: `wrangler.jsonc` sends the built app from `app/dist` along with it.

Cloudflare sends the app's files by itself. What isn't a file gets here:

- a page of the app: it gets the app, which knows its pages
- `/api/health`: says that it's there
- `/api/login`, `/api/session` and `/api/logout`: the sign-in, in `login.ts`. It talks to Neon Auth, so the app doesn't have to
- every other call to `/api/`: refused, unless it has a good token with the owner's email
- `/visuals…`: refused. Those files are only for the call `/api/visuals`
- a file that doesn't exist: a plain “not there”

`NEON_AUTH_URL` and `ALLOWED_EMAIL` are secrets at Cloudflare, for both addresses. Without them, nobody gets in.

`npm run service` runs it here, after `npm run build`, with the stand-in of `npm run sign-in`. `deploy.yml` sends it online. From Day 30 on, it lists, opens, saves and deletes saved visuals, also while the agent server is asleep. Its calls are in part 5 of `PLAN.md`.
