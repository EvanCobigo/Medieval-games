// PROTOTYPE - NOT FOR PRODUCTION
// Render a 3x3 contact sheet of a preview GLB.  node preview.js in.glb out.png
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname;
const VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , glb, out, page = 'preview.html'] = process.argv;

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await browser.newPage({ viewport: { width: 1200, height: 1200 }, deviceScaleFactor: 1 });
  await p.route('http://pv.local/**', (r) => {
    const u = new URL(r.request().url());
    let f;
    if (u.pathname.startsWith('/vendor/')) f = path.join(VENDOR, u.pathname.slice(8));
    else if (u.pathname === '/model.glb') f = path.resolve(glb);
    else f = path.join(ARMOR, u.pathname.slice(1));
    r.fulfill({ path: f });
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://pv.local/' + page);
  await p.waitForFunction('window.__done === true', null, { timeout: 180000 });
  await p.screenshot({ path: out });
  if (errs.length) { console.error(errs.join('\n')); }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
