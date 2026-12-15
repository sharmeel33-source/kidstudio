# KIDSTUDIO AI — Project Rules for Claude Code

> Read this file fully at the start of every session. Follow it strictly.

## 1. What we are building

KIDSTUDIO AI ("From fabric to finished fashion") is a premium web app for a kidswear
business owner. He photographs a new fabric in his shop, uploads his brand logo, builds a
boys' shirt, sees it as a rotatable 3D shirt made from his real fabric, gets smart advice on
where and how to print the logo, reviews a 9-size measurement chart, and downloads a
factory-ready tech pack PDF.

The primary user is a non-technical shop owner using a PHONE. Desktop is used for
detailed work. Everything must be simple, fast and feel premium.

Version 1 = boys' shirts only. The architecture must allow more garments later
(dresses, T-shirts, polos, shorts, trousers, jackets, baby wear, co-ord sets).

## 2. Tech stack (do not change without asking me)

- React + Vite + TypeScript (single-page app, no server rendering)
- Tailwind CSS + shadcn/ui + lucide-react icons
- Framer Motion for animations and page transitions
- React Router for navigation
- React Hook Form + Zod for forms and validation
- Three.js via @react-three/fiber + @react-three/drei for the 3D shirt
- Supabase (free tier): Postgres database, Auth, Storage
- @react-pdf/renderer for the tech pack PDF
- browser-image-compression for shrinking photos before upload
- vite-plugin-pwa so the app installs on a phone home screen
- Hosting: Cloudflare Workers with static assets (free; the dashboard now sets projects up this way). Build command `npm run build`, deploy command `npx wrangler deploy`, assets folder `dist`
- AI advisor: rules engine in our own code + Google Gemini API (free tier), with
  Cloudflare Workers AI (free plan) as the backup, called only from a Supabase Edge
  Function so no API key is ever in frontend code

Everything must stay on FREE tiers. Before adding any new package or service, tell me what
it is, why it is needed, its licence, and confirm it is free for commercial use.
Avoid AGPL/GPL-licensed libraries.

## 3. Design system — premium fashion studio

Feel: minimal, calm, expensive, like a high-end fashion studio. NOT a generic admin dashboard.

Colours (define as CSS variables / Tailwind theme tokens, never hardcode hex in components):
- background: #FAF7F2 (warm white)
- surface: #FFFFFF
- surface-muted: #F4EEE5
- beige: #E9DFD0
- border: #ECE4D8
- text: #2B2A28 (charcoal)
- text-muted: #7A746B
- accent: #C8743C (muted orange)
- accent-soft: #F3E7D9
- success: #5E8C61, warning: #D9A441, danger: #B4533C

Typography:
- Headings: "Lora" (serif), weight 600
- Body and UI: "DM Sans"
- Generous line height, clear hierarchy, never cramped

Style rules:
- Rounded corners (12–16px cards, full-round pills for tags)
- Soft shadows only, thin warm borders
- Lots of whitespace; large garment visuals are the hero of every screen
- Smooth, subtle Framer Motion transitions (fade/slide, 150–300ms); nothing flashy
- Skeleton loaders instead of spinners where possible
- Every action gives clear feedback (toast for success/error)
- Mobile-first: big tap targets (min 44px), bottom navigation on phones, sidebar on desktop
- Support light mode first; keep tokens ready for dark mode later

## 4. Golden rules (never break these)

1. AI NEVER invents garment measurements. All measurements come from the business's
   approved size chart and grading rules. Calculated values must be traceable to a base
   size + grading increment.
2. Every measurement has a status: draft, proposed or approved. Only approved values
   appear as final in the tech pack.
3. Missing or inconsistent measurements show a clear warning. Never fill them silently.
4. AI suggestions are only suggestions. Nothing changes until the user taps approve.
5. Logo sizes per garment size come from the business's placement standards table,
   not from AI guesses.
6. Never treat screen pixels as centimetres. Use a calibration system based on the
   garment template's real reference dimensions.
