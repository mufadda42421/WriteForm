# WriteForm

A **free, local-first conversational form platform** — build a form in minutes, share it with a single link, and keep every response in your own browser.

> WriteForm is an independent, educational, non-commercial project built to study the conversational-form pattern. It is **not affiliated with Typeform S.L.** No login system, no pricing, no AI features — and by default nothing you build here leaves your device.

## What it does

- **Builder** (`#/builder`) — create forms from a blank canvas or six curated templates. Seven question types (short/long text, multiple choice, yes/no, star rating, number, validated email), required toggles, reordering, duplication, accent themes, and a **live preview** that renders the respondent experience as you type.
- **Name-first option** — every form can optionally open with “Your name?” so you always know who answered (toggle per form, on by default).
- **Share** — one click copies a link that *carries the entire form definition in the URL*. No backend, no accounts. Also: iframe embed snippet, social share links, and one-click JSON export.
- **Results** (`#/results/:id`) — per-question rollups (star averages with distribution bars, choice bars with percentages, yes/no split, number stats), a raw table of every response, and one-click **CSV export**.
- **Import responses** — the recipient's browser can't write into yours, so a finished answer becomes a short `WRF1.…` code with one-tap **Email it** (addressed to you when you set *Send responses to*), **Copy**, or **.json** download. Paste the code — or open the file — under **Results → Import** and it joins the table.
- **My forms** (`#/forms`) — your local workspace with response counts, edit/results/share/delete.
- **Home page** — a complete tour of the application: the platform at a glance, how it works, feature grid, templates, FAQ.

## Tech

React 19 · Vite 8 · Tailwind CSS 4 · lucide-react. No backend, no router library — a tiny hand-rolled hash router (`src/lib/useHashRoute.js`) and a localStorage persistence layer (`src/lib/store.js`).

## Turn on automatic sync (optional)

Out of the box WriteForm is fully local: answers come back as `WRF1` codes you import. Add a free Supabase project and they arrive by themselves instead.

1. Create a project at [supabase.com](https://supabase.com) (free tier is plenty).
2. **SQL Editor → New query** → paste [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. Copy the **Project URL** and either the **publishable key** (`sb_publishable_…`) or the legacy **anon** key (`eyJ…`) from the **Connect** dialog or **Project Settings → API Keys**.
4. Create `.env` next to `package.json`:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable or anon key>
```

5. `npm run build` (or restart `npm run dev`).

What changes: the responder pushes the answer to Supabase the moment they finish, **My forms** pulls every form's answers on load, and **Results** auto-syncs with a manual **Sync** button. Without the keys nothing breaks — the send/import flow is the fallback.

### Where the keys live

Keys are configuration, never source. Nothing here is committed.

| Where | Holds | Committed? |
|---|---|---|
| `.env` | your project URL + publishable key | never — gitignored |
| Vercel / Netlify / Pages **environment variables** | same two values | no — set in the host's dashboard |
| GitHub Actions **secrets** | same two values, if you build in CI | no — encrypted |
| `supabase/schema.sql` | table + RPC definitions only | yes |

Hosting platforms build from git, so they never see your local `.env`. Setting the variables there and redeploying is what makes sync work in production — a build without them compiles the sync client away entirely.

**Security model.** The publishable (or legacy anon) key ships inside the JavaScript bundle, which is normal and safe for Supabase — it's an identifier, not a password. The tables are not readable with it: respondents insert through `wf_submit()`, and reads go through `wf_pull_responses()`, which requires the form's secret owner key. That key is generated in the builder, kept in the owner's `localStorage`, and deliberately left out of share links — so a respondent can submit but never read other answers.

The genuinely secret values are `sb_secret_…` / `service_role` (bypasses all row-level security, must never reach a browser) and each form's `ownerKey`. Neither appears anywhere in this repo.

## Commands

```bash
npm install
npm run dev        # local dev server
npm run build      # production build to dist/
npm run preview    # preview the production build
```

## Privacy model

Forms and responses live in `localStorage`. Share links encode the form *questions* in the URL hash — never responses. No cookies, no tracking, no analytics, and no WriteForm servers.

Sync is **opt-in**: point the build at your own Supabase project and answers are also written there (see above). Nothing is sent anywhere until you do.

### How responses get back to you

There is no server, so a respondent's browser cannot write into yours. When someone finishes a shared form:

1. Their answer is saved on **their** device and turned into a compact `WRF1.…` code.
2. The end screen offers **Copy response code**, **Email it** (pre-addressed if the builder's *Send responses to* field is set), and **.json** download.
3. On your device, open **Results → Import**, paste the code (one or many) or choose the `.json` file. The response is merged in, de-duplicated by id, and appears in the summaries and CSV.

This is the deliberate trade-off of a zero-backend design: nothing is ever transmitted automatically, and you decide exactly which answers enter your dataset.
