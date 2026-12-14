'use strict';
(() => {
  /* ================= helpers ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const fmtTime = (t) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`; };
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (s, opts) => parseYmd(s).toLocaleDateString(undefined, opts);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const COLORS = ['#0f9d8a', '#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#eab308', '#ef4444', '#64748b'];
  const FORMS = [
    ['tablet', 'Tablet'], ['capsule', 'Capsule'], ['syrup', 'Syrup'],
    ['injection', 'Injection'], ['drops', 'Drops'], ['other', 'Other'],
  ];

  const daysLabel = (days) => {
    const s = [...days].sort().join(',');
    if (s === '0,1,2,3,4,5,6') return 'Every day';
    if (s === '1,2,3,4,5') return 'Weekdays';
    if (s === '0,6') return 'Weekends';
    return [...days].sort().map((d) => DAY_NAMES[d]).join(', ');
  };

  const ICON = {
    check: '<svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    alert: '<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20L12 3zM12 10v4M12 17h0"/></svg>',
  };

  function formIcon(form, color) {
    const c = color || '#0f9d8a';
    const w = 'fill="#fff" fill-opacity=".6"';
    const shapes = {
      tablet: `<circle cx="16" cy="16" r="11" fill="${c}"/><path d="M8.5 16h15" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round"/>`,
      capsule: `<g transform="rotate(-45 16 16)"><rect x="3" y="10" width="26" height="12" rx="6" fill="${c}"/><path d="M16 10h7a6 6 0 0 1 0 12h-7z" ${w}/></g>`,
      syrup: `<rect x="11" y="4" width="10" height="5" rx="1.5" fill="${c}"/><path d="M10 10h12v15a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3z" fill="${c}"/><rect x="10" y="15" width="12" height="7" ${w}/>`,
      injection: `<g transform="rotate(45 16 16)"><rect x="12" y="7" width="8" height="15" rx="2" fill="${c}"/><rect x="14.5" y="22" width="3" height="6" fill="${c}"/><rect x="9" y="4" width="14" height="3" rx="1.5" fill="${c}"/><rect x="12" y="12" width="8" height="5" ${w}/></g>`,
      drops: `<path d="M16 3c5.5 7.5 8.5 11.5 8.5 16a8.5 8.5 0 0 1-17 0C7.5 14.500 10.500 10.500 16 3z" fill="${c}"/><path d="M11.500 20a4.500 4.500 0 0 0 4.500 4.500" stroke="#fff" stroke-opacity=".75" stroke-width="2" fill="none" stroke-linecap="round"/>`,
      other: `<rect x="4" y="4" width="24" height="24" rx="8" fill="${c}"/><path d="M16 10v12M10 16h12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    };
    return `<svg viewBox="0 0 32 32" aria-hidden="true">${shapes[form] || shapes.other}</svg>`;
  }

  async function api(method, url, body) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Cannot reach the server. Check your connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  /* ================= state ================= */
  const state = {
    route: 'today',
    meds: [],
    today: { date: ymd(), doses: [] },
    stats: null,
    history: [],
    just: null,
  };
  let renderToken = 0;

  /* ================= theme ================= */
  function getTheme() { try { return localStorage.getItem('mm-theme') || 'system'; } catch { return 'system'; } }
  function setTheme(t) {
    try { localStorage.setItem('mm-theme', t); } catch { /* ignore */ }
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    syncThemeColor();
  }
  function syncThemeColor() {
    const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#07130f' : '#0f9d8a');
  }

  /* ================= toast / overlay ================= */
  function toast(msg, type = 'ok') {
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'err' ? ' err' : '');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 2800);
  }

  function lockScroll(on) { document.body.style.overflow = on ? 'hidden' : ''; }

  function openOverlay(html, cls = 'sheet') {
    const o = $('#overlay');
    o.innerHTML = `<div class="backdrop" data-action="close-overlay"></div><div class="${cls}" role="dialog" aria-modal="true">${html}</div>`;
    lockScroll(true);
    requestAnimationFrame(() => requestAnimationFrame(() => o.classList.add('open')));
  }
  function closeOverlay() {
    const o = $('#overlay');
    o.classList.remove('open');
    lockScroll(false);
    setTimeout(() => { if (!o.classList.contains('open')) o.innerHTML = ''; }, 420);
  }

  function confirmDialog({ title, text, ok = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      openOverlay(
        `<h3>${esc(title)}</h3><p>${esc(text)}</p>
         <div class="btn-row"><button class="btn btn-ghost" data-r="0">Cancel</button>
         <button class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-r="1">${esc(ok)}</button></div>`,
        'dialog'
      );
      const o = $('#overlay');
      const handler = (e) => {
        const b = e.target.closest('[data-r]');
        const bd = e.target.closest('.backdrop');
        if (!b && !bd) return;
        e.stopPropagation();
        o.removeEventListener('click', handler, true);
        closeOverlay();
        resolve(b ? b.dataset.r === '1' : false);
      };
      o.addEventListener('click', handler, true);
    });
  }

  /* ================= data loading ================= */
  const loadToday = async () => { state.today = await api('GET', `/api/today?date=${ymd()}`); };
  const loadMeds = async () => { state.meds = (await api('GET', '/api/medicines')).medicines; };
  const loadStats = async () => { state.stats = await api('GET', `/api/stats?date=${ymd()}`); };
  const loadHistory = async () => { state.history = (await api('GET', `/api/history?end=${ymd()}&days=14`)).days; };

  async function loadForRoute(route) {
    if (route === 'today') await Promise.all([loadToday(), loadStats()]);
    else if (route === 'medicines') await loadMeds();
    else if (route === 'history') await Promise.all([loadStats(), loadHistory()]);
  }

  /* ================= views ================= */
  const period = (t) => { const h = Number(t.slice(0, 2)); return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night'; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function untilLabel(mins) {
    const h = Math.floor(mins / 60), m = mins % 60;
    return h ? `In ${h}h${m ? ' ' + m + 'm' : ''}` : `In ${m} min`;
  }

  function doseCard(d, i) {
    const diff = nowMin() - toMin(d.time);
    let tag = '';
    if (d.status === 'taken') {
      const at = d.logged_at ? new Date(d.logged_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
      tag = `<span class="tag ok">Taken${at ? ' at ' + esc(at) : ''}</span>`;
    } else if (d.status === 'skipped') tag = '<span class="tag skip">Skipped</span>';
    else if (diff >= 0 && diff <= 60) tag = '<span class="tag due">Due now</span>';
    else if (diff > 60) tag = '<span class="tag late">Overdue</span>';
    else tag = `<span class="tag soon">${untilLabel(-diff)}</span>`;

    const actions = d.status === 'pending'
      ? `<button class="btn btn-ghost" data-action="dose" data-id="${d.schedule_id}" data-status="skipped" data-date="${d.date}">${ICON.x}Skip</button>
         <button class="btn btn-primary btn-taken" data-action="dose" data-id="${d.schedule_id}" data-status="taken" data-date="${d.date}">${ICON.check}Mark taken</button>`
      : `<button class="btn btn-ghost btn-sm" data-action="dose" data-id="${d.schedule_id}" data-status="pending" data-date="${d.date}">${ICON.undo}Undo</button>`;

    return `<article class="card dose reveal is-${d.status}${state.just === d.schedule_id ? ' just' : ''}" style="--c:${esc(d.color)};--i:${i}">
      <div class="pill">${formIcon(d.form, d.color)}</div>
      <div class="dose-main">
        <div class="dose-name">${esc(d.name)}</div>
        <div class="dose-meta">${esc(d.dosage || FORMS.find((f) => f[0] === d.form)?.[1] || '')}</div>
        <div class="dose-time"><span class="time-chip">${fmtTime(d.time)}</span>${tag}</div>
      </div>
      <div class="dose-actions">${actions}</div>
    </article>`;
  }

  function viewToday() {
    const { doses } = state.today;
    const total = doses.length;
    const taken = doses.filter((d) => d.status === 'taken').length;
    const pending = doses.filter((d) => d.status === 'pending');
    const hour = new Date().getHours();
    const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const FULL = 2 * Math.PI * 44;
    const target = FULL * (1 - (total ? taken / total : 0));

    let title, note;
    if (!total) { title = 'Nothing scheduled'; note = 'Add a medicine to start your reminders.'; }
    else if (!pending.length) { title = 'All done for today'; note = `You handled all ${plural(total, 'dose')}.`; }
    else {
      title = `${plural(pending.length, 'dose')} left`;
      const next = pending.find((d) => toMin(d.time) >= nowMin()) || pending[0];
      note = `Next: ${next.name} at ${fmtTime(next.time)}`;
    }

    let html = `<div class="page-in">
      <section class="hero reveal">
        <div class="hero-text">
          <div class="hero-hello">${hello} · ${fmtDate(state.today.date, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          <h1 class="hero-title">${esc(title)}</h1>
          <p class="hero-note">${esc(note)}</p>
        </div>
        <div class="ring" role="img" aria-label="${taken} of ${total} doses taken">
          <svg viewBox="0 0 104 104"><circle class="track" cx="52" cy="52" r="44" fill="none" stroke-width="10"/>
            <circle class="bar" cx="52" cy="52" r="44" fill="none" stroke-width="10" style="--full:${FULL.toFixed(2)};--target:${target.toFixed(2)}"/></svg>
          <div class="ring-num"><div>${taken}/${total}<small>taken</small></div></div>
        </div>
      </section>`;

    const low = state.stats?.low_stock || [];
    if (low.length) {
      html += `<div class="banner reveal" style="--i:1">${ICON.alert}<span>Running low: ${low.map((m) => `${esc(m.name)} (${m.stock} left)`).join(', ')}</span><a href="#/medicines">Review</a></div>`;
    }

    if (!total) {
      html += `<div class="card empty reveal" style="--i:2;margin-top:18px">
        <div class="art">${formIcon('capsule', 'var(--primary)')}</div>
        <h3>No doses today</h3><p>Add your medicines and times once. MediMinder reminds you every day.</p>
        <button class="btn btn-primary" data-action="add-med">${ICON.plus}Add medicine</button></div>`;
    } else {
      let idx = 2;
      const groups = [];
      doses.forEach((d) => {
        const p = period(d.time);
        const g = groups.find((x) => x.p === p);
        if (g) g.items.push(d); else groups.push({ p, items: [d] });
      });
      groups.forEach((g) => {
        html += `<h2 class="section-title reveal" style="--i:${idx}">${g.p}<span class="count">${g.items.length}</span></h2>`;
        g.items.forEach((d) => { html += doseCard(d, idx++); });
      });
    }
    return html + '</div>';
  }

  function medCard(m, i) {
    const chips = m.times.map((t) => `<span class="chip">${fmtTime(t.time)}</span>`).join('');
    const allDays = [...new Set(m.times.flatMap((t) => t.days))];
    const formName = FORMS.find((f) => f[0] === m.form)?.[1] || 'Other';
    const range = m.end_date
      ? `${fmtDate(m.start_date, { day: 'numeric', month: 'short' })} – ${fmtDate(m.end_date, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : `Since ${fmtDate(m.start_date, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    let stock = '';
    if (m.stock !== null) {
      const low = m.stock <= m.refill_at;
      const max = Math.max(m.refill_at * 3, m.stock, 1);
      stock = `<div class="stock"><div class="stock-row ${low ? 'low' : ''}"><span>${low ? 'Refill soon' : 'In stock'}</span><b>${m.stock} left</b></div>
        <div class="meter"><i class="${low ? 'low' : ''}" style="--w:${Math.max(4, Math.min(100, (m.stock / max) * 100)).toFixed(0)}%"></i></div></div>`;
    }
    return `<article class="card med reveal${m.active ? '' : ' paused'}" style="--c:${esc(m.color)};--i:${i}">
      <div class="med-top"><div class="pill">${formIcon(m.form, m.color)}</div>
        <div style="min-width:0"><div class="med-name">${esc(m.name)}</div>
        <div class="med-meta">${esc([m.dosage, formName].filter(Boolean).join(' · '))}</div></div></div>
      <div class="chips">${chips}<span class="chip plain">${esc(daysLabel(allDays))}</span><span class="chip plain">${esc(range)}</span></div>
      ${stock}
      ${m.notes ? `<p class="med-notes">${esc(m.notes)}</p>` : ''}
      <div class="med-actions">
        <label class="switch" title="${m.active ? 'Pause reminders' : 'Resume reminders'}"><input type="checkbox" data-action="toggle-med" data-id="${m.id}" ${m.active ? 'checked' : ''} aria-label="Reminders on"><span></span></label>
        <span class="med-meta" style="font-weight:800">${m.active ? 'On' : 'Paused'}</span>
        <span class="spacer"></span>
        <button class="btn btn-soft btn-sm" data-action="edit-med" data-id="${m.id}">${ICON.edit}Edit</button>
        <button class="btn btn-danger btn-sm" data-action="delete-med" data-id="${m.id}" aria-label="Delete ${esc(m.name)}">${ICON.trash}</button>
      </div></article>`;
  }

  function viewMedicines() {
    const n = state.meds.length;
    let html = `<div class="page-in"><h1 class="h-title reveal">My medicines</h1>
      <p class="h-sub reveal" style="--i:1">${n ? plural(n, 'medicine') + ' tracked' : 'Everything you take lives here'}</p>`;
    if (!n) {
      html += `<div class="card empty reveal" style="--i:2"><div class="art">${formIcon('tablet', 'var(--primary)')}</div>
        <h3>No medicines yet</h3><p>Add your first medicine with its dose and reminder times.</p>
        <button class="btn btn-primary" data-action="add-med">${ICON.plus}Add medicine</button></div>`;
    } else state.meds.forEach((m, i) => { html += medCard(m, i + 2); });
    return html + '</div>';
  }

  function relDay(date) {
    const t = ymd();
    if (date === t) return 'Today';
    const y = new Date(); y.setDate(y.getDate() - 1);
    if (date === ymd(y)) return 'Yesterday';
    return fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function viewHistory() {
    const s = state.stats;
    const today = ymd();
    const streak = s ? s.streak : 0;
    let html = `<div class="page-in"><h1 class="h-title reveal">History</h1><p class="h-sub reveal" style="--i:1">How you are doing</p>
      <div class="stat-grid">
        <div class="card stat reveal" style="--i:2"><b>${s && s.adherence !== null ? s.adherence + '%' : '–'}</b><span>Last 7 days taken</span></div>
        <div class="card stat reveal" style="--i:3"><b>${streak}</b><span>Day streak</span></div>
      </div>
      <div class="card chart reveal" style="--i:4"><div class="chart-title">Last 7 days</div><div class="bars">`;
    (s ? s.last7 : []).forEach((d, i) => {
      const pct = d.expected ? Math.round((d.taken / d.expected) * 100) : 0;
      const isToday = d.date === today;
      html += `<div class="bar-col${isToday ? ' today' : ''}"><div class="bar-pct">${d.expected ? pct + '%' : ''}</div>
        <div class="bar-track"><div class="bar-fill${pct < 100 && !isToday ? ' part' : ''}" style="--h:${pct}%;--i:${i}"></div></div>
        <div class="bar-day">${DAY_LETTERS[parseYmd(d.date).getDay()]}</div></div>`;
    });
    html += `</div><div class="legend"><span><i></i>All taken</span><span><i class="p"></i>Some missed</span></div></div>`;

    const days = state.history.filter((d) => d.doses.length);
    html += `<h2 class="section-title reveal">Recent days</h2>`;
    if (!days.length) {
      html += `<div class="card empty reveal"><div class="art">${formIcon('other', 'var(--primary)')}</div><h3>No history yet</h3><p>Your doses will appear here as you log them.</p></div>`;
    }
    days.forEach((d, i) => {
      const taken = d.doses.filter((x) => x.status === 'taken').length;
      html += `<div class="card day-card reveal" style="--i:${Math.min(i, 4)}"><div class="day-head"><b>${esc(relDay(d.date))}</b><span>${taken}/${d.doses.length} taken</span></div>`;
      d.doses.forEach((x) => {
        const isPast = d.date < today;
        const st = x.status === 'pending' ? (isPast ? 'missed' : 'pending') : x.status;
        const label = { taken: 'Taken', skipped: 'Skipped', missed: 'Missed', pending: 'Pending' }[st];
        const ic = st === 'taken' ? ICON.check : st === 'skipped' || st === 'missed' ? ICON.x : ICON.bell.replace('<svg', '<svg');
        html += `<div class="log-row"><div class="log-dot ${st}">${st === 'pending' ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg>' : ic}</div>
          <div class="log-main"><b>${esc(x.name)}</b><span>${fmtTime(x.time)}${x.dosage ? ' · ' + esc(x.dosage) : ''}</span></div>
          <span class="log-state ${st}">${label}</span></div>`;
      });
      html += '</div>';
    });
    return html + '</div>';
  }

  /* ---- notifications support ---- */
  function pushSupport() {
    if (!window.isSecureContext) return { ok: false, reason: 'insecure' };
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return { ok: false, reason: 'unsupported' };
    return { ok: true };
  }

  function viewSettings() {
    const theme = getTheme();
    const sup = pushSupport();
    let status = '', hint = '', enableBtn = '';
    if (!sup.ok) {
      status = '<div class="status off"><i></i>Background reminders unavailable</div>';
      hint = sup.reason === 'insecure'
        ? '<div class="hint">Phones only allow notifications on secure (HTTPS) addresses. Open the app through an HTTPS link, see the README. Reminders still pop up inside the app while it is open.</div>'
        : '<div class="hint">This browser does not support background notifications. Reminders still pop up inside the app while it is open. On iPhone, add the app to your Home Screen first.</div>';
    } else if (Notification.permission === 'granted') {
      status = '<div class="status on" id="push-status"><i></i>Notifications are on</div>';
      enableBtn = `<button class="btn btn-soft" data-action="enable-push">${ICON.bell}Refresh connection</button>
        <button class="btn btn-ghost" data-action="test-push">Send test</button>`;
    } else if (Notification.permission === 'denied') {
      status = '<div class="status off"><i></i>Notifications are blocked</div>';
      hint = '<div class="hint">Allow notifications for this site in your browser or phone settings, then come back.</div>';
    } else {
      status = '<div class="status"><i></i>Notifications are off</div>';
      enableBtn = `<button class="btn btn-primary" data-action="enable-push">${ICON.bell}Turn on notifications</button>`;
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return `<div class="page-in"><h1 class="h-title reveal">Settings</h1><p class="h-sub reveal" style="--i:1">Make MediMinder yours</p>
      <section class="card set-card reveal" style="--i:2"><h3>Appearance</h3><p>Choose a theme or follow your phone.</p>
        <div class="seg" role="group" aria-label="Theme">
          ${['system', 'light', 'dark'].map((t) => `<button data-action="theme" data-theme="${t}" class="${theme === t ? 'sel' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
        </div></section>
      <section class="card set-card reveal" style="--i:3"><h3>Reminders</h3><p>Get a notification at each dose time, even when the app is closed.</p>
        ${status}<div class="btn-row">${enableBtn}</div>${hint}</section>
      <section class="card set-card reveal" style="--i:4"><h3>Your data</h3><p>Everything is stored on the MediMinder server you run. Time zone: ${esc(tz)}.</p>
        <button class="btn btn-ghost" data-action="export">${ICON.download}Download my data</button></section>
      <p class="h-sub reveal" style="text-align:center;margin-top:20px;--i:5">MediMinder 1.0 · Not a substitute for medical advice.</p></div>`;
  }

  /* ================= render ================= */
  const VIEWS = { today: viewToday, medicines: viewMedicines, history: viewHistory, settings: viewSettings };
  const SUBS = { today: 'Your doses', medicines: 'Your list', history: 'Your progress', settings: 'Preferences' };
  let observer = null;

  function currentRoute() {
    const r = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0];
    return VIEWS[r] ? r : 'today';
  }

  function paint(animate) {
    const view = $('#view');
    view.classList.toggle('instant', !animate);
    view.innerHTML = VIEWS[state.route]();
    $$('.tab[data-route]').forEach((t) => {
      const on = t.dataset.route === state.route;
      t.classList.toggle('active', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    $('#top-sub').textContent = SUBS[state.route];
    observeReveals(animate);
    state.just = null;
  }

  function observeReveals(animate) {
    if (observer) observer.disconnect();
    const els = $$('.reveal');
    if (!animate || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    observer = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); observer.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
    els.forEach((e) => observer.observe(e));
  }

  function skeleton() {
    $('#view').innerHTML = '<div class="skel big"></div><div class="skel"></div><div class="skel"></div>';
  }

  async function render({ animate = true } = {}) {
    const token = ++renderToken;
    state.route = currentRoute();
    $$('.tab[data-route]').forEach((t) => t.classList.toggle('active', t.dataset.route === state.route));
    try {
      if (animate && state.route !== 'settings') skeleton();
      await loadForRoute(state.route);
      if (token !== renderToken) return;
      paint(animate);
    } catch (err) {
      if (token !== renderToken) return;
      $('#view').innerHTML = `<div class="card empty" style="margin-top:20px"><div class="art">${formIcon('other', '#dc2626')}</div>
        <h3>Could not load</h3><p>${esc(err.message)}</p><button class="btn btn-primary" data-action="retry">Try again</button></div>`;
    }
  }

  /* ================= medicine form ================= */
  function timeRow(value = '08:00', id = '') {
    return `<div class="time-row"><input class="input" type="time" required value="${esc(value)}" ${id ? `data-id="${id}"` : ''} aria-label="Reminder time">
      <button type="button" class="icon-btn" data-action="remove-time" aria-label="Remove time">${ICON.x}</button></div>`;
  }

  function openMedForm(med) {
    const isEdit = !!med;
    const m = med || { name: '', dosage: '', form: 'tablet', color: COLORS[0], notes: '', start_date: ymd(), end_date: '', stock: null, refill_at: 5, active: true, times: [{ time: '08:00', days: [0, 1, 2, 3, 4, 5, 6] }] };
    const days = new Set(m.times.flatMap((t) => t.days));
    const html = `
      <div class="grab"></div>
      <div class="sheet-head"><h2>${isEdit ? 'Edit medicine' : 'Add medicine'}</h2>
        <button class="icon-btn" data-action="close-overlay" aria-label="Close">${ICON.x}</button></div>
      <form id="med-form" novalidate data-id="${isEdit ? m.id : ''}">
        <div id="form-err"></div>
        <div class="field"><label for="f-name">Medicine name</label>
          <input class="input" id="f-name" maxlength="80" placeholder="e.g. Metformin" value="${esc(m.name)}" autocomplete="off"></div>
        <div class="field"><label for="f-dose">Dosage <span class="opt">(optional)</span></label>
          <input class="input" id="f-dose" maxlength="60" placeholder="e.g. 500 mg or 1 tablet" value="${esc(m.dosage)}" autocomplete="off"></div>
        <div class="field"><span class="lab">Type</span><div class="forms" id="f-forms">
          ${FORMS.map(([v, l]) => `<button type="button" class="form-opt${m.form === v ? ' sel' : ''}" data-action="pick-form" data-v="${v}">${formIcon(v, m.color)}${l}</button>`).join('')}
        </div></div>
        <div class="field"><span class="lab">Colour</span><div class="swatches" id="f-colors">
          ${COLORS.map((c) => `<button type="button" class="swatch${m.color.toLowerCase() === c ? ' sel' : ''}" style="--c:${c}" data-action="pick-color" data-v="${c}" aria-label="Colour ${c}"></button>`).join('')}
        </div></div>
        <div class="field"><span class="lab">Reminder times</span><div id="f-times">
          ${m.times.map((t) => timeRow(t.time, t.id || '')).join('')}</div>
          <button type="button" class="btn btn-soft btn-sm" data-action="add-time">${ICON.plus}Add another time</button></div>
        <div class="field"><span class="lab">Repeat on</span><div class="days" id="f-days">
          ${DAY_LETTERS.map((l, i) => `<button type="button" class="day-chip${days.has(i) ? ' sel' : ''}" data-action="toggle-day" data-v="${i}" aria-label="${DAY_NAMES[i]}" aria-pressed="${days.has(i)}">${l}</button>`).join('')}
        </div></div>
        <div class="grid2">
          <div class="field"><label for="f-start">Start date</label><input class="input" type="date" id="f-start" value="${esc(m.start_date)}"></div>
          <div class="field"><label for="f-end">End date <span class="opt">(optional)</span></label><input class="input" type="date" id="f-end" value="${esc(m.end_date || '')}"></div>
        </div>
        <div class="grid2">
          <div class="field"><label for="f-stock">Pills left <span class="opt">(optional)</span></label><input class="input" type="number" inputmode="numeric" min="0" id="f-stock" placeholder="e.g. 30" value="${m.stock === null ? '' : m.stock}"></div>
          <div class="field"><label for="f-refill">Alert me at</label><input class="input" type="number" inputmode="numeric" min="0" id="f-refill" value="${m.refill_at}"></div>
        </div>
        <div class="field"><label for="f-notes">Notes <span class="opt">(optional)</span></label>
          <textarea class="input" id="f-notes" maxlength="300" placeholder="e.g. Take after food">${esc(m.notes)}</textarea></div>
        <button class="btn btn-primary btn-block" type="submit" id="f-save">${isEdit ? 'Save changes' : 'Add medicine'}</button>
      </form>`;
    openOverlay(html, 'sheet');
  }

  function formError(msg) {
    const box = $('#form-err');
    if (box) box.innerHTML = msg ? `<div class="err" role="alert">${esc(msg)}</div>` : '';
    const sheet = $('.sheet');
    if (msg && sheet) sheet.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submitMedForm(form) {
    const name = $('#f-name', form).value.trim();
    const times = $$('#f-times input', form).map((i) => ({ id: i.dataset.id ? Number(i.dataset.id) : undefined, time: i.value }));
    const days = $$('#f-days .sel', form).map((b) => Number(b.dataset.v));
    const start = $('#f-start', form).value;
    const end = $('#f-end', form).value;
    if (!name) return formError('Enter the medicine name.');
    if (times.some((t) => !t.time)) return formError('Set every reminder time.');
    if (!days.length) return formError('Pick at least one day of the week.');
    if (!start) return formError('Choose a start date.');
    if (end && end < start) return formError('End date must be on or after the start date.');
    const stockV = $('#f-stock', form).value;
    const body = {
      name,
      dosage: $('#f-dose', form).value.trim(),
      form: $('#f-forms .sel', form)?.dataset.v || 'tablet',
      color: $('#f-colors .sel', form)?.dataset.v || COLORS[0],
      notes: $('#f-notes', form).value.trim(),
      start_date: start,
      end_date: end || null,
      stock: stockV === '' ? null : Number(stockV),
      refill_at: $('#f-refill', form).value === '' ? 5 : Number($('#f-refill', form).value),
      times: times.map((t) => ({ ...t, days })),
    };
    const id = form.dataset.id;
    if (id) body.active = state.meds.find((m) => m.id === Number(id))?.active ?? true;
    const btn = $('#f-save', form);
    btn.disabled = true;
    try {
      await api(id ? 'PUT' : 'POST', id ? `/api/medicines/${id}` : '/api/medicines', body);
      closeOverlay();
      toast(id ? 'Changes saved' : 'Medicine added');
      await render({ animate: false });
    } catch (err) {
      formError(err.message);
      btn.disabled = false;
    }
  }

  /* ================= push ================= */
  const b64ToUint8 = (b64) => {
    const p = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  };

  async function enablePush() {
    const sup = pushSupport();
    if (!sup.ok) throw new Error('Notifications are not available here.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications were not allowed.');
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('GET', '/api/push/key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) });
    await api('POST', '/api/push/subscribe', sub.toJSON());
  }

  /* ================= in-app alarm ================= */
  const alerted = new Set();
  const snoozed = new Map();
  let alarmOpen = false;
  let audioCtx = null;

  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.28, 0.56].forEach((t, i) => {
        const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = i === 1 ? 880 : 660;
        g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.24);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.26);
      });
    } catch { /* audio may be blocked until the user interacts */ }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }

  function dueDoses() {
    if (state.today.date !== ymd()) return [];
    const n = nowMin();
    return state.today.doses.filter((d) => {
      if (d.status !== 'pending') return false;
      const diff = n - toMin(d.time);
      if (diff < 0 || diff > 120) return false;
      const key = `${d.schedule_id}:${d.date}`;
      const until = snoozed.get(key);
      if (until && Date.now() < until) return false;
      if (alerted.has(key) && !until) return false;
      return true;
    });
  }

  function alarmHtml(list) {
    return `<div class="backdrop"></div><div class="alarm-card" role="alertdialog" aria-modal="true" aria-label="Medicine reminder">
      <div class="alarm-bell">${ICON.bell}</div>
      <h3>${list.length > 1 ? 'Time for your medicines' : 'Time for your medicine'}</h3>
      <p>${fmtTime(list[0].time)}${list.length > 1 ? ` · ${list.length} doses due` : ''}</p>
      ${list.map((d) => `<div class="alarm-dose" style="--c:${esc(d.color)}"><div class="pill">${formIcon(d.form, d.color)}</div>
        <div class="info"><b>${esc(d.name)}</b><span>${esc(d.dosage || fmtTime(d.time))}</span></div>
        <button class="btn btn-ghost btn-sm" data-action="alarm-skip" data-id="${d.schedule_id}" data-date="${d.date}" aria-label="Skip ${esc(d.name)}">${ICON.x}</button>
        <button class="btn btn-primary btn-sm" data-action="alarm-take" data-id="${d.schedule_id}" data-date="${d.date}">${ICON.check}Taken</button></div>`).join('')}
      <div class="btn-row" style="margin-top:6px"><button class="btn btn-ghost btn-block" data-action="alarm-snooze">Remind me in 10 min</button></div></div>`;
  }

  function showAlarm(list) {
    const el = $('#alarm');
    el.innerHTML = alarmHtml(list);
    alarmOpen = true;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
    list.forEach((d) => alerted.add(`${d.schedule_id}:${d.date}`));
    beep();
  }
  function hideAlarm() {
    const el = $('#alarm');
    el.classList.remove('open');
    alarmOpen = false;
    setTimeout(() => { if (!alarmOpen) el.innerHTML = ''; }, 420);
  }

  async function alarmTick() {
    if (alarmOpen) return;
    if (state.today.date !== ymd()) { await refreshData(); return; }
    const list = dueDoses();
    if (list.length) showAlarm(list);
  }

  async function refreshData(animate = false) {
    try {
      await Promise.all([loadToday(), loadStats()]);
      if (state.route === 'today' && !$('#overlay.open')) paint(animate);
    } catch { /* offline: try again on next tick */ }
  }

  /* ================= actions ================= */
  async function afterDose() {
    await Promise.all([loadToday(), loadStats()]);
    if (state.route === 'today') paint(false);
    else if (state.route === 'history') { await loadHistory(); paint(false); }
  }

  const actions = {
    async dose(el) {
      const id = Number(el.dataset.id);
      const status = el.dataset.status;
      el.disabled = true;
      state.just = id;
      await api('POST', '/api/doses', { schedule_id: id, date: el.dataset.date, status });
      await afterDose();
      toast(status === 'taken' ? 'Marked as taken' : status === 'skipped' ? 'Dose skipped' : 'Dose restored');
    },
    'add-med': () => openMedForm(null),
    'edit-med': (el) => openMedForm(state.meds.find((m) => m.id === Number(el.dataset.id))),
    async 'delete-med'(el) {
      const m = state.meds.find((x) => x.id === Number(el.dataset.id));
      const ok = await confirmDialog({ title: `Delete ${m.name}?`, text: 'This removes the medicine, its reminders and its history. It cannot be undone.', ok: 'Delete', danger: true });
      if (!ok) return;
      await api('DELETE', `/api/medicines/${m.id}`);
      toast('Medicine deleted');
      await render({ animate: false });
    },
    async 'toggle-med'(el) {
      const id = Number(el.dataset.id);
      const on = el.checked;
      try {
        await api('PATCH', `/api/medicines/${id}/active`, { active: on });
        toast(on ? 'Reminders resumed' : 'Reminders paused');
        await render({ animate: false });
      } catch (e) { el.checked = !on; throw e; }
    },
    'close-overlay': () => closeOverlay(),
    'pick-form'(el) {
      $$('#f-forms .form-opt').forEach((b) => b.classList.toggle('sel', b === el));
    },
    'pick-color'(el) {
      const c = el.dataset.v;
      $$('#f-colors .swatch').forEach((b) => b.classList.toggle('sel', b === el));
      $$('#f-forms .form-opt').forEach((b) => { b.querySelector('svg')?.remove(); b.insertAdjacentHTML('afterbegin', formIcon(b.dataset.v, c)); });
    },
    'add-time'() {
      const box = $('#f-times');
      if ($$('.time-row', box).length >= 12) return toast('You can add up to 12 times', 'err');
      box.insertAdjacentHTML('beforeend', timeRow('12:00'));
      box.lastElementChild.querySelector('input').focus();
    },
    'remove-time'(el) {
      const box = $('#f-times');
      if ($$('.time-row', box).length <= 1) return toast('Keep at least one reminder time', 'err');
      el.closest('.time-row').remove();
    },
    'toggle-day'(el) {
      const on = !el.classList.contains('sel');
      el.classList.toggle('sel', on);
      el.setAttribute('aria-pressed', String(on));
    },
    theme(el) { setTheme(el.dataset.theme); paint(false); },
    async 'enable-push'() {
      await enablePush();
      toast('Notifications are on');
      paint(false);
    },
    async 'test-push'() {
      const r = await api('POST', '/api/push/test');
      toast(r.sent ? 'Test notification sent' : 'No device is connected yet', r.sent ? 'ok' : 'err');
    },
    export() {
      const a = document.createElement('a');
      a.href = '/api/export'; a.download = 'mediminder-export.json';
      document.body.appendChild(a); a.click(); a.remove();
    },
    retry: () => render(),
    async 'alarm-take'(el) { await alarmDose(el, 'taken'); },
    async 'alarm-skip'(el) { await alarmDose(el, 'skipped'); },
    'alarm-snooze'() {
      $$('.alarm-dose [data-action="alarm-take"]').forEach((b) => snoozed.set(`${b.dataset.id}:${b.dataset.date}`, Date.now() + 10 * 60 * 1000));
      hideAlarm();
      toast('Reminder snoozed for 10 minutes');
    },
  };

  async function alarmDose(el, status) {
    const row = el.closest('.alarm-dose');
    el.disabled = true;
    await api('POST', '/api/doses', { schedule_id: Number(el.dataset.id), date: el.dataset.date, status });
    row.remove();
    toast(status === 'taken' ? 'Marked as taken' : 'Dose skipped');
    await afterDose();
    if (!$('#alarm .alarm-dose')) hideAlarm();
  }

  /* ================= events ================= */
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.tagName === 'INPUT') return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    try { await fn(el, e); } catch (err) { toast(err.message || 'Something went wrong', 'err'); el.disabled = false; }
  });
  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.matches && el.matches('input[data-action="toggle-med"]')) {
      try { await actions['toggle-med'](el); } catch (err) { toast(err.message, 'err'); }
    }
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'med-form') { e.preventDefault(); submitMedForm(e.target); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#overlay.open')) closeOverlay();
  });

  // ripple on buttons
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.btn, .icon-btn, .form-opt, .day-chip');
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    b.appendChild(s);
    setTimeout(() => s.remove(), 650);
  });

  window.addEventListener('scroll', () => $('#topbar').classList.toggle('scrolled', window.scrollY > 6), { passive: true });
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshData(false); alarmTick(); } });
  window.addEventListener('online', () => refreshData(false));

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'reminder') { refreshData(false).then(alarmTick); }
    });
  }

  /* ================= boot ================= */
  async function boot() {
    syncThemeColor();
    if (!location.hash) history.replaceState(null, '', '#/today');
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) api('PUT', '/api/settings', { timezone: tz }).catch(() => {});
    } catch { /* ignore */ }
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    await render();
    setInterval(alarmTick, 15000);
    setInterval(() => { if (!document.hidden && state.route === 'today' && !$('#overlay.open') && !alarmOpen) refreshData(false); }, 60000);
    setTimeout(alarmTick, 1500);
  }
  boot();
})();
