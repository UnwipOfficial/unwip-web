// Sync with your own server (Nextcloud or another WebDAV server): docs/SERVER-SYNC-PLAN.md. Web version only.
// Step 3, connecting: the setup form, Test connection, and keeping the app password on this device. The syncing itself
// is step 4; until then a connected server stores its details and nothing more (no books move).
// Safety: does nothing on a device unless someone sets it up there, never while Dropbox is connected (one service at a
// time, UnwipSyncChoice.canConnect), only talks to the address it was given, and only over https (127.0.0.1 and
// localhost are allowed for the checks). The password lives in this device's own storage, never in shared settings,
// backups, exports or Report a problem.
window.UnwipServer = (function () {
  'use strict';
  const F = window.folio;
  if (!F || !F.web) return null;
  const KEY = 'unwip-server';   // Unwip Dev keeps its own (web-version.js puts "dev:" in front)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const U = () => window.__unwip;

  // ---------------------------------------------------------------- the saved connection (this device only)
  const load = () => { try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && c.root && c.user ? c : null; } catch { return null; } };
  const save = c => { try { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch {} };
  const connected = () => !!load();

  // ---------------------------------------------------------------- talking to the server
  const localTest = h => h === '127.0.0.1' || h === 'localhost';
  function parseAddress(raw) {
    let s = String(raw || '').trim(); if (!s) return { err: 'address' };
    if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
    let u; try { u = new URL(s); } catch { return { err: 'address' }; }
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && localTest(u.hostname))) return { err: 'http' };
    u.hash = ''; u.search = '';
    return { url: u.href.replace(/\/+$/, '') };
  }
  // where the WebDAV files are: a Nextcloud address gets Nextcloud's own path; a full WebDAV address is used as it is
  function roots(addr, user) {
    const u = new URL(addr), out = [];
    if (/\/remote\.php\//.test(u.pathname)) return [addr];
    out.push(addr + '/remote.php/dav/files/' + encodeURIComponent(user));
    if (u.pathname.replace(/\/+$/, '')) out.push(addr);
    return out;
  }
  const enc = p => String(p).split('/').map(encodeURIComponent).join('/');
  const auth = c => 'Basic ' + btoa(unescape(encodeURIComponent(c.user + ':' + c.pass)));
  async function req(c, method, url, { headers = {}, body, ms = 15000 } = {}) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(url, { method, headers: { Authorization: auth(c), ...headers }, body, signal: ac.signal, cache: 'no-store', credentials: 'omit', redirect: 'error' });
      return { status: r.status, etag: r.headers.get('ETag'), text: method === 'GET' || method === 'PROPFIND' ? await r.text() : '' };
    } catch (e) { return { status: 0, why: e && e.name === 'AbortError' ? 'slow' : 'blocked' }; }
    finally { clearTimeout(t); }
  }
  const prop0 = (c, url) => req(c, 'PROPFIND', url, { headers: { Depth: '0', 'Content-Type': 'application/xml' }, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/></d:prop></d:propfind>' });
  const isFolder = t => /<[a-z]*:?collection\s*\/?>/i.test(t || '');
  const trouble = s => s === 423 ? 'locked' : s === 507 ? 'full' : s === 503 || s === 502 || s === 504 ? 'busy' : s === 401 ? 'signin' : s === 0 ? 'blocked' : 'odd';

  // ---------------------------------------------------------------- Test connection
  // Each step in order; stops at the first problem. onStep(id, ok) lets the form tick them off as they pass.
  // Step ids: found, allowed, signin, webdav, folder, write. Problems: address, http, unreachable, cors, signin,
  // notdav, slow, folder, locked, full, busy, write, odd.
  async function test(input, onStep = () => {}) {
    const a = parseAddress(input.address); if (a.err) return { ok: false, problem: a.err };
    const user = String(input.user || '').trim(), pass = String(input.pass || ''), folder = String(input.folder || 'Unwip').trim().replace(/^\/+|\/+$/g, '') || 'Unwip';
    if (!user || !pass) return { ok: false, problem: 'signin' };
    if (/(^|\/)\.\.?(\/|$)/.test(folder)) return { ok: false, problem: 'folder' };
    const c = { user, pass };
    // 1. the address answers at all (a no-cors request: it succeeds for any server that answers, CORS or not)
    try { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000); await fetch(a.url + '/', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }); clearTimeout(t); }
    catch (e) { return { ok: false, problem: e && e.name === 'AbortError' ? 'slow' : 'unreachable' }; }
    onStep('found', true);
    // 2-4. browser apps allowed (CORS), signed in, and it's a WebDAV server
    let root = null, last = null;
    for (const r of roots(a.url, user)) {
      const p = await prop0(c, r + '/');
      if (p.status === 0) return { ok: false, problem: p.why === 'slow' ? 'slow' : 'cors' };
      onStep('allowed', true);
      if (p.status === 401) return { ok: false, problem: 'signin' };
      if (p.status === 207 && isFolder(p.text)) { root = r; break; }
      last = p.status;
    }
    onStep('signin', true);
    if (!root) return { ok: false, problem: [423, 507, 503, 502, 504].includes(last) ? trouble(last) : 'notdav' };
    onStep('webdav', true);
    // 5. the folder is there, or can be made (one level at a time)
    let path = '';
    for (const part of folder.split('/')) {
      path += '/' + part;
      const p = await prop0(c, root + enc(path) + '/');
      if (p.status === 207) { if (!isFolder(p.text)) return { ok: false, problem: 'folder' }; continue; }
      if (p.status !== 404) return { ok: false, problem: p.status === 0 ? p.why : trouble(p.status) };
      const m = await req(c, 'MKCOL', root + enc(path) + '/');
      if (m.status !== 201) return { ok: false, problem: m.status === 0 ? m.why : m.status === 405 ? 'folder' : trouble(m.status) };
    }
    onStep('folder', true);
    // 6. a test file can be written, read back and removed (only Unwip's own test file is ever removed)
    const f = root + enc(path) + '/.unwip-test-' + Math.random().toString(36).slice(2, 10) + '.txt', words = 'Unwip test ' + Date.now();
    const w = await req(c, 'PUT', f, { headers: { 'If-None-Match': '*', 'Content-Type': 'text/plain' }, body: words });
    if (w.status !== 201 && w.status !== 204) return { ok: false, problem: w.status === 0 ? w.why : [423, 507, 503].includes(w.status) ? trouble(w.status) : 'write' };
    const g = await req(c, 'GET', f);
    await req(c, 'DELETE', f);
    if (g.status !== 200 || g.text !== words) return { ok: false, problem: 'write' };
    onStep('write', true);
    return { ok: true, conn: { root, folder: path.slice(1), user, pass, address: a.url } };
  }

  // ---------------------------------------------------------------- connect / disconnect
  // Connecting tests again first and refuses while another service (Dropbox) is connected. Disconnecting deletes
  // nothing anywhere: the books stay on this device and on the server.
  async function connect(input) {
    const C = window.UnwipSyncChoice;
    if (C && !C.canConnect('server')) return { ok: false, problem: 'other' };
    const r = await test(input); if (!r.ok) return r;
    if (C && !C.canConnect('server')) return { ok: false, problem: 'other' };   // Dropbox connected meanwhile
    save({ ...r.conn, at: Date.now() });
    changed();
    return { ok: true };
  }
  function disconnect() { save(null); changed(); }
  function changed() {
    try { document.documentElement.classList.toggle('sync-server', connected()); } catch {}
    try { U().emit('syncservice'); } catch {}
  }
  // what Settings and Report a problem may show: never the password
  function info() { const c = load(); return c ? { address: c.address, user: c.user, folder: c.folder, host: (() => { try { return new URL(c.address).host; } catch { return ''; } })() } : null; }

  // ---------------------------------------------------------------- wording
  const PROBLEM = {
    address: ['That isn’t a server address', 'Type the address of your server, the one you open in a browser, like https://cloud.example.com.'],
    http: ['Only secure addresses (https)', 'Unwip only sends your password over a secure connection. Use the https:// address of your server.'],
    unreachable: ['Couldn’t find the server', 'Check the address, and that this device is online. If the server is at home, it may only be reachable on your home network.'],
    slow: ['The server took too long', 'It may be busy or the connection slow. Try again in a minute.'],
    cors: ['Your server doesn’t let browser apps in yet', null],
    signin: ['Couldn’t sign in', 'Check the username and password. On Nextcloud, use an app password: your picture › Personal settings › Security › Create new app password.'],
    notdav: ['That isn’t a WebDAV address', 'For Nextcloud, the plain address of your server is enough. For another WebDAV server, use its full WebDAV address.'],
    folder: ['Couldn’t use that folder', 'Something that isn’t a folder has that name, or the folder can’t be made. Try another folder name.'],
    locked: ['The folder is locked on the server', 'Another app is working in it. Try again in a minute.'],
    full: ['Your server is full', 'There’s no room left in your account on the server. Make some room, then test again.'],
    busy: ['The server is busy', 'It answered, but couldn’t do it just now. Try again in a minute.'],
    write: ['Couldn’t save a test file', 'The sign-in works, but the server didn’t keep the test file. Check that your account can write to that folder.'],
    odd: ['The server gave an answer Unwip didn’t expect', 'Try again. If it keeps happening, use Report a problem.'],
    other: ['One sync service at a time', 'Disconnect Dropbox first. Disconnecting deletes nothing.'],
  };
  const CORS_ANY = `<div class="sv-fix"><b>A one-time step, done by whoever runs the server</b><p style="margin:4px 0">The server has to allow browser apps from <code>${esc(location.origin)}</code>. In its settings this is usually called CORS or “allowed origins”.</p>
    <span>Behind a proxy (nginx and the like)? It may need the same site allowed there too.</span></div>`;
  const CORS_FIX = `<div class="sv-fix"><b>A one-time step, done by whoever runs the server</b><ol>
    <li>Apps › install <b>WebAppPassword</b> (from the Nextcloud app store)</li>
    <li>Settings › Administration › WebAppPassword</li>
    <li>Add <code>${esc(location.origin)}</code> to <b>Allowed origins</b> (WebDAV)</li></ol>
    <span>Behind a proxy (nginx and the like)? It may need the same site allowed there too.</span></div>`;
  // a plain address (no path) is most likely Nextcloud: its own steps then; a full WebDAV address gets the general ones
  const looksNextcloud = raw => { const a = parseAddress(raw); try { const p = new URL(a.url).pathname.replace(/\/+$/, ''); return !p || /\/remote\.php\//.test(p); } catch { return false; } };
  const STEPS = [['found', 'Found your server'], ['allowed', 'Browser apps allowed'], ['signin', 'Signed in'], ['webdav', 'WebDAV works'], ['folder', 'Folder ready'], ['write', 'Wrote, read and removed a test file']];

  // ---------------------------------------------------------------- the setup form (Settings › Where your books live › Nextcloud)
  function openSetup() {
    const u = U(); if (!u) return;
    const C = window.UnwipSyncChoice;
    if (C && !C.canConnect('server')) return oneAtATime();
    const body = document.createElement('div'); body.className = 'sv-form';
    body.innerHTML = `<label class="sv-f">Server address<input type="url" id="sv-addr" placeholder="https://cloud.example.com" autocomplete="url" autocapitalize="off" spellcheck="false"></label>
      <label class="sv-f">Username<input type="text" id="sv-user" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <label class="sv-f">App password<input type="password" id="sv-pass" autocomplete="current-password"></label>
      <p class="sv-small">Use an app password if your server has them (Nextcloud: your picture › Personal settings › Security). It’s kept on this ${esc(deviceWord())} only.</p>
      <label class="sv-f">Folder<input type="text" id="sv-folder" value="Unwip" autocapitalize="off" spellcheck="false"></label>
      <div class="sv-steps" id="sv-steps"></div><div id="sv-out"></div>
      <p class="sv-small">For Nextcloud, the plain address is enough. For other servers, use the WebDAV address.</p>`;
    let back = null, passed = null;
    const val = () => ({ address: body.querySelector('#sv-addr').value, user: body.querySelector('#sv-user').value, pass: body.querySelector('#sv-pass').value, folder: body.querySelector('#sv-folder').value });
    const go = async () => {
      const btn = back && back.querySelectorAll('.m-foot .btn')[1]; if (btn) { btn.disabled = true; btn.textContent = 'Testing…'; }
      const steps = body.querySelector('#sv-steps'), out = body.querySelector('#sv-out'); out.innerHTML = ''; steps.innerHTML = ''; passed = null;
      const r = await test(val(), id => { const s = STEPS.find(x => x[0] === id); if (s) steps.insertAdjacentHTML('beforeend', `<span class="sv-ok">✓ ${esc(s[1])}</span>`); });
      if (r.ok) {
        passed = val();
        out.innerHTML = `<p class="sv-small">Everything works. Syncing your books with the server comes in the next Dev update: connecting now saves these details on this ${esc(deviceWord())}, and no books move yet. Nothing in Dropbox is touched.</p>`;
      } else {
        const [t, d] = PROBLEM[r.problem] || PROBLEM.odd;
        steps.insertAdjacentHTML('beforeend', `<span class="sv-bad">✕ ${esc(t)}</span>`);
        out.innerHTML = r.problem === 'cors' ? (looksNextcloud(val().address) ? CORS_FIX : CORS_ANY) : `<p class="sv-small">${esc(d)}</p>`;
      }
      if (btn) { btn.disabled = false; btn.textContent = 'Test again'; }
      const c = back && back.querySelectorAll('.m-foot .btn')[2]; if (c) c.disabled = !r.ok;
    };
    u.modal({ title: 'Your own server', body, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Test connection', value: null, kind: '', onClick: go}, { label: 'Connect', value: 'connect', kind: 'primary'}],
      onOpen: b => { back = b; const f = b.querySelectorAll('.m-foot .btn'); f[1].dataset.sv = 'test'; f[2].dataset.sv = 'connect'; f[2].disabled = true; } })
      .then(async v => {
        if (v !== 'connect' || !passed) return;
        const r = await connect(passed);
        if (r.ok) u.toast('Connected to your server. Syncing with it arrives in the next Dev update.', '', 6000);
        else { const [t, d] = PROBLEM[r.problem] || PROBLEM.odd; u.toast(`${t}. ${d || ''}`, 'warn', 8000); }
      });
  }
  function oneAtATime() {
    const u = U(); if (!u) return;
    return u.modal({ title: 'One sync service at a time', body: `<p>Unwip is syncing with Dropbox. Two services at once could send different versions of a chapter back and forth, so disconnect Dropbox first.</p><p>Disconnecting deletes nothing: your books stay on this ${esc(deviceWord())} and in Dropbox.</p>`, buttons: [{ label: 'OK', value: true, kind: 'primary' }] });
  }
  const deviceWord = () => { const d = (U() && U().S && U().S.device) || ''; return /iphone/i.test(d) ? 'iPhone' : /ipad/i.test(d) ? 'iPad' : 'device'; };

  // ---------------------------------------------------------------- Settings › Where your books live
  // the server's card (in place of Dropbox's while the server is the connected service)
  function fillCard(card) {
    const i = info(); if (!card || !i) return;
    card.innerHTML = `<div class="sy-cur"><span class="sy-ic">☁️</span><div><b>Your own server</b> <em class="sy-badge">connected</em><span class="sy-path">${esc(i.user)} · ${esc(i.host)} · folder ${esc(i.folder)}</span></div></div>
      <p class="sy-note">Syncing your books with the server comes in the next Dev update. Until then your books stay on this ${esc(deviceWord())}, as before.</p>
      <div class="sy-moves"><button class="btn ghost" type="button" data-sv="off">Disconnect</button></div>`;
    card.querySelector('[data-sv="off"]').onclick = async () => {
      const ok = await U().modal({ title: 'Disconnect your server?', body: `<p>Your books stay on this ${esc(deviceWord())} and on the server. They just stop syncing until you connect again.</p>`, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Disconnect', value: true, kind: 'primary' }] });
      if (ok) { disconnect(); reopen(); }
    };
  }
  // "Other ways to sync", below Dropbox (Unwip Dev only until the syncing itself is built)
  function fillOthers(host) {
    if (!host) return;
    if (!window.UNWIP_DEV) { host.innerHTML = ''; return; }
    const C = window.UnwipSyncChoice, a = C ? C.active() : null;
    host.innerHTML = `<div class="sv-others"><div class="sv-devs-h">Other ways to sync</div>
      <button class="sv-row${a === 'dropbox' ? ' off' : ''}" type="button" data-sv="nc" ${a === 'server' ? 'disabled' : ''}><span class="sv-ic">☁</span><span><b>Your own server (WebDAV)</b><small>Nextcloud, ownCloud, Synology, rclone and others</small></span><span class="sv-go">${a === 'server' ? 'connected' : '›'}</span></button>
      ${a === 'dropbox' ? '<p class="sy-note">You’re syncing with Dropbox. To use another service, disconnect Dropbox first.</p>' : ''}
      ${a === 'server' ? '<p class="sy-note">You’re syncing with your server. To use Dropbox instead, disconnect the server first.</p>' : ''}</div>`;
    const b = host.querySelector('[data-sv="nc"]'); if (b) b.onclick = () => (a === 'dropbox' ? switchFlow() : a ? null : openSetup());
  }
  // from Dropbox to the server: say which devices stay behind, tell them through Dropbox first, then disconnect it
  async function switchFlow() {
    const u = U(), D = window.UnwipDropbox, Dv = window.UnwipDevices, P = window.UnwipPrefs; if (!u || !D) return;
    const dev = deviceWord(), others = Dv ? await Dv.on('dropbox').catch(() => []) : [];
    const list = others.map(d => `<li>${d.kind === 'pc' ? '💻' : '📱'} ${esc(Dv.name(d))} · <span class="sv-small">${esc(Dv.when(d.seen))}</span></li>`).join('');
    const ok = await u.modal({ title: others.length ? 'Your other devices still use Dropbox' : 'Switch from Dropbox?',
      body: (others.length ? `<p>These synced with Dropbox in the last 30 days:</p><ul class="sv-list">${list}</ul><p>If only this ${esc(dev)} switches, changes made here won’t reach them, and theirs won’t reach you. Switch them too, one at a time. Unwip will remind each one.</p>` : '')
        + `<p>Unwip syncs with one service at a time, so Dropbox is disconnected first. That deletes nothing: your books stay on this ${esc(dev)} and in Dropbox.</p>`,
      buttons: [{ label: 'Keep Dropbox', value: false, kind: 'ghost' }, { label: `Switch this ${dev}`, value: true, kind: 'primary' }] });
    if (!ok) return;
    // the note goes to Dropbox while it's still connected, so the devices there find out
    let told = false;
    try { if (Dv) await Dv.write(true, 'server'); if (P) await P.push(); told = (await Promise.race([D.sync({ quiet: true }), new Promise(r => setTimeout(() => r('slow'), 45000))])) === true; } catch {}
    if (!told) {
      const go = await u.modal({ title: 'Dropbox didn’t answer', body: `<p>Unwip couldn’t reach Dropbox to tell your other devices about the switch, or to send the last changes from this ${esc(dev)}. Anything not sent yet stays on this ${esc(dev)}, and nothing is lost.</p><p>It’s safest to wait until you’re online.</p>`, buttons: [{ label: 'Wait', value: false, kind: 'primary' }, { label: 'Switch anyway', value: true, kind: 'ghost' }] });
      if (!go) return;
    }
    await D.disconnect();   // asks once more; deletes nothing
    if (D.connected()) return;
    openSetup();
  }
  function reopen() { const s = document.getElementById('s-lib'); if (s && window.UnwipSync) { const m = s.closest('.modal'); if (m) window.UnwipSync.settingsSection(m); } }

  // the other way round: while the server is connected, Dropbox can't be. dropbox.js isn't edited: its Connect buttons
  // and pill are caught before they act, and the connect() other parts call is wrapped.
  function serverFirst() {
    const u = U(); if (!u) return;
    const i = info() || {};
    return u.modal({ title: 'One sync service at a time', body: `<p>Unwip is syncing with your server${i.host ? ` (${esc(i.host)})` : ''}. To use Dropbox instead, disconnect the server first in Settings › Where your books live.</p><p>Disconnecting deletes nothing.</p>`, buttons: [{ label: 'OK', value: true, kind: 'primary' }] });
  }
  document.addEventListener('click', e => {
    if (!connected()) return;
    const t = e.target && e.target.closest && e.target.closest('[data-dbx="connect"], #dbx-pill, #dbx-mini'); if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation(); serverFirst();
  }, true);
  (function wrap() {
    const D = window.UnwipDropbox; if (!D || D.__svWrapped) return;
    const raw = D.connect; D.connect = (...a) => connected() ? serverFirst() : raw(...a); D.__svWrapped = true;
  })();
  try { document.documentElement.classList.toggle('sync-server', connected()); } catch {}

  return { connected, connect, disconnect, test, info, openSetup, oneAtATime, fillCard, fillOthers, switchFlow, PROBLEM, _roots: roots, _parse: parseAddress };
})();
