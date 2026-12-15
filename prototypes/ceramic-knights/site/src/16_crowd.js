// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 16 crowd: the battle. Two house lines advance; each knight pairs off with a free
// enemy (at most two on one), keeps the measure, and fights a cheap duel of attack,
// block, parry and dodge played from baked clips. Separation on a spatial hash keeps
// bodies apart; the fallen lie where they fall and are stepped around.
// Blades are solid: every blow is swept against the foe's blade and body each step
// (two segment tests, O(1) per engagement), and stops where it first touches. A blow
// caught on the blade recoils (the clip stalls, then runs back), the defender's clip
// holds and gives ground, a parried blow glances aside and leaves a riposte window.
// The defender's block is timed and placed from the baked blade positions so the two
// blades meet at the attacker's blow. Cost is O(n) per frame with small constants.
// ============================================================================
const BATTLE = {
  spacingX: 1.35, spacingZ: 1.6, front: 7.0,   // formation (m)
  sep: 0.95, sepFoe: 0.7, cell: 2.0,           // body spacing among friends and between foes, hash cell
  cap: 2, engage: 3.6, look: 6.5, far: 15,     // attackers on one knight, radius to take a target, to keep one, to wait on one
  stuck: 3.0,                                  // seconds out of measure before a knight gives up its target
  hp: 100, dmg: [22, 36], rout: 0.2,           // health, damage of a blow, the fraction left when a side breaks
  fade: 0.16, maxUnits: 200,
  ground: [0.5, 0.6, 0.4],                     // multiplier on the grass texture while the battle is shown
  // contact (fractions of the knight's height unless noted)
  bodyR: 0.125, bodyY: [0.22, 0.95],           // the body capsule a blade stops on
  gap: 0.012,                                  // m: two blades closer than this touch
  lieR: 0.2,                                   // m: half-width of a body on the ground
  lock: 0.45,                                  // s: after a clash the two blades keep pushing on each other this long
  // perception: every enemy blow within threatR (m) whose swing faces me (threatArc, rad) is a threat;
  // the one that lands soonest is answered after the reaction time, rescanned every scan s
  threatR: 2.6, threatArc: 0.9, scan: 0.05,
  // tempo: clip playback rate, pause after a blow / a recoil, strikes per second once in measure
  // (base + aggression share), think interval, reaction time (base - skill share)
  rate: [1.12, 1.28], atkCd: [0.2, 0.75], recoilCd: [0.15, 0.5], strike: [2.2, 3.0], think: [0.1, 0.22], react: [0.22, 0.13],
};
const ATTACK_W = { zornhau: 0.9, oberhau: 1.0, unterhau: 0.8, thrust: 1.0 };
// how hard each blow lands on a guard (1 = a full cut); a strong blow drives the defender back a step
const ATTACK_POWER = { zornhau: 1.1, oberhau: 1.0, unterhau: 0.85, thrust: 0.75 };

