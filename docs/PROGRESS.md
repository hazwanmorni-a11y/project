# NiagaKu — Progress

Source of truth for scope: [MASTER_PROMPT.md](./MASTER_PROMPT.md).
In a new session: read MASTER_PROMPT.md, then this file, then continue from **Next**.

## Status

| Phase | Plan | Build | Review |
|---|---|---|---|
| 0 — Foundation | not started | — | — |
| 1 — WhatsApp order catalog | — | — | — |
| 2 — Pre-orders, slots, appointments | — | — | — |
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

## Next

- Answer open questions (below), then write `docs/phases/phase-0.md` and wait for "approved".

## Open questions

1. Where the app lives in this repo (root vs. `niagaku/` subfolder), given the existing `lead-engine/` app and root `render.yaml`.
2. Supabase and Vercel projects: already created, or work against local Supabase only for now?
3. Production domain (affects magic-link redirects, public links, QR posters).
4. Brand basics: primary colour, logo, or placeholders for now.
5. Phone OTP provider (Twilio, MessageBird, etc.) — or keep the flag off in Phase 0.

## Known issues

- None yet.
