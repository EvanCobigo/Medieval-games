// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 09 app: loading, dressing the knights, the loop
// ============================================================================
function chargeShape(kind, r) {
  const s = new T.Shape();
  const n = kind === 'sun' ? 12 : 4, r1 = kind === 'sun' ? 0.55 : 0.28, off = kind === 'sun' ? 0 : Math.PI / 2;
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + off, rr = i % 2 ? r * r1 : r; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  return s;
}

function dressKnight(scene3d, house) {
  const M = houseMaterials(house);
  const pieces = {};
  const under = [], swordMeshes = [], reveal = {};
  scene3d.traverse((o) => {
    const ex = o.userData || {};
    if (ex.collider) { o.visible = false; return; }
    if (ex.armor_part && !o.isBone) {
      const glaze = M.glaze(), trim = M.trimFor();
      const p = pieces[ex.armor_part] = { name: ex.armor_part, ex, node: o, meshes: [], glaze, trim, charges: [], bone: ex.armor_bone };
      o.traverse((m) => {
        if (!m.isMesh || (m.userData && m.userData.collider)) return;
        const n = m.material.name;
        m.material = n === 'glaze' ? glaze : n === 'trim' ? trim : (M[n] && M[n].isMaterial ? M[n] : glaze);
        m.castShadow = m.receiveShadow = true; m.frustumCulled = false; p.meshes.push(m);
      });
    }
    if (ex.underlayer) o.traverse((m) => { if (m.isMesh) { m.material = m.material.name === 'leather' ? M.leather : m.material.name === 'bisque' ? M.bisque : M.gambeson; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; under.push(m); if (ex.shown_without) { m.visible = false; (reveal[ex.shown_without] = reveal[ex.shown_without] || []).push(m); } } });
    if (ex.prop === 'sword') o.traverse((m) => { if (m.isMesh) { const n = m.material.name; m.material = M[n] && M[n].isMaterial ? M[n] : M.trim; m.castShadow = true; m.frustumCulled = false; swordMeshes.push(m); } });
  });
  // body parts that show once a piece is gone (the arm under a pauldron)
  for (const k in reveal) if (pieces[k]) pieces[k].reveal = reveal[k];
  // charges on the sockets
  const H = HOUSES[house];
  scene3d.traverse((o) => {
    const ex = o.userData || {};
    if (!ex.socket || !pieces[ex.part]) return;
    const p = pieces[ex.part];
    const roundel = (r) => {
      const g = new T.Group();
      // small charges cast no shadow: their shadow is not seen, and each would be one more draw call
      const disc = new T.Mesh(new T.CylinderGeometry(r, r, 0.006, 24), M.cloth); disc.position.y = 0.002; g.add(disc);
      const em = new T.Mesh(new T.ExtrudeGeometry(chargeShape(H.charge, r * 0.8), { depth: 0.003, bevelEnabled: false }), p.trim);
      em.rotation.x = -Math.PI / 2; em.position.y = 0.005; g.add(em);
      o.add(g); p.charges.push(g); (p.emblems = p.emblems || []).push([em, r]);
    };
    if (ex.socket === 'roundel') roundel(0.03);
    if (ex.socket === 'emblem') roundel(0.04);
  });
  return { M, pieces, under, swordMeshes };
}

