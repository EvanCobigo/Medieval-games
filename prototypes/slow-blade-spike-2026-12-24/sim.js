// PROTOTYPE - NOT FOR PRODUCTION
// Question: Can a dagger duel be blindingly fast and still show why someone got hit?
// The duel: two bodies solved from springs and two-bone IK, and the exchange logic that drives
// them. Nothing here draws. Distances are metres, times seconds, y up.
'use strict';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const range = (a, b) => a + (b - a) * rng();
const smooth = t => t * t * (3 - 2 * t);

const BL = 0.34;                    // grip centre to blade tip
const FIST = 0.045;                 // wrist to grip centre
const THIGH = 0.46, SHIN = 0.46, UPARM = 0.30, FORE = 0.27;

// ---- Springs: critically damped, stable at any step ----------------------------------------
class Spring {
  constructor(x, w) { this.x = x; this.v = 0; this.t = x; this.w = w; }
  step(dt, w = this.w) {
    const f = 1 + 2 * dt * w, k = dt * w * w, d = 1 / (f + dt * k);
    const x = (f * this.x + dt * this.v + dt * k * this.t) * d;
    this.v = (this.v + k * (this.t - this.x)) * d; this.x = x;
  }
}
function spring3(p, v, t, w, dt) {
  const f = 1 + 2 * dt * w, k = dt * w * w, d = 1 / (f + dt * k);
  for (const c of ['x', 'y', 'z']) {
    const n = (f * p[c] + dt * v[c] + dt * k * t[c]) * d;
    v[c] = (v[c] + k * (t[c] - p[c])) * d; p[c] = n;
  }
}

// Local coordinates are (s, y, f): s to the fighter's right, f towards the opponent.
class Hand {
  constructor(p) { this.p = p.clone(); this.v = V3(); this.t = p.clone(); this.d = V3(0, 0.3, 0.95).normalize(); this.td = this.d.clone(); this.w = 20; this.path = null; this.free = true; }
  go(dur, to, dir, ease = u => u, bend = null) {
    this.path = { t: 0, dur: Math.max(dur, 0.01), p0: this.p.clone(), d0: this.d.clone(), to, dir, ease, bend };
  }
  step(dt) {
    const q = this.path;
    if (q) {
      q.t += dt;
      const u = clamp(q.t / q.dur, 0, 1), e = q.ease(u), to = q.to(), old = this.p.clone();
      this.p.lerpVectors(q.p0, to, e);
      if (q.bend) this.p.addScaledVector(q.bend, 4 * e * (1 - e));
      this.d.lerpVectors(q.d0, q.dir(), smooth(Math.min(1, u * 1.25)));
      if (this.d.lengthSq() < 1e-4) this.d.set(0, 1, 0); this.d.normalize();
      if (dt > 1e-6) this.v.subVectors(this.p, old).divideScalar(dt).clampLength(0, 12);
      if (u >= 1) { this.path = null; this.t.copy(this.p); this.td.copy(this.d); }
    } else {
      spring3(this.p, this.v, this.t, this.w, dt);
      this.d.lerp(this.td, 1 - Math.exp(-this.w * 0.9 * dt));
      if (this.d.lengthSq() < 1e-4) this.d.copy(this.td); this.d.normalize();
    }
  }
}

// ---- The strikes. wind: hand at the end of the draw-back; mixd: blade direction at contact as
// (aim, right, up); side: which way the shoulders turn; bend: the arc of the cut ----------------
const ATK = {
  jab:   { zone: 'chest',  wind: [0.24, 1.16, 0.20], wd: [-0.1, 0.1, 1],    mixd: [1, -0.08, 0.05], side: 1,  bend: [0, 0, 0],         name: 'thrust' },
  high:  { zone: 'head',   wind: [0.20, 1.36, 0.16], wd: [-0.1, 0.15, 1],   mixd: [1, -0.1, 0.1],   side: 1,  bend: [0, 0.03, 0],      name: 'high thrust' },
  low:   { zone: 'belly',  wind: [0.26, 0.92, 0.14], wd: [-0.1, 0.35, 0.9], mixd: [1, -0.15, 0.35], side: 1,  bend: [0.05, -0.09, 0],  name: 'low thrust' },
  cut:   { zone: 'throat', wind: [0.50, 1.44, 0.16], wd: [0.75, 0.5, 0.4],  mixd: [0.8, -0.65, 0.1], side: 1, bend: [0.18, 0.03, 0.1], name: 'cut' },
  back:  { zone: 'throat', wind: [-0.26, 1.40, 0.26], wd: [-0.8, 0.45, 0.3], mixd: [0.8, 0.6, 0.1], side: -1, slowWind: 1.35, bend: [-0.18, 0.04, 0.1], name: 'backhand' },
  rise:  { zone: 'ribs',   wind: [0.40, 0.84, 0.10], wd: [0.6, -0.3, 0.6],  mixd: [0.85, -0.3, 0.55], side: 1, bend: [0.12, -0.1, 0.05], name: 'rising cut' },
};
const KINDS = Object.keys(ATK);
const OUTER = { cut: 'back', back: 'jab', jab: 'cut', low: 'high', high: 'low', rise: 'back' }; // what flows well next

const fxq = [];                      // what the view and the sound consume
const fx = (type, o) => { if (fxq.length < 200) fxq.push(Object.assign({ type }, o)); };

