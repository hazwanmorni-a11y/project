(async function () {
  const $ = (s) => document.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    kids.flat().forEach((c) => el.append(c instanceof Node ? c : document.createTextNode(c ?? '')));
    return el;
  };
  const api = async (url, opts) => {
    const r = await fetch(url, opts);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    return r.json();
  };

  const meta = await api('/api/admin/meta');
  $('#brand-name').textContent = meta.brand.shortName;
  const label = (list, id) => (list.find((o) => o.id === id) || {}).label || id || '–';
  meta.statuses.forEach((s) => $('#f-status').append(h('option', { value: s }, s[0].toUpperCase() + s.slice(1))));

  const fmtDate = (s) => new Date(s.replace(' ', 'T') + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const sourceOf = (l) => l.utm_source || l.source || 'direct';

  function bars(el, rows, order) {
    el.innerHTML = '';
    const map = Object.fromEntries(rows.map((r) => [r.k, r.n]));
    const keys = order || rows.map((r) => r.k);
    const max = Math.max(1, ...keys.map((k) => map[k] || 0));
    if (!keys.length) el.append(h('div', { class: 'muted' }, 'No data yet'));
    keys.forEach((k) => {
      const n = map[k] || 0;
      el.append(h('div', { class: 'bar-row' },
        h('span', { style: 'text-transform:capitalize; overflow:hidden; text-overflow:ellipsis' }, k),
        h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${(n / max) * 100}%` })),
        h('span', { class: 'n' }, String(n))));
    });
  }

  async function loadStats() {
    const s = await api('/api/admin/stats');
    $('#t-total').textContent = s.total;
    $('#t-7').textContent = s.last7;
    $('#t-hot').textContent = (s.byGrade.find((g) => g.k === 'hot') || { n: 0 }).n;
    $('#t-avg').textContent = s.avgScore;
    bars($('#p-status'), s.byStatus, meta.statuses);
    bars($('#p-grade'), s.byGrade, ['hot', 'warm', 'cool', 'cold']);
    bars($('#p-source'), s.bySource);
  }

  function query() {
    const p = new URLSearchParams();
    if ($('#q').value.trim()) p.set('q', $('#q').value.trim());
    if ($('#f-status').value) p.set('status', $('#f-status').value);
    if ($('#f-grade').value) p.set('grade', $('#f-grade').value);
    return p.toString();
  }

  async function loadLeads() {
    const qs = query();
    $('#export').href = '/api/admin/leads.csv' + (qs ? '?' + qs : '');
    const leads = await api('/api/admin/leads' + (qs ? '?' + qs : ''));
    const tbody = $('#rows');
    tbody.innerHTML = '';
    $('#empty').hidden = leads.length > 0;
    leads.forEach((l) => {
      tbody.append(h('tr', { onclick: () => openLead(l.id) },
        h('td', { class: 'muted' }, fmtDate(l.created_at)),
        h('td', {}, h('strong', {}, l.name), h('div', { class: 'muted' }, l.email)),
        h('td', {}, l.company || '–'),
        h('td', { class: 'wrap-cell' }, l.services.map((s) => label(meta.services, s)).join(', ')),
        h('td', {}, label(meta.budgets, l.budget)),
        h('td', {}, h('span', { class: `pill g-${l.grade}` }, `${l.grade} · ${l.score}`)),
        h('td', {}, h('span', { class: 'status' }, l.status)),
        h('td', { class: 'muted' }, sourceOf(l))));
    });
  }

  async function openLead(id) {
    const l = await api('/api/admin/leads/' + id);
    const body = $('#dlg-body');
    body.innerHTML = '';
    const statusSel = h('select', {}, meta.statuses.map((s) => {
      const o = h('option', { value: s }, s[0].toUpperCase() + s.slice(1));
      if (s === l.status) o.selected = true;
      return o;
    }));
    const notes = h('textarea', { placeholder: 'Call notes, next steps…' });
    notes.value = l.notes || '';
    const phoneDigits = (l.phone || '').replace(/\D/g, '');
    const site = l.website ? (/^https?:\/\//i.test(l.website) ? l.website : 'https://' + l.website) : '';

    body.append(
      h('div', { style: 'display:flex; justify-content:space-between; align-items:start; gap:12px' },
        h('div', {}, h('h2', {}, l.name), h('div', { class: 'muted' }, `${l.company || 'No company'} · received ${fmtDate(l.created_at)}`)),
        h('span', { class: `pill g-${l.grade}` }, `${l.grade} · ${l.score}`)),
      h('dl', { class: 'kv' },
        h('dt', {}, 'Email'), h('dd', {}, h('a', { href: 'mailto:' + l.email }, l.email)),
        h('dt', {}, 'Phone'), h('dd', {}, l.phone ? [h('a', { href: 'tel:' + l.phone }, l.phone), phoneDigits ? h('span', {}, ' · ', h('a', { href: 'https://wa.me/' + phoneDigits, target: '_blank', rel: 'noopener' }, 'WhatsApp')) : ''] : '–'),
        h('dt', {}, 'Website'), h('dd', {}, site ? h('a', { href: site, target: '_blank', rel: 'noopener noreferrer' }, l.website) : '–'),
        h('dt', {}, 'Services'), h('dd', {}, l.services.map((s) => label(meta.services, s)).join(', ')),
        h('dt', {}, 'Budget'), h('dd', {}, `${label(meta.budgets, l.budget)} ${meta.brand.currency}`),
        h('dt', {}, 'Timeline'), h('dd', {}, label(meta.timelines, l.timeline)),
        h('dt', {}, 'Team size'), h('dd', {}, label(meta.companySizes, l.company_size)),
        h('dt', {}, 'Source'), h('dd', {}, [sourceOf(l), l.utm_medium, l.utm_campaign].filter(Boolean).join(' / ')),
        h('dt', {}, 'Referrer'), h('dd', {}, l.referrer || '–')),
      l.message ? h('div', { class: 'msg' }, l.message) : '',
      h('p', { class: 'breakdown' }, 'Score breakdown: ' + Object.entries(l.breakdown).map(([k, v]) => `${k} ${v}`).join(' · ')),
      h('label', { class: 'lbl' }, 'Stage'), statusSel,
      h('label', { class: 'lbl', style: 'margin-top:12px' }, 'Notes'), notes,
      h('div', { class: 'dlg-actions' },
        h('button', { class: 'btn btn-ghost', style: 'color:var(--danger)', onclick: async () => {
          if (!confirm(`Delete lead from ${l.name}? This cannot be undone.`)) return;
          await api('/api/admin/leads/' + l.id, { method: 'DELETE' });
          $('#dlg').close(); refresh();
        } }, 'Delete'),
        h('div', { style: 'display:flex; gap:8px' },
          h('button', { class: 'btn btn-ghost', onclick: () => $('#dlg').close() }, 'Close'),
          h('button', { class: 'btn btn-primary', onclick: async (e) => {
            e.target.disabled = true;
            await api('/api/admin/leads/' + l.id, {
              method: 'PATCH', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: statusSel.value, notes: notes.value }),
            });
            $('#dlg').close(); refresh();
          } }, 'Save'))));
    $('#dlg').showModal();
  }

  const refresh = () => Promise.all([loadStats(), loadLeads()]).catch((e) => alert(e.message));
  let t;
  $('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadLeads, 250); });
  $('#f-status').addEventListener('change', loadLeads);
  $('#f-grade').addEventListener('change', loadLeads);
  $('#refresh').addEventListener('click', refresh);
  refresh();
})();