7. Fabric must be shown at real-world scale using the pattern repeat size (cm).
8. No secrets or API keys in frontend code. Use environment variables and Edge Functions.
9. Any example or placeholder data must be clearly labelled as example.
10. Build step by step. Never generate the whole app in one go.

## 5. Folder structure

```
src/
  app/            routes, layout, providers
  components/ui/  shadcn components
  components/     shared premium components (cards, headers, empty states)
  features/
    dashboard/
    fabrics/      upload, library, fabric scale
    logos/        upload, background removal, library
    garments/     garment templates + configuration (boys-shirt first)
    viewer3d/     3D scene, materials, logo decals
    advisor/      rules engine + AI suggestions
    sizing/       size charts, grading, validation, versions
    techpack/     technical drawings, BOM, PDF
    designs/      saved designs, statuses
  lib/            supabase client, utils, units (cm/inch), image helpers
  types/          shared TypeScript types
  styles/         global css, design tokens
public/
  models/         3D garment models (.glb)
  templates/      2D SVG garment flats
```

Each garment type is a self-contained module (template + options + measurement points),
so new garments can be added without touching existing ones.

## 6. Coding standards

- TypeScript strict mode, no `any` unless justified
- Small reusable components; business logic lives outside UI components
- Measurement and grading logic in pure functions with unit tests (Vitest)
- Zod schemas for every form and every database record
- Handle loading, empty and error states on every screen
- Compress images on the device before upload (target under ~300 KB)
- Keep the 3D viewer fast on mid-range phones
- After finishing each task: run `npm run build`, fix all errors, then summarise what
  changed and what I should test

## 7. Build phases (I may also call these "segments" — Segment 0 = Phase 0, etc.)

- [x] Phase 0 — Project setup, PWA, routing (deployed to Cloudflare on 15 Dec 2026, see sections 9 and 10)
- [x] Phase 1 — Design system, app shell (sidebar + mobile bottom nav), dashboard
- [x] Phase 2 — Supabase, login, fabric upload (camera, crop, compress, scale), logo upload (background removal), libraries
- [x] Phase 3 — 3D shirt viewer with real fabric texture at correct scale
- [x] Phase 4 — Shirt configuration + logo placement on 3D (drag, resize, cm readout, placement standards, production-method visuals)
- [ ] Phase 5 — AI logo advisor (rules engine + Gemini via Edge Function, approve flow).
      Stage 2 AI features done (section 9); only the "Ask KIDSTUDIO" chat is left (skipped for now)
- [ ] Phase 6 — Size chart engine (9 sizes, grading, validation, versions, cm/inch, compare)
- [ ] Phase 7 — Technical drawings, BOM, colorways, tech pack PDF, sharing
- [ ] Marketing kit — product photos rendered from our exact 3D shirt (studio, flat-lay,
      logo and button close-ups; square and story sizes), a "Share to Instagram" button
      (phone share sheet, caption copied). Later: optional AI background scenes (always
      labelled as AI) and direct Instagram posting via Meta's API
- [ ] Phase 8 — Design library + statuses, polish, testing with the real user

Update the checkboxes in this file when a phase is complete.

## 8. How to work with me

- I am not a professional developer. Explain steps simply when I need to do something
  outside the code (accounts, settings, deploying).
- I run `npm run dev` myself. NEVER start the dev server.
- Show me a short plan and wait for my OK before making changes.
- Ask me for real business data (size chart, placement standards, fabric photos) when
  a phase needs it. Never invent it.
- Work only on the current phase unless I say otherwise.

## 9. Current state (16 December 2026)

**The app is LIVE:** https://kidstudio.sharmeel33.workers.dev (a Cloudflare Worker with static assets; it
auto-deploys on every push to `main`). Turnstile hostnames and the Supabase URLs are set, CAPTCHA is on. Only a few
trusted people use it so far. Checks before every push: `npm run build` and `npm test` (211 tests). Don't start the
dev server. Commit and push after each step.

