// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 06 ai: perception with reaction time, temperaments, utility choices,
// memory of what the opponent parries, binds, ripostes and orders
// ============================================================================
// Perception is threat-based: every step the knight scans every sword near it
// (its own opponent and the knights of the tiles that touch its own), estimates
// how soon each blade reaches its head or body (a blow aimed at it is read from
// the attacker's intent; any other blade from its position and closing speed),
// and answers the most urgent once its reaction time has passed. The knight it
// answers is the one it turns to face; f.opp stays the one it attacks.
// Every blow goes to one level (head, body, thigh); a block covers one level
// and the defender has to guess it (BLOCK_LEVEL in 04, resolution in 05).
// ============================================================================
// A Brain reads its pair through f.app: simT, state ('fight' while the knights
// fight on), roam (how far from the tile centre a knight may go), tally, say
// and hud (only the focused pair has one). Positions are in the pair's space:
// its tile centre is the origin.
// ============================================================================
const ZONES = {
  head: (s) => v3(0.0, 1.43, 0.02),
  visor: (s) => v3(0.0, 1.43, 0.095),
  shoulder: (s) => v3(0.19 * s, 1.25, 0.0),
  arm: (s) => v3(0.24 * s, 1.07, 0.14),
  torso: (s) => v3(0.05 * s, 1.12, 0.12),
  belly: (s) => v3(0.0, 0.98, 0.12),
  thigh: (s) => v3(0.1 * s, (KNEE_Y + 0.808) / 2, 0.08),
  knee: (s) => v3(0.1 * s, KNEE_Y, 0.1),
  armpit: (s) => v3(0.17 * s, 1.12, 0.02),
};
// which pieces a zone strikes (for targeting damaged armour)
// the three levels a blow goes to, and the height (model y) its aim is snapped to
const ZONE_LEVEL = { head: 'head', visor: 'head', shoulder: 'head', arm: 'body', torso: 'body', belly: 'body', armpit: 'body', thigh: 'thigh', knee: 'thigh' };
const LEVEL_Y = { head: () => 1.43, body: () => 1.12, thigh: () => (KNEE_Y + 0.808) / 2 };
const LEVEL_PIECE = { head: ['helmet'], body: ['breastplate'], thigh: ['cuisse'] };
// perception and tempo knobs (s, m, m/s)
const AI_TUNE = {
  radius: 1.6,          // a blade this close to my head or body is a threat
  horizon: 0.9,         // ...if it can reach me within this time
  minClose: 0.6,        // closing speed below this is no threat (a blade at rest)
  turned: 1.7,          // reaction-time factor for a blade seen from the side
  maxBias: 1.7,         // largest turn away from f.opp toward another attacker (rad)
  waitCool: [0.2, 0.6], actCool: [0.06, 0.22],   // the pause after a decision
  followUp: 0.35,       // chance (+ aggression * 0.45) to chain straight into another blow
  cutTr: 0.45, thrustChamber: 0.27,               // recovery of a cut, chamber of a thrust
  read: [0.45, 0.9],    // chance a defender reads the real level: skill * (a + b * time factor)
  costMul: 0.6,         // share of a blow's stamina cost the AI pays (the faster tempo would run it dry)
};
const ZONE_PIECE = { head: ['helmet'], visor: ['helmet'], shoulder: ['pauldron'], arm: ['rerebrace', 'vambrace'], torso: ['breastplate'], belly: ['breastplate'], thigh: ['cuisse'], knee: ['poleyn'], armpit: [] };
// technique -> zones, range (root distance) and style affinity
const TECHS = {
  zorn: { zones: ['head', 'shoulder'], range: [1.21, 2.02], style: { cutter: 1.3, thruster: 0.7, grappler: 0.7 }, cut: true },
  ober: { zones: ['head', 'shoulder'], range: [1.11, 1.97], style: { cutter: 1.2, thruster: 0.8, grappler: 0.8 }, cut: true },
  scheitel: { zones: ['head'], range: [1.16, 1.92], style: { cutter: 1, thruster: 0.6, grappler: 0.6 }, cut: true },
  mittel: { zones: ['torso', 'arm'], range: [1.11, 1.92], style: { cutter: 1, thruster: 0.7, grappler: 0.7 }, cut: true },
  unter: { zones: ['thigh', 'knee'], range: [1.06, 1.87], style: { cutter: 1, thruster: 0.8, grappler: 0.8 }, cut: true },
  thrust: { zones: ['visor', 'torso', 'belly'], range: [1.06, 1.92], style: { cutter: 0.8, thruster: 1.5, grappler: 0.8 } },
};
const STYLE_GUARDS = {
  cutter: [['tag', 3], ['pflug', 1.2], ['alber', 1.4]],
  thruster: [['pflug', 3], ['tag', 1.2], ['alber', 0.8]],
  grappler: [['pflug', 2], ['alber', 1.5], ['tag', 1]],
};

