// PROTOTYPE - NOT FOR PRODUCTION
// node guard_probe.js -- per guard: arm depth into body with the hard pass OFF (cm, max over arm samples),
// and with it ON: hand/tip jerk (frames with one-frame dv > 0.9 m/s) while holding the guard (A in guard, B idle).
// With the pass ON it also reports the smallest model z (forward) of each hand and the crossguard, and their
// smallest clearance from the body surface (cm; negative = inside).
// GUARDS=tag,pflug picks the guards (default: the three fighting guards).
// GUARDFIX='{"tag":{"c":[..]}}' overrides guard fields at runtime.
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
  const res = await p.evaluate(([fix, list]) => {
    Object.assign(window, window.__k); const a = window.__duel;
    for (const g in fix) Object.assign(GUARDS[g], fix[g]);
    const out = {};
    for (const g of list) {
      const row = {};
      for (const on of [0, 1]) {
        window.__coll.HARD.on = on;
        const [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true; a.combat.__off = true; window.__seed(4242);
        for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.noAutoStep = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
        A.place(0, -0.875, 0, 'l'); B.place(0, 0.875, Math.PI, 'l');
        A.setGuard(g, 1); A.pose = guardPose(g, 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
        if (B.brain) B.brain.off = true;
        let zmin = { hl: 9, hr: 9, cg: 9 }, cmin = { hl: 9, hr: 9, cg: 9 }, dmax = { l: 0, r: 0 }, prev = null, pv = null, jerk = { hl: 0, hr: 0, tip: 0 }, n = 0;
        const rig = A.rig, nn = v3(), P = v3();
        for (let i = 0; i < 240; i++) {
          A.action = null; A.queue = []; B.action = null; B.queue = [];
          a.step(1 / 60);
          if (i < 60) continue;
          for (const s of ['l', 'r']) {
            const S = rig.mP['upperarm_' + s], E = rig.mP['lowerarm_' + s], W = rig.mP['hand_' + s];
            for (const [a0, b0, t, r] of [[0,1,0.6,0.04],[0,1,0.82,0.048],[1,1,0,0.05],[1,2,0.35,0.048],[1,2,0.7,0.045]]) { P.copy(a0 === 0 ? S : E).lerp(b0 === 1 ? E : W, t); const d = r - rig.bodySD(P, nn); if (d > dmax[s]) dmax[s] = d; }
            const d = 0.035 - rig.bodySD(W, nn); if (d > dmax[s]) dmax[s] = d;
          }
          const cg = A.toModel(A.swordW.base);
          for (const [k, q] of [['hl', rig.mP.hand_l], ['hr', rig.mP.hand_r], ['cg', cg]]) { zmin[k] = Math.min(zmin[k], q.z); cmin[k] = Math.min(cmin[k], rig.bodySD(q, nn)); }
          const cur = { hl: rig.mP.hand_l.clone(), hr: rig.mP.hand_r.clone(), tip: A.swordW.tip.clone() };
          if (prev) { const v = {}; for (const k in cur) v[k] = cur[k].clone().sub(prev[k]).multiplyScalar(60);
            if (pv) for (const k in v) if (v[k].distanceTo(pv[k]) > 0.9) jerk[k]++; pv = v; n++; }
          prev = cur;
        }
        if (on) { row.z = Object.fromEntries(Object.entries(zmin).map(([k, v]) => [k, +v.toFixed(3)])); row.clear = Object.fromEntries(Object.entries(cmin).map(([k, v]) => [k, +(v * 100).toFixed(1)])); }
        if (!on) row.depth = { l: +(dmax.l * 100).toFixed(1), r: +(dmax.r * 100).toFixed(1) };
        row['jerk'+on] = Object.fromEntries(Object.entries(jerk).map(([k, v]) => [k, +(100 * v / n).toFixed(1)]));
      }
      out[g] = row;
    }
    window.__coll.HARD.on = 1; return out;
  }, [JSON.parse(process.env.GUARDFIX || '{}'), process.env.GUARDS ? process.env.GUARDS.split(',') : ['tag', 'pflug', 'alber']]);
  for (const g in res) console.log(g.padEnd(8), 'depth(off) l', String(res[g].depth.l).padStart(5), 'r', String(res[g].depth.r).padStart(5), '| jerk off', JSON.stringify(res[g].jerk0), 'on', JSON.stringify(res[g].jerk1), '| min z', JSON.stringify(res[g].z), 'clear cm', JSON.stringify(res[g].clear));
  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'no page errors'); await b.close();
})();
