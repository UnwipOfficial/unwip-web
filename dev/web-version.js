window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.58";
window.UNWIP_LATEST_NOTES = "# 0.48.58\n\n- Maps on a phone: Done is now part of the top bar instead of floating over it, and the Record button is no longer half hidden. The top row is back, the name, Record, Undo, Redo and Done, like the other Build tools; the rest of the buttons are a second row you swipe. A faded edge and a small arrow show which way that row has more.\n- Name ideas: change one part of a name and keep the rest. The window starts from the name already there, and each column has its own \"Use \u2026 only\" button beside the main one.\n- Name ideas: eight historic styles (Norse, Germanic, Japanese, Roman, Ancient Greek, Slavic, Welsh and Irish), each with surnames built the way that tradition built them.\n- Name ideas: new tabs for places (towns, regions, rivers, hills, forests, inns, ships), peoples, groups (guilds, orders, houses, bands, crews) and LitRPG extras (skills, spells, items, monsters, classes).\n- Safer updates: before an update, every book that has changed since its last backup gets a new one, not only the book that's open.\n- If an update goes wrong for you on a computer, Settings \u203a Updates can go back to the version you had before. Your books aren't touched.\n- If Unwip ever fails to start, a plain screen now comes up by itself with ways out: try again, start with the default look, go back to the version before (on a computer) or save everything to a file (in the browser, on iPhone and iPad). Your books and settings aren't changed by any of them.\n- The reminder for books with no copy elsewhere now says when you last saved a backup file, rests for a week after you save one, and \"Save a backup file\" can put every book in one file.";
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
