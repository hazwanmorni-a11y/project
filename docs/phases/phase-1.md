# Phase 1 — WhatsApp order catalog (plan)

Status: **approved 2026-11-29 · built · in review**

Goal: a customer opens the shop link, picks items, and sends a neat order on WhatsApp. The order is **saved first**, then WhatsApp opens. The owner and staff manage every order in the app, live.

## Scope

1. **Catalog data**: categories, products and product options (e.g. "Sambal: Normal / Extra +B$0.50"), product images, sold-out toggle, daily limits, drag-to-reorder.
2. **Admin → Products**: add, edit, archive, reorder (drag, or keyboard and up/down buttons), sold-out toggle, compressed image upload, options editor. The Products tab replaces the "Customers" placeholder in the mobile bottom nav. Customers stays reachable from the sidebar and More until Phase 3.
3. **Public catalog `/b/[slug]`**: header, open/closed badge, sticky category tabs, product cards, options sheet with a quantity stepper, and a cart drawer. The cart is kept in the browser per shop. Checkout asks for name, phone, pickup/delivery (address required for delivery) and notes.
4. **Checkout**: the server re-prices and checks everything and saves the order. Then WhatsApp opens to the business with the order message. If WhatsApp can't open, a fallback panel shows the full message with **Copy** and **Open WhatsApp** buttons and a link to the status page.
5. **Public order status `/o/[token]`**: order number, items, total, fulfilment, a status timeline, and a "Chat with the shop" button. The token is unguessable.
6. **Admin → Orders**:
   - List and kanban views (kanban scrolls sideways on phones).
   - Date filter that uses the business's local date.
   - Tap an order to change its status.
   - Today's totals: order count and revenue, excluding cancelled orders.
   - Live updates via Supabase Realtime, plus a sound/vibration-free "New order" toast.
7. **Notify on WhatsApp**: after a status change, a one-tap button opens `wa.me` to the customer with a pre-filled update for that status, including the status link.
8. **Rules enforced on the server**:
   - Orders only while the shop is open (pre-orders come in Phase 2).
   - Sold-out and daily limits apply.
   - Prices come from the database, never from the browser.
9. **Share**: copy the shop link, download the QR code as a PNG, and print an A4 "Scan to order" poster with logo, name and QR.
10. **Seed**: Warung Demo gets categories, products with options, one product with a daily limit, and orders in various statuses for today and yesterday.

## Database changes (one migration)

- `businesses.order_prefix`: 2–4 uppercase letters, defaulting to the name's initials (e.g. `WD`). Editable in Business profile.
- `categories`: id, business_id, name, sort_order, timestamps.
- `products`: id, business_id, category_id (nullable), name, description, `price_cents` (≥ 0), image_url, `is_available`, `daily_limit` (nullable, > 0), sort_order, `archived_at`, timestamps.
- `product_options`: id, business_id, product_id, `group_name`, `choices` jsonb `[{id, label, price_delta_cents}]`, `required`, `max_choices` (1 means pick one), sort_order.
- `order_counters`: business_id, last_seq. Row-locked, so order numbers never repeat or skip.
- `orders`: id, business_id, `order_no` (`WD-0001`), seq, customer_name, customer_phone (E.164), `items` jsonb **snapshot**, `subtotal_cents`, currency, notes, `fulfilment` (`pickup | delivery`), address, `status` (`new | confirmed | preparing | ready | completed | cancelled`), `token`, `order_date` (business-local date), timestamps.
  - The snapshot holds name, unit price, chosen options with price deltas, quantity and line total.
- `order_status_events`: order_id, business_id, from/to status, actor, created_at. Feeds the status page timeline and the audit trail.
- **Functions**:
  - `place_order(slug, payload)`: callable without an account. Checks the business is public and open, then re-prices from the database. It locks product rows to enforce daily limits, assigns the order number and returns `{token, order}`.
  - `get_public_catalog(slug)`: categories, products, options and a sold-out flag, all in one call.
  - `get_order_by_token(token)`: safe fields only.
  - `change_order_status(order_id, status)`: members only; logs an event.
  - `set_product_availability(product_id, bool)`: owner or staff.
  - `reorder(table, ids[])`: owner only.
  - `is_open_at(hours, at, tz)`: the SQL twin of `lib/hours.ts`, tested with the same cases.
