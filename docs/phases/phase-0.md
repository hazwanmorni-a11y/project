# Phase 0 — Foundation (plan)

Status: **approved 2026-11-29 · built · in review**

Goal: a deployable shell. Owners sign up, create a business, invite staff and see an empty dashboard. Customers open the public business page and tap "Chat on WhatsApp".

## Decisions taken (from open questions)

| Question | Decision | Why |
|---|---|---|
| Where the app lives | `niagaku/` subfolder; `docs/` stays at repo root | Keeps the existing `lead-engine/` and root `render.yaml` untouched. Vercel supports a root directory setting. |
| Supabase / Vercel | Build and test against **local Supabase** (CLI + Docker). README gives step-by-step hosted Supabase + Vercel setup. | Nothing exists yet; local is free and testable in CI. |
| Domain | Use `NEXT_PUBLIC_SITE_URL` (Vercel URL until a domain exists). All links and QR codes read from it. | Changing domain later is one env var. |
| Branding | Placeholder: name "NiagaKu", primary emerald green (WhatsApp-adjacent, AA contrast on white), simple "N" monogram icon. | Easy to replace; tokens in one Tailwind/CSS variable file. |
| Phone OTP | Built behind `NEXT_PUBLIC_FEATURE_PHONE_OTP=false`. Provider chosen in Supabase dashboard (Twilio recommended, works for +673). | No provider cost until needed. |
| Categories | Fixed enum: `food`, `cafe`, `barber_salon`, `tailor`, `tutor`, `home_services`, `retail`, `other`. | Enough for targeting; `other` catches the rest. |

## Scope

1. **Setup** — Next.js 16 (App Router), React, TypeScript strict, Tailwind CSS v4, shadcn/ui, ESLint, Prettier, Vitest, Playwright, Supabase CLI, pnpm. GitHub Actions: lint, typecheck, unit, pgTAP (Supabase started in CI), Playwright.
2. **PWA** — `app/manifest.ts`, placeholder icons (192/512/maskable), service worker that caches the app shell and serves an offline page, install prompt button (captures `beforeinstallprompt`; hidden when installed).
3. **Auth** — Supabase email magic link via `@supabase/ssr` (cookie sessions, middleware refresh). Phone OTP form behind the feature flag. `/login`, `/auth/callback`, sign out.
4. **Database** (one migration):
   - `profiles` (id = auth.users.id, full_name, phone, locale, created_at) — auto-created by trigger on signup.
   - `businesses` (id, name, slug unique, category, whatsapp_number E.164, currency `BND|SGD|MYR`, timezone default `Asia/Brunei`, address, logo_url, opening_hours jsonb, is_public, created_by, timestamps).
   - `business_members` (business_id, user_id, role `owner|staff`, unique pair).
   - `business_invites` (business_id, email, role, token hash, invited_by, expires_at, accepted_at) — needed for "invite, accept".
   - `audit_log` (business_id, actor_id, action, target, metadata jsonb, created_at) — insert-only.
   - Helper functions `is_member(business_id)`, `is_owner(business_id)` (security definer, stable).
   - RPCs: `create_business(...)` (creates business + owner membership + audit row atomically), `accept_invite(token)`, `get_public_business(slug)` (returns only public columns when `is_public`).
   - Public view `public_businesses` exposing safe columns only.
   - Storage bucket `logos` (public read; write only by owners of the business, path `business_id/...`).
5. **Onboarding wizard** (`/onboarding`, 4 short steps): name + category (slug auto-generated, editable, checked for uniqueness) → WhatsApp number (+673 default, validated E.164) → currency + opening hours (per weekday, closed toggle, copy to all) → logo upload (client-side compress, optional). Zod schemas shared client/server.
6. **Admin shell** (`/app/[businessId]/...`): bottom nav on mobile, sidebar on desktop. Dashboard (empty-state cards + share-link card), Orders / Bookings / Customers / Inbox as "Coming in Phase N" placeholders, Settings → Business profile, Team. Business switcher if a user belongs to more than one.
7. **Team** — owner invites by email (role staff), invite email is the Supabase magic link carrying the invite token; accept page; owner removes member (cannot remove last owner). All three audited.
8. **Public page** `/b/[slug]` — logo, name, category, address, today's hours + "Open now/Closed" (business timezone), full week, "Chat on WhatsApp" button with a pre-filled greeting. No login. 404 when not public.
9. **WhatsApp lib** `lib/whatsapp/`: `WhatsAppAdapter` interface, `ClickToChatAdapter`, `MockAdapter`, `buildWaLink(number, message)`. Tests: encoding of `&?#+%`, emojis, Malay text, line breaks, number normalisation (strip `+`, spaces, leading 0).
10. **Helpers + seed** — `lib/money` (cents ↔ display, `B$1.50`, SGD/MYR, no float math), `lib/time` (business-timezone "now", open-now check incl. past-midnight hours), `lib/phone` (E.164, +673 default). i18n setup with `next-intl`-style message files (`en.json`, empty `ms.json` scaffold). Seed: Warung Demo (nasi katok, Kuala Belait, `warung-demo`, public), demo owner + staff users.

