// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 01 core: math helpers, the rig wrapper and the full-body solver
// ============================================================================
const T = THREE;
if (T.ColorManagement) T.ColorManagement.legacyMode = false;
const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const AX = v3(1, 0, 0), AY = v3(0, 1, 0), AZ = v3(0, 0, 1);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
// a vertical field of view widened on narrow screens so the horizontal view stays near what it is at `ref`
const fitFov = (fov, aspect, ref = 1.25, max = 62) => aspect >= ref ? fov : Math.min(max, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * ref / aspect) * 360 / Math.PI);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeIO = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = (t) => { t = clamp(t, 0, 1); return t * t; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angWrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const _mb = new T.Matrix4();
const qFromAxes = (X, Y, Z, out = new T.Quaternion()) => { _mb.makeBasis(X, Y, Z); return out.setFromRotationMatrix(_mb); };
const qAxis = (ax, ang, out = new T.Quaternion()) => out.setFromAxisAngle(ax, ang);
const qEuler = (yaw, pitch, roll, out = new T.Quaternion()) =>
  out.setFromAxisAngle(AY, yaw).multiply(new T.Quaternion().setFromAxisAngle(AX, pitch)).multiply(new T.Quaternion().setFromAxisAngle(AZ, roll));
const orth = (v, n) => v.clone().addScaledVector(n, -v.dot(n)).normalize();

// deterministic random, reseeded per bout (and per bake)
let SEED = 20261213;
const rnd = () => (SEED = (SEED * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
function weighted(items) {
  let s = 0; for (const it of items) s += Math.max(0, it.w);
  if (s <= 0) return items[0].v;
  let r = rnd() * s;
  for (const it of items) { r -= Math.max(0, it.w); if (r <= 0) return it.v; }
  return items[items.length - 1].v;
}

// closest points between segments p1-q1 and p2-q2 (Ericson, RTCD 5.1.9)
function segSeg(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-9) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den !== 0 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const c1 = p1.clone().addScaledVector(d1, s), c2 = p2.clone().addScaledVector(d2, t);
  return { d: c1.distanceTo(c2), s, t, c1, c2 };
}

// two-bone IK. Returns the joint position and bone frames (Y along bone).
// s = +1: the upper bone's +Z faces the pole (knees); s = -1: faces away (elbows).
function ik2(A, Tt, L1, L2, pole, s) {
  const d = Tt.clone().sub(A);
  let dist = d.length();
  const dir = dist > 1e-6 ? d.divideScalar(dist) : v3(0, -1, 0);
  dist = clamp(dist, Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.9995);
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
  let pp = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (pp.lengthSq() < 1e-8) pp = Math.abs(dir.z) < 0.9 ? orth(AZ, dir) : orth(AX, dir);
  pp.normalize();
  const E = A.clone().addScaledVector(dir, a).addScaledVector(pp, h);
  const T2 = A.clone().addScaledVector(dir, dist);
  const Y1 = E.clone().sub(A).normalize(), Y2 = T2.clone().sub(E).normalize();
  const zz = pp.clone().multiplyScalar(s);
  zz.addScaledVector(Y1, -zz.dot(Y1)).normalize();
  const X = new T.Vector3().crossVectors(Y1, zz).normalize();
  const Z1 = new T.Vector3().crossVectors(X, Y1), Z2 = new T.Vector3().crossVectors(X, Y2);
  return { E, T: T2, X, Y1, Z1, Y2, Z2 };
}

// ---------------------------------------------------------------------------
// Grip geometry. Sword-local: origin at the crossguard, +Y to the tip, +Z the
// true edge. A hand on a slot: normal grip Xh=-Xs, Yh=Zs, Zh=Ys; reverse grip
// (holding the blade for the murder-stroke) Xh=Xs, Yh=Zs, Zh=-Ys. The grip
// axis runs through hand-local (0, 0.065, 0), so the wrist sits 0.065 behind it.
// ---------------------------------------------------------------------------
const SW = { tip: 0.72, guard: 0, main: -0.055, off: -0.155, half: 0.37, murR: 0.48, murL: 0.59, pommel: -0.232,
  perc: 0.56, length: 1.04 };
const Q_NORMAL = qFromAxes(v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0));
const Q_REVERSE = qFromAxes(v3(1, 0, 0), v3(0, 0, 1), v3(0, -1, 0));
const WRIST_BACK = 0.065;
function slotFrame(swP, swQ, slot, out) { // hand model frame for a slot {y, rev}
  out = out || { p: v3(), q: new T.Quaternion() };
  out.q.copy(swQ).multiply(slot.rev ? Q_REVERSE : Q_NORMAL);
  out.p.set(0, slot.y, -WRIST_BACK).applyQuaternion(swQ).add(swP);
  return out;
}
function swordFromSlot(hP, hQ, slot, out) { // inverse: sword frame from a hand frame
  out = out || { p: v3(), q: new T.Quaternion() };
  const qm = (slot.rev ? Q_REVERSE : Q_NORMAL).clone().invert();
  out.q.copy(hQ).multiply(qm);
  out.p.copy(hP).sub(v3(0, slot.y, -WRIST_BACK).applyQuaternion(out.q));
  return out;
}
const GRIPS = {
  normal: { R: { y: SW.main }, L: { y: SW.off } },
  half: { R: { y: SW.main }, L: { y: SW.half } },
  murder: { R: { y: SW.murR, rev: true }, L: { y: SW.murL, rev: true } },
  planted: { R: { y: -0.19 }, L: { y: -0.245 } },
};

// sword frame from blade direction D (+Y) and edge direction E (+Z)
function swordQ(D, E, out = new T.Quaternion()) {
  const Y = D.clone().normalize(), Z = orth(E, Y), X = new T.Vector3().crossVectors(Y, Z);
  return qFromAxes(X, Y, Z, out);
}

// ---------------------------------------------------------------------------
// Rig: wraps a cloned knight scene. Works in MODEL space (the knight group's
// local space): the solver writes model-space frames, then local quaternions.
// ---------------------------------------------------------------------------
const BODY = ['pelvis', 'spine_01', 'spine_02', 'neck', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
  'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];

// The poses are authored for the original 1.52 m body, whose pelvis stood at
// AUTH_PELVIS_Y. The stocky knight's legs are shorter, so the rig works in an
// "authored" model space lifted by Y0: everything above the hips lines up with
// the authored poses, and toModel/toWorld add/remove Y0. The leg numbers below
// are read from the loaded rig (Rig sets them).
const AUTH_PELVIS_Y = 0.8686;
// ground friction (03_fighter): reach = share of leg length the hips may use from a planted foot (the IK limit),
// stepAt = stretch (of that reach) at which the foot gives way to a quick step of `dur` s
// output smoother (Rig.smoothArms): spring rate (1/s) before and after the contact pass, snap = a jump (rad) taken at once
const OUT_SMOOTH = { pre: 0, post: 32, snap: 1.6 };   // pre/post: spring rate before/after the contact pass (0 = off)
const FOOT_GRIP = { on: 1, reach: 0.995, minDrop: 0.3, stepAt: 0.93, dur: 0.22, kneeBend: 0.018 };   // minDrop: the 0.3 m floor build() keeps under the hips; kneeBend: the hips ride this much lower (m) so no knee locks straight
let Y0 = 0, ANKLE_Y = 0.0738, LEG_L = 0.7347, LEG_K = 1, KNEE_Y = 0.4386, HIP_OFF = null;
const ankleW = () => ANKLE_Y - Y0;   // ankle height above the ground
// where an arm is tested against the body: [from (0 shoulder, 1 elbow), to (1 elbow, 2 wrist), t, radius].
// Re-measured from the mesh when the first rig loads (Rig.measureBody): [0..1] the
// upper arm from where its plate (rerebrace) starts, [2] the elbow, [3..] the
// forearm (vambrace) up to the wrist. Fighter reads armPen(..., from = 2).
const ARM_SAMPLES = [[0, 1, 0.6, 0.04], [0, 1, 0.82, 0.048], [1, 1, 0, 0.05], [1, 2, 0.35, 0.048], [1, 2, 0.7, 0.045]];
// elbow swivels tried (rad about the shoulder-wrist line, 0 = the rest pole); the whole circle
const SWIVELS = [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8, 1.0, -1.0, 1.25, -1.25, 1.55, -1.55, 1.9, -1.9, 2.3, -2.3, 2.7, -2.7, 3.1];
// tuning: cost of swivelling the elbow (per rad) vs. arm depth (per m); fist clearance (m)
const ARM_TUNE = { swivel: 0.03, fist: 0.075, hilt: 0.035, push: 0.9 };
// Arm clearance inside Rig.solve: the arms never pass through the knight's own
// plates (torso, skirt, helm, thighs, measured from the mesh) or each other.
//  margin (m): gap kept between an arm's plate and the body; iters: passes of
//    the within-frame clearance; reach: share of the arm's length a corrected
//    hand may stretch to; maxHand (m): the most a hand target is moved.
//  rise / fall (rad/s): the critically damped spring the hand correction
//    follows (quick to push, slow to let go); accMax (m/s^2) caps its push.
//  swvW (rad/s), swvAccMax (rad/s^2): the elbow swivel's spring.
//  tMin: the shortest lever a forearm sample pushes the hand with.
//  armArm: weight of arm-against-arm overlap in the swivel's choice; armTrim (m):
//    the cuff beside each hand left out of it (two hands on one grip touch there).
//  prot (rad): how far the clavicle may draw a shoulder forward when its upper
//    arm still runs into the breastplate; protW, protAccMax: its spring.
//  twistGain, twistDecay, twistMax (rad), twistW: the trunk turn that brings
//    forward the shoulder of an arm reaching across the body (added to chestYaw).
const ARM_CLEAR = { on: 1, margin: 0.012, iters: 3, reach: 0.95, maxHand: 0.25, rise: 16, fall: 8, accMax: 30, swvW: 9, swvAccMax: 120,
  tMin: 0.35, armArm: 2.5, armTrim: 0.065, prot: 0.45, protW: 4, protAccMax: 6, twistGain: 40, twistDecay: 0.8, twistMax: 0.35, twistW: 8 };
// the knight's own body, as the arms see it (Rig.measureBody fills it in)
const BODY_FIT = { fist: { a: 0.03, b: 0.075, r: 0.035 }, ua: { t0: 0.37, r: 0.05 }, fa: { r: 0.05 }, thigh: 0.08 };
// Self-collision volumes for the blade and the arms (model space, metres).
// blade: half-thickness of the blade as a capsule; trim: how much of a
// forearm next to its gripping hand is left out (it touches the hilt by design).
// Hard contact (Rig.hardCollide): the last word on overlap. After the arms are
// solved, any arm plate, fist or blade point still inside the body (torso, skirt,
// helm, thighs) or the other arm is pushed out by turning the joint above it:
// upper arm about the shoulder, forearm and fist about the elbow, the sword about
// the wrist (then the whole arm about the shoulder for what the wrist could not
// do). margin m: clearance kept; iters: passes; maxUA/maxLA/maxWrist: the most
// (rad) one pass may turn that joint; totUA/totLA/totWrist: the most it may be turned
// in all in one frame (a forearm buried deep stays a little in rather than swing round);
// fwd: m of depth over which the way out of the body turns toward the chest's front
// (deep inside, the side-to-side normal flips as an arm crosses the middle); armArm: also part the two arms.
// Each push is the depth-weighted blend of every overlapping point (not the
// deepest alone) and starts `soft` m before contact on a smooth ramp, so the pass
// is continuous in the pose it is given (agg 'mean'; 'max' pushes the deepest
// point alone). filter 2: each bone's turn is followed on a critically damped
// spring (w rad/s, acceleration capped at accMax rad/s^2), so the arms' speed never
// jumps; filter 1: a first-order follow (rise / fall, 1/s); 0: none.
const HARD = { on: 1, margin: 0.004, iters: 4, maxUA: 0.6, maxLA: 0.8, maxWrist: 0.7, armArm: 1, trim: 0.075, filter: 1, rise: 45, fall: 10, w: 28, accMax: 600, soft: 0.012, agg: 'mean', arms: 1, blade: 1, totUA: 9, totLA: 9, totWrist: 9, fwd: 0, paul: 0.07 };
// a depth with a smooth start: 0 until `soft` before contact, then a ramp that
// meets the true depth (C1) at contact + soft
function softDepth(d) { const k = HARD.soft; if (d <= -k) return 0; if (d >= k) return d; return (d + k) * (d + k) / (4 * k); }
const SELF = { blade: 0.03, head: 0.16, thigh: 0.075, ua: 0.05, fa: 0.045, trim: 0.12, y0: 0.08, step: 0.04 };
// margin: the clearance the solver keeps; rise/fall: how fast a correction
// grows and lets go (1/s); pivot: where on the grip the blade turns
const BLADE_TUNE = { on: 1, armArm: 1, margin: 0.012, rise: 80, fall: 60, iters: 6, armArmW: 1, swvFast: 6, swvSlow: 6, maxTurn: 0.8, maxShift: 0.15, pivot: -0.105, arms: 1, turnFrom: 0.15, turnSpan: 0.3 };
// The motion layer (body-driven sword). The actions plan the sword in model
// space; the body carries it:
//  on: master switch. hip: share of the chest twist taken by the hips.
//  leadHip / leadChest: how far ahead (s) the hips and chest run of the arms
//    (the trunk keys extrapolated along their smoothed velocity, vK 1/s, at
//    most leadMax rad). carry: how much of the trunk's unplanned motion (steps,
//    weight, breathing, recoil) carries the sword, softly capped at maxCarry m
//    and followed on a critically damped spring (carryW rad/s); slow (1/s): how
//    fast the plan takes back a lasting change of stance. aim: how much of that
//    carry the arms take out again as a cut lands (aimThrust: as a thrust
//    extends), eased in at aimK 1/s.
//  cutCarry: how much of the planned chest turn through a cut carries the swing
//    (cutFollow: after the blow, where the planned path already clears the body).
//  lag, w (rad/s), z: the blade's spring on the hands (drag on the wind-up,
//    overshoot after the blow); past maxLag (rad) the wrists stiffen steeply
//    (lagStiff), with a hard stop at 1.5 maxLag; ff: how far the blade
//    catches up with the hands as a blow lands. pivot: BLADE_TUNE.pivot.
const KIN = { on: 1, hip: 0.35, leadHip: 0.09, leadChest: 0.05, leadMax: 0.22, vK: 22, vMax: 8, carry: 1, slow: 4, aim: 0.6, aimThrust: 1,
  cutCarry: 1, cutFollow: 1, chestLerp: 1, lag: 1, w: 45, z: 0.42, maxLag: 0.3, lagStiff: 8, ff: 1, maxCarry: 0.1, carryW: 16, aimK: 18 };
const KIN_KEYS = ['cy', 'cp', 'cr', 'py', 'crouch', 'lean', 'sway', 'weight'];
if (typeof window !== 'undefined') window.__coll = { OUT_SMOOTH, FOOT_GRIP, SELF, BLADE_TUNE, KIN, ARM_CLEAR, BODY_FIT, ARM_SAMPLES, HARD };
// Read from the first rig loaded: the arm reach the poses were authored for,
// and how this body's arms compare (poses scale their reach about the shoulders)
const AUTH_REACH = 0.469, AUTH_SHOULDER_Y = 1.238;
let ARM_K = 1, SHOULDER_Y = AUTH_SHOULDER_Y, CHEST_RIG = null;
// a hand target authored for the original arms, moved for this body's arms
function reachFit(p) {
  if (ARM_K === 1 && SHOULDER_Y === AUTH_SHOULDER_Y) return p;
  p.y -= AUTH_SHOULDER_Y; p.x *= ARM_K; p.z *= ARM_K; p.y = p.y * ARM_K + SHOULDER_Y;
  return p;
}
const _sd = v3(), _sq = v3();
const OTHER_SIDE = { l: 'r', r: 'l' };
// closest point on the segment a-b to p, into out
function closestOnSeg(a, b, p, out) {
  _sd.subVectors(b, a); const L2 = _sd.lengthSq();
  const t = L2 > 1e-12 ? clamp(_sq.subVectors(p, a).dot(_sd) / L2, 0, 1) : 0;
  return out.copy(a).addScaledVector(_sd, t);
}
// how deep two capsules overlap (+ = overlapping), sampled along the first
function capsPen(a1, b1, r1, a2, b2, r2, n = 5) {
  let worst = -1; const p = v3(), c = v3();
  for (let i = 0; i < n; i++) {
    p.lerpVectors(a1, b1, n > 1 ? i / (n - 1) : 0.5);
    const d = r1 + r2 - p.distanceTo(closestOnSeg(a2, b2, p, c));
    if (d > worst) worst = d;
  }
  return worst;
}
class Rig {
  constructor(scene) {
    this.scene = scene;
    this.bones = {};
    scene.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.restQ = {}; this.restP = {}; this.parent = {};
    for (const n in this.bones) {
      const b = this.bones[n];
      this.restQ[n] = b.quaternion.clone(); this.restP[n] = b.position.clone();
      this.parent[n] = b.parent && b.parent.isBone ? b.parent.name : null;
    }
    this.order = [];
    const visit = (b) => { this.order.push(b.name); b.children.forEach((c) => c.isBone && visit(c)); };
    visit(this.bones.root);
    this.rmQ = {}; this.rmP = {}; this.mQ = {}; this.mP = {};
    for (const n of this.order) {
      const p = this.parent[n];
      if (!p) { this.rmQ[n] = this.restQ[n].clone(); this.rmP[n] = this.restP[n].clone(); }
      else {
        this.rmQ[n] = this.rmQ[p].clone().multiply(this.restQ[n]);
        this.rmP[n] = this.restP[n].clone().applyQuaternion(this.rmQ[p]).add(this.rmP[p]);
      }
    }
    // lift into authored space (every bone hangs from the pelvis or the root)
    this.y0 = AUTH_PELVIS_Y - this.rmP.pelvis.y;
    for (const n of this.order) if (n !== 'root' && !n.startsWith('ik_')) this.rmP[n].y += this.y0;
    for (const n of this.order) { this.mQ[n] = this.rmQ[n].clone(); this.mP[n] = this.rmP[n].clone(); }
    const len = (n) => this.restP[n].length();
    this.L = { ua: len('lowerarm_l'), la: len('hand_l'), th: len('calf_l'), sh: len('foot_l') };
    this.pelvisRestY = this.rmP.pelvis.y;
    this.ankleRestY = this.rmP.foot_l.y;
    Y0 = this.y0; ANKLE_Y = this.ankleRestY; LEG_L = this.L.th + this.L.sh; LEG_K = LEG_L / 0.7347;
    KNEE_Y = this.rmP.calf_l.y;
    const ho = (s) => this.rmP['thigh_' + s].clone().sub(this.rmP.pelvis);
    HIP_OFF = { l: ho('l'), r: ho('r') };
    // the armoured torso as rows of ellipses (rest pose, lifted into authored space)
    this.hull = (scene.userData.torso_hull || []).map((r) => ({ y: r[0] + this.y0, xw: r[1], cz: (r[2] + r[3]) / 2, rz: (r[2] - r[3]) / 2 }));
    this._tq = new T.Quaternion(); this._tv = v3(); this._tn = v3();
    this.constraints = [];
    this.armorBones = this.order.filter((n) => n.startsWith('armor_'));
    this.swordP = v3(); this.swordQ = new T.Quaternion();
    // copy-rotation constraints and armour pieces, read from the piece nodes' extras
    this.pieces = {};
    scene.traverse((o) => {
      const ex = o.userData;
      if (ex && ex.armor_part && !o.isBone) {
        this.pieces[ex.armor_part] = { name: ex.armor_part, ex, node: o, bone: ex.armor_bone };
        const c = ex.constraint;
        if (c && c.type === 'copy_rotation' && this.bones[ex.armor_bone] && this.bones[c.source])
          this.constraints.push({ bone: ex.armor_bone, src: c.source, f: c.factor, swing: !!c.swing_only });
      }
    });
    if (this.bones.prop_sword) { this.swordP.copy(this.rmP.prop_sword); this.swordQ.copy(this.rmQ.prop_sword); }
    this.measureBody(scene);
    if (!CHEST_RIG) {
      CHEST_RIG = this;
      ARM_K = (this.L.ua + this.L.la) / AUTH_REACH;
      SHOULDER_Y = (this.rmP.upperarm_l.y + this.rmP.upperarm_r.y) / 2;
    }
  }
  // the chest (spine_02) frame the trunk angles put it in, as solveTrunk
  // would, without touching the rig
  chestFrame(pelP, pYaw, pPitch, pRoll, cYaw, cPitch, cRoll, outP, outQ) {
    const q0 = this._cq0 || (this._cq0 = new T.Quaternion()), q1 = this._cq1 || (this._cq1 = new T.Quaternion());
    const p1 = this._cp1 || (this._cp1 = v3());
    q0.copy(qEuler(pYaw, pPitch, pRoll)).multiply(this.rmQ.pelvis);
    p1.copy(this.restP.spine_01).applyQuaternion(q0).add(pelP);
    q1.copy(q0).multiply(this.restQ.spine_01).multiply(qEuler(cYaw * 0.45, cPitch * 0.5, cRoll * 0.5));
    outP.copy(this.restP.spine_02).applyQuaternion(q1).add(p1);
    outQ.copy(q1).multiply(this.restQ.spine_02).multiply(qEuler(cYaw * 0.55, cPitch * 0.5, cRoll * 0.5));
  }
  place(n, q) {
    const p = this.parent[n];
    this.mP[n].copy(this.restP[n]).applyQuaternion(this.mQ[p]).add(this.mP[p]);
    this.mQ[n].copy(q);
  }
  placeLocal(n, delta) {
    const q = this.mQ[this.parent[n]].clone().multiply(this.restQ[n]);
    if (delta) q.multiply(delta);
    this.place(n, q);
  }
  axes(n) { // model-space axes of a bone
    const q = this.mQ[n];
    return { X: AX.clone().applyQuaternion(q), Y: AY.clone().applyQuaternion(q), Z: AZ.clone().applyQuaternion(q) };
  }
  // ---- the solver --------------------------------------------------------
  // P: { pelvisP, pelvisYaw, pelvisPitch, pelvisRoll, chestYaw, chestPitch, chestRoll,
  //      look (model point|null), nod, headRoll, shrugL, shrugR,
  //      hand: {l:{p,q}, r:{p,q}}, master: 'r'|'l'|'none', slots:{l,r} (for re-anchoring),
  //      foot: {l:{p, yaw, pitch}, r:{...}} }
  solveTrunk(P) {
    this.mQ.pelvis.copy(qEuler(P.pelvisYaw, P.pelvisPitch, P.pelvisRoll)).multiply(this.rmQ.pelvis);
    this.mP.pelvis.copy(P.pelvisP);
    this.placeLocal('spine_01', qEuler(P.chestYaw * 0.45, P.chestPitch * 0.5, P.chestRoll * 0.5));
    this.placeLocal('spine_02', qEuler(P.chestYaw * 0.55, P.chestPitch * 0.5, P.chestRoll * 0.5));
    // head look-at, split between neck and head, measured in the chest frame
    let yaw = 0, pitch = 0;
    if (P.look) {
      const headP = this.restP.head.clone().applyQuaternion(this.mQ.spine_02).add(this.mP.spine_02);
      const dir = P.look.clone().sub(headP).applyQuaternion(this.mQ.spine_02.clone().invert()).normalize();
      yaw = clamp(Math.atan2(dir.x, dir.z), -1.15, 1.15);
      pitch = clamp(-Math.asin(clamp(dir.y, -1, 1)), -0.55, 0.65);
    }
    this.placeLocal('neck', qEuler(yaw * 0.4, pitch * 0.4 + (P.nod || 0) * 0.4, 0));
    this.placeLocal('head', qEuler(yaw * 0.6, pitch * 0.6 + (P.nod || 0) * 0.6, P.headRoll || 0));
    // clavicles: shrug (about the chest's forward axis) and protraction (about its up axis)
    const ch = this.axes('spine_02');
    for (const s of ['l', 'r']) {
      const sg = s === 'l' ? 1 : -1;
      const sh = (s === 'l' ? P.shrugL : P.shrugR) || 0, pr = (s === 'l' ? P.protL : P.protR) || 0;
      const q = qAxis(ch.Z, sg * sh).multiply(qAxis(ch.Y, -sg * pr)).multiply(this.mQ.spine_02.clone().multiply(this.restQ['clavicle_' + s]));
      this.place('clavicle_' + s, q);
    }
  }
  // The knight's own body as its arms see it, measured from the mesh at rest
  // (authored space): the torso plates (hull rows from the GLB extras) ride the
  // bone the breastplate hangs from, rigidly; the gambeson skirt below them the
  // pelvis; the helm the head; the cuisses the thighs. The arm and fist radii,
  // and where the upper arm's plate starts, are measured the same way.
  measureBody(scene) {
    const y0 = this.y0, P = this.pieces;
    const verts = (root, keep) => {
      const out = [];
      if (root) root.traverse((m) => {
        if (!m.isMesh || !m.geometry || (m.userData && m.userData.collider)) return;
        const g = m.geometry, A = g.attributes.position, SI = g.attributes.skinIndex, SWt = g.attributes.skinWeight, bones = m.skeleton && m.skeleton.bones;
        for (let i = 0; i < A.count; i++) {
          if (keep) {
            if (!SI || !bones) continue;
            let bw = -1, bn = null;
            const gw = ['getX', 'getY', 'getZ', 'getW'];
            for (let k = 0; k < 4; k++) { const w = SWt[gw[k]](i); if (w > bw) { bw = w; bn = bones[SI[gw[k]](i)]; } }
            if (!bn || !keep(bn.name)) continue;
          }
          out.push(v3(A.getX(i), A.getY(i) + y0, A.getZ(i)));
        }
      });
      return out;
    };
    // rows {y, xw, cz, rz} of a body part's cross-sections (rest, authored space)
    const rows = (V, step) => {
      if (V.length < 4) return [];
      V.sort((a, b) => a.y - b.y);
      const R = []; let i = 0;
      while (i < V.length) {
        const ys = V[i].y; let j = i, sy = 0, xw = 0, zf = -9, zb = 9;
        while (j < V.length && V[j].y < ys + step) { const v = V[j]; sy += v.y; xw = Math.max(xw, Math.abs(v.x)); zf = Math.max(zf, v.z); zb = Math.min(zb, v.z); j++; }
        R.push({ y: sy / (j - i), xw: Math.max(xw, 0.02), cz: (zf + zb) / 2, rz: Math.max((zf - zb) / 2, 0.02) });
        i = j;
      }
      return R;
    };
    let under = null; scene.traverse((o) => { if (o.userData && o.userData.underlayer) under = o; });
    const B = this.body = { torso: { rows: this.hull, bone: (P.breastplate && this.bones[P.breastplate.ex.parent_bone]) ? P.breastplate.ex.parent_bone : 'spine_02' } };
    if (under) B.skirt = { rows: rows(verts(under, (n) => n === 'pelvis' || n === 'spine_01'), 0.03), bone: 'pelvis' };
    if (P.helmet) B.helm = { rows: rows(verts(P.helmet.node), 0.03), bone: this.bones[P.helmet.ex.parent_bone] ? P.helmet.ex.parent_bone : 'head' };
    if (B.skirt && B.skirt.rows.length < 2) B.skirt = null;
    if (B.helm && B.helm.rows.length < 2) B.helm = null;
    // a piece's radius about a bone (90th-percentile of its distance from the bone axis) and its span along it
    const along = (V, a, b) => {
      const A = this.rmP[a], Bp = this.rmP[b], ax = Bp.clone().sub(A), L = ax.length(); ax.divideScalar(L);
      const rs = [], ts = [], d = v3();
      for (const v of V) { d.subVectors(v, A); const t = d.dot(ax); ts.push(t / L); rs.push(d.addScaledVector(ax, -t).length()); }
      rs.sort((x, y) => x - y);
      return { r: rs[Math.floor(rs.length * 0.9)] || 0, t0: Math.min(...ts) };
    };
    if (CHEST_RIG && CHEST_RIG.body) return;   // radii and samples: measured once, by the first rig
    const g = (n) => P[n] && verts(P[n].node);
    const rb = g('rerebrace_l'), vb = g('vambrace_l'), cu = g('cuisse_l');
    if (rb && rb.length) { const m = along(rb, 'upperarm_l', 'lowerarm_l'); BODY_FIT.ua = { t0: clamp(m.t0, 0.15, 0.7), r: m.r }; }
    if (vb && vb.length) BODY_FIT.fa = { r: along(vb, 'lowerarm_l', 'hand_l').r };
    if (cu && cu.length) BODY_FIT.thigh = along(cu, 'thigh_l', 'calf_l').r;
    const hv = under ? verts(under, (n) => n === 'hand_l') : [];
    if (hv.length) {
      const qi = this.rmQ.hand_l.clone().invert(); let y0f = 9, y1f = -9, hx = 0, hz = 0;
      for (const v of hv) { const q = v.clone().sub(this.rmP.hand_l).applyQuaternion(qi); y0f = Math.min(y0f, q.y); y1f = Math.max(y1f, q.y); hx = Math.max(hx, Math.abs(q.x)); hz = Math.max(hz, Math.abs(q.z)); }
      const r = (hx + hz) / 2; BODY_FIT.fist = { a: y0f + r * 0.8, b: Math.max(y0f + r * 0.8, y1f - r * 0.8), r };
    }
    const u = BODY_FIT.ua, ra = BODY_FIT.ua.r, rf = BODY_FIT.fa.r;
    ARM_SAMPLES.length = 0;
    ARM_SAMPLES.push([0, 1, u.t0 + (1 - u.t0) * 0.15, ra], [0, 1, u.t0 + (1 - u.t0) * 0.6, ra], [1, 1, 0, ra],
      [1, 2, 0.3, rf], [1, 2, 0.6, rf], [1, 2, 0.88, rf]);
  }
  // signed distance (m, + outside) from a model-space point to a part measured
  // as rows, riding bone `b` rigidly; the outward normal into `n`
  rowsSD(H, b, p, n) {
    const q = this.toRest(b, p);
    const y0 = H[0].y, y1 = H[H.length - 1].y;
    const fy = clamp((q.y - y0) / (y1 - y0) * (H.length - 1), 0, H.length - 1), i = Math.min(H.length - 2, Math.floor(fy)), u = fy - i;
    const xw = lerp(H[i].xw, H[i + 1].xw, u), cz = lerp(H[i].cz, H[i + 1].cz, u), rz = lerp(H[i].rz, H[i + 1].rz, u);
    const dx = q.x / xw, dz = (q.z - cz) / rz, k = Math.hypot(dx, dz);
    let d = (k - 1) * Math.min(xw, rz * 1.15);
    const over = Math.max(y0 - q.y, q.y - y1);
    let vert = 0;
    if (over > 0) { if (d > 0) d = Math.hypot(d, over); else d = Math.max(d, over); vert = q.y > y1 ? 1 : -1; }
    if (n) {
      n.set(dx / xw, 0, dz / rz); if (n.lengthSq() < 1e-9) n.set(0, 0, 1); n.normalize();
      if (vert && over > 0) { const w = d > 0 ? over / Math.max(d, 1e-6) : 1; n.multiplyScalar(Math.sqrt(Math.max(0, 1 - w * w))); n.y = vert * w; n.normalize(); }
      // rest -> current: rotate by mQ * rmQ^-1 of the bone
      n.applyQuaternion(this._tq.copy(this.rmQ[b]).invert()).applyQuaternion(this.mQ[b]);
    }
    return d;
  }
  // signed distance (m, + outside) from a model-space point to the armoured
  // torso in its current pose, and the outward normal there (into `n`). The
  // breast- and backplate are rigid on their bone, so the hull is too.
  torsoSD(p, n) {
    const H = this.hull; if (!H.length) return 1;
    return this.rowsSD(H, this.body.torso.bone, p, n);
  }
  // the same for the whole body the arms must stay out of: torso, skirt, helm,
  // thighs. Returns the smallest distance; its part's normal goes into `n`.
  bodySD(p, n) {
    const B = this.body, nn = this._bn || (this._bn = v3());
    let d = this.hull.length ? this.rowsSD(this.hull, B.torso.bone, p, n) : 1;
    for (const k of ['skirt', 'helm']) {
      const part = B[k]; if (!part) continue;
      const e = this.rowsSD(part.rows, part.bone, p, n ? nn : null);
      if (e < d) { d = e; if (n) n.copy(nn); }
    }
    const c = this._bc || (this._bc = v3());
    for (const s of ['l', 'r']) {
      closestOnSeg(this.mP['thigh_' + s], this.mP['calf_' + s], p, c);
      const dist = p.distanceTo(c), e = dist - BODY_FIT.thigh;
      if (e < d) { d = e; if (n) { if (dist > 1e-6) n.subVectors(p, c).divideScalar(dist); else n.set(0, 0, 1); } }
    }
    return d;
  }
  toRest(b, p) { // a model-space point carried back to the bone's rest pose
    return this._tv.copy(p).sub(this.mP[b]).applyQuaternion(this._tq.copy(this.mQ[b]).invert()).applyQuaternion(this.rmQ[b]).add(this.rmP[b]);
  }
  // how deep a candidate arm (shoulder S, elbow E, wrist W) runs into the other
  // arm (as last solved) and into the blade: the swivel turns the elbow away
  armSelf(s, S, E, W) {
    let c = 0;
    const o = this.armSeg && this.armSeg[OTHER_SIDE[s]], fe = this._fa || (this._fa = v3()), fo = this._fb || (this._fb = v3());
    if (o && o.ok && BLADE_TUNE.armArm) {
      // the arms as their plates are (measured radii), less the cuff beside each
      // hand (two hands on one grip touch there by design); upper arms from their plate
      const tr = (A, B, out) => { const L = A.distanceTo(B); return out.copy(A).lerp(B, L > 1e-6 ? Math.max(0, 1 - ARM_CLEAR.armTrim / L) : 0); };
      tr(E, W, fe); tr(o.E, o.W, fo);
      const ua = this._ua || (this._ua = v3()), ub = this._ub || (this._ub = v3());
      ua.copy(S).lerp(E, BODY_FIT.ua.t0); ub.copy(o.S).lerp(o.E, BODY_FIT.ua.t0);
      const w = BLADE_TUNE.armArmW * ARM_CLEAR.armArm, ra = BODY_FIT.ua.r + ARM_CLEAR.margin / 2, rf = BODY_FIT.fa.r + ARM_CLEAR.margin / 2;
      c += w * Math.max(0, capsPen(E, fe, rf, o.E, fo, rf, 4));
      c += w * Math.max(0, capsPen(ua, E, ra, o.E, fo, rf, 4));
      c += w * Math.max(0, capsPen(E, fe, rf, ub, o.E, ra, 4));
    }
    this.trimmedForearm(s, E, W, fe);
    if (BLADE_TUNE.arms) {
      const a = this._ba || (this._ba = v3()), b = this._bb || (this._bb = v3());
      const D = this._bd2 || (this._bd2 = v3()); D.copy(AY).applyQuaternion(this.swordQ);
      a.copy(this.swordP).addScaledVector(D, SELF.y0); b.copy(this.swordP).addScaledVector(D, SW.tip - 0.01);
      c += Math.max(0, capsPen(S, E, SELF.ua, a, b, SELF.blade + BLADE_TUNE.margin, 4));
      c += Math.max(0, capsPen(E, fe, SELF.fa, a, b, SELF.blade + BLADE_TUNE.margin, 3));
    }
    return c;
  }
  // the forearm without the part beside its hand on the hilt
  trimmedForearm(s, E, W, out) {
    const L = E.distanceTo(W);
    return out.copy(E).lerp(W, L > 1e-6 ? Math.max(0, 1 - SELF.trim / L) : 0);
  }
  // the knight's own body as its blade sees it: capsules {a, b, r, k}
  selfCaps() {
    const C = this._caps || (this._caps = []), m = this.mP;
    const hc = this._hc || (this._hc = v3()); hc.set(0, 0.08, 0).applyQuaternion(this.mQ.head).add(m.head);
    this._fe = this._fe || { l: v3(), r: v3() };
    C.length = 0;
    C.push({ a: hc, b: hc, r: SELF.head, k: 'head' });
    for (const s of ['l', 'r']) {
      C.push({ a: m['thigh_' + s], b: m['calf_' + s], r: SELF.thigh, k: 'thigh' });
      C.push({ a: m['upperarm_' + s], b: m['lowerarm_' + s], r: SELF.ua, k: 'arm' });
      C.push({ a: m['lowerarm_' + s], b: this.trimmedForearm(s, m['lowerarm_' + s], m['hand_' + s], this._fe[s]), r: SELF.fa, k: 'arm' });
    }
    return C;
  }
  // deepest overlap of the blade (sword frame P, Q) with each part of the
  // knight's own body, the blade grown by `margin`: {torso, head, thigh, arm}
  // each {d, p, n} with d > 0 overlapping, p the blade point, n the way out
  bladeSelf(margin = 0, P = this.swordP, Q = this.swordQ, out) {
    out = out || this._bs || (this._bs = {});
    for (const k of ['torso', 'head', 'thigh', 'arm']) { const o = out[k] || (out[k] = { d: -1, p: v3(), n: v3() }); o.d = -1; }
    const D = this._bD || (this._bD = v3()); D.copy(AY).applyQuaternion(Q);
    const p = v3(), c = v3(), n = v3(), rb = SELF.blade + margin, caps = this.selfCaps();
    for (let y = SELF.y0; y <= SW.tip + 1e-6; y += SELF.step) {
      p.copy(P).addScaledVector(D, Math.min(y, SW.tip - 0.01));
      if (this.hull.length) {
        const d = rb - this.torsoSD(p, n);
        if (d > out.torso.d) { out.torso.d = d; out.torso.p.copy(p); out.torso.n.copy(n); }
      }
      for (const C of caps) {
        closestOnSeg(C.a, C.b, p, c);
        const dist = p.distanceTo(c), d = C.r + rb - dist, o = out[C.k];
        if (d > o.d) { o.d = d; o.p.copy(p); if (dist > 1e-6) o.n.subVectors(p, c).divideScalar(dist); else o.n.set(0, 0, 1); }
      }
    }
    return out;
  }
  // how deep the two arms overlap each other (forearms trimmed at the hilt)
  armArmPen() {
    const m = this.mP, fe = this._fe2 || (this._fe2 = { l: v3(), r: v3() });
    for (const s of ['l', 'r']) this.trimmedForearm(s, m['lowerarm_' + s], m['hand_' + s], fe[s]);
    const U = (s) => [m['upperarm_' + s], m['lowerarm_' + s]], F = (s) => [m['lowerarm_' + s], fe[s]];
    return Math.max(
      capsPen(...F('l'), SELF.fa, ...F('r'), SELF.fa),
      capsPen(...U('l'), SELF.ua, ...F('r'), SELF.fa),
      capsPen(...U('r'), SELF.ua, ...F('l'), SELF.fa),
      capsPen(...U('l'), SELF.ua, ...U('r'), SELF.ua));
  }
  shoulder(s) { return this.restP['upperarm_' + s].clone().applyQuaternion(this.mQ['clavicle_' + s]).add(this.mP['clavicle_' + s]); }
  // how deep an arm (shoulder S, elbow E, wrist W) sits inside the body (plus
  // `m`, a clearance margin); with `n`, the depth-weighted way out
  armPen(S, E, W, n, from = 0, m = 0) {
    let c = 0;
    const p = this._ap || (this._ap = v3()), nn = this._an || (this._an = v3());
    if (n) n.set(0, 0, 0);
    for (let i = from; i < ARM_SAMPLES.length; i++) {
      const [a, b, t, r] = ARM_SAMPLES[i];
      p.copy(a === 0 ? S : E).lerp(b === 1 ? E : W, t);
      const d = r + m - this.bodySD(p, n ? nn : null);
      if (d > 0) { c += d; if (n) n.addScaledVector(nn, d); }
    }
    return c;
  }
  // where the fist sits for a hand frame (p, q): two points along the hand's Y
  fistPts(p, q, out) {
    const Y = this._fy || (this._fy = v3()); Y.copy(AY).applyQuaternion(q);
    out[0].copy(p).addScaledVector(Y, BODY_FIT.fist.a); out[1].copy(p).addScaledVector(Y, BODY_FIT.fist.b);
    return out;
  }
  // the elbow's rest pole for an arm, in the chest's current frame
  armPole(s, out) {
    const ch = this.axes('spine_02');
    return out.copy(ch.Y).multiplyScalar(-1).addScaledVector(ch.X, s === 'l' ? 0.55 : -0.55).addScaledVector(ch.Z, -0.5);
  }
  // two-bone IK of one arm, the elbow swivelled by `ang` about the shoulder-wrist line
  ikArm(S, p, pole0, ang) {
    const ax = this._ax || (this._ax = v3()), pl = this._pl || (this._pl = v3());
    ax.subVectors(p, S); if (ax.lengthSq() < 1e-10) ax.set(0, -1, 0); ax.normalize();
    return ik2(S, p, this.L.ua, this.L.la, pl.copy(pole0).applyAxisAngle(ax, ang), -1);
  }
  // what an arm pose costs: depth in the body and in the other arm / the blade
  armCost(s, S, E, W) { return this.armPen(S, E, W, null, 0, ARM_CLEAR.margin) + this.armSelf(s, S, E, W); }
  // pick the elbow swivel that keeps the arm out of the body and the other arm;
  // prefer the authored swivel and the current one, and ease toward the best
  swivel(s, S, p, pole0, dt) {
    this.swv = this.swv || { l: 0, r: 0 };
    if (!this.hull.length) return 0;
    let best = 0, bestC = Infinity;
    for (const ang of SWIVELS) {
      const r0 = this.ikArm(S, p, pole0, ang);
      const c = this.armCost(s, S, r0.E, r0.T) + ARM_TUNE.swivel * Math.abs(ang) + 0.02 * Math.abs(ang - this.swv[s]);
      if (c < bestC - 1e-6) { bestC = c; best = ang; }
    }
    // a critically damped spring toward the best swivel: the elbow's speed never jumps
    const sv = this.swvV || (this.swvV = { l: 0, r: 0 }), w = ARM_CLEAR.swvW;
    sv[s] += clamp(w * w * (best - this.swv[s]) - 2 * w * sv[s], -ARM_CLEAR.swvAccMax, ARM_CLEAR.swvAccMax) * dt;
    this.swv[s] += sv[s] * dt;
    return this.swv[s];
  }
  // how far the hand must move so the elbow and forearm leave the body: the
  // deepest sample's way out, over its lever (a sample near the elbow moves
  // little with the hand). Adds into `out`; returns the depth.
  armResidual(S, r, out) {
    const p = this._rp || (this._rp = v3()), nn = this._rn || (this._rn = v3()), m = ARM_CLEAR.margin;
    let worst = 0, wv = this._rw || (this._rw = v3());
    for (let i = 2; i < ARM_SAMPLES.length; i++) {
      const [a, b, t, rad] = ARM_SAMPLES[i];
      p.copy(a === 0 ? S : r.E).lerp(b === 1 ? r.E : r.T, t);
      const d = rad + m - this.bodySD(p, nn);
      const tt = b === 2 ? Math.max(t, ARM_CLEAR.tMin) : ARM_CLEAR.tMin;
      if (d > 0 && d / tt > worst) { worst = d / tt; wv.copy(nn).multiplyScalar(d / tt); }
    }
    if (worst > 0) out.add(wv);
    return worst;
  }
  // how far a set of fists must move together to leave the body (iterated projection)
  // (radii `R` per point, else the fist's)
  fistClear(F, out, R) {
    const nn = this._fn || (this._fn = v3()), p = this._fp || (this._fp = v3()), r0 = BODY_FIT.fist.r + ARM_CLEAR.margin;
    for (let it = 0; it < 3; it++) {
      let worst = 0; const wn = this._fw || (this._fw = v3());
      for (let i = 0; i < F.length; i++) { p.copy(F[i]).add(out); const d = (R ? R[i] : r0) - this.bodySD(p, nn); if (d > worst) { worst = d; wn.copy(nn); } }
      if (worst <= 0) break;
      out.addScaledVector(wn, worst + 0.001);
    }
    return out;
  }
  // a hand correction never takes a hand out of reach: it gives up the part
  // that would stretch the arm (the master's, and the other hand's on the grip)
  keepReach(S, first, second, t1, D, target2, sw) {
    const Lr = (this.L.ua + this.L.la) * ARM_CLEAR.reach, p = this._kr || (this._kr = v3()), u = this._ku || (this._ku = v3());
    for (let it = 0; it < 2; it++) {
      p.copy(t1.p).add(D); u.subVectors(p, S[first]);
      const d0 = t1.p.distanceTo(S[first]);
      let d = u.length(), lim = Math.max(Lr, d0);
      if (d > lim) D.addScaledVector(u, (lim - d) / d);
      if (!target2) break;
      const d20 = target2(t1.p, t1.q, sw).p.distanceTo(S[second]);
      p.copy(t1.p).add(D);
      u.subVectors(target2(p, t1.q, sw).p, S[second]);
      d = u.length(); lim = Math.max(Lr, d20);
      if (d > lim) D.addScaledVector(u, (lim - d) / d); else break;
    }
    return D;
  }
  // write a solved arm into the bones
  commitArm(s, S, r, q) {
    this.elbowP = this.elbowP || { l: v3(), r: v3() }; this.elbowP[s].copy(r.E);
    const sg = this.armSeg || (this.armSeg = { l: { S: v3(), E: v3(), W: v3(), ok: false }, r: { S: v3(), E: v3(), W: v3(), ok: false } });
    sg[s].S.copy(S); sg[s].E.copy(r.E); sg[s].W.copy(r.T); sg[s].ok = true;
    const qU = qFromAxes(r.X, r.Y1, r.Z1);
    const qL = qFromAxes(r.X, r.Y2, r.Z2);
    const rel = qL.clone().invert().multiply(q);
    const tw = angWrap(2 * Math.atan2(rel.y, rel.w));
    qL.multiply(qAxis(AY, tw * 0.6));
    this.mQ['upperarm_' + s].copy(qU); this.mP['upperarm_' + s].copy(S);
    this.place('lowerarm_' + s, qL);
    this.place('hand_' + s, q);
  }
  // one arm on its own (no clearance of the hand target): kept for callers that pose a single arm
  solveArm(s, target, poleOverride, dt = 1 / 60) {
    const S = this.shoulder(s), pole0 = poleOverride || this.armPole(s, v3());
    const ang = poleOverride ? 0 : this.swivel(s, S, target.p, pole0, dt);
    const r = this.ikArm(S, target.p, pole0, ang);
    this.commitArm(s, S, r, target.q);
    return r.T.distanceTo(target.p);
  }
  solveLeg(s, f) {
    const hip = this.restP['thigh_' + s].clone().applyQuaternion(this.mQ.pelvis).add(this.mP.pelvis);
    const fwd = v3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const out = v3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)).multiplyScalar(s === 'l' ? 0.18 : -0.18);
    const pole = f.pole || fwd.add(out).add(v3(0, f.kneel ? -0.6 : 0, 0));
    const r = ik2(hip, f.p, this.L.th, this.L.sh, pole, +1);
    this.mQ['thigh_' + s].copy(qFromAxes(r.X, r.Y1, r.Z1)); this.mP['thigh_' + s].copy(hip);
    this.place('calf_' + s, qFromAxes(r.X, r.Y2, r.Z2));
    const qf = qAxis(AY, f.yaw).multiply(qAxis(AX, f.pitch || 0)).multiply(this.rmQ['foot_' + s]);
    this.place('foot_' + s, qf);
  }
  // full solve, sword-anchored: the master hand reaches for its slot, the sword
  // is re-derived from where that hand actually lands, then the other hand
  // follows (blended between a free target and its slot by handW).
  // Arm clearance: before the arms are written, the hand targets are moved, as
  // little as needed, so that no fist, elbow or forearm enters the body (the
  // elbow swivel does what it can first). With both hands on the sword the
  // two move together (the master hand carries the sword and the other hand
  // with it). The correction is worked out afresh every frame from the targets
  // given (so a caller that has already cleared its hands gets none), then
  // eased in fast and let go slowly; rig.armCorr = {l, r} reports it.
  solve(P) {
    const dt = clamp(P.dt || 1 / 60, 1e-4, 0.05);
    // the trunk turns a little to bring forward a shoulder whose upper arm the
    // swivel cannot keep off the breastplate (a hand reaching across the body)
    const tw = this._tw || (this._tw = { want: 0, y: 0, v: 0 });
    const cy0 = P.chestYaw;
    if (ARM_CLEAR.on && tw.y) P.chestYaw = (cy0 || 0) + tw.y;
    this.solveTrunk(P);
    P.chestYaw = cy0;
    const first = P.master === 'l' ? 'l' : 'r', second = first === 'r' ? 'l' : 'r';
    this.miss = this.miss || {};
    const ac = this.armCorr || (this.armCorr = { l: v3(), r: v3() });
    const Cf = this._clr || (this._clr = { l: v3(), r: v3(), prot: { l: 0, r: 0 } });
    const anchored = P.anchored !== false && P.slots && P.slots[first];
    const w = P.handW ? P.handW[second] : 1;
    const slot2 = P.slots && P.slots[second] && w > 0 ? P.slots[second] : null;
    const pair = !!(anchored && slot2 && w >= 0.5);
    const pole = P.pole || {};
    const t1 = P.hand[first], t2free = P.hand[second];
    const sw = this._sw || (this._sw = { p: this.swordP, q: this.swordQ });
    const tmpSw = this._tsw || (this._tsw = { p: v3(), q: new T.Quaternion() });
    const sf = this._sf || (this._sf = { p: v3(), q: new T.Quaternion() });
    const bl = this._bl || (this._bl = { p: v3(), q: new T.Quaternion() });
    // the second hand's target, given the master hand's frame (or the planned sword)
    const target2 = (hp, hq, swOut) => {
      if (anchored) swordFromSlot(hp, hq, P.slots[first], swOut); else { swOut.p.copy(P.swordP); swOut.q.copy(P.swordQ); }
      if (!slot2) return t2free;
      slotFrame(swOut.p, swOut.q, slot2, sf);
      if (w >= 0.999 || !t2free) return sf;
      bl.p.lerpVectors(t2free.p, sf.p, w); bl.q.copy(t2free.q).slerp(sf.q, w); return bl;
    };
    const on = ARM_CLEAR.on && this.hull.length && this.body;
    // the shoulders: when an upper arm still runs into the breastplate, the
    // clavicle draws that shoulder forward a little (eased)
    const S = this._S || (this._S = { l: v3(), r: v3() });
    for (const s of [first, second]) {
      if (on && Cf.prot[s] > 1e-5) {
        const ch = this.axes('spine_02'), sg = s === 'l' ? 1 : -1;
        const q = qAxis(ch.Y, -sg * Cf.prot[s]).multiply(this.mQ['clavicle_' + s]);
        this.place('clavicle_' + s, q);
      }
      S[s].copy(this.shoulder(s));
    }
    const pole0 = this._p0 || (this._p0 = { l: v3(), r: v3() });
    for (const s of ['l', 'r']) if (pole[s]) pole0[s].copy(pole[s]); else this.armPole(s, pole0[s]);
    const D1 = this._D1 || (this._D1 = v3()), D2 = this._D2 || (this._D2 = v3());
    D1.set(0, 0, 0); D2.set(0, 0, 0);
    const pa = this._pa || (this._pa = v3()), pb = this._pb || (this._pb = v3());
    const F = this._F || (this._F = [v3(), v3(), v3(), v3()]);
    let a1 = 0, a2 = 0;
    if (on) {
      // the swivels, chosen at this frame's targets with the current correction
      pa.copy(t1.p).add(Cf[first]);
      a1 = pole[first] ? 0 : this.swivel(first, S[first], pa, pole0[first], dt);
      const tg = target2(pa, t1.q, tmpSw);
      pb.copy(tg.p); if (!pair) pb.add(Cf[second]);
      a2 = pole[second] ? 0 : this.swivel(second, S[second], pb, pole0[second], dt);
      // the correction these targets need (worked out from zero: idempotent)
      const res = this._res || (this._res = v3());
      for (let it = 0; it < ARM_CLEAR.iters; it++) {
        // the fists (and, held, the blade) as asked for; fistClear adds the correction so far
        this.fistPts(t1.p, t1.q, F);
        let tgt = target2(t1.p, t1.q, tmpSw);
        const fr = BODY_FIT.fist.r + ARM_CLEAR.margin, br = SELF.blade + ARM_CLEAR.margin * 0.5;
        const pts = this._pts || (this._pts = []), rad = this._rad || (this._rad = []);
        pts.length = rad.length = 0;
        pts.push(F[0], F[1]); rad.push(fr, fr);
        if (anchored) {
          const BP = this._bpts || (this._bpts = []), bd = this._bdir || (this._bdir = v3());
          bd.copy(AY).applyQuaternion(tmpSw.q); let k = 0;
          for (let y = SELF.y0 + 0.04; y < SW.tip; y += 0.09, k++) { const q = BP[k] || (BP[k] = v3()); q.copy(tmpSw.p).addScaledVector(bd, y); pts.push(q); rad.push(br); }
        }
        if (pair) {
          this.fistPts(tgt.p, tgt.q, [F[2], F[3]]); pts.push(F[2], F[3]); rad.push(fr, fr);
          this.fistClear(pts, D1, rad);
        } else {
          this.fistClear(pts, D1, rad);
          if (tgt) { this.fistPts(tgt.p, tgt.q, [F[2], F[3]]); this.fistClear([F[2], F[3]], D2); }
        }
        pa.copy(t1.p).add(D1);
        const r1 = this.ikArm(S[first], pa, pole0[first], a1);
        res.set(0, 0, 0);
        let deep = this.armResidual(S[first], r1, res);
        tgt = target2(r1.T, t1.q, tmpSw);
        if (tgt) {
          pb.copy(tgt.p); if (!pair) pb.add(D2);
          const r2 = this.ikArm(S[second], pb, pole0[second], a2);
          if (pair) deep += this.armResidual(S[second], r2, res);
          else deep += this.armResidual(S[second], r2, D2);
        }
        D1.add(res);
        if (D1.length() > ARM_CLEAR.maxHand) D1.setLength(ARM_CLEAR.maxHand);
        this.keepReach(S, first, second, t1, D1, pair ? target2 : null, tmpSw);
        if (D2.length() > ARM_CLEAR.maxHand) D2.setLength(ARM_CLEAR.maxHand);
        if (deep <= 0 && it > 0) break;
      }
    }
    // follow the correction on a critically damped spring, quick to push and
    // slow to let go: the hands' speed never jumps
    const Vf = this._clrV || (this._clrV = { l: v3(), r: v3() }), acc = this._acc || (this._acc = v3());
    const ease = (s, D) => {
      const C = Cf[s], V = Vf[s], w = D.lengthSq() > C.lengthSq() ? ARM_CLEAR.rise : ARM_CLEAR.fall;
      acc.subVectors(D, C).multiplyScalar(w * w).addScaledVector(V, -2 * w);
      if (acc.length() > ARM_CLEAR.accMax) acc.setLength(ARM_CLEAR.accMax);
      V.addScaledVector(acc, dt); C.addScaledVector(V, dt);
    };
    ease(first, D1);
    ease(second, pair ? D2.set(0, 0, 0) : D2);
    // the eased correction keeps the hands within reach as well (applied to
    // what is used, not to the spring's state, so the hands' speed stays smooth)
    const U = this._U || (this._U = { l: v3(), r: v3() });
    U[first].copy(Cf[first]); U[second].copy(Cf[second]);
    if (on) {
      this.keepReach(S, first, second, t1, U[first], pair ? target2 : null, tmpSw);
      if (!pair) { pa.copy(t1.p).add(U[first]); const t2 = target2(pa, t1.q, tmpSw); if (t2) this.keepReach(S, second, first, t2, U[second], null, tmpSw); }
    }
    // solve and write: the master arm, the sword from its hand, the other arm
    pa.copy(t1.p).add(U[first]);
    const r1 = this.ikArm(S[first], pa, pole0[first], a1);
    this.commitArm(first, S[first], r1, t1.q);
    this.miss[first] = r1.T.distanceTo(pa);
    const hb = 'hand_' + first;
    const tg = target2(this.mP[hb], this.mQ[hb], sw);
    pb.copy(tg.p).add(U[second]);
    const r2 = this.ikArm(S[second], pb, pole0[second], a2);
    this.commitArm(second, S[second], r2, tg.q);
    this.miss[second] = r2.T.distanceTo(pb);
    // report: how far each hand was moved from where it was asked to be
    ac[first].copy(U[first]);
    ac[second].copy(U[second]); if (slot2 && anchored) ac[second].addScaledVector(U[first], w);
    // the clavicle's forward draw for an upper arm the swivel could not clear
    if (on) for (const s of ['l', 'r']) {
      const pen = this.armPen(S[s], this.mP['lowerarm_' + s], this.mP['hand_' + s], null, 0) - this.armPen(S[s], this.mP['lowerarm_' + s], this.mP['hand_' + s], null, 2);
      const want = ARM_CLEAR.prot * smooth(pen / 0.05);
      // on a critically damped spring with bounded acceleration: the shoulder never jolts
      const pv = Cf.protV || (Cf.protV = { l: 0, r: 0 }), w = ARM_CLEAR.protW;
      pv[s] += clamp(w * w * (want - Cf.prot[s]) - 2 * w * pv[s], -ARM_CLEAR.protAccMax, ARM_CLEAR.protAccMax) * dt;
      Cf.prot[s] = clamp(Cf.prot[s] + pv[s] * dt, 0, ARM_CLEAR.prot);
    }
    if (on) {
      const up = (s) => this.armPen(this.mP['upperarm_' + s], this.mP['lowerarm_' + s], this.mP['hand_' + s], null, 0, ARM_CLEAR.margin) - this.armPen(this.mP['upperarm_' + s], this.mP['lowerarm_' + s], this.mP['hand_' + s], null, 3, ARM_CLEAR.margin);
      const e = up('r') - up('l');
      tw.want = clamp(tw.want * Math.exp(-ARM_CLEAR.twistDecay * dt) + ARM_CLEAR.twistGain * e * dt, -ARM_CLEAR.twistMax, ARM_CLEAR.twistMax);
      const w = ARM_CLEAR.twistW;
      tw.v += (w * w * (tw.want - tw.y) - 2 * w * tw.v) * dt; tw.y += tw.v * dt;
    } else { tw.want = tw.y = tw.v = 0; }
    this.solveLeg('l', P.foot.l);
    this.solveLeg('r', P.foot.r);
    if (HARD.on && on) this.hardCollide(first, second, pair, anchored ? P.slots[first] : null, slot2, w, S, pole0, a2, P.dt || 0);
    this.applyConstraints();
  }
  // turn bones of an arm chain (upperarm..hand, from index k) about `pivot` by world rotation q;
  // the held sword turns with the master hand
  turnArm(s, k, q, pivot, sword) {
    const ch = ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s], t = this._ht || (this._ht = v3());
    for (let i = k; i < 3; i++) {
      const n = ch[i];
      this.mQ[n].premultiply(q);
      t.subVectors(this.mP[n], pivot).applyQuaternion(q); this.mP[n].copy(pivot).add(t);
    }
    if (sword) { this.swordQ.premultiply(q); t.subVectors(this.swordP, pivot).applyQuaternion(q); this.swordP.copy(pivot).add(t); }
  }
  // turn with a per-frame budget per joint (key: side + part)
  turnB(s, k, pivot, p, move, cap, sword) {
    const B = this._hbud || (this._hbud = {}), key = s + k, tot = k === 0 ? HARD.totUA : k === 1 ? HARD.totLA : HARD.totWrist;
    const left = tot - (B[key] || 0); if (left <= 1e-5) return 0;
    const q = this.turnFor(pivot, p, move, Math.min(cap, left));
    const a = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1));
    B[key] = (B[key] || 0) + a;
    this.turnArm(s, k, q, pivot, sword);
    return a;
  }
  // the rotation about `pivot` that carries point p by `move`, its angle capped
  turnFor(pivot, p, move, cap) {
    const a = this._ha || (this._ha = v3()), b = this._hb || (this._hb = v3()), q = this._hq || (this._hq = new T.Quaternion());
    a.subVectors(p, pivot); b.copy(a).add(move);
    if (a.lengthSq() < 1e-8 || b.lengthSq() < 1e-8) return q.identity();
    q.setFromUnitVectors(a.normalize(), b.normalize());
    const ang = 2 * Math.acos(clamp(q.w, -1, 1));
    if (ang > cap) q.slerpQuaternions(this._hI || (this._hI = new T.Quaternion()), q, cap / ang);
    return q;
  }
  // deepest overlap of one arm with the body (and, with `other`, the other arm):
  // part 0 the upper arm, 1 the forearm and fist. Returns {d, p, n}
  armWorst(s, part, other) {
    // accumulates sum w * p, sum w * push, sum w over every point within `soft` of contact,
    // w = the soft depth itself; o.d = the weighted mean push length, o.p / o.n the mean point / way out
    const o = this._hw || (this._hw = { d: 0, p: v3(), n: v3(), w: 0, mv: v3(), t: 0 }); o.d = 0; o.w = 0; o.t = 0; o.p.set(0, 0, 0); o.mv.set(0, 0, 0);
    const S = this.mP['upperarm_' + s], E = this.mP['lowerarm_' + s], W = this.mP['hand_' + s];
    const p = this._hp || (this._hp = v3()), nn = this._hn || (this._hn = v3()), m = HARD.margin;
    let tt = 0;
    const add = (pt, d, n) => { const e = softDepth(d); if (e <= 0) return; if (HARD.agg === 'max') { if (e > o.w) { o.w = e; o.t = tt * e; o.p.copy(pt).multiplyScalar(e); o.mv.copy(n).multiplyScalar(e * e); } return; } o.w += e; o.t += tt * e; o.p.addScaledVector(pt, e); o.mv.addScaledVector(n, e * e); };
    const fz = this._hfz || (this._hfz = v3()); fz.copy(this.axes('spine_02').Z);
    const test = (pt, r) => { const d = r + m - this.bodySD(pt, nn); if (d > 0 && HARD.fwd > 0) { nn.addScaledVector(fz, clamp(d / HARD.fwd, 0, 1) * 1.5).normalize(); } add(pt, d, nn); };
    for (const [a, b, t, r] of ARM_SAMPLES) {
      const pp = a === 0 ? 0 : (b === 1 ? 0 : 1);
      if ((part === 0) !== (pp === 0)) continue;
      if (part === 0 && a === 1 && b === 1) continue;   // the elbow belongs to the forearm's turn
      tt = part === 1 ? t : 0; p.copy(a === 0 ? S : E).lerp(b === 1 ? E : W, t); test(p, r);
    }
    if (part === 1) {
      tt = 0; test(E, BODY_FIT.ua.r * 0.9);
      const F = this._hf || (this._hf = [v3(), v3()]);
      tt = 1; this.fistPts(W, this.mQ['hand_' + s], F); test(F[0], BODY_FIT.fist.r); test(F[1], BODY_FIT.fist.r);
    }
    if (other && HARD.armArm) {
      // the other arm's plates, less the cuff by each hand (two hands on one grip touch there)
      const os = OTHER_SIDE[s], oS = this.mP['upperarm_' + os], oE = this.mP['lowerarm_' + os], oW = this.mP['hand_' + os];
      const c = this._hc2 || (this._hc2 = v3()), q2 = this._hq2 || (this._hq2 = v3());
      const tr = (A, B, out) => { const L = A.distanceTo(B); return out.copy(A).lerp(B, L > 1e-6 ? Math.max(0, 1 - HARD.trim / L) : 0); };
      const oF = tr(oE, oW, this._hof || (this._hof = v3()));
      const oP = (this._hop || (this._hop = v3())).copy(oS).lerp(oE, 0.2);
      const segs = [[oS, oE, BODY_FIT.ua.r], [oE, oF, BODY_FIT.fa.r]]; if (HARD.paul > 0) segs.push([oS, oP, HARD.paul]);   // the other pauldron
      const myA = part === 0 ? S : E, myB = part === 0 ? E : tr(E, W, this._hmf || (this._hmf = v3())), myR = part === 0 ? BODY_FIT.ua.r : BODY_FIT.fa.r;
      for (let i = 0; i <= 4; i++) {
        if (part === 0 && i === 0) continue;
        tt = part === 1 ? i / 4 : 0; p.copy(myA).lerp(myB, i / 4);
        for (const [A, B, r] of segs) {
          closestOnSeg(A, B, p, c); const dist = p.distanceTo(c), d = (r + myR) * 0.9 + m - dist;
          if (dist > 1e-6) q2.subVectors(p, c).divideScalar(dist); else q2.set(0, 0, 1);
          add(p, d, q2);
        }
      }
    }
    if (o.w > 0) { o.t /= o.w; o.p.multiplyScalar(1 / o.w); o.n.copy(o.mv).multiplyScalar(1 / o.w); o.d = o.n.length(); if (o.d > 1e-9) o.n.multiplyScalar(1 / o.d); }
    return o;
  }
  // push one arm out of the body and (if asked) the other arm: upper arm about
  // the shoulder, then forearm and fist about the elbow. Returns the depth left.
  hardArm(s, other, sword, parts = [0, 1]) {
    const mv = this._hm || (this._hm = v3());
    let left = 0;
    for (let it = 0; it < HARD.iters; it++) {
      let moved = false;
      for (const part of parts) {
        const o = this.armWorst(s, part, other);
        if (o.d <= 1e-5) continue;
        const piv = this._hpv || (this._hpv = v3());
        mv.copy(o.n).multiplyScalar(o.d);
        if (part === 1 && o.t < 1) {
          // near the elbow the forearm's lever is short: that share of the push
          // moves the elbow (the upper arm about the shoulder) instead
          const k = 1 - o.t, pp = this._hpp || (this._hpp = v3()); pp.copy(o.p);
          piv.copy(this.mP['upperarm_' + s]);
          this.turnB(s, 0, piv, pp, mv.clone().multiplyScalar(k), HARD.maxUA, sword);
          mv.multiplyScalar(1 - k);
          if (mv.lengthSq() < 1e-10) { moved = true; continue; }
          // the point moved with the arm: carry it along by the same turn
          o.p.addScaledVector(o.n, o.d * k);
        }
        piv.copy(part === 0 ? this.mP['upperarm_' + s] : this.mP['lowerarm_' + s]);
        this.turnB(s, part, piv, o.p, mv, part === 0 ? HARD.maxUA : HARD.maxLA, sword);
        moved = true;
      }
      if (!moved) break;
    }
    for (const part of [0, 1]) left = Math.max(left, this.armWorst(s, part, other).d);
    return left;
  }
  // the blade out of its own body: turn the master hand (and the sword) about the
  // wrist; what the wrist cannot do, the whole arm about the shoulder
  // the blade out of its own body: every blade point within reach of contact
  // pushes (depth-weighted); the wrist turns the sword, and a share of the turn
  // the wrist cannot give (beyond maxWrist) goes to the whole arm at the shoulder
  bladePush(o) {
    o.w = 0; o.p.set(0, 0, 0); o.mv.set(0, 0, 0); o.d = 0;
    const Dd = this._hbD || (this._hbD = v3()); Dd.copy(AY).applyQuaternion(this.swordQ);
    const p = this._hbp || (this._hbp = v3()), n = this._hbn || (this._hbn = v3()), c = this._hbc || (this._hbc = v3());
    const rb = SELF.blade + HARD.margin, caps = this.selfCaps();
    const add = (pt, d, nn) => { const e = softDepth(d); if (e <= 0) return; if (HARD.agg === 'max') { if (e > o.w) { o.w = e; o.p.copy(pt).multiplyScalar(e); o.mv.copy(nn).multiplyScalar(e * e); } return; } o.w += e; o.p.addScaledVector(pt, e); o.mv.addScaledVector(nn, e * e); };
    for (let y = SELF.y0 + 0.02; y <= SW.tip + 1e-6; y += SELF.step) {
      p.copy(this.swordP).addScaledVector(Dd, Math.min(y, SW.tip - 0.01));
      if (this.hull.length) add(p, rb - this.torsoSD(p, n), n);
      for (const C of caps) {
        if (C.k === 'arm') continue;
        closestOnSeg(C.a, C.b, p, c); const dist = p.distanceTo(c);
        if (dist > 1e-6) n.subVectors(p, c).divideScalar(dist); else n.set(0, 0, 1);
        add(p, C.r + rb - dist, n);
      }
    }
    if (o.w > 0) { o.p.multiplyScalar(1 / o.w); o.n.copy(o.mv).multiplyScalar(1 / o.w); o.d = o.n.length(); if (o.d > 1e-9) o.n.multiplyScalar(1 / o.d); }
    return o;
  }
  hardBlade(first) {
    const mv = this._hm2 || (this._hm2 = v3()), piv = this._hpb || (this._hpb = v3());
    const o = this._hbo || (this._hbo = { d: 0, p: v3(), n: v3(), w: 0, mv: v3() });
    const qa = this._hqa || (this._hqa = new T.Quaternion()), I = this._hI3 || (this._hI3 = new T.Quaternion());
    for (let it = 0; it < HARD.iters; it++) {
      this.bladePush(o);
      if (o.d <= 1e-5) return 0;
      mv.copy(o.n).multiplyScalar(o.d);
      piv.copy(this.mP['hand_' + first]);
      // the full turn the wrist would need, and how much of it it can give
      const v = this._hbv || (this._hbv = v3()); v.subVectors(o.p, piv);
      const need = Math.atan2(o.d, Math.max(v.length(), 0.05));
      const wristPart = Math.min(need, HARD.maxWrist), rest = need - wristPart;
      this.turnB(first, 2, piv, o.p, mv.multiplyScalar(wristPart / Math.max(need, 1e-9)), 9, true);
      if (rest > 1e-5) {
        this.bladePush(o); if (o.d <= 1e-5) return 0;
        piv.copy(this.mP['upperarm_' + first]);
        mv.copy(o.n).multiplyScalar(o.d);
        this.turnB(first, 0, piv, o.p, mv, HARD.maxUA, true);
      }
    }
    return 0;
  }
  // the second hand back onto its slot on the (moved) sword, then its own contact pass
  // the second hand, carried with the sword as the master arm moved it (its grip,
  // or its blend toward the grip, kept as it was), then its own contact pass
  hardSecond(second, carry, S, pole0, a2) {
    if (carry) {
      const h = 'hand_' + second, t = this._hst || (this._hst = { p: v3(), q: new T.Quaternion() });
      t.q.copy(this.swordQ).multiply(carry.q); t.p.copy(carry.p).applyQuaternion(this.swordQ).add(this.swordP);
      {   // always (not only when the sword moved): the same solve every frame, no switching between two
        const sg = this.armSeg && this.armSeg[second], keep = sg && { E: sg.E.clone(), W: sg.W.clone() }, eb = this.elbowP && this.elbowP[second].clone();
        const r2 = this.ikArm(S[second], t.p, pole0[second], a2);
        this.commitArm(second, S[second], r2, t.q);
        if (keep) { sg.E.copy(keep.E); sg.W.copy(keep.W); } if (eb) this.elbowP[second].copy(eb);
      }
    }
    return HARD.arms ? this.hardArm(second, true, false) : 0;
  }
  hardCollide(first, second, pair, slot1, slot2, w, S, pole0, a2, dt) {
    const st = this.hardStat || (this.hardStat = { arm: 0, blade: 0, left: 0 });
    this._hbud = {};
    const ARM = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'];
    const pre = this._hpre || (this._hpre = Object.fromEntries(ARM.map((n) => [n, new T.Quaternion()])));
    // the sword rides the master hand: keep it in that hand's frame
    const hb = 'hand_' + first, swL = this._hsl || (this._hsl = { p: v3(), q: new T.Quaternion() }), iq = this._hiq || (this._hiq = new T.Quaternion());
    iq.copy(this.mQ[hb]).invert(); swL.p.copy(this.swordP).sub(this.mP[hb]).applyQuaternion(iq); swL.q.copy(iq).multiply(this.swordQ);
    // smooth the solved arms first (the sword with the master hand); contact then has the last word
    if (OUT_SMOOTH.pre) { this.smoothArms(ARM, dt, 'pre'); if (slot1) { this.swordQ.copy(this.mQ[hb]).multiply(swL.q); this.swordP.copy(swL.p).applyQuaternion(this.mQ[hb]).add(this.mP[hb]); } }
    for (const n of ARM) pre[n].copy(this.mQ[n]);
    // where the second hand sits on the sword now (it moves with the sword)
    let carry = null;
    if (slot1 && slot2 && w > 0) {
      const h = 'hand_' + second, iq2 = this._hiq2 || (this._hiq2 = new T.Quaternion()).copy(this.swordQ).invert();
      iq2.copy(this.swordQ).invert();
      carry = this._hcar || (this._hcar = { p: v3(), q: new T.Quaternion() });
      carry.p.copy(this.mP[h]).sub(this.swordP).applyQuaternion(iq2); carry.q.copy(iq2).multiply(this.mQ[h]);
    }
    // the master arm first (it carries the sword), then the blade, then the other arm on its grip
    st.arm = HARD.arms ? this.hardArm(first, false, !!slot1) : 0;
    if (slot1 && HARD.blade) st.blade = this.hardBlade(first);
    st.left = Math.max(st.arm, this.hardSecond(second, carry, S, pole0, a2));
    // the master arm against the other arm as it now is
    if (HARD.arms) this.hardArm(first, true, !!slot1);
    if (slot1 && HARD.blade) this.hardBlade(first);
    // what each bone was turned by, followed in time (dt = 0: a re-solve in the same frame keeps the state)
    const F = this._hF || (this._hF = Object.fromEntries(ARM.map((n) => [n, new T.Quaternion()])));
    const d = this._hd || (this._hd = new T.Quaternion()), I = this._hI2 || (this._hI2 = new T.Quaternion());
    const ang = (q) => 2 * Math.acos(clamp(Math.abs(q.w), 0, 1));
    for (const n of ARM) {
      const ip = this._htq || (this._htq = new T.Quaternion()); d.copy(this.mQ[n]).multiply(ip.copy(pre[n]).invert());
      if (!HARD.filter) { F[n].copy(d); continue; }
      if (HARD.filter === 2) {
        const X = this._hX || (this._hX = Object.fromEntries(ARM.map((k) => [k, { x: v3(), v: v3() }])));
        const st2 = X[n], tv = this._htv || (this._htv = v3()), ac = this._hac || (this._hac = v3());
        // the target turn as a rotation vector (axis x angle)
        const qq = d.w < 0 ? this._hqn || (this._hqn = new T.Quaternion()) : d; if (d.w < 0) qq.set(-d.x, -d.y, -d.z, -d.w);
        const sa = Math.sqrt(Math.max(0, 1 - qq.w * qq.w)), an = 2 * Math.atan2(sa, qq.w);
        if (sa > 1e-8) tv.set(qq.x, qq.y, qq.z).multiplyScalar(an / sa); else tv.set(0, 0, 0);
        if (dt > 0) {
          const W2 = HARD.w;
          ac.subVectors(tv, st2.x).multiplyScalar(W2 * W2).addScaledVector(st2.v, -2 * W2);
          if (ac.length() > HARD.accMax) ac.setLength(HARD.accMax);
          st2.v.addScaledVector(ac, dt); st2.x.addScaledVector(st2.v, dt);
        }
        const L = st2.x.length();
        if (L > 1e-9) F[n].setFromAxisAngle(tv.copy(st2.x).multiplyScalar(1 / L), L); else F[n].identity();
        continue;
      }
      if (dt > 0) {
        const k = 1 - Math.exp(-(ang(d) > ang(F[n]) ? HARD.rise : HARD.fall) * dt);
        F[n].slerp(d, k);
      }
    }
    if (window.__hardTrace && dt > 0) window.__hardTrace.push([this.mP.pelvis.x.toFixed(3), ...ARM.map((n) => +(ang(F[n]) * 57.3).toFixed(1)), ...ARM.slice(0, 3).map((n) => { const q = this._htq.copy(pre[n]).invert().multiply(this.mQ[n]); return +(ang(q) * 57.3).toFixed(1); })]);
    // rebuild the arms from the filtered turns, down each chain from the shoulder
    for (const s of ['l', 'r']) {
      const u = 'upperarm_' + s, l = 'lowerarm_' + s, h = 'hand_' + s;
      this.mQ[u].copy(F[u]).multiply(pre[u]);
      this.place(l, this._hq3 = (this._hq3 || new T.Quaternion()).copy(F[l]).multiply(pre[l]));
      this.place(h, this._hq4 = (this._hq4 || new T.Quaternion()).copy(F[h]).multiply(pre[h]));
    }
    if (OUT_SMOOTH.post) this.smoothArms(ARM, dt, 'post');
    if (slot1) { this.swordQ.copy(this.mQ[hb]).multiply(swL.q); this.swordP.copy(swL.p).applyQuaternion(this.mQ[hb]).add(this.mP[hb]); }
    // (armSeg, which next frame's swivel search reads, keeps the soft solve's arms: no loop through this pass)
  }
  // The last word on smoothness: each arm bone's rotation, relative to its parent,
  // follows the solved one through a critically damped spring (OUT_SMOOTH.w), so
  // a one-frame jump anywhere upstream (an act switching targets, a contact
  // push) becomes a short, continuous move. The sword rides the master hand, so
  // it is smoothed with it. dt = 0 (a re-solve in the same frame) keeps the state.
  smoothArms(ARM, dt, tag) {
    const W = OUT_SMOOTH[tag];
    const SS = this._sm || (this._sm = {}), S = SS[tag] || (SS[tag] = {}), pi = this._smI || (this._smI = new T.Quaternion()), tq = this._smT || (this._smT = new T.Quaternion());
    const e = this._smE || (this._smE = v3()), dq = this._smD || (this._smD = new T.Quaternion());
    for (const n of ARM) {
      const par = this.mQ[this.parent[n]];
      tq.copy(pi.copy(par).invert()).multiply(this.mQ[n]);            // the solved local rotation
      let st = S[n];
      if (!st) st = S[n] = { q: tq.clone(), w: v3() };
      if (dt > 0) {
        dq.copy(tq).multiply(pi.copy(st.q).invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
        const sa = Math.sqrt(Math.max(0, 1 - dq.w * dq.w)), an = 2 * Math.atan2(sa, dq.w);
        if (an > OUT_SMOOTH.snap) { st.q.copy(tq); st.w.set(0, 0, 0); }   // a teleport (reset, knockdown) stays one
        else {
          if (sa > 1e-8) e.set(dq.x, dq.y, dq.z).multiplyScalar(an / sa); else e.set(0, 0, 0);
          const h = dt / 2;
          for (let i = 0; i < 2; i++) {
            st.w.addScaledVector(e, h * W * W).addScaledVector(st.w, -2 * W * h);
            const L = st.w.length() * h; if (L > 1e-9) { dq.setFromAxisAngle(this._smA = (this._smA || v3()).copy(st.w).normalize(), L); st.q.premultiply(dq).normalize(); }
            e.addScaledVector(st.w, -h);
          }
        }
      }
      tq.copy(par).multiply(st.q);
      if (n.startsWith('upperarm')) this.mQ[n].copy(tq); else this.place(n, tq);
    }
  }
  applyConstraints() {
    const qi = new T.Quaternion();
    for (const c of this.constraints) {
      const srcLocal = this.mQ[this.parent[c.src]].clone().invert().multiply(this.mQ[c.src]);
      const delta = this.restQ[c.src].clone().invert().multiply(srcLocal);
      // swing only: drop the roll about the source bone's own axis (a pauldron
      // follows the arm lifting, not the arm turning in its socket)
      if (c.swing && Math.hypot(delta.y, delta.w) > 1e-6) { const tw = qi.set(0, delta.y, 0, delta.w).normalize(); delta.multiply(tw.invert()); qi.identity(); }
      const local = this.restQ[c.bone].clone().multiply(qi.identity().slerp(delta, c.f));
      this.mQ[c.bone].copy(this.mQ[this.parent[c.bone]]).multiply(local);
    }
  }
  write(offsets) {
    const inv = new T.Quaternion();
    for (const n of BODY) {
      const b = this.bones[n], p = this.parent[n];
      b.quaternion.copy(inv.copy(this.mQ[p]).invert().multiply(this.mQ[n]));
    }
    this.bones.pelvis.position.copy(this.mP.pelvis); this.bones.pelvis.position.y -= this.y0;
    for (const c of this.constraints) {
      this.bones[c.bone].quaternion.copy(inv.copy(this.mQ[this.parent[c.bone]]).invert().multiply(this.mQ[c.bone]));
    }
    for (const n of this.armorBones) {
      const b = this.bones[n];
      b.position.copy(this.restP[n]);
      if (offsets && offsets[n]) b.position.add(offsets[n]);
    }
    const ps = this.bones.prop_sword;
    if (ps) {
      const hq = inv.copy(this.mQ.hand_r).invert();
      ps.quaternion.copy(hq).multiply(this.swordQ);
      ps.position.copy(this.swordP).sub(this.mP.hand_r).applyQuaternion(hq);
    }
  }
  restPose() {
    for (const n of this.order) { this.bones[n].quaternion.copy(this.restQ[n]); this.bones[n].position.copy(this.restP[n]); this.mQ[n].copy(this.rmQ[n]); this.mP[n].copy(this.rmP[n]); }
    if (this.bones.prop_sword) { this.swordQ.copy(this.rmQ.prop_sword); this.swordP.copy(this.rmP.prop_sword); }
  }
  // local transforms of every bone, for baking clips
  snapshot() {
    const out = {};
    for (const n of this.order) out[n] = { q: this.bones[n].quaternion.toArray(), p: this.bones[n].position.toArray() };
    return out;
  }
}
