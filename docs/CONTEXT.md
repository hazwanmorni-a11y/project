# NiagaKu — Project Context

> Source of truth for product scope and engineering rules. Phase plans live in `docs/phases/`, status lives in `docs/PROGRESS.md`.

## Product

NiagaKu is a WhatsApp-first business app for small businesses in Brunei and Southeast Asia: home food sellers, cafes, barbers, tailors, tutors, home services, and later established SMEs.

### Product goal

One app that grows with the business.

- **Starters** get a WhatsApp order catalog and bookings.
- **Growing businesses** add a CRM, automated WhatsApp messages and a chatbot.
- **Established businesses** add a team inbox, staff tools and dashboards.

Features are built phase by phase. Each phase must work on its own.

### Users

| Role | Description |
|---|---|
| Owner | Sets up the business, products, prices and settings; sees everything. |
| Staff | Handles orders, bookings and chats; limited settings. |
| Customer | No account needed. Browses a public page, orders or books, and gets updates on WhatsApp. |

### Platforms

- Responsive web app (mobile-first). Most owners will use it on their phones.
- Installable PWA from Phase 0 so it works like an Android app.
- Native Android (Capacitor wrapper) is optional, only in Phase 7 or later.

## Tech stack

- Next.js (App Router), React, TypeScript (strict), Tailwind CSS, shadcn/ui
- Supabase: Postgres, Auth, Storage, Row Level Security, Edge Functions or Next.js route handlers for webhooks
- Zod for all input validation; React Hook Form for forms
- Recharts for charts
- Vitest for unit tests, Playwright for end-to-end tests, pgTAP for RLS policy tests
- Deploy on Vercel; Supabase hosted project
- AI features go through a provider abstraction (`lib/ai/provider.ts`) so the model vendor can be swapped

## WhatsApp integration — two levels

- **Level 1 (Phases 0–3):** click-to-chat links (`https://wa.me/<number>?text=<encoded message>`). Free, no Meta approval. The app pre-fills a well-formatted message; the customer taps send.
- **Level 2 (Phases 4+):** WhatsApp Business Platform Cloud API (Meta). Template messages for business-initiated notifications, a 24-hour customer service window for free-form replies, webhooks for incoming messages and delivery status.
- All WhatsApp code lives behind one interface (`lib/whatsapp/`) with two adapters — `ClickToChatAdapter` and `CloudApiAdapter` — plus a `MockAdapter` for tests and local dev. **Never call Meta APIs from UI components.**
- **Respect opt-in:** only send business-initiated messages to customers who have opted in, and record when and how they opted in. Every broadcast must have an opt-out.

## Local defaults (configurable per business)

- Currency: BND (Brunei dollar), shown as `B$` with 2 decimals; support SGD and MYR as options
- Time zone: `Asia/Brunei` (UTC+8)
- Phone numbers stored in E.164 format; default country code `+673`
- Languages: English first; structure all UI text for i18n so Malay (`ms`) can be added
- Payments at start: cash, bank transfer, QR payment proof upload. Online payment gateway is a later phase.

## Multi-tenancy

- Every business is a tenant. Every business-owned table has `business_id`.
- RLS on every table. A user can only see rows of businesses they are a member of.
- Public pages (catalog, booking) read only data the business marked as public, through safe views or server functions.

## Engineering rules

1. Work one phase at a time. Do not build features from later phases.
2. Before coding a phase, write a short plan in `docs/phases/phase-N.md`: scope, database changes, screens, risks, and questions. Stop and wait for approval if anything is unclear.
3. Database changes only through Supabase migrations in `supabase/migrations`. Include RLS policies and pgTAP tests in the same phase.
4. Keep components small. Put business logic in `lib/`, not in components.
5. Write tests for business logic and RLS. Add at least one Playwright happy-path test per phase.
6. Seed data: a demo business "Warung Demo" (nasi katok seller, Kuala Belait) with products, customers and orders, so every screen can be shown.
7. No secrets in code. Use `.env.local` and document every variable in `.env.example`.
8. Accessibility: labels on all inputs, keyboard navigation, color contrast AA.
9. Keep `docs/PROGRESS.md` updated: what is done, what is next, known issues.
10. If an assumption is needed, state it in the phase plan instead of guessing silently.
