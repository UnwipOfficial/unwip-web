// Which sync service each of your devices uses (owner, 5 Dec: "a safety switch for cross platform inconsistencies").
// Each device keeps one note about itself in the shared settings file (_Settings/shared.json, prefsync.js note()):
// its name, the service it syncs with, when it was last there, and where it moved from. Each device only ever writes
// its own note, so two devices can't undo each other. A device that switches writes its note to the old place first,
// so the devices still there find out ("Your iPhone moved to Nextcloud").
// It never blocks or deletes anything: writing always saves; this only says where the changes are going.
window.UnwipDevices = (function () {
  'use strict';
  const U = window.__unwip, api = U && U.api, P = window.UnwipPrefs;
  if (!api || !P || !P.note) return null;
  const { S } = U;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LABEL = { dropbox: 'Dropbox', server: 'your own server', syncthing: 'Syncthing', none: 'this device only' };
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const DAY = 86400000, RECENT = 30 * DAY;
  const PREFIX = 'device:';
  const MEMO = 'unwip-devnote', WARNED = 'unwip-devwarned';
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  // this device's service: the web knows what it connected; the PC looks at which app keeps its books folder
  async function myService() {
    if (api.web) { const C = window.UnwipSyncChoice; return (C && C.active()) || 'none'; }
    if (api.libraryService) { try { const s = await api.libraryService(); return LABEL[s] ? s : 'unknown'; } catch {} }
    return 'unknown';
  }
  const kind = () => !api.web ? 'pc' : /iphone/i.test(S.device || '') ? 'phone' : /ipad/i.test(S.device || '') ? 'pad' : 'web';
  const here = () => kind() === 'pc' ? (/mac/i.test(S.device || '') ? 'Mac' : 'PC') : kind() === 'phone' ? 'iPhone' : kind() === 'pad' ? 'iPad' : 'device';

  // ---- write this device's note: when the service changed (straight away), otherwise at most twice a day.
  // as: the service it's about to switch to (written to the old place before leaving it)
  async function write(force, as) {
    if (!S.deviceId) return;
    const svc = as || await myService(); if (svc === 'unknown') return;
    const prev = get(MEMO, null), moved = prev && prev.service !== svc;
    if (!force && !moved && prev && Date.now() - prev.at < DAY / 2) return;
    const note = { name: S.device || here(), kind: kind(), service: svc, seen: Date.now(),
      from: moved ? prev.service : (prev && prev.from) || '', movedAt: moved ? Date.now() : (prev && prev.movedAt) || 0 };
    P.note(PREFIX + S.deviceId, note);
    put(MEMO, { service: svc, at: Date.now(), from: note.from, movedAt: note.movedAt });
    return note;
  }

  // ---- every device's note (this one included, marked "me")
  async function list() {
    const n = await P.notes(PREFIX).catch(() => ({}));
    return Object.entries(n).map(([k, e]) => ({ id: k.slice(PREFIX.length), me: k.slice(PREFIX.length) === S.deviceId, ...(e.val || {}) }))
      .filter(d => d.service && d.seen).sort((a, b) => (b.me - a.me) || (b.seen - a.seen));
  }
  // the devices on a different service from this one, seen in the last 30 days
  async function mismatches(mine) {
    mine = mine || await myService();
    if (mine === 'unknown') return [];
    return (await list()).filter(d => !d.me && Date.now() - d.seen < RECENT && d.service !== mine && LABEL[d.service]);
  }
  // the devices still on a service (for the "switching" question)
  async function on(service) { return (await list()).filter(d => !d.me && Date.now() - d.seen < RECENT && d.service === service); }

  const when = t => { const d = new Date(t), days = Math.floor((Date.now() - t) / DAY); return days < 1 ? (Date.now() - t < 3600000 ? 'just now' : (h => `${h} hour${h === 1 ? '' : 's'} ago`)(Math.round((Date.now() - t) / 3600000))) : days === 1 ? 'yesterday' : days < 7 ? `${days} days ago` : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  const name = d => d.name || ({ phone: 'iPhone', pad: 'iPad', pc: 'PC', web: 'device' })[d.kind] || 'device';
  const icon = d => d.kind === 'pc' ? '💻' : '📱';

  // ---- the banner, once a day per device and service, when a book opens
  async function warn() {
    const mine = await myService(); if (mine === 'unknown' || mine === 'none') return;   // syncing nothing: notes from others can't arrive anyway
    const list = await mismatches(mine); if (!list.length) return;
    const seen = get(WARNED, {}), fresh = list.filter(d => Date.now() - (seen[d.id + ':' + d.service] || 0) > DAY);
    if (!fresh.length || document.getElementById('sv-ban')) return;
    const d = fresh[0];
    const head = d.service === 'none' ? `Your ${esc(name(d))} stopped syncing` : `Your ${esc(name(d))} moved to ${esc(LABEL[d.service])}`;
    const ban = document.createElement('div'); ban.id = 'sv-ban'; ban.className = 'sv-ban'; ban.setAttribute('role', 'status');
    ban.innerHTML = `<b>⚠ ${head}</b><span>${d.movedAt ? `On ${esc(new Date(d.movedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}. ` : ''}Changes you make on this ${esc(here())} go to ${esc(LABEL[mine])} only, so your ${esc(name(d))} won’t see them. Writing still saves as usual.</span>
      <div class="sv-ban-b">${d.service !== 'none' ? `<button class="btn primary small" type="button" data-b="move">Move this ${esc(here())} too</button>` : ''}<button class="btn ghost small" type="button" data-b="later">${d.service !== 'none' ? 'Later' : 'OK'}</button></div>`;
    const done = () => { for (const x of fresh) seen[x.id + ':' + x.service] = Date.now(); put(WARNED, seen); ban.remove(); };
    ban.querySelector('[data-b="later"]').onclick = done;
    const mv = ban.querySelector('[data-b="move"]'); if (mv) mv.onclick = () => { done(); openWhere(); };
    document.body.appendChild(ban);
  }
  function openWhere() {
    if (!U.openSettings) return;
    U.openSettings();
    setTimeout(() => { const e = document.getElementById('s-lib'); if (e) e.scrollIntoView({ block: 'start' }); }, 500);
  }

  // ---- Settings › Where your books live: your devices, at a glance
  async function fillList(host) {
    if (!host) return;
    const mine = await myService(), all = await list();
    const rows = all.filter(d => d.me || Date.now() - d.seen < RECENT);
    if (rows.length < 2) { host.innerHTML = ''; return; }
    const odd = rows.filter(d => !d.me && d.service !== mine && mine !== 'unknown');
    host.innerHTML = `<div class="sv-devs"><div class="sv-devs-h">Your devices</div>${rows.map(d => `<div class="sv-dev"><span>${icon(d)} ${d.me ? `This ${esc(here())}` : esc(name(d))}</span><span class="${!d.me && odd.includes(d) ? 'sv-warn' : 'sv-same'}">${!d.me && odd.includes(d) ? '⚠ ' : ''}${esc(cap(LABEL[d.service] || ''))}${d.me ? '' : ` · ${esc(when(d.seen))}`}</span></div>`).join('')}
      ${odd.length ? `<p class="sy-note">${odd.map(d => esc(name(d))).join(' and ')} ${odd.length > 1 ? 'are' : 'is'} on a different service, so changes don’t cross between ${odd.length > 1 ? 'them' : 'it'} and this ${esc(here())}. Moving keeps everything: anything changed in both places is kept twice, never lost.</p>` : ''}</div>`;
  }

  // when to write and look: shortly after starting, when a book opens, when the service changes
  setTimeout(() => write().catch(() => {}), 4000);
  U.on && U.on('project', () => { write().catch(() => {}); setTimeout(() => warn().catch(() => {}), 2500); });
  U.on && U.on('syncservice', () => write(true).catch(() => {}));

  return { write, list, mismatches, on, warn, fillList, myService, LABEL, name, when, here };
})();
