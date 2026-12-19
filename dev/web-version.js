window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.53";
window.UNWIP_LATEST_NOTES = "# 0.48.53\n\n- Find (Ctrl+F, Cmd+F on a Mac) now works in the Outline: it looks through titles, synopses and the other boxes and puts a ring round each match.\n- Outline: clicking the POV box empties it so you can pick or type straight away. Click away without choosing and the name comes back.\n- Outline: plot threads. Add a column for each thread (\uff0b Plot thread), write a line where a chapter moves it on, and Unwip notes when a thread has been quiet for a few chapters. Click a thread's heading to rename, recolour, move or remove it.\n- Timeline: an event's bar is now as wide as the days it lasts. Drag the right-hand end of a bar to make it longer or shorter.\n- Fixed: a timeline event that starts and ends on the same day lost its end date when reopened.\n- Insignia can carry more symbols: + Add a symbol, then move, size, turn and colour each one, as on a coat of arms.\n- Icons: Write, Play, Build and World on the main screen, the cards in Build and the slots on the character sheet now use symbols from the same set as sigils and coats of arms. Twenty new gear and tool symbols are in the symbol picker too.\n- Town maps: buildings are drawn as roofs seen from above, with a ridge, a shaded side and now and then a chimney. Some houses in a random town have a wing (an L or a T). Market stalls have striped awnings, and park trees that touch read as one clump.\n- Town maps: a Footpath choice for the street tool.\n- World maps: fine lines follow the coast a little way out, as on printed maps.\n- World maps: towns, cities, towers and ruins use markers from the symbol set.\n- World maps: Join up woods and ranges, a tick on the forest and mountain tools. Trees that touch become one wood and mountains that stand close are linked into a range.\n- Random maps roll a few more dice: some have thick woods, some have mountain chains, some both.\n- Maps: a Smudge brush. Rub the map and the ink smears the way you drag, leaving a soft grey shade for a worn, handled look. Rub out takes it off, and names stay sharp.\n- Connections web: tick Let it move and the names drift, push apart and can be dragged around.\n- A character of the world has a Gear and stats button. It opens the sheet with the figure in the book they are in, and offers Add to book first if they aren't in one.";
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
