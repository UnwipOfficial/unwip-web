window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.55";
window.UNWIP_LATEST_NOTES = "# 0.48.55\n\n- Skill trees (Lore). Make one in Open World \u203a New skill tree: add branches and skills, tick what each skill needs first, give it a level and a symbol, and Unwip places them for you. Two looks to switch between: Tree (a trunk, boughs and a crown) and Rings (skills on arcs fanning out).\n- Skill trees on the character sheet. Connect a tree on a sheet's new Skill tree tab and the chapters fill it in: a skill is taken from a message like [Skill Gained: Riposte]. Step back through the chapters to see the tree as it stood then. Press a skill for what it does, what it needs and when it was taken.\n- Skill trees remember what was on offer. Write [Level Up! Choose one: Riposte / Wide Arc / Iron Skin] and the ones not taken show as passed over, with the level-up's choices listed under the tree.\n- Several characters can share one tree and each keeps their own levels and choices, or give each lead a tree of their own. A skill a character took that is no longer on the tree stays listed on their sheet.\n- Skill trees can be dragged, pinched and zoomed, with a button to jump to each branch and a small map of where you are. On a phone a tree can be looked at; trees are made and changed on an iPad or computer.\n- Screen videos can carry Unwip's key sounds: the clacks, the space bar and the typewriter's bell. Turn key sounds on in Settings \u203a Typing feel and tick Key sounds in the video in the Record window. No microphone is used. If the sound ever stops reaching the video, it carries on without sound as a second part, so the picture isn't lost.\n- Fixed: a screen video started within a few seconds of opening Unwip could be deleted.\n- Saved screen videos with sound can be skipped through like the others.\n- Timeline: a Threads layout. Each character gets a coloured line, events sit on the lines, and a shared event pulls its characters' lines together. Names hide when you zoom right out.\n- Timeline: the days now run to the edge of the view and a week past the last event, instead of stopping at day 14.\n- LitRPG ledger: a [+150 Stamina] or [+2 Strength] in a chapter now moves the running number, and the sheet says which numbers were worked out that way. A full line later, like [Strength: 20], still wins.\n- LitRPG ledger: [Item Lost: \u2026], [Item Sold: \u2026] and [Item Used Up: \u2026] take an item off the Inventory from that chapter. It moves to No longer held, with the chapters it was held between.\n- Character sheet: an item with a page in Items is a link on the Inventory, with how often it comes up.\n- Character sheet: gear can give stats. Write them in an item's note, like +5 Strength, +10 HP, and they show beside the stat and in a list of what the gear gives.\n- Character sheet: a Quests tab, showing each quest as under way, completed or failed at the chapter you're looking at.\n- Stat systems now note a number that differs from the usual instead of calling it wrong, and Meant it settles it for that stat at that level.\n- The badge on the main screen now reads No AI inside.";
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
