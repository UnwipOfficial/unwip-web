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
// The App Store version (docs/IOS-PLAN.md, A1): UNWIP_STORE. Off everywhere until the iOS app sets it, so nothing here
// changes for anyone yet. When on: a 30-day trial, then the same "read and export only" pause until Unwip is unlocked
// by a key, an account licence or an Apple purchase (`addSource`: account.js and the native app plug in there).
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
  const KINDS = { 1: 'Beta tester', 2: 'Purchased', 3: 'Founder' };
  // the checks' own key pair (tests/web/licence.py), only ever on a page served from this machine
  try { if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && window.__UNWIP_LIC_TEST_KEY) PUBLIC_KEY = window.__UNWIP_LIC_TEST_KEY; } catch {}
  const STORE = !!window.UNWIP_STORE;   // the App Store build (later: Microsoft Store, Android); off everywhere for now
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
    apply();
    return state;
  }
  function addSource(fn) { sources.push(fn); return refresh(); }
  const today = () => new Date().toISOString().slice(0, 10);
  const ended = () => !!BETA_ENDS && today() >= BETA_ENDS;
  const daysLeft = () => BETA_ENDS ? Math.ceil((new Date(BETA_ENDS + 'T00:00:00') - Date.now()) / 864e5) : Infinity;
  // the store trial: started on this device (later: Apple's free "30-day Trial" item gives the date)
  const trialStart = () => { const v = S.settings && S.settings.licTrial; return v ? +new Date(v) : 0; };
  const trialLeft = () => { const s = trialStart(); return s ? Math.ceil((s + TRIAL_DAYS * 864e5 - Date.now()) / 864e5) : null; };
  const trialOn = () => STORE && !!trialStart() && trialLeft() > 0;
  const paused = () => !state.ok && ((ended()) || (STORE && !trialOn()));
  async function startTrial() {
    if (!STORE || trialStart()) return;
    S.settings = await api.setSettings({ licTrial: new Date().toISOString() });
    apply(); closeWelcome();
    U.toast(`Your ${TRIAL_DAYS}-day trial has started. Everything is unlocked.`);
  }

  // ---- after the end date without a key: read and export, but no new writing
  function apply() {
    const on = paused();
    document.body.classList.toggle('lic-paused', on);
    const ed = U.editor;
    if (ed) { if (on) ed.setAttribute('contenteditable', 'false'); else if (ed.getAttribute('contenteditable') === 'false' && ed.dataset.licLocked) ed.setAttribute('contenteditable', 'true'); if (on) ed.dataset.licLocked = '1'; else delete ed.dataset.licLocked; }
    let bar = document.getElementById('lic-bar');
    const store = STORE && !ended() && trialStart();   // the store trial ended (before a trial starts, the welcome shows instead)
    if (on && !bar && (!STORE || store || ended())) {
      bar = document.createElement('div'); bar.id = 'lic-bar'; bar.className = 'lic-bar';
      bar.innerHTML = store
        ? `<span><b>Your trial has ended.</b> Your books are safe: you can still read, export and sync them. To keep writing, unlock Unwip once for every platform.</span>${unlockButtons()}`
        : `<span>Unwip’s free period has ended. Your books are all here: you can read them and export everything (Scrivener, Word, Markdown, a full backup). To keep writing, enter a licence key.</span><button class="btn small primary" type="button" data-lic="key">Enter licence key…</button>`;
      wire(bar);
      document.body.appendChild(bar);
    } else if (!on && bar) bar.remove();
    if (STORE && on && !trialStart()) welcome(); else closeWelcome();   // unlocked or trial started some other way (signing in, say): it goes
    trialPill();
  }
  // Buy and Sign in come from the native app and account.js when they're there; a key box otherwise
  const hook = name => (window.UnwipNative && window.UnwipNative[name]) || (window.UnwipAccount && window.UnwipAccount[name]) || null;
  function unlockButtons() {
    return (hook('buy') ? `<button class="btn small primary" type="button" data-lic="buy">Buy Unwip</button>` : '')
      + (hook('signIn') ? `<button class="btn small" type="button" data-lic="signIn">I already bought it · Sign in</button>` : '')
      + (!hook('buy') && !hook('signIn') && !STORE ? `<button class="btn small primary" type="button" data-lic="key">Enter licence key…</button>` : '');
  }
  function wire(host) {
    host.querySelectorAll('[data-lic]').forEach(b => b.onclick = async () => {
      const a = b.dataset.lic;
      if (a === 'trial') return startTrial();
      if (a === 'key') return dialog();
      const fn = hook(a); if (fn) { await fn(); await refresh(); }
    });
  }
  // the first time the store app opens: start the trial, buy, or sign in (canvas "Accounts and the free trial", 1)
  let welcomeOpen = false;
  function welcome() {
    if (welcomeOpen || document.getElementById('lic-welcome')) return;
    welcomeOpen = true;
    const w = document.createElement('div'); w.id = 'lic-welcome'; w.className = 'lic-welcome';
    w.innerHTML = `<div class="lic-w-card" role="dialog" aria-modal="true" aria-labelledby="lic-w-h">
      <div class="lic-w-logo">unwip</div>
      <h2 id="lic-w-h">Try everything free for ${TRIAL_DAYS} days</h2>
      <button class="btn primary" type="button" data-lic="trial">Start ${TRIAL_DAYS}-day trial</button>
      ${hook('buy') ? '<button class="btn" type="button" data-lic="buy">Buy Unwip</button>' : ''}
      ${hook('signIn') ? '<button class="btn" type="button" data-lic="signIn">I already bought Unwip · Sign in</button>' : ''}
      <p class="lic-w-fine">The trial is free. After ${TRIAL_DAYS} days your books stay readable, exportable and synced; writing and editing need Unwip. One purchase unlocks it on every platform.</p>
      ${hook('restore') ? '<button class="lnk" type="button" data-lic="restore">Restore purchases</button>' : ''}
    </div>`;
    wire(w); document.body.appendChild(w);
  }
  function closeWelcome() { const w = document.getElementById('lic-welcome'); if (w) w.remove(); welcomeOpen = false; }
  // the small "23 days left" tag while the trial runs; it opens Buy and Sign in
  function trialPill() {
    let p = document.getElementById('lic-trial');
    const show = STORE && trialOn() && !state.ok;
    if (!show) { if (p) p.remove(); return; }
    const n = trialLeft();
    if (!p) {
      p = document.createElement('button'); p.id = 'lic-trial'; p.type = 'button'; p.className = 'lic-trial';
      p.onclick = () => U.modal({ title: 'Your free trial', body: `<p>${n === 1 ? '1 day' : n + ' days'} left. Everything works until then; after it your books stay readable, exportable and synced.</p><div class="lic-acts">${unlockButtons()}</div>`, buttons: [{ label: 'Close', value: false, kind: 'ghost' }], onOpen: back => wire(back) });
    }
    p.textContent = n === 1 ? '1 day left' : `${n} days left`;
    p.classList.toggle('soon', n <= TRIAL_SOON);
    // wherever is showing: the phone's page header, the phone's chapter-list header, or the status bar on a computer
    const home = ['.m-phead', '.m-bhead', '#statusbar'].map(s => document.querySelector(s)).find(el => el && el.offsetParent !== null) || document.body;
    if (p.parentNode !== home) home.appendChild(p);
    // the last few days: said once a day, when a book opens
    if (n <= TRIAL_SOON) {
      let seen = 0; try { seen = +localStorage.getItem('unwip-trial-told') || 0; } catch {}
      if (Date.now() - seen > 20 * 3600e3) { try { localStorage.setItem('unwip-trial-told', String(Date.now())); } catch {} U.toast(`${n === 1 ? '1 day' : n + ' days'} left in your free trial. Your books stay safe either way.`); }
    }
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
    if (STORE && !ended()) { const b = hook('buy') || hook('signIn'); U.toastAction('Your trial has ended, so writing is paused. Reading, exporting and syncing still work.', hook('buy') ? 'Buy Unwip' : b ? 'Sign in' : 'OK', async () => { if (b) { await b(); refresh(); } }, 8000); return; }
    U.toastAction('Unwip’s free period has ended, so new writing is paused. Reading and exporting still work.', 'Enter licence key…', () => dialog(), 8000);
  }
  U.on('doc', () => setTimeout(apply, 0));
  addEventListener('resize', () => { if (document.getElementById('lic-trial')) trialPill(); });
  document.addEventListener('click', () => { if (document.getElementById('lic-trial')) setTimeout(trialPill, 50); });   // the phone's views swap headers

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
    await refresh(); setTimeout(maybeWarn, 8000);
  })();
  return { check, clean, dialog, refresh, settingsSection, addSource, nudge, startTrial, get state() { return state; }, get paused() { return paused(); }, get trial() { return STORE ? { started: trialStart() || null, left: trialLeft(), on: trialOn() } : null; }, STORE, TRIAL_DAYS, BETA_ENDS, _test: { decode, appMajor } };
})();
