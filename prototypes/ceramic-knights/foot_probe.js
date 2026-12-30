// PROTOTYPE - NOT FOR PRODUCTION
// node foot_probe.js <secs> -- live fight: planted-foot world drift (foot bone, mm/frame) and leg IK miss (ankle vs target, mm), by act/phase
const { chromium } = require('playwright'); const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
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
  if (process.env.PRE) await p.evaluate(process.env.PRE);   // e.g. PRE='HIP_ROM.on = 0' for a before/after pair
  const r = await p.evaluate((secs) => {
    const a = window.__duel; a.S.paused = true;
    const st = {}, prev = {}; let tot = { n: 0, slide: 0, miss: 0, sum: 0, max: 0 };
    for (let i = 0; i < secs * 60; i++) {
      a.step(1 / 60);
      for (const f of a.fighters) for (const s of ['l', 'r']) {
        const ft = f.feet[s], key = f.name + s;
        const w = f.toWorld(f.rig.mP['foot_' + s]);
        const planted = !ft.step && !ft.override && !f.down && Math.abs(f.P.pelvisRoll) < 1 && Math.abs(f.P.pelvisPitch) < 0.8;
        if (planted && prev[key]) {
          const d = Math.hypot(w.x - prev[key].x, w.z - prev[key].z) * 1000;
          const tgt = f.P.foot[s].p, miss = f.rig.mP['foot_' + s].distanceTo(tgt) * 1000;
          const k = f.action ? f.action.name + '/' + f.action.phase : 'idle';
          const c = st[k] || (st[k] = { n: 0, slide: 0, max: 0, missN: 0, missMax: 0 });
          c.n++; tot.n++; if (d > 3) { c.slide++; tot.slide++; } c.max = Math.max(c.max, d); tot.max = Math.max(tot.max, d); tot.sum += d;
          if (miss > 3) { c.missN++; tot.miss++; } if (miss > (tot.wm || 0)) { tot.wm = miss; const R = f.rig, hip = R.mP['thigh_' + s]; tot.w = { k, s, miss, hip: hip.toArray().map((x) => +x.toFixed(3)), tgt: tgt.toArray().map((x) => +x.toFixed(3)), dist: +hip.distanceTo(tgt).toFixed(3), L: +(R.L.th + R.L.sh).toFixed(3), pel: R.mP.pelvis.toArray().map((x) => +x.toFixed(3)), ypr: [f.P.pelvisYaw, f.P.pelvisPitch, f.P.pelvisRoll].map((x) => +x.toFixed(2)), feet: ['l','r'].map((q) => f.P.foot[q].p.toArray().map((x) => +x.toFixed(2))), override: !!ft.override }; } c.missMax = Math.max(c.missMax, miss);
        }
        prev[key] = planted ? w : null;
      }
    }
    return { tot, st };
  }, +(process.argv[2] || 40));
  const T = r.tot; console.log(`planted frames ${T.n}: slide>3mm ${(100 * T.slide / T.n).toFixed(1)}%  mean ${(T.sum / T.n).toFixed(2)} mm  max ${T.max.toFixed(0)} mm  ik-miss>3mm ${(100 * T.miss / T.n).toFixed(1)}%`);
  for (const [k, c] of Object.entries(r.st).sort((x, y) => y[1].slide - x[1].slide).slice(0, 12)) console.log(k.padEnd(22), 'n', String(c.n).padStart(5), 'slide', (100 * c.slide / c.n).toFixed(0).padStart(3) + '%', 'max', c.max.toFixed(0).padStart(3), 'mm  miss', (100 * c.missN / c.n).toFixed(0).padStart(3) + '%', 'max', c.missMax.toFixed(0), 'mm');
  console.log(JSON.stringify(T.w)); console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
})();
