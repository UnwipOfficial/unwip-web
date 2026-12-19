// Unwip - makes a recorded MP4 seekable. The screen recorder writes MP4 in pieces (a "fragmented" MP4: one empty index,
// then a small index and its frames every second or so). Players can play that but many, Windows' Media Player
// included, can't skip through it (owner, 18 Dec). This rewrites it as an ordinary MP4: one full index (every frame's
// time, size and place, and which frames a player can jump to) and then the frames, unchanged. Nothing is re-encoded.
// A file that isn't in pieces is left as it is. A last piece cut short (a crash, power) is left out.
// Works on bytes in memory (browser, timelapse) and on a file of any size (PC/Mac), like webmfix.js.
(function (root) {
  const u32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
  const s32 = (b, o) => u32(b, o) | 0;
  const str = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'mvex', 'moof', 'traf', 'edts', 'dinf']);

  // the boxes directly inside [start, end) of a byte array: { type, at, size, head }
  function kids(b, start, end) {
    const out = [];
    for (let o = start; o + 8 <= end;) {
      let size = u32(b, o), head = 8; const type = str(b, o + 4);
      if (size === 1) { size = u64(b, o + 8); head = 16; } else if (size === 0) size = end - o;
      if (size < head || o + size > end) break;
      out.push({ type, at: o, size, head }); o += size;
    }
    return out;
  }
  const find = (b, start, end, path) => {
    let box = null, s = start, e = end;
    for (const t of path) { box = kids(b, s, e).find(k => k.type === t); if (!box) return null; s = box.at + box.head; e = box.at + box.size; }
    return box;
  };

  // reads the top-level boxes from a reader (pos, len) => bytes; the small ones (ftyp, moov, moof) are read whole
  async function scan(read, total) {
    const tops = [];
    for (let o = 0; o + 8 <= total;) {
      const h = await read(o, 16); if (h.length < 8) break;
      let size = u32(h, 0), head = 8; const type = str(h, 4);
      if (size === 1) { if (h.length < 16) break; size = u64(h, 8); head = 16; } else if (size === 0) size = total - o;
      if (size < head) break;
      const whole = o + size <= total;
      tops.push({ type, at: o, size, head, whole, bytes: whole && type !== 'mdat' && type !== 'free' && type !== 'skip' ? await read(o, size) : null });
      if (!whole) break;
      o += size;
    }
    return tops;
  }

  // the plan: the new header (ftyp + moov + mdat header) and the byte ranges of every frame, in order.
  // A file can hold more than one track (the picture, and since 19 Dec the key sounds): each gets its own full index,
  // and the frames of all of them are copied in the order they were recorded, so picture and sound stay side by side.
  function plan(tops) {
    const ftyp = tops.find(t => t.type === 'ftyp'), moovT = tops.find(t => t.type === 'moov');
    if (!moovT || !moovT.bytes || !tops.some(t => t.type === 'moof')) return null;   // not in pieces: leave it
    const mv = moovT.bytes, mEnd = mv.length;
    const traks = kids(mv, 8, mEnd).filter(k => k.type === 'trak');
    if (!traks.length) throw new Error('mp4fix: no track');
    const mvhd = find(mv, 8, mEnd, ['mvhd']), mvV = mv[mvhd.at + mvhd.head];
    const movieScale = u32(mv, mvhd.at + mvhd.head + (mvV === 1 ? 20 : 12));
    const trexes = (() => { const x = find(mv, 8, mEnd, ['mvex']); if (!x) return []; return kids(mv, x.at + x.head, x.at + x.size).filter(k => k.type === 'trex').map(k => ({ id: u32(mv, k.at + 12), dur: u32(mv, k.at + 20), size: u32(mv, k.at + 24), flags: u32(mv, k.at + 28) })); })();
    const T = traks.map(trak => {
      const tS = trak.at + trak.head, tE = trak.at + trak.size;
      const tkhd = find(mv, tS, tE, ['tkhd']), trackId = u32(mv, tkhd.at + tkhd.head + (mv[tkhd.at + tkhd.head] === 1 ? 20 : 12));
      const mdhd = find(mv, tS, tE, ['mdia', 'mdhd']), mdV = mv[mdhd.at + mdhd.head];
      return { tS, tE, tkhd, trackId, mdhd, mdV, timescale: u32(mv, mdhd.at + mdhd.head + (mdV === 1 ? 20 : 12)), stsd: find(mv, tS, tE, ['mdia', 'minf', 'stbl', 'stsd']),
        trex: trexes.find(t => t.id === trackId) || null, S: { pos: [], size: [], dur: [], sync: [], cts: [] } };
    });
    const byId = new Map(T.map(t => [t.trackId, t]));

    // every frame of every track: where it is, how big, how long, whether a player can start there, its display offset
    for (let i = 0; i < tops.length; i++) {
      const t = tops[i]; if (t.type !== 'moof' || !t.bytes) continue;
      const mdat = tops[i + 1]; if (!mdat || mdat.type !== 'mdat' || !mdat.whole) break;   // a last piece cut short
      const m = t.bytes;
      for (const traf of kids(m, 8, m.length).filter(k => k.type === 'traf')) {
        const inner = kids(m, traf.at + traf.head, traf.at + traf.size);
        const tf = inner.find(k => k.type === 'tfhd'); if (!tf) continue;
        let p = tf.at + tf.head; const fl = u32(m, p) & 0xffffff; p += 4;
        const tk = byId.get(u32(m, p)); if (!tk) continue; p += 4;
        const S = tk.S, trex = tk.trex;
        let base = t.at; if (fl & 1) { base = u64(m, p); p += 8; }
        if (fl & 2) p += 4;
        let dDur = trex ? trex.dur : 0, dSize = trex ? trex.size : 0, dFlags = trex ? trex.flags : 0;
        if (fl & 8) { dDur = u32(m, p); p += 4; }
        if (fl & 0x10) { dSize = u32(m, p); p += 4; }
        if (fl & 0x20) { dFlags = u32(m, p); p += 4; }
        let next = base;   // a trun with no data offset follows the one before it
        for (const tr of inner.filter(k => k.type === 'trun')) {
          let q = tr.at + tr.head; const v = m[q], rf = u32(m, q) & 0xffffff; q += 4;
          const n = u32(m, q); q += 4;
          let off = next; if (rf & 1) { off = base + s32(m, q); q += 4; }
          let first = null; if (rf & 4) { first = u32(m, q); q += 4; }
          for (let k = 0; k < n; k++) {
            let dur = dDur, size = dSize, flags = k === 0 && first !== null ? first : dFlags, cts = 0;
            if (rf & 0x100) { dur = u32(m, q); q += 4; }
            if (rf & 0x200) { size = u32(m, q); q += 4; }
            if (rf & 0x400) { flags = u32(m, q); q += 4; }
            if (rf & 0x800) { cts = v === 0 ? u32(m, q) : s32(m, q); q += 4; }
            if (off + size > mdat.at + mdat.size) throw new Error('mp4fix: a frame is outside its data');
            S.pos.push(off); S.size.push(size); S.dur.push(dur); S.sync.push(!(flags & 0x10000)); S.cts.push(cts);
            off += size;
          }
          next = off;
        }
      }
    }
    const used = T.filter(t => t.S.pos.length);   // a track with nothing in it (sound that never started) is left out
    if (!used.length) throw new Error('mp4fix: no frames');

    const be32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const be64 = n => [...be32(Math.floor(n / 4294967296)), ...be32(n >>> 0)];
    const box = (type, ...parts) => { let len = 8; for (const p of parts) len += p.length; const out = new Uint8Array(len); out.set(be32(len), 0); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); let o = 8; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
    const full = (type, v, f, ...parts) => box(type, Uint8Array.from([v, (f >> 16) & 255, (f >> 8) & 255, f & 255]), ...parts);
    const arr = a => Uint8Array.from(a);
    const setDur = (src, at, v, val) => { const c = src.slice(); const o = at + (v === 1 ? 24 : 16); if (v === 1) c.set(be64(val), o); else c.set(be32(val), o); return c; };
    let longest = 0, seconds = 0;
    for (const t of used) {
      const S = t.S, count = S.pos.length; t.count = count;
      let mediaDur = 0; for (const d of S.dur) mediaDur += d;
      t.durMovie = Math.round(mediaDur * movieScale / t.timescale); longest = Math.max(longest, t.durMovie); seconds = Math.max(seconds, mediaDur / t.timescale);
      // stts: runs of the same duration
      const stts = []; for (let i = 0; i < count; i++) { const L = stts[stts.length - 1]; if (L && L[1] === S.dur[i]) L[0]++; else stts.push([1, S.dur[i]]); }
      const sttsB = full('stts', 0, 0, arr([...be32(stts.length), ...stts.flatMap(([c, d]) => [...be32(c), ...be32(d)])]));
      const anyCts = S.cts.some(c => c !== 0), ctts = [];
      if (anyCts) for (let i = 0; i < count; i++) { const L = ctts[ctts.length - 1]; if (L && L[1] === S.cts[i]) L[0]++; else ctts.push([1, S.cts[i]]); }
      const cttsB = anyCts ? full('ctts', 1, 0, arr([...be32(ctts.length), ...ctts.flatMap(([c, d]) => [...be32(c), ...be32(d >>> 0)])])) : null;
      const syncs = []; S.sync.forEach((s, i) => { if (s) syncs.push(i + 1); });
      const stssB = syncs.length === count ? null : full('stss', 0, 0, arr([...be32(syncs.length), ...syncs.flatMap(be32)]));
      const stszB = full('stsz', 0, 0, arr([...be32(0), ...be32(count), ...S.size.flatMap(be32)]));
      // one chunk per frame keeps it simple and lets every offset be exact: stsc says 1 frame per chunk
      const stscB = full('stsc', 0, 0, arr([...be32(1), ...be32(1), ...be32(1), ...be32(1)]));
      t.co64Len = 8 + 4 + 4 + count * 8;   // filled in once the header's length is known
      const stsdB = mv.subarray(t.stsd.at, t.stsd.at + t.stsd.size);
      // the old boxes, with their lengths set: tkhd and mdhd get the real length
      const tkV = mv[t.tkhd.at + t.tkhd.head];
      const tkhdB = (() => { const c = mv.slice(t.tkhd.at, t.tkhd.at + t.tkhd.size); const o = t.tkhd.head + (tkV === 1 ? 4 + 8 + 8 + 4 + 4 : 4 + 4 + 4 + 4 + 4); if (tkV === 1) c.set(be64(t.durMovie), o); else c.set(be32(t.durMovie), o); return c; })();
      const mdhdB = setDur(mv.subarray(t.mdhd.at, t.mdhd.at + t.mdhd.size), t.mdhd.head, t.mdV, mediaDur);
      const hdlr = find(mv, t.tS, t.tE, ['mdia', 'hdlr']), hdlrB = mv.subarray(hdlr.at, hdlr.at + hdlr.size);
      const minfKids = kids(mv, ...(b => [b.at + b.head, b.at + b.size])(find(mv, t.tS, t.tE, ['mdia', 'minf']))).filter(k => k.type !== 'stbl').map(k => mv.subarray(k.at, k.at + k.size));
      const trakOther = kids(mv, t.tS, t.tE).filter(k => !['tkhd', 'mdia', 'edts'].includes(k.type)).map(k => mv.subarray(k.at, k.at + k.size));
      t.build = co64 => {
        const stbl = box('stbl', stsdB, sttsB, ...(cttsB ? [cttsB] : []), ...(stssB ? [stssB] : []), stszB, stscB, co64);
        const minf = box('minf', ...minfKids, stbl), mdia = box('mdia', mdhdB, hdlrB, minf);
        return box('trak', tkhdB, mdia, ...trakOther);
      };
    }
    // mvhd gets the longest track's length; mvex goes (no more pieces)
    const mvhdB = setDur(mv.subarray(mvhd.at, mvhd.at + mvhd.size), mvhd.head, mvV, longest);
    const moovOther = kids(mv, 8, mEnd).filter(k => !['mvhd', 'trak', 'mvex'].includes(k.type)).map(k => mv.subarray(k.at, k.at + k.size));
    const ftypB = ftyp && ftyp.bytes ? ftyp.bytes : box('ftyp', arr([...'isom'].map(c => c.charCodeAt(0)), ...[0, 0, 2, 0], ...[...'isomiso2avc1mp41'].map(c => c.charCodeAt(0))));
    const build = cos => box('moov', mvhdB, ...used.map((t, i) => t.build(cos[i])), ...moovOther);
    const moovLen = build(used.map(t => new Uint8Array(t.co64Len))).length;
    const mdatHead = 16, dataStart = ftypB.length + moovLen + mdatHead;
    // every frame of every track, in the order it sits in the recording: that's the order they're copied in
    const all = []; used.forEach((t, ti) => { for (let i = 0; i < t.count; i++) all.push([t.S.pos[i], t.S.size[i], ti, i]); });
    all.sort((a, b) => a[0] - b[0]);
    const cos = used.map(t => { const co = new Uint8Array(t.co64Len); co.set(be32(t.co64Len), 0); co.set([0x63, 0x6f, 0x36, 0x34], 4); co.set(be32(0), 8); co.set(be32(t.count), 12); return co; });
    let at = dataStart, total = 0; for (const [, size, ti, i] of all) { cos[ti].set(be64(at), 16 + i * 8); at += size; total += size; }
    const moovB = build(cos);
    const mdatH = new Uint8Array(16); mdatH.set(be32(1), 0); mdatH.set([0x6d, 0x64, 0x61, 0x74], 4); mdatH.set(be64(16 + total), 8);
    const head = new Uint8Array(ftypB.length + moovB.length + 16); head.set(ftypB, 0); head.set(moovB, ftypB.length); head.set(mdatH, ftypB.length + moovB.length);
    // the frames, joined into runs of neighbouring bytes so the copy is a few big reads
    const runs = []; for (const [pos, size] of all) { const L = runs[runs.length - 1]; if (L && L.end === pos) L.end += size; else runs.push({ start: pos, end: pos + size }); }
    return { head, runs, frames: used[0].count, tracks: used.length, seconds, total: head.length + total };
  }

  // in memory: bytes in, bytes out (the same bytes if it isn't in pieces)
  async function fixBytes(bytes) {
    const p = plan(await scan(async (pos, len) => bytes.subarray(pos, Math.min(bytes.length, pos + len)), bytes.length));
    if (!p) return bytes;
    const out = new Uint8Array(p.total); out.set(p.head, 0); let o = p.head.length;
    for (const r of p.runs) { out.set(bytes.subarray(r.start, r.end), o); o += r.end - r.start; }
    return out;
  }
  // a file on disk, any size (Node): written beside it, then swapped in; the original stays if anything fails
  async function fixFile(file) {
    const fs = require('fs'), fsp = fs.promises;
    const fh = await fsp.open(file, 'r'), size = (await fh.stat()).size;
    const tmp = file + '.fixing';
    try {
      const read = async (pos, len) => { const b = Buffer.alloc(Math.max(0, Math.min(len, size - pos))); const { bytesRead } = await fh.read(b, 0, b.length, pos); return b.subarray(0, bytesRead); };
      const p = plan(await scan(read, size));
      if (!p) { await fh.close(); return { changed: false }; }
      const out = await fsp.open(tmp, 'w');
      try {
        await out.write(p.head);
        const chunk = Buffer.alloc(4 << 20);
        for (const r of p.runs) for (let pos = r.start; pos < r.end;) { const n = Math.min(chunk.length, r.end - pos); const { bytesRead } = await fh.read(chunk, 0, n, pos); if (!bytesRead) throw new Error('mp4fix: short read'); await out.write(chunk.subarray(0, bytesRead)); pos += bytesRead; }
      } finally { await out.close(); }
      await fh.close();
      if ((await fsp.stat(tmp)).size !== p.total) throw new Error('mp4fix: wrong length');
      await fsp.rename(tmp, file);
      return { changed: true, seconds: p.seconds, frames: p.frames, tracks: p.tracks };
    } catch (e) { try { await fh.close(); } catch {} try { fs.rmSync(tmp, { force: true }); } catch {} throw e; }
  }
  const api = { fixBytes, fixFile, _plan: plan, _scan: scan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.UnwipMp4 = api;
})(typeof window !== 'undefined' ? window : globalThis);
