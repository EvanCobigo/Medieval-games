// PROTOTYPE - NOT FOR PRODUCTION
// The page's own code: building the world, the frame loop, scenes, keys, and the writing on the screen.
// The fight runs in fixed steps of 1/120 s of fight time. Every drawn frame blends the last two steps,
// so movement is even at any refresh rate and at any speed, slow motion included.
'use strict';
(() => {
  const $ = id => document.getElementById(id), clamp = THREE.MathUtils.clamp;
  const STEP = 1 / 120, TICK = 1 / 60;
  const canvas = $('game'), log = [];
  const CHEAP = params.get('render') === 'cheap', MANUAL = params.get('manual') === '1';
  const clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };

  // ---- The world ------------------------------------------------------------------------------
  const LEVELS = ['high', 'medium', 'low'];
  const small = Math.min(screen.width, screen.height) < 540;
  let auto = !LEVELS.includes(params.get('quality')) && !CHEAP;
  let level = CHEAP ? 'low' : auto ? (small ? 'low' : 'high') : params.get('quality');
  if (level === 'low') SB.assets.maxSize = 1024;
  let R, cam, camera, hall, fx, duel, run = 0, acc = 0, rate = 1, slow = 0, cut = true, ready = false, side0 = 0;
  const views = {}, cloths = [], focus = new THREE.Vector3(0, 1.2, 0), aim = new THREE.Vector3(), tmp = new THREE.Vector3();
  const input = { dx: 0, dy: 0, wheel: 0 };

  const BUILD = [
    () => { R = SB.Render.create(canvas, { quality: level, cheap: CHEAP }); R.resize(innerWidth, innerHeight); cam = R.camera; },
    () => { hall = SB.Hall.build(R.scene, { quality: level }); if (hall.group && !hall.group.parent) R.scene.add(hall.group); },
    ...['bone', 'ink'].map(n => () => {
      const v = views[n] = SB.Fighters.create(n, { quality: level }); R.scene.add(v.group);
      const c = SB.Cloth.create(n, v, { quality: level }); if (c) cloths.push({ n, c });
    }),
    () => { fx = SB.Fx.create(R.scene, { quality: level }); camera = SB.Camera.create(cam); },
  ];
  // Everything that can appear is drawn once behind the veil, so nothing has to be prepared mid-fight.
  const WARM = [
    () => { if (hall.envMap && R.setEnvironment) R.setEnvironment(hall.envMap); deal(); },
    () => { for (let i = 0; i < 60; i++) stepFight(); draw(TICK); },
    () => {
      const p = new THREE.Vector3(0, 1.3, 0), dir = new THREE.Vector3(1, 0, 0);
      for (const type of ['whoosh', 'clash', 'bounce', 'slap', 'grind', 'step', 'stagger', 'slow', 'slowEnd', 'fall']) fx.event({ type, p, dir, v: 1, who: 'ink', dur: 0.2, speed: 9, foot: 'R' });
      const e = { type: 'break', p, dir, who: 'ink', piece: 1, last: false }; fx.event(e); if (fx.debris) fx.debris(views.ink.breakPiece(1), e);
      for (let i = 0; i < 6; i++) fx.step(STEP);
      drawWith({ amber: 0, slow: 1 });
    },
    () => drawWith({ amber: 1, slow: 0 }),
    () => { deal(); for (let i = 0; i < 30; i++) stepFight(); draw(TICK); },
  ];

  function deal() { // a new match
    seed = ((Number(params.get('seed')) || CONFIG.seed) + run * 7919) | 0;
    if (duel) SB.Duel.restart(duel, seed); else duel = SB.Duel.create({ seed });
    acc = 0; settle(); fx.reset(true); if (camera.reset) camera.reset();
    state = { t: 0, score: '0-0', round: 1, phase: duel.phase, view: camera.name, speed, hits: '0-0', gained: '' };
  }
  function settle() { // the fighters were put somewhere new: nothing may trail or blur across the jump
    for (const F of duel.F) { F.prev.copy(F.pose); F.vp.copy(F.pose); views[F.id].restore(); }
    for (const { n, c } of cloths) c.reset(duel.F[n === 'bone' ? 0 : 1].pose);
    fx.reset(); cut = true;
  }
  function stepFight() {
    SB.Duel.step(duel, STEP);
    for (const e of duel.events) {
      if (e.type === 'reset') settle(); else fx.event(e);
      if (e.type === 'break') { const parts = views[e.who].breakPiece(e.piece); if (fx.debris) fx.debris(parts, e); }
      if (ready && scene !== 'title') SB.Sound.play(e, rate * duel.timeScale);
      if (log.length < 400) log.push({ type: e.type });
    }
    duel.events.length = 0;
    for (const { n, c } of cloths) c.step(duel.F[n === 'bone' ? 0 : 1].pose, STEP);
    fx.step(STEP);
  }

  // ---- Drawing --------------------------------------------------------------------------------
  const ease = (from, to, dt, tau) => to + (from - to) * Math.exp(-dt / tau);
  function draw(real, still = 0) {
    const a = clamp(acc / STEP, 0, 1), dt = real * rate * duel.timeScale;
    for (const F of duel.F) { F.vp.lerp(F.prev, F.pose, a); views[F.id].update(F.vp, F.s, dt); }
    for (const { c } of cloths) c.write(a);
    if (camera.update(duel, still || real, input) === true) cut = true;
    // The title stands on the left, so the lens is shifted and the fight plays on the right.
    const w = innerWidth, h = innerHeight, want = scene === 'title' && w > 860 && w > h ? 0.2 : 0; if (cut && want) side0 = want; side0 = Math.abs(side0 - want) < 0.0005 ? want : ease(side0, want, still || real, 0.4);
    if (side0) cam.setViewOffset(w, h, -w * side0, 0, w, h); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    input.dx = input.dy = input.wheel = 0; cam.updateMatrixWorld();
    if (hall.update) hall.update(duel.time, dt, cam);
    fx.draw(a, cam, views, duel);
    // Focus rests between the two chests and is drawn to the point of a slow blade.
    duel.F[0].vp.getP('spine3', aim).add(duel.F[1].vp.getP('spine3', tmp)).multiplyScalar(0.5);
    slow = ease(slow, duel.slow ? 1 : 0, real, 0.16); if (duel.slow) aim.lerp(duel.slow.p, 0.75);
    if (cut) focus.copy(aim); else focus.lerp(aim, 1 - Math.exp(-real / 0.14));
    drawWith({ dt: still || real, amber: duel.finish, slow });
    cut = false;
  }
  const shot = { dt: TICK, focus, amber: 0, slow: 0, fighters: null, cloth: null, cut: false };
  function drawWith(o) {
    shot.fighters = shot.fighters || [views.bone, views.ink]; shot.cloth = shot.cloth || cloths.map(c => c.c); shot.cut = cut;
    Object.assign(shot, o); R.draw(shot);
  }

  // ---- The writing on the screen ----------------------------------------------------------------
  const NAMES = { bone: 'Bone', ink: 'Ink' }, side = {};
  const gx = v => clamp(Math.log(1 + v) / Math.log(25), 0, 1);
  for (const id of ['bone', 'ink']) {
    const el = $(id); el.innerHTML = `<div class="name">${NAMES[id]}</div><div class="marks">${'<div class="plate"></div>'.repeat(tune.hitsToWin)}<div class="wins">${'<div class="win"></div>'.repeat(tune.roundsToWin)}</div></div><div class="gauge"><i></i><b></b></div><div class="gl">Blade speed. Red mark: shield limit</div><div class="tg"></div>`;
    side[id] = { plates: [...el.querySelectorAll('.plate')], wins: [...el.querySelectorAll('.win')], bar: el.querySelector('i'), mark: el.querySelector('b'), tag: el.querySelector('.tg'), v: 0, hits: -1, won: -1, x: -1 };
  }
  const SPEEDS = [1, 0.5, 0.2]; let speed = 1, hidden = false, touched = 0;
  const BTN = [
    ['Space', () => scene === 'pause' ? 'Resume' : 'Pause', 'Space'],
    ['KeyS', () => 'Speed ' + (speed === 1 ? 'full' : speed === 0.5 ? 'half' : 'slow'), 'S'],
    ['KeyC', () => 'View ' + String(camera ? camera.name : '').toLowerCase(), 'C'],
    ['KeyR', () => 'New duel', 'R'],
    ['KeyQ', () => 'Picture ' + (auto ? 'auto' : level), 'Q'],
    ['KeyM', () => SB.Sound.muted ? 'Sound off' : 'Sound on', 'M'],
  ];
  const btns = BTN.map(([code, , k]) => { const b = document.createElement('button'); b.innerHTML = `<em style="font-style:normal"></em><span>${k}</span>`; b.onclick = () => { hit.add(code); b.blur(); }; $('bar').append(b); return b; });
  const put = (el, v) => { if (el.__t !== v) { el.__t = v; el.textContent = v; } };
  const flag = (el, name, on) => { const k = '__' + name; if (el[k] !== on) { el[k] = on; el.classList.toggle(name, on); } };
  let faded = -1;
  function hud(real) {
    const live = scene === 'play' || scene === 'pause';
    flag($('hud'), 'on', live && !hidden); flag($('bar'), 'on', scene === 'pause' || live && (MANUAL || clock.now() - touched < 3.5));
    $('labels').style.display = scene === 'figures' ? 'flex' : 'none';
    const f = scene === 'figures' ? 0 : duel.fade || 0; if (Math.abs(f - faded) > 0.004) { faded = f; $('fade').style.opacity = f.toFixed(3); }
    flag(document.body, 'amber', live && duel.finish > 0.5);
    for (const F of duel.F) {
      const S = side[F.id];
      if (S.hits !== F.hits) { S.hits = F.hits; S.plates.forEach((p, i) => p.classList.toggle('gone', i >= S.plates.length - F.hits)); }
      if (S.won !== F.wins) { S.won = F.wins; S.wins.forEach((p, i) => p.classList.toggle('on', i < F.wins)); }
      const v = scene === 'pause' ? S.v : F.tipV; S.v = v > S.v ? ease(S.v, v, real, 0.012) : ease(S.v, v, real, 0.09);
      S.bar.style.transform = `scaleX(${gx(S.v).toFixed(4)})`; flag(S.bar, 'slow', !!duel.slow && duel.slow.who === F.id);
      const x = (gx(tune.shieldSpeed) * 100).toFixed(1); if (S.x !== x) { S.x = x; S.mark.style[F.id === 'bone' ? 'left' : 'right'] = x + '%'; }
      const t = duel.tag && duel.tag.who === F.id ? duel.tag : null; if (t) put(S.tag, t.s); flag(S.tag, 'on', !!t);
    }
    const s = duel.say, on = !!s && s.t < (s.last ? 3.3 : 2.6); if (s) put($('say'), s.s); $('say').style.opacity = on ? 1 : 0;
    btns.forEach((b, i) => put(b.firstChild, BTN[i][1]()));
  }
  function card(html) { const c = $('card'); if (html && c.__h !== html) { c.__h = html; c.innerHTML = html; } if (html) { const b = c.querySelector('button'); if (b) b.onclick = () => hit.add('Enter'); } flag(c, 'on', !!html); }

  // ---- Keys and pointer --------------------------------------------------------------------------
  const down = new Set(), hit = new Set(), pressed = (...k) => k.some(c => hit.has(c));
  const awake = () => { touched = clock.now(); };
  addEventListener('keydown', e => {
    SB.Sound.start(); awake(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.repeat) { down.add(e.code); hit.add(e.code); }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => down.clear());
  addEventListener('pointerdown', () => { SB.Sound.start(); awake(); }); addEventListener('pointermove', awake);
  let grab = null;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); grab = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointermove', e => { if (!grab || !e.buttons) return; input.dx += e.clientX - grab[0]; input.dy += e.clientY - grab[1]; grab = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', () => { grab = null; }); canvas.addEventListener('pointercancel', () => { grab = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); input.wheel += e.deltaY; }, { passive: false });
  addEventListener('resize', () => { if (R) { R.resize(innerWidth, innerHeight); cut = true; } });

  function quality(to) {
    level = to; for (const o of [R, hall, views.bone, views.ink, fx, ...cloths.map(c => c.c)]) if (o && o.setQuality) o.setQuality(to);
    R.resize(innerWidth, innerHeight); cut = true; meter.n = 0; meter.sum = 0;
  }
  // On automatic, the title's live fight is the test: if this machine cannot keep up, step down one level.
  const meter = { n: 0, sum: 0 };
  function measure(raw) {
    if (!auto || MANUAL || raw > 0.2) return;
    if (++meter.n <= 30) return; meter.sum += raw; // the first half second after a change does not count
    if (meter.n < 100) return;
    const ms = meter.sum / (meter.n - 30) * 1000, i = LEVELS.indexOf(level); meter.n = 0; meter.sum = 0;
    if (ms > 21 && i < 2 && (scene === 'title' || ms > 34)) quality(LEVELS[i + 1]);
  }

  // ---- Scenes ------------------------------------------------------------------------------------
  let scene = 'loading', state = { t: 0 }, over = 0;
  function advance(real) {
    rate = scene === 'pause' ? 0 : Math.abs(rate - speed) < 0.004 ? speed : ease(rate, speed, real, 0.07);
    acc += real * rate * duel.timeScale;
    while (acc >= STEP) { stepFight(); acc -= STEP; }
    state.t += real; state.score = duel.F.map(f => f.wins).join('-'); state.hits = duel.F.map(f => f.hits).join('-'); state.round = duel.round; state.phase = duel.phase; state.gained = duel.lastWhy || '';
  }
  function common() {
    if (pressed('KeyC')) { camera.next(); state.view = camera.name; }
    if (pressed('KeyS')) { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; state.speed = speed; }
    if (pressed('KeyH')) hidden = !hidden;
    if (pressed('KeyQ')) { if (auto) { auto = false; quality('high'); } else if (level === 'low') { auto = true; quality(small ? 'low' : 'high'); } else quality(LEVELS[LEVELS.indexOf(level) + 1]); }
    if (pressed('KeyR')) { run++; SB.Sound.stop(); deal(); scene = 'play'; card(); return true; }
    return false;
  }
  const go = () => pressed('Enter', 'Space');
  const scenes = {
    loading: () => {},
    figures: () => {},
    title: dt => { advance(dt); if (duel.over) deal(); if (go()) { card(); deal(); scene = 'play'; awake(); } else if (pressed('KeyQ')) common(); },
    play: dt => {
      if (pressed('Space', 'KeyP', 'Escape')) { scene = 'pause'; SB.Sound.stop(); return; }
      if (common()) return;
      advance(dt); if (duel.over) { scene = 'results'; over = 0; }
    },
    pause: () => { if (pressed('Space', 'KeyP', 'Escape')) scene = 'play'; else common(); },
    results: dt => {
      over += dt; const [A, B] = duel.F, r = (n, k) => `<tr><td>${A.stat[k]}</td><td>${n}</td><td>${B.stat[k]}</td></tr>`;
      card(`<h1>${NAMES[(duel.winner || A).id]} wins</h1><p>${duel.lastWhy}</p><table class="sum"><tr><td>Bone</td><td></td><td>Ink</td></tr>${r('strikes thrown', 'thrown')}${r('bounced off the shield', 'bounced')}${r('parries and hand checks', 'parried')}${r('dodges', 'dodged')}${r('slow blades tried', 'slow')}${r('clean hits', 'clean')}</table><p>Fastest flurry: ${duel.peak} strikes in one second.</p><button>Next duel (Enter)</button>`);
      if (go() || pressed('KeyR') || over > tune.autoNext) { run++; deal(); card(); scene = 'play'; }
    },
  };
  function tick(real) { // one slice of real time
    if (pressed('KeyM')) { SB.Sound.mute(!SB.Sound.muted); hit.delete('KeyM'); }
    scenes[scene](real); hit.clear();
  }

  // ---- The frame loop ------------------------------------------------------------------------------
  // Browsers report frame times with jitter of a millisecond or two, which shows as a faint stutter.
  // Frames really come at whole multiples of the screen's refresh, so each one is rounded to that and
  // the small error is paid back a little at a time.
  const gaps = new Float64Array(41), sorted = new Float64Array(41); let gi = 0, gn = 0, debt = 0, last = 0;
  function even(raw) {
    gaps[gi++ % 41] = raw; gn = Math.min(gn + 1, 41); if (gn < 12) return raw;
    sorted.set(gaps); const period = sorted.subarray(0, gn).sort()[gn >> 1], whole = Math.max(1, Math.round(raw / period)) * period;
    if (Math.abs(raw - whole) > 0.25 * period) return raw; // an odd frame: believe the clock
    debt += raw - whole; const pay = clamp(debt, -0.0003, 0.0003); debt -= pay; return whole + pay;
  }
  let drawnAt = 0;
  function frame(ts) {
    requestAnimationFrame(frame); beat(ts / 1000);
  }
  function beat(now) {
    const raw = clamp(now - last, 0, 0.25); last = now; drawnAt = clock.now(); if (!raw) return;
    const real = Math.min(even(raw), 0.1); tick(real); draw(real); hud(real); measure(raw);
  }

  window.game = {
    get scene() { return scene; }, get state() { return state; }, get events() { return log; },
    press(code) { hit.add(code); }, hold(code, on) { on ? down.add(code) : down.delete(code); },
    step(n = 1, show = true) { for (let i = 0; i < n; i++) tick(TICK); if (show && scene !== 'loading') { draw(n ? n * TICK : 0, TICK); hud(TICK); } },
    get duel() { return duel; }, get render() { return R; }, get level() { return level; },
  };

  // ---- Start -----------------------------------------------------------------------------------------
  const line = document.querySelector('#load i'), shown = k => { line.style.transform = `scaleX(${k.toFixed(3)})`; };
  function begin() {
    ready = true; SB.assets.drop(); scene = params.get('scene') === 'figures' ? 'figures' : 'title';
    if (scene === 'figures') { hall.group.visible = false; R.scene.background = new THREE.Color(0xcfcdc8); card(); draw(TICK, TICK); }
    else { const b = $('go'); b.disabled = false; b.textContent = 'Watch the duel (Enter)'; $('load').classList.add('done'); card($('card').innerHTML); }
    $('veil').classList.add('off'); draw(TICK, TICK); hud(TICK);
  }
  if (SB.assets.eager) SB.assets.whenLoaded(() => { [...BUILD, ...WARM.slice(0, 1), WARM[4]].forEach(f => f()); begin(); });
  else (async () => {
    const breath = () => new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
    const all = BUILD.length + WARM.length + 2; let k = 0; const did = async () => { shown(0.8 + 0.2 * ++k / all); await breath(); };
    for (const f of BUILD) { f(); await did(); }
    await SB.assets.ready(); await did();
    if (R.warm) await R.warm(); await did();
    for (const f of WARM) { f(); await did(); }
    begin(); last = performance.now() / 1000; requestAnimationFrame(ts => { last = ts / 1000; requestAnimationFrame(frame); });
    setInterval(() => { if (document.visibilityState === 'visible' && clock.now() - drawnAt > 0.25) beat(performance.now() / 1000); }, 100); // hosts that hold back animation frames
  })().catch(e => { console.error(e); const b = $('go'); if (b) b.textContent = 'This browser could not draw the hall'; });
})();
