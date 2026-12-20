// Unwip - safe start (owner, 21 Dec). The first script on the page, and it leans on nothing else in the app, so it still
// works when the app itself doesn't. It watches whether Unwip finishes starting (app.js calls done() once the main
// screen is up). If it doesn't, a plain screen offers the ways out that already exist:
//   - try again
//   - start with the default look and the LitRPG tools off, for this session only
//   - PC/Mac: go back to the version before the last update (main.js goBackToPrevious: changed books are backed up first)
//   - browser, iPhone, iPad: save everything to a file
// Nothing here changes a book or a setting. A safe start only stops the look and the LitRPG tools being read (look.js,
// litrpg.js) and stops look changes being saved, so shared settings (prefsync.js) are never touched by it.
window.UnwipSafeStart = (function () {
  'use strict';
  const TRIES = 'unwip-start-tries', SAFE = 'unwip-safe';
  let safe = false; try { safe = sessionStorage.getItem(SAFE) === '1'; } catch {}
  if (safe) window.UNWIP_SAFE = true;
  let piece = false; try { piece = !!new URLSearchParams(location.search).get('buildwin'); } catch {}
  if (piece) return { done() {}, safe };   // a Build piece in its own window isn't a start
  // the checks' own waiting times, only on a page served from this machine
  let T = null; try { const t = window.__UNWIP_SAFE_TEST; if (t && /^(127\.0\.0\.1|localhost)$/.test(location.hostname)) T = t; } catch {}
  let tries = 0; try { tries = +localStorage.getItem(TRIES) || 0; localStorage.setItem(TRIES, String(tries + 1)); } catch {}
  // two starts in a row that never finished: ask sooner
  const LONG = T ? T.long : 30000, SHORT = T ? T.short : 8000, AFTER_ERROR = T ? T.error : 5000;
  let finished = false, timer = null, due = 0;
  const arm = ms => { const at = Date.now() + ms; if (timer && due <= at) return; clearTimeout(timer); due = at; timer = setTimeout(() => { if (!finished) show(); }, ms); };
  arm(tries >= 2 ? SHORT : LONG);
  const onErr = () => { if (!finished) arm(AFTER_ERROR); };
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);

  const api = () => window.folio || null;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
  const BTN = 'display:block;width:100%;box-sizing:border-box;margin:0 0 4px;padding:11px 14px;border-radius:10px;border:1px solid #b9b3a7;background:#fff;color:#25231f;font:600 15px system-ui,sans-serif;text-align:left;cursor:pointer';
  const NOTE = 'margin:0 0 12px;font:13px/1.4 system-ui,sans-serif;color:#5d5850';
  function option(box, label, note, run, primary) {
    const b = el('button', BTN + (primary ? ';background:#25231f;color:#fff;border-color:#25231f' : ''), label); b.type = 'button';
    b.onclick = async () => { b.disabled = true; try { await run(b); } catch (e) { b.textContent = label + ' didn’t work: ' + String((e && e.message) || e).slice(0, 80); } b.disabled = false; };
    box.appendChild(b); box.appendChild(el('p', NOTE, note)); return b;
  }
  async function show() {
    if (finished || document.getElementById('safe-start')) return;
    const back = el('div', 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(244,242,237,.97);overflow:auto');
    back.id = 'safe-start'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', 'Unwip is having trouble starting');
    const box = el('div', 'width:100%;max-width:440px;box-sizing:border-box;padding:20px;border-radius:14px;background:#fffefb;border:1px solid #dcd8cf;color:#25231f');
    box.appendChild(el('h2', 'margin:0 0 6px;font:600 20px Georgia,serif', 'Unwip is having trouble starting'));
    box.appendChild(el('p', 'margin:0 0 16px;font:15px/1.45 system-ui,sans-serif', 'Your books are not affected. They are saved apart from the app itself.'));
    option(box, 'Try again', 'Start Unwip once more, as usual.', () => location.reload(), true);
    if (!safe) option(box, 'Start with the default look', 'For this session Unwip leaves your theme and look aside and switches the LitRPG tools off. Your settings stay as they are.', () => { try { sessionStorage.setItem(SAFE, '1'); } catch {} location.reload(); });
    const a = api();
    if (a && !a.web && a.updatePrevious && a.updateGoBack) {
      let p = null; try { p = await a.updatePrevious(); } catch {}
      if (p && p.version) option(box, 'Go back to Unwip ' + p.version, 'Puts back the version this computer had before its last update. Each book that has changed gets a backup first.', async b => {
        const r = await a.updateGoBack();
        if (r && r.status === 'ready') { if (a.relaunch) await a.relaunch(); else location.reload(); } else throw new Error((r && r.error) || 'unknown problem');
      });
    }
    if (a && a.web && a.backupAllExport) option(box, 'Save everything to a file', 'One file with every book in it, to keep somewhere safe. Unwip can open it again later.', async b => {
      const r = await a.backupAllExport();
      if (r === null) b.textContent = 'There are no books here to save';
      else if (r !== false) { b.textContent = 'Saved ✓'; try { localStorage.setItem('unwip-backupfile', String(Date.now())); } catch {} }
    });
    const mail = window.UNWIP_SUPPORT || 'support@unwip.app';
    const foot = el('p', 'margin:4px 0 0;font:13px/1.4 system-ui,sans-serif;color:#5d5850', 'Still stuck? Write to '); const link = el('a', 'color:#2b5fb8', mail); link.href = 'mailto:' + mail; foot.appendChild(link); foot.appendChild(document.createTextNode('.'));
    box.appendChild(foot); back.appendChild(box);
    if (finished) return;
    (document.body || document.documentElement).appendChild(back);
  }
  // a safe start says so, with the way back to a normal one
  function bar() {
    if (document.getElementById('safe-bar')) return;
    const b = el('div', 'position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:2147482000;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 20px);box-sizing:border-box;padding:8px 10px 8px 14px;border-radius:12px;background:#25231f;color:#fff;font:13px/1.35 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25)');
    b.id = 'safe-bar'; b.setAttribute('role', 'status');
    b.appendChild(el('span', '', 'Safe start: default look, LitRPG tools off. Your settings are untouched.'));
    const n = el('button', 'flex:none;padding:6px 10px;border-radius:8px;border:0;background:#fff;color:#25231f;font:600 13px system-ui,sans-serif;cursor:pointer', 'Start normally'); n.type = 'button';
    n.onclick = () => { try { sessionStorage.removeItem(SAFE); } catch {} location.reload(); };
    b.appendChild(n); document.body.appendChild(b);
  }
  function done() {
    if (finished) return; finished = true; clearTimeout(timer);
    window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr);
    try { localStorage.removeItem(TRIES); } catch {}
    const s = document.getElementById('safe-start'); if (s) s.remove();   // it was only slow
    if (safe) bar();
  }
  return { done, safe, show };
})();