class Fighter {
  constructor(id, name, x, yaw, lead) {
    this.id = id; this.name = name; this.homeLead = lead;
    this.wins = 0; this.stat = { thrown: 0, bounced: 0, parried: 0, dodged: 0, slow: 0, clean: 0 };
    this.place(x, yaw);
  }
  st(k) { return tune[this.id + k]; }
  place(x, yaw) {
    this.pos = V3(x, 0, 0); this.vel = V3(); this.yaw = yaw; this.yawV = 0; this.lead = this.homeLead;
    this.hits = 0; this.balance = 1; this.act = null; this.open = null; this.react = null; this.exploit = 0;
    this.nextAtk = 0; this.chain = 0; this.lastKind = ''; this.dodges = 0; this.wantD = 2; this.vmax = 2; this.strafe = 0;
    this.phase = this.id === 'bone' ? 0 : 1.7; this.dead = false; this.salute = 0; this.trap = null;
    this.hipY = new Spring(0.93, 13); this.hipF = new Spring(0, 16); this.hipS = new Spring(0, 12);
    this.lean = new Spring(0.1, 17); this.roll = new Spring(0, 15); this.hTw = new Spring(0, 17); this.cTw = new Spring(0, 24);
    this.nod = new Spring(0, 16); this.turn = new Spring(0, 16);
    this.R = new Hand(V3(0.12, 1.2, 0.42)); this.L = new Hand(V3(-0.14, 1.26, 0.26));
    this.shield = { hot: 0, press: 0 }; this.tip = V3(); this.tipV = 0; this.tipRel = null;
    this.axes();
    this.feet = [1, -1].map(side => { const p = this.world(V3(side * 0.12, 0, 0)); return { side, p: p.clone(), from: p.clone(), to: p.clone(), t: 1, dur: 0.15, yaw: yaw, lift: 0, heel: 0 }; });
    this.j = {}; this.elbow = { R: V3(), L: V3() }; this.dt = 0; this.solve();
    this.tip.copy(this.tipAt());
  }
  axes() { this.f = V3(Math.cos(this.yaw), 0, Math.sin(this.yaw)); this.r = V3(-this.f.z, 0, this.f.x); }
  world(l) { return this.pos.clone().addScaledVector(this.r, l.x).addScaledVector(this.f, l.z).add(V3(0, l.y, 0)); }
  local(w) { const d = w.clone().sub(this.pos); return V3(d.dot(this.r), w.y, d.dot(this.f)); }
  dirW(l) { return V3(0, l.y, 0).addScaledVector(this.r, l.x).addScaledVector(this.f, l.z); }
  dirL(w) { return V3(w.dot(this.r), w.y, w.dot(this.f)); }
  tipAt() { return this.j.grip.clone().addScaledVector(this.j.blade, BL); }

  // ---- Body: pelvis, spine, limbs from the springs and hands -------------------------------
  solve() {
    const { f, r, j } = this, rot = a => V3().addScaledVector(r, Math.cos(a)).addScaledVector(f, Math.sin(a));
    const hr = rot(this.hTw.x), cr = rot(this.cTw.x);
    const P = this.world(V3(this.hipS.x, this.hipY.x, this.hipF.x));
    for (const ft of this.feet) { // the hips never outrun the legs
      const an = ft.p.clone(); an.y += 0.09 + ft.lift + ft.heel * 0.09;
      const hx = P.x + hr.x * ft.side * 0.1 - an.x, hz = P.z + hr.z * ft.side * 0.1 - an.z;
      const top = an.y + Math.sqrt(Math.max(0.05, 0.9 * 0.9 - hx * hx - hz * hz)) + 0.05;
      if (P.y > top) P.y = mix(P.y, top, 0.85);
      ft.ankle = an;
    }
    const d1 = V3(0, 1, 0).addScaledVector(f, this.lean.x * 0.45).addScaledVector(r, this.roll.x * 0.5).normalize();
    const d2 = V3(0, 1, 0).addScaledVector(f, this.lean.x).addScaledVector(r, this.roll.x).normalize();
    const B = P.clone().addScaledVector(d1, 0.2), N = B.clone().addScaledVector(d2, 0.3);
    cr.addScaledVector(d2, -cr.dot(d2)).normalize();
    const cf = V3().crossVectors(d2, cr);
    Object.assign(j, { P, B, N, d1, d2, hr, cr, cf, hf: V3().crossVectors(UP, hr) });
    const wrists = { R: this.world(this.R.p), L: this.world(this.L.p) };
    for (const [k, s] of [['R', 1], ['L', -1]]) {
      const sh = N.clone().addScaledVector(d2, -0.055).addScaledVector(cr, s * 0.185);
      const to = wrists[k].clone().sub(sh), far = to.length();
      if (far > 0.42) sh.addScaledVector(to, Math.min(0.07, (far - 0.42) * 0.6) / far); // the shoulder blade follows a reach
      const low = s < 0 && this.act && this.act.type === 'held' ? 1.1 : 0; // gripping from underneath keeps the blade in sight
      const pole = V3(0, -0.85 - low, 0).addScaledVector(r, s * 0.75).addScaledVector(f, -0.25);
      if (wrists[k].y > sh.y) pole.y += (wrists[k].y - sh.y) * 2.2;
      const ep = this.elbow[k]; pole.normalize(); // the elbow swings round, never snaps
      ep.lerp(pole, 1 - Math.exp(-(this.dt || 1) * 26)); if (ep.lengthSq() < 0.05) ep.copy(pole);
      const a = ik(sh, wrists[k], UPARM, FORE, ep);
      j['sh' + k] = sh; j['el' + k] = a.mid; j['wr' + k] = a.end; j['ep' + k] = a.pole;
    }
    j.fore = j.wrR.clone().sub(j.elR).normalize(); j.foreL = j.wrL.clone().sub(j.elL).normalize();
    j.grip = j.wrR.clone().addScaledVector(j.fore, FIST);
    j.blade = this.dirW(this.R.d).normalize(); j.palm = this.dirW(this.L.d).normalize();
    // head: on the neck, eyes on the opponent
    j.H = N.clone().addScaledVector(d2, 0.06).add(V3(0, 0.045, 0)).addScaledVector(f, 0.012);
    const look = V3().addScaledVector(f, Math.cos(this.turn.x)).addScaledVector(r, Math.sin(this.turn.x)); look.y = -this.nod.x;
    j.hf2 = look.normalize(); j.hu = V3(0, 1, 0).addScaledVector(d2, 0.35).addScaledVector(j.hf2, 0).normalize();
    this.feet.forEach(ft => {
      const k = ft.side > 0 ? 'R' : 'L';
      const hip = P.clone().addScaledVector(hr, ft.side * 0.1).add(V3(0, -0.05, 0));
      const toe = V3(Math.cos(ft.yaw), 0, Math.sin(ft.yaw));
      const a = ik(hip, ft.ankle, THIGH, SHIN, toe.clone().addScaledVector(f, 0.6).addScaledVector(r, ft.side * 0.12));
      j['hip' + k] = hip; j['kn' + k] = a.mid; j['an' + k] = a.end; j['kp' + k] = a.pole; j['toe' + k] = toe; j['heel' + k] = ft.heel;
    });
  }
  zone(z) {
    const j = this.j;
    switch (z) {
      case 'throat': return { c: j.N.clone().addScaledVector(j.d2, 0.035), r: 0.075 };
      case 'head': return { c: j.H.clone().add(V3(0, 0.1, 0)), r: 0.13 };
      case 'chest': return { c: j.B.clone().lerp(j.N, 0.62), r: 0.14 };
      case 'ribs': return { c: j.B.clone().lerp(j.N, 0.3), r: 0.14 };
      case 'belly': return { c: j.B.clone(), r: 0.13 };
      case 'shoulder': return { c: j.shL.clone(), r: 0.085 };
    }
  }
  impulse(tw, lean, roll, nod) { this.cTw.v += tw; this.hTw.v += tw * 0.4; this.lean.v += lean; this.roll.v += roll; this.nod.v += nod; }
}

