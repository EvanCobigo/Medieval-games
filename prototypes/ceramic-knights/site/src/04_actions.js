// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 04 actions: every technique as a timed pose generator
// ============================================================================
// An action owns f.pose while it runs. this.t advances with the fighter's
// tempo. Combat reads: phase, active (can wound), part ('blade'|'hilt'|
// 'pommel'|'foot'), threat (what the opponent can read), power.
class Act {
  constructor(name) { this.name = name; this.t = 0; this.done = false; this.active = false; this.phase = 'start'; this.part = 'blade'; this.power = 1; this.cost = 0; }
  get sim() { return this.f.app.simT; }
  blend(target, u, e = easeIO) { this.f.pose.lerp(this.start, target, e(clamp(u, 0, 1))); }
}

// hand travelling between two slots on the sword (a regrip): free target arcs
// around the blade so the hand clears the crossguard
function regripPose(pose, hand, from, to, u) {
  const A = slotFrame(pose.H, pose.Q, from), B = slotFrame(pose.H, pose.Q, to);
  const e = easeIO(u);
  const out = AX.clone().applyQuaternion(pose.Q).multiplyScalar(hand === 'l' ? -1 : 1);
  const p = A.p.clone().lerp(B.p, e).addScaledVector(out, 0.08 * Math.sin(Math.PI * u)).addScaledVector(AY, 0.03 * Math.sin(Math.PI * u));
  pose.free[hand] = { p, q: A.q.clone().slerp(B.q, e) };
  pose.handW[hand] = u >= 1 ? 1 : 0;
  pose.slots[hand] = u >= 1 ? to : from;
}

// ---------------------------------------------------------------------------
// Cuts. The plan (a swing plane through the target, an impact time) is only
// the goal: the blow itself is a kinetic chain (ChainProgram, 03b). The step
// pushes off as the hips fire and lands with the blow; the hips turn first, the
// trunk follows and brakes, then the shoulder, the elbow, and the wrist snaps
// last. Each segment moves the physical body, so the blade's speed comes out
// of the chain. Afterwards the body brakes and settles back into its guard.
const CUT_END = { zorn: ['pflug', -1], ober: ['pflug', -1], scheitel: ['alber', 1], mittel: ['pflug', -1], unter: ['tag', -1], mord: ['pflug', 1] };
// a stopped weapon's rebound when no blade impulse came with the clash (N s)
const REBOUND = 3.2;
function reboundKick(f, dirM, power = 1) {
  if (!f.body || f.time - f.body.lastImpulse < 0.05) return;   // B2's contact already pushed it
  const sw = f.body.B.sw, p = v3(0, 0.45, 0).sub(sw.com).applyQuaternion(sw.q).add(sw.x);
  f.body.impulse(p, dirM.clone().normalize().multiplyScalar(REBOUND * clamp(power, 0.5, 1.4)));
}
// a landed blow (Combat.applyHit): the damage is done; the blade drives on until it
// meets the plate, where Combat.bodyContact (05b) stops it, throws it back and
// calls onBounce. k scales the kick by the blow's speed and power.
function bodyHitMark(act, pointW, nW, speed) {
  act.bodyHit = { t: act.sim, pW: pointW.clone(), nW: nW.clone(), k: clamp(speed / BODY_CONTACT.speed, 0.4, 1.4) * clamp(act.power, 0.5, 1.4) };
  act.bite = 0.09;
}
// the ready guard to return to
const readyGuard = (f, o = {}) => ({ name: o.endGuard || f.guard.name || 'pflug', s: o.endGuard ? (o.endS ?? f.guard.s ?? 1) : (f.guard.s || 1) });

class GuardShift extends Act {
  constructor(name, s, dur = 0.7) { super('guard'); this.g = name; this.s = s; this.dur = dur; }
  init() { this.target = guardPose(this.g, this.s); }
  update() {
    const D = this.f.drive; D.rate = clamp(5.5 / this.dur, 5, 12); D.tone = 'guard';
    this.f.pose.copy(this.target); this.phase = 'shift';
    if (this.t >= this.dur) { this.done = true; this.f.setGuard(this.g, this.s); }
  }
}

