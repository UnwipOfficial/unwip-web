// Unwip - the leftovers check: one line above the Export button in Preview and export ("6 things to look at") that
// opens a list of what might have been left in the book. Fixed rules, no AI. (Owner, 26 Dec.)
//   names     a word one or two letters off a name in this book (Harkre / Harker)
//   typo      a known typo, or a word used once that is one letter off a real one
//   doubled   the the
//   note      a note to yourself: TK, TODO, TBD, FIXME, XXX, ???, lorem ipsum
//   empty     a chapter with nothing in it
//   comments / changes    still in the book (comments never go into an export; changes go in as if accepted)
//   front     no author name, title page or copyright page (paperback and e-book)
// Any other word Unwip doesn't know is only listed quietly underneath (Unusual words): in a fantasy book it is usually meant.
//
// Rules:
//  - It only reads. The one thing it saves is what you chose to ignore (project.leftIgnore), with the book.
//  - It never stops an export. With nothing listed it says the owner's "Good to go." (M15), but never when the spelling
//    couldn't be checked: then the line says that instead.
//  - **Only this book's names count** (owner, 26 Dec: exporting book 1 of a series must not take book 2's names as
//    right, even though they share a Story Bible). So: this book's own sheets, sections, maps, linked Build pieces,
//    glossary and [system messages]. Never the PC's own dictionary: names.js teaches it the names of every book that
//    was ever open, so it would let book 2's cast through. A page shared with the series sits in every book's binder,
//    so its name counts here only once this book has used it at least twice; used once, it is shown as unusual.
window.UnwipLeftovers = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { S, $, $$, api, esc, fmt } = U;
  const EMPTY = { words: [], items: [] };
  const ignored = () => Object.assign({}, EMPTY, S.project && S.project.leftIgnore);
  const nap = () => new Promise(r => setTimeout(r));
  const lc = w => w.toLowerCase().replace(/’/g, "'");
  const bare = w => w.replace(/['’]s$/i, '').replace(/['’](d|ll|ve|re)$/i, '');
  const GENRE = () => window.UnwipGenreWords || new Set();
  // sounds people write, however they spell them
  const SOUND = /(.)\1\1|^(m+h*m+|h+m+|u+h+m*|u+g+h+|a+r*g+h+|e+r+m*|s+h+|p+s+t+|t+s+k+|n+a+h+|h+u+h+|w+h*o+a+h*|e+e+p+|o+o+f+|o+w+|a+h+|o+h+|e+h+|p+f+t*|b+l+e+h+|h+e+h+|h+a+h+|g+r+r+)$/i;
  const TWICE_OK = new Set(['had', 'that', 'ha', 'so', 'no', 'bye', 'very', 'knock', 'blah', 'go', 'yeah', 'yes', 'tsk', 'now', 'there', 'come', 'please', 'well', 'wait', 'run', 'stop', 'help', 'never', 'long', 'far', 'much', 'he', 'aye', 'hey', 'oh', 'what', 'who', 'why', 'here', 'more', 'again', 'on', 'you', 'is', 'do', 'too', 'big', 'tick', 'drip', 'thud', 'tap', 'bang', 'mama', 'papa', 'dear', 'good', 'old', 'really', 'chop', 'click', 'beep', 'down', 'up', 'round', 'over']);
  const NOTE = /(?<![\p{L}\p{N}])(?:TK(?:TK)*|TODO|TBD|TBC|FIXME|XXX+)(?![\p{L}\p{N}])|\?{4,}|\blorem ipsum\b/gu;

  // ---- the chapters that go into this export, as compileManuscript takes them
  function chapters(scope) {
    if (scope === 'doc') { const f = U.findNode(S.docId); return f ? [f.node] : []; }
    const out = [], r = U.findNode('root-manuscript');
    const walk = l => { for (const n of l || []) { if (n.type === 'folder') walk(n.children); else if (n.type === 'doc' && !n.map && !n.noBook) out.push(n); } };
    if (r) walk(r.node.children);
    return out;
  }
  // a chapter's words block by block. `raw` is the page's whole text, one text node after another, as goToMatch counts
  // it; each block knows where its letters sit in it. Words taken out by track changes are skipped, footnotes too.
  function read(html) {
    const t = document.createElement('template'); t.innerHTML = html || '';
    let raw = ''; const blocks = [], at = new Map();
    const tw = document.createTreeWalker(t.content, NodeFilter.SHOW_ALL); let n;
    while ((n = tw.nextNode())) {
      const el = n.nodeType === 3 ? n.parentElement : n, bl = el && el.closest('p, h1, h2, h3, h4, li, blockquote, td, div');
      if (n.nodeType !== 3 && n.nodeName !== 'BR') continue;
      let b = at.get(bl); if (!b) { b = { text: '', map: [] }; at.set(bl, b); blocks.push(b); }
      if (n.nodeName === 'BR') { b.text += ' '; continue; }
      if (!(el && el.closest('del.tc-del, .tc-del, sup.fn'))) { b.map.push([b.text.length, raw.length]); b.text += n.nodeValue.replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, ' '); }
      raw += n.nodeValue;
    }
    return { raw, blocks, pics: !!t.content.querySelector('img, svg, table, hr'), comments: t.content.querySelectorAll('span.cmt').length, changes: t.content.querySelectorAll('ins.tc-ins, del.tc-del').length };
  }
  const rawAt = (b, i) => { let m = b.map[0] || [0, 0]; for (const x of b.map) { if (x[0] <= i) m = x; else break; } return m[1] + i - m[0]; };
  const around = (text, i, len) => {
    let a = Math.max(0, i - 44), z = Math.min(text.length, i + len + 44);
    if (a) { const s = text.indexOf(' ', a); if (s >= 0 && s < i) a = s + 1; }
    if (z < text.length) { const s = text.lastIndexOf(' ', z); if (s > i + len) z = s; }
    return { a: (a ? '…' : '') + text.slice(a, i), hit: text.slice(i, i + len), z: text.slice(i + len, z) + (z < text.length ? '…' : '') };
  };

  // ---- the names and made-up words this book already knows: { own: the words, names: the full names, shared: words
  // from pages shared with the series }
  async function known() {
    const own = new Set(), names = [], shared = new Map(), slug = S.slug;
    const put = (text, to) => { for (const w of String(text || '').split(/[\s\-–—\/,.:;!?()\[\]"“”+]+/)) { const k = lc(bare(w)); if (k.length > 1 && /\p{L}/u.test(k)) to(k); } };
    const add = text => { const t = String(text || '').trim(); if (!t || t.length > 90) return; put(t, k => own.add(k)); if (/^\p{Lu}/u.test(t)) names.push({ text: t }); };
    // read afresh: the list used while typing can be a moment behind
    await window.FolioNames.rebuild(S.project, id => id === S.docId && !S.docLoading ? Promise.resolve(U.editor.innerHTML) : api.loadDoc(slug, id));
    for (const e of window.FolioNames.entries) {
      const f = e.sheetId && U.findNode(e.sheetId);
      if (f && f.node.series && S.project.series) put(e.text, k => shared.set(k, e.text)); else add(e.text);
    }
    for (const g of (S.project.bible && Array.isArray(S.project.bible.glossary) && S.project.bible.glossary) || []) if (g) add(g.term);
    // maps in the binder, and the Build pieces this book links to (not the rest of Build: it holds other books' too)
    const pieces = new Set(), maps = [];
    U.walkTree(S.project.binder, n => {
      if (!n || U.rootOf(n.id) && U.rootOf(n.id).kind === 'trash') return;
      if (n.map) { add(n.title); if (n.buildRef) pieces.add(n.buildRef); else maps.push(n.id); }
      for (const x of Array.isArray(n.build) ? n.build : []) if (typeof x === 'string') pieces.add(x);
      const c = n.csheet; if (c) for (const x of [c.sys, c.tree]) if (typeof x === 'string') pieces.add(x);
    });
    const KEY = /^(name|title|text|label|term|abbr|short|full|unit|desig|school)$/;
    const dig = (v, k, deep) => { if (deep > 9 || v == null) return; if (typeof v === 'string') { if (KEY.test(k)) add(v); } else if (Array.isArray(v)) for (const x of v) dig(x, k, deep + 1); else if (typeof v === 'object') for (const q of Object.keys(v)) dig(v[q], q, deep + 1); };
    for (const id of maps) { try { dig(JSON.parse(await api.loadDoc(slug, id) || 'null'), '', 0); } catch {} }
    if (pieces.size && window.UnwipBuild) {
      let list = []; try { list = await window.UnwipBuild.refresh(); } catch {}
      for (const id of pieces) { const it = list.find(x => x.id === id); if (it) add(it.title); try { dig(JSON.parse(await window.UnwipBuild.readMap(id) || 'null'), '', 0); } catch {} }
    }
    // [Skill Gained: Ember Step] and the like
    try { const L = await window.UnwipLedger.scan(); for (const g of L.got || []) { add(g.name); if (g.who) add(g.who); } } catch {}
    return { own, names, shared };
  }

  // ---- looking. Returns { list: [{ key, kind, label, doc, title, q, n, bits, sub, act }], odd: [{ word, count, … }], spelling }
  let AC = null;
  async function scan(opts = {}, alive = () => true) {
    const ig = ignored(), igW = new Set(ig.words), igI = new Set(ig.items), list = [], docs = chapters(opts.scope), slug = S.slug;
    AC = window.UnwipAutocorrect; try { await (AC && AC.loadDict()); } catch {}
    const dict = AC && AC.dict, genre = GENRE();
    const K = await known(); if (!alive() || S.slug !== slug) return null;
    const words = new Map(); let total = 0, strange = 0, cN = 0, cD = [], tN = 0, tD = [];
    const texts = [];
    const real = w => { if (!w) return false; const l = lc(w); return dict.has(l) || dict.has(w.replace(/’/g, "'")) || dict.has(l[0].toUpperCase() + l.slice(1)) || genre.has(l); };
    const plain = w => w.normalize('NFD').replace(/\p{M}/gu, '');
    const isReal = w => { const b = bare(w); if (!b) return true; return real(w) || real(b) || real(plain(b)); };
    const hit = (kind, label, d, D, b, i, len, more) => {
      const q = b.text.slice(i, i + len), k = `${kind}|${lc(q)}|${d.id}`; if (igI.has(k)) return;
      list.push(Object.assign({ key: k, kind, label, doc: d.id, title: d.title || 'Untitled', q, pos: rawAt(b, i), raw: D.raw, bits: around(b.text, i, len) }, more));
    };
    for (const d of docs) {
      let html; try { html = d.id === S.docId && !S.docLoading ? U.editor.innerHTML : await api.loadDoc(slug, d.id); } catch { continue; }   // unread: say nothing about it
      if (!alive() || S.slug !== slug) return null;
      const D = read(html); texts.push({ id: d.id, title: d.title, text: D.blocks.map(b => b.text).join('\n') });
      if (D.comments) { cN += D.comments; cD.push(d); }
      if (D.changes) { tN += D.changes; tD.push(d); }
      if (!D.pics && !D.blocks.some(b => b.text.trim()) && !(U.isTitlePage && U.isTitlePage(d.title)) && !igI.has('empty|' + d.id)) list.push({ key: 'empty|' + d.id, kind: 'empty', label: 'Empty chapter', doc: d.id, title: '', sub: `“${d.title || 'Untitled'}” has no words` });
      for (const b of D.blocks) {
        let m;
        NOTE.lastIndex = 0; while ((m = NOTE.exec(b.text))) hit('note', 'Note to yourself', d, D, b, m.index, m[0].length);
        const two = /(?<![\p{L}\p{N}'’\-])([\p{L}][\p{L}'’]*)\s+\1(?![\p{L}\p{N}'’\-])/giu;
        while ((m = two.exec(b.text))) { if (!TWICE_OK.has(lc(m[1])) && !(/^\p{Lu}/u.test(m[1]) && K.own.has(lc(m[1])))) hit('doubled', 'Doubled word', d, D, b, m.index, m[0].length); two.lastIndex = m.index + m[1].length; }
        if (!dict) continue;
        // (a word starts with a letter: some emoji, like ⚔️, end in an invisible mark that isn't one)
        const W = /\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*/gu, clean = b.text.replace(/\b(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/gi, x => ' '.repeat(x.length));
        while ((m = W.exec(clean))) {
          const w = m[0], i = m.index, before = clean[i - 1] || '', after = clean[i + w.length] || '';
          total++;
          if (w.length < 2 || /[\d_@#]/.test(before + after) || isReal(w)) continue;
          if (/['’]/.test(after) && real(w + 'g')) continue;                                     // goin'
          if (w === w.toUpperCase() && w.length <= 5) continue;                                    // initials
          if (SOUND.test(w)) continue;
          strange++;
          if (!/\p{Script=Latin}/u.test(w)) continue;   // runes, Arabic, Japanese…: not something this list can judge
          const k = lc(bare(w)); let e = words.get(k);
          if (!e) words.set(k, e = { word: bare(w), count: 0, capMid: 0, d, D, b, i, len: w.length });
          e.count++;
          if (/^\p{Lu}/u.test(w) && /[\p{L},;]["”’]?\s*$/u.test(clean.slice(0, i))) e.capMid++;
          if (/^\p{Ll}/u.test(w)) { e.low = 1; e.word = bare(w); }
        }
      }
      await nap();
    }
    // a book in another language (or half of one) would be all "typos": leave its spelling alone and say so
    const spelling = !!dict && !(total > 60 && strange / total > 0.2);
    const odd = [];
    if (spelling) {
      const nOf = k => (words.get(k) || { count: 0 }).count;
      const mine = k => K.own.has(k) || (K.shared.has(k) && nOf(k) > 1);
      // names nearly spelled right: against this book's own names, and shared ones it really uses
      const near = K.names.concat([...K.shared].filter(([k]) => nOf(k) > 1).map(([, t]) => ({ text: t })));
      const pairs = (S.project.nameIgnore && S.project.nameIgnore.pairs) || [], sus = new Map();
      if (near.length) for (const s of window.FolioAnalysis.nameCheck(texts, near, { pairs }).suspects) sus.set(lc(s.found), s.suggestion);
      for (const [k, e] of words) {
        if (mine(k) || igW.has(k) || igW.has(lc(e.word))) continue;
        // a compound of the book's own words (Harkerlike) or two real ones (swordhand) is a choice, not a slip
        const said = window.UnwipTypos && window.UnwipTypos[k];
        if (sus.has(k) && e.count < 3 && !e.low) { hit('name', 'Is this name right?', e.d, e.D, e.b, e.i, e.len, { word: k, sub: `Did you mean ${sus.get(k)}?`, more: e.count }); continue; }
        const made = !said && [...Array(Math.max(0, k.length - 7))].some((_, j) => real(k.slice(0, j + 4)) && real(k.slice(j + 4)));
        // used once and one letter off a real word: a slip. Further off than that it is more likely foreign, dialect or
        // made up (Dracula: schnell, mamaliga, lanthorns), and a guess at what was meant is nearly always silly
        let to = said || '';
        if (!to && e.count === 1 && !e.capMid && !made && !K.shared.has(k) && k.length > 3) to = AC.oneSlip(k)[0] || '';
        if (to && /^\p{Lu}/u.test(e.word)) to = to[0].toUpperCase() + to.slice(1);
        if (to) {
          hit('typo', 'Possible typo', e.d, e.D, e.b, e.i, e.len, { word: k, sub: `Did you mean ${to}?`, more: e.count }); continue;
        }
        odd.push({ word: e.word, k, count: e.count, doc: e.d.id, title: e.d.title || 'Untitled', q: e.b.text.slice(e.i, e.i + e.len), pos: rawAt(e.b, e.i), raw: e.D.raw, shared: K.shared.has(k) });
      }
      odd.sort((a, b) => a.count - b.count || a.word.localeCompare(b.word));
    }
    if (cN && !igI.has('comments|' + cN)) list.push({ key: 'comments|' + cN, kind: 'comments', label: 'Comments still in the book', doc: cD[0].id, sub: `${fmt(cN)} comment${cN === 1 ? '' : 's'} in ${cD.length} chapter${cD.length === 1 ? '' : 's'}. They stay out of the export.`, sel: 'span.cmt' });
    if (tN && !igI.has('changes|' + tN)) list.push({ key: 'changes|' + tN, kind: 'changes', label: 'Tracked changes not decided', doc: tD[0].id, sub: `${fmt(tN)} in ${tD.length} chapter${tD.length === 1 ? '' : 's'}. ${opts.format === 'docs' ? 'A Word file keeps them as tracked changes; copies use them as if accepted.' : 'The export uses them as if you accepted them.'}`, sel: 'ins.tc-ins, del.tc-del' });
    if (opts.scope !== 'doc' && opts.format !== 'docs' && window.UnwipTypeset) {
      const f = window.UnwipTypeset.design(S.project).front, bk = S.project.book || {};
      const front = (id, sub) => { if (!igI.has('front|' + id)) list.push({ key: 'front|' + id, kind: 'front', label: 'Front pages', sub, act: 'matter' }); };
      if (!String(bk.author || (S.settings || {}).author || '').trim()) front('author', 'No author name');
      if (!f.titlePage) front('title', 'No title page');
      if (!f.copyright) front('copyright', 'No copyright page');
    }
    const ORDER = ['name', 'typo', 'doubled', 'note', 'empty', 'comments', 'changes', 'front'];
    list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    return { list, odd, spelling, chapters: docs.length };
  }

  function ignore(it) {
    const g = ignored();
    if (it.k || it.word) g.words = [...new Set([...g.words, it.k || it.word])]; else g.items = [...new Set([...g.items, it.key])];
    S.project.leftIgnore = { words: g.words, items: g.items }; U.scheduleMeta();
  }
  // take the writer to it: the same jump as a search result
  async function goTo(it) {
    if (it.q) {
      const o = { matchCase: true, wholeWord: false }, re = U.searchRegex(it.q, o); let n = 0, m;
      while ((m = re.exec(it.raw)) && m.index < it.pos) n++;
      return U.goToMatch(it.doc, it.q, o, n);
    }
    U.setView('write'); await U.openDoc(it.doc);
    if (window.UnwipMobile && document.documentElement.classList.contains('m-view-binder')) window.UnwipMobile.showPage();
    if (it.sel) setTimeout(() => { const e = U.editor.querySelector(it.sel); if (e) e.scrollIntoView({ block: 'center' }); }, 120);
  }

  // ---- the line and the list in Preview. ctx: { opts(), close(), matter(), again() }
  function mount(box, ctx) {
    let run = 0, R = null, open = !!ctx.open, all = false, unusual = false;
    const live = t => () => t === run && box.isConnected;
    function row(it, i, set) {
      const q = it.bits ? `<p class="lf-q">${esc(it.bits.a)}<mark>${esc(it.bits.hit)}</mark>${esc(it.bits.z)}</p>` : '';
      return `<li class="lf-i" data-kind="${it.kind}"><p class="lf-k">${esc(it.label)}${it.title ? ` · ${esc(it.title)}` : ''}</p>${q}${it.sub ? `<p class="lf-s">${esc(it.sub)}</p>` : ''}
        <div class="lf-b"><button type="button" class="rc-btn" data-go="${set}${i}">${it.act === 'matter' ? 'Add it' : 'Go to it'}</button><button type="button" class="rc-btn ghost" data-ig="${set}${i}">Ignore</button></div></li>`;
    }
    function draw() {
      const n = R ? R.list.length : 0, SHOW = 40;
      const head = !R ? 'Looking for leftovers…' : n ? `${fmt(n)} thing${n === 1 ? '' : 's'} to look at` : R.spelling ? 'Good to go.' : 'Spelling wasn’t checked';
      const can = R && (n || R.odd.length || !R.spelling);
      box.innerHTML = `<button type="button" class="lf-head${n ? ' has' : ''}" aria-expanded="${!!(can && open)}" ${can ? '' : 'disabled'}><span aria-live="polite">${head}</span>${can ? '<i aria-hidden="true">▾</i>' : ''}</button>` +
        (can && open ? `<div class="lf-body">${n ? `<ul class="lf-list">${(all ? R.list : R.list.slice(0, SHOW)).map((x, i) => row(x, i, 'l')).join('')}</ul>${!all && n > SHOW ? `<button type="button" class="link-btn" data-all>Show the other ${fmt(n - SHOW)}</button>` : ''}` : ''}
          ${R.spelling ? '' : '<p class="lf-s">Spelling wasn’t checked: too many of the words aren’t in Unwip’s English word list.</p>'}
          ${R.odd.length ? `<details class="lf-odd"${unusual ? ' open' : ''}><summary>Unusual words (${fmt(R.odd.length)})</summary><p class="lf-s">Probably meant. Names from this book’s pages and maps aren’t listed.</p><ul>${R.odd.slice(0, 200).map((x, i) => `<li><button type="button" class="link-btn" data-go="o${i}">${esc(x.word)}</button><span>${fmt(x.count)}×${x.shared ? ' · on a page shared with the series' : ''}</span><button type="button" class="rc-btn ghost" data-ig="o${i}">Ignore</button></li>`).join('')}</ul></details>` : ''}
          <p class="lf-s">You can export with things still on this list. Unwip can’t find every mistake.</p></div>` : '');
      const h = $('.lf-head', box); if (h) h.onclick = () => { open = !open; draw(); $('.lf-head', box).focus(); };
      const more = $('[data-all]', box); if (more) more.onclick = () => { all = true; draw(); };
      const od = $('.lf-odd', box); if (od) od.ontoggle = () => { unusual = od.open; };
      const pick = v => (v[0] === 'l' ? R.list : R.odd)[+v.slice(1)];
      $$('[data-go]', box).forEach(b => b.onclick = async () => {
        const it = pick(b.dataset.go);
        if (it.act === 'matter') { if (await ctx.matter()) start(); return; }
        ctx.close(); await goTo(it);
        U.toastAction('From the export check.', 'Back to the list', () => ctx.again(), 20000);
      });
      $$('[data-ig]', box).forEach(b => b.onclick = () => {
        const v = b.dataset.ig, it = pick(v); ignore(it);
        const w = it.k || it.word;
        R.list = R.list.filter(x => x !== it && !(w && x.word === w)); R.odd = R.odd.filter(x => x !== it);
        draw(); const nx = $(`[data-ig="${v}"]`, box) || $('.lf-head', box); if (nx) nx.focus();
      });
    }
    async function start() {
      const t = ++run; R = null; draw();
      try { const r = await scan(ctx.opts(), live(t)); if (!r || !live(t)()) return; R = r; draw(); }
      catch (e) { console.error(e); if (live(t)()) box.innerHTML = ''; }   // never in the way of an export
    }
    return { start };
  }
  return { scan, mount, goTo, ignore };
})();