// closest points of segments p1-q1 and p2-q2 (Ericson 5.1.9); writes cA, cB, returns {d, s, t}
const _ss = { d: 0, s: 0, t: 0 };
function crowdSegSeg(p1, q1, p2, q2, cA, cB) {
  const d1x = q1[0] - p1[0], d1y = q1[1] - p1[1], d1z = q1[2] - p1[2], d2x = q2[0] - p2[0], d2y = q2[1] - p2[1], d2z = q2[2] - p2[2];
  const rx = p1[0] - p2[0], ry = p1[1] - p2[1], rz = p1[2] - p2[2];
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  let s, t;
  if (a < 1e-9 && e < 1e-9) { s = t = 0; }
  else if (a < 1e-9) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e < 1e-9) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
      s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  cA[0] = p1[0] + d1x * s; cA[1] = p1[1] + d1y * s; cA[2] = p1[2] + d1z * s;
  cB[0] = p2[0] + d2x * t; cB[1] = p2[1] + d2y * t; cB[2] = p2[2] + d2z * t;
  _ss.d = Math.hypot(cA[0] - cB[0], cA[1] - cB[1], cA[2] - cB[2]); _ss.s = s; _ss.t = t;
  return _ss;
}
// signed distance between the LINES of two segments along their common normal: its sign flips when one
// blade passes through the other (the swept test that catches a blade crossing between two steps)
// (n: optional out, the unit common normal the distance is measured along)
function lineSide(p1, q1, p2, q2, n) {
  const ax = q1[0] - p1[0], ay = q1[1] - p1[1], az = q1[2] - p1[2], bx = q2[0] - p2[0], by = q2[1] - p2[1], bz = q2[2] - p2[2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, nl = Math.hypot(nx, ny, nz);
  if (nl < 1e-6) { if (n) n[0] = n[1] = n[2] = 0; return 0; }
  if (n) { n[0] = nx / nl; n[1] = ny / nl; n[2] = nz / nl; }
  return ((p1[0] - p2[0]) * nx + (p1[1] - p2[1]) * ny + (p1[2] - p2[2]) * nz) / nl;
}

class Battle {
  constructor(app) {
    this.app = app; this.N = 60; this.paused = false; this.slow = false; this.follow = true; this.userZoom = false;
    this.units = []; this.simT = 0; this.phase = 'none'; this.cpu = 0; this.cpuN = 0;
    this.cam = { fx: 0, fz: 0, dist: 22, pitch: 0.96, head: Math.PI + 0.75, tfx: 0, tfz: 0, tdist: 22 };
    this.keys = new Set(); this.ptr = new Map(); this.lastSound = 0;
    // scratch for the blade tests (no allocation per frame)
    this._A0 = [0, 0, 0]; this._A1 = [0, 0, 0]; this._B0 = [0, 0, 0]; this._B1 = [0, 0, 0]; this._cA = [0, 0, 0]; this._cB = [0, 0, 0];
    this._h = [0, 0, 0]; this._p = [0, 0, 0]; this._K0 = [0, 0, 0]; this._K1 = [0, 0, 0];
    this.injectUI(); this.wireInput();
    window.__battle = this;
  }
  // --- set-up -------------------------------------------------------------------------
  ensure() {
    if (this.model) return;
    const app = this.app;
    this.model = new CrowdModel(app.gltf, window.__battleClips || []);
    this.rend = new CrowdRenderer(app.scene, this.model, BATTLE.maxUnits);
    this.sparks = new PointPool(app.scene, 420, PT_FS_GLOW, T.AdditiveBlending);
    this.dust = new PointPool(app.scene, 360, PT_FS_SOFT, T.NormalBlending);
    const M = this.model;
    this.C = {}; for (const r in CROWD_CLIPS) this.C[r] = M.clip(r);
    const h = M.height;
    this.bodyR = BATTLE.bodyR * h; this.bodyY = [BATTLE.bodyY[0] * h, BATTLE.bodyY[1] * h];
    this.chest = 0.62 * h;
    // the measure of each blow, from its baked blade against a body capsule straight ahead: the farthest a foe
    // can stand and still be touched by the blow (dMax), and the nearest he can stand before the wind-up
    // itself runs into him (dMin)
    const all = Object.keys(ATTACK_W).map((n) => M.clips[M.clipIdx[n]]).filter(Boolean);
    for (const c of all) this.measure(c);
    this.attacks = all.filter((c) => c.dMax > c.dMin + 0.1);
    if (!this.attacks.length) { const c = M.clip('zornhau'); c.dMin = 0.6; c.dMax = 1.4; this.attacks = [c]; }
    const ds = this.attacks.map((c) => c.dMax).sort((a, b) => a - b);
    this.reach = ds[ds.length - 1]; this.minD = Math.min(...this.attacks.map((c) => c.dMin));
    // how far apart two knights can be and still touch blades: both arms and blades at full stretch
    let bl = 0; for (const c of M.clips) for (let f = 0; f < c.n; f++) bl = Math.max(bl, Math.hypot(c.tip[f * 3], c.tip[f * 3 + 2]), Math.hypot(c.hilt[f * 3], c.hilt[f * 3 + 2]));
    this.bladeReach = Math.min(bl, 1.2 * h) + 0.3;
    // the step of the dodge: the first frame its root has moved back
    const dg = this.C.dodge; dg.step = 0; for (let f = 0; f < dg.n; f++) if (dg.root[f * 3 + 1] < -0.05) { dg.step = f; break; }
    // the body on the ground, from the fall's last frame (feet -> helm, model space)
    const fc = this.C.fall; this.lie = fc.lie || [0, 0.1, 0, 0.23 * h + 0.9 * h];
    // the arena's lists, poles and banners are put away while the battle is on
    this.props = [];
    for (const o of app.scene.children) {
      const g = o.geometry, p = g && g.parameters;
      if (!g) continue;
      if (g.type === 'TubeGeometry' || (g.type === 'CylinderGeometry' && p && (Math.abs(p.height - 1.05) < 0.01 || Math.abs(p.height - 4.2) < 0.01)) ||
        (g.type === 'PlaneGeometry' && p && Math.abs(p.width - 0.75) < 0.01) || (g.type === 'CircleGeometry' && p && p.radius < 10)) this.props.push(o);
    }
    this.newBattle(this.N);
  }
  // one blow's measure: sweep its baked blade (with its own root step) against a body capsule at distance d
  measure(c) {
    const r = this.bodyR, y0 = this.bodyY[0], y1 = this.bodyY[1], A0 = this._A0, A1 = this._A1, K0 = this._K0, K1 = this._K1, cA = this._cA, cB = this._cB;
    const arm = Math.floor(c.impact * 0.5), last = Math.min(c.n - 1, c.impact + 8);
    const first = (d, f0, f1) => {
      K0[0] = 0; K0[1] = y0; K0[2] = d; K1[0] = 0; K1[1] = y1; K1[2] = d;
      for (let f = f0; f <= f1; f++) {
        const rx = c.root[f * 3], rz = c.root[f * 3 + 1];
        A0[0] = c.hilt[f * 3] + rx; A0[1] = c.hilt[f * 3 + 1]; A0[2] = c.hilt[f * 3 + 2] + rz;
        A1[0] = c.tip[f * 3] + rx; A1[1] = c.tip[f * 3 + 1]; A1[2] = c.tip[f * 3 + 2] + rz;
        if (crowdSegSeg(A0, A1, K0, K1, cA, cB).d < r) return f;
      }
      return -1;
    };
    c.dMax = 0; c.dMin = 9;
    for (let d = 0.4; d < 2.6; d += 0.025) {
      if (first(d, arm, last) >= 0) c.dMax = d;
      if (d < c.dMin && d >= 2 * r + 0.25 && first(d, 0, arm - 1) < 0) c.dMin = d;
    }
    c.dMax -= 0.04;   // touch, not graze
  }
  newBattle(N) {
    this.N = N = clamp(Math.round(N / 2) * 2, 10, BATTLE.maxUnits);
    // keep the panel in step however the battle was started
    const sl = $('#bN'); if (sl) { sl.value = N; $('#bNv').textContent = N; this.syncPresets(); }
    const per = N / 2, cols = clamp(Math.round(Math.sqrt(per * 2.4)), 3, 22);
    const idle = this.C.idle;
    this.units = []; this.simT = 0; this.phase = 'form'; this.phaseT = 0; this.result = null;
    this.stats = { hits: 0, blocks: 0, parries: 0, dodges: 0, misses: 0, falls: [0, 0] };
    this.start = [per, per];
    for (let s = 0; s < 2; s++) {
      const sg = s ? 1 : -1;
      for (let k = 0; k < per; k++) {
        const r = Math.floor(k / cols), inRank = Math.min(cols, per - r * cols), c = k % cols;
        const x = (c - (inRank - 1) / 2) * BATTLE.spacingX + rr(-0.12, 0.12) + (r % 2 ? 0.3 : 0);
        const z = sg * (BATTLE.front + r * BATTLE.spacingZ + rr(-0.15, 0.15));
        const u = {
          i: this.units.length, side: s, x, y: 0, z, yaw: 0, vx: 0, vz: 0, lane: x, rank: r,
          hp: BATTLE.hp, alive: true, gone: false, scale: rr(0.96, 1.04), shade: rr(0.9, 1.06), skill: rr(0.35, 0.95), aggr: rr(0.3, 0.9),
          rate: rr(BATTLE.rate[0], BATTLE.rate[1]), idleR: rr(0.9, 1.1), gait: rr(0.9, 1.1), faceJ: rr(-0.24, 0.24), go: rr(0, 0.7), keep: 1.2, think: rr(0, 0.4), cd: rr(0.2, 1.2), flash: 0, deadT: 0, fallYaw: 0,
          target: null, attackers: 0, act: null, threat: null, react: 0, flee: false, riposte: false, walking: false, push: 0,
          kx: 0, kz: 0, yv: 0, holdT: 0, lock: null, gv: null, gvo: null, next: null,
          anim: { clip: idle, t: rr(0, idle.dur), rate: 1, tPrev: 0, prev: null, pt: 0, prate: 1, prev2: null, pt2: 0, prate2: 1, r2: 0, blend: 1, fade: BATTLE.fade, done: false },
        };
        // no two knights in step or square to the line: each idles at its own rate and phase, and
        // faces up to ~14 degrees off the line while not engaged (u.faceJ)
        u.anim.rate = u.idleR; u.yaw = (s ? Math.PI : 0) + u.faceJ;
        this.pickNext(u);
        this.units.push(u);
      }
    }
    this.corpses = []; this.corpseCell = new Map();
    // frame the two lines
    this.cam.tfx = this.cam.fx = 0; this.cam.tfz = this.cam.fz = 0;
    this.cam.tdist = this.cam.dist = clamp(10 + cols * 1.15, 14, 40); this.userZoom = false;
    this.say(`${per} of Aurel against ${per} of Vesper`, 'The lines form.');
    this.ready = true; this.render();
  }
  // the blow a knight means to throw next, and the distance it keeps for it
  pickNext(u) {
    let tot = 0; for (const c of this.attacks) tot += ATTACK_W[c.name];
    let r = rnd() * tot, clip = this.attacks[0];
    for (const c of this.attacks) { r -= ATTACK_W[c.name]; if (r <= 0) { clip = c; break; } }
    u.next = clip;
    u.keep = Math.max(clip.dMin + 0.05, clip.dMax - rr(0.06, 0.2)) * u.scale;
  }
  // --- animation: up to three clips cross-fading (current, prev, prev2) -------------------------------
  play(u, clip, rate = 1, t0 = 0, fade = BATTLE.fade) {
    const a = u.anim;
    if (fade > 0 && a.blend < 0.999 && a.prev) {
      // a new clip mid-fade: the current one becomes prev, the heavier of the two older ones stays as prev2,
      // so nothing visible is dropped (only the lighter older layer, which is renormalised away)
      const rest = 1 - a.blend, wd = a.prev2 ? rest * a.r2 : 0, wb = rest - wd;
      if (a.prev2 && wd > wb) { a.r2 = wd / (wd + a.blend); } else { a.prev2 = a.prev; a.pt2 = a.pt; a.prate2 = a.prate; a.r2 = wb / (wb + a.blend); }
      this.dropW = Math.max(this.dropW || 0, Math.min(wb, wd));
    } else { a.prev2 = null; a.r2 = 0; }
    a.prev = a.clip; a.pt = a.t; a.prate = a.rate; a.blend = fade > 0 ? 0 : 1; a.fade = fade;
    a.clip = clip; a.t = t0; a.tPrev = t0; a.rate = rate; a.done = false;
  }
  advance(u, dt) {
    const a = u.anim;
    const adv = (c, t, r) => {
      t += dt * r;
      if (c.loop) { const d = c.dur; t = ((t % d) + d) % d; } else if (t >= c.dur) t = c.dur; else if (t < 0) t = 0;
      return t;
    };
    a.tPrev = a.t;
    // a blade that has just met another holds still for a beat (u.holdT): the force of the meeting
    if (u.holdT <= this.simT) a.t = adv(a.clip, a.t, a.rate);
    if (!a.clip.loop && a.t >= a.clip.dur) a.done = true;
    if (a.blend < 1) {
      a.blend = Math.min(1, a.blend + dt / a.fade);
      if (a.prev) a.pt = adv(a.prev, a.pt, a.prate);
      if (a.prev2) a.pt2 = adv(a.prev2, a.pt2, a.prate2);
      if (a.blend >= 1) { a.prev2 = null; a.r2 = 0; }
    }
  }
  rootAt(c, t) {
    const f = clamp(t * CROWD_FPS, 0, c.n - 1), f0 = Math.floor(f), f1 = Math.min(c.n - 1, f0 + 1), w = f - f0;
    return [lerp(c.root[f0 * 3], c.root[f1 * 3], w), lerp(c.root[f0 * 3 + 1], c.root[f1 * 3 + 1], w)];
  }
  // model space -> world for knight u (the instance matrix: yaw about Y, uniform scale)
  toW(u, m, out) {
    const cs = Math.cos(u.yaw), sn = Math.sin(u.yaw), s = u.scale;
    out[0] = u.x + (cs * m[0] + sn * m[2]) * s; out[1] = u.y + m[1] * s; out[2] = u.z + (-sn * m[0] + cs * m[2]) * s;
    return out;
  }
  // the blade as drawn: crossguard H and tip P in the world, the same blend of clips and frames as the shader
  bladeW(u, H, P) {
    const M = this.model, a = u.anim, h = this._h, p = this._p;
    h[0] = h[1] = h[2] = p[0] = p[1] = p[2] = 0;
    const wa = a.blend, wd = a.prev2 ? (1 - wa) * a.r2 : 0, wb = 1 - wa - wd;
    M.bladeAdd(a.clip, a.t, wa, h, p);
    if (wb > 1e-4 && a.prev) M.bladeAdd(a.prev, a.pt, wb, h, p);
    if (wd > 1e-4) M.bladeAdd(a.prev2, a.pt2, wd, h, p);
    this.toW(u, h, H); this.toW(u, p, P);
  }
  tipW(u, out) { this.bladeW(u, this._K0, this._K1); return out.set(this._K1[0], this._K1[1], this._K1[2]); }
  // begin an action: a clip that owns the knight until it ends; root motion moves the knight
  begin(u, kind, clip, rate = 1, t0 = 0, extra = {}) {
    if (u.act && u.act.kind === 'attack' && u.act.target && !u.act.resolved) this.clearThreat(u.act.target, u);
    this.play(u, clip, rate, t0, kind === 'hit' || kind === 'dead' ? 0.08 : 0.12);
    const [rx, rz] = this.rootAt(clip, t0);
    u.act = Object.assign({ kind, clip, yaw0: u.yaw, rx, rz, resolved: false }, extra);
    u.vx = u.vz = 0;
  }
  // --- the field ---------------------------------------------------------------------------
  buildHash() {
    const H = this.hash || (this.hash = new Map()), c = BATTLE.cell;
    for (const a of H.values()) a.length = 0;
    for (const u of this.units) {
      if (!u.alive || u.gone) continue;
      const k = (Math.floor(u.x / c) + 2048) * 4096 + Math.floor(u.z / c) + 2048;
      let a = H.get(k); if (!a) H.set(k, (a = [])); a.push(u);
    }
  }
  near(x, z, r, fn) {
    const c = BATTLE.cell, H = this.hash, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = H.get((i + 2048) * 4096 + j + 2048); if (a) for (const u of a) fn(u); }
  }
  // --- one step of the battle ------------------------------------------------------------------
  step(dt) {
    this.simT += dt; this.phaseT += dt;
    const U = this.units;
    const alive = [0, 0], cen = [[0, 0], [0, 0]];
    for (const u of U) if (u.alive && !u.gone) { alive[u.side]++; cen[u.side][0] += u.x; cen[u.side][1] += u.z; }
    for (let s = 0; s < 2; s++) if (alive[s]) { cen[s][0] /= alive[s]; cen[s][1] /= alive[s]; }
    this.alive = alive; this.cen = cen;
    // phases
    if (this.phase === 'form' && this.phaseT > 1.8) { this.phase = 'fight'; this.phaseT = 0; this.say('', 'The lines advance.'); }
    if (this.phase === 'fight') {
      for (let s = 0; s < 2; s++) if (alive[s] <= Math.max(1, this.start[s] * BATTLE.rout) && alive[1 - s] > alive[s] * 2) this.rout(s);
      if (!alive[0] || !alive[1]) this.finish(alive[0] ? 0 : 1);
    }
    if (this.phase === 'rout') {
      const L = this.loser; let near = 0;
      for (const u of U) if (u.alive && !u.gone && u.side === L) { if (Math.hypot(u.x - cen[1 - L][0], u.z - cen[1 - L][1]) > 28) u.gone = true; else near++; }
      if (!near || this.phaseT > 14) this.finish(1 - L);
    }
    this.buildHash();
    for (const u of U) this.update(u, dt);
    // separation: knights never stand inside one another (foes may come closer than friends: they fight
    // at the measure of their blows), nor on the fallen
    const sep = BATTLE.sep, sepF = BATTLE.sepFoe;
    for (const u of U) {
      if (!u.alive || u.gone) continue;
      this.near(u.x, u.z, sep, (o) => {
        if (o.i <= u.i) return;
        const r = o.side === u.side ? sep : sepF;
        const dx = o.x - u.x, dz = o.z - u.z, d2 = dx * dx + dz * dz;
        if (d2 >= r * r || d2 < 1e-8) return;
        const d = Math.sqrt(d2), k = (r - d) / d * 0.5;
        // a knight in the middle of a blow gives less ground
        const wu = u.act && u.act.kind === 'attack' ? 0.3 : 1, wo = o.act && o.act.kind === 'attack' ? 0.3 : 1, s = wu + wo;
        u.x -= dx * k * 2 * wu / s; u.z -= dz * k * 2 * wu / s; o.x += dx * k * 2 * wo / s; o.z += dz * k * 2 * wo / s;
      });
      this.avoidCorpses(u, dt);
    }
    // blades and bodies: every blow in flight against its foe, and blades that touch push apart
    this.contacts(dt);
  }
  // --- the fallen: a capsule on the ground, feet to helm, that the living cannot stand in ------------------
  corpseKey(i, j) { return (i + 2048) * 4096 + j + 2048; }
  addCorpse(u) {
    // the body ends where the fall's root motion and the topple put it: read live from the knight (u.x, u.yaw
    // settle in the first second), so the cell list covers 2 m around where it went down
    const c = { u }, M = this.corpseCell;
    const i0 = Math.floor(u.x / 2), j0 = Math.floor(u.z / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = this.corpseKey(i0 + i, j0 + j); let a = M.get(k); if (!a) M.set(k, (a = [])); a.push(c); }
    this.corpses.push(c);
  }
  avoidCorpses(u, dt) {
    const a = this.corpseCell.get(this.corpseKey(Math.floor(u.x / 2), Math.floor(u.z / 2))); if (!a) return;
    const L = this.lie, R = BATTLE.lieR + this.bodyR * 0.8;
    for (const c of a) {
      const b = c.u, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), s = b.scale;
      const ax = b.x + (cs * L[0] + sn * L[1]) * s, az = b.z + (-sn * L[0] + cs * L[1]) * s;
      const bx = b.x + (cs * L[2] + sn * L[3]) * s, bz = b.z + (-sn * L[2] + cs * L[3]) * s;
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, w = clamp(((u.x - ax) * ex + (u.z - az) * ez) / l2, 0, 1);
      const dx = u.x - (ax + ex * w), dz = u.z - (az + ez * w), d = Math.hypot(dx, dz);
      if (d >= R) continue;
      // out of the body, and the walk turned to slide along it rather than into it
      const nx = d > 1e-4 ? dx / d : -ez / Math.sqrt(l2), nz = d > 1e-4 ? dz / d : ex / Math.sqrt(l2);
      u.x += nx * (R - d); u.z += nz * (R - d);
      const vn = u.vx * nx + u.vz * nz; if (vn < 0) { u.vx -= vn * nx; u.vz -= vn * nz; }
    }
  }
  update(u, dt) {
    const C = this.C;
    u.flash = Math.max(0, u.flash - dt * 4);
    if (!u.alive) {
      u.deadT += dt;
      if (u.deadT < 0.6) u.yaw += u.fallYaw * dt / 0.6;
      if (u.act) this.rootMotion(u);
      if (u.deadT > 16) u.y = Math.max(-0.7, u.y - dt * 0.025);   // slowly into the trampled ground
      this.advance(u, dt);
      return;
    }
    if (u.gone) return;
    // this step's starting state, for rolling a pair back if their blades would pass through each other
    const an = u.anim, sn = u.snap || (u.snap = new Float64Array(7));
    sn[0] = u.x; sn[1] = u.z; sn[2] = u.yaw; sn[3] = an.t; sn[4] = an.pt; sn[5] = an.pt2; sn[6] = an.blend;
    u.cd -= dt; u.think -= dt;
    // knock-back and the turn of a glancing blow, damped
    if (u.kx || u.kz) { u.x += u.kx * dt; u.z += u.kz * dt; const k = Math.exp(-7 * dt); u.kx *= k; u.kz *= k; if (Math.abs(u.kx) + Math.abs(u.kz) < 0.01) u.kx = u.kz = 0; }
    if (u.yv) { u.yaw += u.yv * dt; u.yv *= Math.exp(-7 * dt); if (Math.abs(u.yv) < 0.02) u.yv = 0; }
    // the blows near me: the most urgent one becomes the threat I answer
    u.scanT = (u.scanT || 0) - dt;
    if (u.scanT <= 0 && u.alive && !u.flee) { u.scanT = BATTLE.scan; this.perceive(u); }
    // the blow I am under: react once the reaction time has passed
    if (u.threat && this.simT >= u.react && !u.reacted) { u.reacted = true; this.defend(u); }
    // an action owns the knight until its clip ends
    if (u.act) {
      const a = u.act;
      this.rootMotion(u);
      if (a.kind === 'attack') {
        const t = a.target;
        // square to the foe; once he has taken up his guard against this blow, hold the line the guard was set for
        const want = a.lockYaw != null ? a.lockYaw : t && t.alive ? Math.atan2(t.x - u.x, t.z - u.z) : null;
        if (want != null) u.yaw += clamp(angWrap(want - u.yaw), -1.6 * dt, 1.6 * dt);
      } else if (a.kind === 'recoil') {
        // the blow met steel: a beat stalled on it, then the blade runs back along its path, then the guard
        const e = this.simT - a.T0;
        if (e < a.hold) u.anim.rate = 0;
        else if (e < a.hold + a.rev) u.anim.rate = -a.revRate;
        else if (a.then === 'hit') { this.begin(u, 'hit', C.hit, 1.2, 0); this.advance(u, dt); return; }
        else { u.act = null; u.walking = false; this.play(u, C.idle, u.idleR, rr(0, C.idle.dur), 0.3); u.cd = Math.max(u.cd, rr(BATTLE.recoilCd[0], BATTLE.recoilCd[1]) * (1.3 - u.aggr)); this.advance(u, dt); return; }
      } else if (a.face != null) {
        // a guard turns square to the blow, and steps to where the blades will meet
        u.yaw += clamp(angWrap(a.face - u.yaw), -6 * dt, 6 * dt);
        if (a.slide && a.slide.T > 0) { const k = Math.min(1, dt / a.slide.T); u.x += a.slide.x * k; u.z += a.slide.z * k; a.slide.x -= a.slide.x * k; a.slide.z -= a.slide.z * k; a.slide.T -= dt; }
      }
      if (u.anim.done || (a.until && u.anim.t >= a.until)) {
        if (a.kind === 'attack' && !a.resolved) this.missed(u);
        u.act = null; u.cd = Math.max(u.cd, (a.kind === 'attack' ? rr(BATTLE.atkCd[0], BATTLE.atkCd[1]) * (1.3 - u.aggr) : rr(0.03, 0.18)));
        if (u.riposte) u.cd = 0;
        if (this.phase === 'over' && a.kind === 'win') u.won = true;
      } else { this.advance(u, dt); return; }
    }
    // --- choose: the knight to fight, the place to stand, whether to strike ---
    if (u.think <= 0) { u.think = rr(BATTLE.think[0], BATTLE.think[1]); this.think(u); }
    let wx = 0, wz = 0, face = null;
    const t = u.target;
    if (this.phase === 'form' || this.phase === 'over') { /* hold */ }
    else if (u.flee) {
      const e = this.cen[1 - u.side], dx = u.x - e[0], dz = u.z - e[1], d = Math.hypot(dx, dz) || 1;
      wx = dx / d * 1.35; wz = dz / d * 1.35; face = Math.atan2(wx, wz);
    } else if (t) {
      const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz) || 1, e = d - u.keep;
      const sp = clamp(e * 2.0, -0.55, 1.05);
      wx = dx / d * sp; wz = dz / d * sp; face = Math.atan2(dx, dz);
      const nx = u.next || this.attacks[0];
      u.stuckT = d > nx.dMax * u.scale + 0.4 ? (u.stuckT || 0) + dt : 0;
      // strike when the foe stands where this blow touches him, square to him
      if (u.cd <= 0 && d < nx.dMax * u.scale && d > nx.dMin * u.scale && Math.abs(angWrap(face - u.yaw)) < 0.4 && (u.riposte || rnd() < (BATTLE.strike[0] + BATTLE.strike[1] * u.aggr) * dt)) { this.attack(u, t); this.advance(u, dt); return; }
    } else if (u.wait) {
      const w = u.wait, dx = w.x - u.x, dz = w.z - u.z, d = Math.hypot(dx, dz) || 1, e = d - 3.0;
      const sp = clamp(e * 1.2, -0.3, 0.9); wx = dx / d * sp; wz = dz / d * sp; face = Math.atan2(dx, dz) + u.faceJ;
    } else if ((this.phase === 'fight' || this.phase === 'rout') && (this.phase !== 'fight' || this.phaseT > u.go)) {
      // march on the enemy, holding the line; each knight steps off a beat apart (u.go)
      const e = this.cen[1 - u.side], dirz = Math.sign(e[1] - u.z) || (u.side ? -1 : 1);
      wz = dirz * 0.95; wx = clamp((u.lane - u.x) * 0.4, -0.3, 0.3); face = (dirz > 0 ? 0 : Math.PI) + u.faceJ * 0.6;
    }
    u.vx = damp(u.vx, wx, 6, dt); u.vz = damp(u.vz, wz, 6, dt);
    u.x += u.vx * dt; u.z += u.vz * dt;
    if (face != null) u.yaw += clamp(angWrap(face - u.yaw), -4 * dt, 4 * dt);
    // walk or stand: the walk plays at the speed the knight moves, backwards when backing off
    const sp = Math.hypot(u.vx, u.vz), along = u.vx * Math.sin(u.yaw) + u.vz * Math.cos(u.yaw);
    if (!u.walking && sp > 0.2) { u.walking = true; this.play(u, C.walk, 1, rr(0, C.walk.dur), 0.22); }
    else if (u.walking && sp < 0.1) { u.walking = false; this.play(u, C.idle, u.idleR, rr(0, C.idle.dur), 0.25); }
    if (u.walking) {
      const v = Math.abs(along) > 0.35 * sp ? along : sp * 0.8;
      u.anim.rate = clamp(Math.abs(v) / Math.max(0.3, C.walk.speed) * u.gait, 0.45, 1.6) * Math.sign(v || 1);
    }
    this.advance(u, dt);
  }
  rootMotion(u) {
    const a = u.act, [rx, rz] = this.rootAt(u.anim.clip, u.anim.t), dx = rx - a.rx, dz = rz - a.rz;
    a.rx = rx; a.rz = rz;
    const c = Math.cos(a.yaw0), s = Math.sin(a.yaw0);
    u.x += (c * dx + s * dz) * u.scale; u.z += (-s * dx + c * dz) * u.scale;
  }
  think(u) {
    if (this.phase !== 'fight' && this.phase !== 'rout') return;
    if (u.flee) return;
    const t = u.target;
    if (t && (!t.alive || t.gone || t.flee || Math.hypot(t.x - u.x, t.z - u.z) > BATTLE.look || u.stuckT > BATTLE.stuck)) { this.release(u); u.stuckT = 0; }
    if (u.target) return;
    // a free enemy near me: nearest first, fewer on him first, and one who already fights me best of all
    let best = null, bs = 1e9, nearest = null, nd = 1e9;
    this.near(u.x, u.z, BATTLE.look, (o) => {
      if (o.side === u.side || !o.alive || o.flee) return;
      const d = Math.hypot(o.x - u.x, o.z - u.z);
      if (d < nd) { nd = d; nearest = o; }
      if (d > BATTLE.engage) return;
      const mine = o.target === u;
      if (o.attackers >= BATTLE.cap && !mine) return;
      const sc = d + 1.4 * o.attackers - (mine ? 1.5 : 0) + (o === u.lastT ? 1.5 : 0);
      if (sc < bs) { bs = sc; best = o; }
    });
    if (best) { u.target = best; u.lastT = best; best.attackers++; u.wait = null; u.stuckT = 0; return; }
    // none free: wait behind the fighting, near the closest enemy
    if (nearest) { u.wait = nearest; return; }
    u.wait = null;
    let wd = 1e9, w = null;
    this.near(u.x, u.z, BATTLE.far, (o) => { if (o.side !== u.side && o.alive && !o.flee) { const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < wd) { wd = d; w = o; } } });
    if (w && wd > 4) u.wait = w;
  }
  release(u) { if (u.target) { u.target.attackers = Math.max(0, u.target.attackers - 1); u.target = null; } }
  clearThreat(t, by) { if (t.threat && t.threat.by === by) { t.threat = null; t.reacted = false; } }
  attack(u, t) {
    const clip = u.next || this.attacks[0];
    const rate = u.rate * rr(0.95, 1.08) * (u.riposte ? 1.15 : 1);
    u.riposte = false; u.walking = false;
    this.begin(u, 'attack', clip, rate, 0, { target: t, impactT: clip.impact / CROWD_FPS, armT: 0.5 * clip.impact / CROWD_FPS, pv: null, pb: null });
    this.pickNext(u);
    // (the knights near the blow see it on their next scan: perceive)
  }
  // every enemy blow in flight near u whose swing faces u: the one that lands soonest becomes u's threat,
  // read a reaction time after the blow began (not only the blows aimed at u: a neighbour's swing counts)
  perceive(u) {
    let best = null, bAt = 1e9;
    this.near(u.x, u.z, BATTLE.threatR, (o) => {
      if (o.side === u.side || !o.alive) return;
      const A = o.act; if (!A || A.kind !== 'attack' || A.resolved) return;
      const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz);
      if (d > (A.clip.dMax || 1.4) * o.scale + 0.45) return;
      if (A.target !== u && Math.abs(angWrap(Math.atan2(dx, dz) - o.yaw)) > BATTLE.threatArc) return;
      const rate = Math.max(0.2, o.anim.rate), left = (A.impactT - o.anim.t) / rate;
      if (left < 0.04) return;
      const at = this.simT + left;
      if (at < bAt) { bAt = at; best = o; }
    });
    if (!best) { if (u.threat && (!u.threat.by.alive || !u.threat.by.act || u.threat.by.act.kind !== 'attack' || u.threat.by.act.resolved)) { u.threat = null; u.reacted = false; } return; }
    const th = u.threat;
    if (th && th.by === best && th.clip === best.act) { th.at = bAt; return; }
    if (th && !u.reacted && th.at < bAt && th.by.alive) return;
    // the reaction time runs from the start of that blow
    const began = this.simT - best.anim.t / Math.max(0.2, best.anim.rate);
    u.threat = { by: best, at: bAt, clip: best.act }; u.reacted = false;
    u.react = Math.max(this.simT, began + clamp(BATTLE.react[0] - BATTLE.react[1] * u.skill + rr(-0.03, 0.04), 0.08, 0.26));
  }
  defend(u) {
    const th = u.threat; if (!th || !th.by.alive) return;
    const by = th.by, A = by.act; if (!A || A.kind !== 'attack' || A.resolved) return;
    const left = th.at - this.simT; if (left < 0.05) return;
    // a knight committed to its own blow can only trade
    if (u.act && u.act.kind === 'attack' && (u.anim.t > u.act.impactT * 0.45 || rnd() > u.skill * 0.7)) return;
    if (u.act && !['attack', 'block'].includes(u.act.kind)) return;
    const C = this.C;
    const opts = [
      { v: 'block', w: 0.4 + 0.6 * u.skill },
      { v: 'parry', w: u.skill > 0.55 ? 0.45 * u.skill : 0 },
      { v: 'dodge', w: left > 0.32 ? 0.22 + 0.35 * (1 - u.aggr) : 0 },
      { v: 'none', w: 0.3 + 0.6 * (1 - u.skill) },
    ];
    let c = weighted(opts);
    if (c === 'block' || c === 'parry') {
      // place the guard: the frame of my guard clip, the facing and the half-step that put my blade across
      // the blow's path at the moment it arrives (the other guard is tried too if it meets the blow better)
      let p = this.plan(u, by, c === 'block' ? C.block : C.parry);
      if (p.cost > 0.06 && u.skill > 0.55) { const q = this.plan(u, by, c === 'block' ? C.parry : C.block); if (q.cost < p.cost) { p = q; c = c === 'block' ? 'parry' : 'block'; } }
      const clip = c === 'block' ? C.block : C.parry;
      let rate = 1, t0 = p.fb / CROWD_FPS - p.tA;
      if (t0 < 0) { rate = clamp((p.fb / CROWD_FPS) / p.tA, 0.5, 1.8); t0 = Math.max(0, p.fb / CROWD_FPS - p.tA * rate); }
      this.begin(u, c, clip, rate, t0, { face: p.face, slide: { x: p.sx, z: p.sz, T: p.tA * 0.85 }, until: clip.dur });
      A.lockYaw = p.aYaw;
    } else if (c === 'dodge') {
      const clip = C.dodge, st = clip.step / CROWD_FPS;
      const t0 = clamp(st - (left - 0.3), 0, st);
      this.begin(u, 'dodge', clip, 1.05, t0);
    }
  }
  // the guard against the blow of `by`: over the attacker's frames around its blow and the frames of my guard
  // clip I can be at by then, the pair whose blades come closest, after the facing and a half-step (<= 0.3 m
  // across the ground) that I can still take. Cost: frames x guard frames segment tests, once per guard.
  plan(u, by, gc) {
    const A = by.act, ca = A.clip, s = by.scale, sd = u.scale, M = this.model, FPS = CROWD_FPS;
    const fNow = by.anim.t * FPS, cs0 = Math.cos(A.yaw0), sn0 = Math.sin(A.yaw0);
    const aYaw = Math.atan2(u.x - by.x, u.z - by.z);
    const ca2 = Math.cos(aYaw), sa2 = Math.sin(aYaw);
    const A0 = this._A0, A1 = this._A1, B0 = this._B0, B1 = this._B1, cA = this._cA, cB = this._cB;
    const best = { cost: 1e9, fb: gc.guardUp, tA: Math.max(0.1, (ca.impact - fNow) / FPS / by.anim.rate), face: u.yaw, aYaw, sx: 0, sz: 0 };
    const fa0 = Math.max(Math.ceil(fNow + 2), ca.impact - 6), fa1 = Math.min(ca.n - 1, ca.impact + 2);
    for (let fa = fa0; fa <= fa1; fa++) {
      const tA = (fa / FPS - by.anim.t) / by.anim.rate; if (tA < 0.06) continue;
      // the attacker then: its root moved on by the clip's own step, turned square to me
      const drx = ca.root[fa * 3] - A.rx, drz = ca.root[fa * 3 + 1] - A.rz;
      const px = by.x + (cs0 * drx + sn0 * drz) * s, pz = by.z + (-sn0 * drx + cs0 * drz) * s;
      const w = (m, o, i) => { o[0] = px + (ca2 * m[i] + sa2 * m[i + 2]) * s; o[1] = by.y + m[i + 1] * s; o[2] = pz + (-sa2 * m[i] + ca2 * m[i + 2]) * s; };
      w(ca.hilt, A0, fa * 3); w(ca.tip, A1, fa * 3);
      // me then: square to where he will stand
      const face = Math.atan2(px - u.x, pz - u.z), cf = Math.cos(face), sf = Math.sin(face);
      const fbMax = Math.min(Math.round(gc.n * 0.8), Math.floor(tA * 1.8 * FPS));
      for (let fb = 1; fb <= fbMax; fb++) {
        const v = (m, o, i) => { o[0] = u.x + (cf * m[i] + sf * m[i + 2]) * sd; o[1] = u.y + m[i + 1] * sd; o[2] = u.z + (-sf * m[i] + cf * m[i + 2]) * sd; };
        v(gc.hilt, B0, fb * 3); v(gc.tip, B1, fb * 3);
        const r = crowdSegSeg(A0, A1, B0, B1, cA, cB);
        // the gap that a step cannot close (height), and the step that closes the rest
        const gx = cA[0] - cB[0], gz = cA[2] - cB[2], gy = Math.abs(cA[1] - cB[1]), gh = Math.hypot(gx, gz);
        // the blades should meet along their lengths, not at a tip or the attacker's hilt
        const ends = (r.s < 0.25 ? 0.25 - r.s : 0) + (r.t < 0.1 ? 0.1 - r.t : 0) + (r.t > 0.97 ? r.t - 0.97 : 0);
        // after the step, the attacker must not stand inside me nor his blade reach my body before the guard
        let step = Math.min(gh, 0.3), sx = gh > 1e-4 ? gx / gh * step : 0, sz = gh > 1e-4 ? gz / gh * step : 0;
        const nd = Math.hypot(px - (u.x + sx), pz - (u.z + sz));
        if (nd < BATTLE.sepFoe) { sx = sz = 0; step = 0; }
        const cost = gy + (gh - step) + 0.2 * step + 0.4 * ends + 0.004 * Math.abs(fa - ca.impact);
        if (cost < best.cost) { best.cost = cost; best.fb = fb; best.tA = tA; best.face = face; best.sx = sx; best.sz = sz; best.fa = fa; }
      }
    }
    return best;
  }
  // --- contact: blade on blade, blade on body ------------------------------------------------------
  contacts(dt) {
    const U = this.units, R = 2 * this.bladeReach;
    for (const u of U) {
      if (!u.alive || u.gone) continue;
      const a = u.act;
      if (a && a.kind === 'attack' && !a.resolved) { const t = a.target; if (t && t.alive && !t.gone) this.sweepBlow(u, t, a, R); continue; }
      // otherwise: my blade against the one foe I am locked with or facing; each pair once
      const o = u.lock && u.lock.until > this.simT && u.lock.o.alive ? u.lock.o : u.target;
      if (!o || !o.alive || o.gone) continue;
      if (o.act && o.act.kind === 'attack' && !o.act.resolved && o.act.target === u) continue;   // his blow's sweep covers it
      if (o.target === u && o.i < u.i && !(u.lock && u.lock.o === o)) continue;
      this.pushBlades(u, o, R);
    }
  }
  // a blow in flight: does the blade cross the foe's blade, or reach his body, between the last step and this one?
  sweepBlow(u, t, a, R) {
    const dx = t.x - u.x, dz = t.z - u.z;
    if (dx * dx + dz * dz > R * R) { a.pv = a.pb = null; return; }
    const A0 = this._A0, A1 = this._A1, B0 = this._B0, B1 = this._B1, cA = this._cA, cB = this._cB;
    this.bladeW(u, A0, A1); this.bladeW(t, B0, B1);
    const r = crowdSegSeg(A0, A1, B0, B1, cA, cB), d = r.d, s = r.s, tt = r.t;
    const v = lineSide(A0, A1, B0, B1), inside = s > 0.02 && s < 0.995 && tt > 0.02 && tt < 0.995;
    let alpha = -1;
    const side = a.pv;
    if (d < BATTLE.gap && s > 0.02) alpha = 1;
    else if (a.pv != null && inside && Math.sign(v) !== Math.sign(a.pv) && Math.abs(a.pv) < 0.6) alpha = Math.abs(a.pv) / (Math.abs(a.pv) + Math.abs(v));
    if (Math.abs(v) > BATTLE.gap || a.pv == null) a.pv = v;
    if (alpha >= 0) {
      // both remember which side of the other's blade they came from: the lock keeps them there
      if (side != null && Math.abs(side) > 1e-4) { u.gv = t.gv = side; u.gvo = t; t.gvo = u; u.stallT = t.stallT = 0; }
      // back both clips up to the moment the blades touched, then meet there
      this.rewind(u, alpha); this.rewind(t, alpha);
      this.bladeW(u, A0, A1); this.bladeW(t, B0, B1);
      if (side != null) {
        const n = this._n || (this._n = [0, 0, 0]), sg = Math.sign(side), v1 = lineSide(A0, A1, B0, B1, n);
        if (v1 * sg < BATTLE.gap * 0.5 && this.projectApart(u, t, v1, sg * BATTLE.gap * 0.5, n, 0.15)) { this.bladeW(u, A0, A1); this.bladeW(t, B0, B1); }
      }
      crowdSegSeg(A0, A1, B0, B1, cA, cB);
      return this.clash(u, t, cA, cB, A0, A1);
    }
    // the body: a capsule on the foe's axis
    const K0 = this._K0, K1 = this._K1;
    K0[0] = K1[0] = t.x; K0[2] = K1[2] = t.z; K0[1] = t.y + this.bodyY[0] * t.scale; K1[1] = t.y + this.bodyY[1] * t.scale;
    const rb = this.bodyR * t.scale, q = crowdSegSeg(A0, A1, K0, K1, cA, cB);
    if (q.d < rb && q.s > 0.15) {
      if (u.anim.t < a.armT) { this.bodyPush(A0, A1, t, u); a.pb = rb; return; }   // the wind-up is no blow: he is shoved off it
      // back the clip up to where the blade touched the plate (bisect within this step)
      const an = u.anim, t1 = an.t, t0 = an.tPrev;
      let lo = 0, hi = 1;
      for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; an.t = lerp(t0, t1, m); this.bladeW(u, A0, A1); if (crowdSegSeg(A0, A1, K0, K1, cA, cB).d < rb) hi = m; else lo = m; }
      an.t = lerp(t0, t1, lo); this.bladeW(u, A0, A1);
      if (crowdSegSeg(A0, A1, K0, K1, cA, cB).d < rb) { this.bodyPush(A0, A1, t, u); this.bladeW(u, A0, A1); }
      crowdSegSeg(A0, A1, K0, K1, cA, cB);
      return this.strike(u, t, cA, cB);
    }
    a.pb = q.d;
  }
  // set a knight's clip back to `alpha` of the way through this step (alpha = 1: as it is)
  rewind(u, alpha) { const a = u.anim; if (alpha < 1) a.t = lerp(a.tPrev, a.t, alpha); }
  // two blades not in a blow: if they touch or pass through each other, both clips stall at the last step
  // and the two knights are pushed apart along the line between them (the blades bear on each other)
  pushBlades(u, o, R) {
    const dx = o.x - u.x, dz = o.z - u.z, dd = Math.hypot(dx, dz);
    if (dd > R || u.gvo !== o) { u.gv = null; u.gvo = o; u.stallT = 0; if (dd > R) return; }
    const A0 = this._A0, A1 = this._A1, B0 = this._B0, B1 = this._B1, cA = this._cA, cB = this._cB;
    this.bladeW(u, A0, A1); this.bladeW(o, B0, B1);
    // each blade against the other's body: a blade that comes to rest in a body (a recoil, a cross-fade, a
    // stagger) pushes the body off it instead
    if (this.bodyPush(A0, A1, o, u) | this.bodyPush(B0, B1, u, o)) { this.bladeW(u, A0, A1); this.bladeW(o, B0, B1); }
    const n = this._n || (this._n = [0, 0, 0]);
    const r = crowdSegSeg(A0, A1, B0, B1, cA, cB), v = lineSide(A0, A1, B0, B1, n);
    const inside = r.s > 0.02 && r.s < 0.995 && r.t > 0.02 && r.t < 0.995, G = BATTLE.gap;
    // which side of the other blade mine is on is remembered while the blades are clear of each other;
    // while they overlap along their lengths, mine may not reach the other side, nor come closer than the gap
    const sg = u.gv != null ? Math.sign(u.gv) : Math.sign(v) || 1;
    if (inside && v * sg < G) {
      // small: lean the two knights apart along the normal (the blades bear on each other); large (the move
      // this step would carry one blade through the other): undo the step for both, then lean
      if (!this.projectApart(u, o, v, sg * G, n)) {
        if ((u.stallT || 0) < 0.5) {
          this.rollback(u); this.rollback(o); this.bladeW(u, A0, A1); this.bladeW(o, B0, B1);
          const v2 = lineSide(A0, A1, B0, B1, n);
          if (v2 * sg < G) this.projectApart(u, o, v2, sg * G, n, 0.12);
          u.stallT = (u.stallT || 0) + 1 / 30; this.nStall = (this.nStall || 0) + 1;
        } else u.gv = v;   // locked too long: let them part on whichever side they are
      }
      if (u.gv == null) u.gv = sg * G;
      return;
    }
    u.stallT = 0;
    if (!inside || Math.abs(v) > G) u.gv = v;
  }
  // the normal force between two blades: move the two knights apart across the ground so that blade u sits
  // `want` (signed, along the blades' common normal n) from blade o; false if the ground cannot do it (the
  // normal is near vertical) or the move would be over `cap`
  projectApart(u, o, v, want, n, cap = 0.06) {
    const nh2 = n[0] * n[0] + n[2] * n[2], dv = want - v;
    if (nh2 < 0.12 || Math.abs(dv) / Math.sqrt(nh2) > cap) return false;
    const k = dv * 0.5 / nh2;
    u.x += n[0] * k; u.z += n[2] * k; o.x -= n[0] * k; o.z -= n[2] * k;
    return true;
  }
  bodyPush(H, P, b, by) {
    const K0 = this._K0, K1 = this._K1, cA = this._cA, cB = this._cB;
    K0[0] = K1[0] = b.x; K0[2] = K1[2] = b.z; K0[1] = b.y + this.bodyY[0] * b.scale; K1[1] = b.y + this.bodyY[1] * b.scale;
    const rb = this.bodyR * b.scale, q = crowdSegSeg(H, P, K0, K1, cA, cB);
    if (q.d >= rb || q.s <= 0.15) return false;
    let hx = cB[0] - cA[0], hz = cB[2] - cA[2], hl = Math.hypot(hx, hz);
    if (hl < 1e-4) { hx = b.x - by.x; hz = b.z - by.z; hl = Math.hypot(hx, hz) || 1; }
    const m = Math.min(0.12, rb - q.d + 0.005) / hl;
    b.x += hx * m * 0.75; b.z += hz * m * 0.75; by.x -= hx * m * 0.25; by.z -= hz * m * 0.25;
    return true;
  }
  rollback(u) {
    const sn = u.snap, a = u.anim; if (!sn || u.clashT === this.simT) return;   // a blade that met another this step stays where it met
    u.x = sn[0]; u.z = sn[1]; u.yaw = sn[2]; a.t = sn[3]; a.pt = sn[4]; a.pt2 = sn[5]; a.blend = sn[6];
  }
  // the blow met the foe's blade at cA (on the attacker's) / cB (on the defender's)
  clash(u, t, cA, cB, A0, A1) {
    const a = u.act; a.resolved = true; this.clearThreat(t, u); u.clashT = t.clashT = this.simT;
    const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz) || 1, ex = dx / d, ez = dz / d;
    const D = t.act, guard = D && (D.kind === 'block' || D.kind === 'parry');
    const parried = D && D.kind === 'parry' && rnd() < 0.55 + 0.4 * t.skill;
    const pw = (ATTACK_POWER[a.clip.name] || 0.9) * (0.8 + 0.4 * u.aggr);
    const P = this._P || (this._P = v3()); P.set((cA[0] + cB[0]) / 2, (cA[1] + cB[1]) / 2, (cA[2] + cB[2]) / 2);
    // the normal: from the defender's blade toward the attacker's
    let nx = cA[0] - cB[0], ny = cA[1] - cB[1], nz = cA[2] - cB[2], nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-4) { nx = -ex; ny = 0; nz = -ez; nl = 1; }
    nx /= nl; ny /= nl; nz /= nl;
    if (parried) this.stats.parries++; else this.stats.blocks++;
    this.clashFx(P, parried ? 1.1 : 0.7 + 0.3 * pw, parried ? 'parry' : 'held', nx, ny, nz, A1[0] - A0[0], A1[1] - A0[1], A1[2] - A0[2]);
    // the attacker: stalls on the blade, then rebounds back along its path; a parried blow is swept aside
    // (the body turns away from the defender's blade) and leaves him open
    this.begin(u, 'recoil', a.clip, 0, u.anim.t, { target: t, resolved: true, T0: this.simT, hold: parried ? 0.035 : 0.07, rev: parried ? 0.1 : 0.16, revRate: parried ? 0.7 : 0.9, then: parried ? 'hit' : 'guard' });
    u.anim.blend = 1; u.anim.prev2 = null;   // the same clip continues: no cross-fade
    u.anim.prev = u.anim.prev || a.clip;
    u.kx -= ex * (0.35 + 0.35 * pw); u.kz -= ez * (0.35 + 0.35 * pw);
    if (parried) { const rx = P.x - u.x, rz = P.z - u.z; u.yv = (rz * nx - rx * nz >= 0 ? 1 : -1) * 2.6; }
    u.lock = { o: t, until: this.simT + BATTLE.lock };
    // the defender: holds the shock a beat and gives ground; a strong blow on a block drives him back a step
    t.holdT = this.simT + (parried ? 0.03 : 0.07);
    const back = guard ? (parried ? 0.25 : 0.45 + (pw > 0.95 ? 0.9 * (pw - 0.8) : 0)) : 0.35;
    t.kx += ex * back * 1.6; t.kz += ez * back * 1.6;
    if (parried) { t.riposte = true; t.cd = 0; t.think = 0; if (D) D.until = Math.min(D.until || 99, t.anim.t + 0.2 * Math.max(0.5, t.anim.rate)); }
    // a blow caught on a blade that was itself striking: both blows stop
    if (D && D.kind === 'attack' && !D.resolved && D.target === u) {
      D.resolved = true; this.clearThreat(u, t);
      this.begin(t, 'recoil', D.clip, 0, t.anim.t, { target: u, resolved: true, T0: this.simT, hold: 0.07, rev: 0.14, revRate: 0.9, then: 'guard' });
      t.anim.blend = 1; t.anim.prev2 = null;
    }
    if (this.onContact) this.onContact('blade', u, t);
  }
  // the blow reached the body at cA (on the blade), the body axis at cB
  strike(u, t, cA, cB) {
    const a = u.act; a.resolved = true; this.clearThreat(t, u);
    const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz) || 1;
    const dmg = rr(BATTLE.dmg[0], BATTLE.dmg[1]) * (0.85 + 0.3 * u.aggr);
    t.hp -= dmg; t.flash = 1; this.stats.hits++;
    const P = this._P || (this._P = v3()); P.set(cA[0], cA[1], cA[2]);
    this.hitFx(P, t, dmg);
    // the blade bites the plate and stops there, then comes back
    this.begin(u, 'recoil', a.clip, 0, u.anim.t, { target: t, resolved: true, T0: this.simT, hold: 0.05, rev: 0.1, revRate: 0.6, then: 'guard' });
    u.anim.blend = 1; u.anim.prev2 = null;
    u.kx -= dx / d * 0.2; u.kz -= dz / d * 0.2;
    t.kx += dx / d * 0.9; t.kz += dz / d * 0.9;
    if (t.hp <= 0) this.kill(t, u);
    else {
      if (t.act && t.act.kind === 'attack' && !t.act.resolved && t.act.target) this.clearThreat(t.act.target, t);
      this.begin(t, 'hit', this.C.hit, rr(0.95, 1.1), 0); t.threat = null;
    }
    if (this.onContact) this.onContact('body', u, t);
  }
  // the blow touched nothing
  missed(u) {
    const a = u.act; a.resolved = true;
    const t = a.target; if (!t) return;
    this.clearThreat(t, u);
    if (t.act && t.act.kind === 'dodge') this.stats.dodges++; else this.stats.misses++;
  }
  // kept for callers that resolve a blow by hand: whatever the blade touches now, else a miss
  resolve(u) {
    const a = u.act; if (!a || a.resolved) return;
    const t = a.target; if (t && t.alive) { a.pv = null; this.sweepBlow(u, t, a, 2 * this.bladeReach); }
    if (u.act === a && !a.resolved) this.missed(u);
  }
  kill(t, by) {
    t.alive = false; t.hp = 0; t.walking = false; t.fallYaw = rr(-0.5, 0.5); t.deadT = 0; t.kx *= 0.5; t.kz *= 0.5;
    this.release(t); if (t.act && t.act.kind === 'attack' && t.act.target) this.clearThreat(t.act.target, t);
    this.begin(t, 'dead', this.C.fall, rr(1.0, 1.15), 0);
    t.threat = null; t.lock = null;
    this.stats.falls[t.side]++;
    for (const o of this.units) { if (o.target === t) this.release(o); if (o.lock && o.lock.o === t) o.lock = null; }
    t.attackers = 0;
    this.addCorpse(t);
  }
  rout(s) {
    if (this.phase !== 'fight') return;
    this.phase = 'rout'; this.phaseT = 0; this.loser = s;
    this.say(`${s ? 'Vesper' : 'Aurel'} breaks and runs.`, '');
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.side === s) { u.flee = true; this.release(u); u.threat = null; }
      else if (u.target && u.target.side === s) this.release(u);
    }
  }
  finish(w) {
    if (this.phase === 'over') return;
    this.phase = 'over'; this.phaseT = 0;
    const st = this.alive[w];
    this.result = { w, standing: st };
    this.say(`${w ? 'Vesper' : 'Aurel'} holds the field`, `${st} of ${this.start[w]} still standing. New battle to fight again.`);
    for (const u of this.units) {
      this.release(u);
      if (u.alive && !u.gone && u.side === w) { u.walking = false; u.vx = u.vz = 0; u.cd = 99; const d = rr(0.2, 1.6); setTimeout(() => { if (this.phase === 'over' && u.alive && !u.act) this.begin(u, 'win', this.C.win, rr(0.95, 1.08), 0); }, d * 1000); }
    }
  }
  // --- effects ----------------------------------------------------------------------------
  // sparks fly from the meeting point, out along the normal and spraying along the attacker's blade
  clashFx(p, power, outcome, nx = 0, ny = 1, nz = 0, bx = 0, by = 0, bz = 0) {
    const n = Math.round(8 + 8 * power), bl = Math.hypot(bx, by, bz) || 1;
    for (let i = 0; i < n; i++) {
      const sp = rr(1.5, 4.5), al = rr(-0.8, 0.8) * (outcome === 'parry' ? 1.6 : 1);
      const v = v3(nx * 0.7 + bx / bl * al + rr(-0.45, 0.45), ny * 0.7 + by / bl * al + rr(0, 0.9), nz * 0.7 + bz / bl * al + rr(-0.45, 0.45)).normalize().multiplyScalar(sp);
      this.sparks.emit(p, v, rr(0.12, 0.35), 0.03, 0.008, 0xfff1c8, 0xff8a30, 2.2);
    }
    this.sparks.emit(p, v3(), 0.12, 0.3 + 0.1 * power, 0.06, 0xfff6e0, 0xffd090, 0, 0, 1.3);
    this.sound('clash', p, power, outcome);
  }
  hitFx(p, t, dmg) {
    const H = HOUSES[t.side ? 'vesper' : 'aurel'];
    for (let i = 0; i < 8; i++) this.dust.emit(p, v3(rr(-0.7, 0.7), rr(0, 1.2), rr(-0.7, 0.7)), rr(0.35, 0.7), 0.04, 0.16, i % 2 ? H.glaze : H.bisque, null, 2.6, -2, 0.85);
    for (let i = 0; i < 5; i++) this.sparks.emit(p, v3(rr(-1, 1), rr(0.2, 1.5), rr(-1, 1)).multiplyScalar(2.5), rr(0.1, 0.25), 0.02, 0.006, 0xfff1c8, 0xff9a40, 2.5);
    this.sound('hit', p, dmg / 30);
  }
  sound(kind, p, power, outcome) {
    const S = this.app.sound; if (!S || !S.ok) return;
    const now = performance.now(); if (now - this.lastSound < 70) return;
    if (p.distanceTo(this.app.cam.position) > 45) return;
    this.lastSound = now;
    if (kind === 'clash') S.clash(clamp(power, 0.4, 1.2), outcome === 'parry' ? 'parry' : 'held', p);
    else S.hit({ power: clamp(power, 0.4, 1.4), armored: true, piece: 'breastplate', kind: 'blade' }, p);
  }
  // --- rendering --------------------------------------------------------------------------------
  render() {
    const R = this.rend; let i = 0;
    for (const u of this.units) { if (u.gone) continue; R.write(i++, u); }
    R.commit(i);
  }
  frame(rdt) {
    if (!this.model) return;
    const t0 = performance.now();
    if (!this.paused && this.ready) {
      const dt = rdt * (this.slow ? 0.35 : 1), n = Math.max(1, Math.ceil(dt / (1 / 30)));
      for (let k = 0; k < n; k++) this.step(dt / n);
    }
    this.render();
    this.cpu += performance.now() - t0; this.cpuN++;
    this.sparks.update(this.paused ? 0 : rdt); this.dust.update(this.paused ? 0 : rdt);
    const sc = this.app.R.domElement.height / (2 * Math.tan(T.MathUtils.degToRad(this.app.cam.fov) / 2));
    this.sparks.mat.uniforms.uScale.value = this.dust.mat.uniforms.uScale.value = sc;
    this.camera(rdt);
    this.hud(rdt);
  }
  // --- the RTS camera ----------------------------------------------------------------------------
  camera(rdt) {
    const C = this.cam, cam = this.app.cam;
    if (this.follow && this.units.length) {
      // the middle of the fighting, or of everyone if no one fights yet
      let sx = 0, sz = 0, n = 0, sx2 = 0, sz2 = 0;
      for (const u of this.units) if (u.alive && !u.gone && (u.target || this.phase !== 'fight')) { sx += u.x; sz += u.z; sx2 += u.x * u.x; sz2 += u.z * u.z; n++; }
      if (!n) for (const u of this.units) if (u.alive && !u.gone) { sx += u.x; sz += u.z; sx2 += u.x * u.x; sz2 += u.z * u.z; n++; }
      if (n) {
        C.tfx = sx / n; C.tfz = sz / n;
        const spread = Math.sqrt(Math.max(0, sx2 / n - C.tfx * C.tfx) + Math.max(0, sz2 / n - C.tfz * C.tfz));
        if (!this.userZoom) C.tdist = clamp(9 + spread * 1.6, 11, 42);
      }
    }
    // keys pan in the view's ground plane
    const k = this.keys, sp = C.dist * 0.7 * rdt;
    const fx = -Math.sin(C.head), fz = -Math.cos(C.head), rx = -fz, rz = fx;
    let mx = 0, mz = 0;
    if (k.has('w') || k.has('arrowup')) { mx += fx; mz += fz; }
    if (k.has('s') || k.has('arrowdown')) { mx -= fx; mz -= fz; }
    if (k.has('d') || k.has('arrowright')) { mx += rx; mz += rz; }
    if (k.has('a') || k.has('arrowleft')) { mx -= rx; mz -= rz; }
    if (mx || mz) { this.setFollow(false); C.tfx += mx * sp; C.tfz += mz * sp; }
    if (k.has('q')) C.head += 1.4 * rdt; if (k.has('e')) C.head -= 1.4 * rdt;
    const a = 1 - Math.exp(-3 * rdt);
    C.fx += (C.tfx - C.fx) * a; C.fz += (C.tfz - C.fz) * a; C.dist += (C.tdist - C.dist) * a;
    const cp = Math.cos(C.pitch), y = Math.sin(C.pitch) * C.dist;
    cam.position.set(C.fx + Math.sin(C.head) * cp * C.dist, y, C.fz + Math.cos(C.head) * cp * C.dist);
    if (cam.fov !== 36) { cam.fov = 36; cam.updateProjectionMatrix(); }
    cam.lookAt(C.fx, 0.7, C.fz);
  }
  setFollow(on) { this.follow = on; const b = $('#bFollow'); if (b) b.setAttribute('aria-pressed', String(on)); }
  wireInput() {
    const el = this.app.R ? this.app.R.domElement : $('#cv'), on = () => this.app.S.mode === 'battle';
    const C = this.cam;
    el.addEventListener('contextmenu', (e) => { if (on()) e.preventDefault(); });
    el.addEventListener('pointerdown', (e) => {
      if (!on()) return;
      this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey });
      el.setPointerCapture && el.setPointerCapture(e.pointerId);
    });
    const up = (e) => { this.ptr.delete(e.pointerId); this.pinch = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', (e) => {
      if (!on() || !this.ptr.has(e.pointerId)) return;
      const p = this.ptr.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      const h = el.clientHeight || 600;
      if (this.ptr.size === 2) {
        const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) { C.tdist = clamp(C.tdist * this.pinch / Math.max(20, d), 6, 70); this.userZoom = true; }
        this.pinch = d; return;
      }
      if (p.b === 2 || p.sh) { C.head -= dx / h * 3; return; }
      const s = C.dist / h * 1.25, fx = -Math.sin(C.head), fz = -Math.cos(C.head), rx = -fz, rz = fx;
      C.tfx -= (dx * rx - dy * fx / Math.sin(C.pitch)) * s; C.tfz -= (dx * rz - dy * fz / Math.sin(C.pitch)) * s;
      this.setFollow(false);
    });
    el.addEventListener('wheel', (e) => { if (!on()) return; e.preventDefault(); C.tdist = clamp(C.tdist * Math.exp(e.deltaY * 0.0012), 6, 70); this.userZoom = true; }, { passive: false });
    const KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e', 'b', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
    window.addEventListener('keydown', (e) => {
      if (!on() || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (!KEYS.has(k)) return;
      // the duel's verb keys (A, B, D) mean nothing here
      e.preventDefault(); e.stopImmediatePropagation();
      this.keys.add(k);
    }, true);
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()), true);
    window.addEventListener('blur', () => this.keys.clear());
  }
  // --- page: panel, field counts, banner --------------------------------------------------------------
  injectUI() {
    const css = document.createElement('style');
    css.textContent = `#battleBanner{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);text-align:center;color:#fff8ea;text-shadow:0 2px 12px rgba(0,0,0,.55);pointer-events:none;transition:opacity .5s;opacity:0;width:min(92%,640px)}
#battleBanner b{display:block;font:700 clamp(26px,4.4vw,44px)/1.1 "Cormorant Garamond",Georgia,serif}#battleBanner span{font-size:clamp(14px,2vw,18px)}
#bStats{grid-template-columns:minmax(0,9em) minmax(0,1fr)}`;
    document.head.appendChild(css);
    const seg = document.querySelector('[data-k=mode]');
    if (seg && !seg.querySelector('[data-v=battle]')) { const b = document.createElement('button'); b.dataset.v = 'battle'; b.textContent = 'The battle'; seg.appendChild(b); }
    const stage = $('#stage');
    const ban = document.createElement('div'); ban.id = 'battleBanner'; ban.hidden = true;
    stage.insertBefore(ban, $('#load'));
    const panel = document.createElement('div'); panel.id = 'battlePanel'; panel.hidden = true;
    panel.innerHTML = `<fieldset><legend>Battle</legend>
  <div class="seg" id="bPresets">${[20, 60, 120, 200].map((n) => `<button data-n="${n}" aria-pressed="false">${n}</button>`).join('')}</div>
  <label class="cutrow"><span>Knights</span><input id="bN" type="range" min="10" max="200" step="2" value="${this.N}" aria-label="Number of knights on the field"><output id="bNv">${this.N}</output></label>
  <div class="seg" style="margin-top:8px"><button id="bNew">New battle</button><button id="bPause" aria-pressed="false">Pause</button><button id="bSlow" aria-pressed="false">Slow motion</button></div></fieldset>
<fieldset style="margin-top:14px"><legend>Camera</legend><div class="seg"><button id="bFollow" aria-pressed="true">Follow the fighting</button><button id="bReset">Reset view</button></div>
  <p class="note">Drag to pan, wheel or pinch to zoom, right-drag or Q and E to turn. W A S D or the arrow keys pan.</p></fieldset>
<fieldset style="margin-top:14px"><legend>The field</legend><dl id="bStats"></dl></fieldset>
<p class="note">Every knight here plays clips baked from the duel's live solver: the whole host is one instanced mesh, posed on the graphics card from a texture of bone matrices, so a hundred knights cost about what two do. Each pairs off with a free enemy, at most two on one, keeps the measure and fights with attack, block, parry and dodge.</p>`;
    $('#armorPanel').after(panel);
    this.syncPresets();
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.n) { $('#bN').value = b.dataset.n; $('#bNv').textContent = b.dataset.n; this.ensure(); this.newBattle(+b.dataset.n); this.syncPresets(); }
      else if (b.id === 'bNew') { this.ensure(); this.newBattle(+$('#bN').value); this.paused = false; this.syncPresets(); }
      else if (b.id === 'bPause') this.paused = !this.paused;
      else if (b.id === 'bSlow') this.slow = !this.slow;
      else if (b.id === 'bFollow') { this.setFollow(!this.follow); if (this.follow) this.userZoom = false; }
      else if (b.id === 'bReset') { this.cam.head = Math.PI + 0.75; this.cam.pitch = 0.96; this.userZoom = false; this.setFollow(true); }
      $('#bPause').setAttribute('aria-pressed', String(this.paused)); $('#bSlow').setAttribute('aria-pressed', String(this.slow));
    });
    $('#bN').addEventListener('input', (e) => { $('#bNv').textContent = e.target.value; });
    $('#bN').addEventListener('change', (e) => { this.ensure(); this.newBattle(+e.target.value); this.syncPresets(); });
  }
  syncPresets() { document.querySelectorAll('#bPresets button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.n === this.N))); }
  say(title, sub) {
    const el = $('#battleBanner'); if (!el) return;
    if (!title) return;
    el.innerHTML = '<b></b><span></span>'; el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub;
    el.style.opacity = 1; clearTimeout(this._bt);
    if (this.phase !== 'over') this._bt = setTimeout(() => (el.style.opacity = 0), 2600);
  }
  hud(rdt) {
    this._ht = (this._ht || 0) - rdt; if (this._ht > 0) return; this._ht = 0.2;
    const a = this.alive || [0, 0];
    const st = this.stats, info = this.app.R.info.render;
    const rows = [['Standing', `Aurel ${a[0]} · Vesper ${a[1]}`], ['Fallen', `Aurel ${st.falls[0]} · Vesper ${st.falls[1]}`],
      ['Blows landed', st.hits], ['Blocked', st.blocks], ['Parried', st.parries], ['Dodged', st.dodges], ['Missed', st.misses],
      ['Draw calls', info.calls], ['Battle CPU', `${(this.cpu / Math.max(1, this.cpuN)).toFixed(2)} ms a frame`]];
    this.cpu = 0; this.cpuN = 0;
    $('#bStats').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }
  // --- mode switch --------------------------------------------------------------------------------------
  show(on) {
    const app = this.app;
    $('#battlePanel').hidden = !on; $('#battleBanner').hidden = !on;
    if (on) {
      this.ensure();
      if (!this.shown) {
        this.saved = { pos: app.cam.position.clone(), q: app.cam.quaternion.clone(), fov: app.cam.fov, ctl: app.ctl.enabled, target: app.ctl.target.clone(), fog: app.scene.fog && [app.scene.fog.near, app.scene.fog.far] };
        app.ctl.enabled = false;
        if (app.scene.fog) { app.scene.fog.near = 34; app.scene.fog.far = 120; }
        for (const o of this.props) o.visible = false;
        // the grass darker and greener under the battle, so white and blue knights stand off it
        const gm = app.world && app.world.ground && app.world.ground.material;
        if (gm) { this.saved.ground = gm.color.clone(); gm.color.setRGB(BATTLE.ground[0], BATTLE.ground[1], BATTLE.ground[2]); }
      }
      this.rend.visible = true; this.sparks.mesh.visible = this.dust.mesh.visible = true;
      this.shown = true;
    } else if (this.shown) {
      this.shown = false;
      if (this.rend) { this.rend.visible = false; this.sparks.mesh.visible = this.dust.mesh.visible = false; }
      for (const o of this.props || []) o.visible = true;
      const s = this.saved;
      if (s) {
        app.cam.position.copy(s.pos); app.cam.quaternion.copy(s.q); app.cam.fov = s.fov; app.cam.updateProjectionMatrix();
        app.ctl.target.copy(s.target); app.ctl.enabled = s.ctl;
        if (app.scene.fog && s.fog) { app.scene.fog.near = s.fog[0]; app.scene.fog.far = s.fog[1]; }
        const gm = app.world && app.world.ground && app.world.ground.material;
        if (gm && s.ground) gm.color.copy(s.ground);
      }
      this.keys.clear(); this.ptr.clear();
    }
  }
}
