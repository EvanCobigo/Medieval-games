// PROTOTYPE - NOT FOR PRODUCTION
// Castra's rules: the map, economy, crowds, fighting and warbands. No drawing in this file.
'use strict';
const CELL = 2, N = 120, HALF = N * CELL / 2; // 240 x 240 units, 2 units a cell
const ROME = 0, GAUL = 1;
const HOME = { x: -78, z: 70 }, LAIR = { x: 80, z: -74 };
const R2 = Math.SQRT1_2;
const PASSES = [-84, 0, 84];                     // gaps in the ridge, along it
const ROAD_NAMES = ['north-west pass', 'middle pass', 'south-east pass'];
const along = v => ({ x: v * R2, z: v * R2 });   // a point on the ridge line
const CAMPS = [{ x: -84 * R2 + 24, z: -84 * R2 - 18 }, { x: 84 * R2 + 18, z: 84 * R2 - 26 }];

// cls is what a counter looks at; beats names the class this kind does tune.counter damage to
const KINDS = {
  worker:   { name: 'Worker', cls: 'worker', r: 0.5, pop: 1, vsB: 0.2 },
  legion:   { name: 'Legionaries', cls: 'sword', r: 0.55, pop: 1, vsB: 0.55, row: 0, at: 'barracks', note: 'All-rounders. Testudo shrugs off arrows' },
  spear:    { name: 'Spearmen', cls: 'spear', beats: ['cav', 'beast'], r: 0.5, pop: 1, vsB: 0.35, row: 1, at: 'barracks', note: 'Beat cavalry. Weak to archers' },
  archer:   { name: 'Archers', cls: 'archer', beats: ['spear'], r: 0.5, pop: 1, vsB: 0.12, row: 3, at: 'barracks', shot: 'arrow', note: 'Beat spearmen. Weak to cavalry' },
  cavalry:  { name: 'Cavalry', cls: 'cav', beats: ['archer', 'siege'], r: 0.85, pop: 1, vsB: 0.3, row: 2, at: 'stable', note: 'Beat archers. Weak to spearmen' },
  onager:   { name: 'Catapult', cls: 'siege', r: 1.2, pop: 4, vsB: 4.5, row: 4, at: 'workshop', shot: 'stone', splash: 3, near: 7, note: 'Breaks buildings and packed crowds' },
  elephant: { name: 'War elephant', cls: 'beast', r: 1.7, pop: 6, vsB: 2.2, row: 1, at: 'stable', splash: 2.6, note: 'Tramples crowds. Weak to spearmen' },
  general:  { name: 'General', cls: 'sword', r: 0.9, pop: 1, vsB: 0.6, row: 2, at: 'forum', one: true, note: 'Nearby troops hit harder and heal' },
  gsword:   { name: 'Swordsmen', cls: 'sword', r: 0.52, vsB: 0.5 },
  gspear:   { name: 'Spear warriors', cls: 'spear', beats: ['cav', 'beast'], r: 0.5, vsB: 0.35 },
  garcher:  { name: 'Hunters', cls: 'archer', beats: ['spear'], r: 0.5, vsB: 0.12, shot: 'arrow' },
  gcav:     { name: 'Horsemen', cls: 'cav', beats: ['archer', 'siege'], r: 0.85, vsB: 0.3 },
  ram:      { name: 'Battering ram', cls: 'siege', r: 1.3, vsB: 3.5, onlyB: true },
  chief:    { name: 'Chieftain', cls: 'sword', r: 0.9, vsB: 1, splash: 1.8 },
};
const TRAIN = ['worker', 'legion', 'spear', 'archer', 'cavalry', 'onager', 'elephant', 'general'];
const BUILD = {
  forum:    { name: 'Forum', w: 5, h: 5, tall: 8, drop: true, shoots: true },
  farm:     { name: 'Farm', w: 4, h: 4, tall: 1, open: true, note: 'Endless grain for a few workers' },
  house:    { name: 'House', w: 2, h: 2, tall: 4, note: 'Room for more people' },
  store:    { name: 'Storehouse', w: 2, h: 2, tall: 4, drop: true, note: 'Workers drop goods here' },
  barracks: { name: 'Barracks', w: 4, h: 3, tall: 5, note: 'Legionaries, spearmen, archers' },
  stable:   { name: 'Stable', w: 4, h: 3, tall: 4, note: 'Cavalry and war elephants' },
  workshop: { name: 'Workshop', w: 3, h: 3, tall: 5, note: 'Catapults' },
  tower:    { name: 'Tower', w: 1, h: 1, tall: 8, shoots: true, note: 'Shoots at Gauls in reach' },
  wall:     { name: 'Wall', w: 1, h: 1, tall: 3, wall: true, note: 'Drag a line; long lines get a gate' },
  gate:     { name: 'Gate', w: 1, h: 1, tall: 4, wall: true, gate: true },
  hall:     { name: 'Gallic stronghold', w: 6, h: 5, tall: 9, shoots: true },
  camp:     { name: 'Gallic camp', w: 3, h: 3, tall: 5 },
  hut:      { name: 'Hut', w: 2, h: 2, tall: 4 },
  gtower:   { name: 'Watchtower', w: 1, h: 1, tall: 7, shoots: true },
  palisade: { name: 'Palisade', w: 1, h: 1, tall: 3, wall: true },
};
const BUILDABLE = ['farm', 'house', 'store', 'barracks', 'stable', 'workshop', 'tower', 'wall'];
const RES = ['grain', 'wood', 'stone'];

let S = null; // the world; window.game.state is a small summary of it
let DEF = {};
function readTune() { // the numbers in config.js, read into flat tables; again whenever a slider moves
  DEF = {};
  for (const k in KINDS) {
    DEF[k] = { hp: tune[k + '_hp'], dmg: tune[k + '_dmg'], cd: tune[k + '_cd'], range: tune[k + '_range'], speed: tune[k + '_speed'] };
  }
  for (const k of ['aggro', 'leash', 'counter', 'testudo_speed', 'testudo_arrows', 'testudo_damage', 'general_range', 'general_bonus', 'general_heal']) DEF[k] = tune[k];
}
addEventListener('tune', readTune);

const cellOf = v => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
const mid = c => c * CELL - HALF + CELL / 2;
const idx = (cx, cz) => cz * N + cx;
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const clampMap = v => Math.max(-HALF + 3, Math.min(HALF - 3, v));

