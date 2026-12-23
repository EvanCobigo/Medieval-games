// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 02 moves: poses, guards and the geometry of every technique (model space)
// ============================================================================
// A Pose is everything an action decides: the sword frame (crossguard H and
// orientation Q), how the hands hold it, and the trunk. The fighter adds the
// stance, steps, look-at, breathing and hit recoil on top.
const BODY_KEYS = ['cy', 'cp', 'cr', 'py', 'crouch', 'lean', 'sway', 'nod', 'shrugL', 'shrugR', 'protL', 'protR', 'weight'];
class Pose {
  constructor() {
    this.H = v3(0, 1.0, 0.2); this.Q = new T.Quaternion();
    this.b = {}; for (const k of BODY_KEYS) this.b[k] = 0; this.b.weight = 0.5;
    this.slots = { r: GRIPS.normal.R, l: GRIPS.normal.L };
    this.master = 'r';
    this.handW = { l: 1, r: 1 };
    this.free = { l: null, r: null };   // {p,q} model targets for a hand off the sword
  }
  copy(o) {
    this.H.copy(o.H); this.Q.copy(o.Q);
    for (const k of BODY_KEYS) this.b[k] = o.b[k];
    this.slots = { r: o.slots.r, l: o.slots.l }; this.master = o.master;
    this.handW.l = o.handW.l; this.handW.r = o.handW.r;
    this.free.l = o.free.l ? { p: o.free.l.p.clone(), q: o.free.l.q.clone() } : null;
    this.free.r = o.free.r ? { p: o.free.r.p.clone(), q: o.free.r.q.clone() } : null;
    return this;
  }
  clone() { return new Pose().copy(this); }
  // blend toward b by t; grips switch at the halfway mark unless b carries handW ramps
  // The sword is blended in the chest frame each pose's own trunk keys put it
  // in, so the sword rides the trunk between the keys (a turning chest swings
  // the sword round with it); both ends are reproduced exactly.
  lerp(a, b, t) {
    const chest = CHEST_RIG && KIN.on && KIN.chestLerp;
    if (chest) {
      const A = poseChest(a.b, _pcA), B = poseChest(b.b, _pcB);
      _lA.p.copy(a.H).sub(A.p).applyQuaternion(_iq.copy(A.q).invert()); _lA.q.copy(_iq).multiply(a.Q);
      _lB.p.copy(b.H).sub(B.p).applyQuaternion(_iq.copy(B.q).invert()); _lB.q.copy(_iq).multiply(b.Q);
    }
    for (const k of BODY_KEYS) this.b[k] = lerp(a.b[k], b.b[k], t);
    if (chest) {
      const C = poseChest(this.b, _pcC);
      this.H.lerpVectors(_lA.p, _lB.p, t).applyQuaternion(C.q).add(C.p);
      this.Q.copy(C.q).multiply(_lA.q.slerp(_lB.q, t));
    } else { this.H.lerpVectors(a.H, b.H, t); this.Q.copy(a.Q).slerp(b.Q, t); }
    const src = t < 0.5 ? a : b;
    this.slots = { r: src.slots.r, l: src.slots.l }; this.master = src.master;
    this.handW.l = lerp(a.handW.l, b.handW.l, t); this.handW.r = lerp(a.handW.r, b.handW.r, t);
    this.free.l = src.free.l; this.free.r = src.free.r;
    return this;
  }
  setSword(H, D, E) { this.H.copy(H); swordQ(D, E, this.Q); return this; }
  setGrip(name) { const g = GRIPS[name]; this.slots = { r: g.R, l: g.L }; this.master = 'r'; this.handW.l = this.handW.r = 1; this.free.l = this.free.r = null; return this; }
  dir() { return AY.clone().applyQuaternion(this.Q); }
  edge() { return AZ.clone().applyQuaternion(this.Q); }
  point(y, out = v3()) { return out.set(0, y, 0).applyQuaternion(this.Q).add(this.H); }
}

