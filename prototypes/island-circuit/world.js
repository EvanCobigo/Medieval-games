// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The island: built once on the CPU from noise, river erosion and the course itself, then baked into
// textures (height, sun shadow, normals, ground cover, bounced light). Also answers "what is here?"
// for flight, sound and scenery. After build() nothing in this file changes.
'use strict';
(function () {
const { sat, lerp, smooth, SIZE, RUNWAY, U, tune } = IC;
const HALF = SIZE / 2;
const M = 1024, DX = SIZE / M;          // working grid: 10 m
const N = IC.CHEAP ? 1024 : 2048;       // finished heightmap: 5 m, or 10 m in headless checks
const DEEP = -60;                       // open sea bed, and the height reported outside the map
const PINE_H = 14, LEAF_H = 10;         // tree heights at scale 1, metres

const World = IC.World = { SIZE, N, height, normal, geoShadow, collide, lineOfSight, enclosure, ridgeLift, build,
  treeHeight, trees: { count: 0, data: new Float32Array(0) }, treeCells: [], buildings: [] };

let H = null, NN = N;                   // finished heights, row j at z = (j + .5) / N * SIZE - SIZE / 2
let S = null;                           // shadow heights on the working grid

// ---- Noise ----------------------------------------------------------------------------------------
const PERM = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
function seedNoise(seed) {
  const r = IC.rand(seed);
  for (let i = 0; i < 256; i++) { PERM[i] = i; const a = r() * Math.PI * 2; GX[i] = Math.cos(a) * 1.5; GY[i] = Math.sin(a) * 1.5; }
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = PERM[i]; PERM[i] = PERM[j]; PERM[j] = t; }
  for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i];
}
/** Smooth gradient noise, about -1..1. */
function gn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
  const a = PERM[X] + Y, b = PERM[X + 1] + Y, g0 = PERM[a], g1 = PERM[b], g2 = PERM[a + 1], g3 = PERM[b + 1];
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const n0 = GX[g0] * fx + GY[g0] * fy, n1 = GX[g1] * (fx - 1) + GY[g1] * fy;
  const n2 = GX[g2] * fx + GY[g2] * (fy - 1), n3 = GX[g3] * (fx - 1) + GY[g3] * (fy - 1);
  const p = n0 + (n1 - n0) * u, q = n2 + (n3 - n2) * u;
  return p + (q - p) * v;
}
/** Layered noise, about -1..1. */
function fbm(x, y, oct) { let a = 0.55, s = 0; for (let i = 0; i < oct; i++) { s += a * gn(x, y); const t = x * 1.62 - y * 1.18; y = x * 1.18 + y * 1.62 + 17.3; x = t + 5.1; a *= 0.5; } return s; }
/** Layered ridges, 0..1, sharp at 1. */
function ridged(x, y, oct) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(gn(x, y)); n *= n; s += a * n * w; w = sat(n * 1.4); const t = x * 1.62 - y * 1.18; y = x * 1.18 + y * 1.62 + 9.7; x = t + 3.3; a *= 0.5; } return s; }
/** Repeatable value 0..1 for a whole-number pair. */
function hash(i, j) { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Smooth minimum: rounds the join over about k metres. */
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function smax(a, b, k) { return -smin(-a, -b, k); }
/** Distance from a point to a segment. */
function segDist(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t); }
function polyDist(x, z, p) { let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) d = Math.min(d, segDist(x, z, p[i], p[i + 1], p[i + 2], p[i + 3])); return d; }
const mid = k => (k + 0.5) * DX - HALF;   // centre of a working-grid texel, metres

/** Runs fn(from, to) over n rows in slices, handing progress back between slices. */
function* rows(fn, n, slice, p0, p1) { for (let j = 0; j < n; j += slice) { fn(j, Math.min(n, j + slice)); yield p0 + (p1 - p0) * Math.min(1, (j + slice) / n); } }

// ---- The course, as distance maps ---------------------------------------------------------------------
// For every texel near a line: sideways distance, arc length along it, and which side it is on.
function lineMap(pts, reach) {
  const D = new Float32Array(M * M).fill(9999), A = new Float32Array(M * M), L = new Uint8Array(M * M);
  let arc = 0;
  for (let s = 0; s + 1 < pts.length; s++) {
    const a = pts[s], b = pts[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); if (len < 1e-3) continue;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach + HALF) / DX)), i1 = Math.min(M - 1, Math.ceil((Math.max(a[0], b[0]) + reach + HALF) / DX));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach + HALF) / DX)), j1 = Math.min(M - 1, Math.ceil((Math.max(a[1], b[1]) + reach + HALF) / DX));
    const ux = dx / len, uz = dz / len;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = mid(i) - a[0], pz = mid(j) - a[1], t = Math.max(0, Math.min(len, px * ux + pz * uz)), ex = px - ux * t, ez = pz - uz * t, d = Math.sqrt(ex * ex + ez * ez), k = j * M + i;
      if (d < D[k]) { D[k] = d; A[k] = arc + t; L[k] = (ux * pz - uz * px) < 0 ? 1 : 0; }
    }
    arc += len;
  }
  return { D, A, L, len: arc };
}

// ---- River erosion ------------------------------------------------------------------------------------
// Water runs to the steepest neighbour; rivers cut in proportion to the land they drain while the
// ground rises. Solved from the sea upward, so a few dozen big steps carve a full valley network.
function makeRivers(n, dx) {
  const nn = n * n, rec = new Int32Array(nn), head = new Int32Array(nn), next = new Int32Array(nn), order = new Int32Array(nn), area = new Float32Array(nn), far = new Uint8Array(nn);
  const off = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], BN = 4096, bias = new Float32Array(BN * 8); // small uneven biases keep channels from locking to the grid
  for (let i = 0; i < BN; i++) for (let k = 0; k < 8; k++) bias[i * 8 + k] = (0.72 + 0.56 * hash(i, k)) / (k < 4 ? 1 : Math.SQRT2);
  // act: list of land cells. h: heights. up: uplift per step. kf: erodibility. cap: steepest slope that stands. lid: highest the ground may be.
  return { area, step(act, count, isLand, h, up, kf, cap, lid) {
    for (let a = 0; a < count; a++) { head[act[a]] = -1; area[act[a]] = 1; }
    let tail = 0;
    for (let a = 0; a < count; a++) {
      const c = act[a], hc = h[c], z = (Math.imul(c, 0x9E3779B1) >>> 20) * 8; let best = 0, r = -1, f = 0;
      for (let k = 0; k < 8; k++) { const m = c + off[k], s = (hc - h[m]) * bias[z + k]; if (s > best) { best = s; r = m; f = k; } }
      rec[c] = r; far[c] = f < 4 ? 0 : 1;
      if (r < 0 || !isLand[r]) order[tail++] = c; else { next[c] = head[r]; head[r] = c; }
    }
    for (let q = 0; q < tail; q++) for (let c = head[order[q]]; c >= 0; c = next[c]) order[tail++] = c;
    for (let q = tail - 1; q >= 0; q--) { const c = order[q], r = rec[c]; if (r >= 0 && isLand[r]) area[r] += area[c]; }
    for (let q = 0; q < tail; q++) {
      const c = order[q], r = rec[c]; if (r < 0) { h[c] = Math.min(h[c] + up[c], lid[c]); continue; }
      const len = far[c] ? dx * Math.SQRT2 : dx, F = kf[c] * Math.sqrt(area[c]) * dx / len;
      let v = (h[c] + up[c] + F * h[r]) / (1 + F); const top = h[r] + cap[c] * len; if (v > top) v = top; if (v > lid[c]) v = lid[c]; h[c] = v;
    }
  } };
}