// ---- World ------------------------------------------------------------------------------
function newWorld() {
  readTune();
  S = {
    t: 0, n: 0, units: [], corpses: [], shots: [], buildings: [], nodes: [], rocks: [],
    solid: new Int32Array(N * N),        // 0 free, -1 rock, -2 a node, else building id
    occ: new Uint8Array(N * N),          // nothing may be built here
    byId: new Map(), nodeAt: new Map(), id: 1,
    res: { grain: tune.start_grain, wood: tune.start_wood, stone: tune.start_stone },
    fields: new Map(), budget: 0, fx: [], alerts: [], msg: [],
    rally: { x: HOME.x + 17, z: HOME.z - 14 }, wave: 0, waveT: tune.wave_first, next: null, guardT: 0,
    kills: 0, lost: 0, wavesHeld: 0, camps: 2, over: '', scouted: false, warned: false,
    heads: new Int32Array(60 * 60), link: [], pop: 0, cap: 0, gauls: 0, soldiers: 0, jobs: { grain: 0, wood: 0, stone: 0 },
    did: { farm: 0, barracks: 0, squad: 0 }, lastAlert: -99, shortT: -99,
  };
  makeMap();
  S.forum = addBuilding('forum', ROME, cellOf(HOME.x) - 2, cellOf(HOME.z) - 2, true);
  buildGauls();
  const jobs = ['wood', 'wood', 'grain', 'grain', 'stone', 'wood', 'grain', 'wood', 'grain', 'stone'];
  for (let i = 0; i < tune.start_workers; i++) {
    const a = i / tune.start_workers * 6.283;
    const u = addUnit('worker', ROME, HOME.x + Math.cos(a) * 8, HOME.z + Math.sin(a) * 8);
    u.job = jobs[i % jobs.length];
  }
  for (let q = 0; q < tune.start_squads; q++) for (let i = 0; i < tune.legion_squad; i++) {
    addUnit('legion', ROME, S.rally.x + (i % 5) * 1.3 - 2.6, S.rally.z + Math.floor(i / 5) * 1.4 + q * 3);
  }
  S.next = planWave(0);
  count();
}

function rock(cx, cz, big) {
  if (cx < 0 || cz < 0 || cx >= N || cz >= N) return;
  const i = idx(cx, cz); if (S.solid[i]) return;
  S.solid[i] = -1; S.occ[i] = 1;
  S.rocks.push({ x: mid(cx) + (rng() - 0.5), z: mid(cz) + (rng() - 0.5), s: (big ? 1.5 : 0.9) + rng() * 1.1, a: rng() * 6.28, h: (big ? 1.2 : 0.7) + rng() * 1.3 });
}
function node(kind, x, z, type) {
  const cx = cellOf(x), cz = cellOf(z), i = idx(cx, cz);
  if (S.solid[i] || S.occ[i]) return;
  const amount = kind === 'wood' ? tune.tree_wood : kind === 'stone' ? tune.rock_stone : tune.wheat_grain;
  const nd = { kind, type, x: mid(cx) + (kind === 'wood' ? (rng() - 0.5) * 0.9 : 0), z: mid(cz) + (kind === 'wood' ? (rng() - 0.5) * 0.9 : 0), cx, cz, left: amount, full: amount, w: 0, max: kind === 'wood' ? 2 : 6, s: 0.8 + rng() * 0.5, a: rng() * 6.28 };
  if (type !== 'wheat') S.solid[i] = -2;
  S.occ[i] = 1; S.nodes.push(nd); S.nodeAt.set(i, nd);
}
function makeMap() {
  // The ridge between Rome and the Gauls, with three passes.
  for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
    const x = mid(cx), z = mid(cz), u = (x - z) * R2, v = (x + z) * R2;
    const gap = Math.min(...PASSES.map((p, i) => Math.abs(v - p) - (i === 1 ? 11 : 9)));
    const thick = 5 + 3 * Math.sin(v * 0.13) + 2 * Math.sin(v * 0.31 + 1);
    if (Math.abs(u + 4 * Math.sin(v * 0.05)) < thick && gap > 0) rock(cx, cz, true);
  }
  const grove = (x, z, n, spread) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.28, d = Math.sqrt(rng()) * spread;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (Math.abs(px) > HALF - 3 || Math.abs(pz) > HALF - 3) continue;
      if (dist(px, pz, HOME.x, HOME.z) < 13 || dist(px, pz, LAIR.x, LAIR.z) < 30) continue;
      node('wood', px, pz, rng() < 0.55 ? 'olive' : rng() < 0.6 ? 'pine' : 'cypress');
    }
  };
  const rocks = (x, z, n) => { for (let i = 0; i < n; i++) node('stone', x + (i % 3) * 4 - 4, z + Math.floor(i / 3) * 4 + (i % 2) * 2, 'marble'); };
  const wheat = (x, z, n) => { for (let i = 0; i < n; i++) node('grain', x + (i % 2) * 4, z + Math.floor(i / 2) * 4, 'wheat'); };
  // Home: enough to begin, not enough to finish.
  grove(HOME.x - 20, HOME.z - 14, 34, 9); grove(HOME.x + 4, HOME.z + 26, 30, 9); rocks(HOME.x + 18, HOME.z + 12, 3); wheat(HOME.x - 16, HOME.z + 9, 4);
  // Out in the field: worth walking to.
  grove(-94, 14, 44, 13); grove(-20, 98, 44, 13); rocks(-60, 18, 5); rocks(-22, 70, 5); wheat(-34, 46, 4);
  grove(-100, -40, 40, 13); grove(40, 104, 40, 12); rocks(-88, -14, 5); rocks(10, 104, 5);
  // Beyond the ridge.
  grove(20, -58, 40, 12); grove(62, 10, 40, 12); grove(-20, -100, 40, 13); grove(104, 40, 40, 13); rocks(30, -26, 6); rocks(-6, -78, 5); rocks(84, 22, 5);
  // Lone trees, off the roads.
  for (let i = 0; i < 70; i++) {
    const x = (rng() - 0.5) * 230, z = (rng() - 0.5) * 230, v = (x + z) * R2;
    if (dist(x, z, HOME.x, HOME.z) < 26 || dist(x, z, LAIR.x, LAIR.z) < 34 || PASSES.some(p => Math.abs(v - p) < 14)) continue;
    if (CAMPS.some(c => dist(x, z, c.x, c.z) < 12) || S.nodes.some(n => n.kind !== 'wood' && dist(x, z, n.x, n.z) < 7)) continue;
    node('wood', x, z, rng() < 0.6 ? 'olive' : 'cypress');
  }
}
function buildGauls() {
  const lx = cellOf(LAIR.x), lz = cellOf(LAIR.z);
  clearArea(lx, lz, 13);
  S.hall = addBuilding('hall', GAUL, lx - 3, lz - 2, true);
  for (const [a, b] of [[-8, -3], [-7, 3], [5, -7], [-2, -8], [5, 5], [-3, 6]]) addBuilding('hut', GAUL, lx + a, lz + b, true);
  const r = 11;
  for (let i = -r; i <= r; i++) for (const [cx, cz] of [[lx + i, lz - r], [lx + i, lz + r], [lx - r, lz + i], [lx + r, lz + i]]) {
    if ((cz === lz + r && Math.abs(i + 3) <= 2) || (cx === lx - r && Math.abs(i - 3) <= 2)) continue; // two gateways
    if (canPut('palisade', cx, cz, true)) addBuilding('palisade', GAUL, cx, cz, true);
  }
  for (const [a, b] of [[-7, r - 1], [1, r - 1], [-r + 1, 0], [-r + 1, 6]]) if (canPut('gtower', lx + a, lz + b, true)) addBuilding('gtower', GAUL, lx + a, lz + b, true);
  for (let i = 0; i < tune.guard_hall; i++) guard(LAIR.x - 13 + rng() * 9, LAIR.z + 12 + rng() * 8);
  for (const c of CAMPS) {
    clearArea(cellOf(c.x), cellOf(c.z), 5);
    addBuilding('camp', GAUL, cellOf(c.x) - 1, cellOf(c.z) - 1, true);
    addBuilding('gtower', GAUL, cellOf(c.x) - 3, cellOf(c.z) + 2, true);
    for (let i = 0; i < tune.guard_camp; i++) guard(c.x - 6 + rng() * 8, c.z + 6 + rng() * 3);
  }
}
function clearArea(cx, cz, r) {
  for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) {
    if (x < 0 || z < 0 || x >= N || z >= N) continue;
    const i = idx(x, z); if (S.solid[i] > 0) continue;
    if (S.nodeAt.has(i)) { const nd = S.nodeAt.get(i); S.nodes.splice(S.nodes.indexOf(nd), 1); S.nodeAt.delete(i); }
    S.solid[i] = 0; S.occ[i] = 0;
  }
  S.rocks = S.rocks.filter(q => Math.abs(cellOf(q.x) - cx) > r || Math.abs(cellOf(q.z) - cz) > r);
}
function guard(x, z) {
  const r = rng(), u = addUnit(r < 0.5 ? 'gsword' : r < 0.75 ? 'gspear' : 'garcher', GAUL, x, z);
  u.guard = true; return u;
}

