// PROTOTYPE - NOT FOR PRODUCTION
// node bake.js out.json -- bakes the technique clips from the live generators
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    // BAKE_INDEX: bake from another build of the page (tests); the model still comes from site/
    if (u.hostname === 'site.local') return r.fulfill({ path: u.pathname === '/' ? (process.env.BAKE_INDEX || path.join(ARMOR, 'site', 'index.html')) : path.join(ARMOR, 'site', u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.focus && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  const clips = await p.evaluate(() => {
    const B = window.__bake, out = [];
    const head = (B_) => B_.toWorld(v3(0, 1.43, 0.02)), Z = (B_, x, y, z) => B_.toWorld(v3(x, y, z));
    out.push(B('idle_pflug', () => {}, { hold: true, max: 2.0, loop: true }));
    out.push(B('zornhau', (A, Bk) => A.begin(new Cut('zorn', 1, head(Bk), { zone: 'head' })), { guard: 'tag', d: 1.75 }));
    out.push(B('oberhau', (A, Bk) => A.begin(new Cut('ober', 1, Z(Bk, -0.17, 1.25, 0), { zone: 'shoulder' })), { guard: 'tag', d: 1.7 }));
    out.push(B('unterhau', (A, Bk) => A.begin(new Cut('unter', 1, Z(Bk, -0.1, 0.67, 0.08), { zone: 'thigh' })), { guard: 'alber', d: 1.6 }));
    out.push(B('thrust', (A, Bk) => A.begin(new Thrust('thrust', 1, Z(Bk, 0.05, 1.12, 0.1), { zone: 'torso' })), { guard: 'pflug', d: 1.75 }));
    // block: raised early and held while the blow arrives
    out.push(B('block', (A, Bk, a) => { const c = new Cut('ober', 1, A.headW.clone(), { zone: 'head' }); Bk.begin(c); a.__p = { c, at: a.simT + 0.12 }; }, { guard: 'pflug', d: 1.75, max: 2.2, each: (A, Bk, a) => { if (a.__p && a.simT >= a.__p.at) { A.begin(new Block(a.__p.c.threat, { hold: 0.6 })); a.__p = null; } } }));
    // parry: the same block raised in the last moment
    out.push(B('parry', (A, Bk, a) => { const c = new Cut('ober', 1, A.headW.clone(), { zone: 'head' }); Bk.begin(c); a.__p = { c, at: a.simT + 0.24 }; }, { guard: 'pflug', d: 1.75, each: (A, Bk, a) => { if (a.__p && a.simT >= a.__p.at) { const left = a.__p.c.threat.impactAt - a.simT; const b = A.begin(new Block(a.__p.c.threat, { delay: Math.max(0, left - 0.16), hold: 0.3 })); b.reach = 0.16; a.__p = null; } } }));
    // dodge: a quick step back as the blow comes; it falls short
    out.push(B('dodge', (A, Bk) => { const c = new Cut('ober', 1, A.headW.clone(), { zone: 'head' }); Bk.begin(c); A.begin(new Dodge(0.6, null, { wait: Math.max(0, c.threat.impactAt - window.__duel.simT - 0.42) })); }, { guard: 'pflug', d: 1.75, max: 1.8 }));
    // --- battle clips (b_*): played by the instanced crowd, which strips root motion
    // hit: rocked back by a blow, then back on guard
    out.push(B('b_hit', (A) => A.begin(new Stagger(A.fwd().clone().negate(), 0.9)), { guard: 'pflug', d: 1.75, max: 1.4 }));
    // fall: rocked back by the blow, then the knees go and he drops onto the rear knee, sword
    // slack at his side (no bow, no planted point); the crowd topples the body from there
    out.push(B('b_fall', (A) => { A.begin(new Stagger(A.fwd().clone().negate(), 0.7)); A.queue.push(new Collapse(null)); }, { guard: 'pflug', d: 1.75, hold: true, max: 1.9,
      each: (A) => { A.ts = A.action && A.action.name === 'collapse' ? 1.4 : 1; } }));
    // victory: the sword raised overhead, then rested on the shoulder
    out.push(B('b_victory', (A) => A.begin(new Triumph()), { guard: 'pflug', d: 2.2, hold: true, max: 3.2 }));
    // walk: a steady advance on guard toward a far opponent. The loop is cut from the steady
    // part of the gait below.
    // (the goal stays 1.5 m ahead: a far goal (it was 40 m) made the planted feet step toward it while
    // the tile's roam limit held the root, so the pelvis flickered between the two)
    const toward = (A, Bk) => Bk.root.clone().sub(A.root).setY(0).normalize().multiplyScalar(1.5).add(A.root);
    // (body collision, separation and the tile's roam limit are off for this clip, so the walker walks
    // freely toward its far partner; b_walk is the last clip, so nothing after it is affected)
    out.push(B('b_walk', (A, Bk) => { if (window.BODY_COLL) window.BODY_COLL.on = 0; if (window.BODY_SEP) window.BODY_SEP.on = 0; window.__duel.focus.roam = 100; A.goal = toward(A, Bk); A.maxSpeed = 1.05; }, { guard: 'pflug', d: 5.0, hold: true, max: 3.4,
      each: (A, Bk) => { A.goal = toward(A, Bk); } }));
    return out;
  });
  // cut each looping battle clip to one whole gait cycle: the pair of frames, a cycle apart,
  // whose root-relative poses match best
  for (const c of clips) if (c.name === 'b_walk') loopCut(c, 30 * 0.9, 30 * 0.6, 30 * 2.0);
  fs.writeFileSync(process.argv[2], JSON.stringify(clips));
  for (const c of clips) console.log(c.name.padEnd(12), c.frames, 'frames', Object.keys(c.tracks).length, 'bones');
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });

function loopCut(c, warm, minP, maxP) {
  const names = Object.keys(c.tracks).filter((n) => n !== 'root');
  const vec = (f) => { const v = []; for (const n of names) { const T = c.tracks[n]; if (T.r) v.push(...T.r[Math.min(f, T.r.length - 1)]); if (T.t && n.startsWith('ik_')) v.push(...T.t[Math.min(f, T.t.length - 1)].map((x) => x * 4)); } return v; };
  const F = c.frames, V = []; for (let f = 0; f < F; f++) V.push(vec(f));
  const dist = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; s += d * d; } return s; };
  let best = [1e9, 0, 0];
  for (let i = Math.round(warm); i < F; i++) for (let j = i + Math.round(minP); j <= Math.min(F - 1, i + Math.round(maxP)); j++) { const d = dist(V[i], V[j]); if (d < best[0]) best = [d, i, j]; }
  const [d, i, j] = best;
  for (const n in c.tracks) { const T = c.tracks[n]; for (const k of ['r', 't']) if (T[k] && T[k].length > 1) T[k] = T[k].slice(i, j + 1); }
  // root motion from the first frame of the cycle
  const R = c.tracks.root; if (R && R.t) { const o = R.t[0].slice(); R.t = R.t.map((p) => p.map((x, k) => +(x - o[k]).toFixed(5))); }
  // root motion rides on the pelvis and IK helpers (no root track): start the cycle at the origin in
  // x and z, as every other clip does, or the units are drawn metres away from their shadows
  if (!R && c.tracks.pelvis && c.tracks.pelvis.t) {
    const o = c.tracks.pelvis.t[0];
    const ox = o[0], oz = o[2];
    for (const n in c.tracks) if (n === 'pelvis' || n.startsWith('ik_')) { const T = c.tracks[n]; if (T.t) T.t = T.t.map((p) => [+(p[0] - ox).toFixed(5), p[1], +(p[2] - oz).toFixed(5)]); }
  }
  c.frames = j - i + 1; c.extras.loop = true; c.extras.loop_error = +d.toFixed(5);
  console.log(`${c.name}: loop frames ${i}..${j} (${((j - i) / 30).toFixed(2)} s), mismatch ${d.toFixed(5)}`);
}