/** Smooth 4-point upsample from n to 2n texels (texel centres stay where they belong). */
function* double(src, n, p0, p1) {
  const w = n * 2, tmp = new Float32Array(n * w), out = new Float32Array(w * w);
  // Catmull-Rom weights at fraction .25 and .75
  const A = [-0.0703125, 0.8671875, 0.2265625, -0.0234375], B = [-0.0234375, 0.2265625, 0.8671875, -0.0703125];
  yield* rows((a, b) => { for (let j = a; j < b; j++) for (let i = 0; i < w; i++) {
    const c = (i & 1) ? A : B, k = (i & 1) ? (i - 1) >> 1 : (i >> 1) - 1, r = j * n;
    tmp[j * w + i] = c[0] * src[r + Math.max(0, k - 1)] + c[1] * src[r + Math.max(0, k)] + c[2] * src[r + Math.min(n - 1, k + 1)] + c[3] * src[r + Math.min(n - 1, k + 2)];
  } }, n, 128, p0, (p0 + p1) / 2);
  yield* rows((a, b) => { for (let j = a; j < b; j++) {
    const c = (j & 1) ? A : B, k = (j & 1) ? (j - 1) >> 1 : (j >> 1) - 1, r0 = Math.max(0, k - 1) * w, r1 = Math.max(0, k) * w, r2 = Math.min(n - 1, k + 1) * w, r3 = Math.min(n - 1, k + 2) * w, o = j * w;
    for (let i = 0; i < w; i++) out[o + i] = c[0] * tmp[r0 + i] + c[1] * tmp[r1 + i] + c[2] * tmp[r2 + i] + c[3] * tmp[r3 + i];
  } }, w, 192, (p0 + p1) / 2, p1);
  return out;
}

/** Box blur by running sums, in place. r in texels. */
function blur(a, n, r, tmp) {
  const w = 1 / (2 * r + 1);
  for (let j = 0; j < n; j++) { const o = j * n; let s = a[o] * r; for (let i = 0; i <= r; i++) s += a[o + i]; for (let i = 0; i < n; i++) { tmp[o + i] = s * w; s += a[o + Math.min(n - 1, i + r + 1)] - a[o + Math.max(0, i - r)]; } }
  const s = new Float64Array(n);
  for (let i = 0; i < n; i++) s[i] = tmp[i] * r; for (let j = 0; j <= r; j++) for (let i = 0; i < n; i++) s[i] += tmp[j * n + i];
  for (let j = 0; j < n; j++) { const add = Math.min(n - 1, j + r + 1) * n, sub = Math.max(0, j - r) * n, o = j * n; for (let i = 0; i < n; i++) { a[o + i] = s[i] * w; s[i] += tmp[add + i] - tmp[sub + i]; } }
}

// ---- Shape of the island --------------------------------------------------------------------------------
const NORTH_RANGE = [-2350, -950, -1500, -1700, -300, -2000, 850, -1750, 1850, -1350, 2550, -900];
const SOUTH_RANGE = [-2500, 350, -1350, 60, -250, -230, 850, 60, 1850, 330, 2600, 700];
// The few summits that rule the skyline, each a crest rather than a point: x, z, x, z, radius, weight.
const PEAKS = [-640, -2020, -190, -2250, 640, 1.55, -2060, -1480, -1560, -1880, 440, 0.8, 930, -1830, 1480, -1560, 440, 0.85, 2050, -1240, 2330, -1010, 340, 0.45,
  -1290, -60, -700, 240, 560, 1.45, 640, 120, 1180, 330, 380, 0.75, -2800, 420, -2330, 230, 330, 0.55, 2080, 520, 2420, 760, 300, 0.4];
// The big valleys between them, from the high ground down to the plain or the sea.
const VALLEYS = [[-1650, -250, -1780, 500, -1650, 1100, -1850, 1800], [120, -330, 60, 350, 230, 950, 60, 1800], [1620, 60, 1560, 650, 1380, 1150, 1450, 1850], [-1150, -1900, -1250, -2500, -1150, -3100], [420, -1900, 380, -2500, 560, -3100], [1700, -1500, 2050, -1900, 2300, -2400]];
const STACKS = [-4130, 640, 34, 74, -4075, 760, 20, 44, -3700, 1560, 26, 52, 3800, 1560, 30, 62, 3735, 1450, 18, 36, 3560, -620, 28, 66, -1650, -3180, 32, 70]; // x, z, radius, height
const VILLAGE = { x: 2230, z: 2420 };

/** How much of the coast here is beach (1) rather than cliff (0). */
function beachAt(x, z) { return smooth(1750, 2250, z + 160 * gn(x / 700, z / 700)) * (1 - smooth(2550, 2800, x)); }
/** Distance inside the coast, metres; negative at sea. */
function coastAt(x, z) {
  const wx = 520 * gn(x / 1700 + 3.1, z / 1700) + 260 * gn(x / 620, z / 620 + 8.2), wz = 520 * gn(x / 1700, z / 1700 + 5.7) + 260 * gn(x / 620 + 4.4, z / 620);
  const south = smooth(1500, 2600, z), k = 1 - 0.55 * south; // the runway shore is calmer
  let d = (1 - Math.hypot((x + 100 + wx * k) / 3600, (z - 300 + wz * k) / 3300)) * 3350;
  const cx = x + 45 * gn(x / 260, z / 260 + 2.2), cz = z + 45 * gn(x / 260 + 6.1, z / 260);
  d = smax(d, 300 - segDist(cx, cz, 2600, 1500, 3470, 1880), 140);                                          // the headland under gate 3
  d = smax(d, 300 - segDist(cx, cz, 3200, 780, 3260, 1500), 120);                                           // cliffs on to the fjord mouth
  d = smax(d, 330 - segDist(x, z, RUNWAY.x0 - 40, RUNWAY.z, -200, RUNWAY.z), 90);                          // room for the runway
  d = Math.min(d, 60 + segDist(x, z, -2900, 2650, -2700, 2650) - 330);                                      // open water on the approach
  return d + 38 * gn(x / 210, z / 210) * (1 - 0.7 * south) + 16 * gn(x / 85, z / 85) * (1 - 0.75 * south);
}
/** Cliff steps: bends a height so hard beds stand proud and soft ones form ledges. */
function strata(v, bend) { return v + 4.6 * Math.sin((v + bend) * 0.1257) + 1.1 * Math.sin((v + bend) * 0.31 + 1.3); }
/** Sea bed below the shore. off: metres offshore, b: beach amount. */
function seaBed(off, b) {
  const shelf = -0.034 * off - 0.00003 * off * off, drop = -3 - 13 * (1 - Math.exp(-off / 26)) - 0.035 * off;
  const v = shelf * b + drop * (1 - b), k = smooth(250 + 250 * b, 1000, off);
  return Math.max(DEEP, v * (1 - k) + DEEP * k);
}

/**
 * Builds everything. A generator: each step yields progress 0..1.
 */
