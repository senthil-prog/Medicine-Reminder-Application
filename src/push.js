'use strict';
const webpush = require('web-push');
const store = require('./db');
const { db } = store;

const WINDOW_MINUTES = 10; // how long after the scheduled time we still send a reminder
let ready = false;

function init() {
  let pub = store.getSetting('vapid_public');
  let priv = store.getSetting('vapid_private');
  if (!pub || !priv) {
    const keys = webpush.generateVAPIDKeys();
    pub = keys.publicKey;
    priv = keys.privateKey;
    store.setSetting('vapid_public', pub);
    store.setSetting('vapid_private', priv);
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:reminder@example.com', pub, priv);
  ready = true;
  return pub;
}

function publicKey() {
  return store.getSetting('vapid_public');
}

function saveSubscription(sub) {
  if (!sub || typeof sub.endpoint !== 'string' || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    throw store.httpError(400, 'Invalid push subscription.');
  }
  db.prepare(
    `INSERT INTO push_subs (endpoint, p256dh, auth) VALUES (?,?,?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`
  ).run(sub.endpoint, sub.keys.p256dh, sub.keys.auth);
}

function removeSubscription(endpoint) {
  db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(endpoint);
}

async function sendToAll(payload) {
  if (!ready) return 0;
  const subs = db.prepare('SELECT * FROM push_subs').all();
  const body = JSON.stringify(payload);
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 3600 });
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) removeSubscription(s.endpoint);
        else console.warn('[push] send failed:', err.statusCode || err.message);
      }
    })
  );
  return sent;
}

function nowIn(timeZone) {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
  } catch {
    tz = 'UTC';
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const g = (t) => parts.find((p) => p.type === t).value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` };
}

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

async function tick() {
  try {
    const tz = store.getSetting('timezone', 'UTC');
    const { date, time } = nowIn(tz);
    const nowM = toMin(time);
    const due = store
      .dosesForDate(date)
      .filter((d) => d.status === 'pending' && toMin(d.time) <= nowM && nowM - toMin(d.time) <= WINDOW_MINUTES);
    if (!due.length) return;

    const fresh = due.filter((d) => {
      const r = db.prepare('INSERT OR IGNORE INTO notified (schedule_id, date) VALUES (?, ?)').run(d.schedule_id, date);
      return r.changes > 0;
    });
    if (!fresh.length) return;

    const byTime = new Map();
    fresh.forEach((d) => byTime.set(d.time, [...(byTime.get(d.time) || []), d]));
    for (const [t, list] of byTime) {
      await sendToAll({
        title: list.length > 1 ? `${list.length} medicines due` : 'Time for your medicine',
        body: list.map((d) => (d.dosage ? `${d.name} · ${d.dosage}` : d.name)).join('\n'),
        time: t,
        doses: list.map((d) => ({ schedule_id: d.schedule_id, date })),
      });
    }
  } catch (err) {
    console.error('[scheduler] tick failed:', err);
  }
}

function startScheduler() {
  init();
  db.prepare("DELETE FROM notified WHERE date < date('now', '-7 days')").run();
  setInterval(tick, 20 * 1000);
  setTimeout(tick, 2000);
}

module.exports = { startScheduler, publicKey, saveSubscription, removeSubscription, sendToAll, nowIn };
