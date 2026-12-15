// PROTOTYPE - NOT FOR PRODUCTION
// node tip_trace.js <guard> <hardOn> -- per-frame trace while holding a guard: tip speed, hand target vs hand, slot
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
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.bout', null, { timeout: 120000 });
  const rows = await p.evaluate(([g, on]) => {
    Object.assign(window, window.__k); const a = window.__duel; window.__coll.HARD.on = on;
    const [A, B] = a.fighters; a.S.paused = true; a.combat.__off = true; window.__seed(4242);
    for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
    A.place(0, -0.875, 0, 'l'); B.place(0, 0.875, Math.PI, 'l'); A.setGuard(g, 1); A.pose = guardPose(g, 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
    const out = []; let pt = null, pv = null;
    for (let i = 0; i < 180; i++) {
      A.action = null; A.queue = []; B.action = null; B.queue = []; a.step(1 / 60);
      const t = A.swordW.tip.clone(); const P = A.P;
      if (pt) { const v = t.clone().sub(pt).multiplyScalar(60); const dv = pv ? v.distanceTo(pv) : 0;
        out.push([i, v.length().toFixed(2), dv.toFixed(2), P.swordP.x.toFixed(3), P.swordP.y.toFixed(3), P.swordP.z.toFixed(3), (A.rig.armCorr ? (A.rig.armCorr.l || 0) : 0).toFixed ? 0 : 0, A.action ? A.action.name : '-', (A.pelvisY||0).toFixed(3), A.root.z.toFixed(3)].join(' ')); pv = v; }
      pt = t;
    }
    return out;
  }, [process.argv[2] || 'tag', +(process.argv[3] || 0)]);
  console.log(rows.slice(60).join('\n')); await b.close();
})();
