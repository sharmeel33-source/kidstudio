# Connect Instagram (post straight from the Marketing page)

Status (25 Dec 2026): the code is written and pushed, **switched off, and NOT tested against the real Instagram**. I could not
create a Meta app or use your Instagram. The button label names below come from Meta's documentation and may have moved; if a
name differs, look for the closest one.

What it does: on **Marketing**, the owner taps **Post to Instagram**, confirms, and the Square picture and caption are posted to the
business's own Instagram. Only the owner (`profiles.is_owner`) can post; other people who sign up cannot. Story-size pictures are
not posted (Instagram's feed rules); the Square one is.

What it costs: nothing. Meta's publishing API is free. Limit: 100 posts per 24 hours.

## Steps (one time, about 20 minutes)

1. **Instagram account type.** In the Instagram app: Settings → Account type and tools → switch to a **Professional account**
   (Business or Creator). A personal account cannot post through the API.
2. **Make a Meta app.** Go to developers.facebook.com, log in, **My Apps → Create App**, choose the use case
   **"Manage messaging and content on Instagram"**, app type **Business**. Name it e.g. "KIDSTUDIO".
3. **Get your token.** In the app: **Instagram → API setup with Instagram login**. Under "Generate access tokens" click
   **Add account**, log in with your business Instagram, then **Generate token**. The permissions needed are
   `instagram_business_basic` and `instagram_business_content_publish`. Copy the token (a long text). Do not share it.
   Because the Instagram account is your own, Meta's **App Review is not needed** for this.
4. **Store it safely.** Supabase → **Edge Functions → Secrets** → add `IG_ACCESS_TOKEN` = the token.
   (Optional: `IG_USER_ID` = your Instagram ID shown on the same Meta page; without it the function uses "me".)
5. **Redeploy the function.** Edge Functions → ai-advisor → Code → paste all of `supabase/functions/ai-advisor/index.ts` → Deploy.
6. **Switch the button on.** Cloudflare → your project → Settings → Variables → build variable `VITE_ENABLE_INSTAGRAM` = `yes`, then redeploy.
7. **Try it.** Marketing → pick a design → **Connect / check Instagram**. It should say "Connected as @yourname".
   Post once and look at Instagram. If something fails the app shows Instagram's own message and nothing is posted twice.

## Things to know

- The token lasts **60 days**. Generate a new one the same way (step 3) and replace the secret (step 4). Automatic renewal is not built.
- The picture is parked for a few seconds in a public storage bucket called `marketing-posts` (Instagram fetches it from a web
  address) and deleted right after. The function creates the bucket itself; no SQL is needed.
- Instagram may show a "Page Publishing Authorization" request if the linked Facebook Page needs it. Complete it if asked.
- Remove the secret `IG_ACCESS_TOKEN` (or the Cloudflare variable) to switch posting off again.
