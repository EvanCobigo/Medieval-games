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
const RESET_T = { rise: 1.3, recall: 1.6, mend: 2.75, fight: 3.5, flash: 0.65, cool: 2.6 };   // s after the fall
// Body separation between the two knights (Pair.separate). Torso and helm are
// capsules carried by spine_02 and head, spanning the breastplate's and the helm's
// rows (Rig.hull, Rig.body.helm); torsoR / helmR (m) their radii; margin (m) the gap
// kept. When they come closer, both hips are moved apart (equal mass, half each)
// through Fighter.sepOff, which build() adds to where the hips head, so the
// planted legs' reach (foot grip) still limits them and a leg pulled too far
// steps; the roots follow at rootK of that rate so the stance (and the feet) go
// with them. gain (1/s): how fast an overlap raises the wanted offset; w (1/s):
// the critically damped spring the offset follows; max (m): its largest size;
// decay (1/s): how fast it lets go once clear.
const BODY_SEP = window.BODY_SEP = { on: 1, torsoR: 0.16, helmR: 0.13, margin: 0.08, gain: 60, w: 28, max: 0.3, decay: 1.2, rootK: 1 };
// Body-body collision (Pair.bodyCollide), the hard pass after both knights are posed this
// frame. Each knight is a capsule set fitted to the rendered bones every step: pelvis (hip to
// hip), chest (the breastplate rows on spine_02, as BODY_SEP), helm, upper arms, forearms,
// thighs, shins; radii (m) below. Trunk / head / leg contacts slide the two knights apart
// rigidly along the ground (Fighter.shiftWorld: root, feet and rendered body together, half
// each), so what is drawn this frame never interpenetrates; BODY_SEP still keeps its soft
// margin around the trunks over time. An arm inside the opponent's body is turned out of it
// (upper arm about the shoulder, forearm about the elbow, Rig.turnB, the sword with its hand)
// and re-limited (Rig.clampJoints). The pair also remembers which side of B A stands on: roots
// never cross (no flip through), whatever a dodge, lunge or the 0.70 m root push asks.
// iters: contact passes; slop (m): extra slide past contact; armCap (rad): most an arm turns.
const BODY_COLL = window.BODY_COLL = { on: 1, iters: 3, slop: 0.003, armIters: 2, armCap: 0.5, minRoot: 0.5, slide: 2,   // slide: m/s, the most each knight is moved apart
  r: { pelvis: 0.13, chest: 0.16, head: 0.13, ua: 0.05, fa: 0.045, thigh: 0.08, shin: 0.06 } };
