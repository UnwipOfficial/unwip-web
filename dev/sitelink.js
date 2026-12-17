// Unwip - "‹ Website" on the main screen of the web version (owner, 17 Dec). Web build only (tools/web-build.py).
// Someone who opened Unwip in a browser tab at unwip.app had no way back to the website. A small button at the top
// of the main screen goes to unwip.app/get/. Only in a normal browser tab on unwip.app: never in the PC/Mac app, the
// Home Screen app, the iPhone/iPad app or Unwip Dev. It only adds a link; it changes nothing else.
(function () {
  'use strict';
  try {
    const test = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && window.__UNWIP_SITELINK_TEST;
    if (!test && !/^(www\.)?unwip\.app$/.test(location.hostname)) return;
    if (!window.folio || !window.folio.web) return;
    if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return;
    const add = () => {
      const brand = document.querySelector('#library .lib-head .brand');
      if (!brand || document.getElementById('site-link')) return;
      const a = document.createElement('a');
      a.id = 'site-link'; a.className = 'site-link'; a.href = '/get/'; a.textContent = '‹ Website';
      a.title = 'Back to the Unwip website';
      brand.parentNode.insertBefore(a, brand);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  } catch {}
})();
