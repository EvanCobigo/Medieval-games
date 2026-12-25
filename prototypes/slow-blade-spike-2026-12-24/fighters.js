// PROTOTYPE - NOT FOR PRODUCTION
// The two fighters. Turns a packed set of meshes (assets/bone.js, assets/ink.js) into one moving, lit
// figure on one skeleton: SB.Fighters.create('bone' | 'ink', { quality }) -> view.
// First version: plain physical materials per kind. A missing pack falls back to a grey stand-in.
'use strict';
window.SB = window.SB || {};
(() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const A = SB.assets, I4 = new THREE.Matrix4();

  // ---- Materials ------------------------------------------------------------------------------
  const KIND = {
    skin: { roughness: 1, color: 0xffffff }, eye: { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }, hair: { roughness: 0.6, alphaTest: 0.35, side: THREE.DoubleSide },
    linen: { sheen: 0.6, sheenRoughness: 0.6 }, wool: { sheen: 0.8, sheenRoughness: 0.75 }, undersuit: { sheen: 0.35, sheenRoughness: 0.5 },
    ceramic: { clearcoat: 0.8, clearcoatRoughness: 0.16 }, lacquer: { clearcoat: 0.6, clearcoatRoughness: 0.26 }, metal: {}, leather: { sheen: 0.15, sheenRoughness: 0.5 },
  };
  const PLAIN = { skin: 0xb59a86, eye: 0xdedad2, hair: 0x1d1a18, linen: 0xb9b2a4, wool: 0x1b1b1d, undersuit: 0x222326, ceramic: 0xd9d6cf, lacquer: 0x17181a, metal: 0xb8bcc2, leather: 0x1c1a19 };
  const mats = {};
  function material(meta, extra = {}) {
    const kind = KIND[meta.kind] ? meta.kind : 'linen', maps = meta.maps || {}, key = kind + JSON.stringify(maps) + JSON.stringify(extra);
    if (mats[key]) return mats[key];
    const tex = (n, o) => n && A.has(n) ? A.texture(n, o) : null, m = new THREE.MeshPhysicalMaterial({ ...KIND[kind], ...extra });
    m.map = tex(maps.color, { srgb: true }); if (!m.map) m.color.setHex(PLAIN[kind]);
    m.normalMap = tex(maps.normal); const orm = tex(maps.orm);
    if (orm) { m.aoMap = m.roughnessMap = orm; m.roughness = 1; if (kind !== 'skin') { m.metalnessMap = orm; m.metalness = 1; } }
    else if (kind === 'metal') { m.metalness = 1; m.roughness = 0.28; } else if (kind === 'lacquer') m.roughness = 0.4; else if (kind !== 'eye') m.roughness = 0.75;
    if (extra.vertexColors) m.vertexColors = true;
    if (m.sheen) m.sheenColor.set(kind === 'linen' ? 0x8f8a80 : 0x3a3a3e);
    m.name = kind; return mats[key] = m;
  }

  // ---- Stand-in when a pack is missing ----------------------------------------------------------
  /** Capsules along the bones: ugly, but it moves and never fails. */
  function dummy(rig) {
    const I = SB.Rig.I, pos = [], nor = [], idx = [], wgt = [], tri = [], r = { pelvis: 0.13, spine1: 0.12, spine2: 0.13, spine3: 0.1, neck: 0.055, head: 0.085, arm: 0.05, fore: 0.042, thigh: 0.078, shin: 0.052, foot: 0.04 };
    const cap = (a, b, ra, rb, bone) => {
      const d = b.clone().sub(a), L = d.length() || 0.01, q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), g = new THREE.CapsuleGeometry(1, 1, 5, 14), p = g.attributes.position, n = g.attributes.normal, base = pos.length / 3, v = V();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const up = v.y > 0, rr = up ? rb : ra; v.set(v.x * rr, up ? L + (v.y - 0.5) * rr : (v.y + 0.5) * rr, v.z * rr).applyQuaternion(q).add(a); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyQuaternion(q); nor.push(v.x, v.y, v.z); idx.push(bone, 0, 0, 0); wgt.push(1, 0, 0, 0); }
      for (let i = 0; i < g.index.count; i++) tri.push(base + g.index.getX(i));
    };
    const R = n => rig.rest[I[n]], pairs = [['pelvis', 'spine2'], ['spine2', 'spine3'], ['spine3', 'neck'], ['neck', 'head']];
    for (const [a, b] of pairs) cap(R(a), R(b), r[a], r[b], I[a]); cap(R('head'), R('head').clone().add(V(0, 0.11, 0.03)), 0.08, 0.09, I.head);
    for (const s of ['R', 'L']) { for (const [a, b] of [['arm', 'fore'], ['fore', 'hand'], ['thigh', 'shin'], ['shin', 'foot'], ['foot', 'toe']]) cap(R(a + s), R(b + s), r[a], (r[b] || 0.035), I[a + s]); cap(R('clav' + s), R('arm' + s), 0.05, 0.06, I['clav' + s]); cap(R('hand' + s), R('middle2' + s), 0.035, 0.03, I['hand' + s]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4)); g.setIndex(tri); return g;
  }
  function dummyKnife() {
    const g = new THREE.Group(), bl = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.28, 4), material({ kind: 'metal' })), hd = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.12, 10), material({ kind: 'leather' }));
    bl.position.y = 0.2; g.add(bl, hd); return g;
  }

  // ---- A fighter --------------------------------------------------------------------------------
  function create(name, { quality = 'high' } = {}) {
    const rig = SB.Rig.get(name), skeleton = SB.Rig.skeleton(rig), group = new THREE.Group(), meshes = [], broken = new Set(); group.name = name;
    let q = quality;
    const add = (geo, mat, info = {}) => {
      const m = new THREE.SkinnedMesh(geo, mat); m.bind(skeleton, I4); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.blur = true; m.userData.info = info; m.name = info.name || name; group.add(m); meshes.push(m); return m;
    };
    const items = A.names().filter(n => n.startsWith(name + '.') && A.meta(n).kind && !n.includes('.cloth.') && !n.includes('.knife') && !n.endsWith('.standin'));
    for (const n of items) { const meta = A.meta(n), g = A.mesh(n); if (!g.attributes.skinIndex) continue; const m = add(g, material(meta, { vertexColors: !!g.attributes.color, side: meta.double ? THREE.DoubleSide : (KIND[meta.kind] || {}).side || THREE.FrontSide }), { name: n, kind: meta.kind, lod: meta.lod, breaks: meta.breaks }); if (g.morphAttributes.position) m.updateMorphTargets(); }
    const stand = A.has(name + '.standin') ? A.mesh(name + '.standin') : null;
    if (!meshes.length) add(stand || dummy(rig), new THREE.MeshStandardMaterial({ color: name === 'bone' ? 0xa9a6a0 : 0x4a4b50, roughness: 0.7 }), { name: name + '.body' });
    // the dagger: origin at the grip centre, +y to the tip, +z the leading edge
    const kn = A.names().filter(n => n.startsWith(name + '.knife') && A.meta(n).kind), knife = kn.length ? new THREE.Group() : dummyKnife();
    for (const n of kn) { const k = new THREE.Mesh(A.mesh(n), material(A.meta(n))); k.userData.info = { name: n, kind: 'metal', lod: A.meta(n).lod }; knife.add(k); }
    knife.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.blur = true; } }); knife.name = name + '.knife'; group.add(knife);
    // the hull that carries the shield: never in the picture itself, the effects read its geometry and skeleton
    const shellName = 'common.shell.' + name, shell = new THREE.SkinnedMesh(A.has(shellName) ? A.mesh(shellName) : stand || dummy(rig), new THREE.MeshBasicMaterial()); shell.bind(skeleton, I4); shell.frustumCulled = false; shell.matrixAutoUpdate = false; shell.visible = false; shell.name = shellName;

    const hasLod = l => meshes.some(m => m.userData.info.lod === l);
    function show() {
      const want = q === 'low' && hasLod(1) ? 1 : 0;
      for (const m of [...meshes, ...knife.children]) { const o = m.userData.info || {}; m.visible = (o.lod === undefined || o.lod === want || !hasLod(o.lod ? 0 : 1)) && !broken.has(o.breaks || 0); }
    }
    const view = {
      name, rig, skeleton, group, knife, shell, meshes,
      update(pose, s, dt) { SB.Rig.skin(pose, skeleton.bones); knife.position.copy(pose.knife.p); knife.quaternion.copy(pose.knife.q); },
      /** Material for a cloth piece: a plain mesh, both sides drawn. */
      clothMaterial(item) { return material(A.meta(item), { side: THREE.DoubleSide }); },
      breakPiece(n) { const out = []; for (const m of meshes) if (m.userData.info.breaks === n && m.visible) out.push(...whole(m)); broken.add(n); show(); return out; },
      restore() { broken.clear(); show(); },
      setQuality(v) { q = v; show(); },
    };
    /** The piece in one part, at the place it has now. */
    function whole(m) {
      const src = m.geometry, g = src.clone(), p = g.attributes.position, n = g.attributes.normal, si = src.attributes.skinIndex, sw = src.attributes.skinWeight, bm = skeleton.boneMatrices, v = V(), w = V(), a = V(), b = V(), M = new THREE.Matrix4(), c = V();
      const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3); skeleton.update();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); w.fromBufferAttribute(n, i); a.set(0, 0, 0); b.set(0, 0, 0); for (let k = 0; k < 4; k++) { const wt = sw.getComponent(i, k); if (!wt) continue; M.fromArray(bm, si.getComponent(i, k) * 16); c.copy(v).applyMatrix4(M); a.addScaledVector(c, wt); c.copy(w).transformDirection(M); b.addScaledVector(c, wt); } a.toArray(P, i * 3); b.normalize().toArray(N, i * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.morphAttributes = {}; g.computeBoundingSphere(); const o = g.boundingSphere.center.clone(); g.translate(-o.x, -o.y, -o.z);
      return [{ geometry: g, material: m.material, matrix: new THREE.Matrix4().makeTranslation(o.x, o.y, o.z) }];
    }
    show(); return view;
  }
  SB.Fighters = { create };
})();
