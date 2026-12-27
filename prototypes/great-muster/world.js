// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// The valley: heights, river, crossings, woods, villages, castles and roads. No drawing here:
// the simulation and the view both read it. x runs east, z runs south, metres.
'use strict';
const World = (() => {
  const HX = 320, HZ = 230, CELL = 2;               // half the field's size; height grid spacing
  const NX = HX * 2 / CELL + 1, NZ = HZ * 2 / CELL + 1;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // A fixed random stream for the land, apart from the gameplay one: the valley never changes.
  let ws = 90210;
  function wr() { ws = (ws + 0x6D2B79F5) | 0; let t = Math.imul(ws ^ (ws >>> 15), ws | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  function hash(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), fx), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), fx), fy);
  }
  const fbm = (x, y, o = 4) => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= 0.5; x *= 2.03; y *= 2.03; } return s / n; };

  const riverX = z => 26 * Math.sin(z * 0.012 + 0.4) + 9 * Math.sin(z * 0.033 + 1);
  const RIVER_HALF = 8, WATER_Y = -1.15;
  const crossings = [
    { z: -128, kind: 'ford', name: 'North Ford' },
    { z: 6, kind: 'bridge', name: 'Stone Bridge' },
    { z: 138, kind: 'ford', name: 'South Ford' },
  ];
  for (const c of crossings) c.x = riverX(c.z);

  const castles = [
    { side: 0, name: 'Your castle', x: -262, z: 18, r: 25 },
    { side: 1, name: 'The rival castle', x: 262, z: -14, r: 25 },
  ];
  // owner: 0 you, 1 the rival, 2 brigands, -1 nobody
  const villages = [
    { name: 'Aldermoor', x: -148, z: 82, owner: 2, east: false, houses: 9 },
    { name: 'Thornwick', x: -118, z: -118, owner: 2, east: false, houses: 9 },
    { name: 'Millbridge', x: -44, z: 8, owner: -1, east: false, houses: 8 },
    { name: 'Harrow End', x: 74, z: 116, owner: 2, east: true, houses: 9 },
    { name: 'Eastmere', x: 112, z: -112, owner: 1, east: true, houses: 9 },
    { name: 'Coldwell', x: 158, z: 58, owner: 1, east: true, houses: 8 },
  ];
  const hills = [ // x, z, height, radius: ground worth holding
    [-186, 62, 9, 24], [-92, -52, 8, 34], [-60, 92, 7, 30], [62, -40, 9, 34], [52, 60, 7, 26], [170, -62, 7, 34], [-190, -90, 6, 34], [196, 122, 7, 34],
  ];
  const woods = [ // x, z, radius
    [-165, -20, 30], [-238, -138, 46], [-34, 172, 44], [-56, -176, 40], [22, -72, 24], [58, -190, 36], [98, 24, 24], [214, 158, 44], [226, -150, 40], [-250, 150, 44], [-96, 160, 26], [140, 178, 30], [-60, -84, 16],
  ];
  const roads = [
    [[-238, 18], [-200, 26], [-168, 62], [-148, 82]], [[-200, 26], [-140, 20], [-90, 4], [-44, 8], [crossings[1].x, 6], [60, 0], [110, -6], [180, -14], [238, -14]],
    [[-148, 82], [-90, 60], [-44, 8]], [[-148, 82], [-104, 128], [-40, 140], [crossings[2].x, 138], [40, 128], [74, 116]],
    [[-44, 8], [-80, -50], [-118, -118]], [[-118, -118], [-60, -130], [crossings[0].x, -128], [60, -122], [112, -112]],
    [[112, -112], [150, -70], [180, -14]], [[74, 116], [120, 92], [158, 58], [190, 20], [238, -14]], [[-118, -118], [-190, -60], [-238, 18]],
  ];

  function rawHeight(x, z) {
    let h = (fbm(x * 0.0062 + 40, z * 0.0062 + 17, 4) - 0.42) * 26;
    h += (fbm(x * 0.03 + 7, z * 0.03 + 3, 3) - 0.5) * 2.6;
    for (const [hx, hz, a, r] of hills) { const d2 = ((x - hx) ** 2 + (z - hz) ** 2) / (r * r); if (d2 < 9) h += a * Math.exp(-d2); }
    // the land beyond the field rises into wooded hills
    const out = Math.max(Math.abs(x) - HX, Math.abs(z) - HZ);
    if (out > -30) h += smooth(-30, 420, out) * (46 + 60 * fbm(x * 0.004, z * 0.004, 3));
    return h;
  }
  function height0(x, z) {
    let h = Math.max(rawHeight(x, z), 0.6);
    for (const c of castles) { const d = Math.hypot(x - c.x, z - c.z); if (d < 78) h = lerp(c.h, h, smooth(30, 78, d)); }
    for (const v of villages) { const d = Math.hypot(x - v.x, z - v.z); if (d < 52) h = lerp(v.h, h, smooth(22, 52, d)); }
    const rd = Math.abs(x - riverX(z)); // the river's shallow valley
    if (rd < 60) h = lerp(0.7 + h * 0.12, h, smooth(12, 60, rd));
    if (rd < RIVER_HALF + 5) {
      let bed = -2.5;
      for (const c of crossings) if (c.kind === 'ford') bed = lerp(-1.42, bed, smooth(8, 22, Math.abs(z - c.z)));
      h = lerp(bed, h, smooth(RIVER_HALF - 4, RIVER_HALF + 5, rd));
    }
    return h;
  }
  for (const c of castles) c.h = Math.max(rawHeight(c.x, c.z), 2) + 5;
  for (const v of villages) v.h = Math.max(rawHeight(v.x, v.z), 1.6);

  const H = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = height0(i * CELL - HX, j * CELL - HZ);
  function height(x, z) {
    const u = clamp((x + HX) / CELL, 0, NX - 1.001), v = clamp((z + HZ) / CELL, 0, NZ - 1.001);
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * NX + i;
    return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fy) + (H[k + NX] * (1 - fx) + H[k + NX + 1] * fx) * fy;
  }
  // The bridge deck: soldiers on it stand above the water.
  const bridge = { x: crossings[1].x, z: crossings[1].z, halfL: 17, halfW: 5.4 };
  bridge.y = Math.max(height(bridge.x - 17, bridge.z), height(bridge.x + 17, bridge.z)) + 0.25;
  function onBridge(x, z) { return Math.abs(x - bridge.x) < bridge.halfL && Math.abs(z - bridge.z) < bridge.halfW; }
  function deckY(x) { const a = Math.abs(x - bridge.x) / bridge.halfL; return bridge.y + 1.1 * (1 - a * a); }
  function ground(x, z) { return onBridge(x, z) ? Math.max(deckY(x), height(x, z)) : height(x, z); }

  // Ground kinds, a cell each: 1 woods, 2 deep water.
  const TX = HX * 2 / CELL, TZ = HZ * 2 / CELL, terr = new Uint8Array(TX * TZ);
  function woodAt(x, z) { let m = 0; for (const [wx, wz, r] of woods) { const d = Math.hypot(x - wx, z - wz) + (noise(x * 0.08, z * 0.08) - 0.5) * 18; m = Math.max(m, 1 - smooth(r * 0.72, r * 1.02, d)); } return m; }
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) {
    const x = i * CELL - HX + 1, z = j * CELL - HZ + 1; let t = 0;
    if (woodAt(x, z) > 0.4) t |= 1;
    if (Math.abs(x - riverX(z)) < RIVER_HALF - 0.5) {
      let deep = true; for (const c of crossings) if (Math.abs(z - c.z) < (c.kind === 'ford' ? 13 : 6)) deep = false;
      if (deep) t |= 2;
    }
    terr[j * TX + i] = t;
  }
  function terrain(x, z) { const i = clamp((x + HX) / CELL | 0, 0, TX - 1), j = clamp((z + HZ) / CELL | 0, 0, TZ - 1); return terr[j * TX + i]; }

  // Distance to the nearest road, for keeping houses and trees off it.
  function roadDist(x, z) {
    let best = 1e9;
    for (const r of roads) for (let i = 0; i + 1 < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[i + 1], dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  }

  // Houses, laid along the roads near each village, kept apart.
  const houses = [], fields = [];
  for (const v of villages) {
    v.list = [];
    for (let tries = 0; tries < 900 && v.list.length < v.houses; tries++) {
      const a = wr() * 6.283, d = 13 + wr() * 25, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      const rd = roadDist(x, z); if (rd < 7.5 || rd > 19 || Math.abs(x - riverX(z)) < 17) continue;
      if (v.list.some(h => Math.hypot(h.x - x, h.z - z) < 13)) continue;
      // face the road: turn towards the direction the road distance falls
      const gx = roadDist(x + 1, z) - roadDist(x - 1, z), gz = roadDist(x, z + 1) - roadDist(x, z - 1);
      const h = { x, z, rot: Math.atan2(-gx, -gz) + (wr() - 0.5) * 0.25, w: 7.5 + wr() * 3.5, d: 5 + wr() * 1.2, kind: v.list.length === 0 ? 'hall' : wr() < 0.28 ? 'barn' : 'cottage', v };
      if (h.kind === 'hall') { h.w = 12; h.d = 6.8; }
      v.list.push(h); houses.push(h);
    }
    for (let k = 0, tries = 0; k < 5 && tries < 200; tries++) {
      const a = wr() * 6.283, d = 48 + wr() * 26, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      if (Math.abs(x) > HX - 25 || Math.abs(z) > HZ - 25 || roadDist(x, z) < 15 || Math.abs(x - riverX(z)) < 30 || woodAt(x, z) > 0.1) continue;
      if (castles.some(c => Math.hypot(c.x - x, c.z - z) < 70) || fields.some(f => Math.hypot(f.x - x, f.z - z) < 34)) continue;
      fields.push({ x, z, rot: a + (wr() < 0.5 ? 0 : 1.57), w: 22 + wr() * 14, d: 16 + wr() * 10, crop: ['wheat', 'plough', 'green', 'wheat', 'stubble'][k] }); k++;
    }
  }
  const mill = { x: -20, z: 38 }; // a windmill above Millbridge

  // Solid things soldiers walk round: circles in a coarse grid.
  const solids = [];
  for (const h of houses) solids.push({ x: h.x, z: h.z, r: h.w * 0.5 + 0.3 });
  for (const c of castles) solids.push({ x: c.x, z: c.z, r: c.r + 1.4 });
  solids.push({ x: mill.x, z: mill.z, r: 4.2 });
  const SG = 16, SNX = Math.ceil(HX * 2 / SG), SNZ = Math.ceil(HZ * 2 / SG), solidGrid = Array.from({ length: SNX * SNZ }, () => []);
  for (const s of solids) for (let j = 0; j < SNZ; j++) for (let i = 0; i < SNX; i++) {
    const nx = clamp(s.x, i * SG - HX, (i + 1) * SG - HX), nz = clamp(s.z, j * SG - HZ, (j + 1) * SG - HZ);
    if (Math.hypot(nx - s.x, nz - s.z) < s.r + 1) solidGrid[j * SNX + i].push(s);
  }
  const solidsAt = (x, z) => solidGrid[clamp((z + HZ) / SG | 0, 0, SNZ - 1) * SNX + clamp((x + HX) / SG | 0, 0, SNX - 1)];

  // Trees: in the woods, a few loose ones, and the hills beyond the field.
  const trees = [];
  function addTree(x, z, y) { trees.push({ x, z, y, s: 0.75 + wr() * 0.6, rot: wr() * 6.283, kind: wr() < 0.26 ? 1 : 0, tint: wr() }); }
  for (const [wx, wz, r] of woods) for (let k = 0; k < r * r * 0.055; k++) {
    const a = wr() * 6.283, d = Math.sqrt(wr()) * r * 1.05, x = wx + Math.cos(a) * d, z = wz + Math.sin(a) * d;
    if (woodAt(x, z) < 0.25 || roadDist(x, z) < 4 || Math.abs(x - riverX(z)) < 12) continue; addTree(x, z, height(x, z));
  }
  for (let k = 0; k < 150; k++) {
    const x = (wr() - 0.5) * 2 * HX, z = (wr() - 0.5) * 2 * HZ;
    if (roadDist(x, z) < 6 || Math.abs(x - riverX(z)) < 12 || castles.some(c => Math.hypot(c.x - x, c.z - z) < 62) || villages.some(v => Math.hypot(v.x - x, v.z - z) < 40) || fields.some(f => Math.hypot(f.x - x, f.z - z) < 22)) continue;
    addTree(x, z, height(x, z));
  }
  for (let k = 0; k < 1500; k++) {
    const x = (wr() - 0.5) * 1500, z = (wr() - 0.5) * 1300, out = Math.max(Math.abs(x) - HX, Math.abs(z) - HZ);
    if (out < 6 || out > 380 || fbm(x * 0.012, z * 0.012, 2) < 0.47 || Math.abs(x - riverX(z)) < 14) continue; addTree(x, z, height0(x, z));
  }

  // The way from a to b: straight, or over the cheapest crossing when the river lies between.
  // `busy` counts the regiments already bound for each crossing, so a host spreads out.
  function route(ax, az, bx, bz, wade, busy) {
    const sa = Math.sign(ax - riverX(az)), sb = Math.sign(bx - riverX(bz));
    if (sa === sb) return [];
    let best = -1, cost = Math.hypot(ax - bx, az - bz) + 2 * RIVER_HALF / wade;
    crossings.forEach((c, k) => { const d = Math.hypot(ax - c.x, az - c.z) + Math.hypot(bx - c.x, bz - c.z) + (busy ? busy[k] * 14 : 0); if (d < cost) { cost = d; best = k; } });
    if (best < 0) return [];
    const c = crossings[best], out = { x: c.x + sb * 23, z: c.z, cross: best };
    if (Math.abs(ax - c.x) < 25 && Math.abs(az - c.z) < 12) return [out]; // already on it: carry on over
    return [{ x: c.x + sa * 21, z: c.z, cross: best }, out];
  }

  return { HX, HZ, CELL, NX, NZ, H, clamp, smooth, lerp, noise, fbm, wr, riverX, RIVER_HALF, WATER_Y, crossings, castles, villages, woods, roads, houses, fields, mill, trees, bridge, height, height0, ground, onBridge, deckY, terrain, woodAt, roadDist, solidsAt, route };
})();
