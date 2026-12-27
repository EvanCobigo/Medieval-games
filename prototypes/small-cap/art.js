// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// The picture. Everything is drawn into a buffer of palette numbers, 32 colours in all, so no
// blend, blur or stray shade can appear: light and dark are swaps to other palette colours.
'use strict';
const Art = (() => {
  // ---- One palette, by role
  const HEX = ['1a1423', '2e2138', '473153', '6b4a6e', 'a06f80', '1d2b4a', '2f4f7d', '4f82a8', '86bcd0', 'c8e6df',
    '1f4a52', '2f7a72', '58ab6a', 'a5d66f', '4a2b2c', '73432f', 'a5683f', 'cf9658', 'e9c388', 'f8e8c2', 'fffaeb',
    '8a2b42', 'd0494b', 'ec8148', 'f7b84e', 'ffe27a', '7d4a3c', 'c98660', 'f0b992', '3f4257', '7c8296', 'b7bfc6'];
  const C = { ink: 0, plum1: 1, plum: 2, mauve: 3, rose: 4, navy: 5, blue: 6, steel: 7, sky: 8, pale: 9, teal1: 10, teal: 11,
    green: 12, lime: 13, wood0: 14, wood1: 15, wood: 16, wood3: 17, tan: 18, cream: 19, white: 20, red1: 21, red: 22, orange: 23,
    amber: 24, yellow: 25, skin1: 26, skin: 27, skin3: 28, grey1: 29, grey: 30, grey3: 31 };
  const RGB = HEX.map(h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)));
  const GLOW = 64;               // added to a colour: it gives its own light, so night never dims it
  const PACK = new Uint32Array(128);
  RGB.forEach((c, i) => { PACK[i] = PACK[i + GLOW] = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0; });
  /** Nearest palette colour to an rgb value. */
  const near = (r, g, b) => {
    let best = 0, bd = 1e9;
    RGB.forEach((c, i) => { const d = 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  };
  // SHADE[level][colour]: 0 sunlit, 1 plain, 2 dusk, 3 night, 4 deep night
  const SHADE = [[1.16, 20, 12, -6], [1, 0, 0, 0], [0.74, 6, -2, 16], [0.5, 4, 2, 26], [0.34, 2, 2, 26]].map(([k, r, g, b], l) =>
    Uint8Array.from(RGB.map((c, i) => l === 1 ? i : near(c[0] * k + r, c[1] * k + g, c[2] * k + b))));
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  let W = 195, H = 400, buf = new Uint8Array(W * H);
  let cx0 = 0, cy0 = 0, cx1 = W, cy1 = H;           // clip
  const size = (w, h) => { W = w; H = h; buf = new Uint8Array(W * H); clip(); };
  const clip = (x = 0, y = 0, w = W, h = H) => { cx0 = Math.max(0, x); cy0 = Math.max(0, y); cx1 = Math.min(W, x + w); cy1 = Math.min(H, y + h); };
  const into = (b, fn) => { const was = buf; buf = b; fn(); buf = was; };
  const px = (x, y, c) => { if (x >= cx0 && y >= cy0 && x < cx1 && y < cy1) buf[y * W + x] = c; };
  const rect = (x, y, w, h, c) => {
    const x0 = Math.max(cx0, x), x1 = Math.min(cx1, x + w), y1 = Math.min(cy1, y + h);
    for (let j = Math.max(cy0, y); j < y1; j++) if (x1 > x0) buf.fill(c, j * W + x0, j * W + x1);
  };
  const vline = (x, y0, y1, c) => { for (let y = y0; y <= y1; y++) px(x, y, c); };
  const line = (x0, y0, x1, y1, c) => {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { px(x0, y0, c); if (x0 === x1 && y0 === y1) break; const f = 2 * e; if (f >= dy) { e += dy; x0 += sx; } if (f <= dx) { e += dx; y0 += sy; } }
  };
  /** Fill with two colours, a of them at share k (0..1), in an ordered pattern. */
  const dither = (x, y, w, h, a, b, k) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, BAYER[(j & 3) * 4 + (i & 3)] / 16 < k ? a : b); };

  // ---- The font: 5 wide at most, 7 tall, one row for tails
  const FONT = {};
  const sheet = (chars, rows) => {
    const cols = rows.map(r => r.split(' '));
    [...chars].forEach((ch, i) => { FONT[ch] = cols.map(r => r[i]); });
  };
  sheet('ABCDEFGHIJKLM', [
    '.###. ####. .#### ####. ##### ##### .#### #...# ### ..### #...# #.... #...#',
    '#...# #...# #.... #...# #.... #.... #.... #...# .#. ...#. #..#. #.... ##.##',
    '#...# #...# #.... #...# #.... #.... #.... #...# .#. ...#. #.#.. #.... #.#.#',
    '##### ####. #.... #...# ####. ####. #.### ##### .#. ...#. ##... #.... #.#.#',
    '#...# #...# #.... #...# #.... #.... #...# #...# .#. ...#. #.#.. #.... #...#',
    '#...# #...# #.... #...# #.... #.... #...# #...# .#. #..#. #..#. #.... #...#',
    '#...# ####. .#### ####. ##### #.... .#### #...# ### .##.. #...# ##### #...#',
    '..... ..... ..... ..... ..... ..... ..... ..... ... ..... ..... ..... .....']);
  sheet('NOPQRSTUVWXYZ', [
    '#...# .###. ####. .###. ####. .#### ##### #...# #...# #...# #...# #...# #####',
    '##..# #...# #...# #...# #...# #.... ..#.. #...# #...# #...# #...# #...# ....#',
    '##..# #...# #...# #...# #...# #.... ..#.. #...# #...# #...# .#.#. .#.#. ...#.',
    '#.#.# #...# ####. #...# ####. .###. ..#.. #...# #...# #.#.# ..#.. ..#.. ..#..',
    '#..## #...# #.... #.#.# #.#.. ....# ..#.. #...# .#.#. #.#.# .#.#. ..#.. .#...',
    '#..## #...# #.... #..#. #..#. ....# ..#.. #...# .#.#. ##.## #...# ..#.. #....',
    '#...# .###. #.... .##.# #...# ####. ..#.. .###. ..#.. #...# #...# ..#.. #####',
    '..... ..... ..... ..... ..... ..... ..... ..... ..... ..... ..... ..... .....']);
  sheet('abcdefghijklm', [
    '.... #... .... ...# .... .## .... #... # .# #... # .....',
    '.... #... .... ...# .... #.. .... #... . .. #... # .....',
    '.##. ###. .### .### .##. ### .### ###. # .# #..# # ####.',
    '...# #..# #... #..# #..# #.. #..# #..# # .# #.#. # #.#.#',
    '.### #..# #... #..# #### #.. #..# #..# # .# ##.. # #.#.#',
    '#..# #..# #... #..# #... #.. .### #..# # .# #.#. # #.#.#',
    '.### ###. .### .### .### #.. ...# #..# # .# #..# # #.#.#',
    '.... .... .... .... .... ... ###. .... . #. .... . .....']);
  sheet('nopqrstuvwxyz', [
    '.... .... .... .... ... .... .#. .... ..... ..... .... .... ....',
    '.... .... .... .... ... .... .#. .... ..... ..... .... .... ....',
    '###. .##. ###. .### #.# .### ### #..# #...# #...# #..# #..# ####',
    '#..# #..# #..# #..# ##. #... .#. #..# #...# #.#.# #..# #..# ...#',
    '#..# #..# #..# #..# #.. .##. .#. #..# .#.#. #.#.# .##. #..# .##.',
    '#..# #..# #..# #..# #.. ...# .#. #..# .#.#. #.#.# #..# .### #...',
    '#..# .##. ###. .### #.. ###. .## .### ..#.. .#.#. #..# ...# ####',
    '.... .... #... ...# ... .... ... .... ..... ..... .... ###. ....']);
  sheet('0123456789$%+', [
    '.###. .#. .###. ####. ...#. ##### .###. ##### .###. .###. ..#.. ##..# .....',
    '#...# ##. #...# ....# ..##. #.... #.... ....# #...# #...# .#### ##..# ..#..',
    '#..## .#. ....# ....# .#.#. ####. #.... ...#. #...# #...# #.#.. ...#. ..#..',
    '#.#.# .#. ..##. .###. #..#. ....# ####. ..#.. .###. .#### .###. ..#.. #####',
    '##..# .#. .#... ....# ##### ....# #...# ..#.. #...# ....# ..#.# .#... ..#..',
    '#...# .#. #.... ....# ...#. #...# #...# .#... #...# ....# ####. #..## ..#..',
    '.###. ### ##### ####. ...#. .###. .###. .#... .###. .###. ..#.. #..## .....',
    '..... ... ..... ..... ..... ..... ..... ..... ..... ..... ..... ..... .....']);
  sheet('-.,:!?\'"()/&x=', [
    '.... . .. . # .###. # #.# .# #. ....# .##.. ..... ....',
    '.... . .. . # #...# # #.# #. .# ....# #..#. ..... ....',
    '.... . .. # # ....# . ... #. .# ...#. #.#.. #...# ####',
    '#### . .. . # ..##. . ... #. .# ..#.. .#... .#.#. ....',
    '.... . .. . # ..#.. . ... #. .# .#... #.#.# ..#.. ####',
    '.... . .. # . ..... . ... #. .# #.... #..#. .#.#. ....',
    '.... # .# . # ..#.. . ... .# #. #.... .##.# #...# ....',
    '.... . #. . . ..... . ... .. .. ..... ..... ..... ....'].map(r => r.replace(/ (?=\S+$)/, ' ')));
  // Arrows and small drawn signs live in the font too: up, down, dot, half
  FONT['^'] = ['.....', '..#..', '.###.', '#####', '.....', '.....', '.....', '.....'];
  FONT['_'] = ['.....', '.....', '#####', '.###.', '..#..', '.....', '.....', '.....'];
  FONT['*'] = ['...', '...', '.#.', '###', '.#.', '...', '...', '...'];
  FONT[' '] = ['...', '...', '...', '...', '...', '...', '...', '...'];
  // Three sizes from one drawing: each step doubles the glyph and rounds its corners to the same
  // fine pixels, so big text never shows doubled pixels.
  const glyphs = g => { const w = g[0].length, pts = []; g.forEach((r, y) => { for (let x = 0; x < w; x++) if (r[x] === '#') pts.push(x, y); }); return { w, pts }; };
  const twice = g => {
    const w = g[0].length, on = (x, y) => (g[y] || '')[x] === '#', out = [];
    for (let y = 0; y < g.length; y++) {
      let r0 = '', r1 = '';
      for (let x = 0; x < w; x++) {
        const a = on(x, y - 1), b = on(x + 1, y), c = on(x - 1, y), d = on(x, y + 1), p = on(x, y), q = v => v ? '#' : '.';
        r0 += q(c === a && c !== d && a !== b ? a : p) + q(a === b && a !== c && b !== d ? b : p);
        r1 += q(d === c && d !== b && c !== a ? c : p) + q(b === d && b !== a && d !== c ? d : p);
      }
      out.push(r0, r1);
    }
    return out;
  };
  const SETS = [{}, {}, {}], GAP = [1, 2, 4];
  for (const k in FONT) { let g = FONT[k]; for (let i = 0; i < 3; i++) { SETS[i][k] = glyphs(g); g = twice(g); } }
  const GLYPH = SETS[0];
  const textW = (s, big = 0) => { let w = 0; const set = SETS[+big], gap = GAP[+big]; for (const ch of String(s)) w += (set[ch] || set['?']).w + gap; return w - gap; };
  /** Draws text; align 0 left, 1 centre, 2 right; size 0, 1 or 2; an optional shadow colour. Returns its width. */
  const text = (s, x, y, c, align = 0, big = 0, shadow = -1) => {
    s = String(s); big = +big; const set = SETS[big], w = textW(s, big), drop = big === 2 ? 3 : 1;
    x = Math.round(align === 1 ? x - w / 2 : align === 2 ? x - w : x);
    if (shadow >= 0) { let q = x; for (const ch of s) { const g = set[ch] || set['?'], p = g.pts; for (let i = 0; i < p.length; i += 2) for (let k = 1; k <= drop; k++) px(q + p[i], y + p[i + 1] + k, shadow); q += g.w + GAP[big]; } }
    for (const ch of s) { const g = set[ch] || set['?'], p = g.pts; for (let i = 0; i < p.length; i += 2) px(x + p[i], y + p[i + 1], c); x += g.w + GAP[big]; }
    return w;
  };
  /** Breaks text into lines no wider than w. */
  const wrap = (s, w) => {
    const out = ['']; for (const word of String(s).split(' ')) {
      const t = out[out.length - 1] ? out[out.length - 1] + ' ' + word : word;
      if (textW(t) <= w) out[out.length - 1] = t; else out.push(word);
    }
    return out;
  };

  // ---- Sprites from drawn rows
  const sprite = (rows, key) => ({ w: rows[0].length, h: rows.length, d: Int8Array.from(rows.join('').split('').map(ch => ch === '.' ? -1 : key[ch])) });
  const blit = (s, x, y, flip, glow = 0) => {
    for (let j = 0, i = 0; j < s.h; j++) for (let k = 0; k < s.w; k++, i++) if (s.d[i] >= 0) px(x + (flip ? s.w - 1 - k : k), y + j, s.d[i] + glow);
  };
  /** A one-pixel dark edge round a sprite, on its empty side. */
  const outline = (s, c) => {
    const w = s.w + 2, h = s.h + 2, d = new Int8Array(w * h).fill(-1), at = (x, y) => x < 0 || y < 0 || x >= s.w || y >= s.h ? -1 : s.d[y * s.w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = at(x - 1, y - 1);
      d[y * w + x] = v >= 0 ? v : at(x - 2, y - 1) >= 0 || at(x, y - 1) >= 0 || at(x - 1, y - 2) >= 0 || at(x - 1, y) >= 0 ? c : -1;
    }
    return { w, h, d };
  };

  // ---- The room's space: X runs down-right, Y down-left, Z up; 16 units to a tile
  let ox = 97, oy = 180;
  const origin = (x, y) => { ox = x; oy = y; };
  const sx = (X, Y) => ox + X - Y, sy = (X, Y, Z = 0) => oy + ((X + Y) >> 1) - Z;
  /** A solid block. Faces take a colour or fn(u, v) -> colour (-1 leaves it), u along the face, v up from its foot. */
  const block = (X0, Y0, Z0, X1, Y1, Z1, top, left, right, edge = -1) => {
    for (let s = X0 - Y1; s < X1 - Y0; s++) {
      const lo = s < X1 - Y1 ? (s + 2 * Y1) >> 1 : (2 * X1 - s - 1) >> 1, hi = s < X0 - Y0 ? (2 * X0 - s) >> 1 : (s + 1 + 2 * Y0) >> 1;
      const x = ox + s;
      if (top !== -1) for (let y = hi; y <= lo; y++) px(x, oy + y - Z1, top);
      const face = s < X1 - Y1 ? left : right, u = s < X1 - Y1 ? s + Y1 - X0 : X1 - s - 1 - Y0;
      for (let v = 0; v < Z1 - Z0; v++) { const c = typeof face === 'function' ? face(u, v) : face; if (c !== -1) px(x, oy + lo - Z0 - v, c); }
      if (edge !== -1) px(x, oy + lo - Z1, edge);
    }
  };
  /** On the right wall (or any plane facing down-left at Y): u along X, v up. */
  const onX = (X, Y, Z) => (u, v, c) => px(sx(X + u, Y), sy(X + u, Y, Z + v), c);
  /** On the left wall (or any plane facing down-right at X): u along Y, v up. */
  const onY = (X, Y, Z) => (u, v, c) => px(sx(X, Y + u) - 1, sy(X, Y + u, Z + v), c);
  /** Text painted on a wall made with onX. y counts down from v. */
  const wallText = (put, s, u, v, c) => { for (const ch of s) { const g = GLYPH[ch] || GLYPH['?']; for (let i = 0; i < g.pts.length; i += 2) put(u + g.pts[i], v - g.pts[i + 1], c); u += g.w + 1; } return u; };

  // ---- People: drawn in parts, front (facing down) and back (facing up)
  const HEAD = {
    boss: {
      f: ['..hh.hh..', '.hhhhhhh.', 'hhhhhhhhh', 'hHhhssshh', 'hHsssssss', '.hsskssk.', '.Ssskssk.', '..sssssb.', '...SSss..'],
      b: ['..hh.hh..', '.hhhhhhh.', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhHh', '.hhhhhHH.', '.hhhhHHs.', '..HHHHs..', '...SSs...'],
    },
    analyst: {
      f: ['...hhhh..', '...hHHh..', '.hhhhhhh.', 'hhhhhhhhh', 'hhhssssss', 'hHsgkgkg.', 'hHssgsgs.', 'hHhssssb.', '.hhSSss..'],
      b: ['..hhhh...', '..hHHh...', '.hhhhhhh.', 'hhhhhhhhh', 'hhhhhhhhh', 'hhhhhhhHh', 'hhhhhhHHh', 'hhhhhHHh.', '.hHHHHh..'],
    },
  };
  const BODY = {
    boss: { f: ['..ttwtt..', '.ttwrwtt.', '.tttrttt.', '.Tttrttt.', '.Ttttttt.', '..TTtttt.'], b: ['..ttttt..', '.txtttxt.', '.ttxtxtt.', '.tttxttT.', '.tttxtTT.', '..ttxTT..'] },
    analyst: { f: ['..ttwtt..', '.tttwttt.', '.tttwttt.', '.Tttwttt.', '.Tttwttt.', '.TTtwttt.'], b: ['..ttttt..', '.ttttttt.', '.tttttTt.', '.tttttTt.', '.ttttTTt.', '.tttTTTt.'] },
  };
  const LEGS = {
    stand: ['..ppppp..', '..pp.pp..', '..pp.pp..', '..Pp.Pp..', '..bb.bbb.'],
    walkA: ['..ppppp..', '..pppppp.', '.pp..pp..', '.Pp..Pp..', '.bb...bb.'],
    walkB: ['..ppppp..', '..pppp...', '...ppp...', '...Ppp...', '..bbbb...'],
    sit: ['..ppppp..', '..pppppp.', '......pp.'],
  };
  const LOOK = {
    boss: { h: C.wood0, H: C.ink, s: C.skin3, S: C.skin, k: C.ink, b: C.wood0, t: C.white, T: C.grey3, w: C.white, r: C.red, x: C.red, p: C.blue, P: C.navy, g: C.ink },
    analyst: { h: C.orange, H: C.red1, s: C.skin, S: C.skin1, k: C.ink, b: C.plum1, t: C.teal, T: C.teal1, w: C.cream, r: C.cream, x: C.teal, p: C.plum, P: C.plum1, g: C.pale },
  };
  // Arms by pose: [x, y, colour letter] from the body's top-left, for front and back
  const ARMS = {
    down: [[[0, 1, 't'], [0, 2, 't'], [0, 3, 'T'], [0, 4, 's'], [8, 1, 't'], [8, 2, 't'], [8, 3, 't'], [8, 4, 's']]],
    type: [[[8, 1, 't'], [9, 2, 't'], [10, 2, 's'], [0, 1, 't'], [0, 2, 't']], [[8, 1, 't'], [9, 1, 't'], [10, 1, 's'], [0, 1, 't'], [0, 2, 't']]],
    up: [[[0, 0, 't'], [-1, -1, 't'], [-1, -2, 't'], [-2, -3, 's'], [-2, -4, 's'], [8, 0, 't'], [9, -1, 't'], [9, -2, 't'], [10, -3, 's'], [10, -4, 's']],
      [[0, 0, 't'], [-1, -1, 't'], [-2, -2, 't'], [-3, -2, 's'], [8, 0, 't'], [9, -1, 't'], [10, -2, 't'], [11, -2, 's']]],
    phone: [[[0, 1, 't'], [0, 2, 't'], [0, 3, 's'], [8, 1, 't'], [9, 0, 't'], [9, -1, 's'], [9, -2, 'k'], [9, -3, 'k'], [9, -4, 'k'], [8, -4, 'k']]],
    sad: [[[0, 1, 't'], [0, 0, 't'], [0, -1, 's'], [0, -2, 's'], [8, 1, 't'], [8, 0, 't'], [8, -1, 's'], [8, -2, 's']]],
    cup: [[[0, 1, 't'], [0, 2, 't'], [0, 3, 's'], [8, 1, 't'], [9, 2, 't'], [10, 2, 's'], [10, 0, 'w'], [11, 0, 'w'], [10, 1, 'w'], [11, 1, 'w'], [12, 0, 'w']]],
    paper: [[[0, 1, 't'], [1, 2, 't'], [2, 2, 's'], [8, 1, 't'], [8, 2, 's'], [3, 0, 'w'], [4, 0, 'w'], [5, 0, 'w'], [6, 0, 'w'], [7, 0, 'w'], [3, 1, 'k'], [4, 1, 'k'], [5, 1, 'w'], [6, 1, 'k'], [7, 1, 'k'],
      [3, 2, 'w'], [4, 2, 'w'], [5, 2, 'w'], [6, 2, 'w'], [7, 2, 'w'], [3, 3, 'w'], [4, 3, 'k'], [5, 3, 'w'], [6, 3, 'k'], [7, 3, 'w']]],
  };
  const people = {};
  /** A person's sprite; its foot is at (w/2, h). dir 'f' or 'b'; pose from ARMS; legs from LEGS. */
  function person(who, dir, pose, frame, legs) {
    const k = who + dir + pose + frame + legs;
    if (people[k]) return people[k];
    const w = 17, h = 25, d = new Int8Array(w * h).fill(-1), key = LOOK[who];
    const L = LEGS[legs], bx = 4, by = h - 1 - L.length - 6 + (legs === 'walkB' ? 1 : 0);
    const put = (x, y, ch) => { if (ch !== '.' && x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = key[ch]; };
    const rows = (r, x, y) => r.forEach((row, j) => [...row].forEach((ch, i) => put(x + i, y + j, ch)));
    rows(L, bx, h - 1 - L.length);
    const arm = ARMS[pose][frame % ARMS[pose].length], arms = () => arm.forEach(([x, y, ch]) => put(bx + x, by + y, ch));
    if (dir === 'b' && pose !== 'up') arms();
    rows(BODY[who][dir], bx, by);
    rows(HEAD[who][dir], bx, by - 9 + (pose === 'sad' ? 1 : 0));
    if (dir === 'f' || pose === 'up') arms();
    return people[k] = outline({ w, h, d }, C.ink);
  }

  // ---- Little signs for thought bubbles and buttons
  const K = { '#': C.ink, w: C.white, r: C.red, g: C.green, y: C.amber, Y: C.yellow, b: C.steel, n: C.wood1, t: C.tan, s: C.grey, o: C.orange, G: C.teal, p: C.plum };
  const ICON = {};
  const icon = (n, rows) => { ICON[n] = sprite(rows, K); };
  icon('alert', ['.rr.', '.rr.', '.rr.', '.rr.', '....', '.rr.', '.rr.']);
  icon('what', ['.bbb.', 'bb.bb', '...bb', '..bb.', '..b..', '.....', '..b..']);
  icon('coin', ['.yyyy.', 'yYYYyy', 'yYnnyy', 'yYnyyy', 'yYnnyy', 'yyyyyo', '.yooo.']);
  icon('cup', ['..s.s..', '.s.s...', '.......', 'nnnnn..', 'nwwwnn.', 'nwwwn.n', 'nwwwnn.', '.nnn...']);
  icon('phone', ['pp....', 'ppp...', 'pp....', '.pp...', '.ppp.p', '..pppp', '...pp.']);
  icon('ring', ['YY....', 'YYY...', 'YY....', '.YY...', '.YYY.Y', '..YYYY', '...YY.']);
  icon('rain', ['..sss..', '.sssss.', 'sssssss', '.......', '.b..b..', 'b..b...']);
  icon('news', ['#########', '#wwwwwww#', '#w#####w#', '#wwwwwww#', '#w##w##w#', '#w##wwww#', '#wwww##w#', '#########']);
  icon('up', ['...g...', '..ggg..', '.ggggg.', 'ggggggg', '..ggg..', '..ggg..', '..ggg..']);
  icon('down', ['..rrr..', '..rrr..', '..rrr..', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...']);
  icon('zzz', ['bbbb...', '..b....', '.b..bbb', 'bbbb.b.', '....bbb']);
  icon('pause', ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##']);
  icon('play', ['##...', '###..', '####.', '#####', '####.', '###..', '##...']);
  icon('fast', ['#...#..', '##..##.', '###.###', '#######', '###.###', '##..##.', '#...#..']);
  icon('sound', ['...#...', '..##..#', '####.#.', '####.#.', '####.#.', '..##..#', '...#...']);
  icon('mute', ['...#...', '..##...', '####r.r', '####.r.', '####r.r', '..##...', '...#...']);
  icon('desk', ['..####...', '..#gg#...', '..####...', '...##....', 'nnnnnnnnn', 'ttttttttt', 'n.......n', 'n.......n', 'n.......n']);
  icon('person', ['..ooo..', '.ooooo.', '.ottto.', '.otttt.', '..ttt..', '.GGGGG.', 'GGGGGGG', 'GGGGGGG']);
  icon('hand', ['..##.....', '.#ww#....', '.#ww#....', '.#ww###..', '.#wwwww##', '##wwwwww#', '#wwwwwww#', '.#wwwwww#', '..#wwww#.', '..#####..']);
  icon('lock', ['.###.', '#...#', '#...#', '#####', '##y##', '##y##', '#####']);

  return { C, GLOW, PACK, SHADE, BAYER, RGB, size, clip, into, px, rect, vline, line, dither, textW, text, wrap, sprite, blit, outline, origin, sx, sy,
    block, onX, onY, wallText, person, ICON, get W() { return W; }, get H() { return H; }, get buf() { return buf; } };
})();
if (typeof module !== 'undefined') module.exports = Art;
