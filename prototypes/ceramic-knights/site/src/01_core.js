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
const _pcr = v3();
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
  return { E, T: T2, X, Y1, Z1, Y2, Z2, pp };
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
// output smoother (Rig.smoothArms): spring rate (1/s) before and after the contact pass, rate/handRate = the fastest (rad/s) an arm bone or a hand may turn on its parent, redo = the most (rad) a same-frame re-solve may
const OUT_SMOOTH = { pre: 0, post: 32, maxLag: 0.5, rate: 26, handRate: 36, redo: 0.3 };   // maxLag (rad): the most the smoothed bone may trail the solved one   // pre/post: spring rate before/after the contact pass (0 = off)
// minDrop: the 0.3 m floor build() keeps under the hips.
// kneeBend (deg, 0 = straight): the knee bend the hips are set for while standing in guard;
//   kneeMin: no planted knee straighter than this, ever; kneeMax: the deepest a standing guard
//   bends them (strikes and recoveries may crouch further); kneeW (1/s): how fast the
//   standing trim fades when an action starts.
//   kneeGain (m per deg per s, scaled by leg length): how fast that feedback trims the
//   hip height; kneeAdjMax (m): the most it may trim.
// hipAcc (m/s^2, scaled by leg length): the most the hips' place spring accelerates;
//   hipRoom (m): how far inside the planted legs' reach the hips' target is kept, so
//   the spring's lag does not carry them past it.
const FOOT_GRIP = { on: 1, reach: 0.995, minDrop: 0.3, stepAt: 0.93, dur: 0.22, kneeBend: 20, kneeMin: 15, kneeMax: 25, kneeW: 6, kneeGain: 0.004, kneeAdjMax: 0.08, hipAcc: 40, hipRoom: 0.01 };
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
// elbow pole steadying (Rig.ikArm): below q (pole's share across the arm line) the last elbow side is added, weight w
// step (rad): the most the elbow may turn about the shoulder-wrist line in one solve
// (an elbow flipping sides snapped the upper arm 100+ deg in one frame)
const POLE_KEEP = { q: 0.6, w: 2.5, step: 0.42 };
// forearm twist hysteresis (Rig.commitArm): the continuous twist may run this far (rad) before wrapping
const TWIST_KEEP = 1.3 * Math.PI, TWIST_RATE = 30;   // rad, rad/s
// flare: cost (per unit of sin) of an elbow raised above the shoulder-wrist line (keeps elbows down and in)
const ARM_TUNE = { swivel: 0.03, fist: 0.075, hilt: 0.035, push: 0.9, flare: 0.035 };
// Shoulder range of motion, part of the arm solve (not a clamp on the finished pose). How far the
// humerus may turn back behind the chest's frontal plane (spine_02 frame), in degrees:
//  back:    turning back about the shoulder's horizontal (left-right) axis, the arm hanging;
//  backOut: turning back about the shoulder's vertical axis, the arm out to the side;
//  blended elliptically by the arm's angle in the frontal plane (back to `back` raised overhead).
// Rig.ikArm takes the nearest elbow swivel that keeps the humerus in range; when no swivel can (the
// hand is too far back), Rig.solve turns the whole arm forward about the shoulder, the hand target
// with it (on a two-handed grip the sword and both hands move together, so no hand leaves the
// hilt); the contact pass (turnB) never turns an upper arm further out of range.
// step (deg): the swivel search's resolution; iters: hand-target passes in Rig.solve; keep: cost (per
// unit of cosine) of an edge swivel away from the elbow side last committed (vs. arm depth, m).
// Hip range of motion, part of the leg solve (Rig.solveLeg / Rig.hipRange): the thigh stays within
// `cone` deg of its standing (rest) direction in the pelvis frame, in every direction. The knee
// swivels (at most `swivel` deg either way about the hip-ankle line, in `step` deg) to keep it so;
// only past that does the leg turn about the hip, moving the ankle (Rig.legShift reports how far).
// The fighter keeps that rare: the hips' reach over a planted foot honours the cone, less
// `reachMargin` deg for the knee's bend (03 legReach), so a stretched leg steps instead, and plans
// the hips no lower than the legs can stand within it (03 build, minY); Rig.solve lifts the pelvis
// by what that plan misses, up to `lift` m (Rig.hipLift), before the legs are solved. pelTilt (rad):
// the pelvis's pitch and roll limit in the physical body (03b out), in place of PHYS.pelTilt.
const HIP_ROM = window.HIP_ROM = { on: 1, cone: 40, swivel: 40, w: 25, rate: 9, liftRate: 0.5, step: 5, reachMargin: 7, lift: 0.08, pelTilt: 0.1,
  stance: { lead: 0.17, rear: 0.19, wl: 0.10, wr: 0.11, turn: 0.95 } };   // the guard stance that fits the cone (03 stanceW)
