# KIDSTUDIO AI

From fabric to finished fashion: a phone-friendly web app for designing boys' shirts. Photograph a fabric, add a logo, see the shirt in 3D, make size charts, a factory tech pack (PDF) and marketing pictures.

**[Open the app](https://kidstudio.sharmeel33.workers.dev)** · **[View the demo](https://kidstudio.sharmeel33.workers.dev/demo)** (no account needed)

![The demo: a navy gingham shirt in 3D](docs/demo.png)

| Another demo design | On a phone |
|---|---|
| ![A striped half-sleeve shirt](docs/demo-stripe.png) | <img src="docs/demo-phone.png" alt="The demo on a phone" width="260"> |

The demo shows three FICTIONAL designs drawn in code. It is read only and uses no AI, database or client data.

## Accounts need approval

Anyone may sign up with their email (a 6-digit code, no password). A new account is **pending** and sees only a status page until the administrator approves it. The rule is enforced by the database, file storage and server functions, not only by the screens.

## Features

- Fabric library: straighten and crop a photo, set its real-world scale, optionally read its label
- Logo library: background removal, placement and print or embroidery previews
- 3D shirt: sleeves, collar, pockets, buttons, logos at true size
- Size charts with approved versions, and a tech pack PDF
- Marketing pictures and product descriptions
- Optional AI helpers, each only after you agree

## Limits

| Limit | Default |
|---|---|
| AI requests per account per day | 20 (client account 100) |
| AI requests per day, everyone together | 100 (once a client is marked on the Admin page, 40 are kept for them) |
| Files per account | 30 added in 24 hours, 200 kept in all (client 200 and 5000) |
| File size | 10 MB, pictures only |

- The free tiers of Supabase, Cloudflare, Google and Brevo set their own limits, which can stop features for the day.
- The 3D shirt is a visual preview. It is not scaled to a child's size and is **not** a source of measurements.
- AI suggestions and AI pictures can be wrong. An AI picture of a model is not a photo of the real shirt.
- The AI picture generator refuses pictures that show a person, or when it is not sure. No automatic check is perfect.

## AI and privacy

Pictures go to Cloudflare Workers AI. Text-only requests may go to Google Gemini first; on Google's free tier that text may be used to improve their products. The AI helpers are not meant for use in the EU/EEA, UK or Switzerland. Do not use them on anything private.

## Built with

React, TypeScript, Vite, Tailwind CSS, three.js (React Three Fiber), Supabase (Postgres with row level security, Auth, Storage, Edge Functions), Cloudflare Workers. AI: Google Gemini, Qwen and Llama on Cloudflare Workers AI, FLUX.2 and FLUX.1 image models.

## Run and test

```sh
npm ci
cp .env.example .env.local   # your own Supabase project address and public key
npm run dev
npm test
npm run build
```

The tests in `tests/` try to get past account approval as pending, declined and normal users, against the SQL files in an in-memory Postgres and the real function code, with the AI and email services faked.

Set-up of your own copy: [DEPLOY.md](DEPLOY.md).

## Credits

- [3D shirt model](https://sketchfab.com/3d-models/mens-caro-flannel-shirt-0af9b1465e8e46fa92e93f8bcad0a705) by funlab117 (Sketchfab), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modified.
- Built with Llama. The backup AI advisor can use Llama 4, licensed under the [Llama 4 Community License](https://github.com/meta-llama/llama-models/blob/main/models/llama4/LICENSE), Copyright © Meta Platforms, Inc. All Rights Reserved.