class Cut extends Act {
  constructor(kind, s, targetW, opts = {}) { super('cut'); this.kind = kind; this.s = s; this.targetW = targetW.clone(); this.opts = opts; this.part = kind === 'mord' ? 'hilt' : 'blade'; }
  init() {
    const f = this.f, c = CUTS[this.kind], o = this.opts;
    this.power = c.power;
    const fast = o.quick ? 0.55 : 1;
    this.tw = c.tw * fast * (o.windMul || 1) * (c.windK || 1); this.ts = c.ts; this.tr = o.tr || 0.6;
    this.oneHand = !!c.oneHand;
    const tm = f.toModel(this.targetW);
    const first = cutPlan(this.kind, this.s, tm);
    this.advance = o.noStep ? 0 : clamp(first.short + 0.05, 0, Math.min(o.maxStep ?? 0.62, f.distTo() - 0.9));
    if (this.advance < 0.06) this.advance = 0;
    const s = this.s;
    this.pass = this.advance > 0.22 && ((s > 0 && f.lead === 'l') || (s < 0 && f.lead === 'r'));
    const tm2 = tm.clone(); tm2.z -= this.advance;
    this.plan = cutPlan(this.kind, s, tm2, { th0: o.th0 });
    this.bImp = {};
    this.windPose = this.strikePose(this.plan.th0, new Pose());
    const ready = readyGuard(f, o);
    this.endName = ready.name; this.endS = ready.s;
    this.cost = 12 * c.power;
    // the chain: impact where the plan's path crosses the target
    const P = this.plan, k = (0 - P.th0) / (P.th1 - P.th0);
    this.T = this.tw + this.ts * 0.62;
    const poseAt = (sig, out) => this.strikePose(P.th0 + (P.th1 - P.th0) * sig, out);
    this.prog = new ChainProgram(CHAIN.cut, this.T, k, clamp(this.ts / 0.38, 0.8, 1.15), poseAt, this.windPose, poseAt(1, new Pose()));
    this.prog.preRate = clamp(5.5 / Math.max(0.2, this.prog.start), 7, 16);
    this.preBase = this.prog.preRate;
    this.prog.aimPose = (tau, out) => this.strikePose(cutTheta(P, (tau - this.tw) / this.ts), out);
    this.stepAt = Math.max(0, this.prog.start);
    // what the opponent can read: the blade's plane at impact, in world space
    const rootImpact = f.root.clone().addScaledVector(f.fwd(), this.advance);
    const save = f.root.clone(); f.root.copy(rootImpact);
    const hitPose = cutAt(P, -0.12, new Pose());
    const reachY = P.reverse ? -0.05 : 0.48;
    this.threat = {
      kind: this.kind, label: c.label, cut: true, attacker: f, s,
      targetW: this.targetW.clone(), zone: this.opts.zone || 'head',
      interceptW: f.toWorld(hitPose.point(reachY)), Dw: f.dirToWorld(P.Dc.clone()), mw: f.dirToWorld(P.m.clone()), nw: f.dirToWorld(P.n.clone()),
      impactAt: this.sim + this.T, startedAt: this.sim, power: c.power, feint: !!o.next,
    };
    f.root.copy(save);
  }
  // the planned pose at swing angle th (blade, grip and trunk); the wind-up
  // side hangs from the chest the trunk keys put it in
  strikePose(th, out) {
    const P = this.plan;
    cutAt(P, th, out);
    if (this.kind === 'mord') out.setGrip('murder'); else out.setGrip('normal');
    for (const k of BODY_KEYS) out.b[k] = 0;
    out.b.weight = 0.5;
    cutBody(P, th < 0 ? -(th / P.th0) : th / P.th1, out.b);
    carryPose(out, cutBody(P, 0, Object.assign(this.bImp, out.b)), th < 0 ? KIN.cutCarry : KIN.cutFollow);
    if (this.oneHand) this.freeLeft(out, 0);
    return out;
  }
  // one-handed cut: the left hand off the sword (handW.l = w), hanging relaxed
  // by the left hip, a little forward for balance
  freeLeft(out, w) {
    const F = this._fl || (this._fl = { p: v3(...ONE_HAND.p), q: new T.Quaternion().setFromUnitVectors(AY, v3(...ONE_HAND.down).normalize()) });
    out.free.l = F; out.handW.l = w;
    return out;
  }
  onClash(kind) { // stopped by a blade: the impulse throws it back, combat decides what follows
    if (this.phase !== 'strike' || this.stopped) return;
    this.stopped = kind; this.active = false; this.reboundAt = this.t;
    reboundKick(this.f, this.plan.m.clone().negate().add(v3(0, 0.3, -0.2)), this.power);
  }
  onHit() { this.bite = 0.09; }
  onBodyHit(pointW, nW, speed) { if (this.phase === 'strike' && !this.stopped) bodyHitMark(this, pointW, nW, speed); else this.onHit(); }
  onBounce() { if (!this.stopped) { this.stopped = 'body'; this.active = false; this.reboundAt = this.t; this.bite = 0; } }
  update(dt) {
    const f = this.f, P = this.plan, o = this.opts, D = f.drive;
    const t = this.t;
    if (!this.stepped && t >= this.stepAt && !this.stopped) {
      // push off as the hips fire; the foot lands with the blow
      this.stepped = true;
      if (this.advance > 0) {
        const dur = Math.max(0.12, this.T - t);
        f.lungeBy(this.advance, dur * 0.97);
        const rear = OTHER[f.lead];
        if (this.pass) f.forceStep(rear, dur * 1.05, rear);
        else f.forceStep(f.lead, dur);
      }
    }
    if (t < this.T + 0.5 && !this.stopped && t < this.tw + this.ts) { D.prog = this.prog; D.tone = 'guard'; D.aim = 0; D.rate = this.prog.preRate; }
    if (t < this.tw && !this.stopped) {
      this.phase = 'wind';
      this.committed = t > this.tw - 0.22;
      f.pose.copy(this.windPose);
      // ease into the draw: the rate climbs from the guard's over the first part
      // of the wind-up, so the arm starts back slowly instead of jumping
      const cw = CUTS[this.kind], rf = cw.windRamp || 0;
      if (rf > 0) { const ru = clamp(t / (this.tw * rf), 0, 1); this.prog.preRate = lerp(Math.min(5, this.preBase), this.preBase * (cw.windEnd || 1), ru * ru * (3 - 2 * ru)); }
      if (D.prog === this.prog) D.rate = this.prog.preRate;
      if (this.oneHand) this.freeLeft(f.pose, 1 - smooth(clamp(t / (this.tw * ONE_HAND.release), 0, 1)));
      return;
    }
    const t2 = t - this.tw;
    if (t2 < this.ts && !this.stopped) {
      this.phase = 'strike'; this.committed = true;
      if (!this.swung) { this.swung = true; f.app.fx && f.app.fx.onSwing && f.app.fx.onSwing(f, this); }
      if (this.bite > 0) { this.bite -= dt; this.tsMul = this.biteMul ?? 0.35; } else { this.tsMul = 1; this.biteMul = null; }
      const u = t2 / this.ts;
      const th = cutTheta(P, u);
      this.strikePose(th, f.pose);
      this.th = th;
      this.active = th > -1.35 && th < 0.75;
      // a feint breaks off early and turns into the real blow
      if (o.next && u > (o.feintAt || 0.28)) {
        this.done = true; this.active = false;
        const n = o.next;
        const real = new Cut(n.kind, n.s, n.targetW, { zone: n.zone, quick: true, windMul: 0.8, maxStep: 0.4 }); real.feintOf = this.kind; f.queue.unshift(real);
      }
      return;
    }
    // recovery (or rebound after a clash): brake and settle back into the guard
    this.active = false; this.tsMul = 1;
    if (!this.recStart) { this.recStart = true; this.phase = this.stopped ? 'rebound' : 'recover'; this.endPose = guardPose(this.endName, this.endS); this.t3 = 0; }
    this.t3 += dt * f.ts;
    f.pose.copy(this.endPose);
    // the rate runs up to the idle guard's (7) by the end: no step at the handoff
    const rr = clamp(this.t3 / this.tr, 0, 1);
    D.prog = null; D.tone = 'recover'; D.rate = lerp(this.stopped ? 4.5 : 5.5, 7, rr * rr); D.aim = 0.3;
    if (this.oneHand) { const g = clamp(this.t3 / (this.tr * ONE_HAND.regrip), 0, 1); if (g < 1) this.freeLeft(f.pose, smooth(g)); }
    if (this.kind === 'mord' && this.t3 / this.tr < 0.98) f.pose.setGrip('murder');
    if (this.t3 >= this.tr) { this.done = true; f.setGuard(this.endName, this.endS); f.maxSpeed = 0.9; }
  }
}

