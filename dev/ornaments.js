// Unwip - pictures for scene breaks and chapter headers (owner, 21 Dec).
// A book's design (project.design, typeset.js) can name a picture for scene breaks (sceneImg) and one for the top of each
// chapter (headImg). The value is '' (none), 'orn:<key>' (a built-in ornament, ornaments-data.js: public domain drawings)
// or a small picture of the writer's own, kept as a data: address. It is used by the print layout (typeset.js), the EPUB
// (epub.js, as a PNG file) and the Kindle preview (app.js). Royal Road can't take a pasted picture, so the Royal Road
// copy uses a link the writer pastes once (royalroad.js).
window.UnwipOrnaments = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const D = () => window.UnwipOrnamentData || {};
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const isData = v => /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(v || '');
  const keyOf = v => { const m = /^orn:([a-z0-9]+)$/.exec(v || ''); return m && D()[m[1]] ? m[1] : ''; };
  const valid = v => !!(keyOf(v) || isData(v));
  const list = () => Object.entries(D()).map(([key, o]) => ({ key, name: o[0], aspect: o[1] }));
  // a picture address for <img>: the ornament as SVG, or the writer's own picture as it is
  const url = v => { const k = keyOf(v); return k ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(D()[k][2]) : (isData(v) ? v : ''); };
  const label = v => { const k = keyOf(v); return k ? D()[k][0] : (isData(v) ? 'Your own picture' : 'None'); };

  // ---- PNG copies for the EPUB (e-readers are surest with PNG): made once, kept for the session
  const PNG = new Map();   // value -> { png, aspect }
  const load = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('picture')); im.src = src; });
  async function ready(values) {
    for (const v of values || []) {
      if (!valid(v) || PNG.has(v)) continue;
      try {
        const k = keyOf(v), im = await load(url(v));
        const aspect = k ? D()[k][1] : (im.naturalWidth / Math.max(1, im.naturalHeight));
        if (!k && /^data:image\/png/i.test(v)) { PNG.set(v, { png: v, aspect }); continue; }
        const w = k ? 1200 : Math.min(1200, im.naturalWidth), h = Math.max(1, Math.round(w / aspect));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
        if (!k) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
        g.drawImage(im, 0, 0, w, h);
        PNG.set(v, { png: c.toDataURL('image/png'), aspect });
      } catch {}
    }
    return true;
  }
  const png = v => (PNG.get(v) || {}).png || '';
  const aspect = v => { const k = keyOf(v); return k ? D()[k][1] : ((PNG.get(v) || {}).aspect || 4); };
  // how wide it sits in an e-book, as a share of the line: long thin rules wider, squarer drawings narrower
  const ebookWidth = (v, head) => Math.round(Math.max(head ? 30 : 16, Math.min(head ? 70 : 46, aspect(v) * (head ? 9 : 5))));

  // ---- the writer's own picture: made small before it is kept (it travels inside the book's file)
  const MAX_W = 700, MAX_LEN = 160000;
  async function fromFile(file) {
    if (!file || !/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type)) throw new Error('That isn’t a picture Unwip can use here (PNG, JPEG, GIF or WebP).');
    if (file.type === 'image/svg+xml') throw new Error('SVG files can’t be used here. Save it as a PNG first.');
    const raw = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Couldn’t read that file.')); r.readAsDataURL(file); });
    const im = await load(raw);
    let w = Math.min(MAX_W, im.naturalWidth), out = '';
    for (let i = 0; i < 5; i++) {
      const h = Math.max(1, Math.round(w * im.naturalHeight / im.naturalWidth));
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
      out = c.toDataURL('image/png');
      if (out.length <= MAX_LEN) return out;
      const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      out = c.toDataURL('image/jpeg', 0.85);
      if (out.length <= MAX_LEN) return out;
      w = Math.round(w * 0.7);
    }
    throw new Error('That picture is too detailed to keep inside the book. Try a simpler or smaller one.');
  }

  // ---- the picker. Resolves to '' (none), 'orn:key', a data: address, or undefined when closed without choosing.
  function pick(o = {}) {
    return new Promise(done => {
      const body = document.createElement('div'); body.className = 'orn-pick';
      let chosen;
      const draw = () => {
        body.innerHTML = `<p class="hint">${esc(o.hint || '')}</p>
          <div class="orn-grid"><button type="button" class="orn-cell ${!valid(o.current) ? 'on' : ''}" data-v=""><span class="orn-none">No picture</span><small>${esc(o.noneLabel || 'Use the characters')}</small></button>
          ${isData(o.current) ? `<button type="button" class="orn-cell on" data-v="${esc(o.current)}"><img src="${esc(o.current)}" alt=""><small>Your own picture</small></button>` : ''}
          ${list().map(x => `<button type="button" class="orn-cell ${o.current === 'orn:' + x.key ? 'on' : ''}" data-v="orn:${x.key}"><img src="${esc(url('orn:' + x.key))}" alt=""><small>${esc(x.name)}</small></button>`).join('')}</div>
          <div class="orn-own"><button type="button" class="btn" data-own>Use a picture of your own…</button><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden><span class="hint">Simple black artwork on a clear or white background prints best. It is made small and kept inside the book.</span></div>
          <p class="hint">The built-in ornaments are public domain drawings (freesvg.org, CC0). No credit is needed in your book.</p>`;
        body.querySelectorAll('.orn-cell').forEach(b => b.onclick = () => { chosen = b.dataset.v; close(); });
        const inp = body.querySelector('input[type=file]');
        body.querySelector('[data-own]').onclick = () => inp.click();
        inp.onchange = async () => { try { chosen = await fromFile(inp.files[0]); close(); } catch (e) { U.toast(esc(String(e.message || e)), 'warn', 7000); } };
      };
      const close = () => { const m = body.closest('.modal-back'); if (m) { const x = m.querySelector('.m-foot .btn'); if (x) x.click(); else m.remove(); } };
      draw();
      U.modal({ title: o.title || 'Pick a picture', body, wide: true, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }] }).then(() => done(chosen));
    });
  }
  // ---- Word export and Copy for Docs (owner, 21 Dec): the same pictures, put into the blocks those exports are made
  // from. A scene break's characters become the picture (`scenePic`, so the next paragraph isn't indented); a chapter
  // heading (h1) gets the header picture on a line above its words, inside the heading, so page breaks stay as they were.
  // Standard manuscript format keeps the characters (it asks for #), so callers leave it out there.
  async function intoBlocks(blocks, design) {
    const d = design || (U.S.project && U.S.project.design) || {};
    const sv = valid(d.sceneImg) ? d.sceneImg : '', hv = valid(d.headImg) ? d.headImg : '';
    if (!sv && !hv) return blocks;
    await ready([sv, hv]);
    const run = (v, head) => { const p = png(v); if (!p) return null; const pct = ebookWidth(v, head); return { img: p, pct, w: 1000, h: Math.max(1, Math.round(1000 / aspect(v))) }; };
    const SB = window.FolioClip && window.FolioClip.SCENE_BREAK;
    return blocks.map(b => {
      if (!b || !Array.isArray(b.runs)) return b;
      const text = b.runs.map(r => r.br ? '' : (r.text || '')).join('');
      if (sv && SB && b.tag === 'p' && text.trim() && SB.test(text) && !b.runs.some(r => r.img)) { const r = run(sv, false); if (r) return Object.assign({}, b, { runs: [r], align: 'center', scenePic: true }); }
      if (hv && b.tag === 'h1' && text.trim()) { const r = run(hv, true); if (r) return Object.assign({}, b, { runs: [r, { br: true }, ...b.runs] }); }
      return b;
    });
  }
  // keep the open book's pictures ready, so an export that can't wait (docx.js is not async) still finds them
  U.on('project', () => { try { const d = (U.S.project && U.S.project.design) || {}; ready([d.sceneImg, d.headImg]); } catch {} });
  return { list, url, label, valid, keyOf, isData, ready, png, aspect, ebookWidth, fromFile, pick, intoBlocks };
})();
