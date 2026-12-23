// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 11 director: the camera on the field of pairs
// ============================================================================
// Director, Close and Free follow the focused pair; the Director keeps to one
// side of the line between its knights (the 180° rule) and cuts between a
// handful of framings. Overhead looks down on the whole field at a steady
// heading, as in a strategy game; with one pair it follows the middle of the
// fight. Positions here are on the field (a pair's origin plus its knights'
// own positions).

// the Overhead camera: elevation (deg), distance range (m) for one pair, and field of view
const OVERHEAD = { elev: 55, near: 9, far: 12, fov: 30 };
class Director {
  constructor(app) {
    this.app = app; this.side = 1; this.shot = null; this.t = 0;
    this.pos = app.cam.position.clone(); this.tgt = v3(0, 1, 0); this.fov = 32; this.snap = true;
    this.hold = false;
    // a faint square round the focused pair, shown from Overhead when there are several
    const h = TILE / 2 - 0.08, g = new T.BufferGeometry().setFromPoints([v3(-h, 0.02, -h), v3(h, 0.02, -h), v3(h, 0.02, h), v3(-h, 0.02, h)]);
    this.mark = new T.LineLoop(g, new T.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.75, depthWrite: false }));
    this.mark.visible = false; this.mark.renderOrder = 3; app.scene.add(this.mark);
  }
  get pair() { return this.app.focus; }
  // a new pair in focus (or a restart): open on a wide shot from a fresh side
  // same: the pair was already on screen (their introduction), so the camera stays on its side of them
  newPair(same = false) { if (!same) this.side = rnd() < 0.5 ? 1 : -1; this.ovDir = null; this.setShot(this.app.S.cam === 'director' ? 'establish' : 'wide', 4.5); }
  onDown() {}
  // the show's own shots; they play in the Director view and leave the other cameras alone
  get showing() { return this.app.S.cam === 'director' && !this.hold; }
  intro() { if (!this.showing) return; this.side = rnd() < 0.5 ? 1 : -1; this.setShot('portrait', 2.3, { who: 0, then: () => this.setShot('portrait', 2.3, { who: 1, then: () => this.setShot('wide', 4) }) }); }
  finish(D, W) { if (this.showing) this.setShot('finish', 2.6, { f: D, g: W, then: () => this.setShot('low', 5) }); }
  replay(D, W) { if (!this.showing) return; this.setShot('replay', 60, { f: D, g: W }); }
  victory(W) { if (this.showing) this.setShot('victory', 60, { f: W }); }
  at(f) { return f.root.clone().add(this.pair.origin).setY(0); }
  setShot(kind, dur, opt = {}) {
    // cut off half-way over the line: carry on from whichever side the camera had reached
    if (this.shot && this.shot.kind === 'cross' && this.side === this.shot.from && this.pair) { const { m, n } = this.frameBasis(); if (n.dot(this.pos.clone().sub(m)) < 0) this.side = -this.side; }
    this.shot = { kind, dur, t: 0, a0: rr(-0.5, 0.5), ...opt }; this.snap = opt.cut !== false; return this.shot; }
  nextShot() {
    if (this.shot && this.shot.then) { const n = this.shot.then; this.shot.then = null; return n(); }
    const last = this.shot && this.shot.kind;
    if (last !== 'cross' && this.pair && this.wrongSide()) return this.setShot('cross', 3.2, { from: this.side, cut: false });
    const k = weighted([{ v: 'wide', w: last === 'wide' ? 0.6 : 3 }, { v: 'low', w: last === 'low' ? 0 : 1.6 }, { v: 'over', w: last === 'over' ? 0.5 : 2.2 }, { v: 'high', w: last === 'high' ? 0 : 0.6 }, { v: 'three', w: last === 'three' ? 0 : 1.6 }]);
    const who = rnd() < 0.5 ? 0 : 1;
    this.setShot(k, rr(4.5, 8), { who });
  }
  frameBasis() {
    // the focused knights where they stand on the field
    const P = this.pair, [A, B] = P.fighters, o = P.origin;
    const pa = A.root.clone().add(o).setY(0), pb = B.root.clone().add(o).setY(0);
    const m = pa.clone().lerp(pb, 0.5);
    const ax = pb.clone().sub(pa); const d = ax.length() || 1; ax.divideScalar(d);
    const n = v3(-ax.z, 0, ax.x).multiplyScalar(this.side);
    return { pa, pb, m, ax, n, d, o };
  }
  // the half-size of the field and the size of the grid
  fieldHalf() { const g = this.app.grid || 1; return { g, h: g * TILE / 2 }; }
  // desired camera for the current shot
  compose() {
    const S = this.shot, { pa, pb, m, ax, n, d } = this.frameBasis();
    const out = { p: v3(), t: v3(), fov: 32 };
    const t = S.t / S.dur;
    switch (S.kind) {
      case 'establish': { // a slow arc in toward the focused pair
        const a = lerp(-0.9, -0.25, easeIO(clamp(t, 0, 1))) + S.a0 * 0.3;
        const dir = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(ax, Math.sin(a));
        out.p.copy(m).addScaledVector(dir, lerp(8.0, 5.6, t)).setY(lerp(2.8, 1.8, t)); out.t.copy(m).setY(1.0); out.fov = 34; break;
      }
      case 'wide': out.p.copy(m).addScaledVector(n, 3.4 + d * 0.95).addScaledVector(ax, S.a0 * 0.8).setY(1.45); out.t.copy(m).setY(1.0); out.fov = 30; break;
      case 'low': out.p.copy(m).addScaledVector(n, 3.0 + d * 0.6).addScaledVector(ax, S.a0 * 1.2).setY(0.55); out.t.copy(m).setY(1.12); out.fov = 36; break;
      case 'high': out.p.copy(m).addScaledVector(n, 2.6 + d * 0.5).setY(3.9); out.t.copy(m).setY(0.8); out.fov = 38; break;
      case 'three': { // three-quarter from behind one knight's lead shoulder
        const X = S.who ? pb : pa, Y = S.who ? pa : pb;
        const back = X.clone().sub(Y).normalize();
        out.p.copy(X).addScaledVector(back, 2.4).addScaledVector(n, 2.2).setY(1.7); out.t.copy(m).lerp(Y, 0.25).setY(1.05); out.fov = 34; break;
      }
      case 'over': { // over the shoulder: the opponent large in frame
        const X = S.who ? pb : pa, Y = S.who ? pa : pb;
        const back = X.clone().sub(Y).normalize();
        out.p.copy(X).addScaledVector(back, 1.9).addScaledVector(n, 1.05).setY(1.68); out.t.copy(X).lerp(Y, 0.7).setY(1.1); out.fov = 36; break;
      }
      case 'overhead': { // high, at a steady heading; several pairs: the whole field, one: the middle of the fight
        const { g, h } = this.fieldHalf();
        const dir = this.ovDir || (this.ovDir = g > 1 ? v3(0.42, 0, 1).normalize() : n.clone());
        const el = OVERHEAD.elev * Math.PI / 180, asp = this.app.cam.aspect;
        let R, c;
        if (g > 1) {
          // fit the field's square in the frame, whichever way the stage is shaped
          const half = Math.tan(T.MathUtils.degToRad(OVERHEAD.fov) / 2), need = h * 1.08;
          R = need / half + h * 0.55;   // fitFov widens the lens on a narrow stage
          c = v3(0, 0, 0);
        } else {
          R = clamp(9 + 0.9 * d, OVERHEAD.near, OVERHEAD.far) * clamp(asp / 1.25, 0.62, 1);
          c = m;
        }
        out.p.copy(c).addScaledVector(dir, R * Math.cos(el)).setY(R * Math.sin(el)); out.t.copy(c).setY(0.75); out.fov = OVERHEAD.fov; break;
      }
      case 'portrait': { // up from the belt to the crest, drifting past
        const X = S.who ? pb : pa, Y = S.who ? pa : pb, to = Y.clone().sub(X).normalize(), e = easeIO(clamp(t, 0, 1));
        out.p.copy(X).addScaledVector(to, lerp(2.0, 1.75, e)).addScaledVector(n, lerp(1.5, 0.75, e)).setY(lerp(0.75, 1.55, e)); out.t.copy(X).setY(lerp(1.05, 1.38, e)); out.fov = 32; break;
      }
      case 'finish': { // drop low and swing round the knight who falls
        const X = this.at(S.f), Y = this.at(S.g), back = X.clone().sub(Y).normalize(), e = easeOut(clamp(t, 0, 1)), a = lerp(0.95, 0.35, e);
        out.p.copy(X).lerp(Y, 0.35).addScaledVector(n, 2.9 * Math.sin(a) + 0.7).addScaledVector(back, 2.7 * Math.cos(a)).setY(lerp(0.85, 1.05, e)); out.t.copy(X).lerp(Y, 0.4).setY(1.12); out.fov = 34; break;
      }
      case 'cross': { // over the line in one move, up and round behind a knight, never by a cut
        const a = Math.PI * easeIO(clamp(t / 0.85, 0, 1)), R = 3.6 + d * 0.9, u = Math.sin(a);
        out.p.copy(m).addScaledVector(n, S.from * this.side * Math.cos(a) * R).addScaledVector(ax, S.a0 < 0 ? -u * R : u * R).setY(2.25 + 0.9 * u); out.t.copy(m).setY(1.0); out.fov = 32; break;
      }
      case 'replay': { // the same side as the fight, closer, tracking slowly along the blow
        const X = this.at(S.f), Y = this.at(S.g), a = clamp(S.t / 11, 0, 1);
        out.p.copy(m).addScaledVector(n, 2.75).addScaledVector(ax, lerp(-1.3, 1.3, a)).setY(lerp(1.75, 0.95, a)); out.t.copy(X).lerp(Y, 0.45).setY(1.18); out.fov = 32; break;
      }
      case 'victory': { // round and round the winner, looking up
        const X = this.at(S.f), a = Math.atan2(n.x, n.z) + 0.6 - S.t * 0.2;
        out.p.copy(X).add(v3(Math.sin(a) * 2.7, 0.95, Math.cos(a) * 2.7)); out.t.copy(X).setY(1.3); out.fov = 36; break;
      }
      case 'close': default: {
        const back = pa.clone().sub(pb).normalize();
        out.p.copy(pa).addScaledVector(back, 1.75).addScaledVector(n, 0.95).setY(1.65); out.t.copy(pa).lerp(pb, 0.72).setY(1.1); out.fov = 38; break;
      }
    }
    // the knights stand Y0 shorter than the body the shots were framed for
    out.t.y -= Y0 * 0.8; out.p.y -= Y0 * 0.55;
    // a low camera stays inside the fence so the rope never fills the frame
    const lim = this.app.world.half() - 0.4;
    if (out.p.y < 2.2) { out.p.x = clamp(out.p.x, -lim, lim); out.p.z = clamp(out.p.z, -lim, lim); }
    return out;
  }
  // near the fence the camera wants the middle of the field behind the knights' far side
  wrongSide() {
    const { m, n } = this.frameBasis(), { h } = this.fieldHalf();
    return Math.max(Math.abs(m.x), Math.abs(m.z)) > h - 1.8 && n.dot(m) > 0.5;
  }
  update(rdt) {
    const app = this.app, cam = app.cam, ctl = app.ctl, P = this.pair;
    if (!P) return;
    const mode = app.S.cam;
    this.mark.visible = mode === 'overhead' && (app.grid || 1) > 1 && app.S.mode === 'duel';
    this.mark.position.copy(P.origin);
    if (this.hold) return;
    ctl.enabled = mode === 'free';
    if (mode === 'free') { // the person orbits; the target follows the focused pair
      const { m } = this.frameBasis();
      ctl.target.x = damp(ctl.target.x, m.x, 3, rdt); ctl.target.z = damp(ctl.target.z, m.z, 3, rdt); ctl.target.y = damp(ctl.target.y, 1.0, 3, rdt);
      this.snap = true; return;
    }
    const S = this.shot || this.setShot('wide', 6);
    // Close and Overhead hold one framing; the director cuts between the rest
    if ((mode === 'close' || mode === 'overhead') && S.kind !== mode) this.setShot(mode, 1e9);
    if (mode === 'director' && (S.kind === 'close' || S.kind === 'overhead')) this.nextShot();
    const S2 = this.shot;
    S2.t += rdt;
    if (S2.t > S2.dur && mode === 'director') { if (S2.kind === 'cross') { this.side = -S2.from; this.setShot('wide', 5, { cut: false }); } else this.nextShot(); }
    if (mode === 'director' && ['victory', 'replay'].includes(this.shot.kind) && this.app.show && !this.app.show.rep && !['result', 'crown'].includes(this.app.show.phase)) this.setShot(this.app.show.phase === 'decided' ? 'low' : 'wide', 4);
    const Sh = this.shot;
    const want = this.compose();
    if (this.snap) { this.pos.copy(want.p); this.tgt.copy(want.t); this.fov = want.fov; this.snap = false; }
    else {
      const k = Sh.kind === 'overhead' ? 4 : 2.6;
      this.pos.x = damp(this.pos.x, want.p.x, k, rdt); this.pos.y = damp(this.pos.y, want.p.y, k, rdt); this.pos.z = damp(this.pos.z, want.p.z, k, rdt);
      this.tgt.x = damp(this.tgt.x, want.t.x, k * 1.6, rdt); this.tgt.y = damp(this.tgt.y, want.t.y, k * 1.6, rdt); this.tgt.z = damp(this.tgt.z, want.t.z, k * 1.6, rdt);
      this.fov = damp(this.fov, want.fov, 3, rdt);
    }
    // the camera shakes with heavy blows in the focused pair (less from high above)
    const sh = (still ? 0 : P.shake || 0) * (mode === 'overhead' ? 0.3 : 1), tt = performance.now() / 1000;
    cam.position.copy(this.pos).add(v3(Math.sin(tt * 61) * sh, Math.sin(tt * 53 + 1) * sh, Math.sin(tt * 47 + 2) * sh));
    cam.position.y = Math.max(0.3, cam.position.y);
    ctl.target.copy(this.tgt).add(v3(Math.sin(tt * 43) * sh * 0.5, Math.sin(tt * 39) * sh * 0.5, 0));
    const fov = fitFov(this.fov, cam.aspect, 1.1);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.lookAt(ctl.target);
  }
}