// ---------------------------------------------------------------------------
// Thrusts: the long point, to the body or the gaps in the armour. Chamber, then the chain drives the point: the step and
// hips, the trunk forward, the shoulder, and the elbow extends last.
class Thrust extends Act {
  constructor(kind, s, targetW, opts = {}) { super('thrust'); this.kind = kind; this.s = s; this.targetW = targetW.clone(); this.opts = opts; }
  init() {
    const f = this.f, o = this.opts;
    this.power = 0.85;
    const tm = f.toModel(this.targetW);
    let plan = thrustPlan(this.kind, this.s, tm);
    this.advance = o.noStep ? 0 : clamp(plan.short + 0.04, 0, Math.min(THRUST.step, f.distTo() - 0.85));
    if (this.advance < 0.05) this.advance = 0;
    tm.z -= this.advance;
    this.plan = thrustPlan(this.kind, this.s, tm);
    this.tc = o.chamberT ?? 0.27; this.te = 0.19; this.th = 0.10; this.tr = 0.42;   // was 0.36 / 0.24 / 0.12 / 0.55
    this.cost = 11;
    const P = this.plan, k = 0.8;
    const follow = P.ext.clone(); follow.H.addScaledVector(P.D, THRUST.past); follow.b.cp += 0.03;
    this.T = this.tc + this.te * 0.8;
    const pp = new Pose();
    const poseAt = (sig, out) => sig <= k ? out.lerp(P.chamber, P.ext, sig / k) : out.lerp(P.ext, follow, (sig - k) / (1 - k));
    this.prog = new ChainProgram(CHAIN.thrust, this.T, k, 1, poseAt, P.chamber, follow);
    this.prog.preRate = clamp(5.5 / Math.max(0.2, this.tc), 8, 16);
    this.prog.aimPose = (tau, out) => out.lerp(P.chamber, P.ext, easeOut(clamp((tau - this.tc) / this.te, 0, 1)));
    this.stepAt = Math.max(0, this.prog.start);
    const save = f.root.clone(); f.root.addScaledVector(f.fwd(), this.advance);
    const tipW = f.toWorld(this.plan.ext.point(SW.tip - 0.25));
    this.threat = { kind: this.kind, label: TECH_LABEL[this.kind], thrust: true, attacker: f, s: this.s, targetW: this.targetW.clone(), zone: o.zone || 'torso',
      interceptW: tipW, Dw: f.dirToWorld(this.plan.D.clone()), mw: f.dirToWorld(this.plan.D.clone()), nw: f.dirToWorld(orth(AY, this.plan.D)),
      impactAt: this.sim + this.T, startedAt: this.sim, power: this.power };
    f.root.copy(save);
  }
  onClash(kind) { if (this.phase === 'extend' && !this.stopped) { this.stopped = kind; this.active = false; reboundKick(this.f, this.plan.D.clone().negate().add(v3(0, 0.2, 0)), this.power); } }
  onHit() { this.bite = 0.08; }
  onBodyHit(pointW, nW, speed) { if (this.phase === 'extend' && !this.stopped) bodyHitMark(this, pointW, nW, speed); else this.onHit(); }
  onBounce() { if (!this.stopped) { this.stopped = 'body'; this.active = false; this.bite = 0; } }
  update(dt) {
    const f = this.f, t = this.t, P = this.plan, D = f.drive;
    if (!this.stepped && t >= this.stepAt && !this.stopped) {
      this.stepped = true;
      if (this.advance > 0) { const dur = Math.max(0.12, this.T - t);
        // the rear leg is still driving as the point lands; the lunge settles after it
        f.lungeBy(this.advance, dur, null, THRUST); f.forceStep(f.lead, dur); }
    }
    const t1 = t;
    this.committed = t1 > this.tc - 0.16;
    const t2 = t1 - this.tc;
    if (!this.stopped && t2 < this.te + this.th) { D.prog = this.prog; D.rate = this.prog.preRate; D.tone = 'guard'; D.aim = 0; }
    if (t1 < this.tc) { this.phase = 'chamber'; f.pose.copy(P.chamber); return; }
    if (t2 < this.te + this.th && !this.stopped) {
      this.phase = 'extend';
      if (!this.swung) { this.swung = true; f.app.fx && f.app.fx.onSwing && f.app.fx.onSwing(f, this); }
      this.tsMul = this.bite > 0 ? (this.biteMul ?? 0.3) : 1; this.bite -= dt; if (this.bite <= 0) this.biteMul = null;
      const u = clamp(t2 / this.te, 0, 1);
      f.pose.lerp(P.chamber, P.ext, easeOut(u));
      this.active = u > 0.25;
      return;
    }
    this.active = false; this.tsMul = 1;
    if (!this.rStart) { this.rStart = true; this.phase = this.stopped ? 'rebound' : 'recover'; this.t3 = 0; const g = readyGuard(f, this.opts); this.endG = g; this.endPose = guardPose(g.name, g.s); }
    this.t3 += dt * f.ts;
    f.pose.copy(this.endPose);
    D.prog = null; D.tone = 'recover'; D.rate = 5.5; D.aim = 0.3;
    if (this.t3 >= this.tr) { this.done = true; f.setGuard(this.endG.name, this.endG.s); f.maxSpeed = 0.9; }
  }
}

