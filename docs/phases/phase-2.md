# Phase 2 — Pre-orders, pickup slots, appointments (plan)

Status: **approved 2026-11-30 · built · in review**

Goal: customers can order ahead for a pickup time, and service businesses (barbers, tutors, tailors) can take appointments. Everything is saved first, then confirmed by click-to-chat. Customers can view, reschedule or cancel from a private link. Reminders are queued and appear on a **Today** screen as one-tap WhatsApp buttons. Phase 4 will send them automatically.

## Scope

1. **Business mode**: `orders`, `appointments` or `both` (Business profile). The navigation, dashboard and public page adapt. An orders-only shop sees no Bookings tab; an appointments-only business sees no Orders or Products.
2. **Pickup slots (pre-orders)**:
   - Slot rules per weekday: start, end, slot length, max orders per slot, lead time, and an optional cutoff. Example cutoff: "orders for a day close at 8pm the day before".
   - Blackout dates (holidays, Hari Raya) with a reason. On a blackout date the shop takes no orders or bookings at all.
   - Checkout gains a **"When?"** step: *As soon as possible* (only while open, as in Phase 1), or a date then a time from the **available** slots. Full, past, cut-off and blackout slots aren't shown.
   - If the shop has no slot rules, checkout works exactly as in Phase 1.
3. **Appointments**:
   - **Services**: name, description, duration, price, buffer after (e.g. 10 minutes to clean up), active flag, sort order.
   - **Staff availability**: weekly working hours per team member. A member only takes bookings if they have hours set.
   - **Bookings**: `booking_no` (e.g. `GD-B0001`), service snapshot (name, duration, price), member, customer name and phone, notes, `start_at`, `end_at`, status (`pending | confirmed | completed | no_show | cancelled`), and a private token.
   - **Public booking flow `/b/[slug]/book`**: service → staff (or "Anyone available") → date → time → details → save → WhatsApp message to the business.
   - **No double booking** is enforced by the database. An exclusion constraint stops one member's active bookings (including buffer time) from overlapping, even when two customers press Book at the same moment.
4. **Customer self-service**:
   - Booking page `/a/[token]`: view, reschedule (pick a new available time) or cancel, up to a cut-off before the start (default 2 hours, configurable).
   - Pre-order status page `/o/[token]` now shows the pickup time.
   - After a change, a WhatsApp link tells the business.
5. **Admin → Bookings (calendar)**:
   - Day view and week view in the business time zone. On wide screens the day view has one column per staff member.
   - Tap a booking to confirm, complete, mark no-show, cancel, reschedule (date/time picker) or "Notify on WhatsApp".
   - Drag to reschedule on desktop. Phones use the reschedule sheet instead, because dragging on small screens is error-prone.
   - Owners can add a booking for a walk-in or phone customer.
6. **Scheduled messages and the Today screen**:
   - `scheduled_messages` rows are created automatically:
     - booking reminders 24 hours and 2 hours before;
     - a pre-order pickup reminder 1 hour before the slot;
     - "booking confirmed" when the owner confirms.
   - Cancelling skips the related queued messages; rescheduling moves them.
   - The **Today** screen (new Home-tab section and page) lists:
     - due messages, each with **Send on WhatsApp**, which opens `wa.me` and marks it sent, plus **Skip**;
     - today's bookings;
     - today's pre-orders by slot.
7. **Printable prep summary**: total quantity per product for a date, with an option breakdown (e.g. "Nasi Katok Ayam × 23, of which Extra sambal × 9"), split by pickup slot. Cancelled orders are excluded. Linked from Orders, and prints on A4.
8. **Settings → Schedule**: mode, ASAP on/off, slot rules editor, blackout dates, booking options (time step, lead time, how far ahead, change cut-off, auto-confirm), and each member's working hours. Staff can edit their own hours.
9. **Seed**:
   - Warung Demo gets lunch pickup slots and a Hari Raya blackout date.
   - A second demo business, **Gunting Demo** (barber, Kuala Belait, appointments mode), is owned by the same demo owner. It has 3 services, 2 barbers with working hours, and bookings in different statuses.

