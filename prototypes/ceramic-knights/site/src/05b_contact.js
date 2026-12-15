// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 05b contact: default blade response for a kinematic Fighter
// ============================================================================
// Combat (05) finds blade-on-blade contact each step and calls, on both knights:
//   f.bladeContact = { pointW, normalW, depth, other, relVel, impulse, share, ... } | null
//   f.bladeImpulse(pointW, impulseW)   equal and opposite impulses (N s, world)
//   f.bladeShift(pointW, dispW)        positional correction: move that point of
//                                      the sword by dispW now (its share of the depth)
// A physics-driven Fighter implements these natively (the impulse enters the arm
// chain). These defaults, installed only if absent, give today's kinematic
// fighter a yielding sword: a rigid offset of the sword and both hands about the
// middle of the grip (translation d, rotation vector r, world space) on a damped
// spring. Impulses change its velocity through the sword's effective mass (M at
// the grip, I about it: Combat.bladeMass), so a blow near the tip turns the blade
// far more than one at the forte. The offset is applied to the hand targets just
// before the arms are solved, and bladeShift re-solves at once so the blades are
// never drawn inside each other.
const BLADE_YIELD = { w: 15, z: 0.8, maxD: 0.25, maxR: 1.0, maxV: 6, maxW: 25 };

function bladeYieldState(f) {
  return f._yield || (f._yield = { d: v3(), v: v3(), r: v3(), w: v3(), P: null, keep: { l: { p: v3(), q: new T.Quaternion() }, r: { p: v3(), q: new T.Quaternion() } }, gripM: v3() });
}
function bladeYieldMass(f) {
  const c = f.app && f.app.combat;
  if (c && c.bladeMass) return c.bladeMass(f);
  const W = f.swordW;
  return { M: BLADE_PHYS.M, I: BLADE_PHYS.I, grip: W.base.clone().addScaledVector(W.dir, BLADE_PHYS.gripY), role: 'guard' };
}
function bladeYieldClamp(S) {
  const Y = BLADE_YIELD;
  if (S.d.length() > Y.maxD) S.d.setLength(Y.maxD);
  if (S.r.length() > Y.maxR) S.r.setLength(Y.maxR);
  if (S.v.length() > Y.maxV) S.v.setLength(Y.maxV);
  if (S.w.length() > Y.maxW) S.w.setLength(Y.maxW);
}
// the offset on the solver input: hand targets moved rigidly with the sword
function bladeYieldApply(f, P) {
  const S = bladeYieldState(f);
  for (const s of ['l', 'r']) { S.keep[s].p.copy(P.hand[s].p); S.keep[s].q.copy(P.hand[s].q); }
  if (S.d.lengthSq() < 1e-10 && S.r.lengthSq() < 1e-10) return false;
  const g = S.gripM, sl = P.slots || {};
  const on = (s) => sl[s] && (!P.handW || P.handW[s] > 0.5);
  if (on('l') && on('r')) g.copy(P.hand.l.p).add(P.hand.r.p).multiplyScalar(0.5);
  else g.copy(P.hand[P.master === 'l' ? 'l' : 'r'].p);
  const dm = f.dirToModel(S.d.clone()), rm = f.dirToModel(S.r.clone()), a = rm.length();
  const q = a > 1e-9 ? new T.Quaternion().setFromAxisAngle(rm.divideScalar(a), a) : new T.Quaternion();
  for (const s of ['l', 'r']) {
    if (!sl[s] && s !== P.master) continue;
    const h = P.hand[s];
    h.p.sub(g).applyQuaternion(q).add(g).add(dm);
    h.q.premultiply(q);
  }
  return true;
}
function bladeYieldRestore(f, P) {
  const S = bladeYieldState(f);
  for (const s of ['l', 'r']) { P.hand[s].p.copy(S.keep[s].p); P.hand[s].q.copy(S.keep[s].q); }
}
// the world sword frame from the solved rig (as Fighter.build ends), keeping prev*
function bladeYieldFrame(f) {
  const W = f.swordW, rig = f.rig;
  f.toWorld(rig.swordP, W.base);
  W.q.setFromAxisAngle(AY, f.yaw).multiply(rig.swordQ);
  W.dir.copy(AY).applyQuaternion(W.q); W.edge.copy(AZ).applyQuaternion(W.q);
  W.tip.copy(W.base).addScaledVector(W.dir, SW.tip);
}

if (!Fighter.prototype.bladeInit) Fighter.prototype.bladeInit = function () {
  const rig = this.rig, f = this;
  if (rig._yieldSolve) return;
  const orig = rig.solve;
  rig._yieldSolve = orig;
  rig.solve = function (P) {
    const S = bladeYieldState(f), dt = P.dt > 0 ? Math.min(P.dt, 0.05) : 0;
    S.P = P;
    if (dt > 0) {
      // the arms bring the sword back to where they were taking it
      const Y = BLADE_YIELD, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let i = 0; i < n; i++) for (const [x, v] of [[S.d, S.v], [S.r, S.w]]) {
        v.addScaledVector(x, -Y.w * Y.w * h).multiplyScalar(1 / (1 + 2 * Y.z * Y.w * h));
        x.addScaledVector(v, h);
      }
      bladeYieldClamp(S);
    }
    const moved = bladeYieldApply(f, P);
    orig.call(this, P);
    if (moved) bladeYieldRestore(f, P);
  };
};

if (!Fighter.prototype.bladeImpulse) Fighter.prototype.bladeImpulse = function (pointW, J) {
  this.bladeInit && this.bladeInit();
  const S = bladeYieldState(this), m = bladeYieldMass(this);
  const r = pointW.clone().sub(m.grip);
  S.v.addScaledVector(J, 1 / m.M);
  S.w.add(r.cross(J).multiplyScalar(1 / m.I));
  bladeYieldClamp(S);
};

if (!Fighter.prototype.bladeShift) Fighter.prototype.bladeShift = function (pointW, dW) {
  this.bladeInit && this.bladeInit();
  const L = dW.length();
  if (L < 1e-6) return;
  const S = bladeYieldState(this), m = bladeYieldMass(this);
  const n = dW.clone().divideScalar(L), r = pointW.clone().sub(m.grip);
  const k = 1 / m.M + r.clone().cross(n).lengthSq() / m.I;
  const Pm = n.multiplyScalar(L / k);           // the pseudo-impulse that moves the point by dW
  S.d.addScaledVector(Pm, 1 / m.M);
  S.r.add(r.cross(Pm).multiplyScalar(1 / m.I));
  bladeYieldClamp(S);
  // re-pose now: same solver input, the new offset, no time step
  const P = S.P, rig = this.rig;
  if (!P || !rig._yieldSolve) return;
  const dt = P.dt; P.dt = 0;
  rig.solve(P);
  P.dt = dt;
  rig.write(this.armorOffsets);
  bladeYieldFrame(this);
};