// ---- Buildings --------------------------------------------------------------------------
function canPut(type, cx, cz, free) {
  const d = BUILD[type];
  for (let z = cz; z < cz + d.h; z++) for (let x = cx; x < cx + d.w; x++) {
    if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1 || S.occ[idx(x, z)] || S.solid[idx(x, z)]) return false;
  }
  if (free) return true;
  const px = mid(cx), pz = mid(cz);
  return !S.buildings.some(b => b.team === GAUL && dist(px, pz, b.x, b.z) < 20);
}
function addBuilding(type, team, cx, cz, done) {
  const d = BUILD[type], hp = tune[type + '_bhp'];
  const b = { id: S.id++, type, d, team, cx, cz, x: cx * CELL - HALF + d.w, z: cz * CELL - HALF + d.h, hw: d.w, hh: d.h,
    hp: done ? hp : hp * 0.1, max: hp, done: !!done, prog: done ? 1 : 0, queue: [], qT: 0, cd: rng(), hitT: -9, node: null, axis: 0, dead: false };
  for (let z = cz; z < cz + d.h; z++) for (let x = cx; x < cx + d.w; x++) { S.occ[idx(x, z)] = 1; if (!d.open) S.solid[idx(x, z)] = b.id; }
  S.buildings.push(b); S.byId.set(b.id, b); S.fields.clear();
  if (type === 'farm' && done) openFarm(b);
  return b;
}
function openFarm(b) { b.node = { kind: 'grain', type: 'farm', x: b.x, z: b.z, cx: b.cx + 1, cz: b.cz + 1, left: Infinity, w: 0, max: tune.farm_slots, farm: b }; S.nodes.push(b.node); }
function finish(b) {
  b.done = true; b.prog = 1;
  if (b.type === 'farm') { openFarm(b); for (const u of S.units.filter(w => w.job === 'grain' && !(w.node && w.node.farm)).slice(0, tune.farm_slots)) setNode(u, b.node); }
  S.fx.push({ k: 'built', x: b.x, z: b.z });
}
function razeBuilding(b) {
  if (b.dead) return;
  b.dead = true; S.byId.delete(b.id); S.buildings.splice(S.buildings.indexOf(b), 1);
  for (let z = b.cz; z < b.cz + b.d.h; z++) for (let x = b.cx; x < b.cx + b.d.w; x++) { S.occ[idx(x, z)] = 0; S.solid[idx(x, z)] = 0; }
  if (b.node) { b.node.left = 0; S.nodes.splice(S.nodes.indexOf(b.node), 1); }
  S.fields.clear();
  S.fx.push({ k: 'raze', x: b.x, z: b.z, s: b.d.w });
  if (b.type === 'camp') {
    S.camps--; for (const r of RES) S.res[r] += tune.camp_loot;
    say(`A Gallic camp burns. You take ${tune.camp_loot} grain, wood and stone, and their warbands shrink.`, 'good');
    S.next = planWave(S.wave);
  }
  if (b === S.hall) S.over = 'win';
  if (b === S.forum) S.over = 'lose';
}
const costOf = type => ({ grain: 0, wood: tune[type + '_bwood'], stone: tune[type + '_bstone'] });
const priceOf = kind => ({ grain: tune[kind + '_grain'], wood: tune[kind + '_wood'], stone: tune[kind + '_stone'] });
const canPay = (c, n = 1) => RES.every(r => S.res[r] >= c[r] * n);
function pay(c, n = 1) { for (const r of RES) S.res[r] -= c[r] * n; }
function short(c) { return RES.filter(r => S.res[r] < c[r]).join(' and '); }

/** Place a building and send the nearest workers. Returns a reason when it cannot. */
function placeBuilding(type, cx, cz) {
  const c = costOf(type);
  if (!canPut(type, cx, cz)) return 'No room there';
  if (!canPay(c)) return 'Not enough ' + short(c);
  pay(c);
  const b = addBuilding(type, ROME, cx, cz, false);
  if (type in S.did) S.did[type]++;
  sendBuilders(b, 3);
  return '';
}
function sendBuilders(b, n) {
  const free = S.units.filter(u => u.kind === 'worker' && !u.site).sort((p, q) => dist(p.x, p.z, b.x, b.z) - dist(q.x, q.z, b.x, b.z));
  for (const u of free.slice(0, n)) { u.site = b; }
}
function wallLine(ax, az, bx, bz) { // cells joined side to side, so nothing slips between
  const out = [[ax, az]]; let x = ax, z = az;
  while ((x !== bx || z !== bz) && out.length < 60) {
    const dx = bx - x, dz = bz - z;
    if (Math.abs(dx) * Math.abs(bz - az) >= Math.abs(dz) * Math.abs(bx - ax) && dx) x += Math.sign(dx); else if (dz) z += Math.sign(dz); else x += Math.sign(dx);
    out.push([x, z]);
  }
  return out;
}
function placeWall(cells) {
  const ok = cells.filter(([x, z]) => canPut('wall', x, z)), c = costOf('wall');
  if (!ok.length) return 'No room there';
  if (!canPay(c)) return 'Not enough stone';
  const m = Math.floor(ok.length / 2); let first = null, placed = 0;
  ok.forEach(([x, z], i) => {
    if (!canPay(c)) return;
    pay(c);
    const gate = ok.length >= 6 && Math.abs(i - m) <= 1;
    const b = addBuilding(gate ? 'gate' : 'wall', ROME, x, z, false);
    const p = ok[Math.max(0, i - 1)], q = ok[Math.min(ok.length - 1, i + 1)];
    b.axis = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]) ? 1 : 0;
    first = first || b; placed++;
  });
  if (first) sendBuilders(first, 4);
  return placed < ok.length ? 'Ran out of stone for the whole wall' : '';
}

