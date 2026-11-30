# NiagaKu

WhatsApp-first business app for small businesses in Brunei and Southeast Asia.
Roadmap and working rules: [`../docs/MASTER_PROMPT.md`](../docs/MASTER_PROMPT.md). Status: [`../docs/PROGRESS.md`](../docs/PROGRESS.md).

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui-style components · Supabase (Postgres, Auth, Storage, RLS) · Zod · React Hook Form · next-intl · Vitest · Playwright · pgTAP.

## Run it locally

Prerequisites: Node 22+, pnpm 10 (`corepack enable`), Docker (for local Supabase).

```bash
cd niagaku
pnpm install
pnpm db:start                 # starts local Supabase in Docker (first run downloads images)
cp .env.example .env.local    # then fill the Supabase values printed by: pnpm exec supabase status
pnpm db:reset                 # applies migrations
pnpm seed                     # creates "Warung Demo" + demo owner/staff
pnpm dev                      # http://localhost:3000
```

- Demo shop page (catalog + checkout + pre-orders): http://localhost:3000/b/warung-demo
- Demo barber (appointments): http://localhost:3000/b/gunting-demo — same owner login; barbers `rizal@guntingdemo.test`, `hakim@guntingdemo.test`
- The demo shop's hours are 7am–10pm Brunei time. Outside those hours checkout is blocked by design; change the hours in Business profile to test at night.
- Sign in as the demo owner: go to `/login`, enter `owner@warungdemo.test`, then open the email in **Mailpit** at http://127.0.0.1:54324 (all local emails land there). Staff: `staff@warungdemo.test`.
- Faster `supabase start`: skip services we don't use yet:
  `pnpm exec supabase start -x studio,logflare,vector,edge-runtime,supavisor,imgproxy,postgres-meta`

## Environment variables

Every variable is documented in [`.env.example`](.env.example).

| Variable                               | Where            | Purpose                                                                     |
| -------------------------------------- | ---------------- | --------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | client + server  | Base URL for shared links, magic links and QR codes                         |
| `NEXT_PUBLIC_SUPABASE_URL`             | client + server  | Supabase API URL                                                            |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | client + server  | Supabase publishable (anon) key; RLS protects data                          |
| `SUPABASE_SECRET_KEY`                  | **scripts only** | Used by `pnpm seed`. Never set it in Vercel                                 |
| `NEXT_PUBLIC_FEATURE_PHONE_OTP`        | client + server  | `true` shows phone (SMS) sign-in. Needs an SMS provider in Supabase         |
| `NEXT_PUBLIC_ENABLE_SW`                | client           | `true` registers the service worker in `pnpm dev` (always on in production) |
| `WHATSAPP_ADAPTER`                     | server           | `click_to_chat` (default) or `mock`                                         |

## Tests

```bash
pnpm lint            # ESLint
pnpm format:check    # Prettier
pnpm typecheck       # route types + tsc --noEmit
pnpm test            # Vitest unit tests (money, phone, time/hours, WhatsApp links, validation)
pnpm test:db         # pgTAP RLS/tenancy + checkout rules (needs local Supabase running)
pnpm test:concurrency   # races: daily limits, gap-free order numbers, no double booking, pickup-slot capacity
pnpm build && pnpm test:e2e   # Playwright (needs local Supabase + seed; starts `pnpm start`)
```

CI runs all of the above on every push that touches `niagaku/` ([`.github/workflows/niagaku-ci.yml`](../.github/workflows/niagaku-ci.yml)).

## Deploy (hosted Supabase + Vercel)

### 1. Supabase

1. Create a project at supabase.com (region: Singapore is closest to Brunei).
2. Push the schema from your machine:
   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <your-project-ref>
   pnpm exec supabase db push
   ```
3. **Auth → URL configuration:** Site URL = your production URL (e.g. `https://niagaku.vercel.app`). Add `https://<your-domain>/**` to Redirect URLs.
4. **Auth → Email templates:** paste `supabase/templates/magic_link.html` into **Magic Link** and `supabase/templates/confirmation.html` into **Confirm signup**. These use token-hash links so a link opened on another device or in the Gmail in-app browser still works.
5. **Realtime:** the migrations add `orders` and `bookings` to the `supabase_realtime` publication. Check Database → Publications shows it, otherwise the orders board won't update live.
6. **Auth → SMTP:** set up a custom SMTP sender (e.g. Resend, Postmark) before real users. Supabase's built-in sender allows only a few emails per hour.
7. (Optional) seed demo data into the hosted project:
   `NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SECRET_KEY=… pnpm exec tsx scripts/seed.ts`

### 2. Vercel

1. Import the GitHub repo. **Root Directory: `niagaku`**. Framework: Next.js (auto-detected).
2. Environment variables: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, optionally `NEXT_PUBLIC_FEATURE_PHONE_OTP`. Do **not** add `SUPABASE_SECRET_KEY`.
3. Deploy. When you add a custom domain, update `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL / Redirect URLs.

### Phone OTP (optional)

Supabase → Auth → Providers → Phone: enable and connect an SMS provider (Twilio works for +673). Then set `NEXT_PUBLIC_FEATURE_PHONE_OTP=true`.

## Install as an app (Android)

Open the site in Chrome → sign in → the dashboard shows **Install app** (or Chrome menu → _Add to Home screen_). On iPhone: Safari → Share → _Add to Home Screen_.

## Project layout

```
niagaku/
  messages/            UI text (en.json; ms.json falls back to English per key)
  public/sw.js         service worker (offline app shell)
  scripts/seed.ts      demo data (Warung Demo)
  src/app/             routes: /, /login, /auth/*, /onboarding,
                       /app/[businessId]/* (today, orders, prep, products, bookings, services, share, settings/*),
                       /invite/[token], /b/[slug] (catalog), /b/[slug]/book, /o/[token] (order), /a/[token] (booking), /offline
  src/components/      ui/ (shadcn-style), shell/, business/, pwa/
  src/lib/             business logic: money, phone, time, hours, slug, catalog/ (pricing, cart), orders/ (messages, totals),
                       schedule/ (dates, reminder texts), bookings/ (messages),
                       whatsapp/, validation/, actions/, supabase/
  supabase/migrations  schema + RLS (only change the DB through migrations)
  supabase/tests       pgTAP RLS tests
  tests/unit, tests/e2e
```

Rules of thumb: money is integer cents (`lib/money.ts`); times are evaluated in the business time zone (`lib/time.ts`); phone numbers are E.164 (`lib/phone.ts`); all WhatsApp code goes through `lib/whatsapp/`.