function* build() {
  seedNoise(tune.world_seed | 0);
  // -- the flight path and the fjord as distance maps --
  const L = IC.curve.getLength(), STEPS = 384, path = [], pathY = new Float32Array(STEPS + 1), tmpV = new THREE.Vector3(), gateArc = [];
  for (let i = 0; i <= STEPS; i++) { IC.curve.getPointAt(i / STEPS, tmpV); path.push([tmpV.x, tmpV.z]); pathY[i] = tmpV.y; }
  for (const g of IC.gates) { let b = 0, bd = 1e9; for (let i = 0; i <= STEPS; i++) { const d = Math.hypot(path[i][0] - g.pos.x, path[i][1] - g.pos.z); if (d < bd) { bd = d; b = i; } } gateArc.push(b); }
  yield 0.01;
  const cm = lineMap(path, 900), yAt = s => { const t = Math.max(0, Math.min(STEPS - 0.001, s / cm.len * STEPS)), i = t | 0; return pathY[i] + (pathY[i + 1] - pathY[i]) * (t - i); };
  const arcOf = g => gateArc[g - 1] / STEPS * cm.len;
  yield 0.04;
  // the fjord: open sea, funnel, gate 4, gate 5, headwall, gate 6
  const f0 = path.findIndex((p, i) => i > gateArc[2] && p[1] < 190), f1 = gateArc[5] + 6, axis = [[4300, 640], [3800, 560], [3400, 430], [3100, 310]];
  for (let i = f0; i <= f1; i++) axis.push(path[i]);
  const fm = lineMap(axis, 760);
  let a4 = 0, a5 = 0, a6 = 0, arc = 0; const axisY = [], axisS = [];
  for (let i = 0; i < axis.length; i++) {
    if (i) arc += Math.hypot(axis[i][0] - axis[i - 1][0], axis[i][1] - axis[i - 1][1]);
    const p = i - 4 + f0; axisS.push(arc); axisY.push(i < 4 ? 95 : pathY[p]);
    if (p === gateArc[3]) a4 = arc; if (p === gateArc[4]) a5 = arc; if (p === gateArc[5]) a6 = arc;
  }
  // tables along the fjord, 256 entries: floor height, half width, the hanging-valley level
  const FT = 256, fFloor = new Float32Array(FT + 1), fHalf = new Float32Array(FT + 1), fHang = new Float32Array(FT + 1);
  for (let k = 0, q = 0; k <= FT; k++) {
    const s = k / FT * fm.len; while (q < axisS.length - 2 && axisS[q + 1] < s) q++;
    const y = lerp(axisY[q], axisY[q + 1], sat((s - axisS[q]) / (axisS[q + 1] - axisS[q]))), up = smooth(a5 + 160, a5 + 620, s);
    fFloor[k] = lerp(-15, y - 84, up); fFloor[k] += 160 * smooth(a6 - 40, a6 + 160, s); // the canyon opens out on to the pass
    fHalf[k] = 92 + 330 * (1 - smooth(a4 - 1150, a4 - 120, s)) - 8 * up + 45 * smooth(a6 - 250, a6 + 150, s);
    fHang[k] = Math.max(Math.min(fFloor[k], y - 88), lerp(40, 215, smooth(a4 - 150, a4 + 700, s)));
  }
  const fTab = (t, s) => { const v = Math.max(0, Math.min(FT - 0.001, s / fm.len * FT)), i = v | 0; return t[i] + (t[i + 1] - t[i]) * (v - i); };
  yield 0.07;

  // -- coast --
  const D = new Float32Array(M * M), BE = new Float32Array(M * M);
  yield* rows((r0, r1) => { for (let j = r0; j < r1; j++) for (let i = 0; i < M; i++) {
    const x = mid(i), z = mid(j), k = j * M + i, r = Math.hypot((x + 100) / 3600, (z - 300) / 3300);
    if (r > 1.42) { D[k] = -1500; continue; }          // open sea: nothing to work out
    D[k] = coastAt(x, z); if (z > 1400) BE[k] = beachAt(x, z);
  } }, M, 48, 0.07, 0.16);

  // -- rivers on a 20 m grid: the big valleys --
  const KF = 0.24, G = 512, gd = SIZE / G, g2 = G * G, h5 = new Float32Array(g2), up5 = new Float32Array(g2), kf5 = new Float32Array(g2), cap5 = new Float32Array(g2), lid5 = new Float32Array(g2), land5 = new Uint8Array(g2), act5 = new Int32Array(g2);
  let c5 = 0;
  // the course lies in broad natural passes: the rivers shape the ground beneath this lid
  const lidAt = (k, x, z) => { const s = cm.A[k], q = cm.D[k]; if (s < arcOf(3) - 700 || s > arcOf(8) + 300 || q > 890 || (s > arcOf(4) - 200 && s < arcOf(5) + 150)) return 1e4; return Math.max(6, yAt(s) - 85 + Math.max(0, q - 50) * (0.5 + 0.22 * gn(x / 380, z / 380)) + 26 * gn(x / 150, z / 150 + 4)); };
  const baseLevel = (d, b) => d < -lerp(620, 0, b);
  yield* rows((r0, r1) => { for (let j = r0; j < r1; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i, m = (j * 2) * M + i * 2, d = (D[m] + D[m + 1] + D[m + M] + D[m + M + 1]) / 4, b = BE[m], x = (i + 0.5) * gd - HALF, z = (j + 0.5) * gd - HALF;
    if (i < 2 || j < 2 || i > G - 3 || j > G - 3 || baseLevel(d, b)) { h5[k] = 0; continue; }
    const fd = fm.D[m], fs = fm.A[m];
    if (fd < 34) { h5[k] = fTab(fHang, fs); continue; }                    // side valleys drain into the fjord's old valley
    land5[k] = 1; act5[c5++] = k;
    const qx = x + 260 * gn(x / 900, z / 900 + 1.7), qz = z + 260 * gn(x / 900 + 9.2, z / 900);
    const n = polyDist(qx, qz, NORTH_RANGE), s = polyDist(qx, qz, SOUTH_RANGE), low = smooth(1050, 2150, z + 430 * gn(x / 1150, z / 1150 + 4) + 200 * gn(x / 430, z / 430 + 4)) * (1 - smooth(2350, 2750, x));
    let pk = 0; const cx = qx + 170 * gn(x / 360, z / 360 + 11), cz = qz + 170 * gn(x / 360 + 13, z / 360);
    for (let p = 0; p < PEAKS.length; p += 6) { const e = segDist(cx, cz, PEAKS[p], PEAKS[p + 1], PEAKS[p + 2], PEAKS[p + 3]) / PEAKS[p + 4]; if (e < 3) pk = Math.max(pk, PEAKS[p + 5] * Math.exp(-e * e)); }
    let vd = 1e9; for (let p = 0; p < VALLEYS.length; p++) vd = Math.min(vd, polyDist(qx, qz, VALLEYS[p])); const val = 1 - smooth(60, 480, vd);
    const line = Math.max(0.8 * Math.exp(-n * n / 280000), 0.62 * Math.exp(-s * s / 200000)), crag = sat(pk * 1.25 + line * 0.7) * (1 - 0.6 * val);
    let u = (0.17 + 0.8 * line + 1.9 * pk) * (1 - 0.75 * val);
    u *= 1 - 0.975 * low; u *= lerp(1, smooth(-100, 700, d), b);
    up5[k] = u * 24; lid5[k] = lidAt(m, x, z); kf5[k] = KF * (1 + 0.45 * gn(x / 420, z / 420 + 7)) * (1 + 2 * val); cap5[k] = lerp(0.42, 1.34, crag) + 0.24 * gn(x / 380 + 3, z / 380);
    h5[k] = 20 * u + 6 * (1 + gn(x / 130, z / 130)) + 2 * hash(i, j);
  } }, G, 48, 0.16, 0.22);
  const c5h = new Float32Array(g2), r5 = makeRivers(G, gd); yield 0.23;
  for (let t = 0; t < 46; t++) { r5.step(act5, c5, land5, h5, up5, kf5, cap5, lid5);
    for (let a = 0; a < c5; a++) { const k = act5[a]; c5h[k] = (h5[k - 1] + h5[k + 1] + h5[k - G] + h5[k + G]) * 0.25 - h5[k]; } for (let a = 0; a < c5; a++) h5[act5[a]] += c5h[act5[a]] * 0.2; // creep: drowns the smallest gullies, so valleys stay few and wide
    if (t % 2) yield 0.23 + 0.17 * t / 46; }

  // -- the same rivers on the 10 m grid: side gullies --
  const E = new Float32Array(M * M), land = new Uint8Array(M * M), act = new Int32Array(M * M), up = new Float32Array(M * M), kf = new Float32Array(M * M), cap = new Float32Array(M * M), lid = new Float32Array(M * M);
  let count = 0;
  yield* rows((r0, r1) => { for (let j = r0; j < r1; j++) for (let i = 0; i < M; i++) {
    const k = j * M + i, d = D[k]; if (d < -640 || i < 4 || j < 4 || i > M - 5 || j > M - 5) continue;
    const x = mid(i), z = mid(j), wob = 17;      // a small warp hides the grid the rivers ran on
    const u = (x + wob * gn(x / 120, z / 120) + HALF) / gd - 0.5, v = (z + wob * gn(x / 120 + 5, z / 120) + HALF) / gd - 0.5, a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b, o = b * G + a;
    const e = (h5[o] * (1 - fx) + h5[o + 1] * fx) * (1 - fy) + (h5[o + G] * (1 - fx) + h5[o + G + 1] * fx) * fy;
    if (baseLevel(d, BE[k])) { E[k] = 0; continue; }
    if (fm.D[k] < 24) { E[k] = fTab(fHang, fm.A[k]); continue; }
    land[k] = 1; act[count++] = k; const m = (j >> 1) * G + (i >> 1), tall = smooth(30, 260, e);
    E[k] = e + (3 + 11 * tall) * fbm(x / 170, z / 170, 3); up[k] = up5[m] * 0.42; lid[k] = lidAt(k, x, z); kf[k] = KF * 0.42 * (1 + 0.6 * gn(x / 160, z / 160)); cap[k] = cap5[m] * 1.1 + 0.2 * gn(x / 210, z / 210 + 3);
  } }, M, 48, 0.40, 0.46);
  const r1k = makeRivers(M, DX); yield 0.49;
  for (let t = 0; t < 9; t++) { r1k.step(act, count, land, E, up, kf, cap, lid); yield 0.49 + 0.1 * t / 9; }
  const WET = r1k.area;                          // land drained through each texel, for moisture
  { // slopes creep: round off the river-cut edges a little, more on low ground
    const c = E.slice();
    for (let a = 0; a < count; a++) { const k = act[a], q = (c[k - 1] + c[k + 1] + c[k - M] + c[k + M]) * 0.25; E[k] += (q - c[k]) * lerp(0.75, 0.38, smooth(60, 300, c[k])); }
  }
  yield 0.60;

  // -- finish at full resolution: coast, sea bed, fjord, room for the course, rock detail --
  const big = N === M ? E : yield* double(E, M, 0.60, 0.65);
  H = new Float32Array(N * N); NN = N;
  const t1 = arcOf(1), t2 = arcOf(2), t4 = arcOf(4), t6 = arcOf(6), ratio = M / N, ndx = SIZE / N;
  yield* rows((r0, r1) => { for (let j = r0; j < r1; j++) {
    const z = (j + 0.5) * ndx - HALF, v = (j + 0.5) * ratio - 0.5, b0 = Math.max(0, Math.min(M - 2, Math.floor(v))), fy = sat(v - b0);
    for (let i = 0; i < N; i++) {
      const o = j * N + i, u = (i + 0.5) * ratio - 0.5, a0 = Math.max(0, Math.min(M - 2, Math.floor(u))), k = b0 * M + a0;
      if (D[k] < -1050) { H[o] = DEEP; continue; }
      const fx = sat(u - a0), w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, k1 = k + 1, k2 = k + M, k3 = k + M + 1;
      const bi = A => A[k] * w0 + A[k1] * w1 + A[k2] * w2 + A[k3] * w3;
      const x = (i + 0.5) * ndx - HALF, d = bi(D), b = bi(BE);
      let h;
      if (d < -45) h = seaBed(-d, b) + 1.6 * gn(x / 90, z / 90) * smooth(0, 60, -d - 45);
      else {
        // land before the sea and ice cut it
        let e = Math.max(0, big[o]); const high = smooth(45, 220, e);
        const rk = high <= 0 ? 0 : ridged(x / 135 + 0.2 * gn(x / 60, z / 60), z / 135, 4) - 0.55, fine = fbm(x / 26, z / 26, 2);
        const crag = sat((bi(cap) - 0.5) * 1.3); e += high * (lerp(8, 26, crag) * rk + lerp(1.5, 4.5, crag) * fine) + (1 - high) * (6 + 3.5 * gn(x / 420, z / 420) + 0.7 * gn(x / 60, z / 60)) * sat(d / 160);
        if (d > 330) h = e; else {
        // the shore: cliffs with buttresses and ledges, or a beach with a low dune behind it
        const butt = 15 * gn(x / 48, z / 48) + 8 * fine, bend = 34 * gn(x / 700, z / 700 + 2), dn = d + butt * (1 - b);
        const steep = 2.5 + 1.1 * gn(x / 190, z / 190 + 6);
        const cl = strata(Math.max(0, dn - 6) * steep + Math.min(6, dn) * 0.5, bend) * smooth(-4, 26, dn), be = d < 55 ? d * 0.055 : 3 + 3.2 * smooth(55, 95, d) + Math.max(0, d - 95) * 0.16;
        const shore = d <= 0 && b > 0.5 ? be : lerp(cl, be, b);
        if (dn <= 0 && b < 0.5) h = lerp(seaBed(Math.max(0, -dn), 0), seaBed(Math.max(0, -d), 1), b);
        else if (d <= 0) h = seaBed(-d, b); else h = smin(e, shore, 14 * (1 - b) + 3);
        if (dn > 0 && d <= 0 && b < 0.5) h = smin(e, cl, 10) * (1 - b);
        }
      }
      // the fjord: steep walls with gullies cut down them, a sea floor, then a stepped headwall
      const fd = bi(fm.D);
      if (fd < 640) {
        const fs = bi(fm.A), side = fm.L[k] ? 0 : 40, half = fTab(fHalf, fs), g1 = gn(fs / 260 + side, 1.3 + side), g2 = gn(fs / 74 + side, fd / 420), g3 = gn(x / 42, z / 42);
        const w = fd - half - 20 * g1, uw = w - (26 * g2 + 9 * g3) * smooth(-6, 70, w) + 5 * g3;
        const fl = fTab(fFloor, fs), wet = fl < -5 ? 1 : 0;
        const flat = wet ? fl + 2 * gn(x / 60, z / 60) : fl + 7 * gn(x / 95, z / 95) - 6 * Math.abs(gn(x / 34, z / 34)) - 5;
        if (uw < 460) {
          let wall = flat;
          if (uw > 0) { const st = 2.05 + 0.75 * gn(fs / 170 + side, 7.7); wall += uw < 22 ? uw * 1.1 : 24 + (uw - 22) * st; wall = flat + strata(wall - flat, 34 * gn(x / 700, z / 700 + 2)) * smooth(0, 16, uw) ; }
          h = h > flat ? smin(h, wall, uw > 0 ? 18 : 2) : h; if (uw <= 0 && h > flat) h = flat;
        }
      }
      // the course keeps its clear air
      const cdS = bi(cm.D);
      if (cdS < 540) {
        const cs = bi(cm.A), y = yAt(cs); let top = 1e4;
        if (cs > t1 - 250 && cs < t2 + 120) top = Math.max(2, y - 30) + Math.max(0, cdS - 80) * 0.5;
        else if (cs >= t2 + 120 && cs < cm.len - 1250) top = y - 58 + Math.max(0, cdS - 68) * (cs > t4 - 150 && cs < t6 ? 2.8 : 0.95); // inside the fjord its own walls take over
        else if (cs >= cm.len - 1250) top = 11 + Math.max(0, cdS - 230) * 0.12;
        else if (cs > 1050) top = 12 + Math.max(0, cdS - 160) * 0.12;
        if (h > top - 30) h = smin(h, top - 7 * (0.5 + 0.5 * gn(x / 55, z / 55)) * sat((top - 20) / 40), Math.min(24, Math.max(3, top * 0.3)));
      }
      // the airfield
      const qx = Math.max(RUNWAY.x0 - 90 - x, x - (RUNWAY.x1 + 520), 0), qz = Math.max(RUNWAY.z - RUNWAY.width / 2 - 150 - z, z - (RUNWAY.z + RUNWAY.width / 2 + 90), 0), q = Math.sqrt(qx * qx + qz * qz);
      if (q === 0) h = RUNWAY.y; else if (q < 350) h = lerp(h, RUNWAY.y, (1 - smooth(0, 350, q)) * smooth(0, 110, d));
      H[o] = h;
    }
  } }, N, N === M ? 16 : 20, 0.65, 0.79);
  // sea stacks, broken off the cliffs
  for (let s = 0; s < STACKS.length; s += 4) {
    const sx = STACKS[s], sz = STACKS[s + 1], R = STACKS[s + 2], T = STACKS[s + 3];
    around(sx, sz, R * 3, (o, x, z) => { const d = R + 9 * gn(x / 24, z / 24) + 4 * gn(x / 10, z / 10) - Math.hypot(x - sx, z - sz); if (d > -R * 1.6) H[o] = Math.max(H[o], d < 0 ? d * 1.1 : Math.min(strata(d * 4.6, sx), T + 5 * gn(x / 17, z / 17) + 0.1 * d)); });
  }
  yield 0.80;

  placeBuildings(D);
  yield 0.81;

  // -- bakes --
  const H1 = new Float32Array(M * M); // heights at 10 m
  if (N === M) H1.set(H); else for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const o = (j * 2) * N + i * 2; H1[j * M + i] = (H[o] + H[o + 1] + H[o + N] + H[o + N + 1]) / 4; }
  yield 0.82;
  yield* bakeShadow(H1);
  const half = THREE.DataUtils.toHalfFloat, geo = new Uint16Array(M * M * 2);
  yield* rows((a, b) => { for (let k = a * M; k < b * M; k++) { geo[k * 2] = half(S[k]); geo[k * 2 + 1] = half(H1[k]); } }, M, 256, 0.85, 0.87);
  setTex('uGeoTex', geo, M, THREE.RGFormat, THREE.HalfFloatType, false);
  yield* bakeNormals();
  const splat = new Uint8Array(M * M * 4);
  yield* bakeSplat(H1, D, BE, WET, splat);
  setTex('uSplatTex', splat, M, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  yield* bakeBounce(H1, splat);
  const ht = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.generateMipmaps = false; ht.flipY = false; ht.internalFormat = 'R32F'; ht.needsUpdate = true;
  U.uHeightTex.value = ht; U.uHeightN.value = N;
  yield 0.96;
  yield* plantTrees(splat, cm, yAt);
  makeGrid();
  yield 1;
}

