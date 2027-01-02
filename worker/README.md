# worker

The small Cloudflare service beside the app. Both are one project there: `wrangler.jsonc` sends the built app from `app/dist` along with it.

Cloudflare sends the app's files by itself. What isn't a file gets here:

- a page of the app: it gets the app, which knows its pages
- `/api/health`: says that it's there
- `/api/login`, `/api/session` and `/api/logout`: the sign-in, in `login.ts`. It talks to Neon Auth, so the app doesn't have to
- `/api/visuals`: lists the saved visuals, and with a name behind it, `GET` opens one and `DELETE` deletes it. In `visuals.ts`, and only for the owner
- `PUT /api/visuals/<name>`: saves one. That's for the agent server alone, which has a key of its own for it. The key opens nothing else
- every other call to `/api/`: refused, unless it has a good token with the owner's email
- `/visuals…`: refused. Those files are the first three visuals, and only the calls above give them out
- a file that doesn't exist: a plain “not there”

The visuals are in a store of Cloudflare's, which both addresses share. `scripts/send-app.sh` makes it the first time. What's new there can take a minute until it shows everywhere, and what was deleted leaves a small mark, so that nothing saves it again.

`NEON_AUTH_URL`, `ALLOWED_EMAIL` and `VISUALS_SAVE_KEY` are secrets at Cloudflare, for both addresses. Without the first two, nobody gets in, and without the last one, nothing is saved.

`npm run service` runs it here, after `npm run build`, with the stand-in of `npm run sign-in`. `deploy.yml` sends it online. Its store is a folder in `worker/.wrangler/` then.
