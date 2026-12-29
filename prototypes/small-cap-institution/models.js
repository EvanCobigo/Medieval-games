// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// Every shape in the game, built from boxes, prisms and small balls. Shapes go into lists of flat triangles; world.js joins the lists
// into a handful of meshes. Nothing here moves by itself and nothing here knows the state of the firm.
window.Models = (() => {
  const C = LOOK.C, LIN = {};
  for (const k in C) { const c = new THREE.Color(C[k]); LIN[k] = [c.r, c.g, c.b]; }
  /** Small seeded hash, 0..1. The same n always gives the same number. */
  const hash = n => { let t = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180;

  // What a vertex belongs to. SINK: slides down with a wall or a side of town. SIZE: grows from its pivot. TINT: takes a season's colour.
  const SINK = { none: 0, left: 1, back: 2, townLeft: 3, townBack: 4, townRight: 5, townFront: 6, lot: 7 };
  const SIZE = { none: 0, pop: 1, canopy: 2, snow: 3, awning: 4, fallen: 5 };
  const TINT = { none: 0, canopyA: 1, canopyB: 2, grass: 3, blink: 4, pool: 5 };

  /** Collects triangles. Layers: solid, tall (can turn see-through), clear (glass, painted shade), screen (live pictures), move (has bones). */
  function Builder() {
    const L = {}, m = new THREE.Matrix4(), stack = [], a = V(), b = V(), c = V(), n = V(), e = V(), q = new THREE.Matrix4();
    const B = { layers: L, layer: 'solid', sink: 0, size: 0, fade: 0, tint: 0, glow: 0, alpha: 1, bone: 0, shade: 1, pivot: [0, 0, 0] };
    const out = () => L[B.layer] || (L[B.layer] = { pos: [], nor: [], col: [], piv: [], key: [], uv: [], bone: [] });
    /** One flat triangle, seen from the side where p0, p1, p2 run anticlockwise. col is a palette name. */
    B.tri = (p0, p1, p2, col, uv) => {
      const o = out(), k = LIN[col] || LIN.paper;
      a.set(p0[0], p0[1], p0[2]).applyMatrix4(m); b.set(p1[0], p1[1], p1[2]).applyMatrix4(m); c.set(p2[0], p2[1], p2[2]).applyMatrix4(m);
      n.copy(b).sub(a).cross(e.copy(c).sub(a)); if (n.lengthSq() < 1e-14) return; n.normalize();
      const al = B.layer === 'clear' ? B.alpha : 1 - B.glow;
      for (const p of [a, b, c]) {
        o.pos.push(p.x, p.y, p.z); o.nor.push(n.x, n.y, n.z); o.col.push(k[0] * B.shade, k[1] * B.shade, k[2] * B.shade, al);
        o.piv.push(B.pivot[0], B.pivot[1], B.pivot[2]); o.key.push(B.sink, B.size, B.fade, B.tint); o.bone.push(B.bone);
      }
      if (uv) o.uv.push(...uv); else o.uv.push(0, 0, 0, 0, 0, 0);
    };
    B.quad = (p0, p1, p2, p3, col, uv) => { B.tri(p0, p1, p2, col, uv && [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3]]); B.tri(p0, p2, p3, col, uv && [uv[0], uv[1], uv[2], uv[3], uv[0], uv[3]]); };
    /** Runs f with everything moved to x, y, z and turned (radians: y first, then x, then z). */
    B.at = (x, y, z, ry, f, rx, rz, s) => {
      stack.push(m.clone()); q.makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')); if (s) q.scale(V(s, s, s)); q.setPosition(x, y, z); m.multiply(q); f(B); m.copy(stack.pop());
    };
    /** Runs f with some settings changed, then puts them back. */
    B.with = (set, f) => { const old = {}; for (const k in set) { old[k] = B[k]; B[k] = set[k]; } f(B); Object.assign(B, old); };
    /** Joins outlines (lists of [x, y, z], anticlockwise seen from below) into sides, then closes the top. */
    B.loft = (rings, col, top, bottom, colours) => {
      for (let r = 0; r + 1 < rings.length; r++) { const p = rings[r], t = rings[r + 1], k = colours ? colours[r] : col; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; B.tri(p[i], t[i], t[j], k); B.tri(p[i], t[j], p[j], k); } }
      const cap = (R, k, up) => { for (let i = 1; i + 1 < R.length; i++) up ? B.tri(R[0], R[i + 1], R[i], k) : B.tri(R[0], R[i], R[i + 1], k); };
      if (top) cap(rings[rings.length - 1], top, true); if (bottom) cap(rings[0], bottom, false);
    };
    const rect = (y, w, d, v, dx, dz) => { w /= 2; d /= 2; dx = dx || 0; dz = dz || 0; return (v > 0
      ? [[w, d - v], [w - v, d], [v - w, d], [-w, d - v], [-w, v - d], [v - w, -d], [w - v, -d], [w, v - d]] : [[w, d], [-w, d], [-w, -d], [w, -d]]).map(p => [p[0] + dx, y, p[1] + dz]); };
    /** A box standing on y. o: t top colour, b top bevel, v cut corners, tw and td top size, u bottom bevel, bot draws the underside, rx ry rz turns, dx dz lean. */
    B.box = (x, y, z, w, h, d, col, o) => {
      o = o || {}; const f = () => {
        const b = o.b || 0, u = o.u || 0, v = o.v || 0, tw = o.tw === undefined ? w : o.tw, td = o.td === undefined ? d : o.td, R = [];
        if (u) R.push(rect(0, w - 2 * u, d - 2 * u, v * 0.7)); R.push(rect(u, w, d, v));
        if (b) { const k = (h - b) / h; R.push(rect(h - b, w + (tw - w) * k, d + (td - d) * k, v, (o.dx || 0) * k, (o.dz || 0) * k)); R.push(rect(h, tw - 2 * b, td - 2 * b, v * 0.8, o.dx, o.dz)); } else R.push(rect(h, tw, td, v, o.dx, o.dz));
        B.loft(R, col, o.t || col, o.bot || u ? col : null);
      };
      if (o.rx || o.ry || o.rz || x || y || z) B.at(x, y, z, o.ry || 0, f, o.rx, o.rz); else f();
    };
    const ngon = (y, r, n, off, sx) => Array.from({ length: n }, (_, i) => { const q = (i + (off || 0)) / n * Math.PI * 2; return [Math.cos(q) * r * (sx || 1), y, Math.sin(q) * r]; });
    /** An upright prism with n sides. o: r2 top radius, t top colour, b bevel, bot, turns as in box. */
    B.cyl = (x, y, z, r, h, n, col, o) => {
      o = o || {}; const r2 = o.r2 === undefined ? r : o.r2;
      B.at(x, y, z, o.ry || 0, () => { const R = [ngon(0, r, n, 0.5)]; if (o.b) R.push(ngon(h - o.b, r2, n, 0.5), ngon(h, r2 - o.b, n, 0.5)); else R.push(ngon(h, r2, n, 0.5)); B.loft(R, col, o.t || col, o.bot ? col : null); }, o.rx, o.rz);
    };
    /** Rings of [height, radius] with n sides, closed at the top. */
    B.turn = (x, y, z, list, n, col, o) => { o = o || {}; B.at(x, y, z, o.ry || 0, () => B.loft(list.map(p => ngon(p[0], p[1], n, 0.5)), col, o.t || col, o.bot ? col : null, o.colours), o.rx, o.rz); };
    /** A lumpy ball from 20 triangles, or 80 with fine. sy squashes it; rough moves its points. */
    B.ball = (x, y, z, r, col, o) => {
      o = o || {}; const g = new THREE.IcosahedronGeometry(1, o.fine ? 1 : 0), p = g.attributes.position, s = o.seed || 0, rough = o.rough || 0, w = i => {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), k = 1 + rough * (hash(Math.round(px * 50) * 7 + Math.round(py * 50) * 131 + Math.round(pz * 50) * 2221 + s * 977) - 0.5);
        return [px * r * k * (o.sx || 1), py * r * k * (o.sy || 1), pz * r * k * (o.sz || 1)]; };
      B.at(x, y, z, o.ry || 0, () => { for (let i = 0; i < p.count; i += 3) B.tri(w(i), w(i + 1), w(i + 2), col); }, o.rx, o.rz); g.dispose();
    };
    /** A flat many-sided disc facing up. */
    B.disc = (x, y, z, r, n, col, sx) => { const p = ngon(y, r, n, 0.5, sx).map(q => [q[0] + x, q[1], q[2] + z]); for (let i = 1; i + 1 < n; i++) B.tri(p[0], p[i + 1], p[i], col); };
    /** A flat rectangle facing up. */
    B.flat = (x0, z0, x1, z1, y, col) => B.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], col);
    /** A bar between two points. */
    B.bar = (p, q, w, col, o) => { const d = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]), l = d.length(); stack.push(m.clone()); const k = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); k.setPosition(p[0], p[1], p[2]); m.multiply(k); B.box(0, 0, 0, w, l, w, col, { bot: true, ...o }); m.copy(stack.pop()); };
    /** A live picture: rect names a part of the shared screen picture, w by h, facing +z, standing on y. */
    B.pic = (x, y, z, w, h, r) => { const s = 1 / 1024; B.with({ layer: 'screen' }, () => B.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], 'paper', [r[0] * s, 1 - (r[1] + r[3]) * s, (r[0] + r[2]) * s, 1 - r[1] * s])); };
    return B;
  }

  // ---- Parts of the shared 1024 x 1024 live picture: [x, y, w, h]
  const PIC = { board: [0, 0, 1024, 400], white: [0, 404, 500, 280], name: [504, 404, 520, 96], tick: [504, 504, 520, 56], mon: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [(i % 4) * 256, 700 + (i >> 2) * 162, 252, 158]) };

  // ---- Small things
  const mug = (B, x, y, z, c, s) => { s = s || 1; B.cyl(x, y, z, 0.055 * s, 0.11 * s, 8, c, { t: 'walnut', r2: 0.06 * s }); B.box(x + 0.075 * s, y + 0.03 * s, z, 0.04 * s, 0.055 * s, 0.03 * s, c); };
  const papers = (B, x, y, z, n, ry) => { for (let i = 0; i < n; i++) B.box(x + hash(i + 3) * 0.02, y + i * 0.022, z, 0.2, 0.02, 0.27, i % 3 === 1 ? 'cream' : 'paper', { ry: (ry || 0) + (hash(i * 7 + n) - 0.5) * 0.24 }); };
  const books = (B, x, y, z, w, d, seed, h) => { let q = 0, i = 0; const cs = ['brick', 'teal', 'gold', 'plum', 'blue', 'cream', 'pine', 'orange', 'night']; while (q < w - 0.06) { const t = 0.05 + hash(seed + i * 3) * 0.045, k = h * (0.74 + hash(seed + i * 5) * 0.26); if (q + t > w) break; B.box(x + q + t / 2, y, z, t - 0.006, k, d, cs[Math.floor(hash(seed + i * 11) * cs.length)]); q += t; i++; if (hash(seed + i * 13) < 0.1) q += 0.05; } };
  function plant(B, x, z, s, kind) {
    B.with({ pivot: [x, 0, z] }, () => B.at(x, 0, z, hash(Math.round(x * 9 + z * 31)) * 6, () => {
      B.turn(0, 0, 0, [[0, 0.2], [0.3, 0.27], [0.3, 0.31], [0.38, 0.31], [0.38, 0.25]], 8, 'brick', { colours: ['brick', 'brick', 'brick', 'umber'], t: 'umber' });
      if (kind === 1) { B.cyl(0, 0.36, 0, 0.045, 0.5, 6, 'walnut'); B.ball(0, 1.0, 0, 0.36, 'leaf', { fine: true, rough: 0.3, seed: 4 }); B.ball(0.2, 0.8, 0.12, 0.2, 'pine', { rough: 0.3 }); B.ball(-0.18, 1.2, -0.05, 0.2, 'leaf', { rough: 0.3, seed: 2 }); }
      else for (let i = 0; i < 11; i++) { const r = i / 11 * Math.PI * 4 + 0.3, lean = i < 5 ? 0.95 : i < 9 ? 0.5 : 0.12, l = i < 5 ? 0.62 : 0.8; B.at(0, 0.34, 0, r, () => blade(B, l, 0.12, i % 3 ? 'leaf' : 'pine'), lean); }
    }, 0, 0, s || 1));
  }
  const blade = (B, l, w, c) => { const a = [0, 0, 0], t = [0, l * 0.94, l * 0.16], m = [[w, l * 0.5, 0.02], [0, l * 0.5, 0.05], [-w, l * 0.5, 0.02], [0, l * 0.52, -0.03]]; for (let i = 0; i < 4; i++) { const p = m[i], q = m[(i + 1) % 4]; B.tri(a, q, p, c); B.tri(t, p, q, c); } };
  const lampDesk = (B, x, y, z, c, ry) => B.at(x, y, z, ry || 0, () => { B.cyl(0, 0, 0, 0.09, 0.03, 8, c); B.bar([0, 0.02, 0], [0, 0.3, -0.05], 0.035, c); B.turn(0, 0.27, 0.03, [[0, 0.13], [0.13, 0.06]], 8, c, { rx: 0.25 }); B.with({ glow: 0.9 }, () => B.disc(0, 0.28, 0.045, 0.115, 8, 'gold')); });
  const crate = (B, x, z, w, h, d, ry, tape) => B.at(x, 0, z, ry, () => { B.box(0, 0, 0, w, h, d, 'oak', { t: 'sand' }); B.box(0, h, 0, w + 0.004, 0.006, 0.09, tape || 'cream'); B.box(0, h - 0.12, d / 2, 0.09, 0.12, 0.008, tape || 'cream'); });
  /** Painted shade under things outside, where the real shadows do not reach. */
  const shade = (B, x0, z0, x1, z1, len, al) => B.with({ layer: 'clear', alpha: al || 0.17 }, () => { const y = 0.012, k = len; B.quad([x0, y, z1], [x1, y, z1], [x1 + k, y, z1 - k], [x0 + k, y, z1 - k], 'ink'); B.quad([x1, y, z1], [x1, y, z0], [x1 + k, y, z0 - k], [x1 + k, y, z1 - k], 'ink'); });

  // ---- Furniture. Each function draws around its own middle, front toward +z, unless it says otherwise
  const deskFrame = (B, w, d, top, leg, h) => {
    h = h || 0.75; B.box(0, h - 0.09, 0, w, 0.09, d, top, { b: 0.03, bot: true });
    for (const sx of [-1, 1]) B.box(sx * (w / 2 - 0.09), 0, 0, 0.1, h - 0.09, d - 0.12, leg);
    B.box(0, h - 0.42, -d / 2 + 0.1, w - 0.2, 0.33, 0.05, leg);
  };
  const monitor = (B, x, y, z, pic, ry, w) => B.at(x, y, z, ry || 0, () => { w = w || 0.8; const h = w * 0.63; B.box(0, 0, -0.03, 0.28, 0.025, 0.18, 'ink'); B.box(0, 0.02, -0.05, 0.07, 0.14, 0.05, 'ink'); B.box(0, 0.11, -0.02, w, h, 0.055, 'ink', { bot: true }); B.pic(0, 0.14, 0.0085, w - 0.06, h - 0.06, PIC.mon[pic]); });
  const keyboard = (B, x, y, z) => { B.box(x, y, z, 0.4, 0.025, 0.15, 'slate', { t: 'mist' }); B.box(x + 0.29, y, z, 0.07, 0.03, 0.1, 'mist'); };
  /** A trading desk on two tiles; its left tile is x, y. k is which desk, mine tells whether Odette works there. */
  function desk(B, x, y, k, odette) {
    B.with({ pivot: [x + 1, 0, y + 0.5] }, () => B.at(x + 1, 0, y + 0.5, 0, () => {
      const T = 0.75; if (k === 1) {
        deskFrame(B, 1.8, 0.8, 'chestnut', 'walnut'); for (let i = 0; i < 4; i++) B.box(-0.5 + i * 0.42, T, 0.3 - hash(i) * 0.12, 0.14, 0.003, 0.012, 'oak', { ry: hash(i + 5) });
        B.at(-0.46, T, -0.13, 0.05, () => { B.box(0, 0, -0.02, 0.4, 0.05, 0.3, 'sand'); B.box(0, 0.05, 0, 0.7, 0.52, 0.32, 'cream', { bot: true, b: 0.02 }); B.box(0, 0.09, -0.2, 0.5, 0.38, 0.22, 'sand'); B.box(0, 0.1, 0.161, 0.6, 0.42, 0.006, 'ink'); B.pic(0, 0.125, 0.168, 0.54, 0.37, PIC.mon[2]); });
        keyboard(B, -0.45, T, 0.24); B.box(0.5, 0.35, 0.36, 0.5, 0.05, 0.06, 'walnut');
        if (odette) { papers(B, 0.3, T, 0.05, 7, 0.1); papers(B, 0.6, T, 0.18, 4, -0.2); papers(B, 0.62, T, -0.2, 9, 0.15); lampDesk(B, 0.1, T, -0.24, 'leaf', 0.5); mug(B, 0.02, T, 0.22, 'teal'); }
        else { B.box(0.45, T, 0, 0.42, 0.13, 0.32, 'sand', { ry: 0.14, t: 'mist' }); mug(B, 0.1, T, 0.2, 'mist'); }
      } else {
        deskFrame(B, 1.8, 0.8, 'oak', 'chestnut'); monitor(B, -0.46, T, -0.16, k ? 3 : 0, 0.06); monitor(B, 0.44, T, -0.14, k ? 4 : 1, -0.16);
        keyboard(B, -0.46, T, 0.22); if (!k) { papers(B, 0.36, T, 0.21, 2, 0.12); mug(B, 0.12, T, 0.24, 'brick'); }
        else { papers(B, 0.3, T, 0.2, 2, -0.1); mug(B, 0.74, T, 0.2, 'blue'); }
        if (odette && k) { papers(B, 0.6, T, 0.2, 7, 0.12); lampDesk(B, -0.02, T, 0.02, 'leaf', 0.4); }
        B.box(0.62, 0.12, 0.05, 0.36, 0.5, 0.6, 'oak'); for (let i = 0; i < 2; i++) B.box(0.62, 0.36 - i * 0.2, 0.352, 0.12, 0.035, 0.02, 'gold');
      }
    }));
  }
  function sofa(B, c) { B.box(0, 0.08, 0, 1.9, 0.27, 0.8, c, { b: 0.03 }); B.box(0, 0.3, -0.3, 1.9, 0.45, 0.24, c, { b: 0.04 }); for (const s of [-1, 1]) { B.box(s * 0.87, 0.08, 0, 0.2, 0.46, 0.8, c, { b: 0.04 }); B.box(s * 0.39, 0.33, 0.06, 0.74, 0.1, 0.5, c, { b: 0.03 }); for (const t of [-1, 1]) B.box(s * 0.82, 0, t * 0.3, 0.08, 0.09, 0.08, 'walnut'); } B.box(0.5, 0.44, -0.08, 0.34, 0.3, 0.12, 'gold', { b: 0.03, rx: -0.3, rz: 0.12 }); }
  function armchair(B) { B.box(0, 0.08, 0, 0.94, 0.27, 0.74, 'pine', { b: 0.03 }); B.box(0, 0.3, -0.3, 0.94, 0.5, 0.2, 'pine', { b: 0.04 }); for (const s of [-1, 1]) { B.box(s * 0.41, 0.08, 0.02, 0.12, 0.37, 0.7, 'pine', { b: 0.03 }); for (const t of [-1, 1]) B.box(s * 0.36, 0, t * 0.28, 0.08, 0.09, 0.08, 'walnut'); } }
  function meetingChair(B) { B.box(0, 0.28, 0, 0.84, 0.07, 0.56, 'oak', { b: 0.02, bot: true }); B.box(0, 0.4, -0.25, 0.84, 0.35, 0.06, 'oak', { b: 0.02, bot: true, dz: -0.04 }); for (const s of [-1, 1]) { for (const t of [-1, 1]) B.box(s * 0.34, 0, t * 0.21, 0.07, 0.29, 0.07, 'walnut'); B.box(s * 0.3, 0.34, -0.25, 0.06, 0.1, 0.05, 'walnut'); } }
  const stool = (B, c) => { B.cyl(0, 0.29, 0, 0.27, 0.06, 8, c, { b: 0.02, bot: true }); for (let i = 0; i < 4; i++) { const r = (i + 0.5) * Math.PI / 2; B.bar([Math.cos(r) * 0.21, 0, Math.sin(r) * 0.21], [Math.cos(r) * 0.13, 0.3, Math.sin(r) * 0.13], 0.05, 'walnut'); } };
  /** A rolling chair for the moving mesh: the sitter looks along +z. */
  function chair(B, c) {
    for (let i = 0; i < 2; i++) B.box(0, 0.05, 0, 0.6, 0.05, 0.08, 'slate', { ry: 0.6 + i * Math.PI / 2 }); for (let i = 0; i < 4; i++) { const r = 0.6 + i * Math.PI / 2; B.cyl(Math.cos(r) * 0.28, 0, -Math.sin(r) * 0.28, 0.045, 0.07, 6, 'ink'); }
    B.box(0, 0.09, 0, 0.09, 0.18, 0.09, 'slate'); B.box(0, 0.25, 0, 0.9, 0.1, 0.56, c, { b: 0.03, u: 0.02, v: 0.06 }); B.box(0, 0.3, -0.27, 0.12, 0.14, 0.05, 'slate'); B.box(0, 0.39, -0.29, 0.86, 0.37, 0.09, c, { b: 0.03, u: 0.02, bot: true, dz: -0.05 });
  }

  // ---- The rooms. add(name, options, draw): step = what must have arrived, until = what clears it away, tall = can turn see-through
  function items() {
    const list = [], add = (name, o, f) => list.push({ name, ...o, f });
    const boards = (B, x0, z0, x1, z1, y, c, along, w) => { let i = 0; const L = along ? z1 - z0 : x1 - x0, W = along ? x1 - x0 : z1 - z0; for (let q = 0; q < W - 0.01; q += w, i++) { let p = 0, j = 0; const e = Math.min(q + w, W); while (p < L - 0.01) { const l = Math.min(L - p, j ? 3 : 1 + hash(i * 17 + x0 * 3) * 2); B.with({ shade: 1 - Math.floor(hash(i * 31 + j * 7 + Math.round(x0 * 13 + z0)) * 4) * 0.035 }, () => along ? B.flat(x0 + q, z0 + p, x0 + e, z0 + p + l, y, c) : B.flat(x0 + p, z0 + q, x0 + p + l, z0 + e, y, c)); p += l; j++; } } };
    const bare = (B, x0, z0, x1, z1) => { B.flat(x0, z0, x1, z1, 0, 'mist'); for (let x = x0; x < x1; x += 2.5) for (let z = z0; z < z1; z += 2) if (hash(Math.round(x * 7 + z * 13)) < 0.6) B.with({ shade: 0.94 }, () => B.flat(x, z, Math.min(x1, x + 2.5), Math.min(z1, z + 2), 0.004, 'mist')); };

    // Floors
    add('floor-trade', { until: 'hq1' }, B => boards(B, 0, 0, 6, 6, 0, 'sand', false, 0.5));
    add('floor-aisle', { until: 'hq1' }, B => { boards(B, 6, 0, 7, 8, 0, 'sand', true, 0.5); boards(B, 0, 6, 6, 12, 0, 'sand', true, 0.5); boards(B, 7, 4, 12, 5, 0, 'sand', false, 0.5); boards(B, 6, 8, 12, 9, 0, 'sand', false, 0.5);
      B.with({ shade: 0.96 }, () => { B.box(6, 0, 3, 0.07, 0.006, 6, 'oak'); B.box(3, 0, 6, 6, 0.006, 0.07, 'oak'); }); });
    add('bare-office', { until: 'office' }, B => bare(B, 7, 0, 12, 4)); add('floor-office', { step: 'office', still: 1 }, B => boards(B, 7, 0, 12, 4, 0, 'oak', false, 0.4));
    add('bare-meeting', { until: 'meeting' }, B => bare(B, 7, 5, 12, 8)); add('floor-meeting', { step: 'meeting', still: 1 }, B => { B.flat(7, 5, 12, 8, 0, 'teal'); B.with({ shade: 0.86 }, () => { for (const r of [[7.25, 5.25, 11.75, 5.33], [7.25, 7.67, 11.75, 7.75], [7.25, 5.33, 7.33, 7.67], [11.67, 5.33, 11.75, 7.67]]) B.flat(...r, 0.006, 'teal'); }); });
    add('bare-break', { until: 'posy' }, B => bare(B, 6, 9, 10, 12)); add('floor-break', { step: 'posy', still: 1 }, B => { for (let x = 0; x < 8; x++) for (let z = 0; z < 6; z++) B.flat(6 + x / 2, 9 + z / 2, 6.5 + x / 2, 9.5 + z / 2, 0, (x + z) % 2 ? 'mist' : 'cream'); });
    add('bare-servers', { until: 'idris' }, B => bare(B, 10, 9, 12, 12)); add('floor-servers', { step: 'idris', still: 1 }, B => { for (let x = 0; x < 2; x++) for (let z = 0; z < 3; z++) B.with({ shade: (x + z) % 2 ? 1 : 0.92 }, () => B.flat(10 + x, 9 + z, 11 + x, 10 + z, 0, 'slate')); });

    // The shell: two tall walls with openings, two low edges
    add('edge', { until: 'hq1' }, B => { B.flat(-0.1, -0.1, 12.1, 12.1, -0.03, 'mist'); B.box(12.1, -0.1, 5.9, 0.2, 0.25, 12.6, 'cream', { t: 'oak' }); B.box(5.9, -0.1, 12.1, 12.2, 0.25, 0.2, 'cream', { t: 'oak' }); });
    const wall = (B, side, holes) => { // holes: [middle, width, bottom, top]
      const H = 3, box = (u0, u1, y0, y1, c, t, th, off) => { if (u1 - u0 < 0.001 || y1 <= y0) return; const m = (u0 + u1) / 2, k = -0.1 + (off || 0); side ? B.box(m, y0, k, u1 - u0, y1 - y0, th || 0.2, c, { t, bot: y0 > 0.1 }) : B.box(k, y0, m, th || 0.2, y1 - y0, u1 - u0, c, { t, bot: y0 > 0.1 }); };
      let u = side ? 0 : -0.2; const run = (a, b, y0, y1) => { if (y0 < 0.9) { box(a, b, Math.max(0, y0), Math.min(0.9, y1), 'pine'); box(a, b, Math.max(0, Math.max(y0, 0.86)), Math.min(0.95, y1), 'oak', null, 0.28); } if (y1 > 0.9) box(a, b, Math.max(0.9, y0), y1, 'cream', y1 === H ? 'oak' : null); if (y0 <= 0) box(a, b, 0, 0.12, 'walnut', null, 0.25); };
      for (const h of holes) { const a = h[0] - h[1] / 2, b = h[0] + h[1] / 2; run(u, a, 0, H); run(a, b, 0, h[2]); run(a, b, h[3], H); u = b; } run(u, 12, 0, H); };
    const pane = (B, side, h, bars) => { // frame, bars, glass
      const a = h[0] - h[1] / 2, b = h[0] + h[1] / 2, bx = (u, y0, y1, w, th, c) => side ? B.box(u, y0, -0.1, w, y1 - y0, th, c, { bot: true }) : B.box(-0.1, y0, u, th, y1 - y0, w, c, { bot: true });
      const m = h[0], w = h[1]; bx(m, h[2] - 0.05, h[2] + 0.03, w + 0.14, 0.36, 'oak'); bx(m, h[3] - 0.06, h[3] + 0.02, w, 0.26, 'oak'); bx(a + 0.035, h[2], h[3], 0.07, 0.26, 'oak'); bx(b - 0.035, h[2], h[3], 0.07, 0.26, 'oak');
      for (let i = 1; i < bars; i++) bx(a + w * i / bars, h[2], h[3], 0.05, 0.08, 'oak'); bx(m, h[2] + (h[3] - h[2]) * 0.62, h[2] + (h[3] - h[2]) * 0.62 + 0.05, w, 0.08, 'oak');
      B.with({ layer: 'clear', alpha: 0.24 }, () => { side ? B.quad([a, h[2], -0.1], [b, h[2], -0.1], [b, h[3], -0.1], [a, h[3], -0.1], 'sky') : B.quad([-0.1, h[2], b], [-0.1, h[2], a], [-0.1, h[3], a], [-0.1, h[3], b], 'sky'); });
      B.with({ layer: 'clear', alpha: 0.3 }, () => { const g = (p, q) => side ? B.quad([p, h[2], -0.09], [p + q, h[2], -0.09], [p + q + 0.5, h[3], -0.09], [p + 0.5, h[3], -0.09], 'paper') : B.quad([-0.09, h[2], p], [-0.09, h[2], p - q], [-0.09, h[3], p - q - 0.5], [-0.09, h[3], p - 0.5], 'paper'); if (side) { g(a + 0.2, 0.16); g(a + 0.46, 0.07); } else { g(b - 0.2, 0.16); g(b - 0.46, 0.07); } }); };
    const LW = [[1.05, 1.7, 0.7, 2.6], [3.0, 1.7, 0.7, 2.6], [4.95, 1.7, 0.7, 2.6], [7.65, 1.7, 0.7, 2.6], [9.5, 1.2, 0, 2.3], [11.0, 1.2, 0.7, 2.6]], BW = [[9.55, 3.2, 0.7, 2.6]];
    add('wall-left', { sink: 1, until: 'hq1' }, B => { wall(B, 0, LW); LW.forEach((h, i) => { if (h[2] > 0) pane(B, 0, h, 2); else { B.box(-0.1, 0, 8.95, 0.28, 2.3, 0.1, 'oak'); B.box(-0.1, 0, 10.05, 0.28, 2.3, 0.1, 'oak'); B.box(-0.1, 2.24, 9.5, 0.28, 0.1, 1.2, 'oak', { bot: true }); } }); });
    add('wall-back', { sink: 2, until: 'hq1' }, B => { wall(B, 1, BW); BW.forEach(h => pane(B, 1, h, 3)); });
    add('awning-door', { sink: 1, until: 'hq1' }, B => { for (let i = 0; i < 6; i++) B.with({ shade: 1 }, () => B.quad([-0.2, 2.75, 8.75 + i * 0.25], [-1.1, 2.4, 8.75 + i * 0.25], [-1.1, 2.4, 9 + i * 0.25], [-0.2, 2.75, 9 + i * 0.25], i % 2 ? 'paper' : 'brick')); });

    // On the trading floor from the first day
    add('board', { sink: 2 }, B => { B.box(3.05, 1.28, 0.05, 3.66, 1.5, 0.1, 'walnut', { bot: true }); B.pic(3.05, 1.35, 0.106, 3.5, 1.36, PIC.board); });
    add('board-gold', { sink: 2, step: 'full' }, B => { for (const s of [-1, 1]) { B.box(3.05 + s * 1.83, 1.2, 0.08, 0.12, 1.66, 0.14, 'gold', { bot: true }); B.box(3.05, 2.03 + s * 0.76 - 0.06, 0.08, 3.78, 0.12, 0.14, 'gold', { bot: true }); } });
    add('clock', { sink: 1 }, B => B.at(0.02, 2.0, 6.32, Math.PI / 2, () => { B.cyl(0, 0, 0, 0.3, 0.07, 12, 'oak', { rx: Math.PI / 2 }); B.cyl(0, 0, 0.02, 0.24, 0.06, 12, 'paper', { rx: Math.PI / 2 }); B.box(0, 0, 0.085, 0.04, 0.17, 0.012, 'ink', { bot: true }); B.box(0.05, -0.02, 0.085, 0.13, 0.035, 0.012, 'brick', { bot: true }); }));
    add('cabinet', { tall: 1, box: [0, 0, 1, 1, 1.35] }, B => B.at(0.45, 0, 0.5, Math.PI / 2, () => { B.box(0, 0, 0, 0.8, 1.05, 0.72, 'slate', { b: 0.02 }); for (let i = 0; i < 3; i++) { B.box(0, 0.05 + i * 0.33, 0.365, 0.72, 0.3, 0.03, 'mist'); B.box(0, 0.22 + i * 0.33, 0.39, 0.22, 0.04, 0.03, 'ink'); } B.box(-0.05, 1.05, -0.04, 0.5, 0.24, 0.42, 'oak', { ry: 0.1, t: 'sand' }); B.box(-0.02, 1.29, -0.03, 0.3, 0.05, 0.22, 'brick', { ry: -0.2 }); }));
    add('coffee', { tall: 1, box: [0, 2, 1, 3, 1.4] }, B => B.at(0.45, 0, 2.5, Math.PI / 2, () => { B.box(0, 0, 0, 0.86, 0.72, 0.7, 'chestnut'); B.box(0, 0.72, 0, 0.92, 0.07, 0.78, 'oak', { b: 0.02 }); for (const s of [-1, 1]) { B.box(s * 0.21, 0.08, 0.355, 0.38, 0.56, 0.02, 'oak'); B.box(s * 0.06, 0.36, 0.375, 0.04, 0.09, 0.03, 'gold'); }
      B.box(-0.08, 0.79, -0.08, 0.56, 0.56, 0.42, 'brick', { b: 0.04, bot: true }); B.box(-0.08, 0.86, 0.12, 0.4, 0.26, 0.04, 'umber'); B.box(-0.08, 0.79, 0.16, 0.44, 0.05, 0.2, 'slate'); B.box(-0.08, 1.05, 0.17, 0.12, 0.07, 0.12, 'mist', { bot: true }); mug(B, -0.08, 0.84, 0.17, 'paper'); B.cyl(-0.08, 1.35, -0.08, 0.16, 0.14, 8, 'slate', { r2: 0.19, t: 'umber' }); mug(B, 0.33, 0.79, 0.12, 'gold'); mug(B, 0.33, 0.79, -0.12, 'teal'); B.with({ glow: 0.5 }, () => B.box(0.12, 1.18, 0.135, 0.05, 0.05, 0.02, 'gold')); }));
    add('cooler', { tall: 1, box: [5, 0, 6, 1, 1.4] }, B => B.at(5.55, 0, 0.45, -Math.PI / 2, () => { B.box(0, 0, 0, 0.5, 0.86, 0.46, 'paper', { b: 0.03 }); B.box(0, 0.52, 0.235, 0.34, 0.2, 0.02, 'slate'); B.box(-0.08, 0.6, 0.27, 0.05, 0.06, 0.06, 'blue'); B.box(0.08, 0.6, 0.27, 0.05, 0.06, 0.06, 'brick'); B.box(0, 0.44, 0.27, 0.34, 0.03, 0.1, 'mist'); B.turn(0, 0.86, 0, [[0, 0.1], [0.06, 0.2], [0.4, 0.2], [0.46, 0.14]], 8, 'sky', { t: 'blue' }); B.turn(0, 0.9, 0, [[0.1, 0.206], [0.16, 0.206]], 8, 'blue', {}); }));
    add('plant-trade', { tall: 1, box: [5, 1, 6, 2, 1.2] }, B => plant(B, 5.55, 1.5, 1.05));
    add('posts', {}, B => { for (const x of [0.07, 1.06]) { B.cyl(x, 0, 6, 0.1, 0.03, 8, 'gold'); B.cyl(x, 0, 6, 0.035, 0.5, 6, 'gold'); B.ball(x, 0.52, 6, 0.065, 'gold'); } });
    add('rug-roll', { until: 'desk2' }, B => B.at(0.2, 0.13, 8.8, 0, () => { B.cyl(0, 0, 0, 0.13, 1.9, 8, 'plum', { rx: -Math.PI / 2, t: 'blush' }); for (const q of [0.4, 1.4]) B.cyl(0, 0, -q, 0.14, 0.07, 8, 'cream', { rx: -Math.PI / 2 }); }));
    add('rug', { step: 'desk2', pivot: [4.4, 0, 4.1] }, B => { B.box(4.45, 0, 4.1, 2.6, 0.016, 3.0, 'plum'); B.box(4.45, 0.016, 4.1, 2.3, 0.004, 2.7, 'blush'); B.box(4.45, 0.02, 4.1, 2.2, 0.004, 2.6, 'plum'); B.box(4.45, 0.024, 4.1, 0.9, 0.004, 0.9, 'blush', { ry: Math.PI / 4 }); B.box(4.45, 0.028, 4.1, 0.74, 0.004, 0.74, 'plum', { ry: Math.PI / 4 }); });

    // Day one: what is still packed
    add('dust', { until: 'office' }, B => B.at(10, 0, 1.5, 0.03, () => {
      const R = (y, w, d, n) => { const p = []; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = 1 / Math.pow(Math.pow(Math.abs(c), 6) + Math.pow(Math.abs(s), 6), 1 / 6), f = 1 + n * (i % 2 ? 1 : -0.4) * (0.6 + hash(i * 3) * 0.6); p.push([c * k * w / 2 * f, y, s * k * d / 2 * f]); } return p; };
      B.loft([R(0.02, 2.0, 1.0, 0.055), R(0.4, 1.9, 0.92, 0.035), R(0.74, 1.8, 0.82, 0.008), R(0.79, 1.7, 0.72, 0)], 'paper', 'paper'); B.at(-0.4, 0, -0.08, 0, () => B.loft([R(0.76, 1.05, 0.5, 0.02), R(1.02, 0.72, 0.3, 0.03), R(1.22, 0.6, 0.16, 0)], 'paper', 'paper')); B.at(0.52, 0, 0.05, 0, () => B.loft([R(0.76, 0.5, 0.42, 0.02), R(0.93, 0.26, 0.2, 0)], 'paper', 'paper')); }));
    add('ladder', { until: 'office', tall: 1, box: [11, 2, 12, 3, 1.5] }, B => B.at(11.5, 0, 2.6, 0.5, () => { for (const s of [-1, 1]) { B.bar([s * 0.26, 0, 0.3], [s * 0.18, 1.4, 0.02], 0.06, 'oak'); B.bar([s * 0.26, 0, -0.34], [s * 0.18, 1.4, -0.02], 0.05, 'chestnut'); } for (let i = 0; i < 4; i++) B.box(0, 0.25 + i * 0.3, 0.25 - i * 0.06, 0.48 - i * 0.03, 0.05, 0.11, 'sand', { bot: true }); B.box(0, 1.38, 0, 0.46, 0.06, 0.18, 'oak', { bot: true }); }));
    add('paint', { until: 'office' }, B => { const tin = (x, z, c) => { B.cyl(x, 0, z, 0.13, 0.24, 8, 'mist', { t: c }); }; tin(10.75, 3.3, 'pine'); tin(10.45, 3.45, 'cream'); B.box(10.7, 0.0, 3.62, 0.09, 0.03, 0.3, 'oak', { ry: 1.1 }); B.disc(10.42, 0.008, 3.1, 0.12, 8, 'pine'); });
    add('studs', { until: 'office' }, B => { const p = (x, z) => B.box(x, 0, z, 0.1, 2.1, 0.1, 'oak'); for (const z of [0.1, 1.95, 3.05, 4]) p(7, z); for (const x of [8.7, 10.4, 11.93]) p(x, 4); B.box(7, 2.1, 2.05, 0.12, 0.09, 4.0, 'oak', { bot: true }); B.box(9.5, 2.1, 4, 5.1, 0.09, 0.12, 'oak', { bot: true }); B.box(7, 0, 1.0, 0.12, 0.07, 1.8, 'oak'); B.box(9.5, 0, 4, 4.9, 0.07, 0.12, 'oak'); });
    add('tape', { until: 'meeting' }, B => { const t = (x, z, l, r) => B.box(x, 0, z, l, 0.008, 0.07, 'gold', { ry: r }); for (let x = 7.4; x < 11.9; x += 0.72) { t(x, 5.15, 0.52, (hash(Math.round(x * 9)) - 0.5) * 0.06); t(x, 7.85, 0.52, (hash(Math.round(x * 7)) - 0.5) * 0.06); } for (let z = 5.5; z < 7.8; z += 0.72) { t(11.8, z, 0.5, Math.PI / 2); if (z < 6 || z > 6.8) t(7.15, z, 0.5, Math.PI / 2); }
      for (let x = 8.3; x < 10.8; x += 0.7) { t(x, 6.05, 0.46, 0); t(x, 6.95, 0.46, 0); } t(8.02, 6.5, 0.6, Math.PI / 2); t(10.98, 6.5, 0.6, Math.PI / 2); t(9.5, 6.5, 0.6, Math.PI / 4); t(9.5, 6.5, 0.6, -Math.PI / 4); B.cyl(11.3, 0, 7.4, 0.11, 0.07, 12, 'gold', { t: 'cream' }); });
    add('boxes-front', { until: 'bram' }, B => { crate(B, 3.55, 9.5, 0.86, 0.72, 0.74, 0.05); crate(B, 4.45, 9.55, 0.74, 0.5, 0.7, -0.12); crate(B, 4.42, 9.5, 0.01, 0.01, 0.01, 0); B.at(4.4, 0.5, 9.5, 0.3, () => crate(B, 0, 0, 0.5, 0.36, 0.46, 0)); // and the bell
      B.cyl(3.5, 0.725, 9.68, 0.1, 0.025, 8, 'walnut'); B.turn(3.5, 0.75, 9.68, [[0, 0.085], [0.05, 0.07], [0.08, 0.03]], 8, 'gold'); B.ball(3.5, 0.845, 9.68, 0.018, 'gold'); crate(B, 1.6, 11.45, 0.8, 0.6, 0.66, 0.2); B.at(1.55, 0.6, 11.45, -0.15, () => crate(B, 0, 0, 0.56, 0.4, 0.5, 0)); crate(B, 2.45, 11.5, 0.6, 0.42, 0.6, -0.1); });
    add('kettle-crate', { until: 'posy' }, B => { B.at(7.5, 0, 9.5, 0.08, () => { for (let i = 0; i < 4; i++) B.box(0, 0.02 + i * 0.145, 0, 0.74, 0.11, 0.6, 'chestnut', { t: 'oak' }); B.box(0, 0.58, 0, 0.8, 0.04, 0.66, 'oak'); for (const s of [-1, 1]) B.box(s * 0.3, 0, 0.31, 0.09, 0.58, 0.03, 'oak'); kettle(B, -0.08, 0.62, 0); mug(B, 0.24, 0.62, 0.12, 'paper'); }); });
    add('server-box', { until: 'idris' }, B => { B.box(11.55, 0, 10.5, 0.42, 0.2, 0.5, 'ink', { b: 0.02 }); for (let i = 0; i < 3; i++) B.box(11.335, 0.05 + i * 0.045, 10.5, 0.01, 0.02, 0.34, 'slate'); B.with({ tint: TINT.blink }, () => B.box(11.335, 0.12, 10.67, 0.02, 0.05, 0.05, 'mint')); B.box(11.86, 0.02, 10.5, 0.16, 0.03, 0.03, 'ink'); B.box(11.95, 0.02, 9.9, 0.03, 0.03, 1.2, 'ink'); });

    // Bram, $12k: reception
    add('front', { step: 'bram', pivot: [4, 0, 9.5] }, B => B.at(4, 0, 9.5, Math.PI, () => { B.box(0, 0, -0.1, 1.84, 0.69, 0.56, 'chestnut'); for (let i = 0; i < 6; i++) B.box(-0.75 + i * 0.3, 0.08, -0.385, 0.22, 0.52, 0.02, 'oak'); B.box(0, 0.67, -0.02, 1.96, 0.09, 0.86, 'oak', { b: 0.03, bot: true }); B.box(0, 0.76, -0.32, 1.96, 0.07, 0.24, 'oak', { b: 0.02 }); B.box(0, 0, -0.385, 1.86, 0.09, 0.02, 'walnut'); monitor(B, -0.36, 0.76, -0.02, 5, 0.25, 0.56);
      B.turn(-0.75, 0.83, -0.32, [[0, 0.085], [0.05, 0.07], [0.08, 0.03]], 8, 'gold'); B.box(0.3, 0.76, 0.2, 0.42, 0.03, 0.28, 'pine', { ry: 0.08, t: 'paper' }); B.at(0.82, 0.76, 0.1, -0.2, () => { B.box(0, 0, 0, 0.2, 0.08, 0.24, 'ink', { td: 0.16 }); B.box(0, 0.09, -0.02, 0.28, 0.05, 0.08, 'brick', { bot: true }); }); papers(B, -0.8, 0.76, 0.2, 4, 0.1); B.at(0.62, 0.83, -0.32, Math.PI, () => vase(B)); }));
    add('sofa', { step: 'bram', pivot: [2, 0, 11.5] }, B => B.at(2, 0, 11.5, Math.PI, () => sofa(B, 'brick')));
    add('mat', { step: 'bram', pivot: [0.7, 0, 9.5] }, B => { B.box(0.72, 0, 9.5, 1.1, 0.025, 1.3, 'brick'); B.box(0.72, 0.025, 9.5, 0.9, 0.004, 1.1, 'coral'); B.box(0.72, 0.029, 9.5, 0.84, 0.004, 1.04, 'brick'); });
    add('umbrellas', { step: 'bram', pivot: [0.4, 0, 10.6] }, B => { B.cyl(0.38, 0, 10.6, 0.17, 0.46, 8, 'slate', { r2: 0.2, t: 'umber' }); B.bar([0.36, 0.2, 10.6], [0.24, 0.86, 10.5], 0.07, 'plum'); B.bar([0.42, 0.2, 10.62], [0.5, 0.82, 10.72], 0.07, 'teal'); B.box(0.24, 0.86, 10.5, 0.05, 0.09, 0.05, 'oak'); B.box(0.5, 0.82, 10.72, 0.05, 0.09, 0.05, 'oak'); });

    // Posy, $15k: kitchen
    add('counter', { step: 'posy', pivot: [8, 0, 9.4] }, B => B.at(8, 0, 9.4, 0, () => { B.box(0, 0, 0, 1.9, 0.76, 0.66, 'teal'); B.box(0, 0.76, 0, 1.98, 0.08, 0.76, 'paper', { b: 0.02 }); for (let i = 0; i < 4; i++) { B.box(-0.7 + i * 0.467, 0.1, 0.335, 0.41, 0.58, 0.02, 'teal', {}); B.box(-0.7 + i * 0.467, 0.56, 0.352, 0.16, 0.04, 0.03, 'gold'); } B.box(0, 0, 0.32, 1.9, 0.07, 0.04, 'ink');
      kettle(B, -0.62, 0.84, 0.02); for (let i = 0; i < 4; i++) mug(B, -0.25 + i * 0.16, 0.84, -0.12 + (i % 2) * 0.12, ['brick', 'gold', 'blue', 'paper'][i]); B.box(0.62, 0.842, 0.02, 0.5, 0.006, 0.4, 'slate'); B.box(0.62, 0.84, -0.26, 0.05, 0.24, 0.05, 'mist'); B.box(0.62, 1.05, -0.19, 0.05, 0.04, 0.18, 'mist', { bot: true }); B.cyl(0.24, 0.84, 0.18, 0.12, 0.05, 8, 'cream', { r2: 0.16 }); for (let i = 0; i < 3; i++) B.ball(0.2 + i * 0.05, 0.93, 0.16 + (i % 2) * 0.05, 0.05, i === 1 ? 'orange' : 'leaf'); }));
    add('fridge', { step: 'posy', tall: 1, box: [9, 9, 10, 10, 1.45], pivot: [9.5, 0, 9.4] }, B => B.at(9.5, 0, 9.42, 0, () => { B.box(0, 0, 0, 0.82, 1.42, 0.7, 'paper', { b: 0.04 }); B.box(0, 0.9, 0.35, 0.76, 0.03, 0.02, 'mist'); B.box(-0.3, 0.62, 0.38, 0.05, 0.22, 0.05, 'slate', { bot: true }); B.box(-0.3, 1.0, 0.38, 0.05, 0.2, 0.05, 'slate', { bot: true }); B.box(0.12, 1.02, 0.36, 0.16, 0.2, 0.01, 'gold', { rz: 0.09 }); B.box(0.26, 0.6, 0.36, 0.13, 0.15, 0.01, 'coral', { rz: -0.1 }); B.box(0.1, 1.42, -0.1, 0.4, 0.14, 0.3, 'oak', { t: 'umber', ry: 0.1 }); }));
    add('table', { step: 'posy', pivot: [7.5, 0, 11.5] }, B => { B.at(7.5, 0, 11.5, 0, () => { B.cyl(0, 0, 0, 0.26, 0.05, 8, 'walnut'); B.cyl(0, 0.05, 0, 0.06, 0.6, 6, 'walnut'); B.cyl(0, 0.64, 0, 0.46, 0.08, 12, 'oak', { b: 0.03, bot: true }); vase(B, 0.05, 0.72, -0.1); B.cyl(-0.16, 0.72, 0.14, 0.12, 0.025, 8, 'paper', { r2: 0.14 }); B.ball(-0.16, 0.77, 0.14, 0.06, 'chestnut', { sy: 0.7 }); }); for (const x of [6.55, 8.45]) B.at(x, 0, 11.5, 0.3, () => stool(B, 'orange')); });

    // Mabel, $20k
    add('ledgerdesk', { step: 'mabel', tall: 1, box: [6, 0, 7, 1, 1.25], pivot: [6.5, 0, 0.5] }, B => B.at(6.5, 0, 0.45, 0, () => { B.box(0, 0, -0.06, 0.8, 0.75, 0.46, 'walnut'); B.box(-0.2, 0.1, 0.175, 0.34, 0.58, 0.02, 'chestnut'); B.box(0.2, 0.1, 0.175, 0.34, 0.58, 0.02, 'chestnut'); B.box(0, 0.75, 0, 0.94, 0.07, 0.66, 'chestnut', { b: 0.02, bot: true }); B.box(0.04, 0.82, 0.08, 0.5, 0.05, 0.34, 'pine', { t: 'paper', rx: 0.12 }); B.box(0.04, 0.875, 0.07, 0.02, 0.012, 0.32, 'mist', { rx: 0.12 }); mug(B, -0.36, 0.82, 0.12, 'plum'); B.box(0.36, 0.82, -0.12, 0.16, 0.12, 0.2, 'ink', { td: 0.1 }); B.at(-0.3, 0.82, -0.18, 0.3, () => lampDesk(B, 0, 0, 0, 'gold')); }));
    add('shelf', { step: 'mabel', sink: 2, pivot: [6.1, 1.6, 0] }, B => { B.box(6.2, 1.62, 0.14, 1.5, 0.06, 0.28, 'oak', { bot: true }); B.box(6.2, 2.1, 0.14, 1.5, 0.06, 0.28, 'oak', { bot: true }); for (let i = 0; i < 12; i++) B.box(5.54 + i * 0.105, 1.68, 0.14, 0.09, 0.32, 0.2, i % 4 === 3 ? 'gold' : i % 2 ? 'pine' : 'brick'); books(B, 5.6, 2.16, 0.14, 0.7, 0.18, 91, 0.3); B.box(6.65, 2.16, 0.14, 0.32, 0.22, 0.22, 'plum', { t: 'blush' }); });

    // $25k: my office
    const glass = (name, step, fade, x0, z0, x1, z1) => { const own = /^hq/.test(step); if (!own) paneOf(name, { step, until: 'hq1' }, ['pine', 'oak'], x0, z0, x1, z1); paneOf(name + '-pro', own ? { step } : { step, and: 'hq1' }, ['navy', 'granite'], x0, z0, x1, z1); };
    const paneOf = (name, more, [low, rail], x0, z0, x1, z1) => add(name, { tall: 1, screen: 1, ...more, box: [Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, 2.0], pivot: [(x0 + x1) / 2, 0, (z0 + z1) / 2] }, B => {
      const al = x0 === x1, L = al ? z1 - z0 : x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, bx = (y, w, h, t, c, u, o) => al ? B.box(cx, y, cz + (u || 0), t, h, w, c, o) : B.box(cx + (u || 0), y, cz, w, h, t, c, o);
      bx(0, L, 0.86, 0.1, low); bx(0.86, L, 0.06, 0.16, rail); bx(2.02, L, 0.08, 0.12, rail, 0, { bot: true }); const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) bx(0, 0.09, 2.04, 0.12, rail, -L / 2 + 0.045 + (L - 0.09) * i / n);
      B.with({ layer: 'clear', alpha: 0.16 }, () => al ? B.quad([cx, 0.92, z1], [cx, 0.92, z0], [cx, 2.02, z0], [cx, 2.02, z1], 'sky') : B.quad([x0, 0.92, cz], [x1, 0.92, cz], [x1, 2.02, cz], [x0, 2.02, cz], 'sky')); });
    glass('screen-o1', 'office', 0, 7, 0.02, 7, 2); glass('screen-o2', 'office', 0, 7, 3, 7, 4); glass('screen-o3', 'office', 0, 7, 4, 11.98, 4);
    add('bigdesk', { step: 'office', pivot: [10, 0, 1.5] }, B => { B.at(10, 0, 1.55, 0, () => { B.box(0, 0.66, 0, 2.0, 0.1, 0.86, 'walnut', { b: 0.03, bot: true }); B.box(0, 0.05, 0.3, 1.7, 0.6, 0.08, 'chestnut'); for (const s of [-1, 1]) { B.box(s * 0.83, 0, 0, 0.28, 0.66, 0.72, 'chestnut'); for (let i = 0; i < 2; i++) B.box(s * 0.83, 0.16 + i * 0.26, -0.37, 0.12, 0.035, 0.03, 'gold'); } B.box(0, 0.24, 0.345, 0.5, 0.2, 0.02, 'gold'); B.box(-0.42, 0.76, 0, 0.66, 0.008, 0.46, 'pine'); papers(B, -0.4, 0.768, 0, 2, 0.1); lampDesk(B, 0.84, 0.76, 0.12, 'gold', 2.6); B.at(0.34, 0.76, 0.1, Math.PI + 0.35, () => monitor(B, 0, 0, 0, 6, 0, 0.62)); B.box(-0.9, 0.76, 0.2, 0.06, 0.2, 0.2, 'gold', { ry: 0.3 }); }); });
    add('bookcase', { step: 'office', tall: 1, box: [7, 0, 8, 1, 2.0], pivot: [7.55, 0, 0.25] }, B => B.at(7.58, 0, 0.2, 0, () => { B.box(0, 0, -0.14, 0.92, 1.9, 0.05, 'walnut'); for (const s of [-1, 1]) B.box(s * 0.44, 0, 0, 0.06, 1.9, 0.36, 'chestnut'); for (let i = 0; i < 5; i++) B.box(0, i * 0.46, 0, 0.88, 0.05, 0.36, 'chestnut', { bot: true }); for (let i = 0; i < 4; i++) if (i !== 2) books(B, -0.4, 0.05 + i * 0.46, 0.02, 0.8, 0.24, 20 + i * 40, 0.36); B.ball(-0.18, 1.11, 0.04, 0.13, 'sky'); B.cyl(-0.18, 0.96, 0.04, 0.09, 0.03, 8, 'gold'); B.box(0.2, 0.97, 0.04, 0.26, 0.26, 0.04, 'gold', { ry: -0.2 }); }));
    add('armchair', { step: 'office', pivot: [8.45, 0, 3.5] }, B => B.at(8.45, 0, 3.4, 2.75, () => armchair(B)));
    add('safe', { step: 'office', pivot: [11.5, 0, 3.5] }, B => B.at(11.5, 0, 3.5, -Math.PI / 2, () => { B.box(0, 0, 0, 0.78, 0.86, 0.74, 'night', { b: 0.04 }); B.box(0, 0.09, 0.37, 0.64, 0.68, 0.04, 'slate'); B.cyl(0.02, 0.46, 0.4, 0.12, 0.06, 8, 'gold', { rx: Math.PI / 2 }); B.box(-0.22, 0.36, 0.41, 0.05, 0.2, 0.06, 'mist', { bot: true }); B.at(0.05, 0.86, 0, 0.3, () => vase(B)); }));
    add('plant-office', { step: 'office', tall: 1, box: [11, 0, 12, 1, 1.3], pivot: [11.5, 0, 0.5] }, B => plant(B, 11.5, 0.5, 1, 1));
    add('rug-office', { step: 'office', pivot: [9.4, 0, 3] }, B => { B.box(9.7, 0, 2.95, 1.9, 0.014, 1.1, 'brick'); B.box(9.7, 0.014, 2.95, 1.66, 0.004, 0.86, 'gold'); B.box(9.7, 0.018, 2.95, 1.58, 0.004, 0.78, 'brick'); });

    // Idris, $35k: servers
    add('racks', { step: 'idris', tall: 1, box: [11, 9, 12, 11, 1.25], pivot: [11.5, 0, 10] }, B => { for (let k = 0; k < 2; k++) B.at(11.5, 0, 9.5 + k, -Math.PI / 2, () => { B.box(0, 0, 0, 0.92, 1.22, 0.8, 'night', { b: 0.03, t: 'slate' }); for (let i = 0; i < 5; i++) { B.box(0, 0.12 + i * 0.21, 0.4, 0.78, 0.17, 0.03, i % 3 === 1 ? 'mist' : 'slate'); for (let j = 0; j < 3; j++) B.with({ glow: 0.6, tint: (i * 5 + j * 3 + k) % 4 === 0 ? TINT.blink : 0 }, () => B.box(-0.3 + j * 0.09, 0.18 + i * 0.21, 0.417, 0.05, 0.05, 0.012, ['mint', 'gold', 'sky'][(i + j + k) % 3])); B.box(0.2, 0.18 + i * 0.21, 0.417, 0.26, 0.05, 0.008, 'ink'); B.box(0, 0.16 + i * 0.21, -0.402, 0.66, 0.07, 0.012, 'ink'); }
        B.box(-0.28, 1.22, 0, 0.1, 0.012, 0.6, k ? 'mint' : 'gold'); if (k) for (let i = 0; i < 4; i++) B.box(-0.465, 0.3 + i * 0.19, 0, 0.012, 0.07, 0.5, 'ink'); }); B.bar([11.5, 1.25, 9.3], [11.5, 1.25, 10.7], 0.08, 'orange'); });
    add('rack-stool', { step: 'idris', pivot: [10.45, 0, 11.45] }, B => B.at(10.45, 0, 11.45, 0, () => stool(B, 'slate')));
    add('parts', { step: 'idris', pivot: [11.5, 0, 11.5] }, B => B.at(11.5, 0, 11.5, -0.1, () => { B.box(0, 0, 0, 0.8, 0.45, 0.66, 'orange', { t: 'umber' }); for (const s of [-1, 1]) B.box(0, 0.3, s * 0.335, 0.8, 0.08, 0.02, 'brick'); B.box(-0.2, 0.36, 0.05, 0.2, 0.24, 0.3, 'slate', { rz: 0.15 }); B.box(0.12, 0.36, -0.08, 0.3, 0.2, 0.16, 'mist', { rz: -0.3 }); B.cyl(0.22, 0.4, 0.18, 0.1, 0.09, 8, 'blue', { t: 'ink' }); }));

    // $50k: meeting room
    glass('screen-m1', 'meeting', 0, 7, 5, 7, 6); glass('screen-m2', 'meeting', 0, 7, 7, 7, 8); glass('screen-m3', 'meeting', 0, 7, 5, 11.98, 5); glass('screen-m4', 'meeting', 0, 7, 8, 11.98, 8);
    add('meeting-table', { step: 'meeting', pivot: [9.5, 0, 6.5] }, B => B.at(9.5, 0, 6.5, 0, () => { B.box(0, 0.66, 0, 2.9, 0.09, 0.86, 'oak', { b: 0.03, bot: true, v: 0.18 }); for (const s of [-1, 1]) B.box(s * 0.9, 0, 0, 0.12, 0.67, 0.6, 'walnut'); B.box(0, 0.24, 0, 1.8, 0.08, 0.08, 'walnut'); papers(B, -0.95, 0.75, -0.2, 2, 0.2); papers(B, 0.95, 0.75, 0.2, 2, 3); mug(B, -0.55, 0.75, 0.2, 'gold'); mug(B, 0.6, 0.75, -0.2, 'brick'); B.at(0, 0.75, 0, 0, () => vase(B)); B.box(0.3, 0.75, 0.12, 0.24, 0.02, 0.17, 'night', { ry: 0.3 }); }));
    [[8.5, 5.6, 0], [10.5, 5.6, 0], [8.5, 7.4, Math.PI], [10.5, 7.4, Math.PI]].forEach((p, i) => add('mchair' + i, { step: 'meeting', pivot: [p[0], 0, p[1]] }, B => B.at(p[0], 0, p[1], p[2], () => meetingChair(B))));
    add('whiteboard', { step: 'meeting', tall: 1, box: [8.6, 5, 10.4, 5.3, 1.9], pivot: [9.5, 0, 5.2] }, B => B.at(9.5, 0, 5.2, 0, () => { for (const s of [-1, 1]) { B.box(s * 0.72, 0, 0, 0.06, 1.84, 0.06, 'slate'); B.box(s * 0.72, 0, 0, 0.07, 0.05, 0.26, 'slate'); } B.box(0, 0.86, 0.01, 1.6, 0.96, 0.05, 'mist', { bot: true }); B.pic(0, 0.9, 0.038, 1.52, 0.88, PIC.white); B.box(0, 0.82, 0.06, 1.2, 0.03, 0.1, 'slate', { bot: true }); B.box(-0.3, 0.85, 0.06, 0.14, 0.03, 0.03, 'brick'); B.box(-0.1, 0.85, 0.06, 0.14, 0.03, 0.03, 'blue'); }));

    // $75k: brass, art, green
    const floorLamp = (name, x, z) => add(name, { step: 'full', until: x > 11 ? 'hq1' : undefined, tall: 1, box: [x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.6], pivot: [x, 0, z] }, B => { B.cyl(x, 0, z, 0.2, 0.04, 8, 'gold'); B.cyl(x, 0.04, z, 0.03, 1.3, 6, 'gold'); B.with({ glow: 0.85 }, () => B.turn(x, 1.24, z, [[0, 0.27], [0.32, 0.16]], 8, 'cream', { bot: true })); pool(B, x, z, 1.15); });
    floorLamp('lamp-a', 11.55, 4.5); floorLamp('lamp-b', 11.55, 8.5); floorLamp('lamp-c', 5.5, 7.4);
    add('sconces', { step: 'full', sink: 1, pivot: [0, 1.7, 3] }, B => { for (const z of [2.03, 3.97, 8.68]) { B.box(0.04, 1.62, z, 0.06, 0.24, 0.1, 'gold', { bot: true }); B.bar([0.05, 1.7, z], [0.2, 1.76, z], 0.035, 'gold'); B.with({ glow: 0.85 }, () => B.turn(0.22, 1.7, z, [[0, 0.13], [0.2, 0.07]], 8, 'cream', { bot: true })); } });
    add('sconce-pools', { step: 'full' }, B => { for (const z of [2.03, 3.97, 8.68]) pool(B, 0.75, z, 0.8); });
    const art = (name, sink, x, y, z, ry, w, h, f) => add(name, { step: 'full', sink, pivot: [x, y + h / 2, z] }, B => B.at(x, y, z, ry, () => { B.box(0, 0, 0.03, w, h, 0.06, 'gold', { bot: true }); B.box(0, 0.05, 0.036, w - 0.1, h - 0.1, 0.06, 'cream', { bot: true }); f(B); }));
    const patch = (B, p, c, z) => { for (let i = 1; i + 1 < p.length; i++) B.tri([p[0][0], p[0][1], z], [p[i][0], p[i][1], z], [p[i + 1][0], p[i + 1][1], z], c); };
    art('art-hills', 2, 5.2, 1.5, 0, 0, 0.62, 0.86, B => { patch(B, [[-0.25, 0.06], [0.25, 0.06], [0.25, 0.8], [-0.25, 0.8]], 'sky', 0.068); patch(B, [[-0.25, 0.06], [0.25, 0.06], [0.25, 0.4], [0.05, 0.52], [-0.25, 0.3]], 'teal', 0.071); patch(B, [[-0.25, 0.06], [0.25, 0.06], [0.25, 0.2], [-0.1, 0.32], [-0.25, 0.24]], 'leaf', 0.074); patch(B, [[0.08, 0.6], [0.18, 0.6], [0.2, 0.68], [0.13, 0.73], [0.06, 0.68]], 'gold', 0.077); });
    art('art-boat', 2, 11.55, 1.5, 0, 0, 0.66, 0.6, B => { patch(B, [[-0.27, 0.06], [0.27, 0.06], [0.27, 0.54], [-0.27, 0.54]], 'blush', 0.068); patch(B, [[-0.27, 0.06], [0.27, 0.06], [0.27, 0.2], [-0.27, 0.2]], 'blue', 0.071); patch(B, [[-0.12, 0.16], [0.12, 0.16], [0.17, 0.24], [-0.17, 0.24]], 'brick', 0.074); patch(B, [[-0.02, 0.26], [0.12, 0.26], [-0.02, 0.48]], 'paper', 0.074); });
    add('plant-door', { step: 'full', tall: 1, box: [0, 11, 1, 12, 1.2], pivot: [0.5, 0, 11.5] }, B => plant(B, 0.48, 11.5, 0.95)); add('plant-recep', { step: 'full', tall: 1, box: [5, 11, 6, 12, 1.4], pivot: [5.45, 0, 11.5] }, B => plant(B, 5.42, 11.5, 1.05, 1)); add('plant-meet', { step: 'full', tall: 1, box: [11, 7, 12, 8, 1.2], pivot: [11.5, 0, 7.5] }, B => plant(B, 11.5, 7.5, 0.9)); add('plant-meet2', { step: 'full', tall: 1, box: [11, 5, 12, 6, 1.2], pivot: [11.5, 0, 5.5] }, B => plant(B, 11.55, 5.5, 0.8, 1));
    add('globe-desk', { step: 'full', pivot: [4.9, 0.75, 1.3] }, B => B.at(4, 0.75, 1.5, 0, () => lampDesk(B, 0.02, 0, 0.0, 'gold', 0.3)));
    // Plaques, one for each goal
    [[5.62, 2.35], [5.62, 1.75], [5.2, 2.6], [6.6, 2.55]].forEach((p, i) => add('plaque' + i, { step: 'plaque' + i, sink: 2, pivot: [4.98 + (i % 2) * 0.32, 2.62, 0.05] }, B => B.at(4.98 + (i % 2) * 0.32, 2.42 + (i > 1 ? 0.27 : 0), 0, 0, () => { B.box(0, 0, 0.03, 0.28, 0.24, 0.06, 'walnut', { bot: true }); B.box(0, 0.03, 0.05, 0.21, 0.18, 0.04, 'gold', { bot: true }); B.box(0, 0.09, 0.074, 0.1, 0.06, 0.012, 'paper', { bot: true }); })));
    institution(add, glass);
    return list;
  }

  // ---- The bigger offices. hq1 opens the empty lot to 18 x 18 tiles, hq2 to 24 x 24 behind stone walls, hq3 raises the walls and brings the brass
  /** The walls of one level. size: tiles a side; H: height. Stone outside and in, a dark base, tall windows, half columns and a cornice. */
  function shell(B, side, size, H, grand) {
    const LEFT = [[1.05, 1.5], [3.0, 1.5], [4.95, 1.5], [7.65, 1.5], [9.5, 1.3, 0, 2.5], [11.35, 1.3], [13.6, 1.5], [16.1, 1.5], [19, 1.5], [21.6, 1.5]], BACK = [[3.05, 3, 3.25], [9.55, 3.2], [15, 3.2, 3.5], [19.6, 1.6], [22.3, 1.6]], top = H - 0.75;
    const holes = (side ? BACK : LEFT).filter(h => h[0] < size && (h[2] === undefined || h[2] < 1 || h[2] < top - 0.5)).map(h => [h[0], h[1], h[2] === undefined ? 0.8 : h[2], h[3] || top]);
    const bx = (u0, u1, y0, y1, th, off, c, t) => { if (u1 - u0 < 0.001 || y1 - y0 < 0.001) return; const m = (u0 + u1) / 2, k = -0.12 + off; side ? B.box(m, y0, k, u1 - u0, y1 - y0, th, c, { t, bot: y0 > 0.1 }) : B.box(k, y0, m, th, y1 - y0, u1 - u0, c, { t, bot: y0 > 0.1 }); };
    let u = side ? 0 : -0.24; const run = (a, b, y0, y1) => { bx(a, b, y0, Math.min(0.75, y1), 0.24, 0, 'navy'); if (y0 < 0.7 && y1 >= 0.75) bx(a, b, 0.72, 0.8, 0.3, 0, 'bronze'); bx(a, b, Math.max(0.75, y0), y1, 0.24, 0, 'marble', y1 === H ? 'stone' : null); };
    for (const h of holes) { const a = h[0] - h[1] / 2, b = h[0] + h[1] / 2; run(u, a, 0, H); if (h[2] > 0) run(a, b, 0, h[2]); run(a, b, h[3], H); u = b; } run(u, size, 0, H);
    for (const h of holes) { const a = h[0] - h[1] / 2, b = h[0] + h[1] / 2, y0 = Math.max(h[2], 0); if (h[2] > 0) bx(a - 0.06, b + 0.06, y0 - 0.06, y0, 0.36, 0, 'stone'); for (const q of [a, b]) bx(q - 0.04, q + 0.04, y0, h[3], 0.28, 0, 'granite'); bx(a, b, h[3] - 0.05, h[3] + 0.04, 0.28, 0, 'granite');
      if (h[2] > 0) { for (let i = 1; i < Math.round(h[1] / 0.75); i++) bx(a + h[1] * i / Math.round(h[1] / 0.75) - 0.02, a + h[1] * i / Math.round(h[1] / 0.75) + 0.02, y0, h[3], 0.07, 0, 'granite'); for (let y = y0 + 1.2; y < h[3] - 0.4; y += 1.2) bx(a, b, y, y + 0.05, 0.07, 0, 'granite'); }
      else { bx(a - 0.28, a - 0.02, 0, h[3], 0.42, 0, 'stone'); bx(b + 0.02, b + 0.28, 0, h[3], 0.42, 0, 'stone'); bx(a - 0.36, b + 0.36, h[3], h[3] + 0.26, 0.5, 0, 'stone'); }
      if (h[2] > 0 || h[3] > 3) B.with({ layer: 'clear', alpha: 0.26 }, () => side ? B.quad([a, y0, -0.12], [b, y0, -0.12], [b, h[3], -0.12], [a, h[3], -0.12], 'glass') : B.quad([-0.12, y0, b], [-0.12, y0, a], [-0.12, h[3], a], [-0.12, h[3], b], 'glass')); }
    for (let i = 0; i + 1 < holes.length; i++) { const m = (holes[i][0] + holes[i][1] / 2 + holes[i + 1][0] - holes[i + 1][1] / 2) / 2; if (!side && m < 12.4 || side && m < 12.2) { bx(m - 0.17, m + 0.17, 0, H - 0.4, 0.1, -0.2, 'stone'); continue; } bx(m - 0.2, m + 0.2, 0, H - 0.35, 0.56, 0, 'stone'); bx(m - 0.26, m + 0.26, H - 0.5, H - 0.35, 0.66, 0, grand ? 'bronze' : 'granite'); bx(m - 0.26, m + 0.26, 0, 0.16, 0.66, 0, 'granite'); }
    bx(side ? 0 : -0.24, size, H - 0.35, H - 0.12, 0.44, 0, 'stone'); bx(side ? 0 : -0.24, size, H - 0.12, H, 0.6, 0, 'marble', 'stone');
    if (!side && size > 20) for (let i = 0; i < 9; i++) { const z = 0.1 + i * 2.95; B.cyl(-0.62, 0, z, 0.24, 0.18, 10, 'granite'); B.cyl(-0.62, 0.18, z, 0.17, H - 1.0, 10, 'marble', { r2: 0.15 }); B.box(-0.62, H - 0.82, z, 0.44, 0.2, 0.44, grand ? 'bronze' : 'stone'); } // the colonnade on the street
    if (!side && size > 20) { B.box(-0.5, H - 0.62, 11.9, 0.9, 0.62, 24.2, 'stone', { t: 'marble', bot: true }); B.quad([-0.96, H, 6.6], [-0.96, H, 12.4], [-0.96, H + 1.1, 9.5], [-0.96, H + 1.1, 9.5], 'marble'); B.quad([-0.1, H, 12.4], [-0.1, H, 6.6], [-0.1, H + 1.1, 9.5], [-0.1, H + 1.1, 9.5], 'stone'); B.quad([-0.96, H, 12.4], [-0.1, H, 12.4], [-0.1, H + 1.1, 9.5], [-0.96, H + 1.1, 9.5], 'stone'); B.quad([-0.1, H, 6.6], [-0.96, H, 6.6], [-0.96, H + 1.1, 9.5], [-0.1, H + 1.1, 9.5], 'stone'); }
    if (!side) B.at(size > 20 ? -0.97 : -0.36, size > 20 ? H - 0.55 : 2.86, 9.5, -Math.PI / 2, () => B.pic(0, 0, 0, size > 20 ? 2.6 : 1.9, size > 20 ? 0.48 : 0.35, PIC.name));
  }
  function institution(add, glass) {
    const tiles = (B, x0, z0, x1, z1, a, b, q) => { for (let x = x0, i = 0; x < x1 - 0.01; x += q, i++) for (let z = z0, j = 0; z < z1 - 0.01; z += q, j++) B.with({ shade: 1 - hash(i * 31 + j * 17) * 0.035 }, () => B.flat(x, z, Math.min(x1, x + q), Math.min(z1, z + q), 0, (i + j) % 2 ? b : a)); };
    const frame = (B, x0, z0, x1, z1, w, y, c) => { B.flat(x0, z0, x1, z0 + w, y, c); B.flat(x0, z1 - w, x1, z1, y, c); B.flat(x0, z0 + w, x0 + w, z1 - w, y, c); B.flat(x1 - w, z0 + w, x1, z1 - w, y, c); };
    const suitChair = (B, x, z, turn, c) => B.at(x, 0, z, turn, () => chair(B, c || 'navy'));
    const execDesk = (B, w, d) => { B.box(0, 0.68, 0, w, 0.08, d, 'walnut', { b: 0.02, bot: true }); B.box(0, 0.06, d / 2 - 0.08, w - 0.16, 0.6, 0.05, 'chestnut'); for (const s of [-1, 1]) B.box(s * (w / 2 - 0.16), 0, 0, 0.24, 0.68, d - 0.12, 'chestnut'); B.box(0, 0.66, d / 2 - 0.02, w, 0.03, 0.03, 'bronze', { bot: true }); };
    const column = (B, x, z, h, grand) => { B.box(x, 0, z, 0.72, 0.2, 0.72, 'granite'); B.cyl(x, 0.2, z, 0.27, 0.12, 12, 'stone'); B.cyl(x, 0.32, z, 0.22, h - 0.62, 12, 'marble', { r2: 0.19 }); B.cyl(x, h - 0.3, z, 0.2, 0.12, 12, grand ? 'bronze' : 'stone', { r2: 0.29, bot: true }); B.box(x, h - 0.18, z, 0.66, 0.18, 0.66, 'stone', { bot: true, t: 'marble' }); };
    const tub = (B, x, z) => { B.box(x, 0, z, 0.62, 0.5, 0.62, 'navy', { t: 'umber' }); B.box(x, 0.42, z, 0.68, 0.08, 0.68, 'bronze', { t: 'umber' }); B.ball(x, 0.86, z, 0.36, 'leaf', { fine: true, rough: 0.2, seed: Math.round(x * 3 + z) }); };
    [['hq1', 18, 4.2, 'hq2'], ['hq2', 24, 5.4, 'hq3'], ['hq3', 24, 6.8]].forEach(([step, size, H, until], n) => {
      add('shell-left-' + step, { step, until, sink: 1, still: 1 }, B => shell(B, 0, size, H, n === 2)); add('shell-back-' + step, { step, until, sink: 2, still: 1 }, B => shell(B, 1, size, H, n === 2));
      if (n < 2) add('sill-' + step, { step, until, still: 1 }, B => { B.flat(-0.2, -0.2, size + 0.1, size + 0.1, -0.03, 'stone'); for (const f of [0, 1]) { const b = (u, w, h, d, c, t) => f ? B.box(u, -0.06, size + 0.12, w, h, d, c, { t }) : B.box(size + 0.12, -0.06, u, d, h, w, c, { t }); b(size / 2 + 0.02, size + 0.48, 0.36, 0.26, 'stone', 'marble'); } });
    });
    // Floors: marble where people walk, carpet where they work
    add('floor-hq1', { step: 'hq1', still: 1 }, B => { tiles(B, 6, 0, 7, 8, 'marble', 'vein', 1); tiles(B, 0, 6, 6, 12, 'marble', 'vein', 1); tiles(B, 7, 4, 12, 5, 'marble', 'vein', 1); tiles(B, 6, 8, 12, 9, 'marble', 'vein', 1); B.flat(0, 0, 6, 6, 0, 'carpet'); frame(B, 0.1, 0.1, 5.9, 5.9, 0.08, 0.005, 'bronze');
      tiles(B, 12, 0, 13, 12, 'marble', 'vein', 1); B.flat(13, 0, 18, 12, 0, 'carpet'); frame(B, 13.1, 0.1, 17.9, 11.9, 0.08, 0.005, 'bronze'); tiles(B, 0, 12, 18, 13, 'marble', 'vein', 1); B.flat(0, 13, 12, 18, 0, 'carpet'); frame(B, 0.1, 13.1, 11.9, 17.9, 0.08, 0.005, 'bronze'); B.flat(12, 13, 18, 18, 0, 'granite'); });
    // The trading hall
    for (let r = 0; r < 3; r++) add('bank' + r, { step: 'hq1', pivot: [15, 0, 2.5 + r * 3] }, B => { for (const [x, m] of [[14, 0], [16, 3]]) B.at(x, 0, 2.5 + r * 3, 0, () => { B.box(0, 0.66, 0, 1.96, 0.07, 0.8, 'mist', { bot: true, b: 0.02 }); for (const s of [-1, 1]) B.box(s * 0.92, 0, 0, 0.06, 0.66, 0.7, 'granite'); B.box(0, 0.2, -0.34, 1.86, 0.44, 0.04, 'navy'); monitor(B, -0.42, 0.73, -0.16, (m + r) % 7, 0.1, 0.72); monitor(B, 0.4, 0.73, -0.16, (m + r + 2) % 7, -0.1, 0.72); keyboard(B, -0.36, 0.73, 0.2); if ((r + m) % 2) papers(B, 0.6, 0.73, 0.18, 3, 0.1); else mug(B, 0.62, 0.73, 0.16, 'paper'); }); for (const x of [14, 16]) suitChair(B, x, 3.62 + r * 3, Math.PI); });
    add('hall-board', { step: 'hq1', sink: 2 }, B => { B.box(15.5, 1.05, 0.05, 4.5, 1.9, 0.1, 'granite', { bot: true }); B.pic(15.5, 1.12, 0.106, 4.36, 1.76, PIC.board); });
    add('hall-plant', { step: 'hq1' }, B => { tub(B, 17.5, 11.5); tub(B, 13.5, 11.5); });
    // Client advisory: three private desks
    for (let k = 0; k < 3; k++) add('booth' + k, { step: 'hq1', pivot: [2 + k * 4, 0, 15.5] }, B => { const x = 2 + k * 4; B.at(x, 0, 15.5, 0, () => { execDesk(B, 1.9, 0.86); B.at(-0.55, 0.76, 0.02, Math.PI + 0.3, () => monitor(B, 0, 0, 0, 5, 0, 0.56)); B.box(0.3, 0.76, 0.1, 0.36, 0.015, 0.28, 'navy', { ry: 0.1, t: 'paper' }); lampDesk(B, 0.78, 0.76, -0.2, 'bronze', 2.6); }); suitChair(B, x, 14.46, 0); for (const s of [-1, 1]) suitChair(B, x + s * 0.5, 16.62, Math.PI, 'granite'); B.box(x, 0.004, 15.6, 2.9, 0.008, 3.3, 'navy'); });
    [4, 8].forEach((x, i) => glass('booth-glass' + i, 'hq1', 0, x, 13.6, x, 17.2));
    add('advice-plants', { step: 'hq1' }, B => { tub(B, 11.4, 13.6); tub(B, 0.6, 17.4); });
    // The newsroom
    add('news-wall', { step: 'hq1', tall: 1, box: [13, 12.8, 17, 13.2, 2.1], pivot: [15, 0, 13] }, B => { B.box(15, 0, 13, 4, 2.05, 0.14, 'navy', { t: 'bronze' }); for (let i = 0; i < 3; i++) { B.box(13.7 + i * 1.3, 0.82, 13.08, 1.2, 0.8, 0.04, 'ink', { bot: true }); B.pic(13.7 + i * 1.3, 0.86, 13.106, 1.12, 0.72, PIC.mon[[2, 5, 6][i]]); } });
    [[14, 'Nora'], [16.2, 'Soren']].forEach(([x], i) => { add('newsdesk' + i, { step: 'hq1', pivot: [x, 0, 15.5] }, B => { B.at(x, 0, 15.5, 0, () => { execDesk(B, 1.7, 0.8); monitor(B, -0.3, 0.76, -0.14, 2 + i, 0.05, 0.7); keyboard(B, -0.3, 0.76, 0.2); papers(B, 0.5, 0.76, 0.1, 6, 0.1); }); suitChair(B, x, 16.62, Math.PI, 'bronze'); }); });
    // The headquarters: boardroom, vault and lobby
    add('floor-hq2', { step: 'hq2', still: 1 }, B => { tiles(B, 18, 0, 19, 18, 'marble', 'vein', 1); B.flat(19, 0, 24, 9, 0, 'navy'); frame(B, 19.15, 0.15, 23.85, 8.85, 0.08, 0.005, 'bronze'); tiles(B, 19, 9, 24, 18, 'granite', 'stone', 1); tiles(B, 0, 18, 24, 24, 'marble', 'vein', 2); frame(B, 0.3, 18.3, 23.7, 23.7, 0.14, 0.005, 'navy'); });
    [[19, 0.02, 19, 3], [19, 5, 19, 9], [19, 9, 23.98, 9]].forEach((q, i) => glass('board-glass' + i, 'hq2', 0, ...q));
    add('board-table', { step: 'hq2', pivot: [21.5, 0, 4.7] }, B => { B.box(21.5, 0.66, 4.7, 1.5, 0.1, 5.2, 'walnut', { b: 0.03, v: 0.3, bot: true }); for (const z of [3, 6.4]) B.box(21.5, 0, z, 0.7, 0.66, 0.5, 'chestnut'); B.box(21.5, 0.762, 4.7, 0.5, 0.006, 4.4, 'navy'); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { suitChair(B, 21.5 + s * 1.2, 2.9 + i * 1.2, -s * Math.PI / 2, 'umber'); papers(B, 21.5 + s * 0.5, 0.76, 2.9 + i * 1.2, 1, 1.5); } });
    add('board-screen', { step: 'hq2', sink: 2 }, B => { B.box(21, 0.95, 0.06, 1.1, 0.9, 0.08, 'ink', { bot: true }); B.pic(21, 1, 0.106, 1.0, 0.8, PIC.white); });
    add('vault', { step: 'hq2', tall: 1, box: [19.6, 10, 23.4, 11.6, 2.5], pivot: [21.5, 0, 11] }, B => { B.box(21.5, 0, 10.8, 3.8, 2.5, 1.5, 'granite', { b: 0.06, t: 'slate' }); B.box(21.5, 0, 11.56, 2.6, 2.3, 0.06, 'slate'); B.cyl(21.5, 1.16, 11.56, 1.02, 0.18, 24, 'mist', { rx: Math.PI / 2, b: 0.04 }); B.cyl(21.5, 1.16, 11.7, 0.72, 0.08, 24, 'vein', { rx: Math.PI / 2 }); B.cyl(21.5, 1.16, 11.76, 0.14, 0.16, 12, 'bronze', { rx: Math.PI / 2 }); for (let i = 0; i < 3; i++) B.at(21.5, 1.16, 11.86, 0, () => B.box(0, -0.42, 0, 0.06, 0.84, 0.05, 'bronze', { bot: true }), 0, i * Math.PI / 3); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; B.cyl(21.5 + Math.cos(a) * 0.86, 1.16 + Math.sin(a) * 0.86, 11.72, 0.06, 0.06, 8, 'granite', { rx: Math.PI / 2 }); } });
    add('vault-rail', { step: 'hq2' }, B => { for (const x of [19.8, 20.9, 22.1, 23.2]) { B.cyl(x, 0, 13.3, 0.13, 0.04, 10, 'bronze'); B.cyl(x, 0.04, 13.3, 0.03, 0.66, 8, 'bronze'); B.ball(x, 0.74, 13.3, 0.06, 'bronze'); } B.box(20.35, 0.56, 13.3, 1.1, 0.05, 0.05, 'navy', { bot: true }); B.box(22.65, 0.56, 13.3, 1.1, 0.05, 0.05, 'navy', { bot: true }); });
    add('library', { step: 'hq2', tall: 1, box: [19.5, 16.6, 23.6, 17.2, 2.1], pivot: [21.5, 0, 17] }, B => { for (let k = 0; k < 4; k++) B.at(20 + k, 0, 16.9, 0, () => { B.box(0, 0, -0.14, 0.98, 2, 0.05, 'umber'); for (const s of [-1, 1]) B.box(s * 0.47, 0, 0, 0.05, 2, 0.36, 'walnut'); for (let i = 0; i < 5; i++) B.box(0, i * 0.49, 0, 0.94, 0.05, 0.36, 'walnut', { bot: true }); for (let i = 0; i < 4; i++) books(B, -0.43, 0.05 + i * 0.49, 0.02, 0.86, 0.24, 20 + i * 40 + k * 9, 0.38); }); });
    [[2.5, 18.8], [8, 18.8], [13.5, 18.8], [19, 18.8]].forEach(([x, z], i) => { add('column' + i, { step: 'hq2', until: 'hq3', tall: 1, box: [x - 0.3, z - 0.3, x + 0.3, z + 0.3, 3.2], pivot: [x, 0, z] }, B => column(B, x, z, 3.2)); add('column-tall' + i, { step: 'hq3', tall: 1, box: [x - 0.3, z - 0.3, x + 0.3, z + 0.3, 4.2], pivot: [x, 0, z] }, B => column(B, x, z, 4.2, true)); });
    add('lobby-desk', { step: 'hq2', pivot: [5.5, 0, 20.5] }, B => { B.box(5.5, 0, 20.5, 3.9, 0.86, 0.72, 'navy'); B.box(5.5, 0.86, 20.5, 4.1, 0.08, 0.9, 'marble', { b: 0.02, bot: true }); B.box(5.5, 0.1, 20.88, 3.9, 0.04, 0.03, 'bronze'); B.box(5.5, 0.72, 20.88, 3.9, 0.04, 0.03, 'bronze'); B.at(5.5, 0.3, 20.9, 0, () => B.pic(0, 0, 0, 1.9, 0.35, PIC.name)); for (const x of [4.5, 6.5]) B.at(x, 0.94, 20.4, Math.PI, () => monitor(B, 0, 0, 0, 5, 0, 0.5)); suitChair(B, 4.6, 19.7, 0); });
    add('lobby-seats', { step: 'hq2', pivot: [20, 0, 21] }, B => { B.box(20, 0, 21.3, 4.2, 0.012, 3.2, 'navy'); frame(B, 18.1, 19.9, 21.9, 22.7, 0.08, 0.018, 'bronze'); B.at(20, 0, 20.4, 0, () => sofa2(B)); B.at(20, 0, 22.3, Math.PI, () => sofa2(B)); B.box(20, 0.3, 21.35, 1.2, 0.05, 0.6, 'marble', { bot: true }); for (const s of [-1, 1]) B.box(20 + s * 0.45, 0, 21.35, 0.05, 0.3, 0.5, 'bronze'); });
    add('lobby-tubs', { step: 'hq2' }, B => { for (const [x, z] of [[0.8, 23.2], [10.4, 23.2], [16, 23.2], [23.2, 23.2], [23.3, 19]]) tub(B, x, z); });
    add('tape', { step: 'hq2', sink: 2 }, B => { for (let i = 0; i < 2; i++) { B.box(15 + i * 6.02, 3.02, 0.04, 6, 0.42, 0.08, 'ink', { bot: true }); B.pic(15 + i * 6.02, 3.05, 0.086, 5.94, 0.36, PIC.tick); } });
    // The institution: brass bull, coffers of light, banners
    add('bull', { step: 'hq3', tall: 1, box: [12, 20.3, 14.6, 22.2, 1.9], pivot: [13.2, 0, 21.4] }, B => { B.box(13.2, 0, 21.4, 2.9, 0.16, 1.7, 'granite'); B.box(13.2, 0.16, 21.4, 2.6, 0.34, 1.4, 'navy', { t: 'granite' }); B.at(13.2, 0.5, 21.4, 0, () => { const c = 'bronze'; B.box(-0.15, 0.42, 0, 1.3, 0.56, 0.56, c, { b: 0.12, u: 0.1, v: 0.12, bot: true }); B.box(0.35, 0.5, 0, 0.62, 0.68, 0.62, c, { b: 0.14, u: 0.1, v: 0.14, bot: true }); for (const [x, z, r] of [[-0.62, 0.17, 0.1], [-0.62, -0.17, -0.12], [0.42, 0.2, -0.16], [0.42, -0.2, 0.18]]) { B.box(x, 0, z, 0.17, 0.52, 0.17, c, { rz: r, tw: 0.24, td: 0.22 }); }
      B.box(0.86, 0.46, 0.05, 0.42, 0.38, 0.36, c, { b: 0.08, u: 0.08, rz: -0.35, v: 0.05, bot: true }); B.box(1.06, 0.38, 0.05, 0.2, 0.2, 0.26, 'walnut', { rz: -0.35, bot: true }); for (const s of [-1, 1]) { B.bar([0.8, 0.82, 0.05 + s * 0.16], [0.9, 0.92, 0.05 + s * 0.42], 0.075, 'marble'); B.bar([0.9, 0.92, 0.05 + s * 0.42], [1.08, 1.12, 0.05 + s * 0.42], 0.05, 'marble'); } B.bar([-0.78, 0.85, 0], [-1.05, 1.1, 0.12], 0.05, c); B.bar([-1.05, 1.1, 0.12], [-1.12, 0.82, 0.2], 0.07, c); }); });
    add('banners', { step: 'hq3', sink: 2 }, B => { for (const x of [6.1, 12.35, 18.1]) { B.box(x, 5.1, 0.24, 0.8, 0.05, 0.05, 'bronze', { bot: true }); B.box(x, 3.5, 0.24, 0.66, 1.6, 0.02, 'navy', { bot: true }); B.box(x, 3.62, 0.255, 0.5, 0.05, 0.01, 'bronze', { bot: true }); B.box(x, 4.2, 0.255, 0.3, 0.3, 0.01, 'bronze', { rz: Math.PI / 4, bot: true }); } });
    add('big-name', { step: 'hq3', sink: 2 }, B => { B.box(9.55, 5.95, 0.02, 0, 0, 0, 'navy'); B.pic(21, 3.9, 0.12, 4.6, 0.85, PIC.name); });
    // Outside, on the lot
    const rim = (B, n, w, f) => { f((u0, u1, a, b, y0, h, c, t) => { B.box((u0 + u1) / 2, y0, n + (a + b) / 2, u1 - u0, h, b - a, c, { t }); B.box(n + (a + b) / 2, y0, (u0 + u1) / 2, b - a, h, u1 - u0, c, { t }); }); };
    const hedge = (B, x, z, l, along) => B.box(x, -0.06, z, along ? 0.42 : l, 0.44, along ? l : 0.42, 'pine', { b: 0.06, t: 'leaf' });
    add('grounds-1', { step: 'hq1', until: 'hq2', out: 1, still: 1 }, B => { B.flat(18.2, -0.2, 19.5, 19.5, -0.045, 'stone'); B.flat(-0.2, 18.2, 18.2, 19.5, -0.045, 'stone'); for (let i = 0; i < 6; i++) { hedge(B, 19.8, 1.6 + i * 3.1, 2.5, true); hedge(B, 1.6 + i * 3.1, 19.8, 2.5, false); } });
    for (const [step, until] of [['hq2', 'hq3'], ['hq3']]) add('grounds-' + step, { step, until, out: 1, still: 1 }, B => { const big = step === 'hq3'; B.flat(24, -0.2, 26.2, 26.2, -0.045, 'stone'); B.flat(-0.2, 24, 24, 26.2, -0.045, 'stone'); for (let i = 0; i < 12; i++) { B.flat(24.1, 0.1 + i * 2.15, 26.1, 0.13 + i * 2.15, -0.04, 'granite'); B.flat(0.1 + i * 2.15, 24.1, 0.13 + i * 2.15, 26.1, -0.04, 'granite'); }
      for (let i = 0; i < 7; i++) { if (i !== 3) { hedge(B, 26.5, 1.9 + i * 3.3, 2.7, true); hedge(B, 1.9 + i * 3.3, 26.5, 2.7, false); } }
      if (big) for (const [x, z] of [[25.6, 21.4], [25.6, 23.5], [23.5, 25.6], [21.4, 25.6]]) { B.cyl(x, -0.06, z, 0.16, 0.12, 8, 'granite'); B.cyl(x, 0.06, z, 0.045, 4.4, 8, 'mist'); B.ball(x, 4.52, z, 0.09, 'bronze'); B.at(x, 3.3, z, -0.2, () => { B.box(0.62, 0, 0, 1.15, 0.9, 0.03, 'navy', { bot: true }); B.box(0.62, 0.35, 0, 1.15, 0.18, 0.045, 'bronze', { bot: true }); }); }
      B.at(25.4, -0.06, 25.4, Math.PI / 4, () => { B.box(0, 0, 0, 3.0, 0.2, 0.7, 'granite'); B.box(0, 0.2, 0, 2.7, 0.62, 0.4, 'navy', { t: 'bronze' }); B.pic(0, 0.28, 0.206, 2.4, 0.45, PIC.name); }); });
    const rimEdge = (B, n) => { B.flat(-0.2, -0.2, n + 0.1, n + 0.1, -0.03, 'stone'); for (const f of [0, 1]) { const b = (u, w, y, h, d, c, t) => f ? B.box(u, y, n + 0.14, w, h, d, c, { t, bot: y > 0 }) : B.box(n + 0.14, y, u, d, h, w, c, { t, bot: y > 0 }); b(n / 2, n + 0.4, -0.06, 0.2, 0.4, 'granite'); for (let i = 0; i < 40; i++) b(0.3 + i * 0.6, 0.13, 0.14, 0.3, 0.13, 'marble'); b(n / 2, n + 0.4, 0.44, 0.1, 0.3, 'stone', 'marble'); for (let i = 0; i < 7; i++) b(0.1 + i * 3.98, 0.36, -0.06, 0.68, 0.42, 'stone', 'bronze'); } };
    void rim; add('balustrade', { step: 'hq3', still: 1 }, B => rimEdge(B, 24));
    // Before the bigger offices, a first adviser and a first correspondent get plain desks on the old floor
    add('clara-desk', { step: 'clara', until: 'hq1', pivot: [4, 0, 6.5] }, B => { B.at(4, 0, 6.5, 0, () => { execDesk(B, 1.7, 0.7); monitor(B, -0.45, 0.76, -0.1, 5, 0.1, 0.56); keyboard(B, -0.45, 0.76, 0.2); papers(B, 0.45, 0.76, 0, 4, 0.1); }); suitChair(B, 3.55, 7.42, Math.PI); });
    add('nora-desk', { step: 'nora', until: 'hq1', pivot: [2, 0, 5.5] }, B => { B.at(2, 0, 5.5, 0, () => { execDesk(B, 1.7, 0.7); monitor(B, -0.4, 0.76, -0.1, 3, 0.1, 0.56); keyboard(B, -0.4, 0.76, 0.2); papers(B, 0.45, 0.76, 0, 7, 0.1); }); suitChair(B, 1.6, 6.42, Math.PI, 'bronze'); });
  }
  function sofa2(B) { B.box(0, 0.1, 0, 2.3, 0.24, 0.8, 'granite', { b: 0.03, bot: true }); B.box(0, 0.32, -0.3, 2.3, 0.4, 0.2, 'granite', { b: 0.03 }); for (const s of [-1, 1]) { B.box(s * 1.07, 0.1, 0, 0.16, 0.44, 0.8, 'granite', { b: 0.03 }); B.box(s * 0.5, 0.33, 0.06, 0.94, 0.09, 0.52, 'mist', { b: 0.02 }); B.box(s * 0.95, 0, 0, 0.06, 0.1, 0.6, 'bronze'); } }

  const kettle = (B, x, y, z) => { B.turn(x, y, z, [[0, 0.13], [0.05, 0.14], [0.17, 0.09], [0.2, 0.03]], 8, 'mist', { t: 'ink' }); B.bar([x + 0.1, y + 0.07, z], [x + 0.21, y + 0.16, z], 0.04, 'mist'); B.bar([x - 0.1, y + 0.1, z], [x - 0.12, y + 0.23, z], 0.035, 'ink'); B.bar([x - 0.13, y + 0.23, z], [x + 0.05, y + 0.23, z], 0.035, 'ink'); };
  const vase = (B, x, y, z) => B.at(x || 0, y || 0, z || 0, 0, () => { B.turn(0, 0, 0, [[0, 0.045], [0.07, 0.06], [0.14, 0.035]], 6, 'blue', { t: 'umber' }); for (let i = 0; i < 3; i++) B.at(0, 0.12, 0, i * 2.1, () => { B.bar([0, 0, 0], [0.05, 0.14, 0], 0.014, 'leaf'); B.ball(0.05, 0.16, 0, 0.04, ['coral', 'gold', 'blush'][i]); }); });
  const pool = (B, x, z, r) => B.with({ layer: 'clear', tint: TINT.pool, size: 0, sink: 0 }, () => { for (let i = 0; i < 3; i++) B.with({ alpha: 0.2 }, () => B.disc(x, 0.034 + i * 0.002, z, r * (1 - i * 0.27), 12, 'gold')); });

  // ---- The town. Four sides that can sink when they stand between you and the office
  function town(B) {
    const G = -0.06, sideOf = (x, z) => { const a = x - 6, b = z - 6; return Math.abs(a) > Math.abs(b) ? (a < 0 ? SINK.townLeft : SINK.townRight) : (b < 0 ? SINK.townBack : SINK.townFront); };
    const R = 70, E = -2.5, F = -6.7; // the kerb by the office, and the far kerb
    // Ground, in rings so that it melts smoothly into the sky
    const patch = (x0, z0, x1, z1, y, c, tint) => { const cut = (a, b) => { const s = [a]; for (const q of [-40, -26, -14, -6, 0, 12, 18, 26, 34, 48]) if (q > a + 0.01 && q < b - 0.01) s.push(q); s.push(b); return s; }, X = cut(x0, x1), Z = cut(z0, z1); B.with({ tint: tint || 0 }, () => { for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) B.flat(X[i], Z[j], X[i + 1], Z[j + 1], y, c); }); };
    const T = TINT.grass; patch(-0.2, 12.2, R, R, G, 'leaf', T); patch(12.2, -0.2, R, 12.2, G, 'leaf', T); // the empty lot
    patch(F, F, E, E, G - 0.08, 'slate'); patch(-R, F, F, E, G - 0.08, 'slate'); patch(E, F, R, E, G - 0.08, 'slate'); patch(F, E, E, R, G - 0.08, 'slate'); patch(F, -R, E, F, G - 0.08, 'slate'); // roads
    patch(E, E, R, -0.2, G, 'mist'); patch(E, -0.2, -0.2, R, G, 'mist'); patch(-R, E, F, R, G, 'mist'); patch(-R, -R, F, F, G, 'mist'); patch(E, -R, R, F, G, 'mist'); // pavements and the ground under the town
    const kerb = (x, z, w, d) => B.box(x, G - 0.09, z, w, 0.11, d, 'mist', { t: 'paper' }); kerb(E + 0.07, 24, 0.14, 53); kerb(24, E + 0.07, 53, 0.14); kerb(F - 0.07, 24, 0.14, 53); kerb(24, F - 0.07, 53, 0.14); kerb(F - 0.07, -30, 0.14, 46.6); kerb(E + 0.07, -30, 0.14, 46.6); kerb(-30, E + 0.07, 46.6, 0.14); kerb(-30, F - 0.07, 46.6, 0.14);
    B.with({ shade: 0.93 }, () => { for (let i = 0; i < 19; i++) { B.flat(E + 0.14, -1.9 + i * 1.5, -0.2, -1.86 + i * 1.5, G + 0.006, 'mist'); B.flat(-1.9 + i * 1.5, E + 0.14, -1.86 + i * 1.5, -0.2, G + 0.006, 'mist'); } });
    const mid = (E + F) / 2, y = G - 0.07; for (let q = 1; q < 34; q += 2.4) { B.flat(mid - 0.06, q, mid + 0.06, q + 1.2, y, 'cream'); B.flat(q, mid - 0.06, q + 1.2, mid + 0.06, y, 'cream'); } for (let q = -11; q > -34; q -= 2.4) { B.flat(mid - 0.06, q, mid + 0.06, q + 1.2, y, 'cream'); B.flat(q, mid - 0.06, q + 1.2, mid + 0.06, y, 'cream'); }
    for (let i = 0; i < 6; i++) { const q = F + 0.35 + i * 0.66; B.flat(q, E + 0.3, q + 0.36, E + 1.5, y, 'paper'); B.flat(E + 0.3, q, E + 1.5, q + 0.36, y, 'paper'); }

    // Shops, from three shapes
    const win = (x, y0, w, h, z) => { B.with({ glow: 0.92 }, () => B.quad([x - w / 2, y0, z], [x + w / 2, y0, z], [x + w / 2, y0 + h, z], [x - w / 2, y0 + h, z], 'sky')); };
    const awn = (w, y0, c, z) => B.with({ size: SIZE.awning }, () => { const p = B.pivot; const n = 6; for (let i = 0; i < n; i++) { const a = -w / 2 + w * i / n, b = a + w / n; B.quad([a, y0, z + 0.75], [b, y0, z + 0.75], [b, y0 + 0.38, z], [a, y0 + 0.38, z], i % 2 ? 'paper' : c); B.quad([a, y0 - 0.12, z + 0.75], [b, y0 - 0.12, z + 0.75], [b, y0, z + 0.75], [a, y0, z + 0.75], i % 2 ? 'paper' : c); } B.pivot = p; });
    const shop = (x, z, ry, kind, wall, roof, trim, w) => {
      const side = sideOf(x, z), cs = Math.cos(ry), sn = Math.sin(ry), at = (lx, ly, lz) => [x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs];
      B.with({ sink: side }, () => B.at(x, G, z, ry, () => {
        const d = 3, f = d / 2, H = kind === 1 ? 3.7 : kind === 2 ? 2.7 : 3.1; B.box(0, 0, 0, w, H, d, wall); B.box(0, 0, 0, w + 0.06, 0.3, d + 0.06, trim);
        win(-w * 0.2, 0.55, w * 0.46, 0.95, f + 0.01); B.box(w * 0.3, 0.02, f, w * 0.22, 1.55, 0.04, trim); win(w * 0.3, 0.85, w * 0.13, 0.55, f + 0.03); B.box(0, 1.78, f, w * 0.92, 0.36, 0.1, trim); B.box(0, 1.89, f + 0.05, w * 0.5, 0.13, 0.02, 'cream');
        B.with({ pivot: at(0, G + 1.72, f + 0.05) }, () => awn(w * 0.94, 1.34, roof === 'slate' ? 'teal' : roof, f + 0.05));
        if (kind === 0) { const g = 1.15, a = w / 2 + 0.15, e = f + 0.18; B.quad([-a, H, e], [a, H, e], [a, H + g, 0], [-a, H + g, 0], roof); B.quad([a, H, -e], [-a, H, -e], [-a, H + g, 0], [a, H + g, 0], roof); B.tri([a, H, e], [a, H, -e], [a, H + g, 0], wall); B.tri([-a, H, -e], [-a, H, e], [-a, H + g, 0], wall); win(-w * 0.22, 2.35, 0.5, 0.55, f + 0.01); win(w * 0.22, 2.35, 0.5, 0.55, f + 0.01); B.box(w * 0.28, H + 0.2, -0.5, 0.34, 1.15, 0.34, 'chestnut');
          B.with({ size: SIZE.snow, pivot: at(0, G + H + g * 0.4, 0) }, () => { const u = 0.07; B.quad([-a, H + u + 0.05, e], [a, H + u + 0.05, e], [a, H + g + u, 0], [-a, H + g + u, 0], 'paper'); B.quad([a, H + u + 0.05, -e], [-a, H + u + 0.05, -e], [-a, H + g + u, 0], [a, H + g + u, 0], 'paper'); }); }
        else { B.box(0, H, 0, w + 0.14, 0.22, d + 0.14, trim, { t: trim }); B.box(0, H + 0.02, 0, w - 0.2, 0.21, d - 0.2, roof); if (kind === 1) { for (const s of [-1, 0, 1]) win(s * w * 0.28, 2.45, 0.5, 0.75, f + 0.01); B.box(-w * 0.2, H + 0.2, -0.4, 0.9, 0.5, 0.8, 'slate'); } else { B.box(0, H, -0.5, w * 0.62, 1.35, d * 0.5, wall, { t: roof }); win(-0.4, H + 0.5, 0.45, 0.5, 0.26); win(0.4, H + 0.5, 0.45, 0.5, 0.26); }
          B.with({ size: SIZE.snow, pivot: at(0, G + H + 0.12, 0) }, () => { B.box(0, H + 0.22, 0, w + 0.06, 0.1, d + 0.06, 'paper', { b: 0.03 }); if (kind === 2) B.box(0, H + 1.35, -0.5, w * 0.62, 0.09, d * 0.5, 'paper'); }); }
        // the side facing the office's other street
        for (const s of [-1, 1]) B.at(s * w / 2, 0, 0, s * Math.PI / 2, () => { win(-0.5, 2.0, 0.5, 0.6, 0.012); win(0.5, 2.0, 0.5, 0.6, 0.012); });
      }));
      const hw = Math.abs(cs) * w / 2 + Math.abs(sn) * 1.5, hd = Math.abs(sn) * w / 2 + Math.abs(cs) * 1.5; B.with({ sink: side }, () => B.at(0, G, 0, 0, () => shade(B, x - hw, z - hd, x + hw, z + hd, 1.5, 0.16)));
    };
    const SH = [[0, 'brick', 'slate', 'pine'], [1, 'cream', 'brick', 'teal'], [2, 'blue', 'gold', 'night'], [0, 'sand', 'teal', 'chestnut'], [1, 'coral', 'plum', 'walnut'], [2, 'cream', 'orange', 'brick'], [0, 'teal', 'brick', 'cream'], [1, 'gold', 'slate', 'plum']];
    for (let i = 0; i < 4; i++) { const s = SH[i], w = 3.3 + hash(i) * 0.5; shop(-10.3, 0.1 + i * 4.15, Math.PI / 2, s[0], s[1], s[2], s[3], w); const t = SH[i + 4], u = 3.3 + hash(i + 9) * 0.5; shop(0.1 + i * 4.15, -10.3, 0, t[0], t[1], t[2], t[3], u); }
    shop(-10.9, -10.9, Math.PI / 4, 1, 'plum', 'gold', 'cream', 3.8); shop(-10.3, 16.7, Math.PI / 2, 2, 'mist', 'plum', 'night', 3.5); shop(16.7, -10.3, 0, 0, 'mist', 'orange', 'blue', 3.6);

    // Trees: trunk and boughs, a crown that follows the seasons, snow for winter
    const tree = (x, z, s, k) => { const near = x < 0 || z < 0 ? sideOf(x, z) : SINK.lot, side = near === SINK.townLeft || near === SINK.townBack ? near : SINK.lot, a = hash(k * 7 + 1) * 6; B.with({ layer: 'clear', alpha: 0.17, sink: side }, () => B.disc(x + 0.35 * s, G + 0.013, z - 0.35 * s, 0.85 * s, 8, 'ink'));
      B.with({ sink: side }, () => B.at(x, G, z, a, () => { B.cyl(0, 0, 0, 0.12, 1.15, 6, 'walnut', { r2: 0.08 }); for (let i = 0; i < 4; i++) { const r = i * 1.7, e = 0.42 + hash(k + i) * 0.14; B.bar([0, 0.75 + i * 0.12, 0], [Math.cos(r) * e, 1.4 + i * 0.18, Math.sin(r) * e], 0.06, 'walnut'); }
        B.with({ size: SIZE.canopy, tint: k % 3 === 1 ? TINT.canopyB : TINT.canopyA, pivot: [x, G + 1.2 * s, z] }, () => { B.ball(0, 1.62, 0, 0.74, 'leaf', { fine: true, rough: 0.28, seed: k }); B.ball(0.42, 1.34, 0.2, 0.42, 'leaf', { rough: 0.25, seed: k + 1 }); B.with({ shade: 0.9 }, () => B.ball(-0.34, 1.3, -0.28, 0.44, 'leaf', { rough: 0.25, seed: k + 2 })); B.ball(0.02, 2.12, 0.02, 0.4, 'leaf', { rough: 0.25, seed: k + 3 }); });
        B.with({ size: SIZE.snow, pivot: [x, G + 1.5 * s, z] }, () => { for (let i = 0; i < 4; i++) { const r = i * 1.7, e = 0.4 + hash(k + i) * 0.14; B.ball(Math.cos(r) * e, 1.45 + i * 0.18, Math.sin(r) * e, 0.19, 'paper', { sy: 0.45 }); } B.ball(0, 1.18, 0, 0.17, 'paper', { sy: 0.4 }); });
      }, 0, 0, s)); };
    let k = 0; for (const [x, z, s] of [[-1.75, 2.0, 0.95], [-1.75, 6.4, 1.05], [-1.75, 13.6, 1], [2.2, -1.75, 1], [7.2, -1.75, 0.95], [12.8, -1.75, 1.1], [18, -1.75, 1], [-7.5, 3.9, 0.9], [-7.5, 12.4, 0.95], [4.9, -7.5, 0.9], [13.5, -7.5, 1], [-7.6, -7.6, 1.1], [19.5, 3.2, 1.25], [22, 7.4, 1.4], [20.5, 12, 1.1], [24, 15, 1.3], [18.6, 18.6, 1.35], [12, 20.5, 1.25], [4.5, 20, 1.15], [0.8, 21.5, 1.3], [21, 21, 1.4], [24, 1.5, 1.2], [8, 25, 1.4], [27, 9, 1.3], [-1.75, 20, 1], [24, -1.75, 1]]) tree(x, z, s, k++);
    // Leaves on the ground, in autumn only
    B.with({ size: SIZE.fallen }, () => { for (let i = 0; i < 90; i++) { const left = i % 2, u = -2 + hash(i * 3) * 17, v = -2.2 + hash(i * 5 + 1) * 1.8, x = left ? v : u, z = left ? u : v, r = hash(i * 7) * 6, s = 0.09 + hash(i) * 0.06; B.with({ sink: 0, pivot: [x, G - 0.05, z] }, () => B.at(x, G + 0.02, z, r, () => B.quad([-s, 0, 0], [0, 0.012, s * 0.6], [s, 0, 0], [0, 0.012, -s * 0.6], ['orange', 'gold', 'brick'][i % 3]))); } });
    // Lamps, benches, fence, bushes
    const lamp = (x, z) => B.with({ sink: sideOf(x, z) }, () => B.at(x, G, z, 0, () => { B.cyl(0, 0, 0, 0.1, 0.12, 6, 'ink'); B.cyl(0, 0.12, 0, 0.045, 1.95, 6, 'ink'); B.with({ glow: 0.95 }, () => B.turn(0, 2.07, 0, [[0, 0.09], [0.24, 0.14]], 6, 'cream')); B.turn(0, 2.31, 0, [[0, 0.17], [0.12, 0.04]], 6, 'ink'); B.with({ layer: 'clear', tint: TINT.pool }, () => { for (let i = 0; i < 3; i++) B.with({ alpha: 0.22 }, () => B.disc(0, 0.016 + i * 0.003, 0, 1.5 - i * 0.42, 12, 'gold')); }); }));
    for (const [x, z] of [[-2.1, 4.2], [-2.1, 11.9], [-2.1, 17], [4.6, -2.1], [10.2, -2.1], [15.4, -2.1], [-7.1, 0.4], [-7.1, 8.3], [0.4, -7.1], [9.2, -7.1]]) lamp(x, z);
    const bench = (x, z, r, lot) => B.with({ sink: lot ? SINK.lot : sideOf(x, z) }, () => B.at(x, G, z, r, () => { B.box(0, 0.26, 0, 1.2, 0.06, 0.4, 'oak', { bot: true }); B.box(0, 0.42, -0.2, 1.2, 0.24, 0.05, 'oak', { bot: true }); for (const s of [-1, 1]) B.box(s * 0.48, 0, -0.03, 0.08, 0.44, 0.36, 'ink'); }));
    bench(-0.75, 7.0, -Math.PI / 2); bench(5.4, -0.75, Math.PI); bench(-7.5, 6.1, Math.PI / 2); bench(15.2, 9.2, 0.4, 1); bench(9.4, 16.2, 2.8, 1);
    const fence = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 1.1), r = Math.atan2(-(z1 - z0), x1 - x0); B.with({ sink: SINK.lot }, () => B.at(x0, G, z0, r, () => { for (let i = 0; i <= n; i++) B.box(l * i / n, 0, 0, 0.1, 0.62, 0.1, 'paper', { b: 0.03 }); B.box(l / 2, 0.2, 0, l, 0.07, 0.05, 'paper', { bot: true }); B.box(l / 2, 0.42, 0, l, 0.07, 0.05, 'paper', { bot: true }); })); };
    fence(14.6, -0.2, 14.6, 15); fence(13.4, 15, -0.2, 15);
    B.sink = SINK.lot; for (let i = 0; i < 26; i++) { const e = i % 2, u = hash(i * 9) * 12, v = 12.75 + hash(i * 4 + 2) * 1.5; const x = e ? v : u, z = e ? u : v; B.at(x, G, z, hash(i) * 6, () => { if (i % 3) for (let j = 0; j < 4; j++) B.at((j - 1.5) * 0.06, 0, (j % 2) * 0.07, j * 1.4, () => B.with({ tint: T, shade: 0.86 }, () => blade(B, 0.2 + hash(i + j) * 0.1, 0.035, 'leaf')), 0.25); else { B.with({ size: SIZE.none }, () => { B.ball(0, 0.1, 0, 0.15, 'slate', { sy: 0.7, rough: 0.4, seed: i }); }); } }); }
    for (let i = 0; i < 9; i++) { const x = 15.6 + hash(i * 3 + 70) * 9, z = 1 + hash(i * 5 + 71) * 20; B.with({ tint: T, shade: 0.88 }, () => B.ball(x, G + 0.25, z, 0.5, 'leaf', { fine: true, sy: 0.75, rough: 0.3, seed: i })); }
    B.at(13.4, G, 13.2, 0.7, () => { B.box(0, 0, 0, 0.09, 1.0, 0.09, 'walnut'); B.box(0, 0.62, 0.05, 0.95, 0.5, 0.05, 'cream', { bot: true }); B.box(0, 0.8, 0.08, 0.7, 0.06, 0.01, 'brick', { bot: true }); B.box(0, 0.92, 0.08, 0.5, 0.06, 0.01, 'brick', { bot: true }); });

    B.sink = 0;
    // Skyline: a near ring with strips of windows, a far ring of plain shapes
    const tower = (x, z, w, d, h, c, near, seed) => { B.with({ sink: sideOf(x, z) }, () => B.at(x, G, z, 0, () => { B.box(0, 0, 0, w, h, d, c, { t: near ? 'mist' : c }); if (!near) return; if (hash(seed * 3) < 0.6) B.box(0, h, 0, w * 0.6, 0.7, d * 0.6, c, { t: 'mist' }); if (hash(seed) < 0.35) B.box(0.2, h + 0.7, 0, 0.1, 1.6, 0.1, 'slate');
      const nf = Math.floor((h - 1) / 1.25); for (let s = 0; s < 4; s++) { const L = s % 2 ? d : w, o = s % 2 ? w : d; B.at(0, 0, 0, s * Math.PI / 2, () => { for (let f = 0; f < nf; f++) B.with({ glow: hash(seed * 31 + s * 7 + f) < 0.72 ? 0.85 : 0 }, () => B.quad([-L * 0.38, 0.9 + f * 1.25, o / 2 + 0.02], [L * 0.38, 0.9 + f * 1.25, o / 2 + 0.02], [L * 0.38, 1.45 + f * 1.25, o / 2 + 0.02], [-L * 0.38, 1.45 + f * 1.25, o / 2 + 0.02], 'sky')); }); }
      B.with({ size: SIZE.snow, pivot: [x, G + h, z] }, () => B.box(0, h, 0, w, 0.12, d, 'paper')); })); };
    const NC = ['blue', 'mist', 'blush', 'sand', 'slate', 'teal', 'cream', 'coral']; let n = 0;
    const ring = (dist, step, from, to, h0, h1, near) => { for (let side = 0; side < 4; side++) for (let u = from; u <= to; u += step, n++) { if (side > 1 && u < -4) continue; const w = step * (0.6 + hash(n * 3) * 0.25), d = step * (0.6 + hash(n * 5) * 0.2), h = h0 + hash(n * 7) * (h1 - h0), q = dist + hash(n * 11) * 1.6, j = u + (hash(n * 13) - 0.5) * 0.8, x = side === 0 ? 6 - q : side === 2 ? 6 + q : j, z = side === 1 ? 6 - q : side === 3 ? 6 + q : j; if ((x > F - w / 2 - 1.8 && x < E + w / 2 + 2.6) || (z > F - d / 2 - 1.8 && z < E + d / 2 + 2.6)) continue; tower(x, z, w, d, h, near ? NC[Math.floor(hash(n * 17) * NC.length)] : n % 2 ? 'slate' : 'mist', near, n); } };
    ring(21.5, 4.4, -16, 30, 4.5, 8.5, true); ring(30, 6, -26, 40, 7, 12.5, false);
    // Flowers on the lot (gone in winter), and lamp light from the office on the ground outside
    B.sink = SINK.lot; for (let i = 0; i < 34; i++) { const front = i % 2, u = hash(i * 21 + 5) * 13, v = 12.7 + hash(i * 23 + 6) * 9, x = front ? u : v, z = front ? v : u; B.with({ size: SIZE.canopy, pivot: [x, G, z] }, () => B.at(x, G, z, hash(i) * 6, () => { for (let j = 0; j < 3; j++) { const p = j * 2.1, a = Math.cos(p) * 0.14, b = Math.sin(p) * 0.14, h = 0.12 + hash(i + j * 5) * 0.09; B.bar([a, 0, b], [a, h, b], 0.02, 'pine'); B.cyl(a, h, b, 0.05, 0.03, 6, ['paper', 'gold', 'coral'][(i + (j >> 1)) % 3], { r2: 0.07 }); } })); }
    B.with({ layer: 'clear', tint: TINT.pool }, () => { for (let i = 0; i < 5; i++) B.with({ alpha: 0.13 }, () => { const q = 12.2 + 0.4 + i * 0.42, y = G + 0.02 + i * 0.002; B.flat(-0.2, 12.2, 12.2, q, y, 'gold'); B.flat(12.2, -0.2, q, 12.2, y, 'gold'); B.flat(12.2, 12.2, q, q, y, 'gold'); }); }); B.sink = 0;
  }

  // ---- People. Eleven bones each: body, head, arms, thighs, shins, mug, phone, paper
  const BONES = 11, B_ = { body: 0, head: 1, armL: 2, armR: 3, thighL: 4, thighR: 5, shinL: 6, shinR: 7, mug: 8, phone: 9, paper: 10 };
  const WHO = {
    me: { skin: 'sand', hair: 'walnut', top: 'paper', sleeve: 'paper', legs: 'night', mug: 'brick' }, odette: { skin: 'blush', hair: 'orange', top: 'teal', sleeve: 'teal', legs: 'ink', mug: 'teal' },
    bram: { skin: 'chestnut', hair: 'ink', top: 'blue', sleeve: 'blue', legs: 'blue', mug: 'cream' }, posy: { skin: 'blush', hair: 'ink', top: 'gold', sleeve: 'paper', legs: 'gold', mug: 'orange' },
    mabel: { skin: 'walnut', hair: 'mist', top: 'cream', sleeve: 'cream', legs: 'umber', mug: 'plum' }, idris: { skin: 'oak', hair: 'umber', top: 'slate', sleeve: 'slate', legs: 'ink', mug: 'gold' }, guest: { skin: 'oak', hair: 'umber', top: 'blue', sleeve: 'blue', legs: 'night', mug: 'paper' } };
  // Everyone who joins with the bigger offices wears a suit; clients wear what they like
  [['clara', 'sand', 'umber', 'navy', 1, 'teal'], ['dev', 'oak', 'ink', 'granite', 0, 'navy'], ['helena', 'blush', 'mist', 'ink', 2, 'bronze'], ['nora', 'chestnut', 'ink', 'pine', 2, 'gold'], ['soren', 'walnut', 'ink', 'umber', 0, 'brick'], ['clerk1', 'blush', 'walnut', 'navy', 0, 'brick'], ['clerk2', 'chestnut', 'ink', 'granite', 1, 'teal'], ['clerk3', 'sand', 'ink', 'navy', 0, 'bronze'], ['clerk4', 'oak', 'umber', 'slate', 2, 'plum'], ['clerk5', 'blush', 'umber', 'ink', 1, 'navy'], ['clerk6', 'walnut', 'ink', 'navy', 0, 'gold'],
    ['visitor1', 'sand', 'chestnut', 'teal', 1], ['visitor2', 'chestnut', 'ink', 'stone', 0], ['visitor3', 'blush', 'mist', 'plum', 2]].forEach(([id, skin, hair, top, style, tie]) => { WHO[id] = { skin, hair, top, sleeve: top, legs: tie ? top : 'night', mug: 'paper', style, tie, plain: true }; });
  /** Sizes the walker in world.js needs: hips, neck and shoulders above the floor, and lengths. */
  const BODY = { hip: 0.35, neck: 0.49, shoulder: 0.45, side: 0.385, arm: 0.44, leg: 0.16, thigh: 0.17, shin: 0.18 };
  function person(B, base, who) {
    const p = WHO[who], on = (k, f) => B.with({ bone: base + B_[k] }, f);
    on('body', () => {
      if (who === 'posy') { B.box(0, 0, 0, 0.66, 0.3, 0.44, 'gold', { v: 0.08, u: 0.04, tw: 0.63, td: 0.43 }); B.box(0, 0.3, 0, 0.63, 0.21, 0.43, 'paper', { v: 0.08, tw: 0.58, td: 0.4, b: 0.05 }); B.box(0, 0.26, 0.2, 0.36, 0.18, 0.05, 'gold', { b: 0.015 }); }
      else if (who === 'mabel') { B.box(0, 0.12, 0, 0.62, 0.39, 0.42, 'cream', { v: 0.08, tw: 0.58, td: 0.4, b: 0.05 }); B.box(0, -0.16, 0, 0.8, 0.4, 0.56, 'plum', { v: 0.14, tw: 0.6, td: 0.42, bot: true }); }
      else B.box(0, 0, 0, 0.66, 0.51, 0.44, p.top, { v: 0.08, u: 0.04, tw: 0.58, td: 0.4, b: 0.05 });
      if (who === 'me') { B.box(0, 0.1, 0.212, 0.13, 0.36, 0.03, 'brick', { tw: 0.09, dz: -0.012 }); }
      if (p.tie) { patchFront(B, [[-0.13, 0.46], [0, 0.14], [0.13, 0.46]], 0.224, 0.208, 'paper'); B.box(0, 0.17, 0.222, 0.075, 0.28, 0.02, p.tie, { bot: true, dz: -0.012 }); }
      if (who === 'bram') { patchFront(B, [[-0.13, 0.46], [0, 0.16], [0.13, 0.46]], 0.224, 0.208, 'paper'); }
    });
    on('head', () => {
      B.box(0, 0, 0, 0.7, 0.5, 0.58, p.skin, { v: 0.1, b: 0.07, u: 0.05 });
      for (const s of [-1, 1]) { const x = s * 0.14, r = 0.036, z = 0.293, q = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * Math.PI / 3) * r, 0.23 + Math.sin(i * Math.PI / 3) * r * 1.15, z]); for (let i = 1; i < 5; i++) B.tri(q[0], q[i], q[i + 1], 'ink'); }
      const cap = (y0, y1, low, c) => { B.box(0, y0, -0.02, 0.77, y1 - y0, 0.66, c, { v: 0.12, b: 0.09, bot: true }); B.box(0, low, -0.2, 0.77, y0 - low + 0.02, 0.3, c, { v: 0.1, u: 0.04 }); };
      if (who === 'me') { cap(0.4, 0.62, 0.12, 'walnut'); B.box(-0.1, 0.36, 0.25, 0.56, 0.17, 0.14, 'walnut', { rz: 0.24, b: 0.04, u: 0.04 }); B.box(-0.16, 0.54, 0.06, 0.4, 0.12, 0.46, 'walnut', { rz: 0.12, b: 0.05, v: 0.08 }); }
      if (p.plain) { cap(p.style ? 0.38 : 0.41, 0.6, p.style === 1 ? -0.04 : 0.14, p.hair); B.box(0.04, 0.4, 0.26, 0.6, 0.1, 0.1, p.hair, { u: 0.03, b: 0.02 }); if (p.style === 1) for (const s of [-1, 1]) B.box(s * 0.36, 0, -0.02, 0.1, 0.42, 0.36, p.hair, { u: 0.03 }); if (p.style === 2) B.ball(0, 0.42, -0.36, 0.15, p.hair, { fine: true }); }
      if (who === 'odette') { B.box(0, 0.36, -0.03, 0.86, 0.3, 0.74, 'orange', { v: 0.17, b: 0.12, u: 0.05 }); B.box(0, -0.06, -0.22, 0.88, 0.5, 0.36, 'orange', { v: 0.12, u: 0.07 }); for (const s of [-1, 1]) B.box(s * 0.375, -0.06, 0.03, 0.14, 0.5, 0.42, 'orange', { u: 0.04, v: 0.04 }); B.box(0, 0.34, 0.27, 0.6, 0.12, 0.09, 'orange', { u: 0.03 }); }
      if (who === 'bram') { B.box(0, 0.42, -0.01, 0.75, 0.24, 0.63, 'ink', { v: 0.06, b: 0.02, bot: true, tw: 0.79, td: 0.65 }); B.box(0, 0.2, -0.17, 0.75, 0.24, 0.31, 'ink', { v: 0.06 }); }
      if (who === 'posy') { cap(0.38, 0.58, 0.1, 'ink'); for (const s of [-1, 1]) B.turn(s * 0.27, 0.46, -0.06, [[0, 0.09], [0.07, 0.155], [0.18, 0.155], [0.26, 0.08]], 8, 'ink'); B.box(0, 0.35, 0.27, 0.56, 0.1, 0.07, 'ink', { u: 0.03 }); }
      if (who === 'mabel') { cap(0.38, 0.56, 0.14, 'mist'); B.turn(0, 0.5, -0.1, [[0, 0.12], [0.07, 0.18], [0.16, 0.17], [0.23, 0.09]], 8, 'mist'); }
      if (who === 'idris') { cap(0.4, 0.57, 0.18, 'umber'); B.box(0, -0.03, 0.12, 0.73, 0.18, 0.4, 'umber', { v: 0.1, u: 0.05, td: 0.38 }); for (const s of [-1, 1]) { B.box(s * 0.4, 0.13, -0.02, 0.11, 0.24, 0.24, 'gold', { u: 0.03, b: 0.03, v: 0.05 }); B.box(s * 0.4, 0.35, -0.02, 0.05, 0.25, 0.09, 'gold'); } B.box(0, 0.58, -0.02, 0.85, 0.06, 0.1, 'gold', { b: 0.02, bot: true }); }
      if (who === 'guest') { B.box(0, 0.12, -0.2, 0.75, 0.3, 0.28, 'umber', { v: 0.08 }); B.box(0, 0.4, -0.02, 0.78, 0.24, 0.66, 'night', { v: 0.12, b: 0.08, bot: true }); B.box(0, 0.4, 0.38, 0.52, 0.05, 0.24, 'night', { v: 0.08, bot: true }); }
    });
    for (const s of ['L', 'R']) on('arm' + s, () => { B.box(0, -BODY.arm, 0, 0.165, 0.13, 0.2, p.skin, { u: 0.04 }); B.box(0, 0.07 - BODY.arm + 0.06, 0, 0.18, BODY.arm - 0.06, 0.215, p.sleeve, { b: 0.05, bot: true }); });
    for (const s of ['L', 'R']) { on('thigh' + s, () => B.box(0, -BODY.thigh, 0, 0.25, BODY.thigh + 0.05, 0.27, p.legs, { bot: true })); on('shin' + s, () => { B.box(0, -BODY.shin, 0.015, 0.255, 0.06, 0.3, 'umber', {}); B.box(0, -BODY.shin + 0.06, 0, 0.25, BODY.shin - 0.06, 0.27, p.legs, { bot: true }); }); }
    on('mug', () => mug(B, 0, 0, 0, p.mug, 1.35)); on('phone', () => B.box(0, 0, 0, 0.09, 0.2, 0.06, who === 'bram' ? 'brick' : 'ink', { bot: true, b: 0.02 })); on('paper', () => B.box(0, 0, 0, 0.3, 0.38, 0.02, 'paper', { bot: true }));
  }
  const patchFront = (B, p, z0, z1, c) => { const z = y => z0 + (z1 - z0) * (y / 0.5); B.tri(...[p[0], p[1], p[2]].map(q => [q[0], q[1], z(q[1]) + 0.004]), c); };

  /** Nickel the tortoise: shell, head, two pairs of legs. */
  function tortoise(B, base) {
    B.with({ bone: base }, () => { B.turn(0, 0.07, 0, [[0, 0.2], [0.05, 0.23], [0.14, 0.19], [0.21, 0.09]], 8, 'pine', { t: 'leaf', colours: ['oak', 'leaf', 'pine'], bot: true }); for (let i = 0; i < 4; i++) { const r = i * Math.PI / 2 + 0.4; B.ball(Math.cos(r) * 0.13, 0.2, Math.sin(r) * 0.13, 0.055, 'gold', { sy: 0.45 }); } B.box(0, 0.07, -0.24, 0.05, 0.04, 0.08, 'leaf', { bot: true }); });
    B.with({ bone: base + 1 }, () => { B.box(0, 0, 0.08, 0.12, 0.12, 0.16, 'leaf', { b: 0.03, u: 0.03 }); for (const s of [-1, 1]) B.box(s * 0.062, 0.065, 0.12, 0.01, 0.03, 0.03, 'ink', { bot: true }); });
    for (let i = 0; i < 2; i++) B.with({ bone: base + 2 + i }, () => { const s = i ? 1 : -1; B.box(s * 0.16, 0, 0.13, 0.09, 0.11, 0.1, 'leaf'); B.box(-s * 0.16, 0, -0.13, 0.09, 0.11, 0.1, 'leaf'); });
  }
  function car(B, c, bus) {
    const w = bus ? 1.5 : 1.25, l = bus ? 4.2 : 2.3; B.box(0, 0.18, 0, w, bus ? 0.75 : 0.42, l, c, { b: 0.06, bot: true, v: 0.08 });
    if (bus) { B.box(0, 0.93, 0, w - 0.04, 0.5, l - 0.06, 'cream', { v: 0.06 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) B.box(s * (w / 2 - 0.02), 0.98, -1.55 + i * 0.75, 0.03, 0.38, 0.6, 'night'); B.box(0, 0.98, l / 2 - 0.03, w - 0.2, 0.4, 0.03, 'night'); B.box(0, 0.98, -l / 2 + 0.03, w - 0.2, 0.38, 0.03, 'night'); B.box(0, 1.43, 0, w, 0.12, l, c, { b: 0.05, v: 0.08 }); }
    else { B.box(0, 0.6, -0.12, w - 0.12, 0.42, l * 0.56, 'night', { tw: w - 0.3, td: l * 0.38, t: c }); B.box(0, 1.015, -0.12, w - 0.28, 0.04, l * 0.4, c); }
    for (const s of [-1, 1]) { B.with({ glow: 0.95 }, () => B.box(s * w * 0.32, 0.4, l / 2, 0.2, 0.13, 0.03, 'cream', { bot: true })); B.box(s * w * 0.32, 0.4, -l / 2, 0.2, 0.12, 0.03, 'brick', { bot: true }); for (const t of [-1, 1]) B.cyl(s * (w / 2 - 0.14) + 0.08, 0.2, t * l * 0.31, 0.2, 0.16, 8, 'ink', { rz: Math.PI / 2, t: 'mist', bot: true }); }
    B.box(0, 0.2, l / 2, w * 0.9, 0.12, 0.05, 'mist', { bot: true }); B.box(0, 0.2, -l / 2, w * 0.9, 0.12, 0.05, 'mist', { bot: true });
  }
  const door = B => { B.box(0, 0.02, 0.55, 0.08, 2.2, 1.08, 'pine', { bot: true }); B.box(0, 1.0, 0.55, 0.09, 1.0, 0.74, 'sky', { bot: true }); B.box(0, 0.86, 0.96, 0.16, 0.16, 0.05, 'gold', { bot: true }); };
  const box = B => { B.box(0, 0, 0, 0.5, 0.36, 0.4, 'oak', { t: 'sand', bot: true }); B.box(0, 0.36, 0, 0.51, 0.006, 0.09, 'cream'); B.box(0, 0.2, 0.2, 0.09, 0.16, 0.008, 'cream'); };
  const letter = B => { B.box(0, 0, 0, 0.32, 0.22, 0.02, 'paper', { bot: true }); B.box(0, 0.09, 0.012, 0.06, 0.06, 0.008, 'brick', { bot: true }); };
  const can = B => { B.cyl(0, 0, 0, 0.12, 0.2, 8, 'teal', { t: 'umber', r2: 0.1 }); B.bar([0.1, 0.06, 0], [0.28, 0.22, 0], 0.035, 'teal'); B.bar([-0.1, 0.05, 0], [-0.17, 0.18, 0], 0.03, 'teal'); B.bar([-0.17, 0.18, 0], [-0.05, 0.22, 0], 0.03, 'teal'); };
  const lettuce = B => { B.ball(0, 0.04, 0, 0.09, 'mint', { sy: 0.5, rough: 0.4 }); B.ball(0.04, 0.05, 0.05, 0.06, 'leaf', { sy: 0.5, rough: 0.4 }); };
  const coin = B => B.cyl(0, -0.02, 0, 0.1, 0.04, 8, 'gold', { bot: true, b: 0.01 });
  const sheet = B => { B.box(0, 0, 0, 0.24, 0.006, 0.3, 'paper', { bot: true }); };
  const steam = B => B.ball(0, 0, 0, 0.06, 'paper');

  return { Builder, SINK, SIZE, TINT, PIC, hash, LIN, items, desk, town, person, WHO, BODY, BONES, BONE: B_, chair, tortoise, car, door, box, letter, can, lettuce, coin, sheet, steam };
})();
