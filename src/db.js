'use strict';
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'medicine.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS medicines (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  dosage      TEXT NOT NULL DEFAULT '',
  form        TEXT NOT NULL DEFAULT 'tablet',
  color       TEXT NOT NULL DEFAULT '#0f9d8a',
  notes       TEXT NOT NULL DEFAULT '',
  start_date  TEXT NOT NULL,
  end_date    TEXT,
  stock       INTEGER,
  refill_at   INTEGER NOT NULL DEFAULT 5,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS schedules (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  time        TEXT NOT NULL,
  days        TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6'
);
CREATE TABLE IF NOT EXISTS dose_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  date        TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('taken','skipped')),
  logged_at   TEXT NOT NULL,
  UNIQUE (schedule_id, date)
);
CREATE TABLE IF NOT EXISTS notified (
  schedule_id INTEGER NOT NULL,
  date        TEXT NOT NULL,
  PRIMARY KEY (schedule_id, date)
);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint   TEXT PRIMARY KEY,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_schedules_med ON schedules(medicine_id);
CREATE INDEX IF NOT EXISTS idx_logs_date ON dose_logs(date);
`);

/* ---------- helpers ---------- */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'other'];

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function getSetting(key, def = null) {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? r.value : def;
}
function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

/* ---------- medicines ---------- */
function listMedicines() {
  const meds = db.prepare('SELECT * FROM medicines ORDER BY active DESC, name COLLATE NOCASE').all();
  const sch = db.prepare('SELECT * FROM schedules ORDER BY time').all();
  return meds.map((m) => shapeMedicine(m, sch.filter((s) => s.medicine_id === m.id)));
}

function getMedicine(id) {
  const m = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
  if (!m) return null;
  const sch = db.prepare('SELECT * FROM schedules WHERE medicine_id = ? ORDER BY time').all(id);
  return shapeMedicine(m, sch);
}

function shapeMedicine(m, schedules) {
  return {
    ...m,
    active: !!m.active,
    times: schedules.map((s) => ({
      id: s.id,
      time: s.time,
      days: s.days.split(',').map(Number),
    })),
  };
}

function cleanMedicine(body) {
  body = body || {};
  const name = String(body.name || '').trim();
  if (!name) throw httpError(400, 'Enter the medicine name.');
  if (name.length > 80) throw httpError(400, 'Medicine name is too long (max 80 characters).');

  const dosage = String(body.dosage || '').trim().slice(0, 60);
  const form = FORMS.includes(body.form) ? body.form : 'tablet';
  const color = /^#[0-9a-fA-F]{6}$/.test(body.color || '') ? body.color : '#0f9d8a';
  const notes = String(body.notes || '').trim().slice(0, 300);

  if (!isValidDate(body.start_date)) throw httpError(400, 'Choose a valid start date.');
  const start_date = body.start_date;
  let end_date = null;
  if (body.end_date !== null && body.end_date !== undefined && body.end_date !== '') {
    if (!isValidDate(body.end_date)) throw httpError(400, 'Choose a valid end date.');
    if (body.end_date < start_date) throw httpError(400, 'End date must be on or after the start date.');
    end_date = body.end_date;
  }

  let stock = null;
  if (body.stock !== null && body.stock !== undefined && body.stock !== '') {
    stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) throw httpError(400, 'Stock must be a whole number of 0 or more.');
  }
  let refill_at = 5;
  if (body.refill_at !== null && body.refill_at !== undefined && body.refill_at !== '') {
    refill_at = Number(body.refill_at);
    if (!Number.isInteger(refill_at) || refill_at < 0 || refill_at > 100000) throw httpError(400, 'Refill alert must be a whole number of 0 or more.');
  }

  if (!Array.isArray(body.times) || body.times.length < 1) throw httpError(400, 'Add at least one reminder time.');
  if (body.times.length > 12) throw httpError(400, 'You can add up to 12 reminder times.');
  const times = body.times.map((t) => {
    if (!t || !TIME_RE.test(t.time || '')) throw httpError(400, 'Enter valid reminder times.');
    const days = Array.isArray(t.days) ? [...new Set(t.days.map(Number))] : [];
    if (!days.length || days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw httpError(400, 'Pick at least one day of the week.');
    days.sort();
    const id = Number.isInteger(t.id) ? t.id : null;
    return { id, time: t.time, days: days.join(',') };
  });

  const active = body.active === undefined ? 1 : body.active ? 1 : 0;
  return { name, dosage, form, color, notes, start_date, end_date, stock, refill_at, active, times };
}

const saveMedicineTx = db.transaction((c, id) => {
  let mid = id;
  if (id) {
    const r = db
      .prepare(
        `UPDATE medicines SET name=?, dosage=?, form=?, color=?, notes=?, start_date=?, end_date=?, stock=?, refill_at=?, active=? WHERE id=?`
      )
      .run(c.name, c.dosage, c.form, c.color, c.notes, c.start_date, c.end_date, c.stock, c.refill_at, c.active, id);
    if (!r.changes) throw httpError(404, 'Medicine not found.');
  } else {
    const r = db
      .prepare(
        `INSERT INTO medicines (name, dosage, form, color, notes, start_date, end_date, stock, refill_at, active)
         VALUES (?,?,?,?,?,?,?,?,?,?)`
      )
      .run(c.name, c.dosage, c.form, c.color, c.notes, c.start_date, c.end_date, c.stock, c.refill_at, c.active);
    mid = Number(r.lastInsertRowid);
  }
  const existing = db.prepare('SELECT id FROM schedules WHERE medicine_id = ?').all(mid).map((r) => r.id);
  const keep = new Set();
  for (const t of c.times) {
    if (t.id && existing.includes(t.id)) {
      db.prepare('UPDATE schedules SET time=?, days=? WHERE id=?').run(t.time, t.days, t.id);
      keep.add(t.id);
    } else {
      const r = db.prepare('INSERT INTO schedules (medicine_id, time, days) VALUES (?,?,?)').run(mid, t.time, t.days);
      keep.add(Number(r.lastInsertRowid));
    }
  }
  for (const sid of existing) {
    if (!keep.has(sid)) db.prepare('DELETE FROM schedules WHERE id = ?').run(sid);
  }
  return mid;
});

function saveMedicine(body, id = null) {
  const c = cleanMedicine(body);
  const mid = saveMedicineTx(c, id);
  return getMedicine(mid);
}

function setMedicineActive(id, active) {
  const r = db.prepare('UPDATE medicines SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
  if (!r.changes) throw httpError(404, 'Medicine not found.');
  return getMedicine(id);
}

function deleteMedicine(id) {
  const r = db.prepare('DELETE FROM medicines WHERE id = ?').run(id);
  if (!r.changes) throw httpError(404, 'Medicine not found.');
}

/* ---------- doses ---------- */
function dosesForDate(date) {
  const dow = String(new Date(date + 'T00:00:00Z').getUTCDay());
  const rows = db
    .prepare(
      `SELECT s.id AS schedule_id, s.time, s.days,
              m.id AS medicine_id, m.name, m.dosage, m.form, m.color, m.notes, m.stock, m.refill_at,
              l.status, l.logged_at
       FROM schedules s
       JOIN medicines m ON m.id = s.medicine_id
       LEFT JOIN dose_logs l ON l.schedule_id = s.id AND l.date = ?
       WHERE m.active = 1 AND m.start_date <= ? AND (m.end_date IS NULL OR m.end_date >= ?)
       ORDER BY s.time, m.name COLLATE NOCASE`
    )
    .all(date, date, date);
  return rows
    .filter((r) => r.days.split(',').includes(dow))
    .map(({ days, ...r }) => ({ ...r, date, status: r.status || 'pending' }));
}

const logDoseTx = db.transaction((scheduleId, date, status) => {
  const s = db
    .prepare(
      `SELECT s.id, s.medicine_id, m.stock FROM schedules s JOIN medicines m ON m.id = s.medicine_id WHERE s.id = ?`
    )
    .get(scheduleId);
  if (!s) throw httpError(404, 'This reminder no longer exists.');
  const prev = db.prepare('SELECT status FROM dose_logs WHERE schedule_id = ? AND date = ?').get(scheduleId, date);
  const prevStatus = prev ? prev.status : 'pending';

  if (status === 'pending') {
    db.prepare('DELETE FROM dose_logs WHERE schedule_id = ? AND date = ?').run(scheduleId, date);
  } else {
    db.prepare(
      `INSERT INTO dose_logs (schedule_id, medicine_id, date, status, logged_at) VALUES (?,?,?,?,?)
       ON CONFLICT(schedule_id, date) DO UPDATE SET status = excluded.status, logged_at = excluded.logged_at`
    ).run(scheduleId, s.medicine_id, date, status, new Date().toISOString());
  }

  if (s.stock !== null) {
    if (status === 'taken' && prevStatus !== 'taken') {
      db.prepare('UPDATE medicines SET stock = MAX(0, stock - 1) WHERE id = ?').run(s.medicine_id);
    } else if (status !== 'taken' && prevStatus === 'taken') {
      db.prepare('UPDATE medicines SET stock = stock + 1 WHERE id = ?').run(s.medicine_id);
    }
  }
});

function logDose(scheduleId, date, status) {
  if (!Number.isInteger(scheduleId)) throw httpError(400, 'Invalid reminder.');
  if (!isValidDate(date)) throw httpError(400, 'Invalid date.');
  if (!['taken', 'skipped', 'pending'].includes(status)) throw httpError(400, 'Invalid status.');
  logDoseTx(scheduleId, date, status);
  return dosesForDate(date).find((d) => d.schedule_id === scheduleId) || null;
}

/* ---------- stats & history ---------- */
function dayStats(date) {
  const doses = dosesForDate(date);
  return {
    date,
    expected: doses.length,
    taken: doses.filter((d) => d.status === 'taken').length,
    skipped: doses.filter((d) => d.status === 'skipped').length,
  };
}

function getStats(today) {
  const last7 = [];
  for (let i = 6; i >= 0; i--) last7.push(dayStats(addDays(today, -i)));

  const past = last7.filter((d) => d.date !== today && d.expected > 0);
  const exp = past.reduce((a, d) => a + d.expected, 0);
  const tk = past.reduce((a, d) => a + d.taken, 0);
  const adherence = exp ? Math.round((tk / exp) * 100) : null;

  let streak = 0;
  const minStart = db.prepare('SELECT MIN(start_date) AS d FROM medicines').get().d;
  if (minStart) {
    const t = dayStats(today);
    if (t.expected > 0 && t.taken === t.expected) streak++;
    for (let i = 1; i <= 365; i++) {
      const d = addDays(today, -i);
      if (d < minStart) break;
      const s = dayStats(d);
      if (s.expected === 0) continue;
      if (s.taken === s.expected) streak++;
      else break;
    }
  }

  const low_stock = db
    .prepare(
      `SELECT id, name, stock, refill_at FROM medicines
       WHERE active = 1 AND stock IS NOT NULL AND stock <= refill_at ORDER BY stock, name COLLATE NOCASE`
    )
    .all();

  return { last7, adherence, streak, low_stock };
}

function getHistory(endDate, days) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(endDate, -i);
    out.push({ date, doses: dosesForDate(date) });
  }
  return out;
}

function exportAll() {
  return {
    exported_at: new Date().toISOString(),
    medicines: listMedicines(),
    dose_logs: db.prepare('SELECT * FROM dose_logs ORDER BY date DESC, schedule_id').all(),
  };
}

module.exports = {
  db, DATE_RE, TIME_RE, httpError, isValidDate, addDays,
  getSetting, setSetting,
  listMedicines, getMedicine, saveMedicine, setMedicineActive, deleteMedicine,
  dosesForDate, logDose, getStats, getHistory, exportAll,
};