/** Visits every texel centre within r of a point. */
function around(cx, cz, r, fn) {
  const dx = SIZE / N, i0 = Math.max(0, Math.floor((cx - r + HALF) / dx)), i1 = Math.min(N - 1, Math.ceil((cx + r + HALF) / dx)), j0 = Math.max(0, Math.floor((cz - r + HALF) / dx)), j1 = Math.min(N - 1, Math.ceil((cz + r + HALF) / dx));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, (i + 0.5) * dx - HALF, (j + 0.5) * dx - HALF);
}
function setTex(name, data, n, format, type, mips) {
  const t = new THREE.DataTexture(data, n, n, format, type);
  t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.flipY = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = mips ? IC.settings.anisotropy : 1; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; U[name].value = t;
  if (mips) IC.onSettings(s => { if (t.anisotropy !== s.anisotropy) { t.anisotropy = s.anisotropy; t.needsUpdate = true; } });
}

// ---- Bakes ------------------------------------------------------------------------------------------------
// Shadow height: the lowest altitude above each point that still sees the sun. One running maximum
// along each ray away from the sun, on lines that keep their own fraction so nothing smears.
// Points close by are lowered so that lit ground stands 10 m clear of its own shadow height.
function* bakeShadow(h1) {
  const sx = IC.SUN.x, sz = IC.SUN.z, hz = Math.hypot(sx, sz), tan = IC.SUN.y / hz, k = -sz / -sx, step = DX * hz / Math.abs(sx), drop = step * tan, GAP = 5;
  // walking +x (away from the sun, which is in the west); j moves by -sz/sx... per column
  const dj = -(sz / -sx), first = Math.min(0, Math.floor(-dj * (M - 1))) , last = Math.max(M, M + Math.ceil(-dj * (M - 1))), lines = last - first + 1, out = new Float32Array(lines * M);
  void k;
  const hv = new Float32Array(M + GAP), run = new Float32Array(M + GAP);
  yield* rows((a, b) => { for (let l = a; l < b; l++) {
    hv.fill(0); run.fill(0); const j0 = l + first;
    for (let i = 0; i < M; i++) {
      const y = j0 + dj * i, jf = Math.floor(y), f = y - jf; let h = 0;
      if (jf >= 0 && jf < M - 1) h = h1[jf * M + i] * (1 - f) + h1[(jf + 1) * M + i] * f; if (h < 0) h = 0;
      const p = i + GAP; hv[p] = h; run[p] = Math.max(h, run[p - 1] - drop);
      let s = run[p - GAP] - drop * GAP;
      for (let m = 1; m < GAP; m++) { const v = hv[p - m] - drop * m - 11 * (1 - m / GAP); if (v > s) s = v; }
      out[l * M + i] = Math.max(s, h - 40);      // no use in going lower: keeps the texture smooth
    }
  } }, lines, 128, 0.82, 0.84);
  S = new Float32Array(M * M); const t = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const l = j - dj * i - first, a = Math.max(0, Math.min(lines - 2, Math.floor(l))), f = sat(l - a); t[j * M + i] = out[a * M + i] * (1 - f) + out[(a + 1) * M + i] * f; }
  yield 0.845;
  for (let j = 0; j < M; j++) { const u = Math.max(0, j - 1) * M, c = j * M, d = Math.min(M - 1, j + 1) * M; for (let i = 0; i < M; i++) S[c + i] = t[c + i] * 0.5 + (t[u + i] + t[d + i] + t[c + Math.max(0, i - 1)] + t[c + Math.min(M - 1, i + 1)]) * 0.125; }
}

