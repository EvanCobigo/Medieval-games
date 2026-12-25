// PROTOTYPE - NOT FOR PRODUCTION
// SB.Motion, the performer: turns the fight score (what happens, when) into the movement of two knife
// fighters (how and where), and hands it to SB.Body as a sampler that can be asked a little ahead of time.
//
// How it works. Every moving thing (body centre, trunk, hips, blade hand, free hand) has a list of KNOTS:
// "be here at that time", hard for contacts, soft for load positions. fit() draws the smoothest curve through
// them (least squared jerk). The start is always the present place, speed and acceleration, so drawing the
// curve again when the score grows never makes a jump. At a real impact a knot carries two speeds: the one it
// arrives with and the one it leaves with. Only the ground plan and the meeting points are worked out first.
//
// Local frame of a fighter: x to his own left, y up, z towards the opponent, metres for a 1.78 m body.
// Right hand holds the blade. Hand places in the tables are measured from the point between the shoulders.
'use strict';
window.SB = window.SB || {};
(() => {
  const PI = Math.PI, TAU = 2 * PI, clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * t * (10 + t * (6 * t - 15)); };
  const wrap = a => a - TAU * Math.round(a / TAU), near = (a, ref) => ref + wrap(a - ref);
  // Small vectors as arrays; used while planning only
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]; };
  const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t)), square = (e, d) => unit(add(e, d, -dot(e, d)));
  const BLADE = 0.34, DT = 1 / 120;

  // ==== The smoothest curve through knots ======================================================
  // knot: { t, p, s, v, vs, a, q }. s: stiffness in seconds (0 = exact; a neighbour closer in time than s bends it).
  // v, vs: wanted speed and its stiffness. rest: arrive with no speed. q: speed after an impact.
  const U = 0.1, ZERO = new Float64Array(12); // time unit used inside, so numbers stay near one
  const wp = s => s <= 0 ? 1e11 : 720 * Math.pow(U / s, 5), wv = s => s <= 0 ? 1e10 : 192 * Math.pow(U / s, 3);
  function inv3(m, o) {
    const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[8], A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, k = 1 / (a * A + b * B + c * C);
    o[0] = A * k; o[1] = o[3] = B * k; o[2] = o[6] = C * k; o[4] = (a * f - c * c) * k; o[5] = o[7] = (b * c - a * e) * k; o[8] = (a * d - b * b) * k;
  }
  function run(n, K, s, e, segs) { // one stretch between impacts
    const N = e - s + 1, D = [], B = [], G = [], X = [], I = [];
    for (let j = 0; j < N; j++) { D.push(new Float64Array(9)); B.push(new Float64Array(9)); G.push(new Float64Array(3 * n)); }
    for (let j = 0; j < N; j++) {
      const k = K[s + j], d = D[j], g = G[j], out = j === 0 && k.q; let P = k.p, w = wp(k.s || 0), V = k.v, y = wv(k.vs || 0), A = null, z = 0;
      if (out) { P = k.x || k.p; w = 1e11; V = k.q; y = 1e10; } else if (k.at) { w = 1e11; y = 1e10; A = k.a; z = 1e9; } else if (k.rest) { V = ZERO; y = wv(k.vs || 0.05); A = ZERO; z = 9; }
      if (P) { d[0] += w; for (let i = 0; i < n; i++) g[i * 3] += w * P[i]; }
      if (V) { d[4] += y; for (let i = 0; i < n; i++) g[i * 3 + 1] += y * V[i] * U; }
      if (A) { d[8] += z; for (let i = 0; i < n; i++) g[i * 3 + 2] += z * A[i] * U * U; }
      d[8] += 1e-4;
      if (j < N - 1) {
        const h = (K[s + j + 1].t - k.t) / U, h2 = h * h, h3 = h2 * h, m00 = 720 / (h2 * h3), m01 = -360 / (h2 * h2), m02 = 60 / h3, m11 = 192 / h3, m12 = -36 / h2, m22 = 9 / h, p2 = h2 / 2;
        const a00 = m00, a01 = m00 * h + m01, a02 = m00 * p2 + m01 * h + m02, a10 = m01, a11 = m01 * h + m11, a12 = m01 * p2 + m11 * h + m12, a20 = m02, a21 = m02 * h + m12, a22 = m02 * p2 + m12 * h + m22;
        const b = B[j]; b[0] = -a00; b[1] = -a10; b[2] = -a20; b[3] = -a01; b[4] = -a11; b[5] = -a21; b[6] = -a02; b[7] = -a12; b[8] = -a22;
        d[0] += a00; d[1] += a01; d[2] += a02; d[4] += h * a01 + a11; d[5] += h * a02 + a12; d[8] += p2 * a02 + h * a12 + a22;
        const c = D[j + 1]; c[0] = m00; c[1] = m01; c[2] = m02; c[4] = m11; c[5] = m12; c[8] = m22;
      }
      d[3] = d[1]; d[6] = d[2]; d[7] = d[5];
    }
    for (let j = 0; j < N; j++) {
      const o = new Float64Array(9); inv3(D[j], o); I.push(o); if (j === N - 1) break;
      const b = B[j], L = new Float64Array(9), d = D[j + 1], g = G[j], q = G[j + 1];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) L[r * 3 + c] = b[r] * o[c] + b[3 + r] * o[3 + c] + b[6 + r] * o[6 + c];
      for (let r = 0; r < 3; r++) for (let c = r; c < 3; c++) { d[r * 3 + c] -= L[r * 3] * b[c] + L[r * 3 + 1] * b[3 + c] + L[r * 3 + 2] * b[6 + c]; d[c * 3 + r] = d[r * 3 + c]; }
      for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) q[i * 3 + r] -= L[r * 3] * g[i * 3] + L[r * 3 + 1] * g[i * 3 + 1] + L[r * 3 + 2] * g[i * 3 + 2];
    }
    for (let j = N - 1; j >= 0; j--) {
      const x = new Float64Array(3 * n), o = I[j], g = G[j], b = B[j], y = X[j + 1];
      for (let i = 0; i < n; i++) {
        let g0 = g[i * 3], g1 = g[i * 3 + 1], g2 = g[i * 3 + 2];
        if (y) { const y0 = y[i * 3], y1 = y[i * 3 + 1], y2 = y[i * 3 + 2]; g0 -= b[0] * y0 + b[1] * y1 + b[2] * y2; g1 -= b[3] * y0 + b[4] * y1 + b[5] * y2; g2 -= b[6] * y0 + b[7] * y1 + b[8] * y2; }
        x[i * 3] = o[0] * g0 + o[1] * g1 + o[2] * g2; x[i * 3 + 1] = o[3] * g0 + o[4] * g1 + o[5] * g2; x[i * 3 + 2] = o[6] * g0 + o[7] * g1 + o[8] * g2;
      }
      X[j] = x;
    }
    for (let j = 0; j < N - 1; j++) {
      const a = K[s + j].t, b = K[s + j + 1].t, h = (b - a) / U, c = new Float64Array(6 * n), x = X[j], y = X[j + 1], h2 = h * h, h3 = h2 * h;
      for (let i = 0; i < n; i++) {
        const p0 = x[i * 3], v0 = x[i * 3 + 1], a0 = x[i * 3 + 2], d = y[i * 3] - p0, v1 = y[i * 3 + 1], a1 = y[i * 3 + 2];
        c[i * 6] = p0; c[i * 6 + 1] = v0; c[i * 6 + 2] = a0 / 2; c[i * 6 + 3] = (20 * d - (8 * v1 + 12 * v0) * h - (3 * a0 - a1) * h2) / (2 * h3);
        c[i * 6 + 4] = (-30 * d + (14 * v1 + 16 * v0) * h + (3 * a0 - 2 * a1) * h2) / (2 * h3 * h); c[i * 6 + 5] = (12 * d - 6 * (v1 + v0) * h - (a0 - a1) * h2) / (2 * h3 * h2);
      }
      segs.push({ a, b, c });
    }
    const k = K[e]; if (k.q) { k.x = []; for (let i = 0; i < n; i++) k.x.push(X[N - 1][i * 3]); }
  }
  function fit(n, K) { const segs = []; let s = 0; while (s < K.length - 1) { let e = s + 1; while (e < K.length - 1 && !K[e].q) e++; run(n, K, s, e, segs); s = e; } return segs; }

  /** A curve in n numbers over time, made of quintic pieces. */
  class Track {
    constructor(n) { this.n = n; this.S = []; this.i = 0; this.end = 0; }
    set(t, p) { const c = new Float64Array(6 * this.n); for (let i = 0; i < this.n; i++) c[i * 6] = p[i]; this.S = [{ a: t - 9, b: t + 0.001, c }]; this.i = 0; this.end = t; }
    find(t) { const S = this.S; let i = Math.min(this.i, S.length - 1); while (i > 0 && t < S[i].a) i--; while (i < S.length - 1 && t >= S[i].b) i++; this.i = i; return S[i]; }
    /** Values into p, speeds into v. */
    at(t, p, v) {
      const g = this.find(t), c = g.c, h = (clamp(t, g.a, g.b) - g.a) / U, live = t <= g.b ? 1 / U : 0;
      for (let i = 0, k = 0; i < this.n; i++, k += 6) {
        p[i] = c[k] + h * (c[k + 1] + h * (c[k + 2] + h * (c[k + 3] + h * (c[k + 4] + h * c[k + 5]))));
        if (v) v[i] = live * (c[k + 1] + h * (2 * c[k + 2] + h * (3 * c[k + 3] + h * (4 * c[k + 4] + h * 5 * c[k + 5]))));
      }
      return p;
    }
    /** The present state as the first knot of a new plan. */
    start(t) {
      const p = [], v = [], a = [], g = this.find(t), c = g.c, h = (clamp(t, g.a, g.b) - g.a) / U, live = t <= g.b ? 1 : 0; this.at(t, p, v);
      for (let i = 0, k = 0; i < this.n; i++, k += 6) a[i] = live * (2 * c[k + 2] + h * (6 * c[k + 3] + h * (12 * c[k + 4] + h * 20 * c[k + 5]))) / (U * U);
      return { t, p, v, a, at: true };
    }
    /** Replace everything after t by the smoothest curve through knots K. */
    plan(t, K) {
      const first = this.start(t), L = [first];
      for (const k of K) { const e = L[L.length - 1]; if (k.t <= t + 0.012) continue; if (k.t - e.t < 0.014) { if ((k.q || k.s === 0) && !e.at && !e.q) L.pop(); else continue; } L.push(k); }
      if (L.length < 2) L.push({ t: t + 0.4, p: first.p, s: 0.1 });
      const z = L[L.length - 1]; z.rest = true; z.q = null;
      const S = this.S; while (S.length > 1 && S[S.length - 1].a >= t) S.pop(); S[S.length - 1].b = t; while (S.length > 2 && S[0].b < t - 0.4) S.shift();
      for (const g of fit(this.n, L)) S.push(g); this.i = 0; this.end = z.t;
    }
  }

  // ==== Technique library ======================================================================
  // load: hand from the point between the shoulders, blade direction d, edge e. hit: where the blade is met,
  // measured from the target: off = [left, up, back towards the attacker]; d, e there; v = way the hand travels;
  // w = turning of the blade (change of d per second); s = metres from the grip to the meeting point.
  // body: [load, hit] of crouch, lean, side, chest and hip angle (chest and hips measured from the line to the opponent).
  const ATT = {
    thrust:     { line: 'mid', side: 'mid', zones: ['chest', 'ribsL', 'belly', 'throat', 'shoulderL'], range: 1.05, Ts: 0.13, V: 7.6, gap: 0.24, load: { p: [-.26, -.22, .02], d: [.12, .06, 1], e: [.25, -.95, 0] }, hit: { off: [-.02, -.03, .17], d: [.08, .12, 1], e: [.2, -.97, .1], v: [.12, .14, 1], w: [0, 0, 0], s: .26 }, body: { cr: [.20, .28], ln: [.05, .2], sd: [0, 0], ch: [-.5, .55], hp: [-.22, .32] }, next: ['cutOut', 'lowThrust', 'wristCut', 'riseOut', 'cutIn'] },
    highThrust: { line: 'high', side: 'mid', zones: ['head', 'throat'], range: 1.05, Ts: 0.13, V: 7.8, gap: 0.25, load: { p: [-.25, -.05, .02], d: [.10, .16, 1], e: [.25, -.95, .1] }, hit: { off: [-.03, .00, .17], d: [.08, .06, 1], e: [.3, -.95, 0], v: [.1, .12, 1], w: [0, 0, 0], s: .26 }, body: { cr: [.18, .2], ln: [.02, .18], sd: [0, 0], ch: [-.5, .6], hp: [-.22, .34] }, next: ['lowThrust', 'cutOut', 'cutIn', 'overhand'] },
    lowThrust:  { line: 'low', side: 'mid', zones: ['belly', 'ribsL', 'thigh'], range: 1.0, Ts: 0.13, V: 7.2, gap: 0.24, load: { p: [-.27, -.40, .04], d: [.10, .02, 1], e: [.1, -1, 0] }, hit: { off: [-.03, -.06, .16], d: [.08, .26, .96], e: [.1, -.95, .25], v: [.1, .3, .95], w: [0, 0, 0], s: .25 }, body: { cr: [.36, .52], ln: [.16, .3], sd: [0, 0], ch: [-.4, .5], hp: [-.2, .3] }, next: ['riseIn', 'riseOut', 'highThrust', 'cutOut'] },
    cutIn:      { line: 'high', side: 'in', zones: ['head', 'throat', 'shoulderL', 'ribsL'], range: .95, Ts: 0.145, V: 7.0, gap: 0.24, load: { p: [-.32, .10, .00], d: [-.30, .72, -.62], e: [.1, .62, .75] }, hit: { off: [-.17, .03, .16], d: [-.22, .22, .95], e: [.95, -.05, .22], v: [.80, -.12, .52], w: [16, -5, 4], s: .23 }, body: { cr: [.16, .24], ln: [.02, .15], sd: [-.05, .05], ch: [-.55, .45], hp: [-.25, .30] }, next: ['cutOut', 'riseOut', 'thrust', 'elbow'] },
    cutOut:     { line: 'high', side: 'out', zones: ['throat', 'head', 'ribsR', 'chest'], range: .95, Ts: 0.145, V: 7.0, gap: 0.24, load: { p: [.17, -.02, .24], d: [.76, .28, -.55], e: [.6, .05, .8] }, hit: { off: [.17, .03, .16], d: [.28, .16, .95], e: [-.95, 0, .28], v: [-.82, .02, .52], w: [-16, -2, 4], s: .23 }, body: { cr: [.2, .22], ln: [.1, .12], sd: [.05, -.04], ch: [.62, -.25], hp: [.32, -.12] }, next: ['cutIn', 'thrust', 'overhand', 'spinCut', 'riseIn'] },
    riseIn:     { line: 'low', side: 'in', zones: ['ribsL', 'belly', 'wrist'], range: .95, Ts: 0.145, V: 6.8, gap: 0.25, load: { p: [-.34, -.42, .00], d: [-.28, -.55, .45], e: [.6, .3, .72] }, hit: { off: [-.12, -.10, .15], d: [-.12, -.10, .98], e: [.88, .42, .15], v: [.5, .68, .5], w: [8, 13, 3], s: .23 }, body: { cr: [.42, .22], ln: [.22, .12], sd: [-.08, .04], ch: [-.5, .45], hp: [-.22, .3] }, next: ['cutOut', 'overhand', 'wristCut', 'highThrust'] },
    riseOut:    { line: 'low', side: 'out', zones: ['wrist', 'ribsR', 'belly'], range: .95, Ts: 0.14, V: 6.8, gap: 0.24, load: { p: [.16, -.38, .24], d: [.70, -.48, .30], e: [-.2, .45, .85] }, hit: { off: [.13, -.08, .15], d: [.24, -.08, .97], e: [-.80, .55, .24], v: [-.58, .66, .48], w: [-11, 11, 3], s: .23 }, body: { cr: [.4, .2], ln: [.2, .08], sd: [.06, -.03], ch: [.55, -.2], hp: [.28, -.08] }, next: ['cutIn', 'overhand', 'thrust'] },
    overhand:   { line: 'high', side: 'mid', zones: ['head', 'shoulderL', 'throat'], range: .92, Ts: 0.15, V: 7.4, gap: 0.27, load: { p: [-.18, .33, .06], d: [.02, .52, -.85], e: [0, .85, .52] }, hit: { off: [-.02, .15, .12], d: [-.02, .42, .90], e: [0, -.9, .42], v: [.06, -.74, .67], w: [0, -17, 8], s: .23 }, body: { cr: [.08, .36], ln: [-.08, .28], sd: [0, 0], ch: [-.4, .4], hp: [-.18, .25] }, next: ['lowThrust', 'riseIn', 'riseOut', 'wristCut'] },
    hook:       { line: 'high', side: 'in', zones: ['throat', 'shoulderL'], range: .85, Ts: 0.15, V: 6.2, gap: 0.27, load: { p: [-.36, .02, .10], d: [-.55, .55, -.3], e: [.4, .6, .7] }, hit: { off: [-.12, .02, .06], d: [.34, .16, .92], e: [.92, 0, -.34], v: [.72, -.05, .4], w: [12, -2, -3], s: .25 }, body: { cr: [.18, .24], ln: [.05, .16], sd: [-.05, .08], ch: [-.6, .55], hp: [-.28, .34] }, next: ['pommel', 'elbow', 'cutOut', 'lowThrust'] },
    wristCut:   { line: 'mid', side: 'in', zones: ['wrist', 'head', 'throat'], range: 1.0, Ts: 0.07, V: 3.6, gap: 0.125, quick: true, load: { p: [-.10, -.06, .34], d: [-.35, .85, .25], e: [.2, -.1, .95] }, hit: { off: [-.10, .04, .17], d: [-.05, .30, .95], e: [.6, -.75, .3], v: [.35, -.3, .85], w: [10, -16, 6], s: .25 }, body: { cr: [.2, .2], ln: [.1, .12], sd: [0, 0], ch: [.05, .3], hp: [.08, .2] }, next: ['cutOut', 'thrust', 'lowThrust', 'cutIn'] },
    spinCut:    { line: 'high', side: 'out', zones: ['head', 'throat', 'ribsR'], range: .95, Ts: 0.16, V: 7.4, gap: 0.66, spin: -1, load: { p: [.12, -.10, .24], d: [.86, .05, .1], e: [-.1, .05, 1] }, hit: { off: [.18, .03, .15], d: [.30, .08, .95], e: [-.95, 0, .3], v: [-.88, .02, .42], w: [-15, 0, 4], s: .23 }, body: { cr: [.3, .24], ln: [.08, .1], sd: [0, -.04], ch: [.35, -.35], hp: [.15, -.2] }, next: ['cutIn', 'riseIn', 'thrust'] },
    pommel:     { line: 'high', side: 'mid', zones: ['head'], range: .72, Ts: 0.13, V: 5.6, gap: 0.25, load: { p: [-.22, -.04, .10], d: [-.25, .85, -.3], e: [.2, .3, .9] }, hit: { off: [0, -.02, .05], d: [-.25, .72, -.62], e: [.1, .65, .75], v: [.15, .1, 1], w: [0, -3, -2], s: -.07 }, body: { cr: [.18, .16], ln: [.05, .2], sd: [0, 0], ch: [-.4, .6], hp: [-.2, .32] }, next: ['cutOut', 'lowThrust', 'elbow'] },
    elbow:      { line: 'high', side: 'in', zones: ['head', 'chest'], range: .62, Ts: 0.13, V: 4.5, gap: 0.25, plain: true, load: { p: [-.26, -.04, .12], d: [-.2, .7, .4], e: [.1, -.4, .9] }, hit: { off: [0, 0, 0], d: [.75, .25, -.5], e: [.5, 0, .8], v: [.9, .1, -.2], w: [4, 0, -4], s: 0, local: [.13, -.03, .17] }, body: { cr: [.2, .22], ln: [.05, .18], sd: [0, .06], ch: [-.4, .85], hp: [-.2, .45] }, next: ['cutOut', 'riseOut', 'lowThrust'] },
    kneeKick:   { line: 'low', side: 'mid', zones: ['belly', 'thigh'], range: .7, Ts: 0.16, V: 2, gap: 0.3, plain: true, kick: 'knee', load: { p: [-.18, -.10, .26], d: [.05, .55, .8], e: [0, -.8, .55] }, hit: { off: [0, 0, 0], d: [.1, .6, .7], e: [0, -.7, .6], v: [0, -.3, -.3], w: [0, 0, 0], s: 0, local: [-.14, -.18, .24] }, body: { cr: [.2, .1], ln: [.12, -.12], sd: [0, .05], ch: [.1, .2], hp: [-.1, .4] }, next: ['cutIn', 'thrust', 'overhand'] },
    kick:       { line: 'low', side: 'mid', zones: ['belly'], range: .95, Ts: 0.2, V: 2, gap: 0.34, plain: true, kick: 'push', load: { p: [-.18, -.10, .24], d: [.05, .55, .8], e: [0, -.8, .55] }, hit: { off: [0, 0, 0], d: [.1, .6, .7], e: [0, -.7, .6], v: [0, -.3, -.3], w: [0, 0, 0], s: 0, local: [-.22, -.20, .16] }, body: { cr: [.18, .08], ln: [.1, -.24], sd: [0, 0], ch: [.1, .1], hp: [0, .3] }, next: ['cutIn', 'thrust'] },
    palm:       { line: 'high', side: 'mid', zones: ['head', 'chest'], range: .8, Ts: 0.13, V: 5, gap: 0.24, plain: true, palm: true, load: { p: [-.16, -.12, .3], d: [.05, .5, .85], e: [0, -.85, .5] }, hit: { off: [0, 0, 0], d: [.05, .3, .95], e: [0, -.95, .3], v: [0, -.1, -.6], w: [0, 0, 0], s: 0, local: [-.27, -.2, .03] }, body: { cr: [.2, .2], ln: [.05, .16], sd: [0, 0], ch: [.35, -.45], hp: [.2, -.2] }, next: ['cutIn', 'thrust', 'lowThrust', 'riseIn'] },
    lowCutIn:   { line: 'low', side: 'in', zones: ['thigh'], range: .98, Ts: 0.15, V: 6.8, gap: 0.27, load: { p: [-.36, -.24, .02], d: [-.45, .35, -.5], e: [.5, .3, .8] }, hit: { off: [-.15, .05, .14], d: [-.15, -.42, .9], e: [.95, -.1, .15], v: [.75, -.35, .5], w: [14, -4, 3], s: .24 }, body: { cr: [.4, .62], ln: [.2, .42], sd: [0, .05], ch: [-.5, .4], hp: [-.2, .25] }, next: ['riseOut', 'cutOut', 'lowCutOut'] },
    lowCutOut:  { line: 'low', side: 'out', zones: ['thigh'], range: .98, Ts: 0.15, V: 6.8, gap: 0.27, load: { p: [.14, -.26, .26], d: [.75, .1, -.3], e: [.3, 0, .9] }, hit: { off: [.15, .05, .14], d: [.25, -.42, .88], e: [-.95, -.1, .25], v: [-.78, -.3, .5], w: [-14, -3, 3], s: .24 }, body: { cr: [.4, .6], ln: [.22, .4], sd: [.05, 0], ch: [.55, -.15], hp: [.28, -.05] }, next: ['riseIn', 'cutIn', 'overhand'] },
  };
  // d, e: blade as it meets; v: way the hand travels, V its speed; s: metres up the own blade to the meeting point
  const DEF = {
    parryIn:   { answers: ['cutIn', 'thrust', 'highThrust', 'hook', 'overhand'], next: ['cutOut', 'thrust', 'riseOut'], d: [.16, .88, .40], e: [.2, -.42, .88], v: [.80, .05, .30], V: 2.8, s: .16, body: { cr: .22, ln: .06, sd: .05, ch: .35, hp: .25 } },
    parryOut:  { answers: ['cutOut', 'spinCut', 'thrust', 'highThrust', 'riseOut'], next: ['cutIn', 'thrust', 'riseIn'], d: [-.22, .86, .42], e: [-.2, -.45, .88], v: [-.82, .05, .30], V: 2.8, s: .16, body: { cr: .22, ln: .06, sd: -.04, ch: -.15, hp: -.05 } },
    parryHigh: { answers: ['overhand', 'cutIn', 'cutOut', 'highThrust', 'wristCut'], next: ['cutIn', 'overhand', 'lowThrust'], d: [.86, .22, .42], e: [-.2, .95, 0], v: [.1, .85, .35], V: 2.6, s: .15, body: { cr: .32, ln: -.02, sd: 0, ch: .1, hp: .1 } },
    hang:      { answers: ['overhand', 'cutOut', 'cutIn', 'spinCut'], next: ['cutIn', 'overhand', 'lowThrust'], d: [.55, -.58, .58], e: [.45, .78, .35], v: [-.3, .75, .35], V: 2.8, s: .15, body: { cr: .36, ln: .06, sd: .08, ch: .3, hp: .2 } },
    parryLow:  { answers: ['lowThrust', 'riseIn', 'lowCutIn', 'thrust', 'lowCutOut'], next: ['riseIn', 'riseOut', 'lowThrust', 'highThrust'], d: [.22, -.58, .78], e: [.1, -.8, -.6], v: [.45, -.62, .2], V: 2.8, s: .17, body: { cr: .42, ln: .2, sd: 0, ch: .25, hp: .15 } },
    sweep:     { answers: ['lowThrust', 'thrust', 'riseOut', 'riseIn', 'lowCutOut'], next: ['riseIn', 'cutIn', 'highThrust', 'thrust'], d: [.42, -.52, .74], e: [-.8, -.55, .05], v: [-.88, -.18, .2], V: 3.2, s: .17, body: { cr: .36, ln: .14, sd: -.03, ch: -.1, hp: 0 } },
    check:     { answers: ['thrust', 'cutIn', 'lowThrust', 'overhand', 'hook', 'highThrust', 'riseIn'], next: ['thrust', 'lowThrust', 'cutIn', 'riseIn'], hand: true, body: { cr: .24, ln: .08, sd: 0, ch: -.3, hp: -.12 } },
    crossCheck: { answers: ['overhand', 'riseIn', 'cutIn'], next: ['cutOut', 'riseOut', 'lowThrust'], hand: true, both: true, body: { cr: .34, ln: .08, sd: 0, ch: .1, hp: .05 } },
    jam:       { answers: ['cutIn', 'hook', 'overhand', 'elbow'], next: ['lowThrust', 'pommel', 'thrust'], hand: true, up: .2, body: { cr: .26, ln: .2, sd: .04, ch: -.4, hp: -.2 } },
    slip:      { answers: ['thrust', 'highThrust', 'overhand', 'cutOut'], next: ['cutIn', 'riseIn', 'thrust', 'elbow'], dodge: 'slip', body: { cr: .4, ln: .2, sd: .42, ch: -.4, hp: -.15 } },
    duck:      { answers: ['cutIn', 'cutOut', 'highThrust', 'spinCut', 'hook', 'overhand'], next: ['lowThrust', 'riseIn', 'riseOut', 'thrust'], dodge: 'duck', body: { cr: .82, ln: .62, sd: .1, ch: -.2, hp: -.05 } },
    duckTurn:  { answers: ['cutIn', 'cutOut', 'hook'], next: ['elbow', 'cutOut', 'riseOut'], dodge: 'duck', body: { cr: .8, ln: .55, sd: .15, ch: .2, hp: .1 } },
    leanBack:  { answers: ['cutIn', 'cutOut', 'highThrust', 'wristCut', 'overhand'], next: ['cutIn', 'thrust', 'highThrust'], dodge: 'back', body: { cr: .32, ln: -.26, sd: 0, ch: -.2, hp: -.1 } },
    passBack:  { answers: ['thrust', 'lowThrust', 'riseIn', 'lowCutIn', 'lowCutOut', 'overhand'], next: ['cutIn', 'thrust', 'overhand'], dodge: 'back', body: { cr: .24, ln: -.06, sd: 0, ch: -.15, hp: 0 } },
    spinAway:  { answers: ['thrust', 'overhand', 'cutIn'], next: ['riseOut', 'cutIn', 'cutOut'], dodge: 'back', spin: -1, body: { cr: .3, ln: .08, sd: 0, ch: .2, hp: .1 } },
  };
  // How each man carries himself. Bone: narrow, upright, hands on the centre line. Ink: wide, low, blade back at the hip.
  const STYLE = [
    { crouch: 0, lean: 0, swing: .9, wide: .92, stance: [.42, .22], lead: 'R', chest: .30, hip: .34, hand: [-.07, -.17, .40], d: [.06, .40, .92], e: [.1, -.92, .4], free: [.13, -.03, .25], ff: [-.30, .82, .48], fp: [-.45, -.35, .82], fight: [-.10, -.15, .36] },
    { crouch: .14, lean: .08, swing: 1.1, wide: 1.14, stance: [.56, .28], lead: 'L', chest: -.42, hip: -.38, hand: [-.36, -.42, .00], d: [.16, -.16, .98], e: [.1, -.98, -.16], free: [.05, -.14, .36], ff: [-.62, .55, .56], fp: [-.15, -.70, .70], fight: [-.27, -.26, .20] },
  ];
  const HOME = { free: [.12, -.02, .27], ff: [-.28, .82, .5], fp: [-.45, -.35, .82] };

  // ==== One fighter: his curves, and the sampler the body reads ==================================
  class Man {
    constructor(M, i, rig) {
      this.M = M; this.i = i; this.rig = rig; this.k = rig.height / 1.78; this.st = STYLE[i];
      const I = SB.Rig.I, r = rig.rest; this.hipY = r[I.pelvis].y; this.arm = rig.limb.armR.la + rig.limb.armR.lb;
      this.base = new Track(3); this.body = new Track(4); this.hips = new Track(3); this.hand = new Track(3); this.turn = new Track(6); this.free = new Track(3); this.palm = new Track(6);
      this.B = SB.Body.create(rig); this.leads = []; this.gs = {};
      this.pose = new SB.Rig.Pose(rig); this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.tip = new THREE.Vector3(); this.tipVel = new THREE.Vector3(); this.yaw = 0; this.tipV = 0; this.tipPeak = 0; this.busyUntil = 0; this.peaks = new Float64Array(8);
      this.r = new Float64Array(3); this.rv = new Float64Array(3); this.b4 = new Float64Array(4); this.p3 = new Float64Array(3); this.v3 = new Float64Array(3); this.o6 = new Float64Array(6); this.rt = NaN;
      this.T = this.sampler();
    }
    baseAt(t) { if (t !== this.rt) { this.base.at(t, this.r, this.rv); this.rt = t; } return this.r; }
    /** World point of a local place (x left, y height, z forward) at time t. */
    out(t, p) { const r = this.baseAt(t), c = Math.cos(r[2]), s = Math.sin(r[2]); return [r[0] + p[0] * c + p[2] * s, p[1], r[1] + p[2] * c - p[0] * s]; }
    dirOut(t, d) { return rotY(d, this.baseAt(t)[2]); }
    into(t, w) { const r = this.baseAt(t); return rotY([w[0] - r[0], w[1], w[2] - r[1]], -r[2]); }
    dirIn(t, d) { return rotY(d, -this.baseAt(t)[2]); }
    /** World speed at local place p, seen from inside the moving frame. */
    velIn(t, w, p) { this.baseAt(t); const v = rotY([w[0] - this.rv[0], w[1], w[2] - this.rv[1]], -this.r[2]), o = this.rv[2]; return [v[0] - o * p[2], v[1], v[2] + o * p[0]]; }
    /** Where the trunk will be at t, in the world. */
    guess(t) { const g = this.gs, f = o => [o.x, o.y, o.z]; this.B.guess(this.T, t, g); return { shR: f(g.shR), shL: f(g.shL), neck: f(g.neck), head: f(g.head), chest: f(g.chest), belly: f(g.belly) }; }
    /** Point between the shoulders in the local frame. */
    mid(t) { const g = this.guess(t); return this.into(t, mul(add(g.shR, g.shL), .5)); }
    /** Shoulder joints in the local frame from the planned posture alone, whatever the hands do. */
    shoulders(t) {
      const b = this.body.at(t, [0, 0, 0, 0]), I = SB.Rig.I, r = this.rig.rest, a = r[I.armR], h = a.y - this.hipY, y = a.y - .42 * this.k * clamp(b[0], 0, 1) - h * (1 - Math.cos(b[1])), z = h * Math.sin(b[1]) * .8, x = h * Math.sin(b[2]) * .8, w = Math.abs(a.x), c = Math.cos(b[3]), s = Math.sin(b[3]);
      return { shR: [x - w * c, y, z + w * s], shL: [x + w * c, y, z - w * s] };
    }
    /** Surface point of a target zone, in the world. */
    zone(z, t) {
      const g = this.guess(t), b = this.body.at(t, [0, 0, 0, 0]), f = this.dirOut(t, [Math.sin(b[3]), 0, Math.cos(b[3])]), l = [f[2], 0, -f[0]], k = this.k;
      switch (z) {
        case 'head': return add(add(g.head, f, .10 * k), [0, .03, 0]); case 'throat': return add(g.neck, f, .065 * k);
        case 'shoulderL': return add(add(g.shL, f, .07 * k), l, -.02); case 'ribsL': return add(add(blend(g.chest, g.belly, .45), f, .10 * k), l, .08); case 'ribsR': return add(add(blend(g.chest, g.belly, .45), f, .10 * k), l, -.08);
        case 'belly': return add(g.belly, f, .12 * k); case 'thigh': return add(add(add(g.belly, f, .14 * k), [0, -.38 * k, 0]), l, this.leadAt(t) === 'L' ? .1 : -.1);
        case 'wrist': return add(add(g.chest, f, .34 * k), l, -.10); default: return add(g.chest, f, .125 * k);
      }
    }
    leadAt(t) { let s = this.st.lead; for (const l of this.leads) if (l.t <= t + 1e-6) s = l.s; return s; }

    /** What the body asks for, at any time from a little ago to a little ahead. */
    sampler() {
      const me = this, V = (o, k) => o[k] || (o[k] = new THREE.Vector3()), KINDS = ['flat', 'claw', 'guard', 'relaxed', 'fist'], h2 = new Float64Array(3), b4 = new Float64Array(4);
      const axes = (q, o, n1, n2, c, s) => { // two directions, made square and unit, turned into the world
        let l = 1 / (Math.hypot(q[0], q[1], q[2]) || 1); const dx = q[0] * l, dy = q[1] * l, dz = q[2] * l, k = q[3] * dx + q[4] * dy + q[5] * dz; let ex = q[3] - k * dx, ey = q[4] - k * dy, ez = q[5] - k * dz; l = 1 / (Math.hypot(ex, ey, ez) || 1); ex *= l; ey *= l; ez *= l;
        V(o, n1).set(dx * c + dz * s, dy, dz * c - dx * s); V(o, n2).set(ex * c + ez * s, ey, ez * c - ex * s);
      };
      return {
        root(t, o) { const r = me.baseAt(t); V(o, 'p').set(r[0], 0, r[1]); me.hips.at(t, h2); o.yaw = r[2] + h2[0]; return o; },
        body(t, o) { me.body.at(t, b4); me.hips.at(t, h2); o.crouch = clamp(b4[0], 0, 1); o.lean = b4[1]; o.side = b4[2]; o.twist = b4[3] - h2[0]; o.weight = clamp(h2[1], 0, 1); o.effort = clamp(h2[2], 0, 1); o.kneel = me.kneelAt(t); return o; },
        blade(t, o) {
          const r = me.baseAt(t), c = Math.cos(r[2]), s = Math.sin(r[2]), p = me.hand.at(t, me.p3, me.v3), v = me.v3, w = me.rv[2], x = p[0] * c + p[2] * s, z = p[2] * c - p[0] * s; V(o, 'p').set(r[0] + x, p[1], r[1] + z);
          V(o, 'v').set(me.rv[0] + v[0] * c + v[2] * s + w * z, v[1], me.rv[1] + v[2] * c - v[0] * s - w * x); axes(me.turn.at(t, me.o6), o, 'd', 'edge', c, s); o.grip = 0; return o;
        },
        free(t, o) {
          const r = me.baseAt(t), c = Math.cos(r[2]), s = Math.sin(r[2]), p = me.free.at(t, me.p3); V(o, 'p').set(r[0] + p[0] * c + p[2] * s, p[1], r[1] + p[2] * c - p[0] * s); axes(me.palm.at(t, me.o6), o, 'fwd', 'palm', c, s);
          const H = o.shape || (o.shape = {}), L = me.shapes; for (const n of KINDS) H[n] = 0; let i = L.length - 1; while (i > 0 && L[i].t > t) i--; const u = i > 0 ? smooth((t - L[i].t) / .09) : 1; H[L[i].k] += u; if (i > 0) H[L[i - 1].k] += 1 - u; return o;
        },
        foot(s, t, o) { me.footAt(s, t, o); return o; },
        gaze(t, o) { // eyes stay on the other man; in a turn the head lets go last and finds him first
          const f = me.M.F[1 - me.i], r = me.baseAt(t), x = r[0], z = r[1], y = r[2]; me.body.at(t, b4); const e = f.baseAt(t); let a = wrap(Math.atan2(e[0] - x, e[1] - z) - y - b4[3]); const m = Math.abs(a);
          if (m > 1.25) a = Math.sign(a) * (m < 1.9 ? 1.25 : 1.25 * (PI - m) / (PI - 1.9)); a += y + b4[3]; const d = Math.max(.5, Math.hypot(e[0] - x, e[1] - z)); const kn = me.kneelAt(t); V(o, 'p').set(x + Math.sin(a) * d * (1 - .6 * kn), mix(f.gazeY, 0, kn), z + Math.cos(a) * d * (1 - .6 * kn)); return o;
        },
      };
    }
    kneelAt(t) { const L = this.kneel; let i = L.length - 1; while (i > 0 && L[i].t > t) i--; return i > 0 ? mix(L[i - 1].v, L[i].v, smooth((t - L[i].t) / L[i].d)) : L[0].v; }
    /** A foot at time t: planted, turning on the ball, or swinging in a low arc. */
    footAt(s, t, o) {
      const L = this.steps[s], p = o.p || (o.p = new THREE.Vector3()), k = this.k, ball = .154 * k; let i = L.length - 1; while (i > 0 && L[i].t0 > t) i--; const q = L[i], T = q.t1 - q.t0, u = T > 0 ? clamp((t - q.t0) / T, 0, 1) : 1;
      o.lift = 0; o.roll = 0; o.planted = true;
      if (q.pivot) { const y = mix(q.y0, q.y1, smooth(u)); p.set(q.bx - Math.sin(y) * ball, 0, q.bz - Math.cos(y) * ball); o.yaw = y; o.roll = .12 * 16 * u * u * (1 - u) * (1 - u); }
      else if (u >= 1) { p.set(q.x1, 0, q.z1); o.yaw = q.y1; }
      else {
        const e = smooth(Math.min(1, u * 1.06)), b = 1 - u; p.set(mix(q.x0, q.x1, e), 0, mix(q.z0, q.z1, e)); o.yaw = mix(q.y0, q.y1, smooth(u)); if (q.arc) { const m = 4 * e * (1 - e); p.x += q.arc[0] * m; p.z += q.arc[1] * m; }
        o.lift = q.h * Math.pow(Math.sin(PI * Math.pow(u, .85)), 1.6); o.planted = false; o.roll = q.up * 27 / 4 * u * b * b + q.dn * 27 / 4 * u * u * b;
        if (q.kick) { const w = Math.pow(Math.sin(PI * u), 1.3); o.lift = q.kick.h * w; p.x = mix(q.x0, q.x1, smooth(u)) + q.kick.x * w; p.z = mix(q.z0, q.z1, smooth(u)) + q.kick.z * w; o.roll = q.kick.r * w; }
      }
      if (o.planted) { // the heel comes up by itself when the body moves on over a planted foot
        const r = this.baseAt(t), f = (r[0] - p.x) * Math.sin(o.yaw) + (r[1] - p.z) * Math.cos(o.yaw), a = Math.hypot(r[0] - p.x, r[1] - p.z); o.roll += clamp((f - .22 * k) * 1.5 + Math.max(0, a - .34 * k) * .9, 0, .85);
      }
    }
  }

  // ==== The performer ==========================================================================
  class Performer {
    constructor(rigs) {
      this.techniques = {}; this.defences = {};
      for (const n in ATT) { const a = ATT[n]; this.techniques[n] = { line: a.line, side: a.side, zones: a.zones, range: a.range, next: a.next }; } for (const n in DEF) this.defences[n] = { answers: DEF[n].answers, next: DEF[n].next };
      this.onContact = () => {}; this.onEvent = () => {}; this.now = 0; this.F = rigs.map((r, i) => new Man(this, i, r));
      if (SB.Collapse && SB.Collapse.create) for (const f of this.F) f.C = SB.Collapse.create(f.rig);
      this.reset(0);
    }
    /** Both on their marks, standing, nothing planned. */
    reset(t = 0) {
      this.now = t; this.items = []; this.dirty = true;
      this.F.forEach((f, i) => { const s = f.st; f.leads = [{ t: -9, s: s.lead }]; f.gazeY = f.hipY * 1.7; f.rt = NaN; f.falling = false; f.kneel = [{ t: -9, v: 0, d: 1 }]; f.shapes = [{ t: -9, k: 'relaxed' }]; f.until = t; if (f.B.reset) f.B.reset(); if (f.C && f.C.reset) f.C.reset(); f.base.set(t, [i ? 1.2 : -1.2, 0, i ? -PI / 2 : PI / 2]); f.body.set(t, [.05, .02, 0, s.chest * .5]); f.hips.set(t, [s.hip * .5, .5, .2]); f.hand.set(t, [-.2, .95, .1]); f.turn.set(t, [.05, -.8, .55, 0, -.55, -.8]); f.free.set(t, [.22, .95, .08]); f.palm.set(t, [-.05, -.95, .3, -.9, 0, .1]); });
      for (const f of this.F) {
        const s = f.st; f.steps = { R: [], L: [] }; for (const sd of ['R', 'L']) { const w = this.spot(f, sd, s.lead, t, .6); f.steps[sd].push({ t0: t - 9, t1: t - 9, x0: w.x, z0: w.z, x1: w.x, z1: w.z, y0: w.y, y1: w.y, told: 1 }); }
        const c = f.mid(t); f.hand.set(t, add(c, [-.20, -.52, .10])); f.turn.set(t, [.05, -.8, .55, 0, -.55, -.8]); f.free.set(t, add(c, [.22, -.50, .08])); f.palm.set(t, [-.05, -.95, .3, -.9, 0, .1]); f.tipV = f.tipPeak = 0; f.peaks.fill(0); f.first = true; f.busyUntil = t;
      }
      this.chain = this.ground(t);
    }
    ground(t, ahead = 0) { const P = this.F.map(f => { const r = f.baseAt(t); return [r[0] + f.rv[0] * ahead, r[1] + f.rv[1] * ahead]; }); return { t, P, last: P.map(p => ({ t, p: p.slice() })), Y: this.F.map(f => f.baseAt(t)[2]), lead: this.F.map(f => f.leadAt(t)) }; }
    /** Least seconds fighter i needs from one contact (attack or defence name) to the next. */
    gap(i, prev, tech) { const a = ATT[tech]; if (!a) return DEF[tech] && DEF[tech].spin ? .6 : .16; let g = a.gap; if (!prev) return g + .06; if (prev === tech && !a.quick) g += .07; const p = ATT[prev] || DEF[prev]; if (p && p.next.includes(tech)) g -= .02; if (p && p.dodge) g += .03; return Math.max(.12, g); }

    /** Put an item of the score in the queue. Times are snapped to the step, so a contact falls exactly on one. */
    push(it) {
      const t = this.now + Math.max(0, Math.round((it.t - this.now) / DT)) * DT, m = Object.assign({}, it, { src: it, at: t, end: t + (it.dur || 0), cb: [], fired: 0 });
      if (m.type === 'beat') { m.A = ATT[m.tech] || ATT.thrust; if (!m.def && m.res !== 'shield' && m.res !== 'feint') m.def = this.pickDef(m); m.D = m.res === 'shield' || m.res === 'feint' && !m.def ? null : DEF[m.def] || null; m.zone = m.zone || m.A.zones[0]; m.plain = m.A.plain; m.cb.push({ t, info: {} }); }
      this.items.push(m); this.items.sort((a, b) => a.at - b.at); this.lay(m); this.dirty = true; for (const i of m.type === 'beat' ? [m.a, m.d] : [0, 1]) this.F[i].busyUntil = Math.max(this.F[i].busyUntil, m.end); return m;
    }
    pickDef(m) { const O = { cutIn: 'parryIn', hook: 'parryIn', cutOut: 'parryOut', spinCut: 'parryOut', overhand: 'parryHigh', lowThrust: 'sweep', riseIn: 'parryLow', riseOut: 'sweep', lowCutIn: 'parryLow', lowCutOut: 'sweep' }; return m.res === 'steel' ? O[m.tech] || 'parryIn' : m.res === 'air' ? m.A.line === 'high' ? 'duck' : 'passBack' : 'check'; }
    /** Drop every item later than t and go on smoothly from the present. */
    cut(t) { this.items = this.items.filter(m => m.at <= t + 1e-6); for (const m of this.items) if (m.end > this.now && m.type !== 'beat') { m.end = Math.max(m.at, Math.min(m.end, this.now)); m.cutAt = this.now; m.G = m.G.filter(g => g.t <= this.now); } this.F.forEach(f => { f.busyUntil = this.now; f.leads = f.leads.filter(l => l.t <= this.now + 1e-6); }); this.chain = this.ground(this.now, .08); this.dirty = true; }

    /** A new item takes over from a longer one that has not finished. */
    trim(m) {
      const c = this.chain, t = m.at; for (const o of this.items) if (o !== m && o.G && o.type !== 'beat' && o.end > t && o.type !== 'kill') { o.G = o.G.filter(g => g.t < t - .05); o.end = Math.max(o.at, t); o.cutAt = Math.min(o.cutAt === undefined ? 1e9 : o.cutAt, t); }
      const now = this.now, g0 = this.ground(now, .05); for (const i of [0, 1]) { let b = null; for (const o of this.items) if (o !== m && o.G) for (const g of o.G) if (g.i === i && g.t > now && (!b || g.t >= b.t)) b = g; if (b) { c.P[i] = b.p.slice(0, 2); c.Y[i] = b.p[2]; c.last[i] = { t: b.t, p: b.p.slice(0, 2) }; } else { c.P[i] = g0.P[i]; c.Y[i] = g0.Y[i]; c.last[i] = g0.last[i]; } } c.t = Math.min(c.t, t);
    }

    // ---- Ground plan: where both stand at each item. Knots go in m.G = [{ t, i, p: [x, z, yaw], s }] ----
    lay(m) {
      if (this.chain.t > m.at + .001) this.trim(m); const c = this.chain, G = m.G = [], P = c.P.map(p => p.slice()), t = m.at, dt = Math.max(.05, t - c.t), D = m.dur || 0, a = m.a = m.a || 0, d = m.d = m.d === undefined ? 1 - a : m.d;
      const apart = () => Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]), line = i => unit([P[1 - i][0] - P[i][0], 0, P[1 - i][1] - P[i][1]]);
      const put = (tt, s = .2, only = -1) => {
        if (only < 0) { const mx = (P[0][0] + P[1][0]) / 2, mz = (P[0][1] + P[1][1]) / 2, R = Math.hypot(mx, mz), k = Math.min(.45, .55 * Math.max(0, tt - Math.min(c.last[0].t, c.last[1].t))) * smooth((R - .15) / .7); for (const q of P) { q[0] -= mx * k; q[1] -= mz * k; } } // the fight keeps to the middle of the ring
        for (const q of P) { const r = Math.hypot(q[0], q[1]); if (r > 3.25) { q[0] *= 3.25 / r; q[1] *= 3.25 / r; } } for (const i of [0, 1]) { const u = line(i); c.Y[i] = near(Math.atan2(u[0], u[2]), c.Y[i]); const o = c.last[i], h = tt - o.t; if (h > .02) { const x = P[i][0] - o.p[0], z = P[i][1] - o.p[1], l = Math.hypot(x, z), most = (m.type === 'slow' ? 2.2 : 1.45) * h + .02; if (l > most) { P[i][0] = o.p[0] + x * most / l; P[i][1] = o.p[1] + z * most / l; } if (only < 0 || only === i) c.last[i] = { t: tt, p: P[i].slice() }; } if (only < 0 || only === i) G.push({ t: tt, i, p: [P[i][0], P[i][1], c.Y[i]], s }); } };
      const pair = (sep, go = 0, dr = a, turn = 0, share = .5) => { // share: how much of a change in distance the driver makes
        const u = line(dr), ex = apart() - sep, x = go + ex * share, y = go - ex * (1 - share); P[dr][0] += u[0] * x; P[dr][1] += u[2] * x; P[1 - dr][0] += u[0] * y; P[1 - dr][1] += u[2] * y;
        if (turn) { const mx = (P[0][0] + P[1][0]) / 2, mz = (P[0][1] + P[1][1]) / 2; for (const q of P) { const r = rotY([q[0] - mx, 0, q[1] - mz], turn); q[0] = mx + r[0]; q[1] = mz + r[2]; } }
      };
      const flip = (i, tt, s) => { const l = s || (c.lead[i] === 'R' ? 'L' : 'R'); if (l !== c.lead[i]) { c.lead[i] = l; this.F[i].leads.push({ t: tt, s: l }); } };
      switch (m.type) {
        case 'beat': {
          const A = m.A, dv = m.drive === undefined || m.drive === null ? a : m.drive, sA = m.stepA || '', sD = m.stepD || '', go = m.go === undefined || m.go === null ? { advance: .10, pass: .2, lunge: .16, retreat: -.1, passBack: -.2 }[sA] || .06 : m.go, dg = m.D && m.D.dodge;
          let sep = (m.sep || A.range) + (sA === 'lunge' ? .06 : 0) + (m.res === 'air' && dg === 'back' ? .16 : 0); if (m.tech === 'elbow' || m.tech === 'kneeKick') sep = Math.min(sep, .72); if (m.tech === 'pommel') sep = Math.min(sep, .8);
          const turn = m.turn || (/L$/.test(sA) || /R$/.test(sD) ? -.22 : /R$/.test(sA) || /L$/.test(sD) ? .22 : 0); pair(sep, clamp(go, -2 * dt, 2 * dt), dv, clamp(turn, -2.4 * dt, 2.4 * dt), .6);
          if (dg === 'slip') { const q = rotY([.13, 0, .03], c.Y[d]); P[d][0] += q[0]; P[d][1] += q[2]; }
          for (const [i, sp] of [[a, A.spin], [d, m.D && m.D.spin]]) if (sp && t - this.lastOf(i, t) > .55) { const T = clamp(t - this.lastOf(i, t), .55, .9); G.push({ t: t - T, i, p: [mix(P[i][0], c.P[i][0], .8), mix(P[i][1], c.P[i][1], .8), c.Y[i]], s: .12 }); c.Y[i] += sp * TAU; m.spinFrom = t - T; m.spinner = i; }
          put(t, .17); if (/^(pass|passBack|switch)$/.test(sA)) flip(a, t - .05); if (/^(pass|passBack|switch)$/.test(sD)) flip(d, t - .05); break;
        }
        case 'intro': pair(2.35); put(t + .3, .3); put(t + D, .3); break;
        case 'circle': {
          const n = Math.max(1, Math.round(D / .45)), w = (m.mood === 'still' ? 0 : m.mood === 'stalk' ? .55 : .4) * (m.dir || 1), sep = m.sep || 1.9, s0 = apart();
          for (let j = 1; j <= n; j++) { const u = j / n, mx = (P[0][0] + P[1][0]) / 2, mz = (P[0][1] + P[1][1]) / 2; for (const q of P) { q[0] -= mx * .16; q[1] -= mz * .16; } pair(mix(s0, sep, smooth(u)) + .05 * Math.sin(j * 2.1 + t), 0, j % 2, w * D / n); put(t + D * u, .3); } break;
        }
        case 'close': { const to = m.sep || 1.2; pair(mix(apart(), to, .45), .1, a, 0, .85); put(t + D * .55, .2); pair(to, .12, a, 0, .85); put(t + D, .2); break; }
        case 'part': { const to = m.sep || 1.9, b = m.exit === 'shove' || m.exit === 'slash' ? .25 : .5; if (m.exit === 'spin' && D >= .55) { m.spinner = d; m.spinFrom = t + .05; G.push({ t: t + .05, i: d, p: [P[d][0], P[d][1], c.Y[d]], s: .12 }); c.Y[d] -= TAU; } pair(mix(apart(), to, .6), 0, a, 0, b); put(t + D * .5, .22); if (m.spinner === d) G.filter(g => g.i === d).pop().p[2] += TAU * .45; pair(to, 0, a, 0, b); put(t + D, .25); break; }
        case 'bind': { const sep = m.kind === 'clinch' ? .52 : .74, n = Math.max(2, Math.round(D / .3)); pair(sep, 0, a); put(t, .12); for (let j = 1; j <= n; j++) { pair(sep + .02 * (j % 2), .05, m.win === undefined || m.win === null ? a : m.win, (m.turn || 0) / n); put(t + D * j / n, .2); } break; }
        case 'stagger': pair(1.12, .16, a, 0, .2); put(t + Math.min(.25, D * .5), .2); pair(.95, .12, a, 0, .9); put(t + D, .2); break;
        case 'slow': { const ap = m.ap || .15; pair(.80, .04, a, 0, .85); put(t + ap, .08); pair(.75, .05, a, .08, .6); put(t + ap + D * .5, .15); pair(.72, .05, a, .08, .6); put(t + ap + D, .15); m.end = t + ap + D; if (c.lead[a] !== 'R') flip(a, t + .02, 'R'); break; }
        case 'hurt': pair(1.15, .12, a, 0, .25); put(t + D * .4, .2); pair(1.7, .15, a, 0, .45); put(t + D, .25); break;
        case 'kill': { put(t + .5, .1); m.let = Math.min(.95, D * .4); put(t + m.let, .15, a); const u = line(d); P[a][0] += u[0] * .45; P[a][1] += u[2] * .45; put(t + m.let + .6, .15, a); P[a][0] += u[0] * .5; P[a][1] += u[2] * .5; put(t + m.let + 1.2, .2, a); break; }
        case 'finish': if (D > .3) put(t + D, .4, a); break;
      }
      c.P = P; c.t = m.end;
    }
    /** When fighter i's body was last needed before t. */
    lastOf(i, t) { let b = this.now; for (const m of this.items) if (m.at < t - 1e-6 && (m.type !== 'beat' || m.a === i || m.d === i)) b = Math.max(b, m.type === 'beat' ? m.at : m.end); return b; }

    // ==== Planning: draw every curve again from now on ============================================
    replan() {
      const now = this.now, F = this.F; this.dirty = false; const L = this.items = this.items.filter(m => m.end > now - .5);
      for (const f of F) { f.K = { body: [], hips: [], hand: [], turn: [], free: [], palm: [] }; f.shapes = f.shapes.filter(s => s.t <= now).slice(-3); f.kneel = f.kneel.filter(s => s.t <= now).slice(-2); }
      this.walk(); for (const m of L) if (m.end > now) this.stance(m); for (const f of F) { this.tail(f); f.body.plan(now, f.K.body.sort(byT)); f.hips.plan(now, f.K.hips.sort(byT)); }
      // Meeting points. If a blow that must arrive is out of reach, the attacker comes closer.
      let again = false; const open = m => m.type === 'beat' && m.at > now && !(m.geo && m.at < now + .22);
      for (const m of L) if (open(m)) { m.geo = this.meet(m); if (m.geo.short > .01 && !m.moved) { m.moved = again = true; const A = m.G.filter(g => g.i === m.a).pop(), o = m.G.filter(g => g.i === m.d).pop(), u = unit([o.p[0] - A.p[0], 0, o.p[1] - A.p[1]]), k = Math.min(.24, m.geo.short); A.p[0] += u[0] * k; A.p[1] += u[2] * k; A.s = .1; } }
      if (again) { this.walk(); for (const m of L) if (open(m)) m.geo = this.meet(m); }
      for (const m of L) if (m.end > now || m.type === 'beat' && m.at > now) this.arms(m);
      for (const f of F) { this.link(f); f.hand.plan(now, f.K.hand); f.G = []; for (let t = now + .05; t < Math.min(f.hand.end, now + 1.3); t += .045) f.G.push([t, f.shoulders(t)]); this.tame(f, f.hand, f.K.hand, 'shR', .47, .95); f.turn.plan(now, f.K.turn); this.round(f, now); }
      for (const m of L) if (m.type === 'beat' && m.at + (m.check || 0) > now) this.lateCheck(m);
      for (const f of F) { f.free.plan(now, f.K.free.sort(byT)); this.tame(f, f.free, f.K.free, 'shL', .42, .95); f.palm.plan(now, f.K.palm.sort(byT)); f.shapes.sort(byT); this.feet(f); f.until = Math.min(f.hand.end, f.body.end, f.base.end); }
    }
    walk() { const now = this.now; for (const f of this.F) { const K = []; for (const m of this.items) for (const g of m.G) if (g.i === f.i && g.t > now) K.push({ t: g.t, p: g.p, s: g.s }); K.sort(byT); const e = K[K.length - 1], r = e ? e.p : f.base.start(now).p; K.push({ t: (e ? e.t : now) + .5, p: r, s: .3 }, { t: now + 1.4, p: r, s: .3 }); K.sort(byT);
      const mid = []; let a = { t: now, p: f.base.start(now).p }; for (const k of K) { const h = k.t - a.t; if (h > .32) { const n = Math.floor(h / .16); for (let j = 1; j < n; j++) mid.push({ t: a.t + h * j / n, p: blend(a.p, k.p, smooth(j / n)), s: .13 }); } a = k; } K.push(...mid); K.sort(byT); // keeps the smoothest curve from swinging wide between far-apart places
      f.base.plan(now, K); f.rt = NaN; } }
    // ---- Trunk and hips ----
    trunk(f, t, cr, ln, sd, ch, hp, o = {}) {
      const s = f.st, S = o.s || .1, raw = o.raw; f.K.body.push({ t, p: [clamp(cr + (raw ? 0 : s.crouch), 0, 1), ln + (raw ? 0 : s.lean), sd, ch * (raw ? 1 : s.swing)], s: S });
      f.K.hips.push({ t, p: [raw ? hp : hp * s.swing + (f.leadAt(t) === 'R' ? .14 : -.14), o.w === undefined ? .55 : o.w, o.ef === undefined ? .8 : o.ef], s: S });
    }
    stance(m) {
      const now = this.now, F = this.F, A = F[m.a], D = F[m.d], t = m.at;
      if (m.type === 'beat') {
        if (t <= now) return; const b = m.A.body, Ts = m.A.Ts, g = t - this.lastOf(m.a, t), full = clamp((g - .1) / .2, .4, 1), pw = m.power === undefined ? .7 : m.power, mid = (x, y) => mix(y, x, full);
        if (m.A.spin && m.spinner === m.a) this.trunk(A, t - .42, .34, .06, 0, -.25, -.45, { s: .12 });
        this.trunk(A, t - Ts, mid(b.cr[0], b.cr[1]), b.ln[0], b.sd[0], mid(b.ch[0], b.ch[1] * .3), mid(b.hp[0], b.hp[1] * .3), { w: .4, ef: .7 }); this.trunk(A, t, b.cr[1], b.ln[1] * mix(.8, 1.2, pw), b.sd[1], b.ch[1], b.hp[1], { w: m.stepA === 'lunge' ? .8 : .68, ef: .95 });
        const d = m.D; if (d) { const q = d.body, dg = d.dodge, sg = m.A.side === 'in' && dg === 'slip' ? -1 : 1; this.trunk(D, t - .01, q.cr, q.ln, q.sd * sg, q.ch * (dg === 'slip' ? sg : 1), q.hp, { w: dg === 'back' ? .25 : .45, ef: .85, s: dg ? .065 : .1 }); if (dg === 'duck') this.trunk(D, t + .10, q.cr - .06, q.ln - .06, q.sd, q.ch - .1, q.hp - .1, { s: .1 }); }
        else { this.trunk(D, t - .02, .24, .04, 0, .05, 0, { w: .4 }); if (m.res === 'shield') this.trunk(D, t + .09, .28, -.10, m.A.side === 'in' ? -.08 : .06, m.A.side === 'in' ? -.3 : .25, 0, { w: .25 }); }
        return;
      }
      const cut = m.cutAt === undefined ? 1e9 : m.cutAt - 1e-6, key = (f, tt, ...x) => { if (tt > now && tt < cut) this.trunk(f, tt, ...x); }, G = f => [f.st.chest, f.st.hip], T = m.dur || 0;
      switch (m.type) {
        case 'intro': for (const f of F) { key(f, t + T * .3, 0, -.02, 0, .1, .1, { ef: .2, s: .2 }); key(f, t + T * .62, 0, 0, 0, .1, .1, { ef: .2, s: .2 }); key(f, t + T, .2, .08, 0, ...G(f), { ef: .4, s: .2 }); } break;
        case 'circle': for (const f of F) { const n = Math.max(1, Math.round(T / .45)); for (let j = 1; j <= n; j++) key(f, t + T * j / n, .2 + .05 * Math.sin(j * 1.9 + f.i * 2), .09 + .03 * Math.sin(j * 1.3 + f.i), .03 * Math.sin(j * 2.3 + f.i), G(f)[0] + .08 * Math.sin(j * 1.7 + f.i * 3), G(f)[1], { ef: .35, s: .18 }); } break;
        case 'close': key(A, t + T * .35, .34, .22, 0, -.3, -.1, { w: .75 }); key(A, t + T, .24, .16, 0, .1, .1, {}); key(D, t + T * .5, .22, .04, 0, ...G(D), { w: .4 }); key(D, t + T, .28, .06, 0, 0, 0, { w: .4 }); break;
        case 'part': key(A, t + .12, .28, m.exit === 'shove' || m.exit === 'slash' ? .28 : -.08, 0, m.exit === 'slash' ? -.4 : .2, 0, {}); key(D, t + .12, .26, m.exit === 'shove' ? -.24 : -.06, 0, .1, 0, { w: .2 }); for (const f of F) { key(f, t + T * .6, .24, .08, 0, ...G(f), { ef: .5, s: .16 }); key(f, t + T, .16, .06, 0, ...G(f), { ef: .4, s: .2 }); } break;
        case 'bind': { const n = Math.max(2, Math.round(T / .16)), c = m.kind === 'clinch'; for (const f of F) for (let j = 0; j <= n; j++) { const w = f.i === m.win ? 1 : -1, u = j / n, q = Math.sin(j * 2.4 + f.i * 2.6); key(f, t + T * u, (c ? .38 : .36) + .06 * q - .05 * w * u, (c ? .32 : .22) + .07 * w * u + .03 * q, c ? .2 : .06, .30 + .14 * q + .15 * w * u, .15 + .08 * q, { ef: 1, w: .7 }); } break; }
        case 'stagger': { const s = m.why === 'left' ? 1 : -1; key(D, t + .13, .16, -.26, .10, .6 * s, .25 * s, { s: .07, w: .1 }); key(D, t + .3, .42, .16, -.08, -.35, -.2, { w: .3 }); key(D, t + T, .34, .1, 0, -.1, 0, {}); key(A, t + T * .5, .3, .18, 0, -.2, 0, { w: .7 }); key(A, t + T, .3, .16, 0, -.1, .1, { w: .7 }); break; }
        case 'slow': { const ap = m.ap || .15, lo = m.zone === 'ribs' ? .16 : m.zone === 'throat' ? .06 : 0; key(A, t + ap, .30 + lo, .14, 0, .25, .2, { s: .06, w: .7, ef: .9 }); key(D, t + ap, .24, -.02, 0, .1, .1, { ef: 1, w: .3 }); for (let j = 1; j <= 5; j++) { const u = j / 5, q = Math.sin(j * 2.7); key(A, t + ap + T * u, .30 + lo + .06 * u + .02 * q, .15 + .10 * u, .02 * q, .28 + .16 * u, .22 + .1 * u, { ef: 1, w: .75, s: .09 }); key(D, t + ap + T * u, .24 + .10 * u - .02 * q, -.04 - .14 * u + .03 * q, .05 * q - .05 * u, -.05 + .14 * q, .05 * q, { ef: 1, w: .25, s: .09 }); } break; }
        case 'hurt': { const z = m.zone === 'shoulder'; key(D, t + .10, .30, m.zone === 'ribs' ? .30 : -.16, z ? -.16 : .16, z ? .5 : -.3, .1, { s: .07, ef: 1, w: .2 }); key(D, t + T * .5, .44, .36, .08, -.3, -.1, { ef: .9 }); key(D, t + T, .26, .14, 0, ...G(D), { ef: .7, s: .18 }); key(A, t + .16, .24, .02, 0, -.45, -.2, {}); key(A, t + T, .2, .08, 0, ...G(A), { ef: .5, s: .18 }); break; }
        case 'kill': key(A, t + .45, .40, .22, 0, .42, .3, { ef: .9, w: .7 }); key(A, t + m.let, .5, .3, 0, .42, .3, { ef: .6 }); key(A, t + m.let + .8, .04, .02, 0, .1, .1, { ef: .3, s: .2 }); key(A, t + m.let + 1.6, 0, 0, 0, .1, .1, { ef: .2, s: .25 }); key(D, t + .3, .34, -.2, 0, 0, 0, { ef: .8, w: .3 }); key(D, t + m.let, .62, -.1, 0, 0, 0, { ef: .2, w: .4 }); key(D, t + m.let + .55, .98, .1, .05, .1, 0, { raw: 1, ef: 0, s: .15 }); key(D, t + m.let + 1.05, 1, .85, .12, .2, .1, { raw: 1, ef: 0, s: .1 }); key(D, t + m.let + 1.55, 1, 1.35, .22, .25, .1, { raw: 1, ef: 0, s: .08 }); key(D, t + m.let + 1.9, 1, 1.28, .22, .25, .1, { raw: 1, ef: 0, s: .08 }); if (t + m.let + .1 > now) D.kneel.push({ t: t + m.let + .1, v: 1, d: .5 }); break;
        case 'finish': if (T > .3) { key(A, t + T * .5, 0, 0, 0, .1, .1, { ef: .2, s: .25 }); key(A, t + T, 0, 0, 0, .1, .1, { ef: .2, s: .25 }); } break;
      }
    }
    own(i) { return this.items.filter(m => m.type !== 'beat' || m.a === i || m.d === i); }
    /** After the last item: back to guard, never quite still. */
    tail(f) {
      const now = this.now, s = f.st, own = this.own(f.i), last = own[own.length - 1], e = Math.max(now, last ? last.end : now);
      if (last && (last.type === 'kill' || last.type === 'finish')) { for (const [T, K] of [[f.body, f.K.body], [f.hips, f.K.hips]]) { K.sort(byT); const z = K[K.length - 1]; K.push({ t: (z ? z.t : now) + 1.2, p: z ? z.p : T.start(now).p, s: .3 }); } return; }
      for (let j = 0; j < 4; j++) { const t = e + (last ? .3 : .4) + j * .45, w = t * 2.2 + f.i * 2; this.trunk(f, t, .2 + .015 * Math.sin(w * 1.9), .08 + .012 * Math.sin(w), .015 * Math.sin(w * .8), s.chest / s.swing + .03 * Math.sin(w * .7), s.hip * .6, { ef: .35, s: .2 }); }
    }

    // ---- Where two blades, or an arm and a hand, come together. Everything in the world, at time m.at ----
    elbow(f, sh, wr, t) { // rough elbow, to know which way the forearm runs
      const d = sub(wr, sh), l = Math.min(len(d), f.arm * .99), u = unit(d), a = f.rig.limb.armR.la, b = f.rig.limb.armR.lb, c = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), pole = f.dirOut(t, [-.55, -.8, -.25]), s = unit(add(pole, u, -dot(pole, u))); return add(add(sh, u, a * c), s, a * Math.sqrt(1 - c * c));
    }
    meet(m) {
      const t = m.at, A = this.F[m.a], D = this.F[m.d], H = m.A.hit, gA = A.guess(t), gD = D.guess(t), k = A.k, res = m.res, g = { short: 0 }, world = v => A.dirOut(t, v), fwd = world([0, 0, 1]);
      const Z = D.zone(m.zone, t), dA = unit(world(H.d)), eA = square(world(H.e), dA), v = unit(world(H.v)), V = m.A.V * mix(.86, 1.1, m.power === undefined ? .6 : m.power);
      if (m.plain) { const p = A.out(t, add(A.mid(t), mul(H.local, k))), o = [0, 0, 0]; g.A = { p, d: dA, e: eA, v: mul(v, V * .5), q: mul(v, V * .15), w: o, wq: o }; g.X = Z; if (m.A.palm) { const f = unit(sub(Z, gA.shL)); g.palm = { p: add(Z, f, -.13), f: square([0, 1, 0], f), n: f }; } return g; }
      let X; const off = world([H.off[0], H.off[1], -H.off[2]]);
      if (res === 'shield') { X = add(Z, fwd, -.045); g.sX = /hrust/.test(m.tech) ? BLADE : .29; }
      else if (res === 'air') { const dg = m.D && m.D.dodge; X = dg === 'duck' ? add(add(D.zone('head', t), [0, .20, 0]), fwd, .04) : dg === 'slip' ? add(Z, world([m.A.side === 'in' ? .16 : -.17, .02, .04])) : add(Z, fwd, -.10); g.sX = .30; }
      else if (res === 'feint') { X = add(Z, off, 1.7); g.sX = .28; } else { X = add(Z, off); g.sX = H.s; }
      if (H.s < 0) { X = add(Z, fwd, res === 'shield' ? -.04 : -.12); g.sX = H.s; }
      const maxA = A.arm + .035 * k, maxD = D.arm + .03 * D.k, pull = (c, sh, max) => { const d = sub(c, sh), l = len(d); return l > max ? mul(d, (l - max) / l) : null; }, own = A.into(t, gA.chest)[2] + .17 * k;
      let G = add(X, dA, -g.sX), e = pull(G, gA.shR, maxA); if (e && (res === 'shield' || res === 'air')) g.short = len(e) - .02; if (e) { G = sub(G, e); X = sub(X, e); }
      if (res !== 'shield') { const q = A.into(t, G), z = own - q[2]; if (z > 0 && Math.abs(q[0]) < .3) { G = add(G, fwd, z); X = add(X, fwd, z); } }
      const va = mul(v, V), wA = world(H.w);
      if (res === 'steel') {
        const def = m.D && m.D.d ? m.D : DEF.parryIn, sD = def.s; let d = unit(D.dirOut(t, def.d)); const c = dot(d, dA); if (Math.abs(c) > .72) d = unit(add(d, dA, -c * .75)); let n = unit(cross(dA, d)); if (dot(n, fwd) < 0) n = mul(n, -1);
        for (let j = 0; j < 3; j++) { let q = add(add(X, n, .009), d, -sD), y = pull(q, gD.shR, maxD); if (y) { X = sub(X, y); G = sub(G, y); } const cz = D.into(t, gD.chest)[2] + .16 * D.k - D.into(t, q)[2]; if (cz > 0) { const u = D.dirOut(t, [0, 0, cz * .7]); X = add(X, u); G = add(G, u); } y = pull(G, gA.shR, maxA); if (y) { X = sub(X, y); G = sub(G, y); } }
        const vd = unit(D.dirOut(t, def.v)), slide = unit(add(vd, v, -dot(vd, v))), cl = m.clean ? 1 : 0; g.X = X;
        g.D = { p: add(add(X, n, .009), d, -sD), d, e: square(D.dirOut(t, def.e), d), v: mul(vd, def.V * (1 - .4 * (m.late || 0))), q: add(mul(vd, def.V * .55), va, .10), w: mul(add(vd, d, -dot(vd, d)), 4), wq: mul(add(v, d, -dot(v, d)), 2) };
        g.A = { p: G, d: dA, e: eA, v: va, q: add(add(mul(va, .16), slide, 1.7 + cl * 3), [0, cl * 1.2, 0]), w: wA, wq: add(mul(wA, -.22), slide, 3 + cl * 5) };
      } else if (res === 'hand' || res === 'trap') {
        const low = m.A.line === 'low', n = unit(D.dirOut(t, m.A.side === 'in' ? [.55, .1, .8] : low ? [-.3, -.55, .75] : [-.55, .05, .8])), hf = square(D.dirOut(t, low ? [-.75, -.3, .5] : [-.35, .9, .25]), n), tr = res === 'trap'; let W, f, L;
        for (let j = 0; j < 3; j++) { const a = clamp(Math.acos(clamp(dot(unit(sub(G, gA.shR)), dA), -1, 1)), .52, 1.43); W = add(G, add(mul(dA, Math.cos(a)), eA, Math.sin(a)), -.087 * k); f = unit(sub(W, this.elbow(A, gA.shR, W, t))); g.X = add(W, f, -.05 - (m.D && m.D.up || 0) * .5); L = add(add(g.X, n, -.055), hf, -.075); const y = pull(L, gD.shL, D.arm * .97); if (!y) break; G = sub(G, mul(y, .8)); const z = pull(G, gA.shR, maxA); if (z) G = sub(G, z); }
        const aside = unit(D.dirOut(t, m.A.side === 'in' ? [.5, -.3, .3] : [-.75, -.35, .1])); g.aside = aside; g.L = { p: L, f: hf, n, v: mul(n, 2.4), q: tr ? mul(aside, .4) : add(mul(aside, 1.6), va, .08) }; g.A = { p: G, d: dA, e: eA, v: va, q: tr ? mul(aside, .4) : add(mul(va, .12), aside, 1.9), w: wA, wq: mul(wA, tr ? .1 : .35) };
        if (m.D && m.D.both) { const dd = unit(D.dirOut(t, [.62, .62, .48])), o = [0, 0, 0]; g.D = { p: add(add(W, f, -.10), add(mul(dd, -.03), n, -.10)), d: dd, e: square(D.dirOut(t, [-.3, -.3, .9]), dd), v: mul(n, 1.6), q: mul(n, .3), w: o, wq: o }; }
      } else {
        g.X = X; g.A = { p: G, d: dA, e: eA, v: va, w: wA }; const vn = dot(va, fwd), side = add(va, fwd, -vn), sd = m.A.side === 'out' ? -1 : 1;
        if (res === 'shield') { g.A.q = add(add(mul(side, .55), fwd, -Math.max(.8, vn * .22)), world([sd * .9, .7, 0])); g.A.wq = add(mul(wA, -.25), world([sd * 3, 3, 0])); } // stopped by the shield, then skids along it
        else if (res === 'feint') { g.A.v = mul(v, V * .35); g.A.w = mul(wA, .3); }
      }
      return g;
    }

    // ---- Hands ----
    makeTools() {
      const now = () => this.now, T = {};
      T.blade = (f, tt, p, d, e, o = {}) => { if (tt <= now()) return; const s = o.s === undefined ? .07 : o.s; f.K.hand.push({ t: tt, p, s, v: o.v, vs: o.vs, q: o.q }); f.K.turn.push({ t: tt, p: [...unit(d), ...unit(e)], s: o.ds === undefined ? s : o.ds, v: o.w, vs: o.ws, q: o.wq }); };
      T.palm = (f, tt, p, fw, n, o = {}) => { if (tt <= now()) return; const s = o.s === undefined ? .09 : o.s; f.K.free.push({ t: tt, p, s, v: o.v, vs: o.vs, q: o.q }); f.K.palm.push({ t: tt, p: [...unit(fw), ...unit(n)], s: Math.max(.03, s) }); if (o.k && tt - .07 > now()) f.shapes.push({ t: tt - .07, k: o.k }); };
      T.from = (f, tt, p) => add(f.mid(tt), p, f.k); // table place to local place
      const reach = (f, tt, p, sh, k) => { const c = f.into(tt, f.guess(tt)[sh]), d = sub(p, c), l = len(d), m = f.arm * k; return l > m ? add(c, d, m / l) : p; }; // never ask an arm for more than it has
      const six = (a, b) => a && [...a, 0, 0, 0];
      T.W = (f, tt, g, o = {}) => { if (tt <= now()) return; const p = reach(f, tt, f.into(tt, g.p), 'shR', o.s ? .96 : 1.09); T.blade(f, tt, p, f.dirIn(tt, g.d), f.dirIn(tt, g.e), Object.assign({ s: 0, ds: .012, v: g.v && f.velIn(tt, g.v, p), vs: .03, q: g.q && f.velIn(tt, g.q, p), w: six(g.w && f.dirIn(tt, g.w)), ws: .035, wq: six(g.wq && f.dirIn(tt, g.wq)) }, o)); };
      T.L = (f, tt, g, o = {}) => { if (tt <= now()) return; const p = reach(f, tt, f.into(tt, g.p), 'shL', o.s ? .95 : 1); T.palm(f, tt, p, f.dirIn(tt, g.f), f.dirIn(tt, g.n), Object.assign({ s: 0, v: g.v && f.velIn(tt, g.v, p), vs: .05, q: g.q && f.velIn(tt, g.q, p) }, o)); };
      T.home = (f, tt, o = {}) => { const h = o.fight ? HOME : f.st, w = tt * 2.4 + f.i; T.palm(f, tt, T.from(f, tt, add(h.free, [.012 * Math.sin(w), .014 * Math.sin(w * 1.4), .015 * Math.sin(w * .7)])), h.ff, h.fp, Object.assign({ s: .16, k: 'guard' }, o)); };
      T.guard = (f, tt, o = {}) => { const s = f.st, w = tt * 2.1 + f.i * 2; T.blade(f, tt, T.from(f, tt, add(o.fight ? s.fight : s.hand, [.012 * Math.sin(w), .014 * Math.sin(w * 1.3), .012 * Math.sin(w * .8)])), add(s.d, [.05 * Math.sin(w * 1.1), .05 * Math.sin(w * .9), 0]), s.e, Object.assign({ s: .16 }, o)); };
      return T;
    }
    /** Hand and blade knots of one item for both fighters, in their own frames. */
    arms(m) {
      const { blade, palm, from, W, L } = this.tools || (this.tools = this.makeTools()), F = this.F, A = F[m.a], D = F[m.d], t = m.at; if (m.type !== 'beat') return this.scene(m); if (t <= this.now) return;
      const g = m.geo, tc = m.A, gp = t - this.lastHand(m.a, t), Ts = Math.min(tc.Ts, gp * .56), st = A.st, sc = tc.quick ? 1 : clamp((gp - .10) / .2, .35, 1), dg = m.D && m.D.dodge;
      if (tc.spin && m.spinner === m.a) { const a = (t - m.spinFrom) * .55; blade(A, t - a, from(A, t - a, [.02, -.14, .24]), [.75, .1, .62], [-.5, .1, .8], { s: .1 }); }
      const c = A.into(t, g.A.p), full = from(A, t - Ts, [tc.load.p[0] * st.wide, tc.load.p[1], tc.load.p[2] - (st.swing - 1) * .3]), ld = blend(c, full, sc);
      blade(A, t - Ts, ld, blend(unit(tc.hit.d), unit(tc.load.d), mix(.5, 1, sc)), blend(unit(tc.hit.e), unit(tc.load.e), mix(.5, 1, sc)), { s: .055, ds: .06 });
      // the hand arrives at the speed its road allows: no late sprint, no coasting
      const vm = clamp(1.75 * len(sub(c, ld)) / Ts, 1.2, len(g.A.v)), q = Object.assign({}, g.A, { v: mul(unit(g.A.v), vm) }); W(A, t, q);
      if (!q.q) blade(A, t + .085, add(c, A.velIn(t, q.v, c), .045), blend(unit(A.dirIn(t, g.A.d)), unit(tc.load.d), -.35), A.dirIn(t, g.A.e), { s: .08 });
      if (g.D) W(D, t, g.D);
      else if (dg === 'duck') blade(D, t, from(D, t, [-.24, -.20, .24]), [.1, .15, .95], [.1, -.95, .15], { s: .09 });
      else if (!g.L) { const nx = this.items.find(x => x.at > t + 1e-6 && (x.type !== 'beat' || x.a === m.d || x.d === m.d && x.res === 'steel')); if (!nx || nx.at - t > .34) blade(D, t, from(D, t, [-.14, -.08, .32]), [.3, .75, .55], [.1, -.55, .8], { s: .1 }); }
      // free hands: forward as the blade loads, elbow back as it strikes, always open before the throat
      if (tc.palm) L(A, t, Object.assign({ v: mul(g.palm.n, 5), q: mul(g.palm.n, -.8) }, g.palm), { k: 'flat' }); else { if (gp > .2) palm(A, t - Ts, from(A, t - Ts, [.10, -.04, .36]), [-.3, .8, .55], [-.35, -.35, .85], { s: .12, k: 'guard' }); palm(A, t + .01, from(A, t, [.17, -.06, .17]), [-.35, .85, .3], [-.6, -.1, .75], { s: .09 }); }
      if (g.L) { L(D, t, g.L, { k: m.res === 'trap' ? 'claw' : 'flat' }); if (m.res === 'trap') { const n = this.items[this.items.indexOf(m) + 1], te = Math.min(t + .34, n ? n.at - .02 : 9e9); for (const x of [.09, .2, .32]) if (t + x <= te) { W(A, t + x, { p: add(g.A.p, g.aside, x * .4), d: g.A.d, e: g.A.e }, { s: .02, ds: .06 }); L(D, t + x, { p: add(g.L.p, g.aside, x * .4), f: g.L.f, n: g.L.n }, { s: .02 }); } } }
      else if (dg === 'duck') palm(D, t + .02, from(D, t, [.06, .16, .26]), [-.5, .75, .4], [.1, .4, .9], { s: .08, k: 'flat' });
      else if (dg) palm(D, t, from(D, t, [.05, -.02, .28]), [-.4, .8, .4], [-.3, -.2, .9], { s: .1, k: 'flat' });
      else palm(D, t, from(D, t, [.13, -.07, .20]), [-.35, .85, .35], [-.55, -.2, .8], { s: .1 });
    }
    lastHand(i, t) { let b = this.now; for (const m of this.items) if (m.at < t - 1e-6) { if (m.type !== 'beat') b = Math.max(b, m.end); else if (m.a === i || m.d === i && (m.res === 'steel' || m.D && m.D.both)) b = Math.max(b, m.at); } return b; }
    /** The defender's free hand lands on the forearm just after the blades have met. */
    lateCheck(m) {
      if (!m.check || !m.geo || !m.geo.D) return; const D = this.F[m.d], A = this.F[m.a], t = m.at + m.check; if (t <= this.now + .01) return; const o = this.co || (this.co = {}); A.T.blade(t, o); const g = [o.p.x, o.p.y, o.p.z], f = unit(sub(g, A.guess(t).shR)), n = unit(D.dirOut(t, [-.5, 0, .85])), hf = square([0, 1, 0], n), p = add(add(add(g, f, -.15), n, -.055), hf, -.07); if (len(sub(p, D.guess(t).shL)) > D.arm * 1.02) return;
      for (const n of ['free', 'palm']) D.K[n] = D.K[n].filter(k => Math.abs(k.t - t) > .05 && Math.abs(k.t - m.at) > .001); this.tools.L(D, t, { p, f: hf, n, v: mul(n, 2), q: D.dirOut(t, [-1.2, -.6, .3]) }, { k: 'flat' });
    }
    /** Joins the knots of one hand: rounds the corners between blows, and brings it home after the last. */
    link(f) {
      const now = this.now, K = f.K, own = this.own(f.i), last = own[own.length - 1], { guard, home } = this.tools || (this.tools = this.makeTools()), H = K.hand.sort(byT), O = K.turn.sort(byT); K.free.sort(byT); K.palm.sort(byT);
      if (last && (last.type === 'kill' || last.type === 'finish')) { for (const [T, k] of [[f.hand, H], [f.turn, O], [f.free, K.free], [f.palm, K.palm]]) { const z = k[k.length - 1]; k.push({ t: Math.max(now, z ? z.t : now) + 1.2, p: z ? z.p : T.start(now).p, s: .3 }); } }
      else { const te = Math.max(now, H.length ? H[H.length - 1].t : now), fight = !!last && last.type === 'beat', tf = Math.max(now, K.free.length ? K.free[K.free.length - 1].t : now); for (let j = 0; j < 4; j++) { const o = { s: j ? .2 : .13, fight: fight && j === 0 }; guard(f, te + (fight ? .24 : .34) + j * .42, o); home(f, tf + .22 + j * .42, o); } }
      // Where the way out of an impact and the way to the next place point against each other, go round instead of back: over the top to a high line, under to a low one
      const more = []; for (let i = 0; i < H.length - 1; i++) { const k = H[i], n = H[i + 1]; if (!k.q || n.t - k.t < .085) continue; const d = sub(n.p, k.p), l = len(d), v = len(k.q); if (l < .1 || v < .6 || dot(d, k.q) / (l * v) > -.25) continue; more.push({ t: k.t + (n.t - k.t) * .5, p: add(blend(k.p, n.p, .45), [0, (n.p[1] > k.p[1] - .1 ? 1 : -1) * Math.min(.12, l * .35), .02]), s: .075 }); } H.push(...more); H.sort(byT);
      // A blade that must turn more than a right angle passes through a side the hand can follow
      const side = []; for (let i = 0; i < O.length - 1; i++) { const a = O[i].p.slice(0, 3), b = O[i + 1].p.slice(0, 3), dt = O[i + 1].t - O[i].t; if (dot(unit(a), unit(b)) > -.1 || dt < .06) continue; let x = add(a, b); if (len(x) < .5) x = add(x, [0, .8, .5]); x = unit(add(unit(x), [0, .15, .25])); side.push({ t: O[i].t + dt * .5, p: [...x, ...square(add(O[i].p.slice(3), O[i + 1].p.slice(3)), x)], s: .06 }); } O.push(...side); O.sort(byT);
    }

    /** The blade direction must go round, never through nothing: there it would whip about in a frame. */
    round(f, now) {
      const K = f.K.turn, p = [0, 0, 0, 0, 0, 0]; for (let go = 0; go < 3; go++) {
        const more = []; let worst = null; for (let t = now + .02; t < Math.min(f.turn.end, now + 1.3); t += .0125) { f.turn.at(t, p); const l = Math.hypot(p[0], p[1], p[2]); if (l < .62) { if (!worst || l < worst.l) worst = { t, l, p: p.slice() }; } else if (worst) { more.push(worst); worst = null; } }
        if (!more.length) return; for (const m of more) { if (K.some(k => Math.abs(k.t - m.t) < .02)) continue; let d = m.p.slice(0, 3); if (m.l < .3) d = add(mul(d, 1 / (m.l + .05)), [0, .5, .8]); d = unit(d); let e = m.p.slice(3); if (len(e) < .1) e = [0, -1, .2]; K.push({ t: m.t, p: [...d, ...square(e, d)], s: .02 }); } K.sort(byT); f.turn.plan(now, K);
      }
    }
    /** Between contacts a hand stays where the arm can carry it: not at the shoulder, not past full reach. */
    tame(f, T, K, sh, lo, hi) {
      for (let go = 0; go < 2; go++) {
        const more = []; for (const [t, g] of f.G) { if (K.some(k => k.s === 0 && Math.abs(k.t - t) < .045)) continue; const c = g[sh], p = T.at(t, [0, 0, 0]), d = sub(p, c), l = len(d) || .01, w = clamp(l, lo * f.arm, hi * f.arm); if (Math.abs(l - w) < .012) continue; if (l < w) { d[2] += (w - l) * 1.5; d[1] -= (w - l) * .5; } more.push({ t, p: add(c, unit(d), w), s: .035, tame: 1 }); }
        if (!more.length) return; for (const m of more) { const i = K.findIndex(k => k.tame && Math.abs(k.t - m.t) < .001); if (i >= 0) K[i] = m; else K.push(m); } for (const m of more) for (let i = K.length - 1; i >= 0; i--) if (!K[i].tame && K[i].s > 0 && !K[i].v && Math.abs(K[i].t - m.t) < .018) K.splice(i, 1); K.sort(byT); T.plan(this.now, K);
      }
    }

    // ---- Longer scenes: hands that belong together ----
    scene(m) {
      const now = this.now, F = this.F, A = F[m.a], D = F[m.d], t = m.at, T = m.dur || 0, { blade, palm, from, W, L, home, guard } = this.tools, cut = m.cutAt === undefined ? 1e9 : m.cutAt - 1e-6, live = tt => tt > now && tt < cut;
      const B = (f, tt, p, d, e, o) => live(tt) && blade(f, tt, from(f, tt, p), d, e, o), Q = (f, tt, p, fw, n, o) => live(tt) && palm(f, tt, from(f, tt, p), fw, n, o);
      switch (m.type) {
        case 'intro': for (const f of F) { const x = f.i ? .06 : 0; B(f, t + T * (.24 + x), [.03, .02, .27], [.04, .99, .05], [0, -.05, 1], { s: .16 }); B(f, t + T * (.46 + x), [.03, .04, .28], [.03, .99, .06], [0, -.06, 1], { s: .16 }); B(f, t + T * (.64 + x), [-.34, -.40, .16], [-.35, -.6, .7], [0, -.76, -.64], { s: .14 }); Q(f, t + T * .4, [.20, -.52, .10], [-.05, -.95, .3], [-.9, 0, .1], { s: .2, k: 'relaxed' }); if (live(t + T)) { guard(f, t + T, { s: .14 }); home(f, t + T * .97, { s: .15 }); } } break;
        case 'circle': {
          const by = m.by === undefined || m.by === null ? 0 : m.by, trick = m.mood === 'flourish' || m.mood === 'wipe', f = F[by], u = t + T * .2, h = Math.min(.55, T * .5);
          for (const f of F) { const n = Math.max(1, Math.round(T / .42)); for (let j = 1; j <= n; j++) { const tt = t + T * j / n; if (!live(tt) || f.i === by && trick && tt > t + T * .15 && tt < t + T * .78) continue; guard(f, tt, { s: .2 }); home(f, tt, { s: .2 }); } }
          if (m.mood === 'flourish' && live(u)) { const c = f.i ? [-.30, -.20, .22] : [-.16, -.10, .38]; for (let j = 0; j <= 6; j++) { const a = j / 6 * TAU, sn = Math.sin(a), cs = Math.cos(a); B(f, u + h * j / 6, add(c, [sn * .05, cs * .05, 0]), [.1 - .75 * sn, .75 * cs, .62], [-.8 * cs, -.8 * sn, .2], { s: .06 }); } }
          if (m.mood === 'wipe' && live(u)) { B(f, u, [.04, -.12, .30], [.80, .25, .5], [.3, -.9, .1], { s: .1 }); B(f, u + h, [-.24, -.10, .30], [.70, .3, .62], [.3, -.9, .1], { s: .1 }); Q(f, u, [.20, -.18, .20], [-.75, .5, .4], [0, -.5, .85], { s: .1 }); Q(f, u + h, [.18, -.16, .22], [-.75, .5, .4], [0, -.5, .85], { s: .1 }); } break;
        }
        case 'close': B(A, t + T * .5, [-.30, -.22, .06], [.1, .1, 1], [.1, -.99, .1], { s: .12 }); Q(A, t + T * .5, [.08, -.02, .40], [-.3, .8, .55], [-.3, -.4, .85], { s: .12, k: 'guard' }); B(D, t + T * .6, [-.12, -.12, .36], [.1, .6, .8], [.1, -.8, .6], { s: .14 }); if (live(t + T * .6)) home(D, t + T * .6, { fight: 1 }); break;
        case 'part': {
          if (m.exit === 'shove') { if (live(t + .1)) { const n = A.dirOut(t, [0, 0, 1]); L(A, t + .1, { p: add(D.zone('chest', t + .1), n, -.12), f: [n[0] * .35, .94, n[2] * .35], n, v: mul(n, 3), q: mul(n, 1.2) }, { k: 'flat' }); } B(A, t + .1, [-.30, -.16, .06], [.1, .3, .95], [.1, -.95, .3], {}); }
          if (m.exit === 'slash') { B(A, t + .04, [.15, -.02, .26], [.75, .2, -.3], [.4, 0, .9], {}); B(A, t + .18, [-.32, -.04, .34], [-.7, .1, .7], [-.7, 0, -.7], { s: .06 }); }
          if (m.exit === 'spin') B(D, t + T * .3, [-.05, -.30, .28], [-.6, -.35, .6], [-.6, 0, -.6], { s: .1 }); B(D, t + T * .45, [-.20, -.24, .34], [.15, .1, .97], [.1, -.98, .1], { s: .14 }); if (live(t + T * .4)) home(D, t + T * .4, { fight: 1 });
          if (m.exit === 'flourish' || m.exit === 'spring') B(A, t + .14, [-.36, -.10, .24], [-.5, .5, .6], [.2, -.6, .7], { s: .1 }); for (const f of F) if (live(t + T)) { guard(f, t + T, { s: .16 }); home(f, t + T, { s: .16 }); } break;
        }
        case 'bind': {
          const c = m.kind === 'clinch', n = Math.max(3, Math.round(T / .1)), w = m.win === undefined || m.win === null ? m.a : m.win;
          for (let j = 0; j <= n; j++) {
            const u = j / n, tt = t + T * u; if (!live(tt)) continue; const ra = A.out(tt, [0, 0, 0]), rd = D.out(tt, [0, 0, 0]), q = Math.sin(j * 1.9) * .018 + Math.sin(j * 3.1 + 1) * .010, push = (w === m.a ? 1 : -1) * .05 * u, f = A.dirOut(tt, [0, 0, 1]), up = (F[0].mid(tt)[1] + F[1].mid(tt)[1]) / 2, X = add([(ra[0] + rd[0]) / 2, up + .10 + q, (ra[2] + rd[2]) / 2], f, push), d = unit([.46, .76, .40 + q]);
            for (const g of F) {
              const o = F[1 - g.i], s = g === A ? 1 : -1; let grip, dw, ew; if (!c) { dw = g.dirOut(tt, d); grip = add(add(X, dw, -.12), f, -.007 * s); ew = g.dirOut(tt, square([-.1, -.45, .9], d)); } else { const e = unit(g.i ? [-.2, .85, -.35] : [.1, .92, .3]); dw = g.dirOut(tt, e); grip = g.out(tt, add(g.mid(tt), [-.33, -.02 + q * 1.5, .20 + q])); ew = g.dirOut(tt, square([0, -.3, 1], e)); }
              W(g, tt, { p: grip, d: dw, e: ew }, { s: .02, ds: .045 }); const nn = unit(o.dirOut(tt, c ? [.6, 0, .75] : [-.75, .1, .55])), hf = square(o.dirOut(tt, c ? [.1, .9, .3] : [-.1, .7, .6]), nn); L(o, tt, { p: add(add(add(grip, g.dirOut(tt, c ? [.03, -.10, -.10] : [-.05, -.10, -.16])), nn, -.05), hf, -.07), f: hf, n: nn }, { s: .035, k: 'claw' });
            }
          }
          if (!m.set) { m.set = 1; m.cb.push({ t, info: {} }, { t: t + T, info: { end: true } }); } break;
        }
        case 'stagger': B(D, t + .13, [-.52, -.02, .10], [-.7, .55, .2], [.1, -.3, .9], { s: .07 }); B(D, t + .30, [-.40, -.28, .20], [-.3, .2, .9], [.1, -.95, .2], { s: .1 }); Q(D, t + .13, [.42, -.08, .12], [.6, .6, .4], [-.2, -.2, .9], { s: .08, k: 'flat' }); Q(D, t + .32, [.2, -.12, .26], [-.1, .8, .5], [-.4, -.3, .85], { s: .1 }); Q(A, t + T * .6, [.16, -.10, .42], [.05, .7, .7], [-.1, -.5, .85], { s: .1, k: 'claw' }); B(A, t + T * .6, [-.26, -.26, .14], [.12, .16, .98], [.1, -.97, .15], { s: .1 }); break;
        case 'slow': this.slow(m, live, W, L, B, Q); break;
        case 'hurt': {
          B(A, t + .17, [-.30, -.16, .06], [.1, .12, .99], [.1, -.98, .1], { s: .08 }); Q(A, t + .2, [.10, -.05, .34], [-.3, .8, .5], [-.35, -.3, .85], { s: .1, k: 'guard' });
          const c = { shoulder: [.15, -.06, .10], ribs: [.13, -.26, .14], throat: [.04, .06, .12] }[m.zone] || [.1, -.2, .12]; Q(D, t + .2, c, [-.7, .3, .1], [-.2, -.1, -.95], { s: .09, k: 'claw' }); Q(D, t + T * .6, c, [-.7, .3, .1], [-.2, -.1, -.95], { s: .1, k: 'claw' }); B(D, t + .15, [-.38, -.18, .26], [-.3, .3, .9], [.1, -.95, .3], { s: .08 }); B(D, t + T * .55, [-.24, -.24, .34], [.05, .25, .96], [.1, -.96, .25], { s: .12 }); for (const f of F) if (live(t + T)) { guard(f, t + T, { s: .15 }); if (f === A) home(f, t + T, { s: .15 }); } break;
        }
        case 'kill': {
          for (const x of [.12, .3, .5, .7, .95]) { const tt = t + x * m.let; if (live(tt)) this.stick(m, tt, .02, W, L, A, D); } const d0 = t + m.let;
          B(A, d0 + .16, [-.24, -.24, .12], [.1, .3, .95], [.1, -.95, .3], { s: .08 }); B(A, d0 + .85, [-.28, -.52, .10], [.02, -.7, .7], [0, -.7, -.7], { s: .2 }); Q(A, d0 + .2, [.18, -.12, .36], [0, .3, .95], [0, -.9, .3], { s: .12, k: 'relaxed' }); Q(A, d0 + .9, [.22, -.50, .08], [-.05, -.95, .3], [-.9, 0, .1], { s: .2 });
          B(D, t + .35, [-.30, -.34, .22], [-.2, -.2, .95], [0, -.95, -.2], { s: .12 }); B(D, d0 + .1, [-.28, -.52, .10], [0, -.8, .5], [0, -.5, -.8], { s: .15 }); B(D, d0 + 1, [-.26, -.50, .22], [-.1, -.3, .9], [0, -.9, -.3], { s: .15 }); B(D, d0 + 1.6, [-.34, -.46, .24], [-.75, -.05, .6], [0, -1, 0], { s: .1 }); Q(D, d0 + .2, [.18, -.46, .14], [-.1, -.8, .5], [-.8, 0, 0], { s: .15, k: 'relaxed' }); Q(D, d0 + 1, [.20, -.50, .20], [-.1, -.7, .6], [-.7, -.4, 0], { s: .15, k: 'relaxed' }); Q(D, d0 + 1.6, [.18, -.44, .32], [-.1, -.6, .8], [-.4, -.8, 0], { s: .1, k: 'relaxed' });
          if (!m.set) { m.set = 1; m.cb.push({ t: d0, info: { phase: 'let' }, fall: D }); } break;
        }
        case 'finish': if (T > .3) { B(A, t + T * .4, [-.27, -.53, .08], [.02, -.75, .65], [0, -.65, -.75], { s: .2 }); Q(A, t + T * .4, [.22, -.51, .07], [-.05, -.95, .3], [-.9, 0, .1], { s: .2, k: 'relaxed' }); } break;
      }
    }
    /** Blade in the shield or in the body: tip a given depth past the skin at time tt, the other man's hand on the wrist. */
    stick(m, tt, depth, W, L, A, D, o = {}) {
      const zn = zoneOf(m.zone), dl = { shoulderL: [.10, .34, .93], ribsL: [.30, .10, .95], throat: [.12, .58, .80] }[zn], d = unit(A.dirOut(tt, dl)), p = add(D.zone(zn, tt), d, depth - BLADE); W(A, tt, { p, d, e: square(A.dirOut(tt, [.3, -.9, .3]), d), v: o.v }, { s: o.s === undefined ? .012 : o.s, ds: .03 });
      const n = unit(D.dirOut(tt, [.45, .55, .55])), hf = square(D.dirOut(tt, [-.75, .35, .5]), n); L(D, tt, { p: add(add(add(add(p, d, -.10), [0, -.04, 0]), n, -.05), hf, -.07), f: hf, n }, { s: .03, k: 'claw' });
    }
    slow(m, live, W, L, B, Q) {
      const A = this.F[m.a], D = this.F[m.d], ap = m.ap || .15, T = m.dur, t1 = m.at + ap, out = m.out || 'hit', to = out === 'hit' ? t1 + T : t1 + T * (m.outAt || .6), n = 8, skin = -.055;
      for (let j = 0; j <= n; j++) {
        const u = j / n, tt = t1 + T * u; if (tt > to + 1e-6 && j) break; if (!live(tt)) continue; this.stick(m, tt, mix(skin, .025, u * u * .35 + u * .65), W, L, A, D, j ? {} : { s: .01, v: mul(A.dirOut(tt, [0, .1, 1]), .5) });
        const q = Math.sin(j * 2.3) * .02, pw = D.out(tt, add(D.mid(tt), [-.33, -.30 + q, .20 + q * .5])), dd = unit([-.35, -.25 + q * 3, .9]), nn = unit(A.dirOut(tt, [.35, -.5, .75])), hf = square(A.dirOut(tt, [.3, .5, .6]), nn); W(D, tt, { p: pw, d: D.dirOut(tt, dd), e: D.dirOut(tt, square([.1, -.95, 0], dd)) }, { s: .03, ds: .06 }); // the victim's blade wrist, held down and out
        L(A, tt, { p: add(add(add(pw, D.dirOut(tt, [.04, .03, -.13])), nn, -.05), hf, -.07), f: hf, n: nn }, { s: .025, k: 'claw' });
      }
      if (out === 'hurry' && live(to + .045)) this.stick(m, to + .045, .03, W, L, A, D, { v: mul(A.dirOut(to, [0, .2, 1]), 2.4) });
      if (out !== 'hit') { B(A, to + .12, [-.42, out === 'turn' ? -.12 : -.02, .20], [-.55, .5, .6], [.2, -.6, .7], { s: .07 }); B(A, to + .3, [-.30, -.2, .22], [0, .3, .95], [.1, -.95, .3], { s: .1 }); B(D, to + .12, [-.30, -.18, .06], [.1, .1, .98], [.1, -.98, .1], { s: .09 }); Q(D, to + .1, [-.06, -.02, .40], [-.7, .55, .3], [-.3, 0, .9], { s: .08, k: 'flat' }); Q(A, to + .16, [.18, -.06, .28], [-.2, .85, .45], [-.45, -.3, .85], { s: .1, k: 'guard' }); }
      if (!m.set) { m.set = 1; m.cb.push({ t: t1, info: { phase: 'touch' } }, out === 'hit' ? { t: t1 + T, info: { phase: 'in' } } : { t: to + (out === 'hurry' ? .03 : 0), info: { phase: 'out' } }); }
    }

    // ---- Feet -----------------------------------------------------------------------------------
    /** Where a foot belongs under the body at time t. */
    spot(f, s, lead, t, tight = 1) {
      const r = f.baseAt(t + .05), y = r[2], x0 = r[0], z0 = r[1], b = f.body.at(t, [0, 0, 0, 0]), st = f.st.stance, L = (st[0] + b[0] * .22) * tight * f.k, sg = s === 'R' ? -1 : 1, front = s === lead, p = rotY([sg * st[1] * f.k * .5, 0, front ? L * .5 : -L * .5], y); return { x: x0 + p[0], z: z0 + p[2], y: y + (front ? -sg * .10 : sg * .85) };
    }
    feet(f) {
      const now = this.now, S = f.steps, other = s => s === 'R' ? 'L' : 'R', end = s => S[s][S[s].length - 1], ticks = []; for (const s of ['R', 'L']) { S[s] = S[s].filter(q => q.t0 <= now + 1e-6); while (S[s].length > 3) S[s].shift(); } if (f.falling) return;
      for (const m of this.items) {
        if (m.end < now) continue; if (m.type === 'beat') { if (m.a === f.i || m.d === f.i) ticks.push({ t: m.at + (m.a === f.i ? -.015 : -.05), m, spin: m.spinner === f.i, kick: m.a === f.i && m.A.kick }); continue; }
        if (m.type === 'kill' && f.i === m.d) continue; const T = m.end - m.at, n = Math.max(1, Math.round(T / ({ circle: .4, close: .2, intro: .8, kill: 1, finish: 1 }[m.type] || .24))); for (let j = 1; j <= n; j++) ticks.push({ t: m.at + T * (j - (f.i ? .28 : .05)) / n, m, loose: /circle|intro|finish|kill/.test(m.type), spin: m.spinner === f.i && j === n, tight: m.type === 'intro' ? .75 : 1 });
      }
      const lt = ticks.reduce((a, b) => Math.max(a, b.t), now); for (const x of [.25, .5]) ticks.push({ t: lt + x, loose: true, idle: true }); ticks.sort(byT);
      const put = (s, t0, t1, w, o) => {
        const e = end(s), dx = w.x - e.x1, dz = w.z - e.z1, d = Math.hypot(dx, dz), r = f.baseAt(t0), back = dx * Math.sin(r[2]) + dz * Math.cos(r[2]) < 0, y1 = o && o.full ? w.y : near(w.y, e.y1), b = end(other(s)); let arc = null; // swing round the standing foot, not through it
        const px = b.x1 - e.x1, pz = b.z1 - e.z1, ux = dx / (d || 1), uz = dz / (d || 1), al = px * ux + pz * uz, sd = px * uz - pz * ux; if (d > .3 && al > .05 && al < d && Math.abs(sd) < .17) { const k = -(Math.sign(sd) || 1) * (.17 - Math.abs(sd)); arc = [uz * k, -ux * k]; }
        S[s].push(Object.assign({ t0, t1, x0: e.x1, z0: e.z1, x1: w.x, z1: w.z, y0: e.y1, y1, h: clamp(.022 + d * .05, .025, .07), up: back ? .25 : .55, dn: back ? .30 : -.16, arc, d }, o));
      };
      ticks.forEach((k, ki) => {
        if (k.t < now + .05) return; const nx = ticks[ki + 1], lead = f.leadAt(k.t), busy = Math.max(end('R').t1, end('L').t1);
        if (k.spin) { const a = Math.max(now, k.m.spinFrom, busy), T = k.t - a, s = end('R').t1 > end('L').t1 ? 'L' : 'R', o = other(s); if (T > .3) { put(s, a + .02, a + T * .48, this.spot(f, s, other(lead), a + T * .5), { h: .06, full: 1 }); put(o, a + T * .5, k.t, this.spot(f, o, lead, k.t), { h: .06, full: 1 }); return; } } // front foot turns, the other swings round behind and lands with the blow
        const w = { R: this.spot(f, 'R', lead, k.t, k.tight), L: this.spot(f, 'L', lead, k.t, k.tight) }, err = s => Math.hypot(w[s].x - end(s).x1, w[s].z - end(s).z1), eR = err('R'), eL = err('L');
        if (k.kick) { const s = 'R', b = f.baseAt(k.t), fw = [Math.sin(b[2]), Math.cos(b[2])], x0 = b[0], z0 = b[1], a = Math.max(now + .01, busy, k.t - .24), e = end(s), kn = k.kick === 'knee', ld = this.spot(f, s, s, k.t + .2), ho = kn ? .22 : .62; if (k.t - a > .12) { put(s, a, k.t + .24, ld, { kick: { h: kn ? .55 : .72, x: x0 + fw[0] * ho - (e.x1 + ld.x) / 2, z: z0 + fw[1] * ho - (e.z1 + ld.z) / 2, r: kn ? .5 : -.7 } }); f.leads.push({ t: k.t, s }); f.leads.sort(byT); return; } }
        let s = eR > eL ? 'R' : 'L'; if (Math.min(eR, eL) > .10 && Math.max(eR, eL) < .34) { const r = f.baseAt(k.t), vx = f.rv[0], vz = f.rv[1], x0 = r[0], z0 = r[1], q = o => (end(o).x1 - x0) * vx + (end(o).z1 - z0) * vz; s = q('R') > q('L') ? 'R' : 'L'; } // both off: the foot on the side he travels to goes first
        const go = (s, land, late) => { const e = err(s), a = Math.max(end(s).t1 + .03, end(other(s)).t1 - .02, now + .004, land - clamp(.15 + e * .26, .16, .29)), b = Math.max(land, a + clamp(e * .32, .12, .22)); if (b > land + late) return false; put(s, a, b, w[s]); return true; };
        if (err(s) > (k.idle ? .12 : k.loose ? .10 : .055)) go(s, k.t, k.loose ? .2 : .1) || go(other(s), k.t, .12);
        for (const q of ['R', 'L']) { const e = end(q), dy = wrap(w[q].y - e.y1); if (e.t1 < k.t - .13 && Math.abs(dy) > .30 && err(q) < .16) { const a = Math.max(e.t1 + .01, now + .004, k.t - .16), y1 = e.y1 + dy * .85, bl = .154 * f.k, bx = e.x1 + Math.sin(e.y1) * bl, bz = e.z1 + Math.cos(e.y1) * bl; if (k.t - a > .1) S[q].push({ pivot: 1, t0: a, t1: k.t, bx, bz, y0: e.y1, y1, x1: bx - Math.sin(y1) * bl, z1: bz - Math.cos(y1) * bl, x0: e.x1, z0: e.z1 }); } } // the hips have turned away: turn on the ball
        const o = other(s), room = nx ? nx.t - k.t : .4, w2 = this.spot(f, o, lead, k.t + .12, k.tight), e2 = Math.hypot(w2.x - end(o).x1, w2.z - end(o).z1); if (e2 > (room > .3 ? .12 : .24) && room > .16) { const a = Math.max(end(s).t1 - .01, end(o).t1 + .03, now + .004), b = a + clamp(.13 + e2 * .2, .15, .26); if (b < k.t + Math.max(.26, room - .02)) put(o, a, b, w2); }
      });
    }

    // ==== One step ===============================================================================
    /** Advance to time t. dt is the duel's own step (shorter in slow motion). */
    step(t, dt) {
      const F = this.F; for (const f of F) if (f.until < this.now + .6) this.dirty = true; if (this.dirty) this.replan(); this.now = t;
      for (const f of F) { const r = f.baseAt(t); f.gazeY = F[1 - f.i].pose.p[SB.Rig.I.head * 3 + 1] + .06; f.pos.set(r[0], 0, r[1]); f.vel.set(f.rv[0], 0, f.rv[1]); f.yaw = r[2]; if (f.falling) f.C.step(dt, f.pose); else f.B.solve(f.T, t, dt, f.pose); }
      for (const f of F) { const k = f.pose.knife; tv.set(0, BLADE, 0).applyQuaternion(k.q).add(k.p); if (f.first) { f.tipVel.set(0, 0, 0); f.first = false; } else if (dt > 1e-6) f.tipVel.subVectors(tv, f.tip).divideScalar(dt); f.tip.copy(tv); }
      for (const f of F) { const o = F[1 - f.i], v = Math.hypot(f.tipVel.x - o.vel.x, f.tipVel.y, f.tipVel.z - o.vel.z), P = f.peaks; f.tipV += (v - f.tipV) * (1 - Math.exp(-dt * 90)); P.copyWithin(1, 0); P[0] = v; f.tipPeak = 0; for (let i = 0; i < 8; i++) f.tipPeak = Math.max(f.tipPeak, P[i]); }
      for (const f of F) for (const s of ['R', 'L']) for (const q of f.steps[s]) if (!q.pivot && !q.told && q.t1 <= t) { q.told = 1; if (q.d > .05) this.onEvent({ type: 'step', who: f.i, foot: s, v: clamp(q.d / Math.max(.1, q.t1 - q.t0) / 2.5, .15, 1), p: new THREE.Vector3(q.x1, 0, q.z1) }); }
      for (const m of this.items.slice()) { if (m.type === 'beat' && !m.air && m.at - .035 <= t && !m.plain) { m.air = 1; const f = F[m.a]; if (m.at > t - .1) this.onEvent({ type: 'whoosh', who: m.a, v: clamp(f.tipV / 12, .2, 1.2), p: f.tip.clone() }); } while (m.fired < m.cb.length && m.cb[m.fired].t <= t + 1e-6 && this.items.includes(m)) this.touch(m, m.cb[m.fired++]); }
    }
    touch(m, c) {
      const A = this.F[m.a], D = this.F[m.d], info = Object.assign({ tipV: A.tipV, tipPeak: A.tipPeak, dir: A.tipVel.clone().normalize(), p: A.tip.clone(), reach: 0 }, c.info), g = m.geo;
      if (c.fall) { if (D.C) { D.falling = true; D.C.start(D.pose, D.pose, DT, { wound: D.pose.getP('neck'), dir: new THREE.Vector3(-Math.sin(D.yaw), 0, -Math.cos(D.yaw)), tone: .4, hold: null, yaw: D.yaw }); } this.onEvent({ type: 'fall', who: m.d, p: D.pos.clone(), v: .6 }); return; }
      if (m.type === 'bind' && m.kind === 'clinch') info.p = A.pose.getP('handR').clone(); else if (m.res === 'steel' || m.type === 'bind') { const q = closest(A, D); info.p = q.p; info.reach = Math.max(0, q.d - .012); }
      else if (g && g.L) { const e = A.pose.getP('foreR'), w = A.pose.getP('handR'); info.p = w.clone().lerp(e, .2); info.reach = Math.max(0, segDist(D.pose.getP('handL'), e, w) - .11); }
      else if (g && !m.plain) info.reach = Math.max(0, Math.abs(Math.hypot(A.tip.x - g.X[0], A.tip.y - g.X[1], A.tip.z - g.X[2]) - (BLADE - g.sX)) - .01);
      if (m.type === 'beat') { const J = { steel: 1.6, hand: 1.8, trap: 1.8, shield: 2.4 }[m.res]; if (J) { const k = J * clamp(info.tipPeak / 10, .2, 1.3); A.B.hit(info.p, info.dir.clone().multiplyScalar(-k)); D.B.hit(info.p, info.dir.clone().multiplyScalar(k * (m.res === 'shield' ? 1.5 : 1))); } }
      this.onContact(m.src, info);
    }
  }
  const byT = (a, b) => a.t - b.t, zoneOf = z => ({ shoulder: 'shoulderL', ribs: 'ribsL' }[z] || 'throat'), tv = new THREE.Vector3();
  const segDist = (p, a, b) => { const d = b.clone().sub(a), u = clamp(p.clone().sub(a).dot(d) / d.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(d, u)); };
  /** Nearest points of the two blades. */
  function closest(A, B) { const ax = (f, s) => new THREE.Vector3(0, s, 0).applyQuaternion(f.pose.knife.q).add(f.pose.knife.p), a0 = ax(A, .04), a1 = ax(A, BLADE), b0 = ax(B, .04), b1 = ax(B, BLADE); let best = 9, p = null; for (let i = 0; i <= 24; i++) { const q = a0.clone().lerp(a1, i / 24), d = segDist(q, b0, b1); if (d < best) { best = d; p = q; } } return { d: best, p }; }
  SB.Motion = { create: rigs => new Performer(rigs), Track, fit, ATT, DEF, STYLE };
})();
