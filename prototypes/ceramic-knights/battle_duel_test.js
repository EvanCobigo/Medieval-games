// PROTOTYPE - NOT FOR PRODUCTION
// node sim_test.js <seconds> [seed] [setupJS]  -- runs the duel headless (no rendering) and prints the bout record
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '60', seed = '1', setup = ''] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: u.pathname === '/' ? path.join(ARMOR, 'out', 'battle', 'index.html') : path.join(process.env.MODEL_DIR || path.join(ARMOR, 'site'), u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); else if (m.type() === 'log') console.log('  [page]', m.text()); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2 && window.__duel.bout', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, setup]) => {
    const a = window.__duel; a.S.paused = true;
    if (setup) eval(setup);
    const t0 = performance.now();
    const N = Math.round(+secs * 90), errs = [];
    const acts = {}; let lastA = [null, null];
    const snaps = [];
    try {
      for (let i = 0; i < N; i++) {
        a.step(1 / 90);
        a.fighters.forEach((f, k) => {
          const n = f.action ? f.action.name + (f.action.kind ? ':' + f.action.kind : '') : null;
          if (n && n !== lastA[k]) acts[f.name + ' ' + n] = (acts[f.name + ' ' + n] || 0) + 1;
          lastA[k] = n;
          for (const v of [f.root.x, f.root.z, f.swordW.tip.y]) if (!isFinite(v)) throw new Error('non-finite state ' + f.name);
        });
        if (i % 450 === 0) snaps.push(a.fighters.map((f) => `${f.name} hp${f.hp.toFixed(0)} ar${a.combat.armorTotal(f).toFixed(0)} st${f.stamina.toFixed(0)} d${f.distTo().toFixed(2)} ${f.action ? f.action.name : '-'}`).join(' | ') + ' ' + a.bout.state);
      }
    } catch (e) { errs.push(e.stack); }
    return { ms: performance.now() - t0, events: a.events.map((e) => `${e.t.toFixed(1)} [${e.kind}] ${e.text}`), acts, snaps, hist: a.bout.history, stats: a.stats, ledger: a.bout.ledger, errs };
  }, [secs, setup]);
  const quiet = process.env.QUIET;
  console.log('sim ms', res.ms.toFixed(0));
  if (!quiet) {
    console.log(res.events.join('\n'));
    console.log('--- actions'); console.log(Object.entries(res.acts).sort().map(([k, v]) => k + ' ' + v).join('\n'));
    console.log('--- snaps'); console.log(res.snaps.join('\n'));
  }
  console.log('--- history'); for (const h of res.hist) console.log(`#${h.n} ${h.winner} over ${h.loser} in ${h.time.toFixed(0)}s  W hp${h.whp.toFixed(0)} ar${h.wa.toFixed(0)}  D ar${h.da.toFixed(0)}  W:${h.wp.style}/${h.wp.aggression.toFixed(2)}/${h.wp.skill.toFixed(2)} D:${h.dp.style}/${h.dp.aggression.toFixed(2)}/${h.dp.skill.toFixed(2)} | ${h.blow}`);
  console.log('--- techniques (thrown landed parried blocked bound broke)');
  for (const [k, v] of Object.entries(res.stats).sort()) console.log(k.padEnd(10), v.thrown, v.landed, v.parried, v.blocked, v.bound, v.broke, v.thrown ? (100 * v.landed / v.thrown).toFixed(0) + '%' : '');
  console.log('ledger', JSON.stringify(res.ledger));
  console.log(res.errs.join('\n'));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
