// Unwip - the LitRPG ledger. Reads every [system message] in the manuscript, chapter by chapter, and keeps the books:
//   - Stats: every [Strength: 14], [HP: 40/50], [Level: 7] or "Level Up! … Level 8", followed through the chapters, with
//     a little graph each, and warnings when one goes backwards or jumps with no level-up or [+2 Strength] to explain it
//   - Skills, spells, items, titles, quests…: everything [Acquired / Obtained / Received / Earned], with the chapter it
//     first turns up in, and a note if it's mentioned in the story before then (often foreshadowing, sometimes a slip)
// Nothing is changed in the book; it only reads. Status blocks starting [Status: Name] or [Name: Ace] count for that
// character; stats anywhere else count for the main character.
window.UnwipLedger = (function () {
  'use strict';
  const U = window.__unwip; if (!U) return null;
  const { $, $$, esc, fmt, S } = U;

  const USABLE = /^(skill|spell|ability|perk|trait|item)$/;   // things a character can use; titles, classes and achievements aren't counted as unused
  const KINDS = { skill: 'Skills', spell: 'Spells', ability: 'Abilities', perk: 'Perks', trait: 'Traits', item: 'Items', title: 'Titles', class: 'Classes', achievement: 'Achievements', quest: 'Quests' };
  const RESOURCE = /^(hp|mp|sp|health|mana|stamina|energy|xp|exp|experience|gold|coins?|credits?|hunger|thirst|durability)$/i;
  // stats that count even on their own line, outside a status block ([Strength: 14] in the middle of a scene). Any
  // other "[Label: number]" outside a status block is usually a message (a [New Balance: 1,680], a [Cost: 10]), so it
  // only counts as a stat in a block of three or more, or if a status block somewhere uses the same label.
  const KNOWN = /^(level|lvl|lv|hp|mp|sp|health|mana|stamina|energy|xp|exp|experience|strength|str|agility|agi|dexterity|dex|constitution|con|vitality|vit|endurance|end|intelligence|int|wisdom|wis|charisma|cha|luck|luk|perception|per|willpower|wil|spirit|spi|speed|spd|defen[cs]e|def|attack|atk|armou?r|magic|mag|resistance|res|free points|stat points|unspent points|skill points|attribute points)$/i;
  // [Status: Name]: the name must look like a name (Greg, Mina Harker, Ace of Spades), not a mood or a description
  // ("[Status: feeling victorious over older sister]" is a joke status, not a character)
  const NAMEISH = s => { const w = s.trim().split(/\s+/); return w.length <= 4 && /^\p{Lu}/u.test(w[0]) && w.every(x => /^\p{Lu}/u.test(x) || /^(of|the|de|da|di|von|van|du|le|la|al|bin|ibn|and)$/.test(x)); };
  const GONE = /\b(lost|removed|consumed|used up|sold|destroyed|broken|shattered|dropped|discarded|stolen|given away|forgotten|revoked|failed|abandoned)\b/;
  // [Level Up! Choose one: Riposte / Wide Arc / Iron Skin], [Skill Choice: A, B or C], [Skills Offered: …]: what a
  // character could have taken (owner, 19 Dec: a skill tree shows the ones passed over). Nothing is gained from these.
  const OFFER = /^(?:.{0,60}?\b)?(?:choose|choice|choices|options?|offered|on offer|pick)\b[^:]{0,30}:\s*(.+)$/i;
  const GET = /^(?:new\s+)?(skill|spell|ability|perk|trait|item|title|class|achievement|quest)\b([^:]*):\s*(.+)$/i;

  const chapters = () => { const out = [], r = U.findNode('root-manuscript'); if (r) U.walkTree(r.node.children || [], n => { if (n.type === 'doc') out.push(n); }); return out; };
  async function paras(ch) {
    const html = ch.id === S.docId ? U.editor.innerHTML : await U.api.loadDoc(S.slug, ch.id).catch(() => '');
    const div = document.createElement('div'); div.innerHTML = html || '';
    div.querySelectorAll('del.tc-del, sup.fn').forEach(x => x.remove());
    return [...div.querySelectorAll('p, h1, h2, h3, li, blockquote, div')].filter(el => !el.querySelector('p, div, li')).map(el => (el.textContent || '').replace(/ /g, ' '));
  }
  const keyOf = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const nice = s => s.trim().replace(/\s+/g, ' ');
  const num = s => +String(s).replace(/,/g, '');

  async function scan() {
    const chs = chapters(), events = [], stats = new Map(), got = new Map(), prose = [], later = [], offers = [];
    const addLater = (_stats, ...a) => later.push(a);
    let order = 0, main = '';   // the main character: the first one named in a status block
    for (let ci = 0; ci < chs.length; ci++) {
      const ps = await paras(chs[ci]); let who = '', proseText = '', pending = [];
      // the end of a group of [messages]: loose numbers count if the group looks like a status block
      const flush = () => { const many = pending.length >= 3; for (const a of pending) (many || KNOWN.test(keyOf(a[1])) ? add : addLater)(stats, ...a); pending = []; };
      for (const t of ps) {
        const msgs = [...t.matchAll(/\[([^\[\]]{1,300})\]/g)].map(m => m[1].trim());
        if (!msgs.length) { flush(); who = ''; proseText += ' ' + t; continue; }
        const outside = t.replace(/\[[^\[\]]*\]/g, ' '); if (outside.trim().length > 20) proseText += ' ' + outside;
        for (const m of msgs) {
          order++;
          let g;
          if ((g = /^(?:status|character|name)\s*[:\-–—]\s*([^:\d][^:]{0,40})$/i.exec(m)) && !/\d/.test(g[1])) { if (NAMEISH(g[1])) { flush(); who = nice(g[1]); if (!main) main = who; } continue; }
          if (/^status$/i.test(m)) continue;
          if ((g = OFFER.exec(m))) {
            const names = g[1].split(/\s*(?:\/|\||;|,|\bor\b)\s*/i).map(x => nice(x.replace(/[.!?]+$/, ''))).filter(x => x && x.length <= 60 && /\p{L}/u.test(x));
            // [Nell: Choose one: A / B]: a name in front gives the choice to that character
            const pm = /^([^:\[\]]{1,40}):\s*(.+)$/.exec(m), offNamed = pm && NAMEISH(pm[1]) && OFFER.test(pm[2]) ? nice(pm[1]) : '';
            if (names.length >= 2 && names.length <= 8) {
              offers.push({ ci, order, who: offNamed || who || main, names, text: m });
              if ((g = /level\s*up\b.*?\blevel\s+(\d+)/i.exec(m))) { events.push({ ci, order, kind: 'levelup', who }); add(stats, who || main, 'Level', num(g[1]), null, ci, order, m); }
              else if (/level\s*up/i.test(m)) events.push({ ci, order, kind: 'levelup', who });
              continue;
            }
          }
          // [Paige: New Skill Acquired: Beans]: a name in front gives it to that character (the lead gets the rest)
          let named = '';
          if (!GET.test(m) && (g = /^([^:\[\]]{1,40}):\s*(.+)$/.exec(m)) && NAMEISH(g[1]) && GET.test(g[2])) named = nice(g[1]);
          if ((g = GET.exec(named ? m.slice(m.indexOf(':') + 1).trim() : m))) {
            const kind = g[1].toLowerCase(), rest = g[2].toLowerCase(), name = nice(g[3].replace(/[.!]+$/, ''));
            if (!name || name.length > 60) continue;
            const owner = named || who || main;
            const k = kind + '|' + keyOf(name) + (named || who ? '|' + keyOf(owner) : '');   // two named characters can each gain the same skill
            // [Item Lost: Rusty Key], [Item Sold: …], [Skill Removed: …], [Quest Failed: …]: no longer held from here on
            // (beta tester, 19 Dec: "when did they get them, do they still have them"). Getting it again later clears it.
            if (GONE.test(rest)) { if (!got.has(k)) got.set(k, { kind, name, ch: ci, text: m, done: null, who: owner, unseen: true }); const e = got.get(k); e.gone = ci; e.goneText = m; continue; }
            if (got.has(k) && got.get(k).gone != null && got.get(k).gone < ci) { got.get(k).gone = null; got.get(k).again = ci; }
            if (!got.has(k)) got.set(k, { kind, name, ch: ci, text: m, done: null, who: owner });   // who: for character sheets
            if (kind === 'quest' && /complet|finish|done/.test(rest + ' ' + m.toLowerCase())) got.get(k).done = ci;
            continue;
          }
          // level ups
          if ((g = /level\s*up\b.*?\blevel\s+(\d+)/i.exec(m)) || (g = /\b(?:reached|now|is now)\s+level\s+(\d+)/i.exec(m))) { events.push({ ci, order, kind: 'levelup', who }); add(stats, who || main, 'Level', num(g[1]), null, ci, order, m); continue; }
          if (/level\s*up/i.test(m)) { events.push({ ci, order, kind: 'levelup', who }); continue; }
          // +2 Strength / Strength +2 / Strength increased by 2
          for (const d of m.matchAll(/([+\-−]\s?\d+)\s+([A-Za-z][A-Za-z '’]{1,24})|([A-Za-z][A-Za-z '’]{1,24}?)\s*([+\-−]\s?\d+)(?![\d/])|([A-Za-z][A-Za-z '’]{1,24}?)\s+(?:increased|raised|went up)\s+by\s+(\d+)/g)) {
            const label = nice(d[2] || d[3] || d[5]); if (!label) continue;
            events.push({ ci, order, kind: 'delta', who: who || main, stat: keyOf(label) });
            // The manuscript is the truth (beta tester, 19 Dec: "I can reward any number of stats via the manuscript and
            // they don't apply to the character sheet"). A [+150 Stamina] now moves the running number: on from the
            // last one written for that character, or from nothing if there isn't one yet. A full line later
            // ([Stamina: 400]) still wins. Straight after a level-up a bar's top goes up too; otherwise only what's in it.
            const dv = num(String(d[1] || d[4] || d[6]).replace(/\s/g, '').replace('−', '-')); if (!dv || !isFinite(dv)) continue;
            const ow = who || main, stt = stats.get((ow || '') + '|' + keyOf(label)), last = stt && stt.values[stt.values.length - 1];
            if (!last && !KNOWN.test(keyOf(label))) continue;   // "+1 to hit" and the like: not a stat we've seen
            const lvl = events.some(e => e.kind === 'levelup' && e.ci === ci && order - e.order <= 14);
            const hasMax = last && last.max != null, nv = (last ? last.v : 0) + dv, nmax = hasMax ? (dv > 0 && lvl ? last.max + dv : last.max) : null;
            add(stats, ow, label, hasMax && !(dv > 0 && lvl) ? Math.max(0, Math.min(nv, nmax)) : nv, nmax, ci, order, m);
            { const vs = stats.get((ow || '') + '|' + keyOf(label)).values, e = vs[vs.length - 1]; if (e.order === order) { e.calc = true; e.by = dv; } }
          }
          // Label: 14  /  HP: 40/50
          for (const s of m.matchAll(/([A-Za-z][A-Za-z '’\-]{0,24}?)\s*:\s*([+\-]?\d[\d,]*(?:\.\d+)?)(?:\s*\/\s*(\d[\d,]*))?(?![\d.])/g)) {
            const label = nice(s[1]); if (!label || /^(chapter|day|year|page|time|floor)$/i.test(label)) continue;
            if (who) add(stats, who, label, num(s[2]), s[3] != null ? num(s[3]) : null, ci, order, m);
            else pending.push([main, label, num(s[2]), s[3] != null ? num(s[3]) : null, ci, order, m]);
          }
        }
      }
      flush();
      prose.push(proseText);
    }
    // loose numbers whose label a real status block also uses ("Gold" in a block, then [Gold: 40] on its own) count too
    const blockLabels = new Set([...stats.values()].map(st => st.key));
    for (const a of later.sort((x, y) => x[5] - y[5])) if (blockLabels.has(keyOf(a[1]))) add(stats, ...a);
    if (later.length) for (const st of stats.values()) st.values.sort((x, y) => x.order - y.order);
    // what to check
    const flags = [];
    // a level-up explains a stat going up; only a [-2 Strength] style message explains one going down
    const explained = (who, stat, fromOrder, toOrder, down) => events.some(e => e.order > fromOrder && e.order <= toOrder && (!down && e.kind === 'levelup' && (!e.who || !who || e.who === who) || e.kind === 'delta' && e.stat === stat));
    for (const st of stats.values()) {
      const v = st.values; if (v.length < 2) continue;
      const res = RESOURCE.test(st.key);
      for (let i = 1; i < v.length; i++) {
        const a = v[i - 1], b = v[i];
        const A = res ? a.max : a.v, B = res ? b.max : b.v;
        if (A == null || B == null || A === B) continue;
        if (st.key === 'level') {
          if (B < A) flags.push({ type: 'down', st, a, b, msg: `${st.label}${st.who ? ` (${st.who})` : ''} went down from ${A} to ${B}` });
          else if (B - A > 1 && !events.some(e => e.kind === 'levelup' && e.order > a.order && e.order < b.order)) flags.push({ type: 'jump', st, a, b, msg: `${st.label}${st.who ? ` (${st.who})` : ''} went from ${A} to ${B} with no level-up message in between` });
          continue;
        }
        if (B < A) { if (!explained(st.who, st.key, a.order, b.order, true)) flags.push({ type: 'down', st, a, b, msg: `${res ? 'Max ' : ''}${st.label}${st.who ? ` (${st.who})` : ''} went down from ${A} to ${B}, with nothing in between to say why` }); }
        else if (!explained(st.who, st.key, a.order, b.order)) flags.push({ type: 'jump', st, a, b, msg: `${res ? 'Max ' : ''}${st.label}${st.who ? ` (${st.who})` : ''} went up from ${A} to ${B} with no level-up or [+${B - A} ${st.label}] in between` });
      }
    }
    // mentioned before it's acquired (whole words, 4 letters or more)
    for (const g of got.values()) {
      if (g.ch === 0 || g.name.length < 4 || g.kind === 'quest') continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${g.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');
      const early = prose.slice(0, g.ch).findIndex(t => re.test(t));
      if (early >= 0) { g.early = early; flags.push({ type: 'early', g, msg: `“${g.name}” is mentioned in ${chs[early].title || 'chapter ' + (early + 1)}, before it’s ${g.kind === 'item' ? 'obtained' : 'acquired'} in ${chs[g.ch].title || 'chapter ' + (g.ch + 1)}`, ci: early }); }
    }
    // How often each skill, spell and item comes up in the story after it's gained (a beta tester, 19 Dec: "I'd give
    // someone a new ability and then they'd just never use it"). Counted in the prose only, not in [messages], by its
    // name and, when it has a page (Items, Classes & skills, any section with sheets), that page's other names too.
    const N = window.FolioNames, entries = (N && N.entries) || [];
    for (const g of got.values()) {
      if (g.kind === 'quest') continue;
      const e = entries.find(x => x.kind !== 'Character' && x.text.toLowerCase() === g.name.toLowerCase());
      g.page = e ? e.sheetId : null;
      const names = [...new Set([g.name, ...(g.page && N.namesFor ? N.namesFor(g.page) : [])])].filter(x => x && x.length > 1);
      const re = N && N.matcher ? N.matcher(names) : null; if (!re) continue;
      const reI = new RegExp(re.source, 'giu');
      g.uses = 0; g.usedIn = [];
      for (let ci = g.ch; ci < prose.length; ci++) { const k = (prose[ci].match(reI) || []).length; if (k) { g.uses += k; g.usedIn.push({ ci, k }); } }
      // gained and never mentioned again, with at least one chapter written after it
      if (USABLE.test(g.kind) && !g.uses && g.ch < chs.length - 1 && g.name.length >= 3)
        flags.push({ type: 'unused', g, msg: `“${g.name}” (${g.kind}) is ${g.kind === 'item' ? 'obtained' : 'gained'} in ${chs[g.ch].title || 'chapter ' + (g.ch + 1)} and never comes up again` });
    }
    return { chs, stats: [...stats.values()].filter(s => s.values.length), got: [...got.values()], flags, offers };
  }
  function add(stats, who, label, v, max, ci, order, text) {
    const k = (who || '') + '|' + keyOf(label);
    if (!stats.has(k)) stats.set(k, { who, label, key: keyOf(label), values: [] });
    const st = stats.get(k), last = st.values[st.values.length - 1];
    if (last && last.ci === ci && last.v === v && last.max === max) return;   // the same value again in the same chapter
    st.values.push({ ci, order, v, max, text });
  }

  // where a skill's or item's page belongs: Items, or the first section with sheets named for classes, skills or magic
  function sectionFor(kind) {
    const b = (S.project && S.project.binder) || [];
    if (kind === 'item') return b.find(r => r.kind === 'items') || null;
    if (!USABLE.test(kind) && kind !== 'class') return null;   // titles and achievements have no page of their own
    return b.find(r => r.custom && /skill|class|spell|abilit|magic|power|perk|trait/i.test(r.title || '')) || null;
  }

  // the book's lead character (charsheet.js: project.leads), who gets the [messages] that name nobody
  function leadName() { const id = S.project && Array.isArray(S.project.leads) ? S.project.leads[0] : null, f = id && U.findNode(id); return f ? f.node.title || '' : ''; }

  // ---- going to a place in the book
  async function goTo(ci, text) {
    const chs = chapters(), ch = chs[ci]; if (!ch) return;
    $$('.modal-back').forEach(m => { const b = m.querySelector('.m-foot .btn'); if (b) b.click(); });
    U.setView && U.setView('write');
    await U.openDoc(ch.id); await new Promise(r => setTimeout(r, 80));
    if (!text) return;
    const tw = document.createTreeWalker(U.editor, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const i = n.nodeValue.indexOf(text); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + text.length); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); const rect = r.getBoundingClientRect(), w = U.editorWrap.getBoundingClientRect(); U.editorWrap.scrollTop += rect.top - w.top - w.height * 0.35; return; } }
  }

  // ---- the panel
  function spark(st, n) {
    const vals = st.values.map(x => (RESOURCE.test(st.key) && x.max != null ? x.max : x.v)); const lo = Math.min(...vals), hi = Math.max(...vals), W = 160, H = 34;
    const X = ci => n > 1 ? 4 + ci / (n - 1) * (W - 8) : W / 2, Y = v => hi === lo ? H / 2 : H - 4 - (v - lo) / (hi - lo) * (H - 8);
    const pts = st.values.map((x, i) => [X(x.ci), Y(vals[i])]);
    return `<svg class="lg-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><polyline fill="none" stroke="currentColor" stroke-width="1.6" points="${pts.map(p => p.join(',')).join(' ')}"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.2" fill="currentColor"/>`).join('')}</svg>`;
  }
  async function open() {
    if (!S.project) { U.toast('Open a book first: the ledger reads its chapters.'); return; }
    await U.flushSave();
    const body = document.createElement('div'); body.className = 'lg';
    body.innerHTML = '<p class="hint">Reading the book…</p>';
    let tab = 'check', R = null;
    const chName = ci => (R.chs[ci] && R.chs[ci].title) || `Chapter ${ci + 1}`;
    const draw = () => {
      const groups = {}; for (const g of R.got) (groups[g.kind] = groups[g.kind] || []).push(g);
      const who = [...new Set(R.stats.map(s => s.who))];
      body.innerHTML = `
        <div class="lg-tabs" role="tablist">${[['check', `To check${R.flags.length ? ` (${R.flags.length})` : ''}`], ['stats', `Stats (${R.stats.length})`], ['got', `Skills & items (${R.got.length})`]].map(([k, l]) => `<button type="button" class="chip ${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="lg-body">${
          tab === 'check' ? (R.flags.length ? `<p class="hint">Not always mistakes (a curse can lower a stat, a skill can be foreshadowed or saved for later), but worth a look. Click one to go there.</p><div class="lg-list">${R.flags.map((f, i) => `<button type="button" class="lg-flag ${f.type}" data-flag="${i}"><span>${f.type === 'early' ? '👁' : f.type === 'unused' ? '∅' : f.type === 'down' ? '↓' : '↑'}</span><span>${esc(f.msg)}<small>${f.type === 'early' || f.type === 'unused' ? '' : esc(chName(f.a.ci)) + ' → ' + esc(chName(f.b.ci))}</small></span></button>`).join('')}</div>`
            : R.stats.length || R.got.length ? '<p class="lg-ok">✓ Nothing to check: every stat change has a level-up or a [+N] to explain it, nothing turns up before it’s acquired, and every skill and item gained comes up again.</p>' : emptyHelp())
          : tab === 'stats' ? (R.stats.length ? who.map(w => `${who.length > 1 || w ? `<h4>${esc(w || leadName() || 'Main character')}</h4>` : ''}<table class="lg-table"><tbody>${R.stats.filter(s => s.who === w).map((st, i) => `<tr><th>${esc(st.label)}</th><td>${spark(st, R.chs.length)}</td><td class="lg-vals">${st.values.map(v => `<button type="button" class="link-btn" data-go="${v.ci}" data-text="${esc('[' + v.text + ']')}" title="${esc(chName(v.ci))}">${v.max != null ? `${fmt(v.v)}/${fmt(v.max)}` : fmt(v.v)}</button>`).join(' → ')}</td></tr>`).join('')}</tbody></table>`).join('') : emptyHelp())
          : (R.got.length ? Object.entries(groups).map(([k, list]) => `<h4>${esc(KINDS[k] || k)}</h4><table class="lg-table"><tbody>${list.map(g => `<tr><th>${esc(g.name)}${g.who && g.kind !== 'quest' ? ` <small class="lg-who">${esc(g.who)}</small>` : ''}${g.kind === 'quest' ? (g.done != null ? ' <span class="lg-done">✓ complete</span>' : ' <span class="lg-open">open</span>') : ''}</th><td><button type="button" class="link-btn" data-go="${g.ch}" data-text="${esc('[' + g.text + ']')}">${esc(chName(g.ch))}</button>${g.done != null && g.done !== g.ch ? ` → done in ${esc(chName(g.done))}` : ''}${g.early != null ? ` <span class="lg-warn" title="Mentioned before this">👁 ${esc(chName(g.early))}</span>` : ''}</td>${g.kind === 'quest' ? '<td></td><td></td>' : `<td class="lg-uses${g.uses ? '' : ' none'}" title="${g.uses ? esc(g.usedIn.map(u => `${chName(u.ci)}: ${u.k}`).join(', ')) : 'Not mentioned in the story since'}">${g.uses == null ? '' : g.uses ? `used ${g.uses}× in ${g.usedIn.length} chapter${g.usedIn.length === 1 ? '' : 's'}` : USABLE.test(g.kind) ? 'not used yet' : ''}</td><td class="lg-pg">${g.page ? `<button type="button" class="link-btn" data-page="${esc(g.page)}">Its page</button>` : sectionFor(g.kind) ? `<button type="button" class="link-btn" data-mk="${R.got.indexOf(g)}" title="Make a page for it in ${esc(sectionFor(g.kind).title)}">+ Page</button>` : ''}</td>`}</tr>`).join('')}</tbody></table>`).join('') : emptyHelp())
        }</div>
        ${R.stats.length || R.got.length ? `<details class="lg-how"><summary>What counts as a ledger entry?</summary>${howText()}</details>` : ''}`;
      $$('[data-tab]', body).forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });
      $$('[data-go]', body).forEach(b => b.onclick = () => goTo(+b.dataset.go, b.dataset.text));
      $$('[data-flag]', body).forEach(b => b.onclick = () => { const f = R.flags[+b.dataset.flag]; if (f.type === 'early') goTo(f.g.early != null ? f.g.early : f.ci, f.g.name); else if (f.type === 'unused') goTo(f.g.ch, '[' + f.g.text + ']'); else goTo(f.b.ci, '[' + f.b.text + ']'); });
      // a skill's or item's own page: open it, or make it (in Items, or the section for classes and skills)
      $$('[data-page]', body).forEach(b => b.onclick = () => { const id = b.dataset.page; $$('.modal-back').forEach(m => { const x = m.querySelector('.m-foot .btn'); if (x) x.click(); }); U.openDoc(id); });
      $$('[data-mk]', body).forEach(b => b.onclick = async () => {
        const g = R.got[+b.dataset.mk], root = sectionFor(g.kind); if (!root || !U.quickSheet) return;
        b.disabled = true; const r = await U.quickSheet(g.name, root); if (!r) { b.disabled = false; return; }
        g.page = r.id; U.toast(`Made a page for <b>${esc(g.name)}</b> in ${esc(root.title)}.`); draw();
      });
    };
    // what the ledger reads (beta, 6 Dec: "a little explainer … what text gets parsed as a ledger entry"), always one click away
    const howText = () => `<ul class="lg-howlist">
        <li><b>Only text in square brackets</b> on its own line or in a sentence: <b>[Strength: 14]</b>. Plain sentences like “his strength rose” aren’t read.</li>
        <li><b>Stats:</b> a name and a number, <b>[Agility: 12]</b>, <b>[HP: 40/50]</b>, or a change, <b>[+2 Agility]</b>. Level-ups: <b>[Level Up! You are now Level 7]</b>.</li>
        <li><b>Skills, spells, items, titles, classes and quests:</b> the word, then a colon and the name: <b>[New Skill Acquired: Shadow Step]</b>, <b>[Item Obtained: Rusty Key]</b>, <b>[Quest Complete: The Lost Cat]</b>.</li>
        <li><b>Several characters:</b> start a block with <b>[Status: Ace]</b> and the stats under it belong to Ace, or put the name in front: <b>[Ace: New Skill Acquired: Shadow Step]</b>. Messages that name nobody belong to the book’s lead character (tick Lead character on their character sheet).</li>
        <li><b>To check</b> lists a stat that changes with no level-up or [+N] to explain it, anything used before it’s acquired, and a skill, spell or item that’s gained and never comes up again. Not always mistakes, just worth a look.</li>
        <li><b>Used</b> counts how often a skill, spell or item is named in the story (not in [messages]) from the chapter it’s gained. If it has a page in Items or Classes &amp; skills, that page’s Aliases count too.</li></ul>`;
    const emptyHelp = () => `<p class="hint">No system messages found yet. The ledger reads anything in square brackets, like <b>[Strength: 14]</b>, <b>[HP: 40/50]</b>, <b>[Level Up! You are now Level 7]</b>, <b>[+2 Agility]</b>, <b>[New Skill Acquired: Shadow Step]</b>, <b>[Item Obtained: Rusty Key]</b> or <b>[Quest Complete: The Lost Cat]</b>. Put stats in a block that starts <b>[Status: Ace]</b> to keep them for one character.</p>`;
    const p = U.modal({ title: 'LitRPG ledger', body, wide: true, buttons: [{ label: 'Close', value: null, kind: 'primary' }] });
    try { R = await scan(); draw(); } catch (e) { console.error(e); body.innerHTML = '<p class="hint">Something went wrong reading the book.</p>'; }
    await p;
  }
  // in the Revise panel and Ctrl+K
  { const b = document.getElementById('rp-ledger'); if (b) b.onclick = () => open(); }
  return { open, scan };
})();
