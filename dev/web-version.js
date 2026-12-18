window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.52";
window.UNWIP_LATEST_NOTES = "# 0.48.52\n\n- Fixed: words typed in the moment a chapter was changing (clicking another chapter, or Done for now in the fog, and typing straight away) could be lost. They are now saved into the chapter they were typed in.\n- Fixed: closing Unwip, or leaving a book, in the middle of a save kept the words but could lose the word count and today's words. The corner could also stay on \"Saving\u2026\" until the next key.\n- Find and replace across the book now finds brackets such as [ with Whole words only ticked.\n- Changing a comment tag's colour in Settings shows straight away.\n- Mac: Unwip looks for updates by itself, as it does on a PC.\n- Select a name and press Ctrl+Alt+N (Cmd+Option+N on a Mac), right-click it, or use Ctrl+K, to make a character sheet for it without leaving the chapter.\n- LitRPG ledger: skills and items show how often they're used and in how many chapters, anything never used is listed under To check, and each can have its own page.\n- LitRPG ledger: pick the book's lead character on a character sheet. [Messages] that name nobody belong to the lead, and [Paige: New Skill Acquired: Beans] gives a skill to someone else.\n- Fog of war works at Detail and Lore as well as Focus.\n- Maps: fog of war has a second kind, Land and water only, where nothing placed on the map shows under the fog. The brush can be round or square.\n- Screen video: a countdown of 3, 5 or 10 seconds before it starts, and after a pause if you tick that. Ctrl+Alt+R (Cmd+Option+R on a Mac) starts a screen video with your last settings, then pauses and resumes it.\n- Screen video: Unwip's own notices stay out of the video (warnings still show; untick it in the Record window if you want them in).\n- Magic system: each kind of magic can have a symbol, picked from a new Elements & magic section of 43 symbols (fire, water, lightning, mind, time and more). The same symbols are in coats of arms, sigils and insignia.\n- Sigils and coats of arms: Delete removes the selected symbol. Turn sliders settle on 0\u00b0 near the middle, and a double-click puts them back to 0\u00b0.\n- Sigils, insignia and runes: the line weight shows as a number.\n- Lists of symbols open and close with an arrow, and the remove button is bigger.\n- Fixed: deleting a Build piece did nothing on a PC that had Build pieces in two places.\n- Fixed: Unwip could open on an empty Build page.\n- Import: \"1 more document to look at\" no longer shows when every document has been looked at.\n- New book: when two places have the same name (two Dropbox folders), each says which folder it is.\n- AltGr (the right-hand Alt on many keyboards) no longer sets off the comment, footnote or page size shortcuts while typing letters such as \u00b5 or }.\n- Help shows Mac keys (\u2318 \u2325 \u21e7) on a Mac.";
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