function* bakeNormals() {
  const n = N, data = new Uint8Array(n * n * 4), inv = 1 / (2 * SIZE / n), wide = N === 2048 ? 5 : 3;
  yield* rows((a, b) => { for (let j = a; j < b; j++) {
    const u = Math.max(0, j - 1) * n, d = Math.min(n - 1, j + 1) * n, uu = Math.max(0, j - wide) * n, dd = Math.min(n - 1, j + wide) * n, c = j * n;
    for (let i = 0; i < n; i++) {
      const o = (c + i) * 4, h = H[c + i]; if (h === DEEP) { data[o] = data[o + 1] = 128; data[o + 2] = data[o + 3] = 255; continue; }
      const l = i > 0 ? i - 1 : 0, r = i < n - 1 ? i + 1 : i, ll = Math.max(0, i - wide), rr = Math.min(n - 1, i + wide);
      const gx = (H[c + r] - H[c + l]) * inv, gz = (H[d + i] - H[u + i]) * inv, q = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      const near = (H[c + r] + H[c + l] + H[d + i] + H[u + i]) * 0.25 - h, far = (H[c + rr] + H[c + ll] + H[dd + i] + H[uu + i]) * 0.25 - h;
      data[o] = 127.5 - gx * q * 127.5 + 0.5; data[o + 1] = 127.5 - gz * q * 127.5 + 0.5; // the normal is (-gx, 1, -gz)
      data[o + 2] = 255 * sat(0.94 - Math.max(-0.4, near) * 0.16 - Math.max(-1, far) * 0.045); data[o + 3] = 255;
    }
  } }, n, 128, 0.87, 0.90);
  setTex('uNrmTex', data, n, THREE.RGBAFormat, THREE.UnsignedByteType, true);
}

