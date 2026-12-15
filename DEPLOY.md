# Deploying KIDSTUDIO AI (launch checklist)

Everything here is free. Do the steps in order. Nothing secret goes in the code or in git.

## 0. What is already in the project
- `public/_redirects`: makes refreshing any page (e.g. `/fabrics`) work instead of showing a 404.
- `public/_headers`: safe browser headers and caching.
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
1. Cloudflare dashboard > Turnstile > Add widget. Name: KIDSTUDIO. Hostnames: add your Pages address
   (e.g. `kidstudio.pages.dev`; add your own domain later) and `localhost` if you want to test at home.
   Widget mode: Managed.
2. You get a SITE key (public) and a SECRET key (private).
3. Secret key goes ONLY into Supabase: Authentication > Attack Protection (older name: Settings > Bot and Abuse Protection)
   > turn on "Enable CAPTCHA protection" > provider "Cloudflare Turnstile" > paste the secret key > Save.
4. The site key goes into the Pages environment variable `VITE_TURNSTILE_SITE_KEY` (step 3).
   Important: turn the Supabase CAPTCHA on only AFTER the deployed app has the site key, otherwise nobody can sign in.
   For local work leave `VITE_TURNSTILE_SITE_KEY` empty AND leave Supabase CAPTCHA off, or add the key to `.env.local` too.

## 3. Cloudflare Pages (hosting)
1. Push the project to GitHub (it already is).
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repository.
3. Build settings: Framework preset "None" (or Vite). Build command `npm run build`. Output directory `dist`.
4. Environment variables (Settings > Environment variables, for Production):
   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | your Supabase project URL (Settings > API) |
   | `VITE_SUPABASE_ANON_KEY` | the `anon` public key (NOT the service_role key) |
   | `VITE_TURNSTILE_SITE_KEY` | the Turnstile SITE key |
   | `NODE_VERSION` | `22` (only if the build complains about Node) |
   These three `VITE_` values are public by design. Never put the Supabase service key, Gemini key or Turnstile secret here.
5. Save and Deploy. You get an address like `https://kidstudio.pages.dev`. Variables are read at build time,
   so after changing one, redeploy.

## 4. Tell Supabase the live address (or sign-in links will go to the wrong place)
Authentication > URL Configuration: Site URL = your Pages address. Add it to Redirect URLs too
(keep `http://localhost:5173` there for home testing).

## 5. Test the live app
- Open the address on your phone: the sign-in page shows the security check and the AI note.
- Sign in with the email link. Refresh on `/fabrics`: it must NOT show a 404.
- Fabrics: add a fabric. Studio: open the 3D shirt (check it looks right), try an AI button
  (with no per-user limit there is no "left today" counter).
- Install to the home screen (Chrome menu > Add to Home screen).

## 6. Later
- Own domain: Pages > Custom domains; add it to the Turnstile hostnames and Supabase URLs.
- Check Supabase's email sending limit (the free built-in sender is slow and limited): set up your own SMTP when real users arrive.
