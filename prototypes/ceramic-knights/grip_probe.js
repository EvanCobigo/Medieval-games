// PROTOTYPE - NOT FOR PRODUCTION
// node grip_probe.js <seconds> [seed]  -- the sword in the hands (item 4 of the joint-range pass)
// (a) flips: the solved blade direction (+Y) turning > 60 deg in one 1/90 s step; the whole sword
//     frame (direction and roll about it) turning > 60 deg; the physics sword's spin (rad/s) percentiles
// (b) the second hand on a two-handed grip (slot held, handW 1, not a free hand): its distance from
//     its slot; "crossed" when it sits on the far side of the master hand from where its slot is
//     (the grip's order reversed, e.g. the left hand above the right on a normal grip) by > 2 cm;
//     how often Rig.holdGrip let it go (a let-go: the hold share drops below GRIP_HOLD.on_)
// PRE='js' runs in the page before the bout (e.g. PRE='__phys.wMax=0;__phys.dRot=0;GRIP_HOLD.on=0'
// for the behaviour before item 4).
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '7'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 240 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(process.env.SITE || path.join(ARMOR, 'site'), u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  if (process.env.PRE) await p.evaluate(process.env.PRE);   // e.g. knobs off, for a before/after
  const res = await p.evaluate(([secs, seed]) => {
    __seed(+seed);
    const a = window.__duel; a.S.paused = true; a.setPairs(1); a.restart();
    const D = 180 / Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, u.dot(v)))) * D;
    const st = { frames: 0, bladeFlip: 0, frameFlip: 0, two: 0, off5: 0, off10: 0, crossed: 0 }, dist = [], spin = [];
    const prev = new Map();
    for (let i = 0; i < Math.round(+secs * 90); i++) {
      a.active[0].step(1 / 90);
      if (a.active[0].state !== 'fight') { prev.clear(); continue; }
      for (const f of a.fighters) {
        if (f.down) { prev.delete(f); continue; }
        const R = f.rig, P = f.P; st.frames++;
        if (f.body && f.body.B) spin.push(f.body.B.sw.w.length());
        const bl = V(0, 1, 0).applyQuaternion(R.swordQ), q = R.swordQ.clone(), pv = prev.get(f);
        if (pv && pv.pel.distanceTo(R.mP.pelvis) < 0.25) {   // (not across a teleport)
          if (ang(bl, pv.bl) > 60) st.bladeFlip++;
          if (2 * Math.acos(Math.min(1, Math.abs(q.dot(pv.q)))) * D > 60) st.frameFlip++;
        }
        prev.set(f, { bl, q, pel: R.mP.pelvis.clone() });
        const ms = P.master, os = ms === 'r' ? 'l' : 'r';
        if (!P.slots[os] || !P.slots[ms] || P.handW[os] < 0.999 || f.poseEff.free[os]) continue;
        st.two++;
        const iq = R.swordQ.clone().invert(), loc = (n) => R.mP[n].clone().sub(R.swordP).applyQuaternion(iq);
        const lo = loc('hand_' + os), lm = loc('hand_' + ms);
        const d = R.mP['hand_' + os].distanceTo(slotFrame(R.swordP, R.swordQ, P.slots[os]).p);
        dist.push(d); if (d > 0.05) st.off5++; if (d > 0.10) st.off10++;
        if (Math.sign(lo.y - lm.y) !== Math.sign(P.slots[os].y - P.slots[ms].y) && Math.abs(lo.y - lm.y) > 0.02) st.crossed++;
      }
    }
    let lets = 0; for (const f of a.fighters) { const g = f.rig.grip; if (g) lets += g.l.lets + g.r.lets; }
    const pc = (A, k) => { A = A.slice().sort((x, y) => x - y); return A.length ? A[Math.floor(k * (A.length - 1))] : 0; };
    const pct = (n, of) => (100 * n / Math.max(1, of)).toFixed(3) + '%';
    return {
      frames: st.frames,
      'blade dir > 60 deg/step': pct(st.bladeFlip, st.frames), 'sword frame > 60 deg/step': pct(st.frameFlip, st.frames),
      'phys sword spin p50/p99/max rad/s': [pc(spin, 0.5), pc(spin, 0.99), pc(spin, 1)].map((x) => x.toFixed(0)).join(' / '),
      'two-handed frames': st.two,
      'second hand off slot p50/p95 cm': [pc(dist, 0.5), pc(dist, 0.95)].map((x) => (x * 100).toFixed(1)).join(' / '),
      'second hand > 5 cm off': pct(st.off5, st.two), '> 10 cm off': pct(st.off10, st.two),
      'grip order crossed': pct(st.crossed, st.two), 'let-gos (both fighters)': lets,
    };
  }, [secs, seed]);
  for (const [k, v] of Object.entries(res)) console.log(k.padEnd(36), v);
  if (errs.length) console.log('ERRORS', errs.slice(0, 3).join('\n'));
  await b.close();
})();
