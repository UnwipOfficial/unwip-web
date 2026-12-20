window.UNWIP_DEV = true;
(function () { const P = 'dev:', S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem;
  S.getItem = function (k) { return g.call(this, P + k); }; S.setItem = function (k, v) { return s.call(this, P + k, v); }; S.removeItem = function (k) { return r.call(this, P + k); }; })();
window.UNWIP_VERSION = "0.48.59";
window.UNWIP_LATEST_NOTES = "# 0.48.59\n\n- LitRPG system messages: eleven looks for the boxes besides the blue one (Glass, Ledger, Notched, Ticket, Stone, Banner, Strip, Pop-up, Illuminated, Green code), each coloured by the kind of message. Settings \u203a LitRPG tools, \"The look of the boxes\". Each book keeps its own look; with no book open it sets the starting look for books that haven't chosen one. The book still keeps plain bracketed text.\n- Make your own box: pick the colour, frame, corners, fill and letters.\n- In e-books a look can put the heading on its own line, so \"Level Up\" sits above \"You are now Level 5\". The Kindle preview shows it.\n- Copy for Royal Road has \"The look from my book\", which uses the look you chose.\n- Symbols in the boxes while you write. Off until you switch them on. Choose the symbol for each kind of message, and a message that names a skill from one of your skill trees uses that skill's own symbol.\n- Other bracket styles can make a system message: \u3010 \u3011, \u300a \u300b, \u300c \u300d, < >, { }, \u00ab \u00bb and \u27e6 \u27e7. Tick the ones each book uses.\n- Scene break pictures: choose one of 20 built-in ornaments, or a picture of your own, in Preview (Paperback and Kindle). It replaces the characters in the print book and the e-book; your chapters keep their * * * as typed.\n- Chapter header pictures: the same choice for a picture above each chapter's heading.\n- Copy for Royal Road: paste a link to your scene break picture and your header picture once per book, and every scene break goes across as that picture.\n- iPhone: tapping a result in Search & word analysis now opens the page and goes straight to the word, marked in yellow for a few seconds. It used to open the chapter behind the chapter list, so nothing seemed to happen.\n- Search & word analysis: the word you go to is marked in yellow on every device.\n- iPhone and iPad: the cursor no longer sits below the line, and selecting text shows the normal handles and blue highlight again. These devices now always use their own cursor; a cursor style chosen in Settings is used on a computer.";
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