function ik(a, target, l1, l2, pole) {
  const d = target.clone().sub(a); let L = d.length(); const max = (l1 + l2) * 0.995, min = Math.abs(l1 - l2) + 0.09;
  if (L < 1e-5) { d.set(0, -1, 0); L = 1; } d.divideScalar(L); L = clamp(L, min, max);
  const p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(1, 0, 0); p.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { mid: a.clone().addScaledVector(d, x).addScaledVector(p, h), end: a.clone().addScaledVector(d, L), pole: p };
}

// ---- The duel ------------------------------------------------------------------------------
let D;
function newDuel() {
  const bone = new Fighter('bone', 'Bone', -1.15, 0, 1), ink = new Fighter('ink', 'Ink', 1.15, Math.PI, -1);
  bone.opp = ink; ink.opp = bone;
  D = { F: [bone, ink], round: 1, phase: 'intro', t: 0, wait: 2.1, init: ink, exT: 0, scale: 1, stop: 0, slow: 0, slowTo: 1,
    say: null, tag: null, finish: 0, fade: 1, spin: 1, lastWhy: '', strikes: [], peak: 0, over: false, time: 0, bindT: 0 };
}
function resetRound() {
  D.F[0].place(-1.15, 0); D.F[1].place(1.15, Math.PI);
  Object.assign(D, { phase: 'intro', t: 0, wait: 1.5, exT: 0, slow: 0, finish: 0, fade: 1, say: null, tag: null });
  fx('reset', {});
}
const sepOf = () => D.F[0].pos.distanceTo(D.F[1].pos);
const canAct = F => !F.dead && !F.open && (!F.act || (F.act.type === 'attack' && F.act.phase === 2) || (F.act.type === 'parry' && F.act.done));
const tag = (F, s) => { D.tag = { who: F.id, s, t: 0 }; };

const WHY = {
  parry: (S, V) => `${S} parried cleanly and went in slow before ${V} could recover.`,
  trap: (S, V) => `${S} caught ${V}'s wrist and held it while the blade went in.`,
  dodge: (S, V) => `${V} dodged and landed off balance. ${S} was already there.`,
  stagger: (S, V) => `${V} let too many fast blows land and lost footing.`,
  feint: (S, V) => `${V} parried a feint and left the real line open.`,
  bind: (S, V) => `${S} won the bind and turned the blade inside.`,
  reversal: (S, V) => `${S} turned ${V}'s slow blade back on its owner.`,
};

// ---- Attacks -----------------------------------------------------------------------------
function contactHand(F, a) { // where the hand must be for the tip to touch the shield, live
  const z = F.opp.zone(a.zone), aim = z.c.clone().sub(F.j.shR).normalize(), k = a.k.mixd;
  const dir = aim.clone().multiplyScalar(k[0]).addScaledVector(F.r, k[1]).add(V3(0, k[2], 0)).normalize();
  const p = z.c.clone().addScaledVector(aim, -(z.r + 0.075)).addScaledVector(dir, -BL).addScaledVector(F.j.fore, -FIST);
  return { p, dir, aim };
}
function attack(F, kind, opt = {}) {
  const k = ATK[kind], tw = tune.windup * (k.slowWind || 1) * range(0.85, 1.2) * (opt.quick ? 0.7 : 1), ts = tune.strike * range(0.9, 1.15);
  F.act = { type: 'attack', kind, k, zone: k.zone, t: 0, tw, ts, phase: 0, resp: null, feint: !opt.sure && rng() < F.st('Feint'), sure: opt.sure, feinted: opt.feinted };
  F.lastKind = kind; F.stat.thrown++; F.trap = null;
  const w = V3(...k.wind), wd = V3(...k.wd).normalize();
  F.R.go(tw, () => w, () => wd, u => 1 - (1 - u) * (1 - u));
  F.cTw.t = F.cTw.x; F.act.base = 0;
  D.strikes.push(D.time);
  if (!opt.unseen) F.opp.react = { t: range(tune.reactMin, tune.reactMax), a: F.act };
}
function stepAttack(F, a, dt) {
  a.t += dt;
  if (a.phase === 0 && a.t >= a.tw) {
    if (a.feint && a.resp && a.resp.type !== 'dodge') { // the feint drew the parry: go to another line
      a.resp.wasted = true;
      const others = KINDS.filter(x => x !== a.kind && ATK[x].side !== a.k.side || ATK[x].zone !== a.zone);
      tag(F, 'Feint'); attack(F, others[Math.floor(rng() * others.length)], { quick: true, sure: true, unseen: rng() < 0.7, feinted: true });
      return;
    }
    a.phase = 1;
    F.R.go(a.ts, () => F.local(contactHand(F, a).p), () => F.dirL(contactHand(F, a).dir), u => Math.pow(u, 1.55), V3(...a.k.bend));
    fx('whoosh', { p: F.tip.clone() });
  } else if (a.phase === 1 && a.t >= a.tw + a.ts) { a.phase = 2; contact(F, a); }
  else if (a.phase === 2 && a.t >= a.tw + a.ts + 0.16) F.act = null;
}
function contact(F, a) {
  const O = F.opp, r = a.resp, aim = contactHand(F, a).aim, tip = F.tip.clone();
  const gap = a.k.side;
  F.nextAtk = tune.strikeGap * range(0.5, 1.8);
  const throwArm = (side, up, back) => { F.R.path = null; F.R.v.set(side, up, back); };
  const reach = tip.distanceTo(O.zone(a.zone).c) - O.zone(a.zone).r;

  if (r && r.type === 'dodge') return whiff(F, a, r);
  if (r && r.type === 'parry' && !r.wasted) {
    const mid = F.j.grip.clone().lerp(F.tip, 0.4); r.done = true; O.stat.parried++;
    fx('clash', { p: mid, v: r.clean ? 1 : 0.6, dir: aim.clone() });
    D.stop = tune.hitstop * (r.clean ? 2 : 1);
    if (!r.clean && !O.open && rng() < 0.11 && sepOf() < 1.4) return bind(F, O);
    throwArm(gap * (r.clean ? 5 : 2.5), range(0, 2.5), r.clean ? -3 : -1.5);
    O.R.path = null; O.R.v.set(-gap * 1.6, 0.6, 1.2);
    F.impulse(gap * (r.clean ? 5 : 2), r.clean ? -1.5 : -0.5, gap * 0.8, 0);
    if (r.clean) { opening(F, tune.openParry, 'parry', 0.05); tag(O, 'Clean parry'); }
    else if (rng() < 0.3) { D.init = O; O.nextAtk = range(0.0, 0.05); O.chain = chainOf(O); }
    else F.nextAtk += 0.03;
    return;
  }
  if (r && r.type === 'check' && !r.wasted) {
    fx('slap', { p: F.j.wrR.clone(), v: 0.6 }); O.stat.parried++;
    D.stop = tune.hitstop * 0.7;
    if (r.trap) { opening(F, tune.openParry + 0.08, 'trap', 0.06); O.trap = F; tag(O, 'Wrist caught'); F.impulse(3, 0.8, 0, 0); return; }
    throwArm(gap * 2.8, range(-1, 2), -1.2); O.L.path = null; O.L.v.set(0, 0.4, 1.2);
    F.impulse(gap * 2, -0.4, 0, 0);
    if (rng() < 0.3) { D.init = O; O.nextAtk = range(0, 0.05); O.chain = chainOf(O); }
    return;
  }
  if (reach > 0.24) { fx('whoosh', { p: tip }); throwArm(-gap * 1, 0, 1); return; }
  // Nothing in the way but the shield. The rule is the measured speed of the tip, not a flag.
  const speed = Math.max(F.tipV, F.tipPeak || 0);
  if (speed > tune.shieldSpeed) {
    F.stat.bounced++;
    fx('bounce', { p: tip, dir: aim.clone(), who: O, v: clamp(speed / 9, 0.4, 1.3), speed });
    O.shield.hot = 1; D.stop = tune.hitstop * 0.8;
    throwArm(range(-1, 1) - gap * 0.8, range(-0.5, 1.8), -3.4);
    O.impulse(-gap * range(1.2, 2.6), -range(0.8, 2), range(-0.8, 0.8), a.zone === 'head' ? -2 : -0.4);
    O.vel.addScaledVector(F.f, 0.55);
    O.balance -= tune.balanceHit * (a.feinted ? 1.8 : 1) * (O.act && O.act.type === 'dodge' ? 1.8 : 1);
    if (O.balance <= 0 && !O.open && !(O.act && O.act.type === 'slow')) { O.balance = 0.55; opening(O, tune.openStagger, a.feinted ? 'feint' : 'stagger', 0.04); fx('stagger', { p: O.pos.clone() }); }
  }
}
function whiff(F, a, r) {
  const O = F.opp; F.R.v.multiplyScalar(0.4); fx('whoosh', { p: F.tip.clone() });
  if (rng() < tune.dodgePunish + 0.15 * (O.dodges - 1)) { opening(O, tune.dodgeRecover + 0.12, 'dodge', 0.03); tag(F, 'Dodge read'); }
  else { D.init = F; F.nextAtk = 0.05; if (F.chain < 2) F.chain = 2; }
}
const chainOf = F => Math.max(2, Math.round(F.st('Chain') * range(0.6, 1.4)));

