// PROTOTYPE - NOT FOR PRODUCTION
// node r1_strip.js <outdir> <name> <setupJS> [frames=36] [every=3] [views=side,rts]
// Runs a scripted technique on knight A (Aurel) against a still B and saves a frame strip per view
// (side: square to the line; rts: ~55 deg down from above-behind-side) as contact sheets.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , outdir, name, setup, nF = '36', every = '3', views = 'side,rts'] = process.argv;
(async () => {
  fs.mkdirSync(outdir, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 420, height: 360 } });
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
  await p.addStyleTag({ content: '#hud,#ticker,#banner,#duelPanel,#armorPanel,header,nav,.panel{display:none!important}' });
  const V = views.split(',');
  for (const view of V) {
    await p.evaluate(([setup, view]) => {
      Object.assign(window, window.__k);
      const a = window.__duel, [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true; a.combat.__off = true;
      window.__SEED = 4242; window.__seed(4242);
      for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.lookOverride = null; f.noAutoStep = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
      A.place(0, -0.875, 0, 'l'); B.place(0, 0.875, Math.PI, 'l');
      A.setGuard('pflug', 1); A.pose = guardPose('pflug', 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
      A.stamina = B.stamina = 100;
      window.__S = { A, B, a };
      eval(setup.split('||')[0]);   // before: e.g. a guard
      for (let i = 0; i < 60; i++) a.step(1 / 90);
      eval(setup.split('||')[1] || '');  // the action
      const c = A.root.clone().lerp(B.root, 0.3); c.y = 0.9;
      const ax = B.root.clone().sub(A.root).setY(0).normalize(), n = new THREE.Vector3(-ax.z, 0, ax.x);
      if (view === 'side') { a.cam.position.copy(c).addScaledVector(n, -3.2).setY(1.0); a.cam.fov = 32; }
      else { a.cam.position.copy(c).addScaledVector(n, -2.0).addScaledVector(ax, -1.2).setY(1.0 + 3.2); a.cam.fov = 30; }
      a.ctl.target.copy(c); a.cam.updateProjectionMatrix(); if (a.director) a.director.hold = true; a.ctl.update();
    }, [setup, view]);
    for (let i = 0; i < +nF; i++) {
      await p.evaluate((ev) => { const a = window.__duel; for (let k = 0; k < ev; k++) a.step(1 / 90); a.ctl.update(); }, +every);
      await p.waitForTimeout(40);
      const info = await p.evaluate(() => { const A = window.__duel.fighters[0]; return A.action ? A.action.name + '/' + A.action.phase : 'idle'; });
      await p.locator('#cv').screenshot({ path: path.join(outdir, `${name}_${view}_${String(i).padStart(3, '0')}.png`) });
      if (i === 0 || i === +nF - 1) console.log(view, i, info);
    }
    cp.execSync(`python3 ${path.join(ARMOR, 'out/shots/sheet.py')} '${path.join(outdir, name + '_' + view + '_*.png')}' ${path.join(outdir, 'strip_' + name + '_' + view + '.png')} 6`);
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