function rollPersona(seedMix) {
  const style = weighted([{ v: 'cutter', w: 1.2 }, { v: 'thruster', w: 1 }, { v: 'grappler', w: 0.8 }]);
  const p = {
    aggression: rr(0.25, 0.9), skill: rr(0.45, 0.95), cunning: rr(0, 1), patience: rr(0.2, 0.9), style,
  };
  p.reaction = clamp(0.27 - 0.13 * p.skill + rr(-0.02, 0.03), 0.12, 0.27);
  return p;
}
function personaWords(p) {
  const w = [];
  w.push(p.aggression > 0.65 ? 'bold' : p.aggression < 0.42 ? 'wary' : 'steady');
  w.push(p.skill > 0.78 ? 'seasoned' : p.skill < 0.58 ? 'green' : 'trained');
  if (p.cunning > 0.66) w.push('sly');
  const st = { cutter: 'cuts', thruster: 'thrusts', grappler: 'closes in' }[p.style];
  return w.join(', ') + '; ' + st;
}

class Brain {
  constructor(f) { this.f = f; this.reset(); }
  reset(persona) {
    this.p = persona || rollPersona();
    this.f.persona = this.p;
    this.cool = rr(0.6, 1.4); this.seen = null; this.plan = null; this.combo = 0;
    this.mem = { parriedBy: {}, landed: {}, oppAttacks: { l: 0, r: 0 }, lastHurt: -9, momentum: 0 };
    this.circleDir = rnd() < 0.5 ? 1 : -1; this.circleT = rr(2, 5);
    this.want = 2.1; this.guardT = rr(1.5, 4);
    this.order = null;
    this.foe = null; this.foeSrc = null; this.seenSrc = null; this.firstSeen = new Map(); this.f.yawBias = 0;
    this.lastLevels = []; this.press = 0; this.wasAtk = false;
  }
  get T() { return this.f.app.simT; }
  get roam() { return this.f.app.roam || 4.5; }
  // is there room to step back `d` metres and stay on the tile?
  roomBehind(d) { const f = this.f; return f.root.clone().addScaledVector(f.fwd(), -d).setY(0).length() < this.roam + 0.15; }
  update(dt) {
    const f = this.f, o = f.opp, app = f.app;
    if (f.down || app.state !== 'fight') return;
    // perception: the most urgent blade near me, once the reaction time has passed
    const th = this.perceive();
    if (th && th.src !== this.seenSrc) { this.seenSrc = th.src; this.foe = th.attacker; this.foeSrc = th.src; this.onThreat(th); }
    this.faceFoe();
    if (this.pending && this.T >= this.pending.at) { const pd = this.pending; this.pending = null; pd.fn(); }
    // Block and Dodge orders are carried out at once when the knight is free to
    if (this.order === 'block' || this.order === 'dodge') {
      const a = f.action, o = this.order;
      if (a && a.name === 'block' && o === 'block') { a.until = Math.max(a.until, this.T + 1.8); this.takeOrder(); }
      else if (!a || ['guard', 'dodge', 'bind'].includes(a.name) || (a.name === 'block' && o === 'dodge')) {
        this.takeOrder();
        if (o === 'block') f.begin(new Block(null, { hold: 1.8, level: this.guessLevel(null) })); else this.dodge(0.65);
      }
    }
    if (f.action) { this.wasAtk = f.action.name === 'cut' || f.action.name === 'thrust'; return; }
    // my blow is over: an aggressive knight chains straight into the next
    if (this.wasAtk) { this.wasAtk = false; if (rnd() < AI_TUNE.followUp + this.p.aggression * 0.45 && f.stamina > 25) { this.cool = Math.min(this.cool, rr(0.02, 0.1)); this.press = 1; } }
    this.cool -= dt;
    this.move(dt);
    if (this.cool > 0) return;
    this.decide();
  }
  // --- threat perception ----------------------------------------------------------
  // every knight whose sword could reach me: my opponent, and both knights of every
  // tile that touches mine (offset: their tile centre in my tile's space)
  nearby() {
    const f = this.f, P = f.app, out = this._near || (this._near = []);
    out.length = 0;
    if (f.opp && !f.opp.down) out.push([f.opp, 0, 0]);
    const all = P.app && P.app.active, O = P.origin;
    if (!all || !O || all.length < 2) return out;
    const lim = (typeof TILE !== 'undefined' ? TILE : 6) + 0.1;
    for (const Q of all) {
      if (!Q.fighters || Q.fighters.includes(f) || !Q.origin) continue;
      const ox = Q.origin.x - O.x, oz = Q.origin.z - O.z;
      if (Math.abs(ox) > lim || Math.abs(oz) > lim) continue;
      for (const c of Q.fighters) if (!c.down) out.push([c, ox, oz]);
    }
    return out;
  }
  // how soon c's blow reaches me (s), or null. A blow aimed at me is read from its
  // intent (the planned impact); any other blade from where it is and how fast it
  // closes on my head-to-hips line.
  assess(c, ox, oz) {
    const f = this.f, a = c.action;
    if (!a || !a.threat || (a.name !== 'cut' && a.name !== 'thrust')) return null;
    if (a.phase === 'recover' || a.phase === 'rebound' || a.clashDone || a.hitDone || a.stopped) return null;
    const th = a.threat, cT = c.app.simT, own = ox === 0 && oz === 0 && c.app === f.app;
    const A = this._ca || (this._ca = v3()), B = this._cb || (this._cb = v3());
    f.toWorld(v3(0, 0.75, 0), A); f.toWorld(v3(0, 1.55, 0), B);
    // aimed at me: the target point (in my space) lies on me
    const tgt = th.targetW.clone(); tgt.x += ox; tgt.z += oz;
    const aimed = own ? c === f.opp : closestOnSeg(A, B, tgt, v3()).distanceTo(tgt) < 0.45;
    const W = c.swordW, dt = Math.max(1e-3, f.app._dt || 1 / 90);
    let best = null;
    for (const u of [1, 0.6]) {
      const p = W.base.clone().lerp(W.tip, u); p.x += ox; p.z += oz;
      const p0 = W.prevBase.clone().lerp(W.prevTip, u); p0.x += ox; p0.z += oz;
      const q = closestOnSeg(A, B, p, v3()), n = p.clone().sub(q), d = Math.max(0, n.length() - 0.24);
      if (d > AI_TUNE.radius) continue;
      n.normalize();
      const close = -p.clone().sub(p0).divideScalar(dt).dot(n);
      if (close < AI_TUNE.minClose) continue;
      const ttc = d / close;
      if (!best || ttc < best.ttc) best = { ttc, p, q };
    }
    if (aimed) {
      const left = th.impactAt - cT;
      if (left < -0.05) return null;
      // inside the radius (or the whole tile for my own opponent), the intent is read
      const dRoot = Math.hypot(c.root.x + ox - f.root.x, c.root.z + oz - f.root.z);
      if (!own && dRoot > AI_TUNE.radius + 1.2) return null;
      return { left: best ? Math.min(left, best.ttc) : left, aimed: true, age: cT - th.startedAt, th, ox, oz, hit: best };
    }
    if (!best || best.ttc > AI_TUNE.horizon) return null;
    return { left: best.ttc, aimed: false, th, ox, oz, hit: best };
  }
  // the most urgent threat I have perceived (reaction time passed), as a threat in my space
  perceive() {
    const f = this.f, T = this.T;
    let best = null;
    for (const [c, ox, oz] of this.nearby()) {
      const r = this.assess(c, ox, oz);
      if (!r) continue;
      // the reaction time runs from when the blow could first be seen
      if (!this.firstSeen.has(r.th)) this.firstSeen.set(r.th, r.aimed ? T - r.age : T);
      const seen = T - this.firstSeen.get(r.th);
      const ang = Math.abs(angWrap(Math.atan2(c.root.x + ox - f.root.x, c.root.z + oz - f.root.z) - f.yaw));
      const turned = ang > 0.6 ? AI_TUNE.turned : 1;   // a knight turned away sees the blow late
      if (seen < this.p.reaction * (r.th.slow ? 0.8 : 1) * turned) continue;
      if (!best || r.left < best.left) { best = r; best.c = c; }
    }
    if (this.firstSeen.size > 24) for (const k of this.firstSeen.keys()) { if (T - this.firstSeen.get(k) > 3) this.firstSeen.delete(k); }
    if (!best) return null;
    const th = best.th;
    if (best.c === f.opp && best.ox === 0 && best.oz === 0) return Object.assign({}, th, { src: th });
    // a blow from another tile, moved into my space
    const off = (w) => { const q = w.clone(); q.x += best.ox; q.z += best.oz; return q; };
    const out = Object.assign({}, th, { src: th, foreign: true, attacker: best.c, impactAt: T + best.left, startedAt: T - this.p.reaction });
    if (best.aimed) { out.targetW = off(th.targetW); out.interceptW = th.interceptW ? off(th.interceptW) : out.targetW; }
    else {
      // a stray blade: meet it between me and where it is, at its height
      const h = best.hit, y = h.p.y;
      out.targetW = h.q.clone().setY(clamp(y, h.q.y - 0.4, h.q.y + 0.4));
      out.interceptW = out.targetW.clone().lerp(h.p, 0.45);
      const ym = y + Y0;
      out.level = ym > 1.3 ? 'head' : ym < 0.85 ? 'thigh' : 'body';
      out.zone = { head: 'head', body: 'torso', thigh: 'thigh' }[out.level];
    }
    return out;
  }
  // turn to the knight whose blow I am answering while it lasts, then back to f.opp
  faceFoe() {
    const f = this.f, c = this.foe;
    let bias = 0;
    if (c && c !== f.opp && !c.down && c.action && c.action.threat === this.foeSrc && this.T < (this.foeUntil || 0)) {
      const P = f.app, Q = c.app, ox = Q.origin && P.origin ? Q.origin.x - P.origin.x : 0, oz = Q.origin && P.origin ? Q.origin.z - P.origin.z : 0;
      const toFoe = Math.atan2(c.root.x + ox - f.root.x, c.root.z + oz - f.root.z), toOpp = Math.atan2(f.opp.root.x - f.root.x, f.opp.root.z - f.root.z);
      bias = clamp(angWrap(toFoe - toOpp), -AI_TUNE.maxBias, AI_TUNE.maxBias);
    } else if (c && c !== f.opp && this.T >= (this.foeUntil || 0)) this.foe = null;
    f.yawBias = bias;
  }
  // the yaw I can be at when the blow lands, turning toward its attacker (plan a guard there)
  yawAt(th, left) {
    const f = this.f;
    if (!th.foreign) return f.yaw;
    const P = f.app, Q = th.attacker.app, ox = Q.origin && P.origin ? Q.origin.x - P.origin.x : 0, oz = Q.origin && P.origin ? Q.origin.z - P.origin.z : 0;
    const want = Math.atan2(th.attacker.root.x + ox - f.root.x, th.attacker.root.z + oz - f.root.z);
    const dy = angWrap(want - f.yaw), lim = 2.2 * Math.max(0.05, left);
    return f.yaw + clamp(dy, -lim, lim);
  }
  // begin an action planned in the frame I will be turned to
  beginAt(yaw, act) { const f = this.f, y0 = f.yaw; f.yaw = yaw; try { return f.begin(act); } finally { f.yaw = y0; } }
  // --- levels -----------------------------------------------------------------------
  // how much armour is left at each level (0..1) on fighter g
  levelArmor(g, L) {
    let a = 0, m = 0;
    for (const k of LEVEL_PIECE[L]) for (const n in g.armor) if (n.startsWith(k)) { a += g.armor[n].hp; m += g.armor[n].max; }
    return m ? a / m : 1;
  }
  // the level to block: read the real one (skill, and time to see it), else guard the weakest
  guessLevel(th, left = 0.3) {
    const p = this.p, f = this.f, R = AI_TUNE.read;
    if (th && th.level && rnd() < clamp(p.skill * (R[0] + R[1] * clamp((left - 0.08) / 0.4, 0, 1)), 0, 0.93)) { LEVEL_LOG.guess.read++; return th.level; }
    return weighted(['head', 'body', 'thigh'].map((L) => ({ v: L, w: 0.3 + 1.9 * (1 - this.levelArmor(f, L)) + (L === 'head' ? 0.15 : 0) })));
  }

