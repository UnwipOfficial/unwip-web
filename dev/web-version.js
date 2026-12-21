window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.60";
window.UNWIP_LATEST_NOTES = "# 0.48.60\n\n- Scene break and chapter header pictures now also go into Word files exported from Preview, Copy for Docs and Send to Google Docs. The Kindle preview shows the header picture too. Standard manuscript format keeps its #.\n- Maps that use icons from game-icons.net now show the credit to include if you post or sell the map, with a Copy credit button, as Build already did. On a phone it stays out of the way and comes up when you copy, save or add the picture to a book. The symbol chooser links to game-icons.net.\n- 56 new symbols for coats of arms, sigils, insignia, magic systems and skill trees, with new sections: Zodiac (all twelve signs), Mystic signs and Legends, plus more beasts, stars and things.\n- Maps have more markers: a tavern, well, campfire and mushroom house in Houses, an elven castle, town gate, tower bridge and arena in Castles, a lone grave and old columns in Ruins, and a new Wild places tool with a mountain cave, swamp, waterfall, island, sea serpent and a ship at sea.\n- Coats of arms can have a gold or silver rim, or no edge at all.\n- Made by you: the coats of arms, sigils, insignias and runes you make can now go inside your other pieces (a coat of arms on a sigil, a sigil on an insignia) and onto maps with the new Your emblems tool. They stay linked, so changing the original changes everywhere it's used. A piece can't be put inside itself, even by way of another piece.\n- If a piece used elsewhere is deleted, the spot it filled shows an empty outline until you put something else there, and everything else stays as it was.\n- Your pieces can sit in a frame wherever you use them: a crest frame, a standard, a name scroll with the piece's name, a cartouche, a laurel wreath, a leaf oval, a pale outline, or pressed into a wax seal. Wax comes in seven colours or any colour you pick, with the piece pressed in, or in gold or silver. On a map, double-click an emblem to change its frame.\n- Behind-the-scenes infrastructure work.";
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
