// PROTOTYPE - NOT FOR PRODUCTION
// node cut_probe.js [cuts=zorn,ober,unter] [guards=tag,pflug]
// Deterministic per-cut motion check: knight A runs each cut (combat off, B a
// still target) from each guard and every frame (90 Hz) records the arms, the
// tip and the phase. Prints per cut and phase:
//  jerk   one-frame velocity change > 0.9 m/s (hands, elbows, tip; as probe.js), worst dv
//  pop    worst dv in the 3 frames after a phase change (wind start, strike, recover, ->idle)
//  ovl    worst arm point inside the torso hull (cm), share of frames > 1.5 cm
//  helm   closest hand / forearm / elbow point to the helm sphere (cm; < 0 = inside)
//  elbow  elbow flare: height above the shoulder (cm) and angle of the elbow above
//         the shoulder-hand line (deg; + = elbow up), worst and mean over wind+strike
//  tip    mean tip speed in the wind-up and its last third, peak speed in the strike,
//         speed when the swing passes impact (th = 0)
//  gripL  left hand distance from its slot (cm) and handW.l range
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const cuts = (process.argv[2] || 'zorn,ober,unter').split(',');
const guards = (process.argv[3] || 'tag,pflug').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(process.env.SITE || path.join(ARMOR, 'site'), u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.bout', null, { timeout: 120000 });
  const out = await p.evaluate(([cuts, guards]) => {
    Object.assign(window, window.__k);
    const a = window.__duel, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const reset = (guard) => {
      const [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true; a.combat.__off = true;
      window.__SEED = 4242; window.__seed && window.__seed(4242);
      for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.lookOverride = null; f.noAutoStep = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
      A.place(0, -0.875, 0, 'l'); B.place(0, 0.875, Math.PI, 'l');
      A.setGuard(guard, 1); A.pose = guardPose(guard, 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
      A.stamina = B.stamina = 100;
      for (let i = 0; i < 90; i++) a.step(1 / 90);
    };
    const res = [];
    for (const k of cuts) for (const g of guards) {
      reset(g);
      const [A, B] = a.fighters;
      const ty = k === 'unter' ? 0.7 : k === 'mittel' ? 1.15 : 1.43;
      A.begin(new Cut(k, 1, B.toWorld(V(0, ty, 0)), { zone: k === 'unter' ? 'thigh' : 'head' }));
      const act = A.action || A.queue[0];
      const st = {}, bump = (ph, key, v, mode = 'max') => { const o = st[ph] || (st[ph] = {}); const e = o[key] || (o[key] = { n: 0, max: -1e9, min: 1e9, sum: 0, cnt: 0 }); e.n++; e.sum += v; e.max = Math.max(e.max, v); e.min = Math.min(e.min, v); };
      let prev = null, lastPh = null, sincePh = 0, impactV = null, total = 0, done = false;
      const tipTrace = [];
      for (let i = 0; i < 300; i++) {
        a.step(1 / 90);
        const f = A, r = f.rig, ac = f.action;
        const ph = ac === act ? act.phase : (done ? 'idle' : (done = true, total = i / 90, 'idle'));
        if (ph !== lastPh) { sincePh = 0; lastPh = ph; } else sincePh++;
        if (ph === 'idle' && sincePh > 40) break;
        const cur = { hr: r.mP.hand_r.clone(), hl: r.mP.hand_l.clone(), er: r.mP.lowerarm_r.clone(), el: r.mP.lowerarm_l.clone(), tip: f.toModel(f.swordW.tip.clone()) };
        if (prev) {
          const v = {}; for (const n in cur) v[n] = cur[n].clone().sub(prev.p[n]).multiplyScalar(90);
          if (prev.v) for (const n in cur) {
            const dv = v[n].distanceTo(prev.v[n]);
            bump(ph, 'jerk ' + n, dv > 0.9 ? 1 : 0); bump(ph, 'dv ' + n, dv);
            if (sincePh < 3 && ph !== prev.ph0) bump(ph, 'pop ' + n, dv);
            if (sincePh < 3) bump(ph, 'pop ' + n, dv);
          }
          const sp = v.tip.length(); bump(ph, 'tip', sp);
          if (ph === 'strike' && impactV === null && act.th !== undefined && act.th >= 0) impactV = sp;
          tipTrace.push([i, ph, +sp.toFixed(1)]);
          prev.v = v;
        }
        // overlap, helm, elbows, grip
        let ovl = 0; const hc = V(0, 0.08, 0).applyQuaternion(r.mQ.head).add(r.mP.head); let helm = 9;
        for (const s of ['l', 'r']) {
          const S = r.mP['upperarm_' + s], E = r.mP['lowerarm_' + s], W = r.mP['hand_' + s];
          const F = W.clone().add(V(0, 1, 0).applyQuaternion(r.mQ['hand_' + s]).multiplyScalar(0.06));
          for (const [pt, rad] of [[S.clone().lerp(E, 0.75), 0.05], [E, 0.052], [E.clone().lerp(W, 0.5), 0.048], [F, 0.045]]) ovl = Math.max(ovl, rad - r.torsoSD(pt));
          for (const [pt, rad] of [[E, 0.05], [E.clone().lerp(W, 0.5), 0.045], [W, 0.045], [F, 0.045]]) helm = Math.min(helm, pt.distanceTo(hc) - 0.16 - rad);
          if (ph === 'wind' || ph === 'strike' || ph === 'recover') {
            const ax = W.clone().sub(S); const L = ax.length(); ax.normalize();
            const d = E.clone().sub(S); d.addScaledVector(ax, -d.dot(ax)); const dl = d.length();
            const up = dl > 0.01 ? Math.asin(Math.max(-1, Math.min(1, d.y / dl))) * 57.3 : 0;
            const outw = dl > 0.01 ? d.x * (s === 'l' ? 1 : -1) / dl : 0;
            bump(ph, 'elbowUp ' + s, up); bump(ph, 'elbowH ' + s, (E.y - S.y) * 100); bump(ph, 'elbowOut ' + s, outw);
          }
        }
        bump(ph, 'ovl', ovl * 100); bump(ph, 'ovl>1.5', ovl > 0.015 ? 1 : 0); bump(ph, 'helm', helm * 100);
        const sl = A.pose.slots.l;
        if (sl && r.swordP) { const sf = slotFrame(r.swordP, r.swordQ, sl, { p: V(), q: new THREE.Quaternion() }); bump(ph, 'gripL', sf.p.distanceTo(r.mP.hand_l) * 100); }
        bump(ph, 'handWl', A.pose.handW.l);
        prev = { p: cur, v: prev ? prev.v : null, ph0: ph };
      }
      res.push({ k, g, st, impactV, total, tw: act.tw, ts: act.ts, tr: act.tr, tip: tipTrace });
    }
    return res;
  }, [cuts, guards]);
  const f1 = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(1));
  for (const R of out) {
    console.log(`== ${R.k} from ${R.g}: tw ${R.tw.toFixed(3)} ts ${R.ts.toFixed(3)} tr ${R.tr.toFixed(2)} total ${R.total.toFixed(2)}s  tip@impact ${R.impactV === null ? '-' : R.impactV.toFixed(1)} m/s`);
    for (const ph of ['wind', 'strike', 'recover', 'idle']) {
      const o = R.st[ph]; if (!o) continue;
      const m = (k) => (o[k] ? o[k] : null);
      const jerk = ['hr', 'hl', 'er', 'el', 'tip'].map((n) => m('jerk ' + n) ? `${n} ${(100 * m('jerk ' + n).sum / m('jerk ' + n).n).toFixed(0)}%/${f1(m('dv ' + n).max)}` : '').join(' ');
      const pop = ['hr', 'hl', 'er', 'el', 'tip'].map((n) => m('pop ' + n) ? `${n} ${f1(m('pop ' + n).max)}` : '').join(' ');
      console.log(`  ${ph.padEnd(7)} n ${String(o.ovl.n).padStart(3)}  jerk%/maxdv: ${jerk}`);
      console.log(`          pop: ${pop}   ovl max ${f1(o.ovl.max)}cm (${(100 * o['ovl>1.5'].sum / o['ovl>1.5'].n).toFixed(0)}%)  helm min ${f1(o.helm.min)}cm`);
      if (o['elbowUp r']) console.log(`          elbowUp r max ${f1(o['elbowUp r'].max)} mean ${f1(o['elbowUp r'].sum / o['elbowUp r'].n)} | l max ${f1(o['elbowUp l'].max)} mean ${f1(o['elbowUp l'].sum / o['elbowUp l'].n)}  elbowH r max ${f1(o['elbowH r'].max)} l max ${f1(o['elbowH l'].max)}  out r ${f1(o['elbowOut r'].sum / o['elbowOut r'].n)} l ${f1(o['elbowOut l'].sum / o['elbowOut l'].n)}`);
      const wl = o.handWl, gl = o.gripL;
      console.log(`          tip mean ${f1(o.tip ? o.tip.sum / o.tip.n : 0)} max ${f1(o.tip ? o.tip.max : 0)} m/s  handW.l ${wl.min.toFixed(2)}..${wl.max.toFixed(2)}  gripL max ${gl ? f1(gl.max) : '-'}cm`);
    }
    if (process.env.TRACE) console.log('  tip trace:', R.tip.filter((x, i) => i % 3 === 0).map((x) => `${x[0]}${x[1][0]}:${x[2]}`).join(' '));
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