// The chest frame a pose's trunk keys put the knight in, at a nominal stance
// (feet in the guard stance, no step, no breath): the frame the planning layer
// hangs the sword from.
const _pcA = { p: v3(), q: new T.Quaternion() }, _pcB = { p: v3(), q: new T.Quaternion() }, _pcC = { p: v3(), q: new T.Quaternion() };
const _lA = { p: v3(), q: new T.Quaternion() }, _lB = { p: v3(), q: new T.Quaternion() }, _iq = new T.Quaternion(), _pp = v3();
function poseChest(b, out) {
  const R = CHEST_RIG, hip = KIN.hip * b.cy;
  _pp.set(b.sway, R.pelvisRestY - b.crouch - 0.012, -0.25 + 0.46 * b.weight + b.lean);
  R.chestFrame(_pp, b.py + hip, 0.04 + b.cp * 0.25, 0, b.cy - hip, b.cp, b.cr, out.p, out.q);
  return out;
}
// carry a pose's sword with the trunk: by k of the move from the chest the keys
// bFrom put it in to the chest of the pose's own keys
const _cq = new T.Quaternion(), _cI = new T.Quaternion(), _cpv = v3();
function carryPose(pose, bFrom, k = 1) {
  if (!CHEST_RIG || !KIN.on || k <= 0) return pose;
  const A = poseChest(bFrom, _pcA), B = poseChest(pose.b, _pcB);
  _cq.copy(B.q).multiply(_iq.copy(A.q).invert());
  if (k < 1) _cq.copy(_cI.identity().slerp(_cq, k));
  _cpv.copy(A.p).lerp(B.p, k);
  pose.H.sub(A.p).applyQuaternion(_cq).add(_cpv);
  pose.Q.premultiply(_cq);
  return pose;
}

// ---------------------------------------------------------------------------
// Guards. c = grip centre (between the hands) in model space for the RIGHT-side
// version (sword on the knight's right; the knight's right is -X). side -1
// mirrors x. Body: cy chest yaw, cp chest pitch (+ leans forward), cr chest roll,
// crouch (pelvis drop), lean (pelvis forward), weight (0 rear foot, 1 lead foot).
// ---------------------------------------------------------------------------
// Three fighting guards, chosen to read apart from a high RTS camera (looking
// down ~55 deg): the blade points up and back (tag), forward at the face
// (pflug) or down to the ground in front (alber). Every grip sits well in front
// of the breastplate (both hands and the crossguard at z >= ~0.22).
const GUARDS = {
  // HIGH, vom Tag: hilt by the right shoulder, blade up and back over it
  tag: { label: 'Vom Tag', c: [-0.15, 1.24, 0.36], D: [-0.12, 1, -0.6], E: [0.25, 0.1, 1], grip: 'normal',
    b: { cy: -0.34, cp: 0.02, cr: 0.04, crouch: 0.04, weight: 0.38 }, high: 1 },
  // MIDDLE, pflug: hilt in front of the belly, point at the opponent's face
  pflug: { label: 'Pflug', c: [-0.07, 0.99, 0.31], D: [0.12, 0.38, 1], E: [0, -1, 0.2], grip: 'normal',
    b: { cy: -0.18, cp: 0.08, cr: 0.0, crouch: 0.06, weight: 0.48 }, high: 0.5 },
  // LOW, alber: hilt low in front, point down to the ground ahead
  alber: { label: 'Alber', c: [0.0, 0.88, 0.32], D: [0.4, -0.7, 1], E: [0, -0.6, -1], grip: 'normal',
    b: { cy: 0.04, cp: 0.13, cr: 0.0, crouch: 0.07, weight: 0.52 }, high: 0.1 },
  salute: { label: 'Salute', c: [0.0, 1.20, 0.20], D: [0, 1, 0.06], E: [1, 0, 0], grip: 'normal',
    b: { cy: 0, cp: -0.02, crouch: 0.0, weight: 0.5 }, high: 1 },
  rest: { label: 'At rest', c: [-0.05, 0.88, 0.24], D: [0.02, -1, 0.42], E: [0, 0.3, 1], grip: 'normal',
    b: { cy: 0, cp: 0.02, crouch: 0.0, weight: 0.5 }, high: 0 },
  kneel: { label: 'Yielded', c: [0.0, 0.70, 0.34], D: [0, -1, 0.14], E: [0, 0, 1], grip: 'normal',
    b: { cy: 0, cp: 0.30, nod: 0.55, crouch: 0.0, weight: 0.5 }, high: 0 },
};
const GRIP_CENTER = { normal: -0.105, murder: 0.58, planted: -0.2 };

function mirX(a, s) { return v3(a[0] * s, a[1], a[2]); }
function guardPose(name, s, out = new Pose()) {
  const g = GUARDS[name];
  const D = mirX(g.D, s).normalize(), E = mirX(g.E, s);
  const c = reachFit(mirX(g.c, s));
  const H = c.addScaledVector(D, -GRIP_CENTER[g.grip]);
  out.setSword(H, D, E).setGrip(g.grip);
  for (const k of BODY_KEYS) out.b[k] = 0;
  out.b.weight = 0.5;
  for (const k in g.b) out.b[k] = (k === 'cy' || k === 'cr' || k === 'py' || k === 'sway') ? g.b[k] * s : g.b[k];
  return out;
}

