const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

function openDb(file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'leads.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS leads (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
      name         TEXT NOT NULL,
      email        TEXT NOT NULL,
      phone        TEXT,
      company      TEXT,
      website      TEXT,
      company_size TEXT,
      services     TEXT NOT NULL DEFAULT '[]',
      budget       TEXT,
      timeline     TEXT,
      message      TEXT,
      score        INTEGER NOT NULL DEFAULT 0,
      grade        TEXT NOT NULL DEFAULT 'cold',
      breakdown    TEXT NOT NULL DEFAULT '{}',
      status       TEXT NOT NULL DEFAULT 'new',
      notes        TEXT NOT NULL DEFAULT '',
      source       TEXT,
      utm_source   TEXT,
      utm_medium   TEXT,
      utm_campaign TEXT,
      referrer     TEXT,
      ip           TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
  `);

  const insertStmt = db.prepare(`
    INSERT INTO leads (name, email, phone, company, website, company_size, services, budget,
      timeline, message, score, grade, breakdown, source, utm_source, utm_medium, utm_campaign,
      referrer, ip)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  function hydrate(row) {
    if (!row) return row;
    return { ...row, services: JSON.parse(row.services), breakdown: JSON.parse(row.breakdown) };
  }

  return {
    raw: db,

    insert(l) {
      const r = insertStmt.run(
        l.name, l.email, l.phone || null, l.company || null, l.website || null,
        l.companySize || null, JSON.stringify(l.services || []), l.budget || null,
        l.timeline || null, l.message || null, l.score, l.grade, JSON.stringify(l.breakdown || {}),
        l.source || null, l.utm_source || null, l.utm_medium || null, l.utm_campaign || null,
        l.referrer || null, l.ip || null,
      );
      return this.get(Number(r.lastInsertRowid));
    },

    get(id) {
      return hydrate(db.prepare('SELECT * FROM leads WHERE id = ?').get(id));
    },

    list({ status, grade, q, limit = 500 } = {}) {
      const where = [];
      const args = [];
      if (status) { where.push('status = ?'); args.push(status); }
      if (grade) { where.push('grade = ?'); args.push(grade); }
      if (q) {
        where.push('(name LIKE ? OR email LIKE ? OR company LIKE ? OR message LIKE ?)');
        const like = `%${q}%`;
        args.push(like, like, like, like);
      }
      const sql = `SELECT * FROM leads ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY created_at DESC, id DESC LIMIT ?`;
      return db.prepare(sql).all(...args, Math.min(Number(limit) || 500, 5000)).map(hydrate);
    },

    update(id, { status, notes }) {
      const sets = [];
      const args = [];
      if (status !== undefined) { sets.push('status = ?'); args.push(status); }
      if (notes !== undefined) { sets.push('notes = ?'); args.push(notes); }
      if (!sets.length) return this.get(id);
      sets.push("updated_at = datetime('now')");
      db.prepare(`UPDATE leads SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
      return this.get(id);
    },

    remove(id) {
      return db.prepare('DELETE FROM leads WHERE id = ?').run(id).changes > 0;
    },

    stats() {
      const one = (sql) => db.prepare(sql).get();
      const many = (sql) => db.prepare(sql).all();
      return {
        total: one('SELECT COUNT(*) n FROM leads').n,
        last7: one("SELECT COUNT(*) n FROM leads WHERE created_at >= datetime('now','-7 days')").n,
        avgScore: Math.round(one('SELECT AVG(score) a FROM leads').a || 0),
        byStatus: many('SELECT status k, COUNT(*) n FROM leads GROUP BY status'),
        byGrade: many('SELECT grade k, COUNT(*) n FROM leads GROUP BY grade'),
        bySource: many(`SELECT COALESCE(NULLIF(utm_source,''), NULLIF(source,''), 'direct') k,
          COUNT(*) n FROM leads GROUP BY k ORDER BY n DESC LIMIT 10`),
        daily: many(`SELECT date(created_at) k, COUNT(*) n FROM leads
          WHERE created_at >= datetime('now','-30 days') GROUP BY k ORDER BY k`),
      };
    },

    close() { db.close(); },
  };
}

module.exports = { openDb };
