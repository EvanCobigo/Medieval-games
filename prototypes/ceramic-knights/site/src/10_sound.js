// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 10 sound: every sound is synthesized with WebAudio, nothing is loaded
// ============================================================================
// Ceramic rings in inharmonic partials; armour hits are a clack with a short
// ring and a body thump; shattering is a spray of high pings; padding is a
// dull thud. Sound is off until the person turns it on (a click is needed to
// start audio in a browser anyway). Events are panned by their place on screen.
class Sound {
  constructor(app) { this.app = app; this.ctx = null; this.on = false; this.lastTink = 0; this.slow = 1; }
  enable(on) {
    this.on = on;
    if (on && !this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { this.on = false; return false; }
      const c = this.ctx = new AC();
      this.out = c.createGain(); this.out.gain.value = 1.3;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.out.connect(comp); comp.connect(c.destination);
      // open-air lists: a short, low reverb
      this.verb = c.createConvolver(); this.verb.buffer = this.impulse(1.5, 2.8);
      this.wet = c.createGain(); this.wet.gain.value = 0.22; this.verb.connect(this.wet); this.wet.connect(this.out);
      this.musicBus = c.createGain(); this.musicBus.gain.value = 0.5; this.musicBus.connect(this.out); this.musicBus.connect(this.verb);
      const n = c.sampleRate; this.noiseBuf = c.createBuffer(1, n, n);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (on && !this.band) { this.band = new Band(this); this.murmur(); }
    if (this.ctx) (on ? this.ctx.resume() : this.ctx.suspend()).catch(() => {});
    return true;
  }
  impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 300 ? i / 300 : 1); }
    return b;
  }
  get ok() { return this.on && this.ctx && this.ctx.state === 'running'; }
  // pan and level from where the sound happens on screen
  place(p) {
    if (!p) return { pan: 0, gain: 1 };
    const cam = this.app.cam, v = p.clone().project(cam);
    const dist = cam.position.distanceTo(p);
    return { pan: clamp(v.x * 0.8, -0.9, 0.9), gain: clamp(4 / Math.max(2, dist), 0.35, 1.3) };
  }
  bus(at) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    g.gain.value = at.gain;
    if (p) { p.pan.value = at.pan; g.connect(p); p.connect(this.out); p.connect(this.verb); } else { g.connect(this.out); g.connect(this.verb); }
    return g;
  }
  ping(dst, t, f, a, d) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = f * this.slow; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d / this.slow);
    o.connect(g); g.connect(dst); o.start(t); o.stop(t + d / this.slow + 0.05);
  }
  burst(dst, t, dur, type, f, Q, a, f1 = null) {
    const c = this.ctx, s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = this.slow;
    flt.type = type; flt.frequency.setValueAtTime(f * this.slow, t); flt.Q.value = Q;
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1 * this.slow, t + dur / this.slow);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / this.slow);
    s.connect(flt); flt.connect(g); g.connect(dst); s.start(t, Math.random() * 0.5); s.stop(t + dur / this.slow + 0.05);
  }
  thump(dst, t, f, a, d) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f * 1.6 * this.slow, t); o.frequency.exponentialRampToValueAtTime(f * this.slow, t + 0.04);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d / this.slow);
    o.connect(g); g.connect(dst); o.start(t); o.stop(t + d / this.slow + 0.05);
  }
  // fired clay ringing: inharmonic partials
  ring(dst, t, f0, a, d) {
    const R = [1, 1.47, 2.31, 3.52, 4.86, 6.4], A = [1, 0.7, 0.5, 0.32, 0.2, 0.12];
    R.forEach((r, i) => this.ping(dst, t + i * 0.0007, f0 * r * (1 + rr(-0.01, 0.01)), a * A[i], d * (1 - i * 0.12)));
  }
  // --- events ---------------------------------------------------------------------
  clash(power, outcome, p) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(p));
    const f0 = rr(1500, 2100);
    this.burst(b, t, 0.035, 'bandpass', 4200, 0.9, 0.5 * power);
    this.ring(b, t, f0, 0.16 + 0.1 * power, 0.5 + 0.45 * power);
    this.ring(b, t + 0.002, f0 * rr(1.06, 1.12), 0.08, 0.35);
    if (outcome === 'bind') this.burst(b, t + 0.03, 0.45, 'bandpass', 2600, 3, 0.08, 1400);   // blades grinding
  }
  hit(info, p) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(p));
    const pw = clamp(info.power, 0.4, 1.6);
    if (info.kind === 'foot') { this.thump(b, t, 80, 0.7, 0.2); this.burst(b, t, 0.08, 'lowpass', 900, 0.7, 0.4); return; }
    if (info.armored && !(info.piece && pieceBase(info.piece) === 'cuisse')) {
      this.burst(b, t, 0.06, 'bandpass', rr(1800, 2600), 1.2, 0.7 * pw);
      this.thump(b, t, 110, 0.5 * pw, 0.16);
      this.ring(b, t, rr(800, 1150), 0.09 * pw, 0.22);
    } else {
      this.burst(b, t, 0.12, 'lowpass', 700, 0.8, 0.6 * pw);
      this.thump(b, t, 72, 0.65 * pw, 0.2);
      if (info.gap) this.burst(b, t + 0.01, 0.2, 'bandpass', 900, 2, 0.2, 400);
      if (info.impale) { this.thump(b, t + 0.03, 55, 0.8 * pw, 0.3); this.burst(b, t + 0.02, 0.28, 'lowpass', 420, 1.2, 0.5 * pw); }
    }
  }
  shatter(pad, p) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(p));
    if (pad) { this.burst(b, t, 0.25, 'bandpass', 1200, 1.2, 0.5, 500); this.thump(b, t, 90, 0.5, 0.18); return; }
    this.burst(b, t, 0.14, 'bandpass', 1500, 0.7, 0.9);
    this.thump(b, t, 95, 0.6, 0.2);
    for (let i = 0; i < 16; i++) { const dt = Math.pow(rnd(), 1.8) * 0.4; this.ping(b, t + dt, rr(2400, 6500), 0.06 * (1 - dt * 1.6), rr(0.05, 0.16)); }
  }
  tink(imp) {
    if (!this.ok) return; const now = this.ctx.currentTime; if (now - this.lastTink < 0.04) return; this.lastTink = now;
    const b = this.bus({ pan: rr(-0.5, 0.5), gain: 0.5 });
    this.ping(b, now, rr(3000, 6000), clamp(0.02 * imp, 0.01, 0.06), rr(0.04, 0.1));
  }
  swoosh(act, f) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(f.swordW.tip));
    const thrust = act.name === 'thrust';
    const dur = thrust ? 0.18 : clamp((act.ts || 0.35) / Math.max(0.6, f.ts), 0.2, 0.5);
    const c = this.ctx, s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = this.slow; flt.type = 'bandpass'; flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(350 * this.slow, t); flt.frequency.exponentialRampToValueAtTime((thrust ? 900 : 1500) * this.slow, t + dur * 0.6 / this.slow); flt.frequency.exponentialRampToValueAtTime(500 * this.slow, t + dur / this.slow);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(thrust ? 0.12 : 0.22, t + dur * 0.6 / this.slow); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / this.slow);
    s.connect(flt); flt.connect(g); g.connect(b); s.start(t, Math.random() * 0.5); s.stop(t + dur / this.slow + 0.05);
  }
  step(dist, f) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(f.root));
    this.burst(b, t, 0.07, 'lowpass', 380, 0.7, 0.12 + 0.1 * Math.min(1, dist));
    this.burst(b, t + 0.01, 0.05, 'bandpass', 2400, 1, 0.025);
  }
  // a low horn opens the bout, a bell closes it
  horn() {
    if (!this.ok) return; const c = this.ctx, t = c.currentTime, b = this.bus({ pan: 0, gain: 0.5 });
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900; flt.connect(b);
    [146.8, 147.6, 220.0].forEach((fq, i) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = fq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(i === 2 ? 0.05 : 0.08, t + 0.2); g.gain.setValueAtTime(i === 2 ? 0.05 : 0.08, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(g); g.connect(flt); o.start(t); o.stop(t + 1.9);
    });
  }
  // --- the yard: gold, shards, the crowd ------------------------------------------------------------
  mend() { if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus({ pan: 0, gain: 0.7 }); [523, 659, 784, 1047, 1319].forEach((f, i) => this.ping(b, t + i * 0.07, f, 0.09, 1.1)); this.burst(b, t, 0.5, 'bandpass', 3200, 2, 0.12, 700); }
  recall(dur) { if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus({ pan: 0, gain: 0.7 }); for (let i = 0; i < 18; i++) { const u = i / 18; this.ping(b, t + dur * Math.sqrt(u), 1200 + 3200 * u + Math.random() * 500, 0.02 + 0.03 * u, 0.12); } this.burst(b, t, dur, 'bandpass', 300, 2, 0.16, 2400); }
  // a bed of voices that swells with the crowd's heat (setHeat, each frame)
  murmur() {
    const c = this.ctx, g = this.crowdGain = c.createGain(); g.gain.value = 0;
    for (const [f, q, a] of [[420, 0.8, 1], [950, 1.1, 0.55], [2100, 1.4, 0.2]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = 0.7 + Math.random() * 0.3; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = a; l.frequency.value = 0.3 + Math.random() * 0.9; lg.gain.value = a * 0.35; l.connect(lg); lg.connect(v.gain); s.connect(b); b.connect(v); v.connect(g); s.start(0, Math.random()); l.start(); }
    g.connect(this.out);
  }
  setHeat(h, fighting) { if (!this.ctx || !this.crowdGain) return; this.crowdGain.gain.setTargetAtTime(this.on ? 0.012 + 0.11 * h * h : 0, this.ctx.currentTime, 0.25); if (this.band) this.band.update(this.ok && this.app.S.music, h, fighting); }
  // voices through two vowel formants: 'ooh' falls, 'gasp' is breath, 'roar' climbs and claps
  crowd(kind, level = 1) {
    if (!this.ok) return; const now = this.ctx.currentTime; if (kind !== 'roar' && now - (this.lastCrowd || -9) < 1.6) return; this.lastCrowd = now;
    const c = this.ctx, roar = kind === 'roar', dur = roar ? 2.8 : kind === 'ooh' ? 1.0 : 0.6, n = roar ? 16 : 10, bus = c.createGain(); bus.gain.value = 0.5 * level; bus.connect(this.out); bus.connect(this.verb);
    if (kind === 'gasp') { this.burst(bus, now, 0.45, 'bandpass', 1300, 0.8, 0.4, 2600); return; }
    const F = (roar ? [760, 1250] : [420, 820]).map((f) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 3.2; b.connect(bus); return b; });
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), g = c.createGain(), f0 = (i % 3 ? 130 : 235) * (0.8 + Math.random() * 0.6), t = now + Math.random() * 0.16; o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (roar ? 1.45 : 1.18), t + dur * 0.25); o.frequency.linearRampToValueAtTime(f0 * (roar ? 1.1 : 0.72), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055, t + 0.12); g.gain.setValueAtTime(0.055, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); F.forEach((b) => g.connect(b)); o.start(t); o.stop(t + dur + 0.05);
    }
    this.burst(bus, now, dur, 'bandpass', 900, 0.6, roar ? 0.35 : 0.14, 600);
    if (roar) for (let i = 0; i < 70; i++) this.burst(bus, now + 0.25 + Math.random() * 3.2, 0.03, 'bandpass', 1100 + Math.random() * 1200, 1.4, 0.12 + Math.random() * 0.12);
  }
  // horns over the yard: a short call for a bout, a full one for the crown
  fanfare(big) {
    if (!this.ok) return; const c = this.ctx, t0 = c.currentTime + 0.15, b = this.bus({ pan: 0, gain: 0.6 }), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(b);
    const seq = big ? [[0, 0.2, 293.7], [0.22, 0.2, 293.7], [0.44, 0.5, 440], [1.0, 0.22, 392], [1.24, 0.22, 440], [1.5, 1.8, 587.3]] : [[0, 0.16, 293.7], [0.18, 0.16, 370], [0.36, 0.9, 440]];
    for (const [d, L, f] of seq) for (const [m, a] of [[1, 0.075], [1.004, 0.05], [0.5, 0.06], [big ? 1.4983 : 1.2599, 0.035]]) { const o = c.createOscillator(), g = c.createGain(), t = t0 + d; o.type = 'sawtooth'; o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.04); g.gain.setValueAtTime(a * 0.8, t + L * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + L); o.connect(g); g.connect(lp); o.start(t); o.stop(t + L + 0.05); }
  }
  bell() {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus({ pan: 0, gain: 0.6 });
    [[0.5, 0.5, 4], [1, 0.35, 3], [1.19, 0.25, 2.4], [1.5, 0.18, 2], [2.0, 0.14, 1.6], [2.74, 0.08, 1.1]].forEach(([r, a, d]) => this.ping(b, t, 196 * r, a * 0.4, d));
  }
}