function opening(V, dur, why, delay) {
  if (V.open || V.dead) return;
  V.open = { t: dur, dur, why }; V.act = null; V.react = null; V.L.path = null; V.opp.react = null;
  V.opp.exploit = delay + range(0, 0.04);
}

// ---- Bind: blades cross and both push ------------------------------------------------------
function bind(A, B) {
  const dur = range(0.32, 0.62);
  A.react = B.react = null; A.open = B.open = null;
  A.act = { type: 'bind', t: 0, dur, lead: true }; B.act = { type: 'bind', t: 0, dur };
  A.R.path = B.R.path = null; fx('clash', { p: A.tip.clone(), v: 0.8, dir: A.f.clone() }); fx('grind', { dur });
}
function endBind(A, B) {
  A.act = B.act = null;
  const w = rng() < 0.5 + (A.balance - B.balance) * 0.3 ? A : B, l = w.opp;
  fx('clash', { p: A.j.grip.clone().lerp(A.tip, 0.5), v: 1, dir: w.f.clone() });
  if (rng() < 0.55) { opening(l, tune.openParry, 'bind', 0.03); l.R.v.set(4, 1, -2); l.impulse(4, -1.5, 0.6, 0); }
  else { A.vel.addScaledVector(A.f, -2.2); B.vel.addScaledVector(B.f, -2.2); D.init = w; w.nextAtk = 0.12; w.chain = chainOf(w); }
}

