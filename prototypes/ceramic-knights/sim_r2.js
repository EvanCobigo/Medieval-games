// PROTOTYPE - NOT FOR PRODUCTION
// node sim_r2.js <secs> [seed] [counts=1,4]  -- the continuous tiled fight, headless
// For each pair count: steps every pair at 1/90 s for <secs> sim seconds and reports falls, resets,
// hits per pair, sim CPU ms per pair per 60 Hz frame (1.5 steps), then lets the page render for a
// few seconds and reads draw calls / triangles a frame. TRACE=1 records which fields of the pair
// object Fighter/Combat/Brain/FX read (window.__CTX_TRACE).
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '30', seed = '7', countsArg = '1,4'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  if (process.env.PACE) await p.addInitScript((v) => { window.__PACE = v; }, process.env.PACE);
  if (process.env.TRACE) await p.addInitScript(() => { window.__CTX_TRACE = true; });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.focus && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  if (process.env.PRE) await p.evaluate(process.env.PRE);   // e.g. PRE='HIP_ROM.on = 0' for a before/after pair
  for (const n of countsArg.split(',').map(Number)) {
    const res = await p.evaluate(([n, secs, seed]) => {
      __seed(seed); if (window.__impale) window.__impale.log = []; if (window.__PACE) window.__duel.S.pace = window.__PACE;
      const a = window.__duel; a.S.paused = true;
      a.setPairs(n); a.restart();
      const P = a.active, N = Math.round(secs * 90), out = { errs: [] };
      const r0 = P.map((q) => q.round);
      const stepMs = P.map(() => 0);
      const lastSt = P.map(() => 'fight'); let resets = P.map(() => 0);
      try {
        for (let i = 0; i < N; i++) {
          P.forEach((q, k) => {
            const t0 = performance.now(); q.step(1 / 90); stepMs[k] += performance.now() - t0;
            if (lastSt[k] !== 'fight' && q.state === 'fight') resets[k]++;
            lastSt[k] = q.state;
            for (const f of q.fighters) for (const v of [f.root.x, f.root.z, f.swordW.tip.y]) if (!isFinite(v)) throw new Error('non-finite state pair ' + k);
            for (const f of q.fighters) if (Math.hypot(f.root.x, f.root.z) > q.roam + 1e-3) throw new Error('left the tile pair ' + k);
          });
        }
      } catch (e) { out.errs.push(e.stack); }
      out.pairs = P.map((q, k) => {
        let thrown = 0, landed = 0, parried = 0, blocked = 0, bound = 0, impaled = 0;
        for (const t in q.stats) { const s = q.stats[t]; if (t === 'dodge') continue; thrown += s.thrown; landed += s.landed; parried += s.parried; blocked += s.blocked; bound += s.bound; impaled += s.impaled || 0; }
        return { k, falls: q.history.length, fallsBy: q.falls, resets: resets[k], rounds: q.round - (r0[k] - (r0[k] - 1)) , thrown, landed, parried, blocked, bound, impaled, msPerStep: stepMs[k] / N, state: q.state,
          hist: q.history.map((h) => `${h.loser} down after ${h.time.toFixed(1)}s (${h.blow})`) };
      });
      out.msPerStepAll = stepMs.reduce((s, x) => s + x, 0) / N;
      a.S.paused = false; a.S.cam = 'overhead'; a.perf.calls = 0;
      return out;
    }, [n, +secs, +seed]);
    // let it render live for a while to read draw calls
    await p.waitForTimeout(4500);
    const perf = await p.evaluate(() => window.__perf());
    await p.evaluate(() => { window.__duel.S.paused = true; });
    console.log(`=== ${n} pair(s), ${secs} s sim`);
    for (const q of res.pairs) console.log(`pair ${q.k + 1}: falls ${q.falls} (A ${q.fallsBy.aurel} / V ${q.fallsBy.vesper}) resets ${q.resets} attacks ${q.thrown} landed ${q.landed} parried ${q.parried} blocked ${q.blocked} bound ${q.bound} impaled ${q.impaled} | ${q.msPerStep.toFixed(3)} ms/step  state ${q.state}`);
    if (!process.env.QUIET) for (const q of res.pairs) for (const h of q.hist) console.log(`  p${q.k + 1}: ${h}`);
    console.log(`sim: ${res.msPerStepAll.toFixed(3)} ms per step (all pairs), ${(res.msPerStepAll / n).toFixed(3)} ms per pair per step, ${(1.5 * res.msPerStepAll / n).toFixed(3)} ms per pair per 60 Hz frame, ${(1.5 * res.msPerStepAll).toFixed(2)} ms all pairs per frame`);
    console.log(`render (live, swiftshader): ${perf.calls} draw calls, ${perf.tris} tris a frame, live sim ${perf.simMs.toFixed(2)} ms/frame (${perf.perPairMs.toFixed(2)} per pair), ${perf.fps ? perf.fps.toFixed(1) : '?'} fps`);
    if (res.errs.length) console.log(res.errs.join('\n'));
  }
  if (process.env.TRACE) console.log('ctx reads:', JSON.stringify(await p.evaluate(() => window.__ctxReads)));
  if (process.env.IMPLOG) console.log('IMPLOG', JSON.stringify(await p.evaluate(() => window.__impale.log)));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
