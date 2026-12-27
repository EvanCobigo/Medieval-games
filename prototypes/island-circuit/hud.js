// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// Everything drawn flat over the world: the flight display on a 2D canvas, and the menus as page elements.
'use strict';
(function () {
  const { clamp, sat, lerp, smooth } = IC;
  const FONT = '"Bahnschrift", "DIN Alternate", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  const WARM = '#fff6e4', SOFT = '#e9dfcb', AMBER = '#ffbd42', RED = '#ff7361', HALO = 'rgba(7,11,15,0.74)', INK = 'rgba(9,14,18,0.78)';
  const KT = 1.943844, FT = 3.28084, RAD = 180 / Math.PI, M = 40; // knots, feet, degrees; M is the edge margin
  const el = id => document.getElementById(id);
  const num = (v, d) => Number.isFinite(v) ? v : (d || 0);
  const calm = () => IC.settings.reducedMotion || IC.params.get('manual') === '1' /* a check's picture must not catch a fade */ || (still && still.matches);
  const still = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  /** Seconds as 1:23.4, always cut down, never rounded up past the clock. */
  function clockText(s) {
    if (!Number.isFinite(s)) return '-:--.-';
    const t = Math.floor(Math.max(0, s) * 10 + 1e-6), m = Math.floor(t / 600), r = t - m * 600;
    return m + ':' + (r < 100 ? '0' : '') + Math.floor(r / 10) + '.' + (r % 10);
  }
  const read = key => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (err) { return {}; } };
  /** The best flight as { total, splits }, or null. The course saves the totals, assisted and unassisted apart. */
  function best() {
    const kind = IC.settings.assist ? 'assisted' : 'unassisted', total = read('island-circuit.best')[kind], sp = read('island-circuit.splits')[kind];
    return total > 0 && Number.isFinite(total) ? { total, splits: Array.isArray(sp) ? sp : [] } : null;
  }
  /** Keeps the gate times of a new best flight, so later flights can be compared gate by gate. */
  function keepSplits(S) {
    const totals = read('island-circuit.best'), all = read('island-circuit.splits'); let found = false;
    for (const kind of ['assisted', 'unassisted']) if (S.splits && S.splits.length === 8 && Math.abs(totals[kind] - S.result.total) < 1e-6) { all[kind] = S.splits.slice(); found = true; }
    if (found) try { localStorage.setItem('island-circuit.splits', JSON.stringify(all)); } catch (err) { /* private window */ }
  }
  const splitAt = (a, i) => { const v = a && a[i]; return typeof v === 'number' ? v : v && Number.isFinite(v.time) ? v.time : NaN; };

  // ==== The flight display =======================================================================
  let cv, ctx, k = 1, VW = 1920, VH = 1080, X0 = 0, X1 = 1920, clean = false; // V: canvas size in layout units
  const cam = new THREE.Vector3(), tgt = new THREE.Vector3(), tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), rel = new THREE.Vector3();
  const pt = { x: 0, y: 0, z: 0, front: false }, pa = { x: 0, y: 0 }, target = { runway: false, n: 1, dist: 0, bearing: 0 };
  const label = { on: false, x: 0, y: 0, w: 0, h: 0 }; // the target's text, kept clear of the thin lines
  const fpm = { on: false, x: 0, y: 0 };
  let blink = 0, wrongT = 0, splitN = 0, splitT = 0, splitText = '', splitNote = '', splitGood = false, crashT = 0;
  const digitW = new Map();

  function resize() {
    const dpr = window.devicePixelRatio || 1, w = innerWidth, h = innerHeight, W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; clean = true; }
    // Smaller windows shrink the display a little less than the window, so the text stays readable. The last
    // two limits keep room for every part at the largest display size, so nothing can collide.
    const base = Math.min(h < 1080 ? 0.25 + 0.75 * h / 1080 : h / 1080, w / 1400);
    const u = Math.min(base * num(IC.settings.hudScale, 1), w / 1150, h / 820);
    k = u * dpr; VW = w / u; VH = h / u;
    const area = IC.settings.hudWide ? VW : Math.min(VW, VH * 16 / 9);
    X0 = (VW - area) / 2; X1 = X0 + area;
  }
  function font(size, weight) { ctx.font = (weight || 500) + ' ' + size + 'px ' + FONT; }
  /** Text with a dark halo, centred on y. */
  function txt(s, x, y, size, col, align, weight) {
    font(size, weight); ctx.textAlign = align || 'left'; y += size * 0.35;
    ctx.lineWidth = Math.max(3.4, size * 0.17); ctx.strokeStyle = HALO; ctx.strokeText(s, x, y);
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  /** Figures in fixed cells, so a running number never shivers whatever the font. Returns the width. */
  function figs(s, x, y, size, col, align, weight) {
    font(size, weight); let dw = digitW.get(ctx.font);
    if (dw === undefined) { dw = 0; for (let i = 0; i < 10; i++) dw = Math.max(dw, ctx.measureText(String(i)).width); digitW.set(ctx.font, dw); }
    let w = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); w += c > 47 && c < 58 ? dw : ctx.measureText(s[i]).width; }
    let at = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    ctx.textAlign = 'center'; y += size * 0.35; ctx.strokeStyle = HALO; ctx.lineWidth = Math.max(3.4, size * 0.17);
    for (let pass = 0; pass < 2; pass++) {
      let p = at; ctx.fillStyle = col;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i), cw = c > 47 && c < 58 ? dw : ctx.measureText(s[i]).width;
        if (pass) ctx.fillText(s[i], p + cw / 2, y); else ctx.strokeText(s[i], p + cw / 2, y);
        p += cw;
      }
    }
    return w;
  }
  /** Strokes the current path twice: a dark bed, then the line itself. */
  function line(col, w) {
    ctx.strokeStyle = HALO; ctx.lineWidth = w + 2.6; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }
  function box(x, y, w, h, r, fill, edge, ew) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = ew || 1.5; ctx.stroke(); }
  }
  /** World point to layout units. z is metres ahead of the camera; x and y hold the camera-space side when behind. */
  function project(p, camera) {
    rel.copy(p).applyMatrix4(camera.matrixWorldInverse); pt.z = -rel.z; pt.front = rel.z < -0.5; pa.x = rel.x; pa.y = rel.y;
    if (pt.front) { rel.applyMatrix4(camera.projectionMatrix); pt.x = (rel.x * 0.5 + 0.5) * VW; pt.y = (0.5 - rel.y * 0.5) * VH; }
    return pt;
  }

  // ---- Tapes --------------------------------------------------------------------------------------
  /** A moving scale. side +1: figures at the right edge (left tape). side -1: mirrored for the right. */
  function tape(x, w, mid, h, val, unitPx, minor, major, side, floor) {
    const g = ctx.createLinearGradient(0, mid - h / 2, 0, mid + h / 2);
    g.addColorStop(0, 'rgba(9,14,18,0)'); g.addColorStop(0.2, 'rgba(9,14,18,0.34)'); g.addColorStop(0.8, 'rgba(9,14,18,0.34)'); g.addColorStop(1, 'rgba(9,14,18,0)');
    ctx.fillStyle = g; ctx.fillRect(x, mid - h / 2, w, h);
    const edge = side > 0 ? x + w : x, span = h / 2 / unitPx;
    if (floor !== undefined) { // the ground, hatched, rising to meet the readout
      const top = Math.max(mid - h / 2, mid + (val - floor) * unitPx), bot = mid + h / 2;
      if (top < bot - 2) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, top, w, bot - top); ctx.clip(); ctx.beginPath();
        for (let i = -h; i < w; i += 11) { ctx.moveTo(x + i, bot); ctx.lineTo(x + i + (bot - top), top); }
        ctx.strokeStyle = 'rgba(255,189,66,0.38)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + w, top); line(AMBER, 2);
      }
    }
    for (let v = Math.ceil(Math.max(floor === undefined ? 0 : -1e4, val - span) / minor) * minor; v <= val + span; v += minor) {
      const y = mid + (val - v) * unitPx, d = Math.abs(y - mid) / (h / 2), big = Math.round(v) % major === 0;
      ctx.globalAlpha = Math.max(0.6, 1 - Math.pow(sat(d), 6));
      ctx.beginPath(); ctx.moveTo(edge, y); ctx.lineTo(edge - side * (big ? 16 : 9), y); line(WARM, big ? 2 : 1.4);
      if (big && Math.abs(y - mid) > 36 && d < 0.93) figs(String(Math.round(v)), edge - side * 23, y, 18, WARM, side > 0 ? 'right' : 'left');
    }
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(edge, mid - h / 2 + 10); ctx.lineTo(edge, mid + h / 2 - 10); line(WARM, 1.4);
  }
  function readout(x, w, mid, s, side) {
    const h = 25, a = side > 0 ? x - 6 : x + w + 6, b = side > 0 ? x + w - 4 : x + 4, n = b + side * 12;
    ctx.beginPath(); ctx.moveTo(a, mid - h); ctx.lineTo(b, mid - h); ctx.lineTo(b, mid - 9); ctx.lineTo(n, mid); ctx.lineTo(b, mid + 9); ctx.lineTo(b, mid + h); ctx.lineTo(a, mid + h); ctx.closePath();
    ctx.fillStyle = 'rgba(9,14,18,0.9)'; ctx.fill(); ctx.strokeStyle = WARM; ctx.lineWidth = 2; ctx.stroke();
    figs(s, b - side * 9, mid, 34, WARM, side > 0 ? 'right' : 'left', 600);
  }
  /** Height and speed as one store of energy, and what the next gate asks for. */
  function energy(x, mid, h, S, fl, small) {
    const w = 16, top = IC.tune.hud_energy_top, bot = mid + h / 2, px = h / top, high = Math.max(0, fl.pos.y);
    const v = num(fl.air.tas), total = Math.max(high, num(fl.air.energy, high + v * v / 19.62));
    const go = target.runway ? IC.tune.hud_land_speed : IC.tune.hud_gate_speed, need = tgt.y + go * go / 19.62;
    const yH = Math.max(bot - h, bot - high * px), yT = Math.max(bot - h, bot - total * px), yN = clamp(bot - need * px, bot - h, bot);
    box(x, bot - h, w, h, 2, 'rgba(9,14,18,0.62)');
    ctx.fillStyle = '#efe6d2'; ctx.fillRect(x + 3, yH, w - 6, bot - yH);              // height
    ctx.fillStyle = AMBER; ctx.fillRect(x + 3, yT, w - 6, Math.max(0, yH - yT - 2)); // speed
    box(x, bot - h, w, h, 2, null, WARM, 1.6);
    const gap = total - need;
    if (gap < 0) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x + w / 2, yT - 3); ctx.lineTo(x + w / 2, yN); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.4; ctx.stroke(); ctx.setLineDash([]); }
    ctx.beginPath(); ctx.moveTo(x - 5, yN); ctx.lineTo(x + w + 9, yN); line(WARM, 2.6);
    ctx.beginPath(); ctx.moveTo(x + w + 3, yN); ctx.lineTo(x + w + 12, yN - 6); ctx.lineTo(x + w + 12, yN + 6); ctx.closePath(); ctx.fillStyle = WARM; ctx.fill();
    txt(target.runway ? 'Runway' : 'Gate ' + target.n, x + w + 17, yN, 17, WARM, 'left', 600);
    const yS = (yH + yT) / 2, yA = (yH + bot) / 2, clear = y => Math.abs(y - yN) > 21;
    if (yH - yT > 14 && clear(yS)) txt('speed', x + w + 11, yS, 16, AMBER);
    if (bot - yH > 14 && clear(yA) && Math.abs(yA - yS) > 18) txt('height', x + w + 11, yA, 16, WARM);
    txt('Energy', x - 3, bot - h - 19, 16, SOFT);
    const m = Math.round(Math.abs(gap) / 5) * 5;
    if (target.runway) { if (gap > 15) txt(m + ' m to lose', x - 3, bot + 21, 17, WARM); else txt('enough', x - 3, bot + 21, 17, WARM); }
    else txt(m + (gap < 0 ? ' m short' : ' m spare'), x - 3, bot + 21, 17, gap < 0 ? AMBER : WARM, 'left', gap < 0 ? 600 : 500);
  }
  function climb(x, mid, h, vs) { // vertical speed, up to 3000 ft/min each way
    const half = h * 0.36, full = 3000, y = mid - clamp(vs / full, -1, 1) * half;
    ctx.beginPath(); ctx.moveTo(x, mid - half); ctx.lineTo(x, mid + half);
    for (let i = -3; i <= 3; i++) { const t = mid - i / 3 * half; ctx.moveTo(x, t); ctx.lineTo(x + (i ? 8 : 13), t); } line(WARM, 1.5);
    ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x, y); line(AMBER, 4);
    ctx.beginPath(); ctx.moveTo(x + 2, y); ctx.lineTo(x + 15, y - 7); ctx.lineTo(x + 15, y + 7); ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill(); ctx.strokeStyle = HALO; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const POINTS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  function compass(hdg) {
    const cx = (X0 + X1) / 2, half = 170, px = 4.6, y = 66;
    for (let d = Math.ceil((hdg - half / px) / 5) * 5; d <= hdg + half / px; d += 5) {
      const x = cx + (d - hdg) * px, a = ((d % 360) + 360) % 360, name = POINTS[a];
      ctx.globalAlpha = Math.max(0.6, 1 - Math.pow(sat(Math.abs(x - cx) / half), 6));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + (a % 15 ? 6 : 11)); line(WARM, a % 15 ? 1.3 : 1.9);
      if ((name || a % 30 === 0) && Math.abs(x - cx) > 58 && Math.abs(x - cx) < half - 12) txt(name || String(a), x, y - 14, name ? 18 : 16, name ? WARM : SOFT, 'center', name ? 600 : 500);
    }
    ctx.globalAlpha = 1;
    const off = ((target.bearing - hdg + 540) % 360) - 180, bx = cx + clamp(off * px, -half, half), y2 = y + 15;
    ctx.beginPath(); // the way to the next gate; past the strip's end it turns sideways
    if (Math.abs(off * px) <= half) { ctx.moveTo(bx, y2); ctx.lineTo(bx - 8, y2 + 11); ctx.lineTo(bx + 8, y2 + 11); }
    else { const s = Math.sign(off); ctx.moveTo(bx + s * 10, y2 + 5); ctx.lineTo(bx - s * 3, y2 - 3); ctx.lineTo(bx - s * 3, y2 + 13); }
    ctx.closePath(); ctx.strokeStyle = HALO; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = AMBER; ctx.fill();
    box(cx - 37, y - 36, 74, 32, 2, 'rgba(9,14,18,0.9)', WARM, 1.8);
    const h = Math.round(hdg) % 360; figs((h < 10 ? '00' : h < 100 ? '0' : '') + h + '\u00b0', cx + 3, y - 20, 22, WARM, 'center', 600);
  }
  function systems(fl, S) { // throttle, flaps, gear: one row each, bottom left
    const x = X0 + M, bar = x + 78, bw = 96, s = fl.surf, y0 = VH - M - 76;
    const row = (i, name, val, col) => { txt(name, x, y0 + i * 32, 17, SOFT); txt(val, x + 248, y0 + i * 32, 18, col || WARM, 'right', 600); };
    const th = sat(num(s.throttle)), fp = sat(num(s.flaps)), gr = sat(num(s.gear));
    row(0, 'Throttle', Math.round(th * 100) + '%');
    box(bar, y0 - 6, bw, 12, 2, 'rgba(9,14,18,0.62)'); ctx.fillStyle = AMBER; ctx.fillRect(bar + 3, y0 - 3, (bw - 6) * th, 6); box(bar, y0 - 6, bw, 12, 2, null, WARM, 1.5);
    row(1, 'Flaps', fp < 0.03 ? 'Up' : fp > 0.97 ? 'Full' : Math.round(fp * 100) + '%');
    // A wing section whose trailing part really drops with the flaps.
    let y = y0 + 32; ctx.beginPath(); ctx.moveTo(bar + 62, y - 3); ctx.quadraticCurveTo(bar + 26, y - 12, bar + 6, y - 4); ctx.quadraticCurveTo(bar, y, bar + 8, y + 3); ctx.lineTo(bar + 62, y + 3); ctx.closePath();
    ctx.fillStyle = 'rgba(9,14,18,0.62)'; ctx.fill(); line(WARM, 1.6);
    const a = fp * 0.62; ctx.beginPath(); ctx.moveTo(bar + 66, y); ctx.lineTo(bar + 66 + Math.cos(a) * 27, y + Math.sin(a) * 27 * 0.62); line(fp > 0.03 ? AMBER : WARM, 3.4);
    const moving = gr > 0.02 && gr < 0.98; row(2, 'Gear', moving ? 'Moving' : gr > 0.5 ? 'Down' : 'Up', moving ? AMBER : WARM);
    y = y0 + 64; ctx.beginPath(); ctx.moveTo(bar, y - 8); ctx.lineTo(bar + bw, y - 8); line(WARM, 1.5);
    for (let i = 0; i < 3; i++) { // three legs that fold
      const lx = bar + 14 + i * 30 + (i === 2 ? 8 : 0), t = (1 - gr) * 1.5 * (i === 2 ? -1 : 1), ex = lx + Math.sin(t) * 12, ey = y - 7 + Math.cos(t) * 12;
      ctx.beginPath(); ctx.moveTo(lx, y - 8); ctx.lineTo(ex, ey); line(moving ? AMBER : WARM, 2);
      ctx.beginPath(); ctx.ellipse(ex, ey + 1, 5, 5, 0, 0, 7); ctx.fillStyle = gr > 0.98 ? WARM : INK; ctx.fill(); ctx.strokeStyle = moving ? AMBER : WARM; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }

  // ---- Race: clock, gate pips, splits ---------------------------------------------------------------
  function race(S, dt) {
    const x = X0 + M, w = figs(clockText(num(S.time)), x, 56, 48, WARM, 'left', 600), left = num(S.timeLeft, 1e9);
    if (left < 60 && S.phase !== 'done') {
      const hot = left < 15; txt('Time left', x + w + 20, 39, 16, hot ? RED : AMBER, 'left', 600); figs(left.toFixed(1), x + w + 20, 65, 26, hot ? RED : AMBER, 'left', 600);
    }
    const g = clamp(num(S.gate), 0, 8) | 0;
    for (let i = 0; i < 9; i++) { // eight leaning pips, then a runway for the landing
      const px = x + 4 + i * 23, y = 100, next = i === g, done = i < g || (i === 8 && S.phase === 'done'), h = next ? 11 : 8;
      ctx.beginPath();
      if (i < 8) { ctx.moveTo(px + 5, y - h); ctx.lineTo(px + 17, y - h); ctx.lineTo(px + 12, y + h); ctx.lineTo(px, y + h); }
      else { ctx.moveTo(px + 13, y - 10); ctx.lineTo(px + 23, y - 10); ctx.lineTo(px + 32, y + 10); ctx.lineTo(px + 4, y + 10); }
      ctx.closePath(); ctx.strokeStyle = HALO; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = next ? AMBER : done ? WARM : 'rgba(9,14,18,0.55)'; ctx.fill(); ctx.strokeStyle = next ? AMBER : WARM; ctx.lineWidth = 1.5; ctx.stroke();
      if (i === 8) { ctx.beginPath(); ctx.moveTo(px + 18, y - 6); ctx.lineTo(px + 18, y + 7); ctx.strokeStyle = next || done ? '#10161a' : WARM; ctx.lineWidth = 1.6; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]); }
    }
    const n = S.splits ? S.splits.length : 0;
    if (n > splitN && n > 0) { // a gate was passed: compare with the best flight
      const t = splitAt(S.splits, n - 1), b = best(), was = b ? splitAt(b.splits, n - 1) : NaN, d = t - was;
      splitText = 'Gate ' + n + '  ' + clockText(t); splitT = 4.5; splitGood = d <= 0;
      splitNote = Number.isFinite(d) ? Math.abs(d).toFixed(1) + (d <= 0 ? ' ahead of best' : ' behind best') : '';
    }
    splitN = n; splitT = Math.max(0, splitT - dt); if (S.time < 0.05) splitT = 0;
    if (splitT > 0) {
      ctx.globalAlpha = sat(splitT / 0.8); txt(splitText, x, 135, 19, WARM, 'left', 600);
      if (splitNote) { const tw = ctx.measureText(splitText).width; txt(splitNote, x + tw + 14, 135, 18, splitGood ? WARM : AMBER); }
      ctx.globalAlpha = 1;
    }
  }

  // ---- Out in the world: target, flight path, horizon, approach -----------------------------------------
  function readTarget(S, fl) {
    const i = num(S.gate) | 0; target.runway = i >= 8; target.n = i + 1;
    if (target.runway) tgt.set(IC.RUNWAY.x0 + IC.tune.course_aim_x, IC.RUNWAY.y, IC.RUNWAY.z); else tgt.copy(IC.gates[Math.max(0, i)].pos);
    tmp.copy(tgt).sub(fl.pos); target.dist = tmp.length(); target.bearing = (Math.atan2(tmp.x, -tmp.z) * RAD + 360) % 360;
  }
  const metres = d => (d >= 1000 ? Math.round(d / 10) * 10 : Math.round(d)) + ' m';
  /** Places the target's text first, so the thin lines can be cut out around it. Returns what to draw. */
  const mark = { on: false, x: 0, y: 0, s: 0, a: 1, edge: false, ang: 0 };
  function placeTarget(camera, T) {
    const L = X0 + 262, R = X1 - 206, B = VH - 176, cx = (L + R) / 2, cy = (T + B) / 2;
    project(tgt, camera); const f = camera.projectionMatrix.elements[5] * VH / 2;
    const inMid = pt.x > L && pt.x < R && pt.y > T && pt.y < B, wide = (pt.x > 40 && pt.x < X0 - 70 || pt.x > X1 + 70 && pt.x < VW - 40) && pt.y > 40 && pt.y < VH - 60;
    mark.on = label.on = true; const s = target.runway ? 'Runway  ' + metres(target.dist) : 'Gate ' + target.n + '  ' + metres(target.dist);
    font(20, 600); label.w = ctx.measureText(s).width + 14; label.h = 28; label.s = s;
    if (pt.front && (inMid || wide)) {
      mark.edge = false; mark.x = pt.x; mark.y = pt.y;
      const real = (target.runway ? 16 : 22) * 1.28 * f / Math.max(1, pt.z); mark.s = target.runway ? 22 : Math.max(24, real);
      mark.a = target.runway ? 1 : 1 - smooth(190, 330, real);
      const lo = inMid ? L : 10, hi = inMid ? R : VW - 10, below = mark.y + mark.s + 24, above = mark.y - mark.s - 26;
      label.x = clamp(mark.x, lo + label.w / 2, hi - label.w / 2);
      const hits = y => fpm.on && Math.abs(fpm.x - label.x) < label.w / 2 + 34 && Math.abs(fpm.y - y) < 32;
      let y = target.runway ? above : below; if (target.runway ? y < T + 14 || hits(y) : y > B - 14 || hits(y)) y = target.runway ? below : above;
      label.y = clamp(y, T + 14, B - 14); if (mark.a < 0.02) mark.on = label.on = false;
    } else { // off the screen, behind, or under the instruments: an arrow at the edge
      let dx, dy; if (pt.front) { dx = pt.x - cx; dy = pt.y - cy; } else { dx = pa.x; dy = -pa.y * 0.5; if (Math.abs(dx) < 1) dx = dx < 0 ? -1 : 1; }
      const q = Math.min((R - cx - 26) / Math.max(1e-3, Math.abs(dx)), (B - cy - 26) / Math.max(1e-3, Math.abs(dy)));
      mark.edge = true; mark.a = 1; mark.x = cx + dx * q; mark.y = cy + dy * q; mark.ang = Math.atan2(dy, dx);
      const c = Math.cos(mark.ang), sn = Math.sin(mark.ang);
      label.x = clamp(mark.x - c * (30 + label.w / 2), L + label.w / 2, R - label.w / 2); label.y = clamp(mark.y - sn * 46, T + 14, B - 14);
    }
  }
  function drawTarget(camera) {
    if (!mark.on) return; const { x, y, s } = mark; ctx.globalAlpha = mark.a;
    if (mark.edge) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(mark.ang);
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(-10 - i * 13, -17); ctx.lineTo(8 - i * 13, 0); ctx.lineTo(-10 - i * 13, 17); ctx.globalAlpha = i ? 0.6 : 1; line(AMBER, 5); }
      ctx.restore();
    } else if (target.runway) {
      const fade = smooth(300, 520, target.dist); let ok = fade > 0; const r = IC.RUNWAY, q = quad;
      for (let i = 0; i < 4 && ok; i++) { tmp.set(i === 0 || i === 3 ? r.x0 : r.x1, r.y, r.z + (i < 2 ? -0.5 : 0.5) * r.width); project(tmp, camera); ok = pt.front; q[i * 2] = pt.x; q[i * 2 + 1] = pt.y; }
      if (ok) { ctx.globalAlpha = fade; ctx.beginPath(); ctx.moveTo(q[0], q[1]); for (let i = 1; i < 4; i++) ctx.lineTo(q[i * 2], q[i * 2 + 1]); ctx.closePath(); line(AMBER, 2); ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.moveTo(x - 14, y - 19); ctx.lineTo(x, y - 6); ctx.lineTo(x + 14, y - 19); line(AMBER, 4);
    } else { // bevelled corners, like the corners of an eight-sided hoop, with a chevron on top
      const c = s * 0.36, e = s * 0.62; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1; ctx.moveTo(x + a * (e - c * 0.6), y + b * s); ctx.lineTo(x + a * e, y + b * s); ctx.lineTo(x + a * s, y + b * e); ctx.lineTo(x + a * s, y + b * (e - c * 0.6)); }
      line(AMBER, 3); const t = Math.min(12, s * 0.35);
      ctx.beginPath(); ctx.moveTo(x - t, y - s - t * 0.9); ctx.lineTo(x, y - s); ctx.lineTo(x + t, y - s - t * 0.9); line(AMBER, 3);
    }
    ctx.globalAlpha = mark.a; txt(label.s, label.x, label.y, 20, WARM, 'center', 600); ctx.globalAlpha = 1;
  }
  const quad = new Float64Array(8);
  function flightLines(camera, fl) { // subtle: a short horizon and where the aircraft is really going
    ctx.save(); ctx.beginPath(); ctx.rect(X0 + 262, 172, X1 - X0 - 468, VH - 348);
    if (label.on) ctx.rect(label.x - label.w / 2, label.y - label.h / 2, label.w, label.h);
    ctx.clip('evenodd');
    fwd.set(0, 0, -1).transformDirection(camera.matrixWorld); fwd.y = 0;
    if (fwd.lengthSq() > 0.05) {
      fwd.normalize(); project(tmp.copy(cam).addScaledVector(fwd, 9000), camera);
      if (pt.front) {
        const hx = pt.x, hy = pt.y; tmp.set(cam.x + fwd.x * 9000 - fwd.z * 900, cam.y, cam.z + fwd.z * 9000 + fwd.x * 900); project(tmp, camera);
        let dx = pt.x - hx, dy = pt.y - hy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; ctx.globalAlpha = 0.72; ctx.beginPath();
        for (const s of SIDES) { ctx.moveTo(hx + dx * 64 * s, hy + dy * 64 * s); ctx.lineTo(hx + dx * 142 * s, hy + dy * 142 * s); ctx.lineTo(hx + dx * 142 * s - dy * 8, hy + dy * 142 * s + dx * 8); }
        line(WARM, 1.5); ctx.globalAlpha = 1;
      }
    }
    if (fpm.on) {
      const { x, y } = fpm; ctx.beginPath(); ctx.moveTo(x + 7, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 7, y); ctx.lineTo(x, y - 7); ctx.closePath();
      ctx.moveTo(x - 7, y); ctx.lineTo(x - 24, y); ctx.moveTo(x + 7, y); ctx.lineTo(x + 24, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y - 16); line(WARM, 2);
    }
    ctx.restore();
  }
  const SIDES = [-1, 1];
  function approach(fl) { // glide path and centreline on one small cross, with the error in words
    const r = IC.RUNWAY, along = tgt.x - fl.pos.x; if (along < 40) return;
    const want = r.y + Math.tan(3.2 / RAD) * along, high = fl.pos.y - want, side = fl.pos.z - r.z; // flying +x, right is +z
    const x = X1 - M - 256, y = VH - M - 104, cx = x + 56, cy = y + 52, a = 38;
    const gy = clamp((Math.atan2(fl.pos.y - r.y, along) * RAD - 3.2) / 1.6, -1, 1), gx = clamp(Math.atan2(side, along + 300) * RAD / 4, -1, 1);
    box(x, y, 256, 104, 3, INK, 'rgba(255,246,228,0.5)', 1.4);
    ctx.strokeStyle = 'rgba(255,246,228,0.6)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = -2; i <= 2; i++) { const t = i * a / 2; ctx.moveTo(cx - 5, cy + t); ctx.lineTo(cx + 5, cy + t); ctx.moveTo(cx + t, cy - 5); ctx.lineTo(cx + t, cy + 5); } ctx.stroke();
    // The bars show where the path is: fly toward them.
    ctx.lineWidth = 3; ctx.strokeStyle = AMBER; ctx.beginPath(); ctx.moveTo(cx - a, cy + gy * a); ctx.lineTo(cx + a, cy + gy * a); ctx.moveTo(cx - gx * a, cy - a); ctx.lineTo(cx - gx * a, cy + a); ctx.stroke();
    ctx.fillStyle = WARM; ctx.beginPath(); ctx.moveTo(cx, cy - 5); ctx.lineTo(cx + 5, cy); ctx.lineTo(cx, cy + 5); ctx.lineTo(cx - 5, cy); ctx.fill();
    const okH = Math.abs(gy) < 0.22, okS = Math.abs(side) < 5, tx = x + 112;
    txt(okH ? 'On the path' : Math.round(Math.abs(high)) + ' m ' + (high > 0 ? 'high' : 'low'), tx, y + 34, 18, okH ? WARM : AMBER, 'left', 600);
    txt(okS ? 'On centreline' : Math.round(Math.abs(side)) + ' m ' + (side > 0 ? 'right' : 'left'), tx, y + 70, 18, okS ? WARM : AMBER, 'left', 600);
  }

  // ---- Words: prompts with keycaps, warnings, landing, crash -------------------------------------------
  const PAD = { Shift: 'RT', Ctrl: 'LT', Z: 'LT', S: 'Left stick', W: 'Left stick', A: 'Left stick', D: 'Left stick', Q: 'LB', E: 'RB', F: 'B', G: 'X', B: 'A', C: 'Y', R: 'Back', Esc: 'Start' };
  /** The pad button for a key, if the input module says so, else the usual one. */
  function padName(key) { const m = IC.Input && IC.Input.padNames; return (m && m[key]) || PAD[key] || key; }
  let wordsFor = '', words = [];
  function parse(s) { // "Hold [Shift] for power." -> words and keys, each knowing if a space comes before it
    const pad = IC.Input && IC.Input.lastDevice === 'pad', id = (pad ? 'p' : 'k') + s; if (id === wordsFor) return words;
    wordsFor = id; words = []; let gap = false;
    s = s.replace(/\b([Hh]old|[Pp]ress|with|or|and) (Shift|Ctrl|Back|[A-Z])\b/g, '$1 [=$2]'); // the coach names keys, or pad buttons, in plain text
    for (const bit of s.split(/(\[[^\]]+\])/)) {
      if (bit[0] === '[' && bit.length > 2) { const own = bit[1] === '=', n = bit.slice(own ? 2 : 1, -1), name = pad && !own ? padName(n) : n; const last = words[words.length - 1], prev = words[words.length - 2];
        if (pad && last && prev && prev.key && prev.t === name && /^(or|and|\/)$/.test(last.t)) { words.pop(); continue; } // "[Ctrl] or [Z]" is one trigger on a pad
        words.push({ t: name, key: true, gap }); gap = false; continue; }
      const parts = bit.split(' '); parts.forEach((w, i) => { if (i) gap = true; if (w) { words.push({ t: w, key: false, gap }); gap = false; } });
    }
    return words;
  }
  function measure(list, size) { font(size, 500); const sp = size * 0.28; for (const w of list) w.w = w.key ? Math.max(size * 1.3, ctx.measureText(w.t).width + size * 0.8) : ctx.measureText(w.t).width; return sp; }
  function lineOf(list, a, b, x, y, size, sp, col) {
    for (let i = a; i < b; i++) {
      const w = list[i]; if (w.gap && i > a) x += sp * (w.key || list[i - 1].key ? 1.5 : 1);
      if (w.key) { // a small key: raised face, thicker lower edge
        const h = size * 1.34; box(x, y - h / 2, w.w, h + 2, 5, '#6f675a'); box(x, y - h / 2, w.w, h - 2, 5, '#fff6e4');
        font(size * 0.86, 600); ctx.textAlign = 'center'; ctx.fillStyle = '#12181c'; ctx.fillText(w.t, x + w.w / 2, y - 1 + size * 0.3);
      } else { font(size, 500); ctx.textAlign = 'left'; ctx.fillStyle = col; ctx.fillText(w.t, x, y + size * 0.35); }
      x += w.w;
    }
  }
  const spanOf = (list, a, b, sp) => { let w = 0; for (let i = a; i < b; i++) w += list[i].w + (list[i].gap && i > a ? sp * (list[i].key || list[i - 1].key ? 1.5 : 1) : 0); return w; };
  /** A calm panel, up to three lines: low centre, or at the top in the cockpit, clear of the instruments. Returns its lower edge. */
  function prompt(s, atTop) {
    const list = parse(s), cx = (X0 + X1) / 2, room = Math.min(640, X1 - X0 - 2 * (atTop ? 380 : M + 262)) - 44; let size = 23, sp, breaks;
    for (;;) { // smaller only when three lines are not enough
      sp = measure(list, size); breaks = [0];
      for (let i = 1; i < list.length; i++) if (list[i].gap && spanOf(list, breaks[breaks.length - 1], i + 1, sp) > room) breaks.push(i);
      if (breaks.length <= 3 || size <= 17) break; size -= 2;
    }
    breaks.push(list.length); const lh = size * 1.52; let w = 0; for (let i = 0; i + 1 < breaks.length; i++) w = Math.max(w, spanOf(list, breaks[i], breaks[i + 1], sp));
    const n = breaks.length - 1, h = n * lh + 18, y = atTop ? 28 : VH - M - h; box(cx - w / 2 - 22, y, w + 44, h, 4, 'rgba(9,14,18,0.8)');
    for (let i = 0; i < n; i++) lineOf(list, breaks[i], breaks[i + 1], cx - spanOf(list, breaks[i], breaks[i + 1], sp) / 2, y + 9 + lh * (i + 0.5), size, sp, WARM);
    return y + h;
  }
  const warn = { s: '', red: false };
  function findWarning(S, fl, dt) {
    const a = fl.air, agl = num(a.agl, fl.pos.y), landing = S.phase === 'land'; warn.s = ''; warn.red = false;
    if (fl.onGround || S.phase === 'crashed' || S.phase === 'done' || S.landing) { wrongT = 0; return; }
    let low = false; // is there ground in the way within the next seconds?
    const ahead = IC.tune.hud_pull_up; for (let i = 1; i <= 4 && !low; i++) { const t = ahead * i / 4; const g = Math.max(0, IC.World ? IC.World.height(fl.pos.x + fl.vel.x * t, fl.pos.z + fl.vel.z * t) : 0); low = fl.pos.y + fl.vel.y * t < g + 1; }
    if (landing && target.dist < 1600 || S.phase === 'roll') low = low && fl.vel.y < -6;
    tmp.copy(tgt).sub(fl.pos).normalize(); const sp = fl.vel.length();
    const away = sp > 15 && target.dist > 200 && tmp.dot(fl.vel) / sp < -0.25; wrongT = away ? wrongT + dt : 0;
    if (num(a.stall) > 0.5) { warn.s = 'Stall: lower the nose'; warn.red = true; }
    else if (low) { warn.s = 'Pull up'; warn.red = true; }
    else if (landing && num(fl.surf.gear) < 0.5 && target.dist < 1500 && agl < 160) { warn.s = 'Gear is up: press [G]'; warn.red = true; }
    else if (wrongT > 2.5 && !S.missed) warn.s = target.runway ? 'Wrong way: turn to the runway' : 'Wrong way: turn to gate ' + target.n;
  }
  let warnWords = { s: '', list: [] };
  function drawWarning(y) {
    if (!warn.s) return; const cx = (X0 + X1) / 2, size = 22, col = warn.red ? RED : AMBER;
    if (warnWords.s !== warn.s) { wordsFor = ''; warnWords = { s: warn.s, list: parse(warn.s) }; wordsFor = ''; }
    const sp = measure(warnWords.list, size), w = spanOf(warnWords.list, 0, warnWords.list.length, sp) + 68;
    ctx.globalAlpha = warn.red && !calm() ? 0.8 + 0.2 * Math.cos(blink * 9) : 1;
    box(cx - w / 2, y - 21, w, 42, 3, 'rgba(14,12,12,0.9)', col, 2);
    const x = cx - w / 2 + 26; ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x + 12, y + 10); ctx.lineTo(x - 12, y + 10); ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); ctx.moveTo(x, y + 6); ctx.lineTo(x, y + 6.6); ctx.stroke();
    lineOf(warnWords.list, 0, warnWords.list.length, cx - w / 2 + 48, y, size, sp, col); ctx.globalAlpha = 1;
  }
  const landingFacts = l => [[num(l.sink).toFixed(1) + ' m/s', 'Sink rate'], [Math.abs(num(l.offset)).toFixed(1) + ' m', 'Off centre'], [Math.round(num(l.speed) * KT) + ' kt', 'Touchdown']];
  function landing(l) {
    const cx = (X0 + X1) / 2, y = 172, w = 470; box(cx - w / 2, y, w, 124, 4, 'rgba(9,14,18,0.84)');
    txt('Landing: ' + String(l.grade || 'down'), cx, y + 30, 25, AMBER, 'center', 600);
    landingFacts(l).forEach((f, i) => { const x = cx + (i - 1) * 150; txt(f[0], x, y + 69, 24, WARM, 'center', 600); txt(f[1], x, y + 98, 16, SOFT, 'center'); });
  }
  function crash(S, dt) {
    crashT += dt; const a = calm() ? 1 : sat(crashT / 0.25), g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.1, VW / 2, VH / 2, Math.hypot(VW, VH) * 0.52);
    g.addColorStop(0, 'rgba(96,98,100,0.34)'); g.addColorStop(0.55, 'rgba(52,54,57,0.62)'); g.addColorStop(1, 'rgba(14,15,17,0.93)');
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    const back = num(S.gate) > 0 ? 'Back to gate ' + S.gate : 'Back to the runway', cx = (X0 + X1) / 2, y = VH * 0.36;
    const why = /^([^.]+)\. Back to/.exec(S.prompt || ''); // what was hit, in the coach's words
    txt(why ? why[1] : 'Crashed', cx, y, 66, WARM, 'center', 600); txt(back, cx, y + 58, 28, AMBER, 'center', 600); ctx.globalAlpha = 1;
  }

  /** The outline check: a name under each figure, and nothing else. */
  function figures(fl, camera) {
    for (const f of FIGURES) { project(tmp.set(f[1], f[2], f[3]).add(fl.pos), camera); if (pt.front) txt(f[0], pt.x, pt.y, 26, WARM, 'center', 600); }
  }
  const FIGURES = [['Aircraft', 0, -3.4, 0], ['Race gate', 2, -4.4, -12]]; // metres from the aircraft, a little below each one

  /** Draws the flight display for this frame. view is 'chase' or 'cockpit'; only the play scene shows it. */
  function draw(dt, view, scene, S, fl, camera) {
    if (!ctx) return; resize();
    if (scene !== 'play' && scene !== 'figures' || !S || !fl) { if (!clean) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); clean = true; } if (scene === 'title') { splitN = 0; splitT = 0; } return; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(k, 0, 0, k, 0, 0); clean = false;
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.globalAlpha = 1; blink += dt;
    camera.updateMatrixWorld(); cam.setFromMatrixPosition(camera.matrixWorld);
    if (scene === 'figures') { figures(fl, camera); return; } readTarget(S, fl);
    if (S.phase === 'crashed') { crash(S, dt); race(S, dt); return; } crashT = 0;
    const cockpit = view === 'cockpit', a = fl.air, speed = fl.vel.length();
    findWarning(S, fl, dt); const over = S.landing || S.phase === 'done';
    fpm.on = false;
    if (!cockpit && !fl.onGround && speed > 15) { project(tmp.copy(cam).addScaledVector(fl.vel, 3000 / speed), camera); fpm.on = pt.front && pt.x > X0 + 288 && pt.x < X1 - 232 && pt.y > 190 && pt.y < VH - 194; fpm.x = pt.x; fpm.y = pt.y; }
    if (!over) { placeTarget(camera, cockpit ? 222 : 172); if (!cockpit) flightLines(camera, fl); drawTarget(camera); }
    const top = 196, bot = VH - 192, h = Math.min(420, bot - top), mid = (top + bot) / 2, kt = Math.max(0, num(a.ias) * KT), ft = fl.pos.y * FT;
    const lx = X0 + M + 6, rx = X1 - M - 134;
    if (!cockpit) {
      compass((num(a.heading) % 360 + 360) % 360);
      tape(lx, 84, mid, h, kt, 3.6, 5, 20, 1); tape(rx, 100, mid, h, ft, 0.62, 20, 100, -1, Number.isFinite(a.agl) ? (fl.pos.y - a.agl) * FT : 0);
      climb(X1 - M - 18, mid, h, num(a.vs) * FT * 60); systems(fl, S);
      const vs = Math.round(num(a.vs) * FT * 6) * 10; txt(Math.abs(vs) < 50 ? 'Level' : (vs > 0 ? 'Up ' : 'Down ') + Math.abs(vs) + ' ft/min', X1 - M + 6, mid + h / 2 + 21, 17, WARM, 'right');
    }
    txt('Speed kt', lx + (cockpit ? 0 : 84), cockpit ? mid - 44 : mid - h / 2 - 19, 16, SOFT, cockpit ? 'left' : 'right');
    txt('Altitude ft', rx, cockpit ? mid - 44 : mid - h / 2 - 19, 16, SOFT, 'left');
    readout(lx, 84, mid, String(Math.round(kt)), 1); readout(rx, 100, mid, String(Math.round(ft)), -1);
    energy(X0 + M + 118, mid, cockpit ? Math.min(h, 260) : h, S, fl);
    race(S, dt);
    const low = S.prompt ? prompt(S.prompt, cockpit) : 0;
    if (over) { if (S.landing) landing(S.landing); } else { drawWarning(cockpit ? Math.max(60, low + 32) : 128); if (target.runway) approach(fl); }
    const st = IC.settings.showFps && IC.Render && IC.Render.stats;
    if (st) txt(Math.round(num(st.fps)) + ' fps  ' + num(st.ms).toFixed(1) + ' ms  ' + Math.round(num(st.w)) + ' x ' + Math.round(num(st.h)), X1 - M + 6, 40, 16, WARM, 'right');
  }

  // ==== Menus =====================================================================================
  let ui, onAct = () => {}, screen = '', live = null, picking = false, tab = 0, last = null;
  const screens = {}, refresh = [];
  const act = name => onAct(name);
  const html = (tag, cls, inner) => { const e = document.createElement(tag); if (cls) e.className = cls; if (inner !== undefined) e.innerHTML = inner; return e; };
  const safe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const button = (text, action, cls) => '<button type="button" data-nav data-act="' + action + '" class="btn ' + (cls || '') + '"><span>' + text + '</span></button>';
  const keys = a => a.map(t => '<kbd>' + t + '</kbd>').join('');
  const pads = a => a.map(t => '<span class="pad">' + t + '</span>').join('');
  const CONTROLS = [
    [['Throttle up', ['Shift'], ['Shift']], ['Throttle down', ['Ctrl', 'Z'], ['Ctrl']], ['Nose down, up', ['W', 'S'], ['W']], ['Roll left, right', ['A', 'D'], ['A']]],
    [['Rudder', ['Q', 'E'], ['Q', 'E']], ['Flaps', ['F'], ['F']], ['Landing gear', ['G'], ['G']], ['Brakes', ['B'], ['B']]],
    [['Camera', ['C'], ['C']], ['Back to last gate', ['R'], ['R']], ['Pause', ['Esc'], ['Esc']], ['Mute', ['M'], []]],
  ];
  function controls() {
    return '<section class="controls" aria-label="Controls">' + CONTROLS.map(col => '<table><thead><tr><th scope="col">Control</th><th scope="col">Keys</th><th scope="col">Pad</th></tr></thead><tbody>' +
      col.map(r => '<tr><th scope="row">' + r[0] + '</th><td>' + keys(r[1]) + '</td><td>' + (r[2].length ? pads(r[2].map(padName)) : '') + '</td></tr>').join('') + '</tbody></table>').join('') + '</section>';
  }
  /** The circuit seen from above, drawn from the same curve the gates stand on. */
  function courseMap(cls) {
    const pts = IC.curve.getSpacedPoints(180), x = v => ((v + 4100) / 19).toFixed(1), y = v => ((v + 1500) / 19).toFixed(1), r = IC.RUNWAY;
    const d = pts.map((p, i) => (i ? 'L' : 'M') + x(p.x) + ' ' + y(p.z)).join('');
    const gates = IC.gates.map(g => { const l = Math.hypot(g.dir.x, g.dir.z) || 1, a = -g.dir.z / l * 190, b = g.dir.x / l * 190; return '<path class="g" d="M' + x(g.pos.x - a) + ' ' + y(g.pos.z - b) + 'L' + x(g.pos.x + a) + ' ' + y(g.pos.z + b) + '"/>'; }).join('');
    return '<svg class="' + cls + '" viewBox="0 0 408 276" aria-hidden="true"><path class="bed" d="' + d + '"/><path class="run" pathLength="1" d="' + d + '"/>' + gates + '<path class="strip" d="M' + x(r.x0) + ' ' + y(r.z) + 'L' + x(r.x1) + ' ' + y(r.z) + '"/></svg>';
  }
  const tone = (hex, f) => { const n = parseInt(hex.slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(c => Math.round(clamp(f > 1 ? lerp(c, 255, f - 1) : c * f, 0, 255))).join(',') + ')'; };
  /** An eight-sided struck medal, one facet for each gate, with the aircraft from above. */
  function medal(kind) {
    const base = { gold: '#dda33a', silver: '#b9bfc3', bronze: '#b0703f' }[kind], P = (r, i) => { const a = (i + 0.5) * Math.PI / 4; return (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); };
    let f = '';
    for (let i = 0; i < 8; i++) { const a = (i + 1) * Math.PI / 4, lit = 0.5 - 0.5 * Math.cos(a - Math.PI * 0.25);
      if (base) f += '<path fill="' + tone(base, 0.55 + lit * 0.85) + '" d="M' + P(92, i) + 'L' + P(92, i + 1) + 'L' + P(72, i + 1) + 'L' + P(72, i) + 'Z"/><path fill="' + tone(base, 1.2 - lit * 0.6) + '" d="M' + P(72, i) + 'L' + P(72, i + 1) + 'L' + P(66, i + 1) + 'L' + P(66, i) + 'Z"/>'; }
    const oct = r => { let d = ''; for (let i = 0; i < 8; i++) d += (i ? 'L' : 'M') + P(r, i); return d + 'Z'; };
    const half = 'M0 -47C4 -45 6 -40 7 -33L8 -15L50 -9Q55 -8 55 -3L54 4L8 10L5 33L20 38L20 44L0 47', plane = s => '<path transform="scale(' + s + ' 1)" d="' + half + 'Z"/>';
    if (!base) return '<svg class="medal none" viewBox="-104 -104 208 208" role="img" aria-label="No medal"><path d="' + oct(92) + '"/><path d="' + oct(70) + '"/><g transform="rotate(38) scale(.92)">' + plane(1) + plane(-1) + '</g></svg>';
    return '<svg class="medal" viewBox="-104 -150 208 256" role="img" aria-label="' + kind + ' medal"><path fill="#f3e8d0" d="M-52 -150H-8L18 -78H-22Z"/><path fill="#b8322a" d="M-38 -150H-22L4 -78H-10Z"/><path fill="#d9ccb0" d="M52 -150H8L-18 -78H22Z"/><path fill="#8f241e" d="M38 -150H22L-4 -78H10Z"/>' + f +
      '<path fill="' + tone(base, 0.62) + '" d="' + oct(66) + '"/><g fill="' + tone(base, 0.36) + '" transform="translate(2 3) rotate(38) scale(.92)">' + plane(1) + plane(-1) + '</g><g fill="' + tone(base, 1.42) + '" transform="rotate(38) scale(.92)">' + plane(1) + plane(-1) + '<path d="M-15 -45H15V-42.5H-15Z"/></g></svg>';
  }

  // ---- Settings, each with a plain name and a plain line about what it does ------------------------------
  const LV = [[0, 'Off'], [1, 'Low'], [2, 'High'], [3, 'Ultra']], LEAST = [[0, 'Least'], [1, 'Low'], [2, 'High'], [3, 'Ultra']];
  const pct = v => Math.round(v * 100) + '%';
  const GROUPS = [
    ['Picture', [
      ['preset', 'pick', 'Quality preset', 'Sets most picture options at once. Lower is faster.', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]],
      ['aa', 'pick', 'Edge smoothing', 'Temporal is the cleanest. It also does the temporal upscaling when render scale is below 100%.', [['off', 'Off'], ['fxaa', 'Fast'], ['taa', 'Temporal']]],
      ['sharpen', 'range', 'Sharpening', 'Brings back fine detail after smoothing.', [0, 1, 0.05, pct]],
      ['shadows', 'pick', 'Object shadows', 'Shadows cast by the plane, trees and buildings.', LV],
      ['clouds', 'pick', 'Clouds', 'How finely the clouds are drawn. Costly on slower machines.', LEAST],
      ['fog', 'pick', 'Haze and light shafts', 'Low mist over the sea, and sunbeams past the cliffs.', LV],
      ['ao', 'pick', 'Ambient occlusion', 'Soft darkening where surfaces meet.', LV],
      ['reflections', 'pick', 'Water reflections', 'Mirrors the coast in the sea. The sky always reflects.', LV],
      ['trees', 'pick', 'Trees', 'How many trees, and how far away they are drawn.', LEAST],
      ['terrain', 'pick', 'Ground detail', 'How fine the shape of the land is.', LEAST],
      ['bounce', 'switch', 'Bounced light', 'Sunlight that reflects off the land onto shaded slopes.'],
      ['parallax', 'switch', 'Deep ground texture', 'Gives rock and grass real depth up close.'],
      ['anisotropy', 'select', 'Texture filtering', 'Keeps the runway and ground sharp at shallow angles.', [[1, 'Off'], [2, '2x'], [4, '4x'], [8, '8x'], [16, '16x']]],
      ['bloom', 'switch', 'Glow', 'A soft glow around the sun and bright glints.'],
      ['motionBlur', 'switch', 'Motion blur', 'Blurs things that pass quickly.'],
      ['grain', 'switch', 'Film grain', 'A fine grain that hides banding in the sky.'],
    ]],
    ['Speed', [
      ['resScale', 'range', 'Render scale', 'Draws fewer pixels, then scales up to your window. Lower is faster.', [0.5, 1, 0.05, pct]],
      ['dynamicRes', 'switch', 'Dynamic resolution', 'Lowers the render scale by itself when the frame rate drops.'],
      ['targetFps', 'select', 'Target frame rate', 'The rate dynamic resolution tries to hold.', [[30, '30'], [60, '60'], [90, '90'], [120, '120'], [144, '144']]],
      ['frameCap', 'select', 'Frame cap', 'No cap runs at your display\u2019s refresh rate. A browser cannot go faster.', [[0, 'No cap'], [30, '30'], [60, '60'], [90, '90'], [120, '120'], [144, '144']]],
      ['showFps', 'switch', 'Show frame rate', 'Frame rate, frame time and render size, top right.'],
    ]],
    ['Controls', [
      ['assist', 'switch', 'Flying assists', 'Helps level the wings and keeps you out of stalls. Turn off for the raw aircraft.'],
      ['invertPitch', 'switch', 'Invert pitch', 'Swaps nose up and nose down.'],
      ['rumble', 'range', 'Rumble strength', 'For gamepads that can shake.', [0, 1, 0.1, pct]],
    ]],
    ['Sound', [
      ['volMaster', 'range', 'Master volume', 'Everything you hear.', [0, 1, 0.05, pct]],
      ['volEngine', 'range', 'Engine', 'Engine and propeller.', [0, 1, 0.05, pct]],
      ['volWorld', 'range', 'Wind and world', 'Wind, sea and the island.', [0, 1, 0.05, pct]],
      ['volCues', 'range', 'Signals', 'Gate chimes, warnings and menu sounds.', [0, 1, 0.05, pct]],
    ]],
    ['Screen', [
      ['fov', 'range', 'Field of view', 'Wider shows more around you and feels faster.', [45, 95, 1, v => Math.round(v) + '\u00b0']],
      ['hudScale', 'range', 'Display size', 'Size of the speed, height and race figures.', [0.8, 1.4, 0.05, pct]],
      ['hudWide', 'switch', 'Use the full width', 'On an ultrawide screen, moves the figures out to the edges.'],
      ['reducedMotion', 'switch', 'Reduced motion', 'Removes camera shake, slides and pulsing.'],
    ]],
  ];
  function row(def) {
    const [key, kind, name, desc, o] = def, r = html('div', 'row'), id = 'set-' + key, about = 'aria-labelledby="' + id + '-n" aria-describedby="' + id + '-d"';
    let c;
    if (kind === 'switch') c = '<button type="button" role="switch" data-nav id="' + id + '" ' + about + ' class="switch"><i></i><b></b></button>';
    else if (kind === 'range') c = '<input type="range" data-nav id="' + id + '" ' + about + ' min="' + o[0] + '" max="' + o[1] + '" step="' + o[2] + '"><output for="' + id + '"></output>';
    else if (kind === 'select') c = '<span class="sel"><select data-nav id="' + id + '" ' + about + '>' + o.map(v => '<option value="' + v[0] + '">' + v[1] + '</option>').join('') + '</select></span>';
    else c = '<div class="pick" role="radiogroup" data-nav id="' + id + '" ' + about + '>' + o.map(v => '<button type="button" role="radio" data-v="' + v[0] + '">' + v[1] + '</button>').join('') + '</div>';
    r.innerHTML = '<div class="what"><b id="' + id + '-n">' + name + '</b><p id="' + id + '-d">' + desc + '</p></div><div class="ctl">' + c + '</div>';
    const f = r.querySelector('#' + id), cast = v => typeof IC.SETTINGS[key] === 'number' ? Number(v) : v;
    if (kind === 'switch') { f.onclick = () => IC.setSetting(key, !IC.settings[key]); refresh.push(() => { const on = !!IC.settings[key]; f.setAttribute('aria-checked', on); f.lastChild.textContent = on ? 'On' : 'Off'; }); }
    else if (kind === 'range') { const out = r.querySelector('output'); f.oninput = () => IC.setSetting(key, cast(f.value)); refresh.push(() => { const v = IC.settings[key]; if (Number(f.value) !== v) f.value = v; f.style.setProperty('--p', sat((v - o[0]) / (o[1] - o[0]))); out.textContent = o[3](v); f.setAttribute('aria-valuetext', o[3](v)); }); }
    else if (kind === 'select') { f.onchange = () => { picking = false; IC.setSetting(key, cast(f.value)); }; f.onpointerdown = () => { picking = !picking; }; f.onblur = () => { picking = false; }; refresh.push(() => { f.value = String(IC.settings[key]); }); }
    else {
      const bs = [...f.children]; bs.forEach(b => { b.onclick = () => IC.setSetting(key, cast(b.dataset.v)); });
      refresh.push(() => { let any = false; bs.forEach(b => { const on = b.dataset.v === String(IC.settings[key]); any = any || on; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }); if (!any) bs[0].tabIndex = 0;
        if (key === 'preset') r.querySelector('p').textContent = any ? desc : 'Custom: you changed one of the options below.'; });
    }
    return r;
  }
  function buildSettings() {
    const s = screens.settings, head = html('header', '', '<h1>Settings</h1>'), tabs = html('div', 'tabs'), body = html('div', 'body');
    tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Settings groups'); tabs.dataset.nav = '';
    GROUPS.forEach((g, i) => {
      const t = html('button', '', g[0]), p = html('div', 'group'); t.type = 'button'; t.id = 'tab-' + i; t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', 'group-' + i); t.onclick = () => openTab(i);
      p.id = 'group-' + i; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'tab-' + i); g[1].forEach(d => p.append(row(d))); tabs.append(t); body.append(p);
    });
    const foot = html('footer', '', button('Back', 'back', 'main') + '<button type="button" data-nav class="btn" id="set-reset"><span>Reset to defaults</span></button>');
    head.append(tabs); s.append(head, body, foot);
    foot.querySelector('#set-reset').onclick = () => { // presets last, so the name stays right. Only what changed: some options rebuild shaders
      for (const key in IC.SETTINGS) if (key !== 'preset' && IC.settings[key] !== IC.SETTINGS[key]) IC.setSetting(key, IC.SETTINGS[key]);
      if (IC.settings.preset !== IC.SETTINGS.preset) IC.setSetting('preset', IC.SETTINGS.preset);
    };
    openTab(0);
  }
  function openTab(i) {
    tab = clamp(i, 0, GROUPS.length - 1); const s = screens.settings;
    s.querySelectorAll('[role=tab]').forEach((t, n) => { t.setAttribute('aria-selected', n === tab); t.tabIndex = n === tab ? 0 : -1; });
    s.querySelectorAll('.group').forEach((g, n) => { g.hidden = n !== tab; }); s.querySelector('.body').scrollTop = 0;
  }

  // ---- The screens ----------------------------------------------------------------------------------
  function fillTitle() {
    const b = best(); screens.title.innerHTML = '<div class="lead"><h1>Island<br>Circuit</h1><p class="say">Take off, fly eight gates against the clock, then land.</p><nav class="menu">' + button('Fly', 'start', 'main big') + button('Settings', 'settings', 'big') + '</nav>' +
      (b ? '<p class="bestline">Best time <b>' + clockText(b.total) + '</b></p>' : '') + '</div><div class="band">' + controls() + '<figure>' + courseMap('map') + '<figcaption>Eight gates, ' + Math.round(IC.curve.getLength() / 1000) + ' km</figcaption></figure></div>';
  }
  function fillPause(S) {
    const g = num(S && S.gate); screens.pause.innerHTML = '<div class="lead"><h1>Paused</h1><p class="say">' + (S ? '<b>' + clockText(num(S.time)) + '</b> on the clock. ' + (g >= 8 ? 'Next: land.' : 'Next: gate ' + (g + 1) + ' of 8.') : '') + '</p><nav class="menu tall">' +
      button('Resume', 'resume', 'main') + button('Restart flight', 'restart') + button('Settings', 'settings') + button('Back to title', 'quit') + '</nav></div><div class="band">' + controls() + '</div>';
  }
  function medalLine(kind) { // the next medal up, and how far off it was
        const next = { gold: '', silver: 'gold', bronze: 'silver' }[kind], n = next === undefined ? 'bronze' : next; const t = n ? IC.tune['course_' + n] : 0;
    return n ? n[0].toUpperCase() + n.slice(1) + ' is ' + clockText(t) + ' or under.' : '';
  }
  const WHY = { time: 'Out of time', timeout: 'Out of time', 'out of time': 'Out of time' };
  function fillEnd(name, S) {
    S = S || {}; const r = S.result || {}, ok = name === 'results' && r.ok !== false, kind = String(r.medal || '').toLowerCase(), has = /^(gold|silver|bronze)$/.test(kind), l = S.landing || r.landing;
    if (ok && r.isBest) keepSplits(S); const b = best(); if (b && r.best > 0) b.total = r.best;
    const time = num(r.time, num(S.time)), total = num(r.total, time), pen = Math.max(0, num(r.penalty, l ? num(l.penalty, total - time) : total - time)), n = clamp(num(S.gate), 0, 8);
    const title = ok ? (has ? kind[0].toUpperCase() + kind.slice(1) : 'Flight complete') : WHY[String(r.reason || 'time').toLowerCase()] || safe(r.reason);
    const say = ok ? (r.isBest ? 'Your best flight yet. ' : '') + medalLine(has ? kind : '') : S.gained ? safe(S.gained) + '.' : n >= 8 ? 'All eight gates passed, but not landed.' : 'You passed ' + n + ' of 8 gates.';
    const facts = ok ? '<dl class="sum"><div><dt>Flight time</dt><dd>' + clockText(time) + '</dd></div><div><dt>Landing penalty</dt><dd>+' + pen.toFixed(1) + '</dd></div><div class="total"><dt>Total</dt><dd>' + clockText(total) + '</dd></div>' + (b ? '<div><dt>Best</dt><dd>' + clockText(b.total) + '</dd></div>' : '') + '</dl>' :
      '<dl class="sum"><div class="total"><dt>Flight time</dt><dd>' + clockText(time) + '</dd></div>' + (num(S.crashes) ? '<div><dt>Crashes</dt><dd>' + S.crashes + '</dd></div>' : '') + (b ? '<div><dt>Best</dt><dd>' + clockText(b.total) + '</dd></div>' : '') + '</dl>';
    let prev = 0; const rows = Array.from({ length: 8 }, (_, i) => { const t = splitAt(S.splits, i), was = b && !r.isBest ? splitAt(b.splits, i) : NaN, d = t - was, leg = t - prev; prev = t;
      return '<tr' + (i < n || Number.isFinite(t) ? '' : ' class="no"') + '><th scope="row">Gate ' + (i + 1) + '</th><td>' + (Number.isFinite(t) ? clockText(t) : i < n ? 'Passed' : 'Not reached') + '</td><td>' + (Number.isFinite(d) ? (d <= 0 ? '\u2212' : '+') + Math.abs(d).toFixed(1) : Number.isFinite(leg) ? leg.toFixed(1) : '') + '</td></tr>'; }).join('');
    const versus = b && !r.isBest && b.splits.length > 0, land = l ? '<section class="land"><h2>Landing: ' + safe(l.grade || 'down') + '</h2><dl>' + landingFacts(l).map(f => '<div><dd>' + f[0] + '</dd><dt>' + f[1] + '</dt></div>').join('') + '</dl></section>' : '';
    screens.end.innerHTML = '<div class="sheet"><div class="lead">' + (ok ? medal(has ? kind : '') : '') + '<h1>' + title + '</h1><p class="say">' + say + '</p>' + facts + '<nav class="menu">' + button('Fly again', 'restart', 'main') + button('Back to title', 'quit') + '</nav></div>' +
      '<div class="side"><table class="splits"><thead><tr><th scope="col">Splits</th><th scope="col">Clock</th><th scope="col">' + (versus ? 'Vs best' : 'Leg, s') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' + land + '</div></div>';
  }
  function fit() { const h = innerHeight, u = Math.min(h < 1080 ? 0.3 + 0.7 * h / 1080 : h / 1080, innerWidth / 1280); ui.style.setProperty('--u', u.toFixed(4) + 'px'); }

  /** Switches to a scene's menu: title, pause, settings, results, over, loading; anything else hides them all. */
  function show(name, S) {
    const was = screen; live = S || live; screen = name; picking = false;
    if (name === 'title') fillTitle(); else if (name === 'pause') fillPause(live); else if (name === 'results' || name === 'over') fillEnd(name, live); else if (name === 'settings' && was !== 'settings') openTab(0);
    const on = name === 'results' || name === 'over' ? 'end' : name; for (const id in screens) screens[id].hidden = id !== on;
    ui.dataset.still = calm() ? '1' : '';
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur && !screens[on]) document.activeElement.blur();
    if (screens[on] && name !== 'loading') { const list = items(); const back = name !== 'settings' && was === 'settings' && list.find(e => e.dataset.act === 'settings'); focus(back || list[0]); }
  }
  const items = () => { const s = screens[screen === 'results' || screen === 'over' ? 'end' : screen]; return s && screen !== 'loading' ? [...s.querySelectorAll('[data-nav]')].filter(e => !e.closest('[hidden]')) : []; };
  function focus(e) { if (!e) return; last = e; const t = e.matches('[role=radiogroup],[role=tablist]') ? e.querySelector('[tabindex="0"]') : e; t.focus({ preventScroll: true }); if (e.closest('.body')) e.closest('.row').scrollIntoView({ block: 'nearest' }); }
  /** Moves the menu focus or presses the focused control: arrows, Enter, Escape. True if the menu used it. */
  function navigate(code) {
    const list = items(); if (!list.length) return false;
    if (picking) { if (code === 'Enter' || code === 'Escape') picking = false; return true; } // an open drop-down has the keys
    if (code === 'Escape') { if (screen === 'title') return false; act(screen === 'pause' ? 'resume' : screen === 'settings' ? 'back' : 'quit'); return true; }
    let i = list.indexOf(document.activeElement && document.activeElement.closest('[data-nav]')); if (i < 0) i = list.indexOf(last);
    const cur = list[i]; if (!cur) { focus(list[0]); return true; }
    const side = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0, group = cur.matches('[role=radiogroup],[role=tablist]');
    if (side && group) { const a = [...cur.children], at = a.findIndex(b => b.tabIndex === 0 && b.getAttribute(cur.matches('[role=tablist]') ? 'aria-selected' : 'aria-checked') === 'true'), to = a[clamp(at + side, 0, a.length - 1)]; to.click(); focus(cur); return true; }
    if (side && cur.type === 'range') { side > 0 ? cur.stepUp() : cur.stepDown(); cur.oninput(); return true; }
    if (side && cur.tagName === 'SELECT') { cur.selectedIndex = clamp(cur.selectedIndex + side, 0, cur.options.length - 1); cur.onchange(); return true; }
    if (side && cur.matches('[role=switch]')) { if ((side > 0) !== (cur.getAttribute('aria-checked') === 'true')) cur.click(); return true; }
    if (code === 'Enter') { if (group) { if (cur.matches('[role=tablist]')) focus(list[i + 1]); } else if (cur.tagName === 'SELECT') { cur.selectedIndex = (cur.selectedIndex + 1) % cur.options.length; cur.onchange(); } else if (cur.type !== 'range') cur.click(); return true; }
    if (code.startsWith('Arrow')) { const step = code === 'ArrowDown' || side > 0 ? 1 : -1; focus(list[(i + step + list.length) % list.length]); return true; }
    return false;
  }
  /** Loading screen: p is 0..1, label says what is happening. */
  function progress(p, text) {
    if (screen !== 'loading') show('loading'); p = sat(num(p)); const s = screens.loading, bar = s.querySelector('[role=progressbar]'), t = text === undefined ? '' : String(text);
    bar.setAttribute('aria-valuenow', Math.round(p * 100)); s.style.setProperty('--p', p); s.querySelector('.pc').textContent = Math.round(p * 100) + '%'; s.querySelector('.now').textContent = t;
  }
  /** Finds the canvas, builds the menus and shows the loading screen. */
  function init() {
    cv = el('hud'); ctx = cv.getContext('2d'); ui = el('ui');
    for (const id of ['loading', 'title', 'pause', 'settings', 'end']) { screens[id] = html('section', 'screen ' + id); screens[id].hidden = true; ui.append(screens[id]); }
    screens.loading.innerHTML = '<div class="lead"><h1>Island<br>Circuit</h1></div>' + courseMap('map') + '<div class="load"><p><span class="now" role="status"></span><span class="pc"></span></p><div role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div></div>';
    buildSettings(); IC.onSettings(() => { refresh.forEach(f => f()); ui.dataset.still = calm() ? '1' : ''; }); refresh.forEach(f => f());
    ui.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
    // The game sends menu keys through navigate(), so the browser must not act on them as well. A held arrow
    // on a slider is the browser's: it repeats, the game's keys do not.
    ui.addEventListener('keydown', e => { if (picking || (e.repeat && e.target.type === 'range')) return; if (e.code === 'Enter' || e.code.startsWith('Arrow')) e.preventDefault(); });
    addEventListener('resize', fit); fit(); show('loading');
  }
  IC.Hud = { init, draw, show, navigate, progress, onAction(fn) { onAct = fn; }, get screen() { return screen; } };
})();