/** Queue a squad at the right building with the shortest queue. */
function train(kind) {
  const at = kind === 'worker' ? 'forum' : KINDS[kind].at;
  const spots = S.buildings.filter(b => b.team === ROME && b.type === at && b.done);
  if (!spots.length) return `Build a ${BUILD[at].name.toLowerCase()} first`;
  if (KINDS[kind].one && (S.units.some(u => u.kind === kind) || S.buildings.some(b => b.queue.includes(kind)))) return 'You already have a general';
  const c = priceOf(kind); if (!canPay(c)) return 'Not enough ' + short(c);
  const b = spots.sort((p, q) => p.queue.length - q.queue.length)[0];
  if (b.queue.length >= 8) return 'That queue is full';
  pay(c); b.queue.push(kind); if (kind !== 'worker') S.did.squad++;
  return '';
}
function untrain(kind) {
  const b = S.buildings.filter(q => q.queue.includes(kind)).sort((p, q) => q.queue.length - p.queue.length)[0];
  if (!b) return;
  const i = b.queue.lastIndexOf(kind); b.queue.splice(i, 1); if (i === 0) b.qT = 0;
  const c = priceOf(kind); for (const r of RES) S.res[r] += c[r];
}
function stepBuildings(dt) {
  for (const b of S.buildings) {
    if (b.queue.length) {
      const kind = b.queue[0], n = tune[kind + '_squad'], need = n * KINDS[kind].pop;
      if (S.pop + need > S.cap) { b.stuck = true; }
      else {
        b.stuck = false; b.qT += dt;
        if (b.qT >= tune[kind + '_train']) { b.qT = 0; b.queue.shift(); spawnSquad(kind, n, b); count(); }
      }
    }
    if (b.d.shoots && b.done) {
      b.cd -= dt;
      if (b.cd <= 0) {
        const t = nearestFoe(b.x, b.z, b.team, tune.tower_range + b.hw * 0.5, null);
        if (t) {
          b.cd = tune.tower_cd;
          const big = b.type === 'forum' || b.type === 'hall';
          for (let i = 0; i < (big ? 2 : 1); i++) shoot('arrow', b, t, big ? tune.forum_dmg : tune.tower_dmg, b.d.tall, 'tower', b.team, (rng() - 0.5) * 1.5 * i);
        } else b.cd = 0.25;
      }
    }
  }
}
function spawnSquad(kind, n, b) {
  const made = [], z = b.z + b.hh + 1.2;
  for (let i = 0; i < n; i++) made.push(addUnit(kind, ROME, b.x + ((i % 5) - 2) * 1.1, z + Math.floor(i / 5) * 1.1));
  if (kind === 'worker') for (const u of made) u.job = RES.slice().sort((p, q) => S.jobs[p] - S.jobs[q]).find(r => findNode(u, r)) || 'wood';
  else order(made, 'march', S.rally.x + (rng() - 0.5) * 5, S.rally.z + (rng() - 0.5) * 5);
  S.fx.push({ k: 'trained', x: b.x, z: b.z, kind });
}

// ---- Units ------------------------------------------------------------------------------
function addUnit(kind, team, x, z) {
  const k = KINDS[kind], hp = DEF[kind].hp;
  const u = { id: S.id++, kind, k, team, x, z, px: x, pz: z, yaw: team ? -2.4 : 0.8, pyaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, hp, max: hp, order: 'idle', ox: x, oz: z, gx: x, gz: z, spd: 0,
    target: null, forced: false, cd: rng() * 0.5, walk: rng() * 6, moving: 0, atk: 0, hurt: 0, dx: 0, dz: 0, aimT: 0, stuck: 0, noRay: 0, lane: (rng() - 0.5) * 2, test: false, buff: false, dead: false,
    job: null, node: null, carry: 0, carryKind: '', site: null, road: null, guard: false, raid: false };
  S.units.push(u); return u;
}
function hurtUnit(u, d, from, how) {
  if (u.dead) return;
  if (how === 'arrow' && u.test) d *= DEF.testudo_arrows;
  u.hp -= d; u.hurt = 0.15;
  if (u.team === ROME) alertAt(u.x, u.z);
  if (from && !from.d && !u.target && u.kind !== 'worker' && u.order !== 'run' && !u.k.onlyB && !from.dead) u.target = from;
  if (u.hp > 0) return;
  u.dead = true; setNode(u, null);
  S.corpses.push({ kind: u.kind, x: u.x, z: u.z, yaw: u.yaw, t: 0, side: rng() < 0.5 ? 1 : -1, test: u.test });
  if (S.corpses.length > 160) S.corpses.shift();
  S.fx.push({ k: 'die', x: u.x, z: u.z, kind: u.kind });
  if (u.team === GAUL) S.kills++; else S.lost++;
}
function hurtBuilding(b, d) {
  if (b.dead) return;
  b.hp -= d; b.hitT = S.t;
  if (b.team === ROME) alertAt(b.x, b.z);
  if (b.hp <= 0) razeBuilding(b);
}
function alertAt(x, z) {
  if (S.t - S.lastAlert < 9) return;
  S.lastAlert = S.t; S.alerts.push({ x, z, t: S.t }); if (S.alerts.length > 6) S.alerts.shift();
  S.fx.push({ k: 'alert', x, z });
}
function say(text, tone = '') { S.msg.push({ text, tone, t: S.t }); if (S.msg.length > 5) S.msg.shift(); S.fx.push({ k: 'say', tone }); }

/** Send units somewhere in loose rows: shields in front, archers and engines behind. */
function order(units, how, x, z, target) {
  units = units.filter(u => !u.dead); if (!units.length) return;
  x = clampMap(x); z = clampMap(z);
  let cx = 0, cz = 0; for (const u of units) { cx += u.x; cz += u.z; } cx /= units.length; cz /= units.length;
  let fx = x - cx, fz = z - cz; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const slow = Math.min(...units.map(u => DEF[u.kind].speed));
  const rows = units.slice().sort((p, q) => (p.k.row || 0) - (q.k.row || 0) || p.id - q.id);
  const across = Math.max(4, Math.ceil(Math.sqrt(units.length * 2.4)));
  let row = 0, col = 0, back = 0, deep = 0;
  for (const u of rows) {
    const gap = u.k.r * 2.35; if (gap > 1.6 && col === 0) deep = gap;
    if (col >= (gap > 1.6 ? Math.max(2, across / (gap / 1.3)) : across)) { col = 0; row++; back += Math.max(1.35, deep); deep = gap; }
    deep = Math.max(deep, gap);
    const side = (col % 2 ? 1 : -1) * Math.ceil(col / 2) * gap; col++;
    let sx = x - fz * side - fx * back, sz = z + fx * side - fz * back;
    [sx, sz] = nearFree(clampMap(sx), clampMap(sz), u.team);
    u.order = how; u.ox = sx; u.oz = sz; u.gx = x; u.gz = z; u.aimT = 0; u.stuck = 0; u.noRay = 0;
    u.target = target || null; u.forced = !!target; u.spd = how === 'march' && !target ? slow : 0;
    if (u.kind === 'worker') { u.site = null; setNode(u, null); u.job = null; }
  }
}
function nearFree(x, z, team) {
  let cx = cellOf(x), cz = cellOf(z);
  if (!blocked(team, idx(cx, cz))) return [x, z];
  for (let r = 1; r < 14; r++) for (let a = -r; a <= r; a++) for (const [p, q] of [[cx + a, cz - r], [cx + a, cz + r], [cx - r, cz + a], [cx + r, cz + a]]) {
    if (p > 0 && q > 0 && p < N - 1 && q < N - 1 && !blocked(team, idx(p, q))) return [mid(p), mid(q)];
  }
  return [x, z];
}
function blocked(team, i) {
  const s = S.solid[i]; if (!s) return false; if (s < 0) return true;
  const b = S.byId.get(s); return !(b && b.d.gate && b.team === team);
}
function clearWalk(team, x0, z0, x1, z1, goal) { // can a unit walk straight there?
  const l = dist(x0, z0, x1, z1), n = Math.ceil(l / 1.1);
  for (let i = 1; i <= n; i++) {
    const c = idx(cellOf(x0 + (x1 - x0) * i / n), cellOf(z0 + (z1 - z0) * i / n));
    if (S.solid[c] && blocked(team, c)) return !!goal && S.solid[c] === goal;
  }
  return true;
}

