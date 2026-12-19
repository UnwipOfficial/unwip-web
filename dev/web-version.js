window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.54";
window.UNWIP_LATEST_NOTES = "# 0.48.54\n\n- World maps: the house, castle, tower and ruin tools each show a row of choices at the top. Houses: house, hut, barn, church, windmill, camp, forest camp, burrow home, shop, stable, village, huts. Castles: castle, fortress, hill fort, citadel, palace, pagoda, temple, pyramid. Towers: watchtower, stone tower, guarded tower, dark tower, clock tower, lighthouse. Ruins: ruins, castle ruins, broken wall, cave, graveyard, obelisk.\n- World maps: two new marker tools. Ports, mines and crossings (harbour, anchorage, shipwreck, mine, mine cart, bridges, crossroads, dam, oasis, palisade) and Dungeons and strange places (dungeon gate, crypt, maze, portal, secret door, treasure, spiked pit, goblin camp, shrines, altar, standing stone, dolmen, totem, volcano).\n- All of those symbols are also in the symbol picker for sigils, coats of arms and insignia, under Places.\n- Maps: markers, trees, roads and names stay sharp when you zoom in.\n- Fixed: the map tools were squeezed against the edge in a short window and the brush shape buttons were cut off. The tool list now scrolls on its own and the brush size and shape stay in view.\n- Fixed: the smudge brush lagged when a stroke was applied.\n- Build: the Insignia card and the New character sheet card have new icons.\n- Fixed: Cancel in Text layout, or in Font for the whole book, opened from Settings, dropped you out to the book. It now goes back to Settings.\n- Fixed: in Name ideas, \"Use this name\" with Player handle ticked dropped the handle on an ordinary character sheet. It now goes on the Player handle line if the sheet has one, otherwise into Aliases, otherwise on a new line under the name.";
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