**Progress.** Phases 0-4 are done. Phase 5 is done except the skipped "Ask KIDSTUDIO" chat (Stage 2, features 1-5, tested
by me 9-10 Dec). Phase 6 (size chart engine) is in progress: 6a-6d done and tested (10-15 Dec: SQL + pure logic, chart
page `/sizes`, draft → proposed → approved with warnings ticked as seen, version history and compare, size chart picker on
the Shirt tab, "Choose a size chart"/"Switch" buttons in Ready for factory?, pocket ❌ clears only when the linked approved
chart has all four pocket points in every size, placement standards panel on the chart page; `sizing/link.ts`,
`StandardsPanel.tsx`). NEXT in Phase 6: 6e AI chart photo reader (the function needs redeploying).
Fabric upload fixes: Stage A done and tested (15 Dec: lighting keeps colours + Before/After, size sanity warnings, no
silent 10 cm ruler default, logo border-line cleanup, ruler-marks wording). Stage B (photo quality check,
`processing/quality.ts`, `editor/QualityNotice.tsx`; warnings only, Retake / Carry on anyway; the limits in `LIMITS` are
rules of thumb to tune with real photos) is built and live; I have not confirmed testing it.

**Sign-in is an emailed code only, no magic link (done and TESTED by me on the iPhone home-screen app, 16 Dec 2026).**
Why: on iPhone the installed home-screen app has storage apart from Safari and email links always open in Safari.
- `features/auth/LoginPage.tsx`: email → "Send code" → code box (numeric keyboard, `autocomplete="one-time-code"`, so iOS
  offers the code from Mail), "Resend code" with a 60 s cooldown (Supabase allows one email per address per minute),
  "Use a different email" (keeps the typed address). The box accepts 6 to 8 digits (Supabase "Email OTP Length" is set
  to 6; 7-8 only in case it is changed). Auto-check: autofill/paste of a whole code checks at once, a typed 6th/7th
  digit waits 700 ms for another digit, the 8th checks at once; the Sign in button always works from 6 digits.
- Pure helpers + tests: `features/auth/codeSignIn.ts` (cleaning, auto-check rule, cooldown, friendly error words). The
  "code sent" step is remembered in localStorage for an hour, because iOS may reload the app while the person is in Mail.
- `AuthProvider`: `sendEmailCode` (signInWithOtp, no redirect) and `verifyEmailCode` (verifyOtp, type 'email').
- Turnstile guards only the SENDING (a token works once, so every send and resend gets a fresh check; verifying needs
  none). If it cannot load there is a "Try again" button. It works inside the installed app.
- The session is kept (persistSession + autoRefreshToken in `lib/supabase.ts`; the app also asks the browser to keep its
  storage), so a device signs in rarely. Never turn on "Time-box user sessions" in Supabase.
- Supabase email templates: BOTH "Magic Link" (existing users) AND "Confirm signup" (a first-time sign-in) must hold
  `{{ .Token }}` and NO link. Both are updated (done by me, 16 Dec 2026). The text is the whole file
  `supabase/email-template.html`; subject "Your KIDSTUDIO sign-in code".

**New app updates reach phones reliably (16 Dec 2026).** The earlier "blank/odd" reports were partly an OLD CACHED VERSION
on the phone (PWA service worker). The service worker now takes over at once (`skipWaiting` + `clientsClaim` +
`cleanupOutdatedCaches` in `vite.config.ts`); `src/app/useAppUpdate.ts` checks for a new version when the app opens,
returns to the foreground, regains the network and every 30 minutes; `src/app/UpdatePrompt.tsx` shows "New version
available — tap to update" (reloads only when tapped, so unsaved work is never lost by surprise). A page that asks for a
file removed by a deploy reloads once by itself. `/models/*` is `no-cache` in `public/_headers`. If a phone looks stale,
tap the message or close and reopen the app.

