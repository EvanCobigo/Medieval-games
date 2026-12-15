// PROTOTYPE - NOT FOR PRODUCTION
// node site_shoot.js <glb> <outprefix> <stepsJSON> [width] [height] [dark]
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , glb, prefix, stepsJSON, W = '1280', H = '900', dark] = process.argv;
const steps = JSON.parse(stepsJSON);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') {
      if (u.pathname.endsWith('.glb')) return r.fulfill({ path: path.resolve(glb), contentType: 'model/gltf-binary' });
      return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    }
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__knight && Object.keys(window.__knight.pieces).length > 0', null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  for (const [i, st] of steps.entries()) {
    await p.evaluate((st) => { const K = window.__knight; Object.assign(K.S, st.set || {}); if (st.view !== undefined) K.view(st.view); K.apply(); }, st);
    await p.waitForTimeout(st.wait || 2500);
    const full = st.full;
    if (full) await p.screenshot({ path: `${prefix}-${i}.png`, fullPage: true });
    else await (await p.$('#stage')).screenshot({ path: `${prefix}-${i}.png` });
  }
  const sw = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  console.log('scrollWidth', sw.join(' / '));
  console.log(errs.length ? errs.join('\n') : 'no errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
