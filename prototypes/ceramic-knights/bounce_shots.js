// PROTOTYPE - NOT FOR PRODUCTION
// node bounce_shots.js <outDir> [seed] [maxSecs]  -- runs the duel until a cut lands on the body (not an impale),
// then screenshots the next frames: the blade stopping at the plate and rebounding.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , out = 'out/bounce', seed = '7', maxS = '60'] = process.argv;
fs.mkdirSync(out, { recursive: true });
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
  const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('http://site.local/?seed=' + seed);
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const found = await p.evaluate((maxS) => {
    const a = window.__duel; a.S.paused = true;
    for (let i = 0; i < maxS * 90; i++) {
      a.step(1 / 90);
      for (const f of a.fighters) { const x = f.action; if (x && x.name === 'cut' && x.bodyHit && !x.impaling && x.bodyHit.t === a.simT) { window.__bf = f; return `${a.simT.toFixed(2)} ${f.name} ${x.kind}`; } }
    }
    return null;
  }, +maxS);
  console.log('cut landed:', found);
  if (found) for (let k = 0; k < 10; k++) {
    const info = await p.evaluate((k) => {
      const a = window.__duel, f = window.__bf, o = f.opp;
      if (k > 0) for (let i = 0; i < 2; i++) a.step(1 / 90);
      const c = f.root.clone().lerp(o.root, 0.5).setY(1.15), d = o.root.clone().sub(f.root).setY(0).normalize();
      const side = new THREE.Vector3(-d.z, 0, d.x);
      a.cam.position.copy(c).addScaledVector(side, 2.6).add(new THREE.Vector3(0, 0.35, 0)); a.ctl.target.copy(c); a.cam.fov = 30; a.cam.updateProjectionMatrix();
      if (a.director) a.director.hold = true; a.ctl.update(); a.render ? a.render() : 0;
      const x = f.action, bc = f.bodyContact;
      return `${a.simT.toFixed(3)} ${x ? x.name + ':' + x.kind + '/' + x.phase : 'idle'} stopped=${x && x.stopped} contact=${bc ? (bc.depth * 100).toFixed(1) + 'cm ' + bc.part + (bc.bounce ? ' BOUNCE' : '') : '-'}`;
    }, k);
    await p.waitForTimeout(250);
    const fn = path.join(out, `bounce-${String(k).padStart(2, '0')}.png`); await p.screenshot({ path: fn });
    console.log(fn, info);
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
