// PROTOTYPE - NOT FOR PRODUCTION
// node body_gap.js <secs> [seed]  -- live fight at 90 Hz: do the two knights' bodies interpenetrate?
// Torso: a capsule riding spine_02 over the breastplate's height (rest y 0.95..1.20 m, radius TR);
// helmet: a capsule riding head over the helm's widest rows (rest y 1.38..1.52 m, radius HR).
// Sizes from Rig.hull / Rig.body.helm (torso half depth 0.14-0.16, half width 0.18-0.19; helm half 0.14).
// Reports % of frames with any torso/helm overlap (and > 1 cm), the worst depth and where it happens,
// plus the standing knee bend (180 - thigh/calf angle, 0 = straight) over idle frames.
const { chromium } = require('playwright'); const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7'] = process.argv;
const TR = +(process.env.TR || 0.16), HR = +(process.env.HR || 0.13);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 240 } });
  await p.route('**/*', (r) => { const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(process.env.SITE || path.join(ARMOR, 'site'), u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue(); });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.bout', null, { timeout: 120000 });
  const r = await p.evaluate(([secs, seed, TR, HR]) => {
    const a = window.__duel; a.S.paused = true;
    if (window.__seed) window.__seed(+seed);
    const V = THREE.Vector3, Q = THREE.Quaternion;
    // a rest-pose model point carried by bone b into the current pose, then to world
    const carry = (f, b, rest, out) => {
      const R = f.rig, q = new Q().copy(R.mQ[b]).multiply(new Q().copy(R.rmQ[b]).invert());
      out.copy(rest).sub(R.rmP[b]).applyQuaternion(q).add(R.mP[b]);
      return f.toWorld(out, out);
    };
    const caps = (f) => ({
      torso: [carry(f, 'spine_02', new V(0, 0.95, 0.007), new V()), carry(f, 'spine_02', new V(0, 1.20, 0.007), new V()), TR],
      helm: [carry(f, 'head', new V(0, 1.38, 0.01), new V()), carry(f, 'head', new V(0, 1.52, 0.01), new V()), HR],
    });
    const cs = new V(), ct = new V(), d1 = new V(), d2 = new V(), rr = new V();
    // exact segment-segment distance (Ericson 5.1.9)
    const segDist = (p1, q1, p2, q2) => {
      d1.subVectors(q1, p1); d2.subVectors(q2, p2); rr.subVectors(p1, p2);
      const A = d1.dot(d1), E = d2.dot(d2), F = d2.dot(rr); let s, t;
      if (A < 1e-9 && E < 1e-9) { s = t = 0; } else if (A < 1e-9) { s = 0; t = Math.min(1, Math.max(0, F / E)); }
      else { const C = d1.dot(rr); if (E < 1e-9) { t = 0; s = Math.min(1, Math.max(0, -C / A)); }
        else { const B = d1.dot(d2), den = A * E - B * B; s = den > 1e-9 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0;
          t = (B * s + F) / E; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -C / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - C) / A)); } } }
      cs.copy(p1).addScaledVector(d1, s); ct.copy(p2).addScaledVector(d2, t); return cs.distanceTo(ct);
    };
    const key = (f) => f.action ? f.action.name + (f.action.kind ? ':' + f.action.kind : '') + '/' + f.action.phase : 'idle';
    const N = Math.round(+secs * 90), dt = 1 / 90;
    const tot = { n: 0, any: 0, cm1: 0, worst: 0, sum: 0, rootMin: 9 }, by = {}, worstAt = [];
    const knee = { n: 0, sum: 0, min: 999, max: -1, hist: {} };
    const ang = (f, s) => { const R = f.rig, h = R.mP['thigh_' + s], k = R.mP['calf_' + s], fo = R.mP['foot_' + s];
      const u = k.clone().sub(h).normalize(), w = fo.clone().sub(k).normalize(); return Math.acos(Math.max(-1, Math.min(1, u.dot(w)))) * 180 / Math.PI; };
    for (let i = 0; i < N; i++) {
      a.step(dt);
      const [A, B] = a.fighters;
      for (const f of a.fighters) if (!f.action && !f.down && !f.feet.l.step && !f.feet.r.step && !f.feet.l.override && !f.feet.r.override)
        for (const s of ['l', 'r']) { const g = ang(f, s); knee.n++; knee.sum += g; knee.min = Math.min(knee.min, g); knee.max = Math.max(knee.max, g); const bk = Math.floor(g / 5) * 5; knee.hist[bk] = (knee.hist[bk] || 0) + 1; }
      if (A.down || B.down) continue;
      const ca = caps(A), cb = caps(B);
      let dep = -1, where = '';
      for (const ka of ['torso', 'helm']) for (const kb of ['torso', 'helm']) {
        const [p1, q1, r1] = ca[ka], [p2, q2, r2] = cb[kb];
        const dd = r1 + r2 - segDist(p1, q1, p2, q2);
        if (dd > dep) { dep = dd; where = ka + '~' + kb; }
      }
      tot.n++; tot.rootMin = Math.min(tot.rootMin, A.distTo());
      const K = key(A) + ' | ' + key(B);
      const c = by[K] || (by[K] = { n: 0, hit: 0, max: 0 }); c.n++;
      if (dep > 0) { tot.any++; tot.sum += dep; c.hit++; c.max = Math.max(c.max, dep); if (dep > 0.01) tot.cm1++; }
      if (dep > tot.worst) { tot.worst = dep; tot.where = where; tot.K = K; tot.t = +a.simT.toFixed(2); tot.root = +A.distTo().toFixed(3); }
      if (dep > 0.03 && worstAt.length < 12 && i % 23 === 0) worstAt.push(`${a.simT.toFixed(2)}s ${where} ${(dep * 100).toFixed(1)}cm root ${A.distTo().toFixed(2)} ${K}`);
    }
    return { tot, by, worstAt, knee };
  }, [secs, seed, TR, HR]);
  const T = r.tot, K = r.knee;
  console.log(`body frames ${T.n}: torso/helm overlap ${(100 * T.any / T.n).toFixed(2)}%  >1cm ${(100 * T.cm1 / T.n).toFixed(2)}%  mean depth when overlapping ${T.any ? (100 * T.sum / T.any).toFixed(1) : 0} cm  worst ${(100 * T.worst).toFixed(1)} cm (${T.where || '-'} at ${T.t}s, root ${T.root} m, ${T.K || '-'})  min root gap ${T.rootMin.toFixed(3)} m`);
  for (const [k, c] of Object.entries(r.by).filter(([, c]) => c.hit).sort((x, y) => y[1].hit - x[1].hit).slice(0, 8)) console.log('  ', k.padEnd(50), 'n', String(c.n).padStart(5), 'overlap', String(c.hit).padStart(4), 'max', (100 * c.max).toFixed(1), 'cm');
  for (const w of r.worstAt) console.log('   ', w);
  console.log(`knee bend (idle, planted, deg; 0 = straight) n ${K.n}: mean ${(K.sum / Math.max(1, K.n)).toFixed(1)}  min ${K.min.toFixed(1)}  max ${K.max.toFixed(1)}  hist ${JSON.stringify(K.hist)}`);
  console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
})();
