const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('./config');
const { scoreLead } = require('./scoring');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.json': 'application/json',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try { resolve(JSON.parse(text)); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = (list, v) => (list.some((o) => o.id === v) ? v : '');

function validateLead(body) {
  const errors = {};
  const lead = {
    name: str(body.name, 120),
    email: str(body.email, 200).toLowerCase(),
    phone: str(body.phone, 40),
    company: str(body.company, 160),
    website: str(body.website, 200),
    companySize: oneOf(config.companySizes, body.companySize),
    services: Array.isArray(body.services)
      ? [...new Set(body.services.filter((s) => config.services.some((o) => o.id === s)))]
      : [],
    budget: oneOf(config.budgets, body.budget),
    timeline: oneOf(config.timelines, body.timeline),
    message: str(body.message, 4000),
    source: str(body.source, 80),
    utm_source: str(body.utm_source, 80),
    utm_medium: str(body.utm_medium, 80),
    utm_campaign: str(body.utm_campaign, 120),
    referrer: str(body.referrer, 300),
  };
  if (lead.name.length < 2) errors.name = 'Please enter your name.';
  if (!EMAIL_RE.test(lead.email)) errors.email = 'Please enter a valid email address.';
  if (!lead.services.length) errors.services = 'Pick at least one service.';
  if (!lead.budget) errors.budget = 'Choose a budget range.';
  if (!lead.timeline) errors.timeline = 'Choose a timeline.';
  return { lead, errors };
}

function makeRateLimiter({ windowMs = 10 * 60 * 1000, max = 5 } = {}) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    arr.push(now);
    hits.set(key, arr);
    if (hits.size > 10000) hits.clear();
    return arr.length <= max;
  };
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isAuthed(req, password) {
  if (!password) return false;
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [user, ...rest] = Buffer.from(h.slice(6), 'base64').toString().split(':');
  // Evaluate both comparisons so timing doesn't reveal which one failed.
  const userOk = safeEqual(user, process.env.ADMIN_USER || 'admin');
  const passOk = safeEqual(rest.join(':'), password);
  return userOk && passOk;
}

function csvEscape(v) {
  const s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
  // Guard against spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

async function notify(lead, webhookUrl) {
  if (!webhookUrl) return;
  try {
    const summary = `New ${lead.grade.toUpperCase()} lead (${lead.score}/100): ${lead.name}` +
      `${lead.company ? ' — ' + lead.company : ''} <${lead.email}>`;
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // `text` makes it work with Slack/Discord-style webhooks; `lead` is for Zapier/Make/n8n.
      body: JSON.stringify({ text: summary, content: summary, lead }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    console.error('[lead-engine] webhook failed:', err.message);
  }
}

function serveStatic(res, file) {
  const full = path.join(PUBLIC_DIR, file);
  if (!full.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, 'Not found');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

function createApp({ db, adminPassword = process.env.ADMIN_PASSWORD, webhookUrl = process.env.WEBHOOK_URL, trustProxy = process.env.TRUST_PROXY === '1' } = {}) {
  const allow = makeRateLimiter();

  const clientIp = (req) =>
    (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) ||
    req.socket.remoteAddress || '';

  function requireAdmin(req, res) {
    if (isAuthed(req, adminPassword)) return true;
    if (!adminPassword) {
      send(res, 503, 'Admin is disabled. Set the ADMIN_PASSWORD environment variable.');
    } else {
      send(res, 401, 'Authentication required', { 'WWW-Authenticate': 'Basic realm="Lead Engine"' });
    }
    return false;
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    try {
      // ---------- public ----------
      if (req.method === 'GET' && p === '/') return serveStatic(res, 'index.html');
      if (req.method === 'GET' && p === '/api/config') {
        const { brand, services, budgets, timelines, companySizes } = config;
        const pub = list => list.map(({ id, label }) => ({ id, label }));
        return send(res, 200, {
          brand, services: pub(services), budgets: pub(budgets),
          timelines: pub(timelines), companySizes: pub(companySizes),
        });
      }
      if (req.method === 'POST' && p === '/api/leads') {
        const body = await readBody(req);
        // Honeypot: real visitors never see or fill this field.
        if (body.company_url) return send(res, 201, { ok: true });
        if (!allow(clientIp(req))) {
          return send(res, 429, { ok: false, error: 'Too many submissions. Please try again later.' });
        }
        const { lead, errors } = validateLead(body);
        if (Object.keys(errors).length) return send(res, 400, { ok: false, errors });
        const scored = scoreLead(lead);
        const saved = db.insert({ ...lead, ...scored, ip: clientIp(req) });
        notify(saved, webhookUrl);
        return send(res, 201, { ok: true, id: saved.id, grade: saved.grade });
      }

      // ---------- admin ----------
      if (p === '/admin' || p.startsWith('/api/admin/')) {
        if (!requireAdmin(req, res)) return;
        if (req.method === 'GET' && p === '/admin') return serveStatic(res, 'admin.html');
        if (req.method === 'GET' && p === '/api/admin/meta') {
          return send(res, 200, { brand: config.brand, statuses: config.statuses, services: config.services, budgets: config.budgets, timelines: config.timelines, companySizes: config.companySizes });
        }
        if (req.method === 'GET' && p === '/api/admin/stats') return send(res, 200, db.stats());
        if (req.method === 'GET' && p === '/api/admin/leads') {
          return send(res, 200, db.list(Object.fromEntries(url.searchParams)));
        }
        if (req.method === 'GET' && p === '/api/admin/leads.csv') {
          const rows = db.list({ ...Object.fromEntries(url.searchParams), limit: 5000 });
          const cols = ['id', 'created_at', 'name', 'email', 'phone', 'company', 'website', 'company_size',
            'services', 'budget', 'timeline', 'score', 'grade', 'status', 'notes', 'utm_source',
            'utm_medium', 'utm_campaign', 'referrer', 'message'];
          const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => csvEscape(r[c])).join(','))].join('\r\n');
          return send(res, 200, csv, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
          });
        }
        const m = p.match(/^\/api\/admin\/leads\/(\d+)$/);
        if (m) {
          const id = Number(m[1]);
          if (!db.get(id)) return send(res, 404, { error: 'Lead not found' });
          if (req.method === 'GET') return send(res, 200, db.get(id));
          if (req.method === 'PATCH') {
            const body = await readBody(req);
            const patch = {};
            if (body.status !== undefined) {
              if (!config.statuses.includes(body.status)) return send(res, 400, { error: 'Invalid status' });
              patch.status = body.status;
            }
            if (body.notes !== undefined) patch.notes = str(body.notes, 10000);
            return send(res, 200, db.update(id, patch));
          }
          if (req.method === 'DELETE') { db.remove(id); return send(res, 200, { ok: true }); }
        }
        return send(res, 404, { error: 'Not found' });
      }

      if (req.method === 'GET' && /^\/[\w.-]+\.(css|js|svg|png|ico)$/.test(p) && p !== '/admin.js') {
        return serveStatic(res, p.slice(1));
      }
      if (req.method === 'GET' && p === '/admin.js') {
        if (!requireAdmin(req, res)) return;
        return serveStatic(res, 'admin.js');
      }
      if (req.method === 'GET' && p === '/healthz') return send(res, 200, { ok: true });
      return send(res, 404, 'Not found');
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error(err);
      return send(res, status, { ok: false, error: status === 500 ? 'Server error' : err.message });
    }
  });
}

module.exports = { createApp, validateLead, csvEscape };