// ---------------------------------------------------------------------------
// Parry: put the forte across the line of the attack before it arrives.
class Parry extends Act {
  constructor(threat, opts = {}) { super('parry'); this.threat0 = threat; this.opts = opts; }
  init() {
    const f = this.f;
    this.err = this.opts.err || 0;
    this.level = this.opts.level || this.threat0.level || null;   // a parry follows its blow's level
    this.plan(this.threat0);
    this.cost = 5;
  }
  plan(th) {
    const f = this.f;
    this.th = th;
    let ip = th.interceptW ? th.interceptW.clone() : th.targetW.clone();
    if (this.err) ip.add(v3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(this.err));
    const im = f.toModel(ip);
    // keep the intercept in front of the defender
    im.z = Math.max(im.z, 0.32); im.y = clamp(im.y, 0.75, 1.75);
    // close attacks (pommel, kick) and a murder-stroke still winding carry no plane:
    // meet them across the line from the attacker
    const toMe = f.root.clone().sub(th.attacker.root).setY(0).normalize();
    const mw = th.mw || toMe, nw = th.nw || v3(0, 1, 0).cross(toMe).normalize();
    const n = f.dirToModel(nw.clone()), m = f.dirToModel(mw.clone());
    if (th.thrust) {
      // beat the point aside: blade crosses the thrust line, sweeping outward
      const D = orth(v3(-0.6 * th.s, 0.75, 0.2), f.dirToModel((th.Dw || mw).clone()));
      this.target = new Pose().setSword(im.clone().addScaledVector(D, -0.28), D, v3(th.s, 0, 0)).setGrip('normal');
    } else {
      this.target = parryPose(null, im, n, m, 1);
    }
    // the trunk turns to face the blow and steps its weight in under it, so the arms need not reach
    braceBody(this.target.b, clamp(im.x * 1.3, -0.45, 0.45), im.y);
    const left = Math.max(0.1, th.impactAt - this.sim);
    this.reach = clamp(left * 0.8, 0.12, 0.32);
    this.t = 0; this.start = f.pose.clone(); this.holdUntil = th.impactAt + 0.35;
  }
  update() {
    const f = this.f;
    const u = this.t / this.reach;
    f.pose.copy(this.target); const D = f.drive; D.rate = clamp(4.2 / this.reach, 10, 30); D.tone = 'block'; D.aim = 1;
    this.phase = u < 1 ? 'move' : 'hold';
    this.parrying = u > 0.45;
    if (this.sim > this.holdUntil || (this.th.attacker.action && this.th.attacker.action.threat !== this.th && this.sim > this.th.startedAt + 0.2 && !this.followed)) {
      // attack over (or changed: let the brain decide again)
      this.done = true;
    }
  }
}

