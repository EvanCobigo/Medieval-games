// PROTOTYPE - NOT FOR PRODUCTION
// node cut_shots.js <outdir> [cuts=zorn,ober,unter] [W=360]
// Frame sequence of each cut (knight A, combat off) from front and side: every
// STEP frames (90 Hz) from the cut's start to 0.3 s after it ends, one PNG per
// frame and view, plus a contact sheet per cut and view (seq_<cut>_<view>.png,
// needs python3 + PIL) labelled with the frame and phase.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , outdir, cutsArg = 'zorn,ober,unter', W = '360'] = process.argv;
const STEP = +(process.env.STEP || 6), H = Math.round(+W * 0.9);
(async () => {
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
  await p.addStyleTag({ content: '#hud,#ticker,#banner,#duelPanel,#armorPanel,header,nav,.panel{display:none!important}' });
  await p.evaluate(() => {
    Object.assign(window, window.__k);
    const a = window.__duel;
    window.__cs = {
      reset(guard) {
        const [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true; a.combat.__off = true;
        window.__SEED = 4242; window.__seed && window.__seed(4242);
        for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.lookOverride = null; f.noAutoStep = false; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
        A.place(0, -0.875, 0, 'l'); B.place(0, 0.875, Math.PI, 'l');
        A.setGuard(guard, 1); A.pose = guardPose(guard, 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
        A.stamina = B.stamina = 100;
        for (let i = 0; i < 90; i++) a.step(1 / 90);
      },
      begin(k) { const [A, B] = a.fighters; this.act = new Cut(k, 1, B.toWorld(new THREE.Vector3(0, k === 'unter' ? 0.7 : 1.43, 0)), { zone: k === 'unter' ? 'thigh' : 'head' }); A.begin(this.act); },
      step(n) { for (let i = 0; i < n; i++) a.step(1 / 90); const A = a.fighters[0]; return A.action === this.act ? this.act.phase : 'idle'; },
      view(v) {
        const [A, B] = a.fighters;
        const ax = B.root.clone().sub(A.root).setY(0).normalize(), n = new THREE.Vector3(-ax.z, 0, ax.x);
        const c = A.root.clone(); c.y = 1.05; c.addScaledVector(ax, 0.25);
        B.group.visible = v !== 'front';
        if (v === 'front') { a.cam.position.copy(c).addScaledVector(ax, 3.4).setY(1.3); a.cam.fov = 34; }
        else { a.cam.position.copy(c).addScaledVector(n, -3.4).setY(1.1); a.cam.fov = 34; }
        a.ctl.target.copy(c); a.cam.updateProjectionMatrix(); if (a.director) a.director.hold = true; a.ctl.update();
      },
    };
  });
  for (const k of cutsArg.split(',')) {
    const guard = k === 'unter' ? 'alber' : 'tag';
    await p.evaluate((g) => __cs.reset(g), guard);
    await p.evaluate((k) => __cs.begin(k), k);
    let fr = 0, idleN = 0; const shots = { front: [], side: [] };
    while (fr < 240) {
      const ph = await p.evaluate((n) => __cs.step(n), fr === 0 ? 1 : STEP); fr += fr === 0 ? 1 : STEP;
      for (const v of ['front', 'side']) {
        await p.evaluate((v) => __cs.view(v), v); await p.waitForTimeout(30);
        const f = path.join(outdir, `${k}_${String(fr).padStart(3, '0')}_${ph}_${v}.png`);
        await p.locator('#cv').screenshot({ path: f }); shots[v].push(f);
      }
      if (ph === 'idle' && ++idleN > Math.ceil(27 / STEP)) break;
    }
    for (const v of ['front', 'side']) {
      const py = `import sys\nfrom PIL import Image, ImageDraw\nfs=sys.argv[2:]\nims=[Image.open(f) for f in fs]\nw,h=ims[0].size\nc=8\nr=(len(ims)+c-1)//c\nS=Image.new('RGB',(w*c,h*r),'white')\nfor i,(f,im) in enumerate(zip(fs,ims)):\n  S.paste(im,((i%c)*w,(i//c)*h)); d=ImageDraw.Draw(S); d.text(((i%c)*w+4,(i//c)*h+4),'_'.join(f.split('/')[-1].split('_')[1:3]),fill='black')\nS.save(sys.argv[1])\n`;
      fs.writeFileSync(path.join(outdir, '_sheet.py'), py);
      try { cp.execFileSync('python3', [path.join(outdir, '_sheet.py'), path.join(outdir, `seq_${k}_${v}.png`), ...shots[v]]); } catch (e) { console.error('sheet', e.message); }
    }
    console.log(k, 'frames', fr);
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
