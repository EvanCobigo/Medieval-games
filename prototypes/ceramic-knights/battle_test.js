// PROTOTYPE - NOT FOR PRODUCTION
// node battle_test.js <perf|shots|leak|all> [modelDir]
// Serves out/battle/index.html (python3 battle_build.py), the knight from modelDir (default site/),
// and injects out/battle/clips.json as window.__battleClips (the b_* clips, until they are in the GLB).
// Headless Chromium draws with software GL: judge by draw calls, triangles and CPU ms, not FPS.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , cmd = 'all', modelDir = path.join(ARMOR, 'site')] = process.argv;
const OUT = path.join(ARMOR, 'out', 'battle', process.env.TAG || path.basename(path.dirname(path.resolve(modelDir))));
fs.mkdirSync(OUT, { recursive: true });
const CLIPS = fs.existsSync(path.join(ARMOR, 'out', 'battle', 'clips.json')) ? fs.readFileSync(path.join(ARMOR, 'out', 'battle', 'clips.json'), 'utf8') : '[]';

async function open(b, vp, opts = {}) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: opts.dpr || 1 });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: u.pathname === '/' ? path.join(ARMOR, 'out', 'battle', 'index.html') : path.join(modelDir, u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.addInitScript(`window.__battleClips = (${CLIPS}).clips || (${CLIPS});`);
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__battle', null, { timeout: 120000 });
  p.errs = errs;
  return p;
}
// run the battle forward s seconds (sim + instances + camera, no GL), in one go
const advance = (p, s, dt = 1 / 30) => p.evaluate(([s, dt]) => { const B = window.__battle; for (let t = 0; t < s; t += dt) B.frame(dt); return B.phase; }, [s, dt]);
const settle = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function perf(b) {
  const p = await open(b, { width: 1280, height: 900 });
  const enter = await p.evaluate(() => { const t0 = performance.now(); window.__duel.setMode('battle'); return performance.now() - t0; });
  const info = await p.evaluate(() => { const M = window.__battle.model; return { bakeMs: M.ms.toFixed(0), tris: M.tris, verts: M.verts, palette: M.pal.length, tex: `${M.texW}x${M.texH}`, texMB: (M.texW * M.texH * 16 / 1048576).toFixed(2), clips: M.clips.map((c) => `${c.name}:${c.n}${c.loop ? 'L' : ''} imp${c.impact}`).join(' ') }; });
  console.log('enter battle ms', enter.toFixed(0), JSON.stringify(info));
  const rows = [];
  for (const N of [20, 60, 120, 200]) {
    const r = await p.evaluate((N) => {
      const app = window.__duel, B = window.__battle; B.paused = false; B.slow = false;
      B.newBattle(N);
      const dt = 1 / 60, times = [], phases = {};
      // time every frame of a whole battle (up to 90 s): sim + instance upload + camera + hud
      for (let f = 0; f < 90 * 60 && B.phase !== 'over'; f++) {
        const t0 = performance.now(); B.frame(dt); times.push(performance.now() - t0);
        phases[B.phase] = (phases[B.phase] || 0) + 1;
      }
      const tEnd = B.simT;
      for (let f = 0; f < 120; f++) B.frame(dt);
      times.sort((a, b) => a - b);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      // one GL frame for the counts (software GL: its time is not a measure)
      const t1 = performance.now(); app.R.render(app.scene, app.cam); const gl = performance.now() - t1;
      const I = app.R.info.render;
      return { N, frames: times.length, simT: tEnd.toFixed(1), avg: avg.toFixed(3), p95: times[Math.floor(times.length * 0.95)].toFixed(3), max: times[times.length - 1].toFixed(2),
        calls: I.calls, tris: I.triangles, glMs: gl.toFixed(1), result: B.result ? `${B.result.w ? 'Vesper' : 'Aurel'} ${B.result.standing}/${N / 2}` : B.phase, stats: JSON.stringify(B.stats) };
    }, N);
    rows.push(r); console.log(JSON.stringify(r));
  }
  // the duel scene alone, for comparison of draw calls
  const duel = await p.evaluate(() => { const app = window.__duel; app.setMode('duel'); app.R.render(app.scene, app.cam); const I = app.R.info.render; return { calls: I.calls, tris: I.triangles }; });
  console.log('duel view', JSON.stringify(duel));
  fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify({ enter, info, rows, duel }, null, 1));
  console.log(p.errs.length ? p.errs.join('\n') : 'no page errors');
  await p.close();
}

