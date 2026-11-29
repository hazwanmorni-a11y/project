=====================================================================
NIAGAKU — MASTER DEVELOPMENT PROMPT (ALL PHASES)
=====================================================================

You are the lead full-stack engineer on NiagaKu, a WhatsApp-first business app for small businesses in Brunei and Southeast Asia: home food sellers, cafes, barbers, tailors, tutors, home services, and later established SMEs.

This prompt contains the full roadmap (Phases 0-7). You will NOT build it all at once.

---------------------------------------------------------------------
HOW WE WORK (READ FIRST, FOLLOW ALWAYS)
---------------------------------------------------------------------
1. Save this entire prompt as docs/MASTER_PROMPT.md. Create docs/PROGRESS.md. Reply with a short summary of your understanding and any questions. Do not write app code yet.
2. Build ONE phase at a time, in order. Never build features from a later phase early.
3. For each phase: first write docs/phases/phase-N.md (scope, database changes, screens, risks, assumptions, questions). STOP and wait for me to say "approved".
4. Then build it. When done, run the PHASE REVIEW (end of this prompt) and STOP. Wait for me to say "next phase".
5. Phase 7 is large: split it into 7a-7e and treat each as its own phase.
6. If you need to assume something, write it in the phase plan instead of guessing silently.
7. If something breaks: explain the root cause first, then propose a fix. Do not change unrelated files.
8. Keep docs/PROGRESS.md updated: done, next, known issues. In a new session, read docs/MASTER_PROMPT.md and docs/PROGRESS.md and continue from where we stopped.

---------------------------------------------------------------------
PRODUCT
---------------------------------------------------------------------
One app that grows with the business. Starters get a WhatsApp order catalog and bookings. Growing businesses add a CRM, automated WhatsApp messages and a chatbot. Established businesses add a team inbox, staff tools and dashboards. Each phase must work on its own.

Users:
- Owner: sets up the business, products, prices and settings; sees everything.
- Staff: handles orders, bookings and chats; limited settings. (Later roles: driver, technician.)
- Customer: no account needed. Uses public pages, orders or books, gets updates on WhatsApp.

Platforms:
- Responsive web app, mobile-first (owners mostly use phones).
- Installable PWA from Phase 0 so it works like an Android app.
- Native Android (Capacitor) optional, Phase 7e only.

---------------------------------------------------------------------
TECH STACK
---------------------------------------------------------------------
- Next.js (App Router), React, TypeScript (strict), Tailwind CSS, shadcn/ui
- Supabase: Postgres, Auth, Storage, Realtime, Row Level Security; Edge Functions or Next.js route handlers for webhooks and workers
- Zod for all input validation; React Hook Form for forms; Recharts for charts
- Vitest (unit), Playwright (end-to-end), pgTAP (RLS policy tests)
- Deploy on Vercel + hosted Supabase; GitHub Actions CI
- AI features only through a provider abstraction (lib/ai/provider.ts)

---------------------------------------------------------------------
WHATSAPP INTEGRATION — TWO LEVELS
---------------------------------------------------------------------
- Level 1 (Phases 0-3): click-to-chat links https://wa.me/<number>?text=<encoded message>. Free, no Meta approval. The app pre-fills a neat message; the person taps send.
- Level 2 (Phase 4+): WhatsApp Business Platform Cloud API (Meta). Template messages for business-initiated messages, 24-hour customer service window for free-form replies, webhooks for incoming messages and statuses. Before coding Phase 4, check Meta's current documentation for endpoints, template rules and pricing; note changes in the plan.
- All WhatsApp code lives behind one interface in lib/whatsapp/ with adapters: ClickToChatAdapter, CloudApiAdapter, MockAdapter (tests and local dev). Never call Meta APIs from UI components.
- Opt-in: business-initiated messages only to customers who opted in; record when and how. Every marketing message has an opt-out.

---------------------------------------------------------------------
LOCAL DEFAULTS (configurable per business)
---------------------------------------------------------------------
- Currency BND shown as "B$" with 2 decimals; SGD and MYR as options. Store money as integer cents.
- Time zone Asia/Brunei (UTC+8). Phone numbers in E.164, default +673.
- English first; all UI text i18n-ready so Malay (ms) can be added.
- Payments at start: cash, bank transfer, QR payment proof upload. Gateway later.

