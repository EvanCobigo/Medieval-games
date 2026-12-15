// PROTOTYPE - NOT FOR PRODUCTION
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.route('**/*', (r) => { const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue(); });
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.focus', null, { timeout: 120000 });
  console.log(await p.evaluate(() => {
    const P = __duel.focus, f = P.fighters[0]; const c = { mesh: 0, cast: 0, fxObjs: 0, charges: 0, under: f.under.length, sword: f.swordMeshes.length, piece: 0 }; for (const n in f.pieces) { c.piece += f.pieces[n].meshes.length; f.pieces[n].charges.forEach((g) => g.traverse((m) => m.isMesh && c.charges++)); }
    P.fighters[0].group.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) { if (o.visible) { c.mesh++; if (o.castShadow) c.cast++; } } });
    P.group.children.forEach((o) => { if (!o.isBone && o.type !== 'Group' && o !== P.ground) c.fxObjs++; });
    return JSON.stringify(c);
  }));
  await b.close();
})();