**Not in Phase 0:** products, orders, bookings, customers (later phases), real SMS, Cloud API.

## Screens

`/` (landing + sign-in CTA) · `/login` · `/onboarding` · `/app/[id]` dashboard · `/app/[id]/settings/business` · `/app/[id]/settings/team` · `/app/[id]/{orders,bookings,customers,inbox}` placeholders · `/invite/[token]` · `/b/[slug]` · `/offline`.

## Tests

- Vitest: money, time, phone, buildWaLink, Zod schemas, slug generation.
- pgTAP: RLS enabled on every table; user A cannot select/update business B, its members, invites or audit log; staff cannot update business settings or invite; anon reads only via `public_businesses`/RPC and never non-public businesses; audit_log not updatable/deletable.
- Playwright (mobile viewport): magic-link sign up (link read from local Inbucket/Mailpit) → onboarding → dashboard; `/b/warung-demo` without login shows the wa.me link with greeting.

## Risks

- **Docker in CI/local** — pgTAP and local auth need the Supabase stack (Docker). Mitigation: GitHub Actions `supabase start`; README covers Docker Desktop.
- **Magic-link email limits** on hosted Supabase (low default rate). Mitigation: README tells you to add custom SMTP (e.g. Resend) before real users.
- **Service worker caching stale pages** — cache only the shell/static assets, network-first for HTML, versioned cache name.
- **iOS PWA** install is manual (Share → Add to Home Screen); acceptance targets Android Chrome as specified.
- **Next.js 16 / Tailwind 4 freshness** — pin exact versions; shadcn/ui supports both.

## Assumptions

- One user can own or belong to several businesses.
- Invites are email-based only in Phase 0; the invited email must match the signed-in email to accept.
- Slugs: lowercase a–z, 0–9, hyphens, 3–40 chars, reserved words blocked (`app`, `api`, `admin`, ...).
- Opening hours stored as `{ mon: [{open:"07:00", close:"14:00"}], ... }` — supports split shifts and past-midnight closing.
- Logo max 2 MB before compression, stored as WebP ~512px.
- Audit actions in Phase 0: business created/updated, member invited/accepted/removed.

## Questions

None blocking. Reply **"approved"** to start the build, or tell me what to change.

## Build notes (changes from the plan)

- **shadcn/ui components are hand-written** in `src/components/ui/` (same API and styling conventions). The shadcn registry host (ui.shadcn.com) is blocked from the build environment. `components.json` is in place, so `pnpm dlx shadcn add <component>` works from your own machine.
- **Public page reads the `public_businesses` view only.** The separate `get_public_business` RPC would have duplicated it, so it was dropped.
- **Extra database functions:** `get_invite`, `revoke_invite`, `list_team` (team with emails), `is_slug_available` and a `shares_business_with` helper (teammates can see each other's names).
- **Cache Components is off** in `next.config.ts`. Almost every admin page reads the session cookie. Revisit for public catalog pages in Phase 1.
- **Sign-in emails contain a link and a 6-digit code.** The code lets owners sign in inside the installed app, where tapping an email link opens the browser instead.
- **Staff invites** are emailed, and the owner also gets a copyable link plus a "Send on WhatsApp" button.
- **Settings has "My profile"** (your name) as well as Business profile and Team.
- **Seed is a TypeScript script** (`pnpm seed`), so the same script works against local and hosted Supabase.
- **Playwright is pinned to 1.63.0** to match the preinstalled browser in the build environment.
- **Malay** has a `messages/ms.json` scaffold, empty for now; missing keys fall back to English.
- **The WhatsApp button colour** was darkened to `#0f7a40` to pass AA contrast (5.4:1).
