// PROTOTYPE - NOT FOR PRODUCTION
// Sound, all of it made here: steel, shield, cloth, feet and breath in a stone room.
// SB.Sound.play(event, rate): rate is how fast time runs (1 = normal), so slow motion sounds slow.
'use strict';
window.SB = window.SB || {};
(() => {
  let audio = null, muted = false, drone = null;
  let s = 9; // this file's own chance, apart from the fight's rng()
  const nz = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 2147483648 - 1; };
  const vr = () => (nz() + 1) / 2, vrr = (a, b) => a + (b - a) * vr();
  function start() {
    if (!audio) {
      const ac = window.GAME_AUDIO || new (window.AudioContext || window.webkitAudioContext)();
      const out = ac.createGain(), room = ac.createGain(), con = ac.createConvolver(), n = ac.sampleRate * 2.2 | 0, ir = ac.createBuffer(2, n, ac.sampleRate), ns = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c); let lp = 0;
        for (let i = 0; i < n; i++) { const k = i / n; lp += (nz() - lp) * (0.75 - 0.6 * k); d[i] = lp * Math.pow(1 - k, 3.4) * 0.6; } // the tail loses its treble, as stone rooms do
        for (const [ms, a] of [[17, 0.5], [29, 0.36], [43, 0.3], [71, 0.2]]) d[(ms + c * 3) * ac.sampleRate / 1000 | 0] += a;
      }
      { const d = ns.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = nz(); }
      con.buffer = ir; room.gain.value = 0.3; room.connect(con).connect(out);
      const dry = ac.createGain(); dry.connect(out); dry.connect(room);
      out.gain.value = muted ? 0 : tune.volume; out.connect(ac.destination); audio = { ac, out, bus: dry, ns };
    }
    if (audio.ac.state === 'suspended') audio.ac.resume();
  }
  let rate = 1, at0 = 0; // set per event: pitch and length follow time
  function env(v, dur, at = 0.002) { const g = audio.ac.createGain(), t = audio.ac.currentTime + at0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(audio.bus); return g; }
  function osc(type, f0, f1, dur, v, at) { const o = audio.ac.createOscillator(), t = audio.ac.currentTime + at0, k = Math.sqrt(rate); dur /= k; o.type = type; o.frequency.setValueAtTime(f0 * k, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * k), t + dur); o.connect(env(v, dur, at)); o.start(t); o.stop(t + dur + 0.02); }
  function noise(type, f0, f1, q, dur, v, at) { const n = audio.ac.createBufferSource(), f = audio.ac.createBiquadFilter(), t = audio.ac.currentTime + at0, k = Math.sqrt(rate); dur /= k; n.buffer = audio.ns; n.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0 * k, t); f.frequency.exponentialRampToValueAtTime(f1 * k, t + dur); n.connect(f).connect(env(v, dur, at)); n.start(t, vr() * 0.8); n.stop(t + dur + 0.02); }
  function endDrone() { if (!drone || !audio) return; const t = audio.ac.currentTime; drone.g.gain.cancelScheduledValues(t); drone.g.gain.setTargetAtTime(0.0001, t, 0.05); drone.o.forEach(o => o.stop(t + 0.4)); drone = null; }
  function startDrone(k) {
    endDrone(); const ac = audio.ac, t = ac.currentTime, g = ac.createGain(), up = 1.1 / k;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.17, t + 0.6 / k); g.connect(audio.bus);
    const o = [[58, 74], [87.4, 131], [233, 470]].map(([a, b], i) => { const q = ac.createOscillator(), h = ac.createGain(); q.type = i === 2 ? 'sine' : 'sawtooth'; q.frequency.setValueAtTime(a, t); q.frequency.linearRampToValueAtTime(b, t + up); h.gain.value = i === 2 ? 0.16 : 0.34; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = i === 2 ? 1200 : 420; q.connect(f).connect(h).connect(g); q.start(t); return q; });
    drone = { g, o };
  }
  // Steel: the partials of a short clamped bar, slightly apart on the two blades, over a hard click.
  function steel(v) {
    const b = vrr(1750, 2500);
    [[1, 0.09, 0.42], [2.76, 0.07, 0.3], [5.4, 0.035, 0.16], [1.012, 0.05, 0.38]].forEach(([m, a, d]) => osc('sine', b * m, b * m * 0.992, d * (0.6 + 0.6 * v), a * v));
    noise('highpass', 6200, 3600, 0.7, 0.03, 0.26 * v, 0.0008); noise('bandpass', 3100, 1700, 2.2, 0.06, 0.16 * v, 0.001);
  }
  SB.Sound = {
    start, get muted() { return muted; },
    mute(m) { muted = m; if (audio) audio.out.gain.setTargetAtTime(m ? 0 : tune.volume, audio.ac.currentTime, 0.02); },
    stop: endDrone,
    play(e, k = 1) {
      if (!audio || muted) return;
      rate = Math.min(1, Math.max(0.25, k)); at0 = 0;
      const v = e.v === undefined ? 0.6 : e.v;
      switch (e.type) {
        case 'whoosh': noise('bandpass', 700, 2600, 0.9, 0.13, 0.05 + 0.07 * v, 0.045); break;
        case 'clash': steel(v); break;
        case 'bounce': osc('sine', 190, 58, 0.16, 0.4 * v); osc('sawtooth', 560, 1300, 0.1, 0.035 * v); noise('bandpass', 2300, 600, 2.4, 0.15, 0.15 * v); break;
        case 'slap': noise('bandpass', 1300, 420, 1.1, 0.06, 0.32 * v + 0.1, 0.001); osc('sine', 150, 70, 0.07, 0.24); break;
        case 'grind': noise('bandpass', 3900, 5400, 6, (e.dur || 0.4) * Math.sqrt(rate), 0.11, 0.05); noise('bandpass', 2300, 3000, 9, (e.dur || 0.4) * Math.sqrt(rate), 0.08, 0.08); break;
        case 'step': noise('lowpass', 520, 130, 0.8, 0.07, 0.16 * v + 0.03, 0.003); noise('bandpass', 2600, 1500, 0.7, 0.09, 0.025 * v, 0.02); break;
        case 'stagger': osc('sine', 115, 42, 0.25, 0.32); noise('lowpass', 600, 160, 0.7, 0.16, 0.2); break;
        case 'slow': startDrone(rate); break;
        case 'slowEnd': endDrone(); break;
        case 'fall': osc('sine', 82, 34, 0.3, 0.5 * v); noise('lowpass', 420, 90, 0.7, 0.24, 0.4 * v, 0.004); break;
        case 'break':
          osc('sine', e.last ? 95 : 125, 32, e.last ? 1.3 : 0.45, 0.6); noise('highpass', 3200, 1500, 0.6, 0.22, 0.3);
          for (let i = 0, n = e.last ? 10 : 6; i < n; i++) { at0 = vrr(0.03, 0.45); const f = vrr(1500, 5200); osc('triangle', f, f * 0.97, 0.12, 0.045); } // the pieces landing
          at0 = 0; if (e.last) { osc('sine', 392, 390, 3.2, 0.08, 0.01); osc('sine', 589, 586, 2.6, 0.045, 0.01); }
          break;
        case 'reset': endDrone(); break;
      }
    },
  };
  addEventListener('tune', () => SB.Sound.mute(muted));
})();
