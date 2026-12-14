// Which sync service this device uses (docs/SERVER-SYNC-PLAN.md). One at a time (owner, 5 Dec): Dropbox, or later the
// person's own server (Nextcloud or WebDAV). service() is your server when that's connected, Dropbox otherwise. On
// the PC there's no web sync, so service() is undefined and the callers carry on as they always have.
// Callers that only need "sync first" or "hold syncing" ask here; the Dropbox card, sign-in and import stay Dropbox's own.
(function () {
  const service = () => { const v = window.UnwipServer; try { if (v && v.connected()) return v; } catch {} return window.UnwipDropbox; };
  // which one is connected right now ('dropbox', 'server' or null)
  const active = () => {
    try { const d = window.UnwipDropbox; if (d && d.connected && d.connected()) return 'dropbox'; } catch {}
    try { const v = window.UnwipServer; if (v && v.connected()) return 'server'; } catch {}   // serversync.js (step 3: connecting only)
    return null;
  };
  // the one-at-a-time rule: a second service can't be connected while another is
  const canConnect = which => { const a = active(); return !a || a === which; };
  window.UnwipSyncChoice = { service, active, canConnect };
})();