// ---------------------------------------------------------------------------
// BLOCK: raise the sword across the line and hold it there. Raised early it
// is a solid block: the blow stops on the blade, but it costs stamina and
// pushes the blocker back, and a blocker out of stamina has the guard broken.
// Raised late, inside the last PARRY_WIN seconds before the blow lands, it is
// a parry: the blow is turned aside and the attacker is open to a riposte.
// With no blow read yet it is a high hanging cover on the guard side.
const PARRY_WIN = 0.12;
// Levels: every blow goes to the head, the body or the thighs, and a block covers
// one of them. A blow at another level passes the block (05_combat). A blow held
// at body level costs staminaMul times the block's stamina.
const BLOCK_LEVEL = { head: { staminaMul: 1 }, body: { staminaMul: 2 }, thigh: { staminaMul: 1 } };
// counters for tests: blows per level, blocks raised per level, guesses, outcomes
const LEVEL_LOG = { atk: { head: 0, body: 0, thigh: 0 }, blk: { head: 0, body: 0, thigh: 0 }, guess: { right: 0, wrong: 0, read: 0 },
  held: { head: 0, body: 0, thigh: 0 }, parried: { head: 0, body: 0, thigh: 0 }, passed: { head: 0, body: 0, thigh: 0 }, stamina: [] };