## Database changes (one migration)

- **`businesses`**: `mode` (`orders | appointments | both`, default `orders`), `allow_asap` (default true), `booking_step_minutes` (default 15), `booking_lead_minutes` (default 60), `booking_horizon_days` (default 30), `booking_change_cutoff_minutes` (default 120), `auto_confirm_bookings` (default false).
- **`slot_rules`**: id, business_id, weekday, start_time, end_time, `slot_minutes` (10–240), `max_orders_per_slot` (≥ 1), `lead_minutes`, `cutoff_time` (nullable), `cutoff_days_before` (0 or 1).
- **`blackout_dates`**: business_id, date, reason. Unique per business and date.
- **`orders`**: add `scheduled_for` (nullable timestamptz). `order_date` becomes the **fulfilment date**: the pickup day for pre-orders, the order day for ASAP orders. Daily limits, the orders board date filter and the prep summary all use it, so a pre-order for Friday counts on Friday.
- **`services`**: id, business_id, name, description, `duration_minutes` (5–600), `buffer_minutes` (0–120), `price_cents`, `is_active`, sort_order, `archived_at`.
- **`staff_availability`**: id, business_id, user_id (a member), weekday, start_time, end_time.
- **`booking_counters`**, plus **`bookings`** with snapshot columns.
  - `during tstzrange` is generated from `start_at` and `end_at + buffer`.
  - Double booking is blocked by `EXCLUDE USING gist (member_id WITH =, during WITH &&) WHERE status IN ('pending','confirmed')`. This needs the `btree_gist` extension, which Supabase supports.
- **`booking_status_events`**: same shape as the order events.
- **`scheduled_messages`**: id, business_id, to_phone, `template_key`, payload jsonb, `send_at`, status (`queued | sent | failed | skipped`), channel (`click_to_chat | cloud_api`), order_id / booking_id, sent_at, sent_by.
- **Functions**:
  - `get_pickup_slots(slug, from_date, days)` returns slots with remaining capacity.
  - `place_order` now accepts `scheduled_for`. It validates the slot boundary, lead time, cutoff, blackout and capacity, using a per-slot lock so two customers can't take the last place.
  - `get_booking_slots(slug, service_id, date, member_id?)`.
  - `create_booking` is public; when the customer picks "Anyone", it chooses the first free member.
  - `get_booking_by_token`, `reschedule_booking_by_token`, `cancel_booking_by_token`.
  - Staff-side: `change_booking_status`, `reschedule_booking`, `create_booking_admin`.
  - `queue_*` helpers and triggers that keep `scheduled_messages` in sync. `mark_message_sent` and `skip_message`.
  - `get_prep_summary(business_id, date)`.
- **RLS**: same pattern as Phase 1.
  - Members read everything.
  - Owners edit services, rules, blackouts and settings. Staff edit only their own working hours.
  - Bookings and messages change only through functions.
  - Anonymous users get only the public functions.
- **Realtime**: add `bookings` to the publication, so the calendar updates live.

## Screens

- **Public**: `/b/[slug]` gains the When? step and a **Book** button; `/b/[slug]/book`; `/a/[token]`.
- **Admin**:
  - Home → **Today** (due messages, today's bookings, today's pre-orders).
  - **Bookings** calendar.
  - **Orders**: pickup time on cards, plus a "Prep summary" link to `/app/[id]/prep?date=`.
  - **Settings → Schedule**, and **Services** (under Products, or its own tab in appointments mode).
- **Navigation by mode** (bottom tabs):

  | Mode | Bottom tabs |
  |---|---|
  | Orders | Home, Orders, Products, Today, More |
  | Appointments | Home, Bookings, Services, Today, More |
  | Both | Home, Orders, Bookings, Products, More (Today is on Home) |

## Tests

- **Vitest**:
  - Slot maths: generating times, lead time, cutoff the day before, capacity display.
  - The booking time grid.
  - Booking and pre-order WhatsApp message formats, with the exact expected text.
  - Reminder send times.
  - Prep summary aggregation.
