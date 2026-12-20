// Unwip - tools for LitRPG and GameLit (switched on in Settings › LitRPG tools):
//   - brackets close themselves: type [ and you get [|], type ] at the end and it steps over (like a code editor)
//   - system messages: a paragraph that's one [bracketed message] shows as a system box while you write. In the book it
//     stays plain bracketed text, the way LitRPG is published, so every export, e-book and Word file keeps it.
//   - text shortcuts: type ;lvl then space and it becomes "[Level Up! You are now Level |]". Comes with a starter set,
//     and you can add your own (any book, any genre). | marks where the cursor goes.
window.UnwipLitRPG = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { $, $$, esc, S, editor } = U;
  if (!editor) return null;

  const STARTER = [
    [';lvl', '[Level Up! You are now Level |]'],
    [';skill', '[New Skill Acquired: |]'],
    [';quest', '[Quest Received: |]'],
    [';qdone', '[Quest Complete: |]'],
    [';item', '[Item Obtained: |]'],
    [';title', '[Title Earned: |]'],
    [';stat', '[+1 |]'],
    [';warn', '[Warning: |]'],
    [';sys', '[System: |]'],
    [';status', '[Status]\n[Name: |]\n[Level: ]\n[Class: ]\n[HP: ] [MP: ] [Stamina: ]\n[Strength: ] [Agility: ] [Intelligence: ]'],
  ];
  const stored = () => Object.assign({ on: false, pair: true, look: true }, (S.settings && S.settings.litrpg) || {});
  // a safe start (safestart.js) leaves the tools off for the session without changing the setting; switching them on
  // in Settings during it brings them back
  let safeOff = !!window.UNWIP_SAFE;
  const cfg = () => { const c = stored(); if (safeOff) c.on = false; return c; };
  const snippets = () => (S.settings && Array.isArray(S.settings.snippets)) ? S.settings.snippets : (cfg().on ? STARTER : []);
  async function setCfg(patch) { if (patch && patch.on) safeOff = false; S.settings = await U.api.setSettings({ litrpg: Object.assign(stored(), patch) }); apply(); }

  // ---- system messages look
  const SYS = window.FolioClip.SYSMSG;   // the paragraph is [one message] (or [a] [b] side by side): clipboard.js
  // A short message on its own ([I am], [System will do]) reads like the System talking, so it can have a box that fits
  // the words, or no box at all (Settings › LitRPG). Several messages in a row (a status screen) always get the full box.
  const SHORT_MAX = 70;
  const shortStyle = () => (cfg().short === 'fit' || cfg().short === 'plain') ? cfg().short : 'full';
  const isSys = t => SYS.test(t || '');
  // t: the paragraph's text; before/after: the paragraphs next to it (text), to tell a lone message from a block
  const isShort = (t, before, after) => isSys(t) && String(t).trim().length <= SHORT_MAX && !SYS.multi(t) && !isSys(before) && !isSys(after);
  function markSys(root) {
    const on = cfg().on && cfg().look, mode = shortStyle(), Box = window.UnwipSysBox;
    const kids = [...(root || editor).children];
    kids.forEach((p, i) => {
      if (!/^(P|DIV)$/.test(p.tagName)) return;
      const is = on && SYS.test(p.textContent || '');
      // the nearest paragraph with words on each side (a blank line doesn't split a status screen)
      const sib = (j, d) => { for (; kids[j]; j += d) { const q = kids[j]; if (!/^(P|DIV)$/.test(q.tagName)) return ''; if ((q.textContent || '').trim()) return q.textContent; } return ''; };
      const short = is && mode !== 'full' && isShort(p.textContent, sib(i - 1, -1), sib(i + 1, 1));
      const want = { 'lit-sys': is, 'lit-fit': short && mode === 'fit', 'lit-plain': short && mode === 'plain' };
      let changed = false;
      for (const [k, v] of Object.entries(want)) if (v !== p.classList.contains(k)) { p.classList.toggle(k, v); changed = true; }
      // the kind of message and a skill's own symbol, for the chosen look (sysbox.js); none with the default look
      const extra = is && Box ? Box.classesFor(p.textContent || '') : [];
      for (const k of [...p.classList]) if (/^lit-(k|sy)-/.test(k) && !extra.includes(k)) { p.classList.remove(k); changed = true; }
      for (const k of extra) if (!p.classList.contains(k)) { p.classList.add(k); changed = true; }
      if (changed && !p.className) p.removeAttribute('class');
    });
  }
  let markT = null;
  const markSoon = () => { clearTimeout(markT); markT = setTimeout(() => markSys(), 120); };
  function apply() { document.body.classList.toggle('litrpg', cfg().on); if (window.UnwipSysBox) window.UnwipSysBox.apply(); markSys(); }

  // ---- brackets that close themselves
  const PAIRS = { '[': ']', '{': '}' };
  const charAfter = () => { const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return ''; const n = s.anchorNode, o = s.anchorOffset; return n.nodeType === 3 ? (n.nodeValue[o] || '') : ''; };
  const charBefore = () => { const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return ''; const n = s.anchorNode, o = s.anchorOffset; return n.nodeType === 3 && o > 0 ? n.nodeValue[o - 1] : ''; };
  editor.addEventListener('beforeinput', e => {
    const c = cfg(); if (!c.on || e.isComposing || S.programmatic) return;
    if (e.inputType === 'insertText' && e.data && e.data.length === 1) {
      const ch = e.data, sel = getSelection();
      if (c.pair && PAIRS[ch]) {
        const after = charAfter();
        if (after && /[\p{L}\p{N}]/u.test(after)) return;   // straight before a word: just the bracket
        e.preventDefault();
        if (!sel.isCollapsed) { const t = sel.toString(); document.execCommand('insertText', false, ch + t + PAIRS[ch]); return; }   // wrap the selection
        document.execCommand('insertText', false, ch + PAIRS[ch]);
        const s = getSelection(); if (s.anchorNode && s.anchorNode.nodeType === 3) { const r = document.createRange(); r.setStart(s.anchorNode, s.anchorOffset - 1); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
        return;
      }
      if (c.pair && (ch === ']' || ch === '}') && charAfter() === ch) {   // typing the closing bracket that's already there: step over it
        e.preventDefault(); sel.modify('move', 'forward', 'character'); return;
      }
    }
    if (c.pair && e.inputType === 'deleteContentBackward' && getSelection().isCollapsed) {   // Backspace on an empty pair takes both
      const b = charBefore(), a = charAfter();
      if (PAIRS[b] && PAIRS[b] === a) { e.preventDefault(); const s = getSelection(); s.modify('extend', 'forward', 'character'); s.collapseToEnd(); s.modify('extend', 'backward', 'character'); s.modify('extend', 'backward', 'character'); document.execCommand('delete'); }
    }
  }, true);

  // ---- text shortcuts: the shortcut, then space, Tab or Enter
  function expand(trigger) {
    const list = snippets(); if (!list.length) return false;
    const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return false;
    const n = sel.anchorNode, o = sel.anchorOffset; if (!n || n.nodeType !== 3 || !editor.contains(n)) return false;
    const before = n.nodeValue.slice(0, o);
    const hit = list.filter(([k]) => k && before.endsWith(k) && (before.length === k.length || /\s|[(\["“]/.test(before[before.length - k.length - 1]))).sort((a, b) => b[0].length - a[0].length)[0];
    if (!hit) return false;
    const [k, text] = hit;
    const r = document.createRange(); r.setStart(n, o - k.length); r.setEnd(n, o); sel.removeAllRanges(); sel.addRange(r);
    const parts = text.split('\n'), caretPart = parts.findIndex(p => p.includes('|'));
    S.programmatic = true;
    try {
      parts.forEach((p, i) => { if (i) document.execCommand('insertParagraph'); document.execCommand('insertText', false, p.replace('|', '')); });
    } finally { S.programmatic = false; }
    // put the cursor where the | was
    if (caretPart >= 0) {
      const back = parts.slice(caretPart).join('\n').length - parts[caretPart].indexOf('|') - 1;
      let left = back; const s = getSelection();
      while (left-- > 0) s.modify('move', 'backward', 'character');
    }
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  editor.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === ' ' || e.key === 'Tab' || e.key === 'Enter') && snippets().length) { if (expand(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); } }
    // Enter just before a closing bracket that ends the paragraph: you've finished inside the brackets, so the bracket
    // stays on this line instead of moving down with the cursor
    if (e.key === 'Enter' && !e.shiftKey && cfg().on && cfg().pair) {
      const sel = getSelection(), n = sel.anchorNode, o = sel.anchorOffset;
      if (sel.isCollapsed && n && n.nodeType === 3 && /^[\]}]\s*$/.test(n.nodeValue.slice(o)) && !n.nextSibling) sel.modify('move', 'forward', 'character');
    }
  }, true);
  editor.addEventListener('input', markSoon);
  U.on('doc', () => setTimeout(() => markSys(), 0));

  // ---- Settings
  async function shortcutsDialog() {
    let list = snippets().map(x => [...x]);
    const body = document.createElement('div'); body.className = 'lit-sn';
    const draw = () => {
      body.innerHTML = `<p class="hint">Type a shortcut, then space, and it becomes the text. A | marks where the cursor lands; a new line starts a new paragraph (write it as \\n). Any genre: “;ms” for a long name, “;sig” for a sign-off…</p>
        <div class="lit-rows">${list.map(([k, t], i) => `<div class="lit-row" data-i="${i}"><input data-k value="${esc(k)}" placeholder=";lvl"><input data-t value="${esc(t.replace(/\n/g, '\\n'))}" placeholder="[Level Up! You are now Level |]"><button class="icon-btn small" data-del title="Remove">×</button></div>`).join('')}</div>
        <div class="lit-acts"><button class="btn small ghost" id="lit-add">+ Add a shortcut</button><button class="btn small ghost" id="lit-starter">Add the LitRPG starter set</button></div>`;
      $$('.lit-row', body).forEach(row => { const i = +row.dataset.i; $('[data-k]', row).oninput = e => { list[i][0] = e.target.value.trim(); }; $('[data-t]', row).oninput = e => { list[i][1] = e.target.value.replace(/\\n/g, '\n'); }; $('[data-del]', row).onclick = () => { list.splice(i, 1); draw(); }; });
      $('#lit-add', body).onclick = () => { list.push([';', '']); draw(); $$('[data-k]', body).pop().focus(); };
      $('#lit-starter', body).onclick = () => { for (const s of STARTER) if (!list.some(([k]) => k === s[0])) list.push([...s]); draw(); };
    };
    draw();
    if (!(await U.modal({ title: 'Text shortcuts', body, wide: true, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Save', value: true, kind: 'primary' }] }))) return;
    S.settings = await U.api.setSettings({ snippets: list.filter(([k, t]) => k && t) });
    U.toast('Text shortcuts saved.');
  }
  // the look of the boxes, your own look, symbols and bracket styles (sysbox.js draws them; owner, 21 Dec)
  function boxSettings() {
    const B = window.UnwipSysBox; if (!B) return '';
    const c = B.cfg(), bk = S.project && S.slug ? (S.project.title || 'this book') : '';
    const id = B.lookId(), o = B.own(), on = Array.isArray(c.brackets) ? c.brackets : ['sq'], P = window.FolioClip.SYSMSG.pairs;
    const pill = (group, v, label, cur) => `<button type="button" class="lit-pill ${v === cur ? 'on' : ''}" data-own="${group}" data-v="${v}">${label}</button>`;
    const ownRows = id !== 'own' ? '' : `<div class="lit-own">
        <div class="lit-ownrow"><span>Colour</span><button type="button" class="lit-pill ${o.colour === 'kind' ? 'on' : ''}" data-own="colour" data-v="kind">By kind of message</button>${B.SWATCHES.map(h => `<button type="button" class="lit-sw ${o.colour === h ? 'on' : ''}" data-own="colour" data-v="${h}" style="background:${h}" title="${h}" aria-label="Colour ${h}"></button>`).join('')}<label class="lit-any">Any colour <input type="color" data-owncol value="${o.colour === 'kind' ? '#3d6fd1' : o.colour}"></label></div>
        ${[['frame', 'Frame'], ['corners', 'Corners'], ['fill', 'Fill'], ['letters', 'Letters']].map(([g, l]) => `<div class="lit-ownrow"><span>${l}</span>${B.OWN_OPTS[g].map(([v, t]) => pill(g, v, t, o[g])).join('')}</div>`).join('')}
      </div>`;
    const BR = [['sq', 'Square'], ['lent', 'Lenticular'], ['dangle', 'Double angle'], ['corner', 'Corner'], ['angle', 'Angle'], ['curly', 'Curly'], ['guil', 'Guillemets'], ['wsq', 'White square']];
    return `<div class="field full lit-box"><div class="lit-for">${bk ? `For this book: <b>${esc(bk)}</b>${B.book() ? ` <button type="button" class="link-btn" data-boxreset>Use the starting look instead</button>` : ''}` : 'The starting look for books that haven’t chosen their own. Open a book to choose one for it.'}</div><label>The look of the boxes</label>
        <select data-boxsel="boxLook">${Object.entries(B.LOOKS).map(([k, L]) => `<option value="${k}" ${id === k ? 'selected' : ''}>${esc(L.name)}</option>`).join('')}</select>
        <div class="hint">${esc(B.LOOKS[id].note)} Used while you write, in e-books when that is ticked above, and in Copy for Royal Road with “The look from my book”.</div>
        ${ownRows}
        <div class="lit-samples">${B.sampleHTML()}</div>
        <label class="check full"><input type="checkbox" data-box="split" ${c.split !== false ? 'checked' : ''} ${id === 'today' ? 'disabled' : ''}> In e-books, put the heading on its own line (“Level Up” above “You are now Level 5”)</label>
        <label class="check full"><input type="checkbox" data-box="symbols" ${c.symbols ? 'checked' : ''}> Show a symbol in each box while I write</label>
        <div class="lit-syms ${c.symbols ? '' : 'hidden'}">
          ${B.KEYS.map(k => `<button type="button" class="lit-symbtn" data-sym="${k}" title="Change the symbol">${B.symSVG(B.symFor(k), 'currentColor', 18)}<span>${esc(B.KIND_NAMES[k])}</span></button>`).join('')}
          <label class="check full"><input type="checkbox" data-box="skillSym" ${c.skillSym !== false ? 'checked' : ''}> When a message names a skill from one of my skill trees, use that skill’s own symbol</label>
          <div class="hint">Symbols show while you write. E-books and the Royal Road copy leave them out.</div>
        </div>
        <label>Brackets that make a system message</label>
        <div class="lit-brs">${BR.map(([k, n]) => `<label class="lit-br ${on.includes(k) || k === 'sq' ? 'on' : ''}"><input type="checkbox" data-br="${k}" ${on.includes(k) || k === 'sq' ? 'checked' : ''} ${k === 'sq' ? 'disabled' : ''}><b>${esc(P[k][0])} ${esc(P[k][1])}</b><span>${n}</span></label>`).join('')}</div>
        <div class="hint">Square brackets always count. Tick another style only if this book uses it for system messages: a paragraph that is entirely inside those brackets becomes a box.</div>
      </div>`;
  }
  // a book open: its own choice, kept with the book; none open: the starting choice (settings)
  async function setBox(patch) {
    if (S.project && S.slug) { S.project.litBox = Object.assign({}, S.project.litBox || {}, patch); U.scheduleMeta(); apply(); return; }
    await setCfg(patch);
  }
  function boxWire(f, draw) {
    const B = window.UnwipSysBox; if (!B) return;
    $$('[data-box]', f).forEach(i => i.onchange = async () => { await setBox({ [i.dataset.box]: i.checked }); draw(); });
    $$('[data-boxsel]', f).forEach(sl => sl.onchange = async () => { await setBox({ [sl.dataset.boxsel]: sl.value }); draw(); });
    const rs = $('[data-boxreset]', f); if (rs) rs.onclick = () => { delete S.project.litBox; U.scheduleMeta(); apply(); draw(); };
    $$('[data-own]', f).forEach(b => b.onclick = async () => { await setBox({ own: Object.assign(B.own(), { [b.dataset.own]: b.dataset.v }) }); draw(); });
    const col = $('[data-owncol]', f); if (col) col.onchange = async () => { await setBox({ own: Object.assign(B.own(), { colour: col.value }) }); draw(); };
    $$('[data-sym]', f).forEach(b => b.onclick = async () => { if (!window.UnwipSymbols) return; const k = await window.UnwipSymbols.pick({ id: 'sysbox', title: `A symbol for: ${B.KIND_NAMES[b.dataset.sym]}`, current: B.symFor(b.dataset.sym) }); if (k) { await setBox({ symFor: Object.assign({}, B.cfg().symFor || {}, { [b.dataset.sym]: k }) }); draw(); } });
    $$('[data-br]', f).forEach(i => i.onchange = async () => { const on = $$('[data-br]', f).filter(x => x.checked).map(x => x.dataset.br); await setBox({ brackets: on.includes('sq') ? on : ['sq', ...on] }); draw(); });
  }
  function settingsSection(host) {
    const f = host.querySelector('#s-litrpg'); if (!f) return;
    const draw = () => {
      const c = cfg();
      f.innerHTML = `<label class="check full"><input type="checkbox" data-lit="on" ${c.on ? 'checked' : ''}> LitRPG and GameLit tools</label>
        <div class="lit-sub ${c.on ? '' : 'hidden'}">
          <label class="check full"><input type="checkbox" data-lit="pair" ${c.pair ? 'checked' : ''}> Brackets close themselves: type <b>[</b> and get <b>[ ]</b> (also { })</label>
          <label class="check full"><input type="checkbox" data-lit="look" ${c.look ? 'checked' : ''}> Show [system messages] as boxes while I write (the book keeps plain brackets)</label>
          <label class="check full"><input type="checkbox" data-lit="ebook" ${c.ebook ? 'checked' : ''}> Make [system messages] boxes in e-books too (EPUB and Kindle; Word and print keep plain brackets)</label>
          <div class="field full"><label>A short message on its own, like [I am]</label><select data-litsel="short">${[['full', 'Full-width box, like the rest'], ['fit', 'Box that fits the words'], ['plain', 'No box, just bold [brackets]']].map(([v, l]) => `<option value="${v}" ${shortStyle() === v ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="hint">Several messages in a row, like a status screen, always get the full box. Used while you write, in e-books and in the Royal Road copy.</div></div>
          ${boxSettings()}
          <div class="field"><label>Stats, skills and items in the book</label><button class="btn" type="button" id="lit-ledger">LitRPG ledger…</button></div>
        </div>
        <div class="field"><label>Shortcuts like ;lvl → [Level Up! …]</label><button class="btn" type="button" id="lit-sn">Text shortcuts… (${snippets().length})</button></div>`;
      $$('[data-lit]', f).forEach(i => i.onchange = async () => { const patch = { [i.dataset.lit]: i.checked }; if (i.dataset.lit === 'on' && i.checked && !(S.settings && Array.isArray(S.settings.snippets))) S.settings = await U.api.setSettings({ snippets: STARTER }); await setCfg(patch); draw(); });
      $$('[data-litsel]', f).forEach(sl => sl.onchange = () => setCfg({ [sl.dataset.litsel]: sl.value }));
      boxWire(f, draw);
      $('#lit-sn', f).onclick = async () => { await shortcutsDialog(); draw(); };
      const lg = $('#lit-ledger', f); if (lg) lg.onclick = () => { const m = f.closest('.modal-back'); if (m) m.querySelector('.m-foot .btn').click(); window.UnwipLedger && window.UnwipLedger.open(); };
    };
    draw();
  }
  setTimeout(apply, 0);
  U.on('project', () => setTimeout(apply, 0));
  return { settingsSection, shortcutsDialog, markSys, apply, STARTER, shortStyle, isShort, isSys, _test: { expand, SYS } };
})();
