// Unwip - looks for LitRPG system messages (owner, 21 Dec). One place decides how a [system message] is drawn:
//   while writing   the paragraph keeps its words exactly as typed (brackets and all); a look is only styles on it, made
//                   here as one <style> block. The default look ("today") adds nothing, so it is the box Unwip always had.
//   e-book, preview a look can put the heading on its own line ("Level Up" above "You are now Level 5"). Only plain
//                   borders, colours and fonts, which e-readers and Royal Road's editor keep.
//   Royal Road      "The look from my book" in Copy for Royal Road (royalroad.js) uses the same plain styles.
// Nothing here changes a chapter: the book keeps plain bracketed text. A book's choices live in project.litBox (boxLook,
// own, split, symbols, symFor, skillSym, brackets); the starting choice for other books in settings.litrpg. Older
// versions ignore both.
// Symbols are off unless switched on, and are drawn while writing only (an e-book would need them as picture files).
window.UnwipSysBox = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { S } = U;
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // the look, symbols and brackets belong to a book (owner, 21 Dec): project.litBox. Settings › LitRPG with no book open
  // keeps the starting choice for books that haven't made their own (settings.litrpg). on / look / ebook stay shared.
  const BOOK_KEYS = ['boxLook', 'own', 'split', 'symbols', 'symFor', 'skillSym', 'brackets'];
  const book = () => (S.project && S.project.litBox && typeof S.project.litBox === 'object') ? S.project.litBox : null;
  const cfg = () => Object.assign({}, (S.settings && S.settings.litrpg) || {}, book() || {});
  const Clip = () => window.FolioClip;

  // ---- what kind of message it is (decides the colour and the symbol)
  const KINDS = [
    ['warn', 'Warning', /warning|alert|danger|error|critical|caution|failed|defeat|death\b|dead\b|damage|poison/i],
    ['level', 'Level up', /level ?up|levell?ed|you are now level|level \d|rank ?up|evolution|evolved/i],
    ['quest', 'Quest', /quest|mission|objective|task\b|bounty/i],
    ['skill', 'Skill gained or used', /skill|spell|ability|technique|talent|perk\b|mana\b|cast\b|activated/i],
    ['title', 'Title or class', /title|achievement|class\b|trait\b/i],
    ['item', 'Item or reward', /item|loot|obtained|acquired|received|reward|inventory|equipped|gold\b|coins?\b/i],
    ['stat', 'Stat change', /^\W*[+\-−]\s*\d|\b(str|agi|int|dex|con|wis|vit|hp|mp|xp|exp|strength|agility|stamina|experience)\b/i],
  ];
  const KIND_NAMES = Object.fromEntries([...KINDS.map(k => [k[0], k[1]]), ['sys', 'Everything else']]);
  const kindOf = t => { const s = String(t || ''); const k = KINDS.find(k => k[2].test(s)); return k ? k[0] : 'sys'; };
  const COL = { level: '#2f8f5b', skill: '#7a55c7', warn: '#c2452d', quest: '#a87610', item: '#1c8c94', title: '#b3407a', stat: '#4a4f57', sys: '#3d6fd1' };
  const LIT = { level: '#7fe0a8', skill: '#c3a8ff', warn: '#ff9c86', quest: '#f0c665', item: '#7fd6dc', title: '#f0a3c8', stat: '#c9ced6', sys: '#8fb6ff' };
  const KEYS = Object.keys(COL);
  const DEF_SYM = { level: 'starswirl', skill: 'checkshield', warn: '!warn', quest: 'scroll', item: 'bag', title: 'gcrown', stat: 'histogram', sys: 'runestone' };

  // [Level Up! You are now Level 5] -> { head: 'Level Up', body: 'You are now Level 5' }; no heading when there isn't one
  function split(raw) {
    const C = Clip(), inner = C && C.SYSMSG.inner ? C.SYSMSG.inner(raw) : String(raw || '').trim().replace(/^\[\s*|\s*\]$/g, '');
    const m = /^([^:!]{2,32})[:!]\s*(\S.*)$/s.exec(inner);
    if (m && m[1].trim().split(/\s+/).length <= 4) return { head: m[1].trim(), body: m[2].trim() };
    return { head: '', body: inner };
  }

  // ---- looks. box/head: plain styles for e-books and Royal Road (light page). ed: extra styles while writing.
  const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', SERIF = 'Georgia, "Times New Roman", serif', SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const HEAD = c => `color: ${c}; font-size: .75em; font-weight: bold; letter-spacing: .09em; text-transform: uppercase;`;
  const mix = (hex, pct, base) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const a = p(hex), b = p(base || '#ffffff'); return '#' + a.map((v, i) => Math.round(v * pct + b[i] * (1 - pct)).toString(16).padStart(2, '0')).join(''); };
  const hexOK = v => /^#[0-9a-f]{6}$/i.test(v || '');
  const LOOKS = {
    today: { name: 'Blue box', note: 'The box Unwip has always shown.' },
    glass: { name: 'Glass', note: 'A soft panel with a coloured line along the top.',
      box: c => `border: 1px solid #c9ced8; border-top: 3px solid ${c}; background-color: #f7f8fb; color: #25231f; font-family: sans-serif;`, head: HEAD,
      ed: (c, d) => `border: 1px solid ${d ? 'rgba(255,255,255,.14)' : 'rgba(30,40,70,.14)'}; border-top: 3px solid ${c}; border-radius: 12px; background: ${d ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.72)'}; box-shadow: 0 6px 18px rgba(20,30,60,${d ? .35 : .10}); font-family: ${SANS};` },
    ledger: { name: 'Ledger', note: 'A clerk’s entry on paper, double ruled.',
      box: () => `border: 3px double #a8905f; background-color: #f6ecd4; color: #33291a; font-family: serif;`, head: c => `color: ${c}; font-size: .78em; font-weight: bold; letter-spacing: .12em; text-transform: uppercase;`,
      ed: (c, d) => `border: 3px double ${d ? '#7d6a47' : '#a8905f'}; background: ${d ? '#2a241a' : '#f6ecd4'}; color: ${d ? '#efe6d2' : '#33291a'}; font-family: ${SERIF};` },
    notched: { name: 'Notched', note: 'A dark panel with cut corners, like a game interface.', dark: true,
      box: c => `border: 1px solid ${c}; background-color: #10151d; color: #e3ecf5; font-family: monospace;`, head: (c, k) => `color: ${LIT[k] || '#8fb6ff'}; font-size: .75em; font-weight: bold; letter-spacing: .14em; text-transform: uppercase;`,
      ed: (c, d, k) => `border: 1px solid ${LIT[k]}; background: #10151d; color: #e3ecf5; font-family: ${MONO}; font-size: .9em; clip-path: polygon(11px 0, 100% 0, 100% calc(100% - 11px), calc(100% - 11px) 100%, 0 100%, 0 11px);` },
    ticket: { name: 'Ticket', note: 'A stub with a thick coloured edge. Good for quests and rewards.',
      box: c => `border: 2px solid ${c}; border-left: 14px solid ${c}; background-color: #fffdf8; color: #25231f; font-family: sans-serif;`, head: HEAD,
      ed: (c, d) => `border: 1.5px solid ${c}; border-left: 12px solid ${c}; border-radius: 10px; background: ${d ? '#26231d' : '#fffdf8'}; color: ${d ? '#eeeae0' : '#25231f'}; font-family: ${SANS};` },
    stone: { name: 'Stone', note: 'A carved slab, centred. For old magic and inscriptions.',
      box: () => `border: 1px solid #9a9ea6; background-color: #d0d3d8; color: #2b2e33; font-family: serif; text-align: center;`, head: () => `color: #555a63; font-size: .75em; font-weight: bold; letter-spacing: .2em; text-transform: uppercase;`,
      ed: (c, d) => `border: 1px solid ${d ? '#2a2d32' : '#9a9ea6'}; border-radius: 4px; background: linear-gradient(180deg, ${d ? '#4a4f57, #3a3e45' : '#d9dbdf, #c3c6cc'}); color: ${d ? '#f0f1f3' : '#2b2e33'}; box-shadow: inset 0 1px 0 rgba(255,255,255,${d ? .12 : .7}), inset 0 -2px 0 rgba(0,0,0,.18); font-family: ${SERIF}; text-align: center;`, symCol: 'text' },
    banner: { name: 'Banner', note: 'A solid coloured band, centred, for big moments.',
      box: c => `border: 1px solid ${c}; background-color: ${c}; color: #ffffff; font-family: serif; text-align: center;`, head: () => `color: #ffffff; font-size: .75em; font-weight: bold; letter-spacing: .14em; text-transform: uppercase;`,
      ed: (c, d, k) => `background: ${COL[k]}; color: #fff; font-family: ${SERIF}; text-align: center; box-shadow: 0 3px 0 rgba(0,0,0,.18);`, symCol: 'text' },
    strip: { name: 'Strip', note: 'Two thin rules. The quietest look, close to plain text.',
      box: c => `border-top: 1px solid ${c}; border-bottom: 1px solid ${c}; font-family: monospace;`, head: c => `background-color: ${c}; color: #ffffff; font-size: .75em; font-weight: bold; letter-spacing: .1em; text-transform: uppercase; padding: 0 .5em;`, inline: true,
      ed: (c) => `border-top: 1px solid ${c}; border-bottom: 1px solid ${c}; padding-left: 0; padding-right: 0; font-family: ${MONO}; font-size: .9em;` },
    popup: { name: 'Pop-up', note: 'A small pill at the side of the page, for short gains.',
      box: () => `border: 1px solid #cfcabf; border-radius: 999px; background-color: #ffffff; color: #25231f; font-family: sans-serif;`, head: c => `color: ${c}; font-weight: bold;`, inline: true, fit: 'right',
      ed: (c, d) => `width: fit-content; max-width: 92%; margin-left: auto; margin-right: 4%; border: 1px solid ${d ? '#3d414b' : '#dcd8cf'}; border-radius: 999px; padding: .3em 1.1em; background: ${d ? '#2b2e36' : '#fff'}; color: ${d ? '#eef0f5' : '#25231f'}; box-shadow: 0 3px 10px rgba(0,0,0,${d ? .3 : .08}); font-family: ${SANS};` },
    illum: { name: 'Illuminated', note: 'A manuscript panel in red and cream. For fantasy with no game screen.',
      box: () => `border: 2px solid #b33a23; background-color: #fbf3de; color: #2e2416; font-family: serif; font-style: italic;`, head: () => `color: #b33a23; font-size: .78em; font-weight: bold; font-style: normal; letter-spacing: .1em; text-transform: uppercase;`,
      ed: (c, d) => `border: 2px solid #b33a23; outline: 1px solid ${d ? '#7d6a47' : '#c9b27c'}; outline-offset: 2px; background: ${d ? '#241f17' : '#fbf3de'}; color: ${d ? '#efe6d2' : '#2e2416'}; font-family: ${SERIF}; font-style: italic;`, symCol: '#b33a23' },
    code: { name: 'Green code', note: 'Glowing green letters on a black screen.', dark: true,
      box: () => `border: 1px solid #1fae54; background-color: #020a05; color: #7dffa8; font-family: monospace;`, head: () => `color: #2fd070; font-size: .75em; letter-spacing: .16em; text-transform: uppercase;`,
      ed: () => `border: 1px solid #1fae54; background: #020a05 repeating-linear-gradient(180deg, rgba(60,255,130,.07) 0 1px, transparent 1px 4px); color: #7dffa8; text-shadow: 0 0 6px rgba(80,255,150,.55); box-shadow: 0 0 12px rgba(40,220,110,.22), inset 0 0 18px rgba(40,220,110,.10); font-family: ${MONO}; font-size: .9em;`, symCol: 'text' },
    own: { name: 'Make your own', note: 'Pick the colour and how the box is drawn.' },
  };
  // "Make your own": settings.litrpg.own = { colour: 'kind' or #rrggbb, frame, corners, fill, letters }
  const OWN_DEF = { colour: 'kind', frame: 'line', corners: 'round', fill: 'tint', letters: 'page' };
  const OWN_OPTS = { frame: [['line', 'Line'], ['double', 'Double line'], ['bar', 'Side bar'], ['none', 'None']], corners: [['square', 'Square'], ['round', 'Round']], fill: [['tint', 'Tint'], ['solid', 'Solid'], ['none', 'None']], letters: [['page', 'Page font'], ['type', 'Typewriter'], ['serif', 'Serif']] };
  const SWATCHES = ['#3d6fd1', '#2f8f5b', '#7a55c7', '#c2452d', '#a87610', '#1c8c94', '#b3407a', '#4a4f57'];
  function own() { const o = Object.assign({}, OWN_DEF, cfg().own || {}); for (const k of Object.keys(OWN_OPTS)) if (!OWN_OPTS[k].some(([v]) => v === o[k])) o[k] = OWN_DEF[k]; if (o.colour !== 'kind' && !hexOK(o.colour)) o.colour = 'kind'; return o; }
  function ownCSS(k, dark, plain) {
    const o = own(), c = o.colour === 'kind' ? COL[k] : o.colour, solid = o.fill === 'solid';
    const frame = { line: `border: 1.5px solid ${c};`, double: `border: 4px double ${c};`, bar: `border-left: 5px solid ${c};`, none: '' }[o.frame];
    const bg = solid ? c : o.fill === 'tint' ? (plain || !dark ? mix(c, .12) : mix(c, .22, '#1c1d21')) : '';
    const ink = solid ? '#ffffff' : o.fill === 'tint' ? (plain || !dark ? '#25231f' : '#eef0f5') : '';
    const font = { page: plain ? '' : 'font-family: inherit; font-size: 1em;', type: `font-family: ${plain ? 'monospace' : MONO};`, serif: `font-family: ${plain ? 'serif' : SERIF};` }[o.letters];
    return `${frame}${o.corners === 'round' ? ' border-radius: 10px;' : ''}${bg ? ` background${plain ? '-color' : ''}: ${bg};` : ''}${ink ? ` color: ${ink};` : ''} ${font}`.trim();
  }
  const lookId = () => (LOOKS[cfg().boxLook] ? cfg().boxLook : 'today');
  const active = () => lookId() !== 'today';
  const splitOn = () => cfg().split !== false;
  const headCol = (id, k) => { if (id !== 'own') return COL[k]; const o = own(); return o.fill === 'solid' ? '#ffffff' : (o.colour === 'kind' ? COL[k] : o.colour); };

  // ---- symbols (while writing)
  const WARN = 'M256 40 500 470H12zM232 190h48v150h-48zM232 372h48v46h-48z';
  const symPath = key => key === '!warn' ? WARN : (window.UnwipSymbolData && window.UnwipSymbolData[key] ? window.UnwipSymbolData[key][4] : '');
  const symFor = k => { const f = cfg().symFor || {}; return symPath(f[k]) ? f[k] : DEF_SYM[k]; };
  const symURL = key => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Cpath fill-rule='evenodd' d='${symPath(key)}'/%3E%3C/svg%3E")`;
  const symSVG = (key, colour, size = 18) => `<svg viewBox="0 0 512 512" width="${size}" height="${size}" aria-hidden="true" style="flex: none; vertical-align: -.18em"><path fill-rule="evenodd" d="${symPath(key)}" fill="${colour}"/></svg>`;
  // skills that have their own symbol in a skill tree: name (lower case) -> symbol key
  let skills = [];
  async function loadSkills() {
    const out = [];
    try {
      const list = (await U.api.buildList()) || [];
      for (const it of list) { if (!it || it.kind !== 'tree') continue; const full = it.data ? it : await U.api.buildLoad(it.id); const d = full && (typeof full === 'string' ? JSON.parse(full) : full).data; for (const s of (d && d.skills) || []) if (s && s.sym && symPath(s.sym) && String(s.name || '').trim().length >= 3) out.push([String(s.name).trim().toLowerCase(), s.sym]); }
    } catch {}
    skills = out.sort((a, b) => b[0].length - a[0].length);
    return skills;
  }
  const skillSym = text => { if (cfg().skillSym === false || !skills.length) return ''; const t = String(text || '').toLowerCase(); const hit = skills.find(([n]) => { const i = t.indexOf(n); return i >= 0 && !/[\p{L}\p{N}]/u.test(t[i - 1] || '') && !/[\p{L}\p{N}]/u.test(t[i + n.length] || ''); }); return hit ? hit[1] : ''; };

  // ---- while writing: one <style> block for the chosen look
  const SEL = (dark, extra) => ['#editor', '.editor'].map(e => `html${dark ? '[data-theme="dark"]' : ''} body.litrpg ${e} p.lit-sys:not(.lit-plain)${extra}`).join(', ');
  const edCSS = (id, k, dark) => id === 'own' ? ownCSS(k, dark) : LOOKS[id].ed(dark ? LIT[k] : COL[k], dark, k);
  function css() {
    const id = lookId(), c = cfg(); let out = '';
    if (id !== 'today') {
      out += `${SEL(false, '')} { border: 0; border-radius: 0; background: none; box-shadow: none; font-family: inherit; font-size: .95em; letter-spacing: 0; padding: .45em .9em; }\n`;
      for (const dark of [false, true]) for (const k of KEYS) out += `${SEL(dark, k === 'sys' ? '' : '.lit-k-' + k)} { ${edCSS(id, k, dark)} }\n`;
    }
    if (c.symbols) {
      const sc = (id !== 'today' && id !== 'own' && LOOKS[id].symCol) || 'kind';
      out += `${SEL(false, '::before')} { content: ""; display: inline-block; width: 1.05em; height: 1.05em; margin-right: .45em; vertical-align: -.18em; background-color: currentColor; -webkit-mask: var(--lit-sym) center / contain no-repeat; mask: var(--lit-sym) center / contain no-repeat; }\n`;
      for (const k of KEYS) {
        const sel = k === 'sys' ? '' : '.lit-k-' + k;
        out += `${SEL(false, sel)} { --lit-sym: ${symURL(symFor(k))}; }\n`;
        if (sc !== 'text') for (const dark of [false, true]) out += `${SEL(dark, sel + '::before')} { background-color: ${sc === 'kind' ? ((dark || (LOOKS[id] && LOOKS[id].dark)) ? LIT[k] : COL[k]) : sc}; }\n`;
      }
      if (id === 'own' && own().fill === 'solid') out += `${SEL(false, '::before')} { background-color: currentColor !important; }\n`;
      for (const key of new Set(skills.map(s => s[1]))) out += `${SEL(false, '.lit-sy-' + key)} { --lit-sym: ${symURL(key)}; }\n`;
    }
    return out;
  }
  function apply() {
    let st = document.getElementById('lit-look-css');
    const text = cfg().on ? css() : '';
    if (!text) { if (st) st.remove(); return; }
    if (!st) { st = document.createElement('style'); st.id = 'lit-look-css'; document.head.appendChild(st); }
    if (st.textContent !== text) st.textContent = text;
  }
  // the classes a paragraph gets while writing (litrpg.js markSys): its kind, and a skill's own symbol
  function classesFor(text) {
    if (!active() && !cfg().symbols) return [];
    const k = kindOf(text), out = k === 'sys' ? [] : ['lit-k-' + k];
    if (cfg().symbols) { const s = skillSym(text); if (s) out.push('lit-sy-' + s); }
    return out;
  }

  // ---- e-book, Kindle preview and Royal Road: plain styles only
  const plainBox = (id, k) => id === 'own' ? ownCSS(k, false, true) : LOOKS[id].box(COL[k], k);
  const plainHead = (id, k) => id === 'own' ? `color: ${headCol('own', k)}; font-size: .75em; font-weight: bold; letter-spacing: .09em; text-transform: uppercase;` : LOOKS[id].head(COL[k], k);
  // text: the paragraph's words; inner: its formatted HTML as the caller made it (used when the heading isn't split off);
  // short: 'fit' for a lone short message that should fit its words. Returns '' for the default look (caller keeps its own box).
  function ebookHTML(text, inner, o = {}) {
    const id = lookId(); if (id === 'today') return '';
    const k = kindOf(text), L = LOOKS[id], C = Clip();
    const one = !(C && C.SYSMSG.multi && C.SYSMSG.multi(text)), sp = one && splitOn() && o.plainRuns !== false ? split(text) : null;
    const fit = o.short === 'fit' || L.fit ? `display: table; ${L.fit === 'right' ? 'margin-left: auto; margin-right: 1.2em;' : 'margin-left: 1.2em; margin-right: auto;'}` : 'margin-left: 1.2em; margin-right: 1.2em;';
    const box = `text-indent: 0; margin-top: .6em; margin-bottom: .6em; padding: .4em .8em; font-size: .92em; page-break-inside: avoid; break-inside: avoid; ${fit} ${plainBox(id, k)}`;
    let body;
    if (sp && sp.head) body = L.inline ? `<span style="${plainHead(id, k)}">${esc(sp.head)}</span> ${esc(sp.body)}` : `<span style="display: block; ${plainHead(id, k)}">${esc(sp.head)}</span>${esc(sp.body)}`;
    else body = sp ? esc(sp.body) : inner;
    return `<div class="sysbox" style="${box}">${body}</div>`;
  }
  // Royal Road: the style for the table cell that holds the message(s)
  const rrCell = text => { const id = lookId() === 'today' ? null : lookId(); return id ? `${plainBox(id, kindOf(text))} padding: 8px 12px;` : ''; };

  // ---- a sample for Settings (the look as it shows while writing)
  const SAMPLE = ['[Level Up! You are now Level 5]', '[Skill gained: Steady Guard (Rank I)]', '[Warning: Your lantern oil is running low]', '[Quest: Return the ferryman’s bell]'];
  function sampleHTML() {
    const id = lookId(), c = cfg(), dark = document.documentElement.dataset.theme === 'dark';
    return SAMPLE.map(t => {
      const k = kindOf(t), base = 'margin: 6px 0; padding: .45em .9em; text-indent: 0; font-size: .95em;';
      const st = id === 'today' ? `${base} border: 1px solid rgba(80,140,230,.55); border-left: 4px solid rgba(80,140,230,.85); border-radius: 6px; background: rgba(80,140,230,.08); font-family: ${MONO}; font-size: .88em;` : `${base} ${edCSS(id, k, dark)}`;
      const sc = (id !== 'today' && id !== 'own' && LOOKS[id].symCol) || 'kind';
      const col = (id === 'own' && own().fill === 'solid') || sc === 'text' ? 'currentColor' : sc === 'kind' ? ((dark || (LOOKS[id] && LOOKS[id].dark)) ? LIT[k] : COL[k]) : sc;
      return `<p class="lit-sample" style="${st}">${c.symbols ? symSVG(symFor(k), col, 17) + ' ' : ''}${esc(t)}</p>`;
    }).join('');
  }

  U.on('project', () => { loadSkills().then(apply); });
  setTimeout(() => { apply(); loadSkills().then(apply); }, 0);
  return { cfg, book, BOOK_KEYS, LOOKS, KEYS, KIND_NAMES, COL, LIT, OWN_OPTS, SWATCHES, DEF_SYM, kindOf, split, lookId, active, splitOn, own, apply, classesFor, ebookHTML, rrCell, sampleHTML, symFor, symSVG, symPath, loadSkills, skillSym, _css: css };
})();
