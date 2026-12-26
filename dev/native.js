// Unwip - the App Store app's native bridge (docs/IOS-PLAN.md A5). Only in the iPhone/iPad app's bundle
// (tools/ios-build.py); never in the web version or the PC app. It fills in window.UnwipNative, which the rest of Unwip
// asks for when it's there and does without when it isn't:
//   authSession(url, scheme)  a sign-in (Dropbox, later the Unwip account) in Apple's own browser sheet; resolves with
//                             the unwip://… address it came back to, or null if it was closed (dropbox.js, dbximport.js)
//   fetch(url, init)          a request through the app's own connection, so a Nextcloud server doesn't have to allow
//                             browsers in (serversync.js)
//   save(blob, filename)      a file the app made (an export, a backup) goes to the share sheet: Save to Files, Mail…
//                             (web-api.js download)
// Apple purchases (buy, restore, price) plug in later through licence.js's hooks, on the Mac.
(function () {
  'use strict';
  const C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return;
  const P = C.Plugins || {};
  // Dropbox's reminder that Safari clears websites' data (and to use the Home Screen) isn't about this app, which keeps
  // its own data. Counted as just shown at every start, the way serversync.js does it, so dropbox.js stays locked.
  try { localStorage.setItem('unwip-safari-warned', String(Date.now())); } catch {}
  const b64 = bytes => { let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s || ''), c => c.charCodeAt(0));

  function authSession(url, scheme) {
    return new Promise(async resolve => {
      let done = false; const hs = [];
      const finish = v => { if (done) return; done = true; hs.forEach(h => { try { h.remove(); } catch {} }); resolve(v); };
      try {
        hs.push(await P.App.addListener('appUrlOpen', e => { if (String(e && e.url || '').startsWith(scheme + ':')) { P.Browser.close().catch(() => {}); finish(e.url); } }));
        hs.push(await P.Browser.addListener('browserFinished', () => setTimeout(() => finish(null), 600)));   // closed by the person
        // an iPad shows the "popover" kind as a tiny window (owner's iPad, 26 Dec); there it fills the screen
        const big = Math.min(screen.width, screen.height) >= 600;
        await P.Browser.open({ url, presentationStyle: big ? 'fullscreen' : 'popover' });
      } catch { finish(null); }
    });
  }

  async function nativeFetch(url, init) {
    init = init || {};
    const headers = {}; new Headers(init.headers || {}).forEach((v, k) => { headers[k] = v; });
    const opt = { url: String(url), method: (init.method || 'GET').toUpperCase(), headers, responseType: 'arraybuffer' };
    const body = init.body;
    if (typeof body === 'string') opt.data = body;
    else if (body != null) { const buf = body instanceof Blob ? await body.arrayBuffer() : body instanceof ArrayBuffer ? body : body.buffer ? body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) : null; if (buf) { opt.data = b64(buf); opt.dataType = 'file'; } }
    // a time limit or a cancel from the caller (init.signal) ends the wait, as a browser's fetch would
    const sig = init.signal;
    if (sig && sig.aborted) throw new DOMException('Aborted', 'AbortError');
    const r = await (sig ? Promise.race([P.CapacitorHttp.request(opt), new Promise((_, no) => sig.addEventListener('abort', () => no(new DOMException('Aborted', 'AbortError')), { once: true }))]) : P.CapacitorHttp.request(opt));
    const bytes = typeof r.data === 'string' ? unb64(r.data) : new TextEncoder().encode(JSON.stringify(r.data == null ? '' : r.data));
    // 1xx/204/304 can't carry a body in a Response
    return new Response([101, 204, 205, 304].includes(r.status) ? null : bytes, { status: r.status, headers: r.headers || {} });
  }

  async function save(blob, filename) {
    const name = String(filename || 'Unwip file').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Unwip file';
    const data = b64(await blob.arrayBuffer());
    const w = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
    try { await P.Share.share({ title: name, files: [w.uri] }); } catch (e) { if (!/cancel/i.test(String(e && e.message || e))) throw e; }
    return name;
  }

  window.UnwipNative = { platform: 'ios', authSession, fetch: nativeFetch, save };
})();