// the trunk behind a parry or a block: turned toward the blade, sunk on both legs, folded over a
// low blow and upright under a high one
function braceBody(b, cy, y) {
  b.cy = cy; b.cp = clamp(0.10 - 0.35 * (y - 1.15), -0.04, 0.24); b.cr = -0.12 * cy;
  b.crouch = clamp(0.10 - 0.08 * (y - 1.15), 0.08, 0.15); b.weight = 0.56; b.lean = 0.05;
}
// the block across one level, on side s (model space)
function blockLevelPose(level, s) {
  let t;
  if (level === 'head') t = parryPose(null, v3(-0.05 * s, 1.6, 0.4), v3(1, 0.1, 0), v3(0, -1, -0.2).normalize(), s);
  else if (level === 'body') t = parryPose(null, v3(0.1 * s, 1.15, 0.46), v3(0.2 * s, 1, 0).normalize(), v3(-s, 0, -0.2).normalize(), s);
  else { const D = v3(0.3 * s, -0.88, 0.36).normalize(); t = new Pose().setSword(v3(0.06 * s, 0.98, 0.4), D, orth(v3(-s, 0, 0.3), D)).setGrip('normal'); }
  braceBody(t.b, (level === 'head' ? 0.12 : 0.3) * s, level === 'head' ? 1.6 : level === 'body' ? 1.15 : 0.75);
  return t;
}
class Block extends Parry {
  constructor(threat = null, opts = {}) { super(threat, opts); this.name = 'block'; }
  init() {
    const f = this.f, o = this.opts;
    this.err = o.err || 0; this.cost = 3; this.blocks = 0;
    this.until = this.sim + (o.hold ?? 0.6);
    // the guessed level: the order's, else the knight's own choice
    this.level = o.level || (f.brain && f.brain.guessLevel ? f.brain.guessLevel(this.threat0) : (this.threat0 && this.threat0.level) || 'body');
    if (this.threat0) this.plan(this.threat0); else this.cover();
    this.delay = o.delay || 0;
    f.maxSpeed = 0.45; f.goal = null;
  }
  cover() {
    const f = this.f, s = f.guard.s || 1;
    this.th = null;
    this.target = parryPose(null, v3(-0.1 * s, 1.36, 0.42), v3(1, 0.15, 0), v3(0.2 * s, -1, -0.3).normalize(), s);
    braceBody(this.target.b, -0.12 * s, 1.36);
    if (this.level) this.target = blockLevelPose(this.level, s);
    this.reach = 0.26; this.t = 0; this.start = f.pose.clone(); this.holdUntil = Infinity;
  }
  plan(th) {
    super.plan(th);
    // a guess at another level (and every low block) is the level's own pose, on the blow's side
    if (this.level && (this.level === 'thigh' || this.level !== th.level)) this.target = blockLevelPose(this.level, th.s || this.f.guard.s || 1);
    this.raisedAt = null;
    this.until = Math.max(this.until || 0, th.impactAt + 0.3);
  }
  // re-aim at a new blow while still holding the block
  retarget(th, delay = 0, level = null) { this.delay = delay; this.t = 0; if (level) this.level = level; this.plan(th); }
  update() {
    const f = this.f;
    const D = f.drive; D.tone = 'block'; D.aim = 1;
    if (this.t < this.delay) { this.phase = 'wait'; this.parrying = false; f.pose.copy(this.start); D.rate = 8; return; }   // a late raise, for the parry
    const u = (this.t - this.delay) / this.reach;
    f.pose.copy(this.target); D.rate = clamp(4.2 / this.reach, 10, 30);
    this.phase = u < 1 ? 'raise' : 'block';
    this.parrying = u > 0.45;
    if (this.parrying && this.raisedAt === null) this.raisedAt = this.sim;
    const busyThreat = this.th && this.th.attacker.action && this.th.attacker.action.threat === this.th;
    if (this.sim > this.until && !busyThreat) { this.done = true; f.maxSpeed = 0.9; }
  }
  // was this block raised late enough to count as a parry?
  timed() { return this.th && this.raisedAt !== null && this.th.impactAt - this.raisedAt <= PARRY_WIN; }
  end() { this.f.maxSpeed = 0.9; }
}

