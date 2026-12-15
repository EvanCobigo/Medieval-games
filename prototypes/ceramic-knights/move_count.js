// PROTOTYPE - NOT FOR PRODUCTION
// node move_count.js <secs> <seed> <pairs>  -- how often each scripted move starts, and in what share
// of fights (a fight = the stretch between one re-arm and the next fall) it shows up at least once.
// Flags moves that drive the feet with overrides (f.feet[*].override set while the move runs).
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '120', seed = '7', pairs = '4'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  await p.addInitScript(() => { window.__PACE = 'brisk'; });
  const errs = []; p.on('pageerror', (e) => errs.push('' + e));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.focus && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, seed, n]) => {
    __seed(seed); const a = window.__duel; a.S.paused = true; a.S.pace = 'brisk';
    a.setPairs(n); a.restart();
    const P = a.active, N = Math.round(secs * 90);
    const key = (act) => act.name + (act.kind && act.kind !== act.name ? ':' + act.kind : '');
    const total = {}, fightsWith = {}, foot = {};
    let fights = 0;
    const cur = P.map(() => new Set()), lastSt = P.map(() => 'fight');
    for (let i = 0; i < N; i++) P.forEach((q, k) => {
      for (const f of q.fighters) {
        const act = f.action;
        if (act && !act.__seen) { act.__seen = 1; const m = key(act); total[m] = (total[m] || 0) + 1; cur[k].add(m); }
        if (act && (f.feet.l.override || f.feet.r.override)) foot[key(act)] = 1;
      }
      q.step(1 / 90);
      if (lastSt[k] === 'fight' && q.state !== 'fight') { fights++; for (const m of cur[k]) fightsWith[m] = (fightsWith[m] || 0) + 1; cur[k] = new Set(); }
      lastSt[k] = q.state;
    });
    return { fights, total, fightsWith, foot };
  }, [+secs, +seed, +pairs]);
  console.log(`fights ended by a fall: ${res.fights}  (${pairs} pairs x ${secs}s, seed ${seed})`);
  const rows = Object.keys(res.total).sort((x, y) => res.total[y] - res.total[x]);
  for (const m of rows) console.log(`${m.padEnd(24)} starts ${String(res.total[m]).padStart(5)}  in ${(100 * (res.fightsWith[m] || 0) / Math.max(1, res.fights)).toFixed(1).padStart(5)}% of fights${res.foot[m] ? '  FOOT OVERRIDE' : ''}`);
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})();
