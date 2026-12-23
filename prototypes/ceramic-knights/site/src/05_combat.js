// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 05 combat: hurt volumes, swept blade tests, clashes and binds, damage
// ============================================================================
// Numbers from the design: a knight has 300 body points and 300 points of
// ceramic armour spread over thirteen pieces; a sword blow is 30. Armour
// absorbs a blow and passes 15% on as trauma; a broken piece lets blows
// through. Keen rune +40% damage, Swift rune +30% tempo. Yield at 0.
const BODY_HP = 300, BLOW = 30;
const ARMOR_PTS = { helmet: 45, breastplate: 86, backplate: 25, pauldron: 22, rerebrace: 12, vambrace: 12, cuisse: 12, poleyn: 14 };
const PIECE_LABEL = { helmet: 'helmet', breastplate: 'breastplate', backplate: 'backplate', pauldron: 'pauldron', rerebrace: 'rerebrace', vambrace: 'vambrace', cuisse: 'cuisse', poleyn: 'poleyn' };
const pieceBase = (n) => n.replace(/_(l|r)$/, '');
const pieceSide = (n) => (/_l$/.test(n) ? 'left ' : /_r$/.test(n) ? 'right ' : '');
const pieceName = (n) => pieceSide(n) + PIECE_LABEL[pieceBase(n)];
// [name, bone, from, toBone, to, radius, piece, zone]; from/to are metres along the bone's Y
const HURT = [];
HURT.push(['head', 'head', 0.105, 'head', 0.105, 0.118, 'helmet', 'head']);
HURT.push(['neck', 'neck', 0.02, 'head', 0.0, 0.078, 'helmet', 'neck']);
HURT.push(['chest', 'spine_02', 0.04, 'spine_02', 0.17, 0.178, 'torso', 'chest']);
HURT.push(['belly', 'pelvis', 0.05, 'spine_02', 0.0, 0.165, 'torso', 'belly']);
for (const s of ['l', 'r']) {
  HURT.push(['shoulder_' + s, 'upperarm_' + s, 0.0, 'upperarm_' + s, 0.0, 0.1, 'pauldron_' + s, 'shoulder']);
  HURT.push(['uarm_' + s, 'upperarm_' + s, 0.08, 'upperarm_' + s, 0.24, 0.068, 'rerebrace_' + s, 'arm']);
  HURT.push(['farm_' + s, 'lowerarm_' + s, 0.03, 'lowerarm_' + s, 0.2, 0.061, 'vambrace_' + s, 'forearm']);
  HURT.push(['hand_' + s, 'hand_' + s, 0.05, 'hand_' + s, 0.05, 0.052, null, 'hand']);
  HURT.push(['thigh_' + s, 'thigh_' + s, 0.03, 'thigh_' + s, 0.25, 0.104, 'cuisse_' + s, 'thigh']);
  HURT.push(['knee_' + s, 'calf_' + s, 0.0, 'calf_' + s, 0.0, 0.085, 'poleyn_' + s, 'knee']);
  HURT.push(['shin_' + s, 'calf_' + s, 0.06, 'calf_' + s, 0.26, 0.065, null, 'shin']);
}
const ZONE_MUL = { head: 1.4, neck: 1.6, chest: 1, belly: 1, shoulder: 1, arm: 0.9, forearm: 0.8, hand: 0.5, thigh: 0.9, knee: 0.9, shin: 0.7 };
// Impalement: a point driven into a spot no intact plate covers goes in, and may
// pass through. Extra body damage = BLOW x power x zone[z] x depthShare, on top of
// the ordinary bare-flesh damage.
// Point first: the touching sample must sit on the forward part of the blade
// (>= tipY m from the cross), and
//  - a thrust in its extension must have the point aimed into
//    the body: the blade axis against the line from the point (last frame) to the
//    hurt volume's axis, cosine >= minAim; its depth is power x stabDepth m plus
//    along-blade tip speed x drive s;
//  - any other blow needs the tip moving along the blade (cosine >= minAlong, at
//    least minSpeed m/s); its depth is along-blade tip speed x drive x power.
// Depth is capped by the body's thickness there (thick x the hurt volume's
// diameter) and by depthMax; depthShare = depth / depthMax. A thin limb can be run
// clean through. The zone weights say what lies beneath (neck and visor most, a
// hand least); armpit and visor are the gaps in the plate.
// hold: s the blade stays in the wound, shallow..deep; slow: the attacker's action
// rate while it does.
// IMPALE.log, when set to an array, collects every bladed touch's measures (debugging).
const IMPALE = {
  tipY: 0.45, minAim: 0.35, stabDepth: 0.24, minAlong: 0.55, minSpeed: 1.6, drive: 0.06, thick: 1.3, depthMax: 0.32,
  hold: [0.22, 0.48], slow: 0.06,
  zone: { visor: 2.6, neck: 2.6, head: 2.2, armpit: 2.3, chest: 2.2, belly: 1.9, thigh: 1.6, shoulder: 1.3, arm: 1.1, forearm: 0.9, knee: 0.9, shin: 0.8, hand: 0.6 },
};
if (typeof window !== 'undefined') window.__impale = IMPALE;
// how each technique treats armour: armour damage, trauma share, body multiplier when bare
const TECH_DMG = {
  blade: { armor: 1.0, trauma: 0.15, bare: 1.0 },
  thrust: { armor: 0.55, trauma: 0.10, bare: 1.25 },
  hilt: { armor: 2.2, trauma: 0.30, bare: 1.2 },
  pommel: { armor: 1.1, trauma: 0.30, bare: 0.8 },
  foot: { armor: 0.25, trauma: 0.2, bare: 0.5 },
};

