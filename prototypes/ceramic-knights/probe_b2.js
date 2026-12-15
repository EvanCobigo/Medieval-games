// PROTOTYPE - NOT FOR PRODUCTION
// node probe_b2.js <secs> <seed>   (SITE=dir to choose the build)  -- blade-on-blade metrics
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 600, height: 400 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(process.env.SITE || path.join(ARMOR, 'site'), u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, seed]) => {
    const a = window.__duel; a.S.paused = true;
    if (window.__seed) window.__seed(+seed);
    const N = Math.round(+secs * 90), dt = 1 / 90;
    const RB = 0.03, RG = 0.02, TIP = 0.72;
    const caps = (W, t) => {
      const base = W.prevBase.clone().lerp(W.base, t), dir = W.prevDir.clone().lerp(W.dir, t).normalize(), edge = W.prevEdge.clone().lerp(W.edge, t).normalize();
      return [[base.clone().addScaledVector(dir, -0.03), base.clone().addScaledVector(dir, TIP), RB], [base.clone().addScaledVector(edge, -0.12), base.clone().addScaledVector(edge, 0.12), RG]];
    };
    const depthAt = (A, B, t) => { let best = -9; for (const [a0, a1, ra] of caps(A.swordW, t)) for (const [b0, b1, rb] of caps(B.swordW, t)) { if (ra === RG && rb === RG) continue; const r = segSeg(a0, a1, b0, b1); best = Math.max(best, ra + rb - r.d); } return best; };
    let frames = 0, deep = 0, maxD = 0, sumD = 0, tunnel = 0, contactFrames = 0, contactStarts = 0, wasC = false;
    const prev = [null, null]; let jT = 0, jH = 0, jn = 0;
    for (let i = 0; i < N; i++) {
      a.step(dt); frames++;
      const [A, B] = a.fighters;
      const d1 = depthAt(A, B, 1);
      if (d1 > 0.005) { deep++; sumD += d1; }
      maxD = Math.max(maxD, d1);
      // tunnelling: free at both ends of the frame but overlapping deeply in between
      if (d1 < 0.005 && depthAt(A, B, 0) < 0.005) { for (let k = 1; k < 16; k++) if (depthAt(A, B, k / 16) > 0.02) { tunnel++; break; } }
      const c = !!(A.bladeContact || B.bladeContact);
      if (c) contactFrames++; if (c && !wasC) contactStarts++; wasC = c;
      a.fighters.forEach((f, k) => {
        const cur = { tip: f.swordW.tip.clone(), h: f.toWorld(f.rig.mP.hand_r.clone()) }, P = prev[k];
        if (P && P.v) { jn++; const vt = cur.tip.clone().sub(P.p.tip).divideScalar(dt), vh = cur.h.clone().sub(P.p.h).divideScalar(dt); if (vt.distanceTo(P.v.tip) > 0.9 && vt.distanceTo(P.v.tip) < 30) jT++; if (vh.distanceTo(P.v.h) > 0.9 && vh.distanceTo(P.v.h) < 30) jH++; }
        prev[k] = { p: cur, v: P ? { tip: cur.tip.clone().sub(P.p.tip).divideScalar(dt), h: cur.h.clone().sub(P.p.h).divideScalar(dt) } : null };
      });
    }
    return { frames, deepPct: 100 * deep / frames, maxD, meanD: deep ? sumD / deep : 0, tunnel, contactFrames, contactStarts, jTip: 100 * jT / jn, jHand: 100 * jH / jn, stats: a.stats, ev: a.events.filter((e) => e.kind === 'parry' || e.kind === 'bind').length };
  }, [secs, seed]);
  console.log(`frames ${res.frames}  blade-blade >5mm: ${res.deepPct.toFixed(2)}% of frames, max ${(res.maxD * 1000).toFixed(0)} mm, mean ${(res.meanD * 1000).toFixed(0)} mm; tunnelled frames ${res.tunnel}`);
  console.log(`contact frames ${res.contactFrames}, contact starts ${res.contactStarts}; jerk tip ${res.jTip.toFixed(1)}% hand_r ${res.jHand.toFixed(1)}%; clash log lines ${res.ev}`);
  console.log('tech  thrown landed parried blocked bound broke'); for (const [k, v] of Object.entries(res.stats).sort()) console.log(k.padEnd(10), v.thrown, v.landed, v.parried, v.blocked, v.bound, v.broke);
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
