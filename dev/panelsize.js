// Drag the binder or the right-hand panel (comments, Revise) wider or narrower (owner, 5 Dec). Computers only: the PC
// and Mac app, and the web version on a computer; never on an iPhone or iPad, or a narrow window. Double-click an edge to
// put it back. The sizes are kept on this device only (not shared), for every book. The page always keeps at least
// PAGE_MIN px: a panel stops growing before it squeezes the page.
window.UnwipPanels = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const root = document.documentElement;
  const KEY = 'unwip-panels';
  const LIM = { binder: [200, 480, 270], right: [260, 560, 340] };   // min, max, the usual width
  const PAGE_MIN = 420;
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const put = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
  let saved = get();

  // a computer: not an iPhone, iPad or Android, a mouse or trackpad that can hover, and a window wide enough
  const touchDevice = () => U.api && U.api.web && (/iPad|iPhone|Android/i.test((U.S && U.S.device) || navigator.userAgent) || (window.matchMedia && matchMedia('(hover: none)').matches));
  const desk = () => !touchDevice() && innerWidth >= 900;

  const shown = el => el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';
  const rightPanels = () => [...document.querySelectorAll('.main .revise-panel:not(.pl-side)')];
  const widthOf = which => which === 'binder' ? (shown(document.getElementById('binder')) ? document.getElementById('binder').offsetWidth : 0)
    : Math.max(0, ...rightPanels().filter(shown).map(p => p.offsetWidth));
  // the widest a panel may be right now: its own limit, and room for the page
  const maxFor = which => Math.max(LIM[which][0], Math.min(LIM[which][1], innerWidth - PAGE_MIN - widthOf(which === 'binder' ? 'right' : 'binder')));
  const clamp = (which, w) => Math.round(Math.max(LIM[which][0], Math.min(maxFor(which), w)));

  function apply() {
    const on = desk();
    root.classList.toggle('pw-desk', on);
    for (const [which, v] of [['binder', '--binder-w'], ['right', '--rpanel-w']]) {
      if (on && saved[which]) root.style.setProperty(v, clamp(which, saved[which]) + 'px'); else root.style.removeProperty(v);
    }
    if (on) edges();
  }

  // the drag edges: one on the binder's right side, one on each right-hand panel's left side
  function edges() {
    const add = (panel, which) => {
      if (!panel || panel.querySelector(':scope > .pw-edge')) return;
      const e = document.createElement('div'); e.className = 'pw-edge pw-' + (which === 'binder' ? 'l' : 'r');
      e.title = 'Drag to make it wider or narrower. Double-click to put it back.';
      e.setAttribute('role', 'separator'); e.setAttribute('aria-orientation', 'vertical');
      e.addEventListener('pointerdown', ev => drag(ev, which, panel, e));
      e.addEventListener('dblclick', () => { delete saved[which]; put(saved); apply(); });
      panel.appendChild(e);
    };
    add(document.getElementById('binder'), 'binder');
    for (const p of rightPanels()) add(p, 'right');
  }
  function drag(ev, which, panel, edge) {
    if (ev.button !== 0 || !desk()) return;
    ev.preventDefault();
    const x0 = ev.clientX, w0 = panel.offsetWidth, v = which === 'binder' ? '--binder-w' : '--rpanel-w';
    try { edge.setPointerCapture(ev.pointerId); } catch {}
    root.classList.add('pw-dragging'); edge.classList.add('on');
    let w = w0;
    const moveTo = e => { w = clamp(which, which === 'binder' ? w0 + (e.clientX - x0) : w0 - (e.clientX - x0)); root.style.setProperty(v, w + 'px'); };
    const up = () => {
      edge.removeEventListener('pointermove', moveTo); edge.removeEventListener('pointerup', up); edge.removeEventListener('pointercancel', up);
      root.classList.remove('pw-dragging'); edge.classList.remove('on');
      if (w !== w0) { saved[which] = w; put(saved); }
    };
    edge.addEventListener('pointermove', moveTo); edge.addEventListener('pointerup', up); edge.addEventListener('pointercancel', up);
  }

  apply();
  let t = null; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(apply, 120); });
  // panels that open later (comments, Revise) get their edge when a book opens or a panel appears
  if (U.on) { U.on('project', () => setTimeout(apply, 50)); U.on('view', () => setTimeout(apply, 50)); }
  new MutationObserver(() => { if (desk() && rightPanels().some(p => !p.querySelector(':scope > .pw-edge'))) edges(); })
    .observe(document.querySelector('.main') || document.body, { childList: true });

  return { apply, reset: () => { saved = {}; put(saved); apply(); }, get sizes() { return { ...saved }; }, LIM, PAGE_MIN };
})();
