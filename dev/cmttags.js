// Unwip - comment tags (beta, 3 Dec). A comment that starts with a hashtag word ("#fix better name") is tagged "fix".
// The tag lives in the comment's own text (data-note), so it travels with the book and through Dropbox like any
// comment; nothing else in the chapter changes. (Comments aren't exported, so neither are tags.) Each tag has a colour, kept in Settings (cmtTags), so
// the same tag looks the same in every book. The highlight colours come from CSS rules matched on data-note, so
// colouring never touches the chapter itself.
window.UnwipCmtTags = (function () {
  'use strict';
  const U = window.__unwip;
  const { $, $$, esc, S, api } = U;
  const PALETTE = ['#d9822b', '#3f8f5a', '#4a6fb5', '#9a5bb5', '#c94f4f', '#3a9aa8', '#c9578f', '#a07a2c', '#6b7a8f'];
  const UNKNOWN = '#8a857c';
  const WORD = /^#([\p{L}\p{N}_-]{1,40})(\s+|$)/u;

  // "#fix better name" -> { tag: 'fix', tags: ['fix'], rest: 'better name' }. Several tags at the start (beta, 6 Dec):
  // "#fix #wording better name" -> tags ['fix', 'wording']; tag is always the first, which sets the highlight colour.
  // A tag can be followed by a space, Enter or Tab (beta: "#wording" then Enter stayed plain text, and yellow).
  function parse(note) {
    let rest = note || ''; const tags = [];
    for (let m; (m = rest.match(WORD)); ) { const k = m[1].toLowerCase(); if (!tags.includes(k)) tags.push(k); rest = rest.slice(m[0].length); }
    return { tag: tags[0] || '', tags, rest };
  }
  // join('fix', rest) or join(['fix', 'wording'], rest)
  const join = (tag, rest) => { const ts = (Array.isArray(tag) ? tag : [tag]).filter(Boolean); return ts.length ? ts.map(x => '#' + x).join(' ') + (rest ? ' ' + rest : '') : rest; };
  const all = () => (S.settings && S.settings.cmtTags) || {};
  const colour = tag => all()[tag] || UNKNOWN;

  async function setAll(t, w) { S.settings = await api.setSettings({ cmtTags: t }); paint(); U.emit('cmttags', w); }
  // a tag seen for the first time gets the next colour nobody uses yet
  function ensure(...tags) {
    const t = { ...all() }; let added = false;
    for (const tag of tags) {
      if (!tag || t[tag]) continue;
      const used = new Set(Object.values(t));
      t[tag] = PALETTE.find(c => !used.has(c)) || PALETTE[Object.keys(t).length % PALETTE.length]; added = true;
    }
    if (!added) return;
    S.settings = { ...(S.settings || {}), cmtTags: t }; paint();   // straight away, so the highlight is right as you type
    setAll(t);
  }
  const setColour = (tag, c) => setAll({ ...all(), [tag]: c });

  // the highlight in the chapter: one rule per tag, matched on the comment text (tags are letters, digits, _ and -).
  // Written under :root[data-theme] so it outranks the plain yellow, which dark mode sets with :root[data-theme="dark"]
  // (the owner, 3 Dec: blue showed only as a blue underline on yellow in dark mode)
  const style = document.createElement('style'); style.id = 'cmt-tag-css'; document.head.appendChild(style);
  function paint() {
    style.textContent = Object.entries(all()).filter(([k]) => /^[\p{L}\p{N}_-]+$/u.test(k)).map(([k, c]) => {
      // the first tag, followed by a space, a line break (\A, or \D for Windows'), a tab (\9), or nothing
      const sel = pre => [' ', '\\A', '\\D', '\\9'].map(x => `${pre} .editor span.cmt[data-note^="#${k}${x}" i]`).concat(`${pre} .editor span.cmt[data-note="#${k}" i]`).join(', ');
      return `${sel(':root[data-theme]')} { background: color-mix(in srgb, ${c} 26%, transparent); border-bottom-color: ${c}; }\n` +
        `${sel(':root[data-theme="dark"]')} { background: color-mix(in srgb, ${c} 34%, transparent); }`;
    }).join('\n');
  }
  paint();

  const dotHTML = tag => `<i class="ct-dot" style="--tc:${tag ? colour(tag) : '#e0b33a'}"></i>`;
  const chipHTML = tag => `<span class="ct-chip" style="--tc:${colour(tag)}">${dotHTML(tag)}${esc(tag)}</span>`;

  // the colour swatches (the same row as every other colour choice), under an element; onPick(colour)
  function picker(anchor, tag, onDone) {
    $$('.ct-pick').forEach(p => p.remove());
    const box = document.createElement('div'); box.className = 'ct-pick th-accents';
    const cur = colour(tag);
    box.innerHTML = PALETTE.map(a => `<button type="button" class="th-acc ${cur === a ? 'on' : ''}" data-a="${a}" style="--a:${a}" title="${a}"></button>`).join('') +
      `<label class="th-custom" title="Pick any colour"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#4a6fb5'}"> Custom</label>`;
    anchor.after(box);
    // wait for the colour to be saved before redrawing: the list used to redraw first and show the old colour until
    // the window was reopened (a beta tester, 18 Dec)
    const done = async c => { box.remove(); await setColour(tag, c); onDone && onDone(); };
    $$('.th-acc', box).forEach(b => b.onclick = () => done(b.dataset.a));
    $('input', box).onchange = e => done(e.target.value);
    return box;
  }

  // ---- every comment in the open book, chapter by chapter (the open chapter from the page itself)
  function docsInOrder() {
    const out = [];
    if (!S.project) return out;
    U.walkTree(S.project.binder, n => { if (n.type === 'doc' && !n.map && U.rootOf(n.id).kind !== 'trash') out.push(n); });
    return out;
  }
  function commentsIn(root) {
    const map = new Map();
    for (const s of root.querySelectorAll('span.cmt[data-cid]')) {
      const id = s.dataset.cid;
      if (!map.has(id)) map.set(id, { id, note: s.dataset.note || '', text: '' });
      map.get(id).text += ' ' + s.textContent;
    }
    return [...map.values()].map(c => ({ ...c, text: c.text.replace(/\s+/g, ' ').trim(), ...parse(c.note) }));
  }
  async function loadHTML(id) {
    if (id === S.docId) return U.editor.innerHTML;
    const kept = S.unsaved && S.unsaved[`${S.slug}:${id}`];
    if (kept != null) return kept;
    try { return (await api.loadDoc(S.slug, id)) || ''; } catch { return ''; }
  }
  async function gather() {
    const out = [];
    for (const d of docsInOrder()) {
      let cs;
      if (d.id === S.docId) cs = commentsIn(U.editor);
      else {
        const html = await loadHTML(d.id);
        if (!html || html.indexOf('cmt') < 0) continue;
        const t = document.createElement('template'); t.innerHTML = html; cs = commentsIn(t.content);
      }
      if (cs.length) out.push({ doc: d, comments: cs });
    }
    return out;
  }

  // ---- rename or take a tag off every comment in the open book (only data-note changes)
  // Dropbox (the connection that matters most): bring in other devices' changes first, so no chapter is written from an
  // older copy (that would make a conflicted copy), and hold syncing until every chapter is written, then send them in
  // one go, the same as an import.
  async function retag(from, to) {
    if (!S.project) return 0;
    await U.flushSave();
    const D = window.UnwipSyncChoice ? window.UnwipSyncChoice.service() : window.UnwipDropbox;   // syncchoice.js: Dropbox for now
    if (D && D.connected && D.connected()) { U.toast('Checking Dropbox first…', '', 2500); try { await D.sync({ quiet: true }); } catch {} }
    return U.holdSync ? U.holdSync(() => retagNow(from, to)) : retagNow(from, to);
  }
  async function retagNow(from, to) {
    let n = 0;
    // every comment with the tag: renamed in place (kept once if it already had the new one), or taken off
    const fix = root => { let k = 0; for (const s of root.querySelectorAll('span.cmt[data-note]')) { const p = parse(s.dataset.note); if (p.tags.includes(from)) { const ts = [...new Set(p.tags.map(x => x === from ? to : x).filter(Boolean))]; s.dataset.note = join(ts, p.rest); k++; } } return k; };
    for (const d of docsInOrder()) {
      if (d.id === S.docId) { const k = fix(U.editor); if (k) { n += k; U.scheduleSave(); } continue; }
      if (d.id === S.splitId) continue;   // open beside it: left as it is rather than fight the split view's own save
      const html = await loadHTML(d.id);
      if (!html || html.indexOf('#') < 0) continue;
      const t = document.createElement('template'); t.innerHTML = html;
      const k = fix(t.content);
      if (k) { n += k; await api.saveDoc(S.slug, d.id, t.innerHTML); }
    }
    return n;
  }

  // ---- Settings › Appearance › Comment tags…
  async function openSettings() {
    const counts = {};
    if (S.project) for (const g of await gather()) for (const c of g.comments) for (const tg of c.tags) counts[tg] = (counts[tg] || 0) + 1;
    for (const k of Object.keys(counts)) if (!all()[k]) ensure(k);
    const body = document.createElement('div');
    const draw = () => {
      const tags = Object.keys(all()).sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || a.localeCompare(b));
      body.innerHTML = `<p class="hint" style="margin-top:0">Choose a word for #, e.g. #fix or #funny, at the start of a comment.</p>` +
        (tags.length ? tags.map(t => `<div class="ct-row" data-t="${esc(t)}"><button type="button" class="ct-dotbtn" title="Colour" style="--tc:${colour(t)}"></button><b>${esc(t)}</b><span class="ct-n">${S.project ? `${counts[t] || 0} in this book` : ''}</span><button type="button" class="btn small ghost" data-act="ren">Rename</button><button type="button" class="btn small ghost" data-act="del">Delete</button></div>`).join('')
          : '<p class="np-empty">No tags yet.</p>');
      $$('.ct-row', body).forEach(row => {
        const t = row.dataset.t;
        $('.ct-dotbtn', row).onclick = () => picker(row, t, draw);
        $('[data-act=ren]', row).onclick = async () => {
          const v = await U.promptText('Rename tag', `New word for #${t}`, t);
          const nt = v && parse('#' + v.trim().replace(/^#/, '')).tag;
          if (!nt || nt === t) return;
          const k = await retag(t, nt);
          const a = { ...all() }; a[nt] = a[nt] || a[t]; delete a[t]; await setAll(a, { rewrote: true });
          counts[nt] = (counts[nt] || 0) + (counts[t] || 0); delete counts[t];
          U.toast(k ? `Renamed on ${k} comment${k === 1 ? '' : 's'} in this book.` : 'Renamed.');
          draw();
        };
        $('[data-act=del]', row).onclick = async () => {
          if (counts[t] && !(await U.confirmBox(`Delete #${t}?`, `The ${counts[t]} comment${counts[t] === 1 ? '' : 's'} with it in this book stay, without the tag.`, 'Delete'))) return;
          const k = await retag(t, '');
          const a = { ...all() }; delete a[t]; await setAll(a, { rewrote: true }); delete counts[t];
          U.toast(k ? `Took #${t} off ${k} comment${k === 1 ? '' : 's'}.` : 'Deleted.');
          draw();
        };
      });
    };
    draw();
    await U.modal({ title: 'Comment tags', body, buttons: [{ label: 'Done', value: true, kind: 'primary' }] });
  }

  return { parse, join, colour, ensure, setColour, all, chipHTML, dotHTML, picker, gather, retag, openSettings, PALETTE };
})();
