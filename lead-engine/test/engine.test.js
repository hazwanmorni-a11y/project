const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createApp, csvEscape } = require('../src/app');
const { scoreLead } = require('../src/scoring');

const hotLead = {
  name: 'Aisha Rahman', email: 'aisha@acme-co.com', phone: '+1 555 0100 222', company: 'Acme Co',
  companySize: '11-50', services: ['ecommerce', 'ads'], budget: '10k+', timeline: 'asap',
  message: 'We sell handmade furniture and need a proper online store with paid ads to grow sales across the region. Our current site is slow and does not convert well at all.',
};

test('scoring: strong lead is hot, weak lead is cold', () => {
  const hot = scoreLead(hotLead);
  assert.equal(hot.grade, 'hot');
  assert.ok(hot.score >= 70 && hot.score <= 100);

  const cold = scoreLead({ name: 'Bob', email: 'bob@gmail.com', services: ['social'], budget: 'lt1k', timeline: 'exploring', companySize: 'solo' });
  assert.equal(cold.grade, 'cold');
  assert.equal(cold.breakdown.businessEmail, 0);
});

test('csv escaping blocks formula injection and quotes commas', () => {
  assert.equal(csvEscape('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvEscape('a, b'), '"a, b"');
  assert.equal(csvEscape(['x', 'y']), 'x; y');
});

test('API: capture, validate, honeypot, admin auth, update, export', async (t) => {
  const db = openDb(':memory:');
  const server = createApp({ db, adminPassword: 'secret', webhookUrl: '' });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); db.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body) => fetch(base + '/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const auth = { Authorization: 'Basic ' + Buffer.from('admin:secret').toString('base64') };

  const cfg = await (await fetch(base + '/api/config')).json();
  assert.equal(cfg.brand.name, 'Baraka Digital Solutions');
  assert.equal(cfg.services[0].points, undefined, 'scoring weights stay private');

  const bad = await post({ name: 'x', email: 'nope' });
  assert.equal(bad.status, 400);
  const badBody = await bad.json();
  assert.ok(badBody.errors.email && badBody.errors.services && badBody.errors.budget);

  const ok = await post({ ...hotLead, utm_source: 'facebook', services: ['ecommerce', 'ads', 'not-a-service'] });
  assert.equal(ok.status, 201);
  const { id, grade } = await ok.json();
  assert.equal(grade, 'hot');

  const spam = await post({ ...hotLead, company_url: 'http://spam' });
  assert.equal(spam.status, 201);

  assert.equal((await fetch(base + '/admin')).status, 401);
  assert.equal((await fetch(base + '/api/admin/leads', { headers: { Authorization: 'Basic ' + Buffer.from('admin:wrong').toString('base64') } })).status, 401);
  assert.equal((await fetch(base + '/admin.js')).status, 401);

  const leads = await (await fetch(base + '/api/admin/leads', { headers: auth })).json();
  assert.equal(leads.length, 1, 'honeypot submission was not stored');
  assert.deepEqual(leads[0].services, ['ecommerce', 'ads']);

  const patched = await (await fetch(`${base}/api/admin/leads/${id}`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'contacted', notes: 'Called, booked demo' }) })).json();
  assert.equal(patched.status, 'contacted');
  assert.equal(patched.notes, 'Called, booked demo');
  const badStatus = await fetch(`${base}/api/admin/leads/${id}`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'bogus' }) });
  assert.equal(badStatus.status, 400);

  const stats = await (await fetch(base + '/api/admin/stats', { headers: auth })).json();
  assert.equal(stats.total, 1);
  assert.deepEqual(stats.bySource, [{ k: 'facebook', n: 1 }]);

  const csv = await (await fetch(base + '/api/admin/leads.csv', { headers: auth })).text();
  assert.match(csv, /^id,created_at,name/);
  assert.match(csv, /Aisha Rahman/);

  const searched = await (await fetch(base + '/api/admin/leads?q=furniture', { headers: auth })).json();
  assert.equal(searched.length, 1);
  const none = await (await fetch(base + '/api/admin/leads?grade=cold', { headers: auth })).json();
  assert.equal(none.length, 0);
});

test('API: rate limits repeated submissions from one IP', async (t) => {
  const db = openDb(':memory:');
  const server = createApp({ db, adminPassword: 'x', webhookUrl: '' });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.close(); db.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const codes = [];
  for (let i = 0; i < 7; i++) {
    const r = await fetch(base + '/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(hotLead) });
    codes.push(r.status);
  }
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429, 429]);
});
