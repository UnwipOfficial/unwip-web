// Unwip - three small marks on each book's card on the main screen (owner, 23 Dec): is this book synced to a service,
// does it have a backup, is a copy on this device. Green when yes, grey when no; a book that is only on this device
// with no backup gets an amber device mark. Hover, or tap the marks, for the same in words. Reads only: the place the
// book list already reports, and the list of the book's automatic backups, fetched as its card comes into view.
window.UnwipCardMarks = (function () {
  'use strict';
  const U = window.__unwip, api = U.api, esc = U.esc;
  const svg = d => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const PIC = {
    cloud: svg('<path d="M7 18h10a4 4 0 0 0 .6-7.950A6 6 0 0 0 6.100 9.200 4.400 4.400 0 0 0 7 18z"/>'),
    box: svg('<rect x="3" y="4.500" width="18" height="4.500" rx="1.200"/><path d="M5 9v9.200A1.800 1.800 0 0 0 6.800 20h10.400a1.800 1.800 0 0 0 1.800-1.800V9"/><path d="M9.800 13h4.400"/>'),
    device: svg('<rect x="3" y="4.500" width="18" height="12" rx="1.600"/><path d="M8.500 20h7M12 16.500V20"/>')
  };
  // a place Unwip knows is carried to other devices; any other folder might be, but Unwip can't tell
  const SERVICE = /dropbox|onedrive|google drive|icloud|your server|nextcloud|owncloud|syncthing/i;
  const here = () => { try { return U.hereName ? U.hereName() : 'this device'; } catch { return 'this device'; } };
  const when = stamp => { const d = new Date(String(stamp).slice(0, 10) + 'T' + String(stamp).slice(11, 19).replace(/-/g, ':') + 'Z'); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
  const backups = new Map();   // slug -> { stamp } (or { stamp: null }), for this visit to the main screen
  function words(p, b) {
    const place = p.place || '', synced = SERVICE.test(place);
    return [synced ? `Synced: ${place}` : /^This /.test(place) || !place ? 'Not synced to a service' : `Kept in ${place}: Unwip can’t tell if that folder is synced`,
      !b ? 'Backup: checking…' : b.stamp ? `Backup: ${when(b.stamp)}` : 'No backup yet',
      `A copy is on ${here()}`];
  }
  function draw(el, p) {
    const b = backups.get(p.slug), synced = SERVICE.test(p.place || ''), has = !!(b && b.stamp), alone = !synced && b && !has;
    const w = words(p, b);
    el.innerHTML = `<span class="${synced ? 'on' : 'off'}" title="${esc(w[0])}">${PIC.cloud}</span><span class="${has ? 'on' : 'off'}" title="${esc(w[1])}">${PIC.box}</span><span class="${alone ? 'warn' : 'on'}" title="${esc(alone ? w[2] + ', and nowhere else' : w[2])}">${PIC.device}</span>`;
    el.setAttribute('aria-label', w.join('. '));
    el.onclick = e => { e.stopPropagation(); U.toast(w.map(esc).join('<br>') + (alone ? '<br>This is the only copy.' : ''), alone ? 'warn' : '', 6000); };
  }
  let seen = null;
  const watch = () => seen || (seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(list => { for (const x of list) if (x.isIntersecting) { seen.unobserve(x.target); load(x.target); } }, { rootMargin: '200px' }));
  async function load(el) {
    const p = el.__p; if (!p) return;
    if (!backups.has(p.slug)) { let stamp = null; try { const l = await api.backupList(p.slug); stamp = (l[0] && l[0].stamp) || null; } catch {} backups.set(p.slug, { stamp }); }
    if (el.isConnected) draw(el, p);
  }
  // called by app.js for each card as the main screen is drawn
  function add(card, p) {
    if (!card || !p || p.damaged) return;
    const el = document.createElement('span'); el.className = 'pc-marks'; el.__p = p; card.appendChild(el); draw(el, p);
    const io = watch(); if (io) io.observe(el); else load(el);
  }
  // a backup made or a book changed since: ask again next time the main screen is drawn
  U.on && U.on('project', () => backups.clear());
  return { add };
})();
