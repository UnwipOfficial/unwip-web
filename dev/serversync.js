// Sync with your own server (Nextcloud or another WebDAV server): docs/SERVER-SYNC-PLAN.md. Web version only.
// Connecting (the setup form, Test connection, the app password kept on this device) and the syncing itself, with the
// same rules as Dropbox's (see "the syncing" below).
// Safety: does nothing on a device unless someone sets it up there, never while Dropbox is connected (one service at a
// time, UnwipSyncChoice.canConnect), only talks to the address it was given, and only over https (plain http to
// 127.0.0.1 and localhost only in Unwip Dev, for the checks). The password lives in this device's own storage, never in shared settings,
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
  // plain http only to this machine, and only in Unwip Dev (the checks' pretend server); the public app's page rules
  // block it anyway, so it gets the plain "https only" message instead
  const localTest = h => !!window.UNWIP_DEV && (h === '127.0.0.1' || h === 'localhost');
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
  // the App Store app (owner approved, 15 Dec; docs/IOS-PLAN.md A6): its native bridge (window.UnwipNative.fetch, from
  // the iOS app's native.js) sends requests through the app's own connection, so a Nextcloud server doesn't have to
  // allow browser apps. It answers like fetch. Without the bridge (every browser and Home Screen app), plain fetch
  const net = (url, init) => { const N = window.UnwipNative; return N && typeof N.fetch === 'function' ? N.fetch(url, init) : fetch(url, init); };
  const auth = c => 'Basic ' + btoa(unescape(encodeURIComponent(c.user + ':' + c.pass)));
  async function req(c, method, url, { headers = {}, body, ms = 15000 } = {}) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await net(url, { method, headers: { Authorization: auth(c), ...headers }, body, signal: ac.signal, cache: 'no-store', credentials: 'omit', redirect: 'error' });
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
    try { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000); await net(a.url + '/', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }); clearTimeout(t); }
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
    // the same server and folder as before keeps what was synced (signing in again); a different one starts afresh
    await loadSt(); const where = r.conn.root + '|' + r.conn.folder;
    if (st.where !== where) st = fresh(where);
    st.broken = false; await persist();
    changed(); render();
    return { ok: true };
  }
  // disconnecting deletes nothing: the books stay on this device and on the server
  async function disconnect() { save(null); changed(); news = false; newsBooks = new Set(); lastError = ''; render(); await loadSt(); st = fresh(''); await persist(); }
  function changed() {
    try { document.documentElement.classList.toggle('sync-server', connected()); } catch {}
    try { U().emit('syncservice'); } catch {}
  }
  // what Settings and Report a problem may show: never the password
  function info() { const c = load(); return c ? { address: c.address, user: c.user, folder: c.folder, host: (() => { try { return new URL(c.address).host; } catch { return ''; } })() } : null; }

  // ================================================================ the syncing (step 4)
  // The same rules as Dropbox's (dropbox.js), so a book behaves the same whichever you use:
  //   nothing is ever thrown away; a chapter changed on two devices keeps both (this device's as a conflicted copy);
  //   the shared settings are merged; a Build piece changed on both is kept twice; a book deleted on another device goes
  //   to Deleted books here; a sync cut off part-way loses nothing and finishes next time.
  // What's different, because a WebDAV server isn't Dropbox:
  //   - finding changes: Dropbox says what changed since last time; here the folders are walked. On Nextcloud a folder
  //     whose fingerprint (ETag) hasn't moved isn't walked again (Nextcloud changes a folder's ETag whenever anything
  //     inside it changes). Other servers don't promise that, so there everything is walked every time.
  //   - never writing over a newer copy: every upload says "only if the server still has the version I last saw"
  //     (If-Match), or "only if it isn't there yet" (If-None-Match: *). A refusal (412) is a clash, handled as above.
  //   - deleting a file moves it into _Deleted/<date> files/ on the server, never a real delete (some servers have no
  //     bin of their own).
  //   - a server whose Unwip folder is missing or empty while this device has synced books with it stops the sync and
  //     changes nothing here (it would otherwise look as if every book had been deleted elsewhere).
  // Dropbox's own code (dropbox.js) isn't touched: where both hook into the same place (saving, the main screen, opening
  // and deleting books), this hands over to Dropbox's whenever the server isn't the connected service.
  const FS = F.__fs, emit = F.__emit, DEVICE = F.__device || 'phone';
  const LOCAL = 'Unwip/', STATE = 'app/server.json', LAYOUT = 2, LAYOUT_FILE = '.unwip-layout.json';
  const CONFLICT = /\(([^()]*?)(?:['’]s)?\s*conflicted copy[^()]*\)/i;
  // which files travel: the same as Dropbox (dropbox.js `shaped`)
  const shaped = rel => {
    if (CONFLICT.test(rel)) return false;
    const m = /^([^/]+)\/(.+)$/.exec(rel); if (!m) return false;
    if (m[1].toLowerCase() === '_build') return /^items\/[\w-]+\.json$/.test(m[2]);
    if (m[1].toLowerCase() === '_settings') return m[2].toLowerCase() === 'shared.json';
    if (m[1].startsWith('_')) return false;
    if (/(^|\/)(desktop\.ini|thumbs\.db|\.ds_store|icon\r|~\$[^/]*|\.[^/]*)$/i.test(m[2])) return false;
    return /^project\.json$|^docs\/[\w-]+\.html$|^media\/[^/]+$|^snapshots\/[\w-]+\/[^/]+$|^proof\/[\w-]+\.json$/.test(m[2]);
  };
  // the folders that can hold files that travel (so nothing else is walked)
  const descend = rel => {
    const parts = rel.split('/'), top = parts[0].toLowerCase();
    if (parts.length === 1) return !top.startsWith('.') && top !== '_deleted' && (!top.startsWith('_') || top === '_build' || top === '_settings');
    if (top === '_build') return parts.length === 2 && parts[1].toLowerCase() === 'items';
    if (top.startsWith('_')) return false;
    if (parts.length === 2) return ['docs', 'media', 'snapshots', 'proof'].includes(parts[1].toLowerCase());
    return parts.length === 3 && parts[1].toLowerCase() === 'snapshots';
  };
  const tracked = rel => shaped(rel) && !(st && [...(st.localOnly || []), ...(st.removedHere || [])].some(n => n.toLowerCase() === rel.split('/')[0].toLowerCase()));
  const isText = rel => /\.(html|json)$/.test(rel);
  const asBytes = v => v == null ? null : typeof v === 'string' ? new TextEncoder().encode(v) : v instanceof Uint8Array ? v : new Uint8Array(v);
  const sha = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  const ec = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- state (kept on this device only; never the password)
  let st = null;
  async function loadSt() { if (!st) { st = await FS.json(STATE, {}); st.records = st.records || {}; st.localOnly = st.localOnly || []; st.removedHere = st.removedHere || []; } return st; }
  const fresh = where => ({ records: {}, localOnly: [], removedHere: [], where, since: Date.now() });
  // saving goes through Dropbox's hook too (dropbox.js), which does nothing while Dropbox isn't connected
  const prevWrite = FS.write, prevRemove = FS.remove;
  const rawWrite = (p, d) => prevWrite(p, d), rawRemove = p => prevRemove(p);
  const persist = () => rawWrite(STATE, JSON.stringify(st));
  const on = () => connected() && !!st;

  // every save marks the file as changed, and a sync follows a few seconds later (when syncing by itself)
  const dirty = new Set(), dropping = new Set();
  let firstRound = true;
  const marked = p => {
    if (!connected() || !st || !p.startsWith(LOCAL)) return;   // a device not on a server: nothing at all happens here
    const rel = p.slice(LOCAL.length); dirty.add(rel.toLowerCase());
    if (tracked(rel)) {
      const book = rel.split('/')[0], waiting = st.waiting || [];
      if (!st.pending || !waiting.includes(book)) { st.pending = true; st.waiting = [...new Set([...waiting, book])]; persist(); renderSoon(); bookMarks(); }
    }
    soon();
  };
  FS.write = async (p, d) => { const r = await prevWrite(p, d); marked(p); return r; };
  FS.remove = async p => { const r = await prevRemove(p); marked(p); return r; };
  let marksT = null;
  const bookMarks = () => { clearTimeout(marksT); marksT = setTimeout(() => { const lib = document.getElementById('library'); if (lib && !lib.classList.contains('hidden') && U() && !U().S.slug) U().showLibrary(); }, 400); };
  const auto = () => !!(st && st.auto);
  let news = false, newsBooks = new Set();
  let holds = 0, heldBack = false, soonT = null, firstDirtyAt = 0;
  async function hold(fn) {
    holds++;
    try { return await fn(); }
    finally { if (--holds === 0 && heldBack) { heldBack = false; firstDirtyAt = 0; soon(); } }
  }
  function soon() {
    if (!on() || !auto()) return;
    if (holds) { heldBack = true; return; }
    if (!firstDirtyAt) firstDirtyAt = Date.now();
    clearTimeout(soonT);
    const wait = Date.now() - firstDirtyAt > 20000 ? 0 : 4000;
    soonT = setTimeout(() => { firstDirtyAt = 0; sync({ quiet: true }); }, wait);
  }

  // ---------------------------------------------------------------- talking to the server
  const base = () => { const c = load(); return c.root + enc('/' + c.folder); };
  const urlOf = (rel, dir) => base() + (rel ? '/' + enc(rel) : '') + (dir || !rel ? '/' : '');
  const rootPath = () => decodeURIComponent(new URL(base()).pathname).replace(/\/+$/, '');
  const nextcloud = () => /\/remote\.php\//.test((load() || {}).root || '');
  let progress = null, lastError = '', unreachableAt = 0;
  // A phone connection can drop, and a server can be busy (503), locked for a moment (423) or ask to slow down (429):
  // wait and try again a few times rather than giving up on the whole sync. A refused password (401) stops straight away.
  async function call(method, rel, { headers = {}, body, dir = false, ms = 30000, url } = {}, attempt = 0) {
    const c = load(); if (!c) throw new Error('Not connected to your server');
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      let r;
      try { r = await net(url || urlOf(rel, dir), { method, headers: { Authorization: auth(c), ...headers }, body, signal: ac.signal, cache: 'no-store', credentials: 'omit', redirect: 'error' }); }
      catch (e) {
        if (attempt < 3) { clearTimeout(t); await sleep(800 * 2 ** attempt); return call(method, rel, { headers, body, dir, ms, url }, attempt + 1); }
        throw new Error(e && e.name === 'AbortError' ? 'Your server took too long to answer' : 'No connection to your server');
      }
      if (r.status === 401) { if (st) { st.broken = true; await persist(); } throw new Error('Your server didn’t accept the password. Sign in again in Settings › Where your books live.'); }
      if ([423, 429, 502, 503, 504].includes(r.status) && attempt < 4) {
        const after = +(r.headers.get('Retry-After') || 0);
        if (progress) { progress.waiting = true; renderSoon(); }
        clearTimeout(t); await sleep(Math.min(15000, after ? after * 1000 : 1000 * 2 ** attempt));
        if (progress) progress.waiting = false;
        return call(method, rel, { headers, body, dir, ms, url }, attempt + 1);
      }
      if (r.status === 507) throw new Error('Your server is full: there’s no room left in your account. Nothing was lost; make some room, then sync again.');
      if (r.status === 423) throw new Error('A file on your server is locked by another app. Nothing was lost; Unwip will try again.');
      const out = { status: r.status, ok: r.ok, etag: r.headers.get('ETag') || '' };
      if (method === 'GET' && r.ok) out.bytes = new Uint8Array(await r.arrayBuffer());
      else if (method === 'PROPFIND') out.text = await r.text();
      if (st && st.broken) { st.broken = false; await persist(); }
      return out;
    } finally { clearTimeout(t); }
  }
  // one folder level: the folder itself (self) then what's in it; null when it isn't there
  const PROPS = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/><d:getlastmodified/></d:prop></d:propfind>';
  async function list(rel, quick) {
    const r = await call('PROPFIND', rel, { headers: { Depth: '1', 'Content-Type': 'application/xml' }, body: PROPS, dir: true, ms: quick ? 8000 : 30000 });
    if (r.status === 404) return null;
    if (r.status !== 207) throw new Error(`Your server couldn’t list a folder (${r.status})`);
    const doc = new DOMParser().parseFromString(r.text, 'application/xml'), rp = rootPath(), out = [], want = rel.replace(/\/+$/, '');
    for (const res of doc.getElementsByTagNameNS('DAV:', 'response')) {
      const h = res.getElementsByTagNameNS('DAV:', 'href')[0]; if (!h) continue;
      let p; try { p = decodeURIComponent(new URL(h.textContent.trim(), base()).pathname).replace(/\/+$/, ''); } catch { continue; }
      if (p !== rp && !p.startsWith(rp + '/')) continue;
      const relp = p.slice(rp.length).replace(/^\//, '');
      const ok = [...res.getElementsByTagNameNS('DAV:', 'propstat')].filter(ps => { const s = ps.getElementsByTagNameNS('DAV:', 'status')[0]; return !s || /\s2\d\d\b/.test(s.textContent); });
      const get = n => { for (const ps of ok) { const e = ps.getElementsByTagNameNS('DAV:', n)[0]; if (e) return e; } return null; };
      const rt = get('resourcetype');
      out.push({ rel: relp, name: relp.split('/').pop(), dir: !!(rt && rt.getElementsByTagNameNS('DAV:', 'collection').length), etag: ((get('getetag') || {}).textContent || '').trim(), mod: Date.parse((get('getlastmodified') || {}).textContent || '') || 0, self: relp === want });
    }
    return out;
  }
  // the folders known to be on the server (lowercase), so each is only made once
  let known = new Set();
  async function ensureDir(rel) {
    if (!rel) return;
    let path = '';
    for (const part of rel.split('/')) {
      path = path ? path + '/' + part : part;
      if (known.has(path.toLowerCase())) continue;
      const r = await call('MKCOL', path, { dir: true });
      if (r.status === 201 || r.status === 405) known.add(path.toLowerCase());
      else throw new Error(`Your server couldn’t make a folder (${r.status})`);
    }
  }
  async function getFile(rel) {
    const r = await call('GET', rel, { ms: 120000 });
    if (!r.ok) throw new Error(`Your server couldn’t send a file (${r.status})`);
    return { bytes: r.bytes, etag: r.etag };
  }
  // rev: an ETag (write only if the server still has that version), undefined (only if it isn't there yet),
  // null (whatever is there: presence notes and the like)
  async function putFile(rel, bytes, rev, again) {
    await ensureDir(rel.split('/').slice(0, -1).join('/'));
    const h = { 'Content-Type': 'application/octet-stream' };
    const weak = rev && /^W\//.test(rev);
    if (rev && !weak) h['If-Match'] = rev; else if (rev === undefined) h['If-None-Match'] = '*';
    if (weak) { const now = (await list(rel.split('/').slice(0, -1).join('/')) || []).find(x => x.rel.toLowerCase() === rel.toLowerCase()); if (!now || now.etag !== rev) return { conflict: true }; }
    const r = await call('PUT', rel, { headers: h, body: bytes, ms: 30000 + bytes.length / 20 });
    if (r.status === 412) return { conflict: true };
    if (r.status === 409 && !again) { known = new Set(); return putFile(rel, bytes, rev, true); }   // a folder went missing: make it again
    if ([400, 403, 405, 409, 413, 415].includes(r.status)) return { refused: String(r.status) };
    if (!r.ok) throw new Error(`Your server didn’t take a file (${r.status})`);
    return { rev: r.etag || '' };   // a server that doesn't say: the next sync fetches it once to check
  }
  // deleting a file: it goes to _Deleted/<date> files/… on the server, never a real delete
  let binStamp = 0;
  async function binFile(rel) {
    if (!binStamp) binStamp = Date.now();
    const to = `_Deleted/${binStamp} files/${rel}`;
    await ensureDir(to.split('/').slice(0, -1).join('/'));
    const r = await call('MOVE', rel, { headers: { Destination: urlOf(to), Overwrite: 'F' } });
    if (r.status === 404) return true;
    if (!r.ok) { console.warn('Your server: couldn’t move a deleted file', r.status); return false; }
    return true;
  }
  async function moveBook(slug) {
    await ensureDir('_Deleted');
    const r = await call('MOVE', slug, { dir: true, headers: { Destination: urlOf(`_Deleted/${Date.now()} ${slug}`, true), Overwrite: 'F' } });
    return r.ok || r.status === 404 ? true : r.status;
  }

  // ---------------------------------------------------------------- what's on the server
  async function pool(fns, n) { let i = 0; const w = async () => { while (i < fns.length) await fns[i++](); }; await Promise.all(Array.from({ length: Math.min(n, fns.length) }, w)); }
  async function remoteFiles(quick) {
    const oldFiles = st.remote || {}, oldDirs = st.dirs || {};
    const skipOk = nextcloud() && st.dirs && Date.now() - (st.fullAt || 0) < 3600000;
    const files = {}, dirs = {};
    let found = 0;
    const visit = async rel => {
      const rows = await list(rel, quick); if (!rows) return false;
      const self = rows.find(x => x.self), sub = [];
      for (const x of rows) {
        if (x.self) continue;
        if (x.dir) {
          if (!descend(x.rel)) continue;
          const lk = x.rel.toLowerCase(), o = oldDirs[lk];
          if (skipOk && x.etag && o && o.etag === x.etag) {   // not changed since it was last walked
            for (const [k, v] of Object.entries(oldFiles)) if (k.startsWith(lk + '/')) files[k] = v;
            for (const [k, v] of Object.entries(oldDirs)) if (k === lk || k.startsWith(lk + '/')) dirs[k] = v;
            continue;
          }
          sub.push(x.rel);
        } else if (shaped(x.rel)) {
          const k = x.rel.toLowerCase();
          if (files[k]) { console.warn('Your server has two files whose names differ only in upper and lower case; the second is left alone'); continue; }
          files[k] = { rel: x.rel, rev: x.etag, mod: x.mod }; found++;
        }
      }
      if (progress) { progress.found = (progress.found || 0) + found; found = 0; renderSoon(); }
      await pool(sub.map(s => () => visit(s)), 4);
      if (rel) dirs[rel.toLowerCase()] = { etag: self ? self.etag : '' };
      return true;
    };
    const there = await visit('');
    if (!there) return null;
    st.remote = files; st.dirs = dirs; if (!skipOk) st.fullAt = Date.now();
    known = new Set(Object.keys(dirs));
    return files;
  }
  const bookless = cache => { const books = new Set(Object.keys(cache).filter(k => /^[^/]+\/project\.json$/.test(k)).map(k => k.split('/')[0])); return k => !k.startsWith('_build/') && !k.startsWith('_settings/') && !books.has(k.split('/')[0]); };
  function changedBooks(cache) {
    const orphan = bookless(cache), out = new Set();
    for (const [k, R] of Object.entries(cache)) {
      if (!tracked(R.rel) || orphan(k)) continue;
      const rec = st.records[k];
      if (!rec || rec.rev !== R.rev) out.add(k.split('/')[0]);
    }
    for (const k of Object.keys(st.records)) if (!cache[k] && tracked(k)) out.add(k.split('/')[0]);
    return out;
  }

  // ---------------------------------------------------------------- the sync itself
  let running = null, renderT = 0;
  const renderSoon = () => { if (!renderT) renderT = setTimeout(() => { renderT = 0; render(); }, 250); };
  function progressText(short) {
    const p = progress; if (!p) return 'Syncing…';
    if (p.phase === 'list') return short ? `Checking… ${(p.found || 0).toLocaleString()}` : `Checking your server… ${(p.found || 0).toLocaleString()} files`;
    const left = Math.max(0, p.todo - p.done);
    if (p.waiting) return short ? 'Server busy, waiting…' : 'Your server is busy for a moment, carrying on shortly…';
    if (short) {
      if (!p.todo || !left) return 'Syncing…';
      const verb = p.up && !p.down ? 'Sending' : p.down && !p.up ? 'Fetching' : 'Syncing';
      return `${verb} ${Math.min(p.done + 1, p.todo).toLocaleString()} of ${p.todo.toLocaleString()}…`;
    }
    const xfer = (p.down || p.up) ? ` (↓${p.down || 0} ↑${p.up || 0})` : '';
    return left ? `Syncing… ${left.toLocaleString()} file${left === 1 ? '' : 's'} left${xfer}` : 'Syncing… finishing';
  }
  function sync(opts = {}) {
    if (!connected() || !st) return Promise.resolve(false);
    if (running) { running.again = true; return running.p; }
    running = { again: false };
    running.p = (async () => {
      try { if (U() && U().flushAll) await U().flushAll(); } catch {}
      try { let rounds = 0; do { running.again = false; await syncOnce(opts); } while (running.again && ++rounds < 3); lastError = ''; return true; }
      catch (e) { lastError = e.message || String(e); console.warn('Server sync:', e); return false; }
      finally { running = null; progress = null; binStamp = 0; render(); }
    })();
    render();
    return running.p;
  }
  async function layoutGuard() {
    const r = await call('GET', LAYOUT_FILE);
    if (r.ok) {
      let j = {}; try { j = JSON.parse(new TextDecoder().decode(r.bytes)); } catch {}
      if ((j.layout || 0) > LAYOUT) { st.needsUpdate = true; throw new Error('Your books on the server were set up by a newer version of Unwip. Update this one (close and reopen it) to keep syncing.'); }
      st.needsUpdate = false; return true;
    }
    if (r.status !== 404) throw new Error('Your server couldn’t be checked (' + r.status + ')');
    return false;
  }
  async function syncOnce(opts) {
    await loadSt();
    const marked_ = await layoutGuard();
    progress = { phase: 'list', found: 0 }; renderSoon();
    const changedNow = new Set(dirty); dirty.clear();
    try {
      await syncFiles(opts, changedNow); firstRound = false;
      if (!marked_) await putFile(LAYOUT_FILE, new TextEncoder().encode(JSON.stringify({ layout: LAYOUT, note: 'Written by Unwip. Tells older versions of Unwip to update before syncing.', by: window.UNWIP_VERSION || '' }, null, 1)), null);
    } catch (e) { for (const k of changedNow) dirty.add(k); st.pending = true; try { await persist(); } catch {} throw e; }
  }
  async function syncFiles(opts, changedNow) {
    const all = await remoteFiles();
    // the safety stop: a missing or emptied Unwip folder on the server, while this device has synced books with it
    const syncedBooks = Object.keys(st.records).filter(k => /^[^/]+\/project\.json$/.test(k));
    if (!all) {
      if (syncedBooks.length) throw new Error('Your server’s Unwip folder isn’t there any more. To be safe, nothing was changed on this device. Check the folder in Settings › Where your books live.');
      const mk = await call('MKCOL', '', { dir: true });   // not there yet (made when connecting, unless it was removed since)
      if (mk.status !== 201 && mk.status !== 405) throw new Error(`Your server couldn’t make the Unwip folder (${mk.status})`);
    }
    const remoteAll = all || {};
    if (syncedBooks.length && !Object.keys(remoteAll).some(k => /^[^/]+\/project\.json$/.test(k))) throw new Error('Your server’s Unwip folder is empty. To be safe, nothing was changed on this device. If you emptied it on purpose, disconnect and connect again.');
    const remote = {}, orphan = bookless(remoteAll);
    for (const [k, v] of Object.entries(remoteAll)) if (tracked(v.rel) && !orphan(k)) remote[k] = { ...v };
    // a whole book deleted on this device stays on the server (and on other devices); it just stops syncing here
    const hereList = (await FS.list('Unwip')).dirs;
    const hereDirs = new Set(hereList.map(x => x.toLowerCase()));
    const hereNow = new Set();
    for (const d of hereList) if (await FS.exists(LOCAL + d + '/project.json').catch(() => false)) hereNow.add(d.toLowerCase());
    if ((st.removedHere || []).some(n => hereNow.has(n.toLowerCase()))) { st.removedHere = st.removedHere.filter(n => !hereNow.has(n.toLowerCase())); await persist(); }
    for (const k of Object.keys(st.records)) {
      const m = /^([^/]+)\/project\.json$/.exec(k);
      if (m && !hereDirs.has(m[1])) {
        const name = (remote[k] && remote[k].rel.split('/')[0]) || m[1];
        st.removedHere = [...new Set([...(st.removedHere || []), name])];
        for (const r of Object.keys(st.records)) if (r.startsWith(m[1] + '/')) delete st.records[r];
        for (const r of Object.keys(remote)) if (r.startsWith(m[1] + '/')) delete remote[r];
      }
    }
    const local = {};
    for (const p of await FS.keys(LOCAL)) { const rel = p.slice(LOCAL.length); if (tracked(rel)) local[rel.toLowerCase()] = { rel }; }
    if (firstRound) { const wait = new Set((st.waiting || []).map(x => String(x).toLowerCase())); if (wait.size) for (const k of Object.keys(local)) if (wait.has(k.split('/')[0])) changedNow.add(k); }
    await binDeletedElsewhere(remote, local);
    const keys = [...new Set([...Object.keys(remote), ...Object.keys(local), ...Object.keys(st.records)])]
      .sort((a, b) => (/^[^/]+\/project\.json$/.test(b) ? 1 : 0) - (/^[^/]+\/project\.json$/.test(a) ? 1 : 0) || (/\/docs\//.test(b) ? 1 : 0) - (/\/docs\//.test(a) ? 1 : 0));
    const idle = k => { const rec = st.records[k]; return !!(local[k] && remote[k] && rec && rec.hash && !changedNow.has(k) && rec.rev && rec.rev === remote[k].rev); };
    const todo = keys.filter(k => !idle(k) && !dropping.has(k.split('/')[0])).length; let done = 0;
    progress = { phase: 'files', done, todo, down: 0, up: 0 }; renderSoon();
    const touched = new Set();
    const one = async k => {
      if (dropping.has(k.split('/')[0])) return;
      const R = remote[k], L = local[k], rec = st.records[k];
      if (idle(k)) return;
      progress.done = Math.min(todo, ++done); renderSoon();
      if (done % 40 === 0) { await persist(); if (touched.size) { tell(touched); touched.clear(); } }
      let lb = null, lh = null;
      if (L) { lb = asBytes(await FS.read(LOCAL + L.rel)); lh = await sha(lb); }
      if (R && L) {
        if (rec && rec.rev && rec.rev === R.rev) { if (lh !== rec.hash) await push(k, L.rel, lb, lh, R.rev); return; }   // only this device changed it
        const got = await getFile(R.rel); progress.down++;
        const rh = await sha(got.bytes);
        if (rh === lh) { st.records[k] = { rev: R.rev, hash: lh, ...shapeOf(k, lb) }; return; }   // the same on both
        const localChanged = !rec || rec.hash !== lh;
        await pull(k, R, got.bytes, touched, localChanged ? lb : null);
      } else if (R && !L) {
        if (rec && rec.rev && rec.rev === R.rev) { if (await binFile(R.rel)) delete st.records[k]; }   // deleted here: into the server's _Deleted
        else { const got = await getFile(R.rel); progress.down++; await pull(k, R, got.bytes, touched, null); }
      } else if (L && !R) {
        if (!rec && st.refused && st.refused[k] === lh) return;
        if (rec && rec.hash === lh) { await rawRemove(LOCAL + L.rel); delete st.records[k]; touched.add(L.rel); }   // deleted on another device
        else await push(k, L.rel, lb, lh, undefined);
      } else delete st.records[k];
    };
    const first = keys.filter(k => /^[^/]+\/project\.json$/.test(k)), rest = keys.filter(k => !/^[^/]+\/project\.json$/.test(k));
    // anything already brought in is told to the open book straight away, and also when the sync stops part-way (a
    // lost connection): otherwise its next save puts the older binder or chapter back (stress test, 14 Dec)
    try {
      for (const k of first) await one(k);
      if (touched.size) { tell(touched); touched.clear(); }
      let next = 0;
      const worker = async () => { while (next < rest.length) await one(rest[next++]); };
      await Promise.all([worker(), worker(), worker(), worker()]);
    } catch (e) { if (touched.size) { tell(touched); touched.clear(); } await persist().catch(() => {}); throw e; }
    st.last = Date.now(); progress = null; news = false; newsBooks = new Set();
    if (!dirty.size) { st.pending = false; st.waiting = []; } else st.waiting = [...new Set([...dirty].map(r => r.split('/')[0]))];
    bookMarks();
    await persist();
    if (touched.size) tell(touched);
  }
  async function push(k, rel, bytes, hash, rev) {
    if (progress) progress.up++;
    const res = await putFile(rel, bytes, rev);
    if (res.refused) { st.refused = { ...(st.refused || {}), [k]: hash }; console.warn('Your server would not take a file', res.refused); return; }
    if (res.conflict) { st.records[k] = { rev: 'conflict', hash: '' }; running && (running.again = true); dirty.add(k); return; }
    st.records[k] = { rev: res.rev, hash, ...shapeOf(k, bytes) };
    if (st.remote) st.remote[k] = { rel, rev: res.rev, mod: Date.now() };
  }
  const binderShape = json => { try { const p = JSON.parse(json); const walk = l => (l || []).map(n => [n.id, n.type, n.title || '', n.synopsis || '', n.status || '', n.label ? n.label.n : '', n.icon || '', n.noBook ? 1 : 0, n.type === 'folder' ? walk(n.children) : 0]); return JSON.stringify([p.title, walk(p.binder)]); } catch { return null; } };
  const sheetsOf = p => { const out = []; const walk = l => (l || []).forEach(n => { if (n.csheet) out.push([n.id, n.csheet]); if (n.children) walk(n.children); }); walk(p.binder); return out.length ? out : null; };
  const extrasOf = json => { try { const p = JSON.parse(json); const t = p.timeline || {}; return JSON.stringify([t.events || null, t.calendar || null, (p.continuity && p.continuity.facts) || null, p.links || null, sheetsOf(p), p.bible || null]); } catch { return null; } };
  const shapeOf = (k, bytes) => { if (!/^[^/]+\/project\.json$/.test(k)) return {}; const t = new TextDecoder().decode(bytes); return { shape: binderShape(t), extra: extrasOf(t) }; };
  async function pull(k, R, b, touched, mine) {
    const localRel = R.rel;
    // the shared settings changed here and there: merged (the newest change of each wins) and sent back
    if (/^_settings\/shared\.json$/i.test(localRel) && (mine || dirty.has(k))) {
      const now = await FS.read(LOCAL + localRel), here = now != null ? (typeof now === 'string' ? now : new TextDecoder().decode(now)) : (mine ? new TextDecoder().decode(mine) : '{}');
      const P = t => { try { const j = JSON.parse(t); return j && j.keys ? j : { keys: {} }; } catch { return { keys: {} }; } };
      const out = { v: 1, keys: { ...P(new TextDecoder().decode(b)).keys } };
      for (const [key, e] of Object.entries(P(here).keys)) if (!out.keys[key] || (e.at || 0) > (out.keys[key].at || 0)) out.keys[key] = e;
      await prevWrite(LOCAL + localRel, JSON.stringify(out));
      st.records[k] = { rev: R.rev, hash: await sha(b) }; dirty.add(k); running && (running.again = true);
      touched.add(localRel); return;
    }
    // a book file changed here and on another device: merged where that's safe (stress test, 14 Dec), so a chapter added
    // here while another device was only typing doesn't drop out of the binder until someone uses Compare
    if (mine && /^[^/]+\/project\.json$/.test(localRel)) {
      const now = await FS.read(LOCAL + localRel), here = now != null ? asBytes(now) : mine;
      const mg = mergeBook(st.records[k], here, b);
      if (mg) {
        if (mg.clash) await keepMine(localRel, here, b);   // something else changed both sides: Compare as before
        await rawWrite(LOCAL + localRel, mg.text);
        st.records[k] = { rev: R.rev, hash: await sha(b), ...shapeOf(k, b) }; dirty.add(k); running && (running.again = true);
        touched.add(localRel); return;
      }
    }
    if (mine) await keepMine(localRel, mine, b);
    { const dm = /^([^/]+)\/docs\/([\w-]+)\.html$/.exec(localRel);
      if (dm && F.__keepLonger) { try { const here = await FS.read(LOCAL + localRel); const h = here == null ? null : typeof here === 'string' ? here : new TextDecoder().decode(here); if (h != null && F.__shrinks(h, new TextDecoder().decode(b))) await F.__keepLonger(dm[1], dm[2], h, 'Kept before a shorter copy came in from your server'); } catch {} } }
    if (dirty.has(k)) { const now = await FS.read(LOCAL + localRel); if (now != null && (!mine || await sha(asBytes(now)) !== await sha(mine))) await keepMine(localRel, asBytes(now), b); }
    await rawWrite(LOCAL + localRel, isText(localRel) ? new TextDecoder().decode(b) : b);
    st.records[k] = { rev: R.rev, hash: await sha(b), ...shapeOf(k, b) };
    touched.add(localRel);
  }
  // Merging a book file (project.json) changed on both sides. Uses what it looked like at the last sync (the record's
  // binder shape and extras) to tell who changed what:
  //   the other side changed only bookkeeping (word counts, where it was reading): this device's file, as is
  //   otherwise the other side's, plus every binder entry this device added since the last sync (with its contents),
  //   put back under the same folder after the same entry, or at the end of the manuscript if that folder is gone
  //   daily word counts: the larger of the two for each day; sprints: both lists
  // clash: this device also changed something other than adding (a rename, a move, notes, the timeline…), so the
  // Compare window is still offered. Returns null when it can't tell (no record yet, unreadable file): the old way.
  function mergeBook(rec, hereBytes, theirBytes) {
    try {
      if (!rec || !rec.shape) return null;
      const ht = new TextDecoder().decode(hereBytes), tt = new TextDecoder().decode(theirBytes);
      const here = JSON.parse(ht), theirs = JSON.parse(tt);
      if (!Array.isArray(here.binder) || !Array.isArray(theirs.binder)) return null;
      const ids = l => { const out = new Set(); const w = ns => (ns || []).forEach(n => { out.add(n.id); w(n.children); }); w(l); return out; };
      const was = new Set(); const wk = l => (l || []).forEach(n => { was.add(n[0]); if (Array.isArray(n[8])) wk(n[8]); }); wk(JSON.parse(rec.shape)[1]);   // the entries at the last sync
      const theirsQuiet = binderShape(tt) === rec.shape && extrasOf(tt) === rec.extra;
      let out, added = 0;
      if (theirsQuiet) out = here;
      else {
        out = JSON.parse(tt); const have = ids(out.binder);
        const find = (ns, id) => { for (const n of ns || []) { if (n.id === id) return n; const f = find(n.children, id); if (f) return f; } return null; };
        const strip = n => { n.children = (n.children || []).filter(c => !have.has(c.id)).map(strip); return n; };   // its contents that the other side already has stay where they are
        const graft = (list, parentId) => list.forEach((n, i) => {
          if (n.id && !have.has(n.id) && !was.has(n.id)) {
            const copy = strip(JSON.parse(JSON.stringify(n))); if (!n.children) delete copy.children;
            const par = parentId ? find(out.binder, parentId) : null;
            let into, at;
            if (!parentId || par) {   // its folder (or the top level) is still there: after the same entry, or first if it was first
              into = par ? (par.children = par.children || []) : out.binder;
              const prev = i > 0 ? into.findIndex(x => x.id === list[i - 1].id) : -1;
              at = i === 0 ? 0 : prev >= 0 ? prev + 1 : into.length;
            } else {   // its folder went on the other device: the end of the manuscript, so it's never out of sight
              const ms = out.binder.find(r => r.kind === 'manuscript') || out.binder[0];
              into = ms ? (ms.children = ms.children || []) : out.binder; at = into.length;
            }
            into.splice(at, 0, copy);
            ids([copy]).forEach(x => have.add(x)); added++;
          } else if (n.children) graft(n.children, n.id);
        });
        graft(here.binder, null);
      }
      // writing stats from both devices
      const hs = here.stats || {}, ts = theirs.stats || {};
      if (hs.days || ts.days) { out.stats = out.stats || {}; const days = { ...(ts.days || {}) }; for (const [d, v] of Object.entries(hs.days || {})) days[d] = Math.max(days[d] || 0, v || 0); out.stats.days = days; }
      if (hs.sprints || ts.sprints) { const seen = new Set(), all = []; for (const s of [...(ts.sprints || []), ...(hs.sprints || [])]) { const j = JSON.stringify(s); if (!seen.has(j)) { seen.add(j); all.push(s); } } out.stats = out.stats || {}; out.stats.sprints = all; }
      // did this device change more than adding entries?
      let clash = false;
      if (!theirsQuiet) {
        const mineOnly = JSON.parse(ht); const drop = ns => (ns || []).filter(n => was.has(n.id)).map(n => { if (n.children) n.children = drop(n.children); return n; });
        mineOnly.binder = drop(mineOnly.binder);
        clash = binderShape(JSON.stringify(mineOnly)) !== rec.shape || extrasOf(ht) !== rec.extra;
      }
      return { text: JSON.stringify(out), clash, added };
    } catch { return null; }
  }
  async function keepMine(rel, bytes, theirs) {
    const bm = /^_build\/items\/([\w-]+)\.json$/i.exec(rel);
    if (bm) {
      try {
        const mine = JSON.parse(new TextDecoder().decode(bytes)), other = theirs ? JSON.parse(new TextDecoder().decode(theirs)) : null;
        if (other && JSON.stringify({ ...mine, updated: 0, thumb: '' }) === JSON.stringify({ ...other, updated: 0, thumb: '' })) return;
        const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        mine.id = id; mine.title = `${mine.title || 'Untitled'} (${DEVICE}’s version)`;
        await prevWrite(`${LOCAL}_Build/items/${id}.json`, JSON.stringify(mine)); dirty.add(`_build/items/${id}.json`);
        try { U().toast(`“${ec(mine.title)}”: it was changed on two devices, so both versions are kept in Build.`, 'warn', 9000); } catch {}
      } catch {}
      return;
    }
    if (/^[^/]+\/project\.json$/.test(rel) && theirs) {
      const a = binderShape(new TextDecoder().decode(bytes)), b = binderShape(new TextDecoder().decode(theirs)), rec = st.records[rel.toLowerCase()];
      const xa = extrasOf(new TextDecoder().decode(bytes)), xb = extrasOf(new TextDecoder().decode(theirs));
      const extrasClash = xa !== xb && !(rec && rec.extra && xa === rec.extra);
      if (!extrasClash && a && (a === b || (rec && rec.shape && a === rec.shape))) return;
    }
    const ts = Date.now(), day = new Date(ts).toLocaleDateString('en-CA');
    const m = /^(.*\/)?([^/]+?)(\.[^./]+)$/.exec(rel);
    let name = `${m[1] || ''}${m[2]} (${DEVICE.replace(/[()]/g, '')}'s conflicted copy ${day})${m[3]}`;
    if (await FS.exists(LOCAL + name)) name = name.replace(/\)(\.[^./]+)$/, ` ${ts})$1`);
    await rawWrite(LOCAL + name, isText(rel) ? new TextDecoder().decode(bytes) : bytes);
    const d = /^([^/]+)\/(docs\/[\w-]+\.html|project\.json)$/.exec(rel);
    if (d) conflicts.push({ slug: d[1] });
  }
  const conflicts = [];
  function tell(touched) {
    for (const rel of touched) {
      const b = /^_build\/items\/([\w-]+)\.json$/i.exec(rel); if (b) { emit('build', { id: b[1] }); continue; }
      if (/^_settings\/shared\.json$/i.test(rel)) { emit('prefs', {}); continue; }
      const m = /^([^/]+)\/(project\.json|docs\/([\w-]+)\.html)$/.exec(rel); if (!m) continue;
      emit('external', { slug: m[1], file: m[2], id: m[3] || null });
    }
    try { if (U() && !U().S.slug && !document.getElementById('library').classList.contains('hidden')) U().showLibrary(); } catch {}
    if (conflicts.length) { const slugs = [...new Set(conflicts.map(c => c.slug))]; conflicts.length = 0; for (const slug of slugs) emit('external', { slug, file: 'conflict', id: null }); }
  }
  // what changed on the server since the last sync (brings nothing in); true when the answer is fresh
  let lookP = null;
  function look() {
    if (lookP) return lookP;
    lookP = (async () => {
      if (!on() || running || !st.remote) return false;
      try {
        const cache = await Promise.race([remoteFiles(true), sleep(12000).then(() => { throw new Error('slow'); })]);
        unreachableAt = 0;
        if (!cache) return false;
        const before = [...newsBooks].join('|');
        newsBooks = changedBooks(cache); news = newsBooks.size > 0;
        if ([...newsBooks].join('|') !== before) bookMarks();
        await persist(); lastError = ''; render(); return true;
      } catch (e) { unreachableAt = Date.now(); return false; }
    })().finally(() => { lookP = null; });
    return lookP;
  }
  async function check() {
    if (!on() || running || !st.remote || auto()) return news;
    await look();
    return news;
  }
  // a whole book deleted on another device: this device's copy goes to Deleted books before it goes from here
  async function binDeletedElsewhere(remote, local) {
    const gone = [];
    for (const k of Object.keys(st.records)) {
      const m = /^([^/]+)\/project\.json$/.exec(k); if (!m || remote[k] || !local[k]) continue;
      const slug = local[k].rel.split('/')[0];
      let wasOpen = false; try { if (U() && U().S.slug && U().S.slug.toLowerCase() === slug.toLowerCase()) { wasOpen = true; await U().leaveProject(); } } catch {}
      const title = ((await FS.json(`${LOCAL}${slug}/project.json`, {})) || {}).title || slug;
      const to = `${LOCAL}_Deleted/${Date.now()} ${slug}`;
      await FS.copyTree(`${LOCAL}${slug}`, to); await rawWrite(`${to}/.deleted.json`, JSON.stringify({ title, at: Date.now(), by: 'another device' }));
      await FS.removeTree(`${LOCAL}${slug}`);
      for (const r of Object.keys(st.records)) if (r.startsWith(m[1] + '/')) delete st.records[r];
      for (const r of Object.keys(local)) if (r.startsWith(m[1] + '/')) delete local[r];
      gone.push(title);
      if (wasOpen) try { U().showLibrary(); } catch {}
    }
    if (gone.length) {
      await persist();
      try { if (!U().S.slug) U().showLibrary(); U().toast(`${gone.map(t => `“${ec(t)}”`).join(', ')} ${gone.length === 1 ? 'was' : 'were'} deleted on another device. ${gone.length === 1 ? 'It’s' : 'They’re'} in Deleted books here too, to bring back if you need.`, 'warn', 12000); } catch {}
    }
    return gone;
  }

  // ---------------------------------------------------------------- two devices on one book (the same notes as Dropbox's)
  const mineNote = `.open-on-${DEVICE.replace(/[^\w-]/g, '')}.json`;
  const pPresence = F.presence, pOthers = F.othersOpen, pReq = F.requestTakeover, pCheck = F.checkTakeover;
  let presT = 0, presQ = Promise.resolve(), folderCache = { slug: null, at: 0, rows: [] };
  const want = {};
  async function folderRows(slug) {
    if (folderCache.slug === slug && Date.now() - folderCache.at < 25000) return folderCache.rows;
    const rows = (await list(slug, true).catch(() => null)) || [];
    folderCache = { slug, at: Date.now(), rows }; return rows;
  }
  const delFile = rel => call('DELETE', rel).catch(() => {});
  F.presence = (slug, onNow) => {
    if (!on()) return pPresence(slug, onNow);
    want[slug] = !!onNow;
    presQ = presQ.then(async () => {
      try {
        if (onNow) { if (!want[slug] || Date.now() - presT < 60000) return; presT = Date.now(); await putFile(`${slug}/${mineNote}`, asBytes(JSON.stringify({ device: DEVICE, at: Date.now() })), null); }
        else { presT = 0; await delFile(`${slug}/${mineNote}`); }
      } catch {}
    });
    return presQ.then(() => true);
  };
  F.othersOpen = async slug => {
    if (!on()) return pOthers(slug);
    if (navigator.onLine === false || Date.now() - unreachableAt < 60000) return [];
    folderCache.at = 0;
    const rows = await Promise.race([folderRows(slug), sleep(8000).then(() => [])]).catch(() => []);
    return rows.filter(x => !x.dir && /^\.open-on-.+\.json$/.test(x.name) && x.name !== mineNote && Date.now() - x.mod < 120000)
      .map(x => ({ device: x.name.replace(/^\.open-on-|\.json$/g, ''), at: x.mod }));
  };
  F.requestTakeover = async (slug, onNow) => {
    if (!on()) return pReq(slug, onNow);
    try { if (onNow) await putFile(`${slug}/.takeover.json`, asBytes(JSON.stringify({ by: DEVICE, at: Date.now() })), null); else await delFile(`${slug}/.takeover.json`); } catch {}
    return true;
  };
  F.checkTakeover = async slug => {
    if (!on()) return pCheck(slug);
    const x = (await folderRows(slug)).find(r => r.name === '.takeover.json');
    if (!x || Date.now() - x.mod > 180000) return null;
    try { const t = JSON.parse(new TextDecoder().decode((await getFile(`${slug}/.takeover.json`)).bytes)); return t.by !== DEVICE ? t : null; } catch { return null; }
  };

  // ---------------------------------------------------------------- where books go, and deleting them
  const pCreate = F.createProject, pDelete = F.deleteProject, pRestore = F.restoreDeleted, pList = F.listProjects, pPlaces = F.projectPlaces, pMove = F.moveProject, pChoices = F.deleteChoices;
  const onServer = slug => on() && !st.localOnly.some(x => x.toLowerCase() === String(slug).toLowerCase());
  F.listProjects = async () => {
    const all = await pList(); if (!on()) return all;
    const waiting = new Set((st.waiting || []).map(x => x.toLowerCase()));
    return all.map(p => onServer(p.slug)
      ? { ...p, place: 'Your server', placeRank: 0, placePath: 'server', unsynced: waiting.has(String(p.slug).toLowerCase()) ? DEVICE : '', elsewhere: !auto() && (newsBooks.has('*') || newsBooks.has(String(p.slug).toLowerCase())) }
      : { ...p, place: `This ${DEVICE}`, placeRank: 3, placePath: 'local' });
  };
  F.projectPlaces = async () => on() ? [{ path: 'server', label: 'Your server', note: 'also on your other devices', main: true }, { path: 'local', label: `This ${DEVICE} only`, note: 'not synced' }] : (pPlaces ? pPlaces() : []);
  F.createProject = async (title, template, place) => {
    const slug = await pCreate(title, template, place);
    if (on()) {
      st.removedHere = st.removedHere.filter(x => x.toLowerCase() !== String(slug).toLowerCase());
      if (place === 'local') st.localOnly = [...new Set([...st.localOnly, slug])];
      await persist();
    }
    return slug;
  };
  F.moveProject = async (slug, place) => {
    if (!on()) return pMove ? pMove(slug, place) : slug;
    const low = String(slug).toLowerCase();
    if (place === 'server') { st.localOnly = st.localOnly.filter(x => x.toLowerCase() !== low); st.removedHere = st.removedHere.filter(x => x.toLowerCase() !== low); await persist(); await sync(); return slug; }
    await sync().catch(() => {});
    st.localOnly = [...new Set([...st.localOnly, slug])];
    for (const k of Object.keys(st.records)) if (k.startsWith(low + '/')) delete st.records[k];
    await persist();
    const r = await moveBook(slug);
    if (r !== true) throw new Error('It’s kept on this device only now, but your server couldn’t be told (' + r + ').');
    return slug;
  };
  F.deleteChoices = async slug => onServer(slug) ? { note: `It’s also on your server. Delete it on this ${DEVICE} only (it stays on your other devices), or everywhere (they keep it in their Deleted books).`, buttons: [`This ${DEVICE} only`, 'Everywhere'] } : (pChoices ? pChoices(slug) : null);
  F.deleteProject = async (slug, opts = {}) => {
    if (!on()) return pDelete(slug, opts);
    const synced = onServer(slug), low = String(slug).toLowerCase();
    if (synced && opts.how === 1) { dropping.add(low); try { if (running) await running.p.catch(() => {}); } catch {} }
    else if (synced) {
      if (running && U()) U().toast('Sending this book’s latest changes to your server first, so your other devices keep it. It’s deleted here as soon as that’s done.');
      await sync().catch(() => {});
    }
    try { await pDelete(slug, opts); } finally { if (!(synced && opts.how === 1)) dropping.delete(low); }
    if (synced && opts.how === 1) {
      for (const k of Object.keys(st.records)) if (k.startsWith(low + '/')) delete st.records[k];
      await persist();
      const r = await moveBook(slug).catch(e => e.message);
      dropping.delete(low);
      if (r !== true) throw new Error('Deleted here, but your server couldn’t be told (' + r + '). Try again later from Deleted books.');
    }
    st.localOnly = st.localOnly.filter(x => x.toLowerCase() !== low); await persist();
    return true;
  };
  F.restoreDeleted = async id => {
    if (!on()) return pRestore(id);
    const name = String(id).replace(/^\d{12,}\s/, ''), here = (st.removedHere || []).find(x => x.toLowerCase() === name.toLowerCase());
    if (here) { st.removedHere = st.removedHere.filter(x => x !== here); await persist(); await F.purgeDeleted(id); await sync(); return here; }
    return pRestore(id);
  };

  // ---------------------------------------------------------------- the first sync after connecting
  async function firstSync() {
    const u = U(); await loadSt();
    const here = (await FS.list('Unwip')).dirs.filter(d => !d.startsWith('_'));
    const top = (await list('').catch(() => null)) || [];
    const there = new Set(top.filter(x => x.dir && !x.self).map(x => x.name.toLowerCase()));
    const onlyHere = here.filter(d => !there.has(d.toLowerCase()));
    if (onlyHere.length && u) {
      const body = document.createElement('div');
      body.innerHTML = `<p>${onlyHere.length === 1 ? 'This book is' : 'These books are'} only on this ${ec(DEVICE)}:</p><ul class="dbx-list">${onlyHere.map(d => `<li><label class="check"><input type="checkbox" value="${ec(d)}" checked> ${ec(d)}</label></li>`).join('')}</ul>
        <p class="sy-note">Ticked ones go up to your server, so your other devices get them too. Unticked ones stay on this ${ec(DEVICE)} only.</p>`;
      await u.modal({ title: 'Add these to your server?', body, buttons: [{ label: 'Continue', value: true, kind: 'primary' }] });
      st.localOnly = [...body.querySelectorAll('input:not(:checked)')].map(i => i.value);
      await persist();
    }
    const bar = document.createElement('div');
    bar.innerHTML = `<div class="dbx-first"><span class="sy-spin"></span><div><b>Syncing your books with your server…</b><span id="sv-prog">Starting</span></div></div>`;
    const p = u ? u.modal({ title: 'Connected to your server', body: bar, buttons: [{ label: 'Carry on in the background', value: true, kind: 'ghost' }] }) : Promise.resolve();
    const tick = setInterval(() => { const el = bar.querySelector('#sv-prog'); if (el && progress) el.textContent = progressText(); }, 300);
    const ok = await sync();
    clearInterval(tick);
    document.querySelectorAll('.modal-back').forEach(m => { if (m.contains(bar)) { const b = m.querySelector('.btn'); if (b) b.click(); } });
    await p;
    if (u) u.toast(ok ? 'Your server is connected, and your books are in step with it.' : 'Connected, but the first sync hit a problem: ' + lastError, ok ? '' : 'warn', 9000);
    try { if (u && !u.S.slug) u.showLibrary(); } catch {}
    return ok;
  }

  // ---------------------------------------------------------------- what you see: a status pill on the main screen
  const ago = t => { if (!t) return 'not yet'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(); };
  function statusText(short) {
    if (!on()) return { cls: 'off', text: 'Not connected' };
    if (st.broken) return { cls: 'warn', text: short ? 'Sign in again' : 'Your server: sign in again' };
    if (st.needsUpdate && !running) return { cls: 'warn', text: short ? 'Update Unwip to sync' : 'Update Unwip to keep syncing (close and reopen it)' };
    if (running) return { cls: 'busy', text: progressText(short) };
    if (lastError) return { cls: 'warn', text: navigator.onLine === false ? (auto() ? 'Offline · will sync later' : 'Offline') : 'Server: couldn’t sync' };
    if (!auto() && news) return { cls: 'news', text: short ? 'Changed elsewhere · Sync' : 'Changed on another device. Sync to bring it in.' };
    if (!auto() && st.pending) return { cls: 'pending', text: short ? 'Not synced · Sync' : 'Changes on this device aren’t on your server yet.' };
    return { cls: 'ok', text: `Synced ${ago(st.last)}` };
  }
  const CLOUD = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.2 4.4 4.4 0 0 0 7 18z"/><path d="M12 11v4M10 13h4"/></svg>';
  function render() {
    const head = document.querySelector('.lib-head-right');
    let pill = document.getElementById('sv-pill'), mini = document.getElementById('sv-mini');
    if (!on()) { if (pill) pill.remove(); if (mini) mini.remove(); return; }
    if (head && !pill) { pill = document.createElement('button'); pill.id = 'sv-pill'; pill.className = 'dbx-pill'; head.insertBefore(pill, head.firstChild); pill.onclick = pillClick; }
    const s = statusText(true);
    const mark = s.cls === 'news' ? '<b class="dbx-warn">⚠</b>' : s.cls === 'pending' ? '<i class="dbx-dot"></i>' : '';
    const pct = running && progress && progress.todo ? Math.round(100 * Math.min(1, (progress.done || 0) / progress.todo)) : -1;
    if (pill) { pill.className = 'dbx-pill ' + s.cls; pill.innerHTML = CLOUD + mark + `<span>${ec(s.text)}</span>` + (pct >= 0 ? `<i class="dbx-bar"><b style="width:${pct}%"></b></i>` : ''); pill.title = `Your server${info() ? ' · ' + info().host : ''}. Tap to sync now.`; }
    const tb = document.querySelector('#workspace .tb-left');
    if (tb && !mini) { mini = document.createElement('button'); mini.id = 'sv-mini'; mini.className = 'icon-btn dbx-mini'; tb.appendChild(mini); mini.onclick = pillClick; }
    if (mini) { mini.className = 'icon-btn dbx-mini ' + s.cls; mini.innerHTML = CLOUD + mark; mini.title = statusText().text + (running ? '' : ' Tap to sync.'); }
    const card = document.getElementById('sv-card'); if (card) fillCard(card);
  }
  function pillClick() { if (!on()) return; if (st.broken) openSetup(true); else sync(); }

  // ---------------------------------------------------------------- opening a book: other devices' changes first
  const offlineWarned = new Set();
  window.addEventListener('online', () => offlineWarned.clear());
  async function waitFor(text, promise) {
    const u = U(), body = document.createElement('div');
    body.innerHTML = `<div class="sy-wait"><span class="sy-spin"></span><div><b>${ec(text)}</b><span>${ec(progressText(false))}</span></div></div>`;
    const tick = setInterval(() => { const sp = body.querySelector('.sy-wait span:last-child'); if (sp) sp.textContent = progressText(false); }, 400);
    let back = null;
    const asked = u.modal({ title: 'One moment', body, onOpen: b => { back = b; }, buttons: [{ label: 'Open without waiting', value: 'skip', kind: 'ghost' }] });
    const r = await Promise.race([promise.then(v => ({ v })), asked.then(v => ({ skip: v === 'skip' || v === null }))]);
    clearInterval(tick); if (back && back.isConnected) back.remove();
    return r;
  }
  const pGate = window.UnwipOpenGate;
  async function openGate(slug) {
    if (!on()) return pGate ? pGate(slug) : true;
    if (!onServer(slug)) return true;
    const u = U(), key = String(slug).toLowerCase();
    const title = (((await FS.json(`${LOCAL}${slug}/project.json`, null)) || {}).title) || slug;
    if (running) { const r = await waitFor('Finishing the sync first…', running.p); if (r.skip) return true; }
    const online = navigator.onLine !== false;
    const fresh = online && (st.remote ? await look() : false);
    const needs = !st.remote || newsBooks.has('*') || newsBooks.has(key);
    if (online && (fresh || !st.remote) && needs) {
      const r = await waitFor(`Bringing in changes to “${title}” from your other devices…`, sync());
      if (r.skip || r.v) return true;
      return !!(await u.modal({ title: 'Couldn’t sync first', body: `<p>“${ec(title)}” was changed on another device, and those changes couldn’t be brought in just now${lastError ? ` (${ec(lastError)})` : ''}.</p><p>If you write in it now, you may have two versions to choose between later.</p>`,
        buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Open anyway', value: true, kind: 'primary' }] }));
    }
    if (fresh) return true;
    if (offlineWarned.has(key)) return true;
    offlineWarned.add(key);
    return !!(await u.modal({ title: online ? 'Couldn’t check your server' : 'You’re offline', body: `<p>Unwip can’t reach your server right now, so if “${ec(title)}” was changed on another device, those changes aren’t on this ${ec(DEVICE)} yet.</p><p>You can still write. If the other device changed it too, you’ll get both versions to choose between when you’re back online.</p>`,
      buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Open anyway', value: true, kind: 'primary' }] }));
  }
  window.UnwipOpenGate = openGate;

  // ---------------------------------------------------------------- start up
  (async () => {
    await loadSt();
    // the same server and folder as last time keeps what was synced; a different one starts afresh
    const c = load(), where = c ? c.root + '|' + c.folder : '';
    if (c && st.where !== where) { st = fresh(where); await persist(); }
    if (c) {
      // Dropbox's Safari reminder suggests connecting Dropbox; with a server connected, it isn't the advice to give
      try { localStorage.setItem('unwip-safari-warned', String(Date.now())); } catch {}
    }
    render();
    const wake = () => { if (!on()) return render(); if (auto()) sync({ quiet: true }); else check().then(render); };
    if (c) setTimeout(wake, 1500);
    setInterval(() => { if (!document.hidden) wake(); else render(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    window.addEventListener('online', wake);
    try {
      const u = U();
      u.on('leave', () => { if (on() && !auto() && st.pending) setTimeout(() => u.toastAction(`Some changes are only on this ${DEVICE} so far.`, 'Sync now', () => sync()), 400); render(); });
      u.on('project', async () => { render(); if (on() && !auto() && (news || await check())) u.toastAction('Another device has changed things since you last synced.', 'Sync now', () => sync(), 15000); });
      u.on('library', render);
    } catch {}
  })();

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
  // again: signing in again to the same server (the address, username and folder filled in)
  function openSetup(again) {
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
    const was = again && info();
    if (was) { body.querySelector('#sv-addr').value = was.address; body.querySelector('#sv-user').value = was.user; body.querySelector('#sv-folder').value = was.folder; }
    let back = null, passed = null;
    const val = () => ({ address: body.querySelector('#sv-addr').value, user: body.querySelector('#sv-user').value, pass: body.querySelector('#sv-pass').value, folder: body.querySelector('#sv-folder').value });
    const go = async () => {
      const btn = back && back.querySelectorAll('.m-foot .btn')[1]; if (btn) { btn.disabled = true; btn.textContent = 'Testing…'; }
      const steps = body.querySelector('#sv-steps'), out = body.querySelector('#sv-out'); out.innerHTML = ''; steps.innerHTML = ''; passed = null;
      const r = await test(val(), id => { const s = STEPS.find(x => x[0] === id); if (s) steps.insertAdjacentHTML('beforeend', `<span class="sv-ok">✓ ${esc(s[1])}</span>`); });
      if (r.ok) {
        passed = val();
        out.innerHTML = `<p class="sv-small">Everything works. Connect, and your books sync with that folder: books already there come to this ${esc(deviceWord())}, and you choose which of this ${esc(deviceWord())}’s books go up. Nothing is deleted anywhere.</p>`;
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
        if (r.ok) { if (was) { u.toast('Signed in again.', '', 4000); sync(); } else await firstSync(); reopen(); }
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
    const s = statusText(), broken = st && st.broken;
    card.innerHTML = `<div class="sy-cur"><span class="sy-ic">☁️</span><div><b>Your own server</b> <em class="sy-badge">${broken ? 'sign in again' : 'connected'}</em><span class="sy-path">${esc(i.user)} · ${esc(i.host)} · folder ${esc(i.folder)} · ${esc(s.text)}</span></div></div>
      ${lastError ? `<p class="sy-note">Last problem: ${esc(lastError)}</p>` : ''}
      ${st && st.localOnly.length ? `<p class="sy-note">Kept on this ${esc(deviceWord())} only: ${st.localOnly.map(esc).join(', ')}</p>` : ''}
      ${st && st.removedHere.length ? `<p class="sy-note">Deleted on this ${esc(deviceWord())} but still on your server: ${st.removedHere.map(esc).join(', ')}. <button class="link-btn" type="button" data-sv="restore">Bring back</button></p>` : ''}
      <label class="check sy-auto"><input type="checkbox" id="sv-auto" ${auto() ? 'checked' : ''}><span>Sync by itself while I write. Off: tap <b>Sync</b> when you want to, and a ⚠ shows when another device has changed something.</span></label>
      <div class="sy-moves"><button class="btn primary" type="button" data-sv="${broken ? 'signin' : 'sync'}">${broken ? 'Sign in again' : 'Sync now'}</button><button class="btn ghost" type="button" data-sv="off">Disconnect</button></div>
      <p class="sy-note">Chapters, the binder, pictures and snapshots sync with that folder on your server. If a chapter is changed on two devices at once, nothing is lost: the other version is kept too. On a PC or Mac, let your server’s own app (like the Nextcloud app) sync the same folder, and choose it in Settings › Where your books live › Sync with external service.</p>`;
    const act = {
      sync: () => sync(), signin: () => openSetup(true),
      restore: async () => { st.removedHere = []; await persist(); sync(); },
      off: async () => {
        const ok = await U().modal({ title: 'Disconnect your server?', body: `<p>Your books stay on this ${esc(deviceWord())} and on the server. They just stop syncing until you connect again.</p>`, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Disconnect', value: true, kind: 'primary' }] });
        if (ok) { await disconnect(); reopen(); }
      },
    };
    card.querySelectorAll('[data-sv]').forEach(b => b.onclick = () => act[b.dataset.sv] && act[b.dataset.sv]());
    const ac = card.querySelector('#sv-auto'); if (ac) ac.onchange = async () => { st.auto = ac.checked; await persist(); if (st.auto) sync(); else check(); render(); };
  }
  // "Other ways to sync", below Dropbox
  function fillOthers(host) {
    if (!host) return;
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

  return { connected, connect, disconnect, test, info, openSetup, oneAtATime, fillCard, fillOthers, switchFlow, PROBLEM, _roots: roots, _parse: parseAddress,
    // the syncing, with the same names as UnwipDropbox's, so "sync first" and "hold syncing" work the same (syncchoice.js)
    label: 'your server', sync, check, hold, render, firstSync, pending: () => !!(st && st.pending), get state() { return st; }, get lastError() { return lastError; }, get progress() { return progress; } };
})();