  move(dt) {
    const f = this.f, o = f.opp, d = f.distTo();
    this.circleT -= dt;
    if (this.circleT < 0) { this.circleT = rr(1.8, 5); this.circleDir = rnd() < 0.6 ? -this.circleDir : this.circleDir; }
    const to = o.root.clone().sub(f.root).setY(0); const n = to.length() || 1; to.divideScalar(n);
    const side = v3(-to.z, 0, to.x);
    // drift back toward the middle of the tile when near its edge
    const centre = f.root.clone().multiplyScalar(-1).setY(0);
    const R = this.roam;
    const edge = clamp((f.root.length() - (R - 1.0)) / 0.8, 0, 1);
    let along = clamp((d - this.want) * 0.9, -0.45, 0.45);
    const circ = 0.22 * this.circleDir * (0.4 + this.p.patience * 0.6) * (edge > 0.3 ? 0 : 1);
    const goal = f.root.clone().addScaledVector(to, along * 0.6).addScaledVector(side, circ * 0.5).addScaledVector(centre.normalize(), edge * 0.4);
    f.goal = goal; f.maxSpeed = 0.7 + 0.4 * this.p.aggression;
  }
  // --- the opponent moves: defend? --------------------------------------------
  onThreat(th) {
    const f = this.f, p = this.p;
    if (f.down) return;
    const left = th.impactAt - this.T;
    const a = f.action, mine = th.attacker === f.opp && !th.foreign;
    this.foeUntil = th.impactAt + 0.35;
    if (mine) this.mem.oppAttacks[th.s > 0 ? 'r' : 'l']++;
    if (left < 0.06) return;
    // already holding a block: bring it to the new line (late, for a parry, if skilled)
    if (a && a.name === 'block') {
      const L = this.guessLevel(th, left), y0 = f.yaw; f.yaw = this.yawAt(th, left);
      try { a.retarget(th, this.parryDelay(left), L); } finally { f.yaw = y0; }
      this.noteGuess(th, L); if (a.delay) a.reach = 0.16; return;
    }
    if (a && !(a.name === 'guard' || a.name === 'bind' || a.name === 'dodge' || (a.phase === 'wind' && rnd() < p.skill * 0.6) || a.name === 'parry')) return;
    const d = f.distTo();
    const opts = [];
    const canDodge = this.roomBehind(0.5) && left > 0.2;
    const pieceOk = this.armorAt(th.zone);
    const turned = th.foreign ? 0.8 : f.flanked() ? 0.45 : 1;
    opts.push({ v: 'block', w: (th.thrust ? 0.9 : 1.2) * (0.5 + p.skill) * (left > 0.14 ? 1 : 0.3) * (th.slow ? 0.6 : 1) * turned });
    // step back out of reach: best against thrusts and long blows
    opts.push({ v: 'dodge', w: canDodge ? (0.45 + 0.6 * (1 - p.aggression) + 0.3 * p.cunning) * (th.thrust ? 1.4 : th.close ? 1.2 : 0.8) * (th.slow ? 1.4 : 1) : 0 });
    // strike into the opening of a slow attack
    opts.push({ v: 'counter', w: !mine ? 0 : (th.slow || left > 0.5) && !th.close ? p.aggression * (0.6 + p.skill) * (left > 0.4 ? 1.4 : 0.3) : 0.05 });
    // trust the armour and strike at the same time: a trade
    opts.push({ v: 'trade', w: !mine ? 0 : pieceOk > 0.6 && !th.slow ? p.aggression * 0.45 * pieceOk : 0.02 });
    if (th.close) opts.push({ v: 'brace', w: 0.6 });
    const choice = weighted(opts);
    if (choice === 'block') {
      const delay = this.parryDelay(left), L = this.guessLevel(th, left);
      const b = this.beginAt(this.yawAt(th, left), new Block(th, { err: (1 - p.skill) * 0.16, delay, hold: 0.4, level: L }));
      this.noteGuess(th, L);
      if (delay) b.reach = 0.16;
    } else if (choice === 'dodge') {
      // step back late, so the blow is too committed to follow
      const atk = th.attacker.action, hit0 = th.attacker.stats.landed;
      this.dodge(0.55 + 0.2 * rnd(), Math.max(0, left - 0.42), th.foreign ? th.attacker : null);
      this.later(left + 0.1, () => {
        // the blow fell short
        if (th.attacker.stats.landed === hit0 && atk && !atk.clashDone) { f.app.tally('dodge', 'landed'); f.app.say(`${f.name} steps back; the ${th.label} falls short.`, 'parry', f); }
        // answer the blow that fell short (Nachreisen)
        if (mine && rnd() < 0.35 + p.aggression * 0.6) this.punish('nachreisen');
      });
    } else if (choice === 'counter' || choice === 'trade') {
      this.attackNow({ quick: true, prefer: ['zorn', 'ober', 'mittel', 'thrust'], zones: ['head', 'arm', 'shoulder'] });
    }
  }
  noteGuess(th, L) { LEVEL_LOG.blk[L]++; if (th.level) LEVEL_LOG.guess[th.level === L ? 'right' : 'wrong']++; }
  // a skilled knight raises the block late, to turn the blow aside (a parry)
  parryDelay(left) {
    const p = this.p;
    if (rnd() > p.skill * 0.75) return 0;
    // blade in place (0.45 of a 0.16 s raise) about 0.7 of the window before the blow
    return Math.max(0, left - 0.072 - PARRY_WIN * 0.7 + rr(-0.06, 0.07) * (1.2 - p.skill));
  }
  // a step straight back, after `wait` seconds
  // (away: the knight to step away from; Dodge steps straight back from where I face, and I turn toward him)
  dodge(dist, wait = 0, away = null) {
    const f = this.f;
    const dg = f.begin(new Dodge(dist, null, { wait, away }));
    f.stamina = Math.max(0, f.stamina - dg.cost); f.app.tally('dodge', 'thrown');
    return dg;
  }
  takeOrder() { const o = this.order; this.order = null; this.f.app.hud && this.f.app.hud.orderTaken(o); }
  later(dt, fn) { this.pending = { at: this.T + Math.max(0, dt), fn }; }
  armorAt(zone) { // how much armour is left where a zone would hit me (0..1)
    const f = this.f, keys = ZONE_PIECE[zone] || [];
    let best = 0;
    for (const k of keys) for (const n in f.armor) if (n.startsWith(k)) best = Math.max(best, f.armor[n].hp / f.armor[n].max);
    return best;
  }
  oppArmor(zone, s) { // opponent's armour state where I'd hit (1 intact .. 0 bare)
    const o = this.f.opp, keys = ZONE_PIECE[zone] || [];
    if (!keys.length) return 0.2;
    let v = 1, any = false;
    for (const k of keys) {
      for (const n in o.armor) {
        if (!n.startsWith(k)) continue;
        if (/_(l|r)$/.test(n) && (n.endsWith('_l') ? 1 : -1) !== s) continue;
        any = true; v = Math.min(v, o.armor[n].hp / o.armor[n].max);
      }
    }
    return any ? v : 1;
  }
  // --- choosing what to do --------------------------------------------------------
  decide() {
    const f = this.f, o = f.opp, p = this.p, d = f.distTo();
    const stam = f.stamina / 100;
    const hurt = 1 - f.hp / BODY_HP, oppHurt = 1 - o.hp / BODY_HP;
    this.want = { cutter: 1.9, thruster: 1.82, grappler: 1.45 }[p.style] - 0.3 * p.aggression + 0.25 * hurt * (1 - p.aggression);
    const oa = o.action;
    const open = oa && ['recover', 'rebound', 'stagger'].includes(oa.phase) ? 2.6 : oa && oa.name === 'bind' ? 1.2 : 1;
    // orders from the panel take precedence when they are possible
    if (this.order === 'attack' && stam > 0.15) {
      if (d > 2.1) { this.want = 1.7; this.cool = 0.25; return; }
      this.takeOrder();
      if (!this.attackNow({ open: Math.max(open, 1.5) })) this.want = d - 0.4;
      this.cool = rr(0.2, 0.4); return;
    }
    const utils = [];
    const attackW = (0.6 + p.aggression) * (1 + this.press) * open * (0.3 + stam) * (1 + this.mem.momentum * 0.3) * (1 + oppHurt * 0.5) * (d < 2.15 ? 1 : 0.15);
    utils.push({ v: 'attack', w: attackW });
    utils.push({ v: 'guard', w: this.guardT < 0 ? 0.5 + p.patience * 0.4 : 0.05 });
    utils.push({ v: 'wait', w: 0.2 + p.patience * 0.45 * (open > 1 ? 0.2 : 1) + (stam < 0.3 ? 1.2 : 0) });
    // too close: step back to the measure
    utils.push({ v: 'dodge', w: d < 1.05 && this.roomBehind(0.5) ? 0.6 + (1 - p.aggression) * 0.6 : 0 });
    // tired: hold a cover and get the breath back
    utils.push({ v: 'cover', w: stam < 0.3 ? 0.5 * (1 - stam) * (1 - p.aggression * 0.5) : 0 });
    this.guardT -= 1;
    const c = weighted(utils);
    if (c === 'attack') this.attackNow({ open });
    else if (c === 'dodge') this.dodge(0.5);
    else if (c === 'cover') f.begin(new Block(null, { hold: rr(0.7, 1.2), level: this.guessLevel(null) }));
    else if (c === 'guard') { this.newGuard(); this.guardT = rr(2, 5); }
    this.press = 0;
    const [w0, w1] = AI_TUNE.waitCool, [a0, a1] = AI_TUNE.actCool;
    this.cool = c === 'wait' ? rr(w0, w1) * (1.3 - p.aggression) : rr(a0, a1);
  }
  newGuard() {
    const f = this.f, p = this.p;
    const g = weighted(STYLE_GUARDS[p.style].map(([v, w]) => ({ v, w: v === f.guard.name ? w * 0.2 : w })));
    // which side: answer the side the opponent attacks from most
    const m = this.mem.oppAttacks;
    let s = f.lead === 'l' ? 1 : -1;
    if (rnd() < 0.35) s = m.r >= m.l ? 1 : -1;
    f.begin(new GuardShift(g, s, rr(0.42, 0.65)));
  }
  // pick a technique and a target and go
  attackNow(o = {}) {
    const f = this.f, p = this.p, d = f.distTo(), opp = f.opp;
    const s0 = f.guard.s;
    const cands = [];
    for (const k in TECHS) {
      const T = TECHS[k];
      if (o.only && k !== o.only) continue;
      if (o.prefer && !o.prefer.includes(k)) continue;
      let w = T.style[p.style];
      const inRange = d >= T.range[0] && d <= T.range[1] + (o.quick ? 0.1 : 0);
      if (!inRange && !o.only) continue;
      // the guard I'm in favours some attacks
      const gname = f.guard.name;
      if (gname === 'tag' && T.cut && k !== 'unter') w *= 1.6;
      if (gname === 'pflug' && k === 'thrust') w *= 1.7;
      if (gname === 'alber' && k === 'unter') w *= 2.0;
      // memory: what keeps getting parried loses favour
      w *= 1 / (1 + 0.5 * (this.mem.parriedBy[k] || 0));
      for (const z of (o.zones ? T.zones.filter((zz) => o.zones.includes(zz)) : T.zones)) {
        for (const s of [s0, -s0]) {
          let zw = 1;
          const arm = this.oppArmor(z, s);
          zw *= 0.55 + (1 - arm) * 2.2 * (0.4 + p.cunning);   // cracked and bare pieces draw blows
          if (z === 'head' || z === 'visor') zw *= 1.25;
          if (s !== s0) zw *= T.cut ? 0.35 : 0.8;   // cutting from the other side needs a longer wind-up

          zw *= 1 + 0.4 * (this.mem.landed[k + z] || 0);
          cands.push({ v: [k, z, s], w: w * zw });
        }
      }
    }
    if (!cands.length) { this.want = d > 1.6 ? d - 0.4 : d + 0.3; return false; }
    // levels: each level in reach gets an equal share before preferences (few techniques go low), then
    // the weakest armour draws blows and the same level again is predictable
    const lsum = {}, LL = this.lastLevels;
    for (const c of cands) { const L = ZONE_LEVEL[c.v[1]]; lsum[L] = (lsum[L] || 0) + c.w; }
    for (const c of cands) {
      const L = ZONE_LEVEL[c.v[1]];
      c.w *= (0.5 + 1.6 * (1 - this.levelArmor(opp, L))) * (LL[0] === L ? (LL[1] === L ? 0.3 : 0.6) : 1) / Math.max(1e-6, lsum[L]);
    }
    const [k, z, s] = weighted(cands);
    this.launch(k, z, s, o);
    return true;
  }
  armorTotalOpp() { const o = this.f.opp; let a = 0, m = 0; for (const n in o.armor) { a += o.armor[n].hp; m += o.armor[n].max; } return a / m; }
  aim(zone, s) {
    const f = this.f, err = (1 - this.p.skill) * 0.07;
    const m = ZONES[zone](s).add(v3(rr(-err, err), 0, rr(-err * 0.5, err * 0.5)));
    m.y = LEVEL_Y[ZONE_LEVEL[zone]]() + rr(-err, err) * 0.5;   // every blow goes to one level
    return f.opp.toWorld(m);
  }
  launch(k, z, s, o = {}) {
    const f = this.f;
    const tgt = this.aim(z, s);
    let act;
    if (k === 'thrust') act = new Thrust(k, s, tgt, { zone: z, chamberT: o.quick ? 0.18 : AI_TUNE.thrustChamber });
    else act = new Cut(k, s, tgt, { zone: z, quick: !!o.quick, tr: AI_TUNE.cutTr });
    f.begin(act);
    this.setLevel(act, ZONE_LEVEL[z]);
    f.stamina = Math.max(0, f.stamina - (act.cost || 8) * AI_TUNE.costMul);
    f.stats.thrown++; f.app.tally(k, 'thrown');
    this.lastAttack = { k, z, s, t: this.T };
    return act;
  }
  setLevel(act, L) {
    act.level = L; if (act.threat) act.threat.level = L;
    LEVEL_LOG.atk[L]++; this.lastLevels.unshift(L); this.lastLevels.length = Math.min(this.lastLevels.length, 3);
  }
  punish(why) { // the opponent is open: strike now if still possible
    const f = this.f;
    if (f.action && !['guard', 'dodge', 'parry', 'block'].includes(f.action.name)) return;
    if (f.down || f.app.state !== 'fight') return;
    f.action = null;
    this.attackNow({ quick: true, open: 3, prefer: ['zorn', 'ober', 'mittel', 'unter', 'thrust'] });
  }
  // --- events -----------------------------------------------------------------------
  onParried(att, act, passive) {
    const p = this.p;
    // riposte from the parry while the attacker recovers (Nachschlag)
    if (rnd() < (passive ? 0.45 : 0.6) + p.aggression * 0.35 + p.skill * 0.15) this.later(rr(0.03, 0.09) + (1 - p.skill) * 0.08, () => this.punish('nachschlag'));
  }
  onWasParried(by) { const k = this.lastAttack && this.lastAttack.k; if (k) this.mem.parriedBy[k] = (this.mem.parriedBy[k] || 0) + 1; this.mem.momentum = Math.max(-1, this.mem.momentum - 0.2); }
  onBeat(other) { /* blade beaten aside: the winner presses */ if (rnd() < 0.6 + this.p.aggression * 0.3) this.later(0.08, () => this.punish('press')); }
  onBind(p) {
    const f = this.f, pe = this.p;
    // feel the bind, then act: wind to the face, pull and cut the other side,
    // or let go and step back
    const feel = rr(0.14, 0.4) * (1.3 - pe.skill);
    this.later(feel, () => {
      if (!f.action || f.action.name !== 'bind' || f.down) return;
      const d = f.distTo();
      const s = f.guard.s;
      const opts = [
        { v: 'wind', w: 0.6 + pe.skill },
        { v: 'zucken', w: 0.5 + pe.cunning * 0.7 },
        { v: 'off', w: 0.3 + (1 - pe.aggression) * 0.6 },
      ];
      const c = weighted(opts);
      f.action = null;
      if (c === 'wind') { const tgt = this.aim('visor', s); this.setLevel(f.begin(new Thrust('thrust', s, tgt, { zone: 'visor', chamberT: 0.16, endGuard: 'pflug' })), 'head'); f.stats.thrown++; this.f.app.say(`${f.name} winds in the bind.`, 'bind'); }
      else if (c === 'zucken') { this.launch(pick(['ober', 'mittel']), pick(['head', 'shoulder']), -s, { quick: true }); }
      else this.dodge(0.6);
      f.stamina -= 6;
    });
  }
  onHurt(by, info) {
    const p = this.p;
    this.mem.lastHurt = this.T; this.mem.momentum = Math.max(-1, this.mem.momentum - 0.3);
    // a heavy blow makes a wary knight give ground
    if (info.body > 12 && rnd() < (1 - p.aggression) * 0.7) this.later(0.35, () => { if (!this.f.action && !this.f.down) this.dodge(0.7); });
    if (info.broke && rnd() < 0.5) this.later(0.5, () => { if (!this.f.action && !this.f.down) this.newGuard(); });
  }
  onLanded(def, info) {
    const k = this.lastAttack && this.lastAttack.k, z = this.lastAttack && this.lastAttack.z;
    if (k) this.mem.landed[k + z] = (this.mem.landed[k + z] || 0) + 1;
    this.mem.momentum = Math.min(1.5, this.mem.momentum + 0.35);
    // press the advantage with a second blow from the other side
    if (rnd() < 0.2 + this.p.aggression * 0.6 && this.f.stamina > 25) this.later(0.15, () => this.punish('combo'));
  }
}
if (typeof window !== 'undefined') window.__ai = { AI_TUNE, LEVEL_LOG, BLOCK_LEVEL, ZONES, ZONE_LEVEL };
