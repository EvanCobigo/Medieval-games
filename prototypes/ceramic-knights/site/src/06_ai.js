// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 06 ai: perception with reaction time, temperaments, utility choices,
// memory of what the opponent parries, binds, ripostes and orders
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
const ZONE_PIECE = { head: ['helmet'], visor: ['helmet'], shoulder: ['pauldron'], arm: ['rerebrace', 'vambrace'], torso: ['breastplate'], belly: ['breastplate'], thigh: ['cuisse'], knee: ['poleyn'], armpit: [] };
// technique -> zones, range (root distance) and style affinity
const TECHS = {
  zorn: { zones: ['head', 'shoulder'], range: [1.21, 2.02], style: { cutter: 1.3, thruster: 0.7, grappler: 0.7 }, cut: true },
  ober: { zones: ['head', 'shoulder', 'arm'], range: [1.11, 1.97], style: { cutter: 1.2, thruster: 0.8, grappler: 0.8 }, cut: true },
  scheitel: { zones: ['head'], range: [1.16, 1.92], style: { cutter: 1, thruster: 0.6, grappler: 0.6 }, cut: true },
  mittel: { zones: ['head', 'torso', 'arm'], range: [1.11, 1.92], style: { cutter: 1, thruster: 0.7, grappler: 0.7 }, cut: true },
  unter: { zones: ['arm', 'thigh', 'knee', 'torso'], range: [1.06, 1.87], style: { cutter: 1, thruster: 0.8, grappler: 0.8 }, cut: true },
  thrust: { zones: ['torso', 'visor', 'belly'], range: [1.06, 1.92], style: { cutter: 0.8, thruster: 1.5, grappler: 0.8 } },
};
const STYLE_GUARDS = {
  cutter: [['tag', 3], ['ochs', 1.5], ['pflug', 1], ['alber', 1.2], ['neben', 0.8], ['langort', 0.6]],
  thruster: [['pflug', 3], ['ochs', 2], ['langort', 1.5], ['alber', 0.6], ['tag', 0.6]],
  grappler: [['pflug', 2], ['alber', 1.5], ['tag', 1], ['ochs', 1]],
};

