// PROTOTYPE - NOT FOR PRODUCTION
// The camera operator. SB.Camera.create(camera) -> { update(duel, dt, input), next(), name, reset(), event(e) }.
//
// It stands beside the line between the fighters and keeps both in the frame. Every value it steers by runs
// through a critically damped spring, solved in small equal steps, so the path is smooth in position, speed
// and acceleration and does not depend on the frame rate. On top: a breath of hand-held drift, a push in
// while a slow blade sinks, a lean on the winner, and one short damped kick on a heavy blow.
// input = { dx, dy: pixels dragged since the last frame, wheel: wheel travel since the last frame, h: canvas height }
'use strict';
window.SB = window.SB || {};
(() => {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const knob = (name, d) => (typeof tune !== 'undefined' && typeof CONFIG !== 'undefined' && CONFIG[name] ? tune[name] : d);
const smin = (a, b, k) => { const m = Math.min(a, b); return m - k * Math.log(Math.exp((m - a) / k) + Math.exp((m - b) / k)); }, smax = (a, b, k) => -smin(-a, -b, k);
// d metres from the pair, h height of the lens, y height it looks at, yaw turn from square-on, half: metres shown above and below the middle
const VIEWS = [
  { name: 'Side', d: 4.35, h: 1.12, y: 0.98, yaw: 0, half: 1.13 },
  { name: 'Close', d: 2.95, h: 1.42, y: 1.2, yaw: 0.42, half: 0.79 },
  { name: 'High', d: 5.4, h: 3.7, y: 0.78, yaw: 0.22, half: 1.42 },
];
const CROWD = 6.9, STEP = 1 / 240;

/** Critically damped spring, exact for a target that moves in a straight line during the step. */
class Spring {
  constructor(w, x = 0) { this.w = w; this.x = x; this.v = 0; this.t = x; }
  set(x) { this.x = this.t = x; this.v = 0; }
  step(t, dt) { const w = this.w, s = dt > 0 ? (t - this.t) / dt : 0, lag = 2 * s / w, a = this.x - (this.t - lag), b = this.v - s + w * a, e = Math.exp(-w * dt); this.x = (a + b * dt) * e + t - lag; this.v = (b - w * (a + b * dt)) * e + s; this.t = t; return this.x; }
}
/** Smooth noise in time, twice differentiable. */
const hash = (i, k) => { let h = Math.imul(i, 374761393) + Math.imul(k, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const wave = (t, k) => { const i = Math.floor(t), f = t - i; return mix(hash(i, k) * f, hash(i + 1, k) * (f - 1), ease(f)) * 2; };

function create(cam) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = { mx: new Spring(5), mz: new Spring(5), sep: new Spring(4), push: new Spring(3.2), lean: new Spring(1.7), d: new Spring(4), h: new Spring(4), y: new Spring(4), half: new Spring(4), vyaw: new Spring(3.4), ox: new Spring(9), oy: new Spring(9), zoom: new Spring(8), lx: new Spring(4), ly: new Spring(4), lz: new Spring(4), lk: new Spring(3), fin: new Spring(3) };
  let i = 0, first = true, yaw = 0, yv = 0, time = 0, offT = 0, upT = 0, zoomT = 1, told = false, ps = 0, pe = 0, ls = 0; const was = { mx: 0, mz: 0, line: 0, sep: 1 };
  const kick = { x: 0, v: 0, p: 0, pv: 0, r: 0, rv: 0, pulses: [] }, seen = {}, a = V(), b = V(), eye = V(), aim = V(), dir = V();
  const thump = (power, side) => { if (!calm && kick.pulses.length < 6) kick.pulses.push({ t: 0, p: power * knob('shake', 1), s: side }); };
  /** Optional: feed it the duel's events. Without them it notices blows by itself. */
  function event(e) { told = true; if (e.type === 'break') thump(e.last ? 1.5 : 1.15, 1); else if (e.type === 'bounce') thump(0.45 * (e.v || 0.6), -1); else if (e.type === 'clash') thump(0.38 * (e.v || 0.6), 1); else if (e.type === 'fall') thump(0.7, 1); else if (e.type === 'reset') { offT = offT * 1; } }
  function notice(duel) { if (told) return; for (const F of duel.F) { const s = F.s, o = seen[F.id] || (seen[F.id] = { hits: s.hits, age: s.shield.age }); if (s.hits > o.hits) thump(1.2, 1); else if (s.shield.age < o.age - 0.02) thump(0.4, -1); o.hits = s.hits; o.age = s.shield.age; } }
  function read(duel) { duel.F[0].vp.getP('pelvis', a); duel.F[1].vp.getP('pelvis', b); }

  function update(duel, dt, input = {}) {
    dt = clamp(dt || 0, 0, 0.1); read(duel); const real = dt; const cut = first;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, sep = Math.hypot(b.x - a.x, b.z - a.z); let line = sep > 0.05 ? Math.atan2(b.z - a.z, b.x - a.x) : was.line; line = was.line + Math.atan2(Math.sin(line - was.line), Math.cos(line - was.line));
    if (input.dx || input.dy) { const k = 3.4 / (input.h || (typeof innerHeight !== 'undefined' ? innerHeight : 720)); offT += (input.dx || 0) * k; upT = clamp(upT + (input.dy || 0) * k * 0.8, -0.32, 1.1); } if (input.wheel) zoomT = clamp(zoomT * Math.exp(input.wheel * 0.001), 0.55, 1.6);
    const v = VIEWS[i], slow = duel.slow, dead = duel.F.find(F => F.s.dead), win = dead ? duel.F.find(F => F !== dead) : null, over = duel.phase === 'over' || duel.phase === 'kill';
    if (first) { yaw = line + Math.PI / 2 + v.yaw; yv = 0; S.mx.set(mx); S.mz.set(mz); S.sep.set(sep); S.push.set(0); S.lean.set(0); S.d.set(v.d); S.h.set(v.h); S.y.set(v.y); S.half.set(v.half); S.vyaw.set(v.yaw); S.ox.set(offT); S.oy.set(upT); S.zoom.set(zoomT); S.lx.set(mx); S.ly.set(1.1); S.lz.set(mz); S.lk.set(0); S.fin.set(duel.finish || 0); Object.assign(was, { mx, mz, line, sep }); first = false; }
    notice(duel); const n = Math.max(1, Math.ceil(real / STEP - 1e-6)), h = real / n; let tx = mx, ty = 1.1, tz = mz, tk = 0;
    if (win) { win.vp.getP('spine3', dir); tx = dir.x; ty = dir.y; tz = dir.z; tk = 0.5; } else if (slow) { tx = slow.p.x; ty = slow.p.y; tz = slow.p.z; tk = 0.34; }
    if (real > 0) for (let s = 1; s <= n; s++) {
      const u = s / n, L = mix(was.line, line, u); time += h;
      S.mx.step(mix(was.mx, mx, u), h); S.mz.step(mix(was.mz, mz, u), h); S.sep.step(mix(was.sep, sep, u), h);
      const g = 1 - Math.exp(-h / 0.09); ps += ((slow ? 1 : over ? 0.55 : 0) - ps) * g; pe += ((win ? 1 : 0) - pe) * g; ls += (tk - ls) * g; S.push.step(ps, h); S.lean.step(pe, h); S.fin.step(duel.finish || 0, h); S.vyaw.step(v.yaw, h); S.d.step(v.d, h); S.h.step(v.h, h); S.y.step(v.y, h); S.half.step(v.half, h); S.ox.step(offT, h); S.oy.step(upT, h); S.zoom.step(zoomT, h);
      if (tk) { S.lx.step(tx, h); S.ly.step(ty, h); S.lz.step(tz, h); } else { S.lx.step(S.lx.t, h); S.ly.step(S.ly.t, h); S.lz.step(S.lz.t, h); } S.lk.step(ls, h);
      // a pendulum swings the camera square to the line, on whichever side it already is, so a change of places never whips it round
      const wy = 2.5, e = Math.sin(2 * (L + Math.PI / 2 - yaw)) / 2; yv += (wy * wy * e - 2 * wy * yv) * h; yaw += yv * h;
      let f = 0; for (const p of kick.pulses) { p.t += h; const q = p.t / 0.045; if (q < 1) f += Math.sin(Math.PI * q) ** 2 * p.p * p.s; } const kw = 21, kz = 0.42; kick.v += (f * 95 - 2 * kz * kw * kick.v - kw * kw * kick.x) * h; kick.x += kick.v * h; if (kick.pulses.length && kick.pulses[0].t > 0.05) kick.pulses.shift();
    }
    Object.assign(was, { mx, mz, line, sep });
    // where that puts the lens
    const push = S.push.x, fin = S.fin.x, ang = yaw + S.vyaw.x * (1 - 0.8 * fin) + S.ox.x + push * 0.1 * (1 - fin), cx = Math.cos(ang), cz = Math.sin(ang), asp = cam.aspect || 1.78;
    const half = S.half.x * (1 - 0.2 * push) * S.zoom.x, wide = (S.sep.x * 0.5 + 0.72) * (1 - 0.14 * push) * S.zoom.x / asp, show = smax(half, wide, 0.05); // metres shown above and below the middle
    let d = S.d.x * (1 - 0.2 * push) * mix(1, S.zoom.x, 0.75) * mix(1, show / half, 0.55); const inx = S.mx.x * cx + S.mz.x * cz, room = Math.max(1.5, -inx + Math.sqrt(Math.max(0.01, inx * inx + CROWD * CROWD - S.mx.x * S.mx.x - S.mz.x * S.mz.x)));
    let near = 1.5; for (const q of [a, b]) { const al = (q.x - S.mx.x) * cx + (q.z - S.mz.x) * cz, la = (q.x - S.mx.x) * cz - (q.z - S.mz.x) * cx; near = smax(near, al + 1.45 - la * la * 1.2, 0.12); } // never into a body
    const el = S.oy.x, dn = smax(d, near, 0.1); d = smin(dn * Math.cos(clamp(el, -0.3, 1.1) * 0.8), room, 0.12);
    const drift = calm ? 0 : knob('handheld', 1), t = time; const dy = drift * (wave(t * 0.23, 1) * 0.0034 + wave(t * 0.61, 2) * 0.0014 + wave(t * 1.7, 3) * 0.0004), dp = drift * (wave(t * 0.19, 4) * 0.0028 + wave(t * 0.53, 5) * 0.0012 + wave(t * 1.5, 6) * 0.0004), dr = drift * (wave(t * 0.17, 7) * 0.0024 + wave(t * 0.47, 8) * 0.0008);
    const lk = S.lk.x, ax = mix(S.mx.x, S.lx.x, lk), az = mix(S.mz.x, S.lz.x, lk), ay = mix(S.y.x + push * 0.12 - fin * 0.04, S.ly.x, lk * 0.7);
    eye.set(S.mx.x + cx * d, clamp(S.h.x + push * 0.16 - fin * 0.25 + Math.sin(el) * dn, 0.28, 6), S.mz.x + cz * d); eye.x += -cz * wave(t * 0.21, 9) * 0.012 * drift; eye.y += wave(t * 0.27, 10) * 0.01 * drift + kick.x * 0.012; eye.z += cx * wave(t * 0.21, 9) * 0.012 * drift;
    aim.set(ax, ay, az); const dist = Math.max(0.5, Math.hypot(eye.x - S.mx.x, eye.y - ay, eye.z - S.mz.x)), fov = clamp(2 * Math.atan(show / dist) * 180 / Math.PI, 14, 84);
    if (Math.abs(cam.fov - fov) > 1e-4) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(aim); cam.rotateY(dy); cam.rotateX(dp - kick.x * 0.0065); cam.rotateZ(dr + kick.x * 0.0035);
    api.cut = cut; return cut; // true on a cut
  }
  const api = { update, event, cut: true, get name() { return VIEWS[i].name; }, get index() { return i; }, next() { i = (i + 1) % VIEWS.length; offT = upT = 0; zoomT = 1; return VIEWS[i].name; }, use(k) { i = ((k % VIEWS.length) + VIEWS.length) % VIEWS.length; }, reset() { first = true; offT = upT = 0; zoomT = 1; kick.x = kick.v = 0; kick.pulses.length = 0; } };
  return api;
}
SB.Camera = { create, VIEWS, Spring };
})();
