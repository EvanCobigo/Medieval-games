// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?
// Date: 2026-12-27
// The office on screen: city, street, room, furniture, light, a tortoise, and people whose every
// move is picked from the state of the game (each one can say why). Nothing here knows the future.
// Slow layers (sky, window view, street, room, light) are painted once and kept; one is redone
// per picture when the light, season or furniture changes.
'use strict';
const Office = (() => {
  const { C, GLOW, BAYER, SHADE } = Art, G = c => c + GLOW;
  const WALL = 74, CLEAR = 255, PANE = 254;      // PANE: glass, shows the city
  const STOREY = 26, PAVE = 8, ROAD = 20, G0 = -STOREY; // the shop floor under the room, then the street round its corner
  const EDGE = 99;                               // the building's outer faces, in floor units
  const hash = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  let vs = 7; const vrnd = () => hash(vs = (vs + 0x9e3779b9) | 0); // for looks only, never for prices
  const tune = (k, d) => { const c = (typeof CONFIG !== 'undefined' ? CONFIG : {})[k]; return c && c.value !== undefined ? c.value : d; };
  let top = 34, bottom = 340, W, H;
  let far, view, street, room, sunny, base, inside, light, level; // layers and maps, all W x H
  let phase = null, shown = null, jobs = [], roomKey = '', deskKey = '', lastT = 0; // phase: where the light is in the year, 0..12
  const cooler = S => S.best >= tune('decor_cooler', 12000), shelf = S => S.best >= tune('decor_shelf', 15000), brass = S => S.best >= tune('decor_lamp', 20000);

  const crisp = f => (f - 0.3) / 0.4;             // keeps the dots to a narrow band between two flat colours
  const tight = f => (f - 0.42) / 0.16;           // tighter still, for light on the floor
  const dot = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16;
  /** Fits the picture between two rows. share: how much of the spare height goes above the room. */
  function layout(t, b, share = 0.5) {
    W = Art.W; H = Art.H; top = t; bottom = b;
    const gap = Math.max(4, Math.floor((b - t - WALL - EDGE - STOREY - PAVE - ROAD - 6) * share));
    Art.origin(W >> 1, t + gap + WALL);
    [far, view, street, room, sunny, base, inside, level] = Array.from({ length: 8 }, () => new Uint8Array(W * H));
    light = new Float32Array(W * H); redo();
    for (let i = -3; i < 96; i++) for (let j = -3; j < 96; j++) { mark(Art.sx(i, j), Art.sy(i, j)); mark(Art.sx(i, j) - 1, Art.sy(i, j)); }
    for (let u = 0; u < 96; u++) for (let v = 0; v < WALL + 3; v++) { mark(Art.sx(u, 0), Art.sy(u, 0, v)); mark(Art.sx(0, u) - 1, Art.sy(0, u, v)); }
  }
  const mark = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) inside[y * W + x] = 1; };
  /** Forget the painted layers: after a desk is placed, a save is loaded or the size changes. */
  function redo() { shown = null; roomKey = deskKey = ''; jobs = []; }

  // ---- The year: spring morning, summer noon, golden autumn, long winter night
  const YEAR = [ // month, sky from the top down, far towers, near towers, windows lit, room darkness, street darkness
    [0, [C.ink, C.navy, C.navy, C.plum], C.plum, C.plum1, 0.6, 3.05, 2.9],
    [0.9, [C.ink, C.navy, C.navy, C.plum], C.plum, C.plum1, 0.6, 3.05, 2.9],
    [1.7, [C.blue, C.mauve, C.rose, C.skin3], C.mauve, C.plum, 0.35, 1.9, 1.9],
    [2.5, [C.steel, C.sky, C.pale, C.cream], C.sky, C.steel, 0.12, 1, 1],
    [5, [C.steel, C.sky, C.sky, C.pale], C.sky, C.steel, 0.03, 1, 1],
    [7.6, [C.steel, C.sky, C.sky, C.pale], C.sky, C.steel, 0.03, 1, 1],
    [8.4, [C.steel, C.sky, C.cream, C.amber], C.skin3, C.rose, 0.08, 1, 1],
    [9.2, [C.steel, C.skin3, C.amber, C.yellow], C.rose, C.mauve, 0.2, 1.1, 1.1],
    [9.9, [C.plum, C.rose, C.orange, C.amber], C.mauve, C.plum, 0.4, 1.75, 1.7],
    [10.6, [C.ink, C.navy, C.plum, C.plum], C.plum, C.plum1, 0.6, 3.05, 2.9],
    [12, [C.ink, C.navy, C.navy, C.plum], C.plum, C.plum1, 0.6, 3.05, 2.9]];
  const AIR = [C.ink, C.plum1, C.plum, C.mauve, C.rose, C.navy, C.blue, C.steel, C.sky, C.pale, C.orange, C.amber, C.yellow, C.cream, C.skin3];
  const melt = (a, b, m) => { // the nearest sky colour part way between two
    if (m <= 0 || a === b) return a; if (m >= 1) return b;
    const p = Art.RGB[a], q = Art.RGB[b], c = [0, 1, 2].map(i => p[i] + (q[i] - p[i]) * m); let best = a, bd = 1e9;
    for (const k of AIR) { const r = Art.RGB[k], d = 2 * (r[0] - c[0]) ** 2 + 4 * (r[1] - c[1]) ** 2 + 3 * (r[2] - c[2]) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  };
  function airAt(ph) {
    let k = 0; while (k < YEAR.length - 2 && ph >= YEAR[k + 1][0]) k++;
    const a = YEAR[k], b = YEAR[k + 1], m = (ph - a[0]) / (b[0] - a[0]), n = i => a[i] + (b[i] - a[i]) * m;
    return { ph, sky: a[1].map((c, i) => melt(c, b[1][i], m * 1.3 - i * 0.1)), far: melt(a[2], b[2], m), near: melt(a[3], b[3], m), lit: n(4), room: n(5), out: n(6), night: n(6) > 1.5 };
  }
  let air = airAt(0);
  const seasonAt = m => { m = (m + 12) % 12; return m < 2 || m >= 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn'; };
  const snow = ph => Math.max(0, Math.min(1, ph > 6 ? (ph - 10.7) * 2.5 : (2.2 - ph) * 2)); // share of the ground under snow

  // ---- The city behind
  function city(ground, height, y1, skyTop, skyH) { sky(y1, skyTop, skyH); towers(ground, height * 0.84, air.far, 11, 0, y1); towers(ground, height * 0.6, air.near, 47, 1, y1); }
  function sky(y1, skyTop, skyH) { // paints the current buffer; nothing under y1
    const y0 = skyTop, ph = air.ph;
    for (let y = top; y < y1; y++) {
      const p = Math.max(0, Math.min(2.99, (y - y0) / skyH * 3)), i = p | 0, f = crisp(p - i), a = G(air.sky[i]), b = G(air.sky[i + 1]);
      if (f <= 0 || f > 1) Art.rect(0, y, W, 1, f <= 0 ? a : b); else for (let x = 0; x < W; x++) Art.px(x, y, dot(x, y) < f ? b : a);
    }
    const day = ph > 1.5 && ph < 10.1, t = day ? (ph - 1.5) / 8.6 : ((ph + 1.9) % 12) / 3.4;
    const mx = Math.round(W * (0.12 + 0.76 * t)), my = Math.round(y0 + 8 + skyH * (day ? 0.62 - 0.6 * Math.sin(Math.PI * t) : 0.16 - 0.1 * Math.sin(Math.PI * t)));
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y < 40 && (day || (x - 3) ** 2 + (y + 2) ** 2 > 30)) Art.px(mx + x, my + y, G(day ? ph > 8.3 || ph < 2.2 ? C.yellow : C.white : C.cream));
    if (air.out > 2) for (let i = 0; i < 46; i++) if (hash(i * 31) < (air.out - 2) * 1.2) Art.px(Math.floor(hash(i + 900) * W), Math.floor(y0 + hash(i + 500) * skyH * 0.6), G(i % 5 ? C.steel : C.cream));
    if (air.out < 2) for (let i = 0; i < 5; i++) { // clouds, sliding with the year
      const cx = Math.floor((hash(i + 70) * 1.4 + ph * 0.09) % 1.25 * W) - 20, cy = Math.floor(y0 + skyH * (0.05 + 0.13 * i)), warm = ph > 8.5 || ph < 2.2, c = G(warm ? C.skin3 : C.white), d = G(warm ? C.rose : C.pale);
      [9, 17, 25, 30].forEach((w, r) => Art.rect(cx + ((30 - w) >> 1) + (r === 0 ? 4 : r === 1 ? -2 : 0), cy + r, w, 1, r === 3 ? d : c));
    }
  }
  function towers(ground, tall, col, seed, near, y1) {
    const dark = SHADE[2][col], late = air.night;
    for (let x = -4, i = 0; x < W + 4; i++) {
      const w = 11 + Math.floor(hash(seed + i * 7) * 13), h = Math.floor(tall * (0.45 + 0.55 * hash(seed + i * 13))), y = ground - h, kind = hash(seed + i * 17);
      Art.rect(x, y, w, y1 - y, G(col)); Art.rect(x + w - 2, y, 2, y1 - y, G(dark));
      if (kind < 0.3) { Art.rect(x + 3, y - 4, w - 7, 4, G(col)); Art.rect(x + (w >> 1), y - 11, 1, 7, G(dark)); if (late) Art.px(x + (w >> 1), y - 12, G(C.red)); }
      else if (kind < 0.55) { Art.rect(x + 2, y - 5, 5, 4, G(dark)); Art.px(x + 2, y - 1, G(dark)); Art.px(x + 6, y - 1, G(dark)); Art.rect(x + 3, y - 6, 3, 1, G(dark)); }
      else if (kind < 0.75) for (let k = 0; k < (w >> 1); k++) Art.rect(x + k, y - k - 1, Math.max(0, w - 2 * k), 1, G(k % 2 ? col : dark));
      for (let wy = y + 4, r = 0; wy < y1 - 2; wy += near ? 5 : 4, r++) for (let wx = x + 2, q = 0; wx < x + w - 3; wx += 3, q++) {
        const v = hash(seed + i * 101 + r * 11 + q * 3);
        Art.rect(wx, wy, near ? 2 : 1, near ? 3 : 2, G(v < air.lit && late ? (v < air.lit * 0.6 ? C.amber : C.yellow) : v < air.lit ? C.white : dark));
      }
      x += w + (hash(seed + i * 19) < 0.3 ? 2 : 0);
    }
  }

  // ---- The street: the shop floor under the office, pavement, road and the little park over it
  const SHOPS = { bread: [3, 58], door: [64, 98], toys: [54, 99], cafe: [3, 47] }; // along each face
  const glassy = (u, v, wide) => u % wide === 0 || v === 11 ? 1 : 0;
  function shopLeft(u, v) { // u from the left end, v up from the pavement
    const lit = air.night, edge = u === 0 || u > 100;
    if (v > 23) return v === 25 ? C.tan : C.wood3; if (v === 23) return C.wood0;
    if (u >= SHOPS.bread[0] && u < SHOPS.bread[1]) {
      const q = u - SHOPS.bread[0];
      if (v > 13) return v === 14 || v === 22 || q === 0 || q === 54 ? C.wood0 : C.wood1;
      if (q === 0 || q === 54 || v < 3) return v === 2 ? C.wood3 : C.wood1;
      if (q > 38 && q < 51) { // the shop door
        if (q === 39 || q === 50 || v === 13) return C.wood0; if (v < 5 || q === 40 || q === 49) return C.wood; if (q === 48 && v === 7) return C.amber;
        return lit ? G(C.amber) : C.steel;
      }
      if (q > 50 || q === 38) return C.wood1;
      if (glassy(q, v, 12)) return C.wood1;
      const s = v < 7 ? v - 3 : v - 8, n = Math.floor(q / 6) + (v < 7 ? 0 : 9), m = q % 6; // two shelves of loaves
      if (v === 7) return C.wood;
      if (s < 2 + (hash(n * 7) > 0.5 ? 1 : 0) && m > 0 && m < 5) return s === (hash(n * 7) > 0.5 ? 2 : 1) ? (lit ? G(C.tan) : C.wood3) : lit ? G(C.wood3) : C.wood;
      return lit ? G(C.amber) : C.navy;
    }
    if (u >= SHOPS.door[0] && u < SHOPS.door[1]) { // our own front door, between two stone posts
      const q = u - SHOPS.door[0], w = 33;
      if (q < 4 || q >= w - 3) return (q === 1 || q === w - 2) && v > 2 && v < 20 ? C.grey3 : v < 3 || v > 19 ? C.grey3 : C.grey;
      if (v > 18) return v === 22 ? C.grey3 : v === 19 ? C.grey1 : q > 13 && q < 20 && v > 19 ? C.wood3 : C.grey;
      if (v > 14) return v === 15 || q % 9 === 4 ? C.wood0 : lit ? G(C.amber) : C.steel;
      if (q < 8 || q > 25) return v < 2 ? C.grey1 : C.red1;
      if (q === 8 || q === 16 || q === 17 || q === 25 || v === 14) return C.teal1;
      if (v < 2) return C.grey3;
      if ((q === 15 || q === 18) && (v === 6 || v === 7)) return C.amber;
      return v > 7 && q !== 9 && q !== 15 && q !== 18 && q !== 24 ? (lit ? G(C.yellow) : C.sky) : v === 7 || v === 3 ? C.teal1 : C.teal;
    }
    return edge ? C.wood0 : (v % 4 === 0 || (u + (v >> 2) * 4) % 8 === 0) ? C.wood0 : C.red1;
  }
  function shopRight(u, v) { // u from the building's far corner toward the near one
    const lit = air.night;
    if (v > 23) return v === 25 ? C.wood3 : C.wood1; if (v === 23) return C.wood0;
    for (const name of ['cafe', 'toys']) {
      const [a, b] = SHOPS[name]; if (u < a || u >= b) continue;
      const q = u - a, w = b - a, wood = name === 'cafe' ? [C.wood0, C.wood1, C.wood1] : [C.navy, C.blue, C.navy];
      if (v > 13) return v === 14 || v === 22 || q === 0 || q === w - 1 ? C.plum1 : wood[1];
      if (q === 0 || q === w - 1 || v < 3) return v === 2 ? wood[1] : wood[2];
      const door = name === 'cafe' ? q > 30 && q < 42 : q > 1 && q < 13;
      if (door) { const k = name === 'cafe' ? q - 30 : q - 1; return k === 1 || k === 11 || v === 13 ? wood[2] : v < 5 || k === 2 || k === 10 ? wood[1] : k === 3 && v === 7 ? C.amber : lit ? G(C.amber) : C.blue; }
      if (glassy(q, v, name === 'cafe' ? 10 : 11)) return wood[1];
      if (name === 'toys') { // blocks, a ball, a bear, stacked in the window
        const n = Math.floor(q / 6), m = q % 6, h = 2 + Math.floor(hash(n * 23 + 5) * 4), c = [C.red, C.green, C.amber, C.steel, C.wood3][n % 5];
        if (v - 3 < h && m > 0 && m < 5) return v - 3 === h - 1 && (m === 1 || m === 4) && n % 2 ? (lit ? G(C.amber) : C.plum1) : lit ? G(c) : SHADE[2][c];
      } else { // a counter with two lamps over it
        if (v < 6) return v === 5 ? (lit ? G(C.tan) : C.wood) : C.wood0;
        if (v === 9 && q % 10 === 5) return lit ? G(C.white) : C.rose; if (v === 10 && q % 10 > 3 && q % 10 < 7) return lit ? G(C.teal) : C.teal1;
        if (v < 8 && q % 10 > 1 && q % 10 < 4) return lit ? G(C.wood0) : C.plum;
      }
      return lit ? G(name === 'cafe' ? C.yellow : C.amber) : C.plum1;
    }
    return v % 4 === 0 || (u + (v >> 2) * 4) % 8 === 0 ? C.plum1 : C.wood0;
  }
  const alongL = v => (u, dv, c) => Art.px(Art.sx(u - 3, EDGE), Art.sy(u - 3, EDGE, G0 + v + dv), c);          // text on the left face
  const alongR = v => (u, dv, c) => Art.px(Art.sx(EDGE, EDGE - 1 - u), Art.sy(EDGE, EDGE - 1 - u, G0 + v + dv), c); // and on the right one, read toward the back
  function awning(left, a, b, z, c1, c2) { // slopes out over the pavement; a, b along the face, as that face counts
    for (let u = a; u < b; u++) for (let k = 0; k <= 3; k++) {
      const c = Math.floor((u - a) / 5) % 2 ? c1 : c2, X = left ? u - 3 : EDGE + k, Y = left ? EDGE + k : u - 3, x = Art.sx(X, Y) - (left ? 0 : 1);
      const Z = G0 + z - (k >> 1), y = Art.sy(X, Y, Z);
      Art.px(x, y, c); Art.px(x, y + 1, c); if (k === 3 && (u - a) % 5 !== 4) Art.px(x, y + 2, SHADE[2][c]);
    }
  }
  function groundAt(X, Y, e, a, sn, season) { // e: how far out from the building, a: along it
    if (e < PAVE) return e < 1 ? C.grey1 : e > PAVE - 2 ? C.grey3 : (a % 9 === 0 || e === 4) ? C.grey1 : C.grey;
    const r = e - PAVE;
    if (r < ROAD) {
      const cross = a > 76 && a < 88 && Math.min(X, Y) < EDGE; // a crossing on each arm, by the corner
      if (cross && r > 1 && r < ROAD - 2) return r % 4 < 2 ? C.grey3 : C.grey1;
      if (r === 0) return C.plum1; if (r === 9 && a % 10 < 5 && !(a > 70 && a < 94) && a < 100) return C.grey;
      return hash(Math.floor(a / 3) * 71 + r * 13) < 0.05 ? C.plum : C.grey1;
    }
    const q = r - ROAD;
    if (q === 0) return C.grey3; if (q < 4) return a % 9 === 0 ? C.grey1 : C.grey;
    const n = hash(X * 331 + Y * 77), path = Math.abs(X - Y) < 7 || (q > 24 && q < 32), round = Math.hypot(X - 158, Y - 158);
    if (round < 9) return round < 6.5 ? (n < 0.12 ? C.pale : (X + Y) % 7 === 0 ? C.sky : sn > 0.6 ? C.pale : C.steel) : round < 7.5 ? C.grey1 : C.grey3; // a round pond
    if (round < 15 || path) return n < sn ? (n * 13 % 1 < 0.1 ? C.grey : C.grey3) : n < 0.93 ? C.wood : C.wood1;
    if (q === 4) return n < sn ? C.sky : C.teal1;
    const patch = hash((X >> 3) * 53 + ((Y + (X >> 4)) >> 2) * 211), tuft = hash((X >> 1) * 331 + (Y >> 1) * 77);
    if (patch < sn) return tuft < 0.05 ? C.sky : C.pale;
    const low = patch * 7 % 1 < 0.17;
    if (season === 'autumn') return tuft < (low ? 0.2 : 0.035) ? (tuft * 91 % 1 < 0.5 ? C.orange : C.wood3) : low ? C.teal : C.green;
    if (season === 'spring') return n < 0.018 ? C.skin3 : tuft < 0.05 ? C.green : low ? C.green : tuft < 0.1 ? C.lime : C.green;
    return tuft < 0.05 ? C.teal : low ? C.teal : C.green;
  }
  function paintGround(part) { // in two halves, left and right, then the building and the light
    if (!part) street.fill(CLEAR); const sn = snow(air.ph), season = seasonAt(air.ph - 0.2);
    Art.into(street, () => {
      const y0 = Art.sy(0, 0, G0) + 20;
      for (let y = y0; y < bottom; y++) for (let x = part ? W >> 1 : 0, x1 = part ? W : W >> 1; x < x1; x++) {
        const s = x - Art.sx(0, 0), t = 2 * (y - Art.sy(0, 0, G0)), X = (s + t) >> 1, Y = (t - s) >> 1;
        if (X < EDGE && Y < EDGE) continue;
        const e = Math.max(X, Y) - EDGE, c = groundAt(X, Y, e, X > Y ? Y : X, sn, season);
        Art.px(x, y, sn > 0 && e < PAVE && (e === 1 || e > 5) && hash((X >> 2) * 91 + (Y >> 2) * 17) < sn * 0.75 ? C.pale : c);
      }
    });
  }
  function paintShops() {
    const sn = snow(air.ph);
    Art.into(street, () => {
      // neighbours on both sides, only seen on wide screens: lower than us, so the office stays the tallest
      const wall = (a, b, seam) => (u, v) => v % 4 === 0 || (u + (v >> 2) * 4) % 8 === 0 ? seam : u % 16 > 5 && u % 16 < 12 && v > 6 && v < 14 ? (air.night ? G(C.amber) : C.steel) : v < 3 ? b : a;
      const roof = sn > 0.5 ? C.pale : C.plum;
      Art.block(-90, 70, G0, -8, EDGE, G0 + 19, C.wood0, wall(C.wood1, C.wood0, C.wood0), C.wood0, C.wood3); Art.block(-89, 72, G0 + 19, -9, 97, G0 + 19, roof, 0, 0);
      Art.block(70, -90, G0, EDGE, -8, G0 + 17, C.plum1, C.wood0, wall(C.plum, C.plum1, C.plum1), C.mauve); Art.block(72, -89, G0 + 17, 97, -9, G0 + 17, roof, 0, 0);
      Art.block(-24, 76, G0 + 19, -17, 83, G0 + 26, C.ink, C.red1, C.wood0, C.wood3); Art.block(-44, 80, G0 + 19, -32, 90, G0 + 22, C.steel, C.grey, C.grey1, C.grey3);
      Art.block(78, -26, G0 + 17, 86, -18, G0 + 23, C.grey, C.grey1, C.plum1, C.grey3); Art.block(76, -48, G0 + 17, 90, -38, G0 + 20, C.steel, C.grey1, C.grey, C.grey3);
      Art.block(-3, -3, G0, EDGE, EDGE, 0, C.wood0, shopLeft, (u, v) => shopRight(u, v));
      // the ledge under the office floor
      for (let u = 0; u < 102; u++) for (const l of [1, 0]) { const x = l ? Art.sx(u - 3, EDGE) : Art.sx(EDGE, u - 3) - 1, y = l ? Art.sy(u - 3, EDGE, 0) : Art.sy(EDGE, u - 3, 0); Art.px(x, y, l ? C.tan : C.wood3); Art.px(x, y + 1, l ? C.tan : C.wood3); Art.px(x, y + 2, l ? C.wood3 : C.wood1); Art.px(x, y + 3, C.wood0); if (sn > 0.3 && hash(u * 3 + l) < sn * 0.9) Art.px(x, y, C.pale); }
      const sign = air.night ? G(C.yellow) : C.tan;
      Art.wallText(alongL(0), 'BREAD', 16, 21, sign); Art.wallText(alongR(0), 'TOYS', 12, 21, sign); Art.wallText(alongR(0), 'CAFE', 62, 21, sign);
      awning(1, 5, 41, 13, C.rose, C.red1); awning(0, 5, 34, 13, C.wood3, C.teal1); awning(0, 68, 98, 13, C.sky, C.blue);
      // beside our door: two clipped bushes; by the cafe, a board
      for (const u of [66, 91]) { Art.block(u - 3, EDGE + 1, G0, u + 1, EDGE + 5, G0 + 3, C.wood0, C.wood, C.wood1); const x = Art.sx(u - 1, EDGE + 3), y = Art.sy(u - 1, EDGE + 3, G0 + 3); for (let j = 0; j < 6; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j - 2.5) < 4) Art.px(x + i, y - j, sn > 0.5 && j > 3 ? C.pale : i < 0 || j > 3 ? C.green : C.teal); }
      Art.block(EDGE + 2, 34, G0, EDGE + 4, 40, G0 + 7, C.wood3, C.wood1, (u, v) => u === 0 || u === 5 || v === 6 ? C.wood3 : v === 4 || v === 2 ? C.pale : C.plum1);
    });
  }
  function lightStreet() {
    // the sky's share everywhere everywhere, plus pools from lit shops and street lamps
    const pools = air.night ? [[Art.sx(26, 106), Art.sy(26, 106, G0), 40, 1.9], [Art.sx(78, 106), Art.sy(78, 106, G0), 26, 1.8], [Art.sx(106, 78), Art.sy(106, 78, G0), 32, 1.8], [Art.sx(106, 26), Art.sy(106, 26, G0), 40, 1.9], ...LAMPS.map(([X, Y]) => [Art.sx(X, Y), Art.sy(X, Y, G0), 26, 1.05])] : [];
    for (let y = Art.sy(0, 0, G0); y < bottom; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
      const c = street[i]; if (c === CLEAR || c >= GLOW) continue;
      let l = 0; for (const [px, py, r, k] of pools) { const dx = x - px, dy = (y - py) * 1.7, d = (dx * dx + dy * dy) / (r * r); if (d < 1) l = Math.max(l, k * (1 - d)); }
      const v = Math.max(1, air.out - l), q = Math.min(4, (v | 0) + (dot(x, y) < tight(v % 1) ? 1 : 0));
      street[i] = G(SHADE[q][l > 0.02 && (c === C.pale || c === C.sky) ? C.cream : c]);
    }
  }

  // Trees in four sets of leaves, lamps, a bench, and passing traffic: drawn live, in depth order
  const TREES = [[50, 139], [26, 143], [90, 141], [139, 40], [144, 22], [140, 82], [66, 165], [172, 78], [116, 178], [166, 104], [142, 192], [200, 158], [4, 141], [141, -4], [96, 200], [204, 118]];
  const LAMPS = [[68, 129], [129, 70]];
  const LEAVES = { spring: ['rose', 'skin3', 'skin3', 'cream'], summer: ['teal1', 'teal', 'green', 'green'], autumn: ['red1', 'orange', 'orange', 'amber'] };
  const treeSets = {};
  function tree(season, kind) {
    const key = season + kind; if (treeSets[key]) return treeSets[key];
    return treeSets[key] = Art.pic(17, 23, p => {
      const cx = 8; p.r(cx - 1, 13, 2, 9, C.wood1); p.r(cx, 13, 1, 9, C.wood0); p(cx - 2, 21, C.wood1); p(cx + 1, 21, C.wood0);
      if (season === 'winter') {
        for (const [a, b, c, d] of [[8, 15, 3, 7], [8, 13, 12, 5], [8, 12, 7, 2], [5, 10, 1, 9], [11, 8, 15, 9], [4, 8, 5, 3], [12, 6, 13, 2]]) { p.l(a, b, c, d, C.wood1); p.l(a, b - 1, c, d - 1, C.pale); }
        return;
      }
      const l = LEAVES[season].map(n => C[n]), blobs = kind ? [[8, 5, 4.5, 4.6], [8, 10, 6.6, 5.4]] : [[4.6, 10, 4.4, 4.2], [11.6, 9.6, 4.6, 4.6], [8, 5.6, 5.4, 5]];
      for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) {
        let v = -1; for (const [a, b, rx, ry] of blobs) { const u = (x - a) / rx, w = (y - b) / ry; if (u * u + w * w <= 1) v = Math.max(v, 0.52 - u * 0.3 - w * 0.4); }
        if (v < 0) continue; const n = hash(x * 17 + y * 131 + kind * 7); if (n < 0.06 && v < 0.3) continue;
        p(x, y, l[Math.max(0, Math.min(3, Math.floor((v + (n - 0.5) * 0.34) * 4)))]);
      }
    });
  }
  let cars = [], nextCar = 1;
  const PAINT = [[C.red, C.red1, C.wood0], [C.steel, C.blue, C.navy], [C.amber, C.orange, C.wood1], [C.green, C.teal, C.teal1]];
  function drive(S, dt) {
    const span = W * 0.5 + 40, want = S.crash === 1 ? 1 : W > 210 ? 3 : 2; nextCar -= dt;
    if (cars.length < want + (hash(Math.floor(lastT / 9)) < 0.25 && !S.crash ? 1 : 0) && nextCar <= 0) {
      const way = vrnd() < 0.5 ? 1 : -1;
      if (!cars.some(c => c.way === way && c.d < 40)) cars.push({ way, d: 0, v: 24 + vrnd() * 10, van: vrnd() < 0.28, c: PAINT[Math.floor(vrnd() * 4)] });
      nextCar = 1.6 + vrnd() * 2.4;
    }
    for (const c of cars) { const ahead = cars.find(o => o !== c && o.way === c.way && o.d > c.d && o.d - c.d < 28); c.d += dt * (ahead ? Math.min(c.v, ahead.v) : c.v); }
    const long = 2 * (EDGE + PAVE + 16) + 2 * (span - 60 > 0 ? span - 60 : 0) + 60; cars = cars.filter(c => c.d < long + 60);
  }
  const traffic = () => { cars = [{ way: 1, d: 60 + vrnd() * 50, v: 27, van: false, c: PAINT[0] }, { way: -1, d: 70 + vrnd() * 70, v: 25, van: true, c: PAINT[1] }]; };
  function carAt(c) { // way 1: down the left street and up the right one, on the outer lane; -1: back, inside
    const lane = EDGE + PAVE + (c.way > 0 ? 15 : 5), start = -(W * 0.5 - 60), run = lane - start, d = c.d - 16;
    return c.way > 0 ? (d < run ? { X: start + d, Y: lane, along: 'x', head: 1 } : { X: lane, Y: lane - (d - run), along: 'y', head: -1 }) : d < run ? { X: lane, Y: start + d, along: 'y', head: 1 } : { X: lane - (d - run), Y: lane, along: 'x', head: -1 };
  }
  function drawCar(c, q, lv) {
    const { X, Y, along, head } = c.p, x = Math.round(X), y = Math.round(Y), L = c.van ? 9 : 8, w = 4, on = lv > 1, [hi, mid, low] = c.van ? [C.tan, C.wood3, C.wood] : c.c;
    const z = G0 + 1, bx = along === 'x' ? [x - L, y - w, x + L, y + w] : [x - w, y - L, x + w, y + L];
    for (let k = -L - 1; k < L; k++) for (let j = -w; j <= w; j++) shadeStreet(along === 'x' ? x + k : x + j, along === 'x' ? y + j + 1 : y + k + 1);
    if (on && head > 0) for (let k = L + 1; k < L + 15; k++) for (let j = -w - (k >> 3); j <= w + (k >> 3); j++) if ((k + j) % 2 === 0 || k < L + 8) glowStreet(along === 'x' ? x + k : x + j, along === 'x' ? y + j : y + k);
    const side = (u, v) => { const wheel = (u > 1 && u < 6) || (u > 2 * L - 6 && u < 2 * L - 1); return v < 2 && wheel ? q(v === 1 && (u === 3 || u === 4 || u === 2 * L - 4 || u === 2 * L - 3) ? C.grey : C.ink) : v === 0 ? q(C.plum1) : c.van && v > 2 && v < 5 ? q(c.c[0]) : q(along === 'x' ? mid : low); };
    const end = (u, v) => v === 0 ? q(C.plum1) : v === 2 && (u < 2 || u > 5) ? (head > 0 ? (on ? G(C.yellow) : q(C.cream)) : on ? G(C.red) : q(C.red)) : v === 1 ? q(C.grey) : q(along === 'x' ? low : mid);
    const tall = c.van ? 9 : 5;
    const cab = (lo, hiu) => (u, v) => v === 0 || v > 2 || u === 0 || u === hiu ? q(along === lo ? mid : low) : q(C.sky);
    if (c.van) {
      const front = (u, v) => v > 4 && v < 8 && u > 0 && u < 7 && head > 0 ? q(C.sky) : end(u, v), flank = (u, v) => v > 4 && v < 8 && (head > 0 ? along === 'x' ? u > 12 && u < 17 : u > 12 && u < 17 : u > 0 && u < 5) ? q(C.sky) : side(u, v);
      Art.block(bx[0], bx[1], z, bx[2], bx[3], z + tall, q(hi), along === 'x' ? flank : front, along === 'x' ? front : flank, q(C.cream));
    } else {
      Art.block(bx[0], bx[1], z, bx[2], bx[3], z + tall, q(hi), along === 'x' ? side : end, along === 'x' ? end : side);
      const s = head > 0 ? -1 : 1, a = along === 'x' ? [x - 5 + s, y - 3, x + 4 + s, y + 3] : [x - 3, y - 5 + s, x + 3, y + 4 + s];
      const glass = n => (u, v) => v > 2 || u === 0 || u === n || (n > 6 && u === 4) ? q(along === 'x' ? mid : low) : q(v === 2 ? C.pale : C.sky);
      Art.block(a[0], a[1], z + 5, a[2], a[3], z + 9, q(hi), glass(along === 'x' ? 8 : 5), glass(along === 'x' ? 5 : 8), q(hi));
    }
  }
  const shadeStreet = (X, Y) => { for (const k of [0, 1]) { const x = Art.sx(X, Y) - k, y = Art.sy(X, Y, G0); if (x >= 0 && x < W && y >= top && y < bottom) Art.buf[y * W + x] = G(C.plum1); } };
  const glowStreet = (X, Y) => { for (const k of [0, 1]) { const x = Art.sx(X, Y) - k, y = Art.sy(X, Y, G0); if (x >= 0 && x < W && y >= top && y < bottom) { const i = y * W + x; if (Art.buf[i] === G(SHADE[3][C.grey1]) || Art.buf[i] === G(SHADE[2][C.grey1])) Art.buf[i] = G(C.mauve); } } };
  function drawTraffic(t) {
    const lv = Math.min(3, Math.round(air.out)), q = c => G(SHADE[lv][c]), list = [];
    for (const c of cars) { c.p = carAt(c); list.push([c.p.X + c.p.Y, () => drawCar(c, q, lv)]); }
    TREES.forEach(([X, Y], i) => { // each tree turns on its own day
      const x = Art.sx(X, Y), y = Art.sy(X, Y, G0); if (x < -9 || x > W + 9 || y > bottom + 24) return;
      list.push([X + Y, () => { const s = tree(seasonAt(air.ph - hash(i * 5 + 3) * 0.7), i % 3 === 1 ? 1 : 0); for (let j = -1; j <= 1; j++) for (let k = -6 + Math.abs(j) * 2; k <= 6 - Math.abs(j) * 2; k++) { const b = (y + j) * W + x + k; if (x + k >= 0 && x + k < W && y + j < bottom) Art.buf[b] = G(SHADE[2][Art.buf[b] & 63]); } dim(s, x - 8, y - 22, q); }]);
    });
    for (const [X, Y] of LAMPS) list.push([X + Y, () => { const x = Art.sx(X, Y), y = Art.sy(X, Y, G0), on = air.night; Art.rect(x - 1, y - 1, 3, 2, q(C.grey1)); Art.vline(x, y - 17, y - 1, q(C.plum1)); Art.rect(x - 1, y - 21, 3, 4, on ? G(C.yellow) : q(C.pale)); Art.rect(x - 2, y - 22, 5, 1, q(C.plum1)); Art.px(x, y - 23, q(C.plum1)); if (on) Art.px(x, y - 19, G(C.white)); }]);
    for (const [X, Y, l] of [[108, 138, 1], [138, 108, 0]]) list.push([X + Y, () => { const a = l ? [X - 6, Y, X + 6, Y + 3] : [X, Y - 6, X + 3, Y + 6]; for (const [u, v] of l ? [[-5, 1], [5, 1]] : [[1, -5], [1, 5]]) Art.block(X + u, Y + v, G0, X + u + 1, Y + v + 1, G0 + 3, q(C.ink), q(C.ink), q(C.ink)); Art.block(a[0], a[1], G0 + 3, a[2], a[3], G0 + 4, q(C.wood3), q(C.wood1), q(C.wood0)); const o = l ? [X - 6, Y + 3, X + 6, Y + 4] : [X + 3, Y - 6, X + 4, Y + 6]; Art.block(o[0], o[1], G0 + 4, o[2], o[3], G0 + 8, q(C.wood3), q(C.wood), q(C.wood1)); }]);
    list.sort((a, b) => a[0] - b[0]).forEach(k => k[1]());
  }
  const dim = (s, x, y, q) => { for (let j = 0, i = 0; j < s.h; j++) for (let k = 0; k < s.w; k++, i++) if (s.d[i] >= 0) Art.px(x + k, y + j, q(s.d[i])); };

  // ---- The room: floor, walls and everything that hangs on them or stands against them
  const WINDOWS = [[7, 36], [44, 73]];            // along the left wall
  const floorPx = (X, Y, c) => { const x = Art.sx(X, Y), y = Art.sy(X, Y); Art.px(x, y, c); Art.px(x - 1, y, c); };
  /** Darkens a patch of bare floor: what stands there throws it. */
  const cast = (X0, Y0, X1, Y1) => { const done = new Set(); for (let Y = Math.max(0, Y0); Y < Math.min(96, Y1); Y++) for (let X = Math.max(0, X0); X < Math.min(96, X1); X++) for (const k of [0, 1]) { const x = Art.sx(X, Y) - k, y = Art.sy(X, Y), i = y * W + x; if (x < 0 || x >= W || y >= H || done.has(i)) continue; done.add(i); if (Art.buf[i] < GLOW) Art.buf[i] = SHADE[2][Art.buf[i]]; } };
  function paintRoom(S) {
    room.fill(CLEAR);
    Art.into(room, () => {
      for (let Y = -3; Y < EDGE; Y++) for (let X = -3; X < EDGE; X++) if (X > 95 || Y > 95 || X < 0 || Y < 0) floorPx(X, Y, C.wood1);
      for (let Y = 0; Y < 96; Y++) for (let X = 0; X < 96; X++) { // boards, each with its own tone and a little grain
        const b = Y >> 3, j = (X + b * 37) % 48, n = Math.floor((X + b * 37) / 48), v = hash(b * 13 + n), seam = Y % 8 === 0 || j === 0;
        const grain = (Y % 8 === 3 || Y % 8 === 6) && hash(b * 131 + n * 7 + (X >> 3) + (Y % 8) * 9) < 0.13, nail = (j === 2 || j === 46) && (Y % 8 === 2 || Y % 8 === 6);
        floorPx(X, Y, seam ? C.wood : nail ? C.wood1 : grain ? (v < 0.75 ? C.wood : C.wood1) : v < 0.8 ? C.wood3 : C.wood);
      }
      for (let k = 0; k < 96; k++) { floorPx(k, 0, C.wood1); floorPx(0, k, C.wood1); floorPx(k, 1, C.wood); floorPx(1, k, C.wood); }
      rug(); walls();
      // furniture shadows, then what stands against the walls
      cast(0, 0, 18, 18); cast(0, 32, 18, 50); cast(79, 0, 96, 16); cast(82, 18, 96, 33); cast(64, 0, 81, 8); if (shelf(S)) cast(48, 0, 64, 8); if (S.analyst) cast(0, 50, 7, 77);
      for (const d of S.desks) { cast(d.x * 16 + 1, d.y * 16 + 9, d.x * 16 + 33, d.y * 16 + 20); cast(d.x * 16 + 4, d.y * 16 + 21, d.x * 16 + 17, d.y * 16 + 33); }
      loosePapers();
      const kept = souvenirs(S), n = Math.max(0.34, Math.min(1, 0.34 + 0.66 * Math.max(S.month / 96, Math.log(Math.max(1, S.best / 10000)) / Math.log(10))));
      if (shelf(S)) bookcase(49, 31, n, kept.slice(3));
      bookcase(65, 7, n, kept.slice(0, 3));
    });
  }
  function rug() {
    for (let Y = 34; Y < 78; Y++) for (let X = 38; X < 94; X++) {
      const e = Math.min(X - 38, 93 - X, Y - 34, 77 - Y), dx = Math.abs(X - 65.5), dy = Math.abs(Y - 55.5), d = Math.hypot(dx, dy);
      let c = C.red1;
      if (e < 1) c = (X + Y) % 2 ? C.tan : C.wood1; else if (e < 2) c = C.wood0; else if (e < 5) c = (X + Y) % 6 < 2 && e === 3 ? C.wood3 : C.plum; else if (e < 6) c = C.wood3;
      else if (d < 13) c = d < 3 ? C.wood3 : d < 4 ? C.wood0 : d > 11.6 ? C.wood3 : d > 10.6 ? C.wood0 : Math.cos(Math.atan2(Y - 55.5, X - 65.5) * 8) > 0.35 && d < 9.4 ? C.rose : C.plum;
      else if (Math.floor(X) % 9 === 3 && Y % 9 === 5) c = C.wood3; else if ((Math.abs(X % 9 - 3) + Math.abs(Y % 9 - 5)) === 1) c = C.wood0;
      floorPx(X, Y, c);
    }
    for (let Y = 34; Y < 78; Y += 2) { floorPx(37, Y, C.tan); floorPx(94, Y, C.tan); } // the fringe
  }
  function walls() {
    const R = Art.onX(0, 0, 0), L = Art.onY(0, 0, 0);
    for (let u = 0; u < 96; u++) for (let v = 0; v < WALL; v++) for (const right of [1, 0]) {
      const put = right ? R : L, a = right ? C.teal : C.teal1, b = right ? C.teal1 : C.navy, m = u % 12; let c = a;
      if (v < 22) { // panelled below
        const [hi, mid, low] = right ? [C.wood3, C.wood, C.wood1] : [C.wood, C.wood1, C.wood0];
        c = v === 21 ? C.tan : v === 20 ? hi : v === 19 ? low : v < 3 ? low : v === 3 ? hi : m === 0 ? low : m === 2 && v > 5 && v < 17 ? low : m === 10 && v > 5 && v < 17 ? hi : (v === 5 || v === 17) && m > 1 && m < 11 ? (v === 5 ? hi : low) : mid;
      } else if (v > WALL - 5) c = v === WALL - 1 ? C.cream : v === WALL - 4 ? C.wood1 : right ? C.tan : C.wood3;
      else { const k = v % 10, j = (u + (Math.floor(v / 10) % 2) * 6) % 12; if ((j === 6 && k > 2 && k < 8) || (k === 5 && j > 4 && j < 8)) c = (j === 6 && k === 5) ? a : b; if (u < 2 || v === WALL - 5) c = right ? C.teal1 : C.navy; } // small printed diamonds
      put(u, v, c);
    }
    for (let u = -3; u < 96; u++) for (let k = 0; k < 3; k++) { Art.px(Art.sx(u, -k), Art.sy(u, -k, WALL), C.wood1); Art.px(Art.sx(-k, u) - 1, Art.sy(-k, u, WALL), C.wood0); }
    for (const [a, b] of WINDOWS) {
      const lo = 28, hi = 63;
      for (let u = a - 2; u < b + 2; u++) for (let v = lo - 2; v < hi + 2; v++) {
        const f = u < a || u >= b || v < lo || v >= hi, bar = !f && (u - a === 14 || v === lo + 21);
        L(u, v, f ? (u === a - 2 || v === hi + 1 ? C.tan : C.cream) : bar ? C.cream : PANE);
      }
      for (let u = a - 3; u < b + 3; u++) { L(u, lo - 3, C.cream); L(u, lo - 4, C.wood3); L(u, lo - 5, C.wood0); }
      // short curtains, tied back
      for (let v = lo + 1; v < hi + 2; v++) { const w = Math.round(3 + 3.6 * Math.max(0, (v - lo - 13) / 22) + (v < lo + 11 ? 1 : 0)); for (let k = 0; k < w; k++) { const c = v === lo + 12 ? C.wood3 : k % 3 === 2 ? C.wood0 : k % 3 === 0 && v > lo + 14 ? C.red1 : C.red1; L(a - 1 + k, v, c); L(b - k, v, c); } }
      for (let u = a - 3; u < b + 3; u++) { L(u, hi + 2, C.wood3); L(u, hi + 1, C.wood1); }
    }
    // the door, with its frosted glass
    for (let u = 78; u < 95; u++) for (let v = 0; v < 48; v++) {
      const f = u < 80 || u > 92 || v > 45, g = u > 82 && u < 90 && v > 23 && v < 42;
      L(u, v, f ? (u === 78 || v === 47 ? C.tan : C.wood3) : g ? (v + u) % 7 === 0 ? C.pale : v > 30 && v < 34 ? C.teal : C.sky : (u === 82 || u === 90) && v > 22 && v < 43 || (v === 23 || v === 42) && u > 81 && u < 91 ? C.wood0 : (u === 91 || u === 90) && v === 20 ? C.amber : v > 4 && v < 20 && u > 82 && u < 90 ? (u === 83 || v === 19 ? C.wood0 : u === 89 || v === 5 ? C.wood : C.wood1) : C.wood1);
    }
    // the price board's frame and the first dollar we made
    for (let u = 2; u < 82; u++) for (let v = 28; v < 70; v++) R(u, v, u < 3 || v < 29 ? C.wood0 : v > 68 ? C.wood3 : u < 5 || u > 79 || v < 31 || v > 66 ? C.wood1 : C.ink);
    for (let u = 84; u < 95; u++) for (let v = 51; v < 61; v++) { const f = u === 84 || u === 94 || v === 51 || v === 60, m = u === 85 || u === 93 || v === 52 || v === 59; R(u, v, f ? (v === 60 || u === 84 ? C.tan : C.wood1) : m ? C.cream : u === 89 && v > 53 && v < 58 ? C.teal1 : u > 87 && u < 91 && v > 53 && v < 58 ? C.lime : (u + v) % 4 === 0 ? C.teal : C.green); }
  }
  function loosePapers() { for (const [X, Y, r] of [[70, 34, 0], [74, 38, 1], [69, 40, 2]]) for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) floorPx(X + (r === 1 ? j : i), Y + (r === 1 ? i : j), r === 2 ? C.pale : (i === 1 || i === 3) && j > 0 && j < 3 ? C.grey3 : C.cream); }
  const BOOK = [C.red1, C.teal, C.wood3, C.blue, C.plum, C.wood, C.teal1, C.mauve, C.steel, C.rose];
  function bookcase(X, seed, full, kept) { // three shelves; keepsakes stand on the shelf at eye height
    const row = v => v < 9 ? 0 : v < 17 ? 1 : 2;
    Art.block(X, 0, 0, X + 14, 4, 26, C.wood3, (u, v) => {
      if (u === 0 || u === 13 || v === 25 || v < 2) return u === 0 ? C.wood : C.wood1; const r = row(v), f = v - [2, 10, 18][r]; if (v === 9 || v === 17) return C.wood;
      if (r === 2 && kept.length) { const n = Math.floor((u - 1) / 4), k = kept[n]; if (k) { const q = (u - 1) % 4; if (q < 3 && f < 4) return f === 0 ? C.wood0 : q === 1 && f === 3 ? k[1] : f === 3 && q !== 1 ? C.wood0 : k[0]; return C.wood0; } }
      const n = u - 1 + r * 12, w = hash(seed + n * 11), tall = 4 + Math.floor(hash(seed + (n >> 1) * 5) * 3);
      if (hash(seed + (n >> 1) * 3 + r) > full || f >= tall) return C.wood0;
      return f === tall - 2 && w < 0.4 ? C.tan : BOOK[Math.floor(hash(seed + (n >> 1) * 29) * BOOK.length)];
    }, C.wood0, C.tan);
  }
  const KEEP = { BTBY: [C.tan, C.yellow], GLUG: [C.red, C.cream], PLMP: [C.green, C.orange], VOLQ: [C.navy, C.yellow], TNKR: [C.grey3, C.amber], NIBB: [C.teal, C.cream], MPUP: [C.cream, C.rose], LOOP: [C.red, C.sky], KITE: [C.amber, C.red], SALT: [C.wood3, C.white], LARK: [C.red, C.cream], TRAM: [C.red, C.amber], FERN: [C.sky, C.green], MEND: [C.green, C.skin3], BRIS: [C.pale, C.rose], KETL: [C.steel, C.orange], GUST: [C.cream, C.red], SUNP: [C.blue, C.yellow] };
  const lots = (S, i) => (S.lots && S.lots[i]) || [];
  const heldFor = (S, i) => lots(S, i).length ? S.month - Math.min(...lots(S, i).map(l => l[2])) : 0;
  const keyOf = (S, i) => Sim.info(S, i).key;
  const souvenirs = S => { const out = []; for (let i = 0; i < 12; i++) if (heldFor(S, i) >= 12 && KEEP[keyOf(S, i)]) out.push(KEEP[keyOf(S, i)]); return out.slice(0, 6); };

  // ---- Light: lamps are pools of brightness taken off the dark
  function aim(S) { // how much each pixel of the room is lit by the lamps
    light.fill(0);
    const pools = [[Art.sx(52, 52), Art.sy(52, 52), 78, 1.75], [Art.sx(40, 0), Art.sy(40, 0, 40), 52, 1.6], [Art.sx(4, 62), Art.sy(4, 62, 24), 34, 1.1], ...S.desks.map(d => [Art.sx(d.x * 16 + 18, d.y * 16 + 12), Art.sy(d.x * 16 + 18, d.y * 16 + 12, 12), 34, 2.05])];
    for (let y = top; y < bottom; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (inside[i])
      for (const [px, py, r, k] of pools) { const dx = x - px, dy = (y - py) * 1.6, d = (dx * dx + dy * dy) / (r * r); if (d < 1) { const v = k * (1 - d); if (v > light[i]) light[i] = v; } }
  }
  function dusk() { // one shade number per pixel of the room, kept until the light moves
    const amb = air.room, on = amb > 1.35;
    for (let y = top; y < bottom; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
      if (!inside[i]) { level[i] = Math.min(4, Math.round(amb)); continue; }
      const v = Math.max(1, amb - (on ? light[i] : 0)); level[i] = Math.min(4, (v | 0) + (dot(x, y) < tight(v % 1) ? 1 : 0));
    }
  }
  function sunlight() { // the room with sun through the left windows, long in spring, short at noon in summer, gold in autumn
    sunny.set(room); const ph = air.ph; if (ph < 2.2 || ph > 9.2) return;
    const s = Math.floor(6 + (ph - 2.2) * 5), len = Math.max(9, Math.floor(ph < 6 ? 34 - (ph - 2.2) * 6 : 11 + (ph - 6) * 8));
    for (const [a, b] of WINDOWS) for (let Y = a + 3; Y < b - 3; Y++) for (let X = s; X < s + len && X < 95; X++) {
      const q = Y + (X >> 2); if ((Y - a) % 15 === 14 || Math.abs(X - s - Math.floor(len * 0.6)) < 1 || q > 95) continue;
      for (const k of [0, 1]) { const x = Art.sx(X, q) - k, y = Art.sy(X, q), i = y * W + x; if (x < 0 || x >= W || y >= bottom || sunny[i] >= GLOW) continue; sunny[i] = SUN[room[i]]; }
    }
  }
  const SUN = Uint8Array.from({ length: 32 }, (_, c) => ({ [C.wood3]: C.tan, [C.wood]: C.wood3, [C.wood1]: C.wood, [C.red1]: C.red, [C.plum]: C.mauve, [C.wood0]: C.wood1, [C.tan]: C.cream, [C.cream]: C.white, [C.grey3]: C.pale }[c] ?? c));
  const LUT = new Uint8Array(5 * 256); for (let l = 0; l < 5; l++) for (let c = 0; c < 256; c++) LUT[l * 256 + c] = c < 32 ? SHADE[l][c] : c;
  function shine() { const b = Art.buf; for (let i = top * W, e = bottom * W; i < e; i++) if (b[i] < 32) b[i] = LUT[level[i] * 256 + b[i]]; }
  function compose() { for (let i = top * W, e = bottom * W; i < e; i++) { const v = sunny[i], s = street[i]; base[i] = v === PANE ? view[i] : v !== CLEAR ? v : s !== CLEAR ? s : far[i]; } }

  /** (A new firm opens in a mild, bright first winter, not in the dark.) Moves the light toward the month on show, never faster than a year in 12 seconds, and queues what must be repainted. */
  function prepare(S, k, dt, hold) {
    const want = hold !== undefined ? hold : S.month < 3 ? 3 : (S.month % 12 + Math.max(0, Math.min(0.999, k || 0))) % 12, first = shown === null;
    if (phase === null || first) phase = phase === null || hold !== undefined ? want : phase;
    const gap = (want - phase + 12) % 12; if (gap < 11.5) phase = (phase + Math.min(gap, Math.max(0.02, Math.min(1, gap * 1.5)) * dt)) % 12;
    const step = Math.floor(phase * 8) / 8, dk = S.desks.map(d => d.x + '.' + d.y).join(), rk = [dk, cooler(S), shelf(S), !!S.analyst, Math.floor(S.month / 12), S.goals && S.goals.join(), souvenirs(S).join('|')].join();
    if (rk !== roomKey) { roomKey = rk; jobs.push(() => paintRoom(S), () => sunlight(), () => compose()); }
    if (dk !== deskKey) { deskKey = dk; jobs.push(() => aim(S), dusk); }
    if (step !== shown && !jobs.length || first) {
      shown = step; const next = airAt(step), g = Art.sy(0, 0);
      const foot = Math.min(bottom, g + 70), tall = Math.max(120, g + 90 - top), y1 = Math.min(bottom, g + 76);
      jobs.push(() => { air = next; Art.into(far, () => sky(y1, top, Math.max(44, g - 18 - top))); },
        () => Art.into(far, () => towers(foot, tall * 0.84, air.far, 11, 0, y1)), () => Art.into(far, () => towers(foot, tall * 0.6, air.near, 47, 1, y1)),
        () => { Art.clip(Art.sx(0, 76), top, 76, g + 30 - top); Art.into(view, () => city(g + 40, 96, g + 30, g - 66, 66)); Art.clip(0, top, W, bottom - top); }, () => paintGround(0), () => paintGround(1), paintShops, lightStreet, sunlight, dusk, compose);
    }
    if (first) { air = airAt(shown); while (jobs.length) jobs.shift()(); } else if (jobs.length) jobs.shift()();
  }

  // ---- Furniture
  function screen(S, i, on) { // a monitor showing two years of real month-end prices
    const d = (S.hist && S.hist[i]) || [1, 1], n = d.length, at = u => d[Math.max(0, n - 1 - (12 - u) * 2)], up = d[n - 1] >= at(6), c = G(up ? C.lime : C.orange), bg = G(up ? C.teal1 : C.red1);
    let lo = Infinity, hi = -Infinity; for (let u = 1; u < 13; u++) { lo = Math.min(lo, at(u)); hi = Math.max(hi, at(u)); }
    const Y = u => 2 + Math.round((at(u) - lo) / (hi - lo || 1) * 6);
    return (u, v) => {
      if (u < 1 || u > 12 || v < 1 || v > 9) return C.grey1; if (!on) return C.navy;
      const y = Y(u), z = u > 1 ? Y(u - 1) : y;
      return v === y || (v > Math.min(y, z) && v < Math.max(y, z)) ? c : v < y && (u + v) % 2 ? G(up ? C.teal : C.red) : bg;
    };
  }
  function desk(S, d, k, on) {
    const X = d.x * 16, Y = d.y * 16, old = k === 1, tops = old ? C.wood3 : C.tan, a = old ? C.wood1 : C.wood, b = old ? C.wood0 : C.wood1, z = 11;
    Art.block(X + 1, Y + 3, 0, X + 31, Y + 15, 9, -1, (u, v) => u < 2 ? a : u > 18 ? (v === 4 || v === 8 || u === 19 ? b : (v === 6 || v === 2) && (u === 24 || u === 25) ? C.amber : a) : v > 7 ? b : C.wood0, (u, v) => u < 1 || u > 10 || v < 1 ? C.wood0 : (u === 3 || u === 8) && v > 2 && v < 8 ? C.wood0 : b);
    Art.block(X, Y + 2, 9, X + 32, Y + 16, z, tops, a, b, old ? C.tan : C.cream);
    if (old) for (let u = 3; u < 28; u += 7) Art.px(Art.sx(X + u, Y + 12), Art.sy(X + u, Y + 12, z), C.wood); // scratches
    const mon = (x, i) => {
      Art.block(X + x + 4, Y + 6, z, X + x + 10, Y + 10, z + 1, C.grey1, C.ink, C.ink);
      Art.block(X + x, Y + 6, z + 2, X + x + 14, Y + 8 + (old ? 3 : 0), 24, old ? C.tan : C.grey, screen(S, i, on), old ? C.wood3 : C.ink);
    };
    const own = held(S), second = own.find(i => i !== sel) ?? (sel === 12 ? 0 : 12);
    if (k === 0) { mon(1, sel); mon(16, second); } else if (k === 1) mon(4, own[(S.month >> 1) % (own.length || 1)] ?? 12); else { mon(1, 12); mon(16, own[1] ?? 0); }
    const flat = (x, y, w, h, c, m) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const sx = Art.sx(X + x + i, Y + y + j), sy = Art.sy(X + x + i, Y + y + j, z), q = m && (i + j * 2) % 3 === 1 ? m : c; Art.px(sx, sy, q); Art.px(sx - 1, sy, q); } };
    flat(4, 10, 11, 5, old ? C.wood1 : C.teal); // a desk mat
    Art.block(X + 5, Y + 11, z, X + 14, Y + 14, z + 1, C.grey3, C.grey, C.grey1);
    for (let i = 0; i < 7; i += 2) Art.px(Art.sx(X + 6 + i, Y + 12), Art.sy(X + 6 + i, Y + 12, z + 1), C.grey);
    if (old) { Art.block(X + 20, Y + 7, z, X + 28, Y + 13, z + 3, C.cream, (u, v) => v === 1 ? C.grey : C.grey3, C.grey, C.white); flat(16, 12, 3, 3, C.amber); lamp(X + 28, Y + 5, z, 0); }
    else { flat(17, 11, 6, 4, C.cream, C.grey3); mug(X + 27, Y + 12, z, k === 0 && brass(S) ? 2 : k ? 1 : 0); if (k === 0 && brass(S)) lamp(X + 31, Y + 5, z, 1); else if (k === 0) Art.block(X + 24, Y + 11, z, X + 26, Y + 13, z + 1, C.rose, C.mauve, C.plum); }
  }
  function mug(X, Y, z, kind) { const [c, d, t] = [[C.red, C.red1, C.wood0], [C.steel, C.blue, C.wood0], [C.cream, C.tan, C.wood1]][kind]; Art.block(X - 2, Y - 1, z, X + 1, Y + 2, z + 3 + (kind > 1 ? 1 : 0), t, (u, v) => kind > 1 && v === 2 ? C.teal : c, d, kind > 1 ? C.amber : c); }
  function lamp(X, Y, z, gold) {
    const x = Art.sx(X, Y), y = Art.sy(X, Y, z), on = air.room > 1.35, [a, b, p] = gold ? [C.amber, C.wood3, C.wood3] : [C.green, C.teal, C.plum];
    Art.rect(x - 2, y, 5, 1, p); Art.vline(x, y - 9, y, p); Art.rect(x - 4, y - 11, 7, 1, a); Art.rect(x - 5, y - 10, 9, 2, b); Art.rect(x - 4, y - 10, 2, 1, a); Art.rect(x - 4, y - 8, 7, 1, on ? G(C.yellow) : C.cream);
  }
  function chair(d, k, part) {
    const X = d.x * 16 + 5, Y = d.y * 16 + 20, c = k === 1 ? [C.steel, C.blue, C.navy] : k ? [C.teal, C.teal1, C.navy] : [C.red, C.red1, C.wood0];
    if (!part) { Art.block(X + 4, Y + 4, 0, X + 6, Y + 6, 4, C.grey1, C.grey1, C.ink); Art.block(X, Y + 4, 0, X + 10, Y + 6, 1, C.grey1, C.ink, C.ink); Art.block(X + 4, Y, 0, X + 6, Y + 10, 1, C.grey1, C.ink, C.ink); Art.block(X, Y, 4, X + 10, Y + 9, 6, c[0], c[1], c[2]); }
    else Art.block(X, Y + 9, 5, X + 10, Y + 11, 14, c[0], (u, v) => u === 0 || v === 7 ? c[0] : c[1], c[2]);
  }
  function coffee(busy, t) {
    Art.block(2, 34, 0, 14, 46, 14, C.tan, C.wood1, (u, v) => v === 12 || u === 5 ? C.wood0 : v === 7 && (u === 4 || u === 7) ? C.amber : C.wood);
    Art.block(3, 36, 14, 11, 45, 28, C.grey3, C.red1, (u, v) => v > 10 ? C.grey3 : v > 8 ? C.red : u < 2 || u > 6 ? C.red : v < 2 ? C.grey1 : v < 5 && u > 2 && u < 6 ? C.white : C.wood0);
    Art.block(11, 44, 14, 13, 46, 17, C.cream, C.cream, C.grey3); Art.block(4, 38, 28, 7, 41, 30, C.cream, C.cream, C.grey3); // cups
    Art.px(Art.sx(11, 38) - 1, Art.sy(11, 38, 25), G(busy ? C.lime : C.orange));
    if (busy || t % 7 < 2) for (let i = 0; i < 3; i++) { const k = (t * 1.6 + i / 3) % 1, x = Art.sx(6, 40) + Math.round(Math.sin(t * 4 + i * 2) * 2), y = Art.sy(6, 40, 30 + Math.round(k * 12)); Art.px(x, y, C.white); Art.px(x + 1, y, C.grey3); }
  }
  function cabinet() {
    Art.block(2, 2, 0, 14, 13, 26, C.grey3, (u, v) => v % 9 === 8 ? C.navy : u === 11 ? C.grey : C.grey1, (u, v) => v % 9 === 8 || u === 0 || u === 10 ? C.grey1 : v % 9 === 4 && u > 3 && u < 8 ? C.white : v % 9 === 6 && u > 3 && u < 7 ? C.tan : C.grey);
    Art.block(4, 4, 26, 12, 11, 31, C.tan, (u, v) => u === 3 || u === 4 ? C.cream : C.wood3, (u, v) => v === 2 && u > 1 && u < 5 ? C.wood1 : C.wood, C.cream);
    Art.block(5, 5, 31, 10, 10, 33, C.red1, C.cream, C.tan); // an old ledger on the box
  }
  function water(t, busy) {
    Art.block(83, 3, 0, 91, 11, 15, C.white, (u, v) => u === 0 ? C.pale : v === 11 && u > 1 && u < 4 ? C.steel : v === 11 && u > 4 && u < 7 ? C.red : v > 6 && v < 11 && u > 1 && u < 7 ? C.grey : C.grey3, (u, v) => v < 1 ? C.grey1 : C.grey);
    Art.block(84, 4, 15, 90, 10, 25, C.pale, (u, v) => v === 0 ? C.blue : u === 0 ? C.pale : v === 5 ? C.steel : v < 8 ? C.sky : C.pale, (u, v) => v < 8 ? C.steel : C.sky, C.white);
    if (busy) for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i / 3) % 1; Art.px(Art.sx(86 + i, 9), Art.sy(86 + i, 9, 17 + Math.floor(k * 6)), C.white); }
  }
  function boxes() { // still packed from the move, until the cooler comes
    Art.block(82, 2, 0, 94, 13, 10, C.tan, (u, v) => u === 5 || u === 6 ? C.cream : v < 5 && v > 2 && u > 7 ? C.wood1 : C.wood3, (u, v) => u === 5 ? C.tan : C.wood, C.cream);
    Art.block(84, 3, 10, 92, 11, 17, C.tan, (u, v) => u === 3 || u === 4 ? C.cream : C.wood3, C.wood, C.cream);
  }
  const LEAF = Art.sprite(['.......g.........', '...g..lg...gg....', '...lg.gl..glg.g..', '.g.glg.lg.lg.lg..', '.lg.gl.lggl.glg..', '..lgglglglgglg.gg', 'gg.glgllglglg.glg', 'glggglglgllgg.lg.', '.ggllgglglgglllg.', '...gglgllglllgg..', '.ggggllglglggg.g.', 'glllgglllgglgglg.', '.ggg.gglgg.glg.g.', '.g....glg...gg...', '......ggg........'], { g: C.teal, l: C.green });
  function plant() {
    Art.block(83, 21, 0, 92, 30, 9, C.wood0, (u, v) => v > 6 ? C.orange : v === 6 ? C.wood1 : C.wood, (u, v) => v > 6 ? C.red1 : C.wood1, C.orange);
    Art.blit(LEAF, Art.sx(87, 26) - 8, Art.sy(87, 26, 22));
  }
  function whiteboard(S) { // on wheels; draws our real return against the fund's
    const put = Art.onY(3, 0, 0), a = S.youLog || [], b = S.fundLog || [], n = Math.max(a.length, b.length, 2), all = [...a.slice(-60), ...b.slice(-60), 1]; let lo = Math.min(...all), hi = Math.max(...all); if (hi - lo < 0.1) { hi += 0.05; lo -= 0.05; }
    for (let v = 0; v < 5; v++) { put(52, v, C.grey1); put(72, v, C.grey1); } put(51, 0, C.ink); put(53, 0, C.ink); put(71, 0, C.ink); put(73, 0, C.ink);
    for (let u = 50; u < 75; u++) for (let v = 4; v < 26; v++) put(u, v, u === 50 || u === 74 || v === 4 || v === 25 ? (v === 4 ? C.grey1 : C.grey) : C.cream);
    for (let v = 7; v < 23; v++) put(71, v, C.grey3); for (let u = 53; u < 72; u++) put(u, 7, C.grey3);
    const m = Math.min(60, n), draw = (l, c) => { let was = null; for (let q = 0; q < 17; q++) { const i = l.length - m + Math.round(q / 16 * (m - 1)); if (i < 0 || l[i] === undefined) continue; const v = 9 + Math.round((l[i] - lo) / (hi - lo) * 12); for (let w = was === null ? v : Math.min(was, v); w <= (was === null ? v : Math.max(was, v)); w++) put(70 - q, w, c); was = v; } };
    draw(b, C.steel); draw(a, C.red); put(56, 4, C.red); put(57, 4, C.red); put(59, 4, C.blue); put(60, 4, C.blue);
  }
  function wallLive(S) { // the clock's hand is the month; plaques for the goals reached
    const L = Art.onY(0, 0, 0), R = Art.onX(0, 0, 0), a = ((S.month % 12) / 12) * Math.PI * 2;
    for (let u = -6; u <= 6; u++) for (let v = -6; v <= 6; v++) { const r = Math.hypot(u, v); if (r < 6.3) L(86 + u, 58 + v, r > 5 ? C.wood3 : r > 4.4 ? C.wood0 : C.cream); }
    for (const [u, v] of [[0, 4], [0, -4], [4, 0], [-4, 0]]) L(86 + u, 58 + v, C.wood1);
    for (let k = 0; k < 4; k++) L(86 - Math.round(Math.sin(a) * k), 58 + Math.round(Math.cos(a) * k), C.ink); L(86, 58, C.red);
    (S.goals || []).slice(0, 2).forEach((g, i) => { if (!g) return; const v0 = i ? 27 : 39; for (let u = 84; u < 95; u++) for (let v = v0; v < v0 + 10; v++) { const e = u === 84 || u === 94 || v === v0 || v === v0 + 9, s = Math.hypot(u - 89, v - v0 - 5.2); R(u, v, e ? C.wood0 : s < 2.6 ? (s < 1 ? C.amber : i ? C.wood3 : C.grey3) : v < v0 + 3 && u > 86 && u < 92 ? (i ? C.wood3 : C.grey3) : C.wood1); } });
  }

  // ---- People and one tortoise
  let staff = [], fx = [], sel = 0, clock = 0, guest = null, lastS = null, nick = null;
  const free = S => { const b = Sim.blocked(S), out = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (!b.has(x + ',' + y)) out.push({ x, y }); return out; };
  const seat = d => ({ x: d.x, y: d.y + 1, dir: 'n', sit: true });
  const SPOT = { window: { x: 0, y: 1, dir: 'w' }, coffee: { x: 1, y: 2, dir: 'w' }, files: { x: 1, y: 0, dir: 'w' }, board: { x: 2, y: 0, dir: 'n' }, white: { x: 0, y: 3, dir: 'w' }, water: { x: 4, y: 0, dir: 'e' }, plant: { x: 4, y: 1, dir: 'e' } };
  const spot = (S, name, home) => { const p = SPOT[name], b = Sim.blocked(S); return b.has(p.x + ',' + p.y) || !Sim.path(b, Sim.DOOR, p).length ? seat(home || S.desks[0]) : p; };
  const money = v => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
  const held = S => { const h = Sim.holdings(S); return Array.isArray(h) ? h : []; };
  const span = m => m < 1 ? 'bought this month' : m === 1 ? 'held a month' : m < 24 ? `held ${m} months` : `held ${Math.floor(m / 12)} years`;
  const watching = (S, i) => { let sh = 0, cost = 0; for (const l of lots(S, i)) { sh += l[0]; cost += l[0] * l[1]; } return { gain: sh * S.p[i] - cost, months: heldFor(S, i), name: called(S, i) }; };
  const called = (S, i) => String(Sim.info(S, i).name).replace(/^The /, 'the ');

  /** What a person should be doing now, and why. The one place that ties the office to the game: only things already known. */
  function intent(S, a) {
    const own = held(S), me = a.who === 'boss', home = me ? S.desks[0] : S.desks[Sim.analystDesk(S)] || S.desks[1], beat = Math.floor((clock + (me ? 0 : 6)) / 11);
    if (a.react) return { key: 'react' + a.react.pose, at: null, pose: a.react.pose, why: a.react.why, icon: a.react.icon, hop: a.react.hop };
    if (S.phase === 'over') return me ? { key: 'over', at: seat(home), pose: 'sad', why: S.why === 'bills' ? 'The firm could not pay its bills.' : 'The firm has shrunk too far to go on.', icon: 'rain' } : { key: 'home', at: { ...Sim.DOOR, dir: 'w' }, pose: 'down', why: 'Packing up. It was a good place to work.', icon: 'rain', leave: true };
    if (S.phase === 'done') return { key: 'done', at: me ? spot(S, 'window') : seat(home), pose: me ? 'cup' : 'type', why: me ? 'Twenty years at this window.' : 'Adding up twenty years of notes.', icon: me ? 'cup' : 'news' };
    if (S.crash === 1) {
      if (me && !own.length) return { key: 'calm', at: spot(S, 'window'), pose: 'cup', why: 'Prices fell hard this month. All your money is in cash.', icon: 'cup' };
      return { key: 'panic', at: 'run', pose: 'up', why: me ? 'Prices fell hard this month, and you own shares!' : 'Prices fell hard this month!', icon: 'alert' };
    }
    if (me) {
      if (S.crash && own.length && beat % 3 === 0) return { key: 'ache', at: seat(home), pose: 'sad', why: `Prices fell hard ${S.crash === 2 ? 'last month' : S.crash - 1 + ' months ago'}. Still holding on.`, icon: 'rain' };
      const t = beat % 7;
      if (t === 2) return { key: 'coffee', at: spot(S, 'coffee'), pose: 'cup', why: own.length ? 'Coffee. The shares can look after themselves for a minute.' : 'No shares to look after, so: coffee.', icon: 'cup' };
      if (t === 4) { const r = Sim.billsNow ? Sim.billsNow(S) : S.rent; return { key: 'bills', at: { ...seat(home), dir: 's', sit: false }, pose: 'paper', why: `Going over the bills: ${money(r)} a month.`, icon: 'news' }; }
      if (t === 6) return { key: 'gaze', at: spot(S, 'window'), pose: 'down', why: S.month < 12 ? 'Watching the street. The first year is just starting.' : `Watching the street. Year ${Math.floor(S.month / 12) + 1} in this office.`, icon: 'zzz' };
      if (own.length) { const w = watching(S, own[beat % own.length]); return { key: 'watch', at: seat(home), pose: 'type', why: `Watching ${w.name}: ${span(w.months)}, ${w.gain >= 0 ? 'up' : 'down'} ${money(Math.abs(w.gain))}.`, icon: w.gain >= 0 ? 'up' : 'down' }; }
      return { key: 'look', at: seat(home), pose: 'type', why: 'No shares yet. Looking for something to buy.', icon: 'what' };
    }
    const mood = S.analyst.mood === undefined ? 60 : S.analyst.mood;
    if (S.analyst.since === S.month) return { key: 'new', at: seat(home), pose: 'type', why: 'First month here. Setting up the desk.', icon: 'box' };
    const t = beat % 6;
    if (mood < 40 && t % 3 === 1) return { key: 'tired', at: spot(S, 'coffee', home), pose: 'cup', why: 'Worn out. A better desk would help.', icon: 'rain' };
    if (t === 1) { const y = S.youLog || [1], f = S.fundLog || [1]; return { key: 'write', at: spot(S, 'white', home), pose: 'write', why: `Drawing your returns against the fund's. So far you are ${y[y.length - 1] >= f[f.length - 1] ? 'ahead' : 'behind'}.`, icon: 'pen' }; }
    if (t === 3 && cooler(S)) return { key: 'water', at: spot(S, 'water', home), pose: 'cup', why: 'A water break. The cooler was a good buy.', icon: 'drop' };
    if (t === 3) return { key: 'files', at: spot(S, 'files', home), pose: 'type', why: 'Filing old reports.', icon: 'news' };
    if (t === 5 && nick && !S.crash && seasonAt(S.month) !== 'winter') { const x = Math.floor(nick.X / 16), y = Math.floor(nick.Y / 16), f = free(S).filter(p => Math.abs(p.x - x) + Math.abs(p.y - y) === 1 && Sim.path(Sim.blocked(S), Sim.DOOR, p).length).sort((p, q) => p.y - q.y)[0]; if (a.key === 'feed' && a.want) return a.want; if (f) return { key: 'feed', at: { ...f, dir: f.x < x ? 'e' : f.x > x ? 'w' : f.y < y ? 's' : 'n' }, pose: 'feed', why: 'Lettuce time for Nickel the tortoise.', icon: 'leaf', feeds: true }; }
    return { key: 'read', at: seat(home), pose: 'type', why: own.length ? `Reading old reports about ${called(S, own[beat % own.length])}.` : 'Reading old reports from every company.', icon: 'news' };
  }

  /** A short reaction, turned to face you. who: 'boss' or 'analyst'; pose from Art's arms; why is shown when tapped. */
  function react(who, pose, why, icon, secs, hop) { const a = staff.find(p => p.who === who && !p.gone); if (a) { a.react = { pose, why, icon, hop }; a.reactT = secs; a.bubble = secs; } }
  const NAMES = { boss: 'You', analyst: 'Odette Finch', post: 'Post', courier: 'Courier' };
  function enter(who, at) { staff = staff.filter(a => a.who !== who); staff.push({ who, name: NAMES[who], x: at.x, y: at.y, dir: 's', path: [], key: '', t: vrnd() * 5, bubble: 0, sit: false, arrived: false, walk: 0 }); }
  /** Puts everyone where the state says, without a walk: after loading a save. */
  function reset(S) {
    staff = []; fx = []; guest = null; clock = 0; phase = null; lastS = S; redo(); traffic();
    enter('boss', { x: S.desks[0].x, y: S.desks[0].y + 1 });
    if (S.analyst && S.phase !== 'over') { const d = S.desks[Sim.analystDesk(S)] || S.desks[1]; enter('analyst', { x: d.x, y: d.y + 1 }); }
    nick = { ...(seasonAt(S.month) === 'winter' ? { X: 15, Y: 27 } : { X: 44, Y: 86 }), to: null, wait: 4, eat: 0, flip: false, step: 0, act: 'plod', name: 'Nickel', who: 'nickel', want: {} };
  }

  /** Moves everyone on by dt seconds; real drives loose things (coins, papers) and stops when the game is paused. */
  function update(S, dt, real, busy) {
    lastS = S; clock += dt; if (!nick) reset(S);
    if (S.analyst && S.phase !== 'over' && !staff.some(a => a.who === 'analyst')) { enter('analyst', Sim.DOOR); staff[staff.length - 1].bubble = 3; }
    if (!S.analyst) staff = staff.filter(a => a.who !== 'analyst');
    const b = Sim.blocked(S);
    for (const a of staff) {
      a.t += dt; if (a.react && (a.reactT -= Math.max(dt, real || 0)) <= 0) { a.react = null; a.key = ''; }
      const want = intent(S, a); a.want = want;
      if (want.key !== a.key) {
        a.key = want.key; a.bubble = 2.6; a.arrived = false;
        if (want.at && want.at !== 'run') go(a, b, want.at); else if (!want.at) { a.path = []; a.arrived = true; }
      }
      if (want.at === 'run' && !a.path.length) { const f = free(S), p = f[Math.floor(vrnd() * f.length)]; go(a, b, p, true); if (vrnd() < 0.6 && fx.length < 40) papers(a); }
      a.bubble -= dt; if (a.bubble < -9) a.bubble = 2.2;
      if (step(a, dt, want.key === 'panic' ? 4.2 : 2.1)) continue;
      if (!a.arrived && want.at && want.at !== 'run') { a.arrived = true; a.dir = want.at.dir; a.sit = !!want.at.sit; if (want.leave) a.gone = true; }
      if (a.arrived && want.feeds && nick.eat < 0.5) nick.eat = 2;
    }
    if (guest) callOn(S, b, Math.max(dt, real || 0));
    tortoise(S, b, dt);
    for (const p of fx) { if (p.wait > 0) { p.wait -= real; continue; } p.life -= real; p.x += p.vx * real; p.y += p.vy * real; p.vy += (p.g || 0) * real; if (p.floor && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.45; p.vx *= 0.6; } }
    fx = fx.filter(p => p.life > 0);
  }
  function step(a, dt, speed) { // one stride along the path; false once there
    if (!a.path.length) return false; a.sit = false; a.arrived = false;
    const p = a.path[0], dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), v = dt * speed;
    if (d > 0.01) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
    a.walk += dt * speed * 3.3; if (d <= v) { a.x = p.x; a.y = p.y; a.path.shift(); } else { a.x += dx / d * v; a.y += dy / d * v; }
    return true;
  }
  function go(a, b, to, stay) {
    const from = { x: Math.round(a.x), y: Math.round(a.y) }, p = Sim.path(b, from, { x: to.x, y: to.y });
    if (p.length) a.path = p.slice(p.length > 1 && Math.hypot(a.x - p[0].x, a.y - p[0].y) < 0.6 ? 1 : 0); else { a.path = []; if (!stay) { a.x = to.x; a.y = to.y; } }
    if (a.path.length === 1 && a.path[0].x === a.x && a.path[0].y === a.y) a.path = [];
  }
  /** Someone at the door for about five seconds: 'post' with an envelope or 'courier' with a box. One at a time. */
  function visit(kind) {
    if (guest || !lastS || !NAMES[kind] || kind === 'boss' || kind === 'analyst') return false; const S = lastS, b = Sim.blocked(S), p = Sim.path(b, Sim.DOOR, seat(S.desks[0]));
    guest = { who: kind, name: NAMES[kind], x: Sim.DOOR.x, y: Sim.DOOR.y, dir: 'e', path: p.slice(1, Math.max(2, Math.min(5, p.length - 1))), t: 0, bubble: 1.6, walk: 0, stage: 'in', hold: 0,
      want: kind === 'post' ? { key: 'post', pose: 'letter', why: 'Bringing dividend cheques.', icon: 'letter', at: 1 } : { key: 'box', pose: 'box', why: 'A delivery for the office.', icon: 'box', at: 1 } };
    return true;
  }
  function callOn(S, b, dt) {
    const g = guest; g.t += dt; g.bubble -= dt; if (step(g, dt, 3)) return;
    if (g.stage === 'in') { g.stage = 'wait'; g.dir = 'e'; g.hold = 1.7; g.bubble = 1.5; }
    else if (g.stage === 'wait') { if ((g.hold -= dt) <= 0) { g.stage = 'out'; g.want = { ...g.want, pose: 'down', icon: null }; go(g, b, Sim.DOOR); } }
    else guest = null;
  }
  // Nickel plods from one sunny spot to the next, hides in a crash and sleeps by the coffee machine all winter
  function tortoise(S, b, dt) {
    const n = nick, cold = seasonAt(S.month) === 'winter'; n.eat = Math.max(0, n.eat - dt);
    const say = (act, why, icon) => { n.act = act; n.want = { key: act, why, icon }; };
    if (S.crash === 1 || S.crash === 2) { n.path = null; return say('shell', 'Gone into the shell until it feels safe.', 'alert'); }
    if (n.eat > 0) return say('eat', 'Eating a lettuce leaf.', 'leaf');
    const target = cold ? { x: 1, y: 1, X: 15, Y: 27 } : n.to;
    if (cold && Math.hypot(n.X - 15, n.Y - 27) < 2) return say('sleep', 'Asleep by the warm coffee machine until spring.', 'zzz');
    say('plod', cold ? 'Off to the winter spot by the coffee machine.' : 'Looking for a patch of sun.', 'leaf');
    if (!target || (n.goal !== target.x + ',' + target.y)) {
      let to = target; if (!to) { if ((n.wait -= dt) > 0) { say('rest', 'Sitting in the sun, in no hurry at all.', 'zzz'); return; } const f = free(S).filter(p => p.x < 5 && !(p.x === 0 && p.y > 3)); to = f[Math.floor(vrnd() * f.length)]; to = { ...to, X: to.x * 16 + 3, Y: to.y * 16 + 13 }; if (!cold) n.to = to; }
      n.goal = to.x + ',' + to.y; const from = { x: Math.max(0, Math.min(5, Math.floor(n.X / 16))), y: Math.max(0, Math.min(5, Math.floor(n.Y / 16))) };
      n.path = Sim.path(b, from, to).slice(1).map(p => ({ X: p.x * 16 + 3, Y: p.y * 16 + 13 })); n.path.push({ X: to.X, Y: to.Y });
    }
    const p = n.path && n.path[0]; if (!p) { n.to = null; n.goal = ''; n.wait = 5 + vrnd() * 7; return; }
    const dx = p.X - n.X, dy = p.Y - n.Y, d = Math.hypot(dx, dy), v = dt * 6; if (Math.abs(dx - dy) > 1) n.flip = dx - dy < 0; n.step += dt * 4;
    if (d <= v) { n.X = p.X; n.Y = p.Y; n.path.shift(); } else { n.X += dx / d * v; n.Y += dy / d * v; }
  }
  const TK = { T: C.teal1, G: C.teal, g: C.green, t: C.tan, s: C.green, k: C.ink, S: C.teal, l: C.lime, m: C.mauve };
  const TORT = Object.fromEntries(Object.entries({
    plod0: ['....GGG......', '..GGTgTGG....', '.GTgGTGgTG.ss', '.TGTGgGTGT.sk', 'tttttttttttss', '..ss....ss...', '..S......S...'],
    plod1: ['....GGG......', '..GGTgTGG....', '.GTgGTGgTG.ss', '.TGTGgGTGT.sk', 'tttttttttttss', '...ss..ss....', '...S....S....'],
    eat: ['....GGG......', '..GGTgTGG....', '.GTgGTGgTG...', '.TGTGgGTGTss.', 'tttttttttttks', '..ss....ss..l', '..S......S.ll'],
    shell: ['.............', '....GGG......', '..GGTgTGG....', '.GTgGTGgTG...', '.TGTGgGTGT...', 'ttttttttttt..', '.SS.....SS...'],
  }).map(([k, r]) => [k, Art.outline(Art.sprite(r, TK), C.ink)]));
  function drawNick(t) {
    const n = nick, X = Math.round(n.X), Y = Math.round(n.Y), x = Art.sx(X, Y), y = Art.sy(X, Y), rest = n.act === 'sleep' || n.act === 'shell';
    const s = rest ? TORT.shell : n.act === 'eat' ? (Math.floor(t * 4) % 2 ? TORT.eat : TORT.plod0) : n.act === 'rest' ? TORT.plod0 : Math.floor(n.step) % 2 ? TORT.plod1 : TORT.plod0;
    for (let i = -6; i <= 6; i++) shadow(x + i, y + 1); if (n.act === 'sleep') { for (let k = -8; k <= 8; k++) for (let j = -3; j <= 2; j++) if (Math.abs(k) + Math.abs(j) * 1.5 < 9) Art.px(x + k, y + j, j < 0 ? C.mauve : C.plum); }
    Art.blit(s, x - 7, y - 8, n.flip); n.box = [x - 8, y - 9, 16, 11];
    if (n.act === 'sleep') { const k = (t * 0.4) % 1; Art.px(x + 5 + Math.round(k * 3), y - 9 - Math.round(k * 6), G(C.sky)); Art.px(x + 6 + Math.round(k * 3), y - 9 - Math.round(k * 6), G(C.sky)); }
  }

  const at = (a, z = 0) => { const X = Math.round(a.x * 16) + 8, Y = Math.round(a.y * 16) + 8; return [Art.sx(X, Y), Art.sy(X, Y, z)]; };
  function papers(a) { const [x, y] = at(a, 22); for (let i = 0; i < 4; i++) fx.push({ kind: 'paper', x, y, vx: (vrnd() - 0.5) * 50, vy: -40 - vrnd() * 30, g: 70, life: 1.4 + vrnd() }); }
  /** Coins pop off your desk, n of them (14 at most). */
  function coins(n) {
    if (!lastS) return; const [x, y] = deskAt(lastS.desks[0]);
    for (let i = 0; i < Math.min(14, Math.max(0, n | 0)); i++) fx.push({ kind: 'coin', x: x - 6 + vrnd() * 12, y: y + 12, vx: (vrnd() - 0.5) * 46, vy: -58 - vrnd() * 34, g: 170, life: 1.3 + vrnd() * 0.4, wait: i * 0.07, floor: y + 30 + vrnd() * 12 });
    if (n > 0 && nick && !lastS.crash) nick.eat = 4;
  }
  /** Words floating up from you, with coins when good. */
  function cheer(text, good) {
    const a = staff[0]; if (!a) return; const [x, y] = at(a, 30);
    fx.push({ kind: 'text', text, x: Math.max(26, Math.min(W - 26, x)), y: y - 28, vx: 0, vy: -9, life: 2.2, c: good ? C.lime : C.orange });
    if (good) for (let i = 0; i < 14; i++) fx.push({ kind: 'coin', x, y: y + 6, vx: (vrnd() - 0.5) * 70, vy: -50 - vrnd() * 45, g: 150, life: 0.8 + vrnd() * 0.5 });
  }

  function drawPerson(a) {
    const w = a.want || {}, walking = a.path.length > 0, back = a.dir === 'n' || a.dir === 'w', flip = a.dir === 's' || a.dir === 'w', carry = ['letter', 'box'].includes(w.pose);
    let pose = walking ? (w.key === 'panic' ? 'up' : carry ? w.pose : 'down') : w.pose || 'down', legs = walking ? (Math.floor(a.walk) % 2 ? 'walkA' : 'walkB') : 'stand', dir = back ? 'b' : 'f', f = flip, y0 = 0, z = 0;
    const seated = a.sit && !walking && !['up', 'cup'].includes(pose);
    if (seated) { legs = 'sit'; z = 4; y0 = 1; if (!w.at) { dir = 'b'; f = false; } }
    else if (!w.at && !walking) { dir = 'f'; f = a.who === 'boss'; } // reactions turn to face you
    if (w.hop && !walking) z += Math.abs(Math.sin(a.t * 9)) * 5;
    const s = Art.person(a.who, dir, pose, Math.floor(a.t * (pose === 'type' ? 5 : pose === 'write' ? 3 : 4)) % 2, legs), [x, y] = at(a, Math.round(z));
    if (!seated) { const [gx, gy] = at(a); for (let i = -5; i <= 5; i++) { const q = Math.abs(i) > 3 ? 0 : 1; for (let j = -q; j <= q; j++) shadow(gx + i, gy + j); } }
    Art.blit(s, x - (s.w >> 1), y - s.h + 3 + y0, f); a.box = [x - 9, y - s.h, 18, s.h + 4];
  }
  const shadow = (x, y) => { if (x < 0 || x >= W || y < 0 || y >= H) return; const i = y * W + x, c = Art.buf[i]; if (c < GLOW) Art.buf[i] = SHADE[2][c]; };
  function bubble(a) {
    const w = a.want; if (!w || !w.icon || a.bubble <= 0 || a.gone) return;
    const [x0, y0] = at(a, a.sit ? 30 : 33), s = Art.ICON[w.icon], x = Math.max(8, Math.min(W - 9, x0)), bw = s.w + 6, bh = s.h + 6, l = x - (bw >> 1), t = y0 - bh;
    Art.rect(l + 1, t, bw - 2, bh, G(C.ink)); Art.rect(l, t + 1, bw, bh - 2, G(C.ink)); Art.rect(l + 1, t + 1, bw - 2, bh - 2, G(C.white));
    Art.px(x, t + bh, G(C.ink)); Art.px(x - 1, t + bh - 1, G(C.white)); Art.px(x, t + bh - 1, G(C.white)); Art.px(x - 1, t + bh, G(C.ink));
    Art.blit(s, l + 3, t + 3, false, GLOW);
  }

  /** The price board: four rows at a time, turning over slowly. Prices are this month's, arrows are the month just gone. */
  function board(S, t) {
    const wall = Art.onX(0, 0, 0), crash = S.crash === 1, put = (u, v, c) => { if (v > 30 && v < (crash ? 57 : 67) && u > 4 && u < 80) wall(u, v, c); };
    const list = []; for (let i = 0; i < S.p.length; i++) if (i > 11 || !(S.co[i] && S.co[i].gone !== false && S.co[i].gone !== undefined && S.co[i].gone !== null)) list.push(i);
    const pace = 4, q = t / pace, page = Math.floor(q), slide = Math.max(0, (q - page) * pace - (pace - 0.5)) / 0.5, off = Math.round(slide * 9);
    for (let r = 0; r < 5; r++) {
      const n = page + r, i = list[n % list.length], v = (crash ? 56 : 65) - r * 9 + off, odd = n % 2, lo = 31, hi = crash ? 56 : 66;
      for (let k = Math.max(lo, v - 7); k <= Math.min(hi, v + 1); k++) for (let u = 5; u < 80; u++) wall(u, k, G(crash ? (odd ? C.red1 : C.wood0) : odd ? C.plum1 : C.ink));
      const p = S.p[i], was = (S.prev && S.prev[i]) || p, d = p - was, c = G(Math.abs(d) < 0.005 ? C.amber : d > 0 ? C.lime : C.orange), s = p >= 1000 ? String(Math.round(p)) : p.toFixed(p >= 100 ? 1 : 2);
      Art.wallText(put, keyOf(S, i), 7, v, G(C.amber)); const e = Art.wallText(put, s, 36, v, c); if (Math.abs(d) >= 0.005) Art.wallText(put, d > 0 ? '^' : '_', e + 1, v, c);
    }
    if (crash) { for (let u = 5; u < 80; u++) for (let v = 57; v < 67; v++) wall(u, v, G(C.red)); Art.wallText(wall, 'CRASH', 26, 65, G(C.white)); }
  }

  /** One picture of the office. opt: { t, k: 0..1 through the month, sel: asset on your monitor, ghost: {x,y,ok}, light: a fixed month 0..12 instead } */
  function draw(S, opt) {
    lastS = S; if (!nick) reset(S); sel = opt.sel || 0; const t = opt.t || 0, dt = Math.max(0, Math.min(0.1, t - lastT)); lastT = t;
    Art.clip(0, top, W, bottom - top); prepare(S, opt.k, dt, opt.light);
    const buf = Art.buf; buf.set(base.subarray(top * W, bottom * W), top * W);
    drive(S, dt); drawTraffic(t); board(S, t); wallLive(S); if (S.analyst) whiteboard(S);
    const on = S.phase !== 'over', using = (pose, x, y) => staff.some(a => a.want && a.want.pose === pose && a.arrived && a.x === x && a.y === y);
    const items = [[0, cabinet], [3.1, () => coffee(using('cup', 1, 2), t)], [5.1, () => cooler(S) ? water(t, using('cup', 4, 0)) : boxes()], [6.1, plant], [(nick.X + nick.Y) / 16 - 1, () => drawNick(t)]];
    S.desks.forEach((d, k) => { items.push([d.x + d.y + 0.5, () => desk(S, d, k, on)], [d.x + d.y + 0.9, () => chair(d, k, 0)], [d.x + d.y + 1.2, () => chair(d, k, 1)]); });
    for (const a of guest ? [...staff, guest] : staff) if (!a.gone) items.push([a.x + a.y + 0.05, () => drawPerson(a)]);
    if (opt.ghost) { tiles(S); const g = opt.ghost; items.push([g.x + g.y + 0.5, () => ghost(S, g)]); }
    items.sort((q, r) => q[0] - r[0]).forEach(q => q[1]());
    for (const f of fx) if (f.kind !== 'text' && !(f.wait > 0)) { const x = Math.round(f.x), y = Math.round(f.y); if (f.kind === 'paper') { Art.rect(x, y, 4, 2 + (Math.floor(f.life * 8) % 2), C.white); Art.px(x + 1, y + 1, C.grey); } else { const w = [3, 2, 1, 2][Math.floor(f.life * 12) % 4], o = (3 - w) >> 1; Art.rect(x + o - 1, y - 1, w + 2, 5, G(C.wood0)); Art.rect(x + o, y, w, 3, G(C.yellow)); Art.px(x + o + w - 1, y + 2, G(C.orange)); } }
    shine();
    for (const a of guest ? [...staff, guest] : staff) bubble(a);
    for (const f of fx) if (f.kind === 'text') { const y = Math.round(f.y); for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 2], [-1, 1], [1, 1]]) Art.text(f.text, f.x + dx, y + dy, G(C.ink), 1, 1); Art.text(f.text, f.x, y, G(f.c), 1, 1); }
    Art.clip();
  }
  function tiles(S) {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (Sim.canPlace(S, x, y))
      for (let k = 0; k < 32; k++) for (let j = 0; j < 16; j++) if ((k + j) % 4 === 0 && (k > 0 && j > 0)) Art.px(Art.sx(x * 16 + k, y * 16 + j), Art.sy(x * 16 + k, y * 16 + j), G(C.lime));
  }
  function ghost(S, g) {
    const c = G(g.ok ? C.lime : C.red), d = { x: g.x, y: g.y };
    desk(S, d, 2, true); chair(d, 2, 0); chair(d, 2, 1);
    const X = g.x * 16, Y = g.y * 16, e = (a, b, x, y) => Art.line(Art.sx(a, b), Art.sy(a, b), Art.sx(x, y), Art.sy(x, y), c);
    e(X, Y, X + 32, Y); e(X + 32, Y, X + 32, Y + 16); e(X, Y, X, Y + 32); e(X, Y + 32, X + 16, Y + 32); e(X + 16, Y + 32, X + 16, Y + 16); e(X + 16, Y + 16, X + 32, Y + 16);
    if (!g.ok) for (let k = 0; k < 32; k += 3) for (let j = 0; j < 14; j += 2) Art.px(Art.sx(X + k, Y + 2 + j), Art.sy(X + k, Y + 2 + j, 11), c);
  }

  /** What is under a finger: {person} (it has name and want.why; visitors and Nickel too) or {desk: k} or null. */
  function pick(S, x, y) {
    const hit = (a, m) => a && !a.gone && a.box && x >= a.box[0] - m && x < a.box[0] + a.box[2] + m && y >= a.box[1] && y < a.box[1] + a.box[3];
    if (hit(guest, 3)) return { person: guest };
    for (const a of staff) if (a.key !== 'watch' && a.key !== 'look' && hit(a, 3)) return { person: a };
    if (hit(nick, 4)) return { person: nick };
    let best = null, bd = 26;
    S.desks.forEach((d, k) => { const dx = x - Art.sx(d.x * 16 + 14, d.y * 16 + 14), dy = y - Art.sy(d.x * 16 + 14, d.y * 16 + 14, 10), q = Math.hypot(dx, dy * 1.3); if (q < bd) { bd = q; best = { desk: k }; } });
    return best;
  }
  const tileAt = (x, y) => { const [ox, oy] = [Art.sx(0, 0), Art.sy(0, 0)], dx = x - ox, dy = y - oy; return { x: Math.round((dx / 2 + dy) / 16 - 1), y: Math.floor((dy - dx / 2) / 16) }; };
  const deskAt = d => [Art.sx(d.x * 16 + 16, d.y * 16 + 8), Art.sy(d.x * 16 + 16, d.y * 16 + 8, 24)];

  return { layout, draw, update, reset, react, cheer, coins, visit, pick, tileAt, deskAt, money, intent, redo, get staff() { return staff; }, get nickel() { return nick; } };
})();