const BODY_CAPS = window.BODY_CAPS = ['pelvis', 'chest', 'head', 'ua_l', 'fa_l', 'ua_r', 'fa_r', 'thigh_l', 'shin_l', 'thigh_r', 'shin_r'];
const BODY_TRUNK = ['pelvis', 'chest', 'head', 'thigh_l', 'shin_l', 'thigh_r', 'shin_r'];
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
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.y = 0.004; this.ground.renderOrder = -1; this.ground.receiveShadow = true;
    this.group.add(this.ground);
    this.simT = 0; this._dt = 1 / 90; this.hitStop = 0; this.shake = 0; this.lastBlow = null;
    this.events = []; this.stats = {}; this.history = []; this.falls = { aurel: 0, vesper: 0 };
    this.state = 'fight'; this.t = 0; this.round = 1; this.fightT = 0;
    this.recorder = { event: (n, a) => this.app.show && this.app.show.event(this, n, a) }; this.replaying = false;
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
    this.capes = this.fighters.map((f) => new Cape(f, this.group));
    for (const f of this.fighters) { f.brain = new Brain(f); this.dress(f, f.house); }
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
      for (const s of fx.shards) if (!had.has(s.obj)) { s.obj.position.sub(this.origin); s.f = a[0]; s.piece = a[1]; }
    };
  }
  setOrigin(x, z) {
    this.origin.set(x, 0, z); this.group.position.copy(this.origin); this.group.updateMatrixWorld(true);
  }
  // --- who fights here: put both knights in their houses' ware, with the gold they arrived with --------
  cast(a, b, ga = null, gb = null) {
    this.fx.clear();
    [[this.fighters[0], a, ga], [this.fighters[1], b, gb]].forEach(([f, id, g]) => { this.dress(f, id); f.gold = Object.assign({}, g || {}); this.showGold(f, 0); });
  }
  dress(f, id) {
    f.house = id; f.name = HOUSES[id].name; paintMaterials(f.M, id);
    for (const n in f.pieces) paintPiece(f.pieces[n], id);
    if (f.crestOf !== id) {
      const p = f.pieces.helmet; p.charges = p.charges.filter((c) => c !== p.plume); dropCrest(p.plume);
      p.plume = mountCrest(id, p.meshes, p.bone); p.plumeHome = null; p.charges.push(p.plume); f.crestOf = id;
    }
    for (const n in f.pieces) for (const [em, r] of f.pieces[n].emblems || []) { em.geometry.dispose(); em.geometry = new T.ExtrudeGeometry(chargeShape(HOUSES[id].charge, r * 0.8), { depth: 0.003, bevelEnabled: false }); }
    this.capes[f.idx].paint(id);
    this.fx.trails[f.idx].color && this.fx.trails[f.idx].color.set(HOUSES[id].glow);
  }
  // how much of piece n its next mend fills with gold (0..1)
  goldFor(f, n) { const A = f.armor[n], d = A.broken ? 1 : 1 - A.hp / A.max; return d > 0.12 ? clamp(0.35 + 0.65 * d, 0, 1) : 0; }
  showGold(f, heat) { for (const n in f.pieces) { const u = f.pieces[n].glaze.userData.u; u.uGold.value = f.gold[n] || 0; u.uHeat.value = heat && f.gold[n] ? heat : 0; } }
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
    this.state = 'fight'; this.t = 0; this.fightT = 0; this.final = false; this.recalled = false; this.lastBlow = null; this.hitStop = 0; this.shake = 0; this.roundAt = this.simT;
    if (!first) { this.round = 1; this.falls = { aurel: 0, vesper: 0 }; this.history = []; this.stats = {}; }
    if (!first && !(app.show && app.show.on)) for (const f of this.fighters) f.gold = {};
    this.fx.clear();
    for (const f of this.fighters) {
      this.clearFighter(f);
      this.combat.reset(f);
      f.brain.reset(app.show ? rivalPersona(f.house) : undefined);
      const ru = f.idx ? app.S.runeB : app.S.runeA; f.rune = ru === 'own' ? HOUSES[f.house].rune0 : ru; this.showGold(f, 0); this.capes[f.idx].fresh = true;
      this.fx.setRune(f, f.rune);
    }
    const lead = () => (rnd() < 0.5 ? 'l' : 'r');
    A.place(0, -1.1, 0, lead()); B.place(0, 1.1, Math.PI, lead());
    for (const f of this.fighters) { f.setGuard('pflug', 1); f.pose = guardPose('pflug', 1); f.brain.newGuard(); }
    this.say(`${A.name} ${HOUSES[A.house].title} against ${B.name} ${HOUSES[B.house].title}.`, 'bout');
    if (this.focused && app.hud) app.hud.newPair(this);
  }
  clearFighter(f) {
    if (f.action && f.action.end) f.action.end(true);
    f.action = null; f.queue = []; f.lunge = null; f.goal = null; f.push.set(0, 0, 0);
    f.noAutoStep = false; f.lockYaw = false; f.lookOverride = null; f.down = false; f.won = false;
    for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; }
    f.rec && Object.values(f.rec).forEach((sp) => { sp.x = 0; sp.v = 0; });
    f.hb = { l: null, r: null };
    if (f.sepOff) { f.sepOff.set(0, 0, 0); f.sepVel.set(0, 0, 0); } if (f.rootNudge) f.rootNudge.set(0, 0, 0); this._sepWant = 0; this._bside = null;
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
    // (queued as a root nudge that the next updateRoot takes, before the rig is built from the root)
    if (L < min && L > 1e-4) { d.multiplyScalar((min - L) / L * 0.5); (A.rootNudge || (A.rootNudge = v3())).sub(d); (B.rootNudge || (B.rootNudge = v3())).add(d); }
    if (BODY_SEP.on && this.state === 'fight') this.separate(dt);
    for (const f of this.fighters) {
      const r = Math.hypot(f.root.x, f.root.z); if (r <= this.roam) continue;
      const nx = f.root.x / r, nz = f.root.z / r, over = r - this.roam; f.root.x -= nx * over; f.root.z -= nz * over;
      // a leap that meets the rope goes on along it, and stops pushing out: measured from its old
      // start it built up 20 m/s against the rope and flung the knight sideways as it ended
      if (f.lunge) { f.lunge.from.x -= nx * over; f.lunge.from.z -= nz * over; }
      const vn = f.rootVel.x * nx + f.rootVel.z * nz; if (vn > 0) { f.rootVel.x -= nx * vn; f.rootVel.z -= nz * vn; }
    }
    // the hard pass, last: this frame's rendered bodies apart (after the roam clamp, which moves roots)
    if (BODY_COLL.on && this.state === 'fight' && !A.down && !B.down && A.kinInit && B.kinInit) this.bodyCollide(A, B);
    if (this.combat) this.combat.update(dt);
    // a knight with no body left goes down (Combat reports it through onDown; this catches any it does not)
    if (this.state === 'fight' && this.combat) for (const f of this.fighters) if (f.hp <= 0 && !f.down) { this.onDown(f, f.opp, null); break; }
    this.updateReset(dt);
    // molten gold cools
    for (const f of this.fighters) for (const n in f.gold) { const u = f.pieces[n].glaze.userData.u; if (u.uHeat.value > 0) u.uHeat.value = Math.max(0, u.uHeat.value - dt / RESET_T.cool); }
    if (this.fx) this.fx.update(dt);
  }
  // --- bodies apart: the torso and helm capsules of the two knights never interpenetrate --------
  // capsule ends (rest model y) for a rig, from its breastplate and helm rows
  sepShape(f) {
    if (f._sepShape) return f._sepShape;
    const R = f.rig, H = R.hull || [], hm = R.body && R.body.helm ? R.body.helm.rows : [];
    const ty = H.length ? [H[0].y + 0.035, H[H.length - 1].y - 0.075] : [R.rmP.spine_02.y - 0.13, R.rmP.spine_02.y + 0.11];
    const wide = hm.filter((r) => r.xw > 0.1);
    const hy = wide.length > 1 ? [wide[0].y + 0.05, wide[wide.length - 1].y - 0.08] : [R.rmP.head.y + 0.01, R.rmP.head.y + 0.15];
    return (f._sepShape = { ty, hy, tz: H.length ? H[Math.floor(H.length / 2)].cz : 0 });
  }
  // world capsules [a, b, r] of f's torso and helm, into out
  sepCaps(f, out) {
    const R = f.rig, sh = this.sepShape(f), q = this._sq || (this._sq = new T.Quaternion()), t = this._st || (this._st = v3());
    const put = (bone, y, z, o) => { q.copy(R.rmQ[bone]).invert().premultiply(R.mQ[bone]); t.set(0, y, z).sub(R.rmP[bone]).applyQuaternion(q).add(R.mP[bone]); return f.toWorld(t, o); };
    out.t[0] = put('spine_02', sh.ty[0], sh.tz, out.t[0] || v3()); out.t[1] = put('spine_02', sh.ty[1], sh.tz, out.t[1] || v3());
    out.h[0] = put('head', sh.hy[0], 0.01, out.h[0] || v3()); out.h[1] = put('head', sh.hy[1], 0.01, out.h[1] || v3());
    return out;
  }
  separate(dt) {
    const [A, B] = this.fighters, S = BODY_SEP;
    if (A.down || B.down || !A.kinInit || !B.kinInit) { for (const f of this.fighters) this.sepRelax(f, dt); return; }
    const ca = this.sepCaps(A, this._sca || (this._sca = { t: [], h: [] })), cb = this.sepCaps(B, this._scb || (this._scb = { t: [], h: [] }));
    const pa = this._spa || (this._spa = v3()), pb = this._spb || (this._spb = v3());
    let worst = -9; const n = this._sn || (this._sn = v3());
    for (const [a, ra] of [[ca.t, S.torsoR], [ca.h, S.helmR]]) for (const [b, rb] of [[cb.t, S.torsoR], [cb.h, S.helmR]]) {
      const dist = segSegClosest(a[0], a[1], b[0], b[1], pa, pb), d = ra + rb + S.margin - dist;
      if (d > worst) { worst = d; n.subVectors(pb, pa).setY(0); }
    }
    // the push is along the ground, from A toward B (the line between the roots when the bodies are stacked)
    if (n.lengthSq() < 1e-6) n.set(B.root.x - A.root.x, 0, B.root.z - A.root.z);
    if (n.lengthSq() < 1e-8) n.set(0, 0, 1);
    n.normalize();
    // the wanted offset (each knight's share, m) grows while they overlap, lets go once clear
    const want = this._sepWant = worst > 0 ? Math.min(S.max, (this._sepWant || 0) + S.gain * worst * 0.5 * dt) : Math.max(0, (this._sepWant || 0) * Math.exp(-S.decay * dt) - 0.02 * dt);
    this._sepN = this._sepN || n.clone(); this._sepN.lerp(n, 1 - Math.exp(-8 * dt)).setY(0); if (this._sepN.lengthSq() > 1e-8) this._sepN.normalize();
    for (const [f, sg] of [[A, -1], [B, 1]]) {
      const o = f.sepOff || (f.sepOff = v3()), v = f.sepVel || (f.sepVel = v3());
      const tx = sg * this._sepN.x * want, tz = sg * this._sepN.z * want, w = S.w;
      v.x += dt * (w * w * (tx - o.x) - 2 * w * v.x); v.z += dt * (w * w * (tz - o.z) - 2 * w * v.z);
      const px = o.x, pz = o.z; o.x += dt * v.x; o.z += dt * v.z;
      // the root follows, so the stance (and so the feet, by steps) goes with the body
      if (want > 0.005) { const nu = f.rootNudge || (f.rootNudge = v3()); nu.x += (o.x - px) * S.rootK; nu.z += (o.z - pz) * S.rootK; }
    }
  }
  // --- body-body collision: the full capsule sets, solved on this frame's pose ----------------
  // world capsules {a, b, r} of f, keyed as BODY_CAPS, fitted to the rendered bones
  bodyCaps(f, out) {
    const R = f.rig, rr = BODY_COLL.r, mp = R.mP, sc = this.sepCaps(f, out._sep || (out._sep = { t: [], h: [] }));
    const set = (k, a, b, r) => { const c = out[k] || (out[k] = { a: v3(), b: v3(), r: 0 }); c.r = r; if (a.isVector3 && b.isVector3) { c.a.copy(a); c.b.copy(b); } return c; };
    const seg = (k, na, nb, r) => { const c = set(k, {}, {}, r); f.toWorld(mp[na], c.a); f.toWorld(mp[nb], c.b); };
    seg('pelvis', 'thigh_l', 'thigh_r', rr.pelvis);
    set('chest', sc.t[0], sc.t[1], rr.chest); set('head', sc.h[0], sc.h[1], rr.head);
    for (const s of ['l', 'r']) {
      seg('ua_' + s, 'upperarm_' + s, 'lowerarm_' + s, rr.ua); seg('fa_' + s, 'lowerarm_' + s, 'hand_' + s, rr.fa);
      seg('thigh_' + s, 'thigh_' + s, 'calf_' + s, rr.thigh); seg('shin_' + s, 'calf_' + s, 'foot_' + s, rr.shin);
    }
    return out;
  }
  // the deepest contact between capsule lists ka of ca and kb of cb: {d, n (a -> b, unit), pa, pb, ka, kb}
  capsDeepest(ca, ka, cb, kb, o) {
    o.d = -9; const pa = this._bpa || (this._bpa = v3()), pb = this._bpb || (this._bpb = v3());
    for (const x of ka) for (const y of kb) {
      const A = ca[x], B = cb[y], dist = segSegClosest(A.a, A.b, B.a, B.b, pa, pb), d = A.r + B.r - dist;
      if (d > o.d) { o.d = d; o.ka = x; o.kb = y; o.pa.copy(pa); o.pb.copy(pb); o.n.subVectors(pb, pa); }
    }
    return o;
  }
  bodyCollide(A, B) {
    const C = BODY_COLL, ca = this.bodyCaps(A, this._bca || (this._bca = {})), cb = this.bodyCaps(B, this._bcb || (this._bcb = {}));
    const o = this._bco || (this._bco = { n: v3(), pa: v3(), pb: v3() }), sh = this._bsh || (this._bsh = v3());
    const root = this._brt || (this._brt = v3()); root.set(B.root.x - A.root.x, 0, B.root.z - A.root.z);
    // no flip through: the side B stands on, as last seen; roots that crossed (or stand closer than
    // minRoot) are slid back apart along it
    const side = this._bside || (this._bside = root.lengthSq() > 1e-6 ? root.clone().normalize() : v3(0, 0, 1));
    const along = root.dot(side);
    if (along < C.minRoot) { sh.copy(side).multiplyScalar((C.minRoot - along) * 0.5); A.shiftWorld(sh.clone().negate()); B.shiftWorld(sh); this.moveCaps(ca, sh, -1); this.moveCaps(cb, sh, 1); root.addScaledVector(side, C.minRoot - along); this.collStat('root'); }
    if (root.lengthSq() > 1e-6) side.copy(root).normalize();
    // trunk, head and legs: slide the two apart along the ground
    // (a deep overlap is let out over a few steps: cleared at once, both knights hopped sideways)
    let left = C.slide * (this._dt || 1 / 90);
    for (let it = 0; it < C.iters && left > 1e-5; it++) {
      this.capsDeepest(ca, BODY_TRUNK, cb, BODY_TRUNK, o);
      if (o.d <= 0) break;
      // the horizontal slide that clears depth d along a contact normal tilted from the ground
      const fl = o.n.length(), hz = fl > 1e-6 ? Math.hypot(o.n.x, o.n.z) / fl : 1;
      const n = o.n.setY(0);
      if (n.lengthSq() < 1e-8 || n.dot(side) < 0.2 * Math.sqrt(n.lengthSq())) n.copy(side); else n.normalize();
      const s = (o.d + C.slop) / Math.max(0.35, hz);
      const mv = Math.min(0.5 * s, left); left -= mv; sh.copy(n).multiplyScalar(mv);
      A.shiftWorld(sh.clone().negate()); B.shiftWorld(sh); this.moveCaps(ca, sh, -1); this.moveCaps(cb, sh, 1);
      this.collStat('trunk');
    }
    // arms out of the opponent's body
    for (const [f, mine, theirs] of [[A, ca, cb], [B, cb, ca]]) {
      let moved = false;
      for (const s of ['l', 'r']) for (let it = 0; it < C.armIters; it++) {
        this.capsDeepest(mine, ['ua_' + s, 'fa_' + s], theirs, BODY_TRUNK, o);
        if (o.d <= 0) break;
        const n = o.n; const L = n.length(); if (L > 1e-6) n.multiplyScalar(-1 / L); else n.copy(side).multiplyScalar(f === A ? -1 : 1);
        const R = f.rig, part = o.ka.startsWith('ua') ? 0 : 1, sword = s === ((f.P && f.P.master) || 'r');
        const p = f.toModel(o.pa, this._bmp || (this._bmp = v3())), mv = f.dirToModel(n, this._bmv || (this._bmv = v3())).multiplyScalar(o.d + C.slop);
        const piv = (this._bpv || (this._bpv = v3())).copy(R.mP[(part ? 'lowerarm_' : 'upperarm_') + s]);
        R._hbud = {};
        R.turnB(s, part, piv, p, mv, C.armCap, sword);
        moved = true; this.collStat('arm');
        this.bodyCaps(f, mine);
      }
      if (moved) { f.reposeArms(); this.bodyCaps(f, mine); }
    }
  }
  moveCaps(c, d, sg) { for (const k of BODY_CAPS) { c[k].a.addScaledVector(d, sg); c[k].b.addScaledVector(d, sg); } for (const v of [...c._sep.t, ...c._sep.h]) v.addScaledVector(d, sg); }
  collStat(k) { const s = this.collN || (this.collN = {}); s[k] = (s[k] || 0) + 1; }
  sepRelax(f, dt) {
    if (!f.sepOff) return;
    const o = f.sepOff, v = f.sepVel, w = BODY_SEP.w;
    v.x += dt * (-w * w * o.x - 2 * w * v.x); v.z += dt * (-w * w * o.z - 2 * w * v.z); o.x += dt * v.x; o.z += dt * v.z;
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
    this.falls[D.side]++;
    const blow = this.lastBlow ? this.lastBlow.line : '';
    this.history.push({ n: this.round, winner: W.name, loser: D.name, time: this.fightT, blow, wp: W.persona, dp: D.persona, whp: W.hp, wa: this.combat.armorTotal(W), da: this.combat.armorTotal(D), t: this.simT });
    const show = this.app.show, last = show && show.decides(this, W); this.final = !!last;
    this.say(last ? `${D.name} goes down and stays down. ${W.name} takes the bout.` : `${D.name} goes down. The gold is already on the fire.`, 'down', W);
    if (show) { show.onDown(this, D, W); if (last) show.decided(this, D, W); }
    if (this.focused && this.app.director && this.app.director.onDown) this.app.director.onDown(this, D, W);
  }
  // measure positions on the line between the knights, about the tile centre
  measureGoal(f) {
    const [A, B] = this.fighters;
    const ax = B.root.clone().sub(A.root).setY(0); if (ax.lengthSq() < 1e-6) ax.set(0, 0, 1); ax.normalize();
    return ax.multiplyScalar(f === A ? -1.1 : 1.1);
  }
  updateReset(dt) {
    if (this.state === 'fight' || this.state === 'intro' || this.final) return;
    const t = this.t, [A, B] = this.fighters, R = RESET_T;
    const D = A.down ? A : B.down ? B : null, W = D ? D.opp : null;
    if (this.state === 'down' && t >= R.rise) {
      this.state = 'rise';
      if (D && D.action && D.action.name === 'collapse') D.action.rise();
      if (W && (!W.action || W.action.name === 'guard')) { W.goal = this.measureGoal(W); W.maxSpeed = 0.8; }
    }
    // the pieces lift off the floor and fly home before the plates close over them
    if (this.state === 'rise' && t >= R.recall && !this.recalled) { this.recalled = true; this.fx.recall(R.mend - R.recall); }
    if (this.state === 'rise' && t >= R.mend) {
      this.recalled = false;
      this.state = 'mend'; this.mendT = t;
      this.fx.clear();
      for (const f of this.fighters) {
        const order = f.brain ? f.brain.order : null;
        if (f.action && f.action.name === 'collapse') { const a = f.action; f.action = null; a.end && a.end(); }
        for (const n in f.pieces) { const g = this.goldFor(f, n); if (g) f.gold[n] = Math.max(f.gold[n] || 0, g); }
        this.combat.reset(f); this.showGold(f, 1);
        if (f.brain) { f.brain.reset(f.persona); f.brain.order = order; }
        f.down = false;
        if (!f.action) { f.goal = this.measureGoal(f); f.maxSpeed = 0.8; }
        this.mendGlow(f);
      }
      this.round++;
      this.say(`Mended in gold. Round ${this.round}.`, 'bout'); this.sound && this.sound.mend();
    }
    if (this.state === 'mend') {
      // the armour comes back with a warm flash that fades
      const u = clamp((t - this.mendT) / R.flash, 0, 1), v = 0.75 * (1 - u) * (1 - u);
      for (const f of this.fighters) for (const n in f.pieces) f.pieces[n].glaze.userData.u.uFlash.value = v;
      if (t >= R.fight) {
        this.state = 'fight'; this.fightT = 0; this.lastBlow = null; this.roundAt = this.simT;
        for (const f of this.fighters) { f.goal = null; if (f.brain && !f.action) f.brain.newGuard(); }
      }
    }
  }
  // a winner made whole while they stand there: gold in the seams, the plates back on
  mendOne(f) {
    for (const n in f.pieces) { const g = this.goldFor(f, n); if (g) f.gold[n] = Math.max(f.gold[n] || 0, g); }
    this.fx.tidy(f); const hp = f.hp; this.combat.reset(f); f.hp = hp; this.showGold(f, 1); this.mendGlow(f); this.sound && this.sound.mend();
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
  // cloth and windmills, on the frame's (slowed) time
  drape(dt) { for (const c of this.capes) c.update(dt); for (const f of this.fighters) { const g = f.pieces.helmet.plume; if (g && g.userData.spin) g.userData.spin.rotation.z -= dt * (2.2 + 9 * Math.min(1, f.rootVel.length())); } }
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
// closest points of segments p1-q1 and p2-q2 (into c1, c2); returns their distance (Ericson 5.1.9)
window.segSegClosest = segSegClosest;
function segSegClosest(p1, q1, p2, q2, c1, c2) {
  const d1 = segSegClosest._d1 || (segSegClosest._d1 = v3()), d2 = segSegClosest._d2 || (segSegClosest._d2 = v3()), r = segSegClosest._r || (segSegClosest._r = v3());
  d1.subVectors(q1, p1); d2.subVectors(q2, p2); r.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s = 0, t = 0;
  if (a > 1e-9 || e > 1e-9) {
    if (a <= 1e-9) t = clamp(f / e, 0, 1);
    else { const c = d1.dot(r);
      if (e <= 1e-9) s = clamp(-c / a, 0, 1);
      else { const b = d1.dot(d2), den = a * e - b * b; s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
        t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } } }
  }
  c1.copy(p1).addScaledVector(d1, s); c2.copy(p2).addScaledVector(d2, t);
  return c1.distanceTo(c2);
}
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