**3D full screen on iPhone works (tested by me, 16 Dec 2026).** Close (X), Front/Back/Side/360 and Close-up stay
available; "Scale is an example only" is a small "Example scale" info chip. How it works and what not to change: see
"3D viewer on phones" below.

**New app icon (16 Dec 2026, approved by me).** Home screen / PWA icon: the real navy shirt on a deep terracotta gradient;
browser tab: a flat K. Details and how to regenerate: see "App icon" below. After an icon change phone users must delete
and re-add the home-screen app (phones cache the old icon).

**AFTER LAUNCH, TOP ITEM (more important now that every sign-in is an email):** set up custom SMTP (e.g. Resend or Brevo
free tier) in Supabase BEFORE inviting more users. Supabase's built-in email sender hit its rate limit (429 on
/auth/v1/otp), so sign-in emails stop arriving.
Also after launch, in this order of thinking: Stage C (plaid bands, show plan first), Stage D (AI pattern guide), 6e (AI
chart photo reader), Phase 7 (tech pack; do NOT wait for the real size chart: use "to be confirmed" placeholders, never
invented values, fill in later), marketing kit, more garments, Ask KIDSTUDIO chat, own domain.

### Done in Stage 1
- Buttons: colour (picker, swatches, match fabric), finish (matte, glossy, pearl, wood,
  metal), button thread colour.
- Pockets: none / one / two, plain or flap, optional flap button, topstitching colour,
  width, height and higher/lower sliders plus S/M/L.
- All of it is PREVIEW ONLY — not a factory spec.

### Stage 2, AI features (one at a time: show the plan first and wait for my OK)

Rules: AI only suggests, nothing changes until Apply; never invent measurements; cache
results; respect usage limits; same fallback chain; SQL with grants + RLS; tell me when
the function needs redeploying. Chat ("Ask KIDSTUDIO") is skipped for now.

DONE and tested (9 Dec 2026). No SQL was needed for any of them.
1. Fabric advisor (Fabrics page and studio Advice tab; `kind: 'fabric'`;
   `src/features/advisor/fabric.ts`). Pairings: at most 5 candidates, sent as one sheet of
   256 px thumbnails (keeps every request to two pictures for the Cloudflare backup).
   Only pairs the AI rates "good" are shown, each with a use; "no good match" is a normal
   answer. Without the AI no pairs are shown.
2. Button & colour advisor (studio Advice tab, shortcut in the Shirt tab's Buttons
   section; `kind: 'colours'`; `looks.ts`). 2-3 looks; the thread also stitches pockets;
   the logo's main colour changes only if "Also change logo colour" is ticked.
3. Label reader (editor's Details step and the fabric's pop-up; `kind: 'label'`;
   `src/features/fabrics/label/`). Optional crop first, its own consent (a label shows
   supplier and ref numbers), nothing is filled until tapped, typed values are replaced
   only with "Replace", and a width with no printed unit gets "inch"/"cm" buttons, never
   a guess.

4. DONE and tested 10 Dec 2026: "Buttons and pockets" group in "Ready for factory?"
   (`trimChecks()` in `rules.ts`, built in, no AI). Button colour not chosen, buttons
   blending into the fabric, hand-picked thread close to the button, button count to be
   confirmed (always warn), pocket on a non-plain fabric (pattern matching), and pocket
   size/position not set (FAIL whenever there are pockets). Logo crossing a pocket was
   already checked per logo. Topstitching blending in is not flagged (tone-on-tone is normal).