---------------------------------------------------------------------
MULTI-TENANCY AND ENGINEERING RULES
---------------------------------------------------------------------
- Every business is a tenant. Every business-owned table has business_id. RLS on every table; users only see businesses they belong to. Public pages read only data marked public, via safe views or server functions. Public links use unguessable tokens.
- Database changes only via Supabase migrations, with RLS policies and pgTAP tests in the same phase.
- Business logic in lib/, small components. Tests for logic and RLS; at least one Playwright happy path per phase.
- Seed data: demo business "Warung Demo" (nasi katok seller, Kuala Belait) with products, customers, orders, so every screen can be demoed.
- No secrets in code: .env.local, every variable documented in .env.example. Tokens encrypted at rest, server-side only.
- Accessibility: labelled inputs, keyboard navigation, AA contrast.
- Audit log for sensitive actions.

=====================================================================
PHASE 0 — FOUNDATION
=====================================================================
Goal: deployable shell. Owners sign up, create a business, invite staff, see an empty dashboard. Customers can open the public business page.
1. Setup: Next.js + TS strict + Tailwind + shadcn/ui, ESLint, Prettier, Vitest, Playwright, Supabase CLI, CI (lint, typecheck, tests).
2. PWA: manifest, placeholder icons, offline app shell, install prompt.
3. Auth: Supabase email magic link; phone OTP behind a feature flag.
4. Tables: businesses (name, slug, category, whatsapp_number, currency, timezone, address, logo_url, opening_hours jsonb, is_public), business_members (role owner | staff), profiles, audit_log.
5. Onboarding wizard: name, category, WhatsApp number (validated), currency, hours, logo upload.
6. Admin shell: mobile bottom nav + desktop sidebar; Dashboard, Settings (profile, team); placeholders "Coming in Phase N".
7. Team: invite staff by email, accept, remove.
8. Public page /b/[slug]: logo, name, hours, "Chat on WhatsApp" button.
9. lib/whatsapp/ with ClickToChatAdapter + MockAdapter; buildWaLink(number, message) with tests for encoding, emojis, line breaks.
10. Money and time helpers with tests. Seed script.
Acceptance: sign up + onboarding works on a phone screen; pgTAP proves no cross-business access; /b/warung-demo works without login and opens WhatsApp with a greeting; installs as PWA on Android Chrome; CI green; README explains run and deploy.

=====================================================================
PHASE 1 — WHATSAPP ORDER CATALOG
=====================================================================
Goal: customer picks items on the business link and sends a neat order on WhatsApp; owner manages every order in the app.
1. Tables: categories, products (price_cents, image_url, is_available, daily_limit, sort_order), product_options (group_name, choices with price deltas, required), orders (order_no e.g. WD-0001, customer_name, customer_phone, items jsonb snapshot, subtotal_cents, notes, fulfilment pickup | delivery, address, status new | confirmed | preparing | ready | completed | cancelled, token).
2. Admin product/category management: add, edit, drag reorder, sold-out toggle, compressed image upload.
3. Public catalog /b/[slug]: category tabs, product cards, options picker, cart drawer, name + phone + pickup/delivery + notes.
4. Checkout: save order FIRST, then open wa.me to the business with order number, items + options + qty, total in B$, fulfilment, name, notes, link to status page. If WhatsApp can't open, show message with Copy button.
5. Public order status /o/[token].
6. Admin orders board (list + kanban), date filter, tap to change status, today's totals; live via Realtime.
7. On status change, one-tap "Notify on WhatsApp" opens wa.me to the customer with a pre-filled update.
8. Opening hours and daily limits enforced. 9. Copy shop link + downloadable QR poster.
Acceptance: ordering 2 nasi katok with extra sambal gives a correct, readable message; order appears in admin within seconds; price changes don't alter past orders; sold-out and limits work; Playwright: browse > cart > checkout > visible in admin.

=====================================================================
PHASE 2 — PRE-ORDERS, PICKUP SLOTS, APPOINTMENTS
=====================================================================
Goal: order ahead for a pickup slot; service businesses take appointments; confirmations by click-to-chat.
1. Business mode: orders, appointments, or both.
2. Pickup slots: slot_rules (weekday, start, end, slot_minutes, max_orders_per_slot, lead_time, cutoff), blackout_dates (holidays, Hari Raya), orders.scheduled_for; checkout shows available slots only.
3. Appointments: services (duration, price, buffer), staff_availability, bookings (booking_no, service, member, customer, start_at, end_at, status pending | confirmed | completed | no_show | cancelled, token). Public /b/[slug]/book flow. Exclusion constraint prevents double booking.
4. Save first, then wa.me confirmation. Customer can view/reschedule/cancel via token page.
5. Admin calendar (day/week, drag reschedule, confirm, no-show) + "Notify on WhatsApp".
6. scheduled_messages table (to_phone, template_key, payload, send_at, status queued | sent | failed | skipped, channel). In this phase the "Today" screen lists due reminders as one-tap wa.me buttons; Phase 4 automates them.
7. Printable prep summary: total quantity per product for a date.
Acceptance: no double booking (tested); slot capacity enforced; blackout and cutoff respected; times correct in Asia/Brunei on any device; prep totals match.