// The App owns the renderer, the field and the camera, and a list of Pairs laid
// out as tiles. Only the focused pair feeds the cards, log, orders, sound and
// the following cameras; every visible pair runs the full live sim.
const PAIR_COUNTS = [1, 4];
class App {
  constructor() {
    this.S = { mode: 'duel', format: 'tourney', cam: 'director', pace: 'brisk', paused: false, slow: false, sound: false, music: true, cinema: !still, replays: true, quality: 'auto', runeA: 'own', runeB: 'own', house: 'aurel', pairs: '1', seen: false };
    this.timeScale = 1;
    this.pairs = []; this.grid = 1; this.focus = null;
    this.perf = { simMs: 0, perPairMs: 0, calls: 0, tris: 0, frames: 0, pairs: 1 }; this._pf = { sim: 0, n: 0, calls: 0, tris: 0, t0: 0 };
  }
  init(gltf) {
    this.R = makeRenderer($('#cv'));
    const W = buildWorld(this.R);
    this.scene = W.scene; this.world = W; this.post = new Post(this.R); this.setQuality(this.S.quality); this.show = new Show(this);
    this.cam = new T.PerspectiveCamera(34, 1, 0.12, 220);
    this.cam.position.set(4.2, 1.7, 0.6);
    this.ctl = new T.OrbitControls(this.cam, this.R.domElement);
    this.ctl.enableDamping = true; this.ctl.enablePan = false; this.ctl.minDistance = 1.2; this.ctl.maxDistance = 40; this.ctl.maxPolarAngle = 1.5;
    this.ctl.target.set(0, 0.9, 0); this.ctl.enabled = false;
    this.gltf = gltf;
    this.resize();
    new ResizeObserver(() => this.resize()).observe($('#stage'));
    this.last = performance.now();
    this.sound = new Sound(this);
    this.pairs.push(new Pair(this, 0));
    this.focus = this.pairs[0];
    this.director = new Director(this);
    this.hud = new Hud(this);
    if (this.S.sound) this.sound.enable(true);
    if (typeof ArmorView !== 'undefined') this.armor = new ArmorView(this);
    if (typeof Battle !== 'undefined') this.battle = new Battle(this);
    this.setPairs(+this.S.pairs || 1);
    this.director.newPair();
    this.pickFocus();
    this.setMode(this.S.mode);
    if (this.S.seen) this.hud.enter(false);
    requestAnimationFrame((t) => this.frame(t));
  }
  resize() {
    const r = $('#stage').getBoundingClientRect();
    this.post.size(Math.max(2, r.width), Math.max(2, r.height)); this.cam.aspect = r.width / Math.max(1, r.height); this.cam.updateProjectionMatrix();
    if (this.framed) this.post.render(this.scene, this.cam);   // a new size clears the canvas: fill it before the browser paints
  }
  setQuality(q) { const P = this.post; P.level = q === 'low' ? 2 : 0; P.slowT = 0; P.on = q !== 'low' && !!this.R.capabilities.isWebGL2; if (P.w) P.size(P.w, P.h); }
  get paceDamage() { return this.S.pace === 'brisk' ? 1.25 : 0.65; }
  get paceTempo() { return 1; }
  // the pairs on the field now
  get active() { return this.pairs.slice(0, this.grid * this.grid); }
  // --- the focused pair, for the HUD, the cameras and tests ---------------------------------------
  get fighters() { return this.focus ? this.focus.fighters : []; }
  get combat() { return this.focus && this.focus.combat; }
  get fx() { return this.focus && this.focus.fx; }
  get bout() { return this.focus; }
  get simT() { return this.focus ? this.focus.simT : 0; }
  get events() { return this.focus ? this.focus.events : []; }
  get stats() { return this.focus ? this.focus.stats : {}; }
  say(text, kind = 'info', f = null) { this.focus && this.focus.say(text, kind, f); }
  // --- the tiles ------------------------------------------------------------------------------------
  // tile centres for an n x n grid, the middle first, so pair 1 sits nearest the centre
  slots(g) {
    const out = [];
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) out.push([(i - (g - 1) / 2) * TILE, (j - (g - 1) / 2) * TILE]);
    return out.sort((a, b) => (Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])) || (a[1] - b[1]) || (a[0] - b[0]));
  }
  setPairs(n) {
    // 1 or 4 pairs; a stale larger count (old saved settings, URL) falls back to 4
    n = PAIR_COUNTS.includes(n) ? n : (n > 4 ? 4 : 1);
    this.S.pairs = String(n);
    const g = Math.round(Math.sqrt(n));
    while (this.pairs.length < n) this.pairs.push(new Pair(this, this.pairs.length));
    this.grid = g;
    const sl = this.slots(g);
    this.pairs.forEach((P, i) => { if (i < n) P.setOrigin(sl[i][0], sl[i][1]); P.setVisible(i < n && this.S.mode !== 'battle'); });
    this.world.setField(g);
    if (this.pairs.indexOf(this.focus) >= n) this.setFocus(this.pairs[0]);
    if (this.show && this.hud) { this.show.leave(); if (n > 1) this.show.phase = 'idle'; }
    if (this.show && !this.show.on) this.show.freeCast(!!this.hud);
    this.setMode(this.S.mode);
    if (this.director) { this.director.ovDir = null; this.director.snap = true; if (this.director.shot && this.director.shot.kind === 'overhead') this.director.setShot('overhead', 1e9); }
    this.hud && this.hud.syncButtons();
  }
  setFocus(P) {
    if (!P || P === this.focus) return;
    const old = this.focus;
    if (old && old.fighters[0].brain) old.fighters[0].brain.order = null;
    this.focus = P;
    this.hud && this.hud.newPair(P);
    if (this.director && this.S.cam !== 'overhead') this.director.newPair();
  }
  restart() { if (this.show && this.show.on && !this.S.paused) { this.show.endReplay(); this.hud.result(null); this.show.newTournament(); return; } for (const P of this.active) P.start(); this.director && this.director.newPair(); }
  // tap or click a pair on the field to follow it
  pickFocus() {
    const el = this.R.domElement; let down = null;
    el.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    el.addEventListener('pointerup', (e) => {
      if (this.S.mode !== 'duel' || this.grid < 2 || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const r = el.getBoundingClientRect(), ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), this.cam);
      const hit = ray.ray.intersectPlane(new T.Plane(v3(0, 1, 0), 0), v3()); if (!hit) return;
      const P = this.active.find((p) => Math.abs(hit.x - p.origin.x) <= TILE / 2 && Math.abs(hit.z - p.origin.z) <= TILE / 2);
      if (P) this.setFocus(P);
    });
  }
  // one sim step of every pair on the field (tests and baking step by hand)
  step(dt) { for (const P of this.active) P.step(dt); }
  setMode(m) {
    this.S.mode = m;
    if (this.show && m !== 'duel') { this.show.leave(); if (this.hud) this.hud.toggleBracket(false); }
    if (this.show && this.hud && m === 'duel') this.show.rejoin();
    if (this.hud && m === 'armor') this.hud.drawer(true);
    document.body.dataset.mode = m;
    $('#duelPanel').hidden = m !== 'duel'; $('#armorPanel').hidden = m !== 'armor';
    $('#hud').hidden = m !== 'duel'; $('#ticker').hidden = m !== 'duel';
    const n = this.grid * this.grid;
    // the armour viewer stands on the field with the knights put away; the battle has its own ground
    this.pairs.forEach((P, i) => {
      P.setVisible(i < n && m !== 'battle');
      P.fighters.forEach((f) => (f.group.visible = m === 'duel'));
      if (P.fx) for (const s of P.fx.shards) s.obj.visible = m === 'duel' && !s.hidden;
    });
    this.world.field.visible = m !== 'battle'; for (const P of this.pairs) for (const c of P.capes) c.mesh.visible = m === 'duel';
    if (this.director && m !== 'duel') this.director.mark.visible = false;
    // leave the old view before entering the new: each restores the camera it found
    if (this.battle && m !== 'battle') this.battle.show(false);
    if (this.armor) this.armor.show(m === 'armor');
    if (this.battle && m === 'battle') this.battle.show(true);
    if (this.hud && this.hud.syncButtons) this.hud.syncButtons();
  }
  frame(now) {
    const rdt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    const live = this.S.mode === 'duel', show = this.show;
    if (!this.S.paused) this.timeScale = show.update(rdt);
    if (this.sound) this.sound.setHeat(show.shown || 0.1, live && show.phase === 'fight' || this.S.mode === 'battle');
    if (!this.S.paused && live) {
      const dt = rdt * this.timeScale * (this.S.slow ? 0.35 : 1);
      const t0 = performance.now();
      if (dt > 0) for (const P of this.active) P.advance(dt);
      if (dt > 0) { for (const P of this.active) P.drape(dt); show.record(); }
      this._pf.sim += performance.now() - t0;
    }
    this.world.wave(now / 1000, this.cam, this.R);
    if (live) {
      if (this.director) this.director.update(rdt);
      if (this.hud) this.hud.update(rdt);
      for (const P of this.active) P.fxFrame();
      if (this.S.cam === 'free' || (this.director && this.director.hold)) this.ctl.update();
    } else if (this.S.mode === 'battle') { if (this.battle) this.battle.frame(rdt); }
    else if (this.armor) this.armor.frame(rdt);
    this.post.adapt(rdt, this.S.quality === 'auto' && !document.hidden); this.post.render(this.scene, this.cam); this.framed = true;
    // cost of the duel view, averaged over about a second
    if (live) {
      const pf = this._pf; pf.n++; pf.calls += this.post.info.calls; pf.tris += this.post.info.triangles;
      if (now - pf.t0 > 1000 && pf.n) {
        const k = this.active.length;
        Object.assign(this.perf, { simMs: pf.sim / pf.n, perPairMs: pf.sim / pf.n / k, calls: Math.round(pf.calls / pf.n), tris: Math.round(pf.tris / pf.n), frames: pf.n, pairs: k, fps: pf.n * 1000 / (now - pf.t0) });
        pf.sim = pf.calls = pf.tris = pf.n = 0; pf.t0 = now;
      }
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}

// The model ships as a glTF JSON document with its buffer embedded (knight.json). Fetch it with
// progress, then repack it into a GLB in memory so nothing is fetched from a data: URL.
async function loadKnight(ok, fail) {
  try {
    const r = await fetch('knight.json'); if (!r.ok) throw new Error('HTTP ' + r.status);
    const size = +r.headers.get('content-length') || 0, rd = r.body && r.body.getReader();
    let text;
    if (rd) {
      const parts = []; let got = 0;
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        parts.push(value); got += value.length;
        $('#load').textContent = `Loading the knights… ${(got / 1048576).toFixed(1)}${size ? ' of ' + (size / 1048576).toFixed(1) : ''} MB`;
      }
      const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
      text = new TextDecoder().decode(all);
    } else text = await r.text();
    const doc = JSON.parse(text), uri = doc.buffers[0].uri; delete doc.buffers[0].uri;
    const b64 = atob(uri.slice(uri.indexOf(',') + 1)), bin = new Uint8Array(b64.length);
    for (let i = 0; i < b64.length; i++) bin[i] = b64.charCodeAt(i);
    const js = new TextEncoder().encode(JSON.stringify(doc)), jl = (js.length + 3) & ~3, bl = (bin.length + 3) & ~3;
    const glb = new Uint8Array(12 + 8 + jl + 8 + bl), dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); glb.fill(0x20, 20, 20 + jl); glb.set(js, 20);
    dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); glb.set(bin, 28 + jl);
    new T.GLTFLoader().parse(glb.buffer, '', ok, fail);
  } catch (e) { fail(e); }
}
function start(saved) {
  if (!window.THREE || !THREE.GLTFLoader || !THREE.SkeletonUtils) { $('#load').textContent = 'The 3D library did not load. Check the connection and reload.'; return; }
  SEED = (Date.now() % 2147483000) + 1;
  const app = new App();
  if (saved && typeof saved === 'object') for (const k in app.S) if (k in saved) app.S[k] = saved[k];
  // the harnesses serve the page from site.local and measure the plain fight, Aurel against Vesper; ?show=1 gives them the tournament
  if (location.hostname === 'site.local' && !/[?&]show=1/.test(location.search)) { app.S.format = 'endless'; app.S.seen = true; app.S.replays = app.S.cinema = false; }
  window.claude?.hot?.snapshot?.(() => app.S);
  window.__duel = app;
  loadKnight((g) => { $('#load').hidden = true; app.init(g); }, () => { $('#load').textContent = 'The knight model did not load. Reload the page to try again.'; });
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
// debug handles for automated tests
window.__seed = (n) => { SEED = n >>> 0 || 1; };
// a side view square to the line between the knights
window.__sideCam = (dist = 3.4, h = 1.25, side = 1, fov = 30) => {
  const a = window.__duel, [A, B] = a.fighters, o = a.focus.origin;
  const m = A.root.clone().lerp(B.root, 0.5).add(o), ax = B.root.clone().sub(A.root).setY(0).normalize();
  const n = v3(-ax.z, 0, ax.x).multiplyScalar(side);
  a.cam.position.copy(m).addScaledVector(n, dist).setY(h); a.ctl.target.copy(m).setY(0.95 - Y0 * 0.8);
  a.cam.fov = fov; a.cam.updateProjectionMatrix(); a.ctl.update();
  if (a.director) a.director.hold = true;
};
window.__k = { Brain, Combat, Pair, Collapse, Triumph, Act, Cut, Thrust, Parry, Block, Dodge, Bind, Stagger, GuardShift, guardPose, Pose, v3, cutPlan, cutAt, GRIPS, GUARDS, TILE, dims: () => ({ Y0, ANKLE_Y, LEG_L, KNEE_Y }), ARM_TUNE, FOOT_GRIP };
// kept by the motion code for older callers; the pairs do not use them
if (typeof Salute !== 'undefined') Object.assign(window.__k, { Salute, Victory });
// onion-skin trace of a sword for tests: steps the sim n frames, drawing the blade each frame
window.__trace = (fi, n, every = 1) => {
  const app = window.__duel, f = app.fighters[fi];
  const g = app.__traceG || (app.__traceG = new THREE.Group());
  if (!g.parent) app.focus.group.add(g);
  const cols = { wind: 0x4a7bd0, strike: 0xd0302a, recover: 0x30a050, rebound: 0xe0a020, regrip: 0x9050c0, chamber: 0x4a7bd0, extend: 0xd0302a };
  const out = [];
  for (let i = 0; i < n; i++) {
    app.step(1 / 60);
    if (i % every) continue;
    const W = f.swordW, ph = f.action ? f.action.phase : 'idle';
    const geo = new THREE.BufferGeometry().setFromPoints([W.base.clone().addScaledVector(W.dir, -0.23), W.tip.clone()]);
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: cols[ph] || 0x888888, depthTest: false, transparent: true, opacity: 0.85 }));
    l.renderOrder = 10; g.add(l);
    out.push(ph[0]);
  }
  return out.join('');
};
window.__clearTrace = () => { const g = window.__duel.__traceG; if (g) while (g.children.length) g.remove(g.children[0]); };
// the cost of the duel view: sim ms a frame (all pairs, per pair), draw calls and triangles a frame
window.__perf = () => Object.assign({}, window.__duel.perf);
// accuracy probe: run technique `mk(A,B,tgt)` from distance d, report the closest approach of the
// striking part to the aim point while the action is active
window.__aim = (mk, zone, d, guard = 'pflug', s = 1) => {
  Object.assign(window, window.__k);
  const a = window.__duel, [A, B] = a.fighters; a.S.paused = true;
  A.place(0, -d / 2, 0, s > 0 ? 'l' : 'r'); B.place(0, d / 2, Math.PI, 'l');
  A.setGuard(guard, s); A.pose = guardPose(guard, s); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
  A.action = B.action = null; A.queue = []; B.queue = [];
  for (let i = 0; i < 20; i++) a.step(1 / 60);
  const Z = { head: v3(0, 1.43, 0.0), visor: v3(0, 1.43, 0.09), armpit: v3(-0.15 * s, 1.12, 0.03), shoulder: v3(-0.17 * s, 1.25, 0), torso: v3(0, 1.1, 0.1), leg: v3(-0.1 * s, 0.6, 0.06), arm: v3(-0.28 * s, 1.0, 0.12) };
  const local = Z[zone];
  const act = mk(A, B, B.toWorld(local.clone()));
  A.begin(act);
  let best = 9, at = null, actFrames = 0, ph = '';
  for (let i = 0; i < 260 && A.action; i++) {
    a.step(1 / 60);
    const tg = B.toWorld(local.clone());
    const W = A.swordW;
    let pts = [];
    const part = act.part || 'blade';
    if (part === 'blade') for (let y = (act.name === 'thrust' ? 0.56 : 0.2); y <= SW.tip + 1e-6; y += 0.04) pts.push(W.base.clone().addScaledVector(W.dir, y));
    if (part === 'hilt') pts = [W.base.clone().addScaledVector(W.edge, 0.12), W.base.clone().addScaledVector(W.edge, -0.12), W.base.clone(), W.base.clone().addScaledVector(W.dir, -0.232)];
    if (part === 'pommel') pts = [W.base.clone().addScaledVector(W.dir, -0.232)];
    if (part === 'foot') { const fo = A.feet[act.leg]; pts = [fo.override ? A.toWorld(fo.override.p) : fo.p.clone()]; tg.y = Math.min(tg.y, 0.72); }
    const on = (A.action && A.action.active);
    if (on) actFrames++;
    for (const p of pts) { const dd = p.distanceTo(tg); if (on && dd < best) { best = dd; at = i; ph = A.action.phase; } }
  }
  return { zone, d, best: +best.toFixed(3), frame: at, actFrames, adv: +(act.advance || 0).toFixed(2) };
};
// ---------------------------------------------------------------------------
// Clip baking: run a technique on knight A against a still opponent and record
// every bone's local transform at 30 fps, with root motion on the root bone and
// the IK helper bones following feet, hands and sword (model space).
window.__bake = (name, setup, opts = {}) => {
  Object.assign(window, window.__k);
  const app = window.__duel, a = app.focus, [A, B] = a.fighters, rig = A.rig;
  const saveC = a.combat; a.combat = null; app.debugFreeze = true; app.S.paused = true; a.state = 'fight';
  const d = opts.d || 1.75;
  SEED = 4242;
  for (const f of [A, B]) { f.action = null; f.queue = []; f.down = false; f.noAutoStep = false; f.lookOverride = null; for (const s of ['l', 'r']) { f.feet[s].override = null; f.feet[s].step = null; } }
  A.place(0, 0, 0, opts.lead || 'l'); B.place(0, d, Math.PI, 'l');
  const g = opts.guard || 'pflug', gs = opts.s || 1;
  A.setGuard(g, gs); A.pose = guardPose(g, gs); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
  A.stamina = B.stamina = 100; A.ts = B.ts = 1; A.hb = { l: null, r: null };
  for (let i = 0; i < 60; i++) a.step(1 / 90);
  // re-place so the clip starts exactly at the origin
  const off = A.root.clone(); A.root.sub(off); B.root.sub(off); for (const f of [A, B]) for (const s of ['l', 'r']) f.feet[s].p.sub(off);
  a.step(1 / 90);
  const y0 = A.yaw;
  setup(A, B, a);
  const tracks = {}; for (const n of rig.order) tracks[n] = { r: [], t: [] };
  const qy = new T.Quaternion(), inv = new T.Quaternion();
  const rec = () => {
    // root motion in the start frame
    const p = A.root.clone().applyAxisAngle(AY, -y0); qy.setFromAxisAngle(AY, A.yaw - y0);
    for (const n of rig.order) {
      const b = rig.bones[n];
      let q = b.quaternion, t = b.position;
      if (n === 'root') { q = qy; t = p; }
      else if (n === 'ik_foot_l' || n === 'ik_foot_r') { const s = n.slice(-1); q = rig.mQ['foot_' + s]; t = rig.mP['foot_' + s]; }
      else if (n === 'ik_hand_l' || n === 'ik_hand_r') { const s = n.slice(-1); q = rig.mQ['hand_' + s]; t = rig.mP['hand_' + s]; }
      else if (n === 'ik_sword') { q = rig.swordQ; t = rig.swordP; }
      if (n.startsWith('ik_') && n !== 'ik_foot_root' && n !== 'ik_hand_root') { t = t.clone(); t.y -= rig.y0; }   // the rig solves in authored space
      tracks[n].r.push(q.toArray().map((x) => +x.toFixed(5))); tracks[n].t.push(t.toArray().map((x) => +x.toFixed(5)));
    }
  };
  rec();
  const maxF = Math.round((opts.max || 4) * 30);
  let f = 1, tail = 0;
  while (f < maxF) {
    for (let k = 0; k < 3; k++) a.step(1 / 90);
    if (opts.each) opts.each(A, B, a);
    rec(); f++;
    if (!A.action && !opts.hold) { tail++; if (tail > (opts.tail ?? 8)) break; }
  }
  a.combat = saveC; app.debugFreeze = false;
  // drop tracks that never move
  const out = {};
  for (const n in tracks) {
    const T0 = tracks[n];
    const moves = (arr) => arr.some((v) => v.some((x, i) => Math.abs(x - arr[0][i]) > 1e-4));
    const r0 = rig.restQ[n].toArray(), t0 = rig.restP[n].toArray();
    const diffRest = (arr, ref) => arr.some((v) => v.some((x, i) => Math.abs(x - ref[i]) > 1e-4));
    const o = {};
    if (moves(T0.r) || diffRest(T0.r, r0)) o.r = T0.r;
    if (moves(T0.t) || diffRest(T0.t, t0)) o.t = T0.t;
    if (o.r || o.t) out[n] = o;
  }
  return { name, fps: 30, frames: f, tracks: out, extras: { technique: name, opponent_distance_m: d, loop: !!opts.loop } };
};
