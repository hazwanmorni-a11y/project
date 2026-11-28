const config = require('./config');

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'icloud.com',
  'aol.com', 'proton.me', 'protonmail.com', 'ymail.com', 'mail.com', 'gmx.com',
]);

function pointsFor(list, id) {
  const opt = list.find((o) => o.id === id);
  return opt ? opt.points : 0;
}

/**
 * Score a lead from 0–100 and return the breakdown so the team can see why.
 * Grades: hot ≥ 70, warm ≥ 45, cool ≥ 25, otherwise cold.
 */
function scoreLead(lead) {
  const breakdown = {};

  breakdown.budget = pointsFor(config.budgets, lead.budget);
  breakdown.timeline = pointsFor(config.timelines, lead.timeline);
  breakdown.companySize = pointsFor(config.companySizes, lead.companySize);

  const services = Array.isArray(lead.services) ? lead.services : [];
  const servicePts = services.map((s) => pointsFor(config.services, s));
  // Best service counts fully; each extra one adds a little (cross-sell potential), capped.
  breakdown.services = servicePts.length
    ? Math.min(25, Math.max(...servicePts) + 2 * (servicePts.length - 1))
    : 0;

  const domain = String(lead.email || '').split('@')[1]?.toLowerCase() || '';
  breakdown.businessEmail = domain && !FREE_EMAIL_DOMAINS.has(domain) ? 5 : 0;

  breakdown.hasPhone = lead.phone && String(lead.phone).replace(/\D/g, '').length >= 7 ? 3 : 0;

  const msgLen = String(lead.message || '').trim().length;
  breakdown.detail = msgLen >= 150 ? 5 : msgLen >= 40 ? 3 : 0;

  const raw = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const score = Math.max(0, Math.min(100, raw));
  const grade = score >= 70 ? 'hot' : score >= 45 ? 'warm' : score >= 25 ? 'cool' : 'cold';

  return { score, grade, breakdown };
}

module.exports = { scoreLead, FREE_EMAIL_DOMAINS };
