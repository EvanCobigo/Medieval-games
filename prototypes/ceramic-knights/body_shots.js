// PROTOTYPE - NOT FOR PRODUCTION
// node body_shots.js <out.png> <label> <glb> [glb2 label2 ...]
// A before/after sheet of the knight: rows = models, columns = views (armoured front / 3-4 / side /
// back, helmet off, body only front and 3-4, a section of the armour cut at the knight's centre
// plane, and two clip poses). House Aurel colours, the page's material names.
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , out, ...rest] = process.argv;
const models = []; for (let i = 0; i < rest.length; i += 2) models.push({ label: rest[i], glb: path.resolve(rest[i + 1]) });

const PAGE = `<!DOCTYPE html><html><body style="margin:0;background:#fff">
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/addons/":"/vendor/examples/jsm/"}}</script>
<script type="module">
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const COL = { glaze: 0xe8dcc2, trim: 0xd1a447, bisque: 0xc9b896, cloth: 0x8e2a22, gambeson: 0x8f7a55, padding: 0xa38a5a, leather: 0x5b3a24, iron: 0x4a4a50, blade: 0xf1ede4, rune: 0xd6a548 };
const ROUGH = { glaze: 0.3, trim: 0.3, bisque: 0.92, cloth: 0.85, gambeson: 0.96, leather: 0.62, blade: 0.22, rune: 0.35 };
const W = 260, H = 340;
const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(2); R.setSize(W, H); R.setClearColor(0xeee9df);
R.shadowMap.enabled = true; R.localClippingEnabled = true;
window.shoot = async (url, views) => {
  const g = await new GLTFLoader().loadAsync(url);
  const sc = new T.Scene(); sc.add(g.scene);
  sc.add(new T.HemisphereLight(0xffffff, 0x8a7b66, 0.6));
  const sun = new T.DirectionalLight(0xffffff, 0.95); sun.position.set(1.2, 2.5, 2.2); sc.add(sun);
  const fill = new T.DirectionalLight(0xffffff, 0.35); fill.position.set(-2, 1, -1.5); sc.add(fill);
  const gm = {}; const ghostMat = (n) => gm[n] || (gm[n] = new T.MeshStandardMaterial({ color: COL[n] ?? 0xcccccc, roughness: 0.5, transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide }));
  const mats = {}; const mat = (n) => mats[n] || (mats[n] = new T.MeshStandardMaterial({ color: COL[n] ?? 0xcccccc, roughness: ROUGH[n] ?? 0.6, metalness: n === 'trim' ? 0.6 : 0, side: T.DoubleSide, name: n }));
  const meshes = [];
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const ex = o.userData || {}, pex = (o.parent && o.parent.userData) || {};
    if (ex.collider || pex.collider || /^UCX_/.test(o.name) || /^UCX_/.test(o.parent && o.parent.name)) { o.visible = false; return; }
    const n = o.material.name; o.material = mat(n === 'collider' ? 'glaze' : n); o.frustumCulled = false;
    let p = o, kind = 'armor', piece = '';
    while (p) { const u = p.userData || {}; if (u.underlayer) kind = 'under'; if (u.prop) kind = 'sword'; if (u.armor_part) piece = u.armor_part; p = p.parent; }
    meshes.push({ o, kind, piece, matName: n });
  });
  const mixer = new T.AnimationMixer(g.scene);
  const cam = new T.PerspectiveCamera(24, W / H, 0.05, 20);
  const shots = [];
  for (const v of views) {
    mixer.stopAllAction();
    g.scene.traverse((o) => { if (o.isBone && o.userData.__rest) { o.position.copy(o.userData.__rest[0]); o.quaternion.copy(o.userData.__rest[1]); } else if (o.isBone) o.userData.__rest = [o.position.clone(), o.quaternion.clone()]; });
    if (v.clip) { const c = g.animations.find((a) => a.name === v.clip); const a = mixer.clipAction(c); a.play(); mixer.setTime(v.t * c.duration); }
    g.scene.updateMatrixWorld(true);
    for (const m of meshes) {
      let vis = true;
      const without = (() => { let p = m.o; while (p) { if (p.userData && p.userData.shown_without) return p.userData.shown_without; p = p.parent; } return null; })();
      if (v.body && m.kind !== 'under') vis = false;
      if (v.body === 'mannequin' && m.kind === 'under' && m.matName !== 'bisque') vis = false;
      if (without && !v.body) vis = false;                 // shown only once its pauldron is gone
      if (v.noSword && m.kind === 'sword') vis = false;
      if (v.noHelm && m.piece === 'helmet') vis = false;
      m.o.visible = vis;
      const ghost = v.ghost && m.kind === 'armor';
      m.o.material = ghost ? ghostMat(m.matName) : mat(m.matName === 'collider' ? 'glaze' : m.matName);
      m.o.renderOrder = ghost ? 2 : 0;
    }
    // aim at the pelvis (clips move the root), at height ty above the ground
    const pel = new T.Vector3(); g.scene.getObjectByName('pelvis').getWorldPosition(pel);
    const d = v.dist || 3.7, a = (v.az || 0) * Math.PI / 180, ty = v.ty || 0.68;
    const cx = v.head ? (() => { const h = new T.Vector3(); g.scene.getObjectByName('head').getWorldPosition(h); return h; })() : new T.Vector3(pel.x, ty, pel.z);
    if (v.head) cx.y += v.ty;
    cam.position.set(cx.x + Math.sin(a) * d, cx.y + (v.el || 0.12) * d, cx.z + Math.cos(a) * d); cam.lookAt(cx);
    if (v.fov) { cam.fov = v.fov; cam.updateProjectionMatrix(); } else { cam.fov = 24; cam.updateProjectionMatrix(); }
    R.render(sc, cam);
    shots.push(R.domElement.toDataURL('image/png'));
  }
  return shots;
};
window.ready = true;
</script></body></html>`;

