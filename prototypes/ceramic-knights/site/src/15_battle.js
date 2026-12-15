// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 15 battle: the knight as one instanced, GPU-skinned mesh. At load, every clip is
// sampled at 30 fps into a float texture of bone matrices; each knight on the field is
// one instance that names a clip and a time, so hundreds draw in a single call.
// ============================================================================
const CROWD_FPS = 30;
// material name -> the HOUSES colour key that paints it
const CROWD_COLOR = { glaze: 'glaze', trim: 'trim', bisque: 'bisque', padding: 'padding', gambeson: 'gamb', leather: 'leather', iron: 'iron', blade: 'blade', rune: 'rune', cloth: 'cloth', charge: 'trim' };
// material name -> [roughness, metalness]
const CROWD_SURF = { glaze: [0.3, 0], trim: [0.3, 0.8], bisque: [0.92, 0], padding: [0.96, 0], gambeson: [0.96, 0], leather: [0.62, 0], iron: [0.45, 0.8], blade: [0.22, 0], edge: [0.12, 0], rune: [0.35, 0.4], cloth: [0.85, 0], charge: [0.3, 0.8] };
// the clips a battle uses, with stand-ins for a model baked without the battle set
const CROWD_CLIPS = {
  idle: ['idle_pflug'], walk: ['b_walk', 'idle_pflug'], hit: ['b_hit', 'parry'], fall: ['b_fall', 'yield'], win: ['b_victory', 'salute'],
  block: ['block'], parry: ['parry'], dodge: ['dodge'], zornhau: ['zornhau'], oberhau: ['oberhau'], unterhau: ['unterhau'], thrust: ['thrust'],
};
const CROWD_LOOP = /^(idle|b_walk)/;
// where the crossguard sits on the grip -> tip line: 0.055 / (0.72 + 0.055), from the sword's sockets
const CROWD_HILT_UP = 0.055 / 0.775;
// m: a clip whose pelvis starts further than this from rest is a baked walk that kept its distance
const CROWD_DRIFT = 1.0;

// bake JSON ({name, fps, frames, tracks: {bone: {r, t}}}) -> THREE.AnimationClip
function clipFromBake(c) {
  const tracks = [], fps = c.fps || 30;
  for (const n in c.tracks) {
    const tr = c.tracks[n];
    for (const [k, Kt, prop] of [['r', T.QuaternionKeyframeTrack, 'quaternion'], ['t', T.VectorKeyframeTrack, 'position']]) {
      if (!tr[k]) continue;
      const times = tr[k].map((_, i) => i / fps);
      tracks.push(new Kt(`${n}.${prop}`, times, tr[k].flat()));
    }
  }
  return new T.AnimationClip(c.name, -1, tracks);
}