function behindRock(x0, z0, x1, z1) {
  const n = Math.ceil(dist(x0, z0, x1, z1) / 1.1);
  for (let i = 1; i <= n; i++) if (S.solid[idx(cellOf(x0 + (x1 - x0) * i / n), cellOf(z0 + (z1 - z0) * i / n))] === -1) return true;
  return false;
}

// A flow field: steps from every cell to one goal, shared by everyone going there.
const buckets = Array.from({ length: 512 }, () => []);
const NB = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
function field(team, key, goals) {
  key = team + ':' + key;
  let f = S.fields.get(key);
  if (f) { S.fields.delete(key); S.fields.set(key, f); return f; }
  if (S.budget <= 0) return null;
  S.budget--;
  f = new Int32Array(N * N).fill(1e9);
  // The price of a cell: -1 shut; enemy buildings can be hacked through, at a price.
  const price = new Int16Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const s = S.solid[i]; if (!s) continue;
    if (s < 0) { price[i] = -1; continue; }
    const b = S.byId.get(s); price[i] = b.team !== team ? 260 : b.d.gate ? 0 : -1;
  }
  let left = 0; for (const g of goals) { f[g] = 0; buckets[0].push(g); left++; }
  for (let d = 0; left > 0; d++) {
    const q = buckets[d & 511];
    while (q.length) {
      const i = q.pop(); left--; if (f[i] !== d) continue;
      const cx = i % N, cz = (i / N) | 0;
      for (const [ax, az, c] of NB) {
        const x = cx + ax, z = cz + az; if (x < 0 || z < 0 || x >= N || z >= N) continue;
        const j = z * N + x; if (price[j] < 0) continue;
        if (c === 14 && (price[cz * N + x] || price[z * N + cx])) continue;
        const nd = d + c + price[j];
        if (nd < f[j]) { f[j] = nd; buckets[nd & 511].push(j); left++; }
      }
    }
  }
  S.fields.set(key, f);
  if (S.fields.size > 90) S.fields.delete(S.fields.keys().next().value);
  return f;
}
function goalsOf(b) { const g = []; for (let z = b.cz; z < b.cz + b.d.h; z++) for (let x = b.cx; x < b.cx + b.d.w; x++) g.push(idx(x, z)); return g; }

/** Point u's heading at (tx, tz): straight when the way is clear, by the field when it is not. */
function steer(u, tx, tz, b, gx = tx, gz = tz) {
  if (u.aimT > 0) { u.aimT--; return; }
  u.aimT = 5;
  if (u.noRay <= 0 && clearWalk(u.team, u.x, u.z, tx, tz, b ? b.id : 0)) return head(u, tx, tz);
  const gc = idx(cellOf(gx), cellOf(gz));
  const f = field(u.team, b ? 'b' + b.id : gc, b ? goalsOf(b) : [gc]);
  if (!f) { u.aimT = 1; return u.dx || u.dz ? undefined : head(u, tx, tz); }
  let cx = cellOf(u.x), cz = cellOf(u.z), ax = tx, az = tz;
  for (let s = 0; s < 4; s++) {
    let best = f[idx(cx, cz)], bx = -1, bz = -1;
    for (const [px, pz, c] of NB) {
      const x = cx + px, z = cz + pz; if (x < 0 || z < 0 || x >= N || z >= N) continue;
      const v = f[idx(x, z)]; if (v >= best) continue;
      if (c === 14 && (S.solid[idx(x, cz)] || S.solid[idx(cx, z)])) continue;
      best = v; bx = x; bz = z;
    }
    if (bx < 0) break;
    const hold = S.solid[idx(bx, bz)];
    if (hold > 0 && blocked(u.team, idx(bx, bz))) { // something of theirs is in the way: cut through it
      const w = S.byId.get(hold);
      if (s === 0 && w && w.team !== u.team && u.kind !== 'worker' && u.order !== 'run') { u.target = w; u.forced = false; }
      if (s === 0) { ax = mid(bx); az = mid(bz); }
      break;
    }
    if (s > 0 && !clearWalk(u.team, u.x, u.z, mid(bx), mid(bz))) break;
    cx = bx; cz = bz; ax = mid(cx); az = mid(cz);
  }
  const l = dist(ax, az, u.x, u.z);
  if (l > 3) { const ox = -(az - u.z) / l * u.lane, oz = (ax - u.x) / l * u.lane; if (clearWalk(u.team, u.x, u.z, ax + ox, az + oz)) { ax += ox; az += oz; } }
  head(u, ax, az);
}
function head(u, x, z) { const l = dist(x, z, u.x, u.z); if (l < 0.05) { u.dx = u.dz = 0; return; } u.dx = (x - u.x) / l; u.dz = (z - u.z) / l; }

const hashC = v => Math.max(0, Math.min(59, Math.floor((v + HALF) / 4)));
function buildHash() {
  S.heads.fill(-1);
  for (let i = 0; i < S.units.length; i++) { const u = S.units[i], h = hashC(u.z) * 60 + hashC(u.x); S.link[i] = S.heads[h]; S.heads[h] = i; }
}
function around(x, z, r, fn) {
  const x0 = hashC(x - r), x1 = hashC(x + r), z0 = hashC(z - r), z1 = hashC(z + r);
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) for (let i = S.heads[cz * 60 + cx]; i >= 0; i = S.link[i]) fn(S.units[i]);
}
function nearestFoe(x, z, team, r, u) {
  let best = null, bs = 1e9;
  around(x, z, r, o => {
    if (o.team === team || o.dead) return;
    const d = dist(x, z, o.x, o.z); if (d > r) return;
    let s = d; if (o.kind === 'worker') s += 5;
    if (u) {
      if (u.k.beats && u.k.beats.includes(o.k.cls)) s -= 4;
      if (u.k.near && d < u.k.near) return;
      if (!u.k.shot && s < bs && !clearWalk(team, x, z, o.x, o.z)) { if (behindRock(x, z, o.x, o.z)) return; s += 6; } // round a house, never round the ridge
    }
    if (s < bs) { bs = s; best = o; }
  });
  return best;
}
const rectDist = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hw), Math.max(0, Math.abs(z - b.z) - b.hh));
function nearestBuilding(u, r, walls) {
  let best = null, bs = r;
  for (const b of S.buildings) {
    if (b.team === u.team || (b.d.wall && !walls)) continue;
    let d = rectDist(b, u.x, u.z); if (b.d.shoots) d -= 2;
    if (d < bs && (u.k.shot || clearWalk(u.team, u.x, u.z, b.x, b.z, b.id))) { bs = d; best = b; }
  }
  return best;
}
function think(u) { // a few times a second: is there something to fight?
  if (u.kind === 'worker' || u.order === 'run' || u.forced) return;
  const reach = Math.max(DEF.aggro, DEF[u.kind].range + 2);
  let t = u.k.onlyB ? null : nearestFoe(u.x, u.z, u.team, reach, u);
  if (!t) t = nearestBuilding(u, u.team === GAUL && !u.guard ? 16 : u.k.shot ? DEF[u.kind].range : 9);
  if (t && u.order === 'idle' && dist(t.x, t.z, u.ox, u.oz) > DEF.leash + (t.d ? t.hw : 0)) t = null;
  if (t || !(u.target && u.target.d && !u.target.dead)) u.target = t; // keep hacking at a wall in the way
}

