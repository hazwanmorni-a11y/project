(async function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const form = $('#lead-form');
  let step = 1;

  // Capture attribution once per visit so it survives navigation within the page.
  const params = new URLSearchParams(location.search);
  const attribution = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'source']) {
    if (params.get(k)) attribution[k] = params.get(k);
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem('baraka_attr') || '{}');
    Object.assign(saved, attribution);
    sessionStorage.setItem('baraka_attr', JSON.stringify(saved));
    Object.assign(attribution, saved);
  } catch { /* storage unavailable */ }
  attribution.referrer = document.referrer || '';

  const cfg = await fetch('/api/config').then((r) => r.json());
  const b = cfg.brand;
  $$('[data-brand]').forEach((el) => { if (b[el.dataset.brand]) el.textContent = b[el.dataset.brand]; });
  $('#year').textContent = new Date().getFullYear();
  const mail = $('#footer-email');
  mail.textContent = b.email; mail.href = 'mailto:' + b.email;
  if (b.whatsapp) {
    const wa = $('#wa');
    wa.href = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`Hi ${b.shortName}, I'd like to discuss a project.`)}`;
    wa.hidden = false;
  }

  function chips(containerId, options, type) {
    const box = $('#' + containerId);
    options.forEach((o) => {
      const label = document.createElement('label');
      label.className = 'chip';
      const input = document.createElement('input');
      input.type = type; input.name = containerId; input.value = o.id;
      const span = document.createElement('span');
      span.textContent = o.label;
      label.append(input, span);
      box.append(label);
    });
  }
  chips('services', cfg.services, 'checkbox');
  chips('budget', cfg.budgets, 'radio');
  chips('timeline', cfg.timelines, 'radio');
  chips('companySize', cfg.companySizes, 'radio');

  const value = (name) => (form.querySelector(`[name="${name}"]:checked`) || {}).value || '';
  const values = (name) => $$(`[name="${name}"]:checked`, form).map((i) => i.value);
  const setErr = (k, msg) => { const el = $(`[data-err="${k}"]`); if (el) el.textContent = msg || ''; };
  const clearErrs = () => $$('[data-err]').forEach((e) => (e.textContent = ''));

  function validate(n) {
    clearErrs();
    let ok = true;
    if (n === 1 && !values('services').length) { setErr('services', 'Pick at least one service.'); ok = false; }
    if (n === 2) {
      if (!value('budget')) { setErr('budget', 'Choose a budget range.'); ok = false; }
      if (!value('timeline')) { setErr('timeline', 'Choose a timeline.'); ok = false; }
    }
    if (n === 3) {
      if (form.name.value.trim().length < 2) { setErr('name', 'Please enter your name.'); ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.value.trim())) { setErr('email', 'Please enter a valid email address.'); ok = false; }
    }
    return ok;
  }

  function go(n) {
    step = n;
    $$('.step').forEach((s) => s.classList.toggle('active', Number(s.dataset.step) === n));
    $('#bar').style.width = `${(n / 3) * 100}%`;
    const first = $(`.step[data-step="${n}"] input:not([type=hidden])`);
    if (first && n === 3) first.focus({ preventScroll: true });
  }

  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]') && validate(step)) go(step + 1);
    if (e.target.closest('[data-back]')) go(step - 1);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(3)) return;
    const btn = $('#submit');
    btn.disabled = true; btn.textContent = 'Sending…';
    const payload = {
      services: values('services'),
      budget: value('budget'),
      timeline: value('timeline'),
      companySize: value('companySize'),
      name: form.name.value, email: form.email.value, phone: form.phone.value,
      company: form.company.value, website: form.website.value, message: form.message.value,
      company_url: form.company_url.value,
      ...attribution,
    };
    try {
      const res = await fetch('/api/leads', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.errors) {
          Object.entries(data.errors).forEach(([k, v]) => setErr(k, v));
          const firstStep = data.errors.services ? 1 : (data.errors.budget || data.errors.timeline) ? 2 : 3;
          go(firstStep);
        } else setErr('form', data.error || 'Something went wrong. Please try again.');
        return;
      }
      form.hidden = true;
      $('#success').hidden = false;
      if (b.whatsapp) {
        $('#success-extra').innerHTML = '';
        const a = document.createElement('a');
        a.className = 'btn btn-primary';
        a.href = $('#wa').href; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'Need it sooner? Message us on WhatsApp';
        $('#success-extra').append(a);
      }
      if (window.gtag) window.gtag('event', 'generate_lead');
      if (window.fbq) window.fbq('track', 'Lead');
    } catch {
      setErr('form', 'Network error. Please check your connection and try again.');
    } finally {
      btn.disabled = false; btn.textContent = 'Get my growth plan';
    }
  });

  go(1);
})();
