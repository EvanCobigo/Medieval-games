// PROTOTYPE - NOT FOR PRODUCTION
// node battle_ai_stats.js [indexHtml] [seconds=60] [runs=3]  -- battle-mode AI cadence: blows thrown and
// how they ended (hits, blocks, parries, dodges, misses) over a 60-knight battle, averaged over seeded runs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , html = path.join(ARMOR, 'out', 'battle', 'index.html'), secs = '60', runs = '3'] = process.argv;
const CLIPS = fs.existsSync(path.join(ARMOR, 'out', 'battle', 'clips.json')) ? fs.readFileSync(path.join(ARMOR, 'out', 'battle', 'clips.json'), 'utf8') : '[]';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 640 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: u.pathname === '/' ? html : path.join(ARMOR, 'site', u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  await p.addInitScript(`window.__battleClips = (${CLIPS}).clips || (${CLIPS});`);
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__battle', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, runs]) => {
    const out = [];
    window.__duel.setMode('battle');
    for (let k = 0; k < runs; k++) {
      __seed(7 + k);
      const B = window.__battle; B.newBattle(60); B.paused = false;
      let thrown = 0; const orig = B.attack; B.attack = function (u, t) { thrown++; return orig.call(this, u, t); };
      let fightT = 0, engT = 0;
      for (let t = 0; t < secs; t += 1 / 30) { B.frame(1 / 30); if (B.phase === 'fight') { fightT += 1 / 30; for (const u of B.units) if (u.alive && u.target) engT += 1 / 30; } }
      B.attack = orig;
      out.push(Object.assign({ thrown, fightT: +fightT.toFixed(1), engT: +engT.toFixed(1) }, B.stats));
    }
    return out;
  }, [+secs, +runs]);
  const sum = {}; for (const r of res) for (const k in r) if (typeof r[k] === 'number') sum[k] = (sum[k] || 0) + r[k];
  for (const r of res) console.log(JSON.stringify(r));
  const n = res.length, per = (k) => (sum[k] / n).toFixed(1);
  console.log(`mean of ${n}: blows ${per('thrown')} (${(sum.thrown / sum.fightT * 60).toFixed(0)}/min of fighting, ${(sum.thrown / sum.engT * 60).toFixed(1)}/min per engaged knight) hits ${per('hits')} blocks ${per('blocks')} parries ${per('parries')} dodges ${per('dodges')} misses ${per('misses')}`);
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
