// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// The battle: every soldier, the regiments they belong to, arrows and fire, villages, castles and
// the rival's plan. It runs on a fixed tick and never draws; what the view should show or sound
// goes on `fx`.
'use strict';
const KIND_IDS = ['spear', 'archer', 'knight', 'mage', 'brigand'];
const KIND_NAMES = ['Spearmen', 'Archers', 'Knights', 'Mages', 'Brigands'];
const SPEAR = 0, ARCHER = 1, KNIGHT = 2, MAGE = 3, BRIGAND = 4;

function createSim(tune, rng, opts) {
  const W = World, TICK = 1 / 30, MAX = 4600, { clamp, HX, HZ } = W;
  const F = () => new Float32Array(MAX);
  const S = { // soldiers, one slot each
    x: F(), z: F(), px: F(), pz: F(), vx: F(), vz: F(), face: F(), pface: F(), hp: F(), cd: F(), swing: F(), phase: F(), speed: F(), stun: F(), jit: F(), hitT: F(),
    slotX: F(), slotZ: F(), tgt: new Int32Array(MAX), reg: new Int16Array(MAX), alive: new Uint8Array(MAX), slot: new Int16Array(MAX), load: new Uint8Array(MAX), rdy: new Uint8Array(MAX), y: F(), py: F(), hi: 0,
  };
  const free = [];
  const regs = [];        // every living regiment
  const fx = [];          // events for the view and the ear
  const arrows = [], fires = [];
  const PAL = { regNo: 0 };
  let tickNo = 0;

  // Tuning, read once a tick into plain numbers.
  const K = KIND_IDS.map(() => ({})), T = {};
  const TKEYS = Object.keys(CONFIG).filter(k => k !== 'seed');
  function readTune() {
    for (const k of TKEYS) T[k] = tune[k];
    KIND_IDS.forEach((id, i) => { for (const f of ['men', 'hp', 'armor', 'damage', 'cooldown', 'reach', 'range', 'speed', 'cost', 'train']) K[i][f] = T[`${id}_${f}`]; });
  }
  readTune();

  const castles = W.castles.map(c => ({ ...c, hp: T.castle_hp, max: T.castle_hp, hurt: -99, cd: 0, queue: [], burnt: false }));
  const villages = W.villages.map(v => ({ ...v, hold: v.owner < 0 ? 0 : 1, by: v.owner }));
  const st = { // what the screens and the checks read
    t: 0, coin: T.start_coin, income: 0, score: 0, gained: '', fallen: 0, slain: 0, menYou: 0, menRival: 0, menAll: 0, peak: 0,
    hostsSent: 0, hostsBroken: 0, nextHost: opts.grand ? 25 : T.first_host, castleYou: 1, castleRival: 1, villagesHeld: 0, villagesRival: 0, result: '', taken: 0, raised: 0, lost: 0, firstOrder: 0, volleys: 0, charges: 0,
  };
  const busy = W.crossings.map(() => 0); // regiments bound for each crossing
  const emit = (t, o) => { if (fx.length < 900) fx.push(Object.assign({ t }, o)); };

  // ---- Raising a regiment ---------------------------------------------------------------
  const maxMen = kind => Math.max(4, Math.round(K[kind].men * T.army_scale));
  const filesFor = (kind, n) => kind === KNIGHT ? Math.ceil(n / 3) : kind === MAGE ? Math.ceil(n / 2) : kind === SPEAR ? Math.ceil(n / 4) : Math.ceil(n / 3);
  const spacing = r => (r.open ? T.ranks_open : T.ranks_close) * (r.kind === KNIGHT ? 1.45 : r.kind === MAGE ? 1.5 : 1);
  function addSoldier(r, x, z) {
    const i = free.length ? free.pop() : S.hi < MAX ? S.hi++ : -1; if (i < 0) return -1;
    S.x[i] = S.px[i] = x; S.z[i] = S.pz[i] = z; S.vx[i] = S.vz[i] = 0; S.face[i] = S.pface[i] = r.face; S.hp[i] = K[r.kind].hp; S.cd[i] = rng() * 0.8;
    S.swing[i] = -1; S.phase[i] = rng() * 6.28; S.speed[i] = 0; S.stun[i] = 0; S.jit[i] = rng(); S.hitT[i] = 0; S.tgt[i] = -1; S.reg[i] = r.id; S.alive[i] = 1; S.load[i] = 0; S.rdy[i] = 0;
    S.y[i] = S.py[i] = W.ground(x, z); S.slotX[i] = x; S.slotZ[i] = z;
    S.slot[i] = r.men.length; r.men.push(i); return i;
  }
  const byId = [];
  function raise(side, kind, x, z, face, men) {
    const n = men || maxMen(kind); let id = byId.indexOf(null); if (id < 0) id = byId.length;
    const r = { id, side, kind, men: [], max: n, x, z, face, files: filesFor(kind, n), open: false, cx: x, cz: z, order: { t: 'hold', x, z, face }, path: [], morale: 100, tired: 0, rout: false, gone: false,
      melee: 9, shotAt: 9, volley: rng() * 2, foe: null, foeD: 1e9, lag: 0, moving: false, charge: false, repath: 0, group: null, home: null, no: ++PAL.regNo, kills: 0, refit: 0, dirty: true, sel: false, flash: 0, leave: 0, born: st.t, cry: 0 };
    byId[id] = r; regs.push(r);
    const sp = spacing(r), ranks = Math.ceil(n / r.files), s = Math.sin(face), c = Math.cos(face);
    for (let k = 0; k < n; k++) { const lx = (k % r.files - (r.files - 1) / 2) * sp, lz = ((ranks - 1) / 2 - Math.floor(k / r.files)) * sp; if (addSoldier(r, x + lx * c + lz * s, z - lx * s + lz * c) < 0) break; }
    return r;
  }
  // A regiment faces along (sin face, cos face); its right hand is (-cos, sin) seen from above
  // with z south, so local x runs along (cos, -sin).

  // Give each soldier the slot nearest its place in the ranks: front men stay in front.
  function dress(r) {
    const n = r.men.length; if (!n) return;
    const s = Math.sin(r.face), c = Math.cos(r.face), files = clamp(r.nowFiles || r.files, 1, n), f = [], q = [];
    for (const i of r.men) { const dx = S.x[i] - r.cx, dz = S.z[i] - r.cz; q.push([i, dx * s + dz * c, dx * c - dz * s]); }
    q.sort((a, b) => b[1] - a[1]);
    for (let k = 0; k < n; k += files) { const row = q.slice(k, k + files).sort((a, b) => a[2] - b[2]); for (const e of row) f.push(e[0]); }
    for (let k = 0; k < n; k++) S.slot[f[k]] = k;
    r.men = f; r.dirty = false;
  }

  // ---- Orders ---------------------------------------------------------------------------
  function order(r, o) {
    if (r.rout || r.gone) return;
    r.order = o; r.path = []; r.repath = 0; r.charge = false;
    r.leave = o.t === 'move' && r.melee < 1.5 ? 4 : 0; // told to go while fighting: break off and go
    if (o.files) r.files = clamp(o.files, 1, r.men.length || 1);
    if (o.t === 'move') { r.path = W.route(r.cx, r.cz, o.x, o.z, T.wade_speed, busy); r.path.push({ x: o.x, z: o.z }); }
    if (o.t === 'hold') { r.x = r.cx; r.z = r.cz; }
    r.nowFiles = 0; r.redress = 0.01; r.flash = 1;
  }
  // Lines a set of regiments up around a point: spears in the middle of the front, knights on the
  // wings, bows and mages behind. width (metres) spreads the front; 0 keeps each one's own.
  function layout(list, x, z, face, width) {
    const order0 = [SPEAR, BRIGAND], front = list.filter(r => order0.includes(r.kind)), wings = list.filter(r => r.kind === KNIGHT), rear = list.filter(r => r.kind === ARCHER || r.kind === MAGE);
    const line = []; wings.forEach((r, i) => { if (i % 2) line.push(r); }); line.push(...front); wings.forEach((r, i) => { if (!(i % 2)) line.push(r); });
    const rows = [];
    const per = list.length > 9 ? 5 : 6;
    const push = arr => { for (let i = 0; i < arr.length; i += per) rows.push(arr.slice(i, i + per)); };
    push(line); rear.sort((a, b) => a.kind - b.kind); push(rear);
    const s = Math.sin(face), c = Math.cos(face), out = []; let back = 0;
    for (const row of rows) {
      const gap = 3.5; let total = -gap; const spec = row.map(r => { const n = Math.max(1, r.men.length), sp = spacing(r); let files = width ? clamp(Math.round((width / row.length - gap) / sp) + 1, Math.min(4, n), n) : clamp(r.files, 1, n); const w = (files - 1) * sp, dep = (Math.ceil(n / files) - 1) * sp; total += w + gap; return { r, files, w, dep }; });
      let u = -total / 2; const deep = Math.max(...spec.map(e => e.dep));
      for (const e of spec) { const lx = u + e.w / 2, lz = -back - e.dep / 2; u += e.w + gap; out.push({ r: e.r, files: e.files, face, x: clamp(x + lx * c + lz * s, -HX + 6, HX - 6), z: clamp(z - lx * s + lz * c, -HZ + 6, HZ - 6), w: e.w, dep: e.dep }); }
      back += deep + 7;
    }
    return out;
  }
  function slotsOf(e) { // the ground marks of a planned line
    const n = e.r.men.length, sp = spacing(e.r), s = Math.sin(e.face), c = Math.cos(e.face), ranks = Math.ceil(n / e.files), pts = [];
    for (let k = 0; k < n; k++) { const row = Math.floor(k / e.files), inRow = row === ranks - 1 ? n - row * e.files : e.files, lx = (k % e.files - (inRow - 1) / 2) * sp, lz = ((ranks - 1) / 2 - row) * sp; pts.push(e.x + lx * c + lz * s, e.z - lx * s + lz * c); }
    return pts;
  }

  // ---- Harm -----------------------------------------------------------------------------
  function kill(i, dx, dz, how) {
    const r = byId[S.reg[i]]; S.alive[i] = 0; free.push(i);
    const k = r.men.indexOf(i); if (k >= 0) r.men.splice(k, 1); r.dirty = true;
    r.morale -= T.death_shock / r.max;
    if (r.side === 0) st.fallen++; else st.slain++;
    emit('fall', { kind: r.kind, side: r.side, x: S.x[i], z: S.z[i], y: S.y[i], face: Math.atan2(dx, dz) || S.face[i], how });
  }
  function harm(i, dmg, dx, dz, how, by) { // dx,dz: the way the blow travels
    if (!S.alive[i]) return; const r = byId[S.reg[i]], d = Math.hypot(dx, dz) || 1;
    let mult = T.lethality;
    if (how !== 'fire') { const dot = (Math.sin(S.face[i]) * dx + Math.cos(S.face[i]) * dz) / d; if (dot > 0.55) { mult *= T.rear_bonus; r.morale -= 0.12; } else if (dot > -0.25) { mult *= T.flank_bonus; r.morale -= 0.05; } }
    else r.morale -= 0.25;
    if (r.rout) mult *= 1.3;
    mult *= 1 - K[r.kind].armor * (how === 'fire' ? 0.4 : 1);
    if (W.terrain(S.x[i], S.z[i]) & 2) mult *= 1.3;
    S.hp[i] -= dmg * mult; S.hitT[i] = 1; r.shotAt = 0;
    if (S.hp[i] <= 0) { if (by) by.kills++; kill(i, dx / d, dz / d, how); }
  }
  function breakReg(r) {
    r.rout = true; r.group = null; r.order = { t: 'hold', x: r.cx, z: r.cz, face: r.face }; r.path = []; r.charge = false; r.morale = Math.min(r.morale, 10);
    emit('rout', { side: r.side, kind: r.kind, x: r.cx, z: r.cz, no: r.no });
    for (const o of regs) if (o !== r && o.side === r.side && Math.hypot(o.cx - r.cx, o.cz - r.cz) < 38) o.morale -= T.rout_spread;
  }

  // ---- Neighbours: soldiers in a grid ------------------------------------------------------
  const GC = 3, GX = Math.ceil(HX * 2 / GC) + 2, GZ = Math.ceil(HZ * 2 / GC) + 2, head = new Int32Array(GX * GZ), next = new Int32Array(MAX);
  const cellX = x => clamp((x + HX) / GC | 0, 0, GX - 1), cellZ = z => clamp((z + HZ) / GC | 0, 0, GZ - 1);
  function buildGrid() { head.fill(-1); for (let i = 0; i < S.hi; i++) if (S.alive[i]) { const c = cellZ(S.z[i]) * GX + cellX(S.x[i]); next[i] = head[c]; head[c] = i; } }
  function nearestFoe(i, side, radius) {
    const x = S.x[i], z = S.z[i], cx = cellX(x), cz = cellZ(z), R = Math.ceil(radius / GC); let best = -1, bs = radius;
    for (let ring = 0; ring <= R; ring++) {
      if (best >= 0 && (ring - 1) * GC > bs) break;
      for (let b = cz - ring; b <= cz + ring; b++) { if (b < 0 || b >= GZ) continue; const edge = b === cz - ring || b === cz + ring;
        for (let a = cx - ring; a <= cx + ring; a += edge ? 1 : Math.max(1, ring * 2)) { if (a < 0 || a >= GX) continue;
          for (let j = head[b * GX + a]; j >= 0; j = next[j]) { if (byId[S.reg[j]].side === side) continue; const d = Math.hypot(S.x[j] - x, S.z[j] - z); const s = d + S.load[j] * 1.1; if (d < radius && s < bs) { bs = s; best = j; } }
          if (ring === 0) break; } }
    }
    return best;
  }

  // ---- Arrows and fire ---------------------------------------------------------------------
  function shoot(i, tx, tz, dmg, kind, by, side, y0) {
    const x = S.x[i], z = S.z[i]; launch(x, y0, z, tx, tz, dmg, kind, by, side);
  }
  function launch(x, y, z, tx, tz, dmg, kind, by, side) {
    const d = Math.hypot(tx - x, tz - z), sp = kind === 'arrow' ? 40 : 26, ty = W.ground(tx, tz) + (kind === 'arrow' ? 0.4 : 0.8), T0 = Math.max(0.35, d / sp), g = kind === 'arrow' ? 16 : 11;
    const a = { x, y, z, px: x, py: y, pz: z, vx: (tx - x) / T0, vz: (tz - z) / T0, vy: (ty - y) / T0 + g * T0 / 2, g, t: T0, dmg, by, side, h: y };
    (kind === 'arrow' ? arrows : fires).push(a);
  }
  function landArrow(a) {
    const cx = cellX(a.x), cz = cellZ(a.z); let best = -1, bd = 0.85;
    for (let b = Math.max(0, cz - 1); b <= Math.min(GZ - 1, cz + 1); b++) for (let c = Math.max(0, cx - 1); c <= Math.min(GX - 1, cx + 1); c++) for (let j = head[b * GX + c]; j >= 0; j = next[j]) {
      if (!S.alive[j]) continue; const r = byId[S.reg[j]]; if (r.side === a.side) continue; const d = Math.hypot(S.x[j] - a.x, S.z[j] - a.z) - (r.kind === KNIGHT ? 0.35 : 0); if (d < bd) { bd = d; best = j; } }
    if (best >= 0) { let m = 1 + clamp((a.h - a.y) * T.height_bonus, -0.25, 0.4); if (W.terrain(a.x, a.z) & 1) m *= 0.55; harm(best, a.dmg * m, a.vx, a.vz, 'arrow', a.by); }
    else emit('stick', { x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz });
  }
  function landFire(a) {
    const R = T.fire_radius, cx = cellX(a.x), cz = cellZ(a.z), n = Math.ceil(R / GC); emit('burst', { x: a.x, y: a.y, z: a.z });
    for (const c of castles) if (c.side !== a.side && Math.hypot(c.x - a.x, c.z - a.z) < c.r + 5) hurtCastle(c, T.fire_on_castle, a.side);
    const list = [];
    for (let b = Math.max(0, cz - n); b <= Math.min(GZ - 1, cz + n); b++) for (let c = Math.max(0, cx - n); c <= Math.min(GX - 1, cx + n); c++) for (let j = head[b * GX + c]; j >= 0; j = next[j]) if (S.alive[j] && byId[S.reg[j]].side !== a.side) { const d = Math.hypot(S.x[j] - a.x, S.z[j] - a.z); if (d < R) list.push(j, d); }
    for (let k = 0; k < list.length; k += 2) { const j = list[k], d = list[k + 1], dx = S.x[j] - a.x, dz = S.z[j] - a.z; S.stun[j] = 0.5; S.vx[j] += dx / (d + 0.3) * 4; S.vz[j] += dz / (d + 0.3) * 4; harm(j, a.dmg * (1 - 0.55 * d / R), dx, dz, 'fire', a.by); }
  }
  function flyAll(dt) {
    for (const [list, land] of [[arrows, landArrow], [fires, landFire]]) {
      let w = 0;
      for (let k = 0; k < list.length; k++) { const a = list[k]; a.px = a.x; a.py = a.y; a.pz = a.z; const d = Math.min(dt, a.t); a.x += a.vx * d; a.z += a.vz * d; a.vy -= a.g * d; a.y += (a.vy + a.g * d / 2) * d; a.t -= dt; if (a.t <= 0) land(a); else list[w++] = a; }
      list.length = w;
    }
  }

  // ---- Castles and villages ------------------------------------------------------------------
  function hurtCastle(c, dmg, side) { if (st.result) return; c.hp -= dmg; if (st.t - c.hurt > 20) emit('siege', { side: c.side, x: c.x, z: c.z }); c.hurt = st.t; if (c.hp <= 0) { c.hp = 0; finish(c.side === 0 ? 'lost' : 'won'); emit('castlefall', { side: c.side, x: c.x, z: c.z }); } }
  function finish(res) {
    st.result = res; st.endAt = st.t; const m = Math.floor(st.t / 60), s = String(Math.floor(st.t % 60)).padStart(2, '0');
    st.gained = res === 'won' ? `The rival castle fell after ${m}:${s}` : `Your castle fell after ${m}:${s}`;
  }
  function castleTick(c, dt) {
    if (c.hp < c.max && st.t - c.hurt > 20) c.hp = Math.min(c.max, c.hp + T.castle_mend * dt);
    c.cd -= dt;
    if (c.cd <= 0) { // bows on the walls
      c.cd = 0.9; let best = null, bd = T.castle_range + 14;
      for (const r of regs) if (r.side !== c.side && !r.rout) { const d = Math.hypot(r.cx - c.x, r.cz - c.z); if (d < bd) { bd = d; best = r; } }
      if (best && best.men.length) for (let k = 0; k < 6; k++) { const j = best.men[rng() * best.men.length | 0], a = Math.atan2(S.x[j] - c.x, S.z[j] - c.z) + (rng() - 0.5) * 0.7; launch(c.x + Math.sin(a) * (c.r - 1), c.h + 9.5, c.z + Math.cos(a) * (c.r - 1), S.x[j] + (rng() - 0.5) * 2.4, S.z[j] + (rng() - 0.5) * 2.4, T.castle_arrow, 'arrow', null, c.side); }
    }
    const q = c.queue[0];
    if (q) { q.t -= dt; if (q.t <= 0) { c.queue.shift(); muster(c, q.kind); } }
  }
  function muster(c, kind) {
    const dir = c.side === 0 ? 1 : -1, n = PAL['m' + c.side] = ((PAL['m' + c.side] || 0) + 1), col = n % 5;
    const x = c.x + dir * (c.r + 10), z = c.z, face = dir * Math.PI / 2, r = raise(c.side, kind, x, z, face);
    const px = c.x + dir * (46 + (Math.floor(n / 5) % 2) * 13), pz = c.z + (col - 2) * 25;
    order(r, { t: 'move', x: px, z: pz, face }); r.flash = 0;
    if (c.side === 0) { st.raised++; emit('raised', { kind, x, z, no: r.no }); }
    return r;
  }
  function recruit(kind) { // you, at your castle
    const c = castles[0], cost = K[kind].cost, mine = regs.filter(r => r.side === 0).length + c.queue.length;
    if (st.result) return 'The battle is over';
    if (mine >= T.player_regiments) return 'You field all the regiments you can feed';
    if (st.coin < cost) return 'Not enough coin';
    st.coin -= cost; c.queue.push({ kind, t: K[kind].train, of: K[kind].train }); return '';
  }
  function cancelRecruit() { const q = castles[0].queue.pop(); if (q) st.coin += K[q.kind].cost; }
  function villageTick(dt) {
    const near = villages.map(() => [0, 0, 0]);
    for (const r of regs) if (!r.rout) for (let v = 0; v < villages.length; v++) if (Math.hypot(r.cx - villages[v].x, r.cz - villages[v].z) < 34) near[v][r.side] += r.men.length;
    st.villagesHeld = st.villagesRival = 0; st.taken = 0;
    villages.forEach((v, k) => {
      const n = near[k]; let lead = -1, most = 0, sum = n[0] + n[1] + n[2]; for (let s = 0; s < 3; s++) if (n[s] > most) { most = n[s]; lead = s; }
      if (lead >= 0 && lead < 2 && most > (sum - most) * 4 && lead !== v.owner) {
        const step = dt / T.capture_time * clamp(most / 40, 0.5, 1.3);
        if (v.by !== lead && v.hold > 0) { v.hold -= step * 1.6; if (v.hold <= 0) { v.hold = 0; v.by = lead; if (v.owner >= 0) { v.owner = -1; } } }
        else { v.by = lead; v.hold += step; if (v.hold >= 1) { v.hold = 1; v.owner = lead; emit('village', { side: lead, x: v.x, z: v.z, name: v.name }); } }
        v.busy = 1;
      } else { v.busy = sum - most > 0 && most ? 2 : 0; if (v.owner >= 0 && !(sum - n[v.owner])) { v.by = v.owner; v.hold = Math.min(1, v.hold + dt / T.capture_time); } }
      if (v.owner === 0) { st.villagesHeld++; if (!v.east) st.taken++; } if (v.owner === 1) st.villagesRival++;
    });
    st.income = T.castle_income + T.village_income * st.villagesHeld; if (!st.result) st.coin += st.income * dt;
  }

  // ---- Regiments ----------------------------------------------------------------------------
  function regTick(r, dt) {
    const n = r.men.length; if (!n) { r.gone = true; emit('destroyed', { side: r.side, kind: r.kind, x: r.cx, z: r.cz, no: r.no }); if (r.side === 0) st.lost++; return; }
    const k = K[r.kind]; let x = 0, z = 0; for (const i of r.men) { x += S.x[i]; z += S.z[i]; } r.cx = x / n; r.cz = z / n;
    r.melee += dt; r.shotAt += dt; r.flash = Math.max(0, r.flash - dt); r.leave = Math.max(0, r.leave - dt); r.volley -= dt;
    if ((tickNo + r.id * 3) % 9 === 0) { r.foe = null; r.foeD = 1e9; for (const o of regs) if (o.side !== r.side && !o.gone && o.men.length) { const d = Math.hypot(o.cx - r.cx, o.cz - r.cz) + (o.rout ? 60 : 0); if (d < r.foeD) { r.foeD = d; r.foe = o; } } }
    // morale and tiredness
    const fighting = r.melee < 1.5, cap = 38 + 62 * Math.min(1, n / r.max);
    if (fighting) { r.tired += T.tire_fight * dt; r.morale += 0.35 * dt; if (r.side === 0 && r.cry <= 0) { r.cry = 14; emit('clash', { side: 0, x: r.cx, z: r.cz, kind: r.kind }); } }
    else if (r.moving) r.tired += (r.charge ? T.tire_charge : T.tire_march) * dt; else r.tired -= T.rest * dt;
    if (!fighting && r.shotAt > 2.5) r.morale += T.morale_regain * dt * (r.rout ? 1.4 : 1);
    r.cry -= dt; r.tired = clamp(r.tired, 0, 100); r.morale = Math.min(r.morale, cap);
    if (!r.rout && r.morale < T.break_at) breakReg(r);
    if (r.rout) {
      r.x = r.cx; r.z = r.cz; r.moving = true;
      const h = r.side === 2 ? { x: Math.sign(r.cx) * (HX + 20), z: r.cz } : castles[r.side], dh = Math.hypot(h.x - r.cx, h.z - r.cz);
      r.runX = h.x; r.runZ = h.z;
      if (r.side === 2 && (Math.abs(r.cx) > HX - 14 || r.foeD > 140)) { for (const i of r.men) { S.alive[i] = 0; free.push(i); } r.men.length = 0; r.gone = true; return; }
      if (n < r.max * 0.15 && r.foeD > 60) { for (const i of r.men) { S.alive[i] = 0; free.push(i); } r.men.length = 0; r.gone = true; emit('destroyed', { side: r.side, kind: r.kind, x: r.cx, z: r.cz, no: r.no }); if (r.side === 0) st.lost++; return; }
      if (r.side < 2 && ((r.morale > T.rally_at && r.foeD > 40) || (dh < 42 && r.morale > 22))) { r.rout = false; r.morale = Math.max(r.morale, 40); r.x = r.cx; r.z = r.cz; r.order = { t: 'hold', x: r.cx, z: r.cz, face: r.face }; r.dirty = true; r.nowFiles = 0; emit('rally', { side: r.side, kind: r.kind, x: r.cx, z: r.cz, no: r.no }); }
      return;
    }
    // new men and healed wounds near home
    if (r.side < 2 && !fighting && r.shotAt > 6 && (n < r.max || (tickNo & 15) === 0)) {
      const c = castles[r.side]; let home = Math.hypot(c.x - r.cx, c.z - r.cz) < 82; if (!home) for (const v of villages) if (v.owner === r.side && Math.hypot(v.x - r.cx, v.z - r.cz) < 36) home = true;
      r.refitting = home && n < r.max;
      if (home) { if ((tickNo & 15) === 0) for (const i of r.men) S.hp[i] = Math.min(k.hp, S.hp[i] + k.hp * 0.03);
        if (n < r.max) { r.refit += T.refit_rate * (r.max / 80) * dt; if (r.refit >= 1) { r.refit = 0; const cost = r.side === 0 ? k.cost / maxMen(r.kind) * T.refit_cost : 0; if (st.coin >= cost) { if (r.side === 0) st.coin -= cost; const a = rng() * 6.28; addSoldier(r, r.cx + Math.cos(a) * 9, r.cz + Math.sin(a) * 9); r.dirty = true; } } } }
    } else r.refitting = false;

    // where the ranks go
    const o = r.order; let dx = 0, dz = 0, goal = null, wantFace = r.face, stop = 0, hurry = false;
    if (o.t === 'attack') {
      const e = o.target; if (!e || e.gone || !e.men.length || (e.rout && e.side === 2)) { r.order = { t: 'hold', x: r.x, z: r.z, face: r.face }; r.charge = false; }
      else {
        r.repath -= dt; const d = Math.hypot(e.cx - r.cx, e.cz - r.cz);
        if (r.repath <= 0) { r.repath = 1; r.path = d > 26 ? W.route(r.cx, r.cz, e.cx, e.cz, T.wade_speed, busy) : []; if (r.path.length && Math.hypot(r.path[0].x - r.cx, r.path[0].z - r.cz) < 12) r.path.shift(); }
        goal = r.path[0] || { x: e.cx, z: e.cz };
        if (!r.path.length) { stop = k.range ? rangeOf(r) * 0.9 : 1.5; wantFace = Math.atan2(e.cx - r.cx, e.cz - r.cz); }
        if (!k.range && !r.path.length && d < 48 && r.tired < 85) hurry = true;
        if (k.range && r.melee < 1.5) goal = null;
      }
    } else if (o.t === 'castle') {
      const c = castles[o.side]; r.repath -= dt;
      if (r.repath <= 0) { r.repath = 1.5; r.path = W.route(r.cx, r.cz, c.x, c.z, T.wade_speed, busy); if (r.path.length && Math.hypot(r.path[0].x - r.cx, r.path[0].z - r.cz) < 12) r.path.shift(); }
      goal = r.path[0] || { x: c.x, z: c.z }; if (!r.path.length) stop = c.r + (k.range ? rangeOf(r) * 0.7 : 7);
    } else if (r.path.length) { goal = r.path[0]; if (r.path.length === 1 && Math.hypot(goal.x - r.x, goal.z - r.z) < 22) wantFace = o.face != null ? o.face : wantFace; }
    if (o.t === 'move' && fighting && !r.leave && !k.range) goal = null; // an advance halts to fight what it meets
    r.moving = false;
    if (goal) {
      dx = goal.x - r.x; dz = goal.z - r.z; const d = Math.hypot(dx, dz), last = r.path.length <= 1, reach = o.t === 'move' ? (last ? 0.4 : 5) : r.path.length ? 6 : stop;
      if (d > reach) {
        if (d > 20 || r.path.length > 1 || o.t !== 'move') wantFace = Math.atan2(dx, dz);
        let sp = k.speed * (1 - 0.3 * r.tired / 100); if (hurry) { sp *= T.charge_speed; if (!r.charge) { r.charge = true; if (r.kind === KNIGHT && st.t - (r.lastCharge || -9) > 8) { r.lastCharge = st.t; emit('charge', { side: r.side, x: r.cx, z: r.cz }); if (r.side === 0) st.charges++; } } } else r.charge = false;
        const tr = W.terrain(r.cx, r.cz); if (tr & 2) sp *= T.wade_speed * 1.2; if (tr & 1) sp *= 1 - (1 - T.wood_speed) * (r.kind === KNIGHT ? 2 : 1);
        sp *= clamp(1.7 - r.lag / 7, 0.12, 1); const m = Math.min(sp * dt, d); r.x += dx / d * m; r.z += dz / d * m; r.moving = true; r.avx = dx / d * sp; r.avz = dz / d * sp;
        const files = (o.t === 'move' && (r.path.length > 1 || d > 70)) || (r.path.length && o.t !== 'move') ? Math.min(r.files, r.kind === KNIGHT ? 6 : 10) : 0; // a long march goes in column
        if (files !== (r.nowFiles || 0) && (r.kind !== MAGE)) { r.nowFiles = files; r.redress = Math.min(r.redress || 0.3, 0.3); }
      } else if (o.t === 'move') { r.path.shift(); if (!r.path.length) { r.order = { t: 'hold', x: r.x, z: r.z, face: o.face != null ? o.face : r.face }; r.nowFiles = 0; r.redress = 0.01; } }
    }
    if (!r.moving) { r.avx = r.avz = 0; r.charge = false; if (r.nowFiles) { r.nowFiles = 0; r.redress = 0.01; } if (r.order.t === 'hold' && r.order.face != null) wantFace = r.order.face; }
    // idle ranks turn to meet what comes at them
    if (r.order.t === 'hold' && r.foe && !r.foe.rout && r.foeD < 34 && (k.range || fighting || r.foeD < 24)) wantFace = Math.atan2(r.foe.cx - r.cx, r.foe.cz - r.cz);
    if (r.fireAt && r.fireAt.men.length && k.range && !r.moving) wantFace = Math.atan2(r.fireAt.cx - r.cx, r.fireAt.cz - r.cz);
    let da = wantFace - r.face; da -= Math.round(da / 6.28318) * 6.28318; r.face += clamp(da, -1.9 * dt, 1.9 * dt); if (Math.abs(da) > 1.2 && !r.redress) r.redress = 0.6;
    if (r.redress) { r.redress -= dt; if (r.redress <= 0) { r.redress = 0; dress(r); } } else if (r.dirty && (tickNo + r.id) % 20 === 0) { if (fighting) { let q = 0; for (const i of r.men) S.slot[i] = q++; r.dirty = false; } else dress(r); }
    // ranks: where each soldier belongs
    const sp = spacing(r), files = clamp(r.nowFiles || r.files, 1, n), ranks = Math.ceil(n / files), s = Math.sin(r.face), c = Math.cos(r.face); let lag = 0;
    if (o.t === 'attack' && !k.range && fighting) { r.x += (r.cx - r.x) * Math.min(1, dt * 1.5); r.z += (r.cz - r.z) * Math.min(1, dt * 1.5); }
    for (const i of r.men) { const q = S.slot[i], row = Math.floor(q / files), inRow = row === ranks - 1 ? n - row * files : files, lx = (q % files - (inRow - 1) / 2) * sp, lz = ((ranks - 1) / 2 - row) * sp, j = (S.jit[i] - 0.5) * 0.35;
      S.slotX[i] = r.x + lx * c + lz * s + j; S.slotZ[i] = r.z - lx * s + lz * c + j * 0.7; lag += Math.hypot(S.slotX[i] - S.x[i], S.slotZ[i] - S.z[i]); }
    r.lag = lag / n;
    if (k.range) rangedTick(r, k, dt);
  }
  const rangeOf = r => K[r.kind].range + clamp(W.height(r.cx, r.cz) - 3, -2, 12) * 1.6;
  function rangedTick(r, k, dt) {
    const R = rangeOf(r); if ((tickNo + r.id) % 15 === 0) {
      let t = null; const o = r.order;
      if (o.t === 'attack' && o.target && !o.target.gone && Math.hypot(o.target.cx - r.cx, o.target.cz - r.cz) < R + 4) t = o.target;
      else if (o.t !== 'attack' || !o.target) { let bd = R; for (const e of regs) if (e.side !== r.side && !e.gone && e.men.length) { const d = Math.hypot(e.cx - r.cx, e.cz - r.cz); if (d < R) { const s = d + (e.rout ? 70 : 0) - (r.kind === ARCHER && e.kind === SPEAR ? 12 : 0); if (s < bd) { bd = s; t = e; } } } }
      r.fireAt = t; r.atCastle = null;
      if (!t && r.side < 2) { const c = castles[1 - r.side]; if (Math.hypot(c.x - r.cx, c.z - r.cz) < R + c.r) r.atCastle = c; }
    }
    if (r.volley <= 0 && !r.moving && r.melee > 1.2 && (r.fireAt || r.atCastle)) {
      r.volley = k.cooldown * (1 + 0.35 * r.tired / 100) * (0.94 + rng() * 0.12); if (r.side === 0) st.volleys++;
      for (const i of r.men) S.cd[i] = r.kind === MAGE ? rng() * 3.2 : 0.05 + rng() * 0.55;
      emit(r.kind === MAGE ? 'cast' : 'volley', { side: r.side, x: r.cx, z: r.cz });
      for (const i of r.men) S.rdy[i] = 1;
    }
  }

  // ---- Soldiers -------------------------------------------------------------------------------
  function soldierTick(i, dt) {
    const r = byId[S.reg[i]], kd = r.kind, k = K[kd], x = S.x[i], z = S.z[i]; S.px[i] = x; S.pz[i] = z; S.pface[i] = S.face[i]; S.py[i] = S.y[i];
    S.hitT[i] = Math.max(0, S.hitT[i] - dt * 4); if (S.stun[i] > 0) S.stun[i] -= dt;
    const ranged = k.range > 0, horse = kd === KNIGHT; let tx, tz, look = r.face, vmax = k.speed * (1 - 0.3 * r.tired / 100), t = S.tgt[i];
    if (!r.rout && (tickNo + i) % 7 === 0) {
      const o = r.order, seek = r.leave ? 0 : ranged ? 4.5 : o.t === 'attack' ? 15 : r.moving ? 5 : 9;
      t = seek ? nearestFoe(i, r.side, seek) : -1;
      if (t >= 0 && !ranged && o.t !== 'attack' && Math.hypot(S.x[t] - S.slotX[i], S.z[t] - S.slotZ[i]) > 17) t = -1;
      S.tgt[i] = t;
    }
    if (t >= 0 && (!S.alive[t] || byId[S.reg[t]].side === r.side)) t = S.tgt[i] = -1;
    let fast = 1, near = 1e9;
    if (r.rout) { const dx = r.runX - x, dz = r.runZ - z, d = Math.hypot(dx, dz) || 1; const q = d < 38 ? 0 : 1; tx = x + dx / d * 8 * q; tz = z + dz / d * 8 * q; vmax *= 1.12; look = q ? Math.atan2(dx, dz) : look; }
    else if (t >= 0) {
      if (S.load[t] < 200) S.load[t]++;
      const dx = S.x[t] - x, dz = S.z[t] - z, d = near = Math.hypot(dx, dz) || 0.01, want = k.reach * 0.78, m = d > want ? d - want : 0; tx = x + dx / d * m; tz = z + dz / d * m; look = Math.atan2(dx, dz); if (r.charge) vmax *= T.charge_speed; else if (d > 5) vmax *= 1.1;
    } else {
      tx = S.slotX[i]; tz = S.slotZ[i];
      if (r.order.t === 'castle' && !ranged) { const c = castles[r.order.side], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1; if (d < c.r + 22) { near = d - c.r; tx = c.x + dx / d * (c.r + 1.7); tz = c.z + dz / d * (c.r + 1.7); look = Math.atan2(-dx, -dz);
        if (near < 3.4 && S.cd[i] <= 0 && S.swing[i] < 0) { S.swing[i] = 0; S.cd[i] = k.cooldown * (0.9 + rng() * 0.3); hurtCastle(c, k.damage * T.lethality * 0.55, r.side); } } }
      const lagD = Math.hypot(tx - x, tz - z); if (lagD > 3) vmax *= 1.28; if (r.charge) vmax *= T.charge_speed;
    }
    const terr = W.terrain(x, z), bridge = W.onBridge(x, z); if ((terr & 2) && !bridge) vmax *= T.wade_speed; if (terr & 1) vmax *= 1 - (1 - T.wood_speed) * (horse ? 2 : 1);
    if (S.stun[i] > 0) vmax *= 0.1;
    let dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz), wx = 0, wz = 0;
    if (d > 0.05) { const sp = Math.min(vmax, d * 3.2); wx = dx / d * sp; wz = dz / d * sp; }
    if (t < 0 && !r.rout && r.moving && r.order.t !== 'castle') { wx = wx * 0.75 + (r.avx || 0) * 0.95; wz = wz * 0.75 + (r.avz || 0) * 0.95; const q = Math.hypot(wx, wz), lim = Math.max(vmax, 0.5); if (q > lim) { wx *= lim / q; wz *= lim / q; } }
    // keep apart; the enemy's ranks hold you back
    const mine = horse ? 0.95 : 0.52, cx = cellX(x), cz = cellZ(z); let px = 0, pz = 0;
    for (let b = cz - 1; b <= cz + 1; b++) { if (b < 0 || b >= GZ) continue; for (let a = cx - 1; a <= cx + 1; a++) { if (a < 0 || a >= GX) continue;
      for (let j = head[b * GX + a]; j >= 0; j = next[j]) { if (j === i || !S.alive[j]) continue; const ex = x - S.x[j], ez = z - S.z[j]; if (ex > 2 || ex < -2 || ez > 2 || ez < -2) continue;
        const o = byId[S.reg[j]], foe = o.side !== r.side, oh = o.kind === KNIGHT, min = mine + (oh ? 0.95 : 0.52) + (foe ? 0.25 : 0), q = ex * ex + ez * ez; if (q >= min * min) continue; const e = Math.sqrt(q) || 0.01, over = (min - e) / min;
        const w = (foe ? 9 : r.id === o.id ? 5 : 1.1) * over * (oh && !horse ? 1.8 : horse && !oh ? 0.45 : 1); px += ex / e * w; pz += ez / e * w;
        if (foe && horse && !r.rout && S.speed[i] > 7.5 && S.stun[j] <= 0) strike(i, j, r, o); } } }
    wx += px; wz += pz;
    const acc = horse ? 3.2 : 7, f = Math.min(1, acc * dt); let vx = S.vx[i] + (wx - S.vx[i]) * f, vz = S.vz[i] + (wz - S.vz[i]) * f;
    const cap = Math.max(vmax * 1.15, 2.2), v = Math.hypot(vx, vz); if (v > cap) { vx *= cap / v; vz *= cap / v; }
    let nx = x + vx * dt, nz = z + vz * dt;
    for (const s of W.solidsAt(nx, nz)) { // walk round what is solid, on the side nearer the way you want to go
      const ex = nx - s.x, ez = nz - s.z, e = Math.hypot(ex, ez), R = s.r + 0.5; if (e >= R || e < 0.01) continue; const ux = ex / e, uz = ez / e; nx = s.x + ux * R; nz = s.z + uz * R;
      if (wx * ux + wz * uz < 0) { const side = ux * wz - uz * wx >= 0 ? 1 : -1, q = Math.min(vmax, Math.hypot(wx, wz)); nx -= uz * side * q * 0.8 * dt; nz += ux * side * q * 0.8 * dt; vx = -uz * side * q; vz = ux * side * q; }
    }
    nx = clamp(nx, -HX + 2, HX - 2); nz = clamp(nz, -HZ + 2, HZ - 2);
    S.vx[i] = vx; S.vz[i] = vz; S.x[i] = nx; S.z[i] = nz; S.y[i] += (W.ground(nx, nz) - S.y[i]) * 0.5; const sp = Math.hypot(nx - x, nz - z) / dt; S.speed[i] += (sp - S.speed[i]) * 0.3; S.phase[i] += sp * dt * (horse ? 0.95 : 1.75);
    if (sp > 1.4 && (near > 4 || r.rout)) look = Math.atan2(vx, vz);
    let da = look - S.face[i]; da -= Math.round(da / 6.28318) * 6.28318; const turn = (horse ? 4.5 : 8) * dt; S.face[i] += clamp(da, -turn, turn);
    // blows
    if (S.cd[i] > 0) S.cd[i] -= dt;
    if (S.swing[i] >= 0) { const o = S.swing[i]; S.swing[i] += dt / (ranged && t < 0 ? 0.9 : 0.62); if (o < 0.5 && S.swing[i] >= 0.5) release(i, r, k, t); if (S.swing[i] >= 1) S.swing[i] = -1; }
    else if (!r.rout && S.stun[i] <= 0) {
      if (t >= 0 && near < k.reach + (horse ? 0.5 : 0) && S.cd[i] <= 0) { S.swing[i] = 0; S.cd[i] = (ranged ? 1.7 : k.cooldown) * (0.85 + S.jit[i] * 0.3) * (1 + 0.3 * r.tired / 100); }
      else if (ranged && t < 0 && S.rdy[i] && !r.moving && S.cd[i] <= 0 && (r.fireAt || r.atCastle)) { S.swing[i] = 0.001; S.cd[i] = 1.2; }
    }
    if (ranged && r.moving) S.rdy[i] = 0;
  }
  function strike(i, j, r, o) { // a charging horse reaches a soldier
    const dx = S.vx[i], dz = S.vz[i], sp = Math.hypot(dx, dz) || 1, facing = -(Math.sin(S.face[j]) * dx + Math.cos(S.face[j]) * dz) / sp;
    S.speed[i] *= 0.72; S.stun[j] = 0.55;
    if (o.kind === SPEAR && !o.open && !o.rout && facing > 0.35 && S.speed[j] < 3) { S.vx[i] *= 0.15; S.vz[i] *= 0.15; S.speed[i] = 0; S.stun[i] = 0.5; S.stun[j] = 0; emit('brace', { x: S.x[j], z: S.z[j] }); harm(i, T.brace_damage, -dx, -dz, 'spear', o); return; }
    S.vx[i] *= 0.8; S.vz[i] *= 0.8; S.vx[j] += dx * 0.7; S.vz[j] += dz * 0.7; o.melee = r.melee = 0; if (facing < 0) o.morale -= 0.5; harm(j, T.charge_damage, dx, dz, 'horse', r);
  }
  function release(i, r, k, t) {
    const tired = 1 - 0.35 * r.tired / 100;
    if (t >= 0 && S.alive[t]) { // hand to hand
      const dx = S.x[t] - S.x[i], dz = S.z[t] - S.z[i]; if (Math.hypot(dx, dz) > k.reach + 1.1) return; const o = byId[S.reg[t]]; let d = (k.range ? 7 : k.damage) * tired;
      if (r.kind === SPEAR && o.kind === KNIGHT) d *= T.spear_vs_knight; if (r.kind === KNIGHT && o.kind === SPEAR) d *= T.knight_vs_spear;
      d *= 1 + clamp((S.y[i] - S.y[t]) * T.height_bonus * 3, -0.25, 0.4); r.melee = 0; o.melee = 0; if (rng() < 0.12) emit('blow', { x: S.x[t], z: S.z[t], y: S.y[t] }); harm(t, d, dx, dz, 'blade', r); return;
    }
    if (!k.range) return; S.rdy[i] = 0; const e = r.fireAt, mage = r.kind === MAGE, y = S.y[i] + (mage ? 3.1 : 2);
    if (e && e.men.length) { const j = e.men[rng() * e.men.length | 0], dist = Math.hypot(S.x[j] - S.x[i], S.z[j] - S.z[i]), T0 = dist / (mage ? 26 : 40), sc = mage ? 1.2 : 0.7 + dist * 0.011, a = rng() * 6.28, q = Math.sqrt(rng()) * sc; shoot(i, S.x[j] + S.vx[j] * T0 * 0.8 + Math.cos(a) * q, S.z[j] + S.vz[j] * T0 * 0.8 + Math.sin(a) * q, k.damage * tired, mage ? 'fire' : 'arrow', r, r.side, y); }
    else if (r.atCastle) { const c = r.atCastle, a = Math.atan2(S.x[i] - c.x, S.z[i] - c.z) + (rng() - 0.5) * 0.7; shoot(i, c.x + Math.sin(a) * (c.r + 1), c.z + Math.cos(a) * (c.r + 1), k.damage, mage ? 'fire' : 'arrow', r, r.side, y); if (!mage) hurtCastle(c, k.damage * 0.12, r.side); }
  }

  // ---- The rival's plan -------------------------------------------------------------------------
  // Hosts march on a timetable; raids go for villages between them. Each group walks a list of
  // places in one line of battle, and breaks off to fight what comes near.
  const groups = []; let hostNo = 0, warned = false, forming = [], raidT = opts.grand ? 60 : T.raid_first, gap = 0;
  const HOSTS = [[0, 1, 0, 1, 2, 0, 0], [0, 1, 0, 2, 3, 1, 0, 2, 0, 1], [0, 3, 1, 0, 2, 0, 1, 2, 3, 0, 1, 0, 2]];
  const enemyCount = () => regs.filter(r => r.side === 1).length;
  function sendGroup(list, places, kind) { const g = { list, places, kind, i: 0, t: 0, fight: false }; for (const r of list) { r.group = g; r.home = null; } groups.push(g); step2(g); return g; }
  function step2(g) { const p = g.places[g.i]; if (!p) return; const l = g.list.filter(r => !r.gone && !r.rout); if (!l.length) return; let x = 0, z = 0; for (const r of l) { x += r.cx; z += r.cz; } x /= l.length; z /= l.length; const face = Math.atan2(p.x - x, p.z - z); for (const e of layout(l, p.x, p.z, face, 0)) order(e.r, { t: 'move', x: e.x, z: e.z, face, files: e.files }); g.t = 0; }
  function pickFoe(r, reach) {
    let best = null, bs = 1e9; for (const o of regs) { if (o.side === r.side || o.gone || !o.men.length || o.rout) continue; if (r.side === 1 && o.side === 2 && o.home) continue; const d = Math.hypot(o.cx - r.cx, o.cz - r.cz); if (d > reach) continue; let s = d;
      if (r.kind === KNIGHT) s += o.kind === ARCHER || o.kind === MAGE ? -60 : o.kind === SPEAR ? 45 : 0; if (r.kind === ARCHER) s += o.kind === SPEAR ? -18 : o.kind === KNIGHT ? 20 : 0; if (r.kind === MAGE) s += o.open ? 25 : -o.men.length * 0.3; if (r.kind === SPEAR) s += o.kind === KNIGHT ? -25 : 0;
      if (s < bs) { bs = s; best = o; } } return best;
  }
  function think(r) { // one of the rival's or the brigands' regiments, near an enemy
    if (r.rout || r.gone) return false; const reach = r.home ? r.home.reach + (r.shotAt < 3 ? 50 : 0) : 105, o = r.order; if (o.t === 'attack' && o.target && !o.target.gone && !o.target.rout && Math.hypot(o.target.cx - r.cx, o.target.cz - r.cz) < reach + 30) { if (rng() < 0.75) return true; }
    let near = reach; if (r.kind === KNIGHT && r.group && r.group.kind === 'host' && !r.group.list.some(o => o !== r && o.kind !== KNIGHT && o.melee < 3)) near = 48; // the horse waits for the line to meet
    const e = pickFoe(r, near); if (e) { if (o.t !== 'attack' || o.target !== e) order(r, { t: 'attack', target: e }); return true; }
    if (o.t === 'attack' && !(r.group && o.target && !o.target.gone && !o.target.rout && Math.hypot(o.target.cx - r.cx, o.target.cz - r.cz) < 200)) order(r, { t: 'hold', x: r.cx, z: r.cz, face: r.face }); return false;
  }
  function rivalTick(dt) {
    if (st.result) return;
    const count = enemyCount(), c = castles[1];
    st.nextHost -= dt;
    if (!warned && st.nextHost < T.host_warning) {
      warned = true; const plan = HOSTS[Math.min(hostNo, HOSTS.length - 1)], lost = villages.filter(v => v.east && v.owner === 0).length * T.host_village_loss; let n = Math.max(3, Math.round(T.host_size + hostNo * T.host_growth - lost)); n = Math.min(n, T.enemy_regiments - count + regs.filter(r => r.side === 1 && r.spare).length);
      forming = regs.filter(r => r.side === 1 && r.spare && !r.rout); for (const r of forming) r.spare = false; for (let i = forming.length, q = 0; i < n; i++, q++) { const a = c.queue; a.push({ kind: plan[q % plan.length], t: T.host_warning * 0.8 / n }); }
      emit('horn', { side: 1, x: c.x, z: c.z, n }); st.hostSize = n;
    }
    if (st.nextHost <= 0) {
      forming.push(...regs.filter(r => r.side === 1 && r.fresh)); for (const r of forming) r.fresh = false; const l = forming.filter(r => !r.gone && !r.rout);
      const way = hostNo % 3 === 1 ? [{ x: 168, z: 34 }, { x: 62, z: 118 }, { x: -44, z: 128 }, { x: -140, z: 82 }] : hostNo % 3 === 2 ? [{ x: 170, z: -60 }, { x: 60, z: -118 }, { x: -58, z: -118 }, { x: -118, z: -104 }, { x: -190, z: -40 }] : [{ x: 190, z: -14 }, { x: 62, z: 2 }, { x: -46, z: 6 }, { x: -128, z: 20 }];
      if (l.length) sendGroup(l, [...(opts.grand && !hostNo ? [{ x: 46, z: 4 }, { x: -46, z: 6 }, { x: -128, z: 20 }] : way), { x: -214, z: 20 }], 'host'); st.hostsSent++; hostNo++; forming = []; warned = false; gap = Math.max(T.host_gap_least, T.host_gap - T.host_gap_shrink * (hostNo - 1)); st.nextHost = gap; emit('march', { side: 1, x: c.x, z: c.z });
    }
    raidT -= dt;
    if (raidT <= 0) {
      raidT = T.raid_gap; const aims = villages.filter(v => v.owner !== 1).map(v => ({ v, s: Math.hypot(v.x - c.x, v.z - c.z) + (v.owner === 0 ? -50 : 0) + rng() * 90 })).sort((a, b) => a.s - b.s);
      if (aims.length && count < T.enemy_regiments - 8) { const v = aims[0].v, big = st.t > 200 ? 1 : 0, l = []; const kinds = [[2], [0, 1], [0, 0], [2, 1], [0, 1, 2]][rng() * (big ? 5 : 3) | 0]; for (const k of kinds) { const r = muster(c, k); r.fresh = false; l.push(r); } sendGroup(l, [{ x: 200, z: c.z + (v.z - c.z) * 0.4 }, { x: v.x, z: v.z }], 'raid'); emit('raid', { side: 1, x: v.x, z: v.z, name: v.name }); }
    }
    for (let gi = groups.length - 1; gi >= 0; gi--) {
      const g = groups[gi]; g.list = g.list.filter(r => !r.gone && r.group === g); if (!g.list.length) { groups.splice(gi, 1); if (g.kind === 'host') { st.hostsBroken++; emit('hostbroken', { x: 0, z: 0 }); } continue; }
      g.t += dt; g.think = (g.think || 0) - dt; if (g.think > 0) continue; g.think = 1.1;
      let any = false; const idle = []; for (const r of g.list) if (think(r)) any = true; else idle.push(r);
      if (any) for (const r of idle) if (!r.rout && r.order.t !== 'attack' && (r.kind !== KNIGHT || g.list.some(o => o.kind !== KNIGHT && o.melee < 3))) { const e = pickFoe(r, 190); if (e) order(r, { t: 'attack', target: e }); } // the rest come up in support
      if (any) { g.fight = true; if (g.t > 150) g.t = 0; continue; }
      if (g.fight) { g.fight = false; step2(g); continue; }
      let ready = 0; for (const r of g.list) if (r.order.t === 'hold') ready++;
      if (g.sieging) { for (const r of g.list) if (r.order.t !== 'castle') order(r, { t: 'castle', side: 0 }); continue; }
      if (ready >= g.list.length * 0.8 || g.t > 75) {
        if (g.i < g.places.length - 1) { g.i++; step2(g); }
        else if (g.kind === 'host') { g.sieging = true; }
        else { const p = g.places[g.i]; for (const r of g.list) { r.home = { x: p.x, z: p.z, reach: 60 }; r.group = null; } g.list = []; }
      }
    }
    // garrisons: hold their place, and come back to it
    if ((tickNo % 30) === 0) for (const r of regs) if (r.home && !r.group && !r.rout && r.side > 0) { const away = Math.hypot(r.cx - r.home.x, r.cz - r.home.z); if (away > r.home.reach + 25) { order(r, { t: 'move', x: r.home.x, z: r.home.z, face: r.face }); r.leave = 0; } else if (!think(r) && away > 14 && r.order.t === 'hold') order(r, { t: 'move', x: r.home.x, z: r.home.z, face: r.side === 2 ? Math.PI * 1.5 : Math.PI * 1.5 }); }
    // the rallied and the leftover join the next host
    if ((tickNo % 60) === 7) for (const r of regs) if (r.side === 1 && !r.group && !r.home && !r.rout && !r.fresh && !forming.includes(r)) { r.spare = true; if (r.order.t === 'hold' && Math.hypot(r.cx - c.x, r.cz - c.z) > 80) order(r, { t: 'move', x: c.x - 60, z: c.z + (r.id % 5 - 2) * 22, face: -Math.PI / 2 }); else if (r.foeD < 80) think(r); }
  }

  // ---- The start ----------------------------------------------------------------------------------
  function garrison(side, kind, x, z, face, men, reach = 62) { const r = raise(side, kind, x, z, face, men && Math.max(4, Math.round(men * T.army_scale))); r.home = { x, z, reach }; return r; }
  const E = Math.PI / 2;
  if (opts.grand) {
    const you = [0, 0, 0, 0, 2, 2, 1, 1, 1, 3], foe = [0, 0, 0, 0, 2, 2, 1, 1, 1, 3, 3];
    for (const [side, l, x, f] of [[0, you, -62, E], [1, foe, 118, -E]]) { const rs = l.map(k => raise(side, k, x, 0, f)); for (const e of layout(rs, x, 4, f, 0)) { const r = e.r, dx = e.x - r.cx, dz = e.z - r.cz; r.x = e.x; r.z = e.z; r.order.x = e.x; r.order.z = e.z; for (const i of r.men) { S.x[i] += dx; S.z[i] += dz; S.px[i] = S.x[i]; S.pz[i] = S.z[i]; S.y[i] = S.py[i] = W.ground(S.x[i], S.z[i]); } } if (side === 1) forming = rs; }
    warned = true; st.nextHost = 8; st.hostSize = foe.length; villages[0].owner = villages[0].by = 0; villages[1].owner = villages[1].by = 0; villages[2].owner = villages[2].by = 0; for (const v of villages) v.hold = 1; hostNo = 0;
  } else {
    raise(0, ARCHER, -232, 58, E); raise(0, KNIGHT, -230, 88, E); raise(0, SPEAR, -222, 34, E);
    garrison(2, BRIGAND, -131, 88, -E, 0, 46);
    garrison(2, BRIGAND, -118, -118, -E); garrison(2, BRIGAND, -104, -108, -E, 24);
    garrison(2, BRIGAND, 74, 116, -E); garrison(2, BRIGAND, 84, 104, -E);
    garrison(1, SPEAR, 104, -108, -E); garrison(1, SPEAR, 150, 58, -E);
  }
  garrison(1, SPEAR, 216, -34, -E, 0, 80); garrison(1, ARCHER, 226, 0, -E, 0, 95); garrison(1, KNIGHT, 220, 26, -E, 0, 90);

  // ---- One tick ------------------------------------------------------------------------------------
  function tick() {
    const dt = TICK; readTune(); tickNo++; st.t += dt;
    const musterOld = regs.length;
    buildGrid();
    for (let i = 0; i < S.hi; i++) S.load[i] = S.load[i] * 0.5 | 0; // how many are after each soldier
    busy.fill(0); for (const r of regs) if (r.path.length && r.path[0].cross !== undefined) busy[r.path[0].cross]++;
    for (const r of regs) if (!r.gone) regTick(r, dt);
    for (let i = 0; i < S.hi; i++) if (S.alive[i]) soldierTick(i, dt);
    flyAll(dt);
    for (const c of castles) castleTick(c, dt);
    for (let k = musterOld; k < regs.length; k++) if (regs[k].side === 1 && !regs[k].group) regs[k].fresh = true;
    villageTick(dt); rivalTick(dt);
    let you = 0, foe = 0, all = 0;
    for (let k = regs.length - 1; k >= 0; k--) { const r = regs[k]; if (r.gone) { byId[r.id] = null; regs.splice(k, 1); continue; } all += r.men.length; if (r.side === 0) you += r.men.length; else if (r.side === 1) foe += r.men.length; }
    st.menYou = you; st.menRival = foe; st.menAll = all; st.peak = Math.max(st.peak, all); st.castleYou = castles[0].hp / castles[0].max; st.castleRival = castles[1].hp / castles[1].max;
    st.score = st.slain + st.villagesHeld * 50 + (st.result === 'won' ? 1000 : 0);
  }
  tick();
  return { S, regs, arrows, fires, fx, castles, villages, st, K, T, tick, TICK, order, layout, slotsOf, recruit, cancelRecruit, spacing, maxMen, rangeOf, byId, groups, forming: () => forming, warned: () => warned };
}
