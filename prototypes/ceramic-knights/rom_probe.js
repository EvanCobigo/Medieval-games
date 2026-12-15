// PROTOTYPE - NOT FOR PRODUCTION
// node rom_probe.js <secs> [seed] [pairs=1]  -- range of motion on the rendered pose, measured here
// (independently of the solver's own code) every 1/90 s step, every fighter not down, in 'fight':
//  shoulder back: the humerus behind the chest's frontal plane (spine_02 frame). beta = asin(back
//    component), theta = its angle in the frontal plane (0 hanging, 90 out to the side, 180 up).
//    Limit: 30 deg turning back about the shoulder's horizontal (left-right) axis (arm low, |theta| < 45),
//    45 deg turning back about the vertical axis (arm out, 45..135); blended elliptically between.
//    Reported: % of fighter-frames past the limit by > 0.5 deg, worst excess; split low / out / up.
//  hip: the thigh's angle from its rest (standing) direction in the pelvis frame; limit 30 deg.
//    Planted legs and all legs reported apart (stepping and kneeling legs are in 'all').
//  grip: both hands meant to be on the hilt (two slots, handW >= 0.5, not free): the off hand's
//    distance from its slot on the sword as rendered; % > 1 cm, worst.
//  snaps: per step, the upper arm / forearm / blade direction change; % > 20 deg, worst.
//  flip: the blade's roll about its own axis relative to the master hand (should be constant for a
//    rigid grip): worst per-step change; the off hand above (nearer the guard than) the right hand.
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
  if (process.env.PRE) await p.evaluate(process.env.PRE);
  for (const n of countsArg.split(',').map(Number)) {
    const r = await p.evaluate(([n, secs, seed]) => {
      __seed(seed); const a = window.__duel; a.S.paused = true; a.setPairs(n); a.restart();
      const P = a.active, N = Math.round(secs * 90), D = 180 / Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
      const acc = {}, add = (k, e, lim = 0.5) => { const s = acc[k] || (acc[k] = { n: 0, of: 0, w: 0, at: '', v: [] }); s.of++; s.v.push(e); if (e > lim) s.n++; if (e > s.w) { s.w = e; s.at = where; } };
      let where = '', fr = 0; const prev = new Map();
      const tag = (q, f, s) => `${q.simT.toFixed(2)}s ${f.name} ${s} ${f.action ? f.action.name + ':' + (f.action.kind || '') + '/' + f.action.phase : 'idle'}`;
      const bmax = (th) => { const c = Math.cos(th), s = Math.sin(th); return 1 / Math.sqrt(c * c / (30 * 30) + s * s / (45 * 45)); };
      for (let i = 0; i < N; i++) {
        for (const q of P) q.step(1 / 90);
        for (const q of P) for (const f of q.fighters) {
          if (f.down || q.state !== 'fight') { prev.delete(f); continue; }
          fr++; const R = f.rig, ch = R.axes('spine_02'), pel = R.axes('pelvis');
          for (const s of ['l', 'r']) {
            where = tag(q, f, s);
            const d = V(0, 1, 0).applyQuaternion(R.mQ['upperarm_' + s]);
            const L = ch.X.clone().multiplyScalar(s === 'l' ? 1 : -1);
            const back = -d.dot(ch.Z), th = Math.atan2(d.dot(L), -d.dot(ch.Y)) * D;
            const beta = Math.asin(Math.max(-1, Math.min(1, back))) * D, ex = Math.max(0, beta - bmax(th / D));
            add('shoulder back (all)', ex);
            add(Math.abs(th) < 45 ? 'shoulder back, arm low' : Math.abs(th) <= 135 ? 'shoulder back, arm out' : 'shoulder back, arm up', ex);
            // hip: thigh vs its rest direction in the pelvis frame
            const t = V(0, 1, 0).applyQuaternion(R.mQ['thigh_' + s]);
            const t0 = V(0, 1, 0).applyQuaternion(R.rmQ['thigh_' + s]).applyQuaternion(R.rmQ.pelvis.clone().invert()).applyQuaternion(R.mQ.pelvis);
            const ha = Math.acos(Math.max(-1, Math.min(1, t.dot(t0)))) * D;
            add('hip from rest (all legs)', Math.max(0, ha - 30));
            const ft = f.feet && f.feet[s];
            if (ft && !ft.step && !ft.override) add('hip from rest (planted)', Math.max(0, ha - 30));
          }
          // grip: the off hand on its slot
          const Pp = f.P, ms = Pp && Pp.master === 'l' ? 'l' : 'r', os = ms === 'r' ? 'l' : 'r';
          const po = f.pose || (f.body && f.body.pose);
          const free = po && po.free && po.free[os];
          if (Pp && Pp.slots && Pp.slots[ms] && Pp.slots[os] && Pp.handW && Pp.handW[os] >= 0.999 && !free) {
            where = tag(q, f, os);
            const sf = slotFrame(R.swordP, R.swordQ, Pp.slots[os]);
            add('off hand off its slot (cm)', R.mP['hand_' + os].distanceTo(sf.p) * 100, 1);
            // which hand is nearer the guard (sword-local y of each wrist)
            const iq = R.swordQ.clone().invert(), y = (h) => R.mP[h].clone().sub(R.swordP).applyQuaternion(iq).y;
            add('left hand nearer the pommel than the right (cm)', Math.max(0, y('hand_r') - y('hand_l')) * 100, 0.5);
          }
          // snaps and blade roll in the master hand
          const pv = prev.get(f) || {}, pelP = R.mP.pelvis.clone();
          const dirs = { ua_l: V(0, 1, 0).applyQuaternion(R.mQ.upperarm_l), ua_r: V(0, 1, 0).applyQuaternion(R.mQ.upperarm_r),
            la_l: V(0, 1, 0).applyQuaternion(R.mQ.lowerarm_l), la_r: V(0, 1, 0).applyQuaternion(R.mQ.lowerarm_r),
            blade: V(0, 1, 0).applyQuaternion(R.swordQ), edge: V(0, 0, 1).applyQuaternion(R.swordQ) };
          if (pv.pel && pv.pel.distanceTo(pelP) < 0.25) {
            where = tag(q, f, '');
            for (const k of ['ua_l', 'ua_r', 'la_l', 'la_r', 'blade']) add('snap ' + k + ' (deg/step)', Math.acos(Math.max(-1, Math.min(1, dirs[k].dot(pv[k])))) * D, 20);
            add('snap edge roll (deg/step)', Math.acos(Math.max(-1, Math.min(1, dirs.edge.dot(pv.edge)))) * D, 20);
          }
          Object.assign(pv, dirs, { pel: pelP }); prev.set(f, pv);
        }
      }
      for (const k in acc) { const v = acc[k].v.sort((x, y) => x - y); acc[k].p50 = v[v.length >> 1]; acc[k].p95 = v[Math.floor(v.length * 0.95)]; delete acc[k].v; }
      return { fr, acc };
    }, [n, +secs, +seed]);
    console.log(`pairs ${n}, seed ${seed}, ${secs}s: ${r.fr} fighter-frames`);
    for (const [k, s] of Object.entries(r.acc)) console.log('  ', k.padEnd(48), 'past', (100 * s.n / Math.max(1, s.of)).toFixed(2).padStart(6), '%   worst', s.w.toFixed(1).padStart(6), '  p50', s.p50.toFixed(1).padStart(5), ' p95', s.p95.toFixed(1).padStart(5), '  ', process.env.AT ? s.at : '');
  }
  console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors'); await b.close();
})();
