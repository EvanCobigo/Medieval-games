// PROTOTYPE - NOT FOR PRODUCTION
// node joint_probe.js <secs> [seed] [pairs=1,4]  -- joint maximum range on the rendered pose.
// Every 1/90 s step, every fighter of every active pair (not while down): Rig.jointExcess() against
// 01 JOINT_LIMITS (shoulder swing/twist, elbow bend/plane/twist, wrist, spine, neck, hip, knee).
// Reports per limit the % of fighter-frames past it by > 0.5 deg and the worst excess (deg), and the
// upper arm's largest direction change in one step (deg; JOINT_LIMITS.rate caps it at rate/1.5 per
// 1/90 s step). OFF=1 measures with the limits off (window.JOINT_LIMITS.on = 0: no clamp, no rate cap,
// no 03b hard cap) -- the "before".
const { chromium } = require('playwright'); const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7', countsArg = '1,4'] = process.argv;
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
  if (process.env.OFF) await p.evaluate('window.JOINT_LIMITS.on = 0');
  if (process.env.PRE) await p.evaluate(process.env.PRE);   // e.g. PRE='JOINT_LIMITS.armPost = 1' (the old post-solve arm clamps)
  for (const n of countsArg.split(',').map(Number)) {
    const r = await p.evaluate(([n, secs, seed]) => {
      __seed(seed); const a = window.__duel; a.S.paused = true; a.setPairs(n); a.restart();
      const P = a.active, N = Math.round(secs * 90), D = 180 / Math.PI, st = {}, ex = {};
      let fr = 0; const arm = { worst: 0, over: 0, n: 0, at: '' }, prev = new Map();
      for (let i = 0; i < N; i++) {
        for (const q of P) q.step(1 / 90);
        for (const q of P) for (const f of q.fighters) {
          if (f.down || q.state !== 'fight') { prev.delete(f); continue; }
          fr++; f.rig.jointExcess(ex);
          for (const k in ex) { const s = st[k] || (st[k] = { n: 0, w: 0 }); const e = ex[k] * D; if (e > 0.5) s.n++; if (e > s.w) s.w = e; }
          const pv = prev.get(f) || {}; const pel = f.rig.mP.pelvis.clone();
          for (const s of ['l', 'r']) {
            const Y = new THREE.Vector3(0, 1, 0).applyQuaternion(f.rig.mQ['upperarm_' + s]);
            if (pv[s] && pv.pel.distanceTo(pel) < 0.25) { const g = Math.acos(Math.max(-1, Math.min(1, Y.dot(pv[s])))) * D; arm.n++; if (g > 20.5) arm.over++; if (g > arm.worst) { arm.worst = g; arm.at = `${q.simT.toFixed(2)}s ${f.name} ${s} ${f.action ? f.action.name + ':' + (f.action.kind || '') + '/' + f.action.phase : 'idle'}`; } }
            pv[s] = Y;
          }
          pv.pel = pel; prev.set(f, pv);
        }
      }
      return { fr, st, arm };
    }, [n, +secs, +seed]);
    console.log(`pairs ${n}: ${r.fr} fighter-frames ${process.env.OFF ? '(limits OFF)' : '(limits ON)'}`);
    for (const [k, s] of Object.entries(r.st)) console.log('  ', k.padEnd(18), 'past', (100 * s.n / r.fr).toFixed(2).padStart(6), '%   worst', s.w.toFixed(1).padStart(6), 'deg');
    console.log(`   upper-arm turn per 1/90 s step: worst ${r.arm.worst.toFixed(1)} deg (${r.arm.at})  steps > 20 deg (30 deg per 60 Hz frame) ${(100 * r.arm.over / Math.max(1, r.arm.n)).toFixed(3)}%`);
  }
  console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
})();
