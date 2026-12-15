// PROTOTYPE - NOT FOR PRODUCTION
// node flip_probe.js <seconds> [seed]  -- arm/trunk flip events while moving, dodging, stepping or shifting guard
// (a) upper arm or forearm direction turns > 90 deg in a frame, the elbow's swivel jumps > 60 deg, or the elbow points up
// (b) hand behind the chest (hand z < chest z) or the forearm/hand inside the torso
// (c) trunk pitch/roll snaps > 25 deg in a frame, or the trunk leans back > 35 deg
// Also: any arm or spine bone rotating > 60 deg in one frame (a twist flip: "upside down").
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
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, seed]) => {
    if (window.__seed) window.__seed(+seed);
    const a = window.__duel; a.S.paused = true;
    const N = Math.round(+secs * 90), dt = 1 / 90, D = 180 / Math.PI;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const st = {}, worst = [], prev = a.fighters.map(() => null);
    const bump = (k, bad, v = 0) => { const e = st[k] || (st[k] = { n: 0, bad: 0, max: 0 }); e.n++; if (bad) { e.bad++; e.max = Math.max(e.max, v); } };
    const ang = (u, v) => Math.acos(Math.max(-1, Math.min(1, u.dot(v)))) * D;
    for (let i = 0; i < N; i++) {
      a.step(dt);
      a.fighters.forEach((f, k) => {
        const r = f.rig, A = f.action, t = a.simT;
        const rw = f.root.clone(); const P = prev[k];
        const spd = P && t - P.t > 1e-6 ? Math.hypot(rw.x - P.root.x, rw.z - P.root.z) / (t - P.t) : 0;
        const stepping = !!(f.feet.l.step || f.feet.r.step);
        const ctx = A && A.name === 'dodge' ? 'dodge' : A && A.name === 'guard' ? 'shift' : spd > 0.25 ? 'moving' : stepping ? 'step' : null;
        const ph = (A ? A.name + (A.kind ? ':' + A.kind : '') + '/' + A.phase : 'idle');
        const cur = { t, root: rw, ua: {}, fa: {}, perp: {}, q: {}, pitch: 0, roll: 0 };
        const ev = [];
        // trunk: pelvis -> neck axis
        const ax = r.mP.neck.clone().sub(r.mP.pelvis).normalize();
        cur.pitch = Math.atan2(-ax.z, ax.y) * D; cur.roll = Math.atan2(ax.x, ax.y) * D;
        const chest = r.mP.spine_02;
        for (const s of ['l', 'r']) {
          const S = r.mP['upperarm_' + s], E = r.mP['lowerarm_' + s], W = r.mP['hand_' + s];
          cur.ua[s] = E.clone().sub(S).normalize(); cur.fa[s] = W.clone().sub(E).normalize();
          const sw = W.clone().sub(S), L = sw.length(); sw.divideScalar(L || 1);
          const pe = E.clone().sub(S); pe.addScaledVector(sw, -pe.dot(sw));
          cur.perp[s] = pe.length() > 0.03 ? pe.clone().normalize() : null;
          for (const bn of ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s]) cur.q[bn] = r.mQ[bn].clone();
          if (P) {
            const du = ang(cur.ua[s], P.ua[s]), df = ang(cur.fa[s], P.fa[s]);
            if (du > 90) ev.push(['a.uaFlip', du]); if (df > 90) ev.push(['a.faFlip', df]);
            if (cur.perp[s] && P.perp[s]) { const dp = ang(cur.perp[s], P.perp[s]); if (dp > 60) ev.push(['a.swivelJump', dp]); }
          }
          if (cur.perp[s] && cur.perp[s].y > 0.8) ev.push(['a.elbowUp', cur.perp[s].y]);
          if (W.z < chest.z - 0.0) ev.push(['b.handBehind', chest.z - W.z]);
          const mid = E.clone().lerp(W, 0.5);
          if (r.torsoSD && (r.torsoSD(mid) < -0.02 || r.torsoSD(W) < -0.02)) ev.push(['b.inTorso', -Math.min(r.torsoSD(mid), r.torsoSD(W))]);
        }
        cur.q.spine_02 = r.mQ.spine_02.clone();
        if (P) {
          for (const bn in cur.q) { const d = 2 * Math.acos(Math.min(1, Math.abs(cur.q[bn].dot(P.q[bn])))) * D; if (d > 60) ev.push(['a.boneSnap ' + bn.replace(/_[lr]$/, ''), d]); }
          const dpch = Math.abs(cur.pitch - P.pitch), drl = Math.abs(cur.roll - P.roll);
          if (dpch > 25 || drl > 25) ev.push(['c.trunkSnap', Math.max(dpch, drl)]);
        }
        if (cur.pitch > 35) ev.push(['c.leanBack', cur.pitch]);
        prev[k] = cur;
        if (!P || t - P.t < 1e-6) return;
        const C = ctx || 'other';
        bump('frames ' + C, ev.length > 0);
        bump('ALL frames', ev.length > 0);
        const kinds = {};
        for (const [nm, v] of ev) kinds[nm] = Math.max(kinds[nm] || 0, v);
        for (const nm of ['a.uaFlip', 'a.faFlip', 'a.swivelJump', 'a.elbowUp', 'b.handBehind', 'b.inTorso', 'c.trunkSnap', 'c.leanBack', 'a.boneSnap upperarm', 'a.boneSnap lowerarm', 'a.boneSnap hand', 'a.boneSnap spine']) {
          bump(nm + ' [' + C + ']', nm in kinds, kinds[nm] || 0);
          if (ctx) bump(nm + ' [MOVING ALL]', nm in kinds, kinds[nm] || 0);
        }
        if (ev.length) bump('PH ' + ph + (ctx ? ' (' + ctx + ')' : ''), true);
        if (ctx && ev.length) worst.push({ t: +t.toFixed(3), k, ctx, ph, spd: +spd.toFixed(2), sev: ev.reduce((m, e) => Math.max(m, e[0][0] === 'b' ? e[1] * 300 : e[1]), 0), ev: ev.map((e) => e[0] + ':' + e[1].toFixed(2)).join(' ') });
      });
    }
    worst.sort((x, y) => y.sev - x.sev);
    return { st, worst: worst.slice(0, 25), nWorst: worst.length };
  }, [secs, seed]);
  const rows = Object.entries(res.st).filter(([k]) => !k.startsWith('PH')).sort();
  console.log('--- events (frames flagged / frames)');
  for (const [k, e] of rows) if (e.bad || k.startsWith('frames') || k.startsWith('ALL')) console.log(`${k.padEnd(40)} ${String(e.bad).padStart(5)} / ${String(e.n).padStart(6)}  ${(100 * e.bad / e.n).toFixed(2).padStart(6)}%  max ${e.max.toFixed(2)}`);
  console.log('--- by action/phase (flagged frames)');
  console.log(Object.entries(res.st).filter(([k]) => k.startsWith('PH')).sort((x, y) => y[1].bad - x[1].bad).slice(0, 25).map(([k, e]) => `${k.padEnd(50)} ${e.bad}`).join('\n'));
  console.log('--- worst moving frames (' + res.nWorst + ')');
  for (const w of res.worst) console.log(`t=${w.t} f${w.k} ${w.ctx} ${w.ph} v=${w.spd}  ${w.ev}`);
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
