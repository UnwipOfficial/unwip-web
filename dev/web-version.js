window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.62";
window.UNWIP_LATEST_NOTES = "# 0.48.62\n\n- A timeline for a book set before 1970 no longer runs on to January 1970, which made it slow and could freeze it in Safari.\n- PC and Mac: a chapter whose file can't be read (held by a sync app, or online-only while you're offline) no longer opens as a blank page that could be typed over. It stays shut and says so.\n- PC and Mac: a backup carries on past a chapter it can't copy, and says which chapter it left out.\n- PC and Mac: the other version Dropbox keeps when two devices change a chapter is now found whatever language Dropbox is set to.\n- Mac: the Control key no longer sets off Unwip's shortcuts (Command does), Command+Backspace sends the selected binder row to the Trash, and Help shows keys the Mac way.\n- Each book's card now shows three marks: synced, backed up, and on this device. Hover or tap them for the details.\n- Settings saves as you change it, and its eleven sections are now five.\n- Focus and Detail have icons, and Recently updated documents has a bookmark instead of a second clock.\n- The tour counts its steps correctly, points at Go to or do when it's tucked into the \u22ef menu, and no longer mentions Lore on a phone.\n- Shorter explanations in a few places.\n- A long book title with an emoji in it can no longer make a folder that a Mac or Dropbox refuses.\n- A new symbol in Build: a broom.";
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