// The band: drone, frame drum, plucked strings and a reed, in D dorian. Layers join as the heat rises.
class Band {
  constructor(S) {
    this.S = S; this.i = 0; this.at = 0; this.n = 4; const c = S.ctx;
    this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(S.musicBus);
    const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.connect(this.g);
    for (const [f, a] of [[73.42, 0.11], [73.7, 0.08], [110, 0.06], [146.8, 0.035]]) { const o = c.createOscillator(), v = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; v.gain.value = a; o.connect(v); v.connect(lp); o.start(); }
  }
  note(k) { const D = [0, 2, 3, 5, 7, 9, 10]; return 293.66 * Math.pow(2, (D[((k % 7) + 7) % 7] + 12 * Math.floor(k / 7)) / 12); }
  drum(t, a, low) { const S = this.S; S.thump.call({ ctx: S.ctx, slow: 1 }, this.g, t, low ? 62 : 118, a, low ? 0.32 : 0.14); S.burst.call({ ctx: S.ctx, slow: 1, noiseBuf: S.noiseBuf }, this.g, t, low ? 0.05 : 0.08, 'bandpass', low ? 500 : 1700, 0.9, a * 0.35); }
  pluck(t, f, a) { const c = this.S.ctx; for (const [m, k, d] of [[1, 1, 0.9], [2, 0.4, 0.5], [3.01, 0.2, 0.25]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.g); o.start(t); o.stop(t + d + 0.05); } }
  reed(t, f, L, a) { const c = this.S.ctx, o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain(); o.type = 'square'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.05); v.frequency.value = 5.6; vg.gain.value = f * 0.008; v.connect(vg); vg.connect(o.frequency); b.type = 'bandpass'; b.frequency.value = f * 2.6; b.Q.value = 1.1; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.05); g.gain.setValueAtTime(a, t + L * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + L); o.connect(b); b.connect(g); g.connect(this.g); o.start(t); v.start(t); o.stop(t + L + 0.05); v.stop(t + L + 0.05); }
  update(on, h, fighting) {
    const c = this.S.ctx, now = c.currentTime; this.g.gain.setTargetAtTime(on ? 0.75 : 0, now, 0.4); this.lp.frequency.setTargetAtTime(240 + 900 * h, now, 0.5);
    if (!on) { this.at = 0; return; } if (this.at < now) this.at = now + 0.05;
    // twelve eighths to the bar, felt in four
    while (this.at < now + 0.3) {
      const s = this.i % 12, bar = Math.floor(this.i / 12), t = this.at, k = fighting ? 1 : 0.55, R = Math.random;
      if (s === 0 || (s === 6 && h > 0.2) || (s === 10 && h > 0.5)) this.drum(t, 0.5 * k, true);
      if ((s === 3 || s === 9) && h > 0.16) this.drum(t, 0.24 * k, false); if (h > 0.45 && s % 3 === 2) this.drum(t, 0.1 + 0.12 * R(), false);
      if (s % 3 === 0 || R() < 0.25 + 0.4 * h) { const home = [0, 0, 3, 4][bar % 4]; this.n = clamp(this.n + Math.floor(R() * 3) - 1 + (this.n > 6 ? -1 : this.n < 0 ? 1 : 0), -3, 9); this.pluck(t, this.note(s % 6 === 0 ? home : this.n), 0.07 + 0.05 * h); }
      if (h > 0.38 && s % 6 === 0 && bar % 4 < 3) this.reed(t, this.note(this.n) * (h > 0.75 ? 2 : 1), R() < 0.5 ? 0.62 : 0.36, 0.03 + 0.05 * h);
      this.i++; this.at += 0.198 - 0.032 * h;
    }
  }
}
