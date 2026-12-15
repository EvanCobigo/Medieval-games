// PROTOTYPE - NOT FOR PRODUCTION
// node duel_shoot.js <outprefix> <steps.json|-> [W] [H]
// steps: [{js:"...", wait:ms, shot:true|false, full:false, log:"expr"}]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , prefix, stepsArg, W = '1280', H = '800'] = process.argv;
const steps = JSON.parse(stepsArg === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(stepsArg, 'utf8'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(t)) errs.push('console: ' + t); else if (m.type() === 'log') console.log('  [page]', t); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.fighters && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  await p.waitForTimeout(800);
  for (const [i, st] of steps.entries()) {
    if (st.js) { const r = await p.evaluate(st.js); if (r !== undefined && r !== null) console.log(`step ${i}:`, typeof r === 'string' ? r : JSON.stringify(r)); }
    await p.waitForTimeout(st.wait ?? 600);
    if (st.log) console.log(`log ${i}:`, JSON.stringify(await p.evaluate(st.log)));
    if (st.shot !== false) {
      const out = `${prefix}-${String(i).padStart(2, '0')}.png`;
      if (st.full) await p.screenshot({ path: out, fullPage: true });
      else await (await p.$(st.el || '#stage')).screenshot({ path: out });
    }
  }
  const sw = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  console.log('scrollWidth', sw.join(' / '));
  console.log(errs.length ? errs.join('\n') : 'no errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
