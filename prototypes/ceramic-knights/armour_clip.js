// PROTOTYPE - NOT FOR PRODUCTION
// node armour_clip.js <secs> [seed]  -- armour-piece interpenetration on the real skinned meshes.
// Per sampled frame (every 3rd sim step), both knights: piece-vs-piece hull depth, own blade vs own
// pieces, blade vs the other knight. Hulls are 64-direction k-DOPs of the skinned vertices (see CAVEATS).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7'] = process.argv;
const BRAD = +(process.env.BR || 0.015); // blade radius: 0.03 m thick -> 0.015 m radius (BR=0.03 for the fatter reading)
const OUT = process.env.CLIPOUT || path.join(ARMOR, 'out', 'clip');
(async () => {
  const t0 = Date.now();
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(process.env.SITE || path.join(ARMOR, 'site'), u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, seed, BRAD]) => {
    const a = window.__duel; a.S.paused = true;
    if (window.__seed) window.__seed(+seed);
    const F = () => (a.focus && a.focus.fighters) || a.fighters;
    const N = Math.round(+secs * 90), dt = 1 / 90, EVERY = 3, BR = BRAD;
    // 64 fibonacci directions for the k-DOP
    const D = []; const ND = 64;
    for (let i = 0; i < ND; i++) { const y = 1 - 2 * (i + 0.5) / ND, r = Math.sqrt(1 - y * y), t = i * 2.399963; D.push([r * Math.cos(t), y, r * Math.sin(t)]); }
    const v = new THREE.Vector3();
    // parts: armour pieces + mittens split out of the underlayer by dominant bone (hand_*)
    function parts(f) {
      const P = {};
      for (const k in f.pieces) P[k] = f.pieces[k].meshes.map((m) => ({ m, idx: null }));
      f.group.traverse((m) => {
        if (!m.isSkinnedMesh || !/underlayer|gambeson|mitten|legs/i.test(m.name)) return;
        const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, bones = m.skeleton.bones;
        const L = [], R = [];
        for (let i = 0; i < si.count; i++) {
          let best = 0, bw = -1; for (let c = 0; c < 4; c++) { const w = sw.array[i * 4 + c]; if (w > bw) { bw = w; best = si.array[i * 4 + c]; } }
          const n = bones[best].name.toLowerCase();
          if (/hand|finger|thumb|index|middle|ring|pinky/.test(n)) (/_l$|_l_|left|\.l$|_l\d/.test(n) ? L : R).push(i);
        }
        if (L.length) (P.mitten_l = P.mitten_l || []).push({ m, idx: L });
        if (R.length) (P.mitten_r = P.mitten_r || []).push({ m, idx: R });
      });
      return P;
    }
    function verts(part, rest) { // flat world-space array
      const out = [];
      for (const { m, idx } of part) {
        const pos = m.geometry.attributes.position, n = idx ? idx.length : pos.count;
        for (let j = 0; j < n; j++) { const i = idx ? idx[j] : j;
          v.fromBufferAttribute(pos, i); if (!rest) m.boneTransform(i, v); // r147: boneTransform reads the target as the input position
          v.applyMatrix4(m.matrixWorld); out.push(v.x, v.y, v.z); }
      }
      return out;
    }
    function dop(vs) { const h = new Float64Array(ND); h.fill(-1e9);
      for (let i = 0; i < vs.length; i += 3) for (let d = 0; d < ND; d++) { const q = vs[i] * D[d][0] + vs[i + 1] * D[d][1] + vs[i + 2] * D[d][2]; if (q > h[d]) h[d] = q; }
      return h; }
    const sdist = (h, x, y, z) => { let m = 1e9; for (let d = 0; d < ND; d++) { const s = h[d] - (x * D[d][0] + y * D[d][1] + z * D[d][2]); if (s < m) m = s; } return m; }; // >0 inside, <0 ~ -distance outside
    const inside = (h, x, y, z) => { let m = 1e9; for (let d = 0; d < ND; d++) { const s = h[d] - (x * D[d][0] + y * D[d][1] + z * D[d][2]); if (s < m) { m = s; if (m <= 0) return m; } } return m; };
    function pen(va, ha, vb, hb) { // max depth of A's verts in B's hull and vice versa, + the point
      let best = 0, pt = null;
      for (let i = 0; i < va.length; i += 3) { const s = inside(hb, va[i], va[i + 1], va[i + 2]); if (s > best) { best = s; pt = [va[i], va[i + 1], va[i + 2]]; } }
      for (let i = 0; i < vb.length; i += 3) { const s = inside(ha, vb[i], vb[i + 1], vb[i + 2]); if (s > best) { best = s; pt = [vb[i], vb[i + 1], vb[i + 2]]; } }
      return [best, pt];
    }
    function blade(sw, h) { let best = -1e9, pt = null;
      for (let k = 0; k <= 32; k++) { const t = k / 32, x = sw.base.x + (sw.tip.x - sw.base.x) * t, y = sw.base.y + (sw.tip.y - sw.base.y) * t, z = sw.base.z + (sw.tip.z - sw.base.z) * t;
        const s = sdist(h, x, y, z) + BR; if (s > best) { best = s; pt = [x, y, z]; } }
      return [best, pt]; }
    // pairs
    const ARM = (s) => ['pauldron_', 'rerebrace_', 'vambrace_', 'mitten_'].map((x) => x + s);
    const pairs = [], excluded = [];
    for (const s of ['l', 'r']) for (const ap of ARM(s)) for (const tp of ['breastplate', 'backplate', 'helmet', 'cuisse_l', 'cuisse_r']) {
      if (/pauldron/.test(ap) && /breastplate|backplate/.test(tp)) { excluded.push(ap + '~' + tp + ' (strapped over the plate)'); continue; }
      pairs.push([ap, tp]); }
    for (const x of ARM('l')) for (const y of ARM('r')) pairs.push([x, y]);
    pairs.push(['cuisse_l', 'cuisse_r']);
    for (const s of ['l', 'r']) excluded.push(`pauldron_${s}~rerebrace_${s}, rerebrace_${s}~vambrace_${s}, vambrace_${s}~mitten_${s} (same chain, never measured)`);
    const FS = F(), PARTS = FS.map(parts), REST = [];
    a.scene.updateMatrixWorld(true); FS.forEach((f, k) => { const R = {}, Hs = {}, Vs = {};
      for (const n in PARTS[k]) { Vs[n] = verts(PARTS[k][n], true); Hs[n] = dop(Vs[n]); }
      for (const [x, y] of pairs) if (Vs[x] && Vs[y]) R[x + '~' + y] = pen(Vs[x], Hs[x], Vs[y], Hs[y])[0];
      REST.push(R); });
    const S = {}, cand = [];
    const bump = (k, d) => { const e = S[k] || (S[k] = { n: 0, o1: 0, o3: 0, sum: 0, max: 0 }); e.n++; if (d > 0.01) e.o1++; if (d > 0.03) e.o3++; e.sum += Math.max(0, d); e.max = Math.max(e.max, d); };
    const tot = { n: 0, aa1: 0, so1: 0, oth1: 0 };
    for (let i = 0; i < N; i++) {
      a.step(dt);
      if (i % EVERY) continue;
      const fs = F(); a.scene.updateMatrixWorld(true);
      const W = fs.map((f, k) => { const Vs = {}, Hs = {}; for (const n in PARTS[k]) { Vs[n] = verts(PARTS[k][n], false); Hs[n] = dop(Vs[n]); } return { Vs, Hs }; });
      fs.forEach((f, k) => {
        const { Vs, Hs } = W[k], act = f.action ? f.action.name + '/' + f.action.phase : 'idle';
        const ev = (kind, pair, d, pt) => { if (d > 0.01) cand.push({ kind, pair, depth_cm: +(d * 100).toFixed(2), fighter: k, simT: +a.simT.toFixed(3), step: i, action: f.action ? f.action.name : null, phase: f.action ? f.action.phase : null, point: pt && pt.map((x) => +x.toFixed(3)) }); };
        let aa = 0, so = 0, ot = 0;
        for (const [x, y] of pairs) { if (!Vs[x] || !Vs[y]) continue; const key = x + '~' + y;
          let [d, pt] = pen(Vs[x], Hs[x], Vs[y], Hs[y]); d -= REST[k][key] || 0; d = Math.max(0, d);
          bump('AA ' + key, d); ev('armour', key, d, pt); aa = Math.max(aa, d); }
        for (const n in Hs) { if (/mitten/.test(n)) continue; let [d, pt] = blade(f.swordW, Hs[n]); d = Math.max(0, d); bump('SWORD-OWN ' + n, d); ev('sword-own', 'sword~' + n, d, pt); so = Math.max(so, d); }
        const o = W[1 - k]; for (const n in o.Hs) { let [d] = blade(f.swordW, o.Hs[n]); d = Math.max(0, d); bump('SWORD-OTHER ' + n, d); ot = Math.max(ot, d); }
        tot.n++; if (aa > 0.01) tot.aa1++; if (so > 0.01) tot.so1++; if (ot > 0.01) tot.oth1++;
      });
    }
    // 12 worst, one per (pair,fighter) within 0.5 s
    cand.sort((x, y) => y.depth_cm - x.depth_cm); const worst = [];
    for (const c of cand) { if (worst.length >= 12) break; if (worst.some((w) => w.pair === c.pair && w.fighter === c.fighter && Math.abs(w.simT - c.simT) < 0.5)) continue; worst.push(c); }
    const restNZ = REST.map((R) => Object.fromEntries(Object.entries(R).filter(([, d]) => d > 0.002).map(([k, d]) => [k, +(d * 100).toFixed(1)])));
    return { S, tot, worst, excluded, restNZ, parts: Object.fromEntries(Object.entries(PARTS[0]).map(([k, v]) => [k, v.reduce((s, x) => s + (x.idx ? x.idx.length : x.m.geometry.attributes.position.count), 0)])) };
  }, [secs, seed, BRAD]);
  const L = [];
  L.push(`armour_clip  secs=${secs} seed=${seed}  sample every 3rd step, both knights; depths in cm; rest-pose overlap subtracted per pair; blade radius ${BRAD} m`);
  L.push('parts (vertex count): ' + Object.entries(res.parts).map(([k, n]) => `${k}:${n}`).join(' '));
  L.push('excluded pairs: ' + res.excluded.join('; '));
  L.push('rest-pose overlap subtracted (cm, >0.2): ' + res.restNZ.map((R, k) => `F${k} ` + JSON.stringify(R)).join('  '));
  const row = (k, e) => `${k.padEnd(40)} ${String(e.n).padStart(6)} ${(100 * e.o1 / e.n).toFixed(1).padStart(6)}% ${(100 * e.o3 / e.n).toFixed(1).padStart(6)}% ${(100 * e.sum / e.n).toFixed(2).padStart(7)} ${(100 * e.max).toFixed(1).padStart(6)}`;
  const hdr = `${'pair'.padEnd(40)} ${'frames'.padStart(6)} ${'>1cm'.padStart(7)} ${'>3cm'.padStart(7)} ${'mean'.padStart(7)} ${'max'.padStart(6)}`;
  for (const [title, pre] of [['ARMOUR vs ARMOUR', 'AA '], ['SWORD vs OWN body', 'SWORD-OWN '], ['SWORD vs OTHER knight (hits)', 'SWORD-OTHER ']]) {
    L.push('', '--- ' + title + ' (sorted by >1cm%)', hdr);
    Object.entries(res.S).filter(([k]) => k.startsWith(pre)).sort((x, y) => y[1].o1 - x[1].o1 || y[1].max - x[1].max).forEach(([k, e]) => L.push(row(k.slice(pre.length), e)));
  }
  const T = res.tot; const pc = (x) => (100 * x / T.n).toFixed(1) + '%';
  L.push('', `TOTALS over ${T.n} fighter-frames:`, `  ANY armour-armour >1cm ${pc(T.aa1)}`, `  SWORD-OWN >1cm ${pc(T.so1)}`, `  SWORD-OTHER >1cm ${pc(T.oth1)}`);
  L.push('', '--- 12 worst events (out/clip/worst.json)');
  res.worst.forEach((w) => L.push(`  ${w.depth_cm.toFixed(1).padStart(5)}cm ${w.kind.padEnd(9)} ${w.pair.padEnd(28)} F${w.fighter} t=${w.simT} step=${w.step} ${w.action}/${w.phase} @${JSON.stringify(w.point)}`));
  L.push('', errs.length ? errs.join('\n') : 'no page errors', `runtime ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  fs.writeFileSync(path.join(OUT, 'worst.json'), JSON.stringify(res.worst, null, 1));
  console.log(L.join('\n'));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