// ---- The slow blade ------------------------------------------------------------------------
const TARGETS = ['shoulder', 'ribs', 'throat'];
function startSlow(S, V, why, bonus = 0, depth = 0) {
  const zone = V.hits >= tune.hitsToWin - 1 ? 'throat' : TARGETS[V.hits % 2];
  let esc = tune.escape - bonus; if (why === 'dodge') esc -= 0.16; if (why === 'reversal') esc -= 0.1;
  const out = rng() < esc ? (depth < 1 && rng() < tune.reversal ? 'turn' : 'break') : 'hit';
  S.act = { type: 'slow', t: 0, ap: 0.15, press: tune.pressTime * range(0.88, 1.15), p: 0, zone, why, out, outP: range(0.38, 0.86), depth };
  V.act = { type: 'held', t: 0, by: S }; V.open = null; V.react = S.react = null; S.trap = V; V.trap = null;
  S.stat.slow++; S.R.path = V.R.path = S.L.path = V.L.path = null; V.lead = V.lead; S.exploit = V.exploit = 0;
  S.R.go(S.act.ap, () => S.local(slowHand(S).p), () => S.dirL(slowHand(S).dir), u => 1 - Math.pow(1 - u, 3));
  S.act.zoneWord = zone; fx('slow', {});
}
function slowHand(S) {
  const a = S.act, V = S.opp, z = V.zone(a.zone), depth = 0.095 + 0.03;
  const from = S.j.shR.clone().add(V3(0, a.zone === 'throat' ? -0.3 : -0.14, 0));
  const aim = z.c.clone().sub(from).normalize();
  const wob = Math.sin(a.t * 31) * 0.004 + Math.sin(a.t * 17) * 0.005;
  const p = z.c.clone().addScaledVector(aim, -(z.r + 0.095) + depth * smooth(a.p)).addScaledVector(S.r, wob * (1 - a.p))
    .addScaledVector(aim, -BL).addScaledVector(S.j.fore, -FIST);
  return { p, dir: aim, aim };
}
function stepSlow(S, a, dt) {
  const V = S.opp; a.t += dt;
  if (a.t < a.ap) return;
  a.p = Math.min(1, a.p + dt / a.press * (0.75 + 0.5 * Math.abs(Math.sin(a.t * 9))));
  V.shield.press = Math.max(V.shield.press, 0.25 + 0.75 * a.p); V.shield.at = S.tip;
  if (!S.R.path) { const h = slowHand(S); S.R.t.copy(S.local(h.p)); S.R.td.copy(S.dirL(h.dir)); S.R.w = 34; }
  if (a.p > 0.06 && S.tipV > tune.shieldSpeed) { // hurried it: the shield treats it like any fast blade
    fx('bounce', { p: S.tip.clone(), dir: S.f.clone(), who: V, v: 0.7, speed: S.tipV }); fx('slowEnd', {}); V.shield.hot = 1; D.hurried = (D.hurried || 0) + 1;
    S.act = V.act = null; S.trap = V.trap = null; S.R.v.set(1, 1, -3); tag(V, 'Too fast'); part(2.0); return;
  }
  if (a.out !== 'hit' && a.p >= a.outP) {
    fx('clash', { p: S.j.wrR.clone(), v: 0.7, dir: V.f.clone() }); fx('slowEnd', {});
    if (a.out === 'turn') { tag(V, 'Reversal'); S.R.v.set(3, 0.5, -2); startSlow(V, S, 'reversal', 0, a.depth + 1); return; }
    S.act = V.act = null; S.trap = V.trap = null; S.R.v.set(4, 1.5, -2.5); V.R.v.set(1, 1, 1); V.L.v.set(-2, 0, 2);
    S.impulse(4, -1, 0.5, 0); tag(V, 'Broke free');
    if (rng() < 0.5) { D.init = V; V.nextAtk = 0.03; V.chain = chainOf(V); S.balance = Math.max(S.balance - 0.2, 0.2); } else part(2.0);
  } else if (a.p >= 1) cleanHit(S, V, a);
}
function cleanHit(S, V, a) {
  V.hits++; S.stat.clean++; S.act = V.act = null; S.trap = null; V.shield.press = 1;
  const last = V.hits >= tune.hitsToWin, why = WHY[a.why](S.name, V.name);
  D.say = { s: why, who: S.id, t: 0, last }; D.tag = null; D.lastWhy = why; fx('slowEnd', {});
  fx('break', { p: S.tip.clone(), who: V, piece: V.hits, dir: S.f.clone(), last });
  V.impulse(-4, last ? 1 : -4, 1.5, last ? 1 : -3); V.balance = 1; S.balance = 1;
  if (last) {
    D.phase = 'kill'; D.t = 0; S.act = { type: 'killer', t: 0 }; V.act = { type: 'dying', t: 0 }; V.dead = true;
    D.slow = 1.0; D.slowTo = 0.16;
  } else {
    S.act = { type: 'withdraw', t: 0, dur: 0.3 }; V.act = { type: 'hurt', t: 0, dur: 0.55 };
    S.R.v.set(1, 1.5, -5); V.vel.addScaledVector(V.f, -3.2); S.vel.addScaledVector(S.f, -1.2);
    D.slow = 0.34; D.slowTo = 0.3; part(2.25); D.wait += 0.55;
  }
}
function part(d) { // both open the distance and stalk again
  D.phase = 'circle'; D.t = 0; D.wait = range(tune.circleMin, tune.circleMax); D.far = d; D.exT = 0;
  if (rng() < 0.4) D.spin = -D.spin;
  for (const F of D.F) { F.react = null; F.open = null; F.exploit = 0; F.lead = F.homeLead; F.trap = null; if (F.act && F.act.type === 'attack') F.act = null; }
}

// ---- Defence -----------------------------------------------------------------------------
function respond(F, a) {
  const A = F.opp, left = a.tw + a.ts - a.t;
  if (A.act !== a || a.phase === 2 || left < 0.04) return;
  if (F.open || F.dead || (F.act && ['held', 'slow', 'hurt', 'dodge', 'bind'].includes(F.act.type))) return;
  const free = canAct(F), roll = rng();
  let pp = free ? F.st('Parry') : 0, pc = F.st('Check'), pd = free ? F.st('Dodge') * (1 + (1 - F.balance) * 1.2) : 0;
  if (roll < pp) {
    const res = { type: 'parry', clean: rng() < F.st('Clean'), done: false, t: 0, a };
    a.resp = res; F.act = res;
    F.R.go(left, () => F.local(parryHand(F, A, a).p), () => F.dirL(parryHand(F, A, a).dir), u => 1 - Math.pow(1 - u, 2));
  } else if (roll < pp + pc) {
    a.resp = { type: 'check', trap: rng() < F.st('Trap') };
    F.L.go(left, () => F.local(contactHand(A, a).p.clone().addScaledVector(A.f, -0.02)), () => V3(0.1, 0.85, 0.5).normalize(), u => 1 - Math.pow(1 - u, 2));
  } else if (roll < pp + pc + pd) {
    F.dodges++; F.stat.dodged++;
    const side = rng() < 0.45, s = rng() < 0.5 ? -1 : 1;
    F.act = { type: 'dodge', t: 0, dur: 0.17, rec: tune.dodgeRecover, duck: a.zone === 'throat' || a.zone === 'head', s };
    a.resp = F.act; F.vel.addScaledVector(F.f, side ? -1.4 : -3.6).addScaledVector(F.r, s * (side ? 3.2 : 0.6));
    F.roll.v += s * 4; fx('step', { p: F.pos.clone(), v: 1 });
  }
}
function parryHand(F, A, a) {
  const c = contactHand(A, a), m = c.p.clone().addScaledVector(c.dir, 0.17);
  const dir = V3(0, a.zone === 'belly' || a.zone === 'ribs' ? -0.35 : 0.85, 0).addScaledVector(F.r, -a.k.side * 0.55).addScaledVector(F.f, 0.45).normalize();
  return { p: m.addScaledVector(dir, -0.2).addScaledVector(F.j.fore, -FIST), dir };
}

