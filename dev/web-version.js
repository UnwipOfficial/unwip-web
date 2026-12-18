window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.51";
window.UNWIP_LATEST_NOTES = "# 0.48.51\n\n- Screen video: choose the size (720p or 1080p) and the smoothness (30 or 60 frames a second) in the Record window. Your choice is remembered.\n- Saved screen videos can now be skipped through in any video player, including Windows' Media Player.\n- Sigil maker: Rub out takes away the line, circle or dot you tap, anywhere along it, and on a computer it turns red first. A new Parts list shows everything you've drawn, to pick or delete.\n- Sigil maker: Redo sits beside Undo, and Ctrl+Z and Ctrl+Y (Cmd on a Mac) undo and redo.\n- Sigil maker: each part keeps its own symmetry. Pick a part in Parts to change its repeats and mirror, or set them for what you draw next.\n- Sigil maker: the words around the edge can sit at the top, bottom, left or right.\n- Save your own character, place or item sheet and pick it under Start from in any book. A character of the world (Open World) picks its sheet when you make it, and its page has Start from and Save as my sheet.\n- The scene break button is in Focus too, not only Detail and Lore.\n- iPad held upright: one side panel at a time. Opening the left one closes the one on the right.\n- iPad held upright: the sigil, insignia, rune alphabet and stat system pictures stay at the top while you scroll, like the coat of arms.\n- Maps on iPad and iPhone: painted coastlines are smooth instead of stepped, and the soft ripples in the sea are back.\n- Magic system: the picture no longer flickers when you zoom on iPad, and on the Parchment scroll the lines under the prices no longer run into the kinds of magic.\n- Stat system: the status screen no longer flickers while you drag Show at level.\n- iPad: text in the symbol chooser is no longer cut off.";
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
