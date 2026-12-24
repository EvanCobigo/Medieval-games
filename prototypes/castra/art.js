// PROTOTYPE - NOT FOR PRODUCTION
// Every figure, building and tree, modelled in code: flat-shaded low poly, one colour a face.
'use strict';
const PAL = {
  marble: 0xf2ead9, marble2: 0xd9ccb4, roof: 0xc9603a, roof2: 0xa94a2c, crimson: 0xb5202e, crimson2: 0x861622, gold: 0xe0aa3e, steel: 0xb9c0c7, dark: 0x3a2c22,
  skin: 0xd9a37a, leather: 0x7a4e2d, wood: 0x8c6239, wood2: 0x6d4826, thatch: 0xc9a254, thatch2: 0xa07c3a, blue: 0x2f5f95, blue2: 0x1f4169, ochre: 0xd1932f, hair: 0xc4602a,
  horse: 0x6e4428, horse2: 0xcbb79a, hide: 0x8d8a8c, hide2: 0x75727a, tunic: 0xe9dcc0, stone: 0xcfc6b4, wheat: 0xe6bd4f, soil: 0x8a6540, green: 0x7c8c4a,
};
class Model { // collects simple shapes into one mesh; rig = [part, pivot y, pivot z] moves a limb
  constructor() { this.p = []; this.c = []; this.r = []; this.M = new THREE.Matrix4(); }
  add(g, color, x, y, z, rx = 0, ry = 0, rz = 0, rig = [0, 0, 0]) {
    g = g.index ? g.toNonIndexed() : g;
    this.M.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z); g.applyMatrix4(this.M);
    const a = g.attributes.position.array, col = new THREE.Color(color);
    for (let i = 0; i < a.length; i += 3) { this.p.push(a[i], a[i + 1], a[i + 2]); this.c.push(col.r, col.g, col.b); this.r.push(...rig); }
    return this;
  }
  box(w, h, d, c, x, y, z, rx, ry, rz, rig) { return this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz, rig); }
  cyl(a, b, h, n, c, x, y, z, rx, ry, rz, rig) { return this.add(new THREE.CylinderGeometry(a, b, h, n), c, x, y, z, rx, ry, rz, rig); }
  cone(r, h, n, c, x, y, z, rx, ry, rz, rig) { return this.add(new THREE.ConeGeometry(r, h, n), c, x, y, z, rx, ry, rz, rig); }
  ball(r, c, x, y, z, sx = 1, sy = 1, sz = 1, rig, det = 0) { const g = new THREE.IcosahedronGeometry(r, det); g.scale(sx, sy, sz); return this.add(g, c, x, y, z, 0, 0, 0, rig); }
  gable(w, h, d, c, x, y, z, ry = 0, ends = c) { // a pitched roof, its ridge along z
    const a = w / 2, b = d / 2, tri = (v, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.add(g, col, x, y, z, 0, ry); };
    tri([-a, 0, b, 0, h, b, 0, h, -b, -a, 0, b, 0, h, -b, -a, 0, -b], c); tri([a, 0, b, a, 0, -b, 0, h, -b, a, 0, b, 0, h, -b, 0, h, b], c);
    tri([-a, 0, b, a, 0, b, 0, h, b, a, 0, -b, -a, 0, -b, 0, h, -b], ends); return this;
  }
  done(scale = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aRig', new THREE.Float32BufferAttribute(this.r.map((v, i) => i % 3 ? v * scale : v), 3));
    if (scale !== 1) g.scale(scale, scale, scale);
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
}
const LEG1 = y => [1, y, 0], LEG2 = y => [2, y, 0], ARM = [3, 1.42, 0];
function body(m, o) { // a stocky little figure, feet at 0, facing +z
  m.box(0.24, 0.8, 0.28, o.legs, -0.17, 0.4, 0, 0, 0, 0, LEG1(0.8)); m.box(0.24, 0.8, 0.28, o.legs, 0.17, 0.4, 0, 0, 0, 0, LEG2(0.8));
  m.cyl(0.33, 0.46, 0.42, 6, o.skirt || o.torso, 0, 0.84, 0); m.box(0.72, 0.66, 0.44, o.torso, 0, 1.24, 0);
  m.ball(0.29, PAL.skin, 0, 1.82, 0, 1, 1.05, 1);
  if (o.cape) m.box(0.72, 1.05, 0.09, o.cape, 0, 1.05, -0.32, 0.16);
  m.box(0.2, 0.62, 0.22, o.sleeve || PAL.skin, 0.47, 1.2, 0.1, -0.5, 0, 0, ARM);
}
function helm(m, c, crest, side) {
  m.cyl(0.24, 0.34, 0.3, 7, c, 0, 1.98, 0); m.cone(0.24, 0.14, 7, c, 0, 2.2, 0); m.box(0.08, 0.26, 0.2, c, -0.28, 1.78, 0.08); m.box(0.08, 0.26, 0.2, c, 0.28, 1.78, 0.08);
  if (crest) side ? m.box(0.7, 0.26, 0.12, crest, 0, 2.38, 0) : m.box(0.12, 0.3, 0.68, crest, 0, 2.38, -0.04);
}
function horse(m, c, mane, y = 0) {
  m.box(0.62, 0.66, 1.7, c, 0, 1.25 + y, 0); m.box(0.36, 0.86, 0.42, c, 0, 1.82 + y, 0.95, 0.5); m.box(0.3, 0.32, 0.72, c, 0, 2.15 + y, 1.32, 0.35);
  m.box(0.1, 0.8, 0.26, mane, 0, 1.98 + y, 0.72, 0.5); m.box(0.14, 0.8, 0.16, mane, 0, 1.15 + y, -0.95, 0.3);
  for (const [x, z, k] of [[-0.2, 0.62, 1], [0.2, 0.62, 2], [-0.2, -0.62, 2], [0.2, -0.62, 1]]) m.box(0.18, 1, 0.2, mane, x, 0.5, z, 0, 0, 0, [k, 1, z]);
}
function rider(m, o) {
  m.box(0.7, 0.62, 0.42, o.torso, 0, 2.05, -0.05); m.box(0.92, 0.5, 0.34, o.legs, 0, 1.55, 0.05); m.ball(0.28, PAL.skin, 0, 2.6, -0.05);
  if (o.cape) m.box(0.68, 0.95, 0.09, o.cape, 0, 1.95, -0.42, 0.4);
  m.box(0.2, 0.58, 0.2, PAL.skin, 0.45, 2.02, 0.12, -0.5, 0, 0, [3, 2.25, 0]);
}
function scutum(m, x, y, z, rx = 0) { // the tall red Roman shield
  m.box(0.74, 1.16, 0.1, PAL.crimson, x, y, z, rx); m.box(0.8, 0.09, 0.13, PAL.gold, x, y + (rx ? 0 : 0.58), z + (rx ? 0.55 : 0), rx); m.box(0.8, 0.09, 0.13, PAL.gold, x, y - (rx ? 0 : 0.58), z - (rx ? 0.55 : 0), rx);
  m.box(0.09, 0.94, 0.13, PAL.gold, x, y, z, rx); m.ball(0.16, PAL.gold, x, y + (rx ? 0.08 : 0), z + (rx ? 0 : 0.08));
}
const FIGURES = {
  worker() { const m = new Model(); body(m, { legs: PAL.skin, torso: PAL.tunic, skirt: PAL.tunic, sleeve: PAL.tunic }); m.cone(0.52, 0.24, 8, PAL.thatch, 0, 2.12, 0); m.cyl(0.26, 0.26, 0.12, 8, PAL.leather, 0, 1, 0);
    m.cyl(0.05, 0.05, 1.3, 5, PAL.wood2, 0.5, 1.15, 0.5, 1.2, 0, 0, ARM); m.box(0.5, 0.1, 0.14, PAL.steel, 0.5, 1.35, 1.05, 0.2, 1.57, 0, ARM); return m.done(); },
  legion() { const m = new Model(); body(m, { legs: PAL.leather, torso: PAL.steel, skirt: PAL.crimson, cape: PAL.crimson, sleeve: PAL.crimson }); helm(m, PAL.steel, PAL.crimson); scutum(m, -0.42, 1.08, 0.42);
    m.box(0.1, 0.1, 0.8, PAL.steel, 0.5, 0.98, 0.72, 0, 0, 0, ARM); m.box(0.3, 0.08, 0.08, PAL.gold, 0.5, 0.98, 0.34, 0, 0, 0, ARM); return m.done(); },
  legion_t() { const m = new Model(); body(m, { legs: PAL.leather, torso: PAL.steel, skirt: PAL.crimson, sleeve: PAL.crimson }); helm(m, PAL.steel); scutum(m, 0, 2.42, 0.05, -1.45); scutum(m, 0, 1.1, 0.5); return m.done(); },
  spear() { const m = new Model(); body(m, { legs: PAL.skin, torso: PAL.leather, skirt: PAL.tunic, sleeve: PAL.tunic }); m.cone(0.36, 0.5, 7, PAL.gold, 0, 2.14, 0); m.cyl(0.52, 0.52, 0.1, 9, PAL.crimson2, -0.42, 1.15, 0.42, 1.57); m.cyl(0.18, 0.18, 0.16, 7, PAL.gold, -0.42, 1.15, 0.46, 1.57);
    m.cyl(0.05, 0.05, 3.3, 5, PAL.wood2, 0.52, 1.5, 0.5, 0.45, 0, 0, ARM); m.cone(0.12, 0.42, 4, PAL.steel, 0.52, 3.12, 1.28, 0.45, 0, 0, ARM); return m.done(); },
  archer() { const m = new Model(); body(m, { legs: PAL.leather, torso: PAL.green, skirt: PAL.green, sleeve: PAL.tunic }); m.cone(0.4, 0.62, 6, PAL.crimson2, 0, 2.08, -0.06, -0.25); m.cyl(0.14, 0.12, 0.8, 6, PAL.wood2, -0.2, 1.4, -0.36, 0.2, 0, 0.35); m.box(0.2, 0.12, 0.12, PAL.marble, -0.36, 1.84, -0.42);
    m.box(0.07, 0.75, 0.09, PAL.wood, -0.42, 1.72, 0.62, -0.42); m.box(0.07, 0.75, 0.09, PAL.wood, -0.42, 1.08, 0.62, 0.42); m.box(0.2, 0.18, 0.55, PAL.tunic, -0.42, 1.4, 0.35); m.box(0.025, 1.3, 0.025, PAL.marble, -0.42, 1.4, 0.45); return m.done(); },
  cavalry() { const m = new Model(); horse(m, PAL.horse, PAL.dark); m.box(0.7, 0.12, 0.8, PAL.crimson, 0, 1.62, 0); rider(m, { legs: PAL.leather, torso: PAL.steel, cape: PAL.crimson }); m.cyl(0.22, 0.32, 0.3, 7, PAL.steel, 0, 2.76, -0.05); m.box(0.12, 0.28, 0.62, PAL.gold, 0, 3.02, -0.08);
    m.cyl(0.42, 0.42, 0.1, 8, PAL.crimson, -0.52, 2, 0.15, 0, 0, 1.57); m.cyl(0.045, 0.045, 2.8, 5, PAL.wood2, 0.5, 1.95, 0.85, 1.25, 0, 0, [3, 2.25, 0]); m.cone(0.11, 0.38, 4, PAL.steel, 0.5, 2.44, 2.3, 1.25, 0, 0, [3, 2.25, 0]); return m.done(1.05); },
  onager() { const m = new Model(); const y = 0.6;
    for (const x of [-0.75, 0.75]) { m.box(0.24, 0.3, 3.2, PAL.wood, x, y + 0.15, 0); for (const z of [-1.1, 1.1]) { m.cyl(0.55, 0.55, 0.2, 9, PAL.wood2, x * 1.32, 0.55, z, 0, 0, 1.57); m.cyl(0.16, 0.16, 0.3, 6, PAL.gold, x * 1.36, 0.55, z, 0, 0, 1.57); } m.box(0.2, 1.5, 0.24, PAL.wood2, x, y + 0.95, 0.55, -0.15); m.box(0.16, 1.4, 0.18, PAL.wood2, x, y + 0.75, 1.0, -0.8); }
    for (const z of [-1.4, 0, 1.4]) m.box(1.5, 0.22, 0.24, PAL.wood, 0, y + 0.15, z); m.box(1.7, 0.26, 0.3, PAL.crimson2, 0, y + 1.65, 0.5);
    m.box(0.2, 0.2, 2.6, PAL.wood, 0, y + 0.75, -1.0, 0.22, 0, 0, [4, y + 0.3, 0.1]); m.ball(0.36, PAL.stone, 0, y + 1.28, -2.1, 1, 1, 1, [4, y + 0.3, 0.1]); return m.done(1.05); },
  elephant() { const m = new Model(); m.ball(1.35, PAL.hide, 0, 2.35, -0.1, 0.86, 0.9, 1.25, undefined, 1); m.ball(0.85, PAL.hide, 0, 2.85, 1.75, 0.9, 1, 0.9, undefined, 1);
    for (const x of [-1, 1]) { m.box(0.95, 1.15, 0.12, PAL.hide2, x * 1.05, 2.9, 1.55, 0, x * -0.5, 0); m.cone(0.13, 1.35, 5, PAL.marble, x * 0.42, 2.0, 2.75, 1.9); }
    m.cyl(0.34, 0.24, 1.1, 6, PAL.hide, 0, 2.15, 2.55, -0.2, 0, 0, [3, 2.6, 2.4]); m.cyl(0.23, 0.14, 1.0, 6, PAL.hide2, 0, 1.2, 2.72, 0.05, 0, 0, [3, 2.6, 2.4]);
    for (const [x, z, k] of [[-0.62, 0.85, 1], [0.62, 0.85, 2], [-0.62, -0.95, 2], [0.62, -0.95, 1]]) m.cyl(0.36, 0.4, 1.7, 7, PAL.hide2, x, 0.85, z, 0, 0, 0, [k, 1.7, z]);
    m.box(2.35, 0.95, 1.7, PAL.crimson, 0, 2.95, -0.15); m.box(2.42, 0.16, 1.76, PAL.gold, 0, 2.5, -0.15); m.box(1.6, 0.18, 1.6, PAL.wood2, 0, 3.6, -0.15);
    for (const [x, z] of [[-0.72, 0.6], [0.72, 0.6], [-0.72, -0.9], [0.72, -0.9]]) m.box(0.16, 1.05, 0.16, PAL.wood2, x, 4.1, z); m.box(1.7, 0.42, 0.12, PAL.crimson2, 0, 4.05, 0.62); m.box(1.7, 0.42, 0.12, PAL.crimson2, 0, 4.05, -0.92); m.box(0.12, 0.42, 1.6, PAL.crimson2, 0.78, 4.05, -0.15); m.box(0.12, 0.42, 1.6, PAL.crimson2, -0.78, 4.05, -0.15);
    m.ball(0.3, PAL.skin, 0, 4.75, -0.1); m.cone(0.32, 0.4, 6, PAL.gold, 0, 5.02, -0.1); m.box(0.6, 0.6, 0.4, PAL.tunic, 0, 4.25, -0.1); return m.done(0.95); },
  general() { const m = new Model(); horse(m, PAL.marble, PAL.gold); m.box(0.74, 0.14, 0.95, PAL.crimson, 0, 1.62, 0); rider(m, { legs: PAL.crimson2, torso: PAL.gold, cape: PAL.crimson }); m.box(1, 1.1, 0.1, PAL.crimson, 0, 1.8, -0.72, 0.75); m.cyl(0.24, 0.33, 0.32, 7, PAL.gold, 0, 2.78, -0.05); m.box(0.8, 0.36, 0.14, PAL.crimson, 0, 3.1, -0.05);
    m.cyl(0.06, 0.06, 3.6, 5, PAL.wood2, 0.55, 3.0, 0.1); m.box(0.95, 1.05, 0.07, PAL.crimson, 0.55, 4.05, 0.1); m.box(1.15, 0.1, 0.12, PAL.gold, 0.55, 4.6, 0.1); m.box(0.55, 0.14, 0.1, PAL.gold, 0.55, 4.1, 0.13); m.box(0.95, 0.12, 0.09, PAL.gold, 0.55, 5.0, 0.1, 0, 0, 0.3); m.box(0.95, 0.12, 0.09, PAL.gold, 0.55, 5.0, 0.1, 0, 0, -0.3); m.ball(0.18, PAL.gold, 0.55, 5.1, 0.1); return m.done(1.15); },
  gsword() { const m = new Model(); body(m, { legs: PAL.blue2, torso: PAL.skin, skirt: PAL.leather }); m.box(0.14, 0.66, 0.46, PAL.blue, 0.2, 1.25, 0.02); for (const [x, r] of [[-0.18, 0.5], [0, 0], [0.18, -0.5]]) m.cone(0.16, 0.5, 5, PAL.hair, x, 2.24, -0.04, -0.2, 0, r); m.box(0.34, 0.2, 0.14, PAL.hair, 0, 1.62, 0.24);
    m.cyl(0.42, 0.42, 0.1, 6, PAL.blue, -0.42, 1.12, 0.42, 1.57); m.box(0.12, 1.2, 0.13, PAL.ochre, -0.42, 1.12, 0.45); m.box(0.14, 0.09, 1.25, PAL.steel, 0.5, 1.05, 0.9, -0.25, 0, 0, ARM); return m.done(1.02); },
  gspear() { const m = new Model(); body(m, { legs: PAL.ochre, torso: PAL.blue2, skirt: PAL.blue2, cape: PAL.ochre }); m.ball(0.34, PAL.hair, 0, 1.92, -0.08, 1.05, 0.9, 1); m.box(0.6, 1.35, 0.1, PAL.ochre, -0.45, 1.05, 0.4); m.ball(0.2, PAL.blue, -0.45, 1.05, 0.46, 1, 2, 0.6);
    m.cyl(0.05, 0.05, 3.1, 5, PAL.wood2, 0.52, 1.5, 0.45, 0.4, 0, 0, ARM); m.box(0.3, 0.55, 0.06, PAL.steel, 0.52, 3.1, 1.1, 0.4, 0, 0, ARM); return m.done(); },
  garcher() { const m = new Model(); body(m, { legs: PAL.leather, torso: PAL.wood2, skirt: PAL.wood2, cape: PAL.blue2, sleeve: PAL.blue2 }); m.cone(0.42, 0.55, 5, PAL.blue2, 0, 1.98, -0.05, -0.1); m.box(0.12, 0.34, 0.1, PAL.ochre, -0.2, 2.24, -0.1, 0, 0, 0.5); m.box(0.12, 0.34, 0.1, PAL.ochre, 0.2, 2.24, -0.1, 0, 0, -0.5);
    m.box(0.08, 1.0, 0.09, PAL.wood, -0.42, 1.92, 0.66, -0.28); m.box(0.08, 1.0, 0.09, PAL.wood, -0.42, 0.98, 0.66, 0.28); m.box(0.2, 0.18, 0.55, PAL.skin, -0.42, 1.42, 0.35); return m.done(); },
  gcav() { const m = new Model(); horse(m, PAL.horse2, PAL.leather); rider(m, { legs: PAL.ochre, torso: PAL.blue }); m.cone(0.34, 0.75, 6, PAL.hair, 0, 2.86, -0.2, -0.7); m.box(0.42, 1.0, 0.1, PAL.ochre, -0.55, 1.9, 0.1, 0, 1.4); m.cyl(0.05, 0.05, 1.5, 5, PAL.wood2, 0.5, 2.3, 0.6, 0.6, 0, 0, [3, 2.25, 0]); m.box(0.08, 0.5, 0.6, PAL.steel, 0.5, 2.8, 1.1, 0.6, 0, 0, [3, 2.25, 0]); return m.done(1.02); },
  ram() { const m = new Model(); for (const x of [-0.95, 0.95]) { for (const z of [-1.3, 1.3]) { m.cyl(0.5, 0.5, 0.2, 8, PAL.wood2, x, 0.5, z, 0, 0, 1.57); m.box(0.16, 1.9, 0.16, PAL.wood2, x * 0.86, 1.45, z); } m.box(0.2, 0.2, 3.4, PAL.wood, x * 0.86, 0.6, 0); }
    m.gable(2.5, 1.1, 3.7, PAL.thatch2, 0, 2.3, 0, 0, PAL.thatch); m.box(0.2, 0.7, 3.8, PAL.blue, 0, 3.2, 0); m.cyl(0.32, 0.32, 4.4, 7, PAL.wood, 0, 1.4, 0.5, 1.57, 0, 0, [5, 0, 0]); m.cone(0.42, 0.8, 6, PAL.dark, 0, 1.4, 3.0, 1.57, 0, 0, [5, 0, 0]); return m.done(0.95); },
  chief() { const m = new Model(); body(m, { legs: PAL.ochre, torso: PAL.blue, skirt: PAL.leather, cape: PAL.wood2 }); m.ball(0.5, PAL.leather, 0, 1.55, -0.18, 1.35, 0.6, 0.9); m.cyl(0.24, 0.34, 0.32, 7, PAL.gold, 0, 2, 0); m.box(0.4, 0.42, 0.16, PAL.hair, 0, 1.55, 0.26); for (const s of [-1, 1]) m.box(0.12, 0.75, 0.36, PAL.marble, s * 0.42, 2.45, -0.08, 0, 0, s * -0.45);
    m.cyl(0.06, 0.06, 2.1, 5, PAL.wood2, 0.52, 1.4, 0.55, 0.7, 0, 0, ARM); m.box(0.1, 0.62, 1.05, PAL.steel, 0.52, 2.1, 1.3, 0.7, 0, 0, ARM); return m.done(1.5); },
};
const MODELS = {
  forum() { const m = new Model(); m.box(9.8, 0.5, 9.8, PAL.marble2, 0, 0.25, 0); m.box(9, 0.4, 9, PAL.marble, 0, 0.65, 0); m.box(6, 0.5, 6, PAL.marble2, 0, 1, -0.8);
    m.box(4.2, 3.6, 4, PAL.marble, 0, 3, -1.2); m.box(1.2, 2.3, 0.1, PAL.dark, 0, 2.4, 0.83);
    for (const x of [-2.5, -0.9, 0.9, 2.5]) { m.cyl(0.3, 0.36, 3.6, 7, PAL.marble, x, 3.05, 1.7); m.box(0.8, 0.2, 0.8, PAL.marble2, x, 4.9, 1.7); }
    for (const x of [-2.5, 2.5]) for (const z of [-3.2, -1.5, 0.1]) m.cyl(0.3, 0.36, 3.6, 7, PAL.marble, x, 3.05, z);
    m.box(6, 0.5, 6.2, PAL.marble, 0, 5.2, -0.8); m.gable(6.6, 1.9, 6.6, PAL.roof, 0, 5.45, -0.8, 0, PAL.marble); m.ball(0.5, PAL.gold, 0, 6.1, 2.52, 1, 1, 0.3); m.ball(0.35, PAL.gold, 0, 7.5, 2.4);
    for (const s of [-1, 1]) { m.box(1.5, 2.2, 7.4, PAL.marble, s * 4, 1.9, -0.6); m.box(1.9, 0.3, 7.8, PAL.roof, s * 4, 3.15, -0.6, 0, 0, s * -0.18); m.cyl(0.07, 0.07, 6, 5, PAL.wood2, s * 4, 3.6, 4.2); m.box(1.1, 2, 0.08, PAL.crimson, s * 4, 5.2, 4.2); m.box(1.3, 0.12, 0.12, PAL.gold, s * 4, 6.25, 4.2); }
    for (let i = 0; i < 3; i++) m.box(4.4 - i * 0.4, 0.24, 0.6, PAL.marble, 0, 0.55 + i * 0.22, 3.4 - i * 0.5); return m.done(); },
  farm() { const m = new Model(); m.box(7.8, 0.14, 7.8, PAL.soil, 0, 0.07, 0); for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) { if (i > 3 && j < 3) continue; m.cone(0.42, 0.95 + ((i * 7 + j * 3) % 4) * 0.1, 4, PAL.wheat, -3.2 + i * 1.28, 0.55, -3.3 + j * 0.95, 0, i + j); }
    m.box(2.2, 1.5, 2, PAL.marble, 2.5, 0.8, -2.5); m.gable(2.8, 1, 2.5, PAL.roof, 2.5, 1.55, -2.5, 0, PAL.marble2); return m.done(); },
  house() { const m = new Model(); m.box(3.4, 0.2, 3.5, PAL.marble2, 0, 0.1, 0); m.box(2.9, 2.2, 3, PAL.marble, 0, 1.2, 0); m.gable(3.6, 1.2, 3.6, PAL.roof, 0, 2.3, 0, 0, PAL.marble); m.box(0.8, 1.4, 0.1, PAL.wood2, 0, 0.9, 1.52); m.box(0.5, 0.5, 0.1, PAL.dark, -1, 1.5, 1.52); m.box(0.5, 0.5, 0.1, PAL.dark, 1, 1.5, 1.52); m.box(1.3, 0.1, 0.8, PAL.crimson, 0, 1.75, 1.85, 0.35); return m.done(); },
  store() { const m = new Model(); m.box(3.6, 0.5, 3.6, PAL.marble2, 0, 0.25, 0); m.box(3, 1.9, 2.6, PAL.stone, 0, 1.4, -0.3); m.gable(3.2, 1.1, 3.7, PAL.roof2, 0, 2.35, -0.2, 1.57, PAL.stone); m.box(1.5, 1.4, 0.1, PAL.wood2, 0, 1.2, 1.02); for (const [x, z] of [[-1.3, 1.4], [1.3, 1.4], [0.75, 1.55]]) { m.cyl(0.24, 0.14, 0.7, 6, PAL.roof, x, 0.85, z); m.cyl(0.1, 0.12, 0.2, 6, PAL.roof2, x, 1.28, z); } return m.done(); },
  barracks() { const m = new Model(); m.box(7.6, 0.3, 5.6, PAL.marble2, 0, 0.15, 0); m.box(6.8, 2.6, 3, PAL.marble, 0, 1.5, -1); m.gable(3.8, 1.4, 7.4, PAL.roof, 0, 2.8, -1, 1.57, PAL.marble); m.box(1.2, 1.8, 0.1, PAL.dark, 0, 1.1, 0.53);
    for (const s of [-1, 1]) { m.box(1.7, 4.2, 1.9, PAL.marble, s * 2.9, 2.2, 1.6); m.cone(1.6, 1.3, 4, PAL.roof, s * 2.9, 4.95, 1.6, 0, 0.785); m.box(0.8, 1.7, 0.08, PAL.crimson, s * 2.9, 2.6, 2.6); m.box(0.95, 0.12, 0.12, PAL.gold, s * 2.9, 3.5, 2.62); m.box(0.7, 1.05, 0.12, PAL.crimson, s * 1.2, 1.2, 0.62); m.ball(0.14, PAL.gold, s * 1.2, 1.2, 0.72); } return m.done(); },
  stable() { const m = new Model(); m.box(7.6, 0.2, 5.6, PAL.soil, 0, 0.1, 0); m.box(7, 2, 2.4, PAL.wood, 0, 1.1, -1.4); m.gable(3.4, 1.2, 7.5, PAL.roof2, 0, 2.1, -1.4, 1.57, PAL.wood); for (const x of [-2.3, 0, 2.3]) m.box(1.4, 1.5, 0.1, PAL.dark, x, 0.95, -0.17);
    for (let i = 0; i < 7; i++) { m.box(0.16, 1.1, 0.16, PAL.wood2, -3.5 + i * 1.17, 0.65, 2.5); } m.box(7.2, 0.14, 0.12, PAL.wood2, 0, 1, 2.5); for (const s of [-1, 1]) m.box(0.12, 0.14, 2.8, PAL.wood2, s * 3.5, 1, 1.2); m.ball(0.75, PAL.thatch, 2.3, 0.6, 1.3, 1.1, 0.8, 1); m.box(1.7, 0.45, 0.6, PAL.marble2, -1.8, 0.4, 1.4); return m.done(); },
  workshop() { const m = new Model(); m.box(5.7, 0.24, 5.7, PAL.stone, 0, 0.12, 0); m.box(4.6, 2.4, 2.4, PAL.stone, 0, 1.4, -1.4); m.gable(3.4, 1.3, 5.3, PAL.roof2, 0, 2.6, -1.4, 1.57, PAL.stone); m.box(0.9, 4.6, 0.9, PAL.stone, 1.7, 2.3, -2); m.box(1.1, 0.3, 1.1, PAL.roof2, 1.7, 4.6, -2);
    m.cyl(0.8, 0.8, 0.22, 9, PAL.wood, -1.6, 0.95, 0.6, 1.4); m.cyl(0.25, 0.25, 0.3, 6, PAL.gold, -1.6, 0.95, 0.62, 1.4); for (let i = 0; i < 3; i++) m.cyl(0.24, 0.24, 2.6, 6, PAL.wood, 1.2, 0.46 + (i === 2 ? 0.4 : 0), 1.2 + (i === 2 ? 0.25 : i * 0.5), 0, 0, 1.57); m.box(1.7, 0.7, 0.8, PAL.wood2, -1, 0.6, 2); return m.done(); },
  tower() { const m = new Model(); m.cyl(0.85, 1.05, 5.4, 6, PAL.marble, 0, 2.7, 0); m.cyl(1.15, 1.0, 0.5, 6, PAL.marble2, 0, 5.5, 0); for (let i = 0; i < 6; i++) m.box(0.18, 1.1, 0.18, PAL.wood2, Math.cos(i * 1.047) * 0.85, 6.2, Math.sin(i * 1.047) * 0.85); m.cone(1.4, 1.3, 6, PAL.roof, 0, 7.4, 0); m.box(0.6, 1.4, 0.08, PAL.crimson, 0, 3.8, 0.98); m.box(1.6, 0.14, 0.2, PAL.wood2, 0, 6.05, 0.9); return m.done(); },
  wall() { const m = new Model(); m.box(2.02, 2.3, 1.5, PAL.stone, 0, 1.15, 0); m.box(1.5, 2.3, 2.02, PAL.stone, 0, 1.15, 0); m.box(2.06, 0.22, 2.06, PAL.marble, 0, 2.38, 0); for (const [x, z] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]]) m.box(0.5, 0.55, 0.5, PAL.marble, x, 2.75, z); return m.done(); },
  gate() { const m = new Model(); m.box(2.06, 0.6, 1.7, PAL.marble, 0, 3.5, 0); m.gable(2, 0.7, 2.3, PAL.roof, 0, 3.8, 0, 1.57, PAL.marble); for (const s of [-1, 1]) m.box(0.22, 3.2, 1.5, PAL.stone, s * 0.92, 1.6, 0); m.box(0.7, 0.9, 0.06, PAL.crimson, 0, 2.8, 0.88); return m.done(); },
  hall() { const m = new Model(); m.cyl(6.6, 7.2, 0.8, 9, PAL.soil, 0, 0.4, 0); m.box(6.4, 2.6, 9, PAL.wood, 0, 2, 0, 0, 1.57); m.gable(8.6, 5, 11, PAL.thatch, 0, 2.8, 0, 1.57, PAL.wood2); m.box(1.7, 2.3, 0.2, PAL.dark, 0, 1.9, 3.25); m.box(11.4, 0.4, 0.5, PAL.wood2, 0, 7.8, 0);
    for (const s of [-1, 1]) { m.box(0.35, 3.4, 0.35, PAL.wood2, s * 5.4, 8.4, 0, 0, 0, s * -0.6); m.box(1.5, 2.6, 0.12, PAL.blue, s * 2.5, 2.1, 3.35); m.ball(0.42, PAL.ochre, s * 2.5, 2.4, 3.42, 1, 1, 0.4); m.cyl(0.12, 0.12, 7, 5, PAL.wood2, s * 5.2, 4, 3.6); m.box(1.3, 2.4, 0.08, PAL.blue, s * 5.2, 5.9, 3.7); m.ball(0.35, PAL.ochre, s * 5.2, 6, 3.76, 1, 1, 0.4); } return m.done(); },
  camp() { const m = new Model(); m.cyl(2.9, 3.1, 0.3, 8, PAL.soil, 0, 0.15, 0); m.cone(1.9, 3.2, 6, PAL.blue, -0.9, 1.8, -0.8); m.cone(1.4, 2.4, 6, PAL.ochre, 1.5, 1.4, -0.6); m.cone(1.1, 1.9, 6, PAL.thatch2, 0.1, 1.2, 1.7); m.cyl(0.1, 0.1, 5.4, 5, PAL.wood2, 1.6, 2.8, 1.6); m.box(1.2, 1.7, 0.08, PAL.blue, 1.6, 4.5, 1.65); m.cone(0.4, 0.8, 5, 0xf08a2c, -1.7, 0.6, 1.4); return m.done(); },
  hut() { const m = new Model(); m.cyl(1.5, 1.6, 1.4, 8, PAL.wood, 0, 0.7, 0); m.cone(2.2, 2.4, 8, PAL.thatch, 0, 2.5, 0); m.box(0.8, 1.2, 0.2, PAL.dark, 0, 0.7, 1.5); return m.done(); },
  gtower() { const m = new Model(); for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) m.box(0.22, 5, 0.22, PAL.wood2, x, 2.5, z); m.box(1.9, 0.2, 1.9, PAL.wood, 0, 4.4, 0); m.box(2, 0.7, 0.14, PAL.wood, 0, 4.9, 0.95); m.box(2, 0.7, 0.14, PAL.wood, 0, 4.9, -0.95); m.box(1.9, 0.14, 0.14, PAL.wood, 0, 2, 0.7, 0, 0, 0.8); m.cone(1.7, 1.5, 4, PAL.thatch, 0, 6.6, 0, 0, 0.785); m.box(0.7, 1.1, 0.08, PAL.blue, 0, 3.6, 1); return m.done(); },
  palisade() { const m = new Model(); for (const [x, z, h] of [[-0.65, -0.2, 2.7], [0, 0.15, 3.1], [0.65, -0.1, 2.8], [-0.15, -0.7, 2.6], [0.1, 0.72, 2.9]]) { m.cyl(0.36, 0.38, h, 5, PAL.wood, x, h / 2, z); m.cone(0.36, 0.6, 5, PAL.thatch2, x, h + 0.3, z); } return m.done(); },
};
const SCENERY = {
  olive() { const m = new Model(); m.cyl(0.18, 0.32, 1.5, 5, PAL.wood2, 0, 0.7, 0, 0, 0, 0.18); m.ball(1.15, 0x93a05c, -0.15, 2.2, 0, 1.15, 0.8, 1); m.ball(0.8, 0x7f8e4c, 0.75, 1.9, 0.35, 1, 0.8, 1); m.ball(0.7, 0xa5b06c, -0.7, 2.6, -0.4, 1, 0.8, 1); return m.done(); },
  cypress() { const m = new Model(); m.cyl(0.14, 0.2, 0.7, 5, PAL.wood2, 0, 0.35, 0); m.cone(0.72, 2.6, 6, 0x4f6b3c, 0, 1.9, 0); m.cone(0.55, 2.6, 6, 0x5b7945, 0, 3.3, 0, 0, 0.5); return m.done(); },
  pine() { const m = new Model(); m.cyl(0.16, 0.28, 2.9, 5, PAL.leather, 0, 1.4, 0, 0, 0, -0.08); m.ball(1.5, 0x5f7d3f, 0, 3.4, 0, 1.15, 0.45, 1.1); m.ball(1, 0x72914c, 0.3, 3.85, 0.1, 1.1, 0.45, 1); return m.done(); },
  marble() { const m = new Model(); m.ball(1.05, 0xe9e3d6, 0, 0.55, 0, 1, 0.85, 1); m.ball(0.7, 0xd8d0c0, 0.8, 0.4, 0.4); m.box(0.8, 0.7, 0.7, 0xf6f1e6, -0.7, 0.35, 0.6, 0.1, 0.5); return m.done(); },
  wheat() { const m = new Model(); for (let i = 0; i < 9; i++) m.cone(0.4, 0.95 + (i % 3) * 0.12, 4, i % 2 ? PAL.wheat : 0xd4a83f, ((i % 3) - 1) * 0.8 + (i % 2) * 0.15, 0.5, (Math.floor(i / 3) - 1) * 0.8, 0, i); return m.done(); },
  crag() { const g = new Model(); g.ball(1.25, 0xc8b99c, 0, 0.7, 0, 1, 1.25, 1); g.ball(0.8, 0xb5a58a, 0.8, 0.35, 0.3); g.ball(0.55, 0xd9ccb0, -0.6, 1.5, -0.1); return g.done(); },
};