async function shots(b) {
  const p = await open(b, { width: 1280, height: 900 });
  const shot = async (name) => { await settle(p); await p.screenshot({ path: path.join(OUT, name) }); console.log('shot', path.join(OUT, name)); };
  await p.evaluate(() => { window.__duel.setMode('battle'); window.__battle.newBattle(60); });
  await advance(p, 1.0); await p.evaluate(() => (window.__battle.paused = true)); await shot('b60_form.png');
  await p.evaluate(() => (window.__battle.paused = false)); console.log('phase', await advance(p, 11)); await p.evaluate(() => (window.__battle.paused = true));
  await shot('b60_melee.png');
  // close: zoom on the busiest pair
  await p.evaluate(() => {
    const B = window.__battle; let best = null, bn = -1;
    for (const u of B.units) if (u.alive && u.target) { let n = 0; B.near(u.x, u.z, 3, (o) => { if (o.alive && o.target) n++; }); if (n > bn) { bn = n; best = u; } }
    B.setFollow(false); B.userZoom = true;
    if (best) { B.cam.tfx = B.cam.fx = (best.x + best.target.x) / 2; B.cam.tfz = B.cam.fz = (best.z + best.target.z) / 2; }
    B.cam.tdist = B.cam.dist = 7.5; B.cam.pitch = 0.62; B.paused = false;
  });
  await advance(p, 0.5); await p.evaluate(() => (window.__battle.paused = true)); await shot('b60_close.png');
  await p.evaluate(() => { const B = window.__battle; B.cam.pitch = 0.96; B.cam.head = Math.PI + 0.75; B.setFollow(true); B.userZoom = false; B.paused = false; });
  console.log('phase', await advance(p, 120)); await advance(p, 2.5);
  await shot('b60_result.png');
  await p.evaluate(() => { const B = window.__battle; B.newBattle(200); B.paused = false; });
  console.log('phase', await advance(p, 13)); await p.evaluate(() => (window.__battle.paused = true));
  await shot('b200_melee.png');
  await p.evaluate(() => { const B = window.__battle; B.paused = false; });
  console.log('phase', await advance(p, 120)); await advance(p, 2.5); await shot('b200_result.png');
  console.log(p.errs.length ? p.errs.join('\n') : 'no page errors');
  await p.close();
  const m = await open(b, { width: 390, height: 844 }, { dpr: 1 });
  await m.evaluate(() => { window.__duel.setMode('battle'); window.__battle.newBattle(60); });
  await advance(m, 12); await m.evaluate(() => (window.__battle.paused = true)); await settle(m);
  await m.screenshot({ path: path.join(OUT, 'b60_mobile.png'), fullPage: true }); console.log('shot', path.join(OUT, 'b60_mobile.png'));
  console.log(m.errs.length ? m.errs.join('\n') : 'no page errors (mobile)');
  await m.close();
}

async function diag(b) {
  const p = await open(b, { width: 900, height: 600 });
  for (const N of [60, 200]) {
    const out = await p.evaluate((N) => {
      const B = window.__battle; window.__duel.setMode('battle'); B.newBattle(N); const rows = [];
      for (let t = 0; t <= 60; t += 1 / 30) {
        B.frame(1 / 30);
        if (Math.abs(t % 5) < 1 / 30) {
          const c = { tgt: 0, wait: 0, march: 0, act: 0, dead: 0, flee: 0, gone: 0 }, acts = {};
          for (const u of B.units) { if (u.gone) c.gone++; else if (!u.alive) c.dead++; else if (u.flee) c.flee++; else if (u.act) { c.act++; acts[u.act.kind] = (acts[u.act.kind] || 0) + 1; } else if (u.target) c.tgt++; else if (u.wait) c.wait++; else c.march++; }
          let dmin = 9; for (const u of B.units) if (u.alive && u.target) dmin = Math.min(dmin, Math.hypot(u.x - u.target.x, u.z - u.target.z));
          rows.push(`${t.toFixed(0)}s ${B.phase} ${JSON.stringify(c)} ${JSON.stringify(acts)} hits ${B.stats.hits} zA ${B.cen[0][1].toFixed(1)} zV ${B.cen[1][1].toFixed(1)}`);
        }
      }
      return rows;
    }, N);
    console.log(N + '\n' + out.join('\n'));
  }
  console.log(p.errs.length ? p.errs.join('\n') : 'no page errors');
  await p.close();
}
async function leak(b) {
  const p = await open(b, { width: 1000, height: 700 });
  const mem = () => p.evaluate(() => { const a = window.__duel; a.R.render(a.scene, a.cam); const m = a.R.info.memory, pr = a.R.info.programs; return `geo ${m.geometries} tex ${m.textures} programs ${pr ? pr.length : '?'} scene ${a.scene.children.length}`; });
  // build the armor viewer once first, so its one-time meshes are not counted as the battle's
  await p.evaluate(() => { window.__duel.setMode('armor'); }); await settle(p); await p.evaluate(() => { window.__duel.setMode('duel'); }); await settle(p);
  console.log('duel start      ', await mem(), 'ctl', await p.evaluate(() => window.__duel.ctl.enabled));
  await p.evaluate(() => { window.__duel.setMode('battle'); window.__battle.newBattle(120); }); await advance(p, 5);
  console.log('battle first    ', await mem());
  for (let i = 0; i < 6; i++) {
    await p.evaluate((i) => { const a = window.__duel; a.setMode(i % 2 ? 'armor' : 'duel'); }, i); await settle(p);
    await p.evaluate(() => { window.__duel.setMode('battle'); window.__battle.newBattle(60 + 20 * Math.round(Math.random() * 5)); }); await advance(p, 2); await settle(p);
  }
  console.log('after 6 switches', await mem());
  await p.evaluate(() => window.__duel.setMode('duel')); await settle(p);
  const cam = await p.evaluate(() => { const a = window.__duel; return { fov: a.cam.fov, ctl: a.ctl.enabled, fog: a.scene.fog && [a.scene.fog.near, a.scene.fog.far], props: window.__battle.props.length, propsVisible: window.__battle.props.every((o) => o.visible), fighters: a.fighters.every((f) => f.group.visible), crowd: window.__battle.rend.mesh.visible }; });
  console.log('back in duel    ', await mem(), JSON.stringify(cam));
  console.log(p.errs.length ? p.errs.join('\n') : 'no page errors');
  await p.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  console.log('model', modelDir, '->', OUT);
  if (cmd === 'perf' || cmd === 'all') await perf(b);
  if (cmd === 'diag') await diag(b);
  if (cmd === 'probe') { const p = await open(b, { width: 900, height: 600 }); console.log(await p.evaluate(process.env.JS)); await p.close(); }
  if (cmd === 'leak' || cmd === 'all') await leak(b);
  if (cmd === 'shots' || cmd === 'all') await shots(b);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
