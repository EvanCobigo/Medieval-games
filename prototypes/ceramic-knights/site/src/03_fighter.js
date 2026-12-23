// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 03 fighter: stance, planted feet and steps, root motion, recoil, solver input
// ============================================================================
const SIDE = { l: 1, r: -1 };            // +X is the knight's left
const OTHER = { l: 'r', r: 'l' };
// ANKLE_Y, HIP_OFF, LEG_L, Y0: read from the rig (01 core)

class Spring { // damped angular spring for hit recoil
  constructor(k = 90, c = 13) { this.x = 0; this.v = 0; this.k = k; this.c = c; }
  kick(v) { this.v += v; }
  step(dt) { const a = -this.k * this.x - this.c * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; }
}

class Fighter {
  constructor(app, idx, scene3d) {
    this.app = app; this.idx = idx;
    this.side = idx ? 'vesper' : 'aurel';   // which end of the yard; the house (who it is) changes with the bout
    this.house = this.side; this.name = HOUSES[this.house].name; this.gold = {};
    this.group = scene3d; this.rig = new Rig(scene3d);
    this.root = v3(); this.yaw = 0; this.rootVel = v3(); this.goal = null; this.maxSpeed = 0.9; this.push = v3();
    this.lead = 'l';
    this.feet = {};
    for (const s of ['l', 'r']) this.feet[s] = { p: v3(), yaw: 0, pitch: 0, step: null, override: null, lastStep: -1 };
    this.stepCD = 0;
    this.pose = guardPose('pflug', 1);
    this.guard = { name: 'pflug', s: 1 };
    this.action = null; this.queue = [];
    this.time = 0; this.ts = 1;
    // a blow's recoil: the head on springs, the trunk and sword as impulses on the body
    const kick = (ax) => ({ kick: (v) => this.body && this.body.kick(ax, v), step: () => 0, x: 0 });
    this.rec = { yaw: kick('yaw'), pitch: kick('pitch'), roll: kick('roll'), head: new Spring(70, 10), headY: new Spring(70, 10), sw: { kick: (v) => this.body && this.body.swordKick(v), step: () => 0, x: 0 } };
    this.bladeContact = null;
    this.drive = { rate: 7, tone: 'guard', aim: 0.3, prog: null };
    this.pelvisY = this.rig.pelvisRestY; this.weight = 0.5; this.bob = 0;
    this.P = {
      pelvisP: v3(), pelvisYaw: 0, pelvisPitch: 0, pelvisRoll: 0, chestYaw: 0, chestPitch: 0, chestRoll: 0,
      look: v3(), nod: 0, headRoll: 0, shrugL: 0, shrugR: 0, protL: 0, protR: 0,
      hand: { l: { p: v3(), q: new T.Quaternion() }, r: { p: v3(), q: new T.Quaternion() } },
      master: 'r', slots: null, handW: { l: 1, r: 1 }, anchored: true, swordP: v3(), swordQ: new T.Quaternion(),
      foot: { l: { p: v3(), yaw: 0, pitch: 0 }, r: { p: v3(), yaw: 0, pitch: 0 } },
    };
    this.armorOffsets = {};
    this.lookW = v3(0, 1.25, 5);
    this.swordW = { base: v3(), dir: v3(1, 0, 0), edge: v3(), tip: v3(), prevBase: v3(), prevTip: v3(), prevDir: v3(1, 0, 0), prevEdge: v3(), q: new T.Quaternion() };
    this.trail = [];
    this._lax = v3();
  }
  // --- spaces ---------------------------------------------------------------
  fwd(out = v3()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  toModel(w, out = v3()) { const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); const x = w.x - this.root.x, z = w.z - this.root.z; return out.set(c * x + s * z, w.y + Y0, -s * x + c * z); }
  toWorld(m, out = v3()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return out.set(c * m.x + s * m.z + this.root.x, m.y - Y0, -s * m.x + c * m.z + this.root.z); }
  dirToWorld(m, out = v3()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return out.set(c * m.x + s * m.z, m.y, -s * m.x + c * m.z); }
  dirToModel(w, out = v3()) { const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return out.set(c * w.x + s * w.z, w.y, -s * w.x + c * w.z); }
  // how far the knight is turned away from the opponent (0 = squarely facing)
  flanked() { return this.flankAngle() > 0.6; }
  flankAngle() { if (!this.opp) return 0; const dx = this.opp.root.x - this.root.x, dz = this.opp.root.z - this.root.z; return Math.abs(angWrap(Math.atan2(dx, dz) - this.yaw)); }
  distTo() { return this.opp ? Math.hypot(this.opp.root.x - this.root.x, this.opp.root.z - this.root.z) : 9; }
  // --- placement --------------------------------------------------------------
  place(x, z, yaw, lead = 'l') {
    this.kinInit = false;
    this.root.set(x, 0, z); this.yaw = yaw; this.lead = lead; this.rootVel.set(0, 0, 0); this.goal = null; this.lunge = null; this.push.set(0, 0, 0);
    for (const s of ['l', 'r']) {
      const d = this.footDesired(s);
      this.toWorld(d.p, this.feet[s].p); this.feet[s].yaw = d.yaw + this.yaw; this.feet[s].step = null; this.feet[s].override = null;
    }
  }
  // the guard stance (model, m): lead / rear foot ahead of / behind the hips, their widths, the rear
  // foot's turn (rad). With the hip's range on, the narrower stance whose planted legs fit its cone
  // (a 0.41 m leg within 40 deg less the margin reaches ~0.2 m off from under the hip at standing height)
  stanceW() {
    if (this.stance) return this.stance;
    return HIP_ROM.on ? HIP_ROM.stance : (this._stance0 || (this._stance0 = { lead: 0.21, rear: 0.25, wl: 0.10, wr: 0.12, turn: 0.95 }));
  }
  footDesired(s) {
    const st = this.stanceW(), isLead = s === this.lead;
    const p = v3(SIDE[s] * (isLead ? st.wl : st.wr), ANKLE_Y, isLead ? st.lead : -st.rear);
    const yaw = isLead ? -SIDE[s] * 0.12 : SIDE[s] * st.turn;
    return { p, yaw };
  }
  // --- ground friction -------------------------------------------------------
  // A planted foot is held by static friction: it never slides. Two rules keep
  // that true: the hips may not travel past where the planted legs can reach
  // (reachClamp, in build), and a leg pulled close to full stretch breaks
  // contact with a quick recovery step instead of being dragged (in updateFeet).
  legReach(s, pelY) {
    // horizontal reach of the hip from planted foot s at the current hip height
    // (build() has already lowered the hips as far as the stance lets them)
    const f = this.feet[s], L = LEG_L * FOOT_GRIP.reach;
    const dy = Math.max(0, (pelY ?? this.pelvisY) + HIP_OFF[s].y - (f.p.y + Y0));
    const R = Math.sqrt(Math.max(0.0025, L * L - dy * dy));
    // the hip's range (01 HIP_ROM): the hip-ankle line within the cone, less a margin for the knee's bend
    return HIP_ROM.on ? Math.min(R, Math.max(0.05, dy * Math.tan((HIP_ROM.cone - HIP_ROM.reachMargin) * Math.PI / 180))) : R;
  }
  // the most the hips can ever reach from a foot: legs at full stretch with the hips at their lowest
  legReachMax() { const L = LEG_L * FOOT_GRIP.reach; return Math.sqrt(L * L - FOOT_GRIP.minDrop * FOOT_GRIP.minDrop); }
  hipModel(s, out) {
    const yaw = (this.P.pelvisYaw || 0), c = Math.cos(yaw), sn = Math.sin(yaw), h = HIP_OFF[s];
    return out.set(this.P.pelvisP.x + c * h.x + sn * h.z, 0, this.P.pelvisP.z - sn * h.x + c * h.z);
  }
  legStretch(s) {
    const f = this.feet[s]; if (f.step || f.override || !this.kinInit) return 0;
    const hip = this.hipModel(s, this._hipM || (this._hipM = v3())), fm = this.toModel(f.p, this._ftM || (this._ftM = v3()));
    // with the hip's range on, the reach at the hips' height now (lower hips reach less within the cone)
    return Math.hypot(hip.x - fm.x, hip.z - fm.z) / (HIP_ROM.on ? this.legReach(s) : this.legReachMax());
  }
  // --- steps ----------------------------------------------------------------
  startStep(s, dur, lift, target, yawW) {
    const f = this.feet[s];
    f.step = { from: f.p.clone(), to: target, yaw0: f.yaw, yaw1: yawW, t: 0, dur, lift };
    f.lastStep = this.time; this.stepCD = dur * 0.55;
    this.app.fx && this.app.fx.onStepStart && this.app.fx.onStepStart(this, s);
  }
  forceStep(s, dur = 0.32, leadAfter = null) {
    // step foot s to where the stance wants it once the root reaches its goal
    if (leadAfter) this.lead = leadAfter;
    const f = this.feet[s];
    if (f.override) return;
    let rootEnd = this.lunge ? this.lunge.from.clone().addScaledVector(this.lunge.dir, this.lunge.dist) : this.goal ? this.goal.clone() : this.root.clone().addScaledVector(this.rootVel, dur * 0.8);
    // a far walking goal is not where the root will be when this step lands: look only as far ahead
    // as the root can walk in the step (a 40 m goal sent the foot, and the hips after it, 40 m)
    if (!this.lunge && this.goal) { const ahead = rootEnd.sub(this.root).setY(0), lim = this.maxSpeed * dur * 0.8; if (ahead.length() > lim) ahead.setLength(lim); rootEnd = ahead.add(this.root); }
    const d = this.footDesired(s);
    const save = this.root.clone(); this.root.copy(rootEnd);
    const target = this.toWorld(d.p); this.root.copy(save);
    const dist = target.distanceTo(f.p);
    this.startStep(s, dur, 0.035 + 0.05 * Math.min(1, dist / 0.5), target, d.yaw + this.yaw);
    f.step.fast = true;
  }
  // how far along its path a stepping foot is at u (0..1)
  stepEase(st, u) { return st.fast ? 1 - Math.pow(1 - u, 2.2) * (1 - u * 0.6) : easeIO(u); }
  updateFeet(dt) {
    this.stepCD -= dt;
    let stepping = false;
    for (const s of ['l', 'r']) {
      const f = this.feet[s];
      if (f.step) {
        const st = f.step; st.t += dt / st.dur; stepping = true;
        // the target keeps tracking the stance so long steps land where they should
        const u = clamp(st.t, 0, 1), e = this.stepEase(st, u);
        f.p.lerpVectors(st.from, st.to, e); f.p.y = ankleW() + st.lift * Math.sin(Math.PI * Math.min(1, u * 1.08));
        f.yaw = st.yaw0 + angWrap(st.yaw1 - st.yaw0) * e;
        // toe-off (toes down, +pitch) then toes up before the heel lands
        f.pitch = u < 0.45 ? 0.32 * Math.sin(Math.PI * u / 0.45) : -0.22 * Math.sin(Math.PI * (u - 0.45) / 0.55);
        if (st.t >= 1) { if (st.fast && this.body && this.action && (this.action.phase === 'strike' || this.action.phase === 'extend')) this.body.brace(); f.step = null; f.p.y = ankleW(); f.pitch = 0; this.app.fx && this.app.fx.onStepLand && this.app.fx.onStepLand(this, s, st.to.distanceTo(st.from)); }
      }
    }
    // friction gives way to a step: a planted leg near full stretch steps at once
    if (!this.noAutoStep) for (const s of ['l', 'r']) {
      const f = this.feet[s];
      if (f.step || f.override || this.feet[OTHER[s]].step && this.feet[OTHER[s]].step.t < 0.35) continue;
      if (this.legStretch(s) <= FOOT_GRIP.stepAt) continue;
      // only if stepping helps: the stance spot (where the root is headed) is not where the foot already is
      const d = this.footDesired(s), w = this.toWorld(d.p, this._fdW || (this._fdW = v3()));
      if (Math.hypot(w.x - f.p.x, w.z - f.p.z) < 0.05) continue;
      this.forceStep(s, FOOT_GRIP.dur / Math.max(0.8, this.ts)); f.step.recover = true; stepping = true;
    }
    if (stepping || this.stepCD > 0 || this.noAutoStep) return;
    // auto-step the foot furthest from where the stance wants it
    let best = null, bestErr = 0;
    const pred = this.root.clone().addScaledVector(this.rootVel, 0.22);
    for (const s of ['l', 'r']) {
      const f = this.feet[s];
      if (f.override) continue;
      const d = this.footDesired(s);
      const save = this.root.clone(); this.root.copy(pred);
      const w = this.toWorld(d.p); this.root.copy(save);
      const err = Math.hypot(w.x - f.p.x, w.z - f.p.z) + 0.16 * Math.abs(angWrap(d.yaw + this.yaw - f.yaw));
      if (err > bestErr) { bestErr = err; best = { s, w, yaw: d.yaw + this.yaw }; }
    }
    const thresh = this.rootVel.length() > 0.15 ? 0.07 : 0.11;
    if (best && bestErr > thresh) {
      const dist = Math.hypot(best.w.x - this.feet[best.s].p.x, best.w.z - this.feet[best.s].p.z);
      const dur = (0.24 + 0.16 * Math.min(1, dist / 0.5)) / Math.max(0.7, this.ts);
      // land slightly ahead of the moving root
      best.w.addScaledVector(this.rootVel, dur * 0.4);
      this.startStep(best.s, dur, 0.03 + 0.05 * Math.min(1, dist / 0.45), best.w, best.yaw);
    }
  }
  // --- root motion and facing -------------------------------------------------
  // a scripted advance that lands exactly when the blow does
  // through {carry, share, run}: a lunge that is still moving after dur (share of dist done by then, at
  // carry x its mean speed) and runs out over about run s; without it, it starts and stops at rest
  lungeBy(dist, dur, dir = null, through = null) {
    this.lunge = { from: this.root.clone(), dir: (dir || this.fwd()).clone(), dist, t: 0, dur: Math.max(0.05, dur), th: through };
    this.goal = null;
  }
  updateRoot(dt) {
    // a nudge queued by the pair (Pair.separate) since the last build: taken here,
    // before build, so the rig and the root never disagree within a frame
    const nu = this.rootNudge;
    if (nu && (nu.x || nu.z)) { this.root.x += nu.x; this.root.z += nu.z; if (this.lunge) this.lunge.from.add(nu); nu.set(0, 0, 0); }
    if (this.lunge) {
      const L = this.lunge; L.t += dt * this.ts;
      let u = clamp(L.t / L.dur, 0, 1), e = 0.5 - 0.5 * Math.cos(Math.PI * u);
      if (L.th) {   // two cubics that meet with the same speed
        const k = L.th.share, r = L.th.carry, run = Math.max(0.05, L.th.run);
        if (L.t < L.dur) { e = k * (u * u * (3 - 2 * u) + r * u * u * (u - 1)); u = 0; }
        else { u = clamp((L.t - L.dur) / run, 0, 1); const m = Math.min(3, k * r / L.dur * run / (1 - k)); e = k + (1 - k) * (m * (u * u * u - 2 * u * u + u) + u * u * (3 - 2 * u)); }
      }
      const prev = this.root.clone();
      this.root.copy(L.from).addScaledVector(L.dir, L.dist * e).addScaledVector(this.push, 0);
      this.rootVel.copy(this.root).sub(prev).divideScalar(Math.max(dt, 1e-4));
      if (u >= 1) { this.lunge = null; this.rootVel.multiplyScalar(0.3); }
      this.root.addScaledVector(this.push, dt); this.push.multiplyScalar(Math.exp(-5 * dt));
      this.faceOpp(dt);
      return;
    }
    let want = v3();
    if (this.goal) {
      const to = this.goal.clone().sub(this.root); to.y = 0;
      const d = to.length();
      if (d > 0.005) want.copy(to).multiplyScalar(Math.min(this.maxSpeed, d * 4.5) / d);
      else this.goal = null;
    }
    this.rootVel.x = damp(this.rootVel.x, want.x, 7, dt); this.rootVel.z = damp(this.rootVel.z, want.z, 7, dt);
    this.root.addScaledVector(this.rootVel, dt).addScaledVector(this.push, dt);
    this.push.multiplyScalar(Math.exp(-5 * dt));
    // keep inside the lists
    const r = Math.hypot(this.root.x, this.root.z), R = 5.2;
    if (r > R) { this.root.x *= R / r; this.root.z *= R / r; }
    this.faceOpp(dt);
  }
  faceOpp(dt) {
    if (this.opp && !this.lockYaw) {
      const dx = this.opp.root.x - this.root.x, dz = this.opp.root.z - this.root.z;
      const want = Math.atan2(dx, dz) + (this.yawBias || 0);
      const dy = angWrap(want - this.yaw);
      // a committed blow cannot chase a target that steps away
      const a = this.action;
      const rate = 2.2 * (a && a.committed ? 0.3 : 1);
      this.yaw += clamp(dy, -rate * dt, rate * dt) * (Math.abs(dy) > 0.02 ? 1 : 0.5);
    }
  }
  // --- solver input -----------------------------------------------------------
  // The feet, stance and pelvis place stay kinematic; everything above the hips
  // is the physical body (03b UpperBody), driven toward the action's reference.
  build(dt) {
    const P = this.P, rig = this.rig;
    const body = this.body || (this.body = new UpperBody(this));
    if (!this.kinInit) body.reset = true;
    const fm = {};
    for (const s of ['l', 'r']) {
      const f = this.feet[s];
      if (f.override) { fm[s] = { p: f.override.p.clone(), yaw: f.override.yaw, pitch: f.override.pitch || 0, kneel: f.override.kneel, air: f.override.air }; continue; }
      fm[s] = { p: this.toModel(f.p), yaw: angWrap(f.yaw - this.yaw), pitch: f.pitch, swing: f.step ? smooth(f.step.t / 0.25) * (1 - smooth((f.step.t - 0.55) / 0.35)) : 0 };
    }
    // stance twist from the feet: the hips square off between them
    const v = fm.l.p.clone().sub(fm.r.p);
    this.stanceYaw = clamp(-Math.atan2(v.z, Math.max(0.05, v.x)) * 0.42, -0.6, 0.6);
    // breathing and idle life
    const t = this.time, tired = 1 - this.stamina / 100;
    this.breath = Math.sin(t * (1.6 + 1.6 * tired)) * (0.012 + 0.03 * tired);
    // the reference pose: an abrupt change of slot becomes a short regrip; if
    // the anchoring hand is the one moving, the other hand holds the sword meanwhile
    let po = this.pose;
    this.prevSlot = this.prevSlot || { l: po.slots.l, r: po.slots.r };
    this.prevW = this.prevW || { l: 1, r: 1 };
    this.hb = this.hb || { l: null, r: null };
    for (const s of ['l', 'r']) {
      const now = po.slots[s], before = this.prevSlot[s];
      if (before && now && before !== now && this.prevW[s] >= 0.999 && po.handW[s] >= 0.999 && !this.hb[s]) this.hb[s] = { from: before, t: 0, dur: 0.3 };
      this.prevSlot[s] = now; this.prevW[s] = po.handW[s];
    }
    if (this.hb.l || this.hb.r) {
      const pw = this._pw || (this._pw = new Pose());
      pw.copy(po);
      for (const s of ['l', 'r']) {
        const hb = this.hb[s]; if (!hb) continue;
        hb.t += dt;
        const u = hb.t / hb.dur;
        if (u >= 1) { this.hb[s] = null; continue; }
        regripPose(pw, s, hb.from, po.slots[s], u);
        if (pw.master === s && !this.hb[OTHER[s]] && pw.handW[OTHER[s]] >= 0.999) pw.master = OTHER[s];
      }
      po = pw;
    }
    this.poseEff = po;
    // the trunk keys that place the pelvis, filtered so nothing jumps
    const bh = body.keys(dt);
    // weight: toward the planted foot while the other steps
    let wt = bh.weight;
    const leadS = this.lead, rearS = OTHER[leadS];
    if (this.feet[leadS].step) wt = lerp(wt, 0.15, Math.sin(Math.PI * clamp(this.feet[leadS].step.t, 0, 1)));
    if (this.feet[rearS].step) wt = lerp(wt, 0.85, Math.sin(Math.PI * clamp(this.feet[rearS].step.t, 0, 1)));
    // the weight is measured from the rear foot: when the lead changes, so does
    // which foot is rear, and the same stance must keep the same number's meaning
    if (this.kinInit && this._wLead && this._wLead !== leadS) this.weight = 1 - this.weight;
    this._wLead = leadS;
    this.weight = !this.kinInit ? wt : damp(this.weight, wt, this.drive.prog ? 18 : 10, dt);
    const c = fm[rearS].p.clone().lerp(fm[leadS].p, this.weight);
    const stanceYaw = this.stanceYaw;
    // pelvis height: as low as the guard asks, never so high a planted leg is
    // near straight. Standing in guard, the height is trimmed by feedback from the
    // solved legs (kneeAdj) until the planted knees bend FOOT_GRIP.kneeBend on
    // average, and the straighter knee no less than kneeMin.
    const pc = v3(c.x + bh.sway, 0, c.z + bh.lean);
    // hip-ankle distance of a leg bent kneeMin degrees
    const l1 = this.rig.L.th, l2 = this.rig.L.sh, kneeD = Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(FOOT_GRIP.kneeMin * Math.PI / 180));
    let maxY = this.rig.pelvisRestY;
    for (const s of ['l', 'r']) {
      if (fm[s].kneel || fm[s].air) continue;
      const st = this.feet[s].step, w = st ? 1 - clamp(Math.sin(Math.PI * clamp(st.t, 0, 1)) * 2.5, 0, 1) : 1;
      if (w <= 0) continue;
      const hx = pc.x + HIP_OFF[s].x * Math.cos(stanceYaw) - fm[s].p.x, hz = pc.z - HIP_OFF[s].x * Math.sin(stanceYaw) - fm[s].p.z;
      const h2 = hx * hx + hz * hz, L = kneeD;
      const my = fm[s].p.y + Math.sqrt(Math.max(0.09 * LEG_K * LEG_K, L * L - h2)) - HIP_OFF[s].y;
      maxY = Math.min(maxY, lerp(this.rig.pelvisRestY, my, w));
    }
    // the hip's range (01 HIP_ROM): the hips no lower than both planted legs can stand within it
    // (a deep crouch bends the knee so far the thigh leans past the cone whatever the knee's swivel)
    let minY = -Infinity;
    if (HIP_ROM.on && this.kinInit) {
      const hp = this._mhp || (this._mhp = v3()), pl = this._mpl || (this._mpl = v3()), lo0 = maxY - 0.3;
      for (const s of ['l', 'r']) {
        if (fm[s].kneel || fm[s].air || this.feet[s].step) continue;
        const at = (y) => hp.set(pc.x + HIP_OFF[s].x * Math.cos(stanceYaw), y + HIP_OFF[s].y, pc.z - HIP_OFF[s].x * Math.sin(stanceYaw));
        this.rig.legPole(s, fm[s], pl);
        if (this.rig.legFits(s, at(lo0), fm[s].p, pl)) continue;
        if (!this.rig.legFits(s, at(maxY), fm[s].p, pl)) { minY = Math.max(minY, maxY); continue; }
        let lo = lo0, hi = maxY;
        for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (this.rig.legFits(s, at(m), fm[s].p, pl)) hi = m; else lo = m; }
        minY = Math.max(minY, hi);
      }
    }
    let stepBob = 0;
    for (const s of ['l', 'r']) if (this.feet[s].step) stepBob += 0.012 * Math.sin(Math.PI * clamp(this.feet[s].step.t, 0, 1));
    const authY = this.rig.pelvisRestY - bh.crouch - 0.012;
    const standing = (!this.action || this.action.name === 'guard') && !this.down;
    const K = this.kneeMeas, KG = FOOT_GRIP;
    if (!this.kinInit) this.kneeAdj = 0;
    else if (standing && K && K.n) {
      // + = too bent: raise the hips; a knee straighter than kneeMin always lowers them
      let e = K.mean - KG.kneeBend;
      if (K.straight < KG.kneeMin) e = Math.min(e, K.straight - KG.kneeMin);
      if (K.deep > KG.kneeMax && K.straight > KG.kneeMin + 3) e = Math.max(e, 0.5 * (K.deep - KG.kneeMax));
      this.kneeAdj = clamp(this.kneeAdj + KG.kneeGain * LEG_K * e * dt, -KG.kneeAdjMax * LEG_K, KG.kneeAdjMax * LEG_K);
    } else this.kneeAdj = damp(this.kneeAdj, 0, KG.kneeW, dt);
    // no windup against the reach limit
    if (this.kneeAdj > 0) this.kneeAdj = Math.min(this.kneeAdj, Math.max(0, maxY - authY));
    const wantY = Math.max(Math.min(authY + this.kneeAdj, maxY), minY) + stepBob + this.breath * 0.15;
    const py0 = this.pelvisY;
    if (!this.kinInit) this.pelvisY = wantY;
    this.pelvisY = damp(this.pelvisY, wantY, 18, dt);
    if (this.pelvisY > maxY) this.pelvisY = damp(this.pelvisY, maxY, 30, dt);
    if (this.pelvisY < minY) this.pelvisY = damp(this.pelvisY, minY, 30, dt);
    if (this.kinInit) this.pelvisY = clamp(this.pelvisY, py0 - 1.4 * dt, py0 + 1.4 * dt);
    // friction, ahead of time: the place the hips head for is kept where the
    // planted legs can reach, so the spring below never has to be stopped short
    const reachClamp = (q, tol, land = false) => {
      let hit = false;
      for (let it = 0; it < 3; it++) for (const s of ['l', 'r']) {
        const f = this.feet[s]; if (f.override) continue;
        const st = f.step;
        // a foot in the air does not hold the hips, except, when this is the
        // target (land), the second half of a step, at where it will land
        let fp = fm[s].p;
        if (st) { if (!land || st.t < 0.5) continue; fp = this.toModel(st.to, this._stM || (this._stM = v3())); }
        const R = this.legReach(s) + tol, h = HIP_OFF[s], yaw = P.pelvisYaw || 0, c = Math.cos(yaw), sn = Math.sin(yaw);
        const hx = q.x + c * h.x + sn * h.z - fp.x, hz = q.z - sn * h.x + c * h.z - fp.z, d = Math.hypot(hx, hz);
        if (d > R) { const k = (d - R) / d; q.x -= hx * k; q.z -= hz * k; hit = true; }
      }
      return hit;
    };
    // the pair keeps the two bodies apart (Pair.separate): its offset moves where the hips head
    if (this.sepOff) { const so = this.dirToModel(this.sepOff, this._soM || (this._soM = v3())); pc.x += so.x; pc.z += so.z; }
    if (this.kinInit && FOOT_GRIP.on) reachClamp(pc, -FOOT_GRIP.hipRoom * LEG_K, true);
    // the hips carry mass: their place follows the stance through a critically
    // damped spring with a capped acceleration (FOOT_GRIP.hipAcc), so a step's
    // first frame accelerates them instead of teleporting
    const pf = this._pcF || (this._pcF = v3()), pv = this._pcV || (this._pcV = v3());
    if (!this.kinInit) { pf.set(pc.x, 0, pc.z); pv.set(0, 0, 0); }
    else {
      const w = 26, ex = pc.x - pf.x, ez = pc.z - pf.z, aMax = FOOT_GRIP.hipAcc * LEG_K;
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let i = 0; i < n; i++) {
        let ax = w * w * (pc.x - pf.x) - 2 * w * pv.x, az = w * w * (pc.z - pf.z) - 2 * w * pv.z;
        const am = Math.hypot(ax, az); if (am > aMax) { ax *= aMax / am; az *= aMax / am; }
        pv.x += h * ax; pv.z += h * az;
        pf.x += h * pv.x; pf.z += h * pv.z;
      }
      if (ex * ex + ez * ez > 2.25) { pf.set(pc.x, 0, pc.z); pv.set(0, 0, 0); }   // only a real teleport stays one (place() resets through kinInit)
    }
    // a foot in the air is still on the end of a leg: it goes no further from the hip than
    // the leg is long, and its landing spot comes in with it. Without this a foot could fly
    // out of reach and, the frame it was planted, snatch the hips half a metre across to it.
    if (this.kinInit && FOOT_GRIP.on) for (const s of ['l', 'r']) {
      const f = this.feet[s], st = f.step; if (f.override || !st) continue;
      const R = this.legReach(s) - 0.004, h = HIP_OFF[s], yaw = P.pelvisYaw || 0, c = Math.cos(yaw), sn = Math.sin(yaw);
      const hx = pf.x + c * h.x + sn * h.z, hz = pf.z - sn * h.x + c * h.z;
      const pull = (q) => { const dx = q.x - hx, dz = q.z - hz, d = Math.hypot(dx, dz); if (d <= R) return false; q.x = hx + dx * R / d; q.z = hz + dz * R / d; return true; };
      if (pull(fm[s].p)) { const w = this.toWorld(fm[s].p, this._air || (this._air = v3())); f.p.x = w.x; f.p.z = w.z; }
      // the landing spot comes within reach by the time the foot is down, a share of the way each frame
      const to = this._airTo || (this._airTo = v3()); this.toModel(st.to, to);
      if (pull(to)) { const w = this.toWorld(to, this._air || (this._air = v3())), k = dt / (Math.max(0, 1 - st.t) * st.dur + dt); st.to.x += (w.x - st.to.x) * k; st.to.z += (w.z - st.to.z) * k; }
    }
    // friction, the last word: hips that still overrun a planted leg's reach (the
    // stance moved faster than the capped spring) are held at it, and only the
    // outward part of their velocity is dropped: they slide along the reach
    // instead of stopping dead
    if (this.kinInit && FOOT_GRIP.on) {
      const q = this._rcq || (this._rcq = v3()); q.copy(pf);
      if (reachClamp(q, 0)) {
        const dx = q.x - pf.x, dz = q.z - pf.z, dl = Math.hypot(dx, dz);
        pf.x = q.x; pf.z = q.z; this.__clamp = (this.__clamp || 0) + dl;
        if (dl > 1e-6) { const vn = (pv.x * dx + pv.z * dz) / dl; if (vn < 0) { pv.x -= vn * dx / dl; pv.z -= vn * dz / dl; } }
      }
    }
    // kinetic friction: when the hips cannot reach both planted feet (a hard shove),
    // the foot left behind slips just enough to stay under its leg
    if (this.kinInit && FOOT_GRIP.on) for (const s of ['l', 'r']) {
      const f = this.feet[s]; if (f.override || f.step) continue;
      const R = this.legReach(s), h = HIP_OFF[s], yaw = P.pelvisYaw || 0, c = Math.cos(yaw), sn = Math.sin(yaw);
      const hx = pf.x + c * h.x + sn * h.z, hz = pf.z - sn * h.x + c * h.z, dx = fm[s].p.x - hx, dz = fm[s].p.z - hz, d = Math.hypot(dx, dz);
      if (d > R) { const k = R / d; fm[s].p.x = hx + dx * k; fm[s].p.z = hz + dz * k; this.toWorld(fm[s].p, this._slip || (this._slip = v3())); f.p.x = this._slip.x; f.p.z = this._slip.z; this.slips = (this.slips || 0) + 1; }
    }
    P.pelvisP.set(pf.x, this.pelvisY, pf.z);
    const hy = this.rec.headY.step(dt), hp = this.rec.head.step(dt);
    P.nod = bh.nod + hp; P.headRoll = hy * 0.4;
    if (this.opp) this.toModel(this.opp.headW || this.opp.root.clone().setY(1.25), P.look); else P.look.set(0, 1.35, 3);
    if (this.lookOverride) P.look.copy(this.lookOverride);
    P.foot.l = fm.l; P.foot.r = fm.r;
    // the opponent's blade, as Combat last found it (B2): a contact to respect
    if (this.bladeContact) { body.oppT = this.time; this.dirToModel(this.bladeContact.normalW, body.oppN).normalize(); }
    // the physics: trunk, arms and sword
    body.step(dt);
    P.anchored = true; P.dt = dt; P.pole = null;
    // the grip may give toward a pushed second hand (Rig.aimGrip) only when the sword
    // is not doing its work: Combat reads the solved sword, so a turned blade in a wind,
    // strike, thrust, parry or bind would move the hit (landed hits fell 21% -> 15%)
    const ph = this.action && this.action.phase;
    rig.gripAim = GRIP_AIM_BUSY.includes(ph) ? 0 : 1;
    rig.smFresh = !this.kinInit; this.kinInit = true;
    rig.solve(P); rig.smFresh = false;
    this.measureKnees(fm);
    rig.write(this.armorOffsets);
    this.group.position.set(this.root.x, 0, this.root.z);
    this.group.rotation.set(0, this.yaw, 0);
    this.group.updateMatrixWorld(true);
    // world sword frame for combat
    const W = this.swordW;
    W.prevBase.copy(W.base); W.prevTip.copy(W.tip); W.prevDir.copy(W.dir); W.prevEdge.copy(W.edge);
    this.swordFrame();
    this.headW = this.toWorld(rig.mP.head.clone().add(v3(0, 0.05, 0).applyQuaternion(rig.mQ.head)), this.headW || v3());
  }
  // the solved knee bends (deg, 0 = straight) of the planted legs, for the
  // standing-height feedback in build(): mean, straightest and deepest
  measureKnees(fm) {
    const R = this.rig, K = this.kneeMeas || (this.kneeMeas = { n: 0, mean: 0, straight: 0, deep: 0 });
    const u = this._ku || (this._ku = v3()), w = this._kw || (this._kw = v3());
    K.n = 0; K.mean = 0; K.straight = 180; K.deep = 0;
    for (const s of ['l', 'r']) {
      if (this.feet[s].step || this.feet[s].override || fm[s].kneel || fm[s].air) continue;
      u.subVectors(R.mP['calf_' + s], R.mP['thigh_' + s]).normalize(); w.subVectors(R.mP['foot_' + s], R.mP['calf_' + s]).normalize();
      const b = Math.acos(clamp(u.dot(w), -1, 1)) * 180 / Math.PI;
      K.n++; K.mean += b; K.straight = Math.min(K.straight, b); K.deep = Math.max(K.deep, b);
    }
    if (K.n) K.mean /= K.n;
  }
  // the world sword frame from the solved rig (prev* untouched)
  // a rigid slide of the whole knight along the ground by world d (Pair.bodyCollide): the root,
  // planted feet, a step under way, a lunge's start and the rendered group move together, so the
  // solved pose (model space) stays exactly as it is and nothing within the body changes
  shiftWorld(d) {
    if (!d || (!d.x && !d.z)) return;
    this.root.x += d.x; this.root.z += d.z;
    for (const s of ['l', 'r']) {
      const f = this.feet[s]; f.p.x += d.x; f.p.z += d.z;
      if (f.step) { if (f.step.from) { f.step.from.x += d.x; f.step.from.z += d.z; } if (f.step.to && f.step.to.isVector3) { f.step.to.x += d.x; f.step.to.z += d.z; } }
    }
    if (this.lunge) { this.lunge.from.x += d.x; this.lunge.from.z += d.z; }
    if (this.goal) { this.goal.x += d.x; this.goal.z += d.z; }
    this.group.position.set(this.root.x, 0, this.root.z); this.group.updateMatrixWorld(true);
    const W = this.swordW; for (const v of [W.base, W.tip, W.prevBase, W.prevTip]) { v.x += d.x; v.z += d.z; }
    if (this.headW) { this.headW.x += d.x; this.headW.z += d.z; }
  }
  // the arm re-posed after a same-frame push (Pair.bodyCollide): limits, armour, sword
  reposeArms() {
    this.rig.clampJoints(0); this.rig.applyConstraints(); this.rig.write(this.armorOffsets);
    const W = this.swordW; this.swordFrame(); this.group.updateMatrixWorld(true);
    this.headW = this.toWorld(this.rig.mP.head.clone().add(v3(0, 0.05, 0).applyQuaternion(this.rig.mQ.head)), this.headW || v3());
    return W;
  }
  swordFrame() {
    const W = this.swordW, rig = this.rig;
    this.toWorld(rig.swordP, W.base);
    W.q.setFromAxisAngle(AY, this.yaw).multiply(rig.swordQ);
    W.dir.copy(AY).applyQuaternion(W.q); W.edge.copy(AZ).applyQuaternion(W.q);
    W.tip.copy(W.base).addScaledVector(W.dir, SW.tip);
  }
  // B2's positional correction: move that point of the sword by dispW (world)
  // now, through the physical sword and arms, then re-pose with no time step
  bladeShift(pointW, dispW) {
    if (!this.body || !this.kinInit || !pointW || !dispW || dispW.lengthSq() < 1e-12) return;
    const c = this.app && this.app.combat, m = c && c.bladeMass ? c.bladeMass(this) : null;
    const M = m ? m.M : 3.2, I = m ? m.I : 0.28;
    const gW = m ? m.grip : this.swordW.base;
    const gM = this.toModel(gW, this._bsg || (this._bsg = v3()));
    this.body.shift(this.toModel(pointW, this._bsp || (this._bsp = v3())), this.dirToModel(dispW, this._bsd || (this._bsd = v3())), M, I, gM);
    this.body.outHands();
    const P = this.P, dt = P.dt; P.dt = 0;
    this.rig.solve(P);
    P.dt = dt;
    this.rig.write(this.armorOffsets);
    this.swordFrame();
  }
  // B2's blade contact: an impulse (N s, world) at a world point of the blade.
  // It enters the rigid sword and, through the grips, the arms and trunk.
  bladeImpulse(pointW, impulseW) {
    if (!this.body || !pointW || !impulseW) return;
    this.body.impulse(this.toModel(pointW, this._bip || (this._bip = v3())), this.dirToModel(impulseW, this._bij || (this._bij = v3())));
  }
  update(dt) {
    this.time += dt;
    this.updateRoot(dt);
    const D = this.drive; D.rate = 7; D.tone = 'guard'; D.aim = 0.3; D.prog = null; D.preRate = 0;
    if (this.action) {
      this.action.t += dt * this.ts * (this.action.tsMul || 1);
      this.action.update(dt);
      if (this.action.done) { const a = this.action; this.action = null; a.end && a.end(); if (this.queue.length) this.begin(this.queue.shift()); }
    } else {
      // settle into the guard
      const g = guardPose(this.guard.name, this.guard.s, this._gp || (this._gp = new Pose()));
      this.idleLife(g);
      // the guard is the target; the body settles into it on its own
      this.pose.copy(g);
      D.rate = 6; D.tone = 'idle';
    }
    this.updateFeet(dt);
    this.build(dt);
  }
  idleLife(g) { // the guard breathes: point drifts a little, weight rocks
    const t = this.time + this.idx * 3.1;
    g.H.x += 0.012 * Math.sin(t * 0.9); g.H.y += 0.01 * Math.sin(t * 1.3 + 1); g.H.z += 0.01 * Math.sin(t * 0.7 + 2);
    g.b.weight += 0.09 * Math.sin(t * 0.8); g.b.cy += 0.05 * Math.sin(t * 0.8 + 0.6); g.b.crouch += 0.012 * Math.sin(t * 1.6); g.b.sway += 0.012 * Math.sin(t * 0.55);
  }
  begin(a) {
    if (this.action && this.action.end) this.action.end(true);
    this.action = a; a.f = this; a.t = 0; a.start = this.pose.clone(); a.init && a.init();
    return a;
  }
  setGuard(name, s) { this.guard = { name, s }; }
}
