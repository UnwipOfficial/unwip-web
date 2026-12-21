// Unwip - "Made by you": your own coats of arms, sigils, insignias and runes used inside other pieces and on maps
// (owner, 21 Dec). A use is a symbol key like any other: 'piece:<id>' (a coat of arms, sigil or insignia) or
// 'rune:<id>|<glyph>' (one rune of an alphabet). Nothing is copied: every use is drawn from the piece as it is now, so
// fixing a coat of arms in its maker changes it everywhere it's used ("linked").
// Rules that keep this safe:
//  - No loops. A piece is never offered inside a piece that it already holds (directly or through others); a save that
//    would make one takes the looping use out and says so; and drawing never goes into a piece it is already drawing,
//    so a loop made on two devices at once (each save fine on its own) draws an empty spot instead of hanging.
//  - A use is never dropped by itself. A piece that isn't here (deleted, or not synced to this device yet) draws a
//    dashed spot with a question mark; the use stays, so the piece comes back if it does.
//  - Credits carry through: a use counts the game-icons symbols inside the piece (UnwipSymbols.credit expands it).
window.UnwipPieces = (function () {
  const U = window.__unwip, B = window.UnwipBuild;
  const KINDS = [['arms', 'Your coats of arms'], ['sigil', 'Your sigils'], ['insignia', 'Your insignias']];
  const PIECE = new Set(KINDS.map(k => k[0]).concat(['runes']));
  const cache = new Map();   // id -> the whole piece, for every coat of arms, sigil, insignia and rune alphabet
  let loaded = false, loading = null, gen = 0;
  const urls = new Map();    // 'gen|id' -> its picture
  const stack = [];          // the pieces being drawn right now, outermost first (the loop guard while drawing)
  const is = k => typeof k === 'string' && (k.startsWith('piece:') || k.startsWith('rune:'));
  const baseOf = k => String(k).split('~')[0];    // the piece itself, without its frame
  const idOf = k => { k = baseOf(k); return k.startsWith('piece:') ? k.slice(6) : k.slice(5).split('|')[0]; };

  // ---- keeping the copy in memory up to date (pictures are drawn synchronously, so the pieces must be at hand)
  function load(force) {
    if (loaded && !force) return Promise.resolve();
    if (loading) return loading;
    loading = (async () => {
      try {
        const heads = (await B.refresh()) || [];
        for (const h of heads.filter(h => PIECE.has(h.kind))) {
          const have = cache.get(h.id);
          if (!have || (h.updated || 0) !== (have.updated || 0)) { const it = await B.get(h.id); if (it) cache.set(it.id, it); }
        }
        const ids = new Set(heads.map(h => h.id));
        for (const id of [...cache.keys()]) if (!ids.has(id)) cache.delete(id);   // deleted (here or on another device)
        loaded = true; gen++; urls.clear();
        try { U.emit('pieces'); } catch {}
      } finally { loading = null; }
    })();
    return loading;
  }
  // build.js calls these as pieces are saved and deleted here
  function saved(item) { if (!item || !PIECE.has(item.kind)) return; cache.set(item.id, JSON.parse(JSON.stringify(item))); gen++; urls.clear(); }
  function removed(id) { if (cache.delete(id)) { gen++; urls.clear(); } }

  // ---- what a piece holds
  function usesIn(item) {   // every use of another piece inside this one
    const out = new Set(), d = (item && item.data) || {};
    const walk = v => { if (typeof v === 'string') { if (is(v)) out.add(idOf(v)); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(d);
    if (item && item.kind === 'arms' && d.ref && d.ref.id) out.add(d.ref.id);   // the older way a coat of arms held a rune or sigil
    return out;
  }
  // does piece a hold piece b, directly or through others?
  function holds(a, b, seen = new Set()) {
    if (a === b) return true; if (seen.has(a)) return false; seen.add(a);
    const it = cache.get(a); if (!it) return false;
    for (const u of usesIn(it)) if (u === b || holds(u, b, seen)) return true;
    return false;
  }
  // the game-icons symbols inside a use (for the credit line), through every level
  function keysIn(key, seen = new Set()) {
    const id = idOf(key); if (seen.has(id)) return []; seen.add(id);
    const it = cache.get(id); if (!it) return [];
    const out = [];
    const walk = v => { if (typeof v === 'string') { if (is(v)) out.push(...keysIn(v, seen)); else if (window.UnwipSymbols && window.UnwipSymbols.get(v)) out.push(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(it.data || {});
    return out;
  }

  // ---- drawing a use: centred on 0,0 and about 84 across, like a library symbol (UnwipSymbols.g hands these over)
  const hole = why => `<g data-piece-${why}=""><rect x="-36" y="-36" width="72" height="72" rx="10" fill="none" stroke="#8a8478" stroke-width="3" stroke-dasharray="7 6"/>`
    + (why === 'loop' ? '' : '<path d="M-9 -12C-9 -24 9 -24 9 -12C9 -4 0 -4 0 4M0 14V16" fill="none" stroke="#8a8478" stroke-width="5" stroke-linecap="round"/>') + '</g>';
  function picture(key) {
    key = baseOf(key);
    const id = idOf(key), it = cache.get(id);
    if (!it) return null;
    const k = gen + '|' + key; if (urls.has(k)) return urls.get(k);
    let url = null;
    if (key.startsWith('rune:')) {
      const R = B.runes, A = Object.assign(R.blank(), it.data || {}), g = (A.glyphs || []).find(x => x.id === key.split('|')[1]) || (A.glyphs || []).find(x => (x.strokes || []).length);
      if (g) { const w = R.glyphW(A), h = R.glyphH(A); url = B.svgURL(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 ${w + 16} ${h + 16}" width="200" height="${Math.round(200 * (h + 16) / (w + 16))}">${R.glyphG({ ...A, width: Math.max(A.width, 4) }, g, '#2b2118')}</svg>`); }
    } else {
      const ed = B.editors[it.kind];
      if (ed && ed.thumb) url = ed.thumb(it);
    }
    urls.set(k, url); return url;
  }
  // ---- frames (owner, 21 Dec): a use can sit in a frame, stored in its key after a ~ ('piece:<id>~crest',
  // 'piece:<id>~seal.red.pressed'), so each placement has its own and the piece stays linked. The drawings are CC0
  // (frames-data.js). Each frame has a measured opening; the piece is fitted by its own outline (the shield, not the
  // whole picture) and centred in it, a little smaller where a shape sits awkwardly (FILL). Laid out on a 96 tile.
  const FRAMES = [['none', 'None'], ['pale', 'Pale outline'], ['seal', 'Wax seal'], ['crest', 'Crest frame'], ['standard', 'Standard'],
    ['scroll', 'Name scroll'], ['cartouche', 'Cartouche'], ['laurel', 'Laurel wreath'], ['oval', 'Leaf oval']];
  const WAX = { red: ['Red', '#9a1512', '#5e1410'], black: ['Black', '#18171c', '#101012'], green: ['Bottle green', '#1a4a29', '#0f2a17'],
    blue: ['Royal blue', '#183474', '#0d1f4a'], gold: ['Gold', '#9a7316', '#5a4008'], violet: ['Violet', '#4a1c63', '#2a0e3a'], bone: ['Bone', '#cfc4ab', '#8a806c'] };
  const FINISH = { pressed: 'Pressed in', gold: 'Gold', silver: 'Silver' };
  const FILL = { crest: { heater: 0.9, french: 0.9, kite: 0.88, banner: 0.9, lozenge: 0.88, round: 0.74, sigil: 0.74, insignia: 0.78, rune: 0.74 },
    laurel: { banner: 0.64, heater: 0.7, french: 0.7, kite: 0.7 }, oval: {}, cartouche: {}, standard: {} };
  const FILL_ALL = { laurel: 0.74, oval: 0.8, cartouche: 0.86, standard: 0.88 };
  const hexOK = h => /^[0-9a-f]{6}$/i.test(h || '');
  function frameOf(key) {
    const f = (String(key).split('~')[1] || '').split('.'), fr = FRAMES.some(x => x[0] === f[0]) ? f[0] : 'none';
    return { fr, wax: WAX[f[1]] || hexOK(f[1]) ? f[1] : 'red', fin: FINISH[f[2]] ? f[2] : 'pressed' };
  }
  function withFrame(key, f) {
    const b = baseOf(key); if (!f || !f.fr || f.fr === 'none') return b;
    return f.fr === 'seal' ? `${b}~seal.${f.wax || 'red'}.${f.fin || 'pressed'}` : `${b}~${f.fr}`;
  }
  const waxCols = w => { if (WAX[w]) return WAX[w].slice(1); const n = parseInt(w, 16), dk = v => Math.round(v * 0.6); return ['#' + w, '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => dk(v).toString(16).padStart(2, '0')).join('')]; };
  const F = () => window.UNWIP_FRAMES || {};
  const furls = new Map();
  function frameURL(name, wax) {
    const k = name + '|' + (wax || ''); if (furls.has(k)) return furls.get(k);
    const fr = F()[name]; if (!fr) return '';
    let svg = fr.svg;
    if (name === 'seal') { const [w, r] = waxCols(wax || 'red'); svg = svg.replace(/fill="maroon"/g, `fill="${w}"`).replace(/fill="#7a1a12"/g, `fill="${r}"`); }
    const u = 'data:image/svg+xml;base64,' + btoa(svg); furls.set(k, u); return u;
  }
  // the piece's picture as text, its size, and where its outline sits (fractions of the picture)
  const textOf = url => decodeURIComponent(url.slice(url.indexOf(',') + 1));
  const urlOf = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const vbOf = svg => { const m = /viewBox="([^"]*)"/.exec(svg); const v = m ? m[1].trim().split(/[\s,]+/).map(Number) : []; return v.length === 4 && v.every(Number.isFinite) && v[2] > 0 && v[3] > 0 ? v : [0, 0, 100, 100]; };
  function noBack(svg) {   // a backdrop the size of the whole picture (a sigil's parchment, an insignia's panel) goes inside a frame
    const [x, y, w, h] = vbOf(svg), num = (r, n) => { const m = new RegExp(`\\s${n}="([-\\d.]+)"`).exec(r); return m ? +m[1] : 0; };
    return svg.replace(/<rect\b[^>]*>/g, r => num(r, 'x') === x && num(r, 'y') === y && num(r, 'width') === w && num(r, 'height') === h ? r.replace(/\sfill="[^"]*"/, ' fill="none"') : r);
  }
  function flat(svg, ink) {   // one flat shape in one colour: no colours, glow or effects (a wax seal's impression)
    svg = svg.replace(/<filter\b[\s\S]*?<\/filter>/g, '').replace(/\s(filter|opacity|fill-opacity|stroke-opacity)="[^"]*"/g, '')
      .replace(/(<rect width="200" height="240" )fill="[^"]+"/g, '$1fill="none"')   // a coat of arms' field: the shield's outline and charges show
      .replace(/fill="(?!none)[^"]+"/g, `fill="${ink}"`).replace(/stroke="(?!none)[^"]+"/g, `stroke="${ink}"`)
      .replace(/<image\b/g, '<image filter="url(#uw-flat)"');   // pieces inside this one
    return svg.replace(/<svg\b[^>]*>/, m => `${m}<defs><filter id="uw-flat"><feFlood flood-color="${ink}"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>`);
  }
  function shapeOf(it) { return it.kind === 'arms' ? ((it.data && it.data.shape) || 'heater') : it.kind === 'runes' ? 'rune' : it.kind; }
  function outlineOf(it, vb) {   // [x0, y0, x1, y1] as fractions of the picture
    const [vx, vy, vw, vh] = vb, fr = b => [(b[0] - vx) / vw, (b[1] - vy) / vh, (b[2] - vx) / vw, (b[3] - vy) / vh];
    if (it.kind === 'arms' && B.editors.arms && B.editors.arms.outline) return fr(B.editors.arms.outline(it.data));
    if (it.kind === 'insignia') return [0.12, 25 / vh, 0.88, (vh - 25) / vh];
    if (it.kind === 'sigil') return [0.03, 0.03, 0.97, 0.97];
    return [0.04, 0.04, 0.96, 0.96];
  }
  const n1 = v => Math.round(v * 100) / 100;
  // the piece fitted by its outline into win (x0, y0, x1, y1 on the tile) times fill, its outline centred in win
  function fit(src, asp, bb, win, fill, extra = '', dy = 0) {
    const ww = (win[2] - win[0]) * fill, wh = (win[3] - win[1]) * fill;
    const s = Math.min(ww / Math.max(0.01, bb[2] - bb[0]), wh / Math.max(0.01, (bb[3] - bb[1]) * asp));
    const x = (win[0] + win[2]) / 2 - (bb[0] + bb[2]) / 2 * s, y = (win[1] + win[3]) / 2 - (bb[1] + bb[3]) / 2 * s * asp + dy;
    return `<image href="${src}" x="${n1(x)}" y="${n1(y)}" width="${n1(s)}" height="${n1(s * asp)}" preserveAspectRatio="none"${extra}/>`;
  }
  const PALE = '<filter id="uw-pale" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.4" result="d"/><feGaussianBlur in="d" stdDeviation=".7" result="b"/><feFlood flood-color="#fbf5e6"/><feComposite in2="b" operator="in" result="h"/><feMerge><feMergeNode in="h"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
  const halo = ' filter="url(#uw-pale)"';
  function fimg(name, x, w, y, wax) {   // a frame drawn w wide at x, y on the tile; returns [markup, height]
    const fr = F()[name]; if (!fr) return ['', 0];
    const h = w * fr.h / fr.w;
    return [`<image href="${frameURL(name, wax)}" x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" preserveAspectRatio="none"${name === 'seal' ? '' : halo}/>`, h];
  }
  const GONF = '<g transform="translate(9 1) scale(.78)"><line x1="50" y1="2" x2="50" y2="119" stroke="#2b2118" stroke-width="2.4"/><line x1="14" y1="13" x2="86" y2="13" stroke="#2b2118" stroke-width="2.6" stroke-linecap="round"/>'
    + '<circle cx="14" cy="13" r="3" fill="#2b2118"/><circle cx="86" cy="13" r="3" fill="#2b2118"/><circle cx="50" cy="3" r="3" fill="#2b2118"/>'
    + '<path d="M22 13H78V90L64 104L57 96L50 106L43 96L36 104L22 90Z" fill="#f3e8cc" stroke="#2b2118" stroke-width="2" stroke-linejoin="round"/></g>';
  function framed(key, url, f) {
    const it = cache.get(idOf(key)), shape = shapeOf(it);
    let svg = noBack(textOf(url));
    const vb = vbOf(svg), asp = vb[3] / vb[2], bb = outlineOf(it, vb), src = urlOf(svg);
    const fill = (FILL[f.fr] && FILL[f.fr][shape]) || FILL_ALL[f.fr] || 1;
    let out = '';
    if (f.fr === 'pale') out = fit(src, asp, bb, [6, 6, 90, 90], 1, halo);
    else if (f.fr === 'seal') {
      const w = 70, sh = w * (F().seal ? F().seal.h / F().seal.w : 1.378), x0 = 48 - 0.4925 * w, y0 = 48 - 0.36 * sh, d = (0.917 - 0.068) * w * 0.6;
      const win = [48 - d / 2, 48 - d / 2, 48 + d / 2, 48 + d / 2];
      const [lo, hi] = f.fin === 'gold' ? ['#3a2a06', '#dcb04a'] : f.fin === 'silver' ? ['#2a2c30', '#d3d7dd'] : ['#ffffff', '#000000'];
      const [loA, hiA] = f.fin === 'pressed' ? [0.22, 0.45] : [0.5, 1];
      out = fimg('seal', x0, w, y0, f.wax)[0] + fit(urlOf(flat(svg, lo)), asp, bb, win, 1, ` opacity="${loA}"`, 1) + fit(urlOf(flat(svg, hi)), asp, bb, win, 1, ` opacity="${hiA}"`);
    } else if (f.fr === 'standard') {
      const X = v => 9 + v * 0.78, Y = v => 1 + v * 0.78;
      out = `<g${halo}>${GONF}</g>` + fit(src, asp, bb, [X(24), Y(17), X(76), Y(86)], fill);
    } else if (f.fr === 'scroll') {
      const [im, h] = fimg('scroll', 3, 90, 52), t = U.esc(String(it.title || '').toUpperCase().slice(0, 18)), fs = n1(Math.max(5, Math.min(10, 44 / Math.max(1, t.length * 0.66))));
      out = fit(src, asp, bb, [26, 6, 70, 54], 1) + im
        + `<text x="48" y="${n1(52 + 0.919 * h - 4)}" text-anchor="middle" dominant-baseline="central" font-family="Bookhaven, Georgia, serif" font-size="${fs}" font-weight="600" letter-spacing="${n1(fs / 10)}" fill="#3b2d1d" stroke="#fbf5e6" stroke-width="1.6" paint-order="stroke">${t}</text>`;
    } else {
      const P = { crest: [90, [0.197, 0.205, 0.802, 0.855]], cartouche: [90, [0.352, 0.107, 0.652, 0.833]], laurel: [86, [0.1058, 0.0434, 0.892, 0.9566]] }[f.fr];
      const fr = F()[f.fr]; if (!fr) return fit(src, asp, bb, [6, 6, 90, 90], 1);
      let w, hole;
      if (P) [w, hole] = P; else { w = 88 * fr.w / fr.h; hole = [0.083, 0.06, 0.917, 0.868]; }   // the leaf oval: 88 tall
      const h = w * fr.h / fr.w, x0 = 48 - w / 2, y0 = 48 - h / 2;
      out = fimg(f.fr, x0, w, y0)[0] + fit(src, asp, bb, [x0 + hole[0] * w, y0 + hole[1] * h, x0 + hole[2] * w, y0 + hole[3] * h], fill);
    }
    return `<g transform="translate(-42 -42) scale(.875)"><defs>${PALE}</defs>${out}</g>`;
  }
  // a row of frame choices (the symbol chooser and the map's emblem tool). f: { fr, wax, fin }; onChange(f)
  function frameBar(f, onChange) {
    const el = document.createElement('div'); el.className = 'pc-frames';
    const draw = () => {
      el.innerHTML = `<div class="pc-row"><span class="pc-lab">Frame</span>${FRAMES.map(([k, n]) => `<button type="button" class="chip pc-fr ${f.fr === k ? 'on' : ''}" data-fr="${k}">${n}</button>`).join('')}</div>`
        + (f.fr === 'seal' ? `<div class="pc-row"><span class="pc-lab">Wax</span>${Object.entries(WAX).map(([k, [n, c]]) => `<button type="button" class="pc-wax ${f.wax === k ? 'on' : ''}" data-wax="${k}" title="${n}" aria-label="${n}" style="background:${c}"></button>`).join('')}`
          + `<label class="pc-wax pc-dial ${hexOK(f.wax) ? 'on' : ''}" title="Any colour" style="${hexOK(f.wax) ? `background:#${f.wax}` : ''}"><input type="color" value="${hexOK(f.wax) ? '#' + f.wax : '#9a1512'}" aria-label="Any wax colour"></label>`
          + `<span class="pc-lab">Piece</span>${Object.entries(FINISH).map(([k, n]) => `<button type="button" class="chip pc-fin ${f.fin === k ? 'on' : ''}" data-fin="${k}">${n}</button>`).join('')}</div>` : '');
      el.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { f = { ...f, fr: b.dataset.fr }; draw(); onChange(f); });
      el.querySelectorAll('[data-wax]').forEach(b => b.onclick = () => { f = { ...f, wax: b.dataset.wax }; draw(); onChange(f); });
      el.querySelectorAll('[data-fin]').forEach(b => b.onclick = () => { f = { ...f, fin: b.dataset.fin }; draw(); onChange(f); });
      const dial = el.querySelector('input[type=color]'); if (dial) dial.onchange = () => { f = { ...f, wax: dial.value.slice(1).toLowerCase() }; draw(); onChange(f); };
    };
    draw(); return el;
  }
  function g(key) {
    if (!is(key)) return '';
    const id = idOf(key);
    if (stack.includes(id)) return hole('loop');
    if (!cache.has(id)) return hole(loaded ? 'gone' : 'wait');
    stack.push(id);
    try {
      const url = picture(key); if (!url) return hole('gone');
      const f = frameOf(key);
      return f.fr === 'none' ? `<image href="${url}" x="-42" y="-42" width="84" height="84" preserveAspectRatio="xMidYMid meet"/>` : framed(key, url, f);
    }
    catch { return hole('gone'); }
    finally { stack.pop(); }
  }
  function get(key) {
    if (!is(key)) return null;
    const it = cache.get(idOf(key)); if (!it) return { label: 'Missing piece', section: 'mine', b1: 'device', b2: 'devices', box: 0, mine: true, missing: true };
    let label = it.title || 'Untitled';
    if (key.startsWith('rune:')) { const gl = ((it.data && it.data.glyphs) || []).find(x => x.id === baseOf(key).split('|')[1]); label = `${it.title}: ${gl ? (gl.name || (gl.key || '').toUpperCase()) : 'rune'}`; }
    return { label, section: 'mine', b1: label, b2: label, box: 0, mine: true };
  }

  // ---- the "Made by you" lists in the symbol chooser, for a piece being made (forId; null on a map)
  function cats(forId, f) {   // f: a frame to show the pictures in (the chooser's Frame row)
    const ic = key => `<svg viewBox="-50 -50 100 100" width="34" height="34">${g(f ? withFrame(key, f) : key)}</svg>`;
    if (!loaded) { load(); return []; }
    const all = [...cache.values()], out = [];
    let left = 0;
    for (const [kind, name] of KINDS) {
      const items = [];
      for (const it of all.filter(x => x.kind === kind)) {
        if (forId && (it.id === forId || holds(it.id, forId))) { if (it.id !== forId) left++; continue; }   // it holds this one: a loop
        const key = 'piece:' + it.id;
        items.push({ key, title: it.title || 'Untitled', words: `${it.title || ''} ${name.replace('Your ', '')}`, icon: ic(key), mine: true });
      }
      if (items.length) out.push({ id: 'my-' + kind, name, items, mine: true });
    }
    const runes = [];
    for (const r of all.filter(x => x.kind === 'runes')) for (const gl of ((r.data && r.data.glyphs) || []).filter(x => (x.strokes || []).length)) {
      const key = `rune:${r.id}|${gl.id}`;
      runes.push({ key, title: `${r.title}: ${gl.name || (gl.key || '').toUpperCase()}`, words: `${r.title} ${gl.name || ''} ${gl.key || ''} rune`, icon: ic(key), mine: true });
    }
    if (runes.length) out.push({ id: 'my-runes', name: 'Your runes', items: runes.slice(0, 160), mine: true });
    if (out.length) out[0].first = true;
    out.left = left;
    return out;
  }

  // ---- a save that would make a loop: take the looping uses out (a use of a piece in a list goes; a single one is
  // emptied) and say so. Only reachable if the chooser was bypassed; the draw-time guard covers loops from two devices.
  function unloop(item) {
    if (!item || !PIECE.has(item.kind) || !item.data) return [];
    const gone = [];
    const bad = v => is(v) && holds(idOf(v), item.id);
    const fix = (o) => {
      if (Array.isArray(o)) { for (let i = o.length - 1; i >= 0; i--) { const v = o[i]; if (bad(v)) { gone.push(v); o.splice(i, 1); } else if (v && typeof v === 'object') { const loopy = Object.entries(v).find(([, x]) => bad(x)); if (loopy && ('k' in v || 'sym' in v)) { gone.push(loopy[1]); o.splice(i, 1); } else fix(v); } } }
      else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (bad(v)) { gone.push(v); o[k] = item.kind === 'arms' && k === 'charge' ? 'none' : ''; } else if (v && typeof v === 'object') fix(v); }
    };
    fix(item.data);
    if (item.kind === 'arms' && item.data.ref && item.data.ref.id && holds(item.data.ref.id, item.id)) { gone.push('ref'); item.data.ref = null; item.data.charge = 'none'; }
    if (gone.length) try { U.toast(`Left out of “${U.esc(item.title || 'this piece')}”: it would have held itself.`, 'warn', 8000); } catch {}
    return gone;
  }

  // ---- for maps: a use as a picture that can go on a canvas (loaded once, kept)
  const imgs = new Map();
  function image(key, onload) {
    const k = gen + '|' + key; let im = imgs.get(k);
    if (!im) {
      im = new Image(); im.decoding = 'async';
      im.onload = () => { try { onload && onload(); } catch {} };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="400" height="400">${g(key)}</svg>`);
      imgs.set(k, im); if (imgs.size > 300) imgs.delete(imgs.keys().next().value);
    }
    return im;
  }
  const ready = keys => keys.every(k => { const im = imgs.get(gen + '|' + k); return im && im.complete && im.naturalWidth; });

  // pieces changed or deleted on another device: the sync says so (dropbox.js and serversync.js tell 'build')
  let soonT = null; const soon = () => { if (!loaded) return; clearTimeout(soonT); soonT = setTimeout(() => load(true), 300); };
  try { U.on && U.on('library', soon); } catch {}
  try { window.folio && window.folio.onBuildChange && window.folio.onBuildChange(soon); } catch {}
  if (!(window.folio && window.folio.onBuildChange)) window.addEventListener('focus', soon);   // the PC: Dropbox's own app brings them in
  return { load, saved, removed, is, idOf, baseOf, frameOf, withFrame, frameBar, FRAMES, g, get, cats, holds, usesIn, keysIn, unloop, image, ready, get loaded() { return loaded; }, get gen() { return gen; }, title: key => (cache.get(idOf(key)) || {}).title || '' };
})();