// ---------------------------------------------------------------------------
// Cuts: a swing plane through the target. Dc is the blade direction at impact
// (from the swing centre C to the target), m the cut's motion direction. At
// angle th the blade points D = Dc cos th + m' sin th, the true edge leads
// (E = n x D). The hands go from gw (loaded by the shoulder, in front of the chest) through
// the blow to gf, both written for a chest facing square and carried with it: the blade turns
// about the grip, and the hands never have to reach behind the back, as they once were asked to.
// ---------------------------------------------------------------------------
// th0/th1 are the ARMS' share of the swing, in the chest's own frame. They were 112-140 deg back
// and 58-72 through; the coil of the hips and trunk (CUT_BODY) now carries the rest of the arc.
// tw/ts were zorn .60/.40, ober .46/.34, scheitel .50/.36, mittel .44/.34, unter .42/.32 (x0.75 wind, x0.88 strike: faster tempo)
const CUTS = {
  zorn: { label: 'Zornhau', m: [0.62, -0.78, 0], th0: -78, th1: 42, C: [-0.11, 1.17, 0.09], gw: [-0.17, 1.25, 0.30], gf: [0.12, 0.96, 0.33], power: 1.15, tw: 0.45, ts: 0.35, oneHand: 1, windK: 1.12, windRamp: 0.45 },
  ober: { label: 'Oberhau', m: [0.45, -0.89, 0], th0: -74, th1: 40, C: [-0.12, 1.20, 0.14], gw: [-0.15, 1.27, 0.30], gf: [0.10, 0.95, 0.33], power: 1.0, tw: 0.35, ts: 0.30, windK: 1.35 },
  scheitel: { label: 'Scheitelhau', m: [0.06, -1, 0], th0: -74, th1: 40, C: [-0.03, 1.24, 0.04], gw: [-0.05, 1.40, 0.28], gf: [0.02, 0.92, 0.36], power: 1.05, tw: 0.38, ts: 0.32 },
  mittel: { label: 'Mittelhau', m: [0.98, -0.16, 0], th0: -76, th1: 34, C: [-0.04, 1.14, 0.05], gw: [-0.17, 1.10, 0.30], gf: [0.15, 1.08, 0.33], power: 0.95, tw: 0.33, ts: 0.30 },
  unter: { label: 'Unterhau', m: [0.55, 0.84, 0], th0: -74, th1: 36, C: [-0.04, 1.06, 0.06], gw: [-0.13, 0.93, 0.31], gf: [0.10, 1.28, 0.33], power: 0.9, tw: 0.32, ts: 0.28 },
};
// windK: wind-up time x (a slower, controlled draw back); windRamp: share of the
// wind-up over which the drive rate toward the wind-up pose climbs from the guard's
// (0: no ramp), windEnd: x the normal rate it ends at;
// the strike (ts, the chain) is unchanged, so the blade still arrives at speed.
// oneHand: the left hand lets go in the wind-up and regrips in the recovery
// (ONE_HAND: where the free hand hangs, model space, knight's left is +X).
const ONE_HAND = { p: [0.21, 0.93, 0.17], down: [0.15, -1, 0.35], release: 0.35, regrip: 0.55 };
// hit parameter: distance from the crossguard (or, reversed, from the hands)
// to the part of the weapon meant to land
const HIT_Y = 0.56, MORD_HAND = 0.58, MORD_REACH = 0.58 + 0.03;

// how far the hands may go from the swing's centre or the shoulder (m, authored arms), so that
// what is missing is made up by the step and the hips: cuts, thrusts, parries (were 0.40, 0.45, 0.40)
// Thrusts are driven from the ground: the trunk coils over the rear leg (load) and the lunge, hips and
// shoulders carry the point home (hit), still moving when it lands. arm: how far the hand may reach from
// the shoulder (m); carry: the lunge's speed as the point lands, in units of its mean speed; run: how long
// it takes to settle after (s); step: the longest lunge (m); past: how far the point is driven on through the target (m).
const THRUST = window.THRUST = { arm: 0.32, carry: 1.35, share: 0.92, run: 0.2, step: 0.70, past: 0.10,
  load: { cy: -0.60, cp: 0.02, crouch: 0.13, weight: 0.12, lean: -0.04 },
  hit: { cy: 0.40, cp: 0.30, crouch: 0.13, weight: 0.88, lean: 0.11 } };