class CrowdModel {
  // gltf: the loaded knight; extra: more clips (AnimationClips or bake JSON) to sample too
  constructor(gltf, extra = []) {
    const t0 = performance.now();
    const k = T.SkeletonUtils.clone(gltf.scene);
    k.position.set(0, 0, 0); k.quaternion.identity(); k.updateMatrixWorld(true);
    this.k = k;
    this.bones = {}; this.rest = {};
    k.traverse((o) => { if (o.isBone) { this.bones[o.name] = o; this.rest[o.name] = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }; } });
    // copy-rotation constraints (pauldrons, poleyns): applied when a clip has no track for the bone
    this.constraints = [];
    k.traverse((o) => {
      const ex = o.userData || {}, c = ex.constraint;
      if (c && c.type === 'copy_rotation' && this.bones[ex.armor_bone] && this.bones[c.source] && !this.constraints.some((x) => x.bone === ex.armor_bone))
        this.constraints.push({ bone: ex.armor_bone, src: c.source, f: c.factor, swing: !!c.swing_only, rw: this.bones[c.source].getWorldQuaternion(new T.Quaternion()) });
    });
    this.buildGeometry();
    const all = [...(gltf.animations || []), ...extra.map((c) => (c.isAnimationClip ? c : clipFromBake(c)))].map((c) => this.recentre(c));
    const byName = {}; for (const c of all) byName[c.name] = c;   // later wins: injected clips replace the model's
    this.clips = []; this.clipIdx = {};
    const want = new Set(); for (const r in CROWD_CLIPS) for (const n of CROWD_CLIPS[r]) if (byName[n]) want.add(n);
    for (const n of want) { this.clipIdx[n] = this.clips.length; this.clips.push({ name: n, src: byName[n] }); }
    this.role = {};
    for (const r in CROWD_CLIPS) { const n = CROWD_CLIPS[r].find((x) => byName[x]); this.role[r] = n != null ? this.clipIdx[n] : 0; }
    this.bake();
    this.ms = performance.now() - t0;
  }
  // A clip baked from a long walk can carry the distance walked in its bone positions instead of in
  // the root (the GLB's b_walk sits ~40 m ahead of the knight): drawn as is, a walking knight leaves
  // its blob shadow behind and vanishes into the distance. Pull such a clip back over its origin: the
  // pelvis's first-key offset from rest (ground plane only) comes off every translated bone the same
  // distance away. Returns a corrected copy; clips within CROWD_DRIFT of rest are returned untouched.
  recentre(c) {
    const pt = c.tracks.find((t) => t.name === 'pelvis.position'), rest = this.rest.pelvis;
    if (!pt || !rest) return c;
    const dx = pt.values[0] - rest.p.x, dz = pt.values[2] - rest.p.z;
    if (Math.hypot(dx, dz) < CROWD_DRIFT) return c;
    const out = c.clone();
    for (const t of out.tracks) {
      const [bone, prop] = t.name.split('.'), r = this.rest[bone];
      if (prop !== 'position' || bone === 'root' || !r) continue;
      if (Math.hypot(t.values[0] - r.p.x - dx, t.values[2] - r.p.z - dz) > CROWD_DRIFT) continue;
      for (let i = 0; i < t.values.length; i += 3) { t.values[i] -= dx; t.values[i + 2] -= dz; }
    }
    console.warn(`battle: clip ${c.name} was ${Math.hypot(dx, dz).toFixed(1)} m off its origin; recentred`);
    return out;
  }
  // --- one merged, skinned geometry: every mesh of the knight, coloured per vertex -----
  buildGeometry() {
    const k = this.k;
    const pal = this.pal = [], palKey = new Map();
    const entry = (key, fn) => { if (!palKey.has(key)) { palKey.set(key, pal.length); pal.push(fn); } return palKey.get(key); };
    const P = [], N = [], BI = [], BW = [], CA = [], CB = [], RM = [], IDX = [];
    const flag = (o, f) => { for (let p = o; p; p = p.parent) if (p.userData && p.userData[f]) return p.userData[f]; return null; };
    const isCollider = (o) => {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && m.name === 'collider') return true;
      for (let p = o; p; p = p.parent) if ((p.userData && (p.userData.collider || p.userData.socket)) || /^(UCX|SOCKET)_/.test(p.name)) return true;
      return false;
    };
    const v = new T.Vector3(), nrm = new T.Vector3(), m3 = new T.Matrix3();
    const colorsFor = (name, under, mat) => {
      let key = CROWD_COLOR[name];
      if (under && name !== 'leather' && name !== 'bisque') key = 'gamb';
      if (key) return [new T.Color(HOUSES.aurel[key]), new T.Color(HOUSES.vesper[key])];
      if (name === 'edge') return [new T.Color(0xfbf9f4), new T.Color(0xfbf9f4)];
      const c = mat && mat.color ? mat.color.clone() : new T.Color(0.8, 0.8, 0.8);
      return [c, c.clone()];
    };
    const clothA = new T.Color(HOUSES.aurel.cloth), clothB = new T.Color(HOUSES.vesper.cloth);
    // a colour component in 0..1 (getX..getW denormalize integer accessors and read interleaved ones)
    const cget = (a, i, c) => (c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i));
    const add = (geo, matName, under, mat, pre, joint) => {
      const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color;
      const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
      const base = P.length / 3;
      const [ca, cb] = colorsFor(matName, under, mat);
      const surf = CROWD_SURF[under && matName !== 'leather' && matName !== 'bisque' ? 'gambeson' : matName] || [mat && mat.roughness != null ? mat.roughness : 0.6, mat && mat.metalness != null ? mat.metalness : 0];
      m3.getNormalMatrix(pre);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(pre); P.push(v.x, v.y, v.z);
        if (nor) nrm.fromBufferAttribute(nor, i).applyMatrix3(m3).normalize(); else nrm.set(0, 1, 0);
        N.push(nrm.x, nrm.y, nrm.z);
        const j = joint(si, sw, i); BI.push(j[0], j[1], j[2], j[3]); BW.push(j[4], j[5], j[6], j[7]);
        // COLOR_0 = (tint, house mask): rgb multiplies the colour; a = 1 paints the face in the house cloth
        const cr = col ? cget(col, i, 0) : 1, cg = col ? cget(col, i, 1) : 1, cbb = col ? cget(col, i, 2) : 1;
        const house = col && col.itemSize === 4 && cget(col, i, 3) > 0.5;
        const xa = house ? clothA : ca, xb = house ? clothB : cb, xs = house ? CROWD_SURF.cloth : surf;
        CA.push(xa.r * cr, xa.g * cg, xa.b * cbb); CB.push(xb.r * cr, xb.g * cg, xb.b * cbb);
        RM.push(xs[0], xs[1]);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) IDX.push(base + geo.index.getX(i));
      else for (let i = 0; i < pos.count; i++) IDX.push(base + i);
    };
    k.updateMatrixWorld(true);
    k.traverse((o) => {
      if (!o.isMesh || isCollider(o)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      // battle units keep their armour: skip the arm under a pauldron and the mannequin inside the plates
      if (flag(o, 'shown_without') || flag(o, 'covered')) return;
      const name = (mat && mat.name) || '', under = !!flag(o, 'underlayer');
      if (o.isSkinnedMesh) {
        const sk = o.skeleton;
        // world = matrixWorld * bindMatrixInverse * bone * boneInverse * bindMatrix * v
        // one palette entry per distinct (bone, bind) pair: meshes on the same skin share them; only bones a vertex uses
        const used = new Set(), si0 = o.geometry.attributes.skinIndex, sw0 = o.geometry.attributes.skinWeight;
        for (let i = 0; i < si0.count; i++) { if (sw0.getX(i) > 0) used.add(si0.getX(i)); if (sw0.getY(i) > 0) used.add(si0.getY(i)); if (sw0.getZ(i) > 0) used.add(si0.getZ(i)); if (sw0.getW(i) > 0) used.add(si0.getW(i)); }
        const bind = new T.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse), bk = bind.elements.map((x) => x.toFixed(4)).join(',');
        const keys = sk.bones.map((b, i) => (used.has(i) ? entry(`s|${b.name}|${bk}|${sk.boneInverses[i].elements.map((x) => x.toFixed(4)).join(',')}`,
          (out) => out.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(b.matrixWorld).multiply(sk.boneInverses[i])) : 0));
        add(o.geometry, name, under, mat, o.bindMatrix, (si, sw, i) => {
          const r = [0, 0, 0, 0, 0, 0, 0, 0];
          const ix = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], wx = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
          for (let c = 0; c < 4; c++) { r[c] = keys[ix[c]]; r[4 + c] = wx[c]; }
          const s = r[4] + r[5] + r[6] + r[7] || 1; for (let c = 4; c < 8; c++) r[c] /= s;
          return r;
        });
      } else {
        const e = entry('n|' + o.uuid, (out) => out.copy(o.matrixWorld));
        add(o.geometry, name, under, mat, new T.Matrix4(), () => [e, 0, 0, 0, 1, 0, 0, 0]);
      }
    });
    // a crest on the helmet's plume socket: house colour seen from above
    k.traverse((o) => {
      const ex = o.userData || {};
      if (ex.socket !== 'plume') return;
      const e = entry('n|' + o.uuid, (out) => out.copy(o.matrixWorld));
      for (let i = 0; i < 5; i++) {
        const g = new T.IcosahedronGeometry(1, 0).toNonIndexed(); g.computeVertexNormals();
        const a = -0.25 - i * 0.32, m = new T.Matrix4().compose(v3((i % 2 ? 1 : -1) * 0.004 * i, 0.045 + Math.cos(a) * 0.03 * i, -Math.sin(-a) * 0.035 * i),
          new T.Quaternion().setFromEuler(new T.Euler(a, 0, 0)), v3(0.016, 0.08 - i * 0.007, 0.026));
        add(g, 'cloth', false, null, m, () => [e, 0, 0, 0, 1, 0, 0, 0]);
      }
    });
    // the sockets the crowd reads: the sword tip, for sparks and impact timing
    this.tipNode = null; k.traverse((o) => { if (o.userData && o.userData.socket === 'tip' && o.userData.part === 'sword') this.tipNode = o; });
    // the main grip socket: the crossguard is on the line grip -> tip, just above it (hilt -> tip is the blade the crowd collides)
    this.hiltNode = null; k.traverse((o) => { if (o.userData && o.userData.socket === 'grip_main' && o.userData.part === 'sword') this.hiltNode = o; });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('aBone', new T.Float32BufferAttribute(BI, 4));
    g.setAttribute('aW', new T.Float32BufferAttribute(BW, 4));
    g.setAttribute('aColA', new T.Float32BufferAttribute(CA, 3));
    g.setAttribute('aColB', new T.Float32BufferAttribute(CB, 3));
    g.setAttribute('aRM', new T.Float32BufferAttribute(RM, 2));
    g.setIndex(P.length / 3 > 65535 ? new T.Uint32BufferAttribute(IDX, 1) : new T.Uint16BufferAttribute(IDX, 1));
    this.geo = g; this.tris = IDX.length / 3; this.verts = P.length / 3;
    // the knight's size, read from the mesh at rest: nothing below assumes a height or limb length
    g.computeBoundingBox(); this.height = Math.max(0.3, g.boundingBox.max.y - Math.min(0, g.boundingBox.min.y));
    // no tip socket: fall back to the sword bone, else the right hand
    if (!this.tipNode) this.tipNode = this.bones.prop_sword || this.bones.hand_r || null;
    if (!this.hiltNode) this.hiltNode = this.bones.prop_sword || this.bones.hand_r || null;
  }
  // put the skeleton in the clip's pose at time t (root held at rest)
  // act2/t2/w2: a second action mixed in with weight w2 (the loop seam blend)
  pose(mixer, action, t, hasTrack, act2 = null, t2 = 0, w2 = 0) {
    for (const n in this.bones) { const b = this.bones[n], r = this.rest[n]; b.position.copy(r.p); b.quaternion.copy(r.q); b.scale.copy(r.s); }
    action.time = t;
    if (act2) { action.setEffectiveWeight(1 - w2); act2.time = t2; act2.setEffectiveWeight(w2); }
    mixer.update(0);
    const root = this.bones.root;
    const rm = root ? { x: root.position.x - this.rest.root.p.x, z: root.position.z - this.rest.root.p.z, yaw: new T.Euler().setFromQuaternion(root.quaternion.clone().multiply(this.rest.root.q.clone().invert()), 'YXZ').y } : { x: 0, z: 0, yaw: 0 };
    if (root) { root.position.copy(this.rest.root.p); root.quaternion.copy(this.rest.root.q); }
    // copy-rotation constraints for bones the clip leaves alone
    const qi = new T.Quaternion();
    for (const c of this.constraints) {
      if (hasTrack.has(c.bone)) continue;
      const src = this.bones[c.src], b = this.bones[c.bone];
      const delta = this.rest[c.src].q.clone().invert().multiply(src.quaternion);
      // swing-only (pauldrons): the same singularity-free two-leg swing as Rig.swingFollow
      if (c.swing) {
        const Y = v3(0, 1, 0);
        if (!c.mid) { c.mid = v3(c.src.endsWith('_l') ? -PAUL_MID[0] : PAUL_MID[0], PAUL_MID[1], PAUL_MID[2]).normalize().applyQuaternion(c.rw.clone().invert()); c.qaf = new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(Y, c.mid), c.f); }
        qi.identity().slerp(new T.Quaternion().setFromUnitVectors(c.mid, Y.applyQuaternion(delta)), c.f).multiply(c.qaf);
      } else qi.identity().slerp(delta, c.f);
      b.quaternion.copy(this.rest[c.bone].q).multiply(qi);
    }
    this.k.updateMatrixWorld(true);
    return rm;
  }
  // --- sample every clip into the bone texture ------------------------------------------
  bake() {
    const mixer = new T.AnimationMixer(this.k), P = this.pal.length, W = P * 3;
    const rows = [];  // Float32Array per frame row
    const M = new T.Matrix4(), tip = new T.Vector3(), hilt = new T.Vector3();
    const writeRow = (pre) => {
      const r = new Float32Array(W * 4);
      for (let j = 0; j < P; j++) {
        this.pal[j](M); if (pre) M.premultiply(pre);
        const e = M.elements;   // column-major; texel c = row c of the 3x4
        for (let c = 0; c < 3; c++) { const o = (j * 3 + c) * 4; r[o] = e[c]; r[o + 1] = e[4 + c]; r[o + 2] = e[8 + c]; r[o + 3] = e[12 + c]; }
      }
      rows.push(r);
    };
    for (const c of this.clips) {
      const clip = c.src, hasTrack = new Set(clip.tracks.map((t) => t.name.split('.')[0]));
      const loop = CROWD_LOOP.test(c.name);
      const n = Math.max(2, Math.round(clip.duration * CROWD_FPS) + 1);
      mixer.stopAllAction();
      const act = mixer.clipAction(clip); act.reset(); act.setLoop(T.LoopOnce, 1); act.clampWhenFinished = true; act.play();
      // a loop whose last pose is not its first would pop at the seam: over its last 0.4 s, mix in the
      // clip's own start (a second action on a copy of the clip), so the last frame IS the first
      let act2 = null, seamF = n;
      if (loop) {
        act2 = mixer.clipAction(this._seamClip = clip.clone()); act2.reset(); act2.setLoop(T.LoopOnce, 1); act2.clampWhenFinished = true; act2.play();
        seamF = Math.max(1, n - 1 - Math.min(Math.round(0.4 * CROWD_FPS), Math.floor((n - 1) / 2)));
      }
      c.row0 = rows.length; c.loop = loop; c.root = new Float32Array(n * 3); c.tip = new Float32Array(n * 3); c.hilt = new Float32Array(n * 3);
      for (let f = 0; f < n; f++) {
        let w2 = 0, t2 = 0;
        if (act2) { const u = clamp((f - seamF) / Math.max(1, n - 1 - seamF), 0, 1); w2 = u * u * (3 - 2 * u); t2 = Math.max(0, (f - (n - 1)) / CROWD_FPS); }
        const rm = this.pose(mixer, act, Math.min(clip.duration, f / CROWD_FPS), hasTrack, act2, t2, w2);
        c.root[f * 3] = rm.x; c.root[f * 3 + 1] = rm.z; c.root[f * 3 + 2] = rm.yaw;
        if (this.tipNode) { this.tipNode.getWorldPosition(tip); c.tip.set([tip.x, tip.y, tip.z], f * 3); }
        if (this.hiltNode) {
          this.hiltNode.getWorldPosition(hilt);
          // grip -> crossguard: the guard sits HILT_UP of the grip-to-tip length along the blade (SW: grip -0.055, tip 0.72)
          if (this.tipNode) hilt.lerp(tip, CROWD_HILT_UP);
          c.hilt.set([hilt.x, hilt.y, hilt.z], f * 3);
        }
        writeRow(null);
      }
      if (act2) { act2.stop(); mixer.uncacheClip(this._seamClip); act.setEffectiveWeight(1); }
      // the fall ends on one knee: topple the body forward onto the ground from there
      if (c.name === 'b_fall' || (c.name === 'yield' && this.role.fall === this.clipIdx.yield)) {
        const extra = Math.round(0.75 * CROWD_FPS), piv = v3(0, 0, 0.23 * this.height), R = new T.Matrix4(), Tm = new T.Matrix4(), Ti = new T.Matrix4();
        const root = new Float32Array((n + extra) * 3); root.set(c.root); const tp = new Float32Array((n + extra) * 3); tp.set(c.tip);
        const hp = new Float32Array((n + extra) * 3); hp.set(c.hilt);
        for (let f = 1; f <= extra; f++) {
          const u = f / extra, a = 1.42 * (u < 0.8 ? Math.pow(u / 0.8, 2) : 1 - 0.06 * Math.sin(Math.PI * (u - 0.8) / 0.2));
          R.makeRotationAxis(v3(1, 0, 0.12).normalize(), a); Tm.makeTranslation(piv.x, piv.y, piv.z); Ti.makeTranslation(-piv.x, -piv.y, -piv.z);
          const pre = Tm.clone().multiply(R).multiply(Ti);
          writeRow(pre);
          root.set(c.root.subarray((n - 1) * 3, n * 3), (n - 1 + f) * 3);
          const lt = v3(c.tip[(n - 1) * 3], c.tip[(n - 1) * 3 + 1], c.tip[(n - 1) * 3 + 2]).applyMatrix4(pre); tp.set([lt.x, lt.y, lt.z], (n - 1 + f) * 3);
          const lh = v3(c.hilt[(n - 1) * 3], c.hilt[(n - 1) * 3 + 1], c.hilt[(n - 1) * 3 + 2]).applyMatrix4(pre); hp.set([lh.x, lh.y, lh.z], (n - 1 + f) * 3);
        }
        // where the body lies once down (model space, ground plane): feet to helm, for the living to step around
        const lie = (nm) => { const b = this.bones[nm]; return b ? b.getWorldPosition(v3()).applyMatrix4(R.makeRotationAxis(v3(1, 0, 0.12).normalize(), 1.42).premultiply(Tm).multiply(Ti)) : null; };
        const hd = lie('head'), fl = lie('foot_l'), fr = lie('foot_r');
        if (hd && fl && fr) c.lie = [(fl.x + fr.x) / 2, (fl.z + fr.z) / 2, hd.x, hd.z];
        c.root = root; c.tip = tp; c.hilt = hp; c.n = n + extra;
      } else c.n = n;
      c.dur = (c.n - 1) / CROWD_FPS;
      // the moment of the blow: the fastest the tip moves, away from the ends
      let best = 0; c.impact = Math.round(c.n * 0.5);
      for (let f = Math.round(c.n * 0.15); f < Math.round(c.n * 0.85); f++) {
        const s = Math.hypot(c.tip[f * 3 + 3] - c.tip[f * 3], c.tip[f * 3 + 4] - c.tip[f * 3 + 1], c.tip[f * 3 + 5] - c.tip[f * 3 + 2]);
        if (s > best) { best = s; c.impact = f; }
      }
      // the guard is up when the tip is highest in the first two thirds (block and parry)
      let hy = -1; c.guardUp = Math.round(c.n * 0.3);
      for (let f = 0; f < Math.round(c.n * 0.66); f++) if (c.tip[f * 3 + 1] > hy) { hy = c.tip[f * 3 + 1]; c.guardUp = f; }
      // a loop's natural ground speed (m/s), from its root motion
      c.speed = loop ? Math.hypot(c.root[(c.n - 1) * 3], c.root[(c.n - 1) * 3 + 1]) / Math.max(1e-3, c.dur) : 0;
    }
    mixer.stopAllAction(); mixer.uncacheRoot(this.k);
    // rows -> texture (rows wrap into more columns of blocks if there are very many frames)
    const H = rows.length, data = new Float32Array(W * H * 4);
    rows.forEach((r, i) => data.set(r, i * W * 4));
    const tex = new T.DataTexture(data, W, H, T.RGBAFormat, T.FloatType);
    tex.magFilter = tex.minFilter = T.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    this.tex = tex; this.texW = W; this.texH = H;
  }
  clip(role) { return this.clips[this.role[role]]; }
  // the frame pair and weight the shader reads for clip c at time t (same loop/clamp rule as clipM)
  frameOf(c, t) {
    const f = t * CROWD_FPS, fl = Math.floor(f), u = f - fl;
    let f0, f1;
    if (c.loop) { const per = Math.max(1, c.n - 1); f0 = ((fl % per) + per) % per; f1 = (((fl + 1) % per) + per) % per; }
    else { f0 = clamp(fl, 0, c.n - 1); f1 = clamp(fl + 1, 0, c.n - 1); }
    return [f0, f1, u];
  }
  // add w x (hilt, tip) of clip c at time t, model space, into h[0..2], p[0..2]: exactly what the shader draws,
  // since the sword is rigid on one palette entry and the shader blends matrices linearly
  bladeAdd(c, t, w, h, p) {
    const [f0, f1, u] = this.frameOf(c, t), a = (1 - u) * w, b = u * w, H = c.hilt, P = c.tip, i = f0 * 3, j = f1 * 3;
    h[0] += H[i] * a + H[j] * b; h[1] += H[i + 1] * a + H[j + 1] * b; h[2] += H[i + 2] * a + H[j + 2] * b;
    p[0] += P[i] * a + P[j] * b; p[1] += P[i + 1] * a + P[j + 1] * b; p[2] += P[i + 2] * a + P[j + 2] * b;
  }
}

