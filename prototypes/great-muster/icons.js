// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// Drawn badges for the regiments and the screens: spear, bow, knight's helm, staff, axe, coin.
'use strict';
const Icons = (() => {
  function draw(g, kind, cx, cy, size, fg, bg) {
    const s = size / 100; g.save(); g.translate(cx, cy); g.scale(s, s); g.strokeStyle = g.fillStyle = fg; g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    const shape = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
    if (kind === 0) { for (const m of [1, -1]) { g.save(); g.scale(m, 1); line(8, -30, 44, 22, -22); shape(38, -48, 34, -14, 12, -30); g.restore(); } }
    else if (kind === 1) { g.lineWidth = 9; g.beginPath(); g.moveTo(-6, -46); g.quadraticCurveTo(52, 0, -6, 46); g.stroke(); line(3.5, -6, -46, -20, 0, -6, 46); line(6, -40, 0, 34, 0); shape(48, 0, 26, -11, 26, 11); line(5, -40, 0, -48, -9); line(5, -40, 0, -48, 9); }
    else if (kind === 2) { g.beginPath(); g.moveTo(-30, -14); g.quadraticCurveTo(-28, -46, 2, -46); g.quadraticCurveTo(32, -44, 32, -12); g.lineTo(36, 6); g.lineTo(24, 14); g.lineTo(20, 44); g.lineTo(-26, 44); g.closePath(); g.fill(); g.fillStyle = g.strokeStyle = bg; g.fillRect(-6, -13, 42, 8); line(4, 8, 6, 8, 34); line(4, 17, 8, 16, 32); line(4, -2, 8, 0, 36); g.strokeStyle = fg; g.lineWidth = 9; g.beginPath(); g.moveTo(-8, -46); g.quadraticCurveTo(-46, -50, -44, -12); g.stroke(); }
    else if (kind === 3) { line(8, -22, 46, 8, -6); g.beginPath(); g.moveTo(16, 2); g.bezierCurveTo(-16, -10, -2, -34, 14, -50); g.bezierCurveTo(14, -34, 40, -32, 36, -10); g.bezierCurveTo(35, 0, 26, 5, 16, 2); g.fill(); g.fillStyle = bg; g.beginPath(); g.moveTo(17, -4); g.bezierCurveTo(4, -12, 16, -22, 17, -30); g.bezierCurveTo(20, -22, 32, -16, 17, -4); g.fill(); line(5, -34, -22, -26, -30); line(5, -22, -6, -14, -14); }
    else if (kind === 4) { line(9, -26, 46, 14, -44); g.beginPath(); g.moveTo(2, -28); g.quadraticCurveTo(-26, -52, -40, -30); g.quadraticCurveTo(-32, -4, -8, 2); g.closePath(); g.fill(); g.beginPath(); g.moveTo(18, -20); g.quadraticCurveTo(44, -18, 44, -2); g.quadraticCurveTo(26, 14, 6, 6); g.closePath(); g.fill(); }
    else if (kind === 'coin') { g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = i % 2 ? 41 : 44; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = bg; line(8, 0, -26, 0, 26); line(8, -26, 0, 26, 0); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 32, 0, 7); g.stroke(); }
    else if (kind === 'keep') { shape(-38, 46, -38, -30, -22, -30, -22, -16, -8, -16, -8, -30, 8, -30, 8, -16, 22, -16, 22, -30, 38, -30, 38, 46); g.fillStyle = bg; g.beginPath(); g.moveTo(-12, 46); g.lineTo(-12, 20); g.quadraticCurveTo(0, 4, 12, 20); g.lineTo(12, 46); g.fill(); }
    else if (kind === 'men') { for (const [x, y, q] of [[-20, 4, 0.8], [22, 4, 0.8], [0, 0, 1]]) { g.save(); g.translate(x, y); g.scale(q, q); g.strokeStyle = bg; g.lineWidth = 5; g.beginPath(); g.moveTo(-24, 46); g.quadraticCurveTo(-24, 4, 0, 2); g.quadraticCurveTo(24, 4, 24, 46); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, -17, 14, 17, 0, 0, 7); g.fill(); g.stroke(); g.lineWidth = 7; g.strokeStyle = fg; g.beginPath(); g.moveTo(-23, -20); g.lineTo(23, -20); g.stroke(); g.restore(); } }
    g.restore();
  }
  // The badge over a regiment: a small shield in its side's colour with its arm on it.
  function shield(g, x, y, s, fill, edge, w) { g.beginPath(); g.moveTo(x - s * 0.5, y - s * 0.55); g.lineTo(x + s * 0.5, y - s * 0.55); g.lineTo(x + s * 0.5, y + s * 0.1); g.quadraticCurveTo(x + s * 0.42, y + s * 0.46, x, y + s * 0.66); g.quadraticCurveTo(x - s * 0.42, y + s * 0.46, x - s * 0.5, y + s * 0.1); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = edge; g.lineWidth = w; g.stroke(); }
  function image(kind, px, fg, bg) { const c = document.createElement('canvas'); c.width = c.height = px * 2; draw(c.getContext('2d'), kind, px, px, px * 1.8, fg, bg); return c; }
  return { draw, shield, image };
})();
