// Brand + qualification settings. Edit this file to change copy, services and scoring.
module.exports = {
  brand: {
    name: 'Baraka Digital Solutions',
    shortName: 'Baraka',
    tagline: 'Digital growth, built to last.',
    headline: 'Turn your online presence into a steady stream of customers.',
    subheadline:
      'Websites, marketing and automation for businesses that want measurable growth. Tell us about your project and get a tailored plan within one business day.',
    email: process.env.BRAND_EMAIL || 'hello@barakadigital.example',
    // Digits only, international format, e.g. 60123456789. Leave empty to hide the WhatsApp button.
    whatsapp: process.env.BRAND_WHATSAPP || '',
    currency: process.env.CURRENCY || 'USD',
  },

  // Each option carries points used by the scoring model (src/scoring.js).
  services: [
    { id: 'website', label: 'Website design & development', points: 15 },
    { id: 'ecommerce', label: 'E-commerce store', points: 20 },
    { id: 'seo', label: 'SEO & content', points: 12 },
    { id: 'ads', label: 'Paid ads (Google / Meta)', points: 15 },
    { id: 'social', label: 'Social media management', points: 8 },
    { id: 'automation', label: 'Automation & CRM setup', points: 18 },
    { id: 'branding', label: 'Branding & design', points: 8 },
  ],

  budgets: [
    { id: 'lt1k', label: 'Under 1,000', points: 0 },
    { id: '1k-3k', label: '1,000 – 3,000', points: 10 },
    { id: '3k-10k', label: '3,000 – 10,000', points: 22 },
    { id: '10k+', label: '10,000+', points: 30 },
    { id: 'unsure', label: 'Not sure yet', points: 5 },
  ],

  timelines: [
    { id: 'asap', label: 'As soon as possible', points: 20 },
    { id: '1-3m', label: 'Within 1–3 months', points: 14 },
    { id: '3-6m', label: 'In 3–6 months', points: 6 },
    { id: 'exploring', label: 'Just exploring', points: 0 },
  ],

  companySizes: [
    { id: 'solo', label: 'Just me', points: 2 },
    { id: '2-10', label: '2–10 people', points: 8 },
    { id: '11-50', label: '11–50 people', points: 12 },
    { id: '50+', label: '50+ people', points: 15 },
  ],

  // Pipeline stages shown in the dashboard, in order.
  statuses: ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'],
};