5. DONE and tested 10 Dec 2026 (writing polished the same day): Product description writer (studio "Describe" tab; `kind: 'description'`;
   `src/features/advisor/description.ts`, `DescriptionTab.tsx`). Simple and Premium tones
   from one request: a short catchy opening line (no claims), then 1-2 sentences weaving in
   cloth, collar, sleeves, pockets, buttons and logo method. The cloth is ONE "look"
   phrase with at most two colour words: the pattern words if known, else "plain sky blue"
   or "beige-and-grey pattern" (shades of one colour merged, never a list of palette
   names). Hashtags (on by default), "Use this"/"Replace my text", editable box,
   Copy, saved in `designs.description` / `description_tone`. Built-in text without AI.
   Only design data is sent (no fabric name, supplier, refs, sizes or pictures).
   - Claims filter `claims.ts` (copy in the function: keep both in step) drops any
     sentence/hashtag with numbers, sizes, ages, prices, measurements, certifications,
     origin, fibres or fabric qualities, unless the word is in the facts (brand,
     composition, GSM, pattern words).
   - Writing checks (`writingProblem()`, copy in the function): no sentence may list 4+
     details with commas, a set brand must be named in the text itself, and buttons are
     always plural (a flap's own button is fine). A failing tone gets the built-in text,
     and the app says which tone and why. Hashtags: at most 20 letters, no counts
     (#onechestpocket); the brand hashtag (spaces removed) always comes first, any length. "Write again" sends `fresh: true` (skips the saved
     answer, still counts towards the limit).
   - Pattern words: `fabrics.pattern_description`, a few words on how the pattern looks.
     "Refresh with AI" and "Edit" (`PatternWordsField.tsx`) on the fabric pop-up and the
     Describe tab; typed words must pass `cleanPattern()` (look only, no claims).
     The fabric advisor now returns it (`kind: 'fabric'` v3); otherwise `kind: 'pattern'`
     asks once from a 256 px thumbnail (`patternWords.ts`). Reset when the fabric picture
     changes. Plain fabrics are described by colour.
   - Brand name: `/settings` page (`src/features/settings/`), `profiles.brand_name`; empty
     = brand left out. Reuse it for the tech pack.

### Size charts (Phase 6, `src/features/sizing/`)
- Decisions (10 Dec 2026): sizes start as placeholders "Size 1"–"Size 9" (renamable);
  several named charts per garment; approval allowed once every warning is ticked as seen
  (missing values and bad names block); designs stay on their linked approved version and
  show ⚠️ with a Switch button when a newer one is approved.
- Charts start EMPTY. Values are stored in cm (`src/lib/units.ts`, 1 in = 2.54 cm); inches
  only for showing/typing. Default points: `garments/boys-shirt/measurements.ts` (names
  only; "how measured" starts empty). Pocket points clear the pocket ❌ in 6d.
- Tables `size_charts` + `size_chart_versions` (jsonb sizes/points/measurements/grading/
  acknowledged); `designs.size_chart_version_id`. SQL `supabase/phase6-size-charts.sql`.
  Approved versions can never change (RLS + trigger); proposed only changes status;
  draft → approved must pass proposed; a design may link only to an approved version.
- Every point needs a "how measured" note (⚠️ to check if empty). Ticks "seen" are stored as
  warning id + its cm wording (`ackKey`), so a changed warning must be ticked again.
  Proposing needs no ✕ warnings; approving needs every ⚠️ ticked. A new version is a draft
  copied from any version; only drafts can be thrown away.
- Grading (`grading.ts`): base size value + steps; calculated values carry a trace; typed
  values always win (difference → warning). Checks: `validate.ts`. Paste: `paste.ts`.
  Versions/compare: `versions.ts`.

### 3D shirt (modular model)
- `public/models/boys-shirt.glb`, built by `model-source/build_shirt.py` from
  `model-source/shirt-working.blend` (Blender).
- Options and part names: `src/features/garments/boys-shirt/config.ts`.
  - Always shown: `body_front_left`, `body_front_right`, `body_back`, `body_yoke`, `buttons_front`
  - Sleeves: `sleeve_full_*`, `sleeve_threequarter_*`, `sleeve_half_*` (`*` = left/right);
    full also uses `cuff_*` and `buttons_cuff_*`
  - Collar: `collar_mandarin` (the stand, used by both) + `buttons_collar_stand`;
    regular adds `collar_regular` + `buttons_collar_points`
- UVs are the sewing pattern in mm (`UV_UNIT_CM = 0.1`). Keep this when editing the model.
- Credits page `/about` (`src/features/about/AboutPage.tsx`): model by funlab117
  (Sketchfab), CC BY 4.0, modified. The licence requires this credit; never remove it.

### Fabric system (`src/features/fabrics/`)
- Editor: straighten (4 corners) → pattern repeat → real size → preview → details.
  Saved fabrics can be re-edited without re-uploading.
- **Clean pattern** (suggested for stripes, checks, plaids): redraws the tile from the
  detected bands and colours (`processing/structure.ts`); colours are adjustable.
- **Photo pattern** (prints): the real photo, lighting flattened (`processing/tile.ts`).
- Real size in cm comes ONLY from ruler taps or a typed number. NEVER guess it. If
  skipped, the scale is shown as "example only". Plain fabrics skip this step.
- A saved tile is exactly `crop_width_cm × crop_height_cm` and holds
  `repeats_x × repeats_y` repeats. Keep this true.

### Buttons and pockets (`garments/boys-shirt/trims.ts`)
- Pockets: none (default) / one (wearer's left) / two; plain (folded hem) or flap with an
  optional button. Button colour, finish, thread and pocket topstitching colour.
  Saved in columns on `designs` (schema.sql section 12). `trimList()` is for the tech
  pack BOM; button quantities stay "to be confirmed", never counted from the model.
- The app draws the pockets (`garments/boys-shirt/pocket.ts`) on the front panel's own
  pattern, so checks line up. Width, height and higher/lower (sliders, S/M/L) are saved
  per design (schema.sql section 13) as PREVIEW SETTINGS ONLY: always labelled "preview
  only — not a factory spec", never put in the tech pack or sent to the AI.
- The GLB holds only `buttons_flap_*` and `thread_*`; the app moves the flap buttons with
  the pocket (keep `build_shirt.py`'s flap constants in step with `pocket.ts`). Rebuild
  with `blender --background shirt-working.blend --python build_shirt.py -- --export`
  (inside `model-source/`), then check saved logo positions are unaffected.
- A new chest logo starts on the pocket; "Above pocket" moves it. Crossing a pocket
  edge, flap or hem warns, and the advisor never offers such a spot.

### App icon (16 Dec 2026)
- Home screen / PWA icon: the real navy shirt rendered in Blender on a deep terracotta gradient (`model-source/make_icon.py`
  option a, source scene `model-source/app-icon.blend`, renders `app-icon.png` and `app-icon-maskable.png`).
  Browser tab: a flat "K" (`public/favicon.svg`, outline from `model-source/k_path.py`) because a 3D render is not clear at 16 px.
- `model-source/make_icons.mjs` makes `public/favicon.ico` (16/32/48), `public/apple-touch-icon.png` (180, solid, no
  transparency: iOS turns transparent areas black), `public/icons/icon-192.png`, `icon-512.png` and `icon-maskable-512.png`
  (shirt smaller, inside Android's 80% safe circle). Manifest colours: theme and background `#C8743C`.
- After changing the icon: re-render, run `make_icons.mjs`, and tell phone users to reinstall the home-screen app (phones
  cache the old icon). Large option `.blend` files are NOT committed.

### 3D viewer on phones (16 Dec 2026)
- Full screen: small icon top right of the viewer (`ShirtViewer.tsx`). Uses the browser's Fullscreen
  API where it exists; on iPhone Safari (no element fullscreen) the viewer covers the screen, with a
  history entry so the browser's back button closes it. HOW (do not change lightly): the viewer is a React
  portal into one plain `host` DOM element; for full screen that same element is moved to `<body>` with
  `position:fixed; 100dvh` (so an animated page wrapper's transform cannot offset it, which happened with
  `fixed` inside the page), and moved back afterwards. The canvas is the same DOM node, so there is no new
  WebGL context (re-creating the canvas made the viewer blank on iPhone). `html.viewer-cover` hides the menus
  and the body does not scroll. The viewer re-measures itself after entering/leaving full screen and
  on rotation, and restarts its canvas if WebGL is lost and not restored (`canvasKey`). The Close (X),
  Front/Back/Side/360 (compact) and Close-up stay available. Extra buttons are passed in through the
  viewer's `overlay` prop so they also show in full screen.
- The whole shirt must show above the Front/Back/Side bar: `fitDistance()` (`cameraPresets.ts`) steps
  the camera back on short or narrow viewers, and the scene slides the picture up with
  `camera.setViewOffset` by half the bar's strip (`BAR_RESERVE*` in `ViewerOverlay.tsx`; keep them in
  step with the bar's real height). The saved thumbnail uses its own camera and is unaffected.
- Close-up is a small icon button under the full-screen icon, never over the shirt.
- Buttons at the viewer's top right are dark with white icons (easy to see and hit); in full screen there
  are two 48 px buttons (shrink and X), offset by the safe area. "Scale is an example" is a small chip that
  opens its sentence when tapped. On phones the viewer is 52dvh high and `fitDistance()` fits the shirt
  tightly (as close as 1.9); wide screens keep 2.8. Entering full screen remembers the camera and preset,
  leaving restores them (`ViewMemory` in `ShirtScene.tsx`).

### Logo placement (Phase 4)
- Logos are drawn in the garment's pattern space (not projected decals), so cm are true
  to the cloth. Maths: `garments/surface.ts`, `garments/boys-shirt/placement.ts`,
  `designs/placement/measure.ts`.
- Placements are saved in `designs.placements` (jsonb) as mm in an area frame. They refer
  to model version 1: rescaling the model needs a migration of saved placements.
- Preset positions are "starting position — not a standard". Never save them as standards.
- Default reference points: high point of shoulder (down), centre front/back (across).
  Configurable on `/standards`; the factory's real habit is not yet known. Sleeves use
  shoulder seam + sleeve centre line.
- All studio distances are labelled "preview only — not approved".

### Production-method visuals (`src/features/logos/effects/`)
- One shader for all methods (`logoMaterial.ts`) plus maps generated from the logo and
  cached (`maps.ts`, `analyse.ts`). No services or packages.
  - Embroidery: raised bevel, satin stitches angled per colour area, thread sheen, shadow
  - Screen print: matte solid inks with the weave showing through
  - Heat transfer: glossy thin film, full colour and gradients
  - Woven patch: raised patch with stitched border, woven texture, shadow
- Colour limit (2-8, default 6) for embroidery, screen print and patch.
- Patch options: shape (rectangle, rounded, circle, follow logo), background colour,
  border colour, space around the logo (2-15 mm, default 5). Defaults are preview
  values, not factory standards.
- Patch position, warnings and distances use the patch edge; patch size and logo size
  are both shown.
- "Close-up" zooms to the selected logo.
- Previews only: colours are not thread/ink codes, stitch angles are automatic. The 1 mm
  embroidery fine-detail limit is a rule of thumb, not the factory's.

### Supabase
- All SQL lives in `supabase/schema.sql`. I run it by hand in the Supabase SQL Editor.
  Also give each new change as its own file (e.g. `supabase/stage1-pocket-size.sql`).
- Lesson: every new table needs BOTH grants for `authenticated` AND Row Level Security
  with policies. New storage buckets need policies too.
- After any database change, give me the exact SQL to run (file path + the SQL itself).
- "permission denied for table X" in the app = a missing grant. `supabase/fix-grants.sql` (safe to re-run) restores the right grants on every app table. No SQL file revokes grants on `designs`; the cause on the live project was not found in the files (16 Dec 2026), so the live grants were probably never in place or were lost outside our SQL. `profiles` uses COLUMN-level grants and a trigger so `is_owner` can never be written by the app; never use a table-wide `grant ... on public.profiles`.
- AI keys are stored only as Supabase Edge Function secrets: `GEMINI_API_KEY`,
  `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (Workers AI permission only).
  Never put them in the code, `.env.local`, CLAUDE.md or git.
- AI fallback chain: gemini-3.5-flash-lite (Gemini lite) → gemini-3.8-flash (Gemini
  flash) → Cloudflare qwen3.8-27b (then llama-4-scout if qwen fails) → the app's built-in
  checks. 503/429 switches at once; 20 s per model, about 47 s in all.
- Daily AI limit (changed 15 Dec 2026, only a few trusted people use the app): the PER-USER limit is OFF by default. It turns on only if the secret `AI_DAILY_LIMIT` is a number above 0; then the owner (`profiles.is_owner`, set only by SQL; `supabase/launch-protection.sql`) gets `AI_OWNER_DAILY_LIMIT` (default 200). The app-wide cap `AI_TOTAL_DAILY_LIMIT` (default 100) is ALWAYS on. The function answers `{action:'usage'}` with `limit: null` when there is no per-user limit, and the app then hides the "X of Y AI requests left today" counter (`advisor/AiLeft.tsx`). When the app-wide cap is hit or Google/Cloudflare answer 429 (free allowance used up), the app says "The AI is resting until tomorrow. The built-in checks still work." (`resting` / `limit` codes); 503 or timeouts say "busy" instead.
- Sign-in is an emailed code and has Cloudflare Turnstile (`auth/Turnstile.tsx`, site key `VITE_TURNSTILE_SITE_KEY`; the secret key lives only in Supabase's CAPTCHA settings) and an AI privacy note. Answers are cached in `ai_cache`; the cache key includes the
  kind's version AND its whole prompt text, so any prompt change starts afresh.
- Other optional secrets: `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `CLOUDFLARE_MODEL`.
- The Cloudflare backup is proven (8 Dec 2026). Keep the `AI_BACKUP_ONLY` test switch in
  the function for checking it later: off unless the owner sets that secret to `yes`,
  and the secret is deleted again after testing.
- The "Built with Llama" line on `/about` is required while llama-4-scout is used.
- Changing `supabase/functions/ai-advisor/index.ts` does nothing until the function is
  redeployed (Supabase dashboard → Edge Functions → ai-advisor → Code → Deploy).

## 10. Open items

- Kids' proportions and sleeve lengths await the real size chart. The 3D model is not
  to kids' scale; never use it for measurements.
- GLB compressed 15 Dec 2026 (1.8 MB to 0.8 MB, meshopt: positions and UVs exact, normals 8-bit). After EVERY Blender export run `model-source/compress_glb.mjs` (instructions at its top), or the shipped model grows back. drei's `useGLTF` decodes meshopt by default.
- Deploy to Cloudflare: DONE 15 Dec 2026, live at https://kidstudio.sharmeel33.workers.dev. It is a Cloudflare WORKER with static assets (`wrangler.jsonc`, SPA fallback; `public/_headers`, `.node-version`; build command `npm run build`, deploy command `npx wrangler deploy`; `VITE_` values must be BUILD variables; steps in `DEPLOY.md`). Still to do: custom SMTP (see top after-launch item), own domain later.
- The app will be PUBLIC, with protection. This is a separate task, to be done before
  deploying online: CAPTCHA, per-user AI limits and an owner role. Sign-ups stay on.
  As part of it, re-check the AI privacy terms: Gemini's free tier was accepted on the
  basis that nobody uses the app from the EU/EEA, UK or Switzerland.
- Real pocket measurements need a place to be entered (Phase 6 size chart or the
  placement standards). The "Pocket size and position not set" fail clears only from
  those real values, never from the studio's preview sliders.
- Product descriptions are English only; other languages later.
- Not yet known: my real size chart, logo placement standards, pocket size/position and
  button counts. Ask; never invent them.