// Blade-on-blade contact physics (see Combat.contactStep). Lengths m, masses kg,
// inertia kg m^2, impulses N s. M: sword (1.4 kg) and the forearms and hands
// that move with the grip; I: rotational inertia about the middle of the grip
// (sword about 0.12 plus what the two wrists hold against). drive: [M, I]
// factors for what the body puts behind the sword; brace: m/s a guard holds
// against a blow; out: strength ratios (blow / guard) that decide the outcome.
const BLADE_PHYS = {
  rBlade: 0.03, rGuard: 0.02, guardHalf: 0.12, blade0: -0.03, gripY: -0.105,
  M: 3.2, I: 0.28, e: 0.15, mu: 0.25, slop: 0.002, maxImp: 14, iters: 3,
  drive: { strike: [1.9, 1.6], block: [2.2, 1.8], parry: [1.8, 1.5], bind: [1.7, 1.5], guard: [1, 1], stagger: [0.55, 0.5], down: [0.3, 0.3] },
  brace: { strike: 0, block: 2.2, parry: 1.6, bind: 1.4, guard: 0.9, stagger: 0, down: 0 },
  out: { bindEven: 1.5, beatBlock: 1.8, bindBlock: 1.0, beatParry: 1.8, bindParry: 1.15, beatGuard: 2.0, bindGuard: 1.0, glance: 0.3 },
};
if (typeof window !== 'undefined') window.__contact = BLADE_PHYS;
const techKey = (act) => (act.feintOf ? 'feint' : act.name === 'cut' ? act.kind : act.name === 'thrust' ? act.kind : act.name);
// Run through: held doubled over the blade while it stays in, then thrown off it.
// Named 'stagger' so the contact physics and the minds treat it as one.
class Impaled extends Stagger {
  constructor(dirW, power, hold) { super(dirW, power); this.hold = hold; this.impaled = true; }
  init() {
    const f = this.f;
    this.target = this.start.clone(); this.target.H.y -= 0.1; this.target.H.z -= 0.06; this.target.b.cp = 0.16; this.target.b.crouch = 0.12;
    this.dur = this.hold + 0.4 + 0.3 * this.p; this.g = guardPose(f.guard.name, f.guard.s);
  }
  update() {
    const f = this.f, D = f.drive, t = this.t;
    if (t < this.hold) { this.phase = 'impaled'; f.pose.copy(this.target); D.rate = 10; D.tone = 'limp'; return; }
    if (!this.freed) { this.freed = true; f.push.addScaledVector(this.dirW, 1.4 * this.p); }
    this.phase = 'stagger';
    const u = (t - this.hold) / (this.dur - this.hold);
    if (u < 0.4) { f.pose.copy(this.target); D.rate = 8; D.tone = 'limp'; } else { f.pose.copy(this.g); D.rate = 6; D.tone = 'recover'; }
    if (u >= 1) this.done = true;
  }
}
class Combat {
  constructor(app) {
    this.app = app;
    this.events = [];
    for (const f of app.fighters) { this.reset(f); f.bladeInit && f.bladeInit(); }
  }
  reset(f) {
    f.hp = BODY_HP; f.stamina = 100; f.down = false; f.flankedUntil = 0;
    f.armor = {};
    f.stats = { landed: 0, parried: 0, broke: 0, taken: 0, thrown: 0 };
    for (const n in f.pieces) {
      const p = f.pieces[n], max = ARMOR_PTS[pieceBase(n)];
      f.armor[n] = { hp: max, max, broken: false };
      p.meshes.forEach((m) => (m.visible = true)); p.charges.forEach((c) => (c.visible = true)); (p.reveal || []).forEach((m) => (m.visible = false));
      p.glaze.userData.u.uCrack.value = 0; p.glaze.userData.u.uFlash.value = 0;
    }
  }
  armorTotal(f) { let s = 0; for (const n in f.armor) s += Math.max(0, f.armor[n].hp); return s; }
  // world-space hurt capsules from the solved rig
  hurt(f) {
    const rig = f.rig, out = f._hurt || (f._hurt = HURT.map((h) => ({ h, a: v3(), b: v3() })));
    const Y = v3();
    for (const c of out) {
      const [, ba, da, bb, db] = c.h;
      Y.copy(AY).applyQuaternion(rig.mQ[ba]); f.toWorld(rig.mP[ba].clone().addScaledVector(Y, da), c.a);
      Y.copy(AY).applyQuaternion(rig.mQ[bb]); f.toWorld(rig.mP[bb].clone().addScaledVector(Y, db), c.b);
    }
    return out;
  }
  // sample points of the striking part, now and one substep ago
  strike(f, act) {
    const W = f.swordW, pts = [];
    const add = (y, e, r) => {
      const cur = W.base.clone().addScaledVector(W.dir, y).addScaledVector(W.edge, e);
      const prv = W.prevBase.clone().addScaledVector(W.prevDir, y).addScaledVector(W.prevEdge, e);
      pts.push({ cur, prv, y, r });
    };
    if (act.part === 'blade') {
      const y0 = act.name === 'thrust' ? 0.6 : 0.16;
      for (let y = y0; y <= SW.tip + 1e-6; y += 0.045) add(Math.min(y, SW.tip), 0, 0.022);
    } else if (act.part === 'hilt') { add(0, 0.12, 0.03); add(0, -0.12, 0.03); add(0, 0, 0.035); add(SW.pommel, 0, 0.035); }
    else if (act.part === 'pommel') add(SW.pommel, 0, 0.04);
    else if (act.part === 'foot') {
      const side = act.leg, rig = f.rig;
      const a = f.toWorld(rig.mP['foot_' + side].clone()), Y = AY.clone().applyQuaternion(rig.mQ['foot_' + side]);
      const t = f.toWorld(rig.mP['foot_' + side].clone().addScaledVector(Y, 0.12));
      f._fprev = f._fprev || [a.clone(), t.clone()];
      pts.push({ cur: a, prv: f._fprev[0], r: 0.06 }); pts.push({ cur: t, prv: f._fprev[1], r: 0.05 });
      f._fprev = [a, t];
    }
    return pts;
  }
  update(dt) {
    const app = this.app;
    for (const f of app.fighters) {
      // stamina and tempo
      const busy = !!f.action, moving = f.rootVel.length() > 0.25;
      f.stamina = clamp(f.stamina + dt * (busy ? 5 : moving ? 9 : 14) * (f.down ? 2 : 1), 0, 100);
      const rune = f.rune === 'swift' ? 1.3 : 1;
      f.ts = (f.down ? 1 : rune * (0.74 + 0.26 * clamp(f.stamina / 45, 0, 1))) * (app.paceTempo || 1);
      for (const n in f.pieces) { const u = f.pieces[n].glaze.userData.u; if (u.uFlash.value > 0) u.uFlash.value = Math.max(0, u.uFlash.value - dt * 5); }
      f.flinch = Math.max(0, (f.flinch || 0) - dt);
    }
    // blade on blade: contact, impulses, no interpenetration; then what it meant
    const c = this.contactStep(dt);
    if (c) { this.clashOutcome(c); if (!this.lastOutcome || this.lastOutcome.t !== app.simT) this.contactFx(c); }
    for (const f of app.fighters) {
      const act = f.action, D = f.opp;
      if (!act || !act.active || D.down) continue;
      if (this.levelHold(f, act, D)) continue;
      if (act.active && !act.hitDone) this.hitTest(f, act, D, dt);
    }
    // blade on body: no sword passes through the other knight; a landed blow bounces off (05b)
    this.bodyContact && this.bodyContact(dt);
  }
  // ---------------------------------------------------------------------------
  // BLADE ON BLADE. Each sword is a thick blade (a capsule from just below the
  // crossguard to the tip, BLADE_PHYS.rBlade) plus its crossguard (a short
  // capsule across, rGuard). Every step the two swords are swept from where
  // they were to where they are, so a fast cut cannot pass through; at the
  // first touch we take the contact normal, then measure how deep they are now
  // along it, the point, and the velocities of the two blades there.
  // ---------------------------------------------------------------------------
  swordCaps(f, t, out) {
    const W = f.swordW, B = BLADE_PHYS;
    const base = out.base.copy(W.prevBase).lerp(W.base, t), dir = out.dir.copy(W.prevDir).lerp(W.dir, t).normalize(), edge = out.edge.copy(W.prevEdge).lerp(W.edge, t).normalize();
    out.caps[0].a.copy(base).addScaledVector(dir, B.blade0); out.caps[0].b.copy(base).addScaledVector(dir, SW.tip);
    out.caps[1].a.copy(base).addScaledVector(edge, -B.guardHalf); out.caps[1].b.copy(base).addScaledVector(edge, B.guardHalf);
    return out;
  }
  _capsBuf() { return { base: v3(), dir: v3(), edge: v3(), caps: [{ a: v3(), b: v3(), r: BLADE_PHYS.rBlade, part: 'blade' }, { a: v3(), b: v3(), r: BLADE_PHYS.rGuard, part: 'guard' }] }; }
  // deepest pair at time t (0 = last step, 1 = now); pairs: blade-blade, blade-guard, guard-blade
  capsDeepest(A, B, t) {
    const ca = this.swordCaps(A, t, this._ca || (this._ca = this._capsBuf())), cb = this.swordCaps(B, t, this._cb || (this._cb = this._capsBuf()));
    let best = null;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      if (i === 1 && j === 1) continue;
      const P = ca.caps[i], Q = cb.caps[j], r = segSeg(P.a, P.b, Q.a, Q.b), pen = P.r + Q.r - r.d;
      if (!best || pen > best.pen) best = { pen, r, i, j, ra: P.r, rb: Q.r };
    }
    return best;
  }
  // the swept test. Returns null or { t, n (from B's blade toward A's), depth (now, along n), pA, pB (closest points now), i, j }
  sweepContact(A, B) {
    const WA = A.swordW, WB = B.swordW;
    const disp = Math.max(WA.tip.distanceTo(WA.prevTip), WA.base.distanceTo(WA.prevBase), WB.tip.distanceTo(WB.prevTip), WB.base.distanceTo(WB.prevBase));
    const N = clamp(Math.ceil(disp / 0.015), 1, 16);
    let hit = null;
    for (let k = 1; k <= N; k++) {
      const c = this.capsDeepest(A, B, k / N);
      if (c.pen > 0) { hit = c; hit.t = k / N; break; }
    }
    if (!hit) return null;
    // the normal at first touch: from B's closest point to A's
    const n = hit.r.c1.clone().sub(hit.r.c2);
    const prevN = this._cn && this._cOn ? this._cn : null;
    if (n.lengthSq() < 1e-10) {
      // dead centre: across both blades, on the side A came from
      const dA = A.swordW.dir, dB = B.swordW.dir;
      n.crossVectors(dA, dB);
      if (n.lengthSq() < 1e-8) n.copy(prevN || v3(0, 1, 0));
      if (prevN ? n.dot(prevN) < 0 : n.dot(v3().subVectors(WA.prevBase.clone().lerp(WA.prevTip, 0.5), WB.prevBase.clone().lerp(WB.prevTip, 0.5))) < 0) n.negate();
    }
    n.normalize();
    // blades that were touching last step and have crossed keep the side they were on
    if (prevN && n.dot(prevN) < 0) n.copy(prevN);
    // now: the same pair, measured along that normal
    this.capsDeepest(A, B, 1);
    const ca = this._ca.caps[hit.i], cb = this._cb.caps[hit.j];
    const r1 = segSeg(ca.a, ca.b, cb.a, cb.b);
    const sep = v3().subVectors(r1.c1, r1.c2).dot(n);
    return { t: hit.t, n, depth: Math.max(0, hit.ra + hit.rb - sep), pA: r1.c1.clone(), pB: r1.c2.clone(), i: hit.i, j: hit.j, ra: hit.ra, rb: hit.rb };
  }
  // depth now of the pair (i, j) along a fixed normal (after a correction)
  depthAlong(A, B, c) {
    this.capsDeepest(A, B, 1);
    const ca = this._ca.caps[c.i], cb = this._cb.caps[c.j], r1 = segSeg(ca.a, ca.b, cb.a, cb.b);
    c.pA.copy(r1.c1); c.pB.copy(r1.c2);
    return c.ra + c.rb - v3().subVectors(r1.c1, r1.c2).dot(c.n);
  }
  // velocity (world, m/s) of the material point of f's sword now at p
  pointVel(f, p, dt) {
    const W = f.swordW, rel = v3().subVectors(p, W.base);
    const y = rel.dot(W.dir), e = rel.dot(W.edge), x = rel.sub(W.dir.clone().multiplyScalar(y)).sub(W.edge.clone().multiplyScalar(e));
    const side = v3().crossVectors(W.dir, W.edge), sideP = v3().crossVectors(W.prevDir, W.prevEdge);
    const xs = x.dot(side);
    const prev = W.prevBase.clone().addScaledVector(W.prevDir, y).addScaledVector(W.prevEdge, e).addScaledVector(sideP, xs);
    return p.clone().sub(prev).divideScalar(Math.max(dt, 1e-5));
  }
  // what the sword is doing, for its effective mass: the body behind a blow or a braced block
  bladeRole(f) {
    const a = f.action;
    if (f.down) return 'down';
    if (!a) return 'guard';
    if ((a.name === 'cut' || a.name === 'thrust') && a.active) return 'strike';
    if (a.name === 'block' && a.parrying) return 'block';
    if (a.name === 'parry' && a.parrying) return 'parry';
    if (a.name === 'bind') return 'bind';
    if (a.name === 'stagger') return 'stagger';
    return 'guard';
  }
  // effective mass of a sword and the arms holding it: M (kg) at the grip, I
  // (kg m^2) about the grip, both scaled by what the body puts behind it
  bladeMass(f) {
    const B = BLADE_PHYS, role = this.bladeRole(f), [dm, di] = B.drive[role];
    let k = (0.7 + 0.3 * clamp(f.stamina ?? 100, 0, 100) / 100) * (f.persona ? 0.85 + 0.3 * f.persona.skill : 1);
    if (role === 'strike') k *= f.action.power || 1;
    if ((role === 'block' || role === 'parry') && f.flanked && f.flanked()) k *= 0.6;
    const W = f.swordW, grip = (f._gripW || (f._gripW = v3())).copy(W.base).addScaledVector(W.dir, B.gripY);
    return { M: B.M * dm * k, I: B.I * di * k, grip, role };
  }
  // inverse effective mass of f's sword at p for a push along n: the lever from
  // the grip makes the foible (near the tip) yield far more easily than the forte
  invMass(m, p, n) {
    const r = v3().subVectors(p, m.grip), rn = r.cross(n);
    return 1 / m.M + rn.lengthSq() / m.I;
  }
  contactStep(dt) {
    const app = this.app, [A, B] = app.fighters, P = BLADE_PHYS;
    if (!A || !B || A.down && B.down) return null;
    const c = this.sweepContact(A, B);
    if (!c) { A.bladeContact = B.bladeContact = null; this._cOn = false; this.contactT = 0; return null; }
    const n = c.n, pt = c.pA.clone().addScaledVector(n, -(c.ra - (c.ra + c.rb - c.depth) / 2));   // between the two surfaces
    const vA = this.pointVel(A, c.pA, dt), vB = this.pointVel(B, c.pB, dt), rel = vA.clone().sub(vB);
    const mA = this.bladeMass(A), mB = this.bladeMass(B);
    const kA = this.invMass(mA, pt, n), kB = this.invMass(mB, pt, n);
    // normal impulse: stop the approach, with a little ring of rebound
    const vn = rel.dot(n);
    const jn = vn < 0 ? -(1 + P.e) * vn / (kA + kB) : 0;
    // friction along the blades: steel slides on steel
    const vt = rel.clone().addScaledVector(n, -vn), vtl = vt.length();
    const J = n.clone().multiplyScalar(jn);
    if (vtl > 1e-4 && jn > 0) {
      const t = vt.divideScalar(vtl), kt = this.invMass(mA, pt, t) + this.invMass(mB, pt, t);
      J.addScaledVector(t, -Math.min(vtl / kt, P.mu * jn));
    }
    if (J.length() > P.maxImp) J.setLength(P.maxImp);
    const shareA = kA / (kA + kB);
    const first = !this._cOn;
    this._cOn = true; this._cn = n.clone();
    this.contactT = first ? 0 : (this.contactT || 0) + dt;
    const mk = (f, o, sgn, share, k, v, part) => ({ pointW: pt.clone(), normalW: n.clone().multiplyScalar(sgn), depth: c.depth, other: o, relVel: v, impulse: J.clone().multiplyScalar(sgn), share, invMass: k, part, first, toi: c.t });
    A.bladeContact = mk(A, B, 1, shareA, kA, rel.clone(), c.i ? 'guard' : 'blade');
    B.bladeContact = mk(B, A, -1, 1 - shareA, kB, rel.clone().negate(), c.j ? 'guard' : 'blade');
    if (J.lengthSq() > 0) { A.bladeImpulse && A.bladeImpulse(pt, J.clone()); B.bladeImpulse && B.bladeImpulse(pt, J.clone().negate()); }
    // never leave them inside each other: split the depth by how easily each yields
    let depth = c.depth;
    for (let it = 0; it < P.iters && depth > P.slop && (A.bladeShift || B.bladeShift); it++) {
      const d = depth - P.slop * 0.5;
      A.bladeShift && A.bladeShift(pt, n.clone().multiplyScalar(d * shareA));
      B.bladeShift && B.bladeShift(pt, n.clone().multiplyScalar(-d * (1 - shareA)));
      depth = this.depthAlong(A, B, c);
    }
    c.depthAfter = Math.max(0, depth);
    A.bladeContact.depthAfter = B.bladeContact.depthAfter = c.depthAfter;
    Object.assign(c, { point: pt, rel, vA, vB, mA, mB, kA, kB, jn, J, first });
    this.lastContact = c;
    return c;
  }
  // ---------------------------------------------------------------------------
  // OUTCOMES from the contact. Each side's strength at the contact is its
  // effective mass there times the speed it drives into the other blade (plus,
  // for a braced guard, the speed its arms can hold against). A strong blow
  // beats a weak guard aside; an even meeting binds; a strong block stops it.
  // ---------------------------------------------------------------------------
  strength(f, m, k, v, nToF) {
    // v: f's blade velocity at the point; nToF: normal pointing toward f's blade
    const into = Math.max(0, -v.dot(nToF)), speed = v.length();
    return { S: (1 / k) * (into + BLADE_PHYS.brace[m.role]), into, speed, P: (1 / k) * (speed + BLADE_PHYS.brace[m.role]) };
  }
  clashOutcome(c) {
    const app = this.app, [A, B] = app.fighters, O = BLADE_PHYS.out;
    const live = (f) => { const a = f.action; return a && a.active && !a.clashDone && !a.hitDone && a.part !== 'foot' && !f.opp.down; };
    if (!live(A) && !live(B)) return;
    const sA = this.strength(A, c.mA, c.kA, c.vA, c.n), sB = this.strength(B, c.mB, c.kB, c.vB, c.n.clone().negate());
    // the attacker: the live blow (the stronger when both are)
    // (two blows meeting: each carries its whole swing's momentum into the cross)
    const bothLive = live(A) && live(B);
    let f = A, D = B, sF = sA, sD = sB;
    if (!live(A) || (bothLive && sB.P > sA.P)) { f = B; D = A; sF = sB; sD = sA; }
    const act = f.action, dA = D.action, both = bothLive;
    act.clashDone = true; if (both) dA.clashDone = true;
    const rho = both ? sF.P / Math.max(1e-3, sD.P) : sF.S / Math.max(1e-3, sD.S);
    const roleD = this.bladeRole(D);
    const relSp = c.rel.length(), approach = (sF.into + sD.into) / Math.max(0.5, relSp);
    let outcome;
    if (both) outcome = rho < O.bindEven ? 'bind' : 'beat';
    // a block or parry covers one level: a blow at another level passes it (BLOCK_LEVEL, 04)
    const wrongLevel = !both && (roleD === 'block' || roleD === 'parry') && dA.level && act.level && dA.level !== act.level;
    if (wrongLevel) { outcome = 'beat'; LEVEL_LOG.passed[act.level]++; }
    else if (roleD === 'block') outcome = rho > O.beatBlock ? 'beat' : rho > O.bindBlock ? 'bind' : dA.timed() ? 'parried' : 'held';
    else if (roleD === 'parry') outcome = rho > O.beatParry ? 'beat' : rho > O.bindParry ? 'bind' : 'parried';
    else if (approach < O.glance) outcome = 'glance';
    else outcome = rho > O.beatGuard ? 'beat' : rho > O.bindGuard ? 'bind' : 'blocked';
    const p = c.point, label = act.threat ? act.threat.label : 'blow';
    const fA = clamp(rho, 0.4, 1.6);
    if (outcome === 'glance') {
      act.clashDone = false; if (both) dA.clashDone = false;    // it slides on: a later, square meeting still counts
      if (this.log && !act.glanced) this.log.push({ t: +app.simT.toFixed(2), outcome, rho: +rho.toFixed(2), roleD, both, SF: +sF.S.toFixed(1), SD: +sD.S.toFixed(1), approach: +approach.toFixed(2), kind: techKey(act) });
      if (act.glanced) return;
      act.glanced = true;
      app.fx && app.fx.clash(p, 0.35, f, D, 'glance');
      if (rnd() < 0.5) app.say(`${f.name}'s ${label} glances off ${D.name}'s blade.`, 'parry', D);
      return;
    }
    if (outcome === 'bind') {
      f.begin(new Bind(p, D)); D.begin(new Bind(p, f));
      f.brain && f.brain.onBind(p); D.brain && D.brain.onBind(p);
      app.tally(techKey(act), 'bound');
    } else if (outcome === 'parried') {
      act.onClash && act.onClash('parried');
      D.stats.parried++; D.brain && D.brain.onParried(f, act); f.brain && f.brain.onWasParried(D);
      app.tally(techKey(act), 'parried');
      if (dA && dA.level) LEVEL_LOG.parried[dA.level]++;
    } else if (outcome === 'held') {
      act.onClash && act.onClash('blocked');
      if (dA) dA.blocks = (dA.blocks || 0) + 1;
      D.stats.blocked = (D.stats.blocked || 0) + 1;
      app.tally(techKey(act), 'blocked');
      // the blow carries into the block: push-back and stamina by how hard it came
      const dir = D.root.clone().sub(f.root).setY(0).normalize(), hard = clamp(0.5 + rho, 0.5, 1.4);
      D.push.addScaledVector(dir, 0.9 * hard);
      const lv = BLOCK_LEVEL[dA && dA.level] || { staminaMul: 1 }, cost = 9 * clamp(hard, 0.6, 1.4) * lv.staminaMul;
      D.stamina = Math.max(0, D.stamina - cost);
      if (dA && dA.level) { LEVEL_LOG.held[dA.level]++; LEVEL_LOG.stamina.push([dA.level, +cost.toFixed(2), +(cost / ((BLOCK_LEVEL[dA.level] || { staminaMul: 1 }).staminaMul)).toFixed(2)]); if (LEVEL_LOG.stamina.length > 200) LEVEL_LOG.stamina.shift(); }
      D.rec.sw.kick(-3 * hard);
      if (D.stamina < 10) { D.begin(new Stagger(dir, 0.8)); app.say(`${D.name}'s guard breaks under the ${label}.`, 'hit', D); }
      else D.brain && D.brain.onParried(f, act, 'held');
    } else if (outcome === 'blocked') {
      act.onClash && act.onClash('blocked');
      D.brain && D.brain.onParried(f, act, true);
      app.tally(techKey(act), 'parried');
    } else if (outcome === 'beat') {
      // the weaker blade is knocked aside (the impulses already did it); the blow goes on
      if (both) { dA.onClash && dA.onClash('beaten'); }
      act.onHit && act.onHit();
      D.stamina = Math.max(0, D.stamina - 5 * clamp(rho, 1, 2.5));
      D.rec.sw.kick(-2.5 * clamp(rho / 2, 0.5, 1.4));
      f.brain && f.brain.onBeat(D);
    }
    const power = clamp(0.4 + c.jn / 6, 0.4, 1.4);
    app.hitStop = Math.max(app.hitStop, 0.035 + 0.03 * power);
    app.fx && app.fx.clash(p, power, f, D, outcome);
    if (outcome === 'parried') app.say(`${D.name} parries the ${label}.`, 'parry', D);
    else if (outcome === 'bind') app.say(`The blades bind.`, 'bind');
    else if (outcome === 'held') app.say(`${D.name} blocks the ${label}.`, 'parry', D);
    else if (outcome === 'beat') app.say(both ? `${f.name}'s ${label} beats ${D.name}'s blow aside.` : `${f.name}'s ${label} beats ${D.name}'s guard aside.`, 'parry', f);
    else if (outcome === 'blocked' && rnd() < 0.5) app.say(`${f.name}'s ${label} meets ${D.name}'s blade.`, 'parry', D);
    this.lastOutcome = { t: app.simT, outcome, rho, f: f.name, D: D.name, roleD, jn: c.jn };
    if (this.log) this.log.push({ t: +app.simT.toFixed(2), outcome, rho: +rho.toFixed(2), roleD, both, SF: +sF.S.toFixed(1), SD: +sD.S.toFixed(1), intoF: +sF.into.toFixed(1), approach: +approach.toFixed(2), jn: +c.jn.toFixed(1), part: f.bladeContact.part + '/' + D.bladeContact.part, kind: techKey(act) });
  }
  // a block raised at the blow's level stops it as it arrives, even where the blades
  // themselves did not meet (the level guess decides, BLOCK_LEVEL in 04)
  levelHold(f, act, D) {
    const dA = D.action, app = this.app;
    if (!dA || (dA.name !== 'block' && dA.name !== 'parry') || !dA.parrying || !dA.level || dA.level !== act.level) return false;
    if (act.clashDone || act.hitDone || act.part === 'foot' || !act.threat) return false;
    const W = f.swordW, aim = D.toModel(act.threat.targetW), p = D.toWorld(v3(aim.x * 0.5, aim.y, 0.12));
    if (closestOnSeg(W.base, W.tip, p, v3()).distanceTo(p) > 0.42) return false;
    act.clashDone = true;
    const label = act.threat.label || 'blow', parried = dA.timed ? dA.timed() : dA.name === 'parry';
    const point = closestOnSeg(W.base, W.tip, p, v3());
    act.onClash && act.onClash(parried ? 'parried' : 'blocked');
    if (parried) {
      D.stats.parried++; D.brain && D.brain.onParried(f, act); f.brain && f.brain.onWasParried(D);
      app.tally(techKey(act), 'parried'); LEVEL_LOG.parried[dA.level]++;
      app.say(`${D.name} parries the ${label}.`, 'parry', D);
    } else {
      dA.blocks = (dA.blocks || 0) + 1; D.stats.blocked = (D.stats.blocked || 0) + 1;
      app.tally(techKey(act), 'blocked');
      const dir = D.root.clone().sub(f.root).setY(0).normalize(), hard = clamp(0.5 + (act.power || 1) * 0.5, 0.5, 1.4);
      const cost = 9 * clamp(hard, 0.6, 1.4) * (BLOCK_LEVEL[dA.level] || { staminaMul: 1 }).staminaMul;
      D.push.addScaledVector(dir, 0.9 * hard); D.stamina = Math.max(0, D.stamina - cost); D.rec.sw.kick(-3 * hard);
      LEVEL_LOG.held[dA.level]++; LEVEL_LOG.stamina.push([dA.level, +cost.toFixed(2), +(cost / ((BLOCK_LEVEL[dA.level] || { staminaMul: 1 }).staminaMul)).toFixed(2)]); if (LEVEL_LOG.stamina.length > 200) LEVEL_LOG.stamina.shift();
      if (D.stamina < 10) { D.begin(new Stagger(dir, 0.8)); app.say(`${D.name}'s guard breaks under the ${label}.`, 'hit', D); }
      else { D.brain && D.brain.onParried(f, act, 'held'); app.say(`${D.name} blocks the ${label}.`, 'parry', D); }
    }
    app.hitStop = Math.max(app.hitStop, 0.05);
    app.fx && app.fx.clash(point, 0.8, f, D, parried ? 'parried' : 'held');
    this.lastOutcome = { t: app.simT, outcome: parried ? 'parried' : 'held', rho: 1, f: f.name, D: D.name, roleD: dA.name, jn: 0, level: dA.level };
    return true;
  }
  // sparks for a hard touch that decided nothing (guards knocking together, a blade hitting a held bind)
  contactFx(c) {
    const app = this.app;
    if (!c.first || c.jn < 1.2 || app.simT - (this._fxT || -9) < 0.15) return;
    this._fxT = app.simT;
    const [A, B] = app.fighters;
    app.fx && app.fx.clash(c.point, clamp(c.jn / 8, 0.2, 0.6), A, B, 'touch');
  }
  hitTest(f, act, D, dt) {
    const pts = this.strike(f, act);
    const caps = this.hurt(D);
    let best = null;
    for (const s of pts) {
      for (const c of caps) {
        const r = segSeg(s.prv, s.cur, c.a, c.b);
        const lim = c.h[5] + s.r;
        if (r.d < lim && (!best || r.d - lim < best.pen)) best = { s, c, r, pen: r.d - lim };
      }
    }
    if (!best) return;
    act.hitDone = true;
    const speed = best.s.cur.distanceTo(best.s.prv) / Math.max(dt, 1e-4);
    this.applyHit(f, act, D, best.c, best.r.c2.clone().lerp(best.r.c1, 0.5), best.s, speed);
  }
  // Does this touch drive the point in? Only where nothing intact covers the spot
  // (bare, a broken piece, or a gap) and only point-first. Returns null or
  // { zone, depth, share, mul, through, hold, axis, entry, exit }.
  impaleTest(f, act, cap, sample, z, open) {
    const W = f.swordW, axis = W.dir.clone().normalize();
    const dt = Math.max(this.app._dt || 1 / 90, 1e-4);
    const tipV = W.tip.clone().sub(W.prevTip).multiplyScalar(1 / dt);
    const sp = tipV.length(), alongSp = tipV.dot(axis), along = sp > 1e-6 ? alongSp / sp : 0;
    const inward = closestOnSeg(cap.a, cap.b, W.prevTip, v3()).sub(W.prevTip);
    const aim = inward.lengthSq() > 1e-8 ? axis.dot(inward.normalize()) : 1;
    const stab = act.name === 'thrust' && act.phase === 'extend';
    if (IMPALE.log) IMPALE.log.push({ act: act.name, phase: act.phase, z, open, y: +sample.y.toFixed(2), aim: +aim.toFixed(2), along: +along.toFixed(2), alongSp: +alongSp.toFixed(2) });
    if (!open || sample.y < IMPALE.tipY) return null;
    let reach;
    if (stab) { if (aim < IMPALE.minAim) return null; reach = act.power * IMPALE.stabDepth + Math.max(0, alongSp) * IMPALE.drive; }
    else { if (along < IMPALE.minAlong || alongSp < IMPALE.minSpeed) return null; reach = alongSp * IMPALE.drive * act.power; }
    const thick = 2 * cap.h[5] * IMPALE.thick;
    const depth = Math.min(reach, thick, IMPALE.depthMax);
    const share = clamp(depth / IMPALE.depthMax, 0.1, 1);
    // entry: where the point meets the hurt volume's surface on the way in
    const toAxis = W.tip.clone().sub(closestOnSeg(cap.a, cap.b, W.tip, v3()));
    const entry = W.tip.clone().addScaledVector(axis, -Math.max(0, cap.h[5] - toAxis.length()));
    const through = reach >= thick && thick < IMPALE.depthMax;
    const [h0, h1] = IMPALE.hold;
    return { zone: z, depth, share, mul: IMPALE.zone[z] || 1, through, hold: h0 + (h1 - h0) * share, axis, entry, exit: entry.clone().addScaledVector(axis, through ? thick : depth) };
  }
  applyHit(f, act, D, cap, point, sample, speed) {
    const app = this.app, [cname, , , , , , pieceKey, zone] = cap.h;
    const kind = act.part === 'blade' ? (act.name === 'thrust' ? 'thrust' : 'blade') : act.part;
    const T = TECH_DMG[kind];
    let sf;
    if (kind === 'blade') sf = clamp(speed / 6.5, 0.35, 1.35) * (sample.y < 0.3 ? 0.6 : 1);
    else if (kind === 'thrust') sf = clamp(speed / 2.6, 0.55, 1.25);
    else if (kind === 'hilt') sf = clamp(speed / 5.5, 0.5, 1.3);
    else sf = clamp(speed / 2.5, 0.6, 1.2);
    const rune = f.rune === 'keen' ? 1.4 : 1;
    const pace = app.paceDamage || 1;
    const base = BLOW * act.power * sf * rune * pace;
    // which piece takes it
    let piece = pieceKey;
    const dirW = point.clone().sub(f.root).setY(0).normalize();
    if (piece === 'torso') {
      const fw = D.fwd();
      const n = point.clone().sub(cap.a.clone().lerp(cap.b, 0.5)).setY(0).normalize();
      piece = n.dot(fw) > -0.2 ? 'breastplate' : 'backplate';
    }
    // gaps: a point slipped into the visor or under the arm
    let gap = null;
    if (kind === 'thrust' && act.opts && (act.opts.zone === 'visor' || act.opts.zone === 'armpit')) {
      const z = act.opts.zone;
      const gm = z === 'visor' ? v3(0, 1.43, 0.095) : v3((act.s > 0 ? -1 : 1) * 0.17, 1.12, 0.03);
      const gw = D.toWorld(gm.applyAxisAngle(AY, 0));
      const tip = f.swordW.tip;
      if (tip.distanceTo(gw) < 0.055) gap = z;
    }
    let body = 0, armorDmg = 0, broke = false, verb;
    const A = piece && D.armor[piece];
    const imp = kind === 'blade' || kind === 'thrust' ? this.impaleTest(f, act, cap, sample, gap || zone, !A || A.broken || !!gap) : null;
    if (gap) {
      body = base * (gap === 'visor' ? 2.0 : 1.6);
      verb = gap === 'visor' ? 'slips into the visor' : 'finds the gap under the arm';
    } else if (A && !A.broken) {
      armorDmg = base * T.armor;
      body = base * T.trauma;
      A.hp -= armorDmg;
      if (A.hp <= 0) { broke = true; body += (-A.hp / T.armor) * T.bare; A.hp = 0; A.broken = true; }
      verb = broke ? 'shatters' : (A.hp / A.max < 0.5 ? 'cracks' : 'rings off');
    } else {
      body = base * T.bare * (ZONE_MUL[zone] || 1);
      verb = 'bites';
    }
    if (imp) {
      imp.dmg = BLOW * act.power * rune * pace * imp.mul * imp.share;
      body += imp.dmg;
      verb = imp.through ? 'runs clean through' : 'drives deep into';
    }
    D.hp = Math.max(0, D.hp - body);
    f.stats.landed++; D.stats.taken++;
    if (imp) { f.stats.impaled = (f.stats.impaled || 0) + 1; app.tally(techKey(act), 'impaled'); }
    if (broke) f.stats.broke++;
    app.tally(techKey(act), 'landed'); if (broke) app.tally(techKey(act), 'broke');
    if (!imp && act.onBodyHit) act.onBodyHit(point, point.clone().sub(closestOnSeg(cap.a, cap.b, point, v3())).normalize(), speed);
    else act.onHit && act.onHit();
    if (imp) { act.bite = imp.hold; act.biteMul = IMPALE.slow; act.impaling = true; }
    // feedback
    const power = clamp(base / BLOW, 0.3, 2.2);
    if (A && D.pieces[piece]) {
      const P = D.pieces[piece];
      P.glaze.userData.u.uCrack.value = A.broken ? 1 : Math.pow(1 - A.hp / A.max, 0.75);
      P.glaze.userData.u.uFlash.value = 1;
    }
    const sideSign = Math.sign(D.dirToModel(dirW.clone()).x || 1);
    D.rec.yaw.kick(-sideSign * (2.5 + 3 * power) * (zone === 'head' ? 0.6 : 1));
    D.rec.pitch.kick(-(1.5 + 2.5 * power) * (zone === 'head' || zone === 'chest' ? 1 : 0.4));
    if (zone === 'head' || zone === 'neck') { D.rec.head.kick(-(5 + 5 * power)); D.rec.headY.kick(sideSign * 6 * power); }
    if (zone === 'shoulder' || zone === 'arm') D.rec.roll.kick(sideSign * 3 * power);
    D.rec.sw.kick(-2 * power);
    const heavy = body >= 16 || broke || kind === 'foot' || kind === 'hilt' || gap;
    if (kind === 'foot') D.push.addScaledVector(dirW, 2.2);
    if (imp && !D.down) {
      // doubled over the blade for the hold, then thrown off it as it comes out
      D.begin(new Impaled(imp.axis, clamp(0.6 + imp.share, 0.6, 1.4), imp.hold));
      D.stamina = Math.max(0, D.stamina - 14 * imp.share - 6);
    } else if (heavy && !D.down) {
      const dA = D.action;
      if (!dA || !(dA.active && dA.phase === 'strike' && !broke)) {
        D.begin(new Stagger(dirW, kind === 'foot' ? 1.2 : clamp(power, 0.5, 1.2)));
      }
      D.stamina = Math.max(0, D.stamina - (kind === 'foot' ? 22 : 8));
    }
    D.flinch = 0.4;
    app.hitStop = Math.max(app.hitStop, 0.05 + 0.04 * Math.min(power, 1.5) + (broke ? 0.05 : 0));
    app.fx && app.fx.hit(point, dirW, { f, D, piece, broke, gap, kind, power, zone, armored: !!(A && !A.broken && !gap), impale: imp });
    if (broke) app.fx && app.fx.shatter(D, piece, point, dirW, power);
    D.brain && D.brain.onHurt(f, { piece, broke, body, zone, gap, impale: !!imp });
    f.brain && f.brain.onLanded(D, { piece, broke, body, zone, gap, impale: !!imp });
    // the record
    const tech = act.threat ? act.threat.label : TECH_LABEL[act.name] || act.name;
    const who = `${f.name}'s ${tech}`;
    let line;
    if (gap) line = `${who} ${verb}. ${D.name} reels.`;
    else if (broke) line = `${who} shatters ${D.name}'s ${pieceName(piece)}.`;
    else if (A && !A.broken) line = `${who} ${verb} ${D.name}'s ${pieceName(piece)}.`;
    else if (kind === 'foot') line = `${f.name} kicks ${D.name} out of measure.`;
    else line = `${who} ${verb} where the ${piece ? pieceName(piece) : zone} was.`;
    if (!A && kind !== 'foot') line = `${who} catches ${D.name}'s ${zone === 'hand' ? 'hand' : zone === 'shin' ? 'shin' : zone}.`;
    if (imp) {
      const part = gap === 'visor' ? `${D.name}'s visor` : gap === 'armpit' ? `${D.name}, under the arm` : `${D.name}'s ${zone}`;
      const was = !gap && A ? `, where the ${pieceName(piece)} was` : '';
      line = `${who} ${verb} ${part}${was}. Impaled: ${Math.round(imp.dmg)} more.`;
    }
    app.say(line, imp ? 'gap' : broke ? 'break' : gap ? 'gap' : 'hit', f);
    app.lastBlow = { t: app.simT, f, D, line, piece, broke, impale: imp, point: point.clone() };
    if (D.hp <= 0 && !D.down) app.bout && app.bout.onDown(D, f, act);
  }
}