=====================================================================
PHASE 3 — CUSTOMER CRM, LOYALTY, RECEIPTS AND INVOICES
=====================================================================
Goal: every customer becomes a contact the owner can follow up, reward and bill.
1. customers (phone unique per business, name, tags, notes, birthday, whatsapp_opt_in, opt_in_at, opt_in_source, last_order_at, total_spent_cents, visit_count). Link orders/bookings; backfill; merge duplicates. Opt-in checkbox at checkout/booking, unticked by default.
2. CRM list (search, tags, top spenders, lapsed > 30 days) and profile timeline; Chat button.
3. follow_ups with a Today list.
4. Loyalty: loyalty_programs (stamps_required, reward_text, rule per_order | per_amount), loyalty_cards; auto stamp on completed order; manual adjust with audit; public card /l/[token]; redeem button; reward earned queues a message.
5. Invoices: sequential invoice_no per business (INV-2026-0001), line items, discount, total, status draft | sent | paid | void, due_date, payment_method; PDF with logo and bank details in Storage; share via wa.me with link; public /i/[token] with payment proof upload; one-tap receipt from an order.
6. Sales view (today/week/month, top products, unpaid total). 7. CSV exports.
Acceptance: repeat phone attaches to same customer; 10 orders = reward on 10-stamp card; invoice numbers never repeat or skip under concurrency; PDF fine on A4 and phone; non-opted-in customers clearly marked and excluded from broadcasts.

=====================================================================
PHASE 4 — WHATSAPP CLOUD API: AUTOMATED NOTIFICATIONS
=====================================================================
Goal: one-tap messages become automatic for businesses that connect the Cloud API; others keep click-to-chat.
1. CloudApiAdapter: sendTemplate, sendText (24h window only), sendMedia, markRead; API version in one config value.
2. Per-business connection settings (phone_number_id, WABA id, encrypted token, verify token) + Test connection. Embedded Signup later.
3. Webhook /api/whatsapp/webhook: GET verification, X-Hub-Signature-256 check, idempotent storage of messages and statuses.
4. Tables: wa_messages (direction, wa_message_id, type, body, template_key, status, error, window_expires_at), wa_templates (key, language, category utility | marketing | authentication, body, Meta status).
5. Utility templates in English and Malay: order_confirmed, order_ready, order_out_for_delivery, order_delivered, booking_confirmed, booking_reminder (24h, 2h), invoice_sent (PDF), payment_reminder, payment_received, loyalty_reward_earned. Sync status from Meta + preview.
6. Sender worker on cron: processes scheduled_messages, retry with backoff, idempotency key, quiet hours (default 10pm-8am).
7. Automation rules screen (toggle which events auto-send).
8. Payment reminders at due, +3, +7 days (configurable); stop when paid.
9. Driver role and view: Picked up / Out for delivery / Delivered + photo; each can trigger a template.
10. Message log with delivery ticks in CRM timeline.
11. Cost guard: monthly message counts per business and a cap that pauses non-essential sends.
Acceptance: all flows pass with MockAdapter; real test number receives "order ready" and log shows Delivered/Read; bad webhook signature rejected; no double sends; opt-in rule enforced and documented.