// Fields on the plain: a tilted, slightly bent patchwork. Returns 0..1 dryness-to-lushness; edge() is 1 at a hedge.
const field = { lush: 0, edge: 0 };
function fieldAt(x, z) {
  const c = 0.921, s = 0.391, wx = x + 40 * gn(x / 500, z / 500), wz = z + 40 * gn(x / 500 + 3, z / 500), a = (wx * c + wz * s) / 190, r = Math.floor(a), b = (-wx * s + wz * c) / 118 + hash(r, 5) * 0.9, q = Math.floor(b), fa = a - r, fb = b - q;
  field.lush = hash(r, q); field.edge = Math.min(Math.min(fa, 1 - fa) * 190, Math.min(fb, 1 - fb) * 118);
}
function* bakeSplat(h1, D, BE, wet, out) {
  yield* rows((r0, r1) => { for (let j = r0; j < r1; j++) for (let i = 0; i < M; i++) {
    const k = j * M + i, o = k * 4, h = h1[k], d = D[k]; if (h < -45) { out[o + 1] = 200; continue; }
    const x = mid(i), z = mid(j), l = k - (i ? 1 : 0), r = k + (i < M - 1 ? 1 : 0), u = j ? k - M : k, v = j < M - 1 ? k + M : k;
    const gx = (h1[r] - h1[l]) / (2 * DX), gz = (h1[v] - h1[u]) / (2 * DX), sl = Math.sqrt(gx * gx + gz * gz), b = BE[k];
    const n1 = gn(x / 340, z / 340 + 3), n2 = fbm(x / 95, z / 95 + 8, 3), damp = sat(Math.log2(Math.max(1, wet[k])) / 11);
    let rock = smooth(0.72, 1.12, sl + 0.22 * n2 + 0.25 * smooth(420, 760, h)); rock = Math.max(rock, smooth(560, 800, h + 110 * n2) * smooth(0.25, 0.6, sl + 0.15 * n1));
    let sand = h < 0.4 ? lerp(0.55 * (1 - smooth(0.3, 0.8, sl)), 1, b) : b * (1 - smooth(48, 74, d + 9 * n2)) * (1 - smooth(5, 8, h)); if (h < 0.4 && b < 0.5) rock = Math.max(rock, smooth(0.5, 1, sl));
    sand = Math.max(sand, h > 0.4 && h < 5 ? (1 - smooth(2.5, 5, h)) * (1 - smooth(0.25, 0.5, sl)) : 0); rock *= 1 - sand * 0.9;
    const north = sat(0.5 + gz * 0.9);                 // ground falling to the north faces away from the sun
    const tree = 700 - 90 * n1;
    let forest = smooth(0.02, 0.42, 0.18 + 0.55 * n1 + 0.4 * n2 + 0.42 * damp + 0.22 * north + 0.2 * smooth(0.12, 0.4, sl)) * (1 - smooth(tree - 190, tree, h)) * (1 - smooth(0.8, 1.15, sl)) * (1 - rock) * (1 - sat(sand * 3));
    if (h < 6) forest *= smooth(3, 6, h); if (d < 160) forest *= smooth(20, 160, d + 30 * n2);
    let lush = sat(0.5 + 0.35 * n1 + 0.3 * n2 + 0.5 * (damp - 0.35) + 0.2 * (north - 0.5) - 0.45 * smooth(250, 650, h));
    const plain = smooth(1450, 1950, z + 200 * n1) * (1 - smooth(0.10, 0.2, sl)) * (1 - smooth(60, 110, h)) * smooth(90, 190, d) * (1 - smooth(2500, 2700, x));
    if (plain > 0.01) { // farmland: fields, hedges, a few copses
      fieldAt(x, z); const hedge = (1 - smooth(5, 11, field.edge)) * (hash(Math.floor(x / 170), Math.floor(z / 170)) < 0.72 ? 1 : 0.15), copse = smooth(0.32, 0.55, n2 + 0.25 * n1);
      lush = lerp(lush, sat(0.12 + 0.8 * field.lush + 0.12 * n2), plain); forest = lerp(forest, Math.max(hedge * 0.75, copse), plain);
    }
    const rx = Math.max(RUNWAY.x0 - 700 - x, x - RUNWAY.x1 - 700, 0), rz = Math.max(0, Math.abs(z - RUNWAY.z) - 150), rq = Math.sqrt(rx * rx + rz * rz);
    if (rq < 60) { const w = smooth(0, 60, rq); forest *= w; lush = lerp(0.52 + 0.1 * n2, lush, w); }
    for (let q = 0; q < World.buildings.length; q++) { const p = World.buildings[q], c = Math.abs(p.x - x), e = Math.abs(p.z - z); if (c < 40 && e < 40) forest *= smooth(14, 40, Math.hypot(c, e)); }
    out[o] = 255 * sat(forest); out[o + 1] = 255 * sat(sand); out[o + 2] = 255 * sat(rock); out[o + 3] = 255 * lush;
  } }, M, 32, 0.90, 0.94);
}

// Bounced light and open sky on a 20 m grid.
function* bakeBounce(h1, splat) {
  const n = 512, d = SIZE / n, nn = n * n, h = new Float32Array(nn), out = new Uint8Array(nn * 4), ch = [new Float32Array(nn), new Float32Array(nn), new Float32Array(nn)], sun = IC.SUN, col = U.uSunColor.value, tmp = new Float32Array(nn);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * 2) * M + i * 2; h[j * n + i] = Math.max(0, (h1[o] + h1[o + 1] + h1[o + M] + h1[o + M + 1]) / 4); }
  yield* rows((a, b) => { for (let j = a; j < b; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, o = (j * 2) * M + i * 2, y = h[k], gx = (h[j * n + Math.min(n - 1, i + 1)] - h[j * n + Math.max(0, i - 1)]) / (2 * d), gz = (h[Math.min(n - 1, j + 1) * n + i] - h[Math.max(0, j - 1) * n + i]) / (2 * d);
    const nl = Math.max(0, (-gx * sun.x + sun.y - gz * sun.z) / Math.sqrt(1 + gx * gx + gz * gz)), sh = (S[o] + S[o + 1] + S[o + M] + S[o + M + 1]) / 4, lit = nl * smooth(-9, 7, y - sh) / Math.PI;
    const s = o * 4, F = splat[s] / 255, sa = splat[s + 1] / 255, R = splat[s + 2] / 255, L = splat[s + 3] / 255, g = Math.max(0, 1 - R - sa);
    const water = h1[o] < 0 ? 0.12 : 1, r = (R * 0.19 + sa * 0.33 + g * lerp(0.085, 0.05, L)) * (1 - F) + F * 0.03, gr = (R * 0.145 + sa * 0.27 + g * lerp(0.075, 0.075, L)) * (1 - F) + F * 0.042, bl = (R * 0.10 + sa * 0.19 + g * 0.03) * (1 - F) + F * 0.018;
    ch[0][k] = r * lit * col.x * water; ch[1][k] = gr * lit * col.y * water; ch[2][k] = bl * lit * col.z * water;
  } }, n, 128, 0.94, 0.945);
  for (let c = 0; c < 3; c++) { const a = ch[c], s1 = a.slice(), s2 = a.slice(); blur(s1, n, 2, tmp); blur(s1, n, 1, tmp); blur(s2, n, 6, tmp); blur(s2, n, 5, tmp); for (let k = 0; k < nn; k++) a[k] = s1[k] * 0.55 + s2[k] * 0.45; yield 0.946 + c * 0.002; }
  // how much sky each point sees: the horizon in 8 directions, cosine weighted
  const DIR = [1, 0, 0.7071, 0.7071, 0, 1, -0.7071, 0.7071, -1, 0, -0.7071, -0.7071, 0, -1, 0.7071, -0.7071], ST = [1, 2, 3.5, 6, 10, 17, 28];
  yield* rows((a, b) => { for (let j = a; j < b; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, y = h[k]; let sky = 0;
    for (let q = 0; q < 8; q++) { let t = 0; const vx = DIR[q * 2], vz = DIR[q * 2 + 1];
      for (let s = 0; s < 7; s++) { const p = i + Math.round(vx * ST[s]), r = j + Math.round(vz * ST[s]); if (p < 0 || r < 0 || p >= n || r >= n) break; const g = (h[r * n + p] - y) / (ST[s] * d); if (g > t) t = g; }
      sky += 1 / (1 + t * t); }                      // cos squared of the horizon angle
    sky /= 8; const shut = 0.75 + 0.75 * (1 - sky);     // walled-in ground catches more of its neighbours' light
    out[k * 4] = 255 * sat(ch[0][k] * shut / 4) + 0.5; out[k * 4 + 1] = 255 * sat(ch[1][k] * shut / 4) + 0.5; out[k * 4 + 2] = 255 * sat(ch[2][k] * shut / 4) + 0.5; out[k * 4 + 3] = 255 * sky;
  } }, n, 64, 0.952, 0.958);
  setTex('uGiTex', out, n, THREE.RGBAFormat, THREE.UnsignedByteType, false);
}

