// Unwip - comments and footnotes.
// Comments: <span class="cmt" data-cid data-note data-at> around the text. Never exported.
// Footnotes: <sup class="fn" contenteditable="false" data-fn="note text">. Exported as real footnotes in Word,
// pop-up notes in e-books, and notes at the end of each chapter in PDF / Google Docs.
window.UnwipNotes = (function () {
  'use strict';
  const U = window.__unwip;
  const { $, $$, esc, editor, S, I } = U;
  const panel = $('#notes-panel');
  const list = $('#np-list');
  const hasHL = typeof Highlight !== 'undefined' && CSS.highlights;
  let isOpen = false;
  const T = () => window.UnwipCmtTags;
  // tags (beta, 3 Dec): which comments show, and from where
  let scope = 'chapter', filt = null, book = null, bookFor = null;   // filt: null all, '' no tag, else a tag

  const UNDO = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘Z' : 'Ctrl+Z';
  const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const inEditor = () => { const s = getSelection(); return s.rangeCount && editor.contains(s.anchorNode) && S.docId; };
  const changed = () => { U.scheduleSave(); };
  const fmtDate = iso => { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch { return ''; } };

  // ---- comments
  function wordAround(sel) {
    const n = sel.anchorNode, o = sel.anchorOffset;
    if (n.nodeType !== 3) return null;
    const t = n.nodeValue; let a = o, b = o;
    while (a > 0 && /[\p{L}\p{N}'’-]/u.test(t[a - 1])) a--;
    while (b < t.length && /[\p{L}\p{N}'’-]/u.test(t[b])) b++;
    if (a === b) return null;
    const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b); return r;
  }
  function addComment() {
    if (!inEditor()) { U.toast('Click in your writing first, or select the words you want to comment on.'); return; }
    const sel = getSelection();
    let r = sel.getRangeAt(0);
    if (r.collapsed) r = wordAround(sel);
    if (!r || !r.toString().trim()) { U.toast('Select the words you want to comment on, then press Ctrl+Alt+M.'); return; }
    const id = newId('c'), at = new Date().toISOString();
    const blocks = [...editor.children].filter(b => r.intersectsNode(b));
    let last = null;
    for (const b of blocks) {
      const br = document.createRange(); br.selectNodeContents(b);
      if (b.contains(r.startContainer)) br.setStart(r.startContainer, r.startOffset);
      if (b.contains(r.endContainer)) br.setEnd(r.endContainer, r.endOffset);
      if (br.collapsed || !br.toString().trim()) continue;
      const span = document.createElement('span');
      span.className = 'cmt'; span.dataset.cid = id; span.dataset.note = ''; span.dataset.at = at;
      span.appendChild(br.extractContents());
      br.insertNode(span);
      last = span;
    }
    if (!last) return;
    const after = document.createRange(); after.setStartAfter(last); after.collapse(true);
    sel.removeAllRanges(); sel.addRange(after);
    changed();
    made = id;   // Ctrl/Cmd+Z right after takes the comment off again
    // writer mode (focus): no panel, just the highlight; the note can be written after (beta, 1 Dec)
    if (document.body.classList.contains('writer')) { render(); U.toast('Comment added. Write its note in Comments once you leave writer mode.', '', 5000); return; }
    if (scope === 'book') { scope = 'chapter'; filt = null; }
    open(true);
    render();
    focusCard(`[data-cid="${id}"] textarea`);
  }
  // ---- typing right after a comment stays outside it (beta, 1 Dec: everything typed after it joined the comment,
  // so the highlight grew forever). The browser puts text typed at the end of an inline span inside the span, so the
  // first letter typed there goes in with insertHTML, which places it after the span and keeps it on the undo list.
  // From the next letter on, the cursor is in plain text again.
  let made = null;
  function cmtEndingAt(r) {
    if (!r || !r.collapsed) return null;
    const n = r.startContainer, o = r.startOffset;
    const el = (n.nodeType === 3 ? n.parentElement : n);
    const c = el && el.closest && el.closest('span.cmt');
    if (c && editor.contains(c)) {   // inside a comment: only at its very end
      const rest = document.createRange(); rest.setStart(n, o); rest.setEnd(c, c.childNodes.length);
      return rest.toString() ? null : c;
    }
    let prev = n.nodeType === 3 ? (o === 0 ? n.previousSibling : null) : n.childNodes[o - 1];
    if (n.nodeType === 3 && o === 0 && !prev) return null;
    while (prev && prev.nodeType === 3 && !prev.data) prev = prev.previousSibling;
    return prev && prev.nodeType === 1 && prev.matches('span.cmt') ? prev : null;
  }
  editor.addEventListener('beforeinput', e => {
    if (e.defaultPrevented) return;
    if (e.inputType === 'historyUndo' && made) {   // undo a comment just made: take its highlight off
      const id = made; made = null;
      if (!$$(`span.cmt[data-cid="${id}"]`, editor).length) return;
      e.preventDefault(); resolve(id); U.toast('Comment taken off.');
      return;
    }
    if (e.inputType !== 'insertText' || !e.data || S.programmatic) return;
    const sel = getSelection(); if (!sel.rangeCount) return;
    const c = cmtEndingAt(sel.getRangeAt(0)); if (!c) return;
    e.preventDefault();
    const r = document.createRange(); r.setStartAfter(c); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
    const t = e.data.replace(/ /g, '\u00a0');   // a lone space would be dropped
    document.execCommand('insertHTML', false, `<span>${esc(t)}</span>`);
  });
  editor.addEventListener('input', e => { if (e.inputType !== 'historyUndo') made = null; });
  function comments() {
    const map = new Map();
    for (const s of $$('span.cmt[data-cid]', editor)) {
      const id = s.dataset.cid;
      if (!map.has(id)) map.set(id, { id, note: s.dataset.note || '', at: s.dataset.at || '', by: s.dataset.by || '', spans: [] });
      map.get(id).spans.push(s);
    }
    return [...map.values()];
  }
  function setNote(id, text) { for (const s of $$(`span.cmt[data-cid="${id}"]`, editor)) s.dataset.note = text; seen.set(id, text); changed(); }
  function resolve(id) {
    for (const s of $$(`span.cmt[data-cid="${id}"]`, editor)) s.replaceWith(...s.childNodes);
    editor.normalize(); seen.delete(id); changed(); render();
  }

  // ---- footnotes
  function addFootnote() {
    if (!inEditor()) { U.toast('Click in your writing where the footnote should go first.'); return; }
    const sel = getSelection(); sel.collapseToEnd();
    const id = newId('f');
    // placed by hand: the browser's own insert splits the paragraph around a non-editable mark
    const r = sel.getRangeAt(0);
    if (r.startContainer === editor) { U.toast('Click inside a paragraph first.'); return; }
    const sup = document.createElement('sup');
    sup.className = 'fn'; sup.contentEditable = 'false'; sup.dataset.fid = id; sup.dataset.fn = ''; sup.textContent = '\u200b';
    r.insertNode(sup);
    // a text node after the mark so the cursor has somewhere to go
    let next = sup.nextSibling;
    if (!next || next.nodeType !== 3) { next = document.createTextNode(''); sup.after(next); }
    const c = document.createRange(); c.setStart(next, 0); c.collapse(true); sel.removeAllRanges(); sel.addRange(c);
    changed();
    open(true); render();
    focusCard(`[data-fid="${id}"] textarea`);
  }
  function footnotes() {
    return $$('sup.fn', editor).map((s, i) => { if (!s.dataset.fid) s.dataset.fid = newId('f'); return { id: s.dataset.fid, n: i + 1, text: s.dataset.fn || '', el: s }; });
  }

  // ---- panel
  function open(on) {
    isOpen = on === undefined ? !isOpen : !!on;
    if (isOpen && S.revise) U.setRevise(false);
    panel.classList.toggle('hidden', !isOpen);
    $('#btn-notes').classList.toggle('on', isOpen);
    if (isOpen) render(); else activate(null);
  }
  function quoteOf(c) { const t = c.spans.map(s => s.textContent).join(' ').replace(/\u200b/g, '').replace(/\s+/g, ' ').trim(); return t.length > 90 ? t.slice(0, 88) + '…' : t; }
  function snippetAround(sup) {
    const b = U.currentBlock(sup); if (!b) return '';
    const pre = document.createRange(); pre.selectNodeContents(b); pre.setEndBefore(sup);
    const t = pre.toString().replace(/​/g, '').trim();
    return (t.length > 60 ? '…' + t.slice(-58) : t);
  }
  function render() {
    updateBadge();
    if (!isOpen) return;
    if (scope === 'book') return renderBook();
    const cs = comments().map(c => ({ ...c, ...(T() ? T().parse(c.note) : { tag: '', tags: [], rest: c.note }) })), fs = footnotes();
    const shown = cs.filter(c => filt === null || (filt === '' ? !c.tags.length : c.tags.includes(filt)));
    const focusSel = document.activeElement && document.activeElement.closest('.np-card') ? `[data-${document.activeElement.closest('.np-card').dataset.cid ? 'cid' : 'fid'}="${document.activeElement.closest('.np-card').dataset.cid || document.activeElement.closest('.np-card').dataset.fid}"] textarea` : null;
    list.innerHTML = scopeHTML() + `
      <div class="np-sec"><span>Comments</span><b>${cs.length}</b><button class="btn small ghost" id="np-add-c" title="Comment on the selected words (Ctrl+Alt+M)">+ Comment</button></div>
      ${tagRowHTML(cs)}
      ${cs.length ? shown.map(c => `<div class="np-card${quoteOf(c) ? '' : ' gone'}" data-cid="${c.id}" data-tags="${esc(c.tags.join(' '))}" style="--tc:${c.tag ? T().colour(c.tag) : '#e0b33a'}">
          ${quoteOf(c) ? `<div class="np-quote">“${esc(quoteOf(c))}”</div>` : `<div class="np-gone">The words for this comment were deleted. <span>${UNDO} brings them back, or remove the comment.</span></div>`}
          <div class="np-tagline">${chipsHTML(c.tags)}</div>
          <textarea rows="2" placeholder="Write your comment… e.g. #fix better name">${esc(c.rest)}</textarea>
          <div class="np-foot"><span>${c.by ? `<b>${esc(c.by)}</b> · ` : ''}${esc(fmtDate(c.at))}</span><button class="btn small ghost np-resolve" title="${quoteOf(c) ? 'Remove the comment and keep the words' : 'Remove this comment'}">${quoteOf(c) ? 'Resolve' : 'Remove'}</button></div>
        </div>`).join('') : '<p class="np-empty">Select some words and press <b>Ctrl+Alt+M</b> (or right-click → Add comment). Comments are notes to yourself and never appear in exports.</p>'}
      <div class="np-sec"><span>Footnotes</span><b>${fs.length}</b><button class="btn small ghost" id="np-add-f" title="Insert a footnote where the cursor is (Ctrl+Alt+F)">+ Footnote</button></div>
      ${fs.length ? fs.map(f => `<div class="np-card fn" data-fid="${f.id}">
          <div class="np-quote"><span class="np-num">${f.n}</span>${esc(snippetAround(f.el))}</div>
          <textarea rows="2" placeholder="Footnote text…">${esc(f.text)}</textarea>
          <div class="np-foot"><span></span><button class="btn small ghost np-del" title="Remove this footnote">Remove</button></div>
        </div>`).join('') : '<p class="np-empty">Put the cursor where the note belongs and press <b>Ctrl+Alt+F</b>. Footnotes become real footnotes in Word, pop-up notes in e-books, and notes at the end of each chapter in PDFs and Google Docs.</p>'}`;
    $$('textarea', list).forEach(t => { const fit = () => { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }; requestAnimationFrame(fit); t.addEventListener('input', fit); });
    $$('.np-card[data-cid]', list).forEach(card => {
      const id = card.dataset.cid;
      const ta = $('textarea', card);
      // "#word" then a space or Enter turns into a tag, and so does each "#word" after it ("#fix #wording …", beta 6 Dec);
      // Backspace straight after the tags turns the last one back into text; × on a chip takes that tag off
      const tagsOf = () => (card.dataset.tags || '').split(' ').filter(Boolean);
      const setTags = ts => { card.dataset.tags = ts.join(' '); card.style.setProperty('--tc', ts[0] && T() ? T().colour(ts[0]) : '#e0b33a'); $('.np-tagline', card).innerHTML = chipsHTML(ts); };
      const save = () => setNote(id, T() ? T().join(tagsOf(), ta.value) : ta.value);
      const lift = (force) => {
        if (!T()) return false;
        const p = T().parse(ta.value);
        if (!p.tags.length || (!force && ta.selectionStart < ta.value.length - p.rest.length)) return false;
        const ts = [...new Set([...tagsOf(), ...p.tags])];
        T().ensure(...p.tags); ta.value = p.rest; ta.setSelectionRange(0, 0); setTags(ts); return true;
      };
      ta.addEventListener('input', e => {
        if (e.inputType === 'insertText' && /\s/.test(e.data || '') || e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') lift(false);
        else if (e.inputType === 'insertFromPaste') lift(true);
        save();
      });
      // "#wording" left on its own when you click away still becomes a tag
      ta.addEventListener('blur', () => { if (/^#[\p{L}\p{N}_-]{1,40}$/u.test(ta.value.trim()) || /^#[\p{L}\p{N}_-]{1,40}\s/u.test(ta.value)) { if (lift(true)) save(); } });
      ta.addEventListener('keydown', e => {
        const ts = tagsOf();
        if (e.key !== 'Backspace' || !ts.length || ta.selectionStart !== 0 || ta.selectionEnd !== 0) return;
        e.preventDefault();
        const last = ts.pop(), rest = ta.value; ta.value = '#' + last + (rest ? ' ' + rest : ''); ta.setSelectionRange(last.length + 1, last.length + 1);
        setTags(ts); save();
      });
      card.addEventListener('click', e => { const x = e.target.closest('.ct-x'); if (!x) return; setTags(tagsOf().filter(k => k !== x.dataset.x)); save(); updateTagRow(); });
      $('.np-resolve', card).onclick = () => resolve(id);
      card.addEventListener('mousedown', e => { if (!e.target.closest('button')) { activate(id); reveal(`span.cmt[data-cid="${id}"]`); } });
    });
    $$('.np-card[data-fid]', list).forEach(card => {
      const id = card.dataset.fid;
      $('textarea', card).addEventListener('input', e => { const s = editor.querySelector(`sup[data-fid="${id}"]`); if (s) { s.dataset.fn = e.target.value; changed(); } });
      $('.np-del', card).onclick = () => { const s = editor.querySelector(`sup[data-fid="${id}"]`); if (s) s.remove(); changed(); render(); };
      card.addEventListener('mousedown', e => { if (!e.target.closest('button')) { activate(null); reveal(`sup[data-fid="${id}"]`); } });
    });
    wireTop();
    $('#np-add-c', list).onmousedown = e => e.preventDefault();
    $('#np-add-f', list).onmousedown = e => e.preventDefault();
    $('#np-add-c', list).onclick = addComment;
    $('#np-add-f', list).onclick = addFootnote;
    if (focusSel) { const t = list.querySelector(focusSel); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  }
  // a comment's tags, each with an × to take it off this comment
  const chipsHTML = ts => !T() ? '' : (ts || []).map(k => `<span class="ct-chipx">${T().chipHTML(k)}<button type="button" class="ct-x" data-x="${esc(k)}" title="Take #${esc(k)} off this comment" aria-label="Take #${esc(k)} off this comment">×</button></span>`).join('');
  // the row of tags above the cards, redrawn on its own (so the comment being typed keeps its place)
  function updateTagRow() {
    if (scope !== 'chapter' || !T()) return;
    const cs = comments().map(c => ({ ...c, ...T().parse(c.note) }));
    const old = $('.np-tags', list), html = tagRowHTML(cs);
    if (old) { if (html) old.outerHTML = html; else old.remove(); }
    else if (html) { const sec = $('.np-sec', list); if (sec) sec.insertAdjacentHTML('afterend', html); }
    wireTop();
  }
  // ---- tags: the This chapter / Whole book switch and the row of tags to show one at a time
  function scopeHTML() {
    return `<div class="np-scope seg-row"><button type="button" class="${scope === 'chapter' ? 'on' : ''}" data-s="chapter">This chapter</button><button type="button" class="${scope === 'book' ? 'on' : ''}" data-s="book">Whole book</button></div>`;
  }
  function tagRowHTML(cs) {
    if (!T()) return '';
    const n = {}; let none = 0;
    for (const c of cs) { if (c.tags && c.tags.length) for (const k of c.tags) n[k] = (n[k] || 0) + 1; else none++; }
    const tags = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
    // a tag made on another device whose colour hasn't arrived yet gets one here (prefsync keeps the newest list)
    const known = T().all(), missing = tags.filter(t => !known[t]); if (missing.length) setTimeout(() => T().ensure(...missing), 0);
    if (filt && !n[filt]) filt = null;
    if (!tags.length) return '';
    return `<div class="np-tags">
      <button type="button" class="np-tag ${filt === null ? 'on' : ''}" data-f="*">All ${cs.length}</button>
      ${tags.map(t => `<span class="np-tag ${filt === t ? 'on' : ''}"><button type="button" class="np-tdot" data-t="${esc(t)}" title="Colour" style="--tc:${T().colour(t)}"></button><button type="button" class="np-tname" data-f="${esc(t)}">${esc(t)} ${n[t]}</button></span>`).join('')}
      ${none ? `<button type="button" class="np-tag ${filt === '' ? 'on' : ''}" data-f="">No tag ${none}</button>` : ''}
      <button type="button" class="np-tmanage" title="Rename, recolour or delete tags">Manage tags</button>
    </div>`;
  }
  function wireTop() {
    $$('.np-scope button', list).forEach(b => b.onclick = () => { if (scope === b.dataset.s) return; scope = b.dataset.s; filt = null; book = null; render(); });
    $$('[data-f]', list).forEach(b => b.onclick = () => { filt = b.dataset.f === '*' ? null : b.dataset.f; render(); });
    $$('.np-tdot', list).forEach(b => b.onclick = () => T().picker(b.closest('.np-tags'), b.dataset.t, render));
    $$('.np-tmanage', list).forEach(b => b.onclick = () => T().openSettings().then(render));
  }
  // every comment in the book, chapter by chapter; click one to go there
  async function renderBook() {
    const key = S.slug;
    if (!book || bookFor !== key) {
      list.innerHTML = scopeHTML() + '<p class="np-empty">Reading the book…</p>'; wireTop();
      const got = T() ? await T().gather() : [];
      if (scope !== 'book' || !isOpen || S.slug !== key) return;
      book = got; bookFor = key;
    }
    // the open chapter from the page itself, so it is up to date
    const live = T().gather ? book.map(g => g.doc.id === S.docId ? { doc: g.doc, comments: comments().map(c => ({ id: c.id, note: c.note, text: quoteOf(c), ...T().parse(c.note) })) } : g) : book;
    if (S.docId && !live.some(g => g.doc.id === S.docId)) { const cs = comments(); if (cs.length) { const d = U.findNode(S.docId); if (d) live.push({ doc: d.node, comments: cs.map(c => ({ id: c.id, note: c.note, text: quoteOf(c), ...T().parse(c.note) })) }); } }
    const allCs = live.flatMap(g => g.comments);
    const top = scopeHTML() + `<div class="np-sec"><span>Comments</span><b>${allCs.length}</b></div>` + tagRowHTML(allCs);
    const groups = live.map(g => ({ doc: g.doc, cs: g.comments.filter(c => filt === null || (filt === '' ? !c.tags.length : c.tags.includes(filt))) })).filter(g => g.cs.length);
    const cut = t => t.length > 90 ? t.slice(0, 88) + '…' : t;
    list.innerHTML = top + (groups.length ? groups.map(g => `<div class="np-grp">${esc(g.doc.title || 'Untitled')} · ${g.cs.length}</div>` + g.cs.map(c =>
      `<button type="button" class="np-card np-go" data-cid="${esc(c.id)}" data-doc="${esc(g.doc.id)}" style="--tc:${c.tag ? T().colour(c.tag) : '#e0b33a'}">
        <div class="np-quote">“${esc(cut(c.text))}”</div>
        ${c.tags.length ? `<div class="np-tagline">${c.tags.map(k => T().chipHTML(k)).join('')}</div>` : ''}
        <div class="np-text">${c.rest ? esc(c.rest) : '<i>No note yet</i>'}</div>
      </button>`).join('')).join('') + '<p class="np-empty">Click one to go there. ↑ ↓ go to the next one.</p>'
      : '<p class="np-empty">No comments in this book yet. Select some words and press <b>Ctrl+Alt+M</b>.</p>');
    wireTop();
    $$('.np-go', list).forEach(b => b.onclick = () => go(b.dataset.doc, b.dataset.cid));
  }
  async function go(docId, cid) {
    if (docId !== S.docId) { await U.openDoc(docId); }
    requestAnimationFrame(() => { activate(cid); reveal(`span.cmt[data-cid="${cid}"]`); const c = list.querySelector(`.np-go[data-cid="${cid}"]`); if (c) c.focus({ preventScroll: true }); });
  }
  list.addEventListener('keydown', e => {
    if (scope !== 'book' || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    const cards = $$('.np-go', list); if (!cards.length) return;
    e.preventDefault();
    const i = cards.indexOf(document.activeElement);
    const n = cards[Math.max(0, Math.min(cards.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))];
    go(n.dataset.doc, n.dataset.cid);
  });

  function focusCard(selector) {
    requestAnimationFrame(() => { const t = list.querySelector(selector); if (t) { t.focus(); t.closest('.np-card').scrollIntoView({ block: 'nearest' }); t.closest('.np-card').classList.add('flash'); } });
  }
  function reveal(selector) {
    const el = editor.querySelector(selector); if (!el) return;
    const wrap = U.editorWrap, r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    if (r.top < w.top + 40 || r.bottom > w.bottom - 40) wrap.scrollTop += r.top - w.top - w.height * 0.35;
    if (el.tagName === 'SUP') { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); }
  }
  function activate(id, show) {
    $$('.np-card.on', list).forEach(c => c.classList.remove('on'));
    if (!hasHL) return;
    CSS.highlights.delete('unwip-cmt-on');
    if (!id) return;
    const ranges = $$(`span.cmt[data-cid="${id}"]`, editor).map(s => { const r = document.createRange(); r.selectNodeContents(s); return r; });
    if (ranges.length) CSS.highlights.set('unwip-cmt-on', new Highlight(...ranges));
    const card = list.querySelector(`[data-cid="${id}"]`);
    if (card) {
      card.classList.add('on');
      // clicked in the text (beta, 6 Dec: "not clear whether it's at the top or the bottom"): to the middle, with a flash
      if (show) { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); }
      else card.scrollIntoView({ block: 'nearest' });
    }
  }
  function updateBadge() {
    const n = S.docId ? comments().length + footnotes().length : 0;
    const b = $('#np-count'); if (b) { b.textContent = n || ''; b.classList.toggle('hidden', !n); }
  }

  // ---- hover tip + clicks in the text
  const tip = document.createElement('div'); tip.className = 'np-tip hidden'; document.body.appendChild(tip);
  editor.addEventListener('mouseover', e => {
    const c = e.target.closest('span.cmt'), f = e.target.closest('sup.fn');
    if (!c && !f) { tip.classList.add('hidden'); return; }
    const note = c ? c.dataset.note : f.dataset.fn;
    tip.innerHTML = `<b>${c ? 'Comment' : 'Footnote ' + (footnotes().findIndex(x => x.el === f) + 1)}</b>${note ? esc(note) : '<i>Empty. Click to write it.</i>'}`;
    const r = (c || f).getBoundingClientRect();
    tip.style.left = Math.min(window.innerWidth - 280, Math.max(8, r.left)) + 'px';
    tip.style.top = (r.bottom + 6) + 'px';
    tip.classList.remove('hidden');
  });
  editor.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  editor.addEventListener('click', e => {
    const c = e.target.closest('span.cmt'), f = e.target.closest('sup.fn');
    if (f) { open(true); focusCard(`[data-fid="${f.dataset.fid}"] textarea`); return; }
    if (c) {
      // a click on commented words opens the comments (beta, 6 Dec), unless it's a selection being made, or writer mode
      const sel = getSelection(); if (sel && !sel.isCollapsed) return;
      if (!isOpen && !document.body.classList.contains('writer')) open(true);
      if (isOpen) requestAnimationFrame(() => activate(c.dataset.cid, true));
    } else if (isOpen) activate(null);
  });

  // ---- keyboard, menu, toolbar
  document.addEventListener('keydown', e => {
    if (!((e.ctrlKey || e.metaKey) && e.altKey) || e.shiftKey || !S.project) return;
    // AltGr (the right-hand Alt on many keyboards) reads as Ctrl+Alt and types a letter: µ on a German keyboard is
    // AltGr+M, and it added a comment instead (shortcut check, 19 Dec)
    if (e.getModifierState && e.getModifierState('AltGraph')) return;
    const k = e.code === 'KeyM' ? 'm' : e.code === 'KeyF' ? 'f' : e.key.toLowerCase();   // on a Mac, Option changes the letter (Option+M is µ)
    if (k === 'm') { e.preventDefault(); addComment(); }
    else if (k === 'f') { e.preventDefault(); addFootnote(); }
  }, true);
  if (U.api.onNoteCmd) U.api.onNoteCmd(what => { if (what === 'image') { const b = document.getElementById('btn-image'); if (b) b.click(); return; } if (what === 'charsheet') { U.sheetFromSelection && U.sheetFromSelection('characters'); return; } (what === 'comment' ? addComment : addFootnote)(); });
  $('#btn-notes').innerHTML = I.comment + '<span class="np-badge hidden" id="np-count"></span>';
  $('#btn-notes').onclick = () => open();
  $('#np-close').onclick = () => open(false);
  for (const [id, fn] of [['#btn-comment', addComment], ['#btn-footnote', addFootnote]]) { const b = $(id); if (b) { b.onmousedown = e => e.preventDefault(); b.onclick = fn; } }

  // a comment with a note that went with its deleted words gets a word (beta, 6 Dec: "comment doesn't get deleted/show it
  // was deleted in any way"); Ctrl+Z brings back the words and the comment together
  let seen = new Map();
  const remember = () => { seen = new Map(comments().map(c => [c.id, c.note])); };
  function noticeGone() {
    const now = new Set(comments().map(c => c.id));
    const lost = [...seen].filter(([id, note]) => !now.has(id) && note && note.trim());
    remember();
    if (lost.length) U.toast(`${lost.length === 1 ? 'A comment' : lost.length + ' comments'} went with the deleted words. ${UNDO} brings ${lost.length === 1 ? 'it' : 'them'} back.`, '', 6000);
  }
  let t = null;
  U.on('input', () => { clearTimeout(t); t = setTimeout(() => { noticeGone(); if (isOpen && !(document.activeElement && panel.contains(document.activeElement))) render(); else updateBadge(); }, 500); });
  U.on('doc', () => { activate(null); render(); remember(); });   // in Whole book the list stays; the open chapter is read from the page
  U.on('cmttags', w => { if (w && w.rewrote) book = null; if (isOpen) render(); });   // a rename or delete changed other chapters
  U.on('revise', on => { if (on && isOpen) open(false); });
  U.on('leave', () => { if (isOpen) open(false); });

  return { addComment, addFootnote, open, render };
})();
