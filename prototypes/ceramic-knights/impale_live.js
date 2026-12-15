// PROTOTYPE - NOT FOR PRODUCTION
// node impale_test.js <outdir>: live AI fights with broken plate, with and without the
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
  const want = +(process.argv[3] || 4);
  const res = [];
  for (let k = 0; k < want; k++) {
    const r = await p.evaluate(([k]) => {
      const a = window.__duel, P = a.focus, [A, B] = P.fighters; a.S.paused = true;
      window.__impale.log = null;
      for (let tries = 0; tries < 40 * 90 * 4; tries++) {
        if (tries % 300 === 0) for (const f of [A, B]) for (const n in f.armor) if (!/helmet/.test(n) || k % 2) { f.armor[n].hp = 0; f.armor[n].broken = true; }
        const L0 = P.lastBlow; a.step(1 / 90);
        const L = P.lastBlow;
        if (L && L !== L0 && L.impale) {
          for (let i = 0; i < 10; i++) a.step(1 / 90);
          const c = L.f.root.clone().lerp(L.D.root, 0.5); c.y = 1.0;
          const ax = L.D.root.clone().sub(L.f.root).setY(0).normalize(), n = new THREE.Vector3(-ax.z, 0, ax.x);
          a.cam.position.copy(c).addScaledVector(n, -2.5).addScaledVector(ax, -0.3).setY(1.3); a.cam.fov = 32;
          a.ctl.target.copy(c); a.cam.updateProjectionMatrix(); if (a.director) a.director.hold = true; a.ctl.update();
          const I = L.impale;
          return { line: L.line, zone: I.zone, depth: +I.depth.toFixed(3), through: I.through, extra: +I.dmg.toFixed(1), hold: +I.hold.toFixed(2), D: L.D.action ? L.D.action.name + '/' + L.D.action.phase : 'idle', t: +P.simT.toFixed(1) };
        }
      }
      return null;
    }, [k]);
    await p.waitForTimeout(80);
    await p.locator('#cv').screenshot({ path: path.join(outdir, `live${k}.png`) });
    console.log(JSON.stringify(r));
    if (!r) break;
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
