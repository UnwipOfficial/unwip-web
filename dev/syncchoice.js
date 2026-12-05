// Which sync service this device uses (docs/SERVER-SYNC-PLAN.md). One at a time (owner, 5 Dec): Dropbox, or later the
// person's own server (Nextcloud or WebDAV). Until the server option is built, service() is always Dropbox, so every
// place that asks gets exactly what it got before. On the PC there's no web sync, so service() is undefined and the
// callers carry on as they always have.
// Callers that only need "sync first" or "hold syncing" ask here; the Dropbox card, sign-in and import stay Dropbox's own.
(function () {
  const service = () => window.UnwipDropbox;
  // which one is connected right now ('dropbox' or null)
  const active = () => { const s = service(); try { return s && s.connected && s.connected() ? 'dropbox' : null; } catch { return null; } };
  // the one-at-a-time rule: a second service can't be connected while another is
  const canConnect = which => { const a = active(); return !a || a === which; };
  window.UnwipSyncChoice = { service, active, canConnect };
})();