const VIEWS = [
  { name: 'front', az: 0 },
  { name: '3/4', az: 35 },
  { name: 'side', az: 90 },
  { name: 'head, close', az: 25, dist: 1.1, head: true, ty: 0.1, el: 0.05, noSword: true },
  { name: 'head, helmet off', az: 25, dist: 1.1, head: true, ty: 0.1, el: 0.05, noHelm: true, noSword: true },
  { name: 'armour see-through', az: 30, ghost: true, noSword: true },
  { name: 'armour off', az: 0, body: 'under', noSword: true },
  { name: 'armour off, 3/4', az: 40, body: 'under', noSword: true },
  { name: 'mannequin only, 3/4 back', az: 150, body: 'mannequin', noSword: true },
  { name: 'oberhau wind-up', az: 35, clip: 'oberhau', t: 0.36 },
  { name: 'zornhau strike', az: 300, clip: 'zornhau', t: 0.55 },
  { name: 'idle guard, see-through', az: 320, clip: 'idle_pflug', t: 0.3, ghost: true },
];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 400 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route('http://bs.local/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/') return r.fulfill({ body: PAGE, contentType: 'text/html' });
    if (u.pathname.startsWith('/vendor/')) return r.fulfill({ path: path.join(VENDOR, u.pathname.slice(8)) });
    const m = models[+u.pathname.slice(1).replace('.glb', '')];
    return r.fulfill({ path: m.glb, contentType: 'model/gltf-binary' });
  });
  await p.goto('http://bs.local/');
  await p.waitForFunction('window.ready === true');
  const rows = [];
  for (let i = 0; i < models.length; i++) rows.push(await p.evaluate(([u, v]) => window.shoot(u, v), [`/${i}.glb`, VIEWS]));
  // compose the sheet
  const cols = 6, cw = 260, ch = 340, lab = 22, head = 34;
  const html = `<html><body style="margin:0;background:#fff;font:13px sans-serif">${models.map((m, i) =>
    `<div style="font:bold 18px sans-serif;padding:8px 6px 4px">${m.label}</div><div style="display:grid;grid-template-columns:repeat(${cols},${cw}px)">${rows[i].map((s, k) =>
      `<div><div style="height:${lab}px;padding:2px 4px">${VIEWS[k].name}</div><img src="${s}" width=${cw} height=${ch}></div>`).join('')}</div>`).join('')}</body></html>`;
  const q = await b.newPage({ viewport: { width: cols * cw, height: 400 }, deviceScaleFactor: 2 });
  await q.setContent(html);
  await q.screenshot({ path: out, fullPage: true });
  console.log(errs.length ? errs.join('\n') : 'no errors', 'wrote', out);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