// ---------------------------------------------------------------------------
// DODGE: a quick step straight back. A committed blow cannot follow, so it
// falls short, and the dodger can answer it (Nachreisen).
// ---------------------------------------------------------------------------
class Dodge extends Act { // step straight back out of measure
  constructor(dist = 0.6, guard = null, opts = {}) { super('dodge'); this.dist = dist; this.g = guard; this.opts = opts; }
  init() {
    const f = this.f;
    this.dur = this.opts.dur || 0.38; this.cost = 5; this.wait = this.opts.wait || 0;
    this.guardP = guardPose(this.g ? this.g[0] : f.guard.name, this.g ? this.g[1] : f.guard.s);
    // mid-step: hips back and low, chest leaning away, the sword drawn in
    this.back = this.guardP.clone();
    const b0 = Object.assign({}, this.back.b), gs = this.g ? this.g[1] : f.guard.s || 1;
    this.back.b.cp -= 0.24; this.back.b.crouch += 0.06; this.back.b.weight = 0.12; this.back.b.cy -= 0.26 * gs; this.back.b.lean = -0.05;
    carryPose(this.back, b0);   // the sword goes back because the chest does
  }
  go() {
    const f = this.f; this.going = true; this.start = f.pose.clone();
    // keep inside the rope
    let d = this.dist; let back = f.fwd().clone().negate();
    // step straight away from the blade that set off the dodge, even one from the next tile
    const aw = this.opts.away;
    if (aw && aw.app && f.app.origin && aw.app.origin) {
      const dd = v3(f.root.x - aw.root.x - (aw.app.origin.x - f.app.origin.x), 0, f.root.z - aw.root.z - (aw.app.origin.z - f.app.origin.z));
      if (dd.lengthSq() > 1e-4) back = dd.normalize();
    }
    for (let i = 0; i < 6 && f.root.clone().addScaledVector(back, d).length() > 4.9; i++) d *= 0.75;
    f.lungeBy(d, this.dur * 0.8, back);
    f.forceStep(OTHER[f.lead], this.dur * 0.5);
  }
  update() {
    const f = this.f;
    if (this.t < this.wait) { this.phase = 'ready'; f.pose.copy(this.guardP); return; }
    if (!this.going) this.go();
    const u = (this.t - this.wait) / this.dur;
    this.phase = 'dodge';
    f.pose.copy(u < 0.45 ? this.back : this.guardP);
    const D = f.drive; D.rate = u < 0.45 ? 10 : 7; D.tone = 'guard'; D.aim = 0.2;
    if (!this.stepped2 && u > 0.4) { this.stepped2 = true; f.forceStep(f.lead, this.dur * 0.45); }
    if (u >= 1) { this.done = true; f.maxSpeed = 0.9; if (this.g) f.setGuard(this.g[0], this.g[1]); }
  }
  end() { this.f.maxSpeed = 0.9; }
}

