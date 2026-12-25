// PROTOTYPE - NOT FOR PRODUCTION
// The skeleton shared by the motion, the fighters, the cloth and the effects.
//
// Every bone's rest rotation is the identity: in the rest pose (arms 45 degrees down, facing +z, y up,
// right hand at -x) all bones line up with the world. A pose holds, for each bone, its joint position
// in the world (p) and its world rotation measured from rest (q). So "rotate the rest direction by q"
// is always where a bone points now. Data comes from assets/rig.js (SB.RIG.bone, SB.RIG.ink).
'use strict';
window.SB = window.SB || {};
(() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const N = SB.RIG.names.length, I = {}; SB.RIG.names.forEach((n, i) => { I[n] = i; });
  const A = SB.RIG.parents, t0 = V(), t1 = V(), t2 = V(), t3 = V(), q0 = Q(), q1 = Q(), q2 = Q(), m0 = new THREE.Matrix4();
  const SIDES = ['R', 'L'], FING = ['thumb', 'index', 'middle', 'ring', 'pinky'];

  // ---- Rest data, turned into vectors once ---------------------------------------------------
  class Rig {
    constructor(name) {
      const d = SB.RIG[name]; this.name = name; this.height = d.height;
      this.rest = d.rest.map(a => V(...a));                                  // joint positions at rest
      this.off = this.rest.map((r, i) => A[i] < 0 ? V() : r.clone().sub(this.rest[A[i]]));
      const v = o => V(...o);
      this.hand = {}; this.limb = {}; this.leg = {};
      for (const s of SIDES) {
        const h = d.hand[s];
        // fwd: wrist to knuckles; thumb: across the palm to the thumb side; palm: out of the palm
        this.hand[s] = { fwd: v(h.fwd), thumb: v(h.thumb), palm: v(h.palm), grip: v(h.grip), curl: h.curl.map(f => f.map(v)) };
        const dir = (a, b) => this.rest[I[b + s]].clone().sub(this.rest[I[a + s]]);
        const up = dir('arm', 'fore'), fo = dir('fore', 'hand'), th = dir('thigh', 'shin'), sh = dir('shin', 'foot');
        const eh = V().crossVectors(up, fo).normalize(), kh = V(1, 0, 0); kh.addScaledVector(th, -kh.dot(th) / th.lengthSq()).normalize();
        this.limb['arm' + s] = { a: I['arm' + s], b: I['fore' + s], c: I['hand' + s], la: up.length(), lb: fo.length(), da: up.clone().normalize(), db: fo.clone().normalize(), h: eh };
        const kh2 = V(1, 0, 0); kh2.addScaledVector(sh, -kh2.dot(sh) / sh.lengthSq()).normalize();
        this.limb['leg' + s] = { a: I['thigh' + s], b: I['shin' + s], c: I['foot' + s], la: th.length(), lb: sh.length(), da: th.clone().normalize(), db: sh.clone().normalize(), h: kh, h2: kh2 };
      }
      this.sole = d.sole;                                                     // { heel, ball, toe } on the ground under the foot at rest
    }
  }

  // ---- A pose --------------------------------------------------------------------------------
  class Pose {
    constructor(rig) {
      this.rig = rig; this.p = new Float32Array(N * 3); this.q = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) { this.q[i * 4 + 3] = 1; rig.rest[i].toArray(this.p, i * 3); }
      this.tilt = 0.7;                         // how the dagger lies in the hand: 0 hammer grip, 1 blade along the forearm
      this.fingers = { R: { grip: 1 }, L: { guard: 1 } };                     // finger shapes and their weights
      this.gaze = null;                        // world point the eyes look at
      this.face = { blink: 0, effort: 0, pain: 0, jaw: 0 };
      this.knife = { p: V(), q: Q() };         // dagger: origin at the grip, +y to the tip, +z along the cutting edge
    }
    getQ(b, out = Q()) { return out.fromArray(this.q, (typeof b === 'string' ? I[b] : b) * 4); }
    setQ(b, q) { q.toArray(this.q, (typeof b === 'string' ? I[b] : b) * 4); return this; }
    getP(b, out = V()) { return out.fromArray(this.p, (typeof b === 'string' ? I[b] : b) * 3); }
    setP(b, p) { p.toArray(this.p, (typeof b === 'string' ? I[b] : b) * 3); return this; }
    /** World direction or point of something fixed to a bone, given in rest space. */
    dir(b, restDir, out = V()) { return out.copy(restDir).applyQuaternion(this.getQ(b, q0)); }
    point(b, restPoint, out = V()) { const i = typeof b === 'string' ? I[b] : b; return out.copy(restPoint).sub(this.rig.rest[i]).applyQuaternion(this.getQ(i, q0)).add(this.getP(i, t3)); }
    /** Positions from rotations. from: first bone index to refresh (parents always come before children). */
    fk(from = 1) {
      for (let i = Math.max(1, from); i < N; i++) {
        const a = A[i]; t0.copy(this.rig.off[i]).applyQuaternion(q0.fromArray(this.q, a * 4));
        this.p[i * 3] = this.p[a * 3] + t0.x; this.p[i * 3 + 1] = this.p[a * 3 + 1] + t0.y; this.p[i * 3 + 2] = this.p[a * 3 + 2] + t0.z;
      }
      return this;
    }
    copy(o) { this.p.set(o.p); this.q.set(o.q); this.tilt = o.tilt; for (const s of SIDES) this.fingers[s] = { ...o.fingers[s] }; this.gaze = o.gaze ? (this.gaze || V()).copy(o.gaze) : null; Object.assign(this.face, o.face); this.knife.p.copy(o.knife.p); this.knife.q.copy(o.knife.q); return this; }
    /** this = a blended towards b. Rotations are blended and positions rebuilt, so bones keep their length. */
    lerp(a, b, t) {
      const q = this.q, x = a.q, y = b.q;
      for (let i = 0; i < N * 4; i += 4) {
        const s = x[i] * y[i] + x[i + 1] * y[i + 1] + x[i + 2] * y[i + 2] + x[i + 3] * y[i + 3] < 0 ? -t : t;
        let l = 0; for (let k = 0; k < 4; k++) { q[i + k] = x[i + k] * (1 - t) + y[i + k] * s; l += q[i + k] * q[i + k]; }
        l = 1 / Math.sqrt(l || 1); for (let k = 0; k < 4; k++) q[i + k] *= l;
      }
      for (let k = 0; k < 3; k++) this.p[k] = a.p[k] + (b.p[k] - a.p[k]) * t;
      this.fk(); this.tilt = a.tilt + (b.tilt - a.tilt) * t;
      for (const s of SIDES) { const o = {}; for (const k in a.fingers[s]) o[k] = a.fingers[s][k] * (1 - t); for (const k in b.fingers[s]) o[k] = (o[k] || 0) + b.fingers[s][k] * t; this.fingers[s] = o; }
      this.gaze = b.gaze ? (this.gaze || V()).lerpVectors(a.gaze || b.gaze, b.gaze, t) : null;
      for (const k in b.face) this.face[k] = (a.face[k] || 0) + (b.face[k] - (a.face[k] || 0)) * t;
      this.knife.p.lerpVectors(a.knife.p, b.knife.p, t); this.knife.q.slerpQuaternions(a.knife.q, b.knife.q, t);
      return this;
    }
  }

  // ---- Helpers for whoever writes poses ------------------------------------------------------
  /** Rotation that carries the rest pair (d0, h0) onto (d1, h1). Each pair must be unit length and square to each other. */
  function frame(d0, h0, d1, h1, out = Q()) {
    m0.makeBasis(d0, h0, t0.crossVectors(d0, h0)); q1.setFromRotationMatrix(m0).invert();
    m0.makeBasis(d1, h1, t0.crossVectors(d1, h1)); return out.setFromRotationMatrix(m0).multiply(q1);
  }
  /** Bend an arm ('armR','armL') or leg ('legR','legL') so its end joint reaches target. pole: roughly where the elbow or knee points. Returns how much was out of reach, in metres. */
  function reach(pose, name, target, pole) {
    const L = pose.rig.limb[name], S = pose.getP(L.a, V()), d = target.clone().sub(S), want = d.length(), len = clamp(want, Math.abs(L.la - L.lb) + 0.02, (L.la + L.lb) * 0.9985);
    d.normalize(); const side = pole.clone().addScaledVector(d, -pole.dot(d)); if (side.lengthSq() < 1e-8) side.set(0, 0, 1).addScaledVector(d, -d.z); side.normalize();
    const c = clamp((L.la * L.la + len * len - L.lb * L.lb) / (2 * L.la * len), -1, 1), s = Math.sqrt(1 - c * c);
    const da = d.clone().multiplyScalar(c).addScaledVector(side, s).normalize(), mid = S.clone().addScaledVector(da, L.la), end = S.clone().addScaledVector(d, len);
    const db = end.sub(mid).normalize(), hinge = V().crossVectors(d, side); // bending the joint turns db about this axis, away from side
    hinge.negate(); if (V().crossVectors(da, db).dot(hinge) < 0) hinge.negate();
    pose.setQ(L.a, frame(L.da, L.h, da, V().copy(hinge).addScaledVector(da, -hinge.dot(da)).normalize(), q2));
    const h0 = V().copy(L.h2 || L.h); h0.addScaledVector(L.db, -h0.dot(L.db)).normalize();
    pose.setQ(L.b, frame(L.db, h0, db, V().copy(hinge).addScaledVector(db, -hinge.dot(db)).normalize(), q2));
    return want - len;
  }
  /** Blade direction in hand rest space for a grip tilt (0 hammer, 1 along the forearm). */
  const gripAngle = tilt => THREE.MathUtils.degToRad(82 + (30 - 82) * clamp(tilt, 0, 1));
  function bladeInHand(rig, s, tilt, out = V()) { const h = rig.hand[s], a = gripAngle(tilt); return out.copy(h.fwd).multiplyScalar(Math.cos(a)).addScaledVector(h.thumb, Math.sin(a)); }
  /** Turn a hand so the dagger points along blade (unit, world). roll: extra turn about the blade. Picks the grip tilt and the wrist bend. */
  function holdBlade(pose, s, blade, roll = 0) {
    const h = pose.rig.hand[s], L = pose.rig.limb['arm' + s], fore = pose.dir(L.b, L.db, V());
    const ang = fore.angleTo(blade), a = clamp(ang, gripAngle(1), gripAngle(0)); if (s === 'R') pose.tilt = clamp((82 - THREE.MathUtils.radToDeg(a)) / 52, 0, 1);
    let side = blade.clone().addScaledVector(fore, -blade.dot(fore)); if (side.lengthSq() < 1e-6) side = pose.dir(L.b, h.thumb, V()); side.normalize();
    const thumb = blade.clone().multiplyScalar(Math.sin(a)).addScaledVector(V().crossVectors(V().crossVectors(blade, side), blade).normalize(), Math.cos(a)); // square to fwd, in the plane of blade and side
    const fwd = blade.clone().multiplyScalar(Math.cos(a)).addScaledVector(V().crossVectors(V().crossVectors(blade, side), blade).normalize(), -Math.sin(a)).normalize();
    thumb.addScaledVector(fwd, -thumb.dot(fwd)).normalize();
    const q = frame(h.fwd, h.thumb, fwd, thumb, Q()); if (roll) q.premultiply(q0.setFromAxisAngle(blade, roll));
    pose.setQ('hand' + s, q);
  }
  /** Point a free hand: fwd along the fingers, palm out of the palm (world, unit). */
  function aimHand(pose, s, fwd, palm) {
    const h = pose.rig.hand[s], p = palm.clone().addScaledVector(fwd, -palm.dot(fwd)); if (p.lengthSq() < 1e-6) p.copy(h.palm); p.normalize();
    pose.setQ('hand' + s, frame(h.fwd, h.palm, fwd, p, Q()));
  }
  // Finger shapes: bend of the three joints in degrees for thumb, index, middle, ring, pinky; last number: spread
  const SHAPES = {
    relaxed: [[8, 12, 10, 0], [18, 22, 12, 2], [24, 28, 14, 0], [28, 32, 16, -1], [30, 34, 16, -3]],
    guard:   [[14, 18, 14, 0], [14, 30, 16, 3], [18, 34, 18, 0], [24, 38, 20, -2], [28, 40, 22, -5]],
    flat:    [[4, 4, 2, -6], [2, 4, 2, 3], [2, 4, 2, 0], [3, 5, 3, -2], [4, 6, 4, -5]],
    claw:    [[16, 20, 26, -4], [22, 48, 30, 6], [24, 50, 32, 1], [26, 50, 32, -4], [28, 50, 34, -9]],
    fist:    [[34, 38, 44, 0], [78, 96, 58, 0], [82, 98, 60, 0], [84, 98, 60, 0], [84, 96, 58, 0]],
    grip:    [[24, 30, 34, 0], [58, 74, 38, 2], [66, 78, 42, 0], [72, 80, 44, 0], [76, 78, 44, -1]],
  };
  const HAND0 = { R: I.thumb1R, L: I.thumb1L };
  /** Fingers, eyes and the dagger from the hand rotations, grip and gaze. Call last, after fk(). */
  function finish(pose) {
    const rig = pose.rig;
    for (const s of SIDES) {
      const mixOf = pose.fingers[s]; let total = 0; for (const k in mixOf) total += mixOf[k]; total = total || 1;
      for (let f = 0; f < 5; f++) {
        let par = I['hand' + s]; const axes = rig.hand[s].curl[f];
        for (let j = 0; j < 3; j++) {
          let bend = 0, spread = 0; for (const k in mixOf) { const row = SHAPES[k][f]; bend += row[j] * mixOf[k]; if (j === 0) spread += row[3] * mixOf[k]; }
          const b = I[FING[f] + (j + 1) + s]; pose.getQ(par, q1);
          if (j === 0 && spread) q1.multiply(q2.setFromAxisAngle(rig.hand[s].palm, THREE.MathUtils.degToRad(spread / total) * (s === 'R' ? -1 : 1)));
          pose.setQ(b, q1.multiply(q2.setFromAxisAngle(axes[j], THREE.MathUtils.degToRad(bend / total)))); par = b;
        }
      }
    }
    for (const n of ['jaw', 'eyeL', 'eyeR']) pose.setQ(n, pose.getQ('head', q1));
    pose.fk(I.jaw);
    if (pose.gaze) for (const n of ['eyeL', 'eyeR']) {
      const head = pose.getQ('head', Q()), d = pose.gaze.clone().sub(pose.getP(n)).applyQuaternion(head.clone().invert()).normalize();
      const yaw = clamp(Math.atan2(d.x, d.z), -0.6, 0.6), pitch = clamp(Math.asin(clamp(-d.y, -1, 1)), -0.45, 0.4);
      pose.setQ(n, head.multiply(q2.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))));
    }
    if (pose.face.jaw) pose.setQ('jaw', pose.getQ('head', q1).multiply(q2.setFromAxisAngle(t0.set(1, 0, 0), pose.face.jaw * 0.35)));
    knifeFromHand(pose);
    return pose;
  }
  function knifeFromHand(pose) {
    const h = pose.rig.hand.R, y = pose.dir('handR', bladeInHand(pose.rig, 'R', pose.tilt, V()), V()).normalize(), x = pose.dir('handR', h.palm, V()).normalize();
    x.addScaledVector(y, -x.dot(y)).normalize(); const z = V().crossVectors(x, y); m0.makeBasis(x, y, z); pose.knife.q.setFromRotationMatrix(m0);
    pose.point('handR', h.grip, pose.knife.p);
  }

  // ---- Skinning: long bones share their twist so wrists and shoulders do not wring ------------
  const TW = [];
  for (const s of SIDES) TW.push(['arm' + s, 'clav' + s, 'fore' + s, 0.35, 1, 'armTw' + s], ['thigh' + s, 'pelvis', 'shin' + s, 0.45, 1, 'thighTw' + s]);
  const FT = []; for (const s of SIDES) FT.push(['fore' + s, 'hand' + s, 0.18, 0.78, 'foreTw' + s], ['shin' + s, 'foot' + s, 0.1, 0.55, 'shinTw' + s]);
  const twistAbout = (q, axis) => { const d = q.x * axis.x + q.y * axis.y + q.z * axis.z; let a = 2 * Math.atan2(d, q.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };
  /** Bone matrices for a THREE.Skeleton whose bones have no parents and whose inverses are translate(-rest). */
  function skin(pose, bones) {
    const sq = skin.q || (skin.q = new Float32Array(N * 4)), rig = pose.rig; sq.set(pose.q);
    for (const [b, par, next, near, far, tw] of TW) {
      const d = rig.off[I[next]].clone().normalize(), qp = pose.getQ(par, q1), full = pose.getQ(b, q2);
      const ref = q0.setFromUnitVectors(t0.copy(d).applyQuaternion(qp), t1.copy(d).applyQuaternion(full)).multiply(qp).clone();
      const a = twistAbout(ref.clone().invert().multiply(full), d);
      ref.clone().multiply(q0.setFromAxisAngle(d, a * near)).toArray(sq, I[b] * 4); ref.multiply(q0.setFromAxisAngle(d, a * far)).toArray(sq, I[tw] * 4);
    }
    for (const [b, end, near, far, tw] of FT) {
      const d = rig.off[I[end]].clone().normalize(), qb = pose.getQ(b, q1), a = twistAbout(qb.clone().invert().multiply(pose.getQ(end, q2)), d);
      qb.clone().multiply(q0.setFromAxisAngle(d, a * near)).toArray(sq, I[b] * 4); qb.clone().multiply(q0.setFromAxisAngle(d, a * far)).toArray(sq, I[tw] * 4);
    }
    // a twist bone sits on its parent's axis, so its joint moves only with that parent
    t3.set(1, 1, 1);
    for (let i = 0; i < N; i++) bones[i].matrixWorld.compose(t2.fromArray(pose.p, i * 3), q0.fromArray(sq, i * 4), t3);
  }
  /** Bones plus skeleton for a rig. Attach SkinnedMeshes with mesh.bind(skeleton, new Matrix4()) and matrixAutoUpdate off. */
  function skeleton(rig) {
    const bones = SB.RIG.names.map(n => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    const inv = rig.rest.map(r => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z));
    return new THREE.Skeleton(bones, inv);
  }
  SB.Rig = { N, I, names: SB.RIG.names, parents: A, SHAPES, Rig, Pose, frame, reach, holdBlade, aimHand, bladeInHand, gripAngle, finish, knifeFromHand, skin, skeleton, get: name => SB.Rig['_' + name] || (SB.Rig['_' + name] = new Rig(name)) };
})();