function strike(u, t) {
  const q = DEF[u.kind]; let d = q.dmg;
  if (u.test) d *= DEF.testudo_damage; if (u.buff) d *= DEF.general_bonus;
  u.cd = q.cd * (0.92 + rng() * 0.16); u.atk = 1;
  if (u.k.shot) { shoot(u.k.shot, u, t, d, u.k.shot === 'stone' ? 2.4 : 1.5, u.kind, u.team, 0); return; }
  S.fx.push({ k: u.k.splash ? 'smash' : 'hit', x: t.x, z: t.z });
  if (t.d) { hurtBuilding(t, d * u.k.vsB); if (!u.k.splash) return; }
  if (u.k.splash) { blast(u.x + Math.sin(u.yaw) * 1.8, u.z + Math.cos(u.yaw) * 1.8, u.k.splash, d, u, 5); return; }
  hurtUnit(t, d * (u.k.beats && u.k.beats.includes(t.k.cls) ? DEF.counter : 1), u, 'blow');
}
function blast(x, z, r, d, from, push) {
  around(x, z, r + 1.5, o => {
    if (o.team === from.team || o.dead) return;
    const l = dist(x, z, o.x, o.z); if (l > r + o.k.r) return;
    if (o.k.r < 1.2) { o.kx += (o.x - x) / (l || 1) * push; o.kz += (o.z - z) / (l || 1) * push; }
    hurtUnit(o, d * (1 - 0.5 * l / (r + o.k.r)), from.dead ? null : from, 'blow');
  });
}
function shoot(type, from, t, dmg, y, kind, team, off) {
  const d = dist(from.x, from.z, t.x, t.z), v = type === 'stone' ? 17 : 30, T = Math.max(0.15, d / v);
  // aim a little ahead; stones land where they were thrown, so a crowd can step out of the way
  const lead = type === 'stone' ? 0.3 : 1, tx = t.x + (t.vx || 0) * T * lead + off, tz = t.z + (t.vz || 0) * T * lead + off;
  S.shots.push({ type, x: from.x, z: from.z, y, x0: from.x, z0: from.z, x1: tx, z1: tz, y1: t.d ? t.d.tall * 0.4 : 1, t: 0, T, h: d * (type === 'stone' ? 0.32 : 0.13), dmg, target: t, kind, team, from });
  S.fx.push({ k: type, x: from.x, z: from.z });
}
function stepShots(dt) {
  let n = 0;
  for (const s of S.shots) {
    s.t += dt; const a = Math.min(1, s.t / s.T);
    s.x = s.x0 + (s.x1 - s.x0) * a; s.z = s.z0 + (s.z1 - s.z0) * a;
    if (a < 1) { S.shots[n++] = s; continue; }
    const t = s.target, k = KINDS[s.kind];
    if (s.type === 'stone') {
      blast(s.x1, s.z1, k.splash, s.dmg, s.from, 6); S.fx.push({ k: 'smash', x: s.x1, z: s.z1 });
      if (t.d) hurtBuilding(t, s.dmg * k.vsB);
    } else if (t.d) hurtBuilding(t, s.dmg * (k ? k.vsB : 0.2));
    else if (!t.dead) hurtUnit(t, s.dmg * (k && k.beats && k.beats.includes(t.k.cls) ? DEF.counter : 1), s.from, 'arrow');
  }
  S.shots.length = n;
}

function stepUnit(u, dt) {
  const q = DEF[u.kind]; u.px = u.x; u.pz = u.z; u.pyaw = u.yaw;
  u.cd -= dt; u.atk = Math.max(0, u.atk - dt * 3); u.hurt = Math.max(0, u.hurt - dt); u.noRay -= dt;
  let speed = q.speed, go = false, face = null;
  if (u.kind === 'worker') go = stepWorker(u, dt);
  else {
    if ((u.id + S.n) % 14 === 0) think(u);
    let t = u.target;
    if (t && t.dead) { t = u.target = null; if (u.forced) { u.forced = false; u.order = 'idle'; u.ox = u.x; u.oz = u.z; } u.aimT = 0; }
    if (t) {
      const d = t.d ? rectDist(t, u.x, u.z) : dist(u.x, u.z, t.x, t.z) - t.k.r - u.k.r * 0.5;
      if (d <= q.range && !(u.k.near && d < u.k.near && !t.d)) {
        face = t; if (u.cd <= 0) strike(u, t);
      } else if (u.order === 'idle' && !u.forced && dist(u.x, u.z, u.ox, u.oz) > DEF.leash + 6) u.target = null;
      else { go = true; steer(u, t.x, t.z, t.d ? t : null); }
    } else {
      const d = dist(u.x, u.z, u.ox, u.oz);
      if (u.order === 'march' || u.order === 'run') {
        if (d < 0.5 || (d < 9 && u.stuck > 0.8)) { if (!nextRoad(u)) { u.order = 'idle'; u.ox = u.x; u.oz = u.z; } }
        else { go = true; steer(u, u.ox, u.oz, null, u.gx, u.gz); if (u.order === 'march' && u.spd) speed = Math.min(speed, u.spd * 1.05); if (d < 1.5) speed *= 0.6; }
      } else if (d > 1.6) { go = true; steer(u, u.ox, u.oz); }
      else if (u.raid) nextRoad(u);
    }
    if (u.test) speed *= DEF.testudo_speed;
  }
  let vx = go ? u.dx * speed : 0, vz = go ? u.dz * speed : 0;
  if (!(u.kind === 'worker' && (u.job || u.site))) { // workers on the job walk through each other
    let sx = 0, sz = 0;
    around(u.x, u.z, u.k.r + 1.7, o => {
      if (o === u || (o.kind === 'worker' && o.job)) return;
      const ax = u.x - o.x, az = u.z - o.z, r = (u.k.r + o.k.r) * (u.test && o.test ? 0.92 : 1.12), l2 = ax * ax + az * az;
      if (l2 >= r * r) return;
      const l = Math.sqrt(l2) || 0.01, w = (r - l) / r * (o.k.r / (u.k.r + o.k.r)) * 2 * (o.team !== u.team ? 1.3 : 1);
      sx += (l2 ? ax / l : (u.id > o.id ? 1 : -1)) * w; sz += (l2 ? az / l : 0.3) * w;
    });
    const l = Math.hypot(sx, sz); if (l > 1) { sx /= l; sz /= l; }
    if (l > 0.06) { vx += sx * 4.2; vz += sz * 4.2; }
  }
  const ease = Math.min(1, dt * 9); u.vx += (vx - u.vx) * ease; u.vz += (vz - u.vz) * ease;
  const mx = (u.vx + u.kx) * dt, mz = (u.vz + u.kz) * dt; u.kx *= 0.88; u.kz *= 0.88;
  const here = blocked(u.team, idx(cellOf(u.x), cellOf(u.z)));
  if (here) { const [fx, fz] = nearFree(u.x, u.z, u.team), l = dist(fx, fz, u.x, u.z) || 1; u.x += (fx - u.x) / l * 5 * dt; u.z += (fz - u.z) / l * 5 * dt; }
  else {
    if (!blocked(u.team, idx(cellOf(u.x + mx), cellOf(u.z)))) u.x = clampMap(u.x + mx); else u.vx = 0;
    if (!blocked(u.team, idx(cellOf(u.x), cellOf(u.z + mz)))) u.z = clampMap(u.z + mz); else u.vz = 0;
  }
  const did = dist(u.x, u.z, u.px, u.pz) / dt;
  if (go && did < speed * 0.25) { u.stuck += dt; if (u.stuck > 0.6 && u.noRay <= 0) { u.noRay = 1.5; u.aimT = 0; } } else u.stuck = Math.max(0, u.stuck - dt * 2);
  u.moving += (Math.min(1, did / 2.5) * (go ? 1 : 0.4) - u.moving) * Math.min(1, dt * 10);
  u.walk += did * dt * (u.k.cls === 'cav' ? 1.6 : u.k.cls === 'beast' ? 1.3 : 2.6);
  let want = null;
  if (face) want = Math.atan2(face.x - u.x, face.z - u.z); else if (go && did > 0.4) want = Math.atan2(u.dx, u.dz); else if (u.face != null) want = u.face;
  if (want != null) { let a = want - u.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); u.yaw += a * Math.min(1, dt * 9); }
}
function nextRoad(u) { // Gauls on the road take the next stop, then whatever Roman stands nearest
  if (!u.raid) return false;
  let p = u.road && u.road.shift();
  if (!p) {
    let best = null, bd = 1e9;
    for (const b of S.buildings) if (b.team === ROME && !b.d.wall) { const d = dist(b.x, b.z, u.x, u.z) - (b === S.forum ? 25 : 0); if (d < bd) { bd = d; best = b; } }
    if (!best) return false;
    u.target = best; u.forced = false; u.order = 'march'; u.ox = u.gx = best.x; u.oz = u.gz = best.z + best.hh + 2; [u.ox, u.oz] = nearFree(u.ox, u.oz, GAUL); return true;
  }
  const [x, z] = nearFree(clampMap(p.x + (rng() - 0.5) * 9), clampMap(p.z + (rng() - 0.5) * 9), GAUL);
  u.order = 'march'; u.ox = x; u.oz = z; u.gx = p.x; u.gz = p.z; u.stuck = 0; u.aimT = 0; return true;
}