// ---- Buildings ----------------------------------------------------------------------------------------------
// w runs along the building's own x, d along its own z, h up; rot turns it about y as three.js does.
function placeBuildings(D) {
  const list = World.buildings = [], r = IC.rand(77), Z = RUNWAY.z;
  const coast = (x, z) => D[Math.floor((z + HALF) / DX) * M + Math.floor((x + HALF) / DX)];
  const put = (kind, x, z, rot, w, h, d, y) => { const g = y === undefined ? height(x, z) : y; list.push({ kind, x, y: g, z, rot, w, h, d }); return list[list.length - 1]; };
  const level = b => { const c = Math.cos(b.rot), s = Math.sin(b.rot); around(b.x, b.z, Math.hypot(b.w, b.d) / 2 + 22, (o, x, z) => { // a flat pad, eased out over 14 m
    const px = x - b.x, pz = z - b.z, lx = Math.abs(px * c - pz * s) - b.w / 2 - 6, lz = Math.abs(px * s + pz * c) - b.d / 2 - 6, q = Math.hypot(Math.max(0, lx), Math.max(0, lz)); if (q < 14) H[o] = lerp(H[o], b.y, 1 - smooth(0, 14, q)); }); };
  const free = (x, z, rad) => { for (const b of list) if (Math.hypot(b.x - x, b.z - z) < rad + Math.max(b.w, b.d) / 2) return false; return true; };
  // the airfield, north of the strip
  put('hangar', -1270, Z - 108, 0, 46, 13, 32); put('hangar', -1185, Z - 102, 0, 24, 8.5, 20); put('hangar', -1147, Z - 102, 0, 24, 8.5, 20);
  put('tower', -1345, Z - 92, 0, 8, 19, 8); put('shed', -1384, Z - 98, 0, 12, 4.5, 8);
  // the village: one street along the shore, one lane inland, a chapel where they meet
  let vx = VILLAGE.x, vz = VILLAGE.z; while (coast(vx, vz) > 130 && vz < 3200) vz += 10; while (coast(vx, vz) < 130 && vz > 1800) vz -= 10;
  const gx = coast(vx + 60, vz) - coast(vx - 60, vz), gz = coast(vx, vz + 60) - coast(vx, vz - 60), gl = Math.hypot(gx, gz) || 1, ix = gx / gl, iz = gz / gl, ax = -iz, az = ix; // i: inland, a: along the shore
  const face = Math.atan2(ix, iz), chapel = put('chapel', vx + ix * 62 + ax * 26, vz + iz * 62 + az * 26, face + Math.PI / 2, 21, 9, 9.5); level(chapel);
  let made = 0;
  const house = (px, pz, rot) => { if (made >= 36) return; const c = coast(px, pz); if (c < 62 || !free(px, pz, 8.5)) return; const y = height(px, pz); if (y < 3 || y > 45) return; level(put('house', px, pz, rot + (r() - 0.5) * 0.16, 9 + r() * 4, 5.2 + r() * 2.2, 7 + r() * 1.6)); made++; };
  for (let s = -250; s <= 250; s += 21) for (const side of [-1, 1]) { if (r() < 0.12) continue; const bend = 26 * Math.sin(s / 130), off = bend + side * (14 + r() * 4), t = s + (r() - 0.5) * 6; house(vx + ax * t + ix * off, vz + az * t + iz * off, face); }
  for (let s = 95; s <= 330; s += 22) for (const side of [-1, 1]) { if (r() < 0.15) continue; const off = side * (13 + r() * 4) + 22 * Math.sin(s / 90); house(vx + ix * s + ax * off, vz + iz * s + az * off, face + Math.PI / 2); }
  for (const [s, off] of [[-330, 120], [330, 150], [-190, 260], [210, 290]]) { const bx = vx + ax * s + ix * off, bz = vz + az * s + iz * off, y = height(bx, bz); if (coast(bx, bz) > 70 && y > 3 && y < 60 && free(bx, bz, 16)) level(put('barn', bx, bz, face + (r() - 0.5), 18, 8, 11)); }
  // the pier: from the sand out over the shallows; its base is the sea surface, its deck 3 m up
  let s = 0; while (s < 400 && coast(vx - ix * s, vz - iz * s) > 14) s += 4;
  put('pier', vx - ix * (s + 48), vz - iz * (s + 48), face, 4.5, 3, 120, 0);
  // the lighthouse: on the headland's seaward edge, well to the side of gate 3
  const g3 = IC.gates[2]; let best = null;
  for (let a = 0; a < 24; a++) for (let q = 95; q <= 210; q += 12) { const px = g3.pos.x + Math.cos(a / 24 * 6.2832) * q, pz = g3.pos.z + Math.sin(a / 24 * 6.2832) * q, side = Math.abs((px - g3.pos.x) * g3.dir.z - (pz - g3.pos.z) * g3.dir.x), c = coast(px, pz); if (px < g3.pos.x || side < 88 || c < 42) continue; const y = height(px, pz), rough = Math.abs(height(px + 12, pz) - height(px - 12, pz)) + Math.abs(height(px, pz + 12) - height(px, pz - 12)), sc = y - rough * 5 - c * 0.35; if (!best || sc > best.sc) best = { sc, px, pz }; }
  if (!best) best = { px: g3.pos.x + 100, pz: g3.pos.z };
  level(put('lighthouse', best.px, best.pz, 0, 8, 27, 8));
}

// ---- Trees ------------------------------------------------------------------------------------------------------
function treeHeight(kind, scale) { return (kind === 0 ? PINE_H : LEAF_H) * scale; }
function* plantTrees(splat, cm, yAt) {
  const MAX = IC.CHEAP ? 6000 : Math.round(tune.world_trees), pitch = 9.5, C = Math.floor(SIZE / pitch), r = IC.rand(4242), bx = [], keep = 1024 * 16;
  // first pass: how likely a tree is on each jittered-grid spot; scaled so the total lands on MAX
  const chance = new Float32Array(C * C); let sum = 0;
  yield* rows((a, b) => { for (let j = a; j < b; j++) for (let i = 0; i < C; i++) {
    const x = (i + 0.5) * pitch - HALF, z = (j + 0.5) * pitch - HALF, k = Math.min(M - 1, ((z + HALF) / DX) | 0) * M + Math.min(M - 1, ((x + HALF) / DX) | 0), f = splat[k * 4] / 255; if (f < 0.12) continue;
    const near = lerp(1, 0.4, smooth(500, 890, cm.D[k])); chance[j * C + i] = Math.min(1, f * 1.15) * f * near; sum += chance[j * C + i]; } }, C, 180, 0.96, 0.97);
  void keep;
  const gain = Math.min(1.6, MAX * 1.03 / Math.max(1, sum)), out = new Float32Array(MAX * 6), CELL = 512, CN = Math.ceil(SIZE / CELL); let n = 0;
  for (let cj = 0; cj < CN; cj++) { for (let ci = 0; ci < CN; ci++) {
    const start = n, x0 = ci * CELL, z0 = cj * CELL, i0 = Math.ceil(x0 / pitch - 0.5), i1 = Math.ceil((x0 + CELL) / pitch - 0.5), j0 = Math.ceil(z0 / pitch - 0.5), j1 = Math.ceil((z0 + CELL) / pitch - 0.5);
    for (let j = j0; j < j1 && j < C; j++) for (let i = i0; i < i1 && i < C; i++) {
      const c = chance[j * C + i]; if (c === 0) continue; const a = r(), jx = r(), jz = r(), sc = r(), yaw = r(), kd = r(); if (a > c * gain || n >= MAX) continue;
      const x = (i + 0.5 + (jx - 0.5) * 0.62) * pitch - HALF, z = (j + 0.5 + (jz - 0.5) * 0.62) * pitch - HALF, y = height(x, z); if (y < 2.5) continue;
      const gx = (height(x + 6, z) - height(x - 6, z)) / 12, gz = (height(x, z + 6) - height(x, z - 6)) / 12; if (gx * gx + gz * gz > 1.35) continue;
      const north = sat(0.5 + gz * 0.9), pine = sat(smooth(60, 330, y + 130 * (north - 0.5) + 90 * gn(x / 300, z / 300)) * 0.94 + 0.05), kind = kd < pine ? 0 : 1;
      const scale = 0.7 + 0.7 * Math.sqrt(sc) * (1 - 0.35 * smooth(380, 640, y)), th = treeHeight(kind, scale);
      if (Math.abs(z - RUNWAY.z) < 150 && x > RUNWAY.x0 - 700 && x < RUNWAY.x1 + 700) continue;
      const k = ((z + HALF) / DX | 0) * M + ((x + HALF) / DX | 0); if (cm.D[k] < 64 && y + th > yAt(cm.A[k]) - 47) continue;
      let blocked = false; for (let q = 0; q < World.buildings.length; q++) { const b = World.buildings[q], ex = b.x - x, ez = b.z - z; if (ex * ex + ez * ez < 400 + (b.w * b.w + b.d * b.d) / 4 && Math.hypot(ex, ez) < Math.hypot(b.w, b.d) / 2 + 6) { blocked = true; break; } }
      if (blocked) continue;
      const o = n++ * 6; out[o] = x; out[o + 1] = y - 0.15; out[o + 2] = z; out[o + 3] = scale; out[o + 4] = yaw * Math.PI * 2; out[o + 5] = kind;
    }
    if (n > start) bx.push({ x: x0 + CELL / 2 - HALF, z: z0 + CELL / 2 - HALF, start, count: n - start });
  } if (cj % 3 === 2) yield 0.97 + 0.025 * cj / CN; }
  World.trees = { count: n, data: out.subarray(0, n * 6) }; World.treeCells = bx;
}