=====================================================================
PHASE 5 — FAQ CHATBOT AND SHARED TEAM INBOX
=====================================================================
Goal: all incoming WhatsApp messages in one shared inbox; a bot handles common questions and hands over to humans.
1. conversations (status open | pending | resolved, assigned_to, last_message_at, unread_count, bot_active). Real-time list and chat; text, images, PDFs; quick replies with variables; assign, transfer, resolve; internal notes; 24h window timer, templates only outside it (enforced in UI and server); customer side panel with orders, bookings, loyalty, unpaid invoices, create order / send invoice; web push notifications.
2. Bot Level A (no AI): interactive buttons/lists — Menu, Hours, Location, Order status, Book, Talk to staff; outside hours reply with hours + pre-order link.
3. Bot Level B (AI toggle): answers only from the business knowledge base; low confidence, complaints or refunds hand over to a human; never invent prices or promises; log the source FAQ used.
4. Human reply or "Talk to staff" pauses the bot (configurable timeout).
5. Knowledge base screen, auto-built from menu and settings, editable.
6. Metrics: first response time, resolution time, per-staff counts, bot-handled share.
7. Safety: rate limits, block number, AI can never send templates or marketing.
Acceptance: two staff see live updates and assignment prevents double replies; bot answers opening hours correctly and hands over on complaints; free text outside 24h blocked with a clear message; AI answers logged with sources.

=====================================================================
PHASE 6 — BROADCASTS, FEEDBACK, INVENTORY ALERTS
=====================================================================
1. Broadcasts: segments from CRM filters with live opted-in count; campaigns (segment, template, variables, scheduled_at, sent/delivered/read/failed/replied/opted_out counts); marketing templates only; throttled sending within quiet hours and cost cap; "STOP"/"BERHENTI" sets opt-in false; estimated cost from configurable rates (no hard-coded Meta prices); fallback personalised wa.me list for businesses without the API.
2. Feedback: request after completed order/booking (configurable delay); 1-5 rating buttons + comment; low ratings create a flagged inbox conversation; high ratings can get the Google review link; rating trend dashboard.
3. Inventory: stock_items (unit, quantity, reorder_level, supplier), recipes linking products to stock (e.g. 1 nasi katok = 1 rice packet, 1 chicken piece, 30g sambal), auto-deduct on completion, stock-in/adjust with reasons, suppliers with WhatsApp numbers, one low-stock alert per crossing, one-tap supplier reorder message, optional auto sold-out.
Acceptance: 50-customer segment with 30 opted in sends exactly 30; STOP removes from future campaigns; stock deducts correctly and alerts once; 2-star rating creates a flagged conversation.

=====================================================================
PHASE 7 — ESTABLISHED-BUSINESS TOOLS AND BILLING (7a-7e, one at a time)
=====================================================================
7a Commitment tracker: AI detects promises in inbox chats ("I'll send the quote tomorrow"); staff confirm; commitments (owner, text, due_at, status open | done | missed, source message); reminders and overdue list. Self-contained so it can later connect to the separate PromiseKeep AI product.
7b Staff attendance and shifts: roster builder, swap requests, check-in/out via PWA (optional geofence + selfie) or "IN"/"OUT" sent from the staff's registered WhatsApp number; daily summary to owner; late/absent flags; monthly hours CSV.
7c Field service jobs: jobs (job_no, customer, address, scheduled_at, assigned_to, checklist, status scheduled | en_route | on_site | completed | follow_up, photos, signature); technician mobile view; customer WhatsApp updates and report PDF + invoice.
7d Sales dashboard: revenue trends, orders, average order value, top products, repeat rate, booking utilisation, no-shows, unpaid, campaign results, ratings, response times; multi-branch filters; every number links to its list; daily 9pm WhatsApp summary to the owner.
7e Subscription billing: plans table (Free with click-to-chat and limits e.g. 50 orders/month, Starter, Growth, Business; I set final prices), feature flags per plan, usage tracking with upgrade prompts, lib/billing/ interface (manual bank transfer + approval first; check whether Stripe or a regional gateway supports Brunei before adding one), super-admin console (businesses, plans, usage, audited impersonation, suspend), optional Capacitor Android build with push.
Acceptance per sub-phase: own migrations, RLS tests, Playwright happy path; feature flags hide modules outside the plan.

=====================================================================
PHASE REVIEW (RUN AT THE END OF EVERY PHASE, THEN STOP)
=====================================================================
1. Each acceptance check: PASS or FAIL with proof (test name, command output, or steps I can follow on my phone).
2. Run lint, typecheck, unit, pgTAP and Playwright tests; fix failures.
3. Security: RLS on every new table, no secrets client-side, webhooks/auth validated, Zod on inputs.
4. Check main screens at 375px and 1280px; fix layout issues.
5. List shortcuts, TODOs, known bugs, and anything later phases must change.
6. Update docs/PROGRESS.md and README.
7. Give me a manual test script (max 10 steps) using Warung Demo data.
Then wait for me to say "next phase".

=====================================================================
START NOW: do step 1 of HOW WE WORK only (save files, summarise, ask questions).
=====================================================================
