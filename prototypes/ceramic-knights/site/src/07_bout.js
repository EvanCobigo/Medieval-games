// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 07 pair: two knights fighting on their own square of ground, as a tile
// ============================================================================
// A Pair is self-contained: its two Fighters, their Brains, a Combat, an FX
// set and a square patch of the arena floor, all under one Group. Everything
// inside a pair works in the pair's own coordinates (its tile centre is the
// origin), so Fighter, Combat, Brain and FX see exactly what they saw when
// there was one pair in the middle of the lists; the Group's position puts
// the tile on the field. There is no bout: the two fight on. When one has no
// body left he goes down on a knee, the other steps back, the beaten knight
// gets up, both are re-armed (the armour flashes back whole) and they go on.
//
// The pair is also the `app` its Fighters, Combat, Brains and FX are given.
// These are the fields they read from it (see PAIR_CTX_FIELDS); nothing in a
// pair reaches the App or another pair except through the getters below.
const TILE = 6;              // side of one tile, m
const PAIR_ROAM = 2.3;       // a knight's root is kept this close to the tile centre, m
const RESET_T = { rise: 1.3, mend: 2.1, fight: 2.8, flash: 0.65 };   // s after the fall
const PAIR_CTX_FIELDS = ['fighters', 'simT', '_dt', 'fx', 'combat', 'hitStop', 'shake', 'lastBlow', 'say', 'tally', 'paceDamage', 'paceTempo',
  'bout', 'state', 'roam', 'hud', 'sound', 'scene', 'R', 'cam', 'recorder', 'replaying'];

// knocked down: reel, the knees go onto the rear knee with the sword slack at the side, and
// (when rise() is called) back up onto the guard. No bow, no planted point.
class Collapse extends Act {
  constructor(dirW = null) { super('collapse'); this.dirW = dirW ? dirW.clone().setY(0) : null; this.riseAt = Infinity; this.riseDur = 0.75; this.committed = true; }
  init() {
    const f = this.f;
    if (this.dirW && this.dirW.lengthSq() > 1e-4) f.push.addScaledVector(this.dirW.normalize(), 1.1);
    this.reel = this.start.clone(); this.reel.H.y -= 0.14; this.reel.H.z -= 0.06; this.reel.b.cp = -0.14; this.reel.b.crouch = 0.08;
    this.down = guardPose('rest', 1); this.down.H.y -= 0.14; this.down.H.x -= 0.05;
    this.down.b.crouch = 0.36 * LEG_K; this.down.b.cp = 0.2; this.down.b.nod = 0.1; this.down.b.weight = 0.5;
    this.up = guardPose('pflug', 1);
    f.noAutoStep = true; f.lockYaw = false;
    this.lead = f.lead; this.rear = OTHER[f.lead];
    this.leadP = f.toModel(f.feet[this.lead].p); this.rearP = f.toModel(f.feet[this.rear].p);
  }
  rise() { if (this.riseAt === Infinity) this.riseAt = this.t; }
  // how far down onto the knee, 0..1
  kneel(t) {
    const down = clamp((t - 0.35) / 0.75, 0, 1);
    const up = this.riseAt === Infinity ? 0 : clamp((t - this.riseAt) / this.riseDur, 0, 1);
    return easeIO(down) * (1 - easeIO(up));
  }
  update() {
    const f = this.f, t = this.t;
    if (t < 0.35) { this.phase = 'reel'; this.blend(this.reel, t / 0.35, easeOut); }
    else if (this.riseAt === Infinity) { this.phase = 'down'; f.pose.lerp(this.reel, this.down, easeIO(clamp((t - 0.35) / 0.75, 0, 1))); }
    else { this.phase = 'rise'; f.pose.lerp(this.down, this.up, easeIO(clamp((t - this.riseAt) / this.riseDur, 0, 1))); }
    const e = this.kneel(t);
    const lp = this.leadP.clone(); lp.z = lerp(lp.z, 0.24, e); lp.x = lerp(lp.x, SIDE[this.lead] * 0.12, e);
    const rp = this.rearP.clone(); rp.z = lerp(rp.z, -0.34, e); rp.x = lerp(rp.x, SIDE[this.rear] * 0.11, e); rp.y = lerp(ANKLE_Y, Y0 + 0.11, e);
    f.feet[this.lead].override = { p: lp, yaw: 0, pitch: 0 };
    f.feet[this.rear].override = { p: rp, yaw: lerp(SIDE[this.rear] * 0.9, 0, e), pitch: lerp(0, 1.25, e), kneel: e > 0.3 };
    if (this.riseAt !== Infinity && t >= this.riseAt + this.riseDur) this.done = true;
  }
  end() {
    const f = this.f;
    // put the feet back where the override left them, then let the stance take over
    for (const s of ['l', 'r']) { const o = f.feet[s].override; if (o) f.toWorld(o.p, f.feet[s].p); f.feet[s].override = null; }
    f.noAutoStep = false;
    f.setGuard('pflug', 1);
  }
}