// ---- Workers ----------------------------------------------------------------------------
function setNode(u, nd) { if (u.node) u.node.w--; u.node = nd; if (nd) nd.w++; u.work = 0; }
function openSide(nd) { return nd.type === 'farm' || nd.type === 'wheat' || NB.some(([a, b]) => { const x = nd.cx + a, z = nd.cz + b; return x >= 0 && z >= 0 && x < N && z < N && S.solid[idx(x, z)] === 0; }); }
function findNode(u, kind) {
  let best = null, bd = 1e9;
  const drops = S.buildings.filter(b => b.d.drop && b.team === ROME && b.done);
  for (const nd of S.nodes) {
    if (nd.kind !== kind || nd.left <= 0 || nd.w >= nd.max) continue;
    let d = dist(u.x, u.z, nd.x, nd.z) * 0.6; let h = 1e9; for (const b of drops) h = Math.min(h, rectDist(b, nd.x, nd.z)); d += h; if (nd.farm) d -= 14; // a farm the player built is worked first
    if (d < bd && openSide(nd)) { bd = d; best = nd; }
  }
  return best;
}
function stepWorker(u, dt) { // returns true while walking
  if (u.order === 'run' || u.order === 'march') { // sent by hand
    if (dist(u.x, u.z, u.ox, u.oz) < 0.6 || u.stuck > 1) { u.order = 'idle'; u.waitT = 6; return false; }
    steer(u, u.ox, u.oz, null, u.gx, u.gz); return true;
  }
  const b = u.site;
  if (b) {
    if (b.dead || (b.done && b.hp >= b.max)) { // the next unfinished thing near by, or back to work
      u.site = S.buildings.filter(q => q.team === ROME && !q.done && dist(q.x, q.z, u.x, u.z) < 34).sort((p, q) => dist(p.x, p.z, u.x, u.z) - dist(q.x, q.z, u.x, u.z))[0] || null;
      u.aimT = 0; return false;
    }
    if (rectDist(b, u.x, u.z) > (b.d.open ? 0.5 : 1.3)) { steer(u, b.x, b.z, b.d.open ? null : b); return true; }
    u.face = Math.atan2(b.x - u.x, b.z - u.z);
    if (u.cd <= 0) { u.cd = 0.8; u.atk = 1; S.fx.push({ k: 'tap', x: b.x, z: b.z }); }
    const T = tune[b.type + '_btime'];
    if (!b.done) { b.prog += dt / T; b.hp = Math.min(b.max, b.hp + b.max * 0.9 * dt / T); if (b.prog >= 1) finish(b); }
    else b.hp = Math.min(b.max, b.hp + 14 * dt);
    return false;
  }
  if (!u.job) { u.waitT = (u.waitT || 0) - dt; if (u.waitT > 0) return false; u.job = RES.slice().sort((p, q) => S.jobs[p] - S.jobs[q])[0]; }
  if (u.carry >= tune.carry || (u.carry > 0 && (u.carryKind !== u.job || !u.node))) {
    let h = null, hd = 1e9;
    for (const q of S.buildings) if (q.d.drop && q.team === ROME && q.done) { const d = rectDist(q, u.x, u.z); if (d < hd) { hd = d; h = q; } }
    if (!h) return false;
    if (hd > 1.2) { steer(u, h.x, h.z, h); return true; }
    S.res[u.carryKind] += u.carry; u.carry = 0; u.aimT = 0; return false;
  }
  if (!u.node || u.node.left <= 0 || u.node.kind !== u.job) {
    if ((S.n + u.id) % 20) return false;
    setNode(u, findNode(u, u.job)); u.aimT = 0;
    if (!u.node) { u.idle = true; const alt = RES.find(r => r !== u.job && findNode(u, r)); if (alt) { u.job = alt; } return false; }
    u.idle = false;
  }
  const nd = u.node; u.idle = false;
  let tx = nd.x, tz = nd.z, reach = nd.type === 'marble' ? 2.3 : 1.9;
  if (nd.farm) { const a = u.id * 2.4; tx += Math.cos(a) * 2.4; tz += Math.sin(a) * 2.4; reach = 0.6; }
  if (dist(u.x, u.z, tx, tz) > reach + (u.stuck > 0.5 ? 1 : 0)) {
    u.aimT > 0 ? u.aimT-- : walkToNode(u, nd, tx, tz); return true;
  }
  u.face = Math.atan2(nd.x - u.x, nd.z - u.z);
  if (u.cd <= 0) { u.cd = 0.9; u.atk = 1; S.fx.push({ k: 'chop', x: nd.x, z: nd.z, kind: nd.kind }); }
  const g = Math.min(tune.gather_rate * dt, nd.left); nd.left -= g; u.carry += g; u.carryKind = nd.kind;
  if (nd.left <= 0) spent(nd);
  return false;
}
function walkToNode(u, nd, tx, tz) {
  const i = idx(nd.cx, nd.cz), was = S.solid[i];
  if (was === -2) S.solid[i] = 0; // the node itself is not in its own way
  u.aimT = 0; steer(u, tx, tz, null, nd.x, nd.z);
  S.solid[i] = was;
}
function spent(nd) {
  const i = idx(nd.cx, nd.cz); if (S.solid[i] === -2) S.solid[i] = 0; S.occ[i] = 0;
  S.nodeAt.delete(i); const k = S.nodes.indexOf(nd); if (k >= 0) S.nodes.splice(k, 1); nd.gone = true;
  for (const u of S.units) if (u.node === nd) setNode(u, null);
}
/** Move one worker onto a job (dir 1) or off it (dir -1). */
function shiftJob(kind, dir) {
  const ws = S.units.filter(u => u.kind === 'worker' && !u.site);
  if (dir > 0) {
    const from = RES.filter(r => r !== kind).sort((p, q) => S.jobs[q] - S.jobs[p])[0];
    const u = ws.find(w => !w.job) || ws.find(w => w.job === from); if (!u) return;
    u.job = kind; u.order = 'idle'; setNode(u, null);
  } else {
    const u = ws.find(w => w.job === kind); if (!u) return;
    u.job = RES.filter(r => r !== kind).sort((p, q) => S.jobs[p] - S.jobs[q])[0]; setNode(u, null);
  }
  count();
}

