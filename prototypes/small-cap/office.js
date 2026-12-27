// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// The office on screen: city, room, furniture, light, and people whose every move is picked
// from the state of the game (each one can say why).
'use strict';
const Office = (() => {
  const { C, GLOW, BAYER, SHADE } = Art, G = c => c + GLOW;
  const WALL = 74, CLEAR = 255, PANE = 254;      // PANE: glass, shows the city
  const hash = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  let vs = 7; const vrnd = () => hash(vs = (vs + 0x9e3779b9) | 0); // for looks only, never for prices
  let top = 34, bottom = 340, far, view, room, inside, light, W, H, bucket = '', plan = '';
  let hour = 9;

  const crisp = f => (f - 0.3) / 0.4;             // keeps the dots to a narrow band between two flat colours
  function layout(t, b, share = 0.5) {
    W = Art.W; H = Art.H; top = t; bottom = b;
    const gap = Math.max(4, Math.floor((b - t - WALL - 96) * share));
    Art.origin(W >> 1, t + gap + WALL);
    far = new Uint8Array(W * H); view = new Uint8Array(W * H); room = new Uint8Array(W * H);
    inside = new Uint8Array(W * H); light = new Float32Array(W * H);
    bucket = plan = ''; drawRoom();
  }

  // ---- The city, by the hour
  const SKY = [ // hour, sky from the top down, far towers, near towers, share of windows lit
    [8, [C.steel, C.sky, C.pale, C.cream], C.sky, C.steel, 0.12],
    [11, [C.steel, C.sky, C.sky, C.pale], C.sky, C.steel, 0.02],
    [15, [C.steel, C.sky, C.pale, C.cream], C.sky, C.steel, 0.05],
    [16.6, [C.steel, C.rose, C.orange, C.yellow], C.rose, C.mauve, 0.25],
    [17.8, [C.plum, C.mauve, C.rose, C.orange], C.mauve, C.plum, 0.5],
    [19.5, [C.ink, C.navy, C.navy, C.plum], C.plum, C.plum1, 0.6],
  ];
  function city(ground, height) { // paints the current buffer; ground: where the towers stand
    let k = 0; while (k < SKY.length - 2 && hour >= SKY[k + 1][0]) k++;
    const a = SKY[k], b = SKY[k + 1], mix = Math.max(0, Math.min(1, (hour - a[0]) / (b[0] - a[0])));
    const y0 = ground - height;
    for (let y = top; y < bottom; y++) {
      const p = Math.max(0, Math.min(2.99, (y - y0) / height * 3)), i = p | 0, f = crisp(p - i), s = mix < 0.5 ? a[1] : b[1];
      for (let x = 0; x < W; x++) {
        Art.px(x, y, G(BAYER[(y & 3) * 4 + (x & 3)] / 16 < f ? s[i + 1] : s[i]));
      }
    }
    // sun or moon
    const day = hour < 18.4, t = day ? (hour - 7) / 11.4 : (hour - 18.4) / 4, mx = Math.round(W * (0.12 + 0.76 * t)), my = Math.round(y0 + height * (day ? 0.75 - 0.62 * Math.sin(Math.PI * Math.min(1, t)) : 0.3));
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y < 40 && (day || (x - 3) ** 2 + (y + 2) ** 2 > 30)) Art.px(mx + x, my + y, G(day ? hour > 16 ? C.yellow : C.white : C.cream));
    if (hour > 18) for (let i = 0; i < 40; i++) if (hash(i * 31) < (hour - 18) / 1.5) Art.px(Math.floor(hash(i + 900) * W), Math.floor(y0 + hash(i + 500) * height * 0.6), G(i % 5 ? C.steel : C.cream));
    if (hour < 17.4) for (let i = 0; i < 4; i++) { // clouds, sliding with the hour
      const cx = Math.floor((hash(i + 70) * 1.4 + hour * 0.03) % 1.2 * W) - 14, cy = Math.floor(y0 + height * (0.1 + 0.16 * i)), c = G(hour > 16 ? C.tan : C.white);
      for (let r = 0; r < 4; r++) { const w = [9, 16, 24, 28][r]; Art.rect(cx + ((28 - w) >> 1) + (r === 0 ? 3 : 0), cy + r, w, 1, c); }
    }
    towers(ground, height * 0.62, pickC(a[2], b[2], mix), a[4] + (b[4] - a[4]) * mix, 11, 0);
    towers(ground, height * 0.44, pickC(a[3], b[3], mix), a[4] + (b[4] - a[4]) * mix, 47, 1);
  }
  const pickC = (a, b, m) => m < 0.5 ? a : b;
  function towers(ground, tall, col, lit, seed, near) {
    const dark = SHADE[2][col], late = hour > 16.4;
    for (let x = -4, i = 0; x < W + 4; i++) {
      const w = 11 + Math.floor(hash(seed + i * 7) * 13), h = Math.floor(tall * (0.45 + 0.55 * hash(seed + i * 13))), y = ground - h, kind = hash(seed + i * 17);
      Art.rect(x, y, w, bottom - y, G(col)); Art.rect(x + w - 2, y, 2, bottom - y, G(dark));
      if (kind < 0.3) { Art.rect(x + 3, y - 4, w - 7, 4, G(col)); Art.rect(x + (w >> 1), y - 11, 1, 7, G(dark)); if (late) Art.px(x + (w >> 1), y - 12, G(C.red)); }
      else if (kind < 0.55) { Art.rect(x + 2, y - 5, 5, 4, G(dark)); Art.px(x + 2, y - 1, G(dark)); Art.px(x + 6, y - 1, G(dark)); Art.rect(x + 3, y - 6, 3, 1, G(dark)); }
      else if (kind < 0.75) for (let k = 0; k < (w >> 1); k++) Art.rect(x + k, y - k - 1, Math.max(0, w - 2 * k), 1, G(k % 2 ? col : dark));
      for (let wy = y + 4, r = 0; wy < bottom - 2; wy += near ? 5 : 4, r++) for (let wx = x + 2, q = 0; wx < x + w - 3; wx += 3, q++) {
        const v = hash(seed + i * 101 + r * 11 + q * 3);
        Art.rect(wx, wy, near ? 2 : 1, near ? 3 : 2, G(v < lit && late ? (v < lit * 0.6 ? C.amber : C.yellow) : v < lit ? C.white : dark));
      }
      x += w + (hash(seed + i * 19) < 0.3 ? 2 : 0);
    }
  }

  // ---- The room: painted once, windows left as glass
  const WINDOWS = [[7, 36], [44, 73]];            // along the left wall
  function drawRoom() {
    room.fill(CLEAR); inside.fill(0);
    Art.into(room, () => {
      // the building below the floor
      const brick = (a, b, seam) => (u, v) => {
        const d = v; // rows from the foot; measured from the top below
        return (d % 5 === 0 || (u + (Math.floor(d / 5) % 2) * 5) % 10 === 0) ? seam : hash(Math.floor(d / 5) * 57 + Math.floor((u + (Math.floor(d / 5) % 2) * 5) / 10)) < 0.2 ? b : a;
      };
      const deep = 220;
      Art.block(-3, -3, -deep, 99, 99, 0, C.wood0, brick(C.red1, C.wood1, C.wood0), brick(C.wood0, C.plum, C.plum1), C.wood3);
      for (const [X, Y] of [[0, 1], [1, 0]]) { const put = Y ? Art.onX(-3, 99, 0) : Art.onY(99, -3, 0);
        for (let u = 0; u < 102; u++) { put(u, -1, Y ? C.tan : C.wood3); put(u, -2, Y ? C.tan : C.wood3); put(u, -3, Y ? C.wood3 : C.wood1); put(u, -4, C.wood0); }
        for (let fl = 0; fl < 4; fl++) for (let w = 0; w < 4; w++) for (let u = 0; u < 14; u++) for (let v = 0; v < 24; v++) {
          const q = -14 - fl * 46 - v, on = hash(fl * 9 + w + (Y ? 40 : 0)) < 0.45, edge = u === 0 || u === 13 || v === 0 || v === 23, bar = u === 6 || v === 11;
          put(9 + w * 23 + u, q, edge ? (Y ? C.tan : C.wood3) : bar ? C.wood1 : on ? 128 : C.blue); // 128: a neighbour's lit window, coloured by the hour
          if (v === 23) { put(9 + w * 23 + u, q - 1, C.wood0); }
        }
      }
      // floor boards
      for (let Y = 0; Y < 96; Y++) for (let X = 0; X < 96; X++) {
        const b = Y >> 3, seam = Y % 8 === 0 || (X + b * 37) % 48 === 0, v = hash(b * 13 + Math.floor((X + b * 37) / 48));
        const c = seam ? C.wood : v < 0.3 ? C.wood3 : v < 0.85 ? C.wood3 : C.wood;
        const x = Art.sx(X, Y), y = Art.sy(X, Y); Art.px(x, y, c); Art.px(x - 1, y, c);
        mark(x, y); mark(x - 1, y);
      }
      // rug
      for (let Y = 34; Y < 78; Y++) for (let X = 38; X < 94; X++) {
        const e = Math.min(X - 38, 93 - X, Y - 34, 77 - Y), d = (Math.abs(X - 66) + Math.abs(Y - 56)) % 12;
        const c = e < 2 ? C.red1 : e < 4 ? C.tan : e < 5 ? C.red1 : d < 2 ? C.orange : C.red, x = Art.sx(X, Y), y = Art.sy(X, Y);
        Art.px(x, y, c); Art.px(x - 1, y, c);
      }
      // walls
      const R = Art.onX(0, 0, 0), L = Art.onY(0, 0, 0);
      for (let u = 0; u < 96; u++) for (let v = 0; v < WALL; v++) for (const [put, right] of [[R, 1], [L, 0]]) {
        let c = right ? (u % 8 === 0 ? C.teal1 : C.teal) : (u % 8 === 0 ? C.teal : C.teal1);
        if (v < 20) c = v === 19 ? C.tan : v === 18 ? C.wood3 : v < 3 ? C.wood1 : u % 12 < 1 ? C.wood0 : u % 12 < 2 && right ? C.wood3 : right ? C.wood : C.wood1;
        if (v > WALL - 4) c = v === WALL - 1 ? C.cream : right ? C.tan : C.wood3;
        put(u, v, c); mark(right ? Art.sx(u, 0) : Art.sx(0, u) - 1, right ? Art.sy(u, 0, v) : Art.sy(0, u, v));
      }
      for (let u = -3; u < 96; u++) for (let k = 0; k < 3; k++) { Art.px(Art.sx(u, -k), Art.sy(u, -k, WALL), C.wood1); Art.px(Art.sx(-k, u) - 1, Art.sy(-k, u, WALL), C.wood0); }
      const pane = (put, a, b, lo, hi, bars) => {
        for (let u = a - 2; u < b + 2; u++) for (let v = lo - 2; v < hi + 2; v++) {
          const f = u < a || u >= b || v < lo || v >= hi, m = !f && (bars.includes(u - a) || v === lo + Math.floor((hi - lo) * 0.62));
          put(u, v, f ? (v < lo ? C.white : C.cream) : m ? C.cream : PANE);
        }
        for (let u = a - 3; u < b + 3; u++) { put(u, lo - 3, C.tan); put(u, lo - 4, C.wood1); }
      };
      WINDOWS.forEach(([a, b]) => pane(L, a, b, 28, 63, [14]));
      pane(R, 85, 94, 28, 63, []);
      // door, with a frosted glass sign
      for (let u = 78; u < 95; u++) for (let v = 0; v < 48; v++) {
        const f = u < 80 || u > 92 || v > 45, g = u > 82 && u < 91 && v > 24 && v < 42;
        L(u, v, f ? C.wood3 : g ? (v + u) % 7 === 0 ? C.white : C.pale : u === 91 && v === 20 ? C.yellow : u === 90 && v === 20 ? C.yellow : v > 4 && v < 20 && (u === 83 || u === 89 || v === 5 || v === 19) ? C.wood0 : C.wood1);
      }
      // the ticker board's frame
      for (let u = 3; u < 81; u++) for (let v = 30; v < 67; v++) R(u, v, u < 5 || u > 78 || v < 32 || v > 64 ? (v > 64 ? C.wood3 : C.wood1) : C.ink);
      for (let u = 3; u < 81; u++) R(u, 29, C.wood0);
    });
  }
  const mark = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) inside[y * W + x] = 1; };

  // ---- Light: lamps are pools of brightness taken off the dark
  function drawLight(S) {
    light.fill(0);
    const pools = [[Art.sx(52, 52), Art.sy(52, 52), 74, 1.7], [Art.sx(40, 0), Art.sy(40, 0, 40), 50, 1.6], ...S.desks.map(d => [Art.sx(d.x * 16 + 18, d.y * 16 + 12), Art.sy(d.x * 16 + 18, d.y * 16 + 12, 12), 34, 2])];
    for (let y = top; y < bottom; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!inside[i]) continue;
      for (const [px, py, r, k] of pools) { const d = Math.hypot(x - px, (y - py) * 1.6) / r; if (d < 1) light[i] = Math.max(light[i], k * (1 - d * d)); }
    }
    // sun through the left windows, sliding across the floor in the morning
    if (hour < 12.5) { const s = Math.floor(8 + (hour - 8) * 5), len = Math.floor(34 - (hour - 8) * 4);
      for (const [a, b] of WINDOWS) for (let Y = a; Y < b; Y++) for (let X = s; X < s + len; X++) if ((Y - a) % 15 !== 14) { const x = Art.sx(X, Y + (X >> 2)), y = Art.sy(X, Y + (X >> 2)); if (Y + (X >> 2) < 96) { light[y * W + x] = light[y * W + x - 1] = -1; } }
    }
  }
  const dark = () => hour < 9 ? 1.25 : hour < 15.6 ? 1 : hour < 19 ? 1 + (hour - 15.6) * 0.62 : 3.1;
  function shine() {
    const b = Art.buf, amb = dark(), on = amb > 1.35 ? 1 : 0;
    for (let y = top; y < bottom; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
      const c = b[i];
      if (c >= GLOW) { if (c === 128) b[i] = hour > 16.2 ? G(C.amber) : C.sky; continue; }
      const l = light[i];
      if (l < 0 && amb < 1.5) { b[i] = SHADE[0][c]; continue; }
      let v = amb - (on && l > 0 ? l : 0); if (v < 1) v = 1;
      const q = (v | 0) + (BAYER[(y & 3) * 4 + (x & 3)] / 16 < crisp(v % 1) ? 1 : 0);
      if (q > 1) b[i] = SHADE[q > 4 ? 4 : q][c];
    }
  }

  // ---- Furniture
  function screen(S, i, on) { // a monitor showing the real chart of stock i
    const d = S.stocks[i].today, n = d.length, up = d[n - 1] >= S.stocks[i].open, c = G(up ? C.lime : C.orange), bg = G(up ? C.teal1 : C.red1);
    let lo = Infinity, hi = -Infinity; for (let k = Math.max(0, n - 60); k < n; k += 5) { lo = Math.min(lo, d[k]); hi = Math.max(hi, d[k]); }
    return (u, v) => {
      if (u < 1 || u > 12 || v < 1 || v > 9) return C.grey1;
      if (!on) return C.navy;
      const p = d[Math.max(0, n - 1 - (12 - u) * 5)], y = 2 + Math.round((p - lo) / (hi - lo || 1) * 6);
      return v === y ? c : v < y && (u + v) % 2 ? G(up ? C.teal : C.red) : bg;
    };
  }
  function desk(S, d, k, on) {
    const X = d.x * 16, Y = d.y * 16, top = k === 1 ? C.wood3 : C.tan, a = k === 1 ? C.wood1 : C.wood, b = k === 1 ? C.wood0 : C.wood1;
    Art.block(X + 1, Y + 3, 0, X + 31, Y + 15, 9, -1, (u, v) => u < 2 ? a : u > 18 ? (v === 4 || v === 8 || u === 19 ? b : (v === 6 || v === 2) && (u === 24 || u === 25) ? C.yellow : a) : v > 7 ? b : C.wood0, b);
    Art.block(X, Y + 2, 9, X + 32, Y + 16, 11, top, a, b, k === 1 ? C.tan : C.cream);
    if (k === 1) for (let u = 3; u < 28; u += 7) Art.px(Art.sx(X + u, Y + 12), Art.sy(X + u, Y + 12, 11), C.wood); // scratches
    const mon = (x, i) => {
      Art.block(X + x + 5, Y + 6, 11, X + x + 9, Y + 9, 13, C.grey1, C.grey1, C.ink);
      Art.block(X + x, Y + 6, 13, X + x + 14, Y + 8 + (k === 1 ? 3 : 0), 24, k === 1 ? C.tan : C.grey, screen(S, i, on), k === 1 ? C.wood3 : C.ink);
    };
    if (k === 0) { mon(1, sel); mon(16, (sel + 1) % 3); } else if (k === 1) mon(4, 0 + S.day % 3); else { mon(1, 1); mon(16, 2); }
    // keyboard, papers, mug, lamp
    Art.block(X + 5, Y + 11, 11, X + 14, Y + 14, 12, C.grey3, C.grey, C.grey1);
    if (k === 1) { Art.block(X + 20, Y + 6, 11, X + 28, Y + 13, 13, C.white, C.grey3, C.grey); lamp(X + 27, Y + 5); }
    else { Art.block(X + 25, Y + 11, 11, X + 28, Y + 14, 14, C.wood0, k ? C.steel : C.red, k ? C.blue : C.red1); }
  }
  function lamp(X, Y) {
    const x = Art.sx(X, Y), y = Art.sy(X, Y, 11), on = dark() > 1.35;
    Art.rect(x - 2, y, 4, 1, C.plum); Art.vline(x, y - 9, y, C.plum); Art.rect(x - 4, y - 11, 7, 1, C.green); Art.rect(x - 5, y - 10, 9, 2, C.teal); Art.rect(x - 4, y - 8, 7, 1, on ? G(C.yellow) : C.cream);
  }
  function chair(d, k, part) {
    const X = d.x * 16 + 5, Y = d.y * 16 + 20, c = k === 1 ? [C.steel, C.blue, C.navy] : [C.red, C.red1, C.wood0];
    if (!part) { Art.block(X + 4, Y + 4, 0, X + 6, Y + 6, 4, C.grey1, C.grey1, C.ink); Art.block(X + 1, Y + 5, 0, X + 9, Y + 6, 1, C.grey1, C.ink, C.ink); Art.block(X, Y, 4, X + 10, Y + 9, 6, c[0], c[1], c[2]); }
    else Art.block(X, Y + 9, 5, X + 10, Y + 11, 14, c[0], (u, v) => v === 7 ? c[0] : c[1], c[2]);
  }
  function coffee(busy, t) {
    Art.block(2, 34, 0, 14, 46, 14, C.tan, C.wood1, (u, v) => v === 12 || u === 5 ? C.wood0 : v === 7 && (u === 4 || u === 7) ? C.yellow : C.wood);
    Art.block(3, 36, 14, 11, 45, 28, C.grey3, C.red1, (u, v) => v > 10 ? C.grey3 : v > 8 ? C.red : u < 2 || u > 6 ? C.red : v < 2 ? C.grey1 : v < 5 && u > 2 && u < 6 ? C.white : C.wood0);
    Art.px(Art.sx(11, 38) - 1, Art.sy(11, 38, 25), G(busy ? C.lime : C.orange));
    if (busy || t % 7 < 2) for (let i = 0; i < 3; i++) { const k = (t * 1.6 + i / 3) % 1; Art.px(Art.sx(6, 40) + Math.round(Math.sin(t * 4 + i * 2) * 2), Art.sy(6, 40, 30 + k * 12), C.white); Art.px(Art.sx(6, 40) + 1 + Math.round(Math.sin(t * 4 + i * 2) * 2), Art.sy(6, 40, 30 + k * 12), C.grey3); }
  }
  function cabinet() {
    Art.block(2, 2, 0, 14, 13, 26, C.grey3, C.grey1, (u, v) => v % 9 === 8 || u === 0 || u === 10 ? C.grey1 : v % 9 === 4 && u > 3 && u < 8 ? C.white : C.grey);
    Art.block(4, 4, 26, 12, 11, 31, C.tan, C.wood3, C.wood);
  }
  const LEAF = Art.sprite(['......gg.......', '..gg..glg..gg..', '..glg.glg.glg..', '.g.glgglggllg..', 'glgg.glglglg.g.', 'glllggglllgggl.', '.ggllglglgglllg', '...gglglglllgg.', '.gggglllglggg..', 'glllgglglgglgg.', '.ggg.gglgg.glg.', '......glg...g..', '......ggg......'], { g: C.teal, l: C.green });
  function plant() {
    Art.block(84, 5, 0, 92, 13, 9, C.wood0, C.orange, C.red1, C.amber);
    Art.blit(LEAF, Art.sx(88, 9) - 7, Art.sy(88, 9, 21));
  }

  // ---- People
  let staff = [], fx = [], sel = 0, seen = 0;
  const free = S => { const b = Sim.blocked(S), out = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (!b.has(x + ',' + y)) out.push({ x, y }); return out; };
  const seat = d => ({ x: d.x, y: d.y + 1, dir: 'n', sit: true });
  const SPOT = { window: { x: 0, y: 1, dir: 'w' }, coffee: { x: 1, y: 2, dir: 'w' }, files: { x: 1, y: 0, dir: 'w' }, board: { x: 2, y: 0, dir: 'n' } };
  const spot = (S, name) => { const p = SPOT[name], b = Sim.blocked(S); if (!b.has(p.x + ',' + p.y)) return p; return seat(S.desks[0]); };
  const money = v => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
  const biggest = S => S.stocks.reduce((b, s, i) => s.sh * s.p > S.stocks[b].sh * S.stocks[b].p ? i : b, 0);

  /** What a person should be doing now, and why. The one place that ties the office to the game. */
  function intent(S, a) {
    const own = Sim.holdings(S) > 0, me = a.who === 'boss', home = me ? S.desks[0] : S.desks[Sim.analystDesk(S)] || S.desks[1];
    if (a.react) return { key: 'react' + a.react.pose, at: null, pose: a.react.pose, why: a.react.why, icon: a.react.icon, hop: a.react.hop };
    if (S.crash && S.crash.on) {
      if (me && !own) return { key: 'calm', at: spot(S, 'window'), pose: 'cup', why: 'Watching the crash with no shares to lose.', icon: 'cup' };
      return { key: 'panic', at: 'run', pose: 'up', why: me ? 'The market is crashing and you own shares!' : 'The market is crashing!', icon: 'alert' };
    }
    if (me) {
      if (S.phase === 'over') return { key: 'over', at: seat(home), pose: 'sad', why: S.why === 'floor' ? 'The backers have pulled out.' : 'The firm is out of money.', icon: 'rain' };
      if (S.phase === 'morning') return { key: 'paper', at: { ...seat(home), dir: 's', sit: false }, pose: 'paper', why: 'Reading the morning paper.', icon: 'news' };
      if (S.phase === 'closed') {
        const g = S.ledger ? S.ledger.trading : 0;
        return g > 0 ? { key: 'win', at: spot(S, 'window'), pose: 'cup', why: `Enjoying a good day: trading made ${money(g)}.`, icon: 'coin' }
          : g < 0 ? { key: 'lost', at: seat(home), pose: 'sad', why: `Adding up a bad day: trading lost ${money(-g)}.`, icon: 'rain' }
            : { key: 'quiet', at: spot(S, 'coffee'), pose: 'cup', why: 'No trades today. Just the rent.', icon: 'cup' };
      }
      if (own) { const i = biggest(S), s = S.stocks[i], g = s.sh * s.p - s.cost; return { key: 'watch', at: seat(home), pose: 'type', why: `Watching ${Sim.STOCKS[i].id}: ${s.sh} shares, ${g >= 0 ? 'up' : 'down'} ${money(Math.abs(g))}.`, icon: g >= 0 ? 'up' : 'down' }; }
      const c = Math.floor(S.tick / 36) % 3;
      return c === 0 ? { key: 'look', at: seat(home), pose: 'type', why: 'No shares yet. Looking for a trade.', icon: 'what' }
        : c === 1 ? { key: 'coffee', at: spot(S, 'coffee'), pose: 'cup', why: 'No shares to watch, so: coffee.', icon: 'cup' }
          : { key: 'gaze', at: spot(S, 'window'), pose: 'down', why: 'No shares. Watching the city go by.', icon: 'zzz' };
    }
    if (S.phase === 'closed' || S.phase === 'over') {
      if (S.analyst.since === S.day) return { key: 'new', at: seat(home), pose: 'type', why: 'First evening here. Setting up the desk.', icon: 'cup' };
      return { key: 'home', at: { ...Sim.DOOR, dir: 'w' }, pose: 'down', why: S.analyst.mood < 40 ? 'Going home tired. This desk is no fun.' : 'Heading home for the night.', icon: S.analyst.mood < 40 ? 'rain' : 'zzz', leave: true };
    }
    const next = S.news.find(n => !n.shown);
    if (next) { const id = Sim.NEWS[next.id][0]; return { key: 'check', at: seat(home), pose: 'type', why: `Checking today's story about ${id < 0 ? 'the whole market' : Sim.STOCKS[id].id}.`, icon: 'news' }; }
    if (S.analyst.mood < 40) return { key: 'tired', at: spot(S, 'coffee'), pose: 'cup', why: 'Worn out. A better desk would help.', icon: 'rain' };
    return Math.floor(S.tick / 30) % 2 ? { key: 'files', at: spot(S, 'files'), pose: 'type', why: 'Every story is checked. Filing the notes.', icon: 'news' }
      : { key: 'read', at: seat(home), pose: 'type', why: 'Every story is checked. Reading up for tomorrow.', icon: 'news' };
  }

  function react(who, pose, why, icon, secs, hop) { const a = staff.find(p => p.who === who && !p.gone); if (a) { a.react = { pose, why, icon, hop }; a.reactT = secs; a.bubble = secs; } }
  const DIRS = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] };
  function enter(who, at) { staff = staff.filter(a => a.who !== who); staff.push({ who, x: at.x, y: at.y, dir: 's', path: [], key: '', t: vrnd() * 5, bubble: 0, sit: false, arrived: false, walk: 0 }); }
  /** Puts everyone where the state says, without a walk: after loading a save. */
  function reset(S) {
    staff = []; fx = []; seen = S.day;
    enter('boss', { x: S.desks[0].x, y: S.desks[0].y + 1 });
    if (S.analyst && (S.phase === 'open' || S.phase === 'morning')) { const d = S.desks[Sim.analystDesk(S)]; enter('analyst', { x: d.x, y: d.y + 1 }); }
    plan = '';
  }

  function update(S, dt, real, busy) {
    if (S.analyst && !staff.some(a => a.who === 'analyst')) { if (S.phase !== 'closed' || S.analyst.since === S.day) { enter('analyst', Sim.DOOR); staff[staff.length - 1].bubble = 3; } }
    if (!S.analyst) staff = staff.filter(a => a.who !== 'analyst');
    if (seen !== S.day) { seen = S.day; if (S.analyst) enter('analyst', Sim.DOOR); }
    const b = Sim.blocked(S);
    for (const a of staff) {
      a.t += dt;
      if (a.react && (a.reactT -= dt) <= 0) { a.react = null; a.key = ''; }
      const want = intent(S, a); a.want = want;
      if (want.key !== a.key) {
        a.key = want.key; a.bubble = 2.6; a.arrived = false;
        if (want.at && want.at !== 'run') go(a, b, want.at);
        else if (!want.at) { a.path = []; a.arrived = true; }
      }
      if (want.at === 'run' && !a.path.length) { const f = free(S), p = f[Math.floor(vrnd() * f.length)]; go(a, b, p); if (vrnd() < 0.7) papers(a); }
      a.bubble -= dt; if (a.bubble < -9) a.bubble = 2.2;
      if (a.path.length) {
        a.sit = false; a.arrived = false;
        const p = a.path[0], dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), v = dt * (want.key === 'panic' ? 4.2 : 2.1);
        if (d > 0.01) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
        a.walk += dt * (want.key === 'panic' ? 12 : 7);
        if (d <= v) { a.x = p.x; a.y = p.y; a.path.shift(); } else { a.x += dx / d * v; a.y += dy / d * v; }
      } else if (!a.arrived && want.at && want.at !== 'run') {
        a.arrived = true; a.dir = want.at.dir; a.sit = !!want.at.sit;
        if (want.leave) a.gone = true;
      }
    }
    for (const p of fx) { p.life -= real; p.x += p.vx * real; p.y += p.vy * real; p.vy += (p.g || 0) * real; }
    fx = fx.filter(p => p.life > 0);
  }
  function go(a, b, to) {
    const from = { x: Math.round(a.x), y: Math.round(a.y) }, p = Sim.path(b, from, { x: to.x, y: to.y });
    if (p.length) a.path = p.slice(p.length > 1 && Math.hypot(a.x - p[0].x, a.y - p[0].y) < 0.6 ? 1 : 0); else { a.path = []; a.x = to.x; a.y = to.y; }
    if (a.path.length === 1 && a.path[0].x === a.x && a.path[0].y === a.y) a.path = [];
  }
  const at = (a, z = 0) => { const X = Math.round(a.x * 16) + 8, Y = Math.round(a.y * 16) + 8; return [Art.sx(X, Y), Art.sy(X, Y, z)]; };
  function papers(a) { const [x, y] = at(a, 22); for (let i = 0; i < 5; i++) fx.push({ kind: 'paper', x, y, vx: (vrnd() - 0.5) * 50, vy: -40 - vrnd() * 30, g: 70, life: 1.4 + vrnd() }); }
  function cheer(text, good) {
    const a = staff[0]; if (!a) return; const [x, y] = at(a, 30);
    fx.push({ kind: 'text', text, x: Math.max(26, Math.min(W - 26, x)), y: y - 28, vx: 0, vy: -9, life: 2.2, c: good ? C.lime : C.orange });
    if (good) for (let i = 0; i < 14; i++) fx.push({ kind: 'coin', x, y: y + 6, vx: (vrnd() - 0.5) * 70, vy: -50 - vrnd() * 45, g: 150, life: 0.8 + vrnd() * 0.5 });
  }

  function drawPerson(a) {
    const w = a.want || {}, walking = a.path.length > 0, back = a.dir === 'n' || a.dir === 'w', flip = a.dir === 's' || a.dir === 'w';
    let pose = walking ? (w.key === 'panic' ? 'up' : 'down') : w.pose || 'down', legs = walking ? (Math.floor(a.walk) % 2 ? 'walkA' : 'walkB') : 'stand', dir = back ? 'b' : 'f', f = flip, y0 = 0, z = 0;
    const seated = a.sit && !walking && !['up', 'cup'].includes(pose);
    if (seated) { legs = 'sit'; z = 4; y0 = 1; if (!w.at) { dir = 'b'; f = false; } }
    else if (!w.at && !walking) { dir = 'f'; f = a.who === 'boss'; } // reactions turn to face you
    if (w.hop && !walking) z += Math.abs(Math.sin(a.t * 9)) * 5;
    const s = Art.person(a.who, dir, pose, Math.floor(a.t * (pose === 'type' ? 5 : 4)) % 2, legs), [x, y] = at(a, Math.round(z));
    if (!seated) for (let i = -5; i <= 5; i++) { const q = Math.abs(i) > 3 ? 0 : 1; for (let j = -q; j <= q; j++) { const [gx, gy] = at(a); shadow(gx + i, gy + j); } }
    Art.blit(s, x - (s.w >> 1), y - s.h + 3 + y0, f);
    a.box = [x - 9, y - s.h, 18, s.h + 4];
  }
  const shadow = (x, y) => { if (x < 0 || x >= W || y < 0 || y >= H) return; const i = y * W + x, c = Art.buf[i]; if (c < GLOW) Art.buf[i] = SHADE[2][c]; };

  function bubble(a) {
    const w = a.want; if (!w || !w.icon || a.bubble <= 0 || a.gone) return;
    const [x0, y0] = at(a, a.sit ? 30 : 33), s = Art.ICON[w.icon], x = Math.max(8, Math.min(W - 9, x0)), bw = s.w + 6, bh = s.h + 6, l = x - (bw >> 1), t = y0 - bh;
    Art.rect(l + 1, t, bw - 2, bh, G(C.ink)); Art.rect(l, t + 1, bw, bh - 2, G(C.ink)); Art.rect(l + 1, t + 1, bw - 2, bh - 2, G(C.white));
    Art.px(x, t + bh, G(C.ink)); Art.px(x - 1, t + bh - 1, G(C.white)); Art.px(x, t + bh - 1, G(C.white)); Art.px(x - 1, t + bh, G(C.ink));
    Art.blit(s, l + 3, t + 3, false, GLOW);
  }

  function board(S, t) {
    const put = Art.onX(0, 0, 0), crash = S.crash && S.crash.on;
    if (crash && Math.floor(t * 4) % 2) { for (let u = 5; u < 79; u++) for (let v = 32; v < 65; v++) put(u, v, G(C.red)); Art.wallText(put, 'CRASH!', 25, 51, G(C.white)); return; }
    S.stocks.forEach((s, i) => {
      const up = s.p >= s.open, v = 62 - i * 10, p = s.p.toFixed(s.p >= 100 ? 1 : 2), c = G(S.phase === 'open' ? (up ? C.lime : C.orange) : C.amber);
      if (i !== 1) for (let u = 5; u < 79; u++) for (let k = v - 8; k < v + 2; k++) put(u, k, G(C.plum1)); // stripes lead the eye along the slant
      Art.wallText(put, Sim.STOCKS[i].id, 7, v, G(C.amber)); const e = Art.wallText(put, p, 36, v, c); Art.wallText(put, up ? '^' : '_', e + 1, v, c);
    });
  }

  /** One picture of the office. opt: {t, sel, ghost:{x,y,ok}, time} */
  function draw(S, opt) {
    sel = opt.sel; hour = opt.hour;
    const b = Math.floor(hour * 6) + '', p = S.desks.length + b;
    Art.clip(0, top, W, bottom - top);
    if (b !== bucket) { bucket = b; const g = Art.sy(0, 0);
      Art.into(far, () => city(Math.min(bottom, g + 70), Math.max(120, g + 70 - top + 20)));
      Art.into(view, () => city(g + 40, 96)); }
    if (p !== plan) { plan = p; drawLight(S); }
    const buf = Art.buf;
    for (let i = top * W, e = bottom * W; i < e; i++) { const v = room[i]; buf[i] = v === CLEAR ? far[i] : v === PANE ? view[i] : v; }
    board(S, opt.t);
    const busy = S.phase !== 'over', items = [[0, () => cabinet()], [3.1, () => coffee(staff.some(a => a.want && a.want.pose === 'cup' && a.arrived && a.x === 1 && a.y === 2), opt.t)], [5.1, () => plant()]];
    S.desks.forEach((d, k) => { items.push([d.x + d.y + 0.5, () => desk(S, d, k, busy)], [d.x + d.y + 0.9, () => chair(d, k, 0)], [d.x + d.y + 1.2, () => chair(d, k, 1)]); });
    for (const a of staff) if (!a.gone) items.push([a.x + a.y + 0.05, () => drawPerson(a)]);
    if (opt.ghost) { tiles(S); const g = opt.ghost; items.push([g.x + g.y + 0.5, () => ghost(S, g)]); }
    items.sort((q, r) => q[0] - r[0]).forEach(q => q[1]());
    for (const f of fx) if (f.kind !== 'text') { const x = Math.round(f.x), y = Math.round(f.y); if (f.kind === 'paper') { Art.rect(x, y, 4, 2 + (Math.floor(f.life * 8) % 2), C.white); Art.px(x + 1, y + 1, C.grey); } else { Art.rect(x, y, 2, 3, G(Math.floor(f.life * 12) % 3 ? C.yellow : C.amber)); } }
    shine();
    for (const a of staff) bubble(a);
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

  /** What is under a finger: {person} or {desk: k} or null. */
  function pick(S, x, y) {
    for (const a of staff) if (!a.gone && a.box && a.key !== 'watch' && a.key !== 'look' && x >= a.box[0] - 3 && x < a.box[0] + a.box[2] + 3 && y >= a.box[1] && y < a.box[1] + a.box[3]) return { person: a };
    let best = null, bd = 26;
    S.desks.forEach((d, k) => { const dx = x - Art.sx(d.x * 16 + 14, d.y * 16 + 14), dy = y - Art.sy(d.x * 16 + 14, d.y * 16 + 14, 10), q = Math.hypot(dx, dy * 1.3); if (q < bd) { bd = q; best = { desk: k }; } });
    return best;
  }
  const tileAt = (x, y) => { const [ox, oy] = [Art.sx(0, 0), Art.sy(0, 0)], dx = x - ox, dy = y - oy; return { x: Math.round((dx / 2 + dy) / 16 - 1), y: Math.floor((dy - dx / 2) / 16) }; };
  const deskAt = d => [Art.sx(d.x * 16 + 16, d.y * 16 + 8), Art.sy(d.x * 16 + 16, d.y * 16 + 8, 24)];

  return { layout, draw, update, reset, react, cheer, pick, tileAt, deskAt, money, intent, get staff() { return staff; }, redo() { plan = bucket = ''; } };
})();
