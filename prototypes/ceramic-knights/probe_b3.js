// PROTOTYPE - NOT FOR PRODUCTION
// B3 probe: blade contact quality in a 60-unit battle. node probe_b3.js <old|new> [secs] [seed]
// old = this copy's 15_battle.js with the pre-B3 16_crowd.js (b3_orig_16.js); new = site/src as is.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , which = 'new', secs = '60', seed = '3'] = process.argv;
const SRC = path.join(ARMOR, 'site', 'src');
const files = fs.readdirSync(SRC).filter((f) => /^\d\d_.*\.js$/.test(f)).sort();
const js = files.map((f) => (which === 'old' && f === '16_crowd.js') ? fs.readFileSync(path.join(ARMOR, '..', 'b3_orig_16.js'), 'utf8') : fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
const html = fs.readFileSync(path.join(SRC, 'shell.html'), 'utf8').replace('/*SCRIPT*/', js);
const HELP = '// closest points of segments p1-q1 and p2-q2 (Ericson 5.1.9); writes cA, cB, returns {d, s, t}\nvar _ss = { d: 0, s: 0, t: 0 };\nfunction segSeg(p1, q1, p2, q2, cA, cB) {\n  const d1x = q1[0] - p1[0], d1y = q1[1] - p1[1], d1z = q1[2] - p1[2], d2x = q2[0] - p2[0], d2y = q2[1] - p2[1], d2z = q2[2] - p2[2];\n  const rx = p1[0] - p2[0], ry = p1[1] - p2[1], rz = p1[2] - p2[2];\n  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;\n  let s, t;\n  if (a < 1e-9 && e < 1e-9) { s = t = 0; }\n  else if (a < 1e-9) { s = 0; t = clamp(f / e, 0, 1); }\n  else {\n    const c = d1x * rx + d1y * ry + d1z * rz;\n    if (e < 1e-9) { t = 0; s = clamp(-c / a, 0, 1); }\n    else {\n      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;\n      s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0;\n      t = (b * s + f) / e;\n      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }\n    }\n  }\n  cA[0] = p1[0] + d1x * s; cA[1] = p1[1] + d1y * s; cA[2] = p1[2] + d1z * s;\n  cB[0] = p2[0] + d2x * t; cB[1] = p2[1] + d2y * t; cB[2] = p2[2] + d2z * t;\n  _ss.d = Math.hypot(cA[0] - cB[0], cA[1] - cB[1], cA[2] - cB[2]); _ss.s = s; _ss.t = t;\n  return _ss;\n}\n// signed distance between the LINES of two segments along their common normal: its sign flips when one\n// blade passes through the other (the swept test that catches a blade crossing between two steps)\nfunction lineSide(p1, q1, p2, q2) {\n  const ax = q1[0] - p1[0], ay = q1[1] - p1[1], az = q1[2] - p1[2], bx = q2[0] - p2[0], by = q2[1] - p2[1], bz = q2[2] - p2[2];\n  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, nl = Math.hypot(nx, ny, nz);\n  if (nl < 1e-6) return 0;\n  return ((p1[0] - p2[0]) * nx + (p1[1] - p2[1]) * ny + (p1[2] - p2[2]) * nz) / nl;\n}\n\n';
const PAGE = 'var clamp = (x, a, b) => (x < a ? a : x > b ? b : x);' + HELP.replace(/function segSeg/, 'window.segSeg = function segSeg').replace(/function lineSide/, 'window.lineSide = function lineSide') + `;(${(secs, seed) => {
  const B = window.__battle; window.__duel.setMode('battle'); if (window.__seed) window.__seed(seed); B.newBattle(60);
  const M = B.model, h = M.height, bodyR = 0.125 * h, y0 = 0.22 * h, y1 = 0.95 * h;
  const blade = (u, H, P) => {
    const a = u.anim, hh = [0, 0, 0], pp = [0, 0, 0], wa = a.blend, wd = a.prev2 ? (1 - wa) * a.r2 : 0, wb = 1 - wa - wd;
    M.bladeAdd(a.clip, a.t, wa, hh, pp); if (wb > 1e-4 && a.prev) M.bladeAdd(a.prev, a.pt, wb, hh, pp); if (wd > 1e-4) M.bladeAdd(a.prev2, a.pt2, wd, hh, pp);
    const cs = Math.cos(u.yaw), sn = Math.sin(u.yaw), s = u.scale, w = (m, o) => { o[0] = u.x + (cs * m[0] + sn * m[2]) * s; o[1] = u.y + m[1] * s; o[2] = u.z + (-sn * m[0] + cs * m[2]) * s; };
    w(hh, H); w(pp, P);
  };
  const ss = (p1, q1, p2, q2) => { const cA = [0, 0, 0], cB = [0, 0, 0]; const r = segSeg(p1, q1, p2, q2, cA, cB); return { d: r.d, s: r.s, t: r.t }; };
  const A0 = [0, 0, 0], A1 = [0, 0, 0], B0 = [0, 0, 0], B1 = [0, 0, 0];
  const recs = new Map();   // attacker act object -> record
  const done = [];
  let pending = [];
  const isNew = !!B.contacts;
  if (isNew) B.onContact = (kind, u, t) => { if (kind === 'blade') pending.push([u, t]); };
  else { const r0 = B.resolve.bind(B); B.resolve = (u) => { const t = u.act && u.act.target, b = B.stats.blocks + B.stats.parries; r0(u); if (t && B.stats.blocks + B.stats.parries > b) pending.push([u, t]); }; }
  const gaps = [];
  let bodyPen = 0, attacks = 0, corpseIn = 0, liveFrames = 0, overlap = 0, pairFrames = 0, guardCross = 0, dead = [];
  const lie = M.clip('fall').lie || [0, 0, 0, 1.2];
  const step0 = B.step.bind(B);
  B.step = (dt) => {
    step0(dt);
    for (const [u, t] of pending) { blade(u, A0, A1); blade(t, B0, B1); const r = ss(A0, A1, B0, B1); gaps.push(r.d); const rec = [...recs.values()].find((x) => x.u === u && x.t === t && !x.out); if (rec) { rec.out = 'guard'; rec.end = B.simT + 0.35; } }
    pending = [];
    for (const u of B.units) {
      if (!u.alive || u.gone) continue;
      const a = u.act;
      if (a && a.kind === 'attack' && a.target && !recs.has(a)) { recs.set(a, { u, t: a.target, pv: null, cross: false, pen: 0, out: null, end: 1e9 }); attacks++; }
    }
    for (const [a, r] of recs) {
      const { u, t } = r;
      if (!u.alive || !t.alive || B.simT > r.end || (!r.out && u.act !== a && !(u.act && u.act.kind === 'recoil'))) { if (!r.out && u.act !== a) r.end = Math.min(r.end, B.simT + 0.35); if (B.simT > r.end || !u.alive || !t.alive) { recs.delete(a); done.push(r); continue; } }
      blade(u, A0, A1); blade(t, B0, B1);
      const q = ss(A0, A1, B0, B1), v = lineSide(A0, A1, B0, B1), inside = q.s > 0.02 && q.s < 0.995 && q.t > 0.02 && q.t < 0.995;
      if (r.pv != null && inside && Math.abs(v) > 0.012 && Math.sign(v) !== Math.sign(r.pv)) { if (!r.cross) r.crossWhen = (r.out ? 'post:' + (u.act ? u.act.kind : '-') + '/' + (t.act ? t.act.kind : '-') : 'pre:' + (t.act ? t.act.kind : '-')); r.cross = true; }
      if (Math.abs(v) > 0.012) r.pv = v;
      const c = ss(A0, A1, [t.x, t.y + y0 * t.scale, t.z], [t.x, t.y + y1 * t.scale, t.z]);
      if (c.s > 0.15 && bodyR * t.scale - c.d > r.pen) { r.pen = bodyR * t.scale - c.d; r.penWhen = (u.act === a ? 'atk' + (u.anim.t < a.armT ? '<arm' : '') : u.act ? u.act.kind : '-') + '/' + (t.act ? t.act.kind : '-'); }
    }
    // engaged foes not in a blow: blades passing through each other
    for (const u of B.units) {
      if (!u.alive || u.gone) continue;
      const t = u.target; if (!t || !t.alive) continue;
      pairFrames++;
      blade(u, A0, A1); blade(t, B0, B1);
      const q = ss(A0, A1, B0, B1), v = lineSide(A0, A1, B0, B1), inside = q.s > 0.02 && q.s < 0.995 && q.t > 0.02 && q.t < 0.995;
      if (u._pt !== t) u._pv = null;
      if (u._pv != null && inside && Math.abs(v) > 0.012 && Math.sign(v) !== Math.sign(u._pv)) guardCross++;
      if (Math.abs(v) > 0.012) u._pv = v; u._pt = t;
    }
    for (const u of B.units) if (!u.alive && !dead.includes(u)) dead.push(u);
    for (const u of B.units) {
      if (!u.alive || u.gone) continue; liveFrames++;
      for (const b of dead) {
        if (Math.abs(b.x - u.x) > 2 || Math.abs(b.z - u.z) > 2 || b.deadT < 1.0) continue;
        const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), s = b.scale;
        const ax = b.x + (cs * lie[0] + sn * lie[1]) * s, az = b.z + (-sn * lie[0] + cs * lie[1]) * s, bx = b.x + (cs * lie[2] + sn * lie[3]) * s, bz = b.z + (-sn * lie[2] + cs * lie[3]) * s;
        const ex = bx - ax, ez = bz - az, w = Math.max(0, Math.min(1, ((u.x - ax) * ex + (u.z - az) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(u.x - ax - ex * w, u.z - az - ez * w) < 0.2 + 0.1) { corpseIn++; break; }
      }
      for (const o of B.units) if (o.i > u.i && o.alive && !o.gone && Math.abs(o.x - u.x) < 0.5 && Math.hypot(o.x - u.x, o.z - u.z) < 0.45) overlap++;
    }
  };
  const t0 = performance.now();
  for (let t = 0; t < secs; t += 1 / 30) B.frame(1 / 30);
  for (const r of recs.values()) done.push(r);
  const g = done.filter((r) => r.out === 'guard');
  return {
    version: isNew ? 'new' : 'old', simT: B.simT.toFixed(1), stats: B.stats,
    guardedBlows: gaps.length, gapOver8cm: gaps.filter((x) => x > 0.08).length, gapMedianCm: (gaps.sort((a, b) => a - b)[gaps.length >> 1] * 100).toFixed(1),
    guardedCrossed: g.filter((r) => r.cross).length, crossWhen: g.filter((r) => r.cross).map((r) => r.crossWhen).reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {}), penKinds: done.filter((r) => r.pen > 0.05).map((r) => (r.out || 'x') + ':' + r.penWhen).reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {}),
    bad: gaps.length ? `${g.filter((r) => r.cross).length + gaps.filter((x) => x > 0.08).length}/${gaps.length}` : '-',
    attacks, attacksCrossingFoeBlade: done.filter((r) => r.cross).length, bladeDeeperThan5cmInBody: done.filter((r) => r.pen > 0.05).length,
    guardPassThroughPerPairMin: (guardCross / Math.max(1, pairFrames / 30 / 60)).toFixed(2),
    liveFramesInCorpse: `${corpseIn}/${liveFrames}`, bodyOverlapPairFrames: overlap, dropW: B.dropW || 0, stall: B.nStall || 0, ms: (performance.now() - t0).toFixed(0),
  };
}})(${secs}, ${seed})`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ path: path.join(ARMOR, 'site', u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__battle', null, { timeout: 120000 });
  console.log(JSON.stringify(await p.evaluate(PAGE), null, 1));
  if (errs.length) console.log(errs.join('\n'));
  await b.close();
})();
