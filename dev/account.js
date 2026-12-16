// Unwip - your Unwip account (docs/IOS-PLAN.md A2): sign in by an emailed code, this device's licence, your devices,
// recovery codes, change email, sign out, delete. The account holds the licence and nothing else: never books.
// Server: server/src/worker.js. Off everywhere until UNWIP_ACCOUNTS (or UNWIP_STORE) is set, so nothing shows yet.
//
// The licence the server gives this device is signed; it's checked here with the server's public key, offline, and
// unlocks through licence.js (addSource). It never expires on its own: a device that's offline for good keeps working.
// About once a month, when online, the device checks in; if it was removed from the account it drops to read and export.
window.UnwipAccount = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { esc, S } = U;
  const ON = !!(window.UNWIP_ACCOUNTS || window.UNWIP_STORE);
  const local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  const API = (local && window.__UNWIP_API_TEST) || window.UNWIP_API || 'https://api.unwip.app';
  let SERVER_KEY = '';          // the licence server's public key: set on go-live day (server/tools/makekeys.mjs)
  if (local && window.__UNWIP_ACC_TEST_KEY) SERVER_KEY = window.__UNWIP_ACC_TEST_KEY;
  const STORE_KEY = 'unwip-account';   // this device only, like the server password (Unwip Dev's own copy is "dev:unwip-account")
  const CHECK_EVERY = 30 * 864e5;
  const KINDS = { 1: 'Beta tester', 2: 'Purchased', 3: 'Purchased' };   // 3 was Founder, retired 16 Dec before any were made

  // ---- what this device keeps: { token, email, licence, checked }
  let mine = (() => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || {}; } catch { return {}; } })();
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(mine)); } catch {} };
  const signedIn = () => !!mine.token;

  function platform() {
    const ua = navigator.userAgent || '';
    return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Browser';
  }
  const here = () => { const p = platform(); return p === 'Windows' ? 'this PC' : /^(iPhone|iPad|Mac|Android)$/.test(p) ? 'this ' + p : 'this device'; };
  // only the kind of device goes to the account, never the computer's own name (often the owner's first name; the
  // privacy page says names like "PC"). Duet's legal check, 16 Dec
  const device = () => { const p = platform(); return { id: S.deviceId, name: p === 'Windows' ? 'PC' : p, platform: p }; };

  async function call(path, body) {
    let r;
    try { r = await fetch(`${API}/v1/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(mine.token ? { authorization: `Bearer ${mine.token}` } : {}) }, body: JSON.stringify(body || {}) }); }
    catch { const e = new Error('Unwip couldn’t reach its server. Check you’re online and try again.'); e.offline = true; throw e; }
    let j = {}; try { j = await r.json(); } catch {}
    if (r.status === 401 && mine.token && path !== 'code/verify') { mine.token = null; save(); }
    if (!r.ok || j.ok === false) { const e = new Error(j.message || 'Something went wrong. Please try again.'); e.code = j.error; e.status = r.status; throw e; }
    return j;
  }

  // ---- the signed licence, checked here
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  let pub = null;
  async function verify(lic) {
    if (!lic || !SERVER_KEY) return null;
    const [p, s] = String(lic).split('.'); if (!p || !s) return null;
    try {
      if (!pub) pub = await crypto.subtle.importKey('spki', unb64(SERVER_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64(s), new TextEncoder().encode(p))) return null;
      const j = JSON.parse(new TextDecoder().decode(unb64(p)));
      return j && j.v === 1 && j.d === S.deviceId && KINDS[j.k] ? j : null;   // made for this device only
    } catch { return null; }
  }
  async function source() {
    const j = await verify(mine.licence);
    return j ? { ok: true, kind: j.k, label: KINDS[j.k], via: 'account' } : null;
  }

  // ask the server for this device's licence; answers 'ok' | 'none' | 'full' | 'removed'
  let last = null;
  async function fetchLicence() {
    const r = await call('licence', { device: device() });
    last = r.account; mine.email = r.account.email; mine.checked = Date.now();
    if (r.licence) { mine.licence = r.licence; save(); await relock(); return 'ok'; }
    mine.licence = null; if (r.removed) mine.token = null; save(); await relock();   // removed: the server ended this sign-in too
    return r.full ? 'full' : r.removed ? 'removed' : 'none';
  }
  const relock = () => window.UnwipLicence ? window.UnwipLicence.refresh() : null;

  // ---- signing in: email, then the 6-digit code (or a recovery code)
  async function signIn() {
    if (!ON) return false;
    const body = document.createElement('div'); body.className = 'acc-in';
    let step = 'email', rec = false;
    const draw = (msg, bad) => {
      body.innerHTML = step === 'email'
        ? `<p class="acc-sm">No password to remember. We email you a 6-digit code.</p>
           <label class="acc-f"><span>Email</span><input type="email" id="acc-email" autocomplete="email" value="${esc(mine.email || '')}"></label>
           <button class="lnk" type="button" id="acc-rec">Use a recovery code instead</button>`
        : `<p class="acc-sm">${rec ? 'Type one of your recovery codes for' : 'We sent a code to'} <b>${esc(mine.pendingEmail)}</b>.${rec ? '' : ' It works for 10 minutes.'}</p>
           <label class="acc-f"><span>${rec ? 'Recovery code' : 'Code'}</span><input id="acc-code" ${rec ? 'autocomplete="off" spellcheck="false"' : 'inputmode="numeric" autocomplete="one-time-code" maxlength="7"'}></label>
           ${rec ? '' : '<p class="acc-sm">Nothing yet? Check your spam folder, or <button class="lnk" type="button" id="acc-again">send it again</button>.</p>'}`;
      body.insertAdjacentHTML('beforeend', `<p class="acc-msg${bad ? ' bad' : ''}" aria-live="polite">${msg ? esc(msg) : ''}</p>`);
      const r = body.querySelector('#acc-rec'); if (r) r.onclick = () => { rec = true; const e = body.querySelector('#acc-email').value; if (!e.trim()) return draw('Type your email first.', true); mine.pendingEmail = e.trim(); step = 'code'; draw(); };
      const a = body.querySelector('#acc-again'); if (a) a.onclick = async () => { try { await call('code/send', { email: mine.pendingEmail }); draw('Sent again.'); } catch (e) { draw(e.message, true); } };
      setTimeout(() => { const i = body.querySelector('input'); if (i) i.focus(); }, 30);
    };
    draw();
    let done = false;
    await U.modal({ title: 'Sign in to Unwip', body, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Continue', value: true, kind: 'primary' }],
      onOpen: back => {
        const go = [...back.querySelectorAll('.m-foot .btn')].pop();
        const next = async e => {
          if (e) { e.preventDefault(); e.stopPropagation(); }
          go.disabled = true;
          try {
            if (step === 'email') {
              mine.pendingEmail = body.querySelector('#acc-email').value.trim();
              await call('code/send', { email: mine.pendingEmail }); step = 'code'; draw();
            } else {
              const code = body.querySelector('#acc-code').value;
              const r = await call(rec ? 'recovery/verify' : 'code/verify', { email: mine.pendingEmail, code, device: device() });
              mine.token = r.token; mine.email = r.account.email; delete mine.pendingEmail; save();
              done = true; back.querySelector('.m-foot .btn').click();
            }
          } catch (err) { draw(err.message, true); }
          go.disabled = false;
        };
        go.onclick = next;
        body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) next(e); });
      } });
    if (!done) return false;
    const got = await fetchLicence().catch(e => { U.toast(esc(e.message), 'warn'); return 'error'; });
    if (got === 'full') await full();
    else if (got === 'ok') U.toast('Signed in. Unwip is unlocked on ' + here() + '.');
    else if (got === 'none') U.toast('Signed in. This account doesn’t have Unwip yet.');
    return true;
  }

  // ---- the device limit: remove one, then this device takes its place
  async function full() {
    const list = (last && last.devices) || [];
    const body = document.createElement('div');
    const draw = () => { body.innerHTML = `<p class="acc-sm">Your licence is already on ${list.length} devices. Remove one you don’t use to unlock this one.</p>
      <div class="acc-devs">${[...list].sort((a, b) => a.last_seen - b.last_seen).map(d => `<div class="acc-dev"><span>${esc(d.name)}<small>${esc(when(d.last_seen))}</small></span><button class="btn small" type="button" data-rm="${esc(d.id)}">Remove</button></div>`).join('')}</div>
      <p class="acc-sm">Devices not used for a year drop off by themselves. A removed device keeps its books: read and export only.</p>`; };
    draw();
    let freed = false;
    await U.modal({ title: `${list.length} of ${list.length} devices`, body, buttons: [{ label: 'Not now', value: false, kind: 'ghost' }],
      onOpen: back => body.addEventListener('click', async e => {
        const b = e.target.closest('[data-rm]'); if (!b) return;
        try { await call('devices/remove', { id: b.dataset.rm }); freed = true; back.querySelector('.m-foot .btn').click(); } catch (err) { U.toast(esc(err.message), 'warn'); }
      }) });
    if (freed) { const got = await fetchLicence().catch(() => 'error'); if (got === 'ok') U.toast('Unwip is unlocked on this device.'); }
  }
  const when = t => { const d = Math.round((Date.now() - t) / 864e5); return d < 1 ? 'used today' : d === 1 ? 'used yesterday' : d < 60 ? `used ${d} days ago` : `used ${Math.round(d / 30)} months ago`; };

  // ---- the monthly check-in (only when online; offline it just keeps working)
  async function checkIn(force) {
    if (!ON || !signedIn() || (!force && Date.now() - (mine.checked || 0) < CHECK_EVERY) || navigator.onLine === false) return null;
    try {
      const got = await fetchLicence();
      if (got === 'removed') U.toast('This device was removed from your Unwip account, so writing is paused here. Your books are all here to read and export.', 'warn', 12000);
      return got;
    } catch (e) { return e.offline ? null : 'error'; }
  }

  // ---- Settings: Your Unwip account (canvas "Accounts and the free trial", 5)
  async function fill(host, after) {
    if (!ON || !host) return;
    if (!signedIn()) {
      host.innerHTML = `<div class="acc-card"><p class="acc-sm">Bought Unwip, or have a code from us? Sign in to unlock it on this device. One purchase covers every platform.</p><button class="btn" type="button" data-acc="in">Sign in…</button></div>`;
    } else {
      try { last = (await call('me')).account; } catch {}
      const a = last || { email: mine.email, devices: [], recoveryLeft: 0, licence: null, limit: 10 };
      const lic = await source();
      host.innerHTML = `<div class="acc-card">
        <div class="acc-row"><span><b>${lic ? 'Unlocked' : 'Not unlocked on this device'}</b><small>${lic ? esc(lic.label) + ' · household licence, every platform' : a.licence ? 'Your account has Unwip: tap Check again' : 'This account doesn’t have Unwip yet'}</small></span>${lic ? '' : '<button class="btn small" type="button" data-acc="check">Check again</button>'}</div>
        <div class="acc-row"><span>Email<small>${esc(a.email || '')}</small></span><button class="btn small" type="button" data-acc="email">Change…</button></div>
        <div class="acc-row"><span>Devices<small>${a.devices.length} of ${a.limit || 10}</small></span><button class="btn small" type="button" data-acc="devices">Manage…</button></div>
        <div class="acc-row"><span>Recovery codes<small>${a.recoveryLeft ? a.recoveryLeft + ' left' : 'none yet'}</small></span><button class="btn small" type="button" data-acc="recovery">${a.recoveryLeft ? 'New codes…' : 'Make codes…'}</button></div>
        <div class="acc-row"><span>Sign out<small>This device stays unlocked until you remove it</small></span><button class="btn small" type="button" data-acc="out">Sign out</button></div>
        <div class="acc-row"><span>Delete account<small>Your books aren’t touched: they were never on our server</small></span><button class="btn small ghost danger-text" type="button" data-acc="delete">Delete…</button></div>
      </div>`;
    }
    host.querySelectorAll('[data-acc]').forEach(b => b.onclick = async () => { await (ACT[b.dataset.acc] || (() => {}))(); fill(host, after); });
    if (after) after();
  }
  const ACT = {
    in: () => signIn(),
    check: async () => { const g = await checkIn(true); if (g === 'full') await full(); },
    out: async () => { try { await call('signout'); } catch {} mine.token = null; save(); U.toast('Signed out. This device stays unlocked.'); },
    devices: async () => {
      const a = (await call('me')).account, body = document.createElement('div');
      const draw = list => { body.innerHTML = `<div class="acc-devs">${list.map(d => `<div class="acc-dev"><span>${esc(d.name)}${d.id === S.deviceId ? ' (this one)' : ''}<small>${esc(when(d.last_seen))}</small></span><button class="btn small" type="button" data-rm="${esc(d.id)}">Remove</button></div>`).join('')}</div><p class="acc-sm">A removed device keeps every book: it goes back to read and export only.</p>`; };
      draw(a.devices);
      await U.modal({ title: `Your devices · ${a.devices.length} of ${a.limit}`, body, buttons: [{ label: 'Done', value: true, kind: 'primary' }],
        onOpen: () => body.addEventListener('click', async e => { const b = e.target.closest('[data-rm]'); if (!b) return; try { const r = await call('devices/remove', { id: b.dataset.rm }); draw(r.account.devices); if (b.dataset.rm === S.deviceId) { mine.licence = null; save(); await relock(); } } catch (err) { U.toast(esc(err.message), 'warn'); } }) });
    },
    recovery: async () => {
      const ok = await U.modal({ title: 'Recovery codes', body: '<p>Each code signs you in once if you can’t get to your email. Making new codes cancels any old ones.</p>', buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Make codes', value: true, kind: 'primary' }] });
      if (!ok) return;
      const r = await call('recovery/new'), text = r.codes.join('\n');
      await U.modal({ title: 'Your recovery codes', body: `<p>Keep these somewhere safe: a password manager, or printed. They’re only shown now.</p><pre class="acc-codes">${esc(text)}</pre>`,
        buttons: [{ label: 'Copy', value: 'copy', kind: 'ghost', onClick: () => U.copyText(text) }, { label: 'I’ve saved them', value: true, kind: 'primary' }] });
    },
    email: async () => {
      const body = document.createElement('div'); let step = 1, to = '';
      body.innerHTML = '<label class="acc-f"><span>New email</span><input type="email" id="acc-new" autocomplete="email"></label><p class="acc-msg" aria-live="polite"></p>';
      await U.modal({ title: 'Change email', body, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Continue', value: true, kind: 'primary' }],
        onOpen: back => { const go = [...back.querySelectorAll('.m-foot .btn')].pop(), msg = () => body.querySelector('.acc-msg');
          go.onclick = async e => { e.preventDefault(); e.stopPropagation();
            try {
              if (step === 1) { to = body.querySelector('#acc-new').value.trim(); await call('email/send', { email: to }); step = 2; body.innerHTML = `<p class="acc-sm">We sent a code to <b>${esc(to)}</b>.</p><label class="acc-f"><span>Code</span><input id="acc-code2" inputmode="numeric" autocomplete="one-time-code"></label><p class="acc-msg" aria-live="polite"></p>`; }
              else { const r = await call('email/verify', { email: to, code: body.querySelector('#acc-code2').value }); mine.email = r.account.email; save(); back.querySelector('.m-foot .btn').click(); U.toast('Your account now uses ' + esc(to) + '.'); }
            } catch (err) { msg().className = 'acc-msg bad'; msg().textContent = err.message; } }; } });
    },
    delete: async () => {
      const body = document.createElement('div');
      body.innerHTML = `<p>This deletes your Unwip account and the licence on it. Your books aren’t touched: they’re on your devices and in your own sync service, never on our server.</p><label class="acc-f"><span>Type your email to confirm</span><input type="email" id="acc-del"></label><p class="acc-msg bad" aria-live="polite"></p>`;
      await U.modal({ title: 'Delete your Unwip account?', body, buttons: [{ label: 'Keep it', value: false, kind: 'ghost' }, { label: 'Delete account', value: true, kind: 'danger primary' }],
        onOpen: back => { const go = [...back.querySelectorAll('.m-foot .btn')].pop();
          go.onclick = async e => { e.preventDefault(); e.stopPropagation();
            try { await call('account/delete', { confirm: body.querySelector('#acc-del').value }); mine = {}; save(); await relock(); back.querySelector('.m-foot .btn').click(); U.toast('Your Unwip account was deleted.'); }
            catch (err) { body.querySelector('.acc-msg').textContent = err.message; } }; } });
    },
  };

  if (ON && window.UnwipLicence) {
    window.UnwipLicence.addSource(source);
    setTimeout(() => checkIn(false), 15000);
    addEventListener('online', () => checkIn(false));
  }
  return { on: ON, signIn: ON ? signIn : null, fill, checkIn, get signedIn() { return signedIn(); }, get email() { return mine.email || null; }, _test: { verify, device } };
})();
