// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 03b body: the knight's upper body as a small physical simulation.
//  - Rigid segments: pelvis (pinned to the stance, free to turn), thorax,
//    upper arms, forearms and the sword with both fists on it (one rigid body).
//  - XPBD joints (Mueller et al. 2020), fixed substeps (PHYS.hz): ball joints at
//    the spine and shoulders, hinged elbows, wrists; the master wrist holds the
//    sword rigidly, the off wrist is a soft constraint (a closed loop).
//  - Muscles: each joint is driven toward a reference by a torque-limited PD
//    (implicit spring, damping toward the reference velocity), within
//    anatomical limits (swing/twist cones, the elbow's hinge range).
//  - Contacts keep the blade and arms out of the knight's own body, and the
//    blade out of the opponent's (bladeContact / bladeImpulse).
// The reference is joint-space: each frame the action's pose is turned into
// joint targets by IK and either tracked through a critically damped filter
// (guards, blocks, recovery: no pose ever snaps) or replaced, per joint, by a
// kinetic-chain program (ChainProgram) that fires the hips, trunk, shoulder,
// elbow and wrist in turn, each peaking before the next and braking into it.
// ============================================================================
const PHYS = {
  hz: 360, iters: 2,                      // substep rate, joint iterations per substep
  g: 9.81, gComp: 0.85,                   // gravity; the share muscle tone holds up
  fict: 0.5, fictMax: 25,                 // inertial force of the moving root (lunges, steps)
  // per stage of the chain: pelvis, thorax, shoulder, elbow, wrist
  Ieff: [2.4, 1.5, 0.45, 0.22, 0.16],     // inertia each muscle group moves (kg m^2)
  tmax: [320, 240, 300, 200, 140],        // peak torque (N m), lumped per muscle group (the wrist's is both hands' couple on the grip)
  tones: {                                // natural frequency (rad/s) and damping ratio per stage
    idle: { w: [12, 11, 12, 12, 13], z: [1.0, 1.0, 0.85, 0.85, 0.85] },
    guard: { w: [15, 14, 17, 17, 18], z: [1.0, 1.0, 0.85, 0.85, 0.85] },
    block: { w: [17, 17, 24, 24, 26], z: [1.0, 0.95, 0.85, 0.85, 0.85] },
    strike: { w: [24, 24, 40, 42, 46], z: [0.8, 0.75, 0.7, 0.7, 0.7] },
    recover: { w: [13, 13, 14, 15, 16], z: [1.3, 1.3, 1.25, 1.25, 1.2] },   // eccentric braking
    limp: { w: [9, 8, 10, 10, 11], z: [0.7, 0.7, 0.7, 0.7, 0.7] },
  },
  toneK: 14,                              // how fast muscle tone changes (1/s)
  offLin: 9000, offAng: 1,                // the off hand's grip: N/m; share of the wrist drive
  maxRate: 28,                            // reference speed cap (rad/s)
  margin: 0.05, blade: 0.022, fist: 0.04, armR: 0.035, armComp: 1 / 1500, // contact detection margin, blade and fist radii (m)
  gripIn: 0.16,                           // how long the off hand takes to close on the grip (s)
  swW: 45, swRoll: 25, swV: 22,           // caps on the sword's turn, roll about its length (rad/s) and flight (m/s)
  oppPush: 0.012, oppDeep: 0.2,           // the most one pass moves the blade off the other's (m); past this depth it is not a contact
  brace: 0.12, braceZ: 2.5,               // the lead foot landing brakes the hips (s, extra damping)
  kick: 0.55,                             // a blow's recoil, as angular velocity on the thorax
  lead5: [1.3, 1.2, 1.0, 0.95, 0.95],     // outside a blow too, the hips and trunk settle faster than the arms
  lead: [0, 0, 0, 0, 0],                  // the program may run this far ahead of the clock per stage (s): the muscles' lag
  arc: 0.7,                               // share of joint travel (vs pose parameter) the chain profile runs on
  ff: 1, ffMax: 600,                      // acceleration feed-forward (share of Ieff * reference acceleration; cap rad/s^2)
  pelTilt: 0.32,                          // hip tilt limit (rad), pitch and roll, from standing on planted legs
  armCont: 1,                             // forearm and fist contacts with the torso (off: they block the cuts' arm paths; B1's solve clears the drawn arms)
  // 1: limitsForRefs never widens a cone past 01 JOINT_LIMITS. Off: those cones are measured from the
  // rig's rest pose and these from the guards' mean (q0), so the cap stood in the way of poses well
  // inside the real range and held the wrists up to 150 deg off the plan. Rig.clampJoints has the last word.
  hardCap: 0,
  limPad: 0.25,                           // a cone limit stays this far past the reference (rad)
  aim: 0.55, aimW: 0.09,                  // feedback toward the planned blade near impact (weight, s)
  // spin limits (0 = off). The sword's twist about its own grip axis is light
  // (I 0.012), and the wrist anchors sit WRIST_BACK off that axis: one big joint
  // correction could spin it a half turn in one substep, and the next frame the
  // blade is upside down in the fists. dRot caps one positional turn (rad), wMax
  // a body's angular speed (rad/s; strikes run at a p90 of ~42), swIy
  // the sword's twist inertia (kg m^2).
  dRot: 0.15, wMax: 60, swIy: 0.012,
};
const BODY_SWIVELS = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8];
const STAGE = ['pelvis', 'thorax', 'shoulder', 'elbow', 'wrist'];
if (typeof window !== 'undefined') window.__phys = PHYS;

// ---- small math (allocation-free) -------------------------------------------
const _pt = v3(), _pt2 = v3(), _pt3 = v3(), _pq = new T.Quaternion(), _pq2 = new T.Quaternion(), _pqi = new T.Quaternion();
function qLog(q, out) {
  let x = q.x, y = q.y, z = q.z, w = q.w;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.sqrt(x * x + y * y + z * z);
  if (s < 1e-9) return out.set(2 * x, 2 * y, 2 * z);
  const a = 2 * Math.atan2(s, w) / s;
  return out.set(x * a, y * a, z * a);
}
function qExp(v, out) {
  const a = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (a < 1e-9) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize();
  const s = Math.sin(a / 2) / a;
  return out.set(v.x * s, v.y * s, v.z * s, Math.cos(a / 2));
}
function rotBy(q, dx, dy, dz) { // q <- q + 1/2 [d,0] q, normalised
  const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  q.x += 0.5 * (dx * qw + dy * qz - dz * qy);
  q.y += 0.5 * (-dx * qz + dy * qw + dz * qx);
  q.z += 0.5 * (dx * qy - dy * qx + dz * qw);
  q.w += 0.5 * (-dx * qx - dy * qy - dz * qz);
  q.normalize();
}
// two-bone IK (elbows: s = -1 of ik2), allocation-free: upper/lower frames
const _ik = { d: v3(), dir: v3(), pp: v3(), E: v3(), Y1: v3(), Y2: v3(), Z: v3(), X: v3(), Z1: v3(), Z2: v3(), T2: v3() };
function ikArm(A, Tt, L1, L2, pole, qU, qL, Eout) {
  const k = _ik;
  k.d.subVectors(Tt, A);
  let dist = k.d.length();
  if (dist > 1e-6) k.dir.copy(k.d).divideScalar(dist); else k.dir.set(0, -1, 0);
  dist = clamp(dist, Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.9995);
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
  k.pp.copy(pole).addScaledVector(k.dir, -pole.dot(k.dir));
  if (k.pp.lengthSq() < 1e-8) k.pp.copy(Math.abs(k.dir.z) < 0.9 ? AZ : AX).addScaledVector(k.dir, -(Math.abs(k.dir.z) < 0.9 ? k.dir.z : k.dir.x));
  k.pp.normalize();
  k.E.copy(A).addScaledVector(k.dir, a).addScaledVector(k.pp, h);
  k.T2.copy(A).addScaledVector(k.dir, dist);
  k.Y1.subVectors(k.E, A).normalize(); k.Y2.subVectors(k.T2, k.E).normalize();
  k.Z.copy(k.pp).negate(); k.Z.addScaledVector(k.Y1, -k.Z.dot(k.Y1)).normalize();
  k.X.crossVectors(k.Y1, k.Z).normalize();
  k.Z1.crossVectors(k.X, k.Y1); k.Z2.crossVectors(k.X, k.Y2);
  qFromAxes(k.X, k.Y1, k.Z1, qU); qFromAxes(k.X, k.Y2, k.Z2, qL);
  if (Eout) Eout.copy(k.E);
}
// closest points between segments (allocation-free), parameters into out
function segParams(p1, d1, p2, d2, out) {
  _pt.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(_pt), c = d1.dot(_pt), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  out.s = s; out.t = t; return out;
}