// ---- One simulation step --------------------------------------------------------------------
function stepDuel(real) {
  D.stop = Math.max(0, D.stop - real); D.slow = Math.max(0, D.slow - real);
  const dt = real * (D.stop > 0 ? 0.06 : 1) * (D.slow > 0 ? D.slowTo : 1);
  D.time += dt; D.t += D.phase === 'kill' ? real : dt;
  if (D.say) D.say.t += real; if (D.tag) { D.tag.t += real; if (D.tag.t > 0.9) D.tag = null; }
  D.fade = Math.max(0, D.fade - real * 2.2);
  const [A, B] = D.F, sep = sepOf();
  flow(dt, sep);
  for (const F of D.F) { think(F, dt, sep); }
  for (const F of D.F) { body(F, dt, sep); }
  for (const F of D.F) {
    F.dt = dt; F.solve();
    const tip = F.tipAt(), rel = tip.clone().sub(F.opp.pos);
    if (F.tipRel && dt > 1e-6) { const v = rel.distanceTo(F.tipRel) / dt; F.tipPeak = Math.max(v, (F.tipPeak || 0) * Math.exp(-dt * 30)); F.tipV += (v - F.tipV) * (1 - Math.exp(-dt * 60)); }
    F.tipRel = rel; F.tip.copy(tip);
  }
  while (D.strikes.length && D.strikes[0] < D.time - 1) D.strikes.shift();
  D.peak = Math.max(D.peak, D.strikes.length);
}
function flow(dt, sep) {
  const [A, B] = D.F;
  if (D.phase === 'intro') { A.salute = B.salute = D.t < D.wait - 0.55 ? 1 : 0; if (D.t > D.wait) { part(tune.farDist); D.wait *= 0.6; } }
  else if (D.phase === 'circle') {
    if (D.t > D.wait && !A.act && !B.act) {
      const a = A.st('Aggro'), b = B.st('Aggro'), I = rng() * (a + b) < a ? A : B;
      D.phase = 'fight'; D.exT = 0; D.init = I; I.chain = chainOf(I); I.nextAtk = 0; I.lead = 1; A.dodges = B.dodges = 0;
      fx('step', { p: I.pos.clone(), v: 1 });
    }
  } else if (D.phase === 'fight') {
    D.exT += dt;
    const busy = [A, B].some(F => F.open || (F.act && ['slow', 'held', 'bind'].includes(F.act.type)));
    if (D.exT > tune.exchange && !busy && !(D.init.act && D.init.act.type === 'attack' && D.init.act.phase < 2)) { part(tune.farDist); for (const F of D.F) F.vel.addScaledVector(F.f, -1.6); }
  } else if (D.phase === 'kill') {
    D.finish = clamp(D.t < 0.12 ? D.t / 0.12 : D.t > 2.7 ? 1 - (D.t - 2.7) / 0.6 : 1, 0, 1);
    if (D.t > 3.6) {
      const W = A.dead ? B : A; W.wins++;
      if (W.wins >= tune.roundsToWin) { D.phase = 'over'; D.over = true; D.winner = W; } else { D.round++; resetRound(); }
    }
  }
}
function think(F, dt, sep) {
  const O = F.opp, a = F.act;
  F.balance = Math.min(1, F.balance + tune.balanceRegen * dt); F.nextAtk -= dt;
  F.shield.hot *= Math.exp(-dt * 11); F.shield.press = Math.max(0, F.shield.press - dt * 3.2);
  if (F.open) { F.open.t -= dt; if (F.open.t <= 0 && !(O.act && O.act.type === 'slow')) { F.open = null; if (O.trap === F) O.trap = null; } }
  if (F.react) { F.react.t -= dt; if (F.react && F.react.t <= 0) { const q = F.react.a; F.react = null; respond(F, q); } }
  if (a) switch (a.type) {
    case 'attack': stepAttack(F, a, dt); break;
    case 'slow': stepSlow(F, a, dt); break;
    case 'parry': a.t += dt; if (a.t > (a.done ? 0.3 : 0.26)) F.act = null; else if (a.done && a.t > 0.2) F.act = null; break;
    case 'dodge': a.t += dt; if (a.t > a.dur + a.rec) F.act = null; break;
    case 'bind': a.t += dt; if (a.lead && a.t > a.dur) endBind(F, O); break;
    case 'held': case 'killer': case 'dying': a.t += dt; break;
    default: a.t += dt; if (a.t > a.dur) F.act = null;
  }
  if (D.phase !== 'fight' || F.dead) return;
  if (F.exploit > 0) {
    F.exploit -= dt;
    if (F.exploit <= 0 && O.open && !(F.act && ['held', 'dodge', 'slow'].includes(F.act.type))) {
      if (sep > 1.7) O.open.t += 0.0; F.exploit = 0; F.react = null; startSlow(F, O, O.open.why, 0);
    }
    return;
  }
  if (!canAct(F) || F.nextAtk > 0 || O.open || sep > 1.62) return;
  if (D.init === F) {
    let kind = rng() < 0.55 ? OUTER[F.lastKind] : null;
    if (!kind) do kind = KINDS[Math.floor(rng() * KINDS.length)]; while (kind === F.lastKind);
    if (--F.chain < 0) {
      if (rng() < 0.65) { D.init = O; O.chain = chainOf(O); O.nextAtk = range(0, 0.08); } else { F.chain = chainOf(F); F.nextAtk = range(0.05, 0.14); }
    } else attack(F, kind);
  } else if (!F.react && rng() < dt * 0.9 * F.st('Aggro') && !(O.act && O.act.resp)) attack(F, 'jab', { quick: true }); // a stop-thrust into the other's flurry
}

