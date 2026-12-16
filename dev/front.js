// Unwip - the front door at unwip.app (web build only, the first script; owner 16 Dec). Searching for unwip.app
// opened the web app itself, and a newcomer never saw the website. Now someone arriving at unwip.app for the first
// time in a browser tab is sent to the website (unwip.app/get/). Everyone else gets the app as before:
//   - anything but the bare address (the Dropbox sign-in coming back, ?library, any #), so sign-ins are never touched
//   - the Home Screen app, the iPhone/iPad app, Unwip Dev and the PC/Mac app (not on unwip.app)
//   - a browser that has used Unwip before: it has settings saved, or a book store, or came in through the website's
//     "Open Unwip" button (unwip.app/?app, remembered from then on)
// If anything is unclear (an older browser, an error), the app opens as before. It never deletes or changes anything.
(function () {
  'use strict';
  try {
    if (!/^(www\.)?unwip\.app$/.test(location.hostname)) return;
    const MARK = 'unwipWeb';
    if (/^\?app(=1)?$/.test(location.search) && location.pathname === '/') {
      try { localStorage.setItem(MARK, '1'); } catch {}
      history.replaceState(null, '', '/' + location.hash);
      return;
    }
    if (location.pathname !== '/' || location.search || location.hash) return;
    if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return;
    if (localStorage.getItem(MARK) || localStorage.length > 0) return;
    if (!window.indexedDB || typeof indexedDB.databases !== 'function') return;
    const root = document.documentElement, show = () => { root.style.visibility = ''; };
    root.style.visibility = 'hidden';
    const failsafe = setTimeout(show, 1500);
    indexedDB.databases().then(list => {
      if ((list || []).some(d => d && /^unwip/.test(d.name || ''))) { try { localStorage.setItem(MARK, '1'); } catch {} clearTimeout(failsafe); show(); return; }
      location.replace('/get/');
    }).catch(() => { clearTimeout(failsafe); show(); });
  } catch { try { document.documentElement.style.visibility = ''; } catch {} }
})();
