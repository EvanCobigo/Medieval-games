// PROTOTYPE - NOT FOR PRODUCTION
// node blade_body.js <seconds> [seed]  -- headless duel; how often either sword (sampled crossguard -> tip,
// centreline) sits >1 cm inside the OPPONENT's body volume (armoured torso hull + helm, thigh and arm capsules:
// the same volume rig.bladeSelf uses), split by the attacker's action/phase. Genuine impales are excluded.
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '1'] = process.argv;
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
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto('http://site.local/?seed=' + seed);
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const res = await p.evaluate((secs) => {
    const a = window.__duel; a.S.paused = true;
    const N = Math.round(+secs * 90), dt = 1 / 90, LIM = 0.01;
    const V = () => new THREE.Vector3();
    const stat = {}, worst = []; let impEx = 0;
    const bump = (k, v) => { const e = stat[k] || (stat[k] = { n: 0, hit: 0, max: 0 }); e.n++; if (v > LIM) e.hit++; e.max = Math.max(e.max, v); };
    const key = (f) => f.action ? f.action.name + (f.action.kind ? ':' + f.action.kind : '') + '/' + f.action.phase : 'idle';
    const pm = V(), c = V(), D = V(), qy = new THREE.Quaternion(), AYv = new THREE.Vector3(0, 1, 0);
    // deepest centreline sample of f's sword inside o's body (m, + inside) and the part
    const depthIn = (f, o) => {
      const W = f.swordW, r = o.rig; let best = -1, part = '';
      const caps = r.selfCaps();
      for (let y = 0; y <= 0.72 + 1e-6; y += 0.02) {
        o.toModel(pm.copy(W.base).addScaledVector(W.dir, y), pm);
        if (r.hull.length) { const d = -r.torsoSD(pm); if (d > best) { best = d; part = 'torso'; } }
        if (r.bodySD) { const d = -r.bodySD(pm); if (d > best) { best = d; part = 'body'; } }
        for (const C of caps) {
          THREE.Vector3.prototype.copy.call(c, C.a);
          const ab = C.b.clone().sub(C.a), L2 = ab.lengthSq(), t = L2 > 1e-9 ? Math.max(0, Math.min(1, pm.clone().sub(C.a).dot(ab) / L2)) : 0;
          c.copy(C.a).addScaledVector(ab, t);
          const d = C.r - pm.distanceTo(c); if (d > best) { best = d; part = C.k; }
        }
      }
      return { d: best, part };
    };
    for (let i = 0; i < N; i++) {
      a.step(dt);
      const fs = a.fighters;
      fs.forEach((f, k) => {
        const o = fs[1 - k];
        if (!f.rig.hull || !o.rig.hull) return;
        const imp = (o.action && o.action.impaled) || (f.action && f.action.impaling);
        const { d, part } = depthIn(f, o);
        if (imp) { if (d > LIM) impEx++; return; }
        const K = key(f), v = Math.max(0, d);
        bump('ALL', v); bump('ACT ' + K, v); if (d > LIM) bump('PART ' + part, v);
        if (d > 0.03 && worst.length < 30 && i % 5 === 0) worst.push(`${a.simT.toFixed(2)} ${f.name} ${K} into ${part} ${(d * 100).toFixed(1)}cm bc=${f.bodyContact ? JSON.stringify({d: +f.bodyContact.depth.toFixed(3), a: +f.bodyContact.after.toFixed(3), p: f.bodyContact.part}) : '-'} body=${!!f.body} kin=${f.kinInit}`);
      });
    }
    const tal = a.combat && a.combat.app && a.combat.app.talk;
    return { stat, worst, impEx, fights: a.fighters.map((f) => f.stats) };
  }, secs);
  const e = res.stat.ALL || { n: 0, hit: 0, max: 0 };
  console.log(`ALL sword-in-opponent >1cm: ${(100 * e.hit / Math.max(1, e.n)).toFixed(2)}% of ${e.n} fighter-frames, worst ${(e.max * 100).toFixed(1)} cm  (impale frames excluded: ${res.impEx})`);
  console.log(Object.entries(res.stat).filter(([k, s]) => k !== 'ALL' && s.hit > 0).sort((x, y) => y[1].hit - x[1].hit)
    .map(([k, s]) => `${k.padEnd(34)} frames ${String(s.n).padStart(6)}  bad ${(100 * s.hit / s.n).toFixed(1).padStart(5)}%  (${(100 * s.hit / Math.max(1, e.n)).toFixed(2)}% of all)  max ${(s.max * 100).toFixed(1)}cm`).join('\n'));
  console.log('--- worst'); console.log(res.worst.join('\n'));
  console.log('stats', JSON.stringify(res.fights));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
