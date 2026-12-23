// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 12 show: what turns a fight into a tournament worth watching. The bracket of
// eight, the heat of the crowd, slow-motion moments, the replay, and backing.
// ============================================================================
// The Show runs on real time from App.frame, never from Pair.step, so tests and
// clip baking that step a pair by hand see the plain endless fight.
const SHOW = {
  wins: 2, intro: 5.2, result: 5.4, crown: 13, whole: 1.3,        // rounds to win a bout; seconds each card is up, and until the winner is whole
  replay: { keep: 2.4, rate: 0.34, after: 1.5, tail: 0.55 },   // sim s kept, playback rate, real s after the fall, sim s after the blow
  // slow motion: [rate, real seconds held, seconds before another of its kind]
  slow: { shatter: [0.3, 0.42, 7], impale: [0.22, 0.6, 5], down: [0.16, 1.15, 0], parry: [0.45, 0.22, 11] },
  heat: { clash: 0.05, parry: 0.14, hit: 0.07, shatter: 0.36, impale: 0.4, down: 1, idle: 0.14, decay: 0.24 },
};
const ROUND_NAME = ['Quarter-final', 'Semi-final', 'Final'];

class Show {
  constructor(app) {
    this.app = app; this.heat = 0.2; this.phase = 'idle'; this.t = 0; this.scale = 1; this.slowLeft = 0; this.slowRate = 1; this.last = {};
    this.buf = []; this.ev = []; this.rep = null; this.scars = {}; this.backed = null; this.eye = { right: 0, of: 0 }; this.champion = null; this.edition = 0;
  }
  get on() { return this.app.S.format === 'tourney' && this.app.grid === 1 && this.app.S.mode === 'duel'; }
  get P() { return this.app.focus; }
  // --- the bracket ---------------------------------------------------------------------------------
  newTournament() {
    this.edition++; this.scars = {}; this.champion = null;
    // Aurel and Vesper are drawn in opposite halves; the other six fall where they fall
    const rest = RIVALS.filter((r) => r !== 'aurel' && r !== 'vesper'); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    this.bracket = [[['aurel', rest[0]], [rest[1], rest[2]], [rest[3], rest[4]], [rest[5], 'vesper']], [[null, null], [null, null]], [[null, null]]];
    this.won = [[null, null, null, null], [null, null], [null]]; this.stage = 0; this.slot = 0;
    this.startBout();
  }
  startBout() {
    const [a, b] = this.bracket[this.stage][this.slot], P = this.app.pairs[0];
    this.endReplay(); this.buf = []; this.ev = []; this.backed = null; this.scale = 1; this.slowLeft = 0;
    P.cast(a, b, this.scars[a], this.scars[b]); P.start(); P.state = 'intro';
    for (const f of P.fighters) f.begin(new Salute());
    this.phase = 'intro'; this.t = 0; this.heat = Math.max(this.heat, 0.45);
    const app = this.app; app.world.setSides(a, b); app.hud && (app.hud.dip(), app.hud.versus(this, P)); app.director && app.director.intro();
    app.sound && app.sound.horn();
  }
  begin() { const P = this.P; if (this.phase !== 'intro') return; for (const f of P.fighters) if (f.action && f.action.name === 'salute') f.begin(new GuardShift('pflug', 1, 0.6)); P.state = 'fight'; P.t = 0; this.phase = 'fight'; this.t = 0; this.app.hud.versus(null); this.app.director && this.app.director.newPair(true); this.app.sound && this.app.sound.bell(); }
  back(i) { if (this.phase !== 'intro') return; this.backed = this.backed === i ? null : i; this.app.hud.versus(this, this.P); }
  next() {
    if (this.stage === 2) return this.newTournament();
    if (++this.slot >= this.bracket[this.stage].length) { this.stage++; this.slot = 0; }
    this.startBout();
  }
  get boutName() { return this.stage === 2 ? 'The final' : `${ROUND_NAME[this.stage]} ${this.slot + 1}`; }
  // called by Pair.onDown; true when this fall decides the bout (the loser stays down)
  decides(P, W) { return this.on && !this.app.S.paused && this.phase === 'fight' && P === this.app.pairs[0] && P.falls[W.side === 'aurel' ? 'vesper' : 'aurel'] >= SHOW.wins; }
  decided(P, D, W) {
    this.phase = 'decided'; this.t = 0; this.W = W; this.D = D; this.replayed = false;
    this.won[this.stage][this.slot] = W.house;
    if (this.stage < 2) this.bracket[this.stage + 1][this.slot >> 1][this.slot % 2] = W.house;
    // the gold each knight leaves with comes back with them in the next bout
    for (const f of P.fighters) this.scars[f.house] = Object.assign({}, f.gold, Object.fromEntries(Object.keys(f.armor).filter((n) => f.armor[n].hp < f.armor[n].max).map((n) => [n, Math.max(f.gold[n] || 0, P.goldFor(f, n))])));
    if (this.backed !== null) { this.eye.of++; if (P.fighters[this.backed] === W) this.eye.right++; }
  }
  // --- what the fight reports: every FX event of every pair on the field -----------------------------
  event(P, name, args) {
    if (P !== this.P) return;
    if (this.rep) return;
    this.ev.push({ t: P.simT, name, args }); const H = SHOW.heat, S = this.app.sound;
    if (name === 'clash') { const parry = args[4] === 'parried'; this.warm(parry ? H.parry : H.clash); if (parry && args[1] > 0.7) this.slow('parry'); }
    if (name === 'hit') { const i = args[2]; this.warm(i.impale ? H.impale : H.hit * i.power); if (i.impale) { this.slow('impale'); S && S.crowd('gasp', 0.8); } }
    if (name === 'shatter') { this.warm(H.shatter); this.slow('shatter'); S && S.crowd('ooh', 0.7); if (this.app.post) this.app.post.flash = Math.max(this.app.post.flash, 0.05); }
  }
  warm(x) { this.heat = clamp(this.heat + x, 0, 1); }
  onDown(P, D, W) { if (P !== this.P) return; this.warm(1); this.slow('down'); const S = this.app.sound; S && S.crowd('roar', 1); this.app.director && this.app.director.finish(D, W); }
  slow(kind) {
    if (!this.app.S.cinema || this.app.S.mode !== 'duel') return;
    const [rate, dur, gap] = SHOW.slow[kind], now = performance.now() / 1000; if (now - (this.last[kind] || -99) < gap) return;
    this.last[kind] = now; if (this.slowLeft > 0 && this.slowRate < rate) return;
    this.slowRate = rate; this.slowLeft = dur;
  }
  // --- the recorder: bone transforms, blade, cape and plate state of both knights each frame ----------
  record() {
    const P = this.P; if (!P || !this.on || !this.app.S.replays || this.phase !== 'fight' && this.phase !== 'decided') return;
    const fr = { t: P.simT, f: P.fighters.map((f) => {
      const B = f._recB || (f._recB = Object.values(f.rig.bones)), a = new Float32Array(B.length * 7), n = Object.keys(f.pieces); let k = 0;
      for (const b of B) { const q = b.quaternion, p = b.position; a[k++] = q.x; a[k++] = q.y; a[k++] = q.z; a[k++] = q.w; a[k++] = p.x; a[k++] = p.y; a[k++] = p.z; }
      const c = P.capes && P.capes[f.idx], cp = c && new Float32Array(c.geo.attributes.position.array);
      return { a, x: f.root.x, z: f.root.z, yaw: f.yaw, vis: n.map((m) => f.armor[m].broken ? 0 : 1), crack: n.map((m) => f.pieces[m].glaze.userData.u.uCrack.value), flash: n.map((m) => f.pieces[m].glaze.userData.u.uFlash.value), heat: n.map((m) => f.pieces[m].glaze.userData.u.uHeat.value), cp, tip: f.swordW.tip.toArray(), base: f.swordW.base.toArray(), dir: f.swordW.dir.toArray(), swing: !!(f.action && (f.action.phase === 'strike' || f.action.phase === 'extend')) };
    }) };
    this.buf.push(fr); const old = fr.t - SHOW.replay.keep - 2; while (this.buf.length && this.buf[0].t < old) this.buf.shift(); while (this.ev.length && this.ev[0].t < old) this.ev.shift();
  }
  startReplay() {
    const P = this.P, blow = P.lastBlow ? P.lastBlow.t : P.simT, t1 = Math.min(P.simT, blow + SHOW.replay.tail), t0 = Math.max(blow - SHOW.replay.keep, P.roundAt || 0);   // never back past the bell into the mending
    const fr = this.buf.filter((x) => x.t >= t0 && x.t <= t1); if (fr.length < 8) return false;
    this.rep = { fr, i: 0, t: fr[0].t, t1: fr[fr.length - 1].t, ev: this.ev.filter((e) => e.t > fr[0].t && e.t <= t1), e: 0, blow, end: this.buf[this.buf.length - 1], plumes: [] };
    P.fx.replayBegin(fr[0].t); P.replaying = true;
    // a crest that fell inside the window goes back on its helm until it falls again
    P.fighters.forEach((f, k) => { const p = f.pieces.helmet; if (p && p.plume && p.plumeHome && p.plume.parent !== p.plumeHome.parent && fr[0].f[k].vis[Object.keys(f.pieces).indexOf('helmet')]) { const g = p.plume; this.rep.plumes.push({ g, p: g.position.clone(), q: g.quaternion.clone(), s: g.scale.clone(), par: g.parent }); P.fx.homePlume(p); g.visible = true; } });
    if (this.app.sound) this.app.sound.slow = 0.55; this.app.director.replay(this.D, this.W); this.app.hud.replayTag(true);
    P.fighters.forEach((f, k) => this.pose(f, k, fr[0], fr[0], 0));   // on the same frame as the camera's cut
    return true;
  }
  pose(f, k, A, B, u) {
    const a = A.f[k], b = B.f[k], bones = f._recB, q = this._q || (this._q = new T.Quaternion()); let i = 0;
    for (const bn of bones) { bn.quaternion.set(a.a[i], a.a[i + 1], a.a[i + 2], a.a[i + 3]); q.set(b.a[i], b.a[i + 1], b.a[i + 2], b.a[i + 3]); bn.quaternion.slerp(q, u); bn.position.set(lerp(a.a[i + 4], b.a[i + 4], u), lerp(a.a[i + 5], b.a[i + 5], u), lerp(a.a[i + 6], b.a[i + 6], u)); i += 7; }
    f.group.position.set(lerp(a.x, b.x, u), 0, lerp(a.z, b.z, u)); f.group.rotation.set(0, a.yaw + angWrap(b.yaw - a.yaw) * u, 0); f.group.updateMatrixWorld(true);
    const W = f.swordW, mix3 = (v, x, y) => v.set(lerp(x[0], y[0], u), lerp(x[1], y[1], u), lerp(x[2], y[2], u)); W.prevTip.copy(W.tip); mix3(W.tip, a.tip, b.tip); mix3(W.base, a.base, b.base); mix3(W.dir, a.dir, b.dir).normalize(); f.repSwing = a.swing;
    Object.keys(f.pieces).forEach((n, j) => { const p = f.pieces[n]; p.meshes.forEach((m) => (m.visible = !!a.vis[j])); (p.reveal || []).forEach((m) => (m.visible = !a.vis[j])); p.charges.forEach((c) => { if (c !== p.plume) c.visible = !!a.vis[j]; }); const U = p.glaze.userData.u; U.uCrack.value = a.crack[j]; U.uFlash.value = a.flash[j]; U.uHeat.value = a.heat[j]; if (n === 'helmet' && f.hood) f.hood.visible = !a.vis[j]; });
    const c = this.P.capes && this.P.capes[k]; if (c && a.cp && b.cp) { const P = c.geo.attributes.position; for (let j = 0; j < a.cp.length; j++) P.array[j] = lerp(a.cp[j], b.cp[j], u); P.needsUpdate = true; c.geo.computeVertexNormals(); }
  }
  stepReplay(rdt) {
    const r = this.rep, P = this.P, near = Math.abs(r.t - r.blow) < 0.16, dt = rdt * SHOW.replay.rate * (near ? 0.4 : 1); r.t += dt;
    while (r.e < r.ev.length && r.ev[r.e].t <= r.t) { const e = r.ev[r.e++]; if (typeof P.fx[e.name] === 'function') P.fx[e.name](...e.args); }
    while (r.i < r.fr.length - 2 && r.fr[r.i + 1].t <= r.t) r.i++;
    const A = r.fr[r.i], B = r.fr[r.i + 1]; const u = clamp((r.t - A.t) / Math.max(1e-4, B.t - A.t), 0, 1);
    P.fighters.forEach((f, k) => this.pose(f, k, A, B, u));
    const st = P.simT; P.simT = r.t; P.fx.update(dt); P.simT = st;
    if (r.t >= r.t1 + 0.12) this.endReplay();
  }
  endReplay() {
    const r = this.rep; if (!r) return; this.rep = null; const P = this.P;
    P.fx.replayEnd(); P.replaying = false; P.shake = 0; P.fighters.forEach((f, k) => this.pose(f, k, r.end, r.end, 0));
    for (const x of r.plumes) { x.par.add(x.g); x.g.position.copy(x.p); x.g.quaternion.copy(x.q); x.g.scale.copy(x.s); x.g.visible = true; }
    if (this.app.sound) this.app.sound.slow = 1; this.app.hud.replayTag(false, this.phase === 'decided');
  }
  // --- a frame of real time; returns the rate the sim should run at (0: held) ----------------------------
  update(rdt) {
    const app = this.app, P = this.P, H = SHOW.heat;
    const tired = P && P.fighters.length ? 1 - Math.min(P.fighters[0].hp, P.fighters[1].hp) / BODY_HP : 0;
    this.heat = Math.max(H.idle + 0.22 * tired, this.heat - H.decay * rdt * (this.phase === 'crown' ? 0.1 : 1));
    this.shown = damp(this.shown || 0, app.S.mode === 'duel' ? this.heat : 0.1, 5, rdt); app.world.hype = this.shown;
    if (this.slowLeft > 0) this.slowLeft -= rdt;
    this.scale = damp(this.scale, this.slowLeft > 0 ? this.slowRate : 1, this.slowLeft > 0 ? 22 : 5, rdt);
    if (this.on && this.phase === 'idle') this.resume();
    if (!this.on) return this.scale;
    if (app.hud && app.hud.titleUp) return this.scale;    // the bracket waits behind the title
    this.t += rdt;
    if (this.phase === 'intro' && this.t > SHOW.intro) this.begin();
    if (this.phase === 'decided') {
      if (this.rep) { this.stepReplay(rdt); if (this.rep) return 0; this.t = SHOW.replay.after + 0.01; }   // straight on to the winner: one cut, not two
      if (!this.replayed && this.t > SHOW.replay.after) { this.replayed = true; if (app.S.replays && this.startReplay()) return 0; }
      if (this.replayed && this.t > SHOW.replay.after) {
        const fin = this.stage === 2; this.phase = fin ? 'crown' : 'result'; this.t = 0; this.warm(1); this.whole = false; P.fx.recall(SHOW.whole * 0.9, this.W);
        this.W.queue = []; this.W.goal = null; this.W.begin(new Triumph()); this.W.lookOverride = null;
        if (fin) this.champion = this.W.house;
        app.hud.result(this, this.W, this.D); app.director.victory(this.W); app.sound && (app.sound.fanfare(fin), app.sound.crowd('roar', fin ? 1.2 : 0.9));
      }
    }
    if ((this.phase === 'result' || this.phase === 'crown') && !this.whole && this.t > SHOW.whole) { this.whole = true; P.mendOne(this.W); }
    if (this.phase === 'crown') { this.warm(rdt * 0.5); if (P.fx && Math.random() < rdt * 40) { const p = this.W.root.clone().add(v3((Math.random() - 0.5) * 3.4, 3.4, (Math.random() - 0.5) * 3.4)); P.fx.sparks.emit(p, v3((Math.random() - 0.5) * 0.4, -0.5, (Math.random() - 0.5) * 0.4), 2.6, 0.05, 0.03, 0xffd27a, 0xffa030, 1.2, -0.7, 1); } }
    if ((this.phase === 'result' && this.t > SHOW.result) || (this.phase === 'crown' && this.t > SHOW.crown)) { app.hud.result(null); this.next(); }
    return this.scale;
  }
  // skip whatever is being shown
  skip() {
    if (this.phase === 'intro') return this.begin();
    if (this.rep) { this.endReplay(); this.t = SHOW.replay.after + 0.01; return; }
    if (this.phase === 'result' || this.phase === 'crown') { this.app.hud.result(null); this.next(); }
  }
  // stepping out to the armour, the battle or four pairs, and back: the draw, the wins and the gold are kept
  leave() { if (this.rep) { this.endReplay(); this.t = SHOW.replay.after + 0.01; } this.scale = 1; this.slowLeft = 0; this.app.hud && (this.app.hud.versus(null), this.app.hud.result(null)); }
  rejoin() { if (!this.on || this.app.hud.titleUp) return; if (this.phase === 'intro') this.app.hud.versus(this, this.P); if (this.phase === 'result' || this.phase === 'crown') this.app.hud.result(this, this.W, this.D); }
  resume() {
    if (!this.bracket || this.champion) return this.newTournament();
    if (this.won[this.stage][this.slot]) return this.next();
    this.startBout();
  }
  // leaving the tournament for the endless fight, or coming back to it
  setFormat(f) {
    this.leave(); this.app.S.format = f; this.phase = 'idle';
    if (f !== 'tourney') this.freeCast(true);
  }
  // who stands on which square outside the tournament: the whole roster on four, the two houses on one
  freeCast(restart) {
    const order = [['aurel', 'vesper'], ['celadon', 'raku'], ['majolica', 'tenmoku'], ['delft', 'oxblood']];
    this.app.active.forEach((P, i) => { P.cast(...order[i % 4]); if (restart) P.start(); }); this.app.world.setSides('aurel', 'vesper');
  }
}
