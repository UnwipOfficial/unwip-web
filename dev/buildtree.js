// Unwip - Build › Skill tree (owner, 19 Dec). A skill tree is its own thing, like a stat system: branches, the
// skills in them, and what each skill needs first. It holds nobody's progress. A character sheet connects to a tree
// (charsheet.js, the Skill tree tab) and the chapters fill it in for that character, so two leads can share one tree
// and each keep their own levels and choices, or have a tree each.
//
// Kept in the Build item as data = { look, branches: [{ id, name }], skills: [{ id, name, br, req, lvl, what, sym }] }:
//   look   'tree' (a trunk, boughs and a crown, the skills hanging in it) or 'rings' (skills on arcs fanning out)
//   br     the branch the skill is in;  req  the skills it needs first (ids);  lvl  the level it needs
//   what   what it does;  sym  its picture, a key from the symbol library (symbols.js)
// Nobody places skills by hand: where each one sits is worked out from its branch and what it needs (layout), so the
// two looks are the same tree drawn two ways and switching never changes it. Everything is fixed rules, no AI.
// The shapes are our own (docs/asset-licences.csv, own-18); the pictures in the skills are the symbol library's.
window.UnwipTree = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { $, $$, esc } = U;

  const PAL = ['#34528a', '#a8362a', '#3f6b35', '#b07a14', '#6d4a9c', '#1f7a82', '#b0527a', '#5d5850'];
  const LOOKS = [['tree', 'Tree'], ['rings', 'Rings']];
  const symPath = k => { const D = window.UnwipSymbolData; return k && D && Array.isArray(D[k]) ? D[k][4] : ''; };
  const keyOf = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const r1 = n => Math.round(n * 10) / 10;
  const blank = () => ({ look: 'tree', branches: [{ id: U.uid(), name: 'First branch' }], skills: [] });

  // read a tree defensively: it syncs between devices and versions, so anything odd in it is dropped, never trusted
  function norm(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    const okId = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
    const bSeen = new Set();
    let branches = (Array.isArray(d.branches) ? d.branches : []).filter(b => b && okId(b.id) && !bSeen.has(b.id) && bSeen.add(b.id)).slice(0, 8).map(b => ({ id: b.id, name: str(b.name, 40) }));
    if (!branches.length) branches = blank().branches;
    const bset = new Set(branches.map(b => b.id)), seen = new Set();
    const skills = (Array.isArray(d.skills) ? d.skills : []).filter(s => s && okId(s.id) && !seen.has(s.id) && seen.add(s.id)).slice(0, 150).map(s => ({
      id: s.id, name: str(s.name, 60), br: bset.has(s.br) ? s.br : branches[0].id, req: Array.isArray(s.req) ? s.req.filter(okId).slice(0, 4) : [],
      lvl: Math.max(1, Math.min(9999, Math.round(+s.lvl) || 1)), what: str(s.what, 300), sym: symPath(s.sym) ? s.sym : '' }));
    const by = new Map(skills.map(s => [s.id, s]));
    skills.forEach(s => { s.req = [...new Set(s.req.filter(r => by.has(r) && r !== s.id))]; });
    // a need that leads back round to the skill itself is dropped (A needs B needs A)
    skills.forEach(s => { s.req = s.req.filter(r => !needs(by, r, s.id)); });
    return { look: d.look === 'rings' ? 'rings' : 'tree', branches, skills };
  }
  // does skill `from` need `target`, directly or through other skills?
  function needs(by, from, target, seen = new Set()) {
    if (from === target) return true; if (seen.has(from)) return false; seen.add(from);
    const s = by.get(from); return !!s && s.req.some(r => needs(by, r, target, seen));
  }

  // ================================================================== WHERE EVERYTHING SITS
  // Each skill gets a tier (0 for a starting skill, else one past the deepest skill it needs) and a place across its
  // branch (children side by side, a parent over the middle of them). Tier is the distance out from the foot, the
  // place across is the angle. Rings uses that as it is; Tree squashes it a little and stands it on a trunk.
  function layout(d, look) {
    const by = new Map(d.skills.map(s => [s.id, s])), tier = new Map();
    const T = s => { if (tier.has(s.id)) return tier.get(s.id); tier.set(s.id, 0); const v = s.req.length ? 1 + Math.max(...s.req.map(r => T(by.get(r)))) : 0; tier.set(s.id, v); return v; };
    d.skills.forEach(T);
    const maxT = Math.max(0, ...tier.values());
    const slot = new Map(), brMid = []; let n = 0;
    d.branches.forEach(b => {
      const mine = d.skills.filter(s => s.br === b.id), inBr = new Set(mine.map(s => s.id));
      const parent = s => s.req.find(r => inBr.has(r)) || null;
      const kids = new Map(); mine.forEach(s => { const p = parent(s); if (p) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(s); } });
      const start = n;
      const place = s => { const k = kids.get(s.id) || []; if (!k.length) { slot.set(s.id, n); return n++; } const v = k.map(place), m = (Math.min(...v) + Math.max(...v)) / 2; slot.set(s.id, m); return m; };
      mine.filter(s => !parent(s)).forEach(place);
      if (n === start) n++;   // an empty branch still gets room
      brMid.push((start + n - 1) / 2); n += 0.7;
    });
    const tree = look !== 'rings', total = Math.max(1, n - 0.7), mids = brMid;
    if (tree) {
      // Tree: tiers climb, skills sit side by side across the crown, and the outer ones hang a little lower so the
      // crown is rounded. A skill sits over the middle of the ones that grow from it, so a bough reads as a bough.
      const sp = 124, up = 116, foot = 136, W = Math.round(Math.max(760, (total - 1) * sp + 380)), H = Math.round(Math.max(560, foot + 104 + maxT * up + 120)), C = [W / 2, H - foot];
      const X = v => r1(C[0] + (v - (total - 1) / 2) * sp), droop = v => (total > 1 ? Math.pow(Math.abs(v / (total - 1) * 2 - 1), 1.7) * 44 : 0);
      const pos = new Map(d.skills.map(s => [s.id, [X(slot.get(s.id) || 0), r1(C[1] - 104 - tier.get(s.id) * up + droop(slot.get(s.id) || 0))]]));
      const heads = d.branches.map((b, i) => { const ys = d.skills.filter(s => s.br === b.id).map(s => pos.get(s.id)[1]); return [X(mids[i]), Math.max(24, (ys.length ? Math.min(...ys) : C[1] - 104) - 56)]; });
      const xs = [C[0] - 170, C[0] + 170, ...heads.map(h => h[0] - 70), ...heads.map(h => h[0] + 70), ...[...pos.values()].flatMap(q => [q[0] - 112, q[0] + 112])], ys = [...heads.map(h => h[1] - 24), ...[...pos.values()].map(q => q[1] - 96)];
      return { look: 'tree', W, H, C, pos, tier, maxT, heads, box: [Math.min(...xs), Math.max(0, Math.min(...ys)), Math.max(...xs), H], by };
    }
    const span = Math.min(150, 26 + total * 21);
    const angOf = v => 270 - span / 2 + (total <= 1 ? span / 2 : v / (total - 1) * span);
    const ang = new Map(d.skills.map(s => [s.id, angOf(slot.get(s.id) || 0)]));
    // room: two skills on the same arc need about 66 units between them, so a crowded tier pushes the arcs outwards
    const dr = 100; let r0 = 150;
    for (let t = 0; t <= maxT; t++) {
      const a = d.skills.filter(s => tier.get(s.id) === t).map(s => ang.get(s.id)).sort((x, y) => x - y); let gap = 360;
      for (let i = 1; i < a.length; i++) gap = Math.min(gap, a[i] - a[i - 1]);
      if (gap < 360 && gap > 0.01) r0 = Math.max(r0, Math.min(900, 66 / (gap * Math.PI / 180) - t * dr));
    }
    const sx = 1, sy = 1, R = t => r0 + t * dr, Rmax = R(maxT);
    const half = Math.sin(Math.min(90, span / 2 + 4) * Math.PI / 180);
    const W = Math.round(Math.max(760, 2 * (Rmax * half + 130))), foot = 52, H = Math.round(Math.max(420, Rmax + foot + 96));
    const C = [W / 2, H - foot];
    const pol = (r, a) => [r1(C[0] + r * Math.cos(a * Math.PI / 180) * sx), r1(C[1] + r * Math.sin(a * Math.PI / 180) * sy)];
    const pos = new Map(d.skills.map(s => [s.id, pol(R(tier.get(s.id)), ang.get(s.id))]));
    // each branch's name sits just past its own furthest skill; `box` is what there is to look at (the window fits it)
    const heads = d.branches.map((b, i) => { const ts = d.skills.filter(s => s.br === b.id).map(s => tier.get(s.id)), p = pol(R(ts.length ? Math.max(...ts) : 0) + 62, angOf(brMid[i])); return [Math.max(70, Math.min(W - 70, p[0])), Math.max(26, p[1])]; });
    const xs = [C[0] - 170, C[0] + 170, ...heads.map(h => h[0] - 70), ...heads.map(h => h[0] + 70), ...[...pos.values()].flatMap(q => [q[0] - 60, q[0] + 60])], ys = [...heads.map(h => h[1] - 24), ...[...pos.values()].map(q => q[1] - 40)];
    const box = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)), Math.min(W, Math.max(...xs)), H];
    return { look: 'rings', W, H, C, pos, ang, tier, R, Rmax, maxT, span, pol, heads, box, by };
  }

  // ================================================================== THE PICTURE
  // colours: in the app they are the theme's own (CSS variables, so the tree follows Paper, Dark and the rest); in a
  // saved picture they are Paper's, written out. A branch colour is lightened on a dark theme (--sk-mix, style.css).
  const LIVE = { paper: 'var(--paper)', ink: 'var(--text)', muted: 'var(--muted)', faint: 'var(--faint)', line: 'var(--line)', soft: 'var(--panel-2)', crown: 'var(--panel)', ground: 'var(--panel-2)',
    wood: 'color-mix(in srgb, var(--line) 50%, var(--faint))', mix: c => `color-mix(in srgb, ${c}, #fff var(--sk-mix, 0%))`, amber: 'color-mix(in srgb, #9a7016, #fff var(--sk-mix, 0%))', amberBg: 'color-mix(in srgb, #b07a14 14%, var(--paper))', font: 'inherit' };
  const STATIC = { paper: '#fffefb', ink: '#25231f', muted: '#77726a', faint: '#a8a299', line: '#dcd7cd', soft: '#efece5', crown: '#f1eee5', ground: '#e9e4d8', wood: '#cdc3ae', mix: c => c, amber: '#8a6a1f', amberBg: '#fbf3df', font: "'Oswald', sans-serif" };
  const WORDS = { taken: 'taken', open: 'can be taken now', passed: 'offered and passed over', locked: 'locked', plain: '' };

  // the inside of the <svg>: o = { static, state: id => 'taken' | 'open' | 'passed' | 'locked' (none: every skill plain), sel, who }
  function draw(d, lay, o = {}) {
    const P = o.static ? STATIC : LIVE, tree = lay.look === 'tree', { C, W, H } = lay;
    const colB = new Map(d.branches.map((b, i) => [b.id, P.mix(PAL[i % PAL.length])])), col = s => colB.get(s.br);
    const st = s => (o.state ? o.state(s.id) : 'plain'), has = s => { const v = st(s); return v === 'taken' || v === 'plain'; };
    const out = [];
    // ---- behind everything
    if (tree) {
      const blob = (x, y, rx, ry) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}" style="fill:${P.crown}"/>`;
      const box = list => { const ps = list.map(s => lay.pos.get(s.id)); if (!ps.length) return null; const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
      const all = box(d.skills);
      if (all) out.push(blob((all[0] + all[2]) / 2, (all[1] + all[3]) / 2 - 10, (all[2] - all[0]) / 2 * 0.82 + 90, (all[3] - all[1]) / 2 + 80));
      d.branches.forEach(b => { const q = box(d.skills.filter(s => s.br === b.id)); if (q) out.push(blob((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, (q[2] - q[0]) / 2 + 100, (q[3] - q[1]) / 2 + 88)); });
      const x = C[0], y = C[1], b = H - 14;
      out.push(`<path d="M-3000 ${b} H${W + 3000} V${H + 3000} H-3000 Z" style="fill:${P.ground}"/>`,
        `<path d="M${x - 62} ${b + 2} C${x - 28} ${b - 6} ${x - 20} ${b - 40} ${x - 16} ${y} L${x + 16} ${y} C${x + 20} ${b - 40} ${x + 28} ${b - 6} ${x + 62} ${b + 2} Z" style="fill:${P.wood}"/>`,
        `<path d="M${x - 44} ${b} C${x - 80} ${b + 8} ${x - 112} ${b - 2} ${x - 158} ${b + 10} M${x + 44} ${b} C${x + 80} ${b + 8} ${x + 112} ${b - 2} ${x + 158} ${b + 10}" style="fill:none;stroke:${P.wood};stroke-width:7;stroke-linecap:round"/>`);
    } else {
      const a0 = 270 - lay.span / 2 - 7, a1 = 270 + lay.span / 2 + 7, big = a1 - a0 > 180 ? 1 : 0;
      for (let t = 0; t <= lay.maxT; t++) { const p = lay.pol(lay.R(t), a0), q = lay.pol(lay.R(t), a1); out.push(`<path d="M${p[0]} ${p[1]} A${lay.R(t)} ${lay.R(t)} 0 ${big} 1 ${q[0]} ${q[1]}" style="fill:none;stroke:${P.line};stroke-width:1.5"/>`); }
    }
    // ---- the links: from the foot to each starting skill, then from each skill to the ones that need it
    const WD = [15, 11, 8, 6, 4.5];
    const line = (dd, on, c, w) => `<path d="${dd}" style="fill:none;stroke:${on ? c : P.wood};stroke-width:${w};stroke-linecap:round;stroke-linejoin:round"/>`;
    for (const s of d.skills) {
      const q = lay.pos.get(s.id), t = lay.tier.get(s.id);
      if (!s.req.length) out.push(tree ? line(`M${C[0]} ${C[1] + 6} Q${r1(C[0] + (q[0] - C[0]) * 0.82)} ${r1(C[1] - 14)} ${q[0]} ${q[1]}`, has(s), col(s), 16) : line(`M${C[0]} ${C[1]} L${q[0]} ${q[1]}`, has(s), col(s), has(s) ? 5 : 3));
      for (const r of s.req) {
        const a = lay.by.get(r), p = lay.pos.get(r), on = has(s) && has(a);
        if (tree) out.push(line(`M${p[0]} ${p[1]} Q${r1(p[0] + (q[0] - p[0]) * 0.78)} ${r1(p[1] - (p[1] - q[1]) * 0.22)} ${q[0]} ${q[1]}`, on, col(s), WD[t] || 4));
        else { const R = lay.R(lay.tier.get(r)), m = lay.pol(R, lay.ang.get(s.id)); out.push(line(`M${p[0]} ${p[1]} A${R} ${R} 0 0 ${lay.ang.get(s.id) > lay.ang.get(r) ? 1 : 0} ${m[0]} ${m[1]} L${q[0]} ${q[1]}`, on, col(s), on ? 5 : 3)); }
      }
    }
    // ---- the branch names, and in Rings whose tree it is
    d.branches.forEach((b, i) => { if (!b.name) return; const p = lay.heads[i];
      out.push(`<text class="sk-head" x="${p[0]}" y="${p[1]}" text-anchor="middle" style="font:600 15px ${P.font};letter-spacing:3px;fill:${colB.get(b.id)}">${esc(b.name.toUpperCase())}</text>`); });
    if (!tree) { const w = String(o.who || '').trim().split(/\s+/), l1 = w.slice(0, Math.ceil(w.length / 2)).join(' '), l2 = w.slice(Math.ceil(w.length / 2)).join(' ');
      out.push(`<circle cx="${C[0]}" cy="${C[1]}" r="36" style="fill:${P.ink}"/>`, o.who ? `<text x="${C[0]}" y="${C[1] + (l2 ? -3 : 5)}" text-anchor="middle" style="font:600 12.5px ${P.font};fill:${P.paper}">${esc(l1.slice(0, 12))}</text>${l2 ? `<text x="${C[0]}" y="${C[1] + 13}" text-anchor="middle" style="font:600 12.5px ${P.font};fill:${P.paper}">${esc(l2.slice(0, 12))}</text>` : ''}` : ''); }
    // ---- the skills
    for (const s of d.skills) {
      const [x, y] = lay.pos.get(s.id), v = st(s), c = col(s);
      const L = v === 'taken' || v === 'plain' ? [c, P.paper, 2.5, '', P.paper, P.ink] : v === 'open' ? [P.paper, c, 3.5, '', c, P.ink] : v === 'passed' ? [P.amberBg, P.amber, 2.5, '6 5', P.amber, P.amber] : [P.soft, P.line, 2, '', P.faint, P.muted];
      const icon = symPath(s.sym);
      out.push(`<g class="sk-n sk-${v}${o.sel === s.id ? ' sel' : ''}" data-sk="${esc(s.id)}" tabindex="0" role="button" aria-label="${esc((s.name || 'Unnamed skill') + (WORDS[v] ? ', ' + WORDS[v] : ''))}">`
        + (o.sel === s.id ? `<circle cx="${x}" cy="${y}" r="32" style="fill:none;stroke:#c9541f;stroke-width:3"/>` : '')
        + `<circle cx="${x}" cy="${y}" r="25" style="fill:${L[0]};stroke:${L[1]};stroke-width:${L[2]}${L[3] ? ';stroke-dasharray:' + L[3] : ''}"/>`
        + (icon ? `<path d="${icon}" transform="translate(${r1(x - 16)} ${r1(y - 16)}) scale(0.0625)" style="fill:${L[4]}"/>` : `<text x="${x}" y="${y + 7}" text-anchor="middle" style="font:600 20px ${P.font};fill:${L[4]}">${esc((s.name || '?').trim().charAt(0).toUpperCase() || '?')}</text>`)
        + `<text class="sk-l" x="${x}" y="${y + 43}" text-anchor="middle" style="font:600 12.5px ${P.font};fill:${L[5]};paint-order:stroke;stroke:${P.paper};stroke-width:4px;stroke-linejoin:round">${esc(s.name || 'Unnamed')}</text></g>`);
    }
    return out.join('');
  }
  // a whole picture, for the Build card, Copy picture and Save PNG (Paper's colours)
  function picture(item) { const d = norm(item.data), lay = layout(d, d.look), x = Math.round(lay.box[0] - 20), y = Math.round(lay.box[1] - 14), W = Math.round(lay.box[2] - lay.box[0] + 40), H = Math.round(lay.H - y); return { W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${W} ${H}" width="${W}" height="${H}"><rect x="${x}" y="${y}" width="${W}" height="${H}" fill="#fffefb"/>${draw(d, lay, { static: true, who: item.title })}</svg>` }; }

  // ================================================================== THE TREE YOU CAN MOVE ROUND
  // A window onto the picture: drag to move, pinch (or Ctrl + the wheel) to zoom, + and − for everyone, a button per
  // branch to jump there, and a small map of where the window is once you're zoomed in. Far out, the names hide.
  // o = { look, state, sel, who, onPick(id), view (a window to start from), onView(window) }
  function mount(el, data, o) {
    let d = data, opt = Object.assign({}, o), lay = null, vb = opt.view ? Object.assign({}, opt.view) : null, lastLook = null;
    el.classList.add('sk-wrap');
    el.innerHTML = `<div class="sk-view"><svg class="sk-svg" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Skill tree. Drag to move, pinch to zoom, press a skill to read it"></svg>
      <div class="sk-zoom"><button type="button" data-z="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out" title="Zoom out">−</button></div>
      <div class="sk-map hidden" aria-hidden="true"></div></div><div class="sk-jumps"></div>`;
    const view = $('.sk-view', el), svg = $('.sk-svg', el), map = $('.sk-map', el), jumps = $('.sk-jumps', el);
    const aspect = () => { const r = view.getBoundingClientRect(); return r.width > 4 && r.height > 4 ? r.height / r.width : 0.59; };
    const fit = (x0, y0, x1, y1) => { const a = aspect(); let w = x1 - x0, h = w * a; if (h < y1 - y0) { h = y1 - y0; w = h / a; } return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h }; };
    const whole = () => fit(lay.box[0] - 16, lay.box[1] - 10, lay.box[2] + 16, lay.box[3]);
    let jump = 'whole';
    function apply() {
      if (!lay) return;
      const f = whole(); vb.w = Math.max(240, Math.min(f.w, vb.w)); vb.h = vb.w * aspect();
      vb.x = Math.max(lay.box[0] - vb.w * 0.6, Math.min(lay.box[2] - vb.w * 0.4, vb.x)); vb.y = Math.max(lay.box[1] - vb.h * 0.6, Math.min(lay.H - vb.h * 0.4, vb.y));
      svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].map(r1).join(' '));
      svg.classList.toggle('far', vb.w / Math.max(1, view.clientWidth) > 2.3);
      const zoomed = vb.w < f.w * 0.8; map.classList.toggle('hidden', !zoomed);
      if (zoomed) map.innerHTML = `<svg viewBox="0 0 ${lay.W} ${lay.H}">${d.skills.map(s => { const p = lay.pos.get(s.id), v = opt.state ? opt.state(s.id) : 'plain'; return `<circle cx="${p[0]}" cy="${p[1]}" r="${lay.W / 46}" style="fill:${v === 'locked' ? 'var(--line)' : v === 'passed' ? '#b07a14' : LIVE.mix(PAL[d.branches.findIndex(b => b.id === s.br) % PAL.length])}"/>`; }).join('')}<rect x="${r1(Math.max(6, vb.x))}" y="${r1(Math.max(6, vb.y))}" width="${r1(Math.min(vb.w, lay.W - 12))}" height="${r1(Math.min(vb.h, lay.H - 12))}" rx="${lay.W / 60}" style="fill:none;stroke:#c9541f;stroke-width:${lay.W / 90}"/></svg>`;
      $$('[data-jump]', jumps).forEach(b => { const on = b.dataset.jump === jump; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (opt.onView) opt.onView(Object.assign({}, vb));
    }
    function paint() {
      const look = opt.look || d.look;
      lay = layout(d, look);
      view.style.setProperty('--sk-a', String(Math.max(1.1, Math.min(2.2, r1((lay.box[2] - lay.box[0] + 32) / (lay.box[3] - lay.box[1] + 10) * 100) / 100))));
      svg.innerHTML = draw(d, lay, opt);
      jumps.innerHTML = d.branches.length > 1 || d.skills.length > 6 ? `<button type="button" class="chip" data-jump="whole">Whole tree</button>${d.branches.filter(b => d.skills.some(s => s.br === b.id)).map(b => `<button type="button" class="chip" data-jump="${esc(b.id)}">${esc(b.name || 'Branch')}</button>`).join('')}` : '';
      if (!vb || lastLook !== look) { vb = whole(); jump = 'whole'; }
      lastLook = look; apply();
    }
    function zoomAt(k, fx = 0.5, fy = 0.5) {
      const px = vb.x + vb.w * fx, py = vb.y + vb.h * fy, f = whole(), w = Math.max(240, Math.min(f.w, vb.w * k)), h = w * aspect();
      vb = { x: px - w * fx, y: py - h * fy, w, h }; if (w >= f.w - 1) { vb = f; jump = 'whole'; } else jump = ''; apply();
    }
    function jumpTo(id) {
      if (id === 'whole') { vb = whole(); jump = 'whole'; return apply(); }
      const ps = d.skills.filter(s => s.br === id).map(s => lay.pos.get(s.id)); if (!ps.length) return;
      vb = fit(Math.min(...ps.map(p => p[0])) - 90, Math.min(...ps.map(p => p[1])) - 70, Math.max(...ps.map(p => p[0])) + 90, Math.max(...ps.map(p => p[1])) + 90); jump = id; apply();
    }
    // fingers and the mouse. The svg takes the pointer while it's down, so a press on a skill is worked out here: a
    // pointer that came up where it went down, over a skill, picks it.
    const pts = new Map(); let drag = null, pinch = null, moved = 0;
    const frac = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / Math.max(1, r.width), (e.clientY - r.top) / Math.max(1, r.height)]; };
    svg.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]); try { svg.setPointerCapture(e.pointerId); } catch {}
      if (pts.size === 1) { moved = 0; drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; pinch = null; }
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), w: vb.w }; drag = null; moved = 99; }
    });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()], dist = Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), r = view.getBoundingClientRect(); zoomAt(pinch.w * (pinch.d / dist) / vb.w, ((a[0] + b[0]) / 2 - r.left) / Math.max(1, r.width), ((a[1] + b[1]) / 2 - r.top) / Math.max(1, r.height)); return; }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved < 6) return;
      const k = vb.w / Math.max(1, view.clientWidth); vb.x = drag.vx - dx * k; vb.y = drag.vy - dy * k; jump = ''; svg.classList.add('moving'); apply();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); try { svg.releasePointerCapture(e.pointerId); } catch {}
      svg.classList.remove('moving');
      if (e.type === 'pointerup' && moved < 6 && !pinch) { const hit = document.elementFromPoint(e.clientX, e.clientY), g = hit && hit.closest && hit.closest('[data-sk]'); if (g && svg.contains(g) && opt.onPick) opt.onPick(g.dataset.sk); }
      if (!pts.size) { drag = null; pinch = null; }
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('keydown', e => { const g = e.target.closest && e.target.closest('[data-sk]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (opt.onPick) opt.onPick(g.dataset.sk); } });
    svg.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const [fx, fy] = frac(e); zoomAt(e.deltaY > 0 ? 1.15 : 0.87, fx, fy); }, { passive: false });
    el.addEventListener('click', e => { const z = e.target.closest('[data-z]'), j = e.target.closest('[data-jump]'); if (z) zoomAt(z.dataset.z === 'in' ? 0.72 : 1.39); else if (j) jumpTo(j.dataset.jump); });
    let ro = null; try { ro = new ResizeObserver(() => { if (lay && vb) { if (jump === 'whole') vb = whole(); apply(); } }); ro.observe(view); } catch {}
    paint();
    return { set(nd, no) { if (nd) d = nd; if (no) Object.assign(opt, no); paint(); }, jumpTo, zoom: zoomAt, window: () => Object.assign({}, vb), destroy() { try { if (ro) ro.disconnect(); } catch {} el.innerHTML = ''; } };
  }

  // ================================================================== BUILD › SKILL TREE: MAKING ONE
  const B = window.UnwipBuild;
  let it = null, ctx = null, box = null, pv = null, picked = null, openNeeds = null;
  const save = () => ctx.changed();
  function openEd(item, el, c) {
    it = item; ctx = c; box = el; picked = null; openNeeds = null;
    it.data = norm(it.data);
    drawEd(); wire();
  }
  const needsText = (d, s) => { const by = new Map(d.skills.map(x => [x.id, x])); return s.req.length ? 'Needs ' + s.req.map(r => by.get(r).name || 'Unnamed').join(' and ') : 'Needs nothing: a starting skill'; };
  function rowHtml(d, s) {
    const by = new Map(d.skills.map(x => [x.id, x])), others = d.skills.filter(o => o.id !== s.id && !needs(by, o.id, s.id));
    const SY = window.UnwipSymbols;
    return `<div class="sk-row${picked === s.id ? ' on' : ''}" data-id="${esc(s.id)}">
      <button type="button" class="sk-ic" data-sym title="Pick this skill’s symbol" aria-label="Pick this skill’s symbol">${(s.sym && SY && SY.ui(s.sym, 22)) || '<span>＋</span>'}</button>
      <input data-f="name" value="${esc(s.name)}" placeholder="Skill name" aria-label="Skill name">
      <label class="sk-lv" title="The level a character needs before this skill can be taken">Level <input data-f="lvl" type="number" min="1" max="9999" value="${s.lvl}"></label>
      <button type="button" class="icon-btn small" data-del title="Remove this skill" aria-label="Remove this skill">×</button>
      <input class="sk-what" data-f="what" value="${esc(s.what)}" placeholder="What it does" aria-label="What it does">
      <details class="sk-needs"${openNeeds === s.id ? ' open' : ''}><summary>${esc(needsText(d, s))}</summary><div class="sk-needlist">
        ${others.length ? others.map(o => `<label class="check"><input type="checkbox" data-req="${esc(o.id)}"${s.req.includes(o.id) ? ' checked' : ''}${!s.req.includes(o.id) && s.req.length >= 4 ? ' disabled' : ''}> ${esc(o.name || 'Unnamed')} <small>${esc((d.branches.find(b => b.id === o.br) || {}).name || '')}</small></label>`).join('') : '<span class="hint">Add another skill first, then say this one needs it.</span>'}
        ${d.branches.length > 1 ? `<label class="sk-move">Branch <select data-move>${d.branches.map(b => `<option value="${esc(b.id)}"${b.id === s.br ? ' selected' : ''}>${esc(b.name || 'Branch')}</option>`).join('')}</select></label>` : ''}</div></details></div>`;
  }
  function drawEd() {
    const d = it.data, y = box.scrollTop;
    box.innerHTML = `<div class="bs-page sk-page">
      <div class="bs-left">
        <section class="bm-card"><h2>Branches and skills</h2><p class="bm-help">Add the skills and say what each one needs first. Unwip places them: a skill that needs another sits further out on the same branch.</p>
          ${d.branches.map((b, i) => { const mine = d.skills.filter(s => s.br === b.id); return `<div class="sk-br" data-br="${esc(b.id)}" style="--bc:${PAL[i % PAL.length]}"><div class="sk-brh"><i class="sk-dot"></i><input data-bf="name" value="${esc(b.name)}" placeholder="Branch name" aria-label="Branch name"><button type="button" class="icon-btn small" data-delbr ${d.branches.length < 2 || mine.length ? 'disabled' : ''} title="${d.branches.length < 2 ? 'A tree needs at least one branch' : mine.length ? 'Remove or move its skills first' : 'Remove this branch'}" aria-label="Remove this branch">×</button></div>
            ${mine.map(s => rowHtml(d, s)).join('')}<button type="button" class="btn small ghost" data-addsk>+ Add a skill</button></div>`; }).join('')}
          <button type="button" class="btn small ghost" id="sk-addbr" ${d.branches.length >= 8 ? 'disabled' : ''}>+ Add a branch</button></section>
        <section class="bm-card"><h2>In your book</h2><p class="bm-help">Connect this tree on a character’s sheet: <b>Character sheet › Skill tree</b>. Each character keeps their own levels and choices, so two leads can share one tree or have one each.</p>
          <p class="bm-help">The chapters fill it in. A skill counts as taken from a message like <b>[Skill Gained: Riposte]</b>. To keep what was on offer at a level-up, write <b>[Level Up! Choose one: Riposte / Wide Arc / Iron Skin]</b>: the ones not taken show as passed over.</p></section>
      </div>
      <div class="bs-right"><div class="bs-stick"><section class="bm-card"><h2>The tree</h2>
        <div class="chip-row">${LOOKS.map(([k, n]) => `<button type="button" class="chip ${d.look === k ? 'on' : ''}" data-look="${k}">${n}</button>`).join('')}</div>
        <div id="sk-prev"></div><p class="hint" id="sk-count"></p></section></div></div>
    </div>`;
    box.scrollTop = y;
    pv = mount($('#sk-prev', box), d, { who: it.title, sel: picked, onPick: id => { picked = id; pv.set(null, { sel: id }); $$('.sk-row', box).forEach(r => r.classList.toggle('on', r.dataset.id === id)); const r = box.querySelector(`.sk-row[data-id="${id}"]`); if (r) { r.scrollIntoView({ block: 'nearest' }); const n = r.querySelector('[data-f="name"]'); if (n && !matchMedia('(pointer: coarse)').matches) n.focus(); } } });
    count();
  }
  const count = () => { const c = $('#sk-count', box), d = it.data; if (c) c.textContent = d.skills.length ? `${d.skills.length} ${d.skills.length === 1 ? 'skill' : 'skills'} in ${d.branches.length} ${d.branches.length === 1 ? 'branch' : 'branches'}. Drag to move, + and − to zoom.` : 'No skills yet. Add one on the left and it appears here.'; };
  let pvT = null;
  const repaint = () => { clearTimeout(pvT); pvT = setTimeout(() => { if (pv && it) pv.set(it.data, { who: it.title }); }, 120); };
  function wire() {
    box.oninput = e => {
      const t = e.target, d = it.data;
      if (t.dataset.bf) { const b = d.branches.find(x => x.id === t.closest('.sk-br').dataset.br); if (b) b.name = t.value.slice(0, 40); }
      else if (t.dataset.f) { const s = d.skills.find(x => x.id === t.closest('.sk-row').dataset.id); if (!s) return; if (t.dataset.f === 'lvl') s.lvl = Math.max(1, Math.min(9999, Math.round(+t.value) || 1)); else s[t.dataset.f] = t.value.slice(0, t.dataset.f === 'name' ? 60 : 300); }
      else return;
      save(); repaint();
    };
    box.onchange = e => {
      const t = e.target, d = it.data, row = t.closest('.sk-row'), s = row && d.skills.find(x => x.id === row.dataset.id); if (!s) return;
      if (t.dataset.req) { s.req = t.checked ? [...new Set([...s.req, t.dataset.req])].slice(0, 4) : s.req.filter(r => r !== t.dataset.req); it.data = norm(d); openNeeds = s.id; save(); drawEd(); }
      else if (t.hasAttribute('data-move')) { s.br = t.value; openNeeds = null; save(); drawEd(); }
      else if (t.dataset.f === 'name') { $$('.sk-needs summary', box).forEach(x => { const o = d.skills.find(k => k.id === x.closest('.sk-row').dataset.id); if (o) x.textContent = needsText(d, o); }); }
    };
    box.onclick = async e => {
      const t = e.target.closest('button'); if (!t || !box.contains(t)) return; const d = it.data;
      if (t.hasAttribute('data-addsk')) { const s = { id: U.uid(), name: '', br: t.closest('.sk-br').dataset.br, req: [], lvl: 1, what: '', sym: '' }; d.skills.push(s); picked = s.id; openNeeds = null; save(); drawEd(); const n = box.querySelector(`.sk-row[data-id="${s.id}"] [data-f="name"]`); if (n) n.focus(); }
      else if (t.id === 'sk-addbr') { if (d.branches.length < 8) { d.branches.push({ id: U.uid(), name: '' }); save(); drawEd(); const n = $$('[data-bf="name"]', box).pop(); if (n) n.focus(); } }
      else if (t.hasAttribute('data-delbr')) { const id = t.closest('.sk-br').dataset.br; if (d.branches.length > 1 && !d.skills.some(s => s.br === id)) { d.branches = d.branches.filter(b => b.id !== id); save(); drawEd(); } }
      else if (t.hasAttribute('data-del')) { const id = t.closest('.sk-row').dataset.id; d.skills = d.skills.filter(s => s.id !== id); d.skills.forEach(s => { s.req = s.req.filter(r => r !== id); }); if (picked === id) picked = null; save(); drawEd(); }
      else if (t.hasAttribute('data-sym')) { const s = d.skills.find(x => x.id === t.closest('.sk-row').dataset.id); if (!s || !window.UnwipSymbols) return; const k = await window.UnwipSymbols.pick({ id: 'skill', title: 'A symbol for this skill', current: s.sym }); if (k && it) { s.sym = k; save(); drawEd(); } }
      else if (t.dataset.look) { d.look = t.dataset.look === 'rings' ? 'rings' : 'tree'; $$('[data-look]', box).forEach(x => x.classList.toggle('on', x === t)); save(); if (pv) pv.set(d, {}); }
    };
  }
  if (B && B.editors) B.editors.tree = {
    blank, open: openEd,
    thumb: item => B.svgURL(picture(item).svg),
    picture: item => { const p = picture(item); return B.svgCanvas(p.svg, 1600, Math.round(1600 * p.H / p.W)); },
    toBook: item => { const d = norm(item.data), by = new Map(d.skills.map(s => [s.id, s])); return d.branches.map(b => { const mine = d.skills.filter(s => s.br === b.id); return mine.length ? `<p><b>${esc(b.name || 'Branch')}</b></p>` + mine.map(s => `<p>${esc(s.name || 'Unnamed')} (level ${s.lvl}${s.req.length ? ', needs ' + esc(s.req.map(r => by.get(r).name || 'Unnamed').join(' and ')) : ''})${s.what ? ': ' + esc(s.what) : ''}</p>`).join('') : ''; }).join(''); },
    close: () => { clearTimeout(pvT); if (pv) pv.destroy(); pv = null; if (box) { box.onclick = null; box.oninput = null; box.onchange = null; } it = null; box = null; }
  };
  return { norm, layout, draw, mount, picture, keyOf, LOOKS, WORDS };
})();