// ---- Warbands ---------------------------------------------------------------------------
const THEMES = ['gsword', 'gsword', 'gspear', 'garcher', 'gcav', 'gsword', 'gspear', 'gcav', 'garcher'];
function planWave(k) {
  const great = k % 4 === 3, main = THEMES[k % THEMES.length];
  let n = tune.wave_base + tune.wave_linear * k + tune.wave_square * k * k;
  if (great) n *= tune.wave_great;
  n = Math.max(3, Math.round(n * (1 - tune.camp_share * (2 - S.camps))));
  const list = [], others = ['gsword', ...(k > 1 ? ['gspear'] : []), ...(k > 2 ? ['garcher'] : []), ...(k > 3 ? ['gcav'] : [])];
  for (let i = 0; i < n; i++) list.push(i < n * 0.62 ? main : others[Math.floor(rng() * others.length)]);
  if (k >= 5) for (let i = 0; i < Math.floor(k / 4); i++) list.push('ram');
  if (k >= 7 && great) list.push('chief');
  const road = k === 0 ? 1 : Math.floor(rng() * 3), roads = great ? [road, (road + 1 + Math.floor(rng() * 2)) % 3] : [road];
  return { k, list, main, great, roads, size: list.length };
}
function stepWaves(dt) {
  if (!S.scouted && S.t >= Math.min(tune.scout_time, tune.wave_first - 5)) {
    S.scouted = true; const p = along(PASSES[S.next.roads[0]]);
    S.alerts.push({ x: p.x, z: p.z, t: S.t }); S.fx.push({ k: 'horn' });
    say(`Scouts spot a warband of ${S.next.size} beyond the ${ROAD_NAMES[S.next.roads[0]]}. March your squad out to meet it.`, 'warn');
  }
  S.waveT -= dt;
  if (S.waveT < 14 && !S.warned && S.wave > 0) {
    S.warned = true; const w = S.next; for (const r of w.roads) { const p = along(PASSES[r]); S.alerts.push({ x: p.x, z: p.z, t: S.t }); }
    S.fx.push({ k: 'horn' });
    say(`${w.great ? 'A great warband' : 'A warband'} of ${w.size}, mostly ${KINDS[w.main].name.toLowerCase()}, is coming by the ${w.roads.map(r => ROAD_NAMES[r]).join(' and the ')}.`, 'warn');
  }
  if (S.waveT <= 0) {
    const w = S.next, room = Math.max(0, tune.gaul_cap - S.gauls);
    w.list.slice(-room || w.list.length).forEach((kind, i) => {
      if (i >= room) return;
      const r = w.roads[i % w.roads.length], u = addUnit(kind, GAUL, LAIR.x - 26 + (i % 8) * 1.4, LAIR.z + 27 + Math.floor(i / 8) * 1.4 - (i % 8) * 0.4);
      u.raid = true; const p = along(PASSES[r]);
      u.road = [{ x: p.x + 9, z: p.z - 9 }, { x: p.x - 10, z: p.z + 10 }]; u.spd = 0; nextRoad(u);
    });
    S.fx.push({ k: 'drum' });
    S.wave++; S.waveT = tune.wave_gap; S.warned = false; S.next = planWave(S.wave);
  }
  S.guardT += dt;
  if (S.guardT > tune.guard_gap) { S.guardT = 0; if (S.units.filter(u => u.guard && dist(u.ox, u.oz, LAIR.x, LAIR.z) < 40).length < tune.guard_max) guard(LAIR.x - 13 + rng() * 9, LAIR.z + 12 + rng() * 8); }
}

// ---- One step ---------------------------------------------------------------------------
function count() {
  S.pop = S.gauls = S.soldiers = 0; S.jobs = { grain: 0, wood: 0, stone: 0 }; S.workers = 0;
  for (const u of S.units) {
    if (u.team === GAUL) { S.gauls++; continue; }
    S.pop += u.k.pop; if (u.kind === 'worker') { S.workers++; if (u.job) S.jobs[u.job]++; } else S.soldiers++;
  }
  S.cap = Math.min(tune.pop_max, S.buildings.reduce((n, b) => n + (b.team === ROME && b.done ? b.type === 'forum' ? tune.pop_forum : b.type === 'house' ? tune.pop_house : 0 : 0), 0));
}
function stepWorld(dt) {
  S.t += dt; S.n++; S.budget = 3;
  buildHash();
  if (S.n % 15 === 0) {
    count();
    const g = S.units.find(u => u.kind === 'general');
    for (const u of S.units) if (u.team === ROME) {
      u.buff = !!g && u.kind !== 'worker' && dist(u.x, u.z, g.x, g.z) < DEF.general_range;
      if (u.buff && u.hp < u.max) u.hp = Math.min(u.max, u.hp + DEF.general_heal * dt * 15);
    }
  }
  for (const u of S.units) if (!u.dead) stepUnit(u, dt);
  stepShots(dt); stepBuildings(dt); stepWaves(dt);
  let n = 0; for (const u of S.units) if (!u.dead) S.units[n++] = u; S.units.length = n;
  n = 0; for (const c of S.corpses) { c.t += dt; if (c.t < 7) S.corpses[n++] = c; } S.corpses.length = n;
  if (S.fx.length > 400) S.fx.length = 0; // nobody is drawing
}
