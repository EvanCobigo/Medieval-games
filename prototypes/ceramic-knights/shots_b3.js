// PROTOTYPE - NOT FOR PRODUCTION
// B3 close-ups: pause right after blade-on-blade contacts and frame the pair. node shots_b3.js
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package'), OUT = path.join(ARMOR, 'out', 'battle', 'b3');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
  await p.route('**/*', (r) => { const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: u.pathname === '/' ? path.join(ARMOR, 'out', 'battle', 'index.html') : path.join(ARMOR, 'site', u.pathname.slice(1)) });
    return r.continue(); });
  await p.goto('http://site.local/'); await p.waitForFunction('window.__battle && window.__duel && window.__duel.fighters', null, { timeout: 120000 });
  await p.evaluate(() => { window.__duel.setMode('battle'); window.__battle.newBattle(60); });
  for (let k = 0; k < 6; k++) {
    const info = await p.evaluate((k) => {
      const B = window.__battle; let hit = null; B.onContact = (kind, u, t) => { if (!hit && kind === 'blade' && B.simT > 8 + k * 4) hit = { u, t }; };
      for (let i = 0; i < 3000 && !hit; i++) B.frame(1 / 30);
      B.frame(1 / 30);   // one more step: the sparks and the stalled blades
      if (!hit) return 'none';
      const { u, t } = hit; B.paused = true; B.setFollow(false); B.userZoom = true;
      B.cam.tfx = B.cam.fx = (u.x + t.x) / 2; B.cam.tfz = B.cam.fz = (u.z + t.z) / 2; B.cam.tdist = B.cam.dist = 4.4; B.cam.pitch = 0.62;
      B.cam.head = Math.atan2(t.x - u.x, t.z - u.z) + Math.PI / 2 + (k % 2 ? 0.2 : -0.2);
      B.frame(0); const C = B.cam, cam = window.__duel.cam; C.fx = C.tfx; C.fz = C.tfz; C.dist = C.tdist; B.camera(0); cam.lookAt(C.fx, 0.9, C.fz);
      const A0 = [0, 0, 0], A1 = [0, 0, 0], B0 = [0, 0, 0], B1 = [0, 0, 0]; B.bladeW(u, A0, A1); B.bladeW(t, B0, B1);
      return `${u.anim.clip.name} vs ${t.act ? t.act.kind : 'guard'} gap ${(segSeg(A0, A1, B0, B1, [0, 0, 0], [0, 0, 0]).d * 100).toFixed(1)} cm`;
    }, k);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await p.evaluate(() => { const B = window.__battle, C = B.cam, cam = window.__duel.cam; C.fx = C.tfx; C.fz = C.tfz; C.dist = C.tdist; });
    const f = path.join(OUT, `clash_${k}.png`); await p.screenshot({ path: f }); console.log(f, info);
    await p.evaluate(() => { window.__battle.paused = false; });
  }
  await b.close();
})();
