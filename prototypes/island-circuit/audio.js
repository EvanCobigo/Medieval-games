// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// All sound, made here from arithmetic: no files. A piston engine built from its firing order, air,
// wheels, impacts, sea, canyon echo, and the musical cues, placed in 3D around the camera.
'use strict';
(function () {
  const tune = IC.tune, clamp = IC.clamp, sat = IC.sat, lerp = IC.lerp, damp = IC.damp, smooth = IC.smooth;
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const RATE = 32000;                    // rate of the pre-made sounds; the browser resamples them
  const TAU = Math.PI * 2, SOUND = 343;  // SOUND: m/s, for Doppler and echo times
  const rnd = IC.rand(90210);            // looks and sound only, never play

  let ac = null, dead = false, muted = false, paused = false, hidden = false;
  let N = null;                          // every node that is kept, by name
  let B = null;                          // pre-made buffers
  let P = null;                          // smoothed parameters

  // ---- A parameter that never clicks -----------------------------------------------------------
  // Every change glides (setTargetAtTime), and a change too small to hear is not sent, so a steady
  // cruise costs almost nothing.
  class Par {
    constructor(param, first, tau) { this.p = param; this.v = first; this.tau = tau; param.value = first; }
    set(v, tau) {
      if (!(typeof v === 'number' && isFinite(v))) return;
      const last = this.v; if (v === last) return;
      if (v !== 0 && Math.abs(v - last) < 0.012 * Math.abs(last) + 1e-5) return;
      this.v = v; this.p.setTargetAtTime(v, ac.currentTime, tau || this.tau);
    }
  }

  // ---- Making sounds from arithmetic -----------------------------------------------------------
  const secs = s => Math.floor(s * RATE);
  /** A mono buffer from samples, scaled so its peak is `peak`. */
  function toBuffer(a, peak, rate) {
    let m = 1e-9; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; }
    const k = (peak || 1) / m, b = ac.createBuffer(1, a.length, rate || RATE), d = b.getChannelData(0);
    for (let i = 0; i < a.length; i++) d[i] = a[i] * k;
    return b;
  }
  /** Folds the tail over the head, so a loop has no seam. */
  function seamless(a, n) {
    const x = a.length - n, out = a.slice(0, n);
    for (let i = 0; i < x; i++) { const k = i / x; out[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); }
    return out;
  }
  function whiteNoise(len) { const n = secs(len), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = rnd() * 2 - 1; return a; }
  function pinkNoise(len) { // Kellet's filter: equal energy in each octave, which is how air sounds
    const n = secs(len), a = new Float32Array(n + 4000); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < a.length; i++) { const w = rnd() * 2 - 1; b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; a[i] = b0 + b1 + b2 + w * 0.1848; }
    return seamless(a, n);
  }
  function brownNoise(len) {
    const n = secs(len), a = new Float32Array(n + 6000); let v = 0;
    for (let i = 0; i < a.length; i++) { v = v * 0.996 + (rnd() * 2 - 1) * 0.1; a[i] = v; }
    return seamless(a, n);
  }
  /** Slow smooth wandering between -1 and 1, looping: `knots` new values a second. */
  function wander(len, knots) {
    const rate = 8000, n = Math.floor(len * rate), k = Math.round(len * knots), v = new Float32Array(k), a = new Float32Array(n);
    for (let i = 0; i < k; i++) v[i] = rnd() * 2 - 1;
    for (let i = 0; i < n; i++) { const x = i / n * k, j = Math.floor(x), f = x - j, s = f * f * (3 - 2 * f); a[i] = lerp(v[j % k], v[(j + 1) % k], s); }
    return toBuffer(a, 1, rate);
  }
  function crashSound() { // a thump, tearing metal, ringing panels, falling glass
    const n = secs(IC.CHEAP ? 1.8 : 3), a = new Float32Array(n);
    let ph = 0; for (let i = 0; i < secs(0.8); i++) { const t = i / RATE; ph += TAU * (32 + 46 * Math.exp(-t * 14)) / RATE; a[i] += Math.sin(ph) * Math.exp(-t * 6) * 1.5; }
    for (let k = 0; k < 16; k++) { // tears: short bursts, dense at first
      const at = secs(0.9 * rnd() * rnd()), d = 0.015 + 0.07 * rnd(), g = (0.9 - 0.5 * k / 16) * (k ? 1 : 1.6), c = 0.15 + 0.6 * rnd(), len = Math.min(n - at, secs(d * 6)); let lp = 0;
      for (let i = 0; i < len; i++) { lp += c * ((rnd() * 2 - 1) - lp); a[at + i] += lp * g * Math.exp(-i / RATE / d); }
    }
    const ring = (f, at, d, g) => { // one damped partial, by rotation: cheap
      const c = Math.cos(TAU * f / RATE), s = Math.sin(TAU * f / RATE), r = Math.exp(-1 / (d * RATE)), len = Math.min(n - at, secs(d * 6)); let x = 0, y = g;
      for (let i = 0; i < len; i++) { const q = (x * c + y * s) * r; y = (y * c - x * s) * r; x = q; a[at + i] += x; }
    };
    for (let k = 0; k < 34; k++) ring(170 + 3600 * Math.pow(rnd(), 1.8), secs(0.55 * rnd() * rnd()), 0.05 + 0.4 * rnd() * rnd(), 0.05 + 0.13 * rnd());
    for (let k = 0; k < 30; k++) ring(2900 + 6500 * rnd(), secs(0.08 + 1.3 * rnd() * rnd()), 0.012 + 0.06 * rnd(), 0.05 + 0.1 * rnd());
    for (let i = 0; i < n; i++) a[i] = Math.tanh(a[i] * 1.3) * Math.min(1, (n - i) / 3000);
    return toBuffer(a, 0.95);
  }
  function splashSound() { // a slap, a wall of water, then drops coming down
    const n = secs(IC.CHEAP ? 1.6 : 2.4), a = new Float32Array(n); let l1 = 0, l2 = 0, ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, c = 0.04 + 0.7 * Math.exp(-t * 3.2), w = rnd() * 2 - 1; l1 += c * (w - l1); l2 += c * (l1 - l2);
      ph += TAU * (38 + 50 * Math.exp(-t * 10)) / RATE;
      a[i] = l2 * (1 - Math.exp(-t * 90)) * Math.exp(-t * 2.1) * 2.2 + Math.sin(ph) * Math.exp(-t * 7);
    }
    for (let k = 0; k < 60; k++) { const at = secs(0.35 + 1.5 * rnd()), f = 500 + 1500 * rnd(), len = Math.min(n - at, secs(0.04)); let p = 0; for (let i = 0; i < len; i++) { p += TAU * f * (1 + i / len * 0.7) / RATE; a[at + i] += Math.sin(p) * Math.exp(-i / RATE * 90) * 0.12; } }
    for (let i = 0; i < 3000; i++) a[n - 1 - i] *= i / 3000;
    return toBuffer(a, 0.95);
  }
  function screechSound() { // rubber gripping: two narrow bands that slide down as the wheel spins up
    const n = secs(0.42), a = new Float32Array(n); let p1 = 0, p2 = 0, j = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n; j += 0.02 * ((rnd() * 2 - 1) - j); const f = 1450 - 620 * t + j * 5200;
      p1 += TAU * f / RATE; p2 += TAU * f * 1.62 / RATE;
      a[i] = (Math.tanh(Math.sin(p1) * 1.6) * 0.5 + Math.sin(p2) * 0.28 + (rnd() * 2 - 1) * 0.3) * Math.min(1, t * 30) * Math.pow(1 - t, 1.6);
    }
    return toBuffer(a, 0.9);
  }
  function thumpSound(f0, f1, len, rattle) { // a leg taking weight, a lock going home
    const n = secs(len), a = new Float32Array(n); let ph = 0, lp = 0;
    for (let i = 0; i < n; i++) { const t = i / RATE, u = i / n; ph += TAU * lerp(f1, f0, Math.exp(-t * 22)) / RATE; lp += 0.35 * ((rnd() * 2 - 1) - lp);
      a[i] = (Math.sin(ph) * Math.exp(-t * 14) + lp * rattle * Math.exp(-t * 34) + lp * rattle * 0.5 * Math.exp(-Math.abs(t - 0.055) * 160)) * Math.min(1, i / 40) * (1 - u); }
    return toBuffer(a, 0.95);
  }
  function surfSound() { // waves arriving one over the other
    const len = IC.CHEAP ? 5 : 12, n = secs(len), a = new Float32Array(n), src = pinkNoise(len), waves = IC.CHEAP ? 2 : 4;
    const env = new Float32Array(n).fill(0.16);
    for (let k = 0; k < waves; k++) { const at = (k + 0.3 * rnd()) / waves * n, w = 0.7 + 0.3 * rnd(), rise = n * 0.09, fall = n * 0.2;
      for (let i = 0; i < n; i++) { const d = (i - at + n) % n; env[i] += w * (d < n * 0.6 ? Math.exp(-d / fall) * (1 - Math.exp(-d / rise * 3)) : 0); } }
    let lp = 0; for (let i = 0; i < n; i++) { const c = 0.08 + 0.5 * sat(env[i]); lp += c * (src[i] - lp); a[i] = lp * env[i]; }
    return toBuffer(a, 0.9);
  }
  function hummed() { // the gate: a soft open chord, every partial a whole number of turns per loop
    const len = 4, n = secs(len), a = new Float32Array(n);
    const parts = [[110, 1], [110.25, 0.8], [165, 0.7], [165.5, 0.5], [220, 0.55], [220.5, 0.4], [330.25, 0.25], [440.75, 0.16], [554.5, 0.07], [660.25, 0.08], [880.5, 0.04]];
    for (const [f, g] of parts) { const o = rnd() * TAU; for (let i = 0; i < n; i++) a[i] += Math.sin(o + TAU * f * i / RATE) * g; }
    for (let i = 0; i < n; i++) a[i] *= 0.8 + 0.2 * Math.sin(TAU * 0.5 * i / RATE);
    return toBuffer(a, 0.9);
  }
  function gullSound() { // three or four falling cries
    const n = secs(2.2), a = new Float32Array(n), cries = 3 + Math.floor(rnd() * 2); let at = 0;
    for (let c = 0; c < cries; c++) {
      const d = secs(0.3 + 0.16 * rnd() - 0.03 * c), top = 1180 + 220 * rnd(); let ph = 0;
      for (let i = 0; i < d && at + i < n; i++) { const u = i / d, f = top * (0.72 + 0.28 * Math.sin(Math.PI * Math.pow(u, 0.45))) * (1 - 0.12 * u); ph += TAU * f / RATE;
        a[at + i] += (Math.sin(ph) + 0.55 * Math.sin(2 * ph) + 0.35 * Math.sin(3 * ph) + 0.12 * Math.sin(4 * ph)) * Math.pow(Math.sin(Math.PI * u), 0.7) * (1 - 0.15 * c) * (0.9 + 0.1 * Math.sin(u * 160)); }
      at += d + secs(0.05 + 0.1 * rnd());
    }
    return toBuffer(a, 0.9);
  }
  function boatSound() { // a slow single-cylinder diesel
    const n = secs(2), a = new Float32Array(n), beats = 14;
    for (let k = 0; k < beats; k++) { const at = Math.floor((k + 0.06 * (rnd() - 0.5)) / beats * n), g = 0.8 + 0.2 * rnd(); let lp = 0;
      for (let i = 0; i < secs(0.12); i++) { const t = i / RATE; lp += 0.12 * ((rnd() * 2 - 1) - lp); a[(at + i + n) % n] += (Math.sin(TAU * 84 * t) * Math.exp(-t * 36) + lp * 1.5 * Math.exp(-t * 60)) * g * Math.min(1, i / 60); } }
    return toBuffer(a, 0.9);
  }
  /** An echo made of decaying noise that loses its high notes as it fades; must be at the context's own rate. */
  function echo(len, decay, bright, early) {
    const r = ac.sampleRate, n = Math.floor(len * r), b = ac.createBuffer(2, n, r);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0, e = 0;
      for (let i = 0; i < n; i++) { const t = i / r; const c = 0.02 + bright * Math.exp(-t * 2.2 / decay); lp += c * ((rnd() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-t / decay) * (1 - Math.exp(-t * early)) * Math.min(1, (n - i) / 2000); e += d[i] * d[i]; }
      const k = 1 / Math.sqrt(Math.max(1e-9, e)); for (let i = 0; i < n; i++) d[i] *= k; // unit energy: wet and dry then compare
    }
    return b;
  }

  // ---- The engine's voice -----------------------------------------------------------------------
  /** Turns one cycle of a waveform into an oscillator wave. */
  function wave(a, partials) {
    const n = a.length, re = new Float32Array(partials + 1), im = new Float32Array(partials + 1); let mean = 0;
    for (let i = 0; i < n; i++) mean += a[i] / n;
    for (let k = 1; k <= partials; k++) { let c = 0, s = 0; for (let i = 0; i < n; i++) { const p = TAU * ((k * i) % n) / n; c += (a[i] - mean) * Math.cos(p); s += (a[i] - mean) * Math.sin(p); } re[k] = c * 2 / n; im[k] = s * 2 / n; }
    const w = ac.createPeriodicWave(re, im, { disableNormalization: true }); w.mean = mean; return w;
  }
  const FIRES = 6; // six cylinders fire in one engine cycle (two turns)
  /** Exhaust pressure through one engine cycle: six pulses, none quite alike, two banks not quite even. */
  function firing(uneven, sharp, ring) {
    const n = 1024, a = new Float32Array(n), R = IC.rand(77);
    for (let c = 0; c < FIRES; c++) {
      const at = (c + (c % 2) * 0.07 + (R() - 0.5) * uneven * 0.12) / FIRES * n, g = 1 + (R() - 0.5) * 2 * uneven;
      for (let i = 0; i < n; i++) { const d = ((i - at) % n + n) % n / n; a[i] += g * (Math.exp(-d * sharp) * (1 - Math.exp(-d * 420)) * (1 + ring * Math.sin(TAU * d * 23)) - 0.18 * Math.exp(-Math.pow((d - 0.1) * 26, 2))); }
    }
    let m = 0; for (let i = 0; i < n; i++) m += a[i] / n;
    let pk = 0; for (let i = 0; i < n; i++) { a[i] -= m; pk = Math.max(pk, Math.abs(a[i])); }
    for (let i = 0; i < n; i++) a[i] /= pk; return a;
  }
  function pulses(count, width, uneven) { // 0..1 openings, for chopping noise in time with the engine
    const n = 1024, a = new Float32Array(n), R = IC.rand(5);
    for (let c = 0; c < count; c++) { const at = c / count * n, g = 1 - uneven * R(); for (let i = 0; i < n; i++) { const d = ((i - at) % n + n) % n / n * count; a[i] = Math.max(a[i], g * Math.exp(-d / width) * Math.min(1, d * 14)); } }
    return a;
  }

  // ---- The graph --------------------------------------------------------------------------------
  const gain = (v) => { const g = ac.createGain(); g.gain.value = v; return g; };
  const filt = (type, f, q, db) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, ac.sampleRate * 0.45); b.Q.value = q || 0.5; if (db) b.gain.value = db; return b; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  function osc(type, detune) { const o = ac.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); if (detune) o.detune.value = detune; o.start(ac.currentTime); return o; }
  function loop(buf, rate, offset) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate || 1; s.start(ac.currentTime, (offset || 0) * buf.duration); return s; }

  /** A place in the world that sound comes from. Positions are given to the browser as seen from the
   *  camera, so the listener stays put and only true relative movement (and its smoothing) is heard. */
  function emitter(ref, rolloff) {
    const p = ac.createPanner(); p.panningModel = IC.CHEAP ? 'equalpower' : 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = ref; p.rolloffFactor = rolloff === undefined ? 1 : rolloff; p.maxDistance = 20000;
    const e = { node: p, dist: 0, near: 1e9, dop: 1, fresh: true, x: null, y: null, z: null };
    if (p.positionX) { e.x = new Par(p.positionX, 0, 0.03); e.y = new Par(p.positionY, 0, 0.03); e.z = new Par(p.positionZ, -ref, 0.03); }
    return e;
  }
  const rel = new THREE.Vector3(), camQ = new THREE.Quaternion(), camP = new THREE.Vector3();
  /** Puts an emitter at a world position and works out its Doppler shift. */
  function place(e, x, y, z, dt) {
    rel.set(num(x, 0) - camP.x, num(y, 0) - camP.y, num(z, 0) - camP.z);
    const d = rel.length(), v = dt > 0 ? (d - e.dist) / dt : 0;
    e.dop = e.fresh || Math.abs(v) > 160 ? 1 : damp(e.dop, SOUND / (SOUND + v), 9, dt); // past 160 m/s the camera has cut, not moved
    e.dist = d; e.fresh = false; rel.applyQuaternion(camQ);
    if (d < 0.05) rel.set(0, 0, -0.05);
    if (e.x) { e.x.set(rel.x); e.y.set(rel.y); e.z.set(rel.z); } else e.node.setPosition(rel.x, rel.y, rel.z);
  }

  function build() {
    const cheap = IC.CHEAP;
    B = {
      white: toBuffer(whiteNoise(cheap ? 1 : 2), 1), pinkA: toBuffer(pinkNoise(cheap ? 2 : 5), 1), pinkB: toBuffer(pinkNoise(cheap ? 2 : 6.3), 1), brown: toBuffer(brownNoise(cheap ? 2 : 5), 1),
      slow: wander(16, 1.5), fast: wander(6, 13),
      crash: crashSound(), splash: splashSound(), screech: screechSound(), touch: thumpSound(150, 46, 0.4, 0.5), clunk: thumpSound(210, 88, 0.22, 1.1), pop: thumpSound(330, 95, 0.12, 0.9),
      surf: surfSound(), hum: hummed(), gull: [gullSound(), gullSound(), gullSound()], boat: boatSound(),
    };
    N = {}; P = {};
    const par = (name, param, first, tau) => { P[name] = new Par(param, first, tau || 0.06); };

    // Out: buses -> master -> gentle compressor -> level trim -> soft ceiling, so nothing can clip.
    N.master = gain(0); par('master', N.master.gain, 0, 0.05);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.22;
    const ceiling = ac.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, y = Math.abs(x); curve[i] = Math.sign(x) * (y < 0.6 ? y : 0.6 + 0.28 * Math.tanh((y - 0.6) / 0.28)); }
    ceiling.curve = curve;
    chain(N.master, comp, gain(0.72), ceiling, ac.destination);
    N.sim = gain(1); par('sim', N.sim.gain, 1, 0.07); N.sim.connect(N.master); // all but the cues; a pause ducks it
    N.engineBus = gain(0); par('volE', N.engineBus.gain, 0, 0.05); N.engineBus.connect(N.sim);
    N.worldBus = gain(0); par('volW', N.worldBus.gain, 0, 0.05); N.worldBus.connect(N.sim);
    N.cueBus = gain(0); par('volC', N.cueBus.gain, 0, 0.05); N.cueBus.connect(N.master);

    // The canopy: everything outside passes through it, open in the chase view, shut in the cockpit.
    N.outE = filt('lowpass', 15000, 0.4); par('canE', N.outE.frequency, Math.min(15000, ac.sampleRate * 0.45), 0.08);
    N.outW = filt('lowpass', 15000, 0.4); par('canW', N.outW.frequency, Math.min(15000, ac.sampleRate * 0.45), 0.08);
    const cgE = gain(1), cgW = gain(1); par('canGE', cgE.gain, 1, 0.08); par('canGW', cgW.gain, 1, 0.08);
    chain(N.outE, cgE, N.engineBus); chain(N.outW, cgW, N.worldBus);

    const white = loop(B.white), pinkA = loop(B.pinkA), pinkB = loop(B.pinkB, 1, 0.4), brown = loop(B.brown);
    const slow = loop(B.slow), fast = loop(B.fast);

    // One number, engine cycles a second, drives every part of the engine, so they stay locked together.
    const cycle = gain(1), rate = ac.createConstantSource(); rate.offset.value = 0; rate.start(ac.currentTime); par('cycle', rate.offset, 0, 0.045); rate.connect(cycle);
    const lope = gain(0); par('lope', lope.gain, 0, 0.1); fast.connect(lope); lope.connect(cycle);
    const drive = (o, times) => { o.frequency.value = 0; if (times === 1) cycle.connect(o.frequency); else { const g = gain(times); cycle.connect(g); g.connect(o.frequency); } return o; };

    // Under power: hard even pulses, pushed into soft clipping, brighter with load.
    const loadWave = wave(firing(0.16, 26, 0.5), 96), coastWave = wave(firing(0.55, 40, 0.9), 72);
    const loadG = gain(0); par('load', loadG.gain, 0, 0.06);
    drive(osc(loadWave), 1).connect(loadG); drive(osc(loadWave, 7), 1).connect(loadG);
    const shaper = ac.createWaveShaper(), sc = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; sc[i] = Math.tanh(2.1 * x + 0.35 * x * x) / 1.02; } shaper.curve = sc;
    N.bright = filt('lowpass', 900, 0.6); par('bright', N.bright.frequency, 900, 0.07);
    N.exhaust = gain(1); // everything that leaves the pipe
    chain(loadG, shaper, filt('peaking', 170, 0.9, 5), filt('peaking', 430, 1.3, 4), filt('peaking', 1250, 1.1, 3), N.bright, N.exhaust);
    // Throttle shut: thin, uneven, burbling.
    const coastG = gain(0); par('coast', coastG.gain, 0, 0.09);
    drive(osc(coastWave, -4), 1).connect(coastG); drive(osc(coastWave, 5), 1).connect(coastG);
    chain(coastG, filt('peaking', 240, 1.4, 6), filt('lowpass', 1300, 0.5), N.exhaust);
    // The bark: noise let through in time with each firing.
    const barkWave = wave(pulses(FIRES, 0.3, 0.3), 60), bark = gain(barkWave.mean), barkG = gain(0); par('bark', barkG.gain, 0, 0.06);
    drive(osc(barkWave), 1).connect(bark.gain);
    N.barkTone = filt('bandpass', 600, 0.45); par('barkF', N.barkTone.frequency, 600, 0.08);
    white.connect(N.barkTone); chain(N.barkTone, bark, barkG, N.exhaust);
    // Propeller: a blade tone and air chopped by each blade.
    N.nose = gain(1);
    const blades = Math.max(2, Math.round(tune.snd_blades)), bre = new Float32Array(15), bim = new Float32Array(15);
    for (let k = 1; k < 15; k++) bim[k] = Math.pow(k, -0.95) * (k % 2 ? 1 : 0.8);
    const bladeWave = ac.createPeriodicWave(bre, bim), propG = gain(0); par('prop', propG.gain, 0, 0.07);
    drive(osc(bladeWave, 11), 2 * blades).connect(propG); chain(propG, filt('lowpass', 1900, 0.5), N.nose);
    const chopWave = wave(pulses(1, 0.22, 0), 24), chop = gain(chopWave.mean), chopG = gain(0); par('chop', chopG.gain, 0, 0.07);
    drive(osc(chopWave), 2 * blades).connect(chop.gain); chain(pinkB, filt('bandpass', 420, 0.5), chop, chopG, N.nose);
    // Gears and valves, always there; and the scream when a dive drives the propeller past its limit.
    const mechG = gain(0); par('mech', mechG.gain, 0, 0.08); drive(osc('triangle'), 31).connect(mechG); mechG.connect(N.nose);
    const whineG = gain(0); par('whine', whineG.gain, 0, 0.18); drive(osc('sawtooth', 9), 22).connect(whineG); drive(osc('sawtooth', -9), 22).connect(whineG); chain(whineG, filt('bandpass', 1150, 1.6), N.nose);
    // Starter motor, only heard while cranking.
    const crankG = gain(0); par('crank', crankG.gain, 0, 0.04); const crankO = osc('sawtooth'); crankO.frequency.value = 0; par('crankF', crankO.frequency, 0, 0.08); chain(crankO, crankG, filt('bandpass', 850, 0.8), N.nose);

    N.eExhaust = emitter(9); N.eNose = emitter(9);
    const exL = gain(1), noL = gain(1); par('exL', exL.gain, 1, 0.1); par('noL', noL.gain, 1, 0.1);
    chain(N.exhaust, exL, N.eExhaust.node, N.outE); chain(N.nose, noL, N.eNose.node, N.outE);
    // In the cockpit the engine also comes through the frame: low, wide, from everywhere.
    const cabin = filt('lowpass', 130, 0.7), cabinG = gain(0); par('cabin', cabinG.gain, 0, 0.1);
    N.exhaust.connect(cabin); const cabN = gain(0.9); par('cabN', cabN.gain, 0, 0.1); chain(brown, cabN, cabin); chain(cabin, cabinG, N.engineBus);

    // Canyon echo: a long tail, and one clear return off each wall.
    N.send = gain(0); par('send', N.send.gain, 0, 0.25); N.exhaust.connect(N.send); N.nose.connect(N.send);
    const conv = ac.createConvolver(); conv.normalize = false; conv.buffer = echo(cheap ? 0.8 : 2.8, cheap ? 0.3 : 0.75, 0.5, 45);
    chain(N.send, filt('highpass', 140, 0.5), conv, N.outE);
    N.fxSend = gain(0); par('fxSend', N.fxSend.gain, 0.1, 0.25); N.fxSend.connect(conv);
    const slap = side => {
      const d = ac.createDelay(2.5), g = gain(0), k = side ? 'R' : 'L'; d.delayTime.value = 0.5; par('slapT' + k, d.delayTime, 0.5, 0.35); par('slapG' + k, g.gain, 0, 0.3);
      N.exhaust.connect(d); const f = chain(d, filt('lowpass', 1500, 0.5), filt('highpass', 160, 0.5), g);
      if (ac.createStereoPanner) { const s = ac.createStereoPanner(); s.pan.value = side ? 0.85 : -0.85; chain(f, s, N.outE); } else f.connect(N.outE);
    }; slap(0); slap(1);

    // Air over the camera: two different noises left and right, so it is wide.
    const merge = ac.createChannelMerger(2); pinkA.connect(merge, 0, 0); pinkB.connect(merge, 0, 1);
    N.windF = filt('lowpass', 500, 0.5); par('windF', N.windF.frequency, 500, 0.1); const windG = gain(0); par('wind', windG.gain, 0, 0.1);
    chain(merge, filt('highpass', 90, 0.5), N.windF, windG, N.worldBus);
    // Each wingtip has its own rush, placed where the tip is.
    const tip = (src, k) => { const f = filt('bandpass', 900, 0.8), g = gain(0); par('tipF' + k, f.frequency, 900, 0.1); par('tip' + k, g.gain, 0, 0.09); N['eTip' + k] = emitter(6); chain(src, f, g, N['eTip' + k].node, N.outW); };
    tip(pinkA, 'L'); tip(pinkB, 'R');
    // Stall shudder: low noise, beaten about.
    const flut = gain(0.55), flutA = gain(0.45), bufG = gain(0); fast.connect(flutA); flutA.connect(flut.gain); par('buffet', bufG.gain, 0, 0.07); chain(brown, filt('lowpass', 95, 1.1), flut, bufG, N.worldBus);
    const band = (src, name, f, q, out, tau) => { const b = filt('bandpass', f, q), g = gain(0); par(name, g.gain, 0, tau || 0.1); chain(src, b, g, out); return b; };
    N.slipF = band(pinkB, 'slip', 520, 1.4, N.outW, 0.16); par('slipF', N.slipF.frequency, 520, 0.12);
    band(pinkA, 'flapAir', 240, 0.8, N.outW);
    const legs = gain(0.7), legsA = gain(0.3); fast.connect(legsA); legsA.connect(legs.gain); chain(pinkB, legs); band(legs, 'gearAir', 150, 1, N.outW);
    band(white, 'hiss', 5200, 0.6, N.worldBus, 0.5); // inside cloud: fine drops on the skin
    // Canyon wind: two narrow notes that rise and fall.
    const howl = gain(0.55), howlA = gain(0.45), howlG = gain(0); slow.connect(howlA); howlA.connect(howl.gain); par('howl', howlG.gain, 0, 0.5); chain(pinkA, howl);
    const h1 = filt('bandpass', 310, 9), h2 = filt('bandpass', 468, 11), h1w = gain(38), h2w = gain(60); slow.connect(h1w); h1w.connect(h1.frequency); slow.connect(h2w); h2w.connect(h2.frequency);
    howl.connect(h1); howl.connect(h2); h1.connect(howlG); h2.connect(howlG); howlG.connect(N.outW);

    // Wheels.
    N.rollF = filt('lowpass', 150, 0.8); par('rollF', N.rollF.frequency, 150, 0.1); const rollG = gain(0); par('roll', rollG.gain, 0, 0.07); chain(brown, N.rollF, rollG, N.worldBus);
    band(white, 'gravel', 1700, 0.6, N.outW, 0.08);
    band(white, 'skid', 1180, 9, N.outW, 0.05); band(white, 'skid2', 1910, 11, N.outW, 0.05);
    band(white, 'squeal', 2350, 34, N.outW, 0.08);

    // Motors and the horn, inside the aircraft.
    const motor = (name, f) => { const o = osc('sawtooth'), o2 = osc('triangle', 14), g = gain(0); o.frequency.value = f; o2.frequency.value = f * 3; par(name, g.gain, 0, 0.05); par(name + 'F', o.frequency, f, 0.12); o.connect(g); o2.connect(g); chain(g, filt('bandpass', f * 3.2, 0.9), N.worldBus); };
    motor('gearM', 205); motor('flapM', 330);
    const reed = ac.createPeriodicWave(new Float32Array(9), new Float32Array([0, 0.7, 0.55, 0.85, 0.5, 0.35, 0.3, 0.16, 0.1]));
    const horn = osc(reed), hornG = gain(0), puls = gain(0.62), pulsA = gain(0.38), pulsO = osc('sine'); horn.frequency.value = 415; pulsO.frequency.value = 6.2; pulsO.connect(pulsA); pulsA.connect(puls.gain);
    par('horn', hornG.gain, 0, 0.035); par('hornF', horn.frequency, 415, 0.1); chain(horn, filt('bandpass', 1050, 0.7), puls, hornG, N.worldBus);

    // Things out in the world.
    N.eSurf = emitter(60, 0.5); N.surfF = filt('lowpass', 3000, 0.4); par('surfF', N.surfF.frequency, 3000, 0.3); const surfG = gain(0); par('surf', surfG.gain, 0, 0.4); chain(loop(B.surf), N.surfF, surfG, N.eSurf.node, N.outW);
    N.gates = [0, 1].map(i => { const e = emitter(70), s = loop(B.hum, 1, i * 0.37), f = filt('lowpass', 2500, 0.4), g = gain(0); par('gate' + i, g.gain, 0, 0.18); par('gateF' + i, f.frequency, 2500, 0.2); par('gateR' + i, s.playbackRate, 1, 0.06); chain(s, f, g, e.node, N.outW); e.id = -1; e.clear = 1; e.want = 1; return e; });
    N.eGull = emitter(45); N.eGull.node.connect(N.outW); N.eGull.node.connect(N.fxSend);
    N.eBoat = emitter(25); { const s = loop(B.boat), g = gain(0); par('boat', g.gain, 0, 0.3); par('boatR', s.playbackRate, 1, 0.08); chain(s, filt('lowpass', 1400, 0.4), g, N.eBoat.node, N.outW); }
    N.ePlane = emitter(11); N.ePlane.node.connect(N.outW); N.ePlane.node.connect(N.fxSend); // one-off sounds of the aircraft

    // Cues have a small warm room of their own.
    N.room = ac.createConvolver(); N.room.normalize = false; N.room.buffer = echo(cheap ? 0.6 : 1.7, cheap ? 0.2 : 0.42, 0.4, 70); chain(N.room, gain(0.3), N.cueBus);
    N.cueWave = ac.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.34, 0.16, 0.05, 0.03, 0.012]));
  }

  // ---- One-off sounds ---------------------------------------------------------------------------
  let waiting = 0; // one-offs asked for while the browser still holds the sound back
  function canPlay() { if (!N) return false; if (ac.state === 'suspended' && !ac.startRendering) return ++waiting < 6; waiting = 0; return true; }
  function shot(buf, out, vol, rate, delay) {
    if (!(vol > 0.001)) return;
    const s = ac.createBufferSource(), g = gain(0), t = ac.currentTime + (delay || 0); s.buffer = buf; s.playbackRate.value = rate || 1; g.gain.setValueAtTime(vol, ac.currentTime); s.connect(g); g.connect(out); s.start(t);
  }
  /** One warm note: two slightly apart voices, a soft start, a filter that closes as it rings away. */
  function note(freq, delay, vol, hold, fade) {
    const t = ac.currentTime + delay, g = gain(0), f = filt('lowpass', 3000, 0.4), end = t + hold + fade * 7;
    g.gain.setValueAtTime(0, ac.currentTime); g.gain.setTargetAtTime(vol, t, 0.012); g.gain.setTargetAtTime(0, t + hold, fade);
    f.frequency.setValueAtTime(Math.min(freq * 6, ac.sampleRate * 0.4), t); f.frequency.setTargetAtTime(freq * 1.6, t + 0.02, 0.35);
    for (const c of [-4, 5]) { const o = ac.createOscillator(); o.setPeriodicWave(N.cueWave); o.frequency.value = freq; o.detune.value = c; o.connect(f); o.start(t); o.stop(end); }
    f.connect(g); g.connect(N.cueBus); g.connect(N.room);
  }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // a major pentatonic: any two of these agree
  const hz = semis => 293.66 * Math.pow(2, semis / 12);   // from D4
  let climb = 0;                                         // gates passed so far, as last seen: the chord climbs with it
  const lastAt = {};
  /** The same event may be reported twice (by the rules and by watching the aircraft): play it once. */
  function once(key, gap) { const t = ac.currentTime; if (lastAt[key] !== undefined && t - lastAt[key] < gap && t >= lastAt[key]) return false; lastAt[key] = t; return true; }

  /** Plays a one-off by name. amount (0..1, optional) sets how hard: by default it is taken from the flight. */
  function play(name, amount) {
    if (!canPlay()) return;
    const v = tune.snd_cue, k = typeof amount === 'number' && isFinite(amount) ? sat(amount) : -1;
    switch (name) {
      case 'gate': { const i = clamp(climb, 0, 7); note(hz(SCALE[i]), 0, v * 0.8, 0.12, 0.42); note(hz(SCALE[i + 2]), 0.1, v * 0.85, 0.18, 0.6); note(hz(SCALE[i] - 12), 0, v * 0.45, 0.2, 0.5); break; }
      case 'medal': [0, 4, 7, 12].forEach((s, i) => note(hz(s), i * 0.13, v * 0.7, 0.15, 0.5)); [-12, 0, 4, 7, 16].forEach((s, i) => note(hz(s), 0.58 + i * 0.018, v * 0.5, 1.1, 0.9)); break;
      case 'fail': note(hz(3), 0, v * 0.65, 0.3, 0.4); note(hz(0), 0.34, v * 0.65, 0.3, 0.45); note(hz(-5), 0.72, v * 0.7, 0.7, 0.8); note(hz(-17), 0.72, v * 0.5, 0.7, 0.8); break;
      case 'miss': note(hz(-3), 0, v * 0.6, 0.1, 0.2); note(hz(-7), 0.16, v * 0.6, 0.16, 0.3); break;
      case 'click': shot(B.pop, N.cueBus, v * 0.55, 2.4); break;
      case 'crash': if (once('impact', 1)) { const g = tune.snd_crash * (k < 0 ? 1 : 0.4 + 0.6 * k); shot(B.crash, N.ePlane.node, g, 0.95 + 0.1 * rnd()); shot(B.touch, N.worldBus, g * 0.7, 0.7); } break;
      case 'splash': if (once('impact', 1)) { const g = tune.snd_crash * (k < 0 ? 1 : 0.4 + 0.6 * k); shot(B.splash, N.ePlane.node, g * 1.1, 1); shot(B.touch, N.worldBus, g * 0.6, 0.6); } break;
      case 'touchdown': if (once('touch', 0.25)) { const h = k < 0 ? sat(0.15 + sinkSeen / 5) : k; shot(B.touch, N.worldBus, tune.snd_tyre * (0.3 + 0.8 * h), 1.15 - 0.35 * h); if (h > 0.25) shot(B.clunk, N.worldBus, tune.snd_tyre * 0.5 * h, 0.8, 0.03); play('screech', k < 0 ? -1 : k); } break;
      case 'screech': if (once('screech', 0.2)) { const h = k < 0 ? sat(0.2 + sinkSeen / 4) * smooth(8, 45, speedSeen) : k; shot(B.screech, N.ePlane.node, tune.snd_tyre * 0.7 * h, 1.12 - 0.2 * h + 0.08 * rnd()); } break;
      case 'gear': if (once('gear', 0.2)) { shot(B.clunk, N.worldBus, 0.3, 1.5); } break;   // the lever; the motor follows the legs by itself
      case 'flaps': if (once('flaps', 0.2)) { shot(B.clunk, N.worldBus, 0.2, 1.9); } break;
      case 'scrape': if (once('scrape', 0.35)) { shot(B.crash, N.ePlane.node, tune.snd_crash * 0.35, 1.5); } break;
    }
  }

  // ---- Listening to the land ----------------------------------------------------------------------
  // Heights are looked up a few at a time: each frame checks one direction, so the cost stays flat.
  const DIRS = 12, shore = new Float32Array(DIRS), cliff = new Float32Array(DIRS), OUT = [70, 190, 380];
  let dirAt = 0, coast = 0, cliffs = 0, coastX = 0, coastZ = 0, listenT = 0, listenAt = 0, enclosed = 0, enclosedWant = 0, cloud = 0, cloudWant = 0;
  const wall = [0, 0]; // m to the wall on the left and on the right; 0 for none
  const right = new THREE.Vector3(), probe = new THREE.Vector3();
  const height = (x, z) => num(IC.World.height(x, z), -60);
  function lookOneWay() {
    const a = dirAt / DIRS * TAU, cx = Math.cos(a), cz = Math.sin(a); let last = height(camP.x, camP.z), hitAt = 0, top = Math.max(0, last);
    for (let i = 0; i < OUT.length; i++) { const h = height(camP.x + cx * OUT[i], camP.z + cz * OUT[i]); if (!hitAt && (h > 0) !== (last > 0)) hitAt = OUT[i]; if (h > top) top = h; last = h; }
    shore[dirAt] = hitAt ? 1 / (1 + hitAt / 160) : 0; cliff[dirAt] = hitAt ? smooth(35, 110, top) : 0;
    dirAt = (dirAt + 1) % DIRS;
    if (dirAt === 0) { let x = 0, z = 0, m = 0, c = 0; for (let i = 0; i < DIRS; i++) { const b = i / DIRS * TAU; x += Math.cos(b) * shore[i]; z += Math.sin(b) * shore[i]; m = Math.max(m, shore[i]); c = Math.max(c, cliff[i]); } coast = m; cliffs = c; const l = Math.hypot(x, z) || 1; coastX = x / l; coastZ = z / l; }
  }
  function findWall(side) { // how far, level with the camera, until the land is higher
    right.set(1, 0, 0).applyQuaternion(probeQ).setY(0); const l = right.length(); if (l < 0.05) return; right.multiplyScalar((side ? 1 : -1) / l);
    let d = 0; for (let i = 1; i <= 9; i++) { const r = i * 40; if (height(camP.x + right.x * r, camP.z + right.z * r) > camP.y + 4) { d = r - 20; break; } }
    wall[side] = d;
  }
  const probeQ = new THREE.Quaternion();
  function listen(target) { // about six times a second, one job each time round
    const W = IC.World, job = listenAt++ % 3;
    if (job === 0) { enclosedWant = W.enclosure ? sat(num(W.enclosure(camP), 0)) : 0; cloudWant = IC.Sky && IC.Sky.cloudAt ? sat(num(IC.Sky.cloudAt(camP), 0)) : 0; }
    else findWall(job - 1);
    for (let i = 0; i < 2; i++) { const e = N.gates[i]; if (e.id >= 0 && e.dist < 2500 && (i === cur || job === 1) && W.lineOfSight) e.want = sat(num(W.lineOfSight(camP, IC.gates[e.id].pos), 1)); }
  }

  // ---- Every drawn frame -------------------------------------------------------------------------
  let acc = 0, clockWas = 0, load = 0, running = 0, startT = -1, sceneWas = '', cur = 0, gullT = 4, popT = 1, sinkSeen = 0, speedSeen = 0, wasGround = true, wasCrashed = false, gearWas = -1, flapWas = -1, gearMove = 0, flapMove = 0, hornOn = false, coughs = 0, timeWas = 0;
  const v = new THREE.Vector3(), fwd = new THREE.Vector3(), at = new THREE.Vector3(), q = new THREE.Quaternion();
  const put = (e, x, y, z, dt) => { v.set(x, y, z).applyQuaternion(q).add(at); place(e, v.x, v.y, v.z, dt); };

  function volumes() {
    if (!N) return; const s = IC.settings, loud = x => Math.pow(sat(num(x, 0.8)), 1.4); // a slider should feel even to the ear
    P.master.set(muted || hidden ? 0 : loud(s.volMaster) * num(tune.volume, 0.8) * 1.35);
    P.volE.set(loud(s.volEngine)); P.volW.set(loud(s.volWorld)); P.volC.set(loud(s.volCues)); P.sim.set(paused ? 0 : 1);
  }

  /** Follows the flight and the camera. Creates nothing; it only moves levels that already exist. */
  function update(dt, S, fl, camera, view) {
    dt = num(dt, 0); climb = S ? num(S.gate, 0) : 0;
    if (!N || !camera || !(dt > 0)) return;
    if (ac.state === 'suspended' && !ac.startRendering) return; // its clock stands still: changes would pile up
    const heard = ac.currentTime - clockWas; clockWas = ac.currentTime; // on a stall the frame time is clamped, the sound is not
    acc += heard > dt + 0.12 ? heard : dt; if (acc < 0.014) return; dt = Math.min(acc, 1.5); acc = 0; // very high frame rates gain nothing by more
    volumes(); if (paused) return;

    camP.copy(camera.position); camQ.copy(camera.quaternion).invert(); probeQ.copy(camera.quaternion);
    if (!isFinite(camP.x + camP.y + camP.z + camQ.w)) return;
    const inside = view === 'cockpit', t = tune;
    const cut = Math.min(ac.sampleRate * 0.45, 15000);
    P.canE.set(inside ? t.snd_canopy_cut : cut); P.canW.set(inside ? t.snd_canopy_cut * 1.5 : cut);
    P.canGE.set(inside ? t.snd_canopy_level : 1); P.canGW.set(inside ? t.snd_canopy_level * 0.8 : 1);

    if (fl && fl.air && fl.pos) aircraft(dt, S || {}, fl, inside, t);
    if (IC.World && IC.World.height) world(dt, S || {}, inside, t);
  }

  function aircraft(dt, S, fl, inside, t) {
    const g = IC.Plane && IC.Plane.group; // the drawn aircraft sits between two steps; use it so nothing jitters
    if (g && isFinite(g.position.x) && g.position.distanceToSquared(fl.pos) < 400) { at.copy(g.position); q.copy(g.quaternion); } else { at.copy(fl.pos); q.copy(fl.quat); }
    if (!isFinite(at.x + at.y + at.z + q.w)) return;
    put(N.eNose, 0, 0, -2.4, dt); put(N.eExhaust, 0.45, -0.45, -1.3, dt); put(N.eTipL, -5, -0.2, 0.2, dt); put(N.eTipR, 5, -0.2, 0.2, dt); place(N.ePlane, at.x, at.y, at.z, dt);

    const air = fl.air, surf = fl.surf || {}, crashed = !!fl.crashed, ground = !!fl.onGround;
    const ias = Math.max(0, num(air.ias, 0)), rpm = Math.max(0, num(air.rpm, 0)), throttle = sat(num(surf.throttle, 0));
    const speed = fl.vel ? Math.hypot(num(fl.vel.x, 0), num(fl.vel.z, 0)) : 0; speedSeen = speed;
    const wind = ias / Math.max(10, t.snd_wind_ref), press = Math.min(3, wind * wind); // air pressure on the skin, 1 at the reference speed

    // Starting up: a crank, a few coughs, then it catches. Opening the throttle hurries it.
    const scene = window.game && window.game.scene || 'play', fresh = num(S.time, 0) < 0.5;
    if ((scene === 'play' && sceneWas !== 'play' && sceneWas !== 'pause' && sceneWas !== 'settings' && fresh) || (scene === 'play' && timeWas > 1 && fresh) || sceneWas === '') { startT = 0; coughs = 0; }
    sceneWas = scene; timeWas = num(S.time, 0);
    let alive = crashed ? 0 : 1, shake = 0, crank = 0;
    if (startT >= 0 && !crashed) {
      if (!ground) startT = -1;
      else {
        startT += dt * (1 + throttle * 1.5); const c = startT;
        crank = smooth(0, 0.12, c) * (1 - smooth(0.75, 1, c)); alive = smooth(0.7, 1.35, c); shake = 1 - smooth(1, 2.4, c);
        while (coughs < 3 && c > 0.34 + coughs * 0.2) { shot(B.pop, N.exhaust, 0.55 + coughs * 0.2, 0.62 + 0.1 * coughs); coughs++; }
        if (c > 2.5) startT = -1;
      }
    }
    P.crank.set(crank * 0.22); P.crankF.set(150 + 60 * crank * (0.7 + 0.3 * Math.sin(startT * 26)));
    running = damp(running, alive, crashed ? 25 : 7, dt);

    // Revs. The Doppler shift is folded in, and only means anything from outside.
    const full = Math.max(500, t.snd_rpm_max), n = rpm / full, dop = inside ? 1 : clamp(N.eExhaust.dop, 0.75, 1.3);
    const cyc = clamp(rpm, 260, full * 1.5) / 120 * dop * (1 - 0.35 * (1 - running) + 0.18 * shake * running);
    load = damp(load, throttle * sat(0.4 + n), 9, dt);
    const idle = 1 - smooth(0.33, 0.6, n);
    P.cycle.set(cyc); P.lope.set(cyc * (t.snd_lope * idle + 0.004 + 0.06 * shake));
    const body = running * (0.55 + 0.45 * smooth(0.25, 0.95, n));
    P.load.set(t.snd_engine * body * Math.pow(load, 0.7) * 0.55);
    P.coast.set(t.snd_overrun * (1 + 0.8 * idle) * body * (1 - 0.85 * smooth(0.1, 0.55, load)));
    P.bright.set(Math.min(cut0(), 450 + 1300 * n + 4600 * load * load));
    P.bark.set(t.snd_exhaust * running * (0.12 + 0.85 * load + 0.4 * idle) * (0.4 + 0.6 * n)); P.barkF.set(260 + 500 * n + 700 * load);
    const bite = running * n * n; // the propeller's own noise grows with tip speed
    P.prop.set(t.snd_prop * bite * (0.2 + 0.35 * load)); P.chop.set(t.snd_prop * bite * (0.5 + 0.9 * load));
    P.mech.set(0.012 * running * n);
    const dive = Math.max(smooth(1.0, 1.14, n), 0.75 * smooth(1.15, 1.6, wind) * smooth(0.5, 0.95, n));
    P.whine.set(t.snd_whine * running * dive);

    // From behind the pipe is louder, from ahead the propeller; in the cockpit the engine is in front.
    fwd.set(0, 0, -1).applyQuaternion(q); v.copy(camP).sub(at); const l = v.length(), behind = l > 1 ? -v.dot(fwd) / l : 0;
    P.exL.set(inside ? 0.8 : 0.95 + 0.2 * behind); P.noL.set(inside ? 1 : 0.8 - 0.3 * behind);
    P.cabin.set(inside ? t.snd_cabin * 1.5 : 0); P.cabN.set(inside ? 0.12 * running + 0.35 * press * (1 - running * 0.3) : 0);

    // Throttle shut at high revs: now and then a pop in the pipe.
    popT -= dt; if (popT < 0) { popT = 0.12 + 0.7 * rnd(); if (load < 0.12 && n > 0.62 && running > 0.8) shot(B.pop, N.exhaust, 0.2 + 0.35 * rnd(), 0.7 + 0.5 * rnd()); }

    // Air.
    const still = crashed ? 0 : 1, gLoad = sat(Math.abs(num(air.g, 1) - 1) / 4), airy = num(air.stall, 0);
    P.wind.set(still * t.snd_wind * press * (inside ? 0.6 : 0.75)); P.windF.set(260 + 1150 * Math.min(1.7, wind) * (inside ? 0.65 : 1));
    const tipG = still * t.snd_wind * (0.35 * press + 0.8 * gLoad * Math.min(1, press * 1.5)); P.tipL.set(tipG); P.tipR.set(tipG); P.tipFL.set(600 + 700 * wind); P.tipFR.set(640 + 730 * wind);
    const shudder = sat(num(air.buffet, 0)); P.buffet.set(still * t.snd_buffet * Math.pow(shudder, 1.3) * smooth(6, 25, ias) * 1.6);
    const beta = Math.abs(num(air.beta, 0)), slip = ias > 12 ? smooth(0.03, 0.3, Math.max(beta > 1.6 ? beta * Math.PI / 180 : beta, num(gustOf(fl, dt), 0))) : 0; // sideslip and sudden gusts
    P.slip.set(still * 0.5 * slip * Math.min(1.4, press + 0.15)); P.slipF.set(360 + 520 * slip + 220 * wind);
    P.flapAir.set(still * 0.5 * sat(num(surf.flaps, 0)) * press); P.gearAir.set(still * 0.75 * sat(num(surf.gear, 0)) * press);

    // The horn: a reed that starts before the stall, with a small gap so it does not chatter.
    const on = !crashed && !ground && ias > 8 && airy > (hornOn ? t.snd_stall - 0.08 : t.snd_stall); hornOn = on;
    P.horn.set(on ? t.snd_horn * (0.7 + 0.3 * sat(airy)) : 0); P.hornF.set(400 + 60 * sat(airy));

    // Motors follow the moving parts themselves, so they stop when the legs do.
    const gear = num(surf.gear, 1), flaps = num(surf.flaps, 0);
    if (gearWas < 0) { gearWas = gear; flapWas = flaps; }
    const gm = Math.abs(gear - gearWas) > 1e-5 && !crashed, fm = Math.abs(flaps - flapWas) > 1e-5 && !crashed;
    if (gm && Math.abs(gear - gearWas) < 0.5) { if ((gear >= 0.999 && gearWas < 0.999) || (gear <= 0.001 && gearWas > 0.001)) { shot(B.clunk, N.worldBus, 0.55, 0.9); shot(B.clunk, N.worldBus, 0.4, 0.75, 0.11); gearMove = 0; } else gearMove = 0.12; }
    if (fm && Math.abs(flaps - flapWas) < 0.5) flapMove = 0.12;
    gearWas = gear; flapWas = flaps; gearMove = Math.max(0, gearMove - dt); flapMove = Math.max(0, flapMove - dt);
    P.gearM.set(gearMove > 0 ? t.snd_motor : 0); P.gearMF.set(gearMove > 0 ? 205 + 12 * gear : 120); P.flapM.set(flapMove > 0 ? t.snd_motor * 0.6 : 0); P.flapMF.set(flapMove > 0 ? 330 : 210);

    // Wheels.
    if (ground && !wasGround && !crashed) play('touchdown'); wasGround = ground;
    sinkSeen = ground ? damp(sinkSeen, 0, 6, dt) : Math.max(damp(sinkSeen, 0, 4, dt), -num(air.vs, 0));
    if (crashed && !wasCrashed) play(at.y < 4 && IC.World && IC.World.height && num(IC.World.height(at.x, at.z), 0) < 0.5 ? 'splash' : 'crash'); wasCrashed = crashed;
    const R = IC.RUNWAY, paved = at.x > R.x0 - 60 && at.x < R.x1 + 60 && Math.abs(at.z - R.z) < R.width / 2;
    const roll = ground && !crashed ? Math.min(1.3, speed / 40) : 0; let skid = 0;
    if (ground && fl.wheels) for (let i = 0; i < fl.wheels.length; i++) { const w = fl.wheels[i]; if (w && w.on) skid = Math.max(skid, sat(num(w.slip, 0))); }
    P.roll.set(t.snd_roll * Math.pow(roll, 0.8) * (paved ? 0.7 : 1.35)); P.rollF.set((paved ? 110 : 190) + 130 * roll);
    P.gravel.set(t.snd_roll * roll * (paved ? 0.03 : 0.2));
    const sk = t.snd_tyre * smooth(0.25, 0.9, skid) * smooth(3, 22, speed) * (paved ? 1 : 0.25) * (roll > 0 ? 1 : 0); P.skid.set(sk * 1.3); P.skid2.set(sk * 0.8);
    P.squeal.set(roll > 0 ? 0.5 * t.snd_tyre * sat(num(surf.brake, 0)) * smooth(0.8, 5, speed) * (1 - smooth(9, 24, speed)) : 0);
  }
  const cut0 = () => Math.min(ac.sampleRate * 0.45, 9000);
  const gustWas = new THREE.Vector3(); let gust = 0;
  function gustOf(fl, dt) { // how sharply the wind has just changed, as if it were an angle
    if (!fl.wind) return 0; const d = Math.hypot(num(fl.wind.x, 0) - gustWas.x, num(fl.wind.y, 0) - gustWas.y, num(fl.wind.z, 0) - gustWas.z); gustWas.set(num(fl.wind.x, 0), num(fl.wind.y, 0), num(fl.wind.z, 0));
    gust = Math.max(damp(gust, 0, 2.5, dt), Math.min(0.25, d / Math.max(dt, 0.005) * 0.012)); return gust;
  }

  function world(dt, S, inside, t) {
    // The next gate hums. When it is passed, its voice stays with it and falls away behind.
    const next = num(S.gate, 0), gates = IC.gates; const id = next < gates.length && window.game && window.game.scene !== 'title' ? next : -1;
    if (N.gates[cur].id !== id) { cur = 1 - cur; const e = N.gates[cur]; e.id = id; e.fresh = true; e.want = e.clear = 1; }
    listenT -= dt; if (listenT <= 0) { listenT = 1 / 18; listen(); }
    for (let i = 0; i < 2; i++) {
      const e = N.gates[i]; if (e.id < 0) { P['gate' + i].set(0); continue; }
      const p = gates[e.id].pos; place(e, p.x, p.y, p.z, dt); e.clear = damp(e.clear, e.want, 5, dt);
      P['gate' + i].set(t.snd_gate * lerp(0.2, 1, e.clear) * (i === cur ? 1 : 0.7) * (1 - smooth(1500, 2600, e.dist)));
      P['gateF' + i].set(lerp(320, 4200, e.clear * e.clear) * (0.45 + 0.55 * (1 - smooth(200, 1600, e.dist)))); P['gateR' + i].set(clamp(e.dop, 0.7, 1.4));
    }
    // Shore: from the side the water's edge is on, dulled and thinned by height.
    lookOneWay(); const up = Math.max(0, camP.y), low = 1 - smooth(30, 320, up);
    place(N.eSurf, camP.x + coastX * 70, Math.min(camP.y, camP.y * 0.5), camP.z + coastZ * 70, dt);
    P.surf.set(t.snd_surf * coast * low); P.surfF.set(500 + 5200 * (1 - smooth(10, 260, up)));
    // Gulls, now and then, where there are cliffs by the sea.
    gullT -= dt; if (gullT < 0) { gullT = 3.5 + 7 * rnd(); if (cliffs > 0.25 && low > 0.05) { const a = rnd() * TAU, r = 40 + 60 * rnd(); place(N.eGull, camP.x + coastX * 50 + Math.cos(a) * r, camP.y + 10 + 25 * rnd(), camP.z + coastZ * 50 + Math.sin(a) * r, 0); shot(B.gull[Math.floor(rnd() * 3) % 3], N.eGull.node, t.snd_gulls * cliffs, 0.92 + 0.18 * rnd()); } }
    // The nearest boat, if the scenery offers any.
    const boats = IC.Scenery && IC.Scenery.boats; let near = null, best = 700 * 700;
    if (boats && boats.length) for (let i = 0; i < boats.length; i++) { const p = boats[i] && (boats[i].position || boats[i].pos || boats[i]); if (!p || !isFinite(p.x + p.z)) continue; const d = (p.x - camP.x) * (p.x - camP.x) + (p.z - camP.z) * (p.z - camP.z); if (d < best) { best = d; near = p; } }
    if (near) { if (near !== boatWas) N.eBoat.fresh = true; place(N.eBoat, near.x, num(near.y, 1), near.z, dt); P.boatR.set(clamp(N.eBoat.dop, 0.75, 1.35)); } boatWas = near; P.boat.set(near ? 0.45 : 0);
    // Between walls: echo, single returns timed by how far each wall is, and wind that howls.
    enclosed = damp(enclosed, enclosedWant, 2, dt); cloud = damp(cloud, cloudWant, 2.5, dt);
    P.send.set(enclosed < 0.02 ? 0 : t.snd_reverb * 0.5 * enclosed); P.fxSend.set(0.06 + 0.5 * t.snd_reverb * enclosed);
    for (let i = 0; i < 2; i++) { const d = wall[i], k = i ? 'R' : 'L'; P['slapG' + k].set(d ? t.snd_slap * smooth(0.05, 0.5, enclosed) * 0.6 / (1 + d / 110) : 0); if (d) P['slapT' + k].set(clamp(2 * d / SOUND, 0.05, 2.4)); }
    P.howl.set(t.snd_canyon * 3 * enclosed * (inside ? 0.6 : 1)); P.hiss.set(0.07 * cloud);
  }
  let boatWas = null;

  // ---- Switching on, pausing, muting -------------------------------------------------------------
  /** Starts the sound. Call it from a key press or a click, as often as you like. */
  function start() {
    if (dead) return;
    try {
      if (!ac) {
        const A = window.AudioContext || window.webkitAudioContext;
        ac = window.GAME_AUDIO || (A ? new A({ latencyHint: 'interactive' }) : null);
        if (!ac) { dead = true; return; }
        build(); volumes();
      }
      if (ac.state !== 'running' && ac.state !== 'closed' && ac.resume) { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (err) { dead = true; N = null; console.warn('Sound is off: ' + (err && err.message || err)); } // a game without sound still plays
  }
  /** Ducks the engine and the world to silence while a menu is open; cues still sound. */
  function setPaused(p) { paused = !!p; volumes(); }
  function setMuted(m) { muted = !!m; volumes(); }
  IC.onSettings(volumes);
  window.addEventListener('tune', volumes); // the tweak panel moved a value
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; volumes(); }); // frames stop in a hidden tab; the engine must not drone on

  IC.Audio = { start, update, play, setPaused, setMuted };
})();
