// PROTOTYPE - NOT FOR PRODUCTION
// node body_body.js <secs> [seed] [pairs=1]  -- body-vs-body interpenetration between the two knights of
// each pair, on the full capsule sets of Pair.bodyCaps (pelvis, chest, helm, upper arms, forearms,
// thighs, shins; radii BODY_COLL.r), every 1/90 s step while fighting. Reports per capsule pair
// (classes: trunk = pelvis/chest/head, arm = ua/fa, leg = thigh/shin) the % of frames overlapping
// > 1 cm and the worst depth, plus root crossings (B passing to A's other side: a flip through) and
// the closest the roots came. OFF=1 turns the hard pass off (BODY_COLL.on = 0) -- the "before".
const { chromium } = require('playwright'); const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7', countsArg = '1'] = process.argv;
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
  await p.waitForFunction('window.__duel && window.__duel.focus && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  if (process.env.OFF) await p.evaluate('window.BODY_COLL.on = 0');
  for (const n of countsArg.split(',').map(Number)) {
    const r = await p.evaluate(([n, secs, seed]) => {
      __seed(seed); const a = window.__duel; a.S.paused = true; a.setPairs(n); a.restart();
      const P = a.active, N = Math.round(secs * 90), cls = (k) => /^(pelvis|chest|head)/.test(k) ? 'trunk' : /^(ua|fa)/.test(k) ? 'arm' : 'leg';
      const by = {}, tot = { n: 0, any: 0, worst: 0, cross: 0, rootMin: 9, where: '' }, side = new Map();
      const pa = new THREE.Vector3(), pb = new THREE.Vector3(), ca = {}, cb = {};
      for (let i = 0; i < N; i++) {
        for (const q of P) q.step(1 / 90);
        for (const q of P) {
          const [A, B] = q.fighters;
          if (q.state !== 'fight' || A.down || B.down) { side.delete(q); continue; }
          const d = new THREE.Vector3(B.root.x - A.root.x, 0, B.root.z - A.root.z), L = d.length();
          const s0 = side.get(q); if (s0 && d.dot(s0) < 0) tot.cross++; if (L > 1e-6) side.set(q, d.clone().divideScalar(L));
          tot.n++; tot.rootMin = Math.min(tot.rootMin, L);
          q.bodyCaps(A, ca); q.bodyCaps(B, cb);
          let any = 0;
          for (const x of window.BODY_CAPS) for (const y of window.BODY_CAPS) {
            const dep = ca[x].r + cb[y].r - window.segSegClosest(ca[x].a, ca[x].b, cb[y].a, cb[y].b, pa, pb);
            const k = [cls(x), cls(y)].sort().join('~'), c = by[k] || (by[k] = { n: 0, max: 0, f: -1 });
            if (dep > 0.01) { if (c.f !== tot.n) { c.n++; c.f = tot.n; } any = 1; }
            if (dep > c.max) c.max = dep;
            if (dep > tot.worst) { tot.worst = dep; tot.where = `${x}~${y} ${q.simT.toFixed(2)}s root ${L.toFixed(2)} ${A.action ? A.action.name : 'idle'}|${B.action ? B.action.name : 'idle'}`; }
          }
          tot.any += any;
        }
      }
      return { tot, by, coll: P.map((q) => q.collN || {}) };
    }, [n, +secs, +seed]);
    const T = r.tot;
    console.log(`pairs ${n} ${process.env.OFF ? '(hard pass OFF)' : '(hard pass ON)'}: ${T.n} pair-frames, any capsule overlap > 1 cm ${(100 * T.any / T.n).toFixed(2)}%  worst ${(100 * T.worst).toFixed(1)} cm (${T.where})  root crossings ${T.cross}  min root gap ${T.rootMin.toFixed(3)} m`);
    for (const [k, c] of Object.entries(r.by)) console.log('  ', k.padEnd(12), 'overlap > 1 cm', (100 * c.n / T.n).toFixed(2).padStart(6), '%   worst', (100 * Math.max(0, c.max)).toFixed(1).padStart(5), 'cm');
    console.log('   hard-pass corrections', JSON.stringify(r.coll));
  }
  console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
})();