const SHOULDER_ROM = window.SHOULDER_ROM = { on: 1, back: 30, backOut: 45, step: 6, iters: 3, swivel: 1, shift: 1, contact: 1, keep: 0.01, clear: 1, contactRate: 1 };
const _rF = v3(), _rU = v3(), _rL = v3(), _rA = v3(), _rB = v3(), _rP = v3(), _rY = v3(), _rQ = new T.Quaternion();
// out = unit d turned toward unit t by ang (rad)
const _rC = v3(), _rT = v3();
function turnToward(d, t, ang, out) {
  const ax = _rT.crossVectors(d, t); if (ax.lengthSq() < 1e-12) { ax.crossVectors(d, Math.abs(d.y) < 0.9 ? AY : AX); }
  return out.copy(d).applyAxisAngle(ax.normalize(), ang);
}
// rad past the shoulder's backward range for humerus direction d (unit, model space) given the
// chest's rotation qc; with `fix`, the direction in range on the same meridian (frontal-plane angle kept)
function shoulderEx(side, qc, d, fix) {
  const F = _rF.copy(AZ).applyQuaternion(qc), back = -d.dot(F);
  if (back <= 0) return 0;
  const U = _rU.copy(AY).applyQuaternion(qc), L = _rL.copy(AX).applyQuaternion(qc); if (side === 'r') L.negate();
  const th = Math.atan2(d.dot(L), -d.dot(U)), c = Math.cos(th), sn = Math.sin(th);
  const b0 = SHOULDER_ROM.back * Math.PI / 180, b1 = SHOULDER_ROM.backOut * Math.PI / 180;
  const bm = 1 / Math.sqrt(c * c / (b0 * b0) + sn * sn / (b1 * b1)), ex = Math.asin(Math.min(1, back)) - bm;
  if (ex <= 0) return 0;
  if (fix) fix.copy(F).multiplyScalar(-Math.sin(bm)).addScaledVector(U, -Math.cos(bm) * c).addScaledVector(L, Math.cos(bm) * sn).normalize();
  return ex;
}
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
const PAUL_MID = [0.896, 0.108, 0.431];
// The second hand on a two-handed grip, after the contact pass (Rig.aimGrip,
// Rig.holdGrip): the sword first gives toward where the contact pass pushed that
// hand (aim: share of the way, aimMax rad, aimRate rad/s, about the master wrist); then the hand
// closes on its slot as far as its arm stays no deeper than `hold` m in the body
// (iters: bisection steps). Short of the slot it has let go; it regrips as soon as
// the slot is clear again. releaseT / regripT: s to let go fully / to regrip fully;
// on_: the share of the way that counts as holding (for the let-go count);
// arms: also count the other arm as body.
// action phases in which the sword is at work: no aim there (Fighter.build sets rig.gripAim)
const GRIP_AIM_BUSY = ['wind', 'strike', 'chamber', 'extend', 'raise', 'block', 'bind'];
const GRIP_HOLD = window.GRIP_HOLD = { on: 1, arms: 0, bladeArm: 1, aim: 1, aimMax: 1.0, aimRate: 25, hold: 0.015, iters: 6, releaseT: 0.08, regripT: 0.22, on_: 0.98 };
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
const KIN = { on: 1, hip: 0.48, leadHip: 0.09, leadChest: 0.05, leadMax: 0.22, vK: 22, vMax: 8, carry: 1, slow: 4, aim: 0.6, aimThrust: 1,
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
        if (m.material && m.material.name === 'bisque') return;   // the mannequin lies inside the plates and skirt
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
    // the main underlayer node (skirt, boots, fists): not the mannequin's other nodes
    let under = null; scene.traverse((o) => { if (o.userData && o.userData.underlayer && (o.name === 'underlayer' || !under)) under = o; });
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
  // `s` (optional): the arm, so a pole nearly along the shoulder-wrist line (where
  // its projection, and so the elbow's side and the bone's roll, would flip in one
  // frame) is steadied by the elbow side last committed for that arm (POLE_KEEP)
  // `side` ('l'|'r', defaults to s): the arm whose shoulder range (SHOULDER_ROM) the elbow is kept in.
  // r.romEx: rad the humerus is still past it (no swivel could bring it in: the hand is too far back)
  ikArm(S, p, pole0, ang, s, side = s) {
    const r = this.ikArmRaw(S, p, pole0, ang, s);
    r.romEx = 0;
    if (!SHOULDER_ROM.on || !SHOULDER_ROM.swivel || !side) return r;
    const ex = this.armLimEx(side, r.Y1);
    return ex > 0 ? this.romSwivel(side, S, p, r, ex, s) : r;
  }
  // the elbow turned about the shoulder-wrist line to the nearest swivel that keeps the humerus in
  // range, on whichever side lies nearer the elbow side last committed (no flipping between the
  // two boundaries); none in range: the swivel with the least excess
  romSwivel(side, S, p, r, ex0, s) {
    const ax = _rA.subVectors(p, S); if (ax.lengthSq() < 1e-10) return Object.assign(r, { romEx: ex0 }); ax.normalize();
    const e = _rB.subVectors(r.E, S), a = e.dot(ax), pp0 = _rP.copy(e).addScaledVector(ax, -a), h = pp0.length();
    if (h < 1e-6) return Object.assign(r, { romEx: ex0 });
    pp0.divideScalar(h);
    const pq = (this._rpq || (this._rpq = v3())).crossVectors(ax, pp0);
    const Y = _rY, L1 = this.L.ua;
    const exAt = (phi) => { Y.copy(ax).multiplyScalar(a).addScaledVector(pp0, h * Math.cos(phi)).addScaledVector(pq, h * Math.sin(phi)).divideScalar(L1).normalize(); return this.armLimEx(side, Y); };
    const st = SHOULDER_ROM.step * Math.PI / 180, K = Math.ceil(Math.PI / st);
    let best = 0, bestEx = ex0;
    const found = [];
    for (const sg of [1, -1]) {
      let lo = 0;
      for (let k = 1; k <= K; k++) {
        const phi = sg * Math.min(k * st, Math.PI), e2 = exAt(phi);
        if (e2 < bestEx) { bestEx = e2; best = phi; }
        if (e2 <= 0) {   // the boundary, between the last swivel out of range and this one
          let hi = phi;
          for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (exAt(m) <= 0) hi = m; else lo = m; }
          found.push(hi); break;
        }
        lo = phi;
      }
    }
    let phi = best;
    const pole = this._rpole || (this._rpole = v3()), at = (f) => pole.copy(pp0).multiplyScalar(Math.cos(f)).addScaledVector(pq, Math.sin(f));
    if (found.length > 1) {
      // two edges: the one that keeps the arm out of the body (one of them often tucks the elbow
      // into the flank), then the elbow side last committed, then the shorter turn
      const prev = s && this.ppPrev && this.ppPrev[s], pl = prev ? prev.length() : 0;
      const score = (f) => { const r0 = ik2(S, p, this.L.ua, this.L.la, at(f), -1); let c = this.hull.length ? this.armCost(side, S, r0.E, r0.T) : 0; if (pl > 1e-4) c -= SHOULDER_ROM.keep * pole.dot(prev) / pl; return c + 0.01 * Math.abs(f); };
      phi = score(found[1]) < score(found[0]) ? found[1] : found[0];
    } else if (found.length) phi = found[0];
    const r2 = ik2(S, p, this.L.ua, this.L.la, at(phi), -1);
    r2.romEx = found.length ? 0 : Math.max(0, this.armLimEx(side, r2.Y1));
    return r2;
  }
  // the hand move that brings an arm out of the shoulder range back into it: the whole arm (its
  // shape kept) turned about the shoulder by the least turn that brings the humerus in. Adds to out.
  romShift(side, S, r, out) {
    if (!(r.romEx > 0)) return 0;
    const fix = this._rfx || (this._rfx = v3());
    if (this.armLimEx(side, r.Y1, fix) <= 0) return 0;
    _rQ.setFromUnitVectors(r.Y1, fix);
    const w = this._rw2 || (this._rw2 = v3()); w.subVectors(r.T, S).applyQuaternion(_rQ).add(S).sub(r.T);
    out.add(w);
    return r.romEx;
  }
  // every limit on an upper arm's direction d (unit, model), as one excess (rad, the largest) and,
  // with `fix`, the nearest direction that meets that one: the shoulder's backward range
  // (SHOULDER_ROM), its swing cone (JOINT_LIMITS shoulder_*), and, unless noRate, its turn since
  // last frame (JOINT_LIMITS.rate; a teleport lifts it). All inside the arm solve: ikArm keeps the
  // elbow within them by its swivel, Rig.solve moves the hand target when the swivel cannot, the
  // contact pass never turns an arm out of them.
  armLimEx(side, d, fix, noRate) {
    let ex = shoulderEx(side, this.mQ.spine_02, d, fix);
    const L = this._alim || (this._alim = {});
    let e = L[side];
    if (!e) {
      const j = JOINT_LIMITS.joints.find((x) => x.name === 'shoulder_' + side);
      e = L[side] = { cone: j ? j.cone * Math.PI / 180 : Math.PI, cL: v3(...(j ? j.center : [1, 0, 0])) };
      if (side === 'r') e.cL.x = -e.cL.x;
      e.cL.normalize().applyQuaternion(this.rmQ.spine_02.clone().invert());
    }
    if (JOINT_LIMITS.armPost) return ex;   // the old post-solve clamps instead (measuring only)
    const c = _rC.copy(e.cL).applyQuaternion(this.mQ.spine_02), a = Math.acos(clamp(d.dot(c), -1, 1)) - e.cone;
    if (a > ex) { ex = a; if (fix) turnToward(d, c, a, fix); }
    const rt = !noRate && this._arate;
    if (rt && rt.on && rt.d0[side]) {
      const b = Math.acos(clamp(d.dot(rt.d0[side]), -1, 1)) - rt.cap;
      if (b > ex) { ex = b; if (fix) turnToward(d, rt.d0[side], b, fix); }
    }
    return ex;
  }
  // the turn-rate context for this solve: last frame's upper-arm directions (dt > 0 starts a frame;
  // dt = 0, a re-solve in the same frame, keeps the frame's start)
  armRateBegin(dt) {
    const rt = this._arate || (this._arate = { on: false, cap: 0, d0: {}, pel: null });
    if (!(dt > 0)) return;
    const tele = !rt.pel || rt.pel.distanceTo(this.mP.pelvis) > JOINT_LIMITS.teleport;
    rt.pel = (rt.pel || v3()).copy(this.mP.pelvis);
    rt.on = !!JOINT_LIMITS.rate && !tele && !!this._solvedOnce;
    rt.cap = JOINT_LIMITS.rate * Math.PI / 180 * dt * 60;
    for (const s of ['l', 'r']) (rt.d0[s] || (rt.d0[s] = v3())).copy(AY).applyQuaternion(this.mQ['upperarm_' + s]);
    this._solvedOnce = true;
  }
  ikArmRaw(S, p, pole0, ang, s) {
    const ax = this._ax || (this._ax = v3()), pl = this._pl || (this._pl = v3());
    ax.subVectors(p, S); if (ax.lengthSq() < 1e-10) ax.set(0, -1, 0); ax.normalize();
    pl.copy(pole0).applyAxisAngle(ax, ang);
    const prev = s && this.ppPrev && this.ppPrev[s];
    if (prev) {
      const L = pl.length(), along = pl.dot(ax), q = L > 1e-9 ? Math.sqrt(Math.max(0, L * L - along * along)) / L : 0;
      if (q < POLE_KEEP.q) { const u = 1 - q / POLE_KEEP.q; pl.addScaledVector(prev, POLE_KEEP.w * u * u * Math.max(L, 1e-3)); }
      // limit the elbow's turn about the arm line since the last commit
      const a = this._pa1 || (this._pa1 = v3()), b = this._pb1 || (this._pb1 = v3());
      a.copy(prev).addScaledVector(ax, -prev.dot(ax)); b.copy(pl).addScaledVector(ax, -pl.dot(ax));
      if (a.lengthSq() > 1e-8 && b.lengthSq() > 1e-8) {
        a.normalize(); const bl = b.length(); b.divideScalar(bl);
        const ang2 = Math.atan2(_pcr.crossVectors(a, b).dot(ax), a.dot(b));
        if (Math.abs(ang2) > POLE_KEEP.step) pl.copy(a.applyAxisAngle(ax, Math.sign(ang2) * POLE_KEEP.step)).multiplyScalar(bl).addScaledVector(ax, pl.dot(ax));
      }
    }
    // the elbow's bend range (JOINT_LIMITS elbow hi): a hand closer to the shoulder than the most
    // bent arm reaches is met at that reach, along the same line (the solve's miss reports it)
    const dm = this.elbowMinReach(), dd = p.distanceTo(S);
    if (dd < dm && dd > 1e-6 && !JOINT_LIMITS.armPost) return ik2(S, (this._pmin || (this._pmin = v3())).subVectors(p, S).multiplyScalar(dm / dd).add(S), this.L.ua, this.L.la, pl, -1);
    return ik2(S, p, this.L.ua, this.L.la, pl, -1);
  }
  elbowMinReach() {
    if (this._dmin !== undefined) return this._dmin;
    const j = JOINT_LIMITS.joints.find((x) => x.name === 'elbow_l'), a = Math.PI - (j ? j.hi : 180) * Math.PI / 180, L1 = this.L.ua, L2 = this.L.la;
    return (this._dmin = Math.sqrt(Math.max(0, L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos(a))) + 1e-4);
  }
  // shorten a forearm turn q (world, about the elbow; in place) so the elbow bends no further past its range
  bendTurn(s, q) {
    const j = JOINT_LIMITS.joints.find((x) => x.name === 'elbow_' + s); if (!j) return q;
    const hi = j.hi * Math.PI / 180, U = this._bt0 || (this._bt0 = v3()), F = this._bt1 || (this._bt1 = v3()), F1 = this._bt2 || (this._bt2 = v3());
    U.copy(AY).applyQuaternion(this.mQ['upperarm_' + s]); F.copy(AY).applyQuaternion(this.mQ['lowerarm_' + s]);
    const b0 = Math.acos(clamp(U.dot(F), -1, 1)), lim = Math.max(hi, b0) + 1e-5;
    if (Math.acos(clamp(U.dot(F1.copy(F).applyQuaternion(q)), -1, 1)) <= lim) return q;
    const I = this._btI || (this._btI = new T.Quaternion()), q0 = (this._btq || (this._btq = new T.Quaternion())).copy(q);
    let lo = 0, hi2 = 1;
    for (let i = 0; i < 7; i++) { const m = (lo + hi2) / 2; q.slerpQuaternions(I, q0, m); if (Math.acos(clamp(U.dot(F1.copy(F).applyQuaternion(q)), -1, 1)) <= lim) lo = m; else hi2 = m; }
    return q.slerpQuaternions(I, q0, lo);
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
      const r0 = this.ikArm(S, p, pole0, ang, s);
      let c = this.armCost(s, S, r0.E, r0.T) + ARM_TUNE.swivel * Math.abs(ang) + 0.02 * Math.abs(ang - this.swv[s]);
      // an elbow lifted above the shoulder-wrist line (flared up and out) costs
      if (ARM_TUNE.flare && r0.pp) c += ARM_TUNE.flare * Math.max(0, r0.pp.y);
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
    // the forearm's share of the hand's twist, kept continuous: a twist crossing
    // +-180 deg must not wrap to the other side (the forearm would spin over in
    // one frame); only past TWIST_KEEP does it give way to the short way round
    const raw = angWrap(2 * Math.atan2(rel.y, rel.w));
    // past TWIST_KEEP it unwinds the long way at TWIST_RATE (a quick roll of the forearm, not a snap)
    const tp = this.twPrev || (this.twPrev = { l: null, r: null });
    let tw = raw;
    if (tp[s] !== null) {
      const u = tp[s] + angWrap(raw - tp[s]);
      const want = Math.abs(u) <= TWIST_KEEP ? u : raw, mx = TWIST_RATE * Math.max(this._sdt || 0, 1 / 90);
      tw = tp[s] + clamp(want - tp[s], -mx, mx);
    }
    tp[s] = tw;
    const pp = this.ppPrev || (this.ppPrev = { l: v3(), r: v3() }); if (r.pp) pp[s].copy(r.pp);
    qL.multiply(qAxis(AY, tw * 0.6));
    this.mQ['upperarm_' + s].copy(qU); this.mP['upperarm_' + s].copy(S);
    this.place('lowerarm_' + s, qL);
    this.place('hand_' + s, q);
  }
  // one arm on its own (no clearance of the hand target): kept for callers that pose a single arm
  solveArm(s, target, poleOverride, dt = 1 / 60) {
    const S = this.shoulder(s), pole0 = poleOverride || this.armPole(s, v3());
    const ang = poleOverride ? 0 : this.swivel(s, S, target.p, pole0, dt);
    const r = this.ikArm(S, target.p, pole0, ang, poleOverride ? null : s, s);
    this.commitArm(s, S, r, target.q);
    return r.T.distanceTo(target.p);
  }
  solveLeg(s, f) {
    const hip = this.restP['thigh_' + s].clone().applyQuaternion(this.mQ.pelvis).add(this.mP.pelvis);
    const pole = this.legPole(s, f, v3());
    let r = ik2(hip, f.p, this.L.th, this.L.sh, pole, +1);
    // the hip's range (HIP_ROM) inside the leg solve: the knee turns about the hip-ankle line to
    // the nearest swivel that keeps the thigh in its cone; only when none can (the ankle too far
    // out from under the hip) does the whole leg turn about the hip, the ankle with it.
    // The kneel and a foot in the air (falls, the defeat) are left out.
    const ls = this.legShift || (this.legShift = { l: 0, r: 0 }); ls[s] = 0;
    // The swivel is followed on a critically damped spring (HIP_ROM.w, at most HIP_ROM.rate rad/s) from frame to frame, also back to none, so a
    // knee never flips from one side to the other; the thigh may trail past the cone for a few frames.
    if (HIP_ROM.on) {
      const K = this.kneeSw || (this.kneeSw = { l: 0, r: 0 }), k0 = K[s], dt = this._sdt || 0; this._hrPhi = 0;
      const r1 = !f.kneel && !f.air ? this.hipRange(s, hip, f.p, pole, r) : r, want = this._hrPhi;
      if (this.smFresh || !HIP_ROM.rate) { K[s] = want; if (this.kneeV) this.kneeV[s] = 0; r = r1; }
      else {
        const V = this.kneeV || (this.kneeV = { l: 0, r: 0 }), w = HIP_ROM.w;
        if (dt > 0) { V[s] = clamp(V[s] + (w * w * (want - k0) - 2 * w * V[s]) * dt, -HIP_ROM.rate, HIP_ROM.rate); K[s] = k0 + V[s] * dt; }
        ls[s] = 0; r = ik2(hip, f.p, this.L.th, this.L.sh, this.kneeTurn(hip, f.p, r, K[s]), +1);
        // what the knee cannot do is made up by drawing the foot in, but only while it is off the ground
        // (f.swing, eased in and out over the step): a planted foot never slides for it
        const sw = f.swing || 0, fx = this._sfx || (this._sfx = v3());
        if (sw > 0 && this.hipEx(s, r.Y1, fx) > 0) {
          _rQ.setFromUnitVectors(r.Y1, fx);
          const pl = (this._spl || (this._spl = v3())).copy(r.E).sub(hip), ft = (this._sft || (this._sft = v3())).subVectors(r.T, hip).applyQuaternion(_rQ).add(hip);
          ft.lerpVectors(r.T, ft, sw); if (ft.y < ANKLE_Y) ft.y = Math.min(ANKLE_Y, r.T.y);
          pl.applyQuaternion(_rQ.slerpQuaternions(this._sI || (this._sI = new T.Quaternion()), _rQ.clone(), sw));
          ls[s] = ft.distanceTo(r.T); r = ik2(hip, ft, this.L.th, this.L.sh, pl, +1);
        }
      }
    }
    this.mQ['thigh_' + s].copy(qFromAxes(r.X, r.Y1, r.Z1)); this.mP['thigh_' + s].copy(hip);
    this.place('calf_' + s, qFromAxes(r.X, r.Y2, r.Z2));
    const qf = qAxis(AY, f.yaw).multiply(qAxis(AX, f.pitch || 0)).multiply(this.rmQ['foot_' + s]);
    this.place('foot_' + s, qf);
  }
  // rad the thigh direction d (unit, model) is past the hip's cone (HIP_ROM.cone about the thigh's
  // rest direction in the pelvis frame); with `fix`, the direction on the cone's edge nearest d
  hipEx(s, d, fix) {
    const c = this._hipC || (this._hipC = {});
    if (!c[s]) c[s] = AY.clone().applyQuaternion(this.rmQ['thigh_' + s]).applyQuaternion(this.rmQ.pelvis.clone().invert());
    const t0 = (this._hipT || (this._hipT = v3())).copy(c[s]).applyQuaternion(this.mQ.pelvis);
    const ex = Math.acos(clamp(d.dot(t0), -1, 1)) - HIP_ROM.cone * Math.PI / 180;
    if (ex > 0 && fix) turnToward(d, t0, ex, fix);
    return ex;
  }
  // how far (m) the pelvis must rise so that each leg fits the hip's range (0..HIP_ROM.lift; never so
  // far that a leg would straighten past its reach)
  hipLift(P) {
    const hp = this._lhp || (this._lhp = v3()), pl = this._lpl || (this._lpl = v3()), Lmax = (this.L.th + this.L.sh) * 0.985;
    let need = 0, top = HIP_ROM.lift;
    const H0 = this._lh0 || (this._lh0 = { l: v3(), r: v3() });
    // the most the pelvis may rise: until either leg is near straight
    for (const s of ['l', 'r']) {
      const f = P.foot[s]; if (!f) continue;
      H0[s].copy(this.restP['thigh_' + s]).applyQuaternion(this.mQ.pelvis).add(this.mP.pelvis);
      if (f.kneel || f.air) continue;
      const dx = H0[s].x - f.p.x, dz = H0[s].z - f.p.z;
      top = Math.min(top, Math.sqrt(Math.max(0, Lmax * Lmax - dx * dx - dz * dz)) - (H0[s].y - f.p.y));
    }
    top = Math.max(0, top);
    for (const s of ['l', 'r']) {
      const f = P.foot[s]; if (!f || f.kneel || f.air) continue;
      const hip0 = H0[s];
      this.legPole(s, f, pl);
      const fits = (d) => { hp.copy(hip0); hp.y += d; return this.legFits(s, hp, f.p, pl); };
      if (fits(need)) continue;
      let hi = Math.max(need, top);
      if (hi <= need || !fits(hi)) { need = Math.max(need, hi); continue; }
      let lo = need;
      for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
      need = hi;
    }
    return need;
  }
  // the knee's pole for foot target f ({yaw, kneel, pole})
  legPole(s, f, out) {
    if (f.pole) return out.copy(f.pole);
    return out.set(Math.sin(f.yaw) + Math.cos(f.yaw) * (s === 'l' ? 0.18 : -0.18), f.kneel ? -0.6 : 0, Math.cos(f.yaw) - Math.sin(f.yaw) * (s === 'l' ? 0.18 : -0.18));
  }
  // can leg s, hip to ankle, stand within the hip's range by some knee swivel (pelvis as it is now)?
  legFits(s, hip, foot, pole) {
    const r = ik2(hip, foot, this.L.th, this.L.sh, pole, +1);
    if (this.hipEx(s, r.Y1) <= 0) return true;
    const ls = this.legShift || (this.legShift = { l: 0, r: 0 }), keep = ls[s];
    this._hrProbe = true; this.hipRange(s, hip, foot, pole, r); const ok = this._hrFound; this._hrProbe = false;
    ls[s] = keep;
    return ok;
  }
  // the knee's pole of leg r (hip to foot) turned by phi about the hip-ankle line
  kneeTurn(hip, foot, r, phi) {
    const ax = _rA.subVectors(foot, hip).normalize(), pl = this._kpl || (this._kpl = v3());
    pl.subVectors(r.E, hip); return pl.addScaledVector(ax, -pl.dot(ax)).applyAxisAngle(ax, phi);
  }
  hipRange(s, hip, foot, pole, r) {
    this._hrFound = true;
    if (this.hipEx(s, r.Y1) <= 0) return r;
    const ax = _rA.subVectors(foot, hip); if (ax.lengthSq() < 1e-10) return r; ax.normalize();
    const e = _rB.subVectors(r.E, hip), a = e.dot(ax), pp0 = _rP.copy(e).addScaledVector(ax, -a), h = pp0.length();
    const Y = _rY, pq = (this._hpq || (this._hpq = v3()));
    let best = 0, bestEx = Infinity, found = null;
    const side = this.kneeSw ? this.kneeSw[s] : 0;   // the side the knee is on already goes first
    if (h > 1e-6) {
      pp0.divideScalar(h); pq.crossVectors(ax, pp0);
      const exAt = (phi) => { Y.copy(ax).multiplyScalar(a).addScaledVector(pp0, h * Math.cos(phi)).addScaledVector(pq, h * Math.sin(phi)).normalize(); return this.hipEx(s, Y); };
      const st = HIP_ROM.step * Math.PI / 180, mx = HIP_ROM.swivel * Math.PI / 180;
      for (let k = 0; k * st <= mx + 1e-9 && !found; k++) for (const sg of k ? (side < 0 ? [-1, 1] : [1, -1]) : [1]) {
        const phi = sg * k * st, ex = exAt(phi);
        if (ex < bestEx) { bestEx = ex; best = phi; }
        if (ex <= 0) { let lo = phi - sg * st, hi = phi; if (k) for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (exAt(m) <= 0) hi = m; else lo = m; } found = hi; break; }
      }
    }
    const pl = this._hpl || (this._hpl = v3());
    if (h > 1e-6) pl.copy(pp0).multiplyScalar(Math.cos(found ?? best)).addScaledVector(pq, Math.sin(found ?? best)); else pl.copy(pole);
    this._hrFound = found !== null;
    if (this._hrProbe) return r;
    this._hrPhi = found ?? best;
    let r2 = ik2(hip, foot, this.L.th, this.L.sh, pl, +1);
    if (found !== null) return r2;
    // no knee swivel does: the leg (its shape kept) turns about the hip by the least turn that brings the thigh in
    const fix = this._hfx || (this._hfx = v3());
    if (this.hipEx(s, r2.Y1, fix) <= 0) return r2;
    _rQ.setFromUnitVectors(r2.Y1, fix);
    const ft = (this._hft || (this._hft = v3())).subVectors(r2.T, hip).applyQuaternion(_rQ).add(hip);
    this.legShift[s] = ft.distanceTo(r2.T);
    pl.applyQuaternion(_rQ);
    return ik2(hip, ft, this.L.th, this.L.sh, pl, +1);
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
    const dt = clamp(P.dt || 1 / 60, 1e-4, 0.05); this._sdt = P.dt || 0;
    this.armRateBegin(P.dt || 0);   // before the trunk moves: last frame's arms and pelvis
    // the trunk turns a little to bring forward a shoulder whose upper arm the
    // swivel cannot keep off the breastplate (a hand reaching across the body)
    const tw = this._tw || (this._tw = { want: 0, y: 0, v: 0 });
    const cy0 = P.chestYaw;
    if (ARM_CLEAR.on && tw.y) P.chestYaw = (cy0 || 0) + tw.y;
    this.solveTrunk(P);
    // the hip's range (HIP_ROM): the pelvis rises, if it must, until both legs can stand within
    // it (the fighter already plans its height so; this takes up what that plan approximates)
    // (a re-solve in the same frame, dt = 0, already has it in P.pelvisP)
    if (HIP_ROM.on && HIP_ROM.lift && P.foot && P.dt > 0) {
      // eased: it rises and lets go at HIP_ROM.liftRate (m/s), so the hips never hop
      const want = this.hipLift(P), l0 = this.pelvisLift || 0, dl = HIP_ROM.liftRate * (P.dt || 0);
      const lift = this.smFresh || !HIP_ROM.liftRate ? want : l0 + clamp(want - l0, -dl, dl);
      if (lift > 0) { P.pelvisP.y += lift; this.solveTrunk(P); }
      this.pelvisLift = lift;
    }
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
        const r1 = this.ikArm(S[first], pa, pole0[first], a1, pole[first] ? null : first, first);
        res.set(0, 0, 0);
        let deep = this.armResidual(S[first], r1, res);
        // the shoulder range's hand shift, solved together with the clearance (SHOULDER_ROM.clear)
        const rc = SHOULDER_ROM.on && SHOULDER_ROM.shift && SHOULDER_ROM.clear;
        if (rc) deep += this.romShift(first, S[first], r1, res);
        tgt = target2(r1.T, t1.q, tmpSw);
        if (tgt) {
          pb.copy(tgt.p); if (!pair) pb.add(D2);
          const r2 = this.ikArm(S[second], pb, pole0[second], a2, pole[second] ? null : second, second);
          if (pair) deep += this.armResidual(S[second], r2, res) + (rc ? this.romShift(second, S[second], r2, res) : 0);
          else deep += this.armResidual(S[second], r2, D2) + (rc ? this.romShift(second, S[second], r2, D2) : 0);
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
    let r1 = this.ikArm(S[first], pa, pole0[first], a1, pole[first] ? null : first, first);
    // the shoulder range (SHOULDER_ROM): an arm no elbow swivel can bring into range turns forward
    // about its shoulder, the hand target with it. On a two-handed grip the shift moves the whole
    // grip (the sword and both hands), whichever arm needs it, so no hand is pulled off the hilt.
    // Continuous in the targets (zero at the boundary), so it is applied as found, not eased.
    if (SHOULDER_ROM.on && SHOULDER_ROM.shift) {
      const rs = this._rsh || (this._rsh = v3());
      for (let it = 0; it < SHOULDER_ROM.iters; it++) {
        rs.set(0, 0, 0);
        let ex = this.romShift(first, S[first], r1, rs);
        if (pair) {
          const t2 = target2(r1.T, t1.q, tmpSw); pb.copy(t2.p).add(U[second]);
          ex += this.romShift(second, S[second], this.ikArm(S[second], pb, pole0[second], a2, pole[second] ? null : second, second), rs);
        }
        if (ex <= 0) break;
        // the shift may not take either hand on the grip out of reach (it gives up that part)
        U[first].add(rs); if (on) this.keepReach(S, first, second, t1, U[first], pair ? target2 : null, tmpSw);
        pa.copy(t1.p).add(U[first]);
        r1 = this.ikArm(S[first], pa, pole0[first], a1, pole[first] ? null : first, first);
      }
    }
    this.commitArm(first, S[first], r1, t1.q);
    this.miss[first] = r1.T.distanceTo(pa);
    const hb = 'hand_' + first;
    const tg = target2(this.mP[hb], this.mQ[hb], sw);
    pb.copy(tg.p).add(U[second]);
    let r2 = this.ikArm(S[second], pb, pole0[second], a2, pole[second] ? null : second, second);
    // a hand not on the grip with the other: only that hand moves
    if (SHOULDER_ROM.on && SHOULDER_ROM.shift && !pair) {
      const rs = this._rsh2 || (this._rsh2 = v3());
      for (let it = 0; it < SHOULDER_ROM.iters; it++) {
        rs.set(0, 0, 0);
        if (this.romShift(second, S[second], r2, rs) <= 0) break;
        pb.add(rs); U[second].add(rs);
        r2 = this.ikArm(S[second], pb, pole0[second], a2, pole[second] ? null : second, second);
      }
    }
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
    this.clampJoints(P.dt || 0);   // JOINT_LIMITS: hard anatomical range on the final pose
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
    if (k === 0 && SHOULDER_ROM.on && SHOULDER_ROM.contact) this.romTurn(s, q);
    if (k === 1 && SHOULDER_ROM.on && SHOULDER_ROM.contact && !JOINT_LIMITS.armPost) this.bendTurn(s, q);
    const a = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1));
    B[key] = (B[key] || 0) + a;
    this.turnArm(s, k, q, pivot, sword);
    return a;
  }
  // an upper-arm turn q (world, in place) held to the shoulder range (SHOULDER_ROM): where it would
  // take the humerus further out of range than it already is, the part that does is taken out (the
  // turned direction moved back to the range's edge on its meridian); the rest of the turn stands
  romTurn(s, q) {
    const d0 = this._rt0 || (this._rt0 = v3()), d1 = this._rt1 || (this._rt1 = v3()), fx = this._rtf || (this._rtf = v3()), nr = !SHOULDER_ROM.contactRate;
    d0.copy(AY).applyQuaternion(this.mQ['upperarm_' + s]);
    const e0 = this.armLimEx(s, d0, null, nr);
    if (this.armLimEx(s, d1.copy(d0).applyQuaternion(q), fx, nr) <= e0 + 1e-5) return q;
    if (e0 > 1e-5) return q.identity();   // already out (upstream): no turn makes it worse
    return q.premultiply(_rQ.setFromUnitVectors(d1, fx));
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
        const r2 = this.ikArm(S[second], t.p, pole0[second], a2, second);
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
      // the filtered turn (it lags the contact push) is held to the shoulder range like the push itself
      this.mQ[u].copy(pre[u]);
      const fu = (this._hfu || (this._hfu = new T.Quaternion())).copy(F[u]);
      if (SHOULDER_ROM.on && SHOULDER_ROM.contact) this.romTurn(s, fu);
      this.mQ[u].premultiply(fu);
      this.place(l, this._hq3 = (this._hq3 || new T.Quaternion()).copy(F[l]).multiply(pre[l]));
      this.place(h, this._hq4 = (this._hq4 || new T.Quaternion()).copy(F[h]).multiply(pre[h]));
    }
    if (OUT_SMOOTH.post) this.smoothArms(ARM, dt, 'post');
    if (slot1) { this.swordQ.copy(this.mQ[hb]).multiply(swL.q); this.swordP.copy(swL.p).applyQuaternion(this.mQ[hb]).add(this.mP[hb]); }
    // close the grip again, or let go. The turns above are filtered bone by bone,
    // each arm on its own, so the second hand drifted off the hilt the master hand
    // carries (median 15 cm; above the master hand, the grip's order crossed, in 22%
    // of two-handed frames). Re-solve the second arm onto where it held the sword when
    // this pass began, its elbow on the side the contact pass left it. Where that arm
    // would sit in the body (deeper than GRIP_HOLD.release) the hand lets go instead:
    // it keeps the contact pass's pose, off the hilt, and grips again once the closed
    // arm has been clear for GRIP_HOLD.wait s. Between the two, each bone is blended,
    // let go over GRIP_HOLD.releaseT s, regrip over GRIP_HOLD.regripT s.
    if (carry && GRIP_HOLD.on) {
      // the target is the second hand's own slot (not where it sat: once off, that would keep it off)
      const gs = this._gs || (this._gs = { p: v3(), q: new T.Quaternion() });
      if (GRIP_HOLD.aim > 0) { slotFrame(this.swordP, this.swordQ, slot2, gs); this.aimGrip(first, second, gs, dt); }
      slotFrame(this.swordP, this.swordQ, slot2, gs); this.holdGrip(second, gs, S, dt);
    }
    this.capArm(second, dt);
    // (armSeg, which next frame's swivel search reads, keeps the soft solve's arms: no loop through this pass)
  }
  // two hands on one grip: the contact pass pushed the second arm out of the body,
  // so turn the sword (and the master fist) about the master wrist toward where the
  // second hand went, by GRIP_HOLD.aim of the way, at most aimMax rad: the grip
  // gives with the arm instead of the hand leaving it. Followed in time (rise/fall)
  // like the contact turns, so it never jumps.
  aimGrip(first, second, carry, dt) {   // carry: the second hand's slot frame (world)
    const hb = 'hand_' + first, M = this.mP[hb];
    const a = (this._agA || (this._agA = v3())).copy(carry.p).sub(M);
    const b = (this._agB || (this._agB = v3())).copy(this.mP['hand_' + second]).sub(M);
    const q = this._agQ || (this._agQ = new T.Quaternion());
    if (a.lengthSq() < 1e-6 || b.lengthSq() < 1e-6) q.identity();
    else {
      const full = this._agQ2 || (this._agQ2 = new T.Quaternion());
      full.setFromUnitVectors(a.normalize(), b.normalize());
      const an = 2 * Math.acos(clamp(Math.abs(full.w), 0, 1)), want = Math.min(an * GRIP_HOLD.aim, GRIP_HOLD.aimMax) * (this.gripAim === undefined ? 1 : this.gripAim);
      q.identity().slerp(full, an > 1e-6 ? want / an : 0);
    }
    const F = this._agF || (this._agF = { l: new T.Quaternion(), r: new T.Quaternion() }), f = F[first];
    const f0 = this._agF0 || (this._agF0 = new T.Quaternion()); f0.copy(f);
    const ang = (x) => 2 * Math.acos(clamp(Math.abs(x.w), 0, 1));
    if (dt > 0) f.slerp(q, 1 - Math.exp(-(ang(q) > ang(f) ? HARD.rise : HARD.fall) * dt));
    // never into the body with the blade (torso, head, thighs: bladeSelf): the turn is cut
    // back (bisection) to what keeps the blade out, or no deeper in than it is unturned
    const sQ = this._agSQ || (this._agSQ = new T.Quaternion()), sP = this._agSP || (this._agSP = v3());
    sQ.copy(this.swordQ); sP.copy(this.swordP);
    const o = this._agBs || (this._agBs = {});
    const bd = (qq) => {
      this.swordQ.copy(sQ).premultiply(qq); this.swordP.copy(sP).sub(M).applyQuaternion(qq).add(M);
      const r = this.bladeSelf(0, this.swordP, this.swordQ, o); return Math.max(r.torso.d, r.head.d, r.thigh.d, GRIP_HOLD.bladeArm ? r.arm.d : -1);
    };
    const tol = Math.max(0, bd(this._agI || (this._agI = new T.Quaternion())) + 1e-4);
    const fa = this._agFa || (this._agFa = new T.Quaternion()); fa.copy(f);
    if (bd(fa) > tol) {
      const q1 = this._agQ3 || (this._agQ3 = new T.Quaternion()), qq = this._agQ4 || (this._agQ4 = new T.Quaternion());
      q1.copy(fa); let lo = 0, hi = 1;
      for (let i = 0; i < GRIP_HOLD.iters; i++) { const m = 0.5 * (lo + hi); qq.identity().slerp(q1, m); if (bd(qq) <= tol) lo = m; else hi = m; }
      fa.identity().slerp(q1, lo);
    }
    // and never faster than aimRate rad/s (a cut-back is a move too, not a snap);
    // dt = 0, a re-solve in the same frame: the held turn stays as it is
    if (dt > 0) {
      const dq = (this._agDq || (this._agDq = new T.Quaternion())).copy(f0).invert().multiply(fa), a0 = ang(dq), mx = GRIP_HOLD.aimRate * dt;
      if (a0 > mx) fa.copy(f0).slerp(fa, mx / a0);
      f.copy(fa);
    } else fa.copy(f0);
    this.swordQ.copy(sQ); this.swordP.copy(sP);
    this.mQ[hb].premultiply(fa);
    this.swordQ.premultiply(fa);
    this.swordP.sub(M).applyQuaternion(fa).add(M);
  }
  holdGrip(s, carry, S, dt) {   // carry: the slot frame (world) the hand closes on
    const U = 'upperarm_' + s, Lw = 'lowerarm_' + s, H = 'hand_' + s;
    const A = this._ghA || (this._ghA = { u: new T.Quaternion(), l: new T.Quaternion(), h: new T.Quaternion() });
    const B = this._ghB || (this._ghB = { u: new T.Quaternion(), l: new T.Quaternion(), h: new T.Quaternion() });
    A.u.copy(this.mQ[U]); A.l.copy(this.mQ[Lw]); A.h.copy(this.mQ[H]);
    const t = this._hst || (this._hst = { p: v3(), q: new T.Quaternion() });
    t.q.copy(carry.q); t.p.copy(carry.p);
    const pole = (this._hrp || (this._hrp = v3())).subVectors(this.mP[Lw], S[s]);
    // (armSeg and elbowP, which next frame's solve reads, keep the soft solve's arm, as in hardSecond)
    const sg = this.armSeg && this.armSeg[s], kE = sg && (this._ghE || (this._ghE = v3())).copy(sg.E), kW = sg && (this._ghW || (this._ghW = v3())).copy(sg.W);
    const eb = this.elbowP && (this._ghEb || (this._ghEb = v3())).copy(this.elbowP[s]);
    const rr = this.ikArm(S[s], t.p, pole, 0, s); this.commitArm(s, S[s], rr, t.q);
    if (sg) { sg.E.copy(kE); sg.W.copy(kW); } if (eb) this.elbowP[s].copy(eb);
    B.u.copy(this.mQ[U]); B.l.copy(this.mQ[Lw]); B.h.copy(this.mQ[H]);
    // a blend k of the two (0: the contact pass's arm, off the hilt; 1: on it), placed
    const pose = (k) => {
      this.mQ[U].copy(A.u).slerp(B.u, k);
      this.place(Lw, (this._ghq || (this._ghq = new T.Quaternion())).copy(A.l).slerp(B.l, k));
      this.place(H, this._ghq.copy(A.h).slerp(B.h, k));
    };
    // how deep an arm sits in the body (and the other arm, with GRIP_HOLD.arms): deepest point
    const depth = () => {
      const ag = HARD.agg; HARD.agg = 'max';
      const d = Math.max(this.armWorst(s, 0, GRIP_HOLD.arms).d, this.armWorst(s, 1, GRIP_HOLD.arms).d) - HARD.margin;
      HARD.agg = ag; return d;
    };
    // the most of the way onto the hilt the arm can go while no deeper than `hold`
    // (or than the contact pass left it, if that was deeper)
    const dB = depth();
    let kT = 1;
    if (dB > GRIP_HOLD.hold) {
      pose(0); const tol = Math.max(GRIP_HOLD.hold, depth() + 1e-4);
      if (dB > tol) {
        let lo = 0, hi = 1;
        for (let i = 0; i < GRIP_HOLD.iters; i++) { const m = 0.5 * (lo + hi); pose(m); if (depth() <= tol) lo = m; else hi = m; }
        kT = lo;
      }
    }
    // followed in time: the hand lets go within releaseT s, regrips over regripT s
    const G = this.grip || (this.grip = { l: { g: 1, lets: 0 }, r: { g: 1, lets: 0 } }), g = G[s];
    if (dt > 0) {
      const was = g.g;
      g.g = kT < g.g ? Math.max(kT, g.g - dt / GRIP_HOLD.releaseT) : Math.min(kT, g.g + dt / GRIP_HOLD.regripT);
      if (was >= GRIP_HOLD.on_ && g.g < GRIP_HOLD.on_) g.lets++;
    }
    this.gripOn = this.gripOn || { l: 1, r: 1 }; this.gripOn[s] = g.g;
    if (g.g >= 1) pose(1); else pose(g.g);
  }
  // closing the grip solves the second arm again, after the smoothing: whatever that solve does (an elbow
  // changing sides), the arm shown turns on its parent no faster than OUT_SMOOTH.rate / handRate. The
  // master arm carries the sword and is left as it is.
  capArm(second, dt) {
    const G = this._cap || (this._cap = {}), lo = this._capQ || (this._capQ = new T.Quaternion()), w = this._capW || (this._capW = new T.Quaternion());
    for (const s of ['l', 'r']) for (const n of ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s]) {
      const par = this.mQ[this.parent[n]], g = G[n] || (G[n] = { q: new T.Quaternion(), p: new T.Quaternion(), ok: false });
      lo.copy(par).invert().multiply(this.mQ[n]);
      if (this.smFresh) g.ok = false;
      if (dt > 0) { g.p.copy(g.q); g.has = g.ok; }
      if (s === second && g.has) {
        const a = 2 * Math.acos(clamp(Math.abs(lo.dot(g.p)), 0, 1)), cap = (n.startsWith('hand') ? OUT_SMOOTH.handRate : OUT_SMOOTH.rate) * Math.max(dt, 1 / 90);
        if (a > cap) lo.copy(w.copy(g.p).slerp(lo, cap / a));
      }
      if (s === second) { w.copy(par).multiply(lo); if (n.startsWith('upperarm')) this.mQ[n].copy(w); else this.place(n, w); }
      g.q.copy(lo); g.ok = true;
    }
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
      let st = this.smFresh ? null : S[n];                             // placed anew (Fighter.build): start from the solve
      if (!st) st = S[n] = { q: tq.clone(), w: v3(), t: tq.clone() };
      if (dt > 0) {
        // no jump is ever taken at once, however big: a solve that flips an elbow or a hand
        // over is followed at a bounded rate. Only a fresh placing starts from the solve.
        st.t.copy(tq); const q0 = (this._smQ || (this._smQ = new T.Quaternion())).copy(st.q);
        dq.copy(tq).multiply(pi.copy(st.q).invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
        const sa = Math.sqrt(Math.max(0, 1 - dq.w * dq.w)), an = 2 * Math.atan2(sa, dq.w);
        {
          if (sa > 1e-8) e.set(dq.x, dq.y, dq.z).multiplyScalar(an / sa); else e.set(0, 0, 0);
          const h = dt / 2;
          for (let i = 0; i < 2; i++) {
            st.w.addScaledVector(e, h * W * W).addScaledVector(st.w, -2 * W * h);
            const L = st.w.length() * h; if (L > 1e-9) { dq.setFromAxisAngle(this._smA = (this._smA || v3()).copy(st.w).normalize(), L); st.q.premultiply(dq).normalize(); }
            e.addScaledVector(st.w, -h);
          }
          // the lag is bounded: past maxLag the bone is carried along with the solve
          const lag = 2 * Math.acos(clamp(Math.abs(tq.dot(st.q)), 0, 1));
          if (lag > OUT_SMOOTH.maxLag) st.q.slerp(tq, 1 - OUT_SMOOTH.maxLag / lag);
          const turn = 2 * Math.acos(clamp(Math.abs(q0.dot(st.q)), 0, 1)), cap = (n.startsWith('hand') ? OUT_SMOOTH.handRate : OUT_SMOOTH.rate) * dt;
          if (turn > cap) { st.q.copy(q0.slerp(st.q, cap / turn)); const wl = st.w.length(); if (wl > cap / dt) st.w.multiplyScalar(cap / dt / wl); }
        }
      }
      // dt = 0 (a re-solve in the same frame, e.g. B2's blade push-out): the held
      // state keeps its lag, but carries the re-solve's change since this frame's solve
      if (dt > 0) tq.copy(par).multiply(st.q);
      else {
        dq.copy(tq).multiply(pi.copy(st.t).invert()); const a = 2 * Math.acos(clamp(Math.abs(dq.w), 0, 1));
        if (a > OUT_SMOOTH.redo) dq.copy(pi.identity().slerp(dq, OUT_SMOOTH.redo / a));
        dq.multiply(st.q); tq.copy(par).multiply(dq);
      }
      if (n.startsWith('upperarm')) {
        // the smoothed upper arm (it trails the solve) stays in the shoulder range: it is moved to the
        // range's edge, never back onto the solve (that dropped the whole lag in one frame, up to 100 deg)
        if (SHOULDER_ROM.on && SHOULDER_ROM.contact) {
          const d = this._smd || (this._smd = v3()), fx = this._smf || (this._smf = v3());
          if (this.armLimEx(n.slice(-1), d.copy(AY).applyQuaternion(tq), fx, true) > 0) tq.premultiply(_rQ.setFromUnitVectors(d, fx));
          // and what is shown turns no faster than the smoother's own cap
          const lo = (this._smL || (this._smL = new T.Quaternion())).copy(par).invert().multiply(tq);
          if (dt > 0) st.shown0 = st.shown ? (st.shown0 || new T.Quaternion()).copy(st.shown) : null;
          if (st.shown0) { const a = 2 * Math.acos(clamp(Math.abs(lo.dot(st.shown0)), 0, 1)), cap = OUT_SMOOTH.rate * Math.max(this._sdt || 0, 1 / 90); if (a > cap) { lo.copy(st.shown0.clone().slerp(lo, cap / a)); tq.copy(par).multiply(lo); } }
          st.shown = (st.shown || new T.Quaternion()).copy(lo);
        }
        this.mQ[n].copy(tq);
      } else this.place(n, tq);
    }
  }
  // the pauldron swing's via-direction (right arm, rest chest frame; x mirrored for the left):
  // across the chest and a little forward. Fitted to every baked clip's upper-arm direction
  // as the one whose opposite the arm comes nearest least (26 deg).
  // out = c.f of the swing taking the source bone's +Y from rest to delta*Y (bone-rest frame),
  // via c.mid = PAUL_MID in the bone's rest frame
  swingFollow(c, delta, out) {
    const Y = this._swY || (this._swY = v3(0, 1, 0));
    if (!c.mid) {
      c.mid = v3(c.src.endsWith('_l') ? -PAUL_MID[0] : PAUL_MID[0], PAUL_MID[1], PAUL_MID[2]).normalize().applyQuaternion(this.rmQ[c.src].clone().invert());
      c.qa = new T.Quaternion().setFromUnitVectors(Y, c.mid); c.qaf = new T.Quaternion().slerp(c.qa, c.f);
    }
    const d = (this._swD || (this._swD = v3())).copy(Y).applyQuaternion(delta);
    const qb = (this._swQ || (this._swQ = new T.Quaternion())).setFromUnitVectors(c.mid, d);
    return out.identity().slerp(qb, c.f).multiply(c.qaf);
  }
  applyConstraints() {
    const qi = new T.Quaternion();
    for (const c of this.constraints) {
      const srcLocal = this.mQ[this.parent[c.src]].clone().invert().multiply(this.mQ[c.src]);
      const delta = this.restQ[c.src].clone().invert().multiply(srcLocal);
      // swing only: a pauldron follows the arm lifting, not the arm turning in its socket.
      // The swing is rebuilt from the bone's direction in two legs, rest -> PAUL_MID -> now:
      // the one-leg swing (or a swing-twist split) is singular when the arm points opposite
      // its rest line (A-pose 45 deg down, so: raised overhead), where it flipped the cop
      // ~60-110 deg in a frame, into the helm and torso. The two-leg path (rest -> PAUL_MID
      // -> now) is singular only with the arm pointing opposite PAUL_MID: no baked clip comes
      // within 26 deg of it, so the cop's turn stays a smooth function of the arm direction.
      if (c.swing) { this.swingFollow(c, delta, qi); }
      else qi.identity().slerp(delta, c.f);
      const local = this.restQ[c.bone].clone().multiply(qi);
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

// ============================================================================
// Joint maximum range (Rig.clampJoints / Rig.jointExcess) -- hard anatomical limits.
// One table. Angles in degrees. Every bone's Y is its length axis.
// The ARM's limits are constraints of the arm solve, not clamps on its result: the shoulder's
// swing cone and its turn rate (with SHOULDER_ROM's backward range, Rig.armLimEx) and the elbow's
// bend (Rig.ikArmRaw's least reach, Rig.bendTurn in the contact pass) shape the elbow swivel and,
// where the swivel cannot, the hand target (both hands and the sword together on a two-handed
// grip). A clamp after the solve turned an arm's subtree, so it pulled a hand off the hilt.
// `postFix` lists those old post-solve clamps; JOINT_LIMITS.armPost = 1 brings them (and the rate
// cap, capArmRate) back in place of the solver's, for before/after measurement only. What is still
// enforced on the finished pose: the trunk (spine, neck), the knee bend, and the elbow's hinge
// plane, which only rolls the upper arm about its own axis (no hand, elbow or sword moves).
//   ball:  cone (deg) of the child's Y about `center` (a model-space direction in
//          the parent's rest frame, written for the left side, x mirrored on the
//          right; null = the child's rest direction), twist [lo, hi] about the
//          child's own Y relative to its rest (swing-twist decomposition).
//   hinge: bend 0..hi between parent Y and child Y, the bend kept in the hinge
//          plane (parent X) within `plane` deg on the flexing side (so no
//          hyperextension / backwards bend), child twist [lo, hi]. `fixParent`:
//          an off-plane bend is first taken out by turning the parent about its
//          own axis (the end of the chain does not move).
// Enforced in table order (parents first); a correction carries the child's
// subtree rigidly (and the sword with hand_r). JOINT_LIMITS.on = 0 measures only.
// fix: the parts enforced on the pose; the rest are measured (jointExcess) but left to the
// solver that owns them: a wrist/forearm twist or wrist swing clamp turns the held sword off its
// authored line (and broke grips: hand snaps x6, landed hits halved), and a hip clamp lifts a
// planted foot. Those need the arm IK's swivel / grip choice (01 ikArm, owned elsewhere).
// rate: the most the upper arm's direction may turn in one frame (deg per 1/60 s, scaled by dt),
// a constraint of the arm solve (Rig.armLimEx); `teleport` (m): a pelvis jump that lifts it.
// ============================================================================
const JOINT_LIMITS = window.JOINT_LIMITS = {
  on: 1, rate: 30, planeRate: 25, teleport: 0.25, armPost: 0,   // planeRate: deg per 60 Hz frame for the elbow-plane twist correction
  joints: [
    { name: 'spine', kind: 'ball', fix: ['swing', 'twist'], p: 'pelvis', c: 'spine_02', cone: 60, twist: [-50, 50] },
    { name: 'neck', kind: 'ball', fix: ['swing', 'twist'], p: 'spine_02', c: 'head', cone: 70, twist: [-80, 80] },
    { name: 'shoulder_l', kind: 'ball', fix: [], postFix: ['swing'], p: 'spine_02', c: 'upperarm_l', center: [0.8, -0.25, 0.55], cone: 125, twist: [-100, 100] },
    { name: 'elbow_l', kind: 'hinge', fix: ['plane'], postFix: ['bend'], planeChild: 0, p: 'upperarm_l', c: 'lowerarm_l', flex: [0, 0, 1], hi: 150, plane: 20, twist: [-95, 95], fixParent: 1 },
    { name: 'wrist_l', kind: 'ball', fix: [], p: 'lowerarm_l', c: 'hand_l', cone: 85, twist: [-95, 95] },
    { name: 'shoulder_r', kind: 'ball', fix: [], postFix: ['swing'], p: 'spine_02', c: 'upperarm_r', center: [0.8, -0.25, 0.55], cone: 125, twist: [-100, 100] },
    { name: 'elbow_r', kind: 'hinge', fix: ['plane'], postFix: ['bend'], planeChild: 0, p: 'upperarm_r', c: 'lowerarm_r', flex: [0, 0, 1], hi: 150, plane: 20, twist: [-95, 95], fixParent: 1 },
    { name: 'wrist_r', kind: 'ball', fix: [], p: 'lowerarm_r', c: 'hand_r', cone: 85, twist: [-95, 95] },
    { name: 'hip_l', kind: 'ball', fix: [], p: 'pelvis', c: 'thigh_l', center: null, cone: 40, twist: [-45, 45] },
    { name: 'knee_l', kind: 'hinge', fix: ['bend'], p: 'thigh_l', c: 'calf_l', flex: [0, 0, -1], hi: 150, plane: 15, twist: [-35, 35], fixParent: 0 },
    { name: 'hip_r', kind: 'ball', fix: [], p: 'pelvis', c: 'thigh_r', center: null, cone: 40, twist: [-45, 45] },
    { name: 'knee_r', kind: 'hinge', fix: ['bend'], p: 'thigh_r', c: 'calf_r', flex: [0, 0, -1], hi: 150, plane: 15, twist: [-35, 35], fixParent: 0 },
  ],
};
{
  const D2R = Math.PI / 180;
  const _jq = new T.Quaternion(), _jq2 = new T.Quaternion(), _jq3 = new T.Quaternion(), _jv = v3(), _jv2 = v3(), _jv3 = v3(), _jv4 = v3();
  const sgnAng = (a, b, ax) => Math.atan2(_jv4.crossVectors(a, b).dot(ax), a.dot(b));   // signed angle a -> b about ax
  Object.assign(Rig.prototype, {
    // per joint, once: rest relative rotation, cone centre (parent rest frame), hinge sign
    jointSetup() {
      if (this._jl) return this._jl;
      const L = this._jl = [];
      for (const j of JOINT_LIMITS.joints) {
        if (!this.mQ[j.p] || !this.mQ[j.c]) continue;
        const e = { j, r0: this.rmQ[j.p].clone().invert().multiply(this.rmQ[j.c]), sub: this.subtree(j.c) };
        const side = j.c.endsWith('_r') ? -1 : 1, iP = this.rmQ[j.p].clone().invert();
        if (j.center) e.cL = v3(j.center[0] * side, j.center[1], j.center[2]).normalize().applyQuaternion(iP);
        else e.cL = AY.clone().applyQuaternion(e.r0);
        if (j.kind === 'hinge') {   // the flexing side: the child's Y bent toward model `flex` from the rest parent Y
          const Yp = AY.clone().applyQuaternion(this.rmQ[j.p]), Xp = AX.clone().applyQuaternion(this.rmQ[j.p]);
          e.sign = Math.sign(v3().crossVectors(Yp, v3(...j.flex)).dot(Xp)) || 1;
        }
        L.push(e);
      }
      return L;
    },
    subtree(n) {
      const out = [];
      for (const m of this.order) { let a = m; while (a && a !== n) a = this.parent[a]; if (a === n) out.push(m); }
      return out;
    },
    // turn bone n's subtree (model frame) by world rotation q about its joint
    jointTurn(e, q, only) {
      const piv = _jv3.copy(this.mP[e.j.c]), t = _jv2;
      for (const m of only ? [e.j.c] : e.sub) { if (!this.mQ[m]) continue; this.mQ[m].premultiply(q); t.subVectors(this.mP[m], piv).applyQuaternion(q); this.mP[m].copy(piv).add(t); }
      if (!only && e.sub.includes('hand_r') && this.swordQ) { this.swordQ.premultiply(q); t.subVectors(this.swordP, piv).applyQuaternion(q); this.swordP.copy(piv).add(t); }
    },
    // the measures of one joint (rad): bend/swing, plane error, twist
    jointMeasure(e, o) {
      const j = e.j, Yc = _jv.set(0, 1, 0).applyQuaternion(this.mQ[j.c]);
      const R = _jq.copy(this.mQ[j.p]).invert().multiply(this.mQ[j.c]), D = _jq2.copy(e.r0).invert().multiply(R);
      if (D.w < 0) D.set(-D.x, -D.y, -D.z, -D.w);
      o.twist = Math.hypot(D.y, D.w) > 1e-6 ? 2 * Math.atan2(D.y, D.w) : 0;
      if (j.kind === 'ball') {
        const c = _jv2.copy(e.cL).applyQuaternion(this.mQ[j.p]);
        o.swing = Math.acos(clamp(Yc.dot(c), -1, 1)); o.plane = 0;
      } else {
        const Yp = _jv2.set(0, 1, 0).applyQuaternion(this.mQ[j.p]), Xp = _jv3.set(1, 0, 0).applyQuaternion(this.mQ[j.p]);
        o.swing = Math.acos(clamp(Yp.dot(Yc), -1, 1));
        const n = _jv4.crossVectors(Yp, Yc), s = n.length();
        // the hinge plane only means something once the joint is bent (weight to 20 deg)
        o.w = smooth(o.swing / (20 * D2R));
        o.plane = s > 1e-4 ? Math.acos(clamp(e.sign * n.dot(Xp) / s, -1, 1)) * o.w : 0;
      }
      return o;
    },
    // excess past each limit (rad, 0 = within), keyed '<joint>.<swing|bend|plane|twist>'
    jointExcess(out = {}) {
      const o = {};
      for (const e of this.jointSetup()) {
        const j = e.j; this.jointMeasure(e, o);
        out[j.name + (j.kind === 'hinge' ? '.bend' : '.swing')] = Math.max(0, o.swing - (j.kind === 'hinge' ? j.hi : j.cone) * D2R);
        if (j.kind === 'hinge') out[j.name + '.plane'] = Math.max(0, o.plane - j.plane * D2R);
        out[j.name + '.twist'] = Math.max(0, o.twist - j.twist[1] * D2R, j.twist[0] * D2R - o.twist);
      }
      return out;
    },
    clampJoints(dt) {
      if (!JOINT_LIMITS.on) return;
      const o = {}, q = _jq3;
      for (const e of this.jointSetup()) {
        const j = e.j;
        const F = JOINT_LIMITS.armPost ? (j.fix || []).concat(j.postFix || []) : (j.fix || []);
        if (j.kind === 'hinge') {
          const Yp = v3(0, 1, 0).applyQuaternion(this.mQ[j.p]);
          // 1. the bend out of the hinge plane: the parent turns about its own axis (free for the chain's end)
          if (F.includes('plane')) for (const pass of j.fixParent ? (j.planeChild === 0 ? [0] : [0, 1]) : [1]) {   // planeChild 0: only the parent's twist (the hand and sword stay put)
            const Yc = v3(0, 1, 0).applyQuaternion(this.mQ[j.c]), Xp = v3(1, 0, 0).applyQuaternion(this.mQ[j.p]);
            const n = v3().crossVectors(Yp, Yc), s = n.length(); if (s < 1e-4) { if (pass === 0) this.planeUnwind(j, Yp, dt); break; }
            n.multiplyScalar(e.sign / s);
            const w = smooth(Math.acos(clamp(Yp.dot(Yc), -1, 1)) / (20 * D2R));
            const psi = sgnAng(Xp, n, Yp), lim = j.plane * D2R, ex = w > 1e-3 ? Math.abs(psi) - lim / w : 0;
            if (ex <= 0) { if (pass === 0) this.planeUnwind(j, Yp, dt); break; }
            if (pass === 0) {
              let ang = Math.sign(psi) * ex;
              // within the parent's own twist range only (the rest is left to pass 1)
              const ep = this._jl.find((x) => x.j.c === j.p);
              if (ep) { q.setFromAxisAngle(Yp, ang); this.mQ[j.p].premultiply(q); this.jointMeasure(ep, o); const tw = clamp(o.twist, ep.j.twist[0] * D2R, ep.j.twist[1] * D2R); ang += tw - o.twist; q.setFromAxisAngle(Yp, -(Math.sign(psi) * ex)); this.mQ[j.p].premultiply(q); }
              // the correction itself turns no faster than JOINT_LIMITS.planeRate, so a raw solve that
              // flips sides is followed over a few frames instead of snapping the upper arm round
              if (j.planeChild === 0) {
                const pr = this._jpl || (this._jpl = {}), prev = pr[j.name] || 0, cap = JOINT_LIMITS.planeRate * D2R * (dt || 0) * 60;
                ang = clamp(ang, prev - cap, prev + cap); pr[j.name] = ang;
              }
              q.setFromAxisAngle(Yp, ang); this.mQ[j.p].premultiply(q);
            }
            // 2. what is left (the parent's twist was capped later, or no parent fix): the child swings about the parent's axis
            else { q.setFromAxisAngle(Yp, -Math.sign(psi) * ex); this.jointTurn(e, q); }
          }
          // 3. the bend range
          this.jointMeasure(e, o);
          if (F.includes('bend') && o.swing > j.hi * D2R) { const Yc = v3(0, 1, 0).applyQuaternion(this.mQ[j.c]), ax = v3().crossVectors(Yc, Yp).normalize(); q.setFromAxisAngle(ax, o.swing - j.hi * D2R); this.jointTurn(e, q); }
        } else {
          this.jointMeasure(e, o);
          const lim = j.cone * D2R;
          if (F.includes('swing') && o.swing > lim) { const Yc = v3(0, 1, 0).applyQuaternion(this.mQ[j.c]), c = v3().copy(e.cL).applyQuaternion(this.mQ[j.p]), ax = v3().crossVectors(Yc, c); if (ax.lengthSq() > 1e-10) { q.setFromAxisAngle(ax.normalize(), o.swing - lim); this.jointTurn(e, q); } }
        }
        // 4. the twist about the child's own axis
        this.jointMeasure(e, o);
        const tw = clamp(o.twist, j.twist[0] * D2R, j.twist[1] * D2R);
        if (F.includes('twist') && tw !== o.twist) { q.setFromAxisAngle(v3(0, 1, 0).applyQuaternion(this.mQ[j.c]), tw - o.twist); this.jointTurn(e, q); }
      }
      // last, so the rendered upper arm never turns faster than the cap (the limits above included)
      if (JOINT_LIMITS.armPost) this.capArmRate(dt);
    },
    // no wrong-side bend this frame: a rate-limited plane correction left from earlier frames
    // eases back to none at the same rate rather than dropping out in one frame
    planeUnwind(j, Yp, dt) {
      if (j.planeChild !== 0 || !this._jpl) return;
      const prev = this._jpl[j.name] || 0; if (!prev) return;
      const cap = JOINT_LIMITS.planeRate * D2R * (dt || 0) * 60, ang = clamp(0, prev - cap, prev + cap);
      this._jpl[j.name] = ang; _jq3.setFromAxisAngle(Yp, ang); this.mQ[j.p].premultiply(_jq3);
    },
    // the upper arm's direction never turns faster than JOINT_LIMITS.rate (a one-frame snap of the
    // solve is spread over frames); a teleport (pelvis jump) or a same-frame re-solve (dt = 0) passes
    capArmRate(dt) {
      const st = this._jr || (this._jr = { pel: this.mP.pelvis.clone(), d0: {}, last: {}, cap: 0, tele: true });
      if (dt > 0) {
        st.tele = st.pel.distanceTo(this.mP.pelvis) > JOINT_LIMITS.teleport; st.pel.copy(this.mP.pelvis);
        st.cap = JOINT_LIMITS.rate * D2R * dt * 60;
        for (const s in st.last) (st.d0[s] || (st.d0[s] = v3())).copy(st.last[s]);   // last frame's rendered direction
      }
      const L = this.jointSetup(), q = _jq3;
      for (const s of ['l', 'r']) {
        const e = L.find((x) => x.j.c === 'upperarm_' + s); if (!e) continue;
        const Y = v3(0, 1, 0).applyQuaternion(this.mQ[e.j.c]), prev = st.d0[s];
        // a same-frame re-solve (dt = 0) is held to the same cap from last frame's direction
        if (prev && !st.tele) {
          const a = Math.acos(clamp(Y.dot(prev), -1, 1));
          if (a > st.cap) { const ax = v3().crossVectors(Y, prev); if (ax.lengthSq() > 1e-12) { q.setFromAxisAngle(ax.normalize(), a - st.cap); this.jointTurn(e, q); Y.set(0, 1, 0).applyQuaternion(this.mQ[e.j.c]); } }
        }
        (st.last[s] || (st.last[s] = v3())).copy(Y);
      }
    },
  });
}