// ---- Where the body wants to be ---------------------------------------------------------------
function body(F, dt, sep) {
  const O = F.opp, a = F.act, ty = a ? a.type : '', fight = D.phase === 'fight', T = D.time + F.phase;
  // Footing and distance
  let want = fight ? tune.fightDist : (D.far || tune.farDist), vmax = fight ? 1.2 : 2.6, strafe = 0;
  if (fight && D.init === F && sep > 1.3) vmax = tune.rushSpeed;
  if (fight && D.init !== F && !a) want += 0.1;
  if (ty === 'attack' && a.zone === 'belly') want -= 0.06;
  if (ty === 'slow' || ty === 'held') { want = tune.holdDist; vmax = ty === 'slow' ? 4.5 : 0.5; }
  if (ty === 'bind') { want = 1.22; vmax = 1.6; strafe = a.lead ? 0.5 : 0; }
  if (ty === 'dodge') vmax = 0.2; if (F.open) vmax = 0.25; if (ty === 'hurt') vmax = 0.8;
  if (D.phase === 'circle' && D.t > 0.25) strafe = 0.62 * D.spin;
  if (fight && !a && D.init !== F) strafe = 0.35 * D.spin;
  if (D.phase === 'intro') { want = 2.3; vmax = 0.4; }
  if (D.phase === 'kill' || D.phase === 'over') { want = ty === 'killer' && D.t > 1.5 ? 1.35 : 0.82; vmax = F.dead ? 0 : 0.5; }
  const des = F.f.clone().multiplyScalar(clamp((sep - want) * 9, -vmax, vmax)).addScaledVector(F.r, strafe);
  const mid = F.pos.clone().add(O.pos).multiplyScalar(-0.5); if (!F.dead) des.addScaledVector(mid, 0.45);
  F.vel.lerp(des, 1 - Math.exp(-dt * (ty === 'dodge' ? 9 : 15)));
  F.pos.addScaledVector(F.vel, dt); F.pos.y = 0;
  const to = O.pos.clone().sub(F.pos), d = to.length();
  if (d < 0.66) { F.pos.addScaledVector(to, (d - 0.66) * 0.5 / d); }
  let yaw = Math.atan2(to.z, to.x) - F.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  if (!F.dead) F.yaw += yaw * (1 - Math.exp(-dt * 16)); F.axes();

  // Body carriage
  const lead = F.lead, breath = Math.sin(T * 2.1);
  let hipY = 0.835 + breath * 0.006, hipF = 0, hipS = 0, lean = 0.2, roll = 0, hTw = lead * 0.42, cTw = lead * 0.5, nod = 0.02, w = 1, spread = 1, turn = 0;
  const R = F.R, L = F.L; let useR = !R.path, useL = !L.path;
  const sway = V3(Math.sin(T * 1.7) * 0.025, Math.sin(T * 2.3) * 0.02, Math.sin(T * 1.3) * 0.02);
  let rt = lead > 0 ? V3(0.06, 1.2, 0.47) : V3(0.25, 1.06, 0.2), rd = lead > 0 ? V3(-0.12, 0.42, 0.9) : V3(-0.28, 0.35, 0.9);
  let lt = lead > 0 ? V3(-0.13, 1.24, 0.24) : V3(-0.1, 1.28, 0.44), ld = V3(0.25, 0.9, 0.35), rw = 15, lw = 15;
  if (fight) { rt.lerp(V3(0.12, 1.2, 0.36), 0.5); hipY -= 0.015; rw = lw = 24; }
  if (D.phase === 'circle') { hipY -= 0.03 * smooth(clamp(D.t / D.wait, 0, 1)); lean += 0.04; }
  switch (ty) {
    case 'attack': {
      const s = a.k.side, st = a.phase === 0 ? -0.35 : a.phase === 1 ? 1 : 0.55;
      cTw = s > 0 ? mix(0, 0.95, (st + 0.35) / 1.35) : mix(0.75, -0.05, (st + 0.35) / 1.35); hTw = cTw * 0.6;
      lean = a.phase === 0 ? 0.16 : 0.34; hipF = a.phase === 0 ? -0.02 : 0.13; hipY -= a.zone === 'belly' ? 0.11 : a.phase ? 0.045 : 0;
      spread = 1.12; w = 1.9; lt = V3(-0.17, 1.3, 0.2); break;
    }
    case 'parry': cTw = a.a.k.side * 0.35; lean = 0.06; hipF = -0.06; w = 1.7; lt = V3(-0.1, 1.2, 0.3); break;
    case 'dodge': {
      const u = a.t < a.dur; lean = u ? -0.22 : 0.42; hipY -= a.duck && u ? 0.2 : u ? 0.05 : 0.09; roll = a.s * (u ? 0.35 : 0.12); hipF = u ? -0.1 : 0.05;
      spread = u ? 0.8 : 1.25; w = 1.6; if (!u) { rt = V3(0.46, 1.0, 0.1); lt = V3(-0.48, 1.12, 0.12); rd = V3(0.6, 0.1, 0.6); } break;
    }
    case 'slow': {
      const z = F.opp.zone(a.zone).c; cTw = 0.55; hTw = 0.35; lean = 0.26 + a.p * 0.08; hipF = 0.07 + a.p * 0.05; hipY = 0.8 - a.p * 0.03; spread = 1.2; nod = 0.06;
      const pin = F.world(V3(-0.37, 1.16, 0.42)); F.pin = pin;
      lt = F.local(O.j.wrR.clone().addScaledVector(O.j.fore, -0.05)); ld = V3(0.3, 0.75, 0.55); lw = 40; w = 1.2; break;
    }
    case 'held': {
      const S = a.by, p = S.act && S.act.type === 'slow' ? S.act.p : 0;
      lean = 0.03 - p * 0.14; hipF = -0.02 - p * 0.05; hipY = 0.82 - p * 0.05; cTw = 0.05 + Math.sin(T * 26) * 0.03; hTw = 0; nod = -0.12 - p * 0.1; spread = 1.15; w = 1.1;
      if (S.pin) rt = F.local(S.pin); rd = V3(0.45, 0.8, 0.2); rw = 30;
      if (a.t > 0.12) { lt = F.local(S.j.wrR.clone().addScaledVector(S.j.fore, -0.07).add(V3(0, -0.045, 0))); ld = V3(0.5, 0.75, 0.1); lw = 34; } else lt = V3(-0.3, 1.1, 0.25); break;
    }
    case 'bind': {
      const M = F.pos.clone().add(O.pos).multiplyScalar(0.5); M.y = 1.3 + Math.sin(a.t * 40) * 0.006;
      rd = V3(-0.42, 0.62, 0.66).normalize(); const g = M.clone().addScaledVector(F.dirW(rd), -0.2).addScaledVector(F.j.fore, -FIST); rt = F.local(g); rw = 42;
      cTw = 0.6; hTw = 0.4; lean = 0.24; hipF = 0.06; hipY = 0.79; spread = 1.25; lt = V3(-0.12, 1.22, 0.2); w = 1.3; break;
    }
    case 'hurt': lean = a.t < 0.2 ? -0.25 : 0.4; hipY = 0.76; cTw = -0.5; roll = -0.15; rt = V3(0.3, 1.0, 0.25); lt = V3(-0.05, 1.18, 0.16); nod = 0.2; w = 0.9; spread = 1.1; break;
    case 'withdraw': cTw = 0.1; rt = V3(0.42, 1.38, 0.05); rd = V3(0.5, 0.55, 0.3); lt = V3(-0.2, 1.2, 0.36); rw = 20; break;
    case 'killer': {
      const u = D.t; if (u < 1.25) { rt = F.local(slowHandFrozen(F).p); rd = F.dirL(slowHandFrozen(F).dir); rw = 26; lt = V3(-0.3, 1.2, 0.42); lean = 0.3; hipF = 0.1; hipY = 0.78; cTw = 0.6; spread = 1.25; }
      else { rt = V3(0.36, 0.86, 0.16); rd = V3(0.1, -0.75, 0.5); lt = V3(-0.24, 0.92, 0.12); ld = V3(0, -0.8, 0.4); hipY = 0.93; lean = 0.04; cTw = 0.15; hTw = 0.1; nod = 0.32; spread = 0.7; rw = lw = 7; w = 0.45; } break;
    }
    case 'dying': {
      const u = smooth(clamp((D.t - 0.95) / 0.8, 0, 1)), v = smooth(clamp((D.t - 1.7) / 0.8, 0, 1));
      hipY = mix(0.82, 0.5, u) - v * 0.06; hipF = 0; lean = mix(-0.24, 0.12, u) + v * 0.62; nod = mix(-0.3, 0.25, u) + v * 0.5; cTw = 0.1; hTw = 0;
      rt = V3(0.3, mix(1.0, 0.62, u) - v * 0.3, 0.18 + v * 0.1); rd = V3(0.35, -0.75, 0.4); lt = V3(-0.27, mix(1.12, 0.62, u) - v * 0.3, 0.2 + v * 0.1); ld = V3(0, -0.8, 0.5); rw = lw = 8; w = 0.8; F.kneel = u; break;
    }
  }
  if (F.open) { cTw = F.open.why === 'trap' ? 0.8 : -0.35; lean = F.open.why === 'dodge' ? 0.42 : -0.08; roll = 0.18; hipY = 0.79; spread = 1.2;
    rt = F.open.why === 'trap' ? F.local(O.j.wrL.clone()) : V3(0.52, 1.3, 0.02); rd = V3(0.75, 0.45, 0.2); lt = V3(-0.34, 1.05, 0.2); w = 1.4; rw = 26; }
  if (O.open && O.open.why === 'trap' && F.trap === O && ty !== 'slow') { lt = F.local(O.j.wrR.clone()); lw = 40; }
  if (F.salute) { rt = V3(0.05, 1.38, 0.26); rd = V3(-0.05, 1, 0.12); lt = V3(-0.2, 0.96, 0.1); ld = V3(0, -0.8, 0.5); hipY = 0.945; lean = 0.02; cTw = hTw = lead * 0.12; spread = 0.4; nod = 0.1; w = 0.6; rw = lw = 9; }
  if (ty !== 'dying') F.kneel = 0;
  const e = clamp(w, 0.3, 2);
  F.hipY.t = hipY; F.hipF.t = hipF; F.hipS.t = hipS; F.lean.t = lean; F.roll.t = roll; F.hTw.t = hTw; F.cTw.t = cTw; F.nod.t = nod; F.turn.t = turn;
  for (const s of [F.hipY, F.hipF, F.hipS, F.lean, F.roll, F.hTw, F.cTw, F.nod, F.turn]) s.step(dt, s.w * e);
  if (useR && ty !== 'slow') { R.t.copy(rt).add(['held', 'bind', 'killer'].includes(ty) ? V3() : sway); R.td.copy(rd).normalize(); R.w = rw; }
  if (useL) { L.t.copy(lt).sub(['slow', 'held'].includes(ty) ? V3() : sway); L.td.copy(ld).normalize(); L.w = lw; }
  R.step(dt); L.step(dt); clearBody(F, R.p); clearBody(F, L.p);
  F.gripping = ty === 'slow' || (ty === 'held' && a.t > 0.17) || (O.open && O.open.why === 'trap' && F.trap === O);
  stepFeet(F, dt, spread);
}
function slowHandFrozen(F) { // after the last blow the blade stays where it went in
  const z = F.opp.zone('throat'), from = F.j.shR.clone().add(V3(0, -0.3, 0)), aim = z.c.clone().sub(from).normalize();
  return { p: z.c.clone().addScaledVector(aim, -z.r + 0.03 - BL).addScaledVector(F.j.fore, -FIST), dir: aim };
}
function clearBody(F, p) { // hands stay out of the fighter's own torso
  if (p.y < 0.75 || p.y > 1.65) return;
  const cx = F.hipS.x, cz = F.hipF.x + F.lean.x * clamp(p.y - 0.9, 0, 0.6), x = p.x - cx, z = p.z - cz, q = Math.sqrt((x / 0.2) ** 2 + (z / 0.165) ** 2);
  if (q < 1 && q > 1e-3) { p.x = cx + x / q; p.z = cz + z / q; }
}

