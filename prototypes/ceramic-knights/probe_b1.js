// PROTOTYPE - NOT FOR PRODUCTION
// node probe_b1.js <secs> <seed>  -- B1 arm clipping against the REAL plate surfaces (measured from the GLB)
// torso: hull rows rigid on spine_02 (the plates ride armor_breastplate/backplate under spine_02);
// skirt: gambeson frustum between pelvis ring (y .436) and spine_01 ring (y .601) on the pelvis;
// helm: ellipsoid on head; thighs: cuisse capsules r .08; arms: rerebrace from 37% of the upper arm r .05,
// vambrace r .05, mitten capsule along hand Y .028-.076 r .035. Counts > 1 cm.
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7'] = process.argv;
(async () => {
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
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, seed, setup, process_env_KEEP]) => {
    const a = window.__duel; a.S.paused = true;
    // a fresh bout from a fixed seed, all inside this one synchronous call: repeatable runs
    if (window.__seed) window.__seed(+seed);
    const nb = document.querySelector('#b-new'); if (nb && !process_env_KEEP) { nb.click(); a.S.paused = true; if (window.__seed) window.__seed(+seed); }
    if (setup) eval(setup);
    const N = Math.round(+secs * 90), dt = 1 / 90, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const tq = new THREE.Quaternion(), tv = V();
    const toRest = (r, bn, p) => tv.copy(p).sub(r.mP[bn]).applyQuaternion(tq.copy(r.mQ[bn]).invert()).applyQuaternion(r.rmQ[bn]).add(r.rmP[bn]);
    const cl = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
    function torso(r, p) { // + outside
      const H = r.hull, q = toRest(r, 'spine_02', p), y0 = H[0].y, y1 = H[H.length - 1].y;
      const fy = cl((q.y - y0) / (y1 - y0) * (H.length - 1), 0, H.length - 1), i = Math.min(H.length - 2, Math.floor(fy)), u = fy - i;
      const xw = H[i].xw + (H[i + 1].xw - H[i].xw) * u, cz = H[i].cz + (H[i + 1].cz - H[i].cz) * u, rz = H[i].rz + (H[i + 1].rz - H[i].rz) * u;
      let d = (Math.hypot(q.x / xw, (q.z - cz) / rz) - 1) * Math.min(xw, rz);
      return Math.max(d, y0 - q.y, q.y - y1);
    }
    function skirt(r, p) {
      const q = toRest(r, 'pelvis', p), Y = r.y0, ya = 0.436 + Y, yb = 0.601 + Y;
      const u = cl((q.y - ya) / (yb - ya), 0, 1), xw = 0.177 + (0.144 - 0.177) * u, zf = 0.135 + (0.103 - 0.135) * u, zb = -0.126 + (-0.096 + 0.126) * u;
      const cz = (zf + zb) / 2, rz = (zf - zb) / 2;
      const d = (Math.hypot(q.x / xw, (q.z - cz) / rz) - 1) * Math.min(xw, rz);
      return Math.max(d, ya - 0.03 - q.y, q.y - yb);
    }
    function helm(r, p) {
      const q = toRest(r, 'head', p), c = r.rmP.head;
      const x = q.x / 0.145, y = (q.y - c.y - 0.11) / 0.21, z = (q.z - 0.01) / 0.147;
      return (Math.hypot(x, y, z) - 1) * 0.145;
    }
    const cps = V(), sd = V();
    function segD(a, bb, p) { sd.subVectors(bb, a); const L2 = sd.lengthSq(); const t = L2 > 1e-12 ? cl(cps.subVectors(p, a).dot(sd) / L2, 0, 1) : 0; return p.distanceTo(cps.copy(a).addScaledVector(sd, t)); }
    function body(r, p, rad) {
      let w = -9, k = '';
      const t = rad - torso(r, p); if (t > w) { w = t; k = 'torso'; }
      const s = rad - skirt(r, p); if (s > w) { w = s; k = 'skirt'; }
      const h = rad - helm(r, p); if (h > w) { w = h; k = 'helm'; }
      for (const sd2 of ['l', 'r']) { const th = rad + 0.08 - segD(r.mP['thigh_' + sd2], r.mP['calf_' + sd2], p); if (th > w) { w = th; k = 'thigh'; } }
      return [w, k];
    }
    function armPts(r, s) {
      const S = r.mP['upperarm_' + s], E = r.mP['lowerarm_' + s], W = r.mP['hand_' + s];
      const Y = V(0, 1, 0).applyQuaternion(r.mQ['hand_' + s]);
      const pts = [];
      for (let i = 0; i <= 4; i++) pts.push([S.clone().lerp(E, 0.37 + 0.63 * i / 4), 0.05, i === 4 ? 'elbow' : i < 2 ? 'uarmTop' : 'uarm']);
      for (let i = 1; i <= 5; i++) pts.push([E.clone().lerp(W, i / 5), 0.048, 'farm']);
      for (const y of [0.03, 0.055, 0.08]) pts.push([W.clone().addScaledVector(Y, y), 0.035, 'fist']);
      return pts;
    }
    const pen = {}, jerk = {}, worst = [], prev = a.fighters.map(() => null);
    const key = (f) => f.action ? f.action.name + (f.action.kind ? ':' + f.action.kind : '') + '/' + f.action.phase : 'idle';
    const bump = (o, k, v) => { const e = o[k] || (o[k] = { n: 0, hit: 0, max: 0, sum: 0 }); e.n++; if (v > 0) { e.hit++; e.sum += v; } e.max = Math.max(e.max, v); };
    const corr = { n: 0, sum: 0, max: 0 };
    for (let i = 0; i < N; i++) {
      a.step(dt);
      a.fighters.forEach((f, k) => {
        const r = f.rig, K = key(f);
        let wp = 0, where = '';
        const P = { l: armPts(r, 'l'), r: armPts(r, 'r') };
        let vp = 0, vwhere = '';
        for (const s of ['l', 'r']) for (const [pt, rad, nm] of P[s]) { const [d, kk] = body(r, pt, rad); if (d > wp) { wp = d; where = nm + '>' + kk; } if (nm !== 'uarmTop' && d > vp) { vp = d; vwhere = nm + '>' + kk; } }
        bump(pen, 'TRUE visible (no uarm under pauldron) 1cm', vp > 0.01 ? vp : 0); bump(pen, 'TRUE visible 3cm', vp > 0.03 ? vp : 0); if (vp > 0.01) { bump(pen, 'TRUE WHERE visible ' + vwhere, vp); bump(pen, 'TRUE VK ' + K + ' ' + vwhere, vp); }
        // arm against arm: forearm/elbow/upper arm points of one vs segments of the other; mitten-to-mitten and the 6 cm next to the wrists excluded (both hands on the hilt)
        let aa = 0, aw = '';
        for (const s of ['l', 'r']) {
          const o = s === 'l' ? 'r' : 'l', So = r.mP['upperarm_' + o], Eo = r.mP['lowerarm_' + o], Wo = r.mP['hand_' + o];
          const Lo = Eo.distanceTo(Wo), Wt = Eo.clone().lerp(Wo, Math.max(0, 1 - 0.06 / Lo));
          for (const [pt, rad, nm] of P[s]) {
            if (nm === 'fist') continue;
            if (nm === 'farm' && pt.distanceTo(r.mP['hand_' + s]) < 0.06) continue;
            const d1 = rad + 0.05 - segD(So.clone().lerp(Eo, 0.37), Eo, pt), d2 = rad + 0.048 - segD(Eo, Wt, pt);
            if (d1 > aa) { aa = d1; aw = nm + '>ua'; } if (d2 > aa) { aa = d2; aw = nm + '>fa'; }
          }
        }
        bump(pen, 'TRUE arms>body 1cm', wp > 0.01 ? wp : 0); bump(pen, 'TRUE arms>body 3cm', wp > 0.03 ? wp : 0);
        if (wp > 0.01) { bump(pen, 'TRUE WHERE ' + where, wp); bump(pen, 'TRUE K ' + K, wp); }
        bump(pen, 'TRUE arm-arm 1cm', aa > 0.01 ? aa : 0);
        if (aa > 0.01) { bump(pen, 'TRUE arm-arm K ' + K, aa); bump(pen, 'TRUE AAW ' + aw, aa); }
        if (r.miss) { bump(pen, 'GRIP miss master >2cm', (r.miss[f.P.master === 'l' ? 'l' : 'r'] || 0) > 0.02 ? 1 : 0); bump(pen, 'GRIP miss second >2cm', (r.miss[f.P.master === 'l' ? 'r' : 'l'] || 0) > 0.02 ? 1 : 0); }
        if (r.miss) { const mm = Math.max(r.miss.l || 0, r.miss.r || 0); bump(pen, 'GRIP miss >1cm', mm > 0.01 ? mm : 0); bump(pen, 'GRIP miss >4cm', mm > 0.04 ? mm : 0); }
        if (r.armCorr) { const c = Math.max(r.armCorr.l.length(), r.armCorr.r.length()); corr.n++; corr.sum += c; corr.max = Math.max(corr.max, c); }
        if (wp > 0.03 && worst.length < 30 && i % 23 === 0) worst.push(`${a.simT.toFixed(2)} f${k} ${K} ${where} ${(wp * 100).toFixed(1)}cm`);
        const cur = { hr: f.toWorld(r.mP.hand_r.clone()), hl: f.toWorld(r.mP.hand_l.clone()), er: f.toWorld(r.mP.lowerarm_r.clone()), el: f.toWorld(r.mP.lowerarm_l.clone()), tip: f.swordW.tip.clone() };
        const Pp = prev[k], sdt = a.simT - (Pp ? Pp.t : 0);
        if (Pp && sdt < 1e-6) return;
        if (Pp && Pp.v) for (const n in cur) {
          const v = cur[n].clone().sub(Pp.p[n]).divideScalar(sdt), dv = v.distanceTo(Pp.v[n]);
          if (dv > 30) continue;
          bump(jerk, 'ALL ' + n, dv > sdt * 90 * 0.9 ? dv : 0);
          const hh = (Pp.dvh[n] = Pp.dvh[n] || []); hh.push(dv); if (hh.length > 3) hh.shift();
          if (hh.length === 3) { const mid = hh[1], side = Math.max(hh[0], hh[2]); bump(jerk, 'SPIKE ' + n, mid > 2 && mid > 2.5 * side ? mid : 0); }
        }
        const nv = {}; if (Pp) for (const n in cur) nv[n] = cur[n].clone().sub(Pp.p[n]).divideScalar(sdt);
        prev[k] = { p: cur, v: Pp ? nv : null, t: a.simT, dvh: Pp ? Pp.dvh : {} };
      });
    }
    return { pen, jerk, worst, corr };
  }, [secs, seed, process.env.SETUP || '', process.env.KEEP || '']);
  const fmt = (o) => Object.entries(o).sort((x, y) => x[0] < y[0] ? -1 : 1).map(([k, e]) => `${k.padEnd(40)} frames ${String(e.n).padStart(6)}  bad ${(100 * e.hit / e.n).toFixed(2).padStart(6)}%  max ${e.max.toFixed(3)}  mean ${(e.hit ? e.sum / e.hit : 0).toFixed(3)}`);
  const all = fmt(res.pen);
  console.log('--- summary'); console.log(all.filter((l) => !/ K |WHERE/.test(l)).join('\n'));
  console.log('--- where'); console.log(all.filter((l) => /WHERE/.test(l)).join('\n'));
  if (process.env.VERBOSE) { console.log('--- by action'); console.log(all.filter((l) => / K /.test(l)).join('\n')); }
  console.log('--- jerk'); console.log(fmt(res.jerk).join('\n'));
  console.log('--- armCorr mean', res.corr.n ? (res.corr.sum / res.corr.n).toFixed(3) : '-', 'max', res.corr.max.toFixed(3));
  console.log('--- worst'); console.log(res.worst.join('\n'));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
