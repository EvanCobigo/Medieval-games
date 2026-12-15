// PROTOTYPE - NOT FOR PRODUCTION
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  await p.route('**/*', (r) => { const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue(); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.focus', null, { timeout: 120000 });
  const out = await p.evaluate((process_noCarry) => {
    window.__noCarry = !!process_noCarry; const a = window.__duel; a.S.paused = true; __seed(7); a.restart(); __seed(7);
    for (let i = 0; i < 300; i++) a.step(1 / 90);
    const A = a.focus.fighters[0]; const rows = [];
    for (let i = 0; i < 400; i++) { window.__hardTrace = []; a.step(1 / 90); const t = window.__hardTrace; rows.push((A.action ? A.action.name + '/' + A.action.phase : 'idle') + ' n' + t.length + ' ' + JSON.stringify(t[0]) + ' hl ' + A.rig.mP.hand_l.toArray().map((x) => x.toFixed(3)).join(',')); }
    return rows;
  }, !!process.env.NOCARRY);
  console.log(out.join('\n'));
  await b.close();
})();
