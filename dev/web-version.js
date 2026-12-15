window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.43";
window.UNWIP_LATEST_NOTES = "# 0.48.43\n\n- The window title no longer says Beta.\n- Groundwork for launch, switched off: anyone already using Unwip when it launches keeps everything, and a small window tells them their free trial starts that day, with a place to add a code. Nothing changes in this version for anyone.\n- PC and Mac: links in books, Help and exports only open outside Unwip when they're a web page or an email address. A link to a file, a network folder or another program does nothing.\n- PC and Mac: groundwork for signed updates. Once it's switched on, Unwip only installs an update signed with Unwip's own key, so nobody else can send one out, even with access to Unwip's GitHub or website.\n- The website's questions now include \"How safe is my writing?\"\n- Restore from a backup file now also opens a file holding several books (and Build pieces): each book comes back as its own new book.\n- Groundwork for launch, switched off: the web version's notices for when the App Store app is out, with \"Save everything to a file\" in one tap.\n- Groundwork for the App Store app, switched off everywhere else: the app's shell, and saving files through the share sheet inside it.\n- Help's shortcut list now includes the map keys (send back or bring forward, resize, turn) and the binder's \u270e Edit keys. Every shortcut in Help was checked by pressing it, and a new automatic check keeps them working.\n- The website's Sync section mentions syncing through your own Nextcloud, ownCloud or WebDAV server.";
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
(function () {
  if (location.protocol !== 'https:') return;
  let last = 0, offered = '';
  async function check() {
    if (Date.now() - last < 60000) return; last = Date.now();
    try {
      const t = await (await fetch('web-version.js?v=' + Date.now(), { cache: 'no-store' })).text();
      const m = t.match(/UNWIP_VERSION = "([^"]+)"/); const v = m && m[1];
      const U = window.__unwip; if (!v || v === window.UNWIP_VERSION || v === offered || !U || !U.toastAction) return;
      offered = v;
      let notes = ''; try { const n = t.match(/UNWIP_LATEST_NOTES = ("(?:[^"\\]|\\.)*");/); if (n) notes = JSON.parse(n[1]); } catch (e) {}
      const go = () => U.safeRestart ? U.safeRestart(() => location.reload()) : location.reload();
      if (window.UnwipUpdates && window.UnwipUpdates.notice) window.UnwipUpdates.notice({ title: 'A new version of Unwip is ready', version: v, notes, action: 'Update now', run: go });
      else U.toastAction('A new version of Unwip is ready (' + v + ').', 'Update now', go, 60000);
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  addEventListener('load', () => setTimeout(check, 20000)); setInterval(check, 3600000);
})();
