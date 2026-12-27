// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// Every figure and building, modelled in code. Soldiers face +z, right hand at -x. A soldier is one
// mesh whose vertices know their limb, so the graphics card can march a thousand of them.
'use strict';
const Models = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  const TILE = Tex.TILE;

  // ---- A kit that merges pieces, each with its surface, colour, limb and pivot ----
  class Kit {
    constructor(q) { this.q = q; this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.pv = []; this.idx = []; this.def = {}; }
    set(o) { this.def = o; return this; }
    add(g, o = {}) {
      o = { tile: TILE.plain, color: 0xffffff, part: 0, pivot: [0, 0, 0], dye: 0, metal: 0, glow: 0, rep: 1, ...this.def, ...o };
      if (o.planar) { g.computeBoundingBox(); const b = g.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) - b.min.x) / w, (P.getY(i) - b.min.y) / h); }
      const m = new THREE.Matrix4().compose(V(...(o.at || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))), typeof o.scale === 'number' ? V(o.scale, o.scale, o.scale) : V(...(o.scale || [1, 1, 1])));
      if (o.m) m.premultiply(o.m); g.applyMatrix4(m);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, b = this.p.length / 3, col = new THREE.Color(o.color), tx = o.tile % 4, ty = 3 - Math.floor(o.tile / 4);
      for (let i = 0; i < P.count; i++) {
        this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
        let u = U.getX(i) * o.rep, v = U.getY(i) * o.rep; if (o.rep > 1) { u = u % 1.0001; v = v % 1.0001; }
        this.u.push((tx + 0.04 + Math.min(1, Math.max(0, u)) * 0.92) / 4, (ty + 0.04 + Math.min(1, Math.max(0, v)) * 0.92) / 4);
        this.c.push(col.r, col.g, col.b, o.dye); this.l.push(o.part, o.metal, o.glow); this.pv.push(...o.pivot);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(b + i);
      return this;
    }
    limb(a, b, r0, r1, o = {}) { // a tapered round limb from a to b
      const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), o.seg || this.q.limb, 1, o.open || false);
      g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1))); return this.add(g, o);
    }
    lathe(pts, o = {}) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), o.seg || this.q.body), o); }
    ball(at, r, o = {}) { return this.add(new THREE.SphereGeometry(1, o.seg || this.q.body, Math.max(4, (this.q.body * 0.7) | 0)), { ...o, at, scale: typeof r === 'number' ? [r, r, r] : r }); }
    box(at, s, o = {}) { return this.add(new THREE.BoxGeometry(...s), { ...o, at }); }
    build() {
      const g = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
      g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('aCol', f(this.c, 4)); g.setAttribute('aLimb', f(this.l, 3)); g.setAttribute('aPivot', f(this.pv, 3)); g.setIndex(this.idx);
      g.tris = this.idx.length / 3; return g;
    }
  }
  const NEAR = { body: 12, limb: 8, fine: true }, FAR = { body: 6, limb: 4, fine: false };
  const SKIN = 0xc79a78, STEEL = 0xb9bec6, IRON = 0x8b8f96, OAK = 0x8a6440, HIDE = 0x6b4a30, LEATHER = 0x5d4029;
  const HIP = 0.92;
  function legs(k, trouser, boot, wide = 0.1) {
    for (const [s, part] of [[1, 1], [-1, 2]]) { const pivot = [s * wide, HIP, 0]; k.limb([s * wide, HIP + 0.02, 0], [s * (wide + 0.015), 0.5, 0.02], 0.095, 0.07, { tile: TILE.cloth, color: trouser, part, pivot }); k.limb([s * (wide + 0.015), 0.52, 0.02], [s * (wide + 0.015), 0.07, -0.02], 0.075, 0.055, { tile: TILE.leather, color: boot, part, pivot }); k.add(new THREE.SphereGeometry(1, k.q.limb, 4), { at: [s * (wide + 0.015), 0.06, 0.05], scale: [0.062, 0.062, 0.15], tile: TILE.leather, color: boot, part, pivot }); }
  }
  function arm(k, s, part, sleeve, col, dye, hand = [0.27, 1.12, 0.34], elbow = [0.32, 1.13, 0.0]) {
    const pivot = [s * 0.24, 1.4, 0]; k.limb([s * 0.23, 1.41, 0], [s * elbow[0], elbow[1], elbow[2]], 0.085, 0.068, { tile: sleeve, color: col, dye, part, pivot }); k.limb([s * elbow[0], elbow[1], elbow[2]], [s * hand[0], hand[1], hand[2]], 0.07, 0.05, { tile: sleeve, color: col, dye, part, pivot }); k.ball([s * hand[0], hand[1], hand[2] + 0.03], 0.055, { tile: TILE.leather, color: 0x7a5a42, part, pivot, seg: k.q.limb }); if (k.q.fine) k.ball([s * 0.24, 1.4, 0], [0.1, 0.1, 0.1], { tile: sleeve, color: col, dye, part, pivot, seg: 8 }); return pivot;
  }
  const headOf = (k, y, o = {}) => { k.limb([0, y - 0.2, 0], [0, y - 0.05, 0], 0.06, 0.055, { tile: TILE.skin, color: SKIN }); k.add(new THREE.SphereGeometry(1, k.q.body, 8), { at: [0, y, 0.01], rot: [0, -Math.PI / 2, 0], scale: [0.112, 0.135, 0.105], tile: TILE.skin, color: SKIN, ...o }); };
  function heater(k, part, pivot, at, size, rot) { const s = new THREE.Shape(); s.moveTo(-0.5, 0.55); s.quadraticCurveTo(0, 0.63, 0.5, 0.55); s.quadraticCurveTo(0.52, -0.1, 0, -0.72); s.quadraticCurveTo(-0.52, -0.1, -0.5, 0.55); k.add(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: k.q.fine, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: k.q.fine ? 5 : 2 }), { planar: true, at, rot, scale: size, tile: TILE.shield, color: 0xffffff, dye: 1, part, pivot }); if (k.q.fine) k.ball(at.map((v, i) => i === 2 ? v + 0.06 : v), [0.07, 0.07, 0.05], { tile: TILE.plate, color: STEEL, metal: 1, part, pivot, seg: 8 }); }

  function spearman(q) {
    const k = new Kit(q); legs(k, 0x6b5a44, 0x46301f);
    k.lathe([[0.27, 0.56], [0.255, 0.72], [0.215, 0.96], [0.235, 1.18], [0.26, 1.34], [0.2, 1.45], [0.08, 1.52]], { tile: TILE.quilt, color: 0xffffff, dye: 1, scale: [1, 1, 0.78] });
    k.lathe([[0.222, 0.93], [0.235, 0.96], [0.222, 1.0]], { tile: TILE.leather, color: LEATHER, scale: [1.04, 1, 0.84] });
    k.lathe([[0.27, 1.3], [0.225, 1.45], [0.12, 1.53], [0.09, 1.6]], { tile: TILE.mail, color: STEEL, metal: 0.7, scale: [1.02, 1, 0.84] });
    headOf(k, 1.66); k.lathe([[0.235, 1.7], [0.225, 1.725], [0.13, 1.75], [0.125, 1.81], [0.08, 1.88], [0, 1.9]], { tile: TILE.plate, color: STEEL, metal: 1 });
    const pr = arm(k, -1, 3, TILE.quilt, 0xffffff, 1), h = [-0.27, 1.12, 0.37];
    k.limb([h[0], 0.1, h[2]], [h[0], 2.75, h[2]], 0.021, 0.018, { tile: TILE.wood, color: OAK, part: 3, pivot: pr, seg: q.fine ? 6 : 3 }); k.add(new THREE.ConeGeometry(0.05, 0.34, q.fine ? 6 : 4), { at: [h[0], 2.9, h[2]], scale: [1, 1, 0.45], tile: TILE.plate, color: 0xd5dae2, metal: 1, part: 3, pivot: pr });
    const pl = arm(k, 1, 4, TILE.quilt, 0xffffff, 1, [0.2, 1.14, 0.3]); heater(k, 4, pl, [0.17, 1.12, 0.36], [0.62, 0.74, 0.8], [0, 0.12, 0]);
    if (q.fine) { k.limb([0.22, 0.98, -0.08], [0.27, 0.62, -0.2], 0.025, 0.02, { tile: TILE.leather, color: 0x3a281a }); k.box([-0.2, 0.9, 0.12], [0.1, 0.12, 0.07], { tile: TILE.leather, color: LEATHER }); }
    return k.build();
  }
  function archer(q) {
    const k = new Kit(q); legs(k, 0x5b5138, 0x4a3423, 0.09);
    k.lathe([[0.245, 0.68], [0.225, 0.8], [0.18, 0.97], [0.2, 1.2], [0.225, 1.34], [0.17, 1.45], [0.07, 1.51]], { tile: TILE.cloth, dye: 1, scale: [1, 1, 0.76] });
    k.lathe([[0.188, 0.94], [0.2, 0.97], [0.188, 1.0]], { tile: TILE.leather, color: LEATHER, scale: [1.04, 1, 0.84] });
    headOf(k, 1.62); // a hood with a long tail, and its cape on the shoulders
    k.lathe([[0.27, 1.32], [0.2, 1.46], [0.115, 1.53], [0.1, 1.55]], { tile: TILE.cloth, color: 0x6a5a3a, scale: [1, 1, 0.85] });
    k.add(new THREE.SphereGeometry(1, q.body, 8, 0, 6.2832, 0, 1.9), { at: [0, 1.64, -0.035], rot: [-0.35, 0, 0], scale: [0.14, 0.165, 0.15], tile: TILE.cloth, color: 0x6a5a3a }); k.limb([0, 1.74, -0.1], [0.02, 1.45, -0.32], 0.075, 0.02, { tile: TILE.cloth, color: 0x5c4d31 });
    k.limb([-0.12, 0.98, -0.2], [0.12, 1.55, -0.2], 0.07, 0.085, { tile: TILE.leather, color: 0x6e4a2b }); for (let i = 0; i < (q.fine ? 6 : 2); i++) k.limb([0.09 + (i % 3) * 0.03, 1.5, -0.22 + (i % 2) * 0.05], [0.13 + (i % 3) * 0.035, 1.72, -0.22 + (i % 2) * 0.05], 0.014, 0.03, { tile: TILE.hair, color: 0xe8e2d0, seg: 4 });
    arm(k, -1, 3, TILE.cloth, 0x9a8a6a, 0, [0.12, 1.36, 0.2], [0.36, 1.33, 0.04]);
    const pl = arm(k, 1, 4, TILE.cloth, 0x9a8a6a, 0, [0.16, 1.38, 0.58], [0.23, 1.38, 0.3]);
    const n = q.fine ? 8 : 4, pt = i => { const t = i / n * 2 - 1; return [0.16, 1.38 + t * 0.92, 0.64 - t * t * 0.3 + (Math.abs(t) > 0.93 ? 0.05 : 0)]; };
    for (let i = 0; i < n; i++) k.limb(pt(i), pt(i + 1), 0.022, 0.02, { tile: TILE.wood, color: 0xa87840, part: 4, pivot: pl, seg: 4 }); k.limb(pt(0), pt(n), 0.006, 0.006, { tile: TILE.plain, color: 0xe8e0c8, part: 4, pivot: pl, seg: 3 });
    if (q.fine) k.limb([-0.17, 0.97, 0.05], [-0.22, 0.6, 0.0], 0.022, 0.018, { tile: TILE.leather, color: 0x3a281a });
    return k.build();
  }
  function mage(q) {
    const k = new Kit(q), seg = q.fine ? 16 : 7; // a long robe in folds
    const robe = new THREE.LatheGeometry([[0.5, 0.02], [0.44, 0.22], [0.33, 0.62], [0.235, 0.98], [0.245, 1.2], [0.265, 1.36], [0.18, 1.47], [0.08, 1.53]].map(p => new THREE.Vector2(...p)), seg); const P = robe.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), P.getZ(i)), y = P.getY(i), f = 1 + Math.cos(a * 7) * 0.09 * Math.max(0, 1 - y / 0.95); P.setX(i, P.getX(i) * f); P.setZ(i, P.getZ(i) * f * 0.88); } robe.computeVertexNormals(); k.add(robe, { tile: TILE.robe, dye: 1 });
    k.lathe([[0.4, 1.08], [0.34, 1.25], [0.25, 1.43], [0.13, 1.53]], { tile: TILE.cloth, color: 0x3a3340, scale: [1, 1, 0.9] });
    headOf(k, 1.63); k.limb([0, 1.6, 0.09], [0, 1.28, 0.2], 0.085, 0.015, { tile: TILE.hair, color: 0xd8d2c4 }); // beard
    k.add(new THREE.SphereGeometry(1, q.body, 8, 0, 6.2832, 0, 1.85), { at: [0, 1.65, -0.04], rot: [-0.32, 0, 0], scale: [0.155, 0.18, 0.165], tile: TILE.robe, dye: 1 }); k.limb([0, 1.74, -0.05], [0, 2.16, -0.2], 0.125, 0.012, { tile: TILE.robe, dye: 1 }); // a tall peaked hood
    const p3 = [-0.24, 1.4, 0], p4 = [0.24, 1.4, 0]; k.limb([-0.22, 1.4, 0], [-0.33, 1.16, 0.32], 0.09, 0.19, { tile: TILE.robe, dye: 1, part: 3, pivot: p3 }); k.limb([0.22, 1.4, 0], [0.32, 1.12, 0.28], 0.09, 0.19, { tile: TILE.robe, dye: 1, part: 4, pivot: p4 });
    k.ball([-0.34, 1.15, 0.38], 0.055, { tile: TILE.skin, color: SKIN, part: 3, pivot: p3, seg: 6 }); k.ball([0.33, 1.1, 0.36], 0.055, { tile: TILE.skin, color: SKIN, part: 4, pivot: p4, seg: 6 });
    k.limb([-0.34, 0.03, 0.4], [-0.34, 2.15, 0.4], 0.03, 0.026, { tile: TILE.wood, color: 0x5c4028, part: 3, pivot: p3, seg: q.fine ? 6 : 4 }); // staff, its claw and the ember in it
    for (let i = 0; i < (q.fine ? 4 : 2); i++) { const a = i / (q.fine ? 4 : 2) * 6.283; k.limb([-0.34, 2.13, 0.4], [-0.34 + Math.cos(a) * 0.12, 2.32, 0.4 + Math.sin(a) * 0.12], 0.026, 0.016, { tile: TILE.wood, color: 0x5c4028, part: 3, pivot: p3, seg: 4 }); k.limb([-0.34 + Math.cos(a) * 0.12, 2.32, 0.4 + Math.sin(a) * 0.12], [-0.34 + Math.cos(a) * 0.05, 2.5, 0.4 + Math.sin(a) * 0.05], 0.018, 0.008, { tile: TILE.wood, color: 0x5c4028, part: 3, pivot: p3, seg: 4 }); }
    k.add(new THREE.OctahedronGeometry(0.095, q.fine ? 1 : 0), { at: [-0.34, 2.33, 0.4], scale: [0.85, 1.3, 0.85], tile: TILE.crystal, color: 0xffa040, glow: 1, part: 3, pivot: p3 });
    if (q.fine) k.box([0.27, 0.95, 0.14], [0.17, 0.23, 0.08], { rot: [0, 0.5, 0], tile: TILE.leather, color: 0x5a2f22 });
    return k.build();
  }
  function brigand(q) {
    const k = new Kit(q); legs(k, 0x4d4334, 0x3b2c1f, 0.12);
    k.lathe([[0.28, 0.66], [0.27, 0.8], [0.23, 0.97], [0.27, 1.18], [0.3, 1.34], [0.2, 1.46], [0.08, 1.52]], { tile: TILE.leather, color: 0x6e5138, scale: [1, 1, 0.8] });
    k.lathe([[0.4, 1.2], [0.42, 1.3], [0.33, 1.45], [0.15, 1.56]], { tile: TILE.fur, color: 0x6f5a44, scale: [1, 1, 0.82] }); // a fur mantle
    headOf(k, 1.62); k.ball([0, 1.68, -0.03], [0.135, 0.13, 0.14], { tile: TILE.hair, color: 0x3a2a1c }); k.limb([0, 1.57, 0.08], [0, 1.4, 0.13], 0.085, 0.03, { tile: TILE.hair, color: 0x3a2a1c });
    const p = arm(k, -1, 3, TILE.leather, 0x8a6a4c, 0, [0.14, 1.12, 0.36], [0.4, 1.12, 0.1]), o = { part: 3, pivot: p }; k.limb([0.36, 1.35, 0.02], [0.4, 1.1, 0.14], 0.09, 0.07, { ...o, tile: TILE.leather, color: 0x8a6a4c }); k.limb([0.4, 1.1, 0.14], [0.05, 0.98, 0.38], 0.07, 0.05, { ...o, tile: TILE.leather, color: 0x8a6a4c });
    k.limb([0.1, 0.8, 0.4], [-0.38, 2.02, 0.4], 0.026, 0.026, { ...o, tile: TILE.wood, color: OAK, seg: 5 }); // a long axe
    const s = new THREE.Shape(); s.moveTo(0, -0.07); s.lineTo(0.26, -0.24); s.quadraticCurveTo(0.36, 0, 0.26, 0.24); s.lineTo(0, 0.07); k.add(new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: false, curveSegments: 4 }), { ...o, planar: true, at: [-0.35, 1.93, 0.38], rot: [0, 0, Math.PI + 0.36], tile: TILE.plate, color: STEEL, metal: 1 });
    if (q.fine) k.lathe([[0.24, 0.93], [0.25, 0.97], [0.24, 1.01]], { tile: TILE.leather, color: 0x2e2118, scale: [1.05, 1, 0.88] });
    return k.build();
  }
  function knight(q) {
    const k = new Kit(q), hide = 0x8a6548;
    // the horse: barrel, chest, haunch, neck, head, legs that move, tail
    k.ball([0, 1.2, 0.02], [0.33, 0.36, 0.82], { tile: TILE.hide, color: hide }); k.ball([0, 1.22, -0.55], [0.34, 0.39, 0.42], { tile: TILE.hide, color: hide }); k.ball([0, 1.22, 0.52], [0.31, 0.4, 0.38], { tile: TILE.hide, color: hide });
    const pn = [0, 1.35, 0.6], N = { part: 5, pivot: pn }; k.limb([0, 1.28, 0.55], [0, 1.98, 1.06], 0.27, 0.135, { ...N, tile: TILE.caparison, dye: 1 }); k.limb([0, 2.0, 1.0], [0, 1.72, 1.5], 0.145, 0.085, { ...N, tile: TILE.hide, color: hide }); k.limb([0, 2.02, 1.08], [0, 1.82, 1.46], 0.125, 0.07, { ...N, tile: TILE.plate, color: STEEL, metal: 1, at: [0, 0.035, 0.02] }); k.ball([0, 1.71, 1.51], [0.08, 0.08, 0.075], { ...N, tile: TILE.leather, color: 0x4a3528, seg: 6 });
    for (const s of [1, -1]) k.add(new THREE.ConeGeometry(0.045, 0.16, 4), { ...N, at: [s * 0.075, 2.14, 1.0], tile: TILE.hide, color: hide }); if (q.fine) for (let i = 0; i < 6; i++) { const t = i / 6; k.box([0, 1.6 + t * 0.52, 0.62 + t * 0.36], [0.05, 0.24, 0.16], { ...N, rot: [0.6, 0, 0], tile: TILE.hair, color: 0x2b1d14 }); }
    for (const [x, z, part] of [[0.19, 0.55, 6], [-0.19, 0.55, 7], [0.2, -0.6, 8], [-0.2, -0.6, 9]]) { const pivot = [x, 1.12, z], o = { part, pivot }, b = z < 0 ? -0.1 : 0.03; k.limb([x, 1.18, z], [x, 0.6, z + b], 0.13, 0.068, { ...o, tile: TILE.hide, color: hide }); k.limb([x, 0.62, z + b], [x, 0.1, z + b * 0.3], 0.062, 0.05, { ...o, tile: TILE.hide, color: 0x5a4030 }); k.limb([x, 0.13, z + b * 0.3], [x, 0, z + b * 0.3 + 0.03], 0.06, 0.082, { ...o, tile: TILE.leather, color: 0x2a201a }); }
    k.limb([0, 1.42, -0.88], [0, 0.72, -1.16], 0.085, 0.03, { part: 10, pivot: [0, 1.4, -0.88], tile: TILE.hair, color: 0x2b1d14 });
    // the caparison: a skirt of cloth to the knee, open in front of the legs
    const skirt = new THREE.CylinderGeometry(0.4, 0.5, 0.86, q.fine ? 20 : 8, q.fine ? 2 : 1, true), P = skirt.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), P.getZ(i)), low = (0.43 - P.getY(i)) / 0.86; P.setX(i, P.getX(i) * (0.95 + Math.cos(a * 9) * 0.05 * low)); P.setZ(i, P.getZ(i) * (2.2 + Math.cos(a * 9) * 0.05 * low)); } skirt.computeVertexNormals(); k.add(skirt, { at: [0, 1.0, -0.03], tile: TILE.caparison, dye: 1 }); k.ball([0, 1.36, -0.05], [0.385, 0.2, 0.9], { tile: TILE.caparison, dye: 1 });
    // the rider
    k.box([0, 1.62, -0.28], [0.42, 0.26, 0.09], { tile: TILE.leather, color: LEATHER }); for (const s of [1, -1]) { k.limb([s * 0.17, 1.58, -0.02], [s * 0.42, 1.22, 0.2], 0.12, 0.09, { tile: TILE.mail, color: STEEL, metal: 0.7 }); k.limb([s * 0.42, 1.24, 0.2], [s * 0.45, 0.8, 0.1], 0.085, 0.06, { tile: TILE.plate, color: STEEL, metal: 1 }); k.ball([s * 0.45, 0.77, 0.17], [0.06, 0.055, 0.15], { tile: TILE.plate, color: IRON, metal: 1, seg: 6 }); }
    k.lathe([[0.27, 1.42], [0.23, 1.62], [0.235, 1.8], [0.285, 2.0], [0.21, 2.13], [0.09, 2.19]], { tile: TILE.shield, dye: 1, scale: [1, 1, 0.8] }); k.lathe([[0.29, 1.98], [0.225, 2.12], [0.12, 2.2]], { tile: TILE.mail, color: STEEL, metal: 0.8, scale: [1.04, 1, 0.9] });
    k.lathe([[0.135, 2.16], [0.155, 2.3], [0.15, 2.44], [0.1, 2.5], [0, 2.52]], { tile: TILE.plate, color: 0xc9ced6, metal: 1, at: [0, 0, 0.01] }); k.box([0, 2.36, 0.15], [0.2, 0.028, 0.03], { tile: TILE.plain, color: 0x0b0b0d }); if (q.fine) k.box([0, 2.3, 0.155], [0.025, 0.2, 0.02], { tile: TILE.plate, color: 0xd8c27c, metal: 1 });
    k.limb([0, 2.5, 0], [0, 2.78, -0.14], 0.035, 0.075, { tile: TILE.hair, dye: 1 }); k.limb([0, 2.76, -0.12], [0, 2.52, -0.36], 0.075, 0.025, { tile: TILE.hair, dye: 1 });
    const p3 = [-0.28, 2.05, 0], o3 = { part: 3, pivot: p3 }; k.ball(p3, [0.12, 0.12, 0.12], { ...o3, tile: TILE.plate, color: STEEL, metal: 1, seg: 8 }); k.limb(p3, [-0.38, 1.78, 0.02], 0.09, 0.075, { ...o3, tile: TILE.mail, color: STEEL, metal: 0.8 }); k.limb([-0.38, 1.78, 0.02], [-0.34, 1.76, 0.33], 0.075, 0.058, { ...o3, tile: TILE.plate, color: STEEL, metal: 1 }); k.ball([-0.34, 1.76, 0.37], 0.066, { ...o3, tile: TILE.plate, color: IRON, metal: 1, seg: 6 });
    k.limb([-0.34, 1.0, 0.38], [-0.34, 1.98, 0.38], 0.032, 0.036, { ...o3, tile: TILE.wood, color: 0xb58a58, seg: 6 }); k.add(new THREE.ConeGeometry(0.1, 0.2, q.limb), { ...o3, at: [-0.34, 1.96, 0.38], rot: [Math.PI, 0, 0], tile: TILE.plate, color: STEEL, metal: 1 }); k.limb([-0.34, 1.98, 0.38], [-0.34, 4.0, 0.38], 0.034, 0.018, { ...o3, tile: TILE.wood, dye: 0.75, color: 0xc9a878, seg: 6 }); k.add(new THREE.ConeGeometry(0.036, 0.24, 5), { ...o3, at: [-0.34, 4.1, 0.38], tile: TILE.plate, color: 0xd5dae2, metal: 1 });
    const p4 = [0.28, 2.05, 0]; k.limb(p4, [0.38, 1.78, 0.06], 0.09, 0.075, { part: 4, pivot: p4, tile: TILE.mail, color: STEEL, metal: 0.8 }); k.limb([0.38, 1.78, 0.06], [0.24, 1.74, 0.32], 0.075, 0.055, { part: 4, pivot: p4, tile: TILE.plate, color: STEEL, metal: 1 }); heater(k, 4, p4, [0.36, 1.8, 0.26], [0.52, 0.62, 0.8], [0, 0.75, 0]);
    return k.build();
  }
  const makers = [spearman, archer, knight, mage, brigand];
  const soldiers = makers.map(f => ({ near: f(NEAR), far: f(FAR) }));

  // ---- Buildings: pieces sorted by surface, one mesh a surface for the whole valley ----
  class Yard {
    constructor() { this.b = {}; }
    put(mat, g, m) { g.applyMatrix4(m); const k = this.b[mat] = this.b[mat] || { p: [], n: [], u: [], i: [] }, b = k.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { k.p.push(P.getX(i), P.getY(i), P.getZ(i)); k.n.push(N.getX(i), N.getY(i), N.getZ(i)); k.u.push(U.getX(i), U.getY(i)); } if (g.index) for (let i = 0; i < g.index.count; i++) k.i.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) k.i.push(b + i); }
    // a box whose surface keeps its size in metres; `s` metres to a repeat
    box(mat, m, at, size, s = 4, rot = [0, 0, 0], turn = false) { const [w, h, d] = size, g = new THREE.BoxGeometry(w, h, d), U = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i, a = U.getX(k) * dims[f][0] / s, b = U.getY(k) * dims[f][1] / s; if (turn) U.setXY(k, b, a); else U.setXY(k, a + at[0] * 0.13, b + at[1] * 0.0); } this.put(mat, g, new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)).premultiply(m)); }
    cyl(mat, m, at, r0, r1, h, seg = 14, s = 4, open = false) { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), U = g.attributes.uv, ru = Math.max(1, Math.round(6.283 * Math.max(r0, r1) / s)); for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * ru, U.getY(i) * h / s); this.put(mat, g, new THREE.Matrix4().makeTranslation(...at).premultiply(m)); }
    build(mats) { const out = []; for (const k in this.b) { const s = this.b[k], g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', f(s.p, 3)); g.setAttribute('normal', f(s.n, 3)); g.setAttribute('uv', f(s.u, 2)); g.setIndex(s.i); const m = new THREE.Mesh(g, mats[k]); m.castShadow = m.receiveShadow = true; out.push(m); } return out; }
  }
  const place = (x, y, z, r = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, r), V(s, s, s));
  // walls and a steep roof, gables to the sides (along x)
  function gable(y, m, w, d, wall, roof, o = {}) {
    const wm = o.wall || 'timber', rm = o.roof || 'thatch', over = o.over ?? 0.55, th = o.th ?? 0.42, base = o.base ?? 0.7, len = w + over * 1.7, y0 = base + wall;
    y.box('stone', m, [0, base / 2 - 0.9, 0], [w + 0.3, base + 1.8, d + 0.3], 3); const ws = wm === 'timber' ? 1 : 0;
    // walls: a timber bay is one repeat wide
    for (const [sx, sz, L, r] of [[0, 1, w, 0], [0, -1, w, Math.PI], [1, 0, d, Math.PI / 2], [-1, 0, d, -Math.PI / 2]]) { const g = new THREE.PlaneGeometry(L, wall), U = g.attributes.uv, n = ws ? Math.max(1, Math.round(L / 3)) : L / 3; for (let i = 0; i < 4; i++) U.setXY(i, U.getX(i) * n, U.getY(i) * (ws ? 1 : wall / 3)); y.put(wm, g, new THREE.Matrix4().compose(V(sx * w / 2, base + wall / 2, sz * d / 2), new THREE.Quaternion().setFromAxisAngle(UP, r), V(1, 1, 1)).premultiply(m)); }
    for (const s of [1, -1]) { const t = new THREE.Shape(); t.moveTo(-d / 2, 0); t.lineTo(d / 2, 0); t.lineTo(0, roof); const g = new THREE.ShapeGeometry(t), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 3, U.getY(i) / 3); y.put(o.gableMat || 'planks', g, new THREE.Matrix4().compose(V(s * w / 2, y0, 0), new THREE.Quaternion().setFromAxisAngle(UP, s * Math.PI / 2), V(1, 1, 1)).premultiply(m)); }
    const a = Math.atan2(roof, d / 2), L = Math.hypot(roof, d / 2) + over; for (const s of [1, -1]) { const cx = (d / 4 + Math.cos(a) * over / 2) * s, cy = y0 + roof / 2 - Math.sin(a) * over / 2; const g = new THREE.BoxGeometry(len, L, th), U = g.attributes.uv, D = [[th, L], [th, L], [len, th], [len, th], [len, L], [len, L]]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; U.setXY(k, U.getX(k) * D[f][0] / 3.4, U.getY(k) * D[f][1] / 3.4); } y.put(rm, g, new THREE.Matrix4().compose(V(0, cy + th * 0.42, cx + s * th * 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-s * (Math.PI / 2 - a), 0, 0)), V(1, 1, 1)).premultiply(m)); }
    const rg = new THREE.CylinderGeometry(th * 0.62, th * 0.62, len + 0.05, 7); y.put(rm, rg, new THREE.Matrix4().compose(V(0, y0 + roof + th * 0.42, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), V(1, 1, 1)).premultiply(m));
  }
  function buildings() {
    const y = new Yard(), W = World, chimneys = [], { tr } = Tex;
    for (const h of W.houses) {
      const gy = W.height(h.x, h.z), m = place(h.x, gy, h.z, h.rot);
      if (h.kind === 'hall') { gable(y, m, h.w, h.d, 3.1, 4.6, { base: 1.2, th: 0.5 }); gable(y, m.clone().multiply(place(1.5, 0, 3.6, Math.PI / 2)), 4.6, 4.2, 3.1, 3, { base: 1.2, th: 0.4 }); y.box('stone', m, [-h.w * 0.28, 5, 0], [1.3, 10.4, 1.3], 3); chimneys.push([h.x - Math.cos(h.rot) * h.w * 0.28, gy + 10.4, h.z + Math.sin(h.rot) * h.w * 0.28]); }
      else if (h.kind === 'barn') { gable(y, m, h.w, h.d + 0.6, 2.6, 3.5, { wall: 'planks', base: 0.4 }); y.box('planks', m, [0, 1.55, (h.d + 0.6) / 2 + 0.05], [2.6, 2.5, 0.12], 2.2); }
      else { gable(y, m, h.w, h.d, 2.5, 3.6); y.box('stone', m, [h.w * 0.3, 3.7, 0.4], [1, 7.4, 1], 3); chimneys.push([h.x + Math.cos(h.rot) * h.w * 0.3, gy + 7.5, h.z - Math.sin(h.rot) * h.w * 0.3]); y.box('planks', m, [-h.w * 0.12, 1.5, h.d / 2 + 0.06], [1.15, 2.1, 0.12], 2); if (tr() < 0.5) { const l = m.clone().multiply(place(h.w * 0.12, 0, -h.d / 2 - 1.1)); gable(y, l, h.w * 0.6, 2.2, 1.5, 1.1, { wall: 'planks', base: 0.3, over: 0.3, th: 0.3 }); } }
      if (tr() < 0.6) { const a = m.clone().multiply(place(h.w / 2 + 1.3, 0, tr() * 2 - 1)); for (let i = 0; i < 7; i++) { const g = new THREE.CylinderGeometry(0.17, 0.17, 1.7, 6); y.put('bark', g, new THREE.Matrix4().compose(V((i % 4 - 1.5) * 0.36 + (i > 3 ? 0.18 : 0), 0.2 + (i > 3 ? 0.3 : 0), 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V(1, 1, 1)).premultiply(a)); } }
    }
    for (const v of W.villages) { const gy = W.height(v.x + 5, v.z + 5), m = place(v.x + 5, gy, v.z + 5); y.cyl('stone', m, [0, 0.35, 0], 1.05, 1, 1.3, 12, 2); y.box('planks', m, [-0.95, 1.4, 0], [0.14, 2.4, 0.14], 2); y.box('planks', m, [0.95, 1.4, 0], [0.14, 2.4, 0.14], 2); for (const s of [1, -1]) y.box('planks', m, [0, 2.75, s * 0.45], [2.5, 0.08, 1.15], 2, [s * 0.62, 0, 0]); }
    // fences and hayricks by the fields
    for (const f of W.fields) { const c = Math.cos(f.rot), s = Math.sin(f.rot), pt = (a, b) => [f.x + a * c + b * s, f.z - a * s + b * c]; const w = f.w / 2 + 1.3, d = f.d / 2 + 1.3, run = (a0, b0, a1, b1) => { const n = Math.round(Math.hypot(a1 - a0, b1 - b0) / 2.6); for (let i = 0; i < n; i++) { if (tr() < 0.12) continue; const p = pt(a0 + (a1 - a0) * i / n, b0 + (b1 - b0) * i / n), q = pt(a0 + (a1 - a0) * (i + 1) / n, b0 + (b1 - b0) * (i + 1) / n), h0 = W.height(...p), h1 = W.height(...q), L = Math.hypot(q[0] - p[0], q[1] - p[1]), r = Math.atan2(-(q[1] - p[1]), q[0] - p[0]), m = place(p[0], h0, p[1], r); y.box('planks', m, [0, 0.45, 0], [0.13, 1.2, 0.13], 2, [tr() * 0.1, 0, tr() * 0.12 - 0.06], true); for (const hh of [0.45, 0.85]) y.box('planks', m, [L / 2, hh + (h1 - h0) / 2, 0.08], [L + 0.2, 0.1, 0.06], 2, [0, 0, Math.atan2(h1 - h0, L)], true); } }; run(-w, -d, w, -d); run(-w, d, w, d); if (f.crop !== 'stubble') run(-w, -d, -w, d);
      if (f.crop === 'stubble') for (let i = 0; i < 4; i++) { const p = pt((tr() - 0.5) * f.w * 0.7, (tr() - 0.5) * f.d * 0.7), g = new THREE.LatheGeometry([[1.25, 0], [1.45, 0.9], [1.2, 1.7], [0.5, 2.5], [0, 2.8]].map(q => new THREE.Vector2(...q)), 10); y.put('thatch', g, place(p[0], W.height(...p) - 0.1, p[1], tr() * 6, 0.8 + tr() * 0.4)); } }
    for (const c of W.castles) castle(y, c, chimneys);
    bridge(y);
    { const M = W.mill, gy = W.height(M.x, M.z), m = place(M.x, gy, M.z, 0.6); y.cyl('stone', m, [0, 1, 0], 3.7, 3.3, 5, 14, 3); y.cyl('planks', m, [0, 6.5, 0], 3.2, 2.2, 6.6, 12, 2.6); y.cyl('thatch', m, [0, 11, 0], 2.7, 0.2, 2.7, 12, 3); y.box('planks', m, [0, 1.6, 3.5], [1.3, 2.4, 0.3], 2); y.box('planks', m, [0, 9.4, 2.7], [0.4, 0.4, 2.4], 2); }
    return { yard: y, chimneys };
  }
  function crown(y, m, r, h, n, s = 1) { for (let i = 0; i < n; i++) { const a = i / n * 6.283; y.box('stone', m, [Math.sin(a) * r, h, Math.cos(a) * r], [0.95 * s, 1.1 * s, 0.6 * s], 3, [0, a, 0]); } }
  function castle(y, c, chimneys) {
    const m = place(c.x, c.h - 0.4, c.z, c.side === 0 ? 0 : Math.PI), R = 23, n = 8, at = i => { const a = (i + 0.5) / n * 6.283; return [Math.cos(a) * R, Math.sin(a) * R]; };
    for (let i = 0; i < n; i++) { const [ax, az] = at(i), [bx, bz] = at(i + 1), L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, r = Math.atan2(-(bz - az), bx - ax), gate = i === n - 1, w = m.clone().multiply(place(mx, 0, mz, r));
      if (gate) { for (const s of [1, -1]) y.box('stone', w, [s * (L / 4 + 1.6), 3, 0], [L / 2 - 3, 10, 2.4], 4.5); y.box('stone', w, [0, 8, 0], [7, 4.4, 4.2], 4.5); for (const s of [1, -1]) { y.cyl('stone', w, [s * 4.4, 4, 0], 2.7, 2.4, 13, 14, 4.5); crown(y, w.clone().multiply(place(s * 4.4, 0, 0)), 2.35, 10.9, 9); } y.box('planks', w, [0, 2.8, 0], [5, 6.6, 0.5], 2.4); y.box('dark', w, [0, 2.8, -1.4], [5, 6.6, 0.2], 3); y.box('dark', w, [0, 2.8, 1.4], [0.1, 6.6, 0.1], 3); }
      else { y.box('stone', w, [0, 3, 0], [L, 10, 2.2], 4.5); y.box('planks', w, [0, 7.4, 1.7], [L, 0.22, 1.5], 2.2); }
      const cn = Math.floor(L / 1.9); for (let k = 0; k < cn; k++) { const u = (k + 0.5) / cn * L - L / 2; if (gate && Math.abs(u) < 7) continue; for (const s of [-0.85]) y.box('stone', w, [u, 8.55, s], [1.05, 1.15, 0.55], 3); if (k % 3 === 1 && !gate) for (const s of [1.12, -1.12]) y.box('dark', w, [u, 4.6, s], [0.22, 1.5, 0.08], 3); }
      const tw = m.clone().multiply(place(ax, 0, az)); y.cyl('stone', tw, [0, 4.2, 0], 3.5, 3.05, 14, 16, 4.5); y.cyl('stone', tw, [0, 11.3, 0], 3.05, 3.5, 0.9, 16, 4.5); crown(y, tw, 3.2, 12.2, 11); if (i % 2) { y.cyl('slate', tw, [0, 14.6, 0], 3.3, 0.05, 5, 14, 3); y.cyl('stone', tw, [0, 12, 0], 2.4, 2.4, 1.6, 12, 4); } }
    const K = m.clone().multiply(place(-6, 0, -3)); y.box('stone', K, [0, 8, 0], [13, 20, 12], 5); y.box('stone', K, [0, 18.2, 0], [13.9, 1, 12.9], 5); for (const s of [1, -1]) { for (let i = 0; i < 7; i++) y.box('stone', K, [-6 + i * 2, 19.3, s * 6], [1.1, 1.3, 0.6], 3); for (let i = 0; i < 6; i++) y.box('stone', K, [s * 6.6, 19.3, -5 + i * 2], [0.6, 1.3, 1.1], 3); for (const t of [1, -1]) { const q = K.clone().multiply(place(s * 6.4, 0, t * 5.9)); y.cyl('stone', q, [0, 9, 0], 1.9, 1.8, 24, 12, 4.5); y.cyl('slate', q, [0, 23.2, 0], 2.4, 0.05, 4.8, 12, 3); } for (let i = 0; i < 3; i++) for (const h of [7, 12.5]) { y.box('dark', K, [-3.6 + i * 3.6, h, s * 6.03], [0.7, 1.9, 0.1], 3); y.box('dark', K, [s * 6.53, h, -3 + i * 3], [0.1, 1.9, 0.7], 3); } }
    gable(y, m.clone().multiply(place(6, 0.2, 9, 0.5)), 11, 6, 3.4, 4, { roof: 'slate', th: 0.25 }); gable(y, m.clone().multiply(place(7, 0.2, -11, -0.6)), 8, 5, 2.6, 3.2); const p = V(-6, 26, -3).applyMatrix4(m); c.flag = [p.x, p.y, p.z]; const g = V(6, 9, 9).applyMatrix4(m); chimneys.push([g.x, g.y, g.z]); c.fireAt = [[0, 9, 0], [-8, 15, 4], [8, 8, 8], [6, 7, -10], [15, 8, 0]].map(q => { const e = V(...q).applyMatrix4(m); return [e.x, e.y, e.z]; });
  }
  function bridge(y) {
    const B = World.bridge, L = B.halfL + 3, s = new THREE.Shape(), top = x => B.y + 1.1 * (1 - Math.min(1, (x / B.halfL) ** 2)); s.moveTo(-L, -4); for (let i = 0; i <= 16; i++) { const x = -L + i / 16 * L * 2; s.lineTo(x, top(x) - 0.06); } s.lineTo(L, -4); s.lineTo(-L, -4);
    for (const [x, r] of [[-9.2, 3.1], [0, 3.9], [9.2, 3.1]]) { const h = new THREE.Path(); h.moveTo(x - r, -3.6); h.lineTo(x - r, -1.6); h.absarc(x, -1.6, r, Math.PI, 0, true); h.lineTo(x + r, -3.6); h.lineTo(x - r, -3.6); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: B.halfW * 2, bevelEnabled: false, curveSegments: 10 }), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 4, U.getY(i) / 4); y.put('stone', g, new THREE.Matrix4().makeTranslation(B.x, 0, B.z - B.halfW));
    for (const e of [1, -1]) for (let i = 0; i < 14; i++) { const x0 = -L + i / 14 * L * 2, x1 = -L + (i + 1) / 14 * L * 2, h = (top(x0) + top(x1)) / 2, a = Math.atan2(top(x1) - top(x0), x1 - x0); y.box('stone', place(B.x, 0, B.z), [(x0 + x1) / 2, h + 0.4, e * (B.halfW - 0.05)], [x1 - x0 + 0.05, 1.05, 0.5], 4, [0, 0, a]); }
  }
  // the mill's sails, turning on their own
  function sails() { const y = new Yard(), m = new THREE.Matrix4(); for (let i = 0; i < 4; i++) { const r = new THREE.Matrix4().makeRotationZ(i * Math.PI / 2); y.box('planks', r, [0, 3.6, 0], [0.18, 7.2, 0.18], 2, [0, 0, 0], true); y.box('cloth', r, [0.65, 4.4, 0.02], [1.2, 5, 0.04], 3); for (let k = 0; k < 6; k++) y.box('planks', r, [0.62, 2 + k * 0.96, 0.05], [1.3, 0.07, 0.07], 2, [0, 0, 0]); } return y; }

  // ---- Trees: a trunk with boughs, and cards of leaves whose light falls as on a round crown ----
  function tree(kind) {
    const { tr } = Tex, wood = new Yard(), I = new THREE.Matrix4(), p = [], n = [], u = [], idx = [], c = V(0, kind ? 5.4 : 5.7, 0);
    const bough = (a, b, r0, r1) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), 7), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 2, U.getY(i) * d.length() / 2); wood.put('bark', g, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1))); };
    const card = (x, y, z, s, tilt, yaw, roll = 0) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, roll, 'YXZ')), b = p.length / 3; for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const e = V(a * s, d * s, 0).applyQuaternion(q).add(V(x, y, z)), k = e.clone().sub(c).multiply(V(1, kind ? 0.5 : 1, 1)).normalize(); k.y += 0.25; k.normalize(); p.push(e.x, e.y, e.z); n.push(k.x, k.y, k.z); u.push((a + 1) / 2, (d + 1) / 2); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    if (!kind) { bough([0, -0.6, 0], [0.12, 3.3, 0.05], 0.4, 0.24); for (let i = 0; i < 5; i++) { const a = i * 1.26 + tr() * 0.6; bough([0.1, 2.4 + i * 0.25, 0], [Math.cos(a) * 1.7, 4.6 + tr() * 1.4, Math.sin(a) * 1.7], 0.16, 0.06); } for (let i = 0; i < 50; i++) { const t = i / 50, ph = Math.acos(1 - 1.72 * t), a = i * 2.4, r = 2.35 + tr() * 0.6; card(Math.sin(ph) * Math.cos(a) * r * 1.08, 5.4 + Math.cos(ph) * r * 1.02, Math.sin(ph) * Math.sin(a) * r * 1.08, 1.12 + tr() * 0.45, (tr() - 0.5) * 1.5, tr() * 6.283, tr() * 6.28); } }
    else { bough([0, -0.6, 0], [0, 9.2, 0], 0.27, 0.05); for (let t = 0; t < 8; t++) { const y = 1.7 + t * 1.05, r = 2.25 * (1 - t / 8.6), m = t < 5 ? 6 : 4; for (let i = 0; i < m; i++) { const a = i / m * 6.283 + t * 0.7; card(Math.cos(a) * r * 0.55, y, Math.sin(a) * r * 0.55, 0.45 + r * 0.55, -1.02, Math.PI / 2 - a); } } card(0, 9.4, 0, 0.7, 0, 0); card(0, 9.4, 0, 0.7, 0, 1.57); }
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', f(p, 3)); g.setAttribute('normal', f(n, 3)); g.setAttribute('uv', f(u, 2)); g.setIndex(idx); return { wood, leaves: g };
  }
  return { soldiers, buildings, sails, tree, Kit, place, NEAR, FAR };
})();