- **pgTAP**:
  - Isolation on every new table.
  - Anonymous users can't read or write tables directly.
  - Slot capacity is enforced, and blackout, cutoff and lead time are respected.
  - **Overlapping bookings for the same member are rejected**, including buffers. Back-to-back bookings and different members are allowed.
  - "Anyone available" picks a free member.
  - Customers can't reschedule or cancel after the cut-off, or into a taken time.
  - Cancelling frees the time.
  - Reminders are queued, moved on reschedule and skipped on cancel.
  - Times are computed in Asia/Brunei regardless of the session time zone.
  - Prep totals match the orders.
- **Concurrency script**: extended so 20 customers race for the same appointment time (exactly 1 wins) and for the last place in a pickup slot (exactly the capacity wins).
- **Playwright** (phone, browser time zone set to Los Angeles to prove Brunei times):
  - Pre-order for a slot → appears on that day's board → prep summary totals.
  - Book a haircut → owner confirms → Notify link.
  - Customer reschedules from `/a/[token]`.
  - A due reminder on Today → Send marks it sent.
  - The slot taken in the previous step is no longer offered.

## Risks

- **Time zone bugs.** All slot and booking times are computed in SQL using the business time zone and shown with an explicit time zone. Tests run the browser in a different time zone.
- **Calendar UX on phones.** The day view is a simple list per member with a reschedule sheet. Drag-and-drop is desktop only.
- **Reminders aren't automatic until Phase 4.** If the owner doesn't open Today, nothing is sent. The dashboard shows a badge with the number of due messages.
- **Customers could abuse rescheduling.** They're limited to 3 reschedules per booking, and changes stop at the cut-off.
- **Scope is larger than Phase 1.** If it runs long, I'll finish and test pre-orders and the prep summary first, then appointments, and report clearly if anything is left.

## Assumptions (tell me if any are wrong)

- **Every staff member with working hours can do every service.** Limiting services to certain staff can come later.
- **Staff time off and sick days** come with attendance in Phase 7b. Until then the owner cancels or moves bookings, or removes the member's hours for that day.
- **Appointments are paid at the shop.** The price is shown, but no deposit is taken.
- **New bookings start as `pending`** until the owner confirms, unless auto-confirm is switched on. Pending bookings still block the time.
- **A pre-order is tied to one pickup slot.** Delivery pre-orders use the same slots as a delivery time.
- **The 24-hour and 2-hour booking reminders and the pre-order reminder** are queued only for customers who gave a phone number. All customers do, because the phone is required. The opt-in rule (Phase 3/4) only matters once sending is automatic, because click-to-chat requires the owner to press send.
- **A second demo business ("Gunting Demo") is added** so appointments can be demoed realistically. Warung Demo stays the main demo.

## Questions

None blocking. Reply **"approved"** to build, or tell me what to change.

## Build notes (changes from the plan)

- **`blocked_until` is a normal column**, not a generated one. Postgres won't generate a column from timestamp arithmetic. The functions set it to end time plus buffer, and the anti-double-booking constraint uses it directly.
- **Rescheduling keeps the same team member if they're free**; otherwise it moves to anyone free at the new time. A customer reschedule puts the booking back to *pending* unless auto-confirm is on.
- **The "Booking confirmed" message is only queued when a team member confirms**, not when a customer books with auto-confirm on.
- **The pre-order reminder is 1 hour before pickup.** Reminders that would already be in the past (e.g. a booking made 1 hour before) aren't queued.
- **Concurrency races are in `pnpm test:concurrency`** (exactly 1 of 20 wins the same appointment; exactly 3 of 20 get a 3-place slot). They run in CI.
- **Bugs found and fixed in review:**
  - The orders board showed "11:00 am" while checkout showed "11:00am". All times now use the same formatter.
  - `dayLabel` crashed when called without a "today" date (Closed dates list, week header). Fixed and unit-tested.
- **Tests were updated for intended behaviour changes:**
  - The demo owner now owns two businesses, so sign-in shows the business chooser.
  - A closed shop with pickup times now offers pre-orders instead of blocking checkout.