// ---- Queries -----------------------------------------------------------------------------------------------------
/** Ground height in metres; -60 outside the map. The same bilinear rule as groundH in core.js. */
function height(x, z) {
  const u = (x / SIZE + 0.5) * NN - 0.5, v = (z / SIZE + 0.5) * NN - 0.5;
  if (!H || !(u >= 0 && v >= 0 && u <= NN - 1.001 && v <= NN - 1.001)) return DEEP;
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * NN + i;
  const a = H[o] + (H[o + 1] - H[o]) * f, b = H[o + NN] + (H[o + NN + 1] - H[o + NN]) * f; return a + (b - a) * g;
}
/** Unit ground normal at a point, written into out (a Vector3). */
function normal(x, z, out) {
  const e = SIZE / NN, gx = (height(x + e, z) - height(x - e, z)) / (2 * e), gz = (height(x, z + e) - height(x, z - e)) / (2 * e), q = 1 / Math.sqrt(1 + gx * gx + gz * gz);
  return out.set(-gx * q, q, -gz * q);
}
/** Lowest altitude above a point that still sees the sun, metres (about 11 m under lit level ground). */
function geoShadow(x, z) {
  if (!S) return -100; const u = Math.max(0, Math.min(M - 1.001, (x / SIZE + 0.5) * M - 0.5)), v = Math.max(0, Math.min(M - 1.001, (z / SIZE + 0.5) * M - 0.5));
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * M + i; return (S[o] * (1 - f) + S[o + 1] * f) * (1 - g) + (S[o + M] * (1 - f) + S[o + M + 1] * f) * g;
}

const GC = 32, GN = SIZE / GC; let gStart = null, gItem = null;
function makeGrid() { // trees sorted into 32 m squares
  const t = World.trees, d = t.data, cell = i => Math.min(GN - 1, Math.max(0, ((d[i * 6 + 2] + HALF) / GC) | 0)) * GN + Math.min(GN - 1, Math.max(0, ((d[i * 6] + HALF) / GC) | 0));
  gStart = new Int32Array(GN * GN + 1); gItem = new Int32Array(t.count);
  for (let i = 0; i < t.count; i++) gStart[cell(i) + 1]++; for (let i = 0; i < GN * GN; i++) gStart[i + 1] += gStart[i];
  const at = gStart.slice(); for (let i = 0; i < t.count; i++) gItem[at[cell(i)]++] = i;
}
const hit = { kind: 'tree', x: 0, z: 0 };
/** Does a ball touch a tree or a building? Returns a shared {kind, x, z}, or null. */
function collide(pos, radius) {
  const x = pos.x, y = pos.y, z = pos.z, bl = World.buildings;
  for (let q = 0; q < bl.length; q++) {
    const b = bl[q]; if (y - radius > b.y + b.h || y + radius < b.y) continue; const px = x - b.x, pz = z - b.z, R = (b.w + b.d) / 2 + radius; if (px > R || px < -R || pz > R || pz < -R) continue;
    const c = Math.cos(b.rot), s = Math.sin(b.rot), ex = Math.max(0, Math.abs(px * c - pz * s) - b.w / 2), ez = Math.max(0, Math.abs(px * s + pz * c) - b.d / 2), ey = Math.max(0, y - b.y - b.h, b.y - y);
    if (ex * ex + ey * ey + ez * ez < radius * radius || (ex === 0 && ez === 0 && ey === 0)) { hit.kind = 'building'; hit.x = b.x; hit.z = b.z; return hit; }
  }
  if (!gStart) return null; const d = World.trees.data, frac = tune.world_tree_hit, reach = radius + 2;
  const i0 = Math.max(0, Math.floor((x - reach + HALF) / GC)), i1 = Math.min(GN - 1, Math.floor((x + reach + HALF) / GC)), j0 = Math.max(0, Math.floor((z - reach + HALF) / GC)), j1 = Math.min(GN - 1, Math.floor((z + reach + HALF) / GC));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let a = gStart[j * GN + i], e = gStart[j * GN + i + 1]; a < e; a++) {
    const o = gItem[a] * 6, th = treeHeight(d[o + 5], d[o + 3]); if (y - radius > d[o + 1] + th || y + radius < d[o + 1]) continue;
    const ex = x - d[o], ez = z - d[o + 2], R = radius + frac * th * 0.3; if (ex * ex + ez * ez < R * R) { hit.kind = 'tree'; hit.x = d[o]; hit.z = d[o + 2]; return hit; } // a crown is about 0.3 of its height in radius
  }
  return null;
}
/** How clearly a hears or sees b past the hills: 1 clear, 0 blocked, soft between. */
function lineOfSight(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.sqrt(dx * dx + dy * dy + dz * dz), n = Math.max(4, Math.min(40, Math.ceil(len / 40))); let open = 1;
  for (let i = 1; i < n; i++) { const t = i / n, over = a.y + dy * t - height(a.x + dx * t, a.z + dz * t), soft = 4 + 30 * Math.min(t, 1 - t); const v = sat(over / soft + 0.5); if (v < open) { open = v; if (v <= 0) return 0; } }
  return open;
}
/** How closed in a place is by ground around it: 0 open air, 1 deep canyon. */
function enclosure(pos) {
  let s = 0; const g = Math.max(0, height(pos.x, pos.z));
  for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, c = Math.cos(a), k = Math.sin(a); let t = 0; for (let r = 70; r < 420; r += 85) { const v = (height(pos.x + c * r, pos.z + k * r) - pos.y) / r; if (v > t) t = v; } s += t / Math.sqrt(1 + t * t); }
  return sat(s / 8 * 1.7) * (1 - 0.6 * smooth(150, 400, pos.y - g));
}
/** Upward air speed where wind climbs a slope (downward behind it), m/s. wind: where the air is going, m/s. */
function ridgeLift(pos, wind) {
  const w = Math.sqrt(wind.x * wind.x + wind.z * wind.z); if (w < 0.01) return 0;
  const ux = wind.x / w, uz = wind.z / w, e = 90, g0 = Math.max(0, height(pos.x, pos.z)), a = Math.max(0, height(pos.x + ux * e, pos.z + uz * e)), b = Math.max(0, height(pos.x - ux * e, pos.z - uz * e));
  const rise = Math.max(-0.9, Math.min(0.9, (a - b) / (2 * e))), agl = Math.max(0, pos.y - (g0 + Math.max(a, b)) / 2);
  return w * rise * (rise < 0 ? 0.55 : 1) * Math.exp(-agl / tune.world_lift_depth) * smooth(0, 25, pos.y - g0) * tune.world_ridge_lift;
}
})();
