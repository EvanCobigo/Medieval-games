// PROTOTYPE - NOT FOR PRODUCTION
// node sim_test.js <seconds> [seed] [setupJS]  -- runs the duel headless (no rendering) and prints the bout record
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '1', setup = ''] = process.argv;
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
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); else if (m.type() === 'log') console.log('  [page]', m.text()); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, setup, process_env_STOP]) => {
    const a = window.__duel; a.S.paused = true;
    if (setup) eval(setup);
    const N = Math.round(+secs * 90), dt = 1 / 90;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const AYv = V(0, 1, 0);
    const pen = {}, jerk = {}, worst = [];
    const prev = a.fighters.map(() => null);
    const key = (f) => f.action ? f.action.name + (f.action.kind ? ':' + f.action.kind : '') + '/' + f.action.phase : 'idle';
    const bump = (o, k, v) => { const e = o[k] || (o[k] = { n: 0, hit: 0, max: 0, sum: 0 }); e.n++; if (v > 0) { e.hit++; e.sum += v; } e.max = Math.max(e.max, v); };
    window.__stopAt = +(process_env_STOP || 0);
    for (let i = 0; i < N && !window.__stopped; i++) {
      a.step(dt);
      a.fighters.forEach((f, k) => {
        const r = f.rig, K = key(f);
        if (!r.torsoSD) return;
        let worstP = 0, where = '';
        for (const s of ['l', 'r']) {
          const S = r.mP['upperarm_' + s], E = r.mP['lowerarm_' + s], W = r.mP['hand_' + s];
          const F = W.clone().add(AYv.clone().applyQuaternion(r.mQ['hand_' + s]).multiplyScalar(0.06));
          const pts = [[S.clone().lerp(E, 0.75), 0.05, 'uarm'], [E, 0.052, 'elbow'], [E.clone().lerp(W, 0.5), 0.048, 'farm'], [F, 0.045, 'fist']];
          for (const [pt, rad, nm] of pts) { const pv = rad - r.torsoSD(pt); if (pv > worstP) { worstP = pv; where = nm + '_' + s; } }
        }
        // the blade through the own body, part by part, and the arms through each other
        const bs = r.bladeSelf(0, r.swordP, r.swordQ, {});
        let bladeP = 0;
        for (const kk of ['torso', 'head', 'thigh', 'arm']) { const dv = bs[kk].d; bump(pen, 'BLADE ' + kk, dv > 0.01 ? dv : 0); bump(pen, 'BLADE ' + kk + ' ' + K, dv > 0.01 ? dv : 0); if (dv > bladeP) bladeP = dv; }
        if (f.rawBlade) for (const kk of ['torso', 'head', 'thigh', 'arm']) {
          const rv = f.rawBlade[kk].d, av = bs[kk].d;
          bump(pen, 'PAIRED raw ' + kk, rv > 0.01 ? rv : 0); bump(pen, 'PAIRED act ' + kk, av > 0.01 ? av : 0);
        }
        if (f.rawBlade) { const rv = Math.max(f.rawBlade.torso.d, f.rawBlade.head.d, f.rawBlade.thigh.d, f.rawBlade.arm.d), av = Math.max(bs.torso.d, bs.head.d, bs.thigh.d, bs.arm.d); bump(pen, 'PAIRED raw any', rv > 0.01 ? rv : 0); bump(pen, 'PAIRED act any', av > 0.01 ? av : 0); }
        // the motion layer: how far the body carries the sword, how far the blade lags the hands
        if (f.carried) { bump(pen, 'KIN carry >5cm', f.carried.d > 0.05 ? f.carried.d : 0); bump(pen, 'KIN carry >0.1rad', f.carried.ang > 0.1 ? f.carried.ang : 0); }
        if (f.lagS) { bump(pen, 'KIN lag >0.1rad', f.lagS.ang > 0.1 ? f.lagS.ang : 0); bump(pen, 'KIN lag >0.1rad ' + K, f.lagS.ang > 0.1 ? f.lagS.ang : 0); }
        if (r.miss) { const mm = Math.max(r.miss.l || 0, r.miss.r || 0); bump(pen, 'GRIP hand off its slot >1cm', mm > 0.01 ? mm : 0);
          bump(pen, 'GRIP l >4cm', (r.miss.l || 0) > 0.04 ? r.miss.l : 0); bump(pen, 'GRIP r >4cm', (r.miss.r || 0) > 0.04 ? r.miss.r : 0); bump(pen, 'GRIPK ' + K, mm > 0.04 ? mm : 0); }
        const aa = r.armArmPen(); bump(pen, 'ARMS arm-arm', aa > 0.01 ? aa : 0); bump(pen, 'ARMS arm-arm ' + K, aa > 0.01 ? aa : 0);
        bump(pen, K, worstP > 0.015 ? worstP : 0);
        bump(pen, 'ALL arms', worstP > 0.015 ? worstP : 0);
        bump(pen, 'WHERE ' + where.replace(/_[lr]$/, ''), worstP > 0.015 ? worstP : 0);
        bump(pen, 'ALL blade (any part)', bladeP > 0.01 ? bladeP : 0);
        if (window.__stopAt && worstP > window.__stopAt && !window.__stopped) window.__stopped = { k, where, worstP, K, t: a.simT };
        if (worstP > 0.04 && worst.length < 40 && i % 37 === 0) worst.push(`${a.simT.toFixed(2)} ${f.name} ${K} ${where} ${(worstP * 100).toFixed(1)}cm`);
        // jerk: one-frame velocity change of hands, elbows and sword tip (world)
        const cur = { hr: f.toWorld(r.mP.hand_r.clone()), hl: f.toWorld(r.mP.hand_l.clone()), er: f.toWorld(r.mP.lowerarm_r.clone()), el: f.toWorld(r.mP.lowerarm_l.clone()), tip: f.swordW.tip.clone() };
        const P = prev[k];
        const sdt = a.simT - (P ? P.t : 0);
        if (P && sdt < 1e-6) return;
        if (P && P.v) {
          for (const n in cur) {
            const v = cur[n].clone().sub(P.p[n]).divideScalar(sdt);
            const dv = v.distanceTo(P.v[n]);
            const lim = sdt * 90 * 0.9; if (dv > 30) continue; if (dv > 5 && (window.__jl = window.__jl || []).length < 40 && n[0] === 'h') window.__jl.push(`${a.simT.toFixed(2)} ${f.name} ${n} ${P.K}->${K} dv ${dv.toFixed(1)} push ${f.handPush ? f.handPush.length().toFixed(2) : '-'}`); bump(jerk, n + " " + K, dv > lim ? dv : 0);
            bump(jerk, 'ALL ' + n, dv > lim ? dv : 0);
            // a spike: a one-frame change far above the changes either side of it (a pop, not just speed)
            const H = (P.dvh = P.dvh || {}), hh = H[n] || []; hh.push(dv); if (hh.length > 3) hh.shift();
            if (hh.length === 3) { const mid = hh[1], side = Math.max(hh[0], hh[2]); bump(jerk, 'SPIKE ' + n, mid > 2 && mid > 2.5 * side ? mid : 0); }
          }
        }
        const nv = {};
        if (P) for (const n in cur) nv[n] = cur[n].clone().sub(P.p[n]).divideScalar(sdt);
        prev[k] = { p: cur, v: P ? nv : null, t: a.simT, K, dvh: P && P.dvh ? P.dvh : {} };
      });
    }
    return { jl: window.__jl || [], pen, jerk, worst, stopped: window.__stopped };
  }, [secs, setup, process.env.STOP || 0]);
  if (res.stopped) {
    const st = res.stopped; console.log('STOPPED', JSON.stringify(st));
    for (const [i, cam] of [[0, [0, 0.3, 2.2]], [1, [-2.2, 0.3, 0]], [2, [0.01, 2.6, 0.3]]]) {
      await p.evaluate(([k, cam]) => { const a = __duel, f = a.fighters[k], o = a.fighters[1 - k]; o.group.visible = false;
        if (!window.__pts) { const r = f.rig, pos = [], q = new THREE.Vector3(); for (let y = 0.7; y < 1.6; y += 0.01) for (let x = -0.4; x <= 0.4; x += 0.01) for (let z = -0.4; z <= 0.4; z += 0.01) { q.set(x, y, z); if (Math.abs(r.torsoSD(q)) < 0.004) { const w = f.toWorld(q.clone()); pos.push(w.x, w.y, w.z); } }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); window.__pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff0000, size: 0.005, depthTest: false, transparent: true, opacity: 0.35 })); a.scene.add(window.__pts);
          for (const nm of ['upperarm_l', 'upperarm_r']) { const S = r.mP[nm], E = r.mP[nm.replace('upper', 'lower')]; const P = S.clone().lerp(E, 0.75); const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0x00ff00, depthTest: false, transparent: true, opacity: 0.5 })); m.position.copy(f.toWorld(P)); a.scene.add(m); } } const c = f.toWorld(f.rig.mP.spine_02.clone());
        const yw = f.yaw, cs = Math.cos(yw), sn = Math.sin(yw); const [x, y, z] = cam;
        a.cam.position.set(c.x + cs * x + sn * z, c.y + y, c.z - sn * x + cs * z); a.ctl.target.copy(c); a.cam.fov = 28; a.cam.updateProjectionMatrix(); if (a.director) a.director.hold = true; a.ctl.update(); a.render ? a.render() : 0; }, [st.k, cam]);
      await p.waitForTimeout(300);
      await p.screenshot({ path: `out/stocky/stop-${i}.png` });
    }
  }
  const fmt = (o, min = 0) => Object.entries(o).filter(([, e]) => e.hit > min).sort((x, y) => y[1].hit - x[1].hit).slice(0, 120)
    .map(([k, e]) => `${k.padEnd(34)} frames ${String(e.n).padStart(6)}  bad ${(100 * e.hit / e.n).toFixed(1).padStart(5)}%  max ${(e.max).toFixed(3)}`).join('\n');
  console.log('--- penetration (m; >1 cm counted)'); console.log(fmt(res.pen));
  console.log('--- paired (same frames: raw = without the blade correction, act = with it)'); console.log(Object.entries(res.pen).filter(([k]) => k.startsWith('PAIRED')).sort().map(([k, e]) => `${k.padEnd(34)} frames ${String(e.n).padStart(6)}  bad ${(100 * e.hit / e.n).toFixed(2).padStart(6)}%  max ${(e.max).toFixed(3)}  mean ${(e.hit ? e.sum / e.hit : 0).toFixed(3)}`).join('\n'));
  console.log('--- jumps'); console.log(res.jl.join('\n')); console.log('--- worst'); console.log(res.worst.join('\n'));
  console.log('--- jerk (one-frame velocity jump > 0.9 m/s)'); console.log(fmt(res.jerk));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
