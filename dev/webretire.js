// Unwip - the web version's retirement (docs/IOS-PLAN.md, owner 15 Dec). Web build only (tools/web-build.py).
// The web version was only ever for iPhone and iPad, which get the App Store app. From the day that app is out:
//   month 1   everything works, with a notice on the main screen: the App Store app is out, and (if this device
//             doesn't sync) "Save everything to a file" in one tap
//   month 2   read and export only (licence.js pauses new writing, the same gentle lock as the end of a trial)
//   after     a closing screen: the books are still in this browser, so it keeps "Save everything to a file", and
//             points to the App Store app and the downloads. Nothing is ever deleted.
// Switched off until APP_STORE_DAY is set (the day the App Store app is out), so nothing changes for anyone yet.
window.UnwipWebRetire = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { S, api, esc } = U;
  let APP_STORE_DAY = null;          // e.g. '2027-01-25': the day the App Store app is out. null = off
  let APP_STORE_URL = '';            // the App Store link, set with the day
  const GET_URL = 'https://unwip.app/get/';
  const READ_ONLY_AFTER = 30, CLOSE_AFTER = 60;   // days
  // the checks' own dates, only on a page served from this machine
  try { const t = window.__UNWIP_RETIRE_TEST; if (t && /^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { APP_STORE_DAY = t.day; APP_STORE_URL = t.url || ''; } } catch {}
  if (!api || !api.web) return { phase: () => 'off', readOnly: () => false };

  const start = () => APP_STORE_DAY ? new Date(APP_STORE_DAY + 'T00:00:00') : null;
  const daysIn = () => { const s = start(); return s ? Math.floor((Date.now() - s) / 864e5) : -1; };
  function phase() { const d = daysIn(); return d < 0 ? 'off' : d < READ_ONLY_AFTER ? 'notice' : d < CLOSE_AFTER ? 'readonly' : 'closed'; }
  const on = (n) => { const d = new Date(start().getTime() + n * 864e5); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' }); };
  const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && 'ontouchend' in document);
  const synced = () => { try { return !!(window.UnwipSyncChoice && window.UnwipSyncChoice.active()); } catch { return false; } };

  async function saveAll(btn) {
    try {
      if (btn) btn.disabled = true;
      const r = await api.backupAllExport();
      if (r === null) U.toast('There are no books in this browser to save.');
      else if (r !== false) { if (btn) btn.textContent = 'Saved ✓'; try { localStorage.setItem('unwip-backupfile', String(Date.now())); } catch {} }
    } catch (e) { U.toast('Couldn’t save the file: ' + esc(String(e.message || e)), 'warn'); }
    finally { if (btn) btn.disabled = false; }
  }
  const getApp = () => ios() && APP_STORE_URL ? `<a class="btn small primary" href="${esc(APP_STORE_URL)}" target="_blank" rel="noopener">Get the App Store app</a>` : `<a class="btn small primary" href="${GET_URL}" target="_blank" rel="noopener">Get Unwip</a>`;
  const saveBtn = big => `<button class="btn ${big ? '' : 'small'}" type="button" data-save>Save everything to a file</button>`;
  const syncLine = () => synced() ? ' Your books are also in your sync service, so the app picks them up once you connect it there.' : '';

  // the notice on the main screen (month 1: hide it for a week; month 2: always there)
  function banner() {
    const p = phase(), home = document.getElementById('write-home');
    let b = document.getElementById('wr-banner');
    let quiet = 0; try { quiet = +localStorage.getItem('unwip-retire-quiet') || 0; } catch {}
    const show = home && (p === 'readonly' || (p === 'notice' && Date.now() - quiet > 7 * 864e5));
    if (!show) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'wr-banner'; b.className = 'sf-banner wr-banner'; home.prepend(b); }
    const what = p === 'notice'
      ? `<b>Unwip is now in the App Store.</b> This web version keeps working until ${on(READ_ONLY_AFTER)}, then it’s read-only until it closes on ${on(CLOSE_AFTER)}.${syncLine()}`
      : `<b>This web version is now read-only.</b> Your books are all here to read and export. It closes on ${on(CLOSE_AFTER)}.${syncLine()}`;
    b.innerHTML = `<span>${what}</span>${getApp()}${saveBtn(false)}${p === 'notice' ? '<button class="gs-x" type="button" aria-label="Hide for a week" data-x>×</button>' : ''}`;
    b.querySelector('[data-save]').onclick = e => saveAll(e.currentTarget);
    const x = b.querySelector('[data-x]'); if (x) x.onclick = () => { b.remove(); try { localStorage.setItem('unwip-retire-quiet', String(Date.now())); } catch {} };
  }
  // after month 2: the closing screen, over everything
  function closing() {
    if (phase() !== 'closed' || document.getElementById('wr-closed')) return;
    const w = document.createElement('div'); w.id = 'wr-closed'; w.className = 'wr-closed';
    w.innerHTML = `<div class="wr-card" role="dialog" aria-modal="true" aria-labelledby="wr-h">
      <h2 id="wr-h">Unwip’s web version has closed</h2>
      <p>Unwip now lives in the App Store, and on Windows, Mac and Linux. Your books are still saved in this browser: save them to a file before you go, then open that file in the app to bring them in.${syncLine()}</p>
      <div class="wr-acts">${saveBtn(true)}${getApp()}</div>
    </div>`;
    w.querySelector('[data-save]').onclick = e => saveAll(e.currentTarget);
    document.body.appendChild(w);
  }
  function apply() { banner(); closing(); if (window.UnwipLicence && window.UnwipLicence.refresh && phase() !== 'off') window.UnwipLicence.refresh(); }
  if (phase() !== 'off') {
    const lib = document.getElementById('library');
    if (lib) new MutationObserver(() => { if (!lib.classList.contains('hidden')) banner(); }).observe(lib, { attributes: true, attributeFilter: ['class'] });
    setTimeout(apply, 1500);
  }
  return {
    phase, readOnly: () => phase() === 'readonly' || phase() === 'closed', saveAll,
    // licence.js's bar and nudge use these while the web version is read-only
    barText: () => `<span><b>This web version is now read-only.</b> Your books are safe: you can still read, export and sync them. It closes on ${on(CLOSE_AFTER)}.</span>${getApp()}`,
    nudgeText: () => 'This web version is read-only now, so new writing is paused. Reading, exporting and saving everything still work.'
  };
})();