// the knight left standing: the sword goes up overhead, then comes to rest on the shoulder.
// Used for the battle's b_victory clip; the live pairs have no winner's ceremony.
class Triumph extends Act {
  constructor() { super('triumph'); }
  init() {
    this.raised = new Pose().setSword(reachFit(v3(-0.06, 1.5, 0.12)), v3(0.06, 1, 0.1).normalize(), v3(1, 0, 0)).setGrip('normal');
    this.raised.b.cp = -0.06; this.raised.b.weight = 0.5;
    this.shoulder = guardPose('tag', 1); this.shoulder.b.cy = -0.1; this.shoulder.b.crouch = 0; this.shoulder.b.weight = 0.5;
  }
  update() {
    const t = this.t, f = this.f;
    this.phase = 'triumph';
    if (t < 0.7) this.blend(this.raised, t / 0.7);
    else if (t < 1.5) f.pose.copy(this.raised);
    else if (t < 2.3) f.pose.lerp(this.raised, this.shoulder, easeIO((t - 1.5) / 0.8));
    else f.pose.copy(this.shoulder);
  }
}

class Pair {
  constructor(app, idx) {
    this.app = app; this.idx = idx;
    this.origin = v3();
    this.group = new T.Group(); this.group.name = 'pair' + idx;
    app.scene.add(this.group);
    // the patch of arena floor this pair stands on; patches tile without a seam
    this.ground = new T.Mesh(app.world.patchGeo, app.world.patchMat);
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.y = 0.002; this.ground.receiveShadow = true;
    this.group.add(this.ground);
    this.simT = 0; this._dt = 1 / 90; this.hitStop = 0; this.shake = 0; this.lastBlow = null;
    this.events = []; this.stats = {}; this.history = []; this.falls = { aurel: 0, vesper: 0 };
    this.state = 'fight'; this.t = 0; this.round = 1; this.fightT = 0;
    this.recorder = null; this.replaying = false;
    this.roam = PAIR_ROAM;
    this.bout = this;   // Combat reports a knight with nothing left through app.bout.onDown
    // the object handed to Fighter/Combat/Brain/FX as their `app`; a recording proxy when tracing
    const ctx = window.__CTX_TRACE ? traceCtx(this) : this;
    this.fighters = [];
    for (let i = 0; i < 2; i++) {
      const k = T.SkeletonUtils.clone(app.gltf.scene);
      const dress = dressKnight(k, i ? 'vesper' : 'aurel');
      this.group.add(k);
      const f = new Fighter(ctx, i, k);
      Object.assign(f, dress);
      f.stamina = 100;
      this.fighters.push(f);
    }
    const [A, B] = this.fighters;
    A.opp = B; B.opp = A;
    this.combat = new Combat(ctx);
    this.fx = new FX(ctx);
    this.patchFx();
    for (const f of this.fighters) f.brain = new Brain(f);
    this.start(true);
  }
  // --- what Fighter/Combat/Brain/FX read from their `app` -----------------------------------
  get scene() { return this.group; }          // effects live in the pair's own space
  get R() { return this.app.R; }
  get cam() { return this.app.cam; }
  get focused() { return this.app.focus === this; }
  get hud() { return this.focused ? this.app.hud : null; }
  get sound() { return this.focused ? this.soundHere() : null; }
  get paceDamage() { return this.app.paceDamage; }
  get paceTempo() { return this.app.paceTempo; }
  // the shared Sound, placing events by where they are on the field rather than in the pair
  soundHere() {
    const S = this.app.sound; if (!S) return null;
    if (!this._snd || this._sndBase !== S) {
      const o = this.origin, s = Object.create(S);
      s.place = (p) => Sound.prototype.place.call(S, p ? p.clone().add(o) : p);
      this._snd = s; this._sndBase = S;
    }
    return this._snd;
  }
  // FX cuts shards from the skinned armour in world space; bring them into the pair's space
  patchFx() {
    const fx = this.fx, shatter = fx.shatter.bind(fx);
    fx.shatter = (...a) => {
      const had = new Set(fx.shards.map((s) => s.obj));
      shatter(...a);
      for (const s of fx.shards) if (!had.has(s.obj)) s.obj.position.sub(this.origin);
    };
  }
  setOrigin(x, z) {
    this.origin.set(x, 0, z); this.group.position.copy(this.origin); this.group.updateMatrixWorld(true);
  }
  // --- the record ---------------------------------------------------------------------------
  say(text, kind = 'info', f = null) {
    this.events.push({ t: +this.simT.toFixed(2), kind, text, who: f ? f.name : null });
    if (this.events.length > 300) this.events.splice(0, 100);
    if (this.focused && this.app.hud) this.app.hud.say(text, kind, f, this);
  }
  tally(tech, key) { const t = this.stats[tech] || (this.stats[tech] = { thrown: 0, landed: 0, parried: 0, blocked: 0, bound: 0, broke: 0, impaled: 0 }); t[key]++; }
  // --- a fresh start (first time, or Restart): new tempers, knights at their marks -------------
  start(first = false) {
    const app = this.app, [A, B] = this.fighters;
    this.state = 'fight'; this.t = 0; this.fightT = 0;
    if (!first) { this.round = 1; this.falls = { aurel: 0, vesper: 0 }; this.history = []; this.stats = {}; }
    this.fx.clear();
    for (const f of this.fighters) {
      this.clearFighter(f);
      this.combat.reset(f);
      f.brain.reset();
      f.rune = f.idx ? app.S.runeB : app.S.runeA;
      this.fx.setRune(f, f.rune);
    }
    const lead = () => (rnd() < 0.5 ? 'l' : 'r');
    A.place(0, -1.1, 0, lead()); B.place(0, 1.1, Math.PI, lead());
    for (const f of this.fighters) { f.setGuard('pflug', 1); f.pose = guardPose('pflug', 1); f.brain.newGuard(); }
    this.say(`Aurel, ${personaWords(A.persona)}, against Vesper, ${personaWords(B.persona)}.`, 'bout');
    if (this.focused && app.hud) app.hud.newPair(this);
  }
  clearFighter(f) {
    if (f.action && f.action.end) f.action.end(true);
    f.action = null; f.queue = []; f.lunge = null; f.goal = null; f.push.set(0, 0, 0);
    f.noAutoStep = false; f.lockYaw = false; f.lookOverride = null; f.down = false; f.won = false;
    for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; }
    f.rec && Object.values(f.rec).forEach((sp) => { sp.x = 0; sp.v = 0; });
    f.hb = { l: null, r: null };
  }
  // --- one sim step -------------------------------------------------------------------------------
  step(dt) {
    this._dt = dt; this.simT += dt; this.t += dt;
    if (this.state === 'fight') this.fightT += dt;
    const freeze = this.app.debugFreeze;
    for (const f of this.fighters) if (f.brain && !freeze) f.brain.update(dt);
    for (const f of this.fighters) f.update(dt);
    // keep the knights from walking through each other, and on their own square
    const [A, B] = this.fighters;
    const d = v3(B.root.x - A.root.x, 0, B.root.z - A.root.z), L = d.length(), min = 0.7;
    if (L < min && L > 1e-4) { d.multiplyScalar((min - L) / L * 0.5); A.root.sub(d); B.root.add(d); }
    for (const f of this.fighters) { const r = Math.hypot(f.root.x, f.root.z); if (r > this.roam) { f.root.x *= this.roam / r; f.root.z *= this.roam / r; } }
    if (this.combat) this.combat.update(dt);
    // a knight with no body left goes down (Combat reports it through onDown; this catches any it does not)
    if (this.state === 'fight' && this.combat) for (const f of this.fighters) if (f.hp <= 0 && !f.down) { this.onDown(f, f.opp, null); break; }
    this.updateReset(dt);
    if (this.fx) this.fx.update(dt);
  }
  // advance by a frame's worth of time: substeps of at most 1/90 s; a heavy blow briefly slows this pair
  advance(dt) {
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.04; }
    const n = Math.max(1, Math.ceil(dt / (1 / 90) - 1e-6));
    for (let i = 0; i < n; i++) this.step(dt / n);
  }
  // --- down, apart, re-armed, on again ----------------------------------------------------------
  onDown(D, W) {
    if (this.state !== 'fight') return;
    this.state = 'down'; this.t = 0;
    D.down = true; W.queue = []; D.queue = [];
    const dir = W.root.clone().sub(D.root).setY(0).negate();
    D.begin(new Collapse(dir));
    if (!W.action || !['stagger', 'collapse'].includes(W.action.name)) W.begin(new Dodge(0.5, ['pflug', 1]));
    else W.queue.push(new Dodge(0.5, ['pflug', 1]));
    this.falls[D.house]++;
    const blow = this.lastBlow ? this.lastBlow.line : '';
    this.history.push({ n: this.round, winner: W.name, loser: D.name, time: this.fightT, blow, wp: W.persona, dp: D.persona, whp: W.hp, wa: this.combat.armorTotal(W), da: this.combat.armorTotal(D), t: this.simT });
    this.say(`${D.name} goes down. Both step back to re-arm.`, 'down', W);
    if (this.focused && this.app.director && this.app.director.onDown) this.app.director.onDown(this, D, W);
  }
  // measure positions on the line between the knights, about the tile centre
  measureGoal(f) {
    const [A, B] = this.fighters;
    const ax = B.root.clone().sub(A.root).setY(0); if (ax.lengthSq() < 1e-6) ax.set(0, 0, 1); ax.normalize();
    return ax.multiplyScalar(f === A ? -1.1 : 1.1);
  }
  updateReset(dt) {
    if (this.state === 'fight') return;
    const t = this.t, [A, B] = this.fighters, R = RESET_T;
    const D = A.down ? A : B.down ? B : null, W = D ? D.opp : null;
    if (this.state === 'down' && t >= R.rise) {
      this.state = 'rise';
      if (D && D.action && D.action.name === 'collapse') D.action.rise();
      if (W && (!W.action || W.action.name === 'guard')) { W.goal = this.measureGoal(W); W.maxSpeed = 0.8; }
    }
    if (this.state === 'rise' && t >= R.mend) {
      this.state = 'mend'; this.mendT = t;
      this.fx.clear();
      for (const f of this.fighters) {
        const order = f.brain ? f.brain.order : null;
        if (f.action && f.action.name === 'collapse') { const a = f.action; f.action = null; a.end && a.end(); }
        this.combat.reset(f);
        if (f.brain) { f.brain.reset(f.persona); f.brain.order = order; }
        f.down = false;
        if (!f.action) { f.goal = this.measureGoal(f); f.maxSpeed = 0.8; }
        this.mendGlow(f);
      }
      this.round++;
      this.say(`The armour is whole again. Round ${this.round}.`, 'bout');
    }
    if (this.state === 'mend') {
      // the armour comes back with a warm flash that fades
      const u = clamp((t - this.mendT) / R.flash, 0, 1), v = 0.75 * (1 - u) * (1 - u);
      for (const f of this.fighters) for (const n in f.pieces) f.pieces[n].glaze.userData.u.uFlash.value = v;
      if (t >= R.fight) {
        this.state = 'fight'; this.fightT = 0;
        for (const f of this.fighters) { f.goal = null; if (f.brain && !f.action) f.brain.newGuard(); }
      }
    }
  }
  // a rising shimmer of glaze-coloured motes over each piece as it is made whole
  mendGlow(f) {
    const fx = this.fx; if (!fx || !fx.sparks) return;
    const H = HOUSES[f.house], rig = f.rig;
    for (const n in f.pieces) {
      const b = f.pieces[n].bone && rig.mP[f.pieces[n].bone]; if (!b) continue;
      const p = f.toWorld(b.clone());
      for (let i = 0; i < 3; i++) fx.sparks.emit(p.clone().add(v3(rr(-0.06, 0.06), rr(-0.04, 0.06), rr(-0.06, 0.06))), v3(rr(-0.2, 0.2), rr(0.5, 1.2), rr(-0.2, 0.2)), rr(0.4, 0.8), 0.05, 0.015, 0xfff3d6, H.glow, 1.5, 0.6, 0.9);
    }
  }
  setVisible(on) { this.group.visible = on; }
  // per rendered frame: point sizes follow the canvas, and pools with nothing alive are not drawn
  fxFrame() {
    const fx = this.fx; if (!fx) return;
    fx.frame();
    for (const pool of [fx.sparks, fx.streaks, fx.dust]) if (pool && pool.p) pool.mesh.visible = pool.p.some((q) => q.life > 0);
    if (fx.chips && fx.chips.p) fx.chips.mesh.visible = fx.chips.p.some((q) => q.on);
    if (fx.trails) for (const t of fx.trails) t.mesh.visible = t.samples.length > 0;
  }
}

// a recording stand-in for a pair, for checking which fields its parts read (set window.__CTX_TRACE before load)
function traceCtx(pair) {
  const reads = window.__ctxReads || (window.__ctxReads = {});
  return new Proxy(pair, {
    get(t, k) {
      if (typeof k === 'string') reads[k] = (reads[k] || 0) + 1;
      const v = Reflect.get(t, k);
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) { if (typeof k === 'string') reads['=' + k] = (reads['=' + k] || 0) + 1; t[k] = v; return true; },
  });
}