const ARM_OUT = window.ARM_OUT = { cut: 0.35, thrust: THRUST.arm, parry: 0.36 };
function cutPlan(kind, s, target, opts = {}) {
  const c = CUTS[kind];
  const C = reachFit(mirX(c.C, s));
  if (opts.lunge) C.z += opts.lunge;
  const to = target.clone().sub(C);
  const dist = to.length();
  const Dc = to.normalize();
  const m = orth(mirX(c.m, s), Dc);
  const n = new T.Vector3().crossVectors(Dc, m).normalize();
  const reach = c.reverse ? MORD_REACH : HIT_Y;
  const aHit = clamp(dist - reach, 0.14 * ARM_K, ARM_OUT.cut * ARM_K);
  const P = { kind, s, C, Dc, m, n, dist, aHit, th0: (opts.th0 ?? c.th0) * Math.PI / 180, th1: (opts.th1 ?? c.th1) * Math.PI / 180,
    reverse: !!c.reverse, short: dist - reach - aHit, power: c.power, label: c.label, target: target.clone() };
  // the grip centre at the wind-up, the blow and the follow-through, all in the chest as it is at the blow
  P.gHit = C.clone().addScaledVector(Dc, aHit + GRIP_CENTER.normal);
  P.gWind = toImpactChest(P, reachFit(mirX(c.gw, s))); P.gFollow = toImpactChest(P, reachFit(mirX(c.gf, s)));
  return P;
}
// a point written for a knight standing square, moved to the chest frame of the blow
const SQUARE = { cy: 0, cp: 0.06, cr: 0, py: 0, crouch: 0.05, weight: 0.5, lean: 0, sway: 0 };
function toImpactChest(P, p) {
  if (!CHEST_RIG) return p;
  const A = poseChest(SQUARE, _pcA), B = poseChest(cutBody(P, 0, Object.assign({}, SQUARE)), _pcB);
  return p.sub(A.p).applyQuaternion(_iq.copy(A.q).invert()).applyQuaternion(B.q).add(B.p);
}
// the sword at angle th
function cutAt(P, th, out) {
  const D = P.Dc.clone().multiplyScalar(Math.cos(th)).addScaledVector(P.m, Math.sin(th));
  const E = new T.Vector3().crossVectors(P.n, D), G = _cg.copy(P.gHit);
  if (th <= 0) G.lerpVectors(P.gWind, P.gHit, smooth(1 - th / P.th0)); else G.lerp(P.gFollow, smooth(th / P.th1));
  return out.setSword(G.addScaledVector(D, -GRIP_CENTER.normal), D, E);
}
const _cg = v3();
// the strike's angle over normalised time u: slow start, fastest near impact
function cutTheta(P, u) {
  u = clamp(u, 0, 1);
  const k = (0 - P.th0) / (P.th1 - P.th0);      // where impact sits on the path
  // ease that reaches k at u = 0.62 with its peak speed there
  const w = u < 0.62 ? k * Math.pow(u / 0.62, 1.9) : k + (1 - k) * (1 - Math.pow(1 - (u - 0.62) / 0.38, 2.2));
  return P.th0 + (P.th1 - P.th0) * w;
}
// body motion through a cut: load, uncoil, follow through. Continuous through
// the blow (keys: wind-up -> impact -> follow-through); the hips and chest run
// ahead of the arms in the fighter (KIN.leadHip, leadChest).
// Each cut has its own: the coil is mostly about the spine for the flat and rising cuts, an arch
// and a fold for the falling ones, and the legs sink into a falling cut and stand up into a rising one.
const CUT_BODY = {
  zorn: {
    wind: { cy: -0.72, cp: -0.10, cr: 0.09, crouch: 0.05, weight: 0.18, lean: -0.02 },
    hit: { cy: 0.16, cp: 0.25, cr: -0.06, crouch: 0.11, weight: 0.76, lean: 0.06 },
    follow: { cy: 0.62, cp: 0.34, cr: -0.10, crouch: 0.13, weight: 0.78, lean: 0.05 } },
  ober: {
    wind: { cy: -0.60, cp: -0.14, cr: 0.07, crouch: 0.04, weight: 0.20, lean: -0.02 },
    hit: { cy: 0.14, cp: 0.27, cr: -0.05, crouch: 0.11, weight: 0.76, lean: 0.06 },
    follow: { cy: 0.50, cp: 0.36, cr: -0.08, crouch: 0.13, weight: 0.76, lean: 0.05 } },
  scheitel: {
    wind: { cy: -0.34, cp: -0.22, cr: 0.04, crouch: 0.03, weight: 0.18, lean: -0.03 },
    hit: { cy: 0.06, cp: 0.31, cr: -0.02, crouch: 0.12, weight: 0.78, lean: 0.07 },
    follow: { cy: 0.24, cp: 0.42, cr: -0.04, crouch: 0.15, weight: 0.78, lean: 0.06 } },
  mittel: {
    wind: { cy: -0.82, cp: 0.05, cr: 0.03, crouch: 0.08, weight: 0.18, lean: -0.02 },
    hit: { cy: 0.18, cp: 0.16, cr: -0.03, crouch: 0.10, weight: 0.74, lean: 0.05 },
    follow: { cy: 0.76, cp: 0.18, cr: -0.06, crouch: 0.10, weight: 0.74, lean: 0.05 } },
  unter: {
    wind: { cy: -0.66, cp: 0.24, cr: -0.06, crouch: 0.15, weight: 0.24, lean: -0.01 },
    hit: { cy: 0.16, cp: 0.08, cr: 0.03, crouch: 0.06, weight: 0.74, lean: 0.06 },
    follow: { cy: 0.56, cp: -0.02, cr: 0.06, crouch: 0.03, weight: 0.76, lean: 0.05 } },
};
function cutBody(P, ph, out) { // ph: -1 wind-up .. 0 impact .. 1 follow
  const s = P.s, K = CUT_BODY[P.kind] || CUT_BODY.ober;
  const a = K.hit, b = ph < 0 ? K.wind : K.follow, u = clamp(Math.abs(ph), 0, 1);
  for (const k in a) out[k] = lerp(a[k], b[k], u) * (k === 'cy' || k === 'cr' ? s : 1);
  return out;
}

