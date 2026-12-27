// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?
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
    post: { // a peaked cap and a grey moustache
      f: ['..ttttt..', '.ttttttt.', '.tttttyt.', '.TTTTTTTT', '.hhsssss.', '.hsskssk.', '.hsskssk.', '..shhhhh.', '...SSss..'],
      b: ['..ttttt..', '.ttttttt.', '.ttttttt.', '.TTTTTTT.', '.hhhhhhh.', '.hhhhhhs.', '..hhhhhs.', '..ssssS..', '...SSs...'],
    },
    courier: { // a round scooter helmet and a full beard
      f: ['..mmmmm..', '.mmmwmmm.', 'mmmmwmmmm', 'mmmmwmmmm', 'mMMMMMMMM', 'mhsskssk.', '.hhskssk.', '.hhhhhhh.', '..hhhhh..'],
      b: ['..mmmmm..', '.mmmwmmm.', 'mmmmwmmmm', 'mmmmwmmmm', 'mmmmwmmmm', 'MMMMMMMMM', '.hhhhhhs.', '.hhhhhs..', '..hhhh...'],
    },
  };
  const BODY = {
    boss: { f: ['..ttwtt..', '.ttwrwtt.', '.tttrttt.', '.Tttrttt.', '.Ttttttt.', '..TTtttt.'], b: ['..ttttt..', '.txtttxt.', '.ttxtxtt.', '.tttxttT.', '.tttxtTT.', '..ttxTT..'] },
    analyst: { f: ['..ttwtt..', '.tttwttt.', '.tttwttt.', '.Tttwttt.', '.Tttwttt.', '.TTtwttt.'], b: ['..ttttt..', '.ttttttt.', '.tttttTt.', '.tttttTt.', '.ttttTTt.', '.tttTTTt.'] },
    post: { f: ['..twwtt..', '.xttttxt.', '.txtttyt.', 'ttxtttTt.', 'gggxtttt.', 'gGgTtttt.'], b: ['..ttttt..', '.tttttxt.', '.ttttxtt.', '.tttxtgg.', '.ttxttgGg', '.TxTTtggg'] },
    courier: { f: ['.ttttttt.', 'ttywttyt.', 'ttywttyt.', 'TtywttytT', 'TtyyyyytT', '.TTttttT.'], b: ['.ttttttt.', 'tttttttt.', 'ttyyyyytT', 'ttttttttT', 'ttyyyyytT', '.TTtttTT.'] },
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
    post: { h: C.grey3, H: C.grey, s: C.skin, S: C.skin1, k: C.ink, b: C.ink, t: C.steel, T: C.blue, w: C.cream, y: C.amber, x: C.wood1, g: C.wood, G: C.wood3, p: C.navy, P: C.ink },
    courier: { h: C.wood0, H: C.ink, s: C.skin1, S: C.wood1, k: C.ink, b: C.wood1, t: C.mauve, T: C.plum, w: C.white, y: C.amber, m: C.amber, M: C.orange, p: C.grey1, P: C.plum1 },
  };
  const slab = (x, y, rows, key) => rows.flatMap((r, j) => [...r].map((ch, i) => [x + i, y + j, key[ch]]));
  // Arms by pose: [x, y, colour letter or number] from the body's top-left, for front and back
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
    write: [[[0, 1, 't'], [0, 2, 't'], [0, 3, 's'], [8, 0, 't'], [9, -1, 't'], [10, -2, 's'], [11, -3, C.red]], [[0, 1, 't'], [0, 2, 't'], [0, 3, 's'], [8, 0, 't'], [9, 0, 't'], [10, -1, 's'], [11, -2, C.red]]],
    feed: [[[0, 1, 't'], [0, 2, 't'], [0, 3, 's'], [8, 1, 't'], [9, 2, 't'], [10, 3, 's'], [11, 3, C.lime], [12, 2, C.green], [11, 4, C.green], [12, 3, C.lime], [12, 4, C.lime]]],
    letter: [[[0, 1, 't'], [1, 2, 't'], [2, 3, 's'], [8, 1, 't'], [9, 2, 's'], ...slab(3, 0, ['wwwwww', 'wawwaw', 'wwarww', 'wwwwww'], { w: C.white, a: C.grey3, r: C.red })]],
    box: [[[0, 1, 't'], [-1, 2, 's'], [9, 1, 't'], ...slab(0, -1, ['cccctcccc', 'cccctcccc', 'WWWWtWWWW', 'WWWWtWWWW', 'WnnWWWWWW', 'WWWWWWWWW', 'wwwwwwwww'], { c: C.tan, t: C.cream, W: C.wood3, w: C.wood, n: C.wood1 })]],
  };
  const people = {};
  /** A person's sprite; its foot is at (w/2, h). dir 'f' or 'b'; pose from ARMS; legs from LEGS. */
  function person(who, dir, pose, frame, legs) {
    const k = who + dir + pose + frame + legs;
    if (people[k]) return people[k];
    const w = 17, h = 25, d = new Int8Array(w * h).fill(-1), key = LOOK[who];
    const L = LEGS[legs], bx = 4, by = h - 1 - L.length - 6 + (legs === 'walkB' ? 1 : 0);
    const put = (x, y, ch) => { if (ch !== '.' && x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = typeof ch === 'number' ? ch : key[ch]; };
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

  icon('next', ['##...##', '###..##', '####.##', '#######', '####.##', '###..##', '##...##']);
  icon('market', ['......##', '......##', '...##.##', '...##.##', '##.##.##', '##.##.##', '##.##.##', '########']);
  icon('grow', ['...gg..', '.g.ggg.', 'ggg.gg.', '.ggg...', '...g...', '.nnnnn.', '.nttno.', '..nnn..']);
  icon('basket', ['...###...', '..#...#..', '.#.....#.', '#########', '#n#n#n#n#', '##n#n#n##', '.#n#n#n#.', '.#######.']);
  icon('drop', ['...b...', '..bbb..', '.bbbbb.', '.bwbbb.', '.bwbbb.', '..bbb..']);
  icon('leaf', ['....gg', '..gggg', '.ggGg.', 'ggGgg.', 'gGgg..', 'G.....']);
  icon('pen', ['.....rr', '....rrr', '...www.', '..www..', '.www...', '#w.....', '##.....']);
  icon('letter', ['#########', '#w#www#w#', '#ww#w#ww#', '#www#www#', '#wwwwwww#', '#########']);
  icon('box', ['.nnnnnnn.', 'ntttytttn', 'nnnnynnnn', 'ntttytttn', 'ntttttttn', 'ntttttttn', 'nnnnnnnnn']);
  icon('heart', ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...']);
  // ---- Company pictures: a 16x16 logo and a 48x32 product for every key, painted once and kept
  const PK = { '#': C.ink, Q: C.plum1, P: C.plum, m: C.mauve, e: C.rose, V: C.navy, B: C.blue, b: C.steel, s: C.sky, p: C.pale, T: C.teal1, G: C.teal, g: C.green, l: C.lime,
    k: C.wood0, n: C.wood1, N: C.wood, d: C.wood3, t: C.tan, c: C.cream, w: C.white, R: C.red1, r: C.red, o: C.orange, y: C.amber, Y: C.yellow, H: C.skin1, S: C.skin, h: C.skin3, A: C.grey1, a: C.grey, q: C.grey3 };
  const ramp = s => [...s].map(ch => PK[ch]); // a run of colours from dark to light
  /** Paints a small picture: fn gets a pen with a pixel, box, line, shaded ellipse, polygon and rows. */
  const pic = (w, h, fn) => {
    const d = new Int8Array(w * h).fill(-1), col = c => typeof c === 'string' ? PK[c] : c;
    const p = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = col(c); };
    p.r = (x, y, ww, hh, c) => { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) p(x + i, y + j, c); };
    p.l = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) p(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); };
    p.e = (cx, cy, rx, ry, c, cut = 99) => { // c: one letter is flat, more are a ramp lit from the top left; cut: nothing drawn below this row
      const k = ramp(c); for (let y = Math.ceil(cy - ry); y <= Math.min(cut, cy + ry); y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v > 1.02) continue;
        p(x, y, k[Math.max(0, Math.min(k.length - 1, Math.floor((0.5 - u * 0.32 - v * 0.42) * k.length)))]);
      }
    };
    p.poly = (pts, c) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let q = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [e, f] = pts[j]; if (b > y + 0.01 !== f > y + 0.01 && x < (e - a) * (y + 0.01 - b) / (f - b) + a) q = !q; } if (q) p(x, y, c); } };
    p.s = (x, y, rows) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') p(x + i, y + j, ch); }));
    p.ring = (cx, cy, r, c, thick = 1) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = Math.hypot(x - cx, y - cy); if (q <= r && q > r - thick) p(x, y, c); } };
    p.at = (x, y) => d[y * w + x];
    /** Paint only where a colour already is. */
    p.over = (from, x, y, c) => { if (from.split('').some(ch => PK[ch] === p.at(x, y))) p(x, y, c); };
    fn(p); return { w, h, d };
  };
  const tile = (p, mid, light, dark) => { p.r(1, 0, 14, 16, mid); p.r(0, 1, 16, 14, mid); p.r(1, 0, 14, 1, light); p.r(1, 15, 14, 1, dark); p.r(0, 14, 1, 1, dark); p.r(15, 14, 1, 1, dark); };
  const scene = (p, wall, floor, edge, y) => { p.r(0, 0, 48, y, wall); p.r(0, y, 48, 32 - y, floor); p.r(0, y, 48, 1, edge); };
  const sky = (p, bands, y) => bands.split('').forEach((c, i, a) => p.r(0, Math.round(y * i / a.length), 48, Math.ceil(y / a.length) + 1, c));
  const cloud = (p, x, y, w, c = 'w') => { p.r(x + 2, y, w - 5, 1, c); p.r(x + 1, y + 1, w - 2, 1, c); p.r(x, y + 2, w, 1, c); };

  const LOGOS = {
    BTBY(p) { tile(p, 'R', 'r', 'k'); p.s(1, 4, ['....dttttd....', '..dttcttttttd.', '.dtttctttcttt.', 'dttttttttcttcd', 'dtctttcttttttd', 'dttcttctttcttd', 'NdttttttttcttN', '.NddddddddddN.', '..nnnnnnnnnn..']); p.s(4, 2, ['.YYYYY.', 'YwYYYYY', 'yYYYYYy', '.yyYYy.', '...Yy..', '...y...']); },
    GLUG(p) { tile(p, 'V', 'B', '#'); p.s(3, 2, ['..dd..', '..dd..', '..rr..', '..or..', '.orrr.', 'oorrrR', 'orrrrR', 'cccccc', 'crrrrc', 'cccccc', 'orrrrR', '.rrrR.']); p.ring(11.5, 5.5, 2.6, 's'); p(11, 4, 'w'); p(10, 10, 's'); p(12, 11, 's'); p(11, 12, 'b'); },
    PLMP(p) { tile(p, 'y', 'Y', 'o'); p.r(3, 1, 10, 3, 'r'); p.r(3, 1, 10, 1, 'o'); p.r(2, 4, 12, 11, 's'); p.r(2, 14, 12, 1, 'b'); p.s(4, 5, ['....GG..', '..GgggG.', '.GglggG.', '.GggggG.', 'GggglgG.', 'GlggggG.', 'GggglG..', '.GggG...', '..GG....']); p.r(2, 5, 1, 8, 'w'); p.s(10, 9, ['..G', '.Gg', 'Ggl', 'Ggg', '.G.']); },
    VOLQ(p) { tile(p, 'V', 'B', '#'); p.s(3, 1, ['.......YY', '.....YYYw', '....YYYwY', '...YYYwYY', '...YYwYYy', '..YYwYYy.', '..YwYYyy.', '..wYyyy..', '.cy......', '.ccc.....', '...c.....', '..c......', '.c.......', 'c........']); },
    TNKR(p) { tile(p, 'P', 'm', 'Q'); p.r(7, 1, 2, 1, 'Y'); p.r(7, 2, 2, 2, 'a'); p.r(3, 4, 10, 8, 'q'); p.r(3, 11, 10, 1, 'a'); p.r(12, 4, 1, 8, 'a'); p.r(2, 6, 1, 3, 'o'); p.r(13, 6, 1, 3, 'o'); p.r(4, 5, 3, 3, 'Y'); p.r(9, 5, 3, 3, 'Y'); p(5, 6, '#'); p(10, 6, '#'); p.r(5, 9, 6, 1, '#'); p(6, 9, 'w'); p(9, 9, 'w'); p.r(5, 12, 6, 2, 'o'); p.r(5, 13, 6, 1, 'R'); },
    NIBB(p) { tile(p, 'G', 'g', 'T'); p.r(3, 2, 10, 12, 'c'); p.r(3, 13, 10, 1, 't'); p.r(12, 3, 1, 11, 't'); p.r(4, 3, 7, 5, '#'); p.r(5, 4, 5, 3, 'l'); p(6, 5, 'T'); p(8, 4, 'T'); p(8, 6, 'T'); p.r(5, 10, 3, 1, '#'); p.r(6, 9, 1, 3, '#'); p(10, 10, 'r'); p(11, 11, 'r'); p.s(9, 1, ['GGGGG', '.GGGG', '..GGG', 'tGGGG', '.tGt.'].map(r => r)); },
    MPUP(p) { tile(p, 'V', 'B', '#'); p.e(7, 8.5, 5.6, 5.6, 'tccc'); p.e(9.6, 6, 4, 4, 'V'); p.s(5, 1, ['..cccc..', '.cccccc.', 'Scccccc.', 'Sc#cc#cc', 'Scccccc#', 'HSccccc.', '.H.tt...']); p.s(11, 10, ['.cc', '.cc', 'cc.']); p(2, 3, 'Y'); p(13, 14, 'b'); p(12, 8, 's'); p(9, 9, 'b'); },
    LOOP(p) { tile(p, 's', 'p', 'b'); p.r(0, 12, 16, 3, 'g'); p.r(1, 15, 14, 1, 'G'); p.ring(7.5, 6.5, 5.8, 'R', 2.3); p.ring(7.5, 6.5, 5.8, 'r', 1.4); p.r(0, 11, 16, 1, 'r'); p.r(0, 12, 16, 1, 'R'); p.r(2, 13, 1, 2, 'c'); p.r(7, 13, 1, 2, 'c'); p.r(12, 13, 1, 2, 'c'); p.s(5, 6, ['.h.h..', '.G.b..', 'YYYYYY', 'yyyyyy', '.#..#.']); },
    KITE(p) { tile(p, 'b', 's', 'B'); p.poly([[8, 1], [13, 6], [8, 12], [3, 6]], 'r'); p.poly([[8, 1], [8, 6], [3, 6]], 'y'); p.poly([[8, 6], [13, 6], [8, 12]], 'R'); p.l(8, 1, 8, 11, 'c'); p.l(3, 6, 13, 6, 'c'); p.s(3, 10, ['....c', '...c.', '..c..', 'YY...', 'Yyy..'].slice(0, 5)); },
    SALT(p) { tile(p, 'B', 'b', 'V'); p.r(8, 1, 1, 10, 'n'); p.poly([[9, 1], [14, 9.5], [9, 9.5]], 'w'); p.poly([[7.9, 3], [7.9, 9.5], [3, 9.5]], 'q'); p.s(2, 10, ['dddddddddddd', '.NNNNNNNNNN.', '..nnnnnnnn..']); p.r(0, 13, 16, 1, 's'); p.r(1, 14, 14, 1, 'b'); p(3, 13, 'w'); p(10, 13, 'w'); },
    LARK(p) { tile(p, 'p', 'w', 's'); p.e(7.5, 5.5, 4.4, 4.6, 'r'); p.r(5, 1, 1, 9, 'c'); p.r(7, 1, 2, 10, 'c'); p.r(10, 1, 1, 9, 'c'); p.s(0, 4, ['bb.', 'bbb', '.bb', '..b']); p.s(13, 4, ['.bb', 'bbb', 'bb.', 'b..']); p(5, 10, 'R'); p(10, 10, 'R'); p.l(6, 11, 6, 12, 'n'); p.l(9, 11, 9, 12, 'n'); p.r(6, 12, 4, 3, 'N'); p.r(6, 12, 4, 1, 'd'); },
    TRAM(p) { tile(p, 'T', 'G', '#'); p.r(3, 2, 10, 11, 'r'); p.r(4, 1, 8, 1, 'o'); p.r(12, 3, 1, 10, 'R'); p.r(4, 4, 8, 4, 'p'); p.r(8, 4, 1, 4, 'r'); p.r(3, 9, 10, 1, 'c'); p.r(4, 11, 2, 1, 'Y'); p.r(10, 11, 2, 1, 'Y'); p.r(6, 11, 4, 1, 'R'); p.r(3, 13, 10, 1, '#'); p.r(6, 2, 4, 1, 'Y'); p(4, 4, 'w'); p(9, 4, 'w'); p.l(2, 14, 13, 14, 'q'); },
    FERN(p) { tile(p, 'c', 'w', 't'); p.s(3, 1, ['....g.....', '.g..g..g..', '.gg.g.gg..', '..ggggg...', 'g...G...g.', 'gg.gGg.gg.', '.gggGggg..', '....G.....', '.qqqqqqqq.', '.sspGpsss.', '.spsGssss.', '.sNNNNNNs.', '.bnnnnnnb.']); },
    MEND(p) { tile(p, 'm', 'e', 'P'); p.r(6, 1, 4, 1, 'w'); p.r(7, 2, 2, 4, 'p'); p.poly([[7, 5], [9, 5], [13.6, 13.5], [2.4, 13.5]], 'p'); p.poly([[5.4, 8.6], [10.6, 8.6], [13.4, 13.5], [2.6, 13.5]], 'g'); p.r(3, 13, 10, 1, 'G'); p.r(6, 9, 5, 4, 'h'); for (const [x, y] of [[5, 9], [5, 12], [11, 10], [11, 12], [7, 8], [9, 8], [7, 13], [9, 13]]) p(x, y, 'R'); p(7, 3, 'w'); p(4, 11, 'l'); },
    BRIS(p) { tile(p, 'p', 'w', 's'); p.l(2, 13, 9, 6, 'r'); p.l(3, 13, 10, 6, 'r'); p.l(3, 14, 11, 6, 'R'); p.s(1, 2, ['..ee....', '.ehhe...', 'ehYYhe..', 'ehYYhe..', '.ehhe...', '..ee....']); p.s(9, 3, ['..s..', '.wbs.', 'wwwbs', '.www.', '..w..']); p.l(6, 6, 7, 8, 'g'); },
    KETL(p) { tile(p, 'k', 'n', '#'); p.ring(7.5, 5.5, 4, 'a'); p.e(7.5, 8, 4.8, 3.6, 'BbbsW'.replace('W', 'w'), 11); p.r(3, 10, 10, 1, 'B'); p.r(7, 4, 2, 1, 'y'); p.s(12, 5, ['.b', 'bb', 'b.']); p(14, 3, 'w'); p(13, 2, 'q'); p.s(2, 12, ['.roAor.oA..', 'oYoAoYoroAo', 'AoAAAoAAoAA'].map(r => r)); },
    GUST(p) { tile(p, 's', 'p', 'b'); p.poly([[6, 8], [9.6, 8], [10.6, 14.6], [5, 14.6]], 'w'); p.r(9, 8, 1, 7, 'q'); p.e(7.5, 7.5, 2.2, 1.6, 'r'); p.l(8, 7, 3, 2, 'n'); p.l(8, 7, 13, 2, 'n'); p.l(8, 7, 3, 12, 'n'); p.l(8, 7, 13, 12, 'n'); p.s(2, 1, ['.cc', 'cc.', 'c..'].reverse()); for (const [a, b, u, v] of [[-1, -1, 1, 0], [1, -1, 0, 1], [1, 1, -1, 0], [-1, 1, 0, -1]]) for (let k = 2; k < 6; k++) { p(8 + a * k + u, 7 + b * k + v, 'w'); p(8 + a * k + 2 * u, 7 + b * k + 2 * v, 'w'); } p.r(7, 7, 2, 1, 'y'); p.r(0, 14, 16, 1, 'g'); p.r(1, 15, 14, 1, 'G'); p.r(7, 12, 1, 3, 'n'); },
    SUNP(p) { tile(p, 'V', 'B', '#'); p.e(7.5, 7, 4.2, 4.2, 'oyYYw'); p(6, 6, 'n'); p(9, 6, 'n'); for (const [x, y] of [[7, 1], [8, 1], [3, 2], [12, 2], [1, 6], [2, 6], [13, 6], [14, 6]]) p(x, y, 'y'); p.poly([[2, 8], [14, 8], [14, 13], [8.4, 15.4], [7.6, 15.4], [2, 13]], 'b'); p.r(2, 8, 12, 2, 's'); p.r(2, 10, 12, 1, 'B'); for (let x = 4; x < 13; x += 2) p(x, 12, 'Y'); p(6, 14, 'Y'); p(9, 14, 'Y'); },
    FUND(p) { tile(p, 'n', 'N', 'k'); p.r(1, 1, 7, 7, 'r'); p.r(8, 1, 7, 7, 'G'); p.r(1, 8, 7, 7, 'b'); p.r(8, 8, 7, 7, 'y'); for (const [x, y] of [[3, 3], [5, 5], [3, 5], [5, 3], [4, 4]]) p(x, y, 'c'); for (let x = 8; x < 15; x += 2) p.r(x, 1, 1, 7, 'g'); p.e(4, 11, 2, 2, 'p'); p(4, 11, 'B'); for (let y = 9; y < 15; y += 2) p.r(8, y, 7, 1, 'Y'); for (let i = 1; i < 15; i += 2) { p(i, 7, 'c'); p(8, i, 'c'); } },
    GOLD(p) { tile(p, 'P', 'm', 'Q'); p.poly([[4, 5], [12, 5], [15, 11.9], [1, 11.9]], 'y'); p.poly([[4, 5], [12, 5], [11, 7.6], [5, 7.6]], 'Y'); p.r(1, 11, 14, 1, 'o'); p.r(1, 12, 14, 1, 'N'); p.r(6, 9, 4, 1, 'o'); p.r(5, 5, 4, 1, 'w'); p(12, 2, 'Y'); p(11, 3, 'Y'); p(13, 3, 'Y'); p(12, 3, 'w'); p(12, 4, 'Y'); },
    BOND(p) { tile(p, 'G', 'g', 'T'); p.r(2, 2, 12, 10, 'c'); p.r(2, 11, 12, 1, 't'); p.r(4, 4, 8, 1, 'n'); p.r(4, 6, 6, 1, 't'); p.r(4, 8, 4, 1, 't'); p.s(9, 7, ['.rrr.', 'rryrr', 'ryYyr', 'rryrr', '.rrr.', '.R.R.', '.R.R.']); },
    SHOT(p) { tile(p, 'V', 'B', '#'); p.poly([[8, 2], [12, 8], [4, 8]], 'w'); p.poly([[8, 2], [12, 8], [8, 8]], 'q'); p.s(2, 8, ['wwwwwwqqqqqq', '.wwwwwqqqqq.', '..wwwwqqqq..']); p.s(0, 10, ['....s.....ss....', 'sss.bs...sbbs..s', 'bbbsbbsssbbbbssb', 'BbbbbbbbbbbBbbbb', 'BBBBbBBBBBbBBBBB']); p.r(1, 15, 14, 1, '#'); p(3, 3, 'Y'); p(13, 5, 'b'); },
  };
    const pine = (p, x, y) => p.s(x, y, ['..g..', '..g..', '.ggG.', '.gGG.', 'ggGGG', '..n..']);
  const PRODUCTS = {
    BTBY(p) { scene(p, 'G', 'c', 'w', 17); for (let x = 0; x < 48; x += 8) p.r(x, 0, 1, 17, 'T'); for (let y = 18; y < 32; y++) for (let x = 0; x < 48; x++) if (((x + 32 - y) >> 2) % 2 !== (y - 18 >> 2) % 2) p(x, y, 'r'); else if (((y - 18) >> 2) % 2) p(x, y, 'h');
      p.r(3, 21, 27, 5, 'N'); p.r(3, 21, 27, 2, 'd'); p.r(4, 26, 26, 1, 'n'); p.e(16, 15, 12, 6.6, 'nNNddtt', 20); for (let i = -2; i <= 2; i++) { const y = 10 + Math.abs(i); p.l(15 + i * 4, y, 17 + i * 4, y + 4, 'c'); p.l(14 + i * 4, y + 1, 16 + i * 4, y + 5, 'N'); } p.r(33, 24, 14, 2, 'q'); p.r(34, 26, 12, 1, 'a'); p.r(33, 24, 14, 1, 'w'); p.r(36, 18, 10, 6, 'y'); p.r(36, 18, 10, 2, 'Y'); p.r(37, 18, 6, 1, 'w'); p.r(35, 19, 2, 5, 'Y'); p.r(39, 20, 1, 4, 'o'); p.r(42, 20, 1, 4, 'o'); },
    GLUG(p) { scene(p, 'B', 'N', 'd', 24); p.r(0, 0, 48, 5, 'V'); for (const [x, c, d, l] of [[7, 'g', 'G', 'l'], [18, 'r', 'R', 'o'], [29, 'y', 'o', 'Y']]) { p.r(x + 2, 3, 4, 2, 'q'); p.r(x + 2, 3, 4, 1, 'w'); p.r(x + 2, 5, 4, 6, c); p.r(x + 1, 11, 6, 1, c); p.r(x, 12, 8, 16, c); p.r(x + 7, 12, 1, 16, d); p.r(x + 5, 5, 1, 6, d); p.r(x + 1, 12, 1, 15, l); p.r(x + 2, 6, 1, 5, l); p.r(x, 16, 8, 7, 'c'); p.e(x + 3.5, 19, 2, 2, c); p(x + 3, 18, 'w'); p.r(x, 28, 8, 1, d); }
      p.r(39, 17, 7, 11, 'p'); p.r(40, 20, 5, 7, 'o'); p.r(40, 20, 5, 1, 'Y'); p.r(39, 17, 1, 10, 'w'); p(41, 23, 'Y'); p(43, 22, 'Y'); p(42, 25, 'Y'); p.l(43, 11, 42, 20, 'r'); for (const [x, y, r] of [[43, 6, 2.4], [38, 10, 1.5]]) p.ring(x, y, r, 's'); p(42, 5, 'w'); },
    PLMP(p) { scene(p, 'Y', 'N', 'd', 22); for (let x = 2; x < 48; x += 6) p.r(x, 0, 2, 22, 'y'); p.r(7, 3, 20, 4, 'r'); p.r(7, 3, 20, 1, 'o'); p.r(7, 6, 20, 1, 'R'); p.r(6, 7, 22, 21, 's'); p.r(5, 9, 24, 17, 's'); p.e(12, 17, 3.2, 8, 'TGGgg'); p.e(19, 18, 3.4, 8, 'TGGggl'); p.e(25, 16, 2.6, 7.4, 'TTGgg'); for (const [x, y] of [[11, 13], [12, 18], [19, 14], [18, 19], [20, 22], [25, 14], [24, 19]]) p(x, y, 'l'); p.r(9, 23, 16, 4, 'c'); p.r(11, 25, 12, 1, 'R'); p.r(6, 9, 1, 16, 'w'); p.r(8, 9, 1, 4, 'w'); p.r(6, 28, 22, 1, 'b');
      p.e(39, 27, 7.6, 2.4, 'qww'); p.e(39, 24, 6.5, 2.7, 'TGgl'); p(36, 23, 'l'); p(39, 24, 'l'); p(42, 23, 'l'); p.l(34, 12, 37, 23, 'a'); p.s(32, 8, ['a.a.a', 'a.a.a', 'aaaaa', '.aaa.']); },
    VOLQ(p) { p.r(0, 0, 48, 32, 'G'); p.r(0, 0, 48, 1, 'g'); for (const [a, b, c, d, e] of [[0, 5, 10, 5, 10], [0, 26, 9, 26, 22], [47, 6, 38, 6, 11], [47, 25, 39, 25, 20], [0, 15, 13, 15, 15], [47, 15, 35, 15, 15]]) { p.l(a, b, c, d, 'l'); p.l(c, d, c, e, 'l'); p.l(c, e, 24, e, 'l'); p.e(a ? 44 : 3, b, 1.6, 1.6, 'y'); } p.l(19, 0, 19, 8, 'l'); p.l(28, 0, 28, 8, 'l'); p.l(19, 31, 19, 24, 'l'); p.l(28, 31, 28, 24, 'l');
      p.r(12, 5, 24, 22, 'T'); for (let k = 0; k < 6; k++) { p.r(11, 7 + k * 3, 26, 1, 'q'); p.r(14 + k * 4, 3, 1, 26, 'q'); } p.r(13, 5, 22, 22, 'V'); p.r(13, 5, 22, 1, 'B'); p.r(13, 26, 22, 1, '#'); p.r(34, 5, 1, 22, '#'); p(15, 7, 'q'); p.s(18, 7, ['..........YY', '.......YYYYw', '......YYYYwY', '.....YYYYwYY', '....YYYYwYYy', '....YYYwYYYy', '...YYYwYYYy.', '...YYwYYyyy.', '...YwYyyyy..', '...wyyyy....', '..cy........', '..ccc.......', '....c.......', '...c........', '..c.........', '.c..........']); p.r(2, 18, 5, 4, 'n'); p.r(2, 18, 5, 1, 'd'); p.r(41, 10, 4, 3, 'k'); p.r(41, 10, 4, 1, 'a'); },
    TNKR(p) { scene(p, 'P', 'n', 'N', 25); p.ring(7, 9, 5.5, 'm', 2); for (let i = 0; i < 8; i++) p(7 + Math.round(6.2 * Math.cos(i * 0.785)), 9 + Math.round(6.2 * Math.sin(i * 0.785)), 'm'); p.ring(41, 6, 4, 'm', 1.8); for (let i = 0; i < 8; i++) p(41 + Math.round(4.7 * Math.cos(i * 0.785)), 6 + Math.round(4.7 * Math.sin(i * 0.785)), 'm');
      p.r(23, 1, 2, 2, 'Y'); p.r(23, 3, 2, 2, 'a'); p.r(16, 5, 16, 10, 'q'); p.r(16, 5, 16, 1, 'w'); p.r(31, 5, 1, 10, 'a'); p.r(16, 14, 16, 1, 'a'); p.e(20.5, 9.5, 2.6, 2.6, 'yYYw'); p.e(27.5, 9.5, 2.6, 2.6, 'yYYw'); p(20, 9, '#'); p(27, 9, '#'); p.r(21, 13, 6, 1, '#'); p.r(17, 16, 14, 10, 'o'); p.r(17, 16, 14, 1, 'y'); p.r(30, 16, 1, 10, 'R'); p.r(20, 18, 8, 5, 'c'); p.r(21, 19, 2, 2, 'r'); p.r(24, 19, 3, 1, 'G'); p.r(24, 21, 3, 1, 'b'); p.r(19, 26, 3, 3, 'a'); p.r(26, 26, 3, 3, 'a'); p.r(17, 28, 6, 2, 'A'); p.r(25, 28, 6, 2, 'A');
      p.r(13, 17, 4, 2, 'q'); p.r(12, 18, 2, 5, 'q'); p.r(11, 22, 4, 2, 'a'); p.r(31, 17, 4, 2, 'a'); p.r(34, 12, 2, 6, 'q'); p.s(33, 8, ['a..a', 'a..a', 'aaaa', '.aa.']); p.r(32, 20, 4, 1, 'd'); p.ring(38, 20, 2.4, 'd'); p.r(4, 26, 5, 3, 'r'); p.r(4, 26, 5, 1, 'o'); p.r(40, 25, 5, 4, 'b'); p.r(40, 25, 5, 1, 's'); },
    NIBB(p) { scene(p, 'o', 'R', 'r', 24); for (let i = 0; i < 7; i++) p.e(4 + i * 8, i % 2 ? 6 : 15, 1.5, 1.5, 'y'); p.r(5, 6, 34, 20, 't'); p.r(6, 5, 32, 20, 'c'); p.r(7, 5, 30, 1, 'w'); p.r(6, 25, 32, 1, 'd'); p.r(14, 7, 17, 15, '#'); p.r(15, 8, 15, 13, 'l'); p.r(15, 18, 15, 3, 'G'); p.r(23, 15, 4, 3, 'g'); p.s(17, 13, ['.TT..', '.TTT.', 'TTTTT', '.T.T.', '.T.T.']); p.r(25, 10, 3, 1, 'T'); p.r(26, 9, 1, 3, 'T'); p.r(8, 13, 5, 2, '#'); p.r(9, 11, 2, 6, '#'); p.r(33, 11, 2, 2, 'r'); p.r(35, 15, 2, 2, 'r'); p.r(33, 19, 3, 1, 'a'); p.r(9, 19, 3, 1, 'a');
      for (const [x, y, r] of [[37, 5, 3.2], [40, 9, 3.2], [33, 3, 2.6]]) p.e(x, y, r, r, 'o'); p.e(44, 15, 1.5, 1.5, 'y'); p.s(40, 20, ['ttttt', 'tbbbt', 'tbbbt', 'ttttt', 'daaad', '.aaa.']); p.s(41, 3, ['.c', 'cc']); p(39, 1, 't'); },
    MPUP(p) { scene(p, 'V', 'n', 'N', 26); for (const [x, y] of [[4, 5], [10, 12], [6, 19], [33, 3], [30, 10], [44, 17], [15, 3]]) p(x, y, 'c'); p(10, 4, 'Y'); p.e(40, 7, 4.6, 4.6, 'c'); p.e(42, 5.5, 4, 4, 'V'); p.r(3, 21, 8, 6, 'r'); p.r(3, 21, 8, 1, 'o'); p.r(5, 23, 4, 3, 'Y'); p.r(38, 20, 7, 7, 'G'); p.r(38, 20, 7, 1, 'g'); p.e(41, 23.5, 1.7, 1.7, 'c');
      p.e(23.5, 22, 8, 7.4, 'HSttc'); p.e(23.5, 23, 4.4, 5, 'cw'); p.e(16.5, 27, 3.6, 2.5, 'Stc'); p.e(30.5, 27, 3.6, 2.5, 'HSt'); p.r(15, 28, 1, 1, 'H'); p.r(17, 28, 1, 1, 'H'); p.r(30, 28, 1, 1, 'H'); p.r(32, 28, 1, 1, 'H'); p.e(23.5, 10, 9, 7.4, 'Httcc'); p.e(13.5, 11, 3, 6, 'HHSS'); p.e(33.5, 11, 3, 6, 'kHHS'); p.e(23.5, 13.4, 3.8, 2.8, 'cw'); p.r(22, 11, 4, 2, '#'); p(23, 14, '#'); p(24, 14, '#'); p.l(21, 15, 26, 15, 'H'); p.r(18, 8, 3, 3, '#'); p(18, 8, 'w'); p.e(28, 9, 1.9, 1.9, 'r'); p(27, 9, 'k'); p(29, 9, 'k'); p.r(18, 17, 12, 2, 'r'); p.r(23, 18, 2, 3, 'Y'); p.l(22, 4, 25, 4, 'S'); },
    LOOP(p) { sky(p, 'bssp', 24); cloud(p, 3, 3, 11); cloud(p, 35, 7, 10); p.r(0, 24, 48, 8, 'g'); p.r(0, 24, 48, 1, 'l'); p.ring(40, 15, 6.4, 'm', 1.3); for (let i = 0; i < 6; i++) { const a = i * 1.047, x = 40 + 6 * Math.cos(a), y = 15 + 6 * Math.sin(a); p.l(40, 15, x, y, 'e'); p.r(Math.round(x) - 1, Math.round(y), 2, 2, 'ryG'[i % 3]); } p.l(40, 15, 36, 25, 'P'); p.l(40, 15, 44, 25, 'P');
      for (let x = 2; x < 35; x += 4) p.r(x, 20, 1, 7, 'c'); p.ring(19, 12, 10.4, 'R', 3); p.ring(19, 12, 10.4, 'r', 1.6); p.l(0, 19, 8, 21, 'r'); p.l(0, 20, 8, 22, 'R'); p.l(8, 21, 35, 21, 'r'); p.l(8, 22, 35, 22, 'R'); p.s(9, 17, ['.h.h.h.', '.b.y.G.', 'YYYYYYY', 'yyyyyyy', '.#...#.']); p.s(11, 26, ['.r.', 'rrr', 'w#w', 'w#w']); p.s(1, 25, ['.y.', 'yyy', 'w#w', 'w#w']); p.s(29, 26, ['.G.', 'GGG', 'w#w', 'w#w']); },
    KITE(p) { sky(p, 'Bbss', 25); cloud(p, 2, 14, 12); cloud(p, 33, 5, 13); p.e(10, 34, 20, 10, 'Gg'); p.e(40, 36, 20, 11, 'TG'); p.poly([[23, 1], [36, 9], [26, 22], [13, 11]], 'r'); p.poly([[23, 1], [24.5, 10], [13, 11]], 'y'); p.poly([[24.5, 10], [36, 9], [26, 22]], 'R'); p.poly([[23, 1], [36, 9], [24.5, 10]], 'o'); p.l(23, 1, 26, 21, 'c'); p.l(13, 11, 36, 9, 'c'); let x = 26; for (let y = 22; y < 31; y++) { x += y < 25 ? 1 : y < 28 ? -1 : 1; p(x, y, 'c'); if (y % 3 === 0) { p(x - 1, y, 'Y'); p(x + 1, y, 'Y'); p(x - 1, y - 1, 'Y'); p(x + 1, y + 1, 'Y'); } }
      p.s(29, 24, ['yYYYYYyy', 'y##yyyyy', '.yyyoooy', '...yo#oy', '....yyy.']); p(43, 20, 'w'); p(44, 18, 'w'); p(45, 22, 'w'); p.s(3, 24, ['.S.', '.r.', 'rrr', '.B.']); p.l(6, 25, 14, 11, 's'); },
    SALT(p) { sky(p, 'bsspc', 21); cloud(p, 32, 3, 12); p.e(6, 21, 9, 4, 'm', 20); p.r(0, 21, 48, 11, 'B'); p.r(0, 21, 48, 1, 's'); p.r(24, 1, 1, 20, 'n'); p.r(13, 4, 1, 17, 'n'); p.poly([[25, 1.5], [36, 17], [25, 17]], 'w'); p.poly([[25, 1.5], [28.5, 6.4], [28, 17], [25, 17]], 'c'); p.poly([[23, 3], [23, 17], [15, 17]], 'q'); p.poly([[12, 6], [12, 17], [5, 17]], 'w'); p.poly([[3, 19], [43, 19], [38, 27], [9, 27]], 'N'); p.r(3, 18, 41, 2, 'd'); p.poly([[6, 23], [41, 23], [38, 27], [9, 27]], 'R'); for (let i = 0; i < 4; i++) p.r(12 + i * 6, 21, 2, 1, 'Y'); p.r(29, 15, 5, 4, 'r'); p.r(34, 15, 5, 4, 'G'); p.r(29, 15, 10, 1, 'c'); p.r(24, 0, 5, 1, 'r');
      for (let q = 0; q < 48; q++) { const y = 26 + Math.round(Math.sin(q * 0.6)); p.r(q, y, 1, 32 - y, 'b'); p(q, y, q % 5 ? 's' : 'w'); } p.r(4, 30, 6, 1, 's'); p.r(22, 29, 7, 1, 's'); p.r(37, 31, 6, 1, 's'); },
    LARK(p) { sky(p, 'bsspch', 26); cloud(p, 1, 6, 11); cloud(p, 37, 12, 11); p.e(8, 32, 16, 7, 'G'); p.e(38, 33, 18, 8, 'g'); pine(p, 40, 21); pine(p, 35, 22); p.e(24, 10, 10, 9.6, 'r'); for (const [x, w] of [[16, 2], [20, 3], [26, 3], [31, 2]]) for (let y = 1; y < 19; y++) for (let k = 0; k < w; k++) p.over('r', x + k, y, 'c'); for (let y = 0; y < 20; y++) for (let x = 28; x < 35; x++) if (((x - 21) / 10) ** 2 + ((y - 8) / 10) ** 2 > 0.95) { p.over('r', x, y, 'R'); p.over('c', x, y, 't'); }
      p.s(3, 6, ['..www......', '.wwwwww....', 'wwwqwwwww..', '.qwwqwwwwww', '..qqwwqwwww', '....qqqwww.', '......qq...']); p.s(34, 6, ['......www..', '....wwwwww.', '..wwwwwqwww', 'wwwwwwqwwq.', 'wwwwqwwqq..', '.wwwqqq....', '...qq......']); p.r(20, 19, 8, 1, 'R'); p.l(20, 20, 21, 23, 'n'); p.l(27, 20, 26, 23, 'n'); p.r(23, 21, 2, 2, 'Y'); p(23, 20, 'o'); p.r(20, 24, 8, 5, 'N'); p.r(20, 24, 8, 1, 't'); p.r(27, 25, 1, 4, 'n'); for (let x = 21; x < 27; x += 2) { p(x, 26, 'd'); p(x + 1, 27, 'n'); } p.r(19, 25, 1, 3, 'y'); },
    TRAM(p) { sky(p, 'sspc', 24); p.r(0, 6, 9, 18, 'e'); p.r(9, 10, 7, 14, 'm'); p.r(36, 8, 12, 16, 'e'); for (let y = 9; y < 20; y += 4) for (const x of [2, 5, 39, 43]) p.r(x, y, 2, 2, 'c'); p.r(0, 24, 48, 8, 'A'); p.r(0, 24, 48, 1, 'q'); p.r(0, 29, 48, 1, 'q'); p.r(0, 1, 48, 1, 'P'); p.l(23, 5, 27, 2, 'P'); p.l(21, 5, 27, 2, 'P'); p.r(6, 5, 36, 2, 'c'); p.r(7, 5, 34, 1, 'w'); p.r(5, 7, 38, 18, 'r'); p.r(5, 9, 38, 1, 'o'); for (let i = 0; i < 6; i++) { const door = i === 1 || i === 4; p.r(7 + i * 6, 10, 5, door ? 13 : 7, door ? 'n' : 'p'); if (door) { p.r(8 + i * 6, 11, 3, 6, 'p'); p(8 + i * 6, 11, 'w'); } else { p(7 + i * 6, 10, 'w'); p(8 + i * 6, 10, 'w'); p(7 + i * 6, 11, 'w'); } }
      p.s(20, 13, ['.kk.', '.hh.', 'GGGG', 'GGGG']); p.s(26, 14, ['.o.', '.h.', 'BBB']); p.r(5, 19, 8, 1, 'c'); p.r(18, 19, 12, 1, 'c'); p.r(36, 19, 7, 1, 'c'); p.r(5, 24, 38, 2, 'R'); for (const x of [10, 15, 32, 37]) { p.e(x, 27, 2, 2, '#'); p(x, 27, 'a'); } p.r(42, 21, 1, 2, 'Y'); p.r(5, 21, 1, 2, 'Y'); },
    FERN(p) { scene(p, 'c', 'N', 'd', 23); p.r(0, 3, 48, 1, 't'); for (let y = 5; y < 23; y += 6) p.r(0, y, 48, 1, 'h'); const f = 24; for (const [dx, h] of [[-9, 6], [-5, 2], [0, 0], [5, 2], [9, 6]]) { for (let t = 0; t <= 14; t++) { const x = f + dx * Math.sin(t / 14 * 1.57), y = 19 - (19 - h) * (t / 14), w = Math.max(0, Math.round(3.4 * Math.sin((1 - t / 14) * 2.6))); p(x, y, 'G'); if (t % 2) { p.l(x - w, y - 1, x, y, dx < 0 ? 'g' : 'G'); p.l(x + w, y - 1, x, y, dx > 0 ? 'l' : 'g'); } } }
      p.r(17, 17, 15, 2, 'q'); p.r(17, 17, 15, 1, 'w'); p.r(16, 19, 17, 10, 's'); p.r(17, 24, 15, 4, 'n'); p.r(17, 24, 15, 1, 'N'); p.r(17, 20, 1, 7, 'w'); p.l(24, 19, 24, 24, 'G'); p.r(20, 20, 9, 3, 'c'); p.l(22, 21, 26, 21, 'g'); p.r(16, 28, 17, 1, 'b'); for (const [x, c, d] of [[3, 'N', 'n'], [38, 'G', 'T']]) { p.r(x + 2, 13, 3, 3, 't'); p.r(x, 16, 7, 12, c); p.r(x + 6, 16, 1, 12, d); p.r(x + 1, 17, 1, 9, 'c'); p.r(x, 20, 7, 5, 'c'); p.s(x + 2, 21, ['..g', '.gg', 'Gg.']); } p.e(11.5, 28, 1.6, 1.2, 'w'); p.e(35, 28.4, 1.6, 1.2, 'r'); },
    MEND(p) { scene(p, 'p', 'q', 'w', 23); for (let x = 0; x < 48; x += 8) p.r(x, 0, 1, 23, 's'); for (let y = 6; y < 23; y += 8) p.r(0, y, 48, 1, 's'); p.r(20, 2, 8, 2, 'w'); p.r(20, 3, 8, 1, 'a'); p.r(21, 4, 6, 8, 'w'); p.poly([[21, 11], [27, 11], [37, 28.5], [11, 28.5]], 'w'); p.poly([[17.4, 17], [30.6, 17], [36, 27.5], [12, 27.5]], 'g'); p.r(18, 17, 13, 1, 'l'); p.r(12, 27, 24, 1, 'G'); p.r(21, 4, 1, 8, 's'); p.r(26, 4, 1, 8, 's'); p.r(22, 18, 9, 7, 'h'); p.r(22, 24, 9, 1, 'S'); for (let i = 0; i < 4; i++) { p.r(23 + i * 2, 17, 1, 2, 'R'); p.r(23 + i * 2, 24, 1, 2, 'R'); } for (let i = 0; i < 3; i++) { p.r(21, 19 + i * 2, 2, 1, 'R'); p.r(30, 19 + i * 2, 2, 1, 'R'); } p(17, 20, 'l'); p(19, 22, 'l'); p.e(16, 24, 1.3, 1.3, 'l'); p.ring(24, 8, 1.6, 'g'); p(25, 13, 'g');
      p.r(1, 19, 11, 2, 'd'); p.r(1, 28, 11, 1, 'N'); for (const [x, c] of [[2, 'r'], [5, 'y'], [8, 'b']]) { p.r(x, 13, 3, 14, 'w'); p.r(x, 18, 2, 8, c); } p.r(1, 21, 11, 1, 'N'); p.r(39, 21, 7, 7, 'r'); p.r(39, 21, 7, 1, 'o'); p.s(40, 23, ['ww.ww', 'wwwww', '.www.', '..w..']); p.r(41, 19, 3, 2, 'a'); },
    BRIS(p) { scene(p, 's', 'c', 'w', 24); for (let y = 0; y < 24; y += 6) p.r(0, y, 48, 1, 'p'); for (let y = 0; y < 24; y++) for (let x = (Math.floor(y / 6) % 2) * 5; x < 48; x += 10) p(x, y, 'p'); p.l(12, 3, 17, 18, 'r'); p.l(13, 3, 18, 18, 'r'); p.l(14, 3, 19, 18, 'R'); p.s(7, 2, ['.www..', 'wwwww.', '.wwwww', '..wwww', '...www']); p.l(25, 18, 27, 9, 'g'); p.l(26, 18, 28, 9, 'G'); p.e(23, 14, 2.4, 1.4, 'g'); for (const [x, y] of [[27, 2.5], [31.5, 5], [30, 9.6], [24, 9.6], [22.5, 5]]) p.e(x, y, 2.6, 2.4, 'eeh'); p.e(27, 6, 2.4, 2.4, 'oYY'); p.r(14, 16, 15, 13, 'G'); p.r(14, 16, 15, 1, 'l'); p.r(15, 17, 2, 11, 'g'); p.r(27, 17, 2, 12, 'T'); p.e(21, 23, 2.6, 2.6, 'c'); p.e(21, 23, 1, 1, 'y');
      p.s(32, 22, ['..ooooooooo', 'wworrrrrrrr', 'wwrrwwwwrrr', 'wwrrrrrrrrr', '..RRRRRRRRR']); p.r(33, 27, 11, 1, 't'); p.ring(6, 22, 3, 'w'); p.e(6, 27, 4.4, 2, 'hw'); },
    KETL(p) { scene(p, 'n', 'A', 'a', 21); for (let y = 0; y < 21; y += 5) { p.r(0, y, 48, 1, 'k'); for (let x = (y % 2) * 6; x < 48; x += 12) p.r(x, y, 1, 5, 'k'); } p.r(6, 21, 34, 2, '#'); p.r(6, 23, 34, 9, 'k'); p.r(10, 25, 26, 6, '#'); for (const [x, y, r] of [[13, 30, 3], [18, 29, 3], [23, 30, 3.4], [28, 29, 3], [33, 30, 3]]) p.e(x, y, r, r, 'Rroy'); for (const [x, y] of [[16, 26], [21, 25], [26, 26], [31, 26]]) { p(x, y, 'Y'); p(x, y + 1, 'o'); } p.ring(22, 8, 7.4, 'k', 2); p.e(22, 13, 11, 7.6, 'VBbbsw', 20); p.r(12, 20, 21, 1, 'V'); p.r(17, 7, 11, 1, 'B'); p.r(20, 4, 4, 3, 'y'); p.r(20, 4, 4, 1, 'Y'); p.poly([[31, 14], [37, 7], [40, 8.6], [33, 18]], 'b'); p.l(37, 7, 40, 8, 's'); p.e(42, 5, 2.4, 2, 'w'); p.e(45, 2, 2.6, 2, 'q'); p(40, 6, 'w'); p.e(43, 28, 4, 3, '#Aa'); p.e(46, 30, 3, 2.4, '#A'); p.e(2, 30, 4, 3, '#Aa'); },
    GUST(p) { sky(p, 'bsssp', 25); cloud(p, 20, 2, 12); cloud(p, 2, 8, 9); p.e(12, 34, 24, 12, 'g'); p.e(38, 35, 20, 11, 'G'); for (const [x, y, r, b] of [[14, 12, 10, 28], [31, 10, 7, 26], [42, 14, 5, 26]]) { p.poly([[x - 1, y], [x + 1.6, y], [x + 2.4, b], [x - 2, b]], 'w'); p.r(x + 1, y, 1, b - y, 'q'); for (let i = 0; i < 3; i++) { const a = i * 2.094 - 1.2 + x; const c = Math.cos(a), s = Math.sin(a); for (let k = 1; k <= r; k++) { p(x + c * k, y + s * k, 'w'); if (k < r - 1 && k > 1) p(x + c * k - s * 0.9, y + s * k + c * 0.9, k < r / 2 ? 'r' : 'c'); } } p.e(x, y, 1.3, 1.3, 'y'); } p.s(20, 23, ['...R...', '..RrR..', '.RrrrR.', '.cc#cc.', '.cc#cc.']); for (let x = 1; x < 12; x += 3) p(x, 28, 'l'); p(33, 29, 'l'); p(38, 28, 'l'); p(26, 30, 'l'); },
    SUNP(p) { p.r(0, 0, 48, 32, 'B'); for (let y = 0; y < 32; y++) for (let x = 0; x < 48; x++) if ((x + y * 2) % 5 === 0) p(x, y, 'b'); for (let i = 0; i < 11; i++) { const a = Math.PI + i * Math.PI / 10; p.l(24 + 10 * Math.cos(a), 13 + 10 * Math.sin(a), 24 + (i % 2 ? 12 : 14) * Math.cos(a), 13 + (i % 2 ? 12 : 14) * Math.sin(a), 'y'); } p.e(24, 12, 8.6, 8.6, 'oyyYYw'); p.r(20, 9, 2, 3, 'n'); p.r(27, 9, 2, 3, 'n'); p.l(22, 13, 26, 13, 'n'); p(18, 12, 'o'); p(30, 12, 'o');
      p.poly([[9, 15], [40, 15], [40, 27], [25, 31.6], [23, 31.6], [9, 27]], 'b'); p.r(9, 15, 31, 4, 's'); p.r(9, 18, 31, 1, 'B'); for (let x = 10; x < 40; x += 2) p(x, 16, 'y'); for (let y = 20; y < 27; y += 2) { p(10, y, 'y'); p(38, y, 'y'); } for (let i = 0; i < 7; i++) { p(12 + i * 2, 27 + Math.floor(i * 0.5), 'y'); p(36 - i * 2, 27 + Math.floor(i * 0.5), 'y'); } p.e(11, 17, 1.2, 1.2, 'd'); p.e(37, 17, 1.2, 1.2, 'd'); p.r(19, 21, 11, 6, 'V'); p.r(19, 21, 11, 1, 'p'); for (let x = 21; x < 30; x += 3) p.r(x, 22, 1, 5, 's'); p.r(19, 24, 11, 1, 's'); p.l(4, 31, 6, 0, 'o'); p.l(44, 0, 45, 31, 'o'); },
    FUND(p) { scene(p, 'T', 'd', 't', 24); for (let x = 4; x < 48; x += 8) p.r(x, 0, 1, 24, 'G'); p.ring(24, 14, 13.4, 'n', 2); p.ring(24, 14, 13.4, 'N', 1); p.e(15, 11, 3, 6, 'HSt'); p.e(19, 13, 5, 4, 'Stc'); p(18, 12, '#'); p(21, 13, '#'); p.e(28, 12, 4, 7, 'nNdtt'); p.l(26, 8, 28, 9, 'c'); p.l(26, 12, 28, 13, 'c'); p.r(33, 9, 7, 8, 'V'); p.r(33, 9, 7, 1, 'B'); p.s(35, 10, ['.Y.', 'YY.', '.YY', '.Y.']); for (const y of [10, 12, 14]) p(40, y, 'q'); p.poly([[7, 16], [41, 16], [37, 30], [11, 30]], 'N'); for (let y = 18; y < 30; y++) for (let x = 7; x < 42; x++) if (p.at(x, y) === C.wood) { const k = ((x >> 2) + ((y - 18) >> 1)) % 2; p(x, y, k ? (y % 2 ? 'd' : 't') : y % 2 ? 'n' : 'N'); } p.r(6, 16, 36, 2, 't'); p.r(6, 18, 36, 1, 'n'); for (let x = 7; x < 42; x += 3) p(x, 17, 'N');
      for (const [x, y] of [[2, 28], [3, 26], [41, 28], [43, 26], [42, 24]]) { p.r(x, y, 5, 2, 'y'); p.r(x, y, 5, 1, 'Y'); p(x + 4, y + 1, 'o'); } },
    GOLD(p) { scene(p, 'P', 'Q', 'm', 25); for (const x of [6, 40]) { p.r(x, 0, 2, 25, 'Q'); } for (let x = 0; x < 48; x += 12) p.r(x + 2, 3, 1, 1, 'e'); const bar = (x, y) => { p.poly([[x + 3, y], [x + 13, y], [x + 16, y + 7.5], [x, y + 7.5]], 'y'); p.poly([[x + 3, y], [x + 13, y], [x + 12, y + 2.6], [x + 4, y + 2.6]], 'Y'); p.r(x + 4, y, 5, 1, 'w'); p.r(x, y + 7, 16, 1, 'o'); p.r(x + 5, y + 4, 6, 2, 'o'); }; bar(1, 20); bar(16, 20); bar(31, 20); bar(8, 12); bar(24, 12); bar(16, 4); p.r(1, 28, 46, 1, '#'); for (const [x, y] of [[36, 5], [10, 7]]) { p.l(x - 2, y, x + 2, y, 'Y'); p.l(x, y - 2, x, y + 2, 'Y'); p(x, y, 'w'); } },
    BOND(p) { p.r(0, 0, 48, 32, 'n'); for (let y = 0; y < 32; y += 8) p.r(0, y, 48, 1, 'k'); p.r(6, 4, 33, 24, 'k'); p.r(5, 3, 33, 24, 'c'); p.r(5, 26, 33, 1, 't'); p.r(6, 4, 31, 1, 'G'); p.r(6, 25, 31, 1, 'G'); p.r(6, 4, 1, 22, 'G'); p.r(36, 4, 1, 22, 'G'); for (const [x, y] of [[7, 5], [35, 5], [7, 24], [35, 24]]) p(x, y, 'g'); p.r(13, 8, 17, 2, 'T'); p.r(10, 12, 23, 1, 'S'); p.r(10, 14, 23, 1, 't'); p.r(10, 16, 14, 1, 't'); p.l(10, 21, 12, 19, 'B'); p.l(12, 19, 14, 21, 'B'); p.l(14, 21, 18, 20, 'B'); p.r(9, 22, 12, 1, 't'); p.poly([[27, 22], [30, 22], [29, 30], [27, 28.6], [25, 30]], 'R'); p.poly([[30, 22], [33, 22], [35, 30], [33, 28.6], [31, 30]], 'r'); p.e(30, 20, 4.6, 4.6, 'Rrro'); p.e(30, 20, 2.4, 2.4, 'oyY'); p.l(46, 4, 40, 27, 'V'); p.l(47, 4, 41, 27, 'B'); p.l(40, 27, 39, 30, 'y'); p(45, 9, 'y'); p(46, 9, 'y'); },
    SHOT(p) { sky(p, 'QVVBB', 24); p.r(4, 2, 14, 2, 'P'); p.r(1, 4, 20, 3, 'P'); p.r(5, 7, 12, 1, 'P'); p.r(30, 1, 13, 2, 'm'); p.r(27, 3, 19, 3, 'm'); p.r(32, 6, 11, 1, 'm'); p.s(37, 7, ['..Y', '.Y.', 'YYY', '.Y.', 'Y..']); for (const [x, y] of [[4, 11], [9, 14], [15, 10], [43, 13], [33, 11], [46, 9], [2, 17], [12, 18]]) p.l(x, y, x - 1, y + 2, 'b'); const wave = (y0, amp, f, o, c, top) => { for (let x = 0; x < 48; x++) { const y = Math.round(y0 + amp * Math.sin(x * f + o)); p.r(x, y, 1, 32 - y, c); p(x, y, top); } }; wave(21, 2.5, 0.22, 2, 'B', 'b'); p.poly([[25, 4], [33, 17], [16, 15]], 'w'); p.poly([[25, 4], [33, 17], [25, 16]], 'q'); p.poly([[9, 14], [25, 16.4], [24, 25], [15, 24]], 'w'); p.poly([[25, 16.4], [41, 18.6], [33, 26], [24, 25]], 'q'); p.l(9, 14, 41, 18, 'c'); p.l(25, 16, 24, 24, 'a'); wave(25, 2.4, 0.27, -0.6, 'b', 'w'); wave(29, 1.6, 0.35, 1, 's', 'p'); p(8, 20, 'w'); p(6, 18, 'w'); p(43, 21, 'w'); p(44, 19, 'p'); },
  };
  const made = {};
  const once = (set, key, w, h) => made[key + w] || (made[key + w] = pic(w, h, p => { if (set[key]) set[key](p); else { p.r(0, 0, w, h, 'P'); p.r(w >> 1, 3, 1, h - 6, 'm'); }
    if (w === 48) for (const [x, y] of [[0, 0], [47, 0], [0, 31], [47, 31]]) p(x, y, 'Q'); }));
  /** A 16x16 logo sprite for a company key (or FUND, GOLD, BOND, SHOT). */
  const logo = key => once(LOGOS, key, 16, 16);
  /** A 48x32 picture of what the company makes. */
  const product = key => once(PRODUCTS, key, 48, 32);

  return { logo, product, pic, C, GLOW, PACK, SHADE, BAYER, RGB, size, clip, into, px, rect, vline, line, dither, textW, text, wrap, sprite, blit, outline, origin, sx, sy,
    block, onX, onY, wallText, person, ICON, get W() { return W; }, get H() { return H; }, get buf() { return buf; } };
})();
if (typeof module !== 'undefined') module.exports = Art;
