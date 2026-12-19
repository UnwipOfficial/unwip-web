// Unwip - Proof of writing. Two ways for writers to show how a book was written:
//   Replay        Unwip notes every change made in the book while it's on (typing, deleting, pasting, with the time).
//                 Small files, kept with the book. Play it back, save a report anyone can open (it carries the replay
//                 and shows what was typed and what was pasted), or turn it into a timelapse video.
//   Screen video  Records Unwip's window as a video file, like a screen recorder. Big files, so it says so first.
// Nothing is uploaded anywhere: recordings stay with the book (and in Dropbox if the book is there).
window.UnwipProof = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return;
  const { $, $$, S, api, esc, fmt } = U;
  const editor = U.editor;

  // ================================================================== THE REPLAY ENGINE
  // Pure functions (no outside references): the app uses them, and the saved report carries copies of them.
  // An event is [t (ms from the session start), doc id, kind, position, characters removed, text inserted, duration]
  // kinds: b = the chapter as it was when recording began, r = the chapter had changed while not being watched,
  //        t = typed, e = erased with the keyboard, p = pasted, d = dropped in, c = cut, u = undo/redo,
  //        x = changed by one of Unwip's tools (find & replace and the like),
//        v = said aloud: written while Dictate was on (the device's own dictation, or typing in that stretch)
  function pfPrep(sessions, gap) {
    const GAP = gap || 3000, ev = [], titles = {};
    let vt = 0, prevEnd = null;
    sessions.slice().sort((a, b) => a.started - b.started).forEach((s, si) => {
      Object.assign(titles, s.titles || {});
      for (const e of s.ev || []) {
        const at = s.started + e[0], dur = e[6] || 0;
        if (prevEnd != null) vt += Math.min(Math.max(0, at - prevEnd), GAP);
        ev.push({ at: at, vt: vt, doc: e[1], k: e[2], pos: e[3], del: e[4], ins: e[5] || '', dur: dur, s: si });
        vt += dur; prevEnd = at + dur;
      }
    });
    return { ev: ev, total: vt, titles: titles };
  }
  function pfApply(docs, e) {
    if (e.k === 'b' || e.k === 'r') { docs[e.doc] = e.ins; return; }
    const t = docs[e.doc] || '';
    docs[e.doc] = t.slice(0, e.pos) + e.ins + t.slice(e.pos + e.del);
  }
  function pfWords(s) { return (String(s).match(/[A-Za-z0-9À-ɏЀ-ӿ']+/g) || []).length; }
  function pfStats(sessions) {
    const all = { typedWords: 0, typedChars: 0, saidWords: 0, saidChars: 0, pastedWords: 0, pastedChars: 0, pastes: [], erased: 0, tools: 0, toolChars: 0, resync: 0, active: 0, sessions: [] };
    sessions.slice().sort((a, b) => a.started - b.started).forEach(s => {
      const r = { id: s.id, started: s.started, ended: s.started, device: s.device || '', active: 0, typedWords: 0, typedChars: 0, saidWords: 0, saidChars: 0, pastedWords: 0, pastedChars: 0, pastes: 0, erased: 0, tools: 0, resync: 0, docs: {} };
      let prevEnd = null, typed = '', lastDoc = null, lastEnd = -1, said = '', sDoc = null, sEnd = -1;
      for (const e of s.ev || []) {
        const at = s.started + e[0], dur = e[6] || 0, k = e[2], ins = e[5] || '';
        if (prevEnd != null) r.active += Math.min(Math.max(0, at - prevEnd), 120000);
        r.active += dur; prevEnd = at + dur; r.ended = Math.max(r.ended, at + dur);
        if (k !== 'b') r.docs[e[1]] = 1;
        if (k === 't') { r.typedChars += ins.length; typed += (e[1] === lastDoc && e[3] === lastEnd ? '' : ' ') + ins; lastDoc = e[1]; lastEnd = e[3] + ins.length; r.erased += e[4]; }
        else if (k === 'v') { r.saidChars += ins.length; said += (e[1] === sDoc && e[3] === sEnd ? '' : ' ') + ins; sDoc = e[1]; sEnd = e[3] + ins.length; r.erased += e[4]; }
        else if (k === 'e' || k === 'c') r.erased += e[4];
        else if (k === 'p' || k === 'd') { r.pastes++; r.pastedChars += ins.length; r.pastedWords += pfWords(ins); all.pastes.push({ at: at, doc: e[1], chars: ins.length, words: pfWords(ins), kind: k, preview: ins.slice(0, 160) }); }
        else if (k === 'x') { r.tools++; all.toolChars += ins.length; }
        else if (k === 'r') r.resync++;
      }
      r.typedWords = pfWords(typed); r.saidWords = pfWords(said);
      ['typedWords', 'typedChars', 'saidWords', 'saidChars', 'pastedWords', 'pastedChars', 'erased', 'resync', 'active'].forEach(f => all[f] += r[f]);
      all.tools += r.tools; r.chapters = Object.keys(r.docs).length;
      all.sessions.push(r);
    });
    return all;
  }
  // the text around the writing point, as paragraphs, with the newest change marked and a caret after it
  function pfView(text, pos, len, kind) {
    const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    pos = Math.max(0, Math.min(pos, text.length)); len = Math.max(0, Math.min(len, text.length - pos));
    const paras = text.split('\n'); let off = 0, at = 0;
    for (let i = 0; i < paras.length; i++) { if (pos <= off + paras[i].length) { at = i; break; } off += paras[i].length + 1; at = i; }
    const from = Math.max(0, at - 30), to = Math.min(paras.length, at + 12);
    let o = 0; for (let i = 0; i < from; i++) o += paras[i].length + 1;
    let html = from > 0 ? '<p class="pf-more">…</p>' : '';
    for (let i = from; i < to; i++) {
      const p = paras[i], a = o, b = o + p.length; let inner;
      const ms = Math.max(pos, a), me = Math.min(pos + len, b), caret = pos + len;
      if (caret >= a && caret <= b) {
        const mark = len && me > ms ? '<span class="pf-mark pf-' + kind + '">' + e(p.slice(ms - a, me - a)) + '</span>' : '';
        inner = e(p.slice(0, (mark ? ms : caret) - a)) + mark + '<span class="pf-caret" id="pf-caret"></span>' + e(p.slice(caret - a));
      } else if (len && me > ms) inner = e(p.slice(0, ms - a)) + '<span class="pf-mark pf-' + kind + '">' + e(p.slice(ms - a, me - a)) + '</span>' + e(p.slice(me - a));
      else inner = e(p);
      html += '<p>' + (inner || '<br>') + '</p>';
      o = b + 1;
    }
    if (to < paras.length) html += '<p class="pf-more">…</p>';
    return html;
  }
  // a player in any element: play / pause, speed, a slider through the whole replay, the chapter and the time
  function pfPlayer(root, sessions, F) {
    const data = F.pfPrep(sessions), ev = data.ev;
    const saidAny = ev.some(function (x) { return x.k === 'v'; });
    root.innerHTML = '<div class="pf-top"><b class="pf-ch"></b><span class="pf-when"></span><span class="pf-said" hidden>Dictated</span><span class="pf-wc"></span></div>' +
      '<div class="pf-page"><div class="pf-text"></div></div>' +
      '<div class="pf-ctrl"><button class="pf-play" type="button">▶ Play</button><select class="pf-speed"><option value="1">1×</option><option value="4">4×</option><option value="16" selected>16×</option><option value="64">64×</option><option value="256">256×</option></select>' +
      '<span class="pf-seekbox"><input class="pf-seek" type="range" min="0" max="1000" value="0"><span class="pf-strip"></span></span><span class="pf-time"></span></div>' +
      '<div class="pf-legend"><span><i class="pf-key pf-t"></i>typed</span>' + (saidAny ? '<span><i class="pf-key pf-v"></i>dictated</span>' : '') + '<span><i class="pf-key pf-p"></i>pasted or dropped in</span><span><i class="pf-key pf-x"></i>changed by an Unwip tool</span><span class="pf-note">Pauses longer than 3 seconds are shortened.</span></div>';
    const q = c => root.querySelector(c);
    if (!ev.length) { q('.pf-text').innerHTML = '<p>Nothing was written while this was recording.</p>'; return { stop: function () {} }; }
    // the stretches written while Dictate was on, under the slider
    if (saidAny) q('.pf-strip').innerHTML = ev.filter(function (x) { return x.k === 'v'; }).map(function (x) { return '<i style="left:' + (100 * x.vt / Math.max(1, data.total)).toFixed(2) + '%;width:' + Math.max(0.4, 100 * x.dur / Math.max(1, data.total)).toFixed(2) + '%"></i>'; }).join('');
    const KF = []; { const d = {}; for (let i = 0; i < ev.length; i++) { if (i % 400 === 0) KF.push({ i: i, docs: Object.assign({}, d) }); F.pfApply(d, ev[i]); } }
    let docs = {}, i = 0, vnow = 0, playing = false, last = 0, raf = 0;
    const fmtT = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
    function seek(v) {
      vnow = Math.max(0, Math.min(v, data.total));
      let k = KF[0]; for (const f of KF) { if (f.i < ev.length && ev[f.i].vt <= vnow) k = f; else break; }
      docs = Object.assign({}, k.docs); i = k.i;
      while (i < ev.length && ev[i].vt + ev[i].dur <= vnow) F.pfApply(docs, ev[i++]);
      draw();
    }
    function draw() {
      const e = i < ev.length && ev[i].vt <= vnow ? ev[i] : ev[Math.max(0, i - 1)];
      let text, pos, len = 0, kind = e.k === 'd' ? 'p' : e.k;
      if (e === ev[i] && (e.k === 't' || e.k === 'v') && e.dur) {           // part-way through a run of typing (or of dictation)
        const n = Math.ceil(e.ins.length * Math.min(1, (vnow - e.vt) / e.dur)), t = docs[e.doc] || '';
        text = t.slice(0, e.pos) + e.ins.slice(0, n) + t.slice(e.pos + e.del); pos = e.pos + n;
      } else {
        text = docs[e.doc] || '';
        if (e.k === 'b' || e.k === 'r') pos = 0;
        else if (kind === 'p' || kind === 'x' || kind === 'u') { pos = e.pos; len = e.ins.length; }
        else pos = e.pos + e.ins.length;
      }
      q('.pf-text').innerHTML = F.pfView(text, pos, len, kind);
      q('.pf-ch').textContent = data.titles[e.doc] || 'Chapter';
      q('.pf-said').hidden = e.k !== 'v';
      q('.pf-when').textContent = new Date(e.at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
      q('.pf-wc').textContent = F.pfWords(text).toLocaleString() + ' words';
      q('.pf-seek').value = String(Math.round(1000 * vnow / Math.max(1, data.total)));
      q('.pf-time').textContent = fmtT(vnow) + ' / ' + fmtT(data.total);
      const c = root.querySelector('#pf-caret'), page = q('.pf-page');
      if (c && page) { const r = c.getBoundingClientRect(), pr = page.getBoundingClientRect(); if (r.top < pr.top + 40 || r.bottom > pr.bottom - 60) page.scrollTop += r.top - pr.top - pr.height * 0.55; }
    }
    function tick(ts) {
      if (!playing) return;
      const dt = last ? Math.min(250, ts - last) : 0; last = ts;
      vnow += dt * +q('.pf-speed').value;
      while (i < ev.length && ev[i].vt + ev[i].dur <= vnow) F.pfApply(docs, ev[i++]);
      if (vnow >= data.total) { vnow = data.total; playing = false; q('.pf-play').textContent = '↺ Again'; }
      draw();
      if (playing) raf = requestAnimationFrame(tick);
    }
    q('.pf-play').onclick = () => {
      if (playing) { playing = false; q('.pf-play').textContent = '▶ Play'; return; }
      if (vnow >= data.total) seek(0);
      playing = true; last = 0; q('.pf-play').textContent = '❚❚ Pause'; raf = requestAnimationFrame(tick);
    };
    q('.pf-seek').oninput = e => seek(data.total * e.target.value / 1000);
    seek(0);
    return { stop: function () { playing = false; cancelAnimationFrame(raf); } };
  }
  const ENGINE = { pfPrep, pfApply, pfWords, pfStats, pfView, pfPlayer };

  // ================================================================== RECORDING A REPLAY
  // the chapter as plain text, a line per paragraph (a typed space at the end of a line is briefly a no-break space: same thing)
  const textOf = root => { const out = []; for (const el of root.children) out.push(el.textContent); return out.join('\n').replace(/\u00a0/g, ' '); };
  const deviceName = () => api.web ? (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPad' : 'Browser') : (api.platform === 'darwin' ? 'Mac' : 'PC');
  const R = { on: false, slug: null, sess: null, last: {}, cur: null, kind: null, kindAt: 0, data: '', dirty: false, timer: 0, lastAt: 0 };
  const onFor = slug => !!(((S.settings || {}).proofOn || {})[slug]);
  const stamp = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  function newSession() {
    const now = new Date();
    R.sess = { v: 1, id: `${stamp(now)}-${deviceName()}`.replace(/[^\w-]/g, ''), book: S.project ? S.project.title : '', device: deviceName(), app: window.UNWIP_VERSION || '', started: now.getTime(), titles: {}, ev: [] };
    R.last = {}; R.cur = null; R.dirty = false; R.lastAt = Date.now();
  }
  function push(e) {
    const s = R.sess, L = s.ev[s.ev.length - 1];
    // keep the file small: a run of typing (or of backspacing) in one place is stored as one change
    if (L && L[1] === e[1] && L[2] === e[2] && e[0] - (L[0] + (L[6] || 0)) < 2000) {
      if ((e[2] === 't' || e[2] === 'v') && L[4] === 0 && e[4] === 0 && e[3] === L[3] + L[5].length) { L[5] += e[5]; L[6] = e[0] - L[0]; R.dirty = true; return; }
      if (e[2] === 'e' && !e[5] && !L[5] && e[3] + e[4] === L[3]) { L[3] = e[3]; L[4] += e[4]; L[6] = e[0] - L[0]; R.dirty = true; return; }
    }
    s.ev.push(e); R.dirty = true;
  }
  function watchDoc() {
    if (!R.on || !S.docId || !editor) return;
    if (!R.sess || Date.now() - R.lastAt > 30 * 60000 && R.sess.ev.length) { flush(); newSession(); }
    const id = S.docId, text = textOf(editor), f = U.findNode(id);
    R.sess.titles[id] = f ? f.node.title || 'Untitled' : 'Untitled';
    if (R.last[id] !== text) { push([Date.now() - R.sess.started, id, R.last[id] == null ? 'b' : 'r', 0, 0, text, 0]); R.last[id] = text; }
    R.cur = id;
  }
  function onBeforeInput(e) {
    const t = e.inputType || '';
    R.kind = /^insertFromPaste/.test(t) ? 'p' : t === 'insertFromDrop' ? 'd' : t === 'deleteByCut' ? 'c' : /^history/.test(t) ? 'u' : /^delete/.test(t) ? 'e' : 't';
    R.data = e.data || ''; R.kindAt = Date.now();
  }
  // typing caught at the key as well, because some of Unwip's typing helpers put the letters in themselves
  function onKeyDown(e) {
    if (e.isComposing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && /^[zy]$/i.test(e.key)) { R.kind = 'u'; R.data = ''; }
    else if (mod || e.altKey && e.key.length !== 1) return;
    else if (e.key === 'Backspace' || e.key === 'Delete') { R.kind = 'e'; R.data = ''; }
    else if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Tab') { R.kind = 't'; R.data = e.key === 'Enter' ? '\n' : e.key === 'Tab' ? '\t' : e.key; }
    else return;
    R.kindAt = Date.now();
  }
  function onInput() {
    if (!R.on || !R.sess || !S.docId) return;
    if (Date.now() - R.lastAt > 30 * 60000 && R.sess.ev.some(x => x[2] !== 'b')) { flush(); newSession(); watchDoc(); return; }   // a long break: a new session
    if (R.cur !== S.docId || R.last[S.docId] == null) { watchDoc(); return; }
    const id = S.docId, a = R.last[id], b = textOf(editor);
    if (a === b) return;
    let p = 0; const n = Math.min(a.length, b.length);
    while (p < n && a.charCodeAt(p) === b.charCodeAt(p)) p++;
    let s = 0; while (s < n - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
    const del = a.length - p - s, ins = b.slice(p, b.length - s);
    let kind = (Date.now() - R.kindAt < 600 && R.kind) || 'x';
    if (kind === 't' && ins.length > R.data.length + 3) kind = 'x';       // more appeared than was typed: one of Unwip's tools
    if (kind === 'e' && ins.length) kind = 'x';
    // while Dictate is on, new words came from the device's dictation (which often puts in a whole phrase at once)
    if ((kind === 't' || kind === 'x') && ins.length && window.UnwipDictate && window.UnwipDictate.on) kind = 'v';
    push([Date.now() - R.sess.started, id, kind, p, del, ins, 0]);
    R.last[id] = b; R.lastAt = Date.now();
    if (kind !== 't' && kind !== 'e' && kind !== 'v') { R.kind = null; R.kindAt = 0; }
  }
  async function flush() {
    if (!R.sess || !R.dirty || !R.slug) return;
    R.dirty = false;
    const s = R.sess;
    if (!s.ev.some(e => e[2] !== 'b')) { R.dirty = true; return; }   // nothing written yet: no file
    try { await api.proofWrite(R.slug, s.id, JSON.stringify(s)); } catch (e) { R.dirty = true; console.error('proof', e); }
  }
  function start() {
    if (!S.slug) return;
    R.on = true; R.slug = S.slug; newSession(); R.lastAt = Date.now(); watchDoc();
    clearInterval(R.timer); R.timer = setInterval(flush, 15000);
    renderStatus();
  }
  async function stop() { if (R.on) await flush(); R.on = false; R.sess = null; clearInterval(R.timer); renderStatus(); }
  // switched on from the main screen, for any book: it starts when that book is opened
  async function setReplayFor(slug, on) {
    const map = { ...((S.settings || {}).proofOn || {}) }; if (on) map[slug] = true; else delete map[slug];
    S.settings = await api.setSettings({ proofOn: map });
  }
  async function setReplay(on) {
    const map = { ...((S.settings || {}).proofOn || {}) }; if (on) map[S.slug] = true; else delete map[S.slug];
    S.settings = await api.setSettings({ proofOn: map });
    if (on) start(); else await stop();
  }
  if (editor) {
    editor.addEventListener('keydown', onKeyDown, true);
    editor.addEventListener('beforeinput', onBeforeInput, true);
    editor.addEventListener('paste', () => { R.kind = 'p'; R.kindAt = Date.now(); }, true);
    editor.addEventListener('drop', () => { R.kind = 'd'; R.kindAt = Date.now(); }, true);
    editor.addEventListener('cut', () => { R.kind = 'c'; R.kindAt = Date.now(); }, true);
    editor.addEventListener('input', onInput);
  }
  U.on('project', () => { remindHidden = null; stop().then(() => { if (onFor(S.slug)) start(); }); renderRemind(); });
  U.on('doc', () => setTimeout(watchDoc, 0));
  U.on('leave', () => { stop(); setTimeout(renderRemind, 0); });   // a screen video keeps going: it isn't about one book
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('beforeunload', () => { flush(); });

  // ================================================================== STATUS BAR
  let btn = null;
  function renderStatus() {
    // the main menu, Build and Play have their own Record button: it only ever shows the screen video (Replay is
    // for the writing inside a book)
    document.querySelectorAll('.rec-btn').forEach(b => {
      b.classList.toggle('on', !!V.rec); b.classList.toggle('paused', !!V.paused);
      b.innerHTML = V.rec ? `<i class="pf-dot${V.paused ? ' off' : ''}"></i>${V.paused ? 'Paused · ' : ''}${clock(recorded())}` : '<i class="pf-dot off"></i><span class="rb-label">Record</span>';
      b.title = V.rec ? (V.paused ? 'The screen video is paused. Click to resume or stop.' : 'Recording a screen video. Click to pause or stop.') : 'Record: a video of your screen, as proof of writing (also works in Build and Play)';
    });
    // phones: a small Record button at the bottom of the book's list (the status bar it normally sits in is hidden)
    const bf = document.getElementById('bf-proof');
    if (bf) { bf.classList.toggle('on', R.on || !!V.rec); bf.innerHTML = `<i class="pf-dot${R.on || V.rec ? '' : ' off'}"></i>`; bf.title = R.on ? 'Replay is recording this book. Tap to change.' : 'Record: a replay of this book (proof of writing)'; }
    btn = btn || document.getElementById('st-proof'); if (!btn) return;
    btn.classList.toggle('on', R.on || !!V.rec);
    btn.classList.toggle('paused', !!V.paused);
    if (V.rec) btn.innerHTML = `<i class="pf-dot${V.paused ? ' off' : ''}"></i>${V.paused ? 'Paused · ' : ''}${clock(recorded())} · ${size(V.bytes)}`;
    else btn.innerHTML = R.on ? '<i class="pf-dot"></i>Replay on' : '<i class="pf-dot off"></i>Record';
    btn.title = V.rec ? (V.paused ? 'The screen video is paused. Click to resume or stop.' : 'Recording a screen video. Click to pause or stop.') : R.on ? 'Replay is recording your writing in this book. Click for Record.' : 'Record: a replay of your writing, or a screen video (proof of writing)';
    renderRemind();
  }
  // time actually recorded (pauses left out)
  const recorded = () => Date.now() - V.started - V.pausedFor - (V.paused ? Date.now() - V.pausedAt : 0);
  // ---- screen video options (owner, 18 Dec): a countdown before it starts (and, if ticked, before it resumes), and
  // Unwip's own notices kept out of the picture while it records. Remembered on this device.
  const VOPTS = () => { let o = {}; try { o = JSON.parse(localStorage.getItem('unwip-video-opts') || '{}') || {}; } catch {} return { cd: [0, 3, 5, 10].includes(+o.cd) ? +o.cd : 0, cdResume: !!o.cdResume, quiet: o.quiet !== false, sound: o.sound == null ? !isIOS() : !!o.sound }; };
  const setVOpts = o => { try { localStorage.setItem('unwip-video-opts', JSON.stringify(Object.assign(VOPTS(), o))); } catch {} };
  let counting = null;   // the countdown on screen, if any: { cancel() }
  // a big 3, 2, 1 in the middle of the window. It's gone (and the window drawn again) before anything is recorded.
  function countdown(secs, what) {
    if (counting) counting.cancel();
    return new Promise(done => {
      const el = document.createElement('div'); el.className = 'pf-countdown'; el.setAttribute('role', 'status');
      el.innerHTML = `<div class="pf-cd-box"><span class="pf-cd-what">${esc(what)}</span><b class="pf-cd-n">${secs}</b><button type="button" class="btn small ghost" data-cd-skip>Start now</button></div>`;
      document.body.appendChild(el);
      let n = secs, t = null, over = false;
      const end = ok => { if (over) return; over = true; clearInterval(t); counting = null; el.remove(); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => done(ok), 120))); };
      t = setInterval(() => { n--; if (n <= 0) end(true); else el.querySelector('.pf-cd-n').textContent = n; }, 1000);
      el.querySelector('[data-cd-skip]').onclick = () => end(true);
      counting = { cancel: () => end(false) };
    });
  }
  const quietSync = () => document.body.classList.toggle('pf-quiet', !!V.rec && !V.paused && VOPTS().quiet);
  function pauseVideo(on) {
    if (!V.rec || on === V.paused) return;
    // resuming with a countdown: it counts first, still paused, then carries on
    if (!on && !counting) { const o = VOPTS(); if (o.cd && o.cdResume) { countdown(o.cd, 'Resuming the screen video in').then(ok => { if (ok && V.rec && V.paused) doPause(false); }); return; } }
    if (!on && counting) return;
    doPause(on);
  }
  function doPause(on) {
    if (!V.rec || on === V.paused) return;
    try { if (on) V.rec.pause(); else V.rec.resume(); } catch (e) { console.error('video pause', e); return; }
    if (on) { V.paused = true; V.pausedAt = Date.now(); }
    else { V.paused = false; V.pausedFor += Date.now() - V.pausedAt; }
    renderStatus(); quietSync();
  }
  // Ctrl+Alt+R (Cmd+Option+R): start a screen video with the settings last used; while one is recording, pause and
  // resume it. Not AltGr+R, which types a letter on many keyboards. Nothing else in Unwip uses it.
  const REC_KEY = () => (api.platform === 'darwin' || /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘⌥R' : 'Ctrl+Alt+R');
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || !e.altKey || e.shiftKey || e.code !== 'KeyR' || (e.getModifierState && e.getModifierState('AltGraph'))) return;
    if (!canVideo() || isIOS()) return;
    e.preventDefault(); e.stopPropagation();
    if (counting) return counting.cancel();
    if (V.rec) { const was = V.paused; pauseVideo(!V.paused); if (!was) U.toast(`Screen video paused. ${REC_KEY()} resumes it.`, '', 4000); return; }
    if (document.querySelector('.modal-back') || V.starting) return;
    startVideo(QUALITY[lastQ()]);
  }, true);

  // ---- the "not recording" reminder (a setting per book): a big red pill while the screen isn't being recorded
  const remindOn = slug => !!(((S.settings || {}).proofRemind || {})[slug]);
  let remindEl = null, remindHidden = null;
  function renderRemind() {
    const ws = document.getElementById('workspace');
    const show = canVideo() && S.slug && remindOn(S.slug) && remindHidden !== S.slug && ws && !ws.classList.contains('hidden') && (!V.rec || V.paused);
    document.body.classList.toggle('pf-alert', !!show && !V.paused);
    document.body.classList.toggle('pf-alert-paused', !!show && !!V.paused);
    if (!show) { if (remindEl) remindEl.classList.add('hidden'); return; }
    if (!remindEl) {
      remindEl = document.createElement('div'); remindEl.className = 'pf-remind';
      remindEl.addEventListener('click', e => {
        const b = e.target.closest('button') || remindEl.querySelector('[data-act=resume], [data-act=start]'); if (!b) return;
        if (b.dataset.act === 'resume') pauseVideo(false);
        else if (b.dataset.act === 'start') open();
        else if (b.dataset.act === 'hide') { remindHidden = S.slug; renderRemind(); U.toast('Hidden until you next open this book. Turn the reminder off in Proof of writing (the Record button in the bottom bar).', '', 7000); }
      });
      document.body.appendChild(remindEl);
    }
    const TAP = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
    const html = V.paused
      ? `<i class="pf-dot off"></i><span class="pf-rt"><b>Recording paused</b><small>You’re writing in “${esc(S.project ? S.project.title : '')}”. ${TAP} to resume.</small></span><button class="btn small primary" data-act="resume">Resume</button><button class="icon-btn" data-act="hide" title="Hide until I reopen this book">✕</button>`
      : `<i class="pf-dot"></i><span class="pf-rt"><b>Not recording</b><small>You’re writing in “${esc(S.project ? S.project.title : '')}”. ${TAP} to start recording.</small></span><button class="btn small primary" data-act="start">Start screen video</button><button class="icon-btn" data-act="hide" title="Hide until I reopen this book">✕</button>`;
    remindEl.classList.toggle('paused', !!V.paused);
    if (remindEl.dataset.h !== html) { remindEl.innerHTML = html; remindEl.dataset.h = html; }
    remindEl.classList.remove('hidden');
  }
  async function setRemind(on) {
    const map = { ...((S.settings || {}).proofRemind || {}) }; if (on) map[S.slug] = true; else delete map[S.slug];
    S.settings = await api.setSettings({ proofRemind: map });
    if (on && remindHidden === S.slug) remindHidden = null;
    renderRemind();
  }
  const clock = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const size = b => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e7 ? Math.round(b / 1e6) + ' MB' : (b / 1e6).toFixed(1) + ' MB';

  // ================================================================== THE PROOF OF WRITING SCREEN
  // Screen video size and smoothness (owner, 18 Dec: "720p or 1080p", and smoother, like the timelapse). Two picks in
  // the Record window; each pair has its own entry. The size is the most it records: a smaller window stays its own size.
  // Bitrates are for that size at that frame rate, for screen content (mostly still, sharp text).
  const QUALITY = [
    { id: '720-30', size: '720p', w: 1280, h: 720, fps: 30, bps: 2.5e6 },
    { id: '720-60', size: '720p', w: 1280, h: 720, fps: 60, bps: 4e6 },
    { id: '1080-30', size: '1080p', w: 1920, h: 1080, fps: 30, bps: 5e6 },
    { id: '1080-60', size: '1080p', w: 1920, h: 1080, fps: 60, bps: 8e6 }
  ].map(q => ({ ...q, label: `${q.size} · ${q.fps} fps` }));
  const qFor = (size, fps) => QUALITY.find(q => q.size === size && q.fps === fps) || QUALITY[2];
  const lastQ = () => { try { const id = localStorage.getItem('unwip-video-q'), i = QUALITY.findIndex(q => q.id === id); return i < 0 ? 2 : i; } catch { return 2; } };
  // An iPhone or iPad gives the whole screen at full size whatever is asked (owner, 18 Dec: at the old Standard that was
  // about three times the pixels for the same bits, so dark areas went blocky, with ghosts and a shimmer). So the bitrate
  // grows with the screen actually given, to the same sharpness per pixel, never lower than the choice's own, at most
  // 16 Mbit/s.
  const MAX_BPS = 16e6;
  const fitBps = (q, w, h, fps) => Math.round(Math.min(MAX_BPS, Math.max(q.bps, q.bps * (w * h * Math.min(fps || q.fps, 60)) / (q.w * q.h * q.fps))));
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // for the size warning before it starts: this device's whole screen on iPhone and iPad, a 1080p window elsewhere
  const guessBps = q => { if (!isIOS()) return q.bps; const d = window.devicePixelRatio || 1; return fitBps(q, screen.width * d, screen.height * d, q.fps); };
  const perHour = q => guessBps(q) / 8 * 3600;      // bytes an hour, at most
  const canVideo = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.MediaRecorder);

  async function open() {
    const inBook = !!S.slug;   // from the main menu, Build or Play: just the screen video (Replay belongs to a book)
    if (V.rec) {
      const canPause = typeof V.rec.pause === 'function';
      const go = await U.modal({ title: V.paused ? 'Screen video paused' : 'Screen video recording',
        body: `<p>${V.paused ? 'Paused at' : 'Recording for'} <b>${clock(recorded())}</b> (${size(V.bytes)}).${V.paused ? ' Nothing is recorded while it’s paused.' : ' Pause it for a break: nothing is recorded until you resume, and it’s still one video.'}</p>`,
        buttons: [{ label: 'Cancel', value: null, kind: 'ghost' }, ...(canPause ? [{ label: V.paused ? '⏺ Resume' : '❚❚ Pause', value: 'pause' }] : []), { label: 'Stop and save', value: 'stop', kind: 'primary' }] });
      if (go === 'pause') pauseVideo(!V.paused); else if (go === 'stop') stopVideo();
      return;
    }
    const list = inBook ? await api.proofList(S.slug).catch(() => []) : [];
    const books = inBook ? [] : await api.listProjects().catch(() => []);
    let info = !api.web && api.videoInfo ? await api.videoInfo(recDir()).catch(() => null) : null;
    let qi = lastQ();
    const body = document.createElement('div'); body.className = 'pf-dialog';
    const draw = () => {
      const q = QUALITY[qi], hour = perHour(q);
      body.innerHTML = `
        <p class="pf-lead">Show how you wrote it: a replay of your writing, or a video of your screen.</p>
        ${inBook ? '' : `<div class="pf-card"><h3>Replay <span class="pf-tag">small files</span></h3>
          <p>A record of every change you make in a book, with the time: typing, deleting and pasting. Play it back, save a report, or turn it into a timelapse video. It works on every device, phones and iPads too. Switch it on for a book here; it records whenever that book is open.</p>
          ${books.length ? `<div class="pf-books">${books.map(b => `<label class="switch-line"><input type="checkbox" data-book="${esc(b.slug)}"${onFor(b.slug) ? ' checked' : ''}> <b>${esc(b.title || b.slug)}</b></label>`).join('')}</div>` : '<p class="pf-small">No books yet. Start one, then switch Replay on for it here or inside the book.</p>'}</div>
          ${canVideo() ? '<p class="pf-small">A screen video keeps recording as you move between your books, Build and Play.</p>' : ''}`}
        <div class="pf-card${inBook ? '' : ' hidden'}">
          <h3>Replay <span class="pf-tag">small files</span></h3>
          <p>While it’s on, Unwip notes every change you make in this book, with the time: typing, deleting and pasting. Play it back, save a report anyone can open that shows what was typed and what was pasted, or turn it into a timelapse video. A long writing day is about 1 MB.</p>
          <div class="pf-row">
            <label class="switch-line"><input type="checkbox" id="pf-replay"${R.on ? ' checked' : ''}> <b>Record a replay of this book</b></label>
            <button class="btn" id="pf-list"${list.length ? '' : ' disabled'}>Recordings (${list.length})</button>
          </div>
        </div>
        <div class="pf-card">
          <h3>Screen video <span class="pf-tag warn">big files</span></h3>
          ${canVideo() ? `
          <p>Records Unwip’s window as a video, like a screen recorder.${api.web ? ' Your browser will ask what to share: choose this tab or window.' : ''}</p>
          <div class="pf-warn"><b>⚠ Screen videos get big.</b> At ${q.label}, up to <b>${size(hour)} for every hour</b> you record: a 3-hour session can be <b>${size(hour * 3)}</b>. Make sure there’s room before a long session${api.web ? '' : ', and stop it when you’re done'}.</div>
          <div class="pf-q"><span class="pf-qh">Size</span>${['720p', '1080p'].map(z => `<label><input type="radio" name="pf-size" value="${z}"${q.size === z ? ' checked' : ''}> <b>${z}</b> · ${z === '720p' ? 'smaller files, fine on phones' : 'sharp text, for YouTube and big screens'}</label>`).join('')}</div>
          <div class="pf-q"><span class="pf-qh">Smoothness</span>${[30, 60].map(f => `<label><input type="radio" name="pf-fps" value="${f}"${q.fps === f ? ' checked' : ''}> <b>${f} fps</b> · ${f === 30 ? 'smooth, smaller files' : 'smoothest, like a game recording, bigger files'}</label>`).join('')}</div>
          <div class="pf-q pf-opts"><span class="pf-qh">Countdown</span><div class="pf-cdrow"><select id="pf-cd" aria-label="Countdown before recording">${[[0, 'No countdown'], [3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds']].map(([v, n]) => `<option value="${v}"${VOPTS().cd === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
            <label class="check"><input type="checkbox" id="pf-cd-resume"${VOPTS().cdResume ? ' checked' : ''}${VOPTS().cd ? '' : ' disabled'}> Count down after a pause too</label></div>
            <label class="check"><input type="checkbox" id="pf-sound"${VOPTS().sound ? ' checked' : ''}> Key sounds in the video <span class="pf-small">(Unwip’s typing sounds, no microphone)</span></label>
            <label class="check"><input type="checkbox" id="pf-quiet"${VOPTS().quiet ? ' checked' : ''}> Keep Unwip’s notices out of the video <span class="pf-small">(warnings still show)</span></label></div>
          ${isIOS() ? '' : `<p class="pf-small">Shortcut: <b>${REC_KEY()}</b> starts a screen video with these settings, then pauses and resumes it. To stop, click the timer.</p>`}
          <p class="pf-small">${isIOS() ? `iPhone and iPad record the whole screen at its own size; ${q.size} sets how sharp it is kept.` : `A window smaller than ${q.size} is recorded at its own size.`}</p>
          ${info && info.free != null ? `<p class="pf-small">Free space: <b>${size(info.free)}</b>, about ${Math.max(0, Math.floor(info.free / hour))} hours at this quality. Videos are saved in <b>${esc(info.folder)}</b>.${api.platform === 'darwin' ? ' The first time, your Mac may ask you to allow screen recording for Unwip.' : ''}</p>` : ''}
          ${api.web ? `<p class="pf-small">${window.showSaveFilePicker ? 'You’ll choose where to save it first, and it’s written there as you go.' : 'This browser keeps the video in memory until you stop, then downloads it, so keep browser recordings short (under about 30 minutes).'}</p>` : ''}
          <div class="pf-row"><button class="btn primary" id="pf-video">⏺ Start screen video</button></div>
          ${inBook ? '' : '<span hidden>'}<label class="switch-line pf-remind-set"><input type="checkbox" id="pf-remind"${remindOn(S.slug) ? ' checked' : ''}> Remind me when this book isn’t being recorded <span class="pf-small">(a red “Not recording” sign stays on screen until you start or resume a screen video)</span></label>${inBook ? '' : '</span>'}`
          : `<p>${/iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? 'iPhones and iPads don’t let web apps record the screen. Use the built-in recorder instead: open Control Centre and tap <b>Screen Recording</b> (add it in Settings › Control Centre if it isn’t there). Replay works here.' : 'This browser can’t record the screen. Replay above still works.'}</p>`}
        </div>
        <p class="pf-small">Nothing is uploaded anywhere. Replays stay with the book (and in Dropbox if the book is there); videos stay where you save them.</p>`;
      $$('[data-book]', body).forEach(c => c.onchange = async () => { await setReplayFor(c.dataset.book, c.checked); U.toast(c.checked ? 'Replay is on for that book: it records whenever the book is open.' : 'Replay is off for that book.'); });
      if (inBook) $('#pf-replay', body).onchange = async e => { await setReplay(e.target.checked); U.toast(e.target.checked ? 'Replay is on for this book: everything you write from now is recorded.' : 'Replay is off for this book.'); };
      if (inBook) $('#pf-list', body).onclick = () => { closeDlg(); recordings(); };
      const pick = () => { const z = ($('input[name="pf-size"]:checked', body) || {}).value || q.size, f = +(($('input[name="pf-fps"]:checked', body) || {}).value || q.fps); qi = QUALITY.indexOf(qFor(z, f)); try { localStorage.setItem('unwip-video-q', QUALITY[qi].id); } catch {} draw(); };
      $$('input[name="pf-size"], input[name="pf-fps"]', body).forEach(r => r.onchange = pick);
      const cd = $('#pf-cd', body); if (cd) cd.onchange = () => { setVOpts({ cd: +cd.value }); const r = $('#pf-cd-resume', body); if (r) r.disabled = !+cd.value; };
      const cdr = $('#pf-cd-resume', body); if (cdr) cdr.onchange = () => setVOpts({ cdResume: cdr.checked });
      const qt = $('#pf-quiet', body); if (qt) qt.onchange = () => setVOpts({ quiet: qt.checked });
      const snd = $('#pf-sound', body); if (snd) snd.onchange = () => { setVOpts({ sound: snd.checked }); if (snd.checked && window.UnwipLook && window.UnwipLook.soundOn && !window.UnwipLook.soundOn()) U.toast('Key sounds are off at the moment. Turn them on in Settings › Typing feel to hear them in the video.', '', 8000); };
      const vb = $('#pf-video', body); if (vb) vb.onclick = () => { closeDlg(); startVideo(QUALITY[qi], info); };
      const rm = $('#pf-remind', body); if (rm) rm.onchange = () => setRemind(rm.checked);
      saveBox(body, (d, i2) => { if (i2) { info = i2; draw(); } });
    };
    let closeDlg = () => {};
    draw();
    await U.modal({ title: 'Record: proof of writing', body, wide: true, buttons: [{ label: 'Close', value: true, kind: 'ghost' }], onOpen: back => { closeDlg = () => { const b = back.querySelector('.m-foot .btn'); if (b) b.click(); }; } });
  }

  // ---- the recordings: one row a session, totals at the top
  async function loadSessions(slug) {
    const list = await api.proofList(slug).catch(() => []), out = [];
    for (const f of list) { try { const t = await api.proofRead(slug, f.name); if (t) out.push(JSON.parse(t)); } catch {} }
    if (R.on && R.slug === slug && R.sess && R.sess.ev.some(e => e[2] !== 'b') && !out.some(s => s.id === R.sess.id)) out.push(JSON.parse(JSON.stringify(R.sess)));
    else if (R.on && R.slug === slug && R.sess) { const i = out.findIndex(s => s.id === R.sess.id); if (i >= 0) out[i] = JSON.parse(JSON.stringify(R.sess)); }
    return out.sort((a, b) => a.started - b.started);
  }
  const dur = ms => { const m = Math.round(ms / 60000); if (!m) return 'under a minute'; return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  // typed or dictated: both are the writer's own words as they came, only pasting is set apart
  const share = st => { const own = st.typedWords + (st.saidWords || 0), t = own + st.pastedWords; return t ? Math.round(100 * own / t) : 100; };
  const shareLabel = st => st.saidWords ? 'of new words typed or dictated' : 'of new words typed';
  async function recordings() {
    await flush();
    const sessions = await loadSessions(S.slug);
    if (!sessions.length) { U.toast('No replays yet. Turn on Replay and write; it’s saved as you go.'); return; }
    const st = pfStats(sessions);
    const body = document.createElement('div'); body.className = 'pf-dialog';
    body.innerHTML = `
      <div class="pf-sum">
        <div><b>${fmt(st.typedWords)}</b><span>words typed</span></div>
        ${st.saidWords ? `<div><b>${fmt(st.saidWords)}</b><span>words dictated</span></div>` : ''}
        <div><b>${fmt(st.pastedWords)}</b><span>words pasted (${st.pastes.length} paste${st.pastes.length === 1 ? '' : 's'})</span></div>
        <div><b>${share(st)}%</b><span>${shareLabel(st)}</span></div>
        <div><b>${dur(st.active)}</b><span>writing time, ${st.sessions.length} session${st.sessions.length === 1 ? '' : 's'}</span></div>
      </div>
      <table class="pf-table"><thead><tr><th>When</th><th>Writing time</th><th>Typed</th>${st.saidWords ? '<th>Dictated</th>' : ''}<th>Pasted</th><th>Chapters</th><th></th></tr></thead><tbody>
      ${st.sessions.map((r, j) => `<tr><td>${new Date(r.started).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}<small>${esc(r.device)}</small></td><td>${dur(r.active)}</td><td>${fmt(r.typedWords)} words</td>${st.saidWords ? `<td>${r.saidWords ? fmt(r.saidWords) + ' words' : '–'}</td>` : ''}<td>${r.pastes ? `${fmt(r.pastedWords)} words (${r.pastes})` : '–'}</td><td>${r.chapters}</td>
        <td class="pf-acts"><button class="btn small" data-play="${j}">▶ Play</button><button class="btn small" data-vid="${j}" title="Save this session as a video, at real speed or faster">🎬 Video</button><button class="icon-btn small" data-del="${j}" title="Delete this recording">✕</button></td></tr>`).join('')}
      </tbody></table>
      ${st.resync ? `<p class="pf-small">${st.resync} time${st.resync === 1 ? '' : 's'} a chapter had changed while Replay wasn’t watching it (written with Replay off, in another window or on another device); the replay jumps to the new text there and the report says so.</p>` : ''}`;
    const go = await U.modal({ title: `Replays of “${S.project.title}”`, body, wide: true,
      onOpen: back => {
        $$('[data-play]', back).forEach(b => b.onclick = () => { back.querySelector('.m-foot .btn').click(); play([sessions[+b.dataset.play]], recordings); });
        $$('[data-vid]', back).forEach(b => b.onclick = () => { back.querySelector('.m-foot .btn').click(); timelapse([sessions[+b.dataset.vid]], 'speed', recordings); });
        saveBox(back.querySelector('.m-body'));
        $$('[data-del]', back).forEach(b => b.onclick = async () => {
          const s = sessions[+b.dataset.del];
          if (!await U.confirmBox('Delete this recording?', `The replay from ${new Date(s.started).toLocaleString()} will be deleted. Your writing isn’t touched.`, 'Delete', true)) return;
          if (R.sess && R.sess.id === s.id) { newSession(); R.cur = null; }
          await api.proofDelete(S.slug, s.id); back.querySelector('.m-foot .btn').click(); recordings();
        });
      },
      buttons: [{ label: 'Close', value: null, kind: 'ghost' }, { label: 'Make a video…', value: 'video' }, { label: 'Save a report…', value: 'report' }, { label: '▶ Play all', value: 'play', kind: 'primary' }] });
    if (go === 'play') play(sessions, recordings);
    else if (go === 'report') saveReport(sessions);
    else if (go === 'video') timelapse(sessions, undefined, recordings);
  }

  // ---- where videos and reports go (owner, 1 Nov). PC and Mac: a folder (Videos\Unwip unless one is chosen) and
  // "Save there without asking" (on unless unticked: then the Save window opens in that folder). Phones and browsers
  // always ask, as before.
  const recAsk = () => !!(S.settings && S.settings.recAsk);
  const recDir = () => (S.settings && S.settings.recDir) || '';
  async function saveOut(bytes, name, ext, label) {
    if (!api.web && api.exportToFolder) return api.exportToFolder(bytes, name, ext, label, recDir(), recAsk());
    return api.exportBinary(bytes, name, ext, label);
  }
  // (beta, 2 Nov: it was only in the recordings list, which doesn't open until there's a replay; now it's also in the
  // Record window and in Settings › Recordings and videos)
  async function saveBox(where, onChange) {
    if (api.web || !api.pickFolder || !api.videoInfo || !where) return;
    const box = document.createElement('div'); box.className = 'pf-save';
    const info = await api.videoInfo(recDir()).catch(() => null);
    box.innerHTML = `<b>Save videos and reports to</b><div class="pf-save-row"><span class="pf-path" title="${esc((info && info.folder) || '')}">${esc((info && info.folder) || '')}</span><button type="button" class="btn small" data-pick>Change…</button></div>
      <label class="check"><input type="checkbox" data-noask ${recAsk() ? '' : 'checked'}> Save there without asking</label>
      <p class="pf-small">Untick it and the Save window opens in this folder instead, so you can still pick a name or another place.</p>`;
    where.querySelectorAll(':scope > .pf-save').forEach(x => x.remove());
    where.appendChild(box);
    $('[data-pick]', box).onclick = async () => {
      const d = await api.pickFolder('Save videos and reports to', recDir()); if (!d) return;
      S.settings = await api.setSettings({ recDir: d });
      const i2 = await api.videoInfo(d).catch(() => null); const pth = $('.pf-path', box); pth.textContent = (i2 && i2.folder) || d; pth.title = pth.textContent;
      if (onChange) onChange(d, i2);
    };
    $('[data-noask]', box).onchange = async e => { S.settings = await api.setSettings({ recAsk: !e.target.checked }); };
  }

  // ---- the player
  function play(sessions, backTo) {
    const back = document.createElement('div'); back.className = 'pf-back';
    back.innerHTML = `<div class="pf-shell"><div class="pf-head">${backTo ? '<button type="button" class="pf-backto" title="Back to the recordings (Esc)">‹ Recordings</button>' : ''}<b>Replay · ${esc(S.project ? S.project.title : '')}</b><button class="icon-btn" title="Close (Esc)">✕</button></div><div class="pf-root"></div></div>`;
    document.body.appendChild(back);
    const p = pfPlayer($('.pf-root', back), sessions, ENGINE);
    const close = () => { p.stop(); back.remove(); document.removeEventListener('keydown', key, true); };
    const toList = () => { close(); if (backTo) backTo(); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); toList(); } else if (e.key === ' ' && e.target.tagName !== 'SELECT') { e.preventDefault(); $('.pf-play', back).click(); } };
    document.addEventListener('keydown', key, true);
    $('.pf-head .icon-btn', back).onclick = close;
    const bt = $('.pf-backto', back); if (bt) bt.onclick = toList;
  }

  // ---- the report: one file anyone can open in a browser, with the numbers and the replay itself
  async function saveReport(sessions) {
    const st = pfStats(sessions), title = S.project.title;
    const data = JSON.stringify(sessions);
    let fp = '';
    try { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)); fp = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch {}
    const row = r => `<tr><td>${new Date(r.started).toLocaleString()}<br><small>${esc(r.device)}</small></td><td>${dur(r.active)}</td><td>${fmt(r.typedWords)}</td>${st.saidWords ? `<td>${fmt(r.saidWords || 0)}</td>` : ''}<td>${fmt(r.pastedWords)} (${r.pastes})</td><td>${fmt(r.erased)}</td><td>${r.chapters}</td></tr>`;
    const titles = Object.assign({}, ...sessions.map(s => s.titles || {}));
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Proof of writing: ${esc(title)}</title>
<style>${REPORT_CSS}</style></head><body><main>
<p class="brand">unwip · Proof of writing</p>
<h1>${esc(title)}</h1>
<p class="sub">A record of how this book was written, made by Unwip as the writing happened. Report saved ${new Date().toLocaleString()}.</p>
<div class="sum"><div><b>${fmt(st.typedWords)}</b><span>words typed</span></div>${st.saidWords ? `<div><b>${fmt(st.saidWords)}</b><span>words dictated</span></div>` : ''}<div><b>${fmt(st.pastedWords)}</b><span>words pasted or dropped in (${st.pastes.length})</span></div><div><b>${share(st)}%</b><span>${st.saidWords ? 'of new words were typed or dictated' : 'of new words were typed'}</span></div><div><b>${dur(st.active)}</b><span>writing time over ${st.sessions.length} session${st.sessions.length === 1 ? '' : 's'}</span></div></div>
<h2>Watch it being written</h2><div id="player" class="pf-root"></div>
<h2>Sessions</h2><table><thead><tr><th>Started</th><th>Writing time</th><th>Words typed</th>${st.saidWords ? '<th>Words dictated</th>' : ''}<th>Words pasted (pastes)</th><th>Characters deleted</th><th>Chapters</th></tr></thead><tbody>${st.sessions.map(row).join('')}</tbody></table>
<h2>Every paste</h2>${st.pastes.length ? `<table><thead><tr><th>When</th><th>Chapter</th><th>Size</th><th>Starts with</th></tr></thead><tbody>${st.pastes.map(p => `<tr><td>${new Date(p.at).toLocaleString()}</td><td>${esc(titles[p.doc] || '')}</td><td>${fmt(p.words)} words</td><td class="pv">${esc(p.preview)}${p.chars > 160 ? '…' : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Nothing was pasted or dropped in while recording.</p>'}
<h2>About this record</h2>
<p>While Replay was on, Unwip noted every change to the book with the time it happened: what was typed, deleted, pasted or dropped in, and what Unwip’s own tools (like find and replace) changed. Pauses longer than 3 seconds are shortened in the player. ${st.saidWords ? 'Words written while the writer had Dictate switched on are counted as dictated: the device’s own dictation put them in, and the player marks those stretches. ' : ''}${st.resync ? `${st.resync} time${st.resync === 1 ? '' : 's'}, a chapter had changed while Replay wasn’t watching it (written with Replay off, in another window or on another device); the replay jumps to the new text at those points. ` : ''}</p>
<p>What it shows is how the words arrived on the page. It can’t, by itself, prove who was typing or where ideas came from.</p>
${fp ? `<p class="fp">Fingerprint of the recorded data (SHA-256): <code>${fp}</code></p>` : ''}
</main>
<script>${Object.values(ENGINE).map(f => f.toString()).join('\n')}
var SESSIONS = ${data.replace(/</g, '\\u003c')};
pfPlayer(document.getElementById('player'), SESSIONS, { pfPrep: pfPrep, pfApply: pfApply, pfWords: pfWords, pfView: pfView });
<\/script></body></html>`;
    await saveOut(new TextEncoder().encode(html), `Proof of writing - ${title}`, 'html', 'Proof of writing report');
  }

  // ---- timelapse: the replay drawn into a video
  function videoType() {
    // MP4 (H.264) first: Windows' Media Player, QuickTime and phones all play it, and it's written in self-contained
    // pieces, so a recording cut off (the app closed mid-recording) still plays. WebM only where MP4 can't be recorded.
    for (const t of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    return '';
  }
  // a video of the replay: a timelapse squeezed into a set length, or at the replay's own speed (1× is as it was
  // typed, with long pauses cut down to 3 seconds, the same as the player)
  const vlen = ms => { const m = Math.round(ms / 60000); return ms < 60000 ? (n => `${n} second${n === 1 ? '' : 's'}`)(Math.max(1, Math.round(ms / 1000))) : m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  // Faster than it plays (owner, 1 Nov): each frame is drawn as quickly as the computer allows, stamped with its own
  // time, encoded as H.264 (WebCodecs) and put into an MP4 (vendor/mp4-muxer). The video plays at exactly the speed
  // chosen; it's only made faster. Where that isn't there, it's filmed in real time as before.
  const FAST_CODECS = ['avc1.640028', 'avc1.4d0028'];
  async function fastCodec(W, H, bps) {
    if (window.__slowVideo || typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || !window.Mp4Muxer) return null;
    for (const codec of FAST_CODECS) {
      try { if ((await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: bps, framerate: 30 })).supported) return codec; } catch {}
    }
    return null;
  }
  function fastEncoder(codec, W, H, bps) {
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: 30 }, fastStart: 'in-memory' });
    const st = { failed: null, muxer };
    st.enc = new VideoEncoder({ output: (chunk, meta) => { try { muxer.addVideoChunk(chunk, meta); } catch (e) { st.failed = e; } }, error: e => { st.failed = e; } });
    st.enc.configure({ codec, width: W, height: H, bitrate: bps, framerate: 30, avc: { format: 'avc' } });
    return st;
  }
  async function timelapse(sessions, pick, backTo) {
    const type = videoType();
    const canFast = !!(await fastCodec(1920, 1080, 4e6));
    if (!canFast && (!type || !HTMLCanvasElement.prototype.captureStream)) { U.toast('This browser can’t make videos. Try Unwip on a computer.', 'warn', 7000); return; }
    const total0 = pfPrep(sessions).total;
    const body = document.createElement('div'); body.className = 'pf-dialog';
    const speeds = [1, 2, 4, 16];
    body.innerHTML = `<p>Turns the replay into a video you can share, with the words appearing as they were written.</p>
      <div class="pf-q"><b>As it was written</b>${speeds.map(x => `<label><input type="radio" name="tl-len" value="x${x}"${pick === 'speed' && x === 1 ? ' checked' : ''}> ${x === 1 ? 'Real speed (1×)' : x + '× speed'} · ${vlen(total0 / x)}</label>`).join('')}</div>
      <div class="pf-q"><b>Timelapse</b>${[30, 60, 180].map(s => `<label><input type="radio" name="tl-len" value="${s}"${pick !== 'speed' && s === 60 ? ' checked' : ''}> ${s < 60 ? s + ' seconds' : s / 60 + ' minute' + (s > 60 ? 's' : '')}</label>`).join('')}</div>
      <div class="pf-q"><b>Shape</b><label><input type="radio" name="tl-shape" value="wide" checked> Wide (YouTube, computers)</label><label><input type="radio" name="tl-shape" value="tall"> Tall (TikTok, Reels, Shorts)</label></div>
      <p class="pf-small">Pauses longer than 3 seconds are cut down to 3, like in the player. ${canFast ? 'It’s made faster than it plays, usually in a small part of its length, and you can keep writing while it’s made. The finished video still plays at the speed you pick.' : 'The video is made in real time, so a 20-minute video takes 20 minutes to make: keep Unwip open and in front while it’s made (a hidden window draws fewer pictures, so the video gets jumpy).'} You can stop part-way and keep what’s made so far. They’re small files, a few MB a minute.</p>
      <p class="pf-warn hidden" id="tl-long"><b>That’s a long video.</b> It’s kept in memory until it’s saved, so for anything over an hour, make it from one session at a time (the 🎬 button next to each one in the list).</p>`;
    const longWarn = () => { const v = ($('input[name="tl-len"]:checked', body) || {}).value || ''; $('#tl-long', body).classList.toggle('hidden', !(v[0] === 'x' && total0 / +v.slice(1) > 3600000)); };
    $$('input[name="tl-len"]', body).forEach(r => r.onchange = longWarn); longWarn();
    const ok = await U.modal({ title: 'Make a video of the replay', body, wide: true, buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Make the video', value: true, kind: 'primary' }],
      onOpen: backTo ? bk => { const h = bk.querySelector('.modal h2'); if (!h) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'pf-backto'; b.textContent = '‹ Recordings'; b.title = 'Back to the recordings (Esc)';
        b.onclick = () => { const c = bk.querySelector('.m-foot .btn'); if (c) c.click(); }; h.prepend(b); } : undefined });
    if (!ok) { if (backTo) backTo(); return; }
    const lenV = ($('input[name="tl-len"]:checked', body) || {}).value || '60', speed = lenV[0] === 'x' ? +lenV.slice(1) : 0;
    const secs = speed ? Math.max(3, total0 / 1000 / speed) : +lenV || 60, tall = (($('input[name="tl-shape"]:checked', body) || {}).value) === 'tall';
    const W = tall ? 1080 : 1920, H = tall ? 1920 : 1080;
    const data = pfPrep(sessions), ev = data.ev;
    if (!ev.length) return;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const bps = speed ? 2e6 : 4e6, codec = await fastCodec(W, H, bps);
    const fast = codec ? fastEncoder(codec, W, H, bps) : null;
    const stream = fast ? null : cv.captureStream(30);
    const rec = fast ? null : new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bps });
    const parts = []; if (rec) rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    const prog = document.createElement('div'); prog.className = 'pf-prog';
    prog.innerHTML = `<b>Making your ${speed ? 'video' : 'timelapse'}…</b><span class="pf-left"></span><div class="pf-bar"><i></i></div>${speed ? '<button class="btn small" data-keep>Stop and save</button>' : ''}<button class="btn small" data-cancel>Cancel</button>`;
    document.body.appendChild(prog);
    let cancelled = false, cut = false;
    $('[data-cancel]', prog).onclick = () => { cancelled = true; };
    const keep = $('[data-keep]', prog); if (keep) keep.onclick = () => { cut = true; };
    const book = S.project ? S.project.title : '';
    const ink = '#26231e', paper = '#fbf8f1', accent = '#34528a', pasteBg = 'rgba(238,96,56,.22)';
    const F = tall ? 44 : 40, LH = Math.round(F * 1.55), PAD = tall ? 90 : 220, TOP = tall ? 260 : 210, BOT = tall ? 240 : 150;
    const font = `${F}px "EB Garamond", Georgia, serif`;
    // paragraphs → lines, remembering where each line starts in the text. A paragraph is only measured once (most of
    // the book doesn't change from one frame to the next), so long chapters don't slow the video down.
    const wrapped = new Map();
    function wrapPara(p, width) {
      let got = wrapped.get(p); if (got) return got;
      got = []; let i = 0;
      while (i < p.length) {
        let j = p.length;
        if (g.measureText(p.slice(i, j)).width > width) {
          let lo = i + 1, hi = p.length;
          while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g.measureText(p.slice(i, m)).width <= width) lo = m; else hi = m - 1; }
          j = lo; const sp = p.lastIndexOf(' ', j); if (sp > i) j = sp + 1;
        }
        got.push([i, j]); i = j;
      }
      if (wrapped.size > 4000) wrapped.clear();
      wrapped.set(p, got); return got;
    }
    function wrap(text, width) {
      const lines = []; let off = 0;
      for (const p of text.split('\n')) {
        if (!p) { lines.push({ s: '', a: off }); off += 1; continue; }
        for (const [i, j] of wrapPara(p, width)) lines.push({ s: p.slice(i, j), a: off + i });
        off += p.length + 1;
      }
      return lines;
    }
    const docs = {}; let i = 0;
    const total = data.total, frames = secs * 30;
    // The video records in real time, so each picture is drawn for the moment it's due on the clock (if drawing ever
    // falls behind, frames are skipped rather than the whole video stretching out longer and slower than chosen).
    if (rec) rec.start(1000);
    const t0 = performance.now();
    let made = 0;   // frames put in so far (the fast way)
    let leftAt = 0;
    for (let fr = 0; fr <= frames && !cancelled && !cut;) {
      const vnow = total * fr / frames;
      while (i < ev.length && ev[i].vt + ev[i].dur <= vnow) pfApply(docs, ev[i++]);
      const e = i < ev.length && ev[i].vt <= vnow ? ev[i] : ev[Math.max(0, i - 1)];
      let text = docs[e.doc] || '', pos = text.length, len = 0, kind = e.k;
      if (e === ev[i] && (e.k === 't' || e.k === 'v') && e.dur) { const n = Math.ceil(e.ins.length * Math.min(1, (vnow - e.vt) / e.dur)); text = text.slice(0, e.pos) + e.ins.slice(0, n) + text.slice(e.pos + e.del); pos = e.pos + n; }
      else if (e.k !== 'b' && e.k !== 'r') { pos = e.pos + e.ins.length; len = e.ins.length; }
      // page
      g.fillStyle = paper; g.fillRect(0, 0, W, H);
      g.fillStyle = accent; g.font = `600 ${tall ? 34 : 28}px system-ui, sans-serif`; g.fillText(book, PAD, tall ? 120 : 90);
      g.fillStyle = '#7a746a'; g.font = `${tall ? 30 : 24}px system-ui, sans-serif`;
      g.fillText(`${data.titles[e.doc] || ''}  ·  ${new Date(e.at).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`, PAD, tall ? 170 : 130);
      g.font = font;
      const lines = wrap(text, W - PAD * 2);
      let cl = lines.length - 1; for (let k = 0; k < lines.length; k++) { if (lines[k].a <= pos) cl = k; else break; }
      const rows = Math.floor((H - TOP - BOT) / LH), first = Math.max(0, cl - Math.floor(rows * 0.7));
      for (let k = first; k < Math.min(lines.length, first + rows); k++) {
        const L = lines[k], y = TOP + (k - first) * LH;
        if ((kind === 'p' || kind === 'd' || kind === 'x') && len) {   // pasted text gets a highlight
          const a = Math.max(pos - len, L.a), b = Math.min(pos, L.a + L.s.length);
          if (b > a) { const x1 = PAD + g.measureText(L.s.slice(0, a - L.a)).width, x2 = PAD + g.measureText(L.s.slice(0, b - L.a)).width; g.fillStyle = kind === 'x' ? 'rgba(52,82,138,.18)' : pasteBg; g.fillRect(x1, y - F, x2 - x1, LH * 0.85); }
        }
        g.fillStyle = ink; g.fillText(L.s, PAD, y);
        if (k === cl) { const x = PAD + g.measureText(L.s.slice(0, Math.max(0, pos - L.a))).width; if (fr % 30 < 20) { g.fillStyle = accent; g.fillRect(x + 2, y - F + 6, 3, F); } }
      }
      // footer
      g.fillStyle = '#7a746a'; g.font = `${tall ? 30 : 24}px system-ui, sans-serif`;
      g.fillText(`${pfWords(text).toLocaleString()} words`, PAD, H - (tall ? 120 : 70));
      const tag = 'Written in Unwip'; g.fillText(tag, W - PAD - g.measureText(tag).width, H - (tall ? 120 : 70));
      if (e.k === 'v') {   // a stretch written with Dictate on
        g.font = `600 ${tall ? 28 : 22}px system-ui, sans-serif`; const lbl = 'Dictated', bw = g.measureText(lbl).width + 36, bh = tall ? 50 : 40, bx = W - PAD - bw, by = tall ? 88 : 62;
        g.fillStyle = '#c2185b'; g.beginPath(); if (g.roundRect) g.roundRect(bx, by, bw, bh, bh / 2); else g.rect(bx, by, bw, bh); g.fill();
        g.fillStyle = '#fff'; g.fillText(lbl, bx + 18, by + bh * 0.68);
      }
      $('.pf-bar i', prog).style.width = Math.round(100 * fr / frames) + '%';
      if (fast) {
        // the frame goes in with its own time; drawing runs ahead as fast as the encoder keeps up
        const vf = new VideoFrame(cv, { timestamp: Math.round(fr * 1e6 / 30), duration: Math.round(1e6 / 30) });
        try { fast.enc.encode(vf, { keyFrame: fr % 60 === 0 }); made++; } finally { vf.close(); }
        while (fast.enc.encodeQueueSize > 6 && !fast.failed) await new Promise(r2 => setTimeout(r2, 2));
        if (fast.failed) break;
        if (performance.now() - leftAt > 500) {
          leftAt = performance.now(); const done = fr + 1, per = (performance.now() - t0) / done, left = (frames - done) * per;
          $('.pf-left', prog).textContent = `${clock(done / 30 * 1000)} of ${clock(frames / 30 * 1000)} done · ${left > 60000 ? 'about ' + vlen(left) : left > 5000 ? 'about ' + Math.round(left / 1000) + ' seconds' : 'a few seconds'} left`;
          await new Promise(r2 => setTimeout(r2, 0));   // let the window draw the progress
        }
        fr = fr >= frames ? frames + 1 : fr + 1;
        continue;
      }
      if (performance.now() - leftAt > 1000) { leftAt = performance.now(); const left = (frames - fr) / 30 * 1000; $('.pf-left', prog).textContent = left > 60000 ? `about ${vlen(left)} left` : ''; }
      const due = t0 + (fr + 1) * 1000 / 30, now = performance.now();
      if (due > now) await new Promise(r => setTimeout(r, due - now)); else await new Promise(r => setTimeout(r, 0));
      fr = fr >= frames ? frames + 1 : Math.min(frames, Math.max(fr + 1, Math.floor((performance.now() - t0) * 30 / 1000)));
    }
    if (fast) {
      prog.remove();
      if (cancelled) { try { fast.enc.close(); } catch {} U.toast(speed ? 'Video cancelled.' : 'Timelapse cancelled.'); return; }
      if (!fast.failed) { try { await fast.enc.flush(); } catch (e) { fast.failed = e; } }
      try { fast.enc.close(); } catch {}
      if (fast.failed) { console.error('fast video', fast.failed); window.__slowVideo = true; U.toast('The video couldn’t be made the fast way on this device. Try again: it’ll be made in real time.', 'warn', 9000); return; }
      fast.muxer.finalize();
      const day0 = new Date(sessions[0].started).toLocaleDateString('en-CA');
      window.__lastVideo = { frames: made, secs, ms: Math.round(performance.now() - t0), bytes: fast.muxer.target.buffer.byteLength };
      await saveOut(new Uint8Array(fast.muxer.target.buffer), speed ? `Replay ${speed}x - ${book} ${day0}${sessions.length > 1 ? ' (' + sessions.length + ' sessions)' : ''}` : `Timelapse - ${book}`, 'mp4', 'Video');
      return;
    }
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    stream.getTracks().forEach(t => t.stop());
    prog.remove();
    if (cancelled) { U.toast(speed ? 'Video cancelled.' : 'Timelapse cancelled.'); return; }
    const blob = new Blob(parts, { type: type.split(';')[0] });
    const day = new Date(sessions[0].started).toLocaleDateString('en-CA');
    await saveOut(await seekable(new Uint8Array(await blob.arrayBuffer()), type), speed ? `Replay ${speed}x - ${book} ${day}${sessions.length > 1 ? ' (' + sessions.length + ' sessions)' : ''}` : `Timelapse - ${book}`, /mp4/.test(type) ? 'mp4' : 'webm', 'Video');
  }

  // a recorded WebM gets its length and an index, so players can skip through it (left as it was if that fails)
  // A recorded MP4 comes in pieces (mp4fix.js): it gets one full index. Both are left as they were if that fails.
  async function seekable(bytes, type) {
    if (/mp4/.test(type) && window.UnwipMp4) { try { return await window.UnwipMp4.fixBytes(bytes); } catch (e) { console.error('mp4 fix', e); return bytes; } }
    if (!/webm/.test(type) || !window.UnwipWebm) return bytes;
    try { return await window.UnwipWebm.fixBytes(bytes); } catch (e) { console.error('webm fix', e); return bytes; }
  }

  // ================================================================== SCREEN VIDEO
  const V = { rec: null, stream: null, started: 0, bytes: 0, writer: null, parts: null, path: '', timer: 0, type: '', book: '', paused: false, pausedAt: 0, pausedFor: 0 };
  async function startVideo(q, info) {
    if (!canVideo() || V.rec || V.starting) return;
    V.starting = true; try { await startVideo2(q, info); } finally { V.starting = false; }
  }
  async function startVideo2(q, info) {
    const type = videoType(); if (!type) { U.toast('This computer can’t record video here.', 'warn'); return; }
    const ext = /mp4/.test(type) ? 'mp4' : 'webm';
    V.book = S.project ? S.project.title : 'Unwip';
    const name = `${V.book} ${new Date().toLocaleDateString('en-CA')} ${new Date().toTimeString().slice(0, 5).replace(':', '.')}`;
    let stream;
    // iPhone and iPad: ask with nothing extra. The extra hints are for desktop browsers, and the iOS sheet offers
    // "Safari" (just the app), which fails for a web app added to the Home Screen; Share Entire Screen works.
    const ios = isIOS();
    const ask = ios ? { video: true, audio: false } : { video: { frameRate: q.fps, width: { max: q.w }, height: { max: q.h } }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' };
    try { if (api.videoArm) await api.videoArm(); stream = await navigator.mediaDevices.getDisplayMedia(ask); }
    catch (e) {
      console.error('screen video', e && (e.name + ': ' + e.message));
      if (e && e.name === 'NotAllowedError' && !ios) return;   // they pressed Cancel
      const why = e && e.name ? ` <small>(${esc(e.name)})</small>` : '';
      U.toast(ios ? `The screen video didn’t start. On iPhone and iPad, choose <b>Share Entire Screen</b> when asked, not Safari.${why}`
        : api.platform === 'darwin' ? 'Unwip couldn’t record the screen. On a Mac, allow it in System Settings › Privacy & Security › Screen Recording, then try again.' : `The screen video didn’t start.${why}`, 'warn', 12000);
      return;
    }
    // where the video goes: straight to a file as it records
    V.writer = null; V.parts = null; V.path = '';
    try {
      if (!api.web) { const r = await api.videoBegin(name, ext, recDir()); V.path = r.path; }
      else if (window.showSaveFilePicker) { const h = await window.showSaveFilePicker({ suggestedName: name + '.' + ext, types: [{ description: 'Video', accept: { [type.split(';')[0]]: ['.' + ext] } }] }); V.writer = await h.createWritable(); V.path = h.name; }
      else V.parts = [];
    } catch (e) { stream.getTracks().forEach(t => t.stop()); if (e && e.name !== 'AbortError') U.toast('Couldn’t start the video file: ' + esc(e.message || e), 'warn'); return; }
    V.stream = stream; V.bytes = 0; V.type = type; V.paused = false; V.pausedFor = 0;
    // iPhone and iPad were asked with nothing extra (see above), so the frame rate is asked for now; then the bitrate
    // fits the screen that was given (fitBps)
    const track = stream.getVideoTracks()[0];
    if (ios && track && track.applyConstraints) { try { await track.applyConstraints({ frameRate: { max: q.fps } }); } catch {} }
    const got = (track && track.getSettings && track.getSettings()) || {};
    const bps = fitBps(q, got.width || 1920, got.height || 1080, got.frameRate || (ios ? 30 : q.fps));
    // Key sounds (owner, 19 Dec): Unwip's own typing sounds go into the video as a sound track, straight from where
    // they're made. If this device can't record sound into that kind of file, the video is made without it.
    let recType = type, soundIn = false;
    // (only when key sounds are switched on: a silent sound track would just make the file bigger)
    if (VOPTS().sound && window.UnwipLook && window.UnwipLook.soundTrack && window.UnwipLook.soundOn()) {
      const at = window.UnwipLook.soundTrack();
      const withSound = at && (/mp4/.test(type) ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus'] : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus']).find(t => MediaRecorder.isTypeSupported(t));
      if (at && withSound) { try { stream.addTrack(at); recType = withSound; soundIn = true; } catch (e) { console.error('video sound', e); } }
    }
    V.sound = soundIn;
    let rec;
    try { rec = new MediaRecorder(stream, { mimeType: recType, videoBitsPerSecond: bps, ...(soundIn ? { audioBitsPerSecond: 128000 } : {}) }); }
    catch (e) { if (!soundIn) throw e; console.error('video sound', e); stream.getAudioTracks().forEach(t => stream.removeTrack(t)); V.sound = false; rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bps }); }
    V.queue = Promise.resolve(); V.bps = bps; V.name = name; V.ext = ext; V.kept = []; V.soundBad = 0; V.dropping = false;
    wire(rec);
    // the countdown, if one is set: nothing is recorded until it's gone from the window
    const o = VOPTS();
    if (o.cd) {
      const ok = await countdown(o.cd, 'Screen video starts in');
      if (!ok || track.readyState === 'ended') { stream.getTracks().forEach(t => t.stop()); V.stream = null; try { if (V.writer) { await V.writer.abort(); V.writer = null; } else if (!V.parts && api.videoEnd) await api.videoEnd(); } catch {} V.parts = null; U.toast('The screen video wasn’t started.', '', 3000); return; }
    }
    track.addEventListener('ended', () => stopVideo());
    V.started = Date.now();
    rec.start(4000);
    V.rec = rec;
    V.timer = setInterval(() => { renderStatus(); soundWatch(); }, 1000);
    renderStatus(); quietSync();
    // the "it's recording" notice would be the first thing in the video (owner, 18 Dec): with notices kept out, the
    // timer turning red says it instead
    if (!o.quiet) U.toast(`Screen video recording. Click the timer (<b>${clock(0)}</b>) at any time to pause or stop. It keeps going in other books, Build and Play.`, '', 6000);
  }
  // what a recorder does with its data: each piece goes to the file (PC, Mac), the chosen file (browser) or memory
  function wire(rec) {
    rec.ondataavailable = e => {
      if (!e.data || !e.data.size) return;
      const blob = e.data;
      V.queue = V.queue.then(async () => {
        if (V.parts) { V.parts.push(blob); V.bytes += blob.size; return; }
        if (V.writer) { await V.writer.write(blob); V.bytes += blob.size; return; }
        const r = await api.videoChunk(await blob.arrayBuffer());
        if (r && r.ok) { V.bytes = r.bytes; if (r.free != null && r.free < 1.5e9 && V.rec) { U.toast('Your disk is nearly full, so the screen video was stopped and saved.', 'warn', 12000); stopVideo(); } }
      }).catch(err => console.error('video chunk', err));
    };
    rec.onstop = () => { V.queue.then(finishVideo); };
    return rec;
  }
  // The failsafe for key sounds (owner, 19 Dec: "a failsafe … to simply remove sound in a worst case scenario"). A
  // recorder holds the picture back while its sound doesn't arrive, and throws that picture away if it never does. So
  // once a second the sound is checked (look.js soundAlive); after 3 seconds without it, what's recorded so far is
  // finished and saved as it is, and the video carries on at once as a second part with no sound track. The screen
  // capture itself is never stopped. At most those few seconds of picture are lost.
  function soundWatch() {
    if (!V.rec || !V.sound || V.paused || V.dropping || V.rec.state !== 'recording') return;
    if (window.UnwipLook.soundAlive()) { V.soundBad = 0; return; }
    if (++V.soundBad >= 3) dropSound();
  }
  async function dropSound() {
    if (!V.rec || !V.sound || V.dropping) return;
    V.dropping = true; V.sound = false;
    const old = V.rec, stream = V.stream;
    try {
      await new Promise(res => { old.onstop = () => V.queue.then(res, res); try { old.stop(); } catch { res(); } setTimeout(res, 5000); });
      const vt = stream.getVideoTracks()[0];
      if (!vt || vt.readyState === 'ended' || V.rec !== old) { V.dropping = false; if (V.rec === old) finishVideo(); return; }   // stopped meanwhile
      // part one is closed as a whole video; part two gets a place of its own
      if (V.parts) { if (V.parts.length) V.kept.push(new Blob(V.parts, { type: V.type.split(';')[0] })); V.parts = []; }
      else if (V.writer) { try { await V.writer.close(); } catch (e) { console.error('video part', e); } V.writer = null; V.parts = []; }
      else { try { await api.videoEnd(); } catch (e) { console.error('video part', e); } const r = await api.videoBegin(V.name + ' part 2', V.ext, recDir()); V.path = r.path; }
      stream.getAudioTracks().forEach(t => { try { stream.removeTrack(t); t.stop(); } catch {} });
      const rec = wire(new MediaRecorder(stream, { mimeType: V.type, videoBitsPerSecond: V.bps }));
      rec.start(4000); if (V.paused) { try { rec.pause(); } catch {} }
      V.rec = rec; V.bytes = 0;
      U.toast('The key sounds stopped reaching the screen video, so it carries on without sound. What was recorded up to here is saved as its own video, and the rest follows as part 2.', 'warn', 14000);
    } catch (e) {
      console.error('video sound failsafe', e);
      U.toast('The key sounds stopped reaching the screen video, and it couldn’t carry on without them. What was recorded is saved.', 'warn', 14000);
      try { if (V.stream) V.stream.getTracks().forEach(t => t.stop()); } catch {}
      if (V.rec && V.rec.state !== 'inactive') { try { V.rec.stop(); } catch {} } else finishVideo();
    }
    V.dropping = false;
  }
  // web: a screen video lives in memory until it's stopped, so closing the tab first would lose it: the browser asks
  window.addEventListener('beforeunload', e => { if (V.rec && V.parts) { e.preventDefault(); e.returnValue = ''; } });
  function stopVideo() { if (V.rec && V.rec.state !== 'inactive') { try { V.rec.stop(); } catch {} } if (V.stream) V.stream.getTracks().forEach(t => t.stop()); }
  async function finishVideo() {
    clearInterval(V.timer);
    const was = { bytes: V.bytes, path: V.path, secs: Math.round(recorded() / 1000) };
    V.rec = null; V.stream = null; V.paused = false; quietSync(); if (counting) counting.cancel();
    try {
      if (V.parts && isIOS() && !window.UnwipNative && navigator.canShare) {
        // iPhone and iPad in the browser (owner, 18 Dec): a download could open the video over Unwip, and coming back
        // reloaded the page, out of the book. The share sheet (Save Video, Save to Files) keeps you where you are. It
        // has to start from a tap, so it's a button here.
        const kind = V.type.split(';')[0], ext = /mp4/.test(V.type) ? 'mp4' : 'webm';
        const blob = new Blob(V.parts, { type: kind }); V.parts = null;
        const kept = V.kept || []; V.kept = [];
        const file = new File([blob], `${V.book} screen video${kept.length ? ' part ' + (kept.length + 1) : ''}.${ext}`, { type: kind });
        const files = [...kept.map((b, i) => new File([b], `${V.book} screen video part ${i + 1}.${ext}`, { type: kind })), file];
        if (navigator.canShare({ files })) {
          const body = document.createElement('div'); body.className = 'pf-dialog';
          body.innerHTML = `<p>Your screen video is ready (${size(blob.size)}, ${clock(was.secs * 1000)}). Save it now: it isn’t kept after you close this.</p>
            <div class="sy-moves"><button class="btn primary" type="button" id="pf-share">Save the video…</button><button class="btn" type="button" id="pf-dl">Download instead</button></div>`;
          body.querySelector('#pf-share').onclick = () => navigator.share({ files }).catch(e => { if (e && e.name !== 'AbortError') U.toast('Couldn’t open the share sheet: ' + esc(e.message || e), 'warn'); });
          body.querySelector('#pf-dl').onclick = async () => { for (const f of files) await api.exportBinary(new Uint8Array(await f.arrayBuffer()), f.name.replace(/\.\w+$/, ''), ext); };
          await U.modal({ title: 'Your screen video', body, buttons: [{ label: 'Done', value: true, kind: 'ghost' }] });
          renderStatus(); return;
        }
        V.parts = [blob]; V.kept = kept;
      }
      if (V.parts) {
        // (parts saved before the key-sound failsafe stepped in come first)
        const kept = V.kept || []; V.kept = [];
        for (let i = 0; i < kept.length; i++) await api.exportBinary(await seekable(new Uint8Array(await kept[i].arrayBuffer()), V.type), `${V.book} screen video part ${i + 1}`, /mp4/.test(V.type) ? 'mp4' : 'webm', 'Video');
        const blob = new Blob(V.parts, { type: V.type.split(';')[0] }); V.parts = null; await api.exportBinary(await seekable(new Uint8Array(await blob.arrayBuffer()), V.type), `${V.book} screen video${kept.length ? ' part ' + (kept.length + 1) : ''}`, /mp4/.test(V.type) ? 'mp4' : 'webm', 'Video'); }
      else if (V.writer) { await V.writer.close(); V.writer = null; U.toast(`Screen video saved: ${esc(was.path)} (${size(was.bytes)}).`, '', 8000); }
      else { if (was.bytes > 50e6) U.toast(`Finishing the video so you can skip through it (${size(was.bytes)})…`, '', 8000); const r = await api.videoEnd(); if (r) U.toastAction(`Screen video saved (${size(r.bytes)}, ${clock(was.secs * 1000)}).`, api.platform === 'darwin' ? 'Show in Finder' : 'Show in folder', () => api.videoReveal(r.path), 15000); }
    } catch (e) { U.toast('The video couldn’t be finished: ' + esc(e.message || e), 'warn', 9000); }
    renderStatus();
  }

  // the button in the bottom bar
  document.addEventListener('click', e => { if (e.target.closest('#st-proof, .rec-btn, #bf-proof')) open(); });
  renderStatus();

  const REPORT_CSS = `
:root{--ink:#25231f;--muted:#6f6a62;--line:#dcd7cd;--paper:#fffefb;--bg:#f4f2ed;--accent:#34528a}
@media (prefers-color-scheme: dark){:root{--ink:#e7e4dd;--muted:#a19d95;--line:#34353b;--paper:#25262a;--bg:#1b1c1f;--accent:#8aa6dc}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:900px;margin:0 auto;padding:40px 18px 60px}
.brand{color:var(--muted);font-weight:600;letter-spacing:.02em;margin:0}
h1{font-family:Georgia,serif;font-weight:500;font-size:38px;margin:6px 0 4px}
h2{font-family:Georgia,serif;font-weight:500;font-size:24px;margin:36px 0 10px}
.sub,.fp{color:var(--muted)} .fp code{font-size:12px;word-break:break-all}
.sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:20px}
.sum div{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:12px}
.sum b{display:block;font-size:24px} .sum span{color:var(--muted);font-size:14px}
table{width:100%;border-collapse:collapse;background:var(--paper);border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:14px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top} th{color:var(--muted);font-weight:600}
td.pv{font-family:Georgia,serif;color:var(--muted)} small{color:var(--muted)}
@media (max-width:640px){.sum{grid-template-columns:1fr 1fr} table{display:block;overflow-x:auto}}
${PLAYER_CSS()}`;
  function PLAYER_CSS() { return `
.pf-root{background:var(--paper);border:1px solid var(--line);border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
.pf-top{display:flex;gap:14px;align-items:baseline;padding:10px 16px;border-bottom:1px solid var(--line);font-size:14px;flex-wrap:wrap}
.pf-top .pf-when,.pf-top .pf-wc{color:var(--muted)} .pf-top .pf-wc{margin-left:auto}
.pf-page{height:min(56vh,520px);overflow:auto;padding:10px 26px;scroll-behavior:auto}
.pf-text{font:19px/1.6 Georgia,"EB Garamond",serif} .pf-text p{margin:0 0 .6em} .pf-more{color:var(--muted)}
.pf-caret{display:inline-block;width:2px;height:1.1em;background:var(--accent);vertical-align:text-bottom;margin:0 -1px;animation:pfb 1s steps(1) infinite}
@keyframes pfb{50%{opacity:0}}
.pf-mark.pf-p,.pf-mark.pf-d{background:rgba(238,96,56,.25);border-radius:3px} .pf-mark.pf-x,.pf-mark.pf-u{background:rgba(52,82,138,.18);border-radius:3px}
.pf-ctrl{display:flex;gap:10px;align-items:center;padding:10px 16px;border-top:1px solid var(--line);flex-wrap:wrap}
.pf-ctrl button,.pf-ctrl select{font:inherit;font-size:14px;padding:6px 12px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
.pf-seek{flex:1;min-width:140px;accent-color:var(--accent)} .pf-time{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.pf-legend{display:flex;gap:16px;flex-wrap:wrap;padding:0 16px 10px;font-size:12px;color:var(--muted)}
.pf-key{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px;border:1px solid var(--line)}
.pf-key.pf-p{background:rgba(238,96,56,.35)} .pf-key.pf-x{background:rgba(52,82,138,.25)} .pf-key.pf-t{background:var(--paper)} .pf-key.pf-v{background:#c2185b;border-color:#c2185b} .pf-note{margin-left:auto}
.pf-said{font-size:12px;font-weight:600;color:#fff;background:#c2185b;border-radius:999px;padding:2px 10px}
.pf-said[hidden]{display:none}
.pf-seekbox{flex:1;min-width:140px;display:flex;flex-direction:column;gap:3px} .pf-seekbox .pf-seek{width:100%;min-width:0}
.pf-strip{position:relative;height:5px;border-radius:3px;background:var(--line);overflow:hidden} .pf-strip:empty{display:none}
.pf-strip i{position:absolute;top:0;bottom:0;background:#c2185b}`; }
  // the app's own copy of the player styles
  { const st = document.createElement('style'); st.textContent = PLAYER_CSS().replace(/var\(--ink\)/g, 'var(--text)'); document.head.appendChild(st); }

  return { VOPTS, setVOpts, countdown, open, saveBox, renderStatus, recordings, play, setReplay, setRemind, pauseVideo, isOn: () => R.on, flush, stopVideo, saveReport, timelapse, startVideo, loadSessions, QUALITY, fitBps, _engine: ENGINE, _R: R, _V: V };
})();
