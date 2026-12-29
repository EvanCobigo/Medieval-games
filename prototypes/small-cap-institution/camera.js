// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// The camera and every touch on the world: drag, pinch, turn, tap, and the short moves it makes itself. It knows nothing about money.
// The view is a point on the floor, how many tiles fit across, and a turn. yaw is in radians, see the top of world.js.
window.Cam = (() => {
  const GROW = { cam_start: 'cam_grow', cam_far: 'cam_grow_far', cam_start_x: 'cam_grow_x', cam_start_z: 'cam_grow_x' }, v = k => LOOK[k].value + (GROW[k] ? (FLOOR - 12) * LOOK[GROW[k]].value : 0), RAD = Math.PI / 180, STEP45 = Math.PI / 4; let FLOOR = 12; // tiles a side of the office now
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
  const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.5, 260), rc = new THREE.Raycaster(), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
  let canvas, on = {}, W = 390, H = 844;
  const st = { x: 4.5, z: 4.5, across: 12, yaw: STEP45 };                    // where the fingers put it, perhaps a little past a limit
  const fr = { cx: 195, cy: 400, short: 390 }, want = { ...fr };              // the middle and shorter side of the clear part of the screen
  let tween = null, aim = null, saved = null, vel = null, held = null, auto = null, drift = null, prior = null; // prior: the view before a glide that a touch has just ended

  // ---- Where the camera stands
  function tilt(a) { const n = v('cam_near'), s = v('cam_start'), f = v('cam_far'); return RAD * (a < s ? mix(v('cam_tilt_near'), v('cam_tilt_start'), clamp((a - n) / (s - n), 0, 1)) : mix(v('cam_tilt_start'), v('cam_tilt_far'), clamp((a - s) / (f - s), 0, 1))); }
  function room(a) { const s = v('cam_start'), half = mix(FLOOR / 2, v('cam_far_room') / 2, clamp((a - s) / (v('cam_far') - s), 0, 1)); return [FLOOR / 2 - half, FLOOR / 2 + half]; }
  const give = (x, lo, hi, g) => { const d = x < lo ? lo - x : x > hi ? x - hi : 0; if (!d || !g) return clamp(x, lo, hi); const b = g * (1 - Math.exp(-d / g)); return x < lo ? lo - b : hi + b; };
  const limitA = a => clamp(a, v('cam_near'), v('cam_far'));
  const seen = { x: 0, z: 0, across: 12, yaw: 0 };
  /** What is really shown: the state, held softly inside the limits. */
  function shown() {
    const g = calm ? 0 : 1; seen.across = Math.exp(give(Math.log(st.across), Math.log(v('cam_near')), Math.log(v('cam_far')), g * v('cam_give_zoom'))); seen.yaw = st.yaw;
    const [lo, hi] = room(seen.across); seen.x = give(st.x, lo, hi, g * v('cam_give')); seen.z = give(st.z, lo, hi, g * v('cam_give')); return seen;
  }
  const tanF = () => Math.tan(v('cam_fov') * RAD / 2), reach = a => H * a / (2 * tanF() * fr.short);
  /** The floor point under a screen point, measured from the middle of the view. */
  function off(px, py, a, yaw) {
    const p = tilt(a), D = reach(a), T = tanF(), s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(p), cp = Math.cos(p), u = (px - fr.cx) / (H / 2) * T, w = (fr.cy - py) / (H / 2) * T;
    const dy = Math.min(-0.04, -sp + w * cp), k = D * sp / -dy, fw = -cp - w * sp; // fw: along the floor, away from the camera is minus
    return { x: s * (cp * D + k * fw) + k * u * c, z: c * (cp * D + k * fw) - k * u * s };
  }
  function floor(px, py) { const q = shown(), o = off(px, py, q.across, q.yaw); return { x: q.x + o.x, z: q.z + o.z }; }
  function place() {
    const q = shown(), p = tilt(q.across), D = reach(q.across); cam.fov = v('cam_fov'); cam.aspect = W / H; cam.near = Math.max(0.5, D * 0.12); cam.far = D + 130;
    cam.position.set(q.x + Math.sin(q.yaw) * Math.cos(p) * D, Math.sin(p) * D, q.z + Math.cos(q.yaw) * Math.cos(p) * D); cam.lookAt(q.x, 0, q.z);
    cam.setViewOffset(W, H, W / 2 - fr.cx, H / 2 - fr.cy, W, H); cam.updateMatrixWorld();
  }

  // ---- Moves it makes itself
  const view = () => ({ x: st.x, z: st.z, across: st.across, yaw: st.yaw });
  function goalOf(g) {
    let x = g.x, z = g.z; const a = limitA(g.across);
    if (aim) { const b = (aim.h || 0) / Math.tan(tilt(a)); x = aim.pos.x - Math.sin(g.yaw) * b; z = aim.pos.z - Math.cos(g.yaw) * b; }
    const [lo, hi] = room(a); return { x: clamp(x, lo, hi), z: clamp(z, lo, hi), across: a, yaw: g.yaw };
  }
  function start(goal, secs) { rest(); tween = { t: 0, dur: calm ? 0 : secs === undefined ? v('cam_glide') : secs, from: view(), f0: { ...fr }, goal }; if (calm) run(0); }
  /** Puts away any stretch past a limit, so a new move starts from what is seen. */
  function rest() { const q = shown(); st.x = q.x; st.z = q.z; st.across = q.across; vel = null; }
  function run(dt) {
    const t = tween; if (!t) return; t.t += dt; const k = t.dur > 0 ? ease(Math.min(1, t.t / t.dur)) : 1, g = goalOf(t.goal), a = t.from;
    st.x = mix(a.x, g.x, k); st.z = mix(a.z, g.z, k); st.across = Math.exp(mix(Math.log(a.across), Math.log(g.across), k)); st.yaw = mix(a.yaw, g.yaw, k);
    for (const q of ['cx', 'cy', 'short']) fr[q] = mix(t.f0[q], want[q], k);
    if (t.t >= t.dur) { tween = null; if (aim && !(aim.follow && !calm)) aim.done = true; }
  }
  const goalNow = () => tween ? { ...tween.goal } : view();
  function zoom(f) { if (auto) halt(); prior = null; const g = goalNow(); g.across = limitA(g.across * f); start(g); }
  function turn(n) { if (auto) halt(); prior = null; const g = goalNow(), s = v('turn_step') * RAD; g.yaw = Math.round(g.yaw / s) * s + n * s; start(g); }
  const near = (a, b) => b + Math.round((a - b) / (2 * Math.PI)) * 2 * Math.PI;
  const homeView = () => ({ x: v('cam_start_x'), z: v('cam_start_z'), across: v('cam_start'), yaw: near(st.yaw, STEP45) });
  function home(now) { prior = aim = saved = auto = held = drift = null; start(homeView(), now ? 0 : undefined); if (now) run(1); place(); }
  function atHome() { const h = homeView(), q = shown(); return !aim && Math.hypot(q.x - h.x, q.z - h.z) < 0.05 && Math.abs(q.across - h.across) < 0.05 && Math.abs(q.yaw - h.yaw) < 0.01; }
  /** Goes closer to pos (a live Vector3). Never zooms out. Remembers the view to return to. */
  function focus(pos, tiles, o = {}) {
    if (!saved) { const q = shown(); saved = prior || { x: q.x, z: q.z, across: q.across, yaw: q.yaw }; prior = null; } if (auto && !o.auto) auto = null;
    aim = { pos, h: o.h || 0, follow: !!o.follow }; const g = view(); g.across = o.out ? tiles : Math.min(saved.across, tiles); start(g);
  }
  function leave(now) { const s = saved; aim = saved = auto = null; if (s) { s.yaw = near(st.yaw, s.yaw); start(s, now ? 0 : undefined); if (now) run(1); } place(); }
  /** Goes to see something by itself, stays, and comes back. Any touch ends it where it is. */
  function glide(pos, tiles, stay, h) { auto = { left: stay + v('cam_glide') }; focus(pos, tiles, { follow: true, auto: true, h }); }
  function halt() { if (auto) { auto = null; prior = saved; aim = saved = null; tween = null; } vel = null; }
  /** Stays right here from now on: what a drag does to a view that was following somebody. */
  function let_go() { prior = aim = saved = auto = tween = null; }
  function hold(kind) { const was = held; held = kind; if (kind) { if (auto) halt(); prior = null; if (tween) { run(9); } vel = null; } else if (was === 'left' || was === 'right') settle(true); }
  function settle(any) { const s = STEP45, to = Math.round(st.yaw / s) * s; if (any || Math.abs(st.yaw - to) <= v('cam_settle') * RAD) { if (Math.abs(st.yaw - to) > 1e-4) { const g = goalNow(); g.yaw = to; start(g, v('cam_back')); } } }
  function slide(dx, dy) { if (auto) halt(); prior = null; const g = goalNow(), o = off(fr.cx, fr.cy, g.across, g.yaw), e = off(fr.cx + dx, fr.cy + dy, g.across, g.yaw), [lo, hi] = room(g.across); aim = saved = null; g.x = clamp(g.x + e.x - o.x, lo, hi); g.z = clamp(g.z + e.z - o.z, lo, hi); start(g, 0.15); }

  /** The part of the screen no control covers, css px in from each edge. */
  function clear(c, now) {
    const w = Math.max(80, W - c.left - c.right), h = Math.max(80, H - c.top - c.bottom); want.cx = c.left + w / 2; want.cy = c.top + h / 2; want.short = Math.min(w, h);
    if (now) { Object.assign(fr, want); place(); }
  }
  function size(w, h) { W = w; H = h; }

  function update(dt) {
    const x = st.x, z = st.z, a = st.across, y = st.yaw, c = fr.cy;
    if (drift !== null) { drift += dt; st.yaw = STEP45 + (calm ? 0 : Math.sin(drift / v('cam_drift_seconds') * 2 * Math.PI) * v('cam_drift') * RAD); }
    if (held) { const f = Math.pow(v('hold_zoom'), dt), r = v('hold_turn') * RAD * dt; if (held === 'in') st.across = limitA(st.across / f); else if (held === 'out') st.across = limitA(st.across * f); else st.yaw += held === 'left' ? -r : r; if (!aim) { const [lo, hi] = room(st.across); st.x = clamp(st.x, lo, hi); st.z = clamp(st.z, lo, hi); } }
    if (tween) run(dt);
    else if (aim && aim.follow && !calm || aim && held) { const g = goalOf(view()); st.x = g.x; st.z = g.z; }
    if (auto && !tween && (auto.left -= dt) <= 0) leave();
    else if (auto && tween) auto.left -= dt;
    if (!fingers.length && !tween) {
      if (vel) { const o = off(fr.cx, fr.cy, st.across, st.yaw), e = off(fr.cx + vel.x * dt, fr.cy + vel.y * dt, st.across, st.yaw); st.x += o.x - e.x; st.z += o.z - e.z; const k = Math.exp(-dt / v('fling_fade')); vel.x *= k; vel.y *= k; if (Math.hypot(vel.x, vel.y) < v('fling_stop')) vel = null; }
      const la = limitA(st.across), [lo, hi] = room(la), lx = clamp(st.x, lo, hi), lz = clamp(st.z, lo, hi);
      if (la !== st.across || lx !== st.x || lz !== st.z) { const q = shown(), k = calm ? 1 : 1 - Math.exp(-dt * 5 / v('cam_back')), to = (n, l) => Math.abs(l - n) < 0.002 ? l : mix(n, l, k); if (vel) { vel.x *= 0.7; vel.y *= 0.7; if (Math.hypot(st.x - lx, st.z - lz) > 1) vel = null; } if (!vel) { st.across = to(q.across, la); st.x = to(q.x, lx); st.z = to(q.z, lz); } }
    }
    const moved = x !== st.x || z !== st.z || a !== st.across || y !== st.yaw || c !== fr.cy; if (moved || dirty) { place(); dirty = false; } live = moved; return moved;
  }
  let live = false, dirty = true;
  const moving = () => live || fingers.length > 0 || !!vel || !!tween || !!held;

  // ---- Fingers
  const fingers = []; let G = null, two = null, crowd = 0, at = 0; const now = () => at, stamp = e => { at = (e.timeStamp || performance.now()) / 1000; }; // the time of the touch itself, so a slow picture never turns a tap into a long press
  function grab(f, first) { // from here the floor sticks to the finger; the first 10 points are made up over the next few
    const q = shown(); f.gx = first ? f.x0 : f.x; f.gy = first ? f.y0 : f.y; f.lx = first ? f.x0 - f.x : 0; f.ly = first ? f.y0 - f.y : 0; f.gone = 0; f.trail = [];
    st.x = q.x; st.z = q.z; const o = off(f.gx, f.gy, q.across, q.yaw); G = { x: st.x + o.x, z: st.z + o.z }; f.drag = true;
  }
  function pull(f) { const k = Math.max(0, 1 - f.gone / Math.max(1, v('drag_catch'))), q = shown(), o = off(f.x + f.lx * k, f.y + f.ly * k, q.across, q.yaw); st.x = G.x - o.x; st.z = G.z - o.z; dirty = true; }
  const pairOf = () => { const [a, b] = fingers, dx = b.x - a.x, dy = b.y - a.y; return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, gap: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) }; };
  function join() { const p = pairOf(), q = shown(), o = off(p.mx, p.my, q.across, q.yaw); st.x = q.x; st.z = q.z; st.across = q.across; G = { x: q.x + o.x, z: q.z + o.z }; two = { ...p, a0: st.across, g0: p.gap, y0: st.yaw, r0: p.ang, last: p.ang, sum: 0, pinch: false, turn: false, moved: false }; }
  function both() {
    const p = pairOf(), t = two; let d = p.ang - t.last; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; t.last = p.ang; if (p.gap >= v('turn_gap')) t.sum += d;
    if (!t.moved && (Math.hypot(p.mx - t.mx, p.my - t.my) > 3)) { t.moved = true; byHand(); }
    if (!t.pinch && Math.abs(p.gap - t.gap) >= Math.max(v('pinch_move'), t.gap * v('pinch_share'))) { t.pinch = true; t.g0 = p.gap; t.a0 = st.across; byHand('zoom'); }
    if (!t.turn && p.gap >= v('turn_gap') && Math.abs(t.sum) >= (t.pinch ? v('turn_start_pinch') : v('turn_start')) * RAD) { t.turn = true; t.r0 = t.sum; t.y0 = st.yaw; byHand('turn'); }
    if (t.pinch) st.across = t.a0 * t.g0 / Math.max(20, p.gap); if (t.turn) st.yaw = t.y0 + t.sum - t.r0;
    if (t.moved || t.pinch || t.turn) { const q = shown(), o = off(p.mx, p.my, q.across, q.yaw); st.x = G.x - o.x; st.z = G.z - o.z; dirty = true; }
  }
  /** The player has taken the camera: it stops following, and any card closes. */
  function byHand(how) { if (on.placing && on.placing()) { tween = null; if (saved) { aim = null; } } else let_go(); vel = null; if (on.moved) on.moved(how || 'move'); }
  function down(e) {
    stamp(e); crowd++; prior = null; const eaten = on.down ? on.down(e) : false; if (fingers.length >= 2 || crowd > fingers.length + 1) return; // a third finger waits until all have gone
    try { canvas.setPointerCapture(e.pointerId); } catch (q) { /* a scripted press */ }
    if (auto) halt(); vel = null; drift = null;
    const f = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: now(), eaten, drag: false, mouse: e.pointerType === 'mouse', turn: e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey), rest: 0, trail: [] };
    fingers.push(f); if (fingers.length === 2) { for (const q of fingers) { q.eaten = true; q.drag = false; } join(); }
  }
  function move(e) {
    stamp(e);     const f = fingers.find(q => q.id === e.pointerId); if (!f) return; const x = e.clientX, y = e.clientY; f.gone += Math.hypot(x - f.x, y - f.y); const px = f.x; f.x = x; f.y = y;
    if (fingers.length === 2) return both(); const far = Math.hypot(x - f.x0, y - f.y0) >= v(f.mouse ? 'tap_move_mouse' : 'tap_move');
    if (f.rest && now() < f.rest) { f.gx = x; f.gy = y; grab(f); return; }
    if (on.placing && on.placing()) { if (f.turn && far) st.yaw += (x - px) * v('mouse_turn') * RAD; else if (f.puts || far && !f.rest) { f.puts = true; on.put(x, y); } dirty = true; return; }
    if (f.turn) { if (far && !f.drag) { f.drag = true; byHand('turn'); } if (f.drag) st.yaw += (x - px) * v('mouse_turn') * RAD; dirty = true; return; }
    if (!f.drag) { if (!far) return; byHand('move'); grab(f, true); }
    f.trail.push([now(), x, y]); if (f.trail.length > 12) f.trail.shift(); pull(f);
  }
  function lift(e, cancelled) {
    stamp(e);     crowd = Math.max(0, crowd - 1); const i = fingers.findIndex(q => q.id === e.pointerId); if (i < 0) return; const f = fingers[i]; f.x = e.clientX || f.x; f.y = e.clientY || f.y; fingers.splice(i, 1);
    if (fingers.length === 1) { const g = fingers[0]; rest(); if (two && two.turn) settle(); two = null; g.eaten = true; g.puts = false; g.rest = now() + v('finger_rest'); if (!(on.placing && on.placing())) grab(g); return; }
    if (two) two = null; if (cancelled) return;
    if (f.turn && f.drag) return settle();
    if (f.drag) { const T = now(), tr = f.trail.filter(q => T - q[0] < 0.1); if (!calm && tr.length > 1) { const a = tr[0], b = tr[tr.length - 1], d = Math.max(0.008, b[0] - a[0]); let vx = (b[1] - a[1]) / d, vy = (b[2] - a[2]) / d; const s = Math.hypot(vx, vy); if (s > v('fling_from')) { const k = Math.min(1, v('fling_max') / s); vel = { x: vx * k, y: vy * k }; } } return; }
    if (!f.eaten && !f.turn && now() - f.t0 <= v('tap_long') && Math.hypot(f.x - f.x0, f.y - f.y0) < v(f.mouse ? 'tap_move_mouse' : 'tap_move')) on.tap(f.x, f.y);
  }
  function wheel(e) {
    e.preventDefault(); if (on.down && on.down(e)) return; const q = shown(), g = floor(e.clientX, e.clientY); byHand('zoom'); st.across = limitA(q.across * Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -200, 200) * v('wheel_rate') * (e.ctrlKey ? 5 : 1)));
    const o = off(e.clientX, e.clientY, st.across, st.yaw), [lo, hi] = room(st.across); st.x = clamp(g.x - o.x, lo, hi); st.z = clamp(g.z - o.z, lo, hi); dirty = true;
  }
  function drop() { fingers.length = 0; crowd = 0; two = null; vel = null; held = null; }

  /** handlers: down(e) true when the touch must not also tap, tap(x, y), moved('move'|'zoom'|'turn'), placing() -> bool, put(x, y). */
  function init(c, handlers) {
    canvas = c; on = handlers; canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', e => lift(e)); canvas.addEventListener('pointercancel', e => lift(e, true));
    canvas.addEventListener('wheel', wheel, { passive: false }); for (const t of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'gesturechange', 'dblclick']) canvas.addEventListener(t, e => e.preventDefault(), { passive: false });
    home(true);
  }
  /** The office has n tiles a side now. True when that is new: every limit and the start view move out with it. */
  function grow(n) { if (n === FLOOR) return false; FLOOR = n; dirty = true; return true; }
  return { init, grow, camera: cam, size, clear, update, moving, home, atHome, zoom, turn, focus, leave, glide, halt, hold, slide, drop, floor, place,
    drifting(yes) { drift = yes ? 0 : null; }, get auto() { return !!auto; }, get touching() { return fingers.length > 0; }, get focused() { return aim; }, get frame() { return { ...fr }; },
    get state() { const q = shown(); return { x: q.x, z: q.z, across: q.across, yaw: q.yaw }; }, get speed() { return vel ? Math.hypot(vel.x, vel.y) : 0; },
    project(p) { v3.copy(p).applyMatrix4(cam.matrixWorldInverse); const behind = v3.z > -cam.near; v3.applyMatrix4(cam.projectionMatrix); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, behind }; },
    ray(x, y) { rc.setFromCamera(v2.set(x / W * 2 - 1, 1 - y / H * 2), cam); return rc; } };
})();