// ---- Feet: planted until the body leaves them behind ------------------------------------------
function stepFeet(F, dt, spread) {
  const sp = F.vel.length(), moving = F.feet.filter(q => q.t < 1).length;
  let worst = null, wd = 0;
  for (const ft of F.feet) {
    const isLead = ft.side === F.lead, l = V3(ft.side * (isLead ? 0.1 : 0.14), 0, (isLead ? 0.34 : -0.36) * spread);
    if (F.kneel > 0.05) { l.z = -0.36; l.x = ft.side * 0.14; }
    if (F.act && F.act.type === 'attack' && F.act.phase && isLead) l.z += 0.08;
    ft.goal = F.world(l).addScaledVector(F.vel, 0.09); ft.goal.y = 0;
    ft.wantYaw = F.yaw + (isLead ? ft.side * 0.12 : ft.side * 0.85);
    if (ft.t < 1) {
      ft.t = Math.min(1, ft.t + dt / ft.dur); ft.to.lerp(ft.goal, 0.25);
      const u = smooth(ft.t); ft.p.lerpVectors(ft.from, ft.to, u); ft.p.y = 0; ft.lift = Math.sin(Math.PI * ft.t) * Math.min(0.09, 0.03 + ft.from.distanceTo(ft.to) * 0.1);
      let dy = ft.wantYaw - ft.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ft.yaw += dy * Math.min(1, dt * 22);
      if (ft.t >= 1) { ft.lift = 0; fx('step', { p: ft.p.clone(), v: clamp(sp / 3, 0.15, 1) }); }
    } else { const e = ft.p.distanceTo(ft.goal); if (e > wd) { wd = e; worst = ft; } }
    const hip = F.j.P, dx = Math.hypot(hip.x - ft.p.x, hip.z - ft.p.z);
    const heel = F.kneel > 0.05 ? F.kneel * 0.9 : isLead ? 0 : clamp((dx - 0.3) * 2.4, 0, 0.85); ft.heel += (heel - ft.heel) * Math.min(1, dt * 14);
  }
  const lim = D.phase === 'circle' ? 0.13 : 0.15;
  if (worst && (wd > lim && !moving || wd > 0.42)) {
    worst.from.copy(worst.p); worst.to.copy(worst.goal); worst.t = 0; worst.dur = F.kneel > 0.05 ? 0.3 : clamp(0.19 - sp * 0.024, 0.085, 0.19);
  }
}