// ---- rigid bodies -------------------------------------------------------------
class RB {
  constructor(name, m, I, com) {
    this.name = name; this.m = m; this.im = m > 0 ? 1 / m : 0;
    this.iI = v3(1 / Math.max(I[0], 0.003), 1 / Math.max(I[1], 0.003), 1 / Math.max(I[2], 0.003));
    this.com = v3(com[0], com[1], com[2]);           // centre of mass in the bone frame
    this.x = v3(); this.q = new T.Quaternion(); this.v = v3(); this.w = v3();
    this.px = v3(); this.pq = new T.Quaternion();
  }
  invI(vec, out) { // world inverse inertia times vec
    out.copy(vec).applyQuaternion(_pqi.copy(this.q).conjugate());
    out.x *= this.iI.x; out.y *= this.iI.y; out.z *= this.iI.z;
    return out.applyQuaternion(this.q);
  }
  setBone(p, q) { this.q.copy(q); this.x.copy(this.com).applyQuaternion(q).add(p); }
  origin(out) { return out.copy(this.com).applyQuaternion(this.q).negate().add(this.x); }
  toW(local, out) { return out.copy(local).applyQuaternion(this.q); }          // a local offset (rel. CoM) in world axes
  velAt(r, out) { return out.crossVectors(this.w, r).add(this.v); }
}
const _w1 = v3(), _w2 = v3();
function wPos(b, r, n) { if (!b) return 0; _w1.crossVectors(r, n); b.invI(_w1, _w2); return b.im + _w1.dot(_w2); }
function wRot(b, n) { if (!b) return 0; b.invI(n, _w2); return n.dot(_w2); }
function capRot(v) { const m = PHYS.dRot; if (m > 0) { const l = v.length(); if (l > m) v.multiplyScalar(m / l); } return v; }
function pushPos(b, r, n, dl) { // positional impulse dl along n at r
  if (!b) return;
  if (b.im) b.x.addScaledVector(n, dl * b.im);
  _w1.crossVectors(r, n).multiplyScalar(dl); b.invI(_w1, _w2); capRot(_w2); rotBy(b.q, _w2.x, _w2.y, _w2.z);
}
function pushRot(b, n, dl) { if (!b) return; _w1.copy(n).multiplyScalar(dl); b.invI(_w1, _w2); capRot(_w2); rotBy(b.q, _w2.x, _w2.y, _w2.z); }
function pushVel(b, r, J) { // velocity impulse J at r (r null: pure angular J)
  if (!b) return;
  if (r) { if (b.im) b.v.addScaledVector(J, b.im); _w1.crossVectors(r, J); b.invI(_w1, _w2); }
  else b.invI(J, _w2);
  b.w.add(_w2);
}

// a joint: anchors ra (on a, rel. CoM, local) and rb (on b); optional frame
// offsets pq/cq (the joint's parent/child frames are a.q*pq and b.q*cq)
class Joint {
  constructor(name, a, b, ra, rb, opts = {}) {
    this.name = name; this.a = a; this.b = b; this.ra = ra.clone(); this.rb = rb.clone();
    this.comp = 0; this.on = true; this.cq = null; this.ref = opts.ref || null; this.stage = opts.stage ?? -1;
    this.lim = opts.lim || null; this.drive = 1;
    this.raW = v3(); this.rbW = v3();
  }
  parentQ(out) { return this.a ? out.copy(this.a.q) : out.identity(); }
  childQ(out) { out.copy(this.b.q); if (this.cq) out.multiply(this.cq); return out; }
}

// ---- the kinetic chain program ----------------------------------------------
// Each stage j fires at T - D1[j] (action time), passes the impact key (path
// parameter k) at T with normalised speed r[j] (r < 1.5: its speed peaks
// before impact, it is braking as the next stage peaks; r >= 2: it is still
// accelerating, the whip), then runs out to the end key over D2, its speed
// falling to zero (eccentric). poseAt(sigma, out) gives the planned pose on the
// path, pre the pose a stage holds before it fires, post after it has run out.
const CHAIN = {
  cut: { D1: [0.44, 0.40, 0.31, 0.26, 0.21], r: [0.9, 1.3, 1.4, 1.6, 2.0], m2: 1.6, D2: [0.18, 0.5] },
  // a thrust is no whip: arms and wrists run together with the trunk (sync), so they only keep the point on
  // its line while the legs and the trunk push it. Fired late, as in a cut, the turning trunk dragged the
  // blade off the line and the wrists flicked it back at the end.
  thrust: { D1: [0.28, 0.26, 0.26, 0.26, 0.26], r: [1.4, 1.4, 1.4, 1.4, 1.4], m2: 1.4, D2: [0.1, 0.4], sync: true },
};
if (typeof window !== 'undefined') window.__chain = CHAIN;
class ChainProgram {
  constructor(spec, T, k, scale, poseAt, pre, post) {
    this.sync = !!spec.sync; this.T = T; this.k = k; this.poseAt = poseAt; this.pre = pre; this.post = post;
    this.st = spec.D1.map((d1, j) => {
      const D1 = d1 * scale, r = spec.r[j], vImp = k * r / D1;   // dsigma/dt at impact
      let D2 = clamp((1 - k) * spec.m2 / Math.max(vImp, 1e-3), spec.D2[0], spec.D2[1]);
      const m2 = clamp(vImp * D2 / Math.max(1 - k, 1e-3), 0, 3);
      return { start: T - D1, D1, r, D2, m2, end: T + D2 };
    });
    this.start = Math.min(...this.st.map((s) => s.start));
  }
  // {mode: 'pre'|'run'|'post', sig}
  // The profile runs on each stage's own joint travel, not on the pose
  // parameter: arc[j] maps sigma to the share of the stage's joint rotation done
  // by then (from IK of poses along the path), so the speed profile is the
  // joints' own and a stage peaks when its profile says, wherever the path's
  // geometry is steep. Set by the body on the first frame.
  setArc(tabs) { this.arc = this.sync ? tabs.map(() => null) : tabs; }   // sync: every stage at the same point of the path
  fwd(j, sg) { const A = this.arc && this.arc[j]; if (!A) return sg; const N = A.length - 1, x = clamp(sg, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return A[i] + (A[i + 1] - A[i]) * (x - i); }
  inv(j, p) {
    const A = this.arc && this.arc[j]; if (!A) return p;
    const N = A.length - 1; p = clamp(p, 0, 1);
    let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] <= p) lo = m; else hi = m; }
    const d = A[hi] - A[lo]; return (lo + (d > 1e-9 ? (p - A[lo]) / d : 0)) / N;
  }
  state(j, tau, out) {
    const S = this.st[j], k = this.fwd(j, this.k);
    if (tau < S.start) { out.mode = 'pre'; out.sig = 0; return out; }
    if (tau <= this.T) {
      const s = clamp((tau - S.start) / S.D1, 0, 1);
      out.mode = 'run'; out.sig = this.inv(j, k * (s * s * (3 - 2 * s) + S.r * s * s * (s - 1))); return out;
    }
    if (tau <= S.end) {
      const s = clamp((tau - this.T) / S.D2, 0, 1);
      out.mode = 'run'; out.sig = this.inv(j, k + (1 - k) * (S.m2 * (s * s * s - 2 * s * s + s) + (-2 * s * s * s + 3 * s * s))); return out;
    }
    out.mode = 'post'; out.sig = 1; return out;
  }
  // when each stage's reference speed peaks (s after its start), for tests
  peaks() { return this.st.map((S) => +(S.r < 1.5 ? S.start + S.D1 * (6 - 2 * S.r) / (12 - 6 * S.r) - this.T : 0).toFixed(3)); }
}

// ---- the body -------------------------------------------------------------------
const REF_KEYS = ['pel', 'tho', 'sh_l', 'sh_r', 'el_l', 'el_r', 'wr_l', 'wr_r'];
const REF_STAGE = { pel: 0, tho: 1, sh_l: 2, sh_r: 2, el_l: 3, el_r: 3, wr_l: 4, wr_r: 4 };
const KEY_B = ['cy', 'cp', 'cr', 'py', 'crouch', 'lean', 'sway', 'weight', 'nod', 'shrugL', 'shrugR', 'protL', 'protR'];
const newJ = () => { const o = { ok: false }; for (const k of REF_KEYS) o[k] = new T.Quaternion(); o.hand = { l: { p: v3(), q: new T.Quaternion() }, r: { p: v3(), q: new T.Quaternion() } }; o.free = { l: false, r: false }; return o; };