// ---------------------------------------------------------------------------
// Thrusts. A chamber then a line to the target; the tip ends a little past it.
// ---------------------------------------------------------------------------
function thrustPlan(kind, s, target) {
  // chamber from the middle guard, drawn back a little before the point drives
  const chamber = guardPose('pflug', s), g0 = Object.assign({}, chamber.b);
  // the trunk gathers over the rear leg and takes the sword back with it; the arms stay where they were on the chest
  Object.assign(chamber.b, THRUST.load, { cy: THRUST.load.cy * s });
  carryPose(chamber, g0);
  chamber.H.add(v3(0, target.y > 1.15 ? 0.05 : 0, 0));
  const D = target.clone().sub(chamber.H).normalize();
  // the right hand limits reach
  const handY = GRIPS.normal.R.y;
  const shoulder = reachFit(v3(-0.165, 1.238, 0.03));
  const reachY = SW.tip - 0.07;
  const hand = target.clone().addScaledVector(D, -(reachY - handY));
  const off = hand.clone().sub(shoulder), lim = ARM_OUT.thrust * ARM_K;
  let short = 0;
  if (off.length() > lim) { short = off.length() - lim; off.setLength(lim); hand.copy(shoulder).add(off); }
  const Hext = hand.addScaledVector(D, -handY);
  const E = orth(mirX([0, 1, 0], s), D);
  const ext = new Pose().setSword(Hext, D, E).setGrip('normal');
  chamber.setSword(chamber.H, D.clone().lerp(chamber.dir(), 0.1).normalize(), E);
  // the trunk through the thrust: gathered in the chamber, driving forward into the point
  Object.assign(ext.b, THRUST.hit, { cy: THRUST.hit.cy * s, cr: chamber.b.cr, nod: chamber.b.nod });
  return { kind, s, chamber, ext, short, target: target.clone(), D };
}


// a parry: blade across the attacker's plane, forte where the attack will pass
function parryPose(myModel, interceptM, attackN, attackM, s, out = new Pose()) {
  // blade along +-n, tilted so the point rises; edge faces the incoming blade
  let D = attackN.clone();
  if (D.y < 0) D.negate();
  if (Math.abs(D.y) < 0.35) {
    // nearly horizontal: point it toward the outside of the defended side
    D.addScaledVector(AY, 0.35);
  }
  D.normalize();
  const E = orth(attackM.clone().negate(), D);
  const H = interceptM.clone().addScaledVector(D, -0.30);
  // pull the crossguard inside reach of the chest
  const C = reachFit(v3(0, 1.17, 0.20));   // in front of the chest, not on it
  const off = H.clone().sub(C);
  const lim = ARM_OUT.parry * ARM_K; if (off.length() > lim) { off.setLength(lim); H.copy(C).add(off); }
  if (H.y < 0.85) H.y = 0.85;
  out.setSword(H, D, E).setGrip('normal');
  return out;
}

const TECH_LABEL = {
  zorn: 'Zornhau', ober: 'Oberhau', scheitel: 'Scheitelhau', mittel: 'Mittelhau', unter: 'Unterhau',
  thrust: 'thrust', 
};
