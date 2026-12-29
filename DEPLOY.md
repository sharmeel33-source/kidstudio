# Deploying KIDSTUDIO AI (launch checklist)

**Status (16 Dec 2026): LIVE at https://kidstudio.sharmeel33.workers.dev** (Cloudflare Worker, builds and deploys automatically on every push to `main`).
Done: Worker deploy with SPA fallback, build variables, Turnstile widget + hostnames, Supabase CAPTCHA on, Supabase Site/Redirect URLs, sign-in tested
(emailed 6-digit code, also inside the iPhone home-screen app), **custom SMTP with Brevo set up and working** (the built-in sender had hit its rate limit, 429 on `/auth/v1/otp`).

Everything here is free. Do the steps in order. Nothing secret goes in the code or in git.

## 0. What is already in the project
- `wrangler.jsonc`: deploys the Vite build (`dist`) as a Cloudflare Worker with static assets. Its `not_found_handling: single-page-application` makes refreshing any page (e.g. `/fabrics`) work instead of showing a 404. (There is no `_redirects` file: a catch-all one is not needed and can clash with this.)
- `public/_headers`: safe browser headers and caching (supported by Workers static assets).
- `.node-version`: tells Cloudflare which Node to build with (22).
- `npm run build` passes and the output folder is `dist`.

## 1. Supabase (database, sign-in, AI function)
1. SQL Editor: if you have not yet, run `supabase/schema.sql` pieces you are missing, then run
   `supabase/launch-protection.sql` (new today: owner flag + "AI requests left").
2. Make yourself the owner: in the SQL Editor run (put YOUR email in):
   `update public.profiles set is_owner = true where id = (select id from auth.users where email = 'YOUR-EMAIL-HERE');`
   Sign in once first so your profile exists. (The owner flag only matters if you turn the per-user AI limit on.)
3. Redeploy the AI function: Edge Functions > ai-advisor > Code > paste `supabase/functions/ai-advisor/index.ts` > Deploy.
   The secrets (`GEMINI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) stay as they are.
   Optional secrets: `AI_DAILY_LIMIT` (the per-user limit is OFF unless you set this above 0),
   `AI_OWNER_DAILY_LIMIT` (default 200, only used when a per-user limit is on),
   `AI_TOTAL_DAILY_LIMIT` (default 100 for everyone together, always on; raise it if your small team needs more).
   Check `AI_BACKUP_ONLY` is NOT set.

## 2. Turnstile keys (free CAPTCHA on sign-in)
1. Cloudflare dashboard > Turnstile > Add widget. Name: KIDSTUDIO. Hostnames: add your Workers address
   (e.g. `kidstudio.YOUR-NAME.workers.dev`; add your own domain later) and `localhost` if you want to test at home.
   Widget mode: Managed.
2. You get a SITE key (public) and a SECRET key (private).
3. Secret key goes ONLY into Supabase: Authentication > Attack Protection (older name: Settings > Bot and Abuse Protection)
   > turn on "Enable CAPTCHA protection" > provider "Cloudflare Turnstile" > paste the secret key > Save.
4. The site key goes into the Cloudflare BUILD variable `VITE_TURNSTILE_SITE_KEY` (step 3).
   Important: turn the Supabase CAPTCHA on only AFTER the deployed app has the site key, otherwise nobody can sign in.
   For local work leave `VITE_TURNSTILE_SITE_KEY` empty AND leave Supabase CAPTCHA off, or add the key to `.env.local` too.

## 3. Cloudflare Workers (hosting)
Cloudflare now sets projects up as a Worker with "Workers Builds". That is what this project uses.
1. The project is on GitHub already. In the Cloudflare dashboard: Workers & Pages > Create > Import a repository > pick it.
2. Settings: Project name `kidstudio` (must match `name` in `wrangler.jsonc`), Build command `npm run build`,
   Deploy command `npx wrangler deploy`, Root directory empty.
3. Add the variables as BUILD variables: the Worker's Settings > Build > "Variables and secrets" (NOT the
   runtime "Variables and Secrets" at the top). The `VITE_` values are baked into the app while it builds,
   so runtime variables do nothing for them.
   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | your Supabase project URL (Settings > API) |
   | `VITE_SUPABASE_ANON_KEY` | the `anon` public key (NOT the service_role key) |
   | `VITE_TURNSTILE_SITE_KEY` | the Turnstile SITE key |
   | `NODE_VERSION` | `22` (only if the build complains about Node; `.node-version` already says 22) |
   These three `VITE_` values are public by design. Never put the Supabase service key, Gemini key or Turnstile secret anywhere in Cloudflare.
4. Save and deploy (or push a commit). You get an address like `https://kidstudio.YOUR-NAME.workers.dev`.
   After changing a build variable, trigger a new build (Deployments > Retry build, or push a commit).

## 4. Tell Supabase the live address (or sign-in links will go to the wrong place)
Authentication > URL Configuration: Site URL = your Workers address. Add it to Redirect URLs too
(keep `http://localhost:5173` there for home testing).

## 5. Test the live app
- Open the address on your phone: the sign-in page shows the security check and the AI note.
- Sign in with the 6-digit code from the email (there is no sign-in link). Refresh on `/fabrics`: it must NOT show a 404.
- Fabrics: add a fabric. Studio: open the 3D shirt (check it looks right), try an AI button
  (with no per-user limit there is no "left today" counter).
- Install to the home screen (Chrome menu > Add to Home screen).

## 6. Later
- Own domain: the Worker's Settings > Domains & Routes; add it to the Turnstile hostnames and Supabase URLs.
- **Custom SMTP: DONE (Brevo, working).** Sign-in emails now go through Brevo instead of Supabase's built-in sender (which allowed only a few emails an hour).
  The SMTP password is a secret: it lives only in Supabase (Authentication > Emails > SMTP), never in code or git.
  If emails ever stop arriving: check Brevo's daily sending limit and the sender address first, then Supabase > Authentication > Rate Limits.
- The sign-in email templates ("Magic Link" and "Confirm signup") must both hold the code, `{{ .Token }}`, and no link: the text is in `supabase/email-template.html`.

## 7. Account approval (in this order)
1. **Back up first.** Make a folder outside the repo. SQL Editor: run `scripts/export-tables.sql`, then
   Export > Download CSV into that folder. `node scripts/backup-supabase.mjs <folder>` for the pictures,
   then `node scripts/check-backup.mjs <folder>`. Go on only when it says `COMPLETE`.
2. SQL Editor: run `supabase/security-check.sql`; for any `false`, run that step of `security-hardening-2026-12-24.sql`.
3. SQL Editor: run `supabase/approval.sql`, then `supabase/approval-check.sql` (all `true`).
4. Brevo: make an API key. Supabase > Project Settings > API Keys: make a secret key named `kidstudio_functions`.
5. Edge Functions > Secrets: `ADMIN_EMAIL`, `BREVO_API_KEY`, `MAIL_FROM`, `SECRET_KEY_NAME` = `kidstudio_functions`.
6. Create the `accounts` function ("Verify JWT" off) and paste the new `ai-advisor` over the old one.
7. Use an AI button, then check the function's log says `database key in use: kidstudio_functions`.
   Only then delete the old secret key.
8. Deploy the website (merge to `main`).

Existing accounts stay approved. Mark the client later with the **Client** switch on the Admin page.
To undo the database rules: `supabase/approval-rollback.sql` (turn off new sign-ups first).
The per-user AI limit is now always on; `AI_OWNER_DAILY_LIMIT` is no longer used.
