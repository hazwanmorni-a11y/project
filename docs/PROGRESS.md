# NiagaKu — Progress

Source of truth for scope: [MASTER_PROMPT.md](./MASTER_PROMPT.md).
In a new session: read MASTER_PROMPT.md, then this file, then continue from **Next**.

## Status

| Phase | Plan | Build | Review |
|---|---|---|---|
| 0 — Foundation | [approved](./phases/phase-0.md) | done | done (CI green) |
| 1 — WhatsApp order catalog | [approved](./phases/phase-1.md) | done | done (CI green) |
| 2 — Pre-orders, slots, appointments | [written, awaiting approval](./phases/phase-2.md) | — | — |
| 3 — CRM, loyalty, invoices | — | — | — |
| 4 — Cloud API notifications | — | — | — |
| 5 — Chatbot and team inbox | — | — | — |
| 6 — Broadcasts, feedback, inventory | — | — | — |
| 7a — Commitment tracker | — | — | — |
| 7b — Attendance and shifts | — | — | — |
| 7c — Field service jobs | — | — | — |
| 7d — Sales dashboard | — | — | — |
| 7e — Subscription billing | — | — | — |

## Done

- 2026-11-29: Saved master prompt to `docs/MASTER_PROMPT.md`; created this file. No app code yet.

- 2026-11-29: Wrote `docs/phases/phase-0.md`. Open questions resolved with defaults (owner said "choose the best option"): app in `niagaku/`, local Supabase first, `NEXT_PUBLIC_SITE_URL` for links, placeholder emerald branding, phone OTP flag off, fixed category list.

- 2026-11-29: **Phase 0 built.** App in `niagaku/`. Migration `20261129000000_phase0_foundation.sql` (profiles, businesses, business_members, business_invites, audit_log, logos bucket, RLS, RPCs). Magic-link auth (+ 6-digit code), phone OTP behind flag, 4-step onboarding with logo upload, admin shell (bottom nav / sidebar), team invite/accept/remove, public page `/b/[slug]`, PWA (manifest, icons, service worker, offline page, install button), `lib/whatsapp` (ClickToChat + Mock adapters), money/phone/time/hours helpers, seed (Warung Demo), CI workflow `.github/workflows/niagaku-ci.yml`.
  - Tests: 73 Vitest, 51 pgTAP, 15 Playwright (mobile + desktop), lint, format, typecheck — all passing locally.
- 2026-11-29: GitHub Actions run #1 green (lint, format, typecheck, unit, pgTAP, Playwright). Owner said "next phase"; wrote `docs/phases/phase-1.md`.
- 2026-11-29: **Phase 1 built.**
  - Migration `20261129010000_phase1_order_catalog.sql`: categories, products, product_options, order_counters, orders, order_status_events, `order_prefix`, product-images bucket, Realtime.
  - Functions: `place_order`, `get_public_catalog`, `get_order_by_token`, `change_order_status`, `save_product`, `set_product_availability`, reorder functions, `is_open_at`.
  - Screens: public catalog with options, cart and checkout (save first, then WhatsApp, with a copy fallback); `/o/[token]` status page; admin Orders (list/board, date filter, totals, Realtime, status change, Notify on WhatsApp); Products (CRUD, options, images, sold-out toggle, drag reorder, categories); Share (QR PNG, A4 poster).
  - Seed: menu and sample orders.
  - Tests: 93 Vitest, 114 pgTAP, concurrency script, 21 Playwright — all passing locally.

## Next

- 2026-11-30: Phase 1 CI run #2 green. Owner said "next phase"; wrote `docs/phases/phase-2.md`.
- Wait for "approved" on the Phase 2 plan, then build it.
- Before real users: deploy (README → Deploy), set custom SMTP, paste email templates into the hosted Supabase dashboard.

## Known issues / shortcuts

- **Invite emails use the generic sign-in template.** Supabase has one template per email type. A dedicated "You're invited" email needs our own transactional email (later phase); the invite page explains the context.
- **Hosted Supabase limits repeat sign-in emails** (one per address per 60s by default). Staff who request another link straight after the invite see a friendly message telling them to use the invite email.
- **Phone OTP is untested** with a real SMS provider (the flag is off).
- **PWA install is checked automatically** (manifest, icons, service worker, offline page) but not yet on a real Android phone. That needs a deployed HTTPS URL.
- **No audit-log screen.** The `audit_log` table is filled and readable by owners via RLS; a UI can come with Phase 7d.
- **Light theme only.**
- **Changing a business's slug breaks old shop links** (the UI warns about this). Slug redirects could be added later.
- **Phase 1:**
  - No delivery fee or minimum order. Messages say "excl. delivery".
  - Orders are blocked while the shop is closed (Phase 2 adds pre-orders).
  - The anti-spam limits (5 orders per phone per 10 minutes, 60 per shop per minute) are fixed in SQL. Make them configurable if a shop complains.
  - Customer-facing WhatsApp messages are English only. Malay versions come with the Phase 4 templates.
  - The customer status page polls every 20 seconds rather than using Realtime.
  - Owners can't edit orders (items, prices) after checkout, only change their status. Edits can come with invoices in Phase 3.
- **Notes for later phases:**
  - Phase 2: `place_order` must accept `scheduled_for` (pre-orders) and check slot capacity; `is_open_at` stays for "order now".
  - Phase 3: link `orders.customer_phone` to `customers`, and add the opt-in checkbox to checkout.
  - Consider re-enabling Cache Components for public pages.
  - `lib/whatsapp/messages.ts` is the home for new message templates.