// all the knights of a battle: one instanced draw for the bodies, one for the blob shadows
class CrowdRenderer {
  constructor(scene, model, cap) {
    this.model = model; this.cap = cap;
    const g = model.geo.clone();
    for (const [n, k] of [['iA', 4], ['iB', 4], ['iC', 4], ['iD', 4]]) g.setAttribute(n, new T.InstancedBufferAttribute(new Float32Array(cap * k), k).setUsage(T.DynamicDrawUsage));
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, name: 'crowd' });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPal = { value: model.tex };
      sh.vertexShader = `attribute vec4 aBone; attribute vec4 aW; attribute vec3 aColA; attribute vec3 aColB; attribute vec2 aRM;
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
uniform highp sampler2D uPal;
varying vec3 vCol; varying vec2 vRM; varying float vFlash;
mat4 palM(float j, float row) {
  ivec2 p = ivec2(int(j) * 3, int(row));
  vec4 a = texelFetch(uPal, p, 0), b = texelFetch(uPal, p + ivec2(1, 0), 0), c = texelFetch(uPal, p + ivec2(2, 0), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
// s: (first row, frames (negative: a loop), frame, layer weight)
mat4 clipM(vec4 s) {
  float n = abs(s.y), f = s.z, f0 = floor(f), u = f - f0, f1 = f0 + 1.0;
  if (s.y < 0.0) { float per = max(1.0, n - 1.0); f0 = mod(f0, per); f1 = mod(f1, per); }
  else { f0 = clamp(f0, 0.0, n - 1.0); f1 = clamp(f1, 0.0, n - 1.0); }
  float r0 = s.x + f0, r1 = s.x + f1;
  mat4 m = palM(aBone.x, r0) * ((1.0 - u) * aW.x) + palM(aBone.x, r1) * (u * aW.x);
  if (aW.y > 0.0) m += palM(aBone.y, r0) * ((1.0 - u) * aW.y) + palM(aBone.y, r1) * (u * aW.y);
  if (aW.z > 0.0) m += palM(aBone.z, r0) * ((1.0 - u) * aW.z) + palM(aBone.z, r1) * (u * aW.z);
  if (aW.w > 0.0) m += palM(aBone.w, r0) * ((1.0 - u) * aW.w) + palM(aBone.w, r1) * (u * aW.w);
  return m;
}
` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `mat4 sk = clipM(iA);
  // up to three clips cross-fading: a new clip that starts mid-fade keeps both older ones (no pop)
  if (iA.w < 0.999) { sk = sk * iA.w + clipM(iB) * iB.w; if (iD.w > 0.001) sk += clipM(iD) * iD.w; }
  vec3 objectNormal = normalize(mat3(sk) * normal);
  vCol = mix(aColA, aColB, iC.y) * iC.z; vRM = aRM; vFlash = iC.x;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vCol; varying vec2 vRM; varying float vFlash;\n' + sh.fragmentShader
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * vCol, opacity );')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vRM.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vRM.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vFlash * vec3(1.0, 0.5, 0.25);');
    };
    mat.customProgramCacheKey = () => 'crowd-skin-v2';
    this.mesh = new T.InstancedMesh(g, mat, cap);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(this.mesh);
    // blob shadows
    const sc = mkCanvas(64, 64, (c, w, h) => { const r = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.6, 'rgba(0,0,0,.28)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, w, h); });
    const sg = new T.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
    this.shadow = new T.InstancedMesh(sg, new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), cap);
    this.shadow.frustumCulled = false; this.shadow.count = 0; this.shadow.renderOrder = 1; this.shadow.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(this.shadow);
    this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._p = new T.Vector3(); this._s = new T.Vector3();
  }
  set visible(v) { this.mesh.visible = this.shadow.visible = v; }
  // write one knight: u has x, y, z, yaw, scale and its animation state
  write(i, u) {
    const m = this._m, q = this._q.setFromAxisAngle(AY, u.yaw), p = this._p.set(u.x, u.y, u.z), s = this._s.setScalar(u.scale);
    m.compose(p, q, s); this.mesh.setMatrixAt(i, m);
    const g = this.mesh.geometry.attributes, A = g.iA.array, B = g.iB.array, C = g.iC.array, D = g.iD.array, o = i * 4, an = u.anim;
    // layer weights: the current clip has blend; the rest splits between the two older ones by r2
    const ca = an.clip, cb = an.prev || ca, cd = an.prev2 || cb, wa = an.blend, wd = (1 - wa) * (an.prev2 ? an.r2 : 0), wb = 1 - wa - wd;
    A[o] = ca.row0; A[o + 1] = ca.loop ? -ca.n : ca.n; A[o + 2] = an.t * CROWD_FPS; A[o + 3] = wa;
    B[o] = cb.row0; B[o + 1] = cb.loop ? -cb.n : cb.n; B[o + 2] = an.pt * CROWD_FPS; B[o + 3] = wb;
    D[o] = cd.row0; D[o + 1] = cd.loop ? -cd.n : cd.n; D[o + 2] = (an.prev2 ? an.pt2 : an.pt) * CROWD_FPS; D[o + 3] = wd;
    C[o] = u.flash; C[o + 1] = u.side; C[o + 2] = u.shade; C[o + 3] = 0;
    // the shadow shrinks as a body sinks
    const sh = Math.max(0, 0.95 + u.y * 2) * u.scale;
    m.compose(this._p.set(u.x, 0.012, u.z), this._q.identity(), this._s.set(sh * (u.alive ? 1 : 1.5), 1, sh * (u.alive ? 1 : 1.9)));
    if (!u.alive) { this._q.setFromAxisAngle(AY, u.yaw); m.compose(this._p.set(u.x + Math.sin(u.yaw) * 0.5, 0.012, u.z + Math.cos(u.yaw) * 0.5), this._q, this._s); }
    this.shadow.setMatrixAt(i, m);
  }
  commit(n) {
    this.mesh.count = this.shadow.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.shadow.instanceMatrix.needsUpdate = true;
    const g = this.mesh.geometry.attributes; g.iA.needsUpdate = g.iB.needsUpdate = g.iC.needsUpdate = g.iD.needsUpdate = true;
  }
  dispose() {
    for (const m of [this.mesh, this.shadow]) { m.parent && m.parent.remove(m); m.geometry.dispose(); m.material.map && m.material.map.dispose(); m.material.dispose(); m.dispose && m.dispose(); }
  }
}
