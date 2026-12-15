// PROTOTYPE - NOT FOR PRODUCTION
// node impale_test.js <outdir>: scripted point attacks on a still knight, with and without the
// plate over the spot. Prints the record line, damage and whether it impaled; shoots the moment.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const outdir = process.argv[2] || path.join(ARMOR, 'out/impale');
const BARE = "for(const k in B.armor){B.armor[k].hp=0;B.armor[k].broken=true;}";
const CASES = [
  ['chest, all plate intact', "", "new Thrust('thrust',1,B.toWorld(v3(0,1.1,0.1)),{zone:'torso'})"],
  ['chest, bare', BARE, "new Thrust('thrust',1,B.toWorld(v3(0,1.1,0.1)),{zone:'torso'})"],
  ['belly, bare', BARE, "new Thrust('thrust',1,B.toWorld(v3(0,0.92,0.1)),{zone:'torso'})"],
  ['thigh, bare', BARE, "new Thrust('thrust',1,B.toWorld(v3(0.08,0.55,0.08)),{zone:'leg'})"],
  ['neck, bare', BARE, "new Thrust('thrust',1,B.toWorld(v3(0,1.3,0.05)),{zone:'head'})"],
  ['half-sword at visor', "", "new Thrust('half',1,B.toWorld(v3(0,1.43,0.095)),{zone:'visor'})"],
  ['zornhau cut, chest bare', BARE, "new Cut('zorn',1,B.toWorld(v3(0,1.2,0)),{zone:'torso'})"],
];
(async () => {
  fs.mkdirSync(outdir, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 520, height: 420 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.bout', null, { timeout: 120000 });
  await p.addStyleTag({ content: '#hud,#ticker,#banner,#duelPanel,#armorPanel,header,nav,.panel{display:none!important}' });
  let k = 0;
  for (const [label, prep, act] of CASES) {
    const r = await p.evaluate(([prep, act]) => {
      Object.assign(window, window.__k);
      const a = window.__duel, [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true;
      a.combat.reset(A); a.combat.reset(B); for(const k in B.armor){B.armor[k].hp=B.armor[k].max;B.armor[k].broken=false;} a.combat.__off = false;
      window.__seed(4242);
      for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.lookOverride = null; f.noAutoStep = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
      A.place(0, -0.62, 0, 'l'); B.place(0, 0.62, Math.PI, 'l');
      A.setGuard('pflug', 1); A.pose = guardPose('pflug', 1); B.setGuard('tag', 1); B.pose = guardPose('tag', 1);
      A.stamina = B.stamina = 100; B.hp = 300;
      for (let i = 0; i < 60; i++) a.step(1 / 90);
      eval(prep); (a.focus||a).lastBlow = null;
      const hp0 = B.hp; window.__impale.log = []; A.begin(eval(act));
      let at = -1;
      for (let i = 0; i < 160; i++) { a.step(1 / 90); if (at < 0 && (a.focus||a).lastBlow) at = i; if (at >= 0 && i >= at + 8) break; }
      const L = (a.focus||a).lastBlow;
      const c = A.root.clone().lerp(B.root, 0.5); c.y = 0.95;
      const ax = B.root.clone().sub(A.root).setY(0).normalize(), n = new THREE.Vector3(-ax.z, 0, ax.x);
      a.cam.position.copy(c).addScaledVector(n, -2.6).addScaledVector(ax, -0.4).setY(1.25); a.cam.fov = 32;
      a.ctl.target.copy(c); a.cam.updateProjectionMatrix(); if (a.director) a.director.hold = true; a.ctl.update();
      return { log: window.__impale.log, line: L ? L.line : '(no hit)', dmg: +(hp0 - B.hp).toFixed(1), impale: L && L.impale ? { zone: L.impale.zone, depth: +L.impale.depth.toFixed(3), through: L.impale.through, extra: +L.impale.dmg.toFixed(1), hold: +L.impale.hold.toFixed(2) } : null, B: B.action ? B.action.name + '/' + B.action.phase + (B.action.impaled ? '/impaled' : '') : 'idle' };
    }, [prep, act]);
    await p.waitForTimeout(60);
    await p.locator('#cv').screenshot({ path: path.join(outdir, `case${k}.png`) });
    console.log(`${label.padEnd(28)} ${JSON.stringify(r)}`);
    k++;
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
