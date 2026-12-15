// Unwip - pull down to sync (owner, 15 Dec 2026), on phones and iPads (web build only; touch screens only).
// On the main screen and the binder, pulling down from the very top syncs now, like refreshing in other apps. It does
// exactly what tapping the Sync pill does: the connected service's own sync (Dropbox or your own server, through
// syncchoice.js), so nothing about how syncing works changes. Never on the writing page itself (a pull while scrolling
// through a chapter would sync by accident). Nothing shows when no sync service is connected.
(function () {
  'use strict';
  const touch = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  if (!window.folio || !window.folio.web) return;
  const service = () => { try { const c = window.UnwipSyncChoice; const s = c && c.service(); return s && s.connected && s.connected() ? s : null; } catch { return null; } };
  const PULL = 70, MAX = 110;   // how far to pull before it syncs, and the most it moves (in pixels)
  let tip = null;
  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div'); tip.id = 'pull-sync'; tip.className = 'pull-sync'; tip.setAttribute('aria-hidden', 'true');
    tip.innerHTML = '<span class="ps-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg></span><span class="ps-t"></span>';
    document.body.appendChild(tip);
    return tip;
  }
  const ICON = { pull: '<path d="M12 5v14M6 13l6 6 6-6"/>', go: '<path d="M12 3a9 9 0 1 0 9 9"/>', done: '<path d="M5 12.5l4.5 4.5L19 7"/>', bad: '<path d="M7 7l10 10M17 7L7 17"/>' };
  function show(dist, state, text) {
    const t = ensureTip();
    const svg = t.querySelector('svg'), want = ICON[state === 'ready' ? 'pull' : state] || ICON.pull;
    if (svg.innerHTML !== want) svg.innerHTML = want;
    t.className = 'pull-sync on ' + state;
    t.style.transform = `translate(-50%, ${Math.round(dist - 56)}px)`;
    t.querySelector('.ps-t').textContent = text;
  }
  function hide() { if (!tip) return; tip.className = 'pull-sync'; tip.style.transform = ''; }
  const busy = () => !!document.querySelector('.modal-back') || document.documentElement.classList.contains('bedit');
  let syncing = false;
  async function syncNow() {
    const s = service(); if (!s) { hide(); return; }
    syncing = true; show(PULL, 'go', 'Syncing…');
    try { await s.sync(); } catch {}
    syncing = false;
    const err = (() => { try { return s.lastError; } catch { return null; } })();
    show(PULL, err ? 'bad' : 'done', err ? 'Couldn’t sync: see the sync button' : 'Up to date');
    setTimeout(hide, 1100);
  }
  // one scroller: the main screen's list of books, or the binder
  function attach(el) {
    if (!el || el.__pull) return; el.__pull = true;
    let y0 = null, dist = 0;
    el.addEventListener('touchstart', e => {
      y0 = null; dist = 0;
      if (syncing || e.touches.length !== 1 || el.scrollTop > 0 || !touch() || busy() || !service()) return;
      if (el.offsetParent === null) return;   // hidden (another tab of the main screen)
      y0 = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (y0 == null) return;
      const dy = e.touches[0].clientY - y0;
      if (dy <= 0 || el.scrollTop > 0) { if (dist) hide(); y0 = dy < -10 ? null : y0; dist = 0; return; }
      dist = Math.min(MAX, dy * 0.55);   // a little resistance, like other apps
      if (dist < 12) return;
      show(dist, dist >= PULL ? 'ready' : 'pull', dist >= PULL ? 'Let go to sync' : 'Pull to sync');
    }, { passive: true });
    const end = () => {
      if (y0 == null) return;
      const go = dist >= PULL; y0 = null; dist = 0;
      if (go) syncNow(); else hide();
    };
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', () => { y0 = null; dist = 0; if (!syncing) hide(); }, { passive: true });
  }
  function hook() { attach(document.getElementById('write-home')); attach(document.getElementById('binder-tree')); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.UnwipPullSync = { hook, syncNow, get syncing() { return syncing; }, PULL };
})();
