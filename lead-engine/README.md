# Baraka Lead Engine

Lead capture, qualification and pipeline management for **Baraka Digital Solutions**.

- **Landing page** (`/`): a branded page with a 3-step qualifier form (services → budget/timeline → contact details).
- **Automatic lead scoring** (0–100, graded hot / warm / cool / cold) based on budget, timeline, services, team size, business email, phone and how much detail the prospect gives.
- **Attribution**: captures `utm_source`, `utm_medium`, `utm_campaign`, `source` and the referrer, so you can see which channel brings the best leads.
- **Dashboard** (`/admin`, password protected): KPIs, pipeline by stage, lead quality, top sources, search and filters, per-lead notes and stage, and CSV export.
- **Instant alerts**: posts every new lead to a webhook (Slack, Discord, Zapier, Make or n8n).
- **WhatsApp**: an optional floating chat button, plus one-click WhatsApp links to leads in the dashboard.
- **Spam protection**: a honeypot field and a per-IP rate limit (5 submissions per 10 minutes).

It has no dependencies. It runs on Node.js 22.13+ and stores data in SQLite through the built-in `node:sqlite` module.

## Run it

```bash
cd lead-engine
ADMIN_PASSWORD=your-password npm start
# Landing page: http://localhost:3000
# Dashboard:    http://localhost:3000/admin   (user: admin)
```

`npm run dev` restarts on file changes. `npm test` runs the test suite.

## Configure

| What | Where |
|---|---|
| Brand name, headline, copy, services, budget ranges, timelines, pipeline stages | `src/config.js` |
| Scoring weights | `points` on each option in `src/config.js`; the thresholds are in `src/scoring.js` |
| Page sections, colours | `public/index.html`, `public/styles.css` (the brand colours are CSS variables at the top) |
| Secrets and runtime options | Environment variables, see `.env.example` |

Environment variables: `PORT`, `ADMIN_USER`, `ADMIN_PASSWORD`, `WEBHOOK_URL`, `BRAND_EMAIL`, `BRAND_WHATSAPP` (digits only, e.g. `60123456789`), `CURRENCY`, `DB_FILE`, and `TRUST_PROXY=1` when the app runs behind a reverse proxy.

## Use it in campaigns

Tag every link you share so the dashboard can tell your channels apart:

```
https://your-domain.com/?utm_source=instagram&utm_medium=bio&utm_campaign=dec-promo
https://your-domain.com/?utm_source=google&utm_medium=cpc&utm_campaign=web-design
```

If a Google Analytics (`gtag`) or Meta Pixel (`fbq`) snippet is on the page, a successful submission fires `generate_lead` / `Lead`, so your ad platforms can optimise for real leads.

## Deploy

### Render (recommended)

The repo root has a `render.yaml` Blueprint.

1. In Render, click **New + → Blueprint** and connect this GitHub repository.
2. Render reads `render.yaml` and asks for `ADMIN_PASSWORD` (required), `BRAND_EMAIL`, `BRAND_WHATSAPP` and `WEBHOOK_URL` (optional; leave blank to skip).
3. Click **Apply**. The first deploy takes a few minutes. Your site is then live at `https://baraka-lead-engine.onrender.com` (or similar) and the dashboard at `/admin`.
4. Optional: add your own domain under the service's **Settings → Custom Domains**.

The Blueprint uses the paid **Starter** plan with a 1 GB disk, so leads survive deploys and restarts. The free plan has no persistent disk: the database would be wiped on every deploy, restart or spin-down.

### Elsewhere

Any host that runs Node works (Railway, Fly.io or a VPS). Give it a persistent disk for `data/` (or point `DB_FILE` at one), set `ADMIN_PASSWORD`, and set `TRUST_PROXY=1` on platforms that run the app behind a proxy. Serve it over HTTPS so the dashboard password is never sent in clear text.

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/config` | none | Public form options and brand copy |
| POST | `/api/leads` | none | Submit a lead; returns `{ ok, id, grade }` |
| GET | `/api/admin/leads?q=&status=&grade=` | Basic | List leads |
| GET/PATCH/DELETE | `/api/admin/leads/:id` | Basic | View a lead, update its stage or notes, delete it |
| GET | `/api/admin/stats` | Basic | Dashboard numbers |
| GET | `/api/admin/leads.csv` | Basic | CSV export (respects filters) |