function rollPersona(seedMix) {
  const style = weighted([{ v: 'cutter', w: 1.2 }, { v: 'thruster', w: 1 }, { v: 'grappler', w: 0.8 }]);
  const p = {
    aggression: rr(0.25, 0.9), skill: rr(0.45, 0.95), cunning: rr(0, 1), patience: rr(0.2, 0.9), style,
  };
  p.reaction = clamp(0.36 - 0.17 * p.skill + rr(-0.02, 0.04), 0.17, 0.36);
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
  }
  get T() { return this.f.app.simT; }
  get roam() { return this.f.app.roam || 4.5; }
  // is there room to step back `d` metres and stay on the tile?
  roomBehind(d) { const f = this.f; return f.root.clone().addScaledVector(f.fwd(), -d).setY(0).length() < this.roam + 0.15; }
  update(dt) {
    const f = this.f, o = f.opp, app = f.app;
    if (f.down || app.state !== 'fight') return;
    // perception: the opponent's intent becomes known after the reaction time
    const th = o.action && o.action.threat;
    const turned = f.flanked() ? 1.7 : 1;   // a knight turned away sees the blow late
    if (th && th !== this.seen && this.T - th.startedAt >= this.p.reaction * (th.slow ? 0.8 : 1) * turned) { this.seen = th; this.onThreat(th); }
    if (this.pending && this.T >= this.pending.at) { const pd = this.pending; this.pending = null; pd.fn(); }
    // Block and Dodge orders are carried out at once when the knight is free to
    if (this.order === 'block' || this.order === 'dodge') {
      const a = f.action, o = this.order;
      if (a && a.name === 'block' && o === 'block') { a.until = Math.max(a.until, this.T + 1.8); this.takeOrder(); }
      else if (!a || ['guard', 'dodge', 'bind'].includes(a.name) || (a.name === 'block' && o === 'dodge')) {
        this.takeOrder();
        if (o === 'block') f.begin(new Block(null, { hold: 1.8 })); else this.dodge(0.65);
      }
    }
    if (f.action) return;
    this.cool -= dt;
    this.move(dt);
    if (this.cool > 0) return;
    this.decide();
  }
  // --- footwork while not acting ------------------------------------------------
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
    f.goal = goal; f.maxSpeed = 0.55 + 0.35 * this.p.aggression;
  }
  // --- the opponent moves: defend? --------------------------------------------
  onThreat(th) {
    const f = this.f, p = this.p;
    if (f.down) return;
    const left = th.impactAt - this.T;
    const a = f.action;
    if (th.attacker) this.mem.oppAttacks[th.s > 0 ? 'r' : 'l']++;
    if (left < 0.08) return;
    // already holding a block: bring it to the new line (late, for a parry, if skilled)
    if (a && a.name === 'block') { a.retarget(th, this.parryDelay(left)); if (a.delay) a.reach = 0.16; return; }
    if (a && !(a.name === 'guard' || a.name === 'bind' || a.name === 'dodge' || (a.phase === 'wind' && rnd() < p.skill * 0.6) || a.name === 'parry')) return;
    const d = f.distTo();
    const opts = [];
    const canDodge = this.roomBehind(0.5) && left > 0.2;
    const pieceOk = this.armorAt(th.zone);
    const turned = f.flanked() ? 0.45 : 1;
    opts.push({ v: 'block', w: (th.thrust ? 0.9 : 1.2) * (0.5 + p.skill) * (left > 0.14 ? 1 : 0.3) * (th.slow ? 0.6 : 1) * turned });
    // step back out of reach: best against thrusts and long blows
    opts.push({ v: 'dodge', w: canDodge ? (0.45 + 0.6 * (1 - p.aggression) + 0.3 * p.cunning) * (th.thrust ? 1.4 : th.close ? 1.2 : 0.8) * (th.slow ? 1.4 : 1) : 0 });
    // strike into the opening of a slow attack
    opts.push({ v: 'counter', w: (th.slow || left > 0.55) && !th.close ? p.aggression * (0.6 + p.skill) * (left > 0.45 ? 1.4 : 0.3) : 0.05 });
    // trust the armour and strike at the same time: a trade
    opts.push({ v: 'trade', w: pieceOk > 0.6 && !th.slow ? p.aggression * 0.45 * pieceOk : 0.02 });
    if (th.close) opts.push({ v: 'brace', w: 0.6 });
    const choice = weighted(opts);
    if (choice === 'block') {
      const delay = this.parryDelay(left);
      const b = f.begin(new Block(th, { err: (1 - p.skill) * 0.16, delay, hold: 0.4 }));
      if (delay) b.reach = 0.16;
    } else if (choice === 'dodge') {
      // step back late, so the blow is too committed to follow
      const atk = th.attacker.action, hit0 = th.attacker.stats.landed;
      this.dodge(0.55 + 0.2 * rnd(), Math.max(0, left - 0.42));
      this.later(left + 0.1, () => {
        // the blow fell short
        if (th.attacker.stats.landed === hit0 && atk && !atk.clashDone) { f.app.tally('dodge', 'landed'); f.app.say(`${f.name} steps back; the ${th.label} falls short.`, 'parry', f); }
        // answer the blow that fell short (Nachreisen)
        if (rnd() < 0.3 + p.aggression * 0.6) this.punish('nachreisen');
      });
    } else if (choice === 'counter' || choice === 'trade') {
      this.attackNow({ quick: true, prefer: ['zorn', 'ober', 'mittel', 'thrust'], zones: ['head', 'arm', 'shoulder'] });
    }
  }
  // a skilled knight raises the block late, to turn the blow aside (a parry)
  parryDelay(left) {
    const p = this.p;
    if (rnd() > p.skill * 0.75) return 0;
    // blade in place (0.45 of a 0.16 s raise) about 0.7 of the window before the blow
    return Math.max(0, left - 0.072 - PARRY_WIN * 0.7 + rr(-0.06, 0.07) * (1.2 - p.skill));
  }
  // a step straight back, after `wait` seconds
  dodge(dist, wait = 0) {
    const f = this.f;
    const dg = f.begin(new Dodge(dist, null, { wait }));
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
    this.want = { cutter: 1.98, thruster: 1.9, grappler: 1.5 }[p.style] - 0.25 * p.aggression + 0.25 * hurt * (1 - p.aggression);
    const oa = o.action;
    const open = oa && ['recover', 'rebound', 'stagger'].includes(oa.phase) ? 2.6 : oa && oa.name === 'bind' ? 1.2 : 1;
    // orders from the panel take precedence when they are possible
    if (this.order === 'attack' && stam > 0.15) {
      if (d > 2.1) { this.want = 1.7; this.cool = 0.25; return; }
      this.takeOrder();
      if (!this.attackNow({ open: Math.max(open, 1.5) })) this.want = d - 0.4;
      this.cool = rr(0.3, 0.6); return;
    }
    const utils = [];
    const attackW = (0.35 + p.aggression) * open * (0.3 + stam) * (1 + this.mem.momentum * 0.3) * (1 + oppHurt * 0.5) * (d < 2.15 ? 1 : 0.15);
    utils.push({ v: 'attack', w: attackW });
    utils.push({ v: 'guard', w: this.guardT < 0 ? 0.5 + p.patience * 0.4 : 0.05 });
    utils.push({ v: 'wait', w: 0.35 + p.patience * 0.8 * (open > 1 ? 0.2 : 1) + (stam < 0.35 ? 1.2 : 0) });
    // too close: step back to the measure
    utils.push({ v: 'dodge', w: d < 1.05 && this.roomBehind(0.5) ? 0.6 + (1 - p.aggression) * 0.6 : 0 });
    // tired: hold a cover and get the breath back
    utils.push({ v: 'cover', w: stam < 0.3 ? 0.5 * (1 - stam) * (1 - p.aggression * 0.5) : 0 });
    this.guardT -= 1;
    const c = weighted(utils);
    if (c === 'attack') this.attackNow({ open });
    else if (c === 'dodge') this.dodge(0.5);
    else if (c === 'cover') f.begin(new Block(null, { hold: rr(0.9, 1.6) }));
    else if (c === 'guard') { this.newGuard(); this.guardT = rr(2, 5); }
    this.cool = c === 'wait' ? rr(0.4, 1.1) * (1.4 - p.aggression) : rr(0.15, 0.45);
  }
  newGuard() {
    const f = this.f, p = this.p;
    const g = weighted(STYLE_GUARDS[p.style].map(([v, w]) => ({ v, w: v === f.guard.name ? w * 0.2 : w })));
    // which side: answer the side the opponent attacks from most
    const m = this.mem.oppAttacks;
    let s = f.lead === 'l' ? 1 : -1;
    if (rnd() < 0.35) s = m.r >= m.l ? 1 : -1;
    f.begin(new GuardShift(g, s, rr(0.55, 0.9)));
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
      if ((gname === 'pflug' || gname === 'langort' || gname === 'ochs') && k === 'thrust') w *= 1.7;
      if ((gname === 'alber' || gname === 'neben') && k === 'unter') w *= 2.0;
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
    const [k, z, s] = weighted(cands);
    this.launch(k, z, s, o);
    return true;
  }
  armorTotalOpp() { const o = this.f.opp; let a = 0, m = 0; for (const n in o.armor) { a += o.armor[n].hp; m += o.armor[n].max; } return a / m; }
  aim(zone, s) {
    const f = this.f, err = (1 - this.p.skill) * 0.07;
    const m = ZONES[zone](s).add(v3(rr(-err, err), rr(-err, err), rr(-err * 0.5, err * 0.5)));
    return f.opp.toWorld(m);
  }
  launch(k, z, s, o = {}) {
    const f = this.f;
    const tgt = this.aim(z, s);
    let act;
    if (k === 'thrust') act = new Thrust(k, s, tgt, { zone: z, chamberT: o.quick ? 0.18 : undefined });
    else act = new Cut(k, s, tgt, { zone: z, quick: !!o.quick });
    f.begin(act);
    f.stamina = Math.max(0, f.stamina - (act.cost || 8));
    f.stats.thrown++; f.app.tally(k, 'thrown');
    this.lastAttack = { k, z, s, t: this.T };
    return act;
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
    if (rnd() < (passive ? 0.35 : 0.55) + p.aggression * 0.35 + p.skill * 0.15) this.later(rr(0.04, 0.12) + (1 - p.skill) * 0.12, () => this.punish('nachschlag'));
  }
  onWasParried(by) { const k = this.lastAttack && this.lastAttack.k; if (k) this.mem.parriedBy[k] = (this.mem.parriedBy[k] || 0) + 1; this.mem.momentum = Math.max(-1, this.mem.momentum - 0.2); }
  onBeat(other) { /* blade beaten aside: the winner presses */ if (rnd() < 0.6 + this.p.aggression * 0.3) this.later(0.08, () => this.punish('press')); }
  onBind(p) {
    const f = this.f, pe = this.p;
    // feel the bind, then act: wind to the face, pull and cut the other side,
    // or let go and step back
    const feel = rr(0.2, 0.55) * (1.3 - pe.skill);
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
      if (c === 'wind') { const tgt = this.aim('visor', s); f.begin(new Thrust('thrust', s, tgt, { zone: 'visor', chamberT: 0.16, endGuard: 'ochs' })); f.stats.thrown++; this.f.app.say(`${f.name} winds in the bind.`, 'bind'); }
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
    if (rnd() < this.p.aggression * 0.6 && this.f.stamina > 30) this.later(0.25, () => this.punish('combo'));
  }
}