// ---------------------------------------------------------------------------
class Bind extends Act { // blades crossed: hold, press, feel
  constructor(contactW, other) { super('bind'); this.contactW = contactW.clone(); this.other = other; }
  init() { this.base = this.start.clone(); this.max = rr(1.0, 1.6); }
  update() {
    const f = this.f, t = this.t;
    f.pose.copy(this.base);
    const press = Math.sin(t * 9 + f.idx) * 0.012 + Math.sin(t * 3.1) * 0.01;
    // press into the other blade (B2's contact normal points toward this one):
    // the drive leans past the contact and the contact holds the blades apart
    const c = f.bladeContact, into = c ? c.normalW.clone().negate() : this.contactW.clone().sub(f.root).setY(0).normalize();
    if (c) this.into = into.clone(); else if (this.into) into.copy(this.into);
    f.pose.H.addScaledVector(f.dirToModel(into), 0.03 + press);
    f.pose.b.cp = this.base.b.cp + 0.10; f.pose.b.weight = 0.72; f.pose.b.lean = 0.06; f.pose.b.crouch = 0.12; f.pose.b.cy = this.base.b.cy + Math.sin(t * 3.1 + f.idx * 2) * 0.10;
    const D = f.drive; D.rate = 12; D.tone = 'block'; D.aim = 1;
    this.phase = 'bind';
    if (t > this.max) { this.done = true; f.queue.push(new Dodge(0.5)); }
  }
}

// ---------------------------------------------------------------------------
class Stagger extends Act {
  constructor(dirW, power = 1) { super('stagger'); this.dirW = dirW.clone().setY(0).normalize(); this.p = power; }
  init() {
    const f = this.f;
    f.push.addScaledVector(this.dirW, 1.6 * this.p);
    this.target = this.start.clone(); this.target.H.y -= 0.12 * this.p; this.target.H.z -= 0.05; this.target.b.cp = -0.20 * this.p; this.target.b.crouch = 0.10; this.target.b.weight = 0.2; this.target.b.cy += 0.2 * this.p * (f.guard.s || 1);
    this.dur = 0.35 + 0.35 * this.p; this.g = guardPose(f.guard.name, f.guard.s);
  }
  update() {
    const u = this.t / this.dur; this.phase = 'stagger';
    const D = this.f.drive;
    if (u < 0.35) { this.f.pose.copy(this.target); D.rate = 9; D.tone = 'limp'; } else { this.f.pose.copy(this.g); D.rate = 6; D.tone = 'recover'; }
    if (u >= 1) this.done = true;
  }
}

// ---------------------------------------------------------------------------
class Salute extends Act {
  constructor() { super('salute'); }
  init() { this.a = guardPose('salute', 1); this.b = guardPose('rest', 1); this.b.H.x -= 0.18; this.g = guardPose(this.f.guard.name, this.f.guard.s); }
  update() {
    const t = this.t, f = this.f;
    this.phase = 'salute'; f.drive.rate = 12;
    if (t < 0.9) this.blend(this.a, t / 0.9);
    else if (t < 1.8) { f.pose.copy(this.a); f.pose.b.nod = 0.25 * Math.sin(Math.PI * (t - 0.9) / 0.9); }
    else if (t < 2.4) f.pose.lerp(this.a, this.b, easeIO((t - 1.8) / 0.6));
    else if (t < 2.9) f.pose.copy(this.b);
    else if (t < 3.7) f.pose.lerp(this.b, this.g, easeIO((t - 2.9) / 0.8));
    else this.done = true;
  }
}

// ---------------------------------------------------------------------------
class Victory extends Act {
  constructor() { super('victory'); }
  init() { this.rest = guardPose('rest', 1); this.rest.H.x -= 0.1; this.sal = guardPose('salute', 1); }
  update() {
    const t = this.t, f = this.f;
    this.phase = 'victory'; f.drive.rate = 12;
    if (t < 1.0) this.blend(this.rest, t / 1.0);
    else if (t < 2.6) f.pose.copy(this.rest);
    else if (t < 3.4) f.pose.lerp(this.rest, this.sal, easeIO((t - 2.6) / 0.8));
    else if (t < 4.6) { f.pose.copy(this.sal); f.pose.b.nod = 0.2; }
    else if (t < 5.4) f.pose.lerp(this.sal, this.rest, easeIO((t - 4.6) / 0.8));
    else f.pose.copy(this.rest);
  }
}
