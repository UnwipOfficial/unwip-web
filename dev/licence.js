// Unwip - licence keys. Offline only: a key is a short code signed with Unwip's private key, and the app checks the
// signature here with the public key below. No account, no server, no network call, no device limits, no tracking.
//
// A key:  UNWIP-XXXXX-XXXXX-…  (Crockford base32, so case, spaces, dashes, O/0 and I/L/1 mix-ups don't matter)
//   bytes 0..4  the payload: kind (1 = beta tester, 2 = purchased), the last major version it covers, a 3-byte serial
//   bytes 5..   an ECDSA P-256 / SHA-256 signature of the payload (64 bytes, raw r|s)
//
// The beta end date: BETA_ENDS. While it's null nothing here does anything you'd notice (the Settings box still
// accepts keys). When it's set:
//   - from WARN_DAYS before it, a polite notice you can dismiss (it comes back once a week)
//   - after it, without a valid key: everything still opens, reads and exports. Only new writing is paused.
//   - with a valid key: no change at all.
//
// The free trial (docs/IOS-PLAN.md, A1; owner 15 Dec): switched on at launch by UNWIP_STORE (the App Store app) or
// UNWIP_ACCOUNTS (the paid PC and Mac app). Off everywhere until then, so nothing here changes for anyone yet. When on,
// every device has its own trial, nothing shared, and it starts by itself the first time Unwip opens:
//   - phones and tablets (the store apps): 30 calendar days
//   - computers: 30 days of use, like Scrivener. A day counts as soon as Unwip is open on it (reading counts too), by
//     the device's own date; still open past midnight counts the next day as well. No outer limit.
// Then the same "read and export only" pause until Unwip is unlocked by a key, an account licence or an Apple purchase
// (`addSource`: account.js and the native app plug in there). Reminders only remind (7 days left, then the last day).
// The pause only ever turns away the person's own typing and the buttons that add writing. It never blocks a save the
// app makes itself (sync bringing in other devices' work, conflicted copies kept safe, backups): those must always go
// through, so a gap in the lock can only ever let someone type, never lose work.
window.UnwipLicence = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { esc, S } = U;
  const api = window.folio;

  let PUBLIC_KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEdFXi5d709HucCQboSxLrNvVr0DyzY6oOQ9CmrC0B+3Zy07/Fe7BMBwVnlT/Bl1Xc5wRzUchJ54rDZltAtZTJ+A==';
  const BETA_ENDS = null;          // e.g. '2027-03-01'. null = no end date yet (nothing is ever paused)
  const WARN_DAYS = 28;
  const KINDS = { 1: 'Beta tester', 2: 'Purchased', 3: 'Purchased' };   // 3 was Founder, retired 16 Dec before any were made
  // the checks' own key pair (tests/web/licence.py), only ever on a page served from this machine
  try { if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && window.__UNWIP_LIC_TEST_KEY) PUBLIC_KEY = window.__UNWIP_LIC_TEST_KEY; } catch {}
  const STORE = !!window.UNWIP_STORE;   // the App Store build (later: Microsoft Store, Android); off everywhere for now
  // The browser version after launch (owner, 21 Dec): it stays, for people who can't install apps, with no free trial.
  // Without a licence it is read and export only; writing needs a licence (a key, or signing in once accounts are on).
  // Only the plain browser version: not Unwip Dev, not the App Store app (it is built from the same files), not the
  // PC/Mac app. Switched on at launch with the other launch switches; off until then, so nothing changes for anyone.
  let WEB_NEEDS_LICENCE = false;
  // Two weeks' notice (owner, 22 Dec): someone who already used the browser version before launch can keep writing there
  // up to and including WEB_LAST_DAY. On an iPhone or iPad, where the App Store app is the only other way, the two weeks
  // run from the day that app is out (IOS_APP_DAY, set with its link when Apple releases it); until then, no end.
  // Someone new to it gets no notice period. Which one this browser is, is decided once and kept (`licWeb`).
  let WEB_LAST_DAY = '2027-02-11', IOS_APP_DAY = null, IOS_APP_URL = '';
  const WEB_NOTICE_DAYS = 14;
  try {
    const t = window.__UNWIP_WEB_LIC_TEST;
    if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && t) { WEB_NEEDS_LICENCE = true; if (t.last) WEB_LAST_DAY = t.last; if (t.iosDay) { IOS_APP_DAY = t.iosDay; IOS_APP_URL = t.iosUrl || ''; } }
  } catch {}
  // checks on this machine can stand in for the PC/Mac app with the web build (__UNWIP_AS_APP), as welcome.py does
  let asApp = false; try { asApp = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && !!window.__UNWIP_AS_APP; } catch {}
  const BROWSER = !!(api && api.web) && !STORE && !window.UnwipNative && !window.UNWIP_DEV && !asApp;
  const GET_APP = 'https://unwip.app/get/';
  const TRIAL = (STORE || !!window.UNWIP_ACCOUNTS) && !BROWSER;   // launch: the trial on every device that installs Unwip
  const USE_DAYS = TRIAL && !STORE;                   // computers count days of use, phones and tablets calendar days
  const TRIAL_DAYS = 30, TRIAL_SOON = 3;
  // other ways to be unlocked: each returns { ok, kind, label } or null (account licence, Apple purchase)
  const sources = [];

  // ---- the code itself
  const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  function clean(text) {
    let t = String(text || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (t.startsWith('UNWIP')) t = t.slice(5);
    return t.replace(/O/g, '0').replace(/[IL]/g, '1');
  }
  function decode(t) {
    const out = []; let bits = 0, val = 0;
    for (const ch of t) { const v = ALPHA.indexOf(ch); if (v < 0) return null; val = (val << 5) | v; bits += 5; if (bits >= 8) { bits -= 8; out.push((val >> bits) & 255); } }
    return new Uint8Array(out);
  }
  let keyP = null;
  function pubKey() {
    if (!keyP) keyP = crypto.subtle.importKey('spki', Uint8Array.from(atob(PUBLIC_KEY), c => c.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return keyP;
  }
  function appMajor() {
    const v = window.UNWIP_VERSION || (S.settings && S.settings._appVersion) || '0.0.0';
    return parseInt(String(v).split('.')[0], 10) || 0;
  }
  // { ok, kind, label, major, serial } or { ok: false, why }
  async function check(text) {
    const t = clean(text);
    if (!t) return { ok: false, why: 'empty' };
    const b = decode(t);
    if (!b || b.length < 69) return { ok: false, why: 'short' };
    const payload = b.slice(0, 5), sig = b.slice(5, 69);
    let good = false;
    try { good = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await pubKey(), sig, payload); } catch (e) { return { ok: false, why: 'cant-check' }; }
    if (!good) return { ok: false, why: 'bad' };
    const kind = payload[0], major = payload[1], serial = (payload[2] << 16) | (payload[3] << 8) | payload[4];
    if (!KINDS[kind]) return { ok: false, why: 'bad' };
    if (appMajor() > major) return { ok: false, why: 'old', kind, major };
    return { ok: true, kind, label: KINDS[kind], major, serial };
  }
  const WHY = {
    empty: 'Paste your licence key first.',
    short: 'That key looks incomplete. Copy the whole key, from UNWIP- to the end, and paste it again.',
    bad: 'That key isn’t valid. Check you copied all of it; if it still doesn’t work, email us and we’ll sort it out.',
    old: 'That key is for an earlier version of Unwip.',
    'cant-check': 'This device can’t check keys (it may need a system update).'
  };

  // ---- state
  let state = { ok: false };
  async function refresh() {
    const k = S.settings && S.settings.licence;
    state = k ? await check(k) : { ok: false, why: 'empty' };
    if (!state.ok) for (const src of sources) { try { const r = await src(); if (r && r.ok) { state = r; break; } } catch {} }
    await touchDay();
    await decideWeb();
    apply();
    return state;
  }
  function addSource(fn) { sources.push(fn); return refresh(); }
  const today = () => new Date().toISOString().slice(0, 10);
  const ended = () => !!BETA_ENDS && today() >= BETA_ENDS;
  const daysLeft = () => BETA_ENDS ? Math.ceil((new Date(BETA_ENDS + 'T00:00:00') - Date.now()) / 864e5) : Infinity;
  // the trial on this device. Store apps: the start date (later: Apple's free "30-day Trial" item gives it).
  // Computers: the days Unwip was open, by this device's own date (kept in this device's settings, never synced).
  const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const localDay = () => dayOf(new Date());
  const usedDays = () => { const v = S.settings && S.settings.licUsed; return Array.isArray(v) ? v : []; };
  const trialStart = () => { if (USE_DAYS) return usedDays().length ? 1 : 0; const v = S.settings && S.settings.licTrial; return v ? +new Date(v) : 0; };
  const trialLeft = () => {
    if (USE_DAYS) { const u = usedDays(); if (!u.length) return null; return Math.max(0, TRIAL_DAYS - u.length + (u.includes(localDay()) ? 1 : 0)); }
    const s = trialStart(); return s ? Math.ceil((s + TRIAL_DAYS * 864e5 - Date.now()) / 864e5) : null;
  };
  const trialOn = () => TRIAL && !!trialStart() && trialLeft() > 0;
  // never paused before the trial has begun: a gap there can only ever let someone type
  // the web version's second month after the App Store app is out, and after it closes (webretire.js): read and export
  // only for everyone, licence or not (it's leaving)
  const webRetired = () => { try { return !!(window.UnwipWebRetire && window.UnwipWebRetire.readOnly()); } catch { return false; } };
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  // the last day this browser can write without a licence ('' = no end yet: an iPhone or iPad before its app is out)
  function webLastDay() {
    if (!IOS) return WEB_LAST_DAY;
    if (!IOS_APP_DAY) return '';
    const d = new Date(IOS_APP_DAY + 'T12:00:00'); d.setDate(d.getDate() + WEB_NOTICE_DAYS);
    const end = dayOf(d); return end > WEB_LAST_DAY ? end : WEB_LAST_DAY;
  }
  const webRule = () => WEB_NEEDS_LICENCE && BROWSER && !state.ok;
  const webKind = () => (S.settings && S.settings.licWeb) || '';   // 'before' | 'new' | '' (not decided yet: never locked)
  const webNotice = () => webRule() && webKind() === 'before' && (!webLastDay() || localDay() <= webLastDay());
  const webLocked = () => webRule() && !!webKind() && !webNotice();
  // once, as soon as this device's settings are in and before the first-open setup can mark anything
  async function decideWeb() {
    if (!WEB_NEEDS_LICENCE || !BROWSER || webKind() || !settled) return;
    let before = !!(S.settings && S.settings.onboarded);
    if (!before) { try { before = ((await api.listProjects()) || []).length > 0; } catch { before = true; } }   // can't tell: be kind
    try { S.settings = await api.setSettings({ licWeb: before ? 'before' : 'new' }); } catch {}
  }
  const paused = () => webRetired() || webLocked() || (!state.ok && ((ended()) || (TRIAL && !!trialStart() && !trialOn())));
  let touching = null;
  // count today (computers) or start the clock (store apps). Only while not unlocked, and never past the 30th day.
  let settled = false;   // this device's settings have been read in (see the start below); nothing is counted before
  function touchDay() {
    if (!TRIAL || state.ok || touching || !settled) return touching;
    let add = null;
    if (USE_DAYS) { const u = usedDays(), d = localDay(); if (!u.includes(d) && u.length < TRIAL_DAYS) add = { licUsed: [...u, d] }; }
    else if (!trialStart()) add = { licTrial: new Date().toISOString() };
    if (!add) return null;
    // someone who used Unwip before launch (set up, or skipped setup) is told once, in a small window, that their
    // trial starts now; nothing is locked first. A brand-new device gets the first-open welcome instead (onboard.js).
    const existing = !trialStart() && !!(S.settings && S.settings.onboarded) && !(S.settings && S.settings.licHello);
    if (existing) add.licHello = new Date().toISOString();
    touching = api.setSettings(add).then(st => { S.settings = st; if (existing) setTimeout(launchHello, 600); }).catch(() => {}).finally(() => { touching = null; });
    return touching;
  }
  async function startTrial() { await touchDay(); apply(); }

  // ---- after the end date without a key: read and export, but no new writing
  function apply() {
    const on = paused();
    document.body.classList.toggle('lic-paused', on);
    const ed = U.editor;
    if (ed) { if (on) ed.setAttribute('contenteditable', 'false'); else if (ed.getAttribute('contenteditable') === 'false' && ed.dataset.licLocked) ed.setAttribute('contenteditable', 'true'); if (on) ed.dataset.licLocked = '1'; else delete ed.dataset.licLocked; }
    let bar = document.getElementById('lic-bar');
    const store = TRIAL && !ended() && trialStart();   // the trial ended
    if (on && !bar) {
      bar = document.createElement('div'); bar.id = 'lic-bar'; bar.className = 'lic-bar';
      bar.innerHTML = webRetired() ? window.UnwipWebRetire.barText() : webLocked()
        ? `<span><b>The browser version is for reading and exporting.</b> Your books are all here. To write in the browser, unlock Unwip with your licence. The app has a free 30-day trial.</span>${unlockButtons()}<a class="btn small lic-app" href="${GET_APP}" target="_blank" rel="noopener">Get the app</a>`
        : store
        ? `<span><b>Your trial has ended.</b> Your books are safe: you can still read, export and sync them. To keep writing, unlock Unwip once for every platform.</span>${unlockButtons()}`
        : `<span>Unwip’s free period has ended. Your books are all here: you can read them and export everything (Scrivener, Word, Markdown, a full backup). To keep writing, enter a licence key.</span><button class="btn small primary" type="button" data-lic="key">Enter licence key…</button>`;
      wire(bar);
      document.body.appendChild(bar);
    } else if (!on && bar) bar.remove();
    closeWelcome();   // the old store welcome card: the first-open welcome (onboard.js) took its place
    trialPill();
    noticeBar();
  }
  // the notice on the main screen while those two weeks run; × hides it for 3 days, but not in the last 3
  function noticeBar() {
    let b = document.getElementById('lic-webnote'); const home = document.getElementById('write-home');
    const end = webLastDay(), left = end ? Math.round((new Date(end + 'T12:00:00') - new Date(localDay() + 'T12:00:00')) / 864e5) : 99;
    let quiet = 0; try { quiet = +localStorage.getItem('unwip-webnote-quiet') || 0; } catch {}
    if (!home || !webNotice() || (left > 3 && Date.now() - quiet < 3 * 864e5)) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'lic-webnote'; b.className = 'sf-banner wr-banner'; }
    if (b.parentNode !== home) home.prepend(b);
    const when = end ? new Date(end + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : '';
    const app = IOS ? IOS_APP_URL : GET_APP, retire = window.UnwipWebRetire;
    b.innerHTML = `<span><b>Unwip 1.0 is here.</b> ${when ? `You can keep writing in the browser until ${when}.` : 'You can keep writing in the browser until two weeks after the App Store app is out.'} After that, writing here needs a licence. Your books stay here to read and export.</span>`
      + (app ? `<a class="btn small primary" href="${esc(app)}" target="_blank" rel="noopener">Get the app</a>` : '')
      + (retire && retire.saveAll ? '<button class="btn small" type="button" data-save>Save everything to a file</button>' : '')
      + (hook('signIn') ? '<button class="btn small" type="button" data-lic="signIn">Sign in</button>' : '') + '<button class="btn small" type="button" data-lic="key">Enter licence key…</button>'
      + (left > 3 ? '<button class="gs-x" type="button" aria-label="Hide for 3 days" data-x>×</button>' : '');
    wire(b);
    const sv = b.querySelector('[data-save]'); if (sv) sv.onclick = e => retire.saveAll(e.currentTarget);
    const x = b.querySelector('[data-x]'); if (x) x.onclick = () => { try { localStorage.setItem('unwip-webnote-quiet', String(Date.now())); } catch {} b.remove(); };
  }
  // Buy and Sign in come from the native app and account.js when they're there; a key box otherwise
  const hook = name => (window.UnwipNative && window.UnwipNative[name]) || (window.UnwipAccount && window.UnwipAccount[name]) || null;
  function unlockButtons() {
    return (hook('buy') ? `<button class="btn small primary" type="button" data-lic="buy">Buy Unwip</button>` : '')
      + (hook('signIn') ? `<button class="btn small" type="button" data-lic="signIn">I already bought it · Sign in</button>` : '')
      + ((!hook('buy') && !hook('signIn') && !STORE) || BROWSER ? `<button class="btn small${hook('buy') || hook('signIn') ? '' : ' primary'}" type="button" data-lic="key">Enter licence key…</button>` : '');
  }
  function wire(host) {
    host.querySelectorAll('[data-lic]').forEach(b => b.onclick = async () => {
      const a = b.dataset.lic;
      if (a === 'trial') return startTrial();
      if (a === 'key') return dialog();
      const fn = hook(a); if (fn) { await fn(); await refresh(); }
    });
  }
  function closeWelcome() { const w = document.getElementById('lic-welcome'); if (w) w.remove(); }
  // the small "23 days left" tag while the trial runs, with Upgrade beside it; both open the buy sheet
  const leftText = n => `${n === 1 ? '1 day' : n + ' days'}${USE_DAYS ? ' of use' : ''} left`;
  function trialPill() {
    let p = document.getElementById('lic-trial'), up = document.getElementById('lic-up');
    const show = TRIAL && trialOn() && !state.ok;
    if (!show) { if (p) p.remove(); if (up) up.remove(); return; }
    const n = trialLeft();
    if (!p) { p = document.createElement('button'); p.id = 'lic-trial'; p.type = 'button'; p.className = 'lic-trial'; p.onclick = () => buySheet(); }
    if (!up) { up = document.createElement('button'); up.id = 'lic-up'; up.type = 'button'; up.className = 'lic-up'; up.textContent = 'Upgrade'; up.onclick = () => buySheet(); }
    p.textContent = leftText(n);
    p.classList.toggle('soon', n <= TRIAL_SOON);
    // wherever is showing: the phone's page header, the phone's chapter-list header, or the status bar on a computer
    // (the phone's main screen: under the logo, so the Dropbox button beside it keeps its words)
    const spots = ['.m-phead', '.m-bhead', '#statusbar', matchMedia('(max-width: 720px)').matches ? '.lib-head .brand' : '.lib-head-right'];
    const home = spots.map(s => document.querySelector(s)).find(el => el && el.offsetParent !== null) || document.body;
    if (p.parentNode !== home) { if (home.classList.contains('lib-head-right')) home.prepend(p); else home.appendChild(p); }
    if (up.previousSibling !== p) p.after(up);
    // reminders only remind: once at 7 days left, once on the last day (canvas "First open and the free trial", 5)
    const when = n === 1 ? 'last' : n <= 7 ? '7' : '';
    if (when) {
      const k = 'unwip-trial-told-' + when; let seen = 0; try { seen = +localStorage.getItem(k) || 0; } catch {}
      if (!seen) {
        try { localStorage.setItem(k, String(Date.now())); } catch {}
        U.toastAction(n === 1 ? `Last day of your free trial. Your books stay yours either way.` : `${leftText(n)} in your free trial. ${USE_DAYS ? 'Days only count when you open Unwip.' : 'Your books stay yours either way.'}`, 'OK', () => {}, 10000);
      }
    }
  }
  // Upgrade: one price, every device (the price and Buy come from the App Store app or account.js when they're there)
  function buySheet() {
    const price = (hook('price') && hook('price')()) || '';
    const body = document.createElement('div'); body.className = 'lic-buy';
    body.innerHTML = `<h3>One price, every device.*</h3>${price ? `<p class="lic-price">${esc(price)}</p>` : ''}
      <p>iPhone, iPad, Windows, Mac and Linux.<br>Once. Never a subscription.</p>
      <p class="lic-left">${trialOn() ? `${leftText(trialLeft())} in your free trial.` : ''}</p>
      <div class="lic-acts">${hook('buy') ? `<button class="btn primary" type="button" data-lic="buy">Buy Unwip${price ? ' · ' + esc(price) : ''}</button>` : ''}
      ${hook('signIn') ? '<button class="btn" type="button" data-lic="signIn">I’ve bought Unwip · Sign in</button>' : ''}
      ${!STORE ? '<button class="btn" type="button" data-lic="key">I have a code</button>' : ''}
      ${hook('restore') ? '<button class="btn ghost" type="button" data-lic="restore">Restore purchases</button>' : ''}</div>
      <p class="lic-fine">*Up to 10 devices in your household.</p>`;
    return U.modal({ title: 'Unwip', body, buttons: [{ label: 'Close', value: false, kind: 'ghost' }], onOpen: back => { wire(back); back.querySelectorAll('[data-lic]').forEach(b => b.addEventListener('click', () => setTimeout(() => { if (state.ok) back.remove(); }, 400))); } });
  }
  // launch day for someone already using Unwip (canvas "First open and the free trial"; owner 15 Dec): their books are
  // all there, the trial starts today, and a code or a purchase can be added now or later. Shown once.
  function launchHello() {
    if (state.ok || document.getElementById('lic-hello')) return;
    const body = document.createElement('div'); body.className = 'lic-buy'; body.id = 'lic-hello';
    body.innerHTML = `<h3>Unwip 1.0 is here</h3>
      <p>Thank you for using Unwip before launch. Your books are all here, just as you left them.</p>
      <p>${USE_DAYS ? `Your free trial starts today: ${TRIAL_DAYS} days of use on this device. A day only counts when you open Unwip.` : `Your free trial starts today: ${TRIAL_DAYS} days on this device.`}</p>
      <p>If you helped test Unwip or were sent a code, add it now and nothing else changes.</p>
      <div class="lic-acts">${!STORE ? '<button class="btn" type="button" data-lic="key">I have a code</button>' : ''}
      ${hook('signIn') ? '<button class="btn" type="button" data-lic="signIn">I’ve bought Unwip · Sign in</button>' : ''}</div>`;
    return U.modal({ title: 'Unwip', body, buttons: [{ label: 'Start my trial', value: true, kind: 'primary' }], onOpen: back => { wire(back); back.querySelectorAll('[data-lic]').forEach(b => b.addEventListener('click', () => setTimeout(() => { if (state.ok) back.remove(); }, 400))); } });
  }
  // the first-open welcome's "I have a code" (onboard.js): computers type it in here; the App Store app can't take
  // codes (Apple's rule), so it says where they go, as plain text with no link
  function haveCode() {
    if (!STORE) return dialog();
    const body = document.createElement('div'); body.className = 'lic-dialog';
    body.innerHTML = `<p>Codes from Unwip (for testers and gifts) are added on the Unwip website, at unwip.app/account. Once it’s added, sign in here with the same email.</p>`;
    return U.modal({ title: 'Got a code?', body, buttons: [{ label: 'Back', value: false, kind: 'ghost' }, ...(hook('signIn') ? [{ label: 'Sign in', value: true, kind: 'primary' }] : [])] })
      .then(async ok => { if (ok && hook('signIn')) { await hook('signIn')(); await refresh(); } });
  }
  // anything that would change the writing is turned away while paused (exports and copying still work)
  // Find, Ctrl+K and search boxes are for reading, so they always work; dialogs (Settings, export, sign-in) too
  const READING = '.modal-back, #lic-bar, #lic-welcome, #findbar, #cmdk-q, input[type=search], input[type=email]';
  document.addEventListener('beforeinput', e => { if (paused() && e.target.closest && e.target.closest('[contenteditable], input, textarea') && !e.target.closest(READING)) { e.preventDefault(); nudge(); } }, true);
  document.addEventListener('paste', e => { if (paused() && U.editor && U.editor.contains(e.target)) { e.preventDefault(); nudge(); } }, true);
  document.addEventListener('drop', e => { if (paused() && U.editor && U.editor.contains(e.target)) { e.preventDefault(); nudge(); } }, true);
  // the buttons that add writing: New (document, folder, map…), New book, Import, Replace all
  const ADDS = '#btn-new, #btn-new-project, #btn-import, #btn-import2, #sr-replace';
  document.addEventListener('click', e => { if (paused() && e.target.closest && e.target.closest(ADDS)) { e.preventDefault(); e.stopImmediatePropagation(); nudge(); } }, true);
  let nudged = 0;
  function nudge() {
    if (Date.now() - nudged < 4000) return; nudged = Date.now();
    if (webRetired()) return U.toast(window.UnwipWebRetire.nudgeText(), '', 8000);
    if (webLocked()) { const b = hook('signIn'); U.toastAction('The browser version is for reading and exporting. Writing here needs a licence.', b ? 'Sign in' : 'Enter licence key…', async () => { if (b) { await b(); refresh(); } else dialog(); }, 8000); return; }
    if (TRIAL && !ended()) { const b = hook('buy') || hook('signIn'); U.toastAction('Your trial has ended, so writing is paused. Reading, exporting and syncing still work.', hook('buy') ? 'Buy Unwip' : b ? 'Sign in' : 'OK', async () => { if (b) { await b(); refresh(); } }, 8000); return; }
    U.toastAction('Unwip’s free period has ended, so new writing is paused. Reading and exporting still work.', 'Enter licence key…', () => dialog(), 8000);
  }
  U.on('doc', () => setTimeout(apply, 0));
  addEventListener('resize', () => { if (document.getElementById('lic-trial')) trialPill(); });
  // computers: still open past midnight counts the next day too
  if (USE_DAYS) { let day = localDay(); setInterval(() => { const d = localDay(); if (d !== day) { day = d; refresh(); } }, 60e3); }
  document.addEventListener('click', () => { if (document.getElementById('lic-trial')) setTimeout(trialPill, 50); });   // the phone's views swap headers
  U.on('library', () => { if (document.getElementById('lic-trial')) setTimeout(trialPill, 0); });   // back on the main screen (saving the book first can take longer than the click above waits)

  // the browser's last day passing with the page still open, and the main screen coming back
  if (WEB_NEEDS_LICENCE && BROWSER) {
    let was = false; setInterval(() => { const n = webLocked(); if (n !== was) apply(); was = n; }, 30e3);
    U.on('library', () => setTimeout(noticeBar, 0));
  }

  // ---- the heads-up before the end date
  function maybeWarn() {
    if (!BETA_ENDS || state.ok || ended()) return;
    const d = daysLeft(); if (d > WARN_DAYS) return;
    let seen = 0; try { seen = +localStorage.getItem('unwip-lic-warned') || 0; } catch {}
    if (Date.now() - seen < 7 * 864e5) return;
    try { localStorage.setItem('unwip-lic-warned', String(Date.now())); } catch {}
    const when = new Date(BETA_ENDS + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    U.toastAction(`Unwip is free until ${esc(when)}. After that it’s a one-time purchase. If you helped test Unwip, you’ll get a free key. Nothing happens to your books either way.`, 'Enter licence key…', () => dialog(), 20000);
  }

  // ---- entering a key
  async function dialog() {
    const body = document.createElement('div'); body.className = 'lic-dialog';
    const now = state.ok ? `<p class="lic-ok">✓ Licensed: <b>${esc(state.label)}</b> key.</p>` : '';
    body.innerHTML = `${now}<p>Paste the key you were sent. It’s checked on this device; nothing is sent anywhere.</p>
      <textarea id="lic-in" rows="3" spellcheck="false" autocomplete="off" placeholder="UNWIP-…"></textarea><p class="lic-msg" id="lic-msg" aria-live="polite"></p>`;
    const msg = () => body.querySelector('#lic-msg');
    const ok = await U.modal({ title: 'Licence key', body, buttons: [{ label: 'Close', value: false, kind: 'ghost' }, { label: 'Check and save', value: true, kind: 'primary' }],
      onOpen: back => {
        const b = [...back.querySelectorAll('.m-foot .btn')].pop();
        b.onclick = async e => {
          e.preventDefault(); e.stopPropagation();
          const r = await check(body.querySelector('#lic-in').value);
          if (!r.ok) { msg().className = 'lic-msg bad'; msg().textContent = WHY[r.why] || WHY.bad; return; }
          S.settings = await api.setSettings({ licence: clean(body.querySelector('#lic-in').value) });
          await refresh();
          msg().className = 'lic-msg good'; msg().textContent = `Thank you. This is a ${r.label.toLowerCase()} key, and it’s saved.`;
          U.toast(`Licence key saved (${esc(r.label.toLowerCase())}).`);
        };
      } });
    return ok;
  }
  function settingsSection(host) {
    const f = host.querySelector('#s-licence'); if (!f) return;
    const draw = () => { f.innerHTML = `<label>${state.ok && state.via === 'account' ? `Unlocked through your Unwip account (${esc(state.label)})` : state.ok ? `Licensed: ${esc(state.label)} key` : BETA_ENDS ? 'No licence key yet' : 'Free until launch: no key needed yet'}</label>${STORE ? '' : `<button class="btn" type="button">${state.ok ? 'Change key…' : 'Enter licence key…'}</button>`}`; const kb = f.querySelector('button'); if (kb) kb.onclick = async () => { await dialog(); draw(); }; };   // the App Store version has no key box (Apple's rule): codes are redeemed on unwip.app/account
    draw();
    // your Unwip account (account.js), under the key, once accounts are switched on
    if (window.UnwipAccount && window.UnwipAccount.on) {
      let a = host.querySelector('#s-account'); if (!a) { a = document.createElement('div'); a.id = 's-account'; a.className = 'field full'; f.after(a); }
      window.UnwipAccount.fill(a, draw);   // the line above follows what the account does
    }
  }

  (async () => {
    try { if (!window.UNWIP_VERSION && api.updateState) { const st = await api.updateState(); if (st && st.current) S.settings = Object.assign(S.settings || {}, { _appVersion: st.current }); } } catch {}
    // with the trial on, wait for this device's settings to be read in, so the trial and the launch window go by what's
    // really saved here. It used to wait for the main screen or 4 seconds, and a slow device could pass those 4 seconds
    // first: it looked like a new device, the trial started quietly and the launch window for people already using
    // Unwip never showed (18 Dec). Nothing else (an account, the web version closing) can count the day before this.
    if (TRIAL || (WEB_NEEDS_LICENCE && BROWSER)) for (let i = 0; i < 300 && !S.settingsRead; i++) await new Promise(r => setTimeout(r, 100));
    settled = true;
    await refresh(); setTimeout(maybeWarn, 8000);
  })();
  return { webLocked, webNotice, browser: BROWSER, check, clean, dialog, refresh, settingsSection, addSource, nudge, startTrial, get state() { return state; }, get paused() { return paused(); }, get trial() { return TRIAL ? { started: trialStart() || null, left: trialLeft(), on: trialOn(), useDays: USE_DAYS, used: USE_DAYS ? usedDays().length : null } : null; }, STORE, TRIAL, buySheet, haveCode, hook, launchHello, TRIAL_DAYS, BETA_ENDS, _test: { decode, appMajor } };
})();