class UpperBody {
  constructor(f) {
    this.f = f; const rig = this.rig = f.rig, L = rig.L;
    const hs = 0.5 * rig.restP.spine_02.length();
    const B = this.B = {
      pel: new RB('pelvis', 0, [2.0, 2.6, 2.0], [0, 0, 0]),                       // pinned to the stance, turns freely
      tho: new RB('thorax', 25, [1.1, 0.8, 1.0], [0, 0.05, 0.01]),                // chest, head and armour
      ua_l: new RB('upperarm_l', 2.4, [0.012, 0.003, 0.012], [0, 0.45 * L.ua, 0]),
      fa_l: new RB('lowerarm_l', 1.6, [0.007, 0.003, 0.007], [0, 0.45 * L.la, 0]),
      ua_r: new RB('upperarm_r', 2.4, [0.012, 0.003, 0.012], [0, 0.45 * L.ua, 0]),
      fa_r: new RB('lowerarm_r', 1.6, [0.007, 0.003, 0.007], [0, 0.45 * L.la, 0]),
      sw: new RB('sword', 2.4, [0.16, PHYS.swIy, 0.16], [0, 0.032, 0]),               // 1.5 kg sword + both fists
    };
    this.list = [B.pel, B.tho, B.ua_l, B.fa_l, B.ua_r, B.fa_r, B.sw];
    this.dyn = this.list.filter((b) => b.im > 0);
    const rel = (b, p) => v3(p[0], p[1], p[2]).sub(b.com);
    // joints
    const J = this.J = {};
    J.pel = new Joint('pelvis', null, B.pel, v3(), v3(), { ref: 'pel', stage: 0 });
    J.pel.pos = false;
    J.spine = new Joint('spine', B.pel, B.tho, rel(B.pel, [0, rig.restP.spine_01.y + hs, 0]), rel(B.tho, [0, -hs, 0]),
      { ref: 'tho', stage: 1, lim: { type: 'cone', swing: 0.6, twist: 0.9, q0: new T.Quaternion() } });
    this.sideJ = {};
    for (const s of ['l', 'r']) {
      const ua = B['ua_' + s], fa = B['fa_' + s];
      const sh = J['sh_' + s] = new Joint('shoulder_' + s, B.tho, ua, v3(), rel(ua, [0, 0, 0]), { ref: 'sh_' + s, stage: 2, lim: { type: 'cone', swing: 2.2, twist: 2.0, q0: new T.Quaternion() } });
      const el = J['el_' + s] = new Joint('elbow_' + s, ua, fa, rel(ua, [0, L.ua, 0]), rel(fa, [0, 0, 0]), { ref: 'el_' + s, stage: 3, lim: { type: 'hinge', lo: 0, hi: 2.6 } });
      const wr = J['wr_' + s] = new Joint('wrist_' + s, fa, B.sw, rel(fa, [0, L.la, 0]), v3(), { ref: 'wr_' + s, stage: 4, lim: { type: 'cone', swing: 2.7, twist: 9, q0: new T.Quaternion() } });
      wr.cq = new T.Quaternion();
      this.sideJ[s] = { sh, el, wr };
    }
    this.joints = [J.spine, J.sh_l, J.el_l, J.wr_l, J.sh_r, J.el_r, J.wr_r];
    this.drives = [J.pel, J.spine, J.sh_l, J.sh_r, J.el_l, J.el_r, J.wr_l, J.wr_r];
    // references (joint space): q, w (rate, parent frame), qPrev, filter target qt
    this.ref = {};
    for (const k of REF_KEYS) this.ref[k] = { key: k, stage: REF_STAGE[k], q: new T.Quaternion(), w: v3(), qPrev: new T.Quaternion(), qt: new T.Quaternion(), mode: 'filter', ho: null, wt: v3(), qd: new T.Quaternion(), wl: v3(), a: v3(), aw: v3() };
    this.gain = { w: PHYS.tones.guard.w.slice(), z: PHYS.tones.guard.z.slice() };
    this.gripT = { l: 9, r: 9 };
    this.bk = {}; this.bv = {}; for (const k of KEY_B) { this.bk[k] = 0; this.bv[k] = 0; }
    this.clav = { l: { sh: 0, pr: 0 }, r: { sh: 0, pr: 0 } }; this.swv = { l: 0, r: 0 };
    this.Jf = newJ(); this.Jp = [newJ(), newJ(), newJ(), newJ(), newJ()]; this.Jx = newJ(); this.Jy = newJ();
    this.contacts = []; for (let i = 0; i < 40; i++) this.contacts.push({ b: null, o: null, r: v3(), n: v3(), s: v3(), nL: v3(), sL: v3(), rad: 0 });
    this.nC = 0;
    this.reset = true; this.brakeT = 0; this.lastImpulse = -9; this.oppT = -9;
    this.rootV = v3(); this.acc = v3(); this._cr = v3(); this.oppN = v3(0, 0, 1);
    this.stat = { cost: 0, n: 0 };
    // the elbow's bending sign and the limits' neutral frames
    const S = v3(0.19, 1.24, 0), qU = new T.Quaternion(), qL = new T.Quaternion();
    ikArm(S, v3(0.25, 1.0, 0.2), L.ua, L.la, v3(0.5, -1, -0.5), qU, qL);
    const Y1 = AY.clone().applyQuaternion(qU), Y2 = AY.clone().applyQuaternion(qL), X = AX.clone().applyQuaternion(qU);
    this.elbowSign = Math.sign(new T.Vector3().crossVectors(Y1, Y2).dot(X)) || 1;
    // the limits' neutral frames: the middle of the range the guards and blows
    // ask of each joint (measured over long duels), the cones around them wide
    // enough for every authored grip (the wrists' mostly stop flips)
    const N0 = { sh_l: [-0.6116, 0.1086, 0.7629, 0.1792], sh_r: [0.5601, 0.2182, 0.793, -0.0993], wr_l: [-0.6271, 0.0725, 0.6821, 0.3691], wr_r: [0.779, 0.0616, 0.5591, -0.2769] };
    for (const k in N0) J[k].lim.q0.fromArray(N0[k]).normalize();
    this.tmp = { p: v3(), q: new T.Quaternion(), q2: new T.Quaternion(), v: v3(), v2: v3(), e: new T.Euler(), st: { mode: '', sig: 0 }, hf: { p: v3(), q: new T.Quaternion() } };
  }
  // ---- geometry shared with the rig -------------------------------------------
  shoulderLocal(s, out) { // the shoulder in the spine_02 frame (origin), with the clavicle's shrug and protraction
    const rig = this.rig, sg = SIDE[s], c = this.clav[s];
    _pq.setFromAxisAngle(AZ, sg * c.sh).multiply(_pq2.setFromAxisAngle(AY, -sg * c.pr)).multiply(rig.restQ['clavicle_' + s]);
    return out.copy(rig.restP['upperarm_' + s]).applyQuaternion(_pq).add(rig.restP['clavicle_' + s]);
  }
  // trunk angles a pose's keys ask for (as the old solver input)
  trunk(b, out) {
    const f = this.f, hip = KIN.hip * b.cy, sy = f.stanceYaw || 0;
    out.pYaw = sy + b.py + hip; out.pPitch = 0.04 + b.cp * 0.25;
    out.cYaw = -sy * 0.7 + b.cy - hip; out.cPitch = b.cp + (f.breath || 0); out.cRoll = b.cr;
    return out;
  }
  // a pose -> joint targets. aim (0..1): the arms reach from the planned
  // thorax (0) or from where the thorax really is (1, they hold the line)
  ik(pose, aim, out) {
    const rig = this.rig, f = this.f, t = this._tr || (this._tr = {}), L = rig.L, B = this.B;
    this.trunk(pose.b, t);
    const pelP = f.P.pelvisP;
    qEuler(t.pYaw, t.pPitch, 0, out.pel).multiply(rig.rmQ.pelvis);
    const cP = this._cP || (this._cP = v3()), cQ = this._cQ || (this._cQ = new T.Quaternion());
    rig.chestFrame(pelP, t.pYaw, t.pPitch, 0, t.cYaw, t.cPitch, t.cRoll, cP, cQ);
    out.tho.copy(out.pel).conjugate().multiply(cQ);
    if (aim > 0) {
      const ao = B.tho.origin(this._ao || (this._ao = v3()));
      cP.lerp(ao, aim); cQ.slerp(B.tho.q, aim);
    }
    const ch = this._ch || (this._ch = { X: v3(), Y: v3(), Z: v3() });
    ch.X.copy(AX).applyQuaternion(cQ); ch.Y.copy(AY).applyQuaternion(cQ); ch.Z.copy(AZ).applyQuaternion(cQ);
    const S = this._S || (this._S = v3()), pole = this._pole || (this._pole = v3()), qU = this._qU || (this._qU = new T.Quaternion()), qL = this._qL || (this._qL = new T.Quaternion());
    // the shoulders, then the sword drawn in until each hand on it is within reach
    const SS = this._SS || (this._SS = { l: v3(), r: v3() });
    for (const s of ['l', 'r']) this.shoulderLocal(s, SS[s]).applyQuaternion(cQ).add(cP);
    const Hc = this._Hc || (this._Hc = v3()); Hc.copy(pose.H);
    {
      const ms = pose.master === 'l' ? 'l' : 'r', os = OTHER[ms], hf = this._rf || (this._rf = { p: v3(), q: new T.Quaternion() }), dv = this._rdv || (this._rdv = v3());
      const Lm = (L.ua + L.la) * 0.975, L0 = Lm * 0.82;
      for (let it = 0; it < 4; it++) {
        let moved = false;
        for (const sd of [ms, os]) {
          const sl = pose.slots[sd]; if (!sl || (sd === os && pose.handW[os] <= 0.5)) continue;
          slotFrame(Hc, pose.Q, sl, hf);
          const dd = hf.p.distanceTo(SS[sd]);
          if (dd > L0 + 1e-4) { const want = L0 + (Lm - L0) * Math.tanh((dd - L0) / (Lm - L0)); if (dd - want > 1e-4) { Hc.addScaledVector(dv.copy(hf.p).sub(SS[sd]), want / dd - 1); moved = true; } }
        }
        if (!moved) break;
      }
    }
    for (const s of ['l', 'r']) {
      const hf = out.hand[s], slot = pose.slots[s], w = pose.handW[s], free = pose.free[s];
      if (slot) slotFrame(Hc, pose.Q, slot, hf);
      if (free && (w < 0.999 || !slot)) {
        if (!slot || w <= 0.001) { hf.p.copy(free.p); hf.q.copy(free.q); } else { hf.p.lerp(free.p, 1 - w); hf.q.slerp(free.q, 1 - w); }
      }
      out.free[s] = !!(free && (w < 0.5 || !slot));
      S.copy(SS[s]);
      pole.copy(ch.Y).negate().addScaledVector(ch.X, 0.55 * SIDE[s]).addScaledVector(ch.Z, -0.5);
      // the elbow swivels about the shoulder-hand line to keep the arm off the armour
      const ax = this._sax || (this._sax = v3()); ax.subVectors(hf.p, S).normalize();
      if (this.searchSwivel) this.swivel(s, S, hf.p, pole, ax);
      pole.applyAxisAngle(ax, this.swv[s]);
      ikArm(S, hf.p, L.ua, L.la, pole, qU, qL);
      out['sh_' + s].copy(cQ).conjugate().multiply(qU);
      out['el_' + s].copy(qU).conjugate().multiply(qL);
      out['wr_' + s].copy(qL).conjugate().multiply(hf.q);
    }
    out.ok = true;
    return out;
  }
  swivel(s, S, H, pole0, ax) {
    const rig = this.rig, L = rig.L, E = this._se || (this._se = v3()), p = this._sp2 || (this._sp2 = v3()), pl = this._spl || (this._spl = v3());
    const qa = this._sqa || (this._sqa = new T.Quaternion()), qb = this._sqb || (this._sqb = new T.Quaternion());
    if (!rig.hull.length) return;
    let best = 0, bestC = Infinity;
    for (const ang of BODY_SWIVELS) {
      pl.copy(pole0).applyAxisAngle(ax, ang);
      ikArm(S, H, L.ua, L.la, pl, qa, qb, E);
      let c = 0.03 * Math.abs(ang) + 0.02 * Math.abs(ang - this.swv[s]);
      c += Math.max(0, 0.05 - rig.torsoSD(p.copy(S).lerp(E, 0.75)));
      c += 2 * Math.max(0, 0.052 - rig.torsoSD(E));
      c += 2 * Math.max(0, 0.048 - rig.torsoSD(p.copy(E).lerp(H, 0.5)));
      if (c < bestC - 1e-6) { bestC = c; best = ang; }
    }
    this.swv[s] += (best - this.swv[s]) * (1 - Math.exp(-8 * (this.swDt || 1 / 90)));
  }
  // ---- scalar keys (pelvis place, nod, shrug): critically damped ----------------
  keys(dt) {
    const f = this.f, D = f.drive, pr = D.prog, bk = this.bk, bv = this.bv;
    let src = f.poseEff.b, W = D.rate;
    if (pr) { const st = pr.state(0, f.action ? f.action.t : 0, this.tmp.st); if (st.mode === 'run') { src = pr.poseAt(st.sig, this._kp || (this._kp = new Pose())).b; W = 26; } else if (st.mode === 'pre') src = pr.pre.b; else src = pr.post.b; }
    if (this.reset) { for (const k of KEY_B) { bk[k] = src[k] || 0; bv[k] = 0; } return bk; }
    const n = 2, h = dt / n;
    for (const k of KEY_B) for (let i = 0; i < n; i++) { bv[k] += h * (W * W * ((src[k] || 0) - bk[k]) - 2 * W * bv[k]); bk[k] += h * bv[k]; }
    return bk;
  }
  // ---- references --------------------------------------------------------------
  updateRefs(dt) {
    const f = this.f, D = f.drive, pr = D.prog, tau = f.action ? f.action.t : 0, R = this.ref, st = this.tmp.st;
    // filter targets: the action's pose
    this.searchSwivel = !this.reset; this.swDt = dt;
    const Jf = this.ik(f.poseEff, this.reset ? 0 : D.aim, this.Jf);
    this.searchSwivel = false;
    if (pr && !pr.arc && PHYS.arc > 0) this.programArc(pr);
    let Jpre = null, Jpost = null;
    const run = [null, null, null, null, null];
    if (pr) for (let j = 0; j < 5; j++) {
      pr.state(j, tau + PHYS.lead[j], st);
      if (st.mode === 'run') run[j] = this.ik(pr.poseAt(st.sig, this._pp || (this._pp = new Pose())), 0, this.Jp[j]);
      else if (st.mode === 'pre') { Jpre = Jpre || this.ik(pr.pre, 0, this.Jx); run[j] = 'pre'; }
      else { Jpost = Jpost || this.ik(pr.post, D.aim, this.Jy); run[j] = 'post'; }
    }
    // feedback near impact: the arms steer toward the planned blade, from the real thorax
    let Jaim = null, aimW = 0;
    if (pr && pr.aimPose && PHYS.aim > 0) {
      const d = (tau - pr.T) / PHYS.aimW;
      aimW = PHYS.aim * Math.exp(-d * d);
      if (aimW > 0.02) Jaim = this.ik(pr.aimPose(tau + PHYS.lead[2], this._ap || (this._ap = new Pose())), 1, this._Ja || (this._Ja = newJ()));
    }
    this.aimNow = aimW;
    const W = D.rate, e = this.tmp.v, n = 2, h = dt / n;
    for (const k of REF_KEYS) {
      const r = R[k], j = r.stage, src = run[j];
      r.qPrev.copy(r.q);
      if (this.reset) { r.q.copy(Jf[k]); r.qPrev.copy(r.q); r.w.set(0, 0, 0); r.mode = 'filter'; continue; }
      if (src && src !== 'pre' && src !== 'post') {
        // program: the target itself, joined smoothly to where the filter was
        if (r.mode !== 'run') {
          const back = this.ik(pr.poseAt(pr.state(j, tau + PHYS.lead[j] - dt * f.ts, st).sig, this._pb || (this._pb = new Pose())), 0, this._Jb || (this._Jb = newJ()));
          const wp = qLog(_pq.copy(src[k]).multiply(_pqi.copy(back[k]).conjugate()), this.tmp.v2).divideScalar(Math.max(dt, 1e-4));
          r.ho = { r0: qLog(_pq.copy(r.q).multiply(_pqi.copy(src[k]).conjugate()), v3()), v0: r.w.clone().sub(wp), t: 0, D: 0.1 };
          r.mode = 'run';
        }
        const q = r.qd.copy(src[k]);
        if (Jaim && j >= 2) q.slerp(Jaim[k], aimW);
        if (r.ho) {
          const H = r.ho; H.t += dt; const s = clamp(H.t / H.D, 0, 1);
          if (s >= 1) r.ho = null;
          else {
            const h00 = 2 * s * s * s - 3 * s * s + 1, h10 = s * s * s - 2 * s * s + s;
            e.copy(H.r0).multiplyScalar(h00).addScaledVector(H.v0, h10 * H.D);
            q.premultiply(qExp(e, _pq));
          }
        }
        qLog(_pq.copy(q).multiply(_pqi.copy(r.q).conjugate()), r.w).divideScalar(Math.max(dt, 1e-4));
        if (r.w.length() > PHYS.maxRate * 1.6) r.w.setLength(PHYS.maxRate * 1.6);
        r.q.copy(q);
        continue;
      }
      // filter toward the target: critically damped, from wherever the reference is
      r.mode = 'filter'; r.ho = null;
      r.qt.copy(src === 'pre' ? Jpre[k] : src === 'post' ? Jpost[k] : Jf[k]);
      const Wk = (src === 'pre' ? (pr.preRate || W) : W) * PHYS.lead5[j];   // the body moves first, the arms follow it
      for (let i = 0; i < n; i++) {
        qLog(_pq.copy(r.qt).multiply(_pqi.copy(r.q).conjugate()), e);
        r.w.addScaledVector(e, h * Wk * Wk).addScaledVector(r.w, -2 * Wk * h);
        if (r.w.length() > PHYS.maxRate) r.w.setLength(PHYS.maxRate);
        r.q.premultiply(qExp(_pt3.copy(r.w).multiplyScalar(h), _pq)).normalize();
      }
    }
    // the free hands (no physical hand: they go where the reference sends them)
    this.freeHand = Jf.free; this.handT = Jf.hand;
    // the off arm follows the master: its targets reach for its slot on the
    // sword the master arm's references hold, so the closed loop never fights itself
    if (!this.reset) this.offFollow(dt);
    // the reference's angular acceleration: the muscle's feed-forward
    for (const k of REF_KEYS) {
      const r = R[k];
      if (this.reset) { r.a.set(0, 0, 0); r.wl.copy(r.w); continue; }
      r.a.subVectors(r.w, r.wl).divideScalar(Math.max(dt, 1e-4)); r.wl.copy(r.w);
      if (r.a.length() > PHYS.ffMax) r.a.setLength(PHYS.ffMax);
    }
    // muscle tone per stage
    const g = this.gain, kk = this.reset ? 1 : 1 - Math.exp(-PHYS.toneK * dt);
    for (let j = 0; j < 5; j++) {
      const tn = PHYS.tones[run[j] && run[j] !== 'pre' && run[j] !== 'post' ? 'strike' : run[j] === 'post' ? 'recover' : D.tone] || PHYS.tones.guard;
      g.w[j] += (tn.w[j] - g.w[j]) * kk; g.z[j] += (tn.z[j] - g.z[j]) * kk;
    }
  }
  // each stage's joint travel along the program's path (see ChainProgram.setArc),
  // mixed with the plain parameter so a stage that hardly moves stays even
  programArc(pr) {
    const N = 24, keys = [['pel'], ['tho'], ['sh_l', 'sh_r'], ['el_l', 'el_r'], ['wr_l', 'wr_r']];
    const pose = this._arcP || (this._arcP = new Pose()), J0 = this._arcA || (this._arcA = newJ()), J1 = this._arcB || (this._arcB = newJ());
    const tabs = keys.map(() => new Float32Array(N + 1));
    const ss = this.searchSwivel; this.searchSwivel = false;
    let prev = this.ik(pr.poseAt(0, pose), 0, J0), cur = J1;
    for (let i = 1; i <= N; i++) {
      cur = this.ik(pr.poseAt(i / N, pose), 0, cur === J0 ? J0 : J1);
      for (let j = 0; j < 5; j++) {
        let d = 0; for (const k of keys[j]) d += 2 * Math.acos(Math.min(1, Math.abs(prev[k].dot(cur[k]))));
        tabs[j][i] = tabs[j][i - 1] + d;
      }
      const t = prev; prev = cur; cur = t;
    }
    this.searchSwivel = ss;
    const m = PHYS.arc;
    for (const A of tabs) { const L = A[N]; for (let i = 0; i <= N; i++) A[i] = (1 - m) * i / N + m * (L > 1e-4 ? A[i] / L : i / N); }
    pr.setArc(tabs);
  }
  offFollow(dt) {
    const f = this.f, po = f.poseEff, ms = this.master, os = OTHER[ms], R = this.ref, rig = this.rig, L = rig.L;
    if (!po.slots[os] || (po.free[os] && po.handW[os] < 0.5)) return;
    const t = this._of || (this._of = { tq: new T.Quaternion(), tp: v3(), S: v3(), E: v3(), W: v3(), qU: new T.Quaternion(), qL: new T.Quaternion(), hq: new T.Quaternion(), sw: { p: v3(), q: new T.Quaternion() }, hf: { p: v3(), q: new T.Quaternion() }, pole: v3(), ax: v3(), X: v3(), Y: v3(), Z: v3() });
    // the reference thorax
    t.tq.copy(R.pel.q).multiply(R.tho.q);
    const sp = this.J.spine; t.tp.copy(sp.ra).add(this.B.pel.com).applyQuaternion(R.pel.q).add(f.P.pelvisP);   // spine pivot
    t.tp.add(_pt.set(0, -this.rig.restP.spine_02.length() * 0.5, 0).negate().applyQuaternion(t.tq));        // spine_02 origin
    // forward kinematics of the master arm
    this.shoulderLocal(ms, t.S).applyQuaternion(t.tq).add(t.tp);
    t.qU.copy(t.tq).multiply(R['sh_' + ms].q); t.E.set(0, L.ua, 0).applyQuaternion(t.qU).add(t.S);
    t.qL.copy(t.qU).multiply(R['el_' + ms].q); t.W.set(0, L.la, 0).applyQuaternion(t.qL).add(t.E);
    t.hq.copy(t.qL).multiply(R['wr_' + ms].q);
    swordFromSlot(t.W, t.hq, po.slots[ms], t.sw);
    slotFrame(t.sw.p, t.sw.q, po.slots[os], t.hf);
    // IK of the off arm onto it
    this.shoulderLocal(os, t.S).applyQuaternion(t.tq).add(t.tp);
    t.X.copy(AX).applyQuaternion(t.tq); t.Y.copy(AY).applyQuaternion(t.tq); t.Z.copy(AZ).applyQuaternion(t.tq);
    t.pole.copy(t.Y).negate().addScaledVector(t.X, 0.55 * SIDE[os]).addScaledVector(t.Z, -0.5);
    t.ax.subVectors(t.hf.p, t.S).normalize(); t.pole.applyAxisAngle(t.ax, this.swv[os]);
    ikArm(t.S, t.hf.p, L.ua, L.la, t.pole, t.qU, t.qL);
    const set = (k, q) => {
      const r = R[k];
      if (r.mode !== 'follow') { r.mode = 'follow'; }
      qLog(_pq.copy(q).multiply(_pqi.copy(r.qPrev).conjugate()), r.w).divideScalar(Math.max(dt, 1e-4));
      if (r.w.length() > PHYS.maxRate * 1.6) r.w.setLength(PHYS.maxRate * 1.6);
      r.q.copy(q);
    };
    set('sh_' + os, _pq2.copy(t.tq).conjugate().multiply(t.qU));
    set('el_' + os, _pq2.copy(t.qU).conjugate().multiply(t.qL));
    set('wr_' + os, _pq2.copy(t.qL).conjugate().multiply(t.hf.q));
  }
  // ---- placing the bodies straight on the reference ------------------------------
  snap() {
    const B = this.B, R = this.ref, f = this.f, p = this.tmp.p, q = this.tmp.q;
    B.pel.setBone(f.P.pelvisP, R.pel.q);
    q.copy(R.pel.q).multiply(R.tho.q);
    // thorax so its spine anchor meets the pelvis's
    this.anchorW(this.J.spine, 'a', p);
    B.tho.q.copy(q); B.tho.x.copy(this.J.spine.rb).applyQuaternion(q).negate().add(p);
    for (const s of ['l', 'r']) {
      const { sh, el, wr } = this.sideJ[s], ua = B['ua_' + s], fa = B['fa_' + s];
      this.place(sh, R['sh_' + s].q); this.place(el, R['el_' + s].q);
    }
    // the sword from the master fist
    const ms = this.master, wj = this.sideJ[ms].wr;
    this.anchorW(wj, 'a', p);
    q.copy(B['fa_' + ms].q).multiply(R['wr_' + ms].q).multiply(_pqi.copy(wj.cq).conjugate());
    B.sw.q.copy(q); B.sw.x.copy(wj.rb).applyQuaternion(q).negate().add(p);
    for (const b of this.list) { b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.px.copy(b.x); b.pq.copy(b.q); }
  }
  place(j, qrel) { // the child of j at relative rotation qrel, its anchor on the parent's
    const p = this.tmp.p; this.anchorW(j, 'a', p);
    j.b.q.copy(j.a.q).multiply(qrel); j.b.x.copy(j.rb).applyQuaternion(j.b.q).negate().add(p);
  }
  anchorW(j, side, out) { const b = side === 'a' ? j.a : j.b, r = side === 'a' ? j.ra : j.rb; return out.copy(r).applyQuaternion(b.q).add(b.x); }
  // ---- grips: anchors and stiffness from the slots ----------------------------------
  grips() {
    const f = this.f, po = f.poseEff, B = this.B;
    this.master = po.master === 'l' ? 'l' : 'r';
    for (const s of ['l', 'r']) {
      const wr = this.sideJ[s].wr, slot = po.slots[s] || GRIPS.normal[s === 'r' ? 'R' : 'L'];
      wr.rb.set(0, slot.y, -WRIST_BACK).sub(B.sw.com);
      wr.cq.copy(slot.rev ? Q_REVERSE : Q_NORMAL);
      const w = po.handW[s], free = !po.slots[s] || (po.free[s] && w < 0.5);
      if (wr.on && free || !wr.on && !free) this.gripT[s] = this.reset ? 9 : 0;   // letting go, or taking hold again
      wr.on = !free;
      // a hand that takes hold closes on the grip over a moment instead of being snatched to it
      const g = smooth(clamp(this.gripT[s] / PHYS.gripIn, 0, 1)); this.gripT[s] += this.swDt || 1 / 90;
      wr.comp = s === this.master ? 0 : 1 / (PHYS.offLin * Math.max(0.004, w * g * g));
      wr.drive = s === this.master ? 1 : PHYS.offAng * Math.max(0.05, g);
    }
  }
  // ---- contacts: found once a frame, kept as planes through the substeps -------------
  findContacts() {
    const rig = this.rig, B = this.B, M = PHYS.margin, C = this.contacts, p = v3(), n = v3(), c = v3();
    this.nC = 0;
    // a contact plane on the thorax (it moves with it, and takes the reaction) or on the still legs
    const tho = B.tho, iq = new T.Quaternion().copy(tho.q).conjugate();
    const add = (b, r, nn, s, rad, onTho, comp = 0) => {
      if (this.nC >= C.length) return; const o = C[this.nC++]; o.b = b; o.r.copy(r); o.rad = rad; o.o = onTho ? tho : null; o.comp = comp;
      if (onTho) { o.nL.copy(nn).applyQuaternion(iq); o.sL.copy(s).sub(tho.x).applyQuaternion(iq); } else { o.n.copy(nn); o.s.copy(s); }
    };
    const deep = -0.04;
    const sw = B.sw, rl = v3();
    // the blade against the torso, head and thighs
    const hc = v3(0, 0.08, 0).applyQuaternion(rig.mQ.head).add(rig.mP.head);
    for (let y = 0.1; y <= SW.tip + 1e-6; y += 0.1) {
      rl.set(0, Math.min(y, SW.tip - 0.01), 0).sub(sw.com); sw.toW(rl, p).add(sw.x);
      const r = PHYS.blade;
      if (rig.hull.length) { const sd = rig.torsoSD(p, n); if (sd < r + M && sd > deep) add(sw, rl, n, c.copy(p).addScaledVector(n, -sd), r, true); }
      const dh = p.distanceTo(hc);
      if (dh < SELF.head + r + M && dh > SELF.head * 0.6) { n.subVectors(p, hc).divideScalar(dh); add(sw, rl, n, c.copy(hc).addScaledVector(n, SELF.head), r, true); }
      for (const s of ['l', 'r']) {
        closestOnSeg(rig.mP['thigh_' + s], rig.mP['calf_' + s], p, c);
        const d = p.distanceTo(c);
        if (d < SELF.thigh + r + M && d > SELF.thigh * 0.5) { n.subVectors(p, c).divideScalar(d); add(sw, rl, n, c.addScaledVector(n, SELF.thigh), r); }
      }
    }
    if (!rig.hull.length || !PHYS.armCont) return;
    // arms and fists against the torso
    for (const s of ['l', 'r']) {
      const ua = B['ua_' + s], fa = B['fa_' + s], L = rig.L;
      for (const [b, y, rad] of [[fa, 0, PHYS.armR], [fa, 0.45 * L.la, PHYS.armR]]) {
        rl.set(0, y, 0).sub(b.com); b.toW(rl, p).add(b.x);
        const sd = rig.torsoSD(p, n); if (sd < rad + M && sd > deep) add(b, rl, n, c.copy(p).addScaledVector(n, -sd), rad, true, PHYS.armComp);
      }
      if (!this.sideJ[s].wr.on) continue;
      // the fist: a little along the hand from the wrist
      const wr = this.sideJ[s].wr;
      rl.set(0, 0.06, 0).applyQuaternion(wr.cq).add(wr.rb); sw.toW(rl, p).add(sw.x);
      const sd = rig.torsoSD(p, n); if (sd < PHYS.fist + M && sd > deep) add(sw, rl, n, c.copy(p).addScaledVector(n, -sd), PHYS.fist, true, PHYS.armComp);
    }
  }
  // ---- the opponent's blade (B2's bladeContact): no passing through -----------------
  oppBlade(h, i, n) {
    const f = this.f, o = f.opp, sw = this.B.sw;
    if (!o || !o.swordW || f.time - this.oppT > 0.15) return;
    const W = o.swordW, ob = this._ob || (this._ob = v3()), od = this._od || (this._od = v3()), ov = this._ov || (this._ov = v3());
    // the other blade in my model space, carried on along its velocity through my substeps
    const ahead = o.time === f.time ? 0 : 1;
    ov.subVectors(W.base, W.prevBase).multiplyScalar(ahead * (i + 1) / n);
    f.toModel(ob.copy(W.base).add(ov), ob); f.dirToModel(od.copy(W.dir), od).multiplyScalar(SW.tip);
    const mb = this._mb || (this._mb = v3()), md = this._md || (this._md = v3());
    mb.set(0, -sw.com.y, 0).applyQuaternion(sw.q).add(sw.x); md.set(0, SW.tip, 0).applyQuaternion(sw.q);
    const sp = segParams(mb, md, ob, od, this._sp || (this._sp = {}));
    const pm = _pt2.copy(mb).addScaledVector(md, sp.s), po = _pt3.copy(ob).addScaledVector(od, sp.t);
    const nn = this._nn || (this._nn = v3()); nn.subVectors(pm, po);
    let d = nn.length();
    if (d < 1e-6) { nn.copy(this.oppN); d = 0; } else nn.divideScalar(d);
    if (nn.dot(this.oppN) < -0.2) { nn.copy(this.oppN); d = -d; }   // passed through: push back the way it came
    let C = d - 2 * PHYS.blade;
    if (C >= 0 || d < -PHYS.oppDeep) return;   // far through: not a contact any more, do not fling it back
    C = Math.max(C, -2 * PHYS.oppPush);
    const r = this._or || (this._or = v3()); r.subVectors(pm, sw.x);
    const w = wPos(sw, r, nn);
    pushPos(sw, r, nn, -C * 0.5 / w);
  }
  // ---- one frame ---------------------------------------------------------------------
  step(dt) {
    const t0 = performance.now();
    const f = this.f, B = this.B, rig = this.rig, P = f.P;
    this.grips();
    if (this.reset) { for (const s of ['l', 'r']) this.shoulderLocal(s, this.sideJ[s].sh.ra).sub(this.B.tho.com); this.keys(dt); this.updateRefs(dt); this.snap(); this.reset = false; this.out(); return; }
    // the rig posed on the body as it stands, for the contact tests and the swivel
    this.out(); rig.solveTrunk(P);
    this.updateRefs(dt);
    // root acceleration (model space): the body is carried by a moving frame
    const rv = this._rv || (this._rv = v3()); f.dirToModel(f.rootVel, rv);
    this.acc.subVectors(rv, this.rootV).divideScalar(Math.max(dt, 1e-4)); this.rootV.copy(rv);
    if (this.acc.length() > PHYS.fictMax) this.acc.setLength(PHYS.fictMax);
    this.findContacts();
    this.limitsForRefs();
    const n = Math.max(1, Math.ceil(dt * PHYS.hz - 1e-6)), h = dt / n; this.h = h;
    const pel0 = this._p0 || (this._p0 = v3()); pel0.copy(B.pel.x);
    const pelT = this._p1 || (this._p1 = v3()); pelT.copy(B.pel.com).applyQuaternion(B.pel.q).add(P.pelvisP);
    const gy = -PHYS.g * (1 - PHYS.gComp);
    for (let i = 0; i < n; i++) {
      const u = (i + 1) / n;
      // integrate (spin capped first: blade impulses between frames and the joints'
      // velocities both feed it)
      for (const b of this.list) {
        if (PHYS.wMax > 0 && b.w.lengthSq() > PHYS.wMax * PHYS.wMax) b.w.setLength(PHYS.wMax);
        b.px.copy(b.x); b.pq.copy(b.q);
        if (b.im) { b.v.y += h * gy; b.v.addScaledVector(this.acc, -h * PHYS.fict); b.x.addScaledVector(b.v, h); }
        rotBy(b.q, b.w.x * h, b.w.y * h, b.w.z * h);
      }
      B.pel.x.lerpVectors(pel0, pelT, u);
      // muscles, then joints, limits and contacts
      for (const r of REF_KEYS) this.ref[r].qd.copy(this.ref[r].qPrev).slerp(this.ref[r].q, u);
      for (const j of this.drives) this.solveDrive(j, h);
      for (let it = 0; it < PHYS.iters; it++) {
        for (const j of this.joints) { this.solvePos(j, h); if (j.lim) this.solveLim(j); }
        for (let c = 0; c < this.nC; c++) this.solveContact(this.contacts[c]);
        this.oppBlade(h, i, n);
      }
      // velocities
      const hi = 1 / h;
      for (const b of this.list) {
        if (b.im) b.v.subVectors(b.x, b.px).multiplyScalar(hi);
        const dq = _pq.copy(b.q).multiply(_pqi.copy(b.pq).conjugate());
        b.w.set(dq.x, dq.y, dq.z).multiplyScalar((dq.w >= 0 ? 2 : -2) * hi);
      }
      B.pel.v.set(0, 0, 0); this.capSword();
      for (const j of this.drives) this.dampDrive(j, h);
      for (let c = 0; c < this.nC; c++) this.contactVel(this.contacts[c]);
    }
    this.brakeT -= dt;
    this.out();
    const ms = performance.now() - t0; this.stat.cost += ms; this.stat.n++;
  }
  // ---- constraint solvers ---------------------------------------------------------------
  solvePos(j, h) {
    if (!j.on) return;
    const a = j.a, b = j.b, ra = a.toW(j.ra, j.raW), rb = b.toW(j.rb, j.rbW);
    const d = _pt.copy(b.x).add(rb).sub(a.x).sub(ra), c = d.length();
    if (c < 1e-9) return;
    const nn = this._jn || (this._jn = v3()); nn.copy(d).divideScalar(c);
    const al = j.comp / (h * h), w = wPos(a, ra, nn) + wPos(b, rb, nn) + al;
    if (w <= 0) return;
    const dl = c / w;
    pushPos(a, ra, nn, dl); pushPos(b, rb, nn, -dl);
  }
  driveK(j) { const s = j.stage, w = this.gain.w[s]; return PHYS.Ieff[s] * w * w * j.drive; }
  solveDrive(j, h) {
    if (!j.on && j.stage === 4) return;
    const r = this.ref[j.ref], tq = this.tmp.q2;
    j.parentQ(tq).multiply(r.qd);                       // where the child frame should be
    const cq = j.childQ(this.tmp.q);
    const e = qLog(_pq.copy(tq).multiply(_pqi.copy(cq).conjugate()), this.tmp.v);
    const th = e.length(); if (th < 1e-7) return;
    const nn = e.divideScalar(th);
    const k = this.driveK(j); if (k <= 0) return;
    const al = 1 / (k * h * h), w = wRot(j.a, nn) + wRot(j.b, nn) + al;
    let dl = th / w; const lim = PHYS.tmax[j.stage] * h * h * j.drive;
    if (dl > lim) dl = lim;
    pushRot(j.b, nn, dl); pushRot(j.a, nn, -dl);
  }
  dampDrive(j, h) {
    if (!j.on && j.stage === 4) return;
    const s = j.stage, r = this.ref[j.ref];
    const wt = r.wt; j.parentQ(_pq); wt.copy(r.w).applyQuaternion(_pq);
    // feed-forward: the torque the reference's acceleration needs (inverse dynamics, lumped)
    if (PHYS.ff > 0) {
      const J = r.aw.copy(r.a).applyQuaternion(_pq).multiplyScalar(PHYS.ff * PHYS.Ieff[s] * j.drive * h);
      const jm = PHYS.tmax[s] * h * j.drive; if (J.length() > jm) J.setLength(jm);
      pushVel(j.b, null, J); if (j.a) { J.negate(); pushVel(j.a, null, J); }
    }
    if (j.a) wt.add(j.a.w);
    const dv = this.tmp.v.copy(j.b.w).sub(wt);
    const m = dv.length(); if (m < 1e-7) return;
    dv.divideScalar(m);
    let z = this.gain.z[s];
    if (s === 0 && this.brakeT > 0) z += PHYS.braceZ;
    const c = 2 * z * this.gain.w[s] * PHYS.Ieff[s] * j.drive;
    const w = wRot(j.a, dv) + wRot(j.b, dv);
    let J = Math.min(c * m * h, m / Math.max(w, 1e-9), PHYS.tmax[s] * h * (s === 0 && this.brakeT > 0 ? 3 : 1));
    _pt.copy(dv).multiplyScalar(-J); pushVel(j.b, null, _pt);
    if (j.a) { _pt.negate(); pushVel(j.a, null, _pt); }
  }
  solveLim(j) {
    const L = j.lim, a = j.a, b = j.b;
    if (L.type === 'hinge') {
      // the forearm turns only about the elbow's axis (X), within its range
      const Xa = _pt.copy(AX).applyQuaternion(a.q), Xb = _pt2.copy(AX).applyQuaternion(b.q);
      const ax = _pt3.crossVectors(Xb, Xa); const s = ax.length();
      if (s > 1e-6) { const ang = Math.asin(Math.min(1, s)); ax.divideScalar(s); const w = wRot(a, ax) + wRot(b, ax); const dl = ang / w; pushRot(b, ax, dl); pushRot(a, ax, -dl); }
      const Ya = _pt.copy(AY).applyQuaternion(a.q), Yb = _pt2.copy(AY).applyQuaternion(b.q), X = _pt3.copy(AX).applyQuaternion(a.q);
      const ang = this.elbowSign * Math.atan2(this._cr.crossVectors(Ya, Yb).dot(X), Ya.dot(Yb));
      const cl = clamp(ang, L.lo, L.hi);
      if (cl !== ang) { const d = (cl - ang) * this.elbowSign, w = wRot(a, X) + wRot(b, X), dl = d / w; pushRot(b, X, dl); pushRot(a, X, -dl); }
      return;
    }
    if (!j.on) return;
    // swing/twist about the joint's neutral frame (twist about the child's Y)
    const pq = j.parentQ(this.tmp.q2).multiply(L.q0), cq = j.childQ(this.tmp.q);
    const rel = _pq.copy(pq).conjugate().multiply(cq);
    if (rel.w < 0) { rel.x = -rel.x; rel.y = -rel.y; rel.z = -rel.z; rel.w = -rel.w; }
    const tl = Math.hypot(rel.y, rel.w), tw = 2 * Math.atan2(rel.y, rel.w);
    const LT = j.limT || L.twist, LS = j.limS || L.swing;
    if (Math.abs(tw) > LT && tl > 1e-6) {
      const d = (Math.sign(tw) * LT - tw), Y = _pt.copy(AY).applyQuaternion(cq), w = wRot(a, Y) + wRot(b, Y), dl = d / w;
      pushRot(b, Y, dl); pushRot(a, Y, -dl);
    }
    // swing: rel * twist^-1, measured as the child's Y off the neutral Y
    const Yn = _pt.copy(AY).applyQuaternion(pq), Yc = _pt2.copy(AY).applyQuaternion(j.childQ(this.tmp.q));
    const ax = _pt3.crossVectors(Yc, Yn), s = ax.length(), ang = Math.atan2(s, Yn.dot(Yc));
    if (ang > LS && s > 1e-6) { ax.divideScalar(s); const w = wRot(a, ax) + wRot(b, ax), dl = (ang - LS) / w; pushRot(b, ax, dl); pushRot(a, ax, -dl); }
  }
  // the cone limits are anatomical bounds on overshoot, not on the goal: an
  // authored pose that reaches past one widens it, so the limit never fights
  // the reference, only a swing carried beyond it
  limitsForRefs() {
    for (const j of this.joints) {
      const L = j.lim; if (!L || L.type !== 'cone' || !j.ref) continue;
      let sw = L.swing, tw = L.twist;
      for (const q of [this.ref[j.ref].q, this.ref[j.ref].qPrev]) {
        const rel = _pq.copy(L.q0).conjugate().multiply(q);
        if (rel.w < 0) { rel.x = -rel.x; rel.y = -rel.y; rel.z = -rel.z; rel.w = -rel.w; }
        tw = Math.max(tw, Math.abs(2 * Math.atan2(rel.y, rel.w)) + PHYS.limPad);
        const Yc = _pt.copy(AY).applyQuaternion(rel);
        sw = Math.max(sw, Math.acos(clamp(Yc.y, -1, 1)) + PHYS.limPad);
      }
      // ...but never past the hard anatomical maximum (01 JOINT_LIMITS, by the rig joint it stands for)
      const H = this.hardLim(j);
      if (H) { sw = Math.min(sw, H.swing); tw = Math.min(tw, H.twist); }
      j.limS = sw; j.limT = tw;
    }
  }
  // the hard maxima (rad) for a body joint: {swing, twist}; null when JOINT_LIMITS is off or absent
  hardLim(j) {
    if (typeof JOINT_LIMITS === 'undefined' || !JOINT_LIMITS.on || !PHYS.hardCap) return null;
    const c = this._hard || (this._hard = {});
    if (j.name in c) return c[j.name];
    const map = { spine: 'spine', shoulder_l: 'shoulder_l', shoulder_r: 'shoulder_r', wrist_l: 'wrist_l', wrist_r: 'wrist_r' };
    const t = JOINT_LIMITS.joints.find((x) => x.name === map[j.name]);
    return (c[j.name] = t ? { swing: t.cone * Math.PI / 180, twist: Math.max(-t.twist[0], t.twist[1]) * Math.PI / 180 } : null);
  }
  contactFrame(c) { // the plane now: on the thorax as it has moved, or fixed
    if (c.o) { c.n.copy(c.nL).applyQuaternion(c.o.q); c.s.copy(c.sL).applyQuaternion(c.o.q).add(c.o.x); }
  }
  solveContact(c) {
    this.contactFrame(c);
    const b = c.b, rw = b.toW(c.r, _pt2), p = _pt3.copy(b.x).add(rw);
    const C = _pt.subVectors(p, c.s).dot(c.n) - c.rad;
    if (C >= 0) return;
    const ro = this._ro || (this._ro = v3());
    let w = wPos(b, rw, c.n);
    if (c.o) { ro.subVectors(c.s, c.o.x); w += wPos(c.o, ro, c.n); }
    w += c.comp / (this.h * this.h);
    const dl = Math.min(-C, 0.01) / w;
    pushPos(b, rw, c.n, dl);
    if (c.o) { _pt.copy(c.n); pushPos(c.o, ro, _pt, -dl); }
  }
  contactVel(c) { // no bounce and a little friction along the surface
    this.contactFrame(c);
    const b = c.b, rw = b.toW(c.r, _pt2), p = _pt3.copy(b.x).add(rw);
    if (_pt.subVectors(p, c.s).dot(c.n) - c.rad > 0.004) return;
    const v = b.velAt(rw, this._cv || (this._cv = v3()));
    if (c.o) { const ro = this._ro2 || (this._ro2 = v3()); ro.subVectors(p, c.o.x); v.sub(c.o.velAt(ro, this._cv2 || (this._cv2 = v3()))); }
    const vn = v.dot(c.n);
    const J = this._cj || (this._cj = v3()); J.copy(v).addScaledVector(c.n, -vn).multiplyScalar(-0.3);
    if (vn < 0) J.addScaledVector(c.n, -vn);
    const nn = J.length(); if (nn < 1e-9) return;
    const dir = this._cd || (this._cd = v3()); dir.copy(J).divideScalar(nn);
    const w = wPos(b, rw, dir);
    J.copy(dir).multiplyScalar(nn / w);
    pushVel(b, rw, J);
  }
  // ---- impulses from outside -------------------------------------------------------------
  impulse(pM, JM) { // a blade impulse (model space, N s) on the sword, through it the arms
    // the point is taken on the blade's axis and the spin about that axis is left out: the
    // sword has next to no inertia there, and a hit a centimetre off centre spun it at 1000 rad/s
    const sw = this.B.sw, r = _pt2.subVectors(pM, sw.x), ax = this._iax || (this._iax = v3());
    ax.copy(AY).applyQuaternion(sw.q); r.copy(ax).multiplyScalar(_pt.subVectors(pM, sw.x).dot(ax));
    const w0 = this._iw || (this._iw = v3()); w0.copy(sw.w);
    pushVel(sw, r, JM);
    w0.subVectors(sw.w, w0); sw.w.addScaledVector(ax, -w0.dot(ax));
    this.capSword();
    this.lastImpulse = this.f.time;
  }
  // B2's positional correction (model space): move point pM of the blade by dM
  // now, as a rigid turn and shift about the grip split by the blade's
  // effective mass (M at the grip, I about it). The forearms go with the
  // sword, the upper arms half way; the joints take up the rest next step.
  // No velocity changes: x and its substep start move together.
  // the sword never turns or flies faster than a hard blow drives it (PHYS.swW, swV)
  capSword() {
    const sw = this.B.sw, ax = this._cax || (this._cax = v3()); ax.copy(AY).applyQuaternion(sw.q);
    const roll = sw.w.dot(ax), rc = clamp(roll, -PHYS.swRoll, PHYS.swRoll); if (rc !== roll) sw.w.addScaledVector(ax, rc - roll);
    const w = sw.w.length(); if (w > PHYS.swW) sw.w.multiplyScalar(PHYS.swW / w);
    const v = sw.v.length(); if (v > PHYS.swV) sw.v.multiplyScalar(PHYS.swV / v);
  }
  shift(pM, dM, M, I, gripM) {
    const L = dM.length(); if (L < 1e-6) return;
    const n = _pt.copy(dM).divideScalar(L), r = _pt2.subVectors(pM, gripM);
    const rn = _pt3.crossVectors(r, n), k = 1 / M + rn.lengthSq() / I;
    const Pm = L / k, d = this._sd || (this._sd = v3()), rot = this._sr || (this._sr = v3());
    d.copy(n).multiplyScalar(Pm / M); rot.copy(rn).multiplyScalar(Pm / I);
    const a = rot.length(), q = this._sq || (this._sq = new T.Quaternion());
    if (a > 1e-9) q.setFromAxisAngle(_pt.copy(rot).divideScalar(a), a); else q.set(0, 0, 0, 1);
    const B = this.B, o = this.tmp.p;
    for (const b of [B.sw, B.fa_l, B.fa_r]) {
      if (b === B.fa_l && !this.sideJ.l.wr.on) continue;
      if (b === B.fa_r && !this.sideJ.r.wr.on) continue;
      o.subVectors(b.x, gripM).applyQuaternion(q).add(gripM).add(d); b.x.copy(o); b.q.premultiply(q).normalize();
    }
    for (const b of [B.ua_l, B.ua_r]) b.x.addScaledVector(d, 0.5);
  }
  kick(axis, v) { // a blow's recoil, as angular velocity on the thorax (rad/s, the old spring units)
    const t = this.B.tho, a = _pt.copy(axis === 'yaw' ? AY : axis === 'pitch' ? AX : AZ).applyQuaternion(t.q);
    t.w.addScaledVector(a, v * PHYS.kick);
  }
  swordKick(v) { this.B.sw.v.y += v * 0.2; }
  brace() { this.brakeT = PHYS.brace; }
  // ---- output: the solver input ------------------------------------------------------------
  out() {
    const f = this.f, P = f.P, B = this.B, rig = this.rig, e = this.tmp.e, bk = this.bk;
    // pelvis angles
    _pq.copy(B.pel.q).multiply(_pqi.copy(rig.rmQ.pelvis).invert());
    e.setFromQuaternion(_pq, 'YXZ');
    // the hips' tilt is limited by the legs standing under them: a pelvis rolled
    // past this would lift a hip out of reach of its planted foot
    // (with the hip's range on, 01 HIP_ROM.pelTilt: a tilted pelvis is hip flexion over a planted
    // leg, so the trunk's lean is taken by the spine)
    const tl = HIP_ROM.on ? HIP_ROM.pelTilt : PHYS.pelTilt;
    if (!f.down && (Math.abs(e.x) > tl || Math.abs(e.z) > tl)) {
      e.x = clamp(e.x, -tl, tl); e.z = clamp(e.z, -tl, tl);
      B.pel.q.setFromEuler(e).multiply(rig.rmQ.pelvis); B.pel.w.multiplyScalar(0.5);
    }
    P.pelvisYaw = e.y; P.pelvisPitch = e.x; P.pelvisRoll = e.z;
    // chest angles that put the rig's spine_02 where the thorax is
    const ca = this.chestAngles(B.pel.q, B.tho.q, this._ca || (this._ca = { cy: 0, cp: 0, cr: 0 }));
    P.chestYaw = ca.cy; P.chestPitch = ca.cp; P.chestRoll = ca.cr;
    // clavicles: scapulohumeral rhythm, the shoulder girdle rising and reaching with the arm
    const tq = _pq2.copy(B.tho.q).conjugate(), br = f.breath || 0;
    for (const s of ['l', 'r']) {
      const u = _pt.copy(AY).applyQuaternion(B['ua_' + s].q).applyQuaternion(tq);
      const elev = Math.acos(clamp(-u.y, -1, 1)), c = this.clav[s];
      const wantSh = 0.3 * Math.max(0, elev - 1.25), wantPr = 0.35 * Math.max(0, u.z) * Math.min(1, elev / 1.2) + 0.15 * Math.max(0, -u.x * SIDE[s]);
      c.sh += (clamp(wantSh, 0, 0.35) - c.sh) * 0.15; c.pr += (clamp(wantPr, 0, 0.3) - c.pr) * 0.15;
    }
    P.shrugL = bk.shrugL + this.clav.l.sh + br * 0.6; P.shrugR = bk.shrugR + this.clav.r.sh + br * 0.6;
    P.protL = bk.protL + this.clav.l.pr; P.protR = bk.protR + this.clav.r.pr;
    // keep the shoulder anchors on the thorax where the rig will put them
    for (const s of ['l', 'r']) this.shoulderLocal(s, this.sideJ[s].sh.ra).sub(B.tho.com);
    this.outHands();
  }
  // the solver input for the sword and the hands, from the bodies as they are
  outHands() {
    const f = this.f, P = f.P, B = this.B, rig = this.rig;
    const po = f.poseEff, sw = B.sw;
    const H = this.swordH || (this.swordH = v3()), Q = this.swordQ || (this.swordQ = new T.Quaternion());
    Q.copy(sw.q); H.copy(sw.com).applyQuaternion(Q).negate().add(sw.x);
    P.master = this.master; P.slots = po.slots; P.handW.l = po.handW.l; P.handW.r = po.handW.r;
    for (const s of ['l', 'r']) {
      const hd = P.hand[s], wr = this.sideJ[s].wr;
      if (wr.on && po.slots[s]) slotFrame(H, Q, po.slots[s], hd);
      else {
        // a free hand: at the end of its physical forearm, turned as the reference asks
        const fa = B['fa_' + s]; hd.p.set(0, rig.L.la, 0).sub(fa.com).applyQuaternion(fa.q).add(fa.x);
        hd.q.copy(fa.q).multiply(this.ref['wr_' + s].q);
      }
      if (!wr.on && this.handT && po.free[s]) { hd.q.copy(this.handT[s].q); }
    }
    P.swordP.copy(H); P.swordQ.copy(Q);
  }
  chestAngles(qPel, qTho, out) {
    const rig = this.rig, e = this.tmp.e;
    const ip = _pqi.copy(qPel).conjugate();
    const M = _pq.copy(ip).multiply(qTho);
    e.setFromQuaternion(M, 'YXZ'); out.cy = e.y; out.cp = e.x; out.cr = e.z;
    const g = this._cg || (this._cg = new T.Quaternion()), err = this._ce || (this._ce = new T.Quaternion());
    for (let it = 0; it < 3; it++) {
      g.copy(rig.restQ.spine_01).multiply(qEuler(out.cy * 0.45, out.cp * 0.5, out.cr * 0.5, this._e1 || (this._e1 = new T.Quaternion())))
        .multiply(rig.restQ.spine_02).multiply(qEuler(out.cy * 0.55, out.cp * 0.5, out.cr * 0.5, this._e2 || (this._e2 = new T.Quaternion())));
      err.copy(M).multiply(g.invert());
      e.setFromQuaternion(err, 'YXZ');
      if (Math.abs(e.x) + Math.abs(e.y) + Math.abs(e.z) < 1e-5) break;
      out.cy += e.y; out.cp += e.x; out.cr += e.z;
    }
    return out;
  }
  // kinetic-chain readout for tests: each segment's angular speed (rad/s) and the tip's speed
  readout(out = {}) {
    const B = this.B, ms = this.master;
    out.pelvis = B.pel.w.length(); out.thorax = B.tho.w.length();
    // a limb's speed is how fast its long axis turns (its spin about that axis aside)
    const sw = (b) => { const ax = _pt.copy(AY).applyQuaternion(b.q); return _pt2.copy(b.w).addScaledVector(ax, -b.w.dot(ax)).length(); };
    out.upperarm = sw(B['ua_' + ms]); out.forearm = sw(B['fa_' + ms]); out.sword = sw(B.sw);
    out.spin = { upperarm: Math.abs(B['ua_' + ms].w.dot(_pt.copy(AY).applyQuaternion(B['ua_' + ms].q))), forearm: Math.abs(B['fa_' + ms].w.dot(_pt.copy(AY).applyQuaternion(B['fa_' + ms].q))) };
    const r = _pt.set(0, SW.tip, 0).sub(B.sw.com).applyQuaternion(B.sw.q);
    out.tip = B.sw.velAt(r, _pt2).length();
    return out;
  }
}