- **RLS**:
  - Members read the catalog and orders.
  - Only owners create, edit and archive products and categories. Staff can only toggle sold-out.
  - Members change order status through the function only.
  - Anonymous users have no table access, only the three public functions.
- **Storage**: `product-images` bucket. Public read; owners write only into `<business_id>/…`.
- **Realtime**: add `orders` to the `supabase_realtime` publication. RLS limits each user to their own businesses.

## Code layout

- `lib/catalog/` holds pricing: line totals, option validation and the daily-limit maths. These are pure functions and are unit tested.
- `lib/orders/` holds the order message builder, status messages, allowed statuses and totals.
- Server actions validate with Zod, then call the functions above.
- New packages: `@dnd-kit/core` + `@dnd-kit/sortable` (accessible drag and drop), `qrcode` (QR PNG/SVG).

## Tests

- **Vitest**: pricing with options, the message format for "2 × Nasi Katok + Extra sambal" (exact expected text), status messages, the WhatsApp URL staying under length limits, and cart maths.
- **pgTAP**:
  - Cross-business isolation on the new tables.
  - Anonymous users can't read or write tables directly.
  - `place_order` rejects tampered prices, sold-out items, exceeded daily limits, closed hours and invalid phone numbers.
  - Order numbers are sequential with no gaps, including under concurrent orders (two sessions).
  - A price change doesn't alter past orders.
  - Staff can toggle sold-out but can't edit prices.
- **Playwright** (phone):
  - Browse → options → cart → checkout. Checks the exact WhatsApp message.
  - The order appears in admin within seconds without a reload (Realtime).
  - Change status → "Notify on WhatsApp" link.
  - Sold-out product can't be added.
  - The status page shows the new status.

## Risks

- **Spam orders from anonymous visitors.** Mitigations: `place_order` caps orders per phone number (5 per 10 minutes per shop) and per shop (60 per minute). It also limits orders to 30 lines and notes to 300 characters. A CAPTCHA (e.g. Turnstile) can come later if needed.
- **The browser may block opening WhatsApp after the save.** The fallback panel with Copy and Open buttons always appears, and the order is already saved.
- **Long WhatsApp links.** Messages are kept compact. The tests cap the URL at about 2,000 characters for 30 lines, and the full detail is on the status page.
- **Opening-hours logic exists in both TypeScript and SQL.** Both are tested against the same cases.
- **Realtime on hosted Supabase** needs the publication enabled. The migration does this; the README will say so.

## Assumptions (tell me if any are wrong)

- **No delivery fee or minimum order in Phase 1.** The message says "Total (excl. delivery)" for delivery orders, and the fee is agreed on WhatsApp.
- **Ordering is blocked while the shop is closed.** The page says when it next opens. Pre-orders arrive in Phase 2.
- **Daily limits** count units sold per business-local day, excluding cancelled orders, and reset at midnight Brunei time.
- **Any status can be changed to any other**, including undoing a mistake. Every change is logged.
- **Archived products** disappear from the shop but stay in past orders. Products are never hard-deleted.
- **Customer phone numbers** are required and normalised (default +673). Saving customers as CRM contacts comes in Phase 3.
- **Payment is not handled.** Cash or transfer is arranged on WhatsApp; payment proof arrives in Phase 3.

## Questions

None blocking. Reply **"approved"** to build, or tell me what to change (e.g. delivery fee, staff editing products).

## Build notes (changes from the plan)

- **Products** replaced Customers in the mobile bottom nav. Customers moved to More (and the desktop sidebar). **Share your shop** (link, QR, poster) is under More and linked from the dashboard.
- **`save_product` runs with the caller's permissions (security invoker)**, so row-level security still applies. `reorder_categories` and `reorder_products` replace the single generic `reorder` in the plan.
- **The cart shows a "closed" notice and blocks checkout** when the shop is closed. Customers can still browse and fill the cart; the header shows when the shop opens next.
- **The customer's name, phone and address are remembered in their own browser** for the next order (never on the server beyond the order itself).
- **The concurrency check is a script** (`pnpm test:concurrency`) instead of a pgTAP test, because pgTAP runs everything in one session. It uses a throwaway shop and runs in CI.
- **The order status page refreshes every 20 seconds**; the admin board is the part that uses Realtime.
- **Bug found and fixed in review:** long product names made admin grids wider than the phone screen (CSS grid minimum width). Grids now use `grid-cols-1`, and the layout test also checks signed-in screens.
