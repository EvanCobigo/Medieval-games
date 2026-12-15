// PROTOTYPE - NOT FOR PRODUCTION
// node clip_shots.js <outdir> [W=480]
// Clipping review: renders knight A (Aurel) in the guards, at wind-up / mid-strike / recovery of each
// cut and the thrust, and in a block, from front, side and an RTS-like ~55deg above-behind view.
// Every shot has two passes: `_n` normal, and `_x` x-ray where all armour is 35% transparent
// (depthWrite off) and the arm pieces + sword are drawn solid with depthTest off (left arm cyan,
// right arm yellow, sword magenta), so arms/blade inside the torso or helm show through.
// PRE='js' runs after load (a switch for a before/after pair). Writes PNGs, a contact sheet per technique (sheet_<tech>.png) and overview.png.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , outdir, W = '480'] = process.argv;
if (!outdir) { console.error('usage: node clip_shots.js <outdir> [W]'); process.exit(2); }
const H = Math.round(+W * 0.9);
// contact sheets need out/shots/sheet.py (untracked); without it only the PNGs are written
const SHEET = path.join(ARMOR, 'out/shots/sheet.py'), HAVE_SHEET = fs.existsSync(SHEET);
const GUARDS = ['tag', 'pflug', 'alber'];
const TECH = [
  ...GUARDS.map((g) => ({ name: 'guard_' + g, guard: g, act: null })),
  ...['zorn', 'ober', 'scheitel', 'mittel', 'unter'].map((k) => ({ name: 'cut_' + k, guard: k === 'unter' ? 'alber' : 'tag', act: `new Cut('${k}',1,B.toWorld(v3(0,${k === 'unter' ? 0.7 : k === 'mittel' ? 1.15 : 1.43},0)),{zone:'${k === 'unter' ? 'thigh' : k === 'mittel' ? 'torso' : 'head'}'})` })),
  { name: 'thrust_thrust', guard: 'pflug', act: `new Thrust('thrust',1,B.toWorld(v3(0,1.12,0.1)),{zone:'torso'})` },
  { name: 'thrust_visor', guard: 'pflug', act: `new Thrust('thrust',1,B.toWorld(v3(0,1.43,0.095)),{zone:'visor'})` },
  { name: 'block', guard: 'pflug', act: `new Block(null,{hold:1.2})` },
];
const VIEWS = ['front', 'side', 'rts'];
(async () => {
  const t0 = Date.now();
  fs.mkdirSync(outdir, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: +W, height: H } });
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
  if (process.env.PRE) await p.evaluate(process.env.PRE);   // e.g. PRE='SHOULDER_ROM.on = 0' for a before/after pair
  await p.addStyleTag({ content: '#hud,#ticker,#banner,#duelPanel,#armorPanel,header,nav,.panel{display:none!important}' });
  await p.evaluate(() => {
    Object.assign(window, window.__k);
    const a = window.__duel;
    window.__cs = {
      reset(guard) {
        const [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true; a.combat.__off = true;
        window.__SEED = 4242; window.__seed(4242);
        for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.lookOverride = null; f.noAutoStep = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
        A.place(0, -0.875, 0, 'l'); B.place(0, 0.875, Math.PI, 'l');
        A.setGuard(guard, 1); A.pose = guardPose(guard, 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
        A.stamina = B.stamina = 100;
        for (let i = 0; i < 90; i++) a.step(1 / 90);   // hold the guard 1 s
      },
      begin(src) { const [A, B] = a.fighters; window.A = A; window.B = B; A.begin(eval(src)); },
      step(n) { for (let i = 0; i < n; i++) a.step(1 / 90); const A = a.fighters[0]; return A.action ? A.action.name + '/' + A.action.phase : 'idle'; },
      view(v) {
        const [A, B] = a.fighters;
        const ax = B.root.clone().sub(A.root).setY(0).normalize(), n = new THREE.Vector3(-ax.z, 0, ax.x);
        const c = A.root.clone(); c.y = 1.05; c.addScaledVector(ax, 0.25);
        B.group.visible = v !== 'front';
        if (v === 'front') { a.cam.position.copy(c).addScaledVector(ax, 3.4).setY(1.3); a.cam.fov = 32; }
        else if (v === 'side') { a.cam.position.copy(c).addScaledVector(n, -3.4).setY(1.1); a.cam.fov = 32; }
        else { const d = 3.4; a.cam.position.copy(c).addScaledVector(ax, -d * Math.cos(0.96) * 0.8).addScaledVector(n, -d * Math.cos(0.96) * 0.6).setY(c.y + d * Math.sin(0.96)); a.cam.fov = 34; }
        a.ctl.target.copy(c); a.cam.updateProjectionMatrix(); if (a.director) a.director.hold = true; a.ctl.update();
      },
      xray(on) {
        const [A, B] = a.fighters;
        const saved = this._saved || (this._saved = new Map());
        if (!on) { for (const [m, s] of saved) { m.material = s.mat; m.renderOrder = s.ro; } saved.clear(); return; }
        const ARM = { pauldron_l: 0x00e5ff, rerebrace_l: 0x00e5ff, vambrace_l: 0x00e5ff, pauldron_r: 0xffee00, rerebrace_r: 0xffee00, vambrace_r: 0xffee00 };
        const ghost = (m) => { if (saved.has(m)) return; saved.set(m, { mat: m.material, ro: m.renderOrder });
          const g = (x) => { x = x.clone(); x.transparent = true; x.opacity = 0.35; x.depthWrite = false; return x; };
          m.material = Array.isArray(m.material) ? m.material.map(g) : g(m.material); };
        const solid = (m, col) => { if (saved.has(m)) return; saved.set(m, { mat: m.material, ro: m.renderOrder });
          m.material = new THREE.MeshBasicMaterial({ color: col, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }); m.renderOrder = 999; };
        for (const f of [A, B]) {
          const isA = f === A;
          for (const n in f.pieces) for (const m of f.pieces[n].meshes || []) { if (/^UCX_/.test(m.name)) continue; (isA && ARM[n]) ? solid(m, ARM[n]) : ghost(m); }
          for (const m of f.swordMeshes || []) { if (/^UCX_/.test(m.name)) continue; isA ? solid(m, 0xff00ff) : ghost(m); }
          f.group.traverse((m) => { if (m.isMesh && m.visible && !saved.has(m) && !/^UCX_/.test(m.name)) ghost(m); });
        }
      },
    };
  });
  const shots = [];
  for (const T of TECH.filter((t) => !process.env.ONLY || t.name.startsWith(process.env.ONLY))) {
    // dry run: record phase per frame to pick the moments
    await p.evaluate((g) => __cs.reset(g), T.guard);
    let moments;
    if (!T.act) moments = [['hold', 0]];
    else {
      await p.evaluate((s) => __cs.begin(s), T.act);
      const ph = []; for (let i = 0; i < 270; i++) ph.push(await p.evaluate(() => __cs.step(1)));
      const idx = (re) => ph.map((x, i) => (re.test(x) ? i : -1)).filter((i) => i >= 0);
      const mid = (a) => a[Math.floor(a.length / 2)];
      if (T.name === 'block') { const r = idx(/block/); moments = [['raise', Math.max(1, Math.round(r.length * 0.15))], ['held', mid(r)], ['recovery', r[r.length - 1] + 25]]; }
      else {
        const w = idx(/\/(wind|chamber)/), s = idx(/\/(strike|extend)/), all = idx(/^(cut|thrust)|\//);
        const sEnd = s.length ? s[s.length - 1] : all[all.length - 1];
        moments = [['1windup', w.length ? w[w.length - 1] : 5], ['2strike', s.length ? mid(s) : 20], ['3recovery', Math.min(269, sEnd + 30)]];
      }
      console.log(T.name, 'phases:', [...new Set(ph)].join(' '), 'moments:', moments.map((m) => m.join('@')).join(' '));
    }
    for (const [mn, fr] of moments) {
      await p.evaluate((g) => __cs.reset(g), T.guard);
      if (T.act) { await p.evaluate((s) => __cs.begin(s), T.act); await p.evaluate((n) => __cs.step(n + 1), fr); }
      for (const v of VIEWS) {
        await p.evaluate((v) => __cs.view(v), v);
        for (const pass of ['n', 'x']) {
          await p.evaluate((on) => __cs.xray(on), pass === 'x');
          await p.waitForTimeout(60);
          const f = path.join(outdir, `${T.name}__${mn}_${v}_${pass}.png`);
          await p.locator('#cv').screenshot({ path: f }); shots.push(f);
          await p.evaluate(() => __cs.xray(false));
        }
      }
    }
    if (HAVE_SHEET) cp.execSync(`python3 ${SHEET} '${path.join(outdir, T.name + '__*.png')}' ${path.join(outdir, 'sheet_' + T.name + '.png')} 6`);
  }
  // overview: x-ray passes only, side + front + rts per moment
  if (HAVE_SHEET) cp.execSync(`python3 ${SHEET} '${path.join(outdir, '*__*_x.png')}' ${path.join(outdir, 'overview.png')} 9`);
  console.log(shots.length, 'shots in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
