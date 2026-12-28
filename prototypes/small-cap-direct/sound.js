// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is one headline, one decision and two taps a better loop, with real sound?
// Date: 2026-12-28
// Plays the sounds in assets/sounds.js: a different take, speed and loudness each time, one big sound at a time, and a room that you can hear working.
// It starts on the first touch, and knows nothing about the market beyond "there was a crash".
'use strict';
window.Sound = (() => {
  const v = k => CONFIG[k].value, db = d => 10 ** (d / 20), any = Math.random; // only colours sound, never the game
  // name: [loudness in dB, how much the speed may differ, how much the loudness may differ in dB, least seconds between two]
  const KIND = {
    tap: [0, .05, 1.5, .05], no: [-3, .03, 1, .25], buy: [2, .04, 1, .2], gain: [4, .04, 1, .3], loss: [2, .04, 1, .3], undo: [-1, .04, 1, .25], month: [-8, .06, 2, 2.5], news: [-1, .04, 1, 2], warn: [3, .02, .5, 3], year: [4, .03, .5, 3],
    goal: [6, 0, 0, 5], clap: [0, 0, 0, 5], crash: [8, 0, 0, 10], hire: [1, .03, .5, 1.5], place: [3, .04, 1, .5], drawer: [-3, .04, 1, .5], type: [-14, .08, 3, .08], phone: [-8, 0, 1, 25], step: [-14, .07, 2.5, .22], clock: [-15, .01, 1, .9], end: [5, 0, 0, 10],
  };
  const BED = { bed_room: -24, bed_street: -22, bed_tense: -18 }, DUCK = { goal: 5, end: 5, year: 5, warn: 5, crash: 12 }, RANK = ['end', 'crash', 'goal', 'warn', 'year', 'news', 'month'];
  let ac = null, out = null, beds = null, muted = false, storm = false, ready = false; const takes = {}, bag = {}, last = {}, loops = {}, people = {}, log = [];

  function start() {
    try {
      if (!ac) {
        ac = window.GAME_AUDIO || new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = muted ? 0 : v('volume') * db(4); const lid = ac.createDynamicsCompressor(); lid.threshold.value = -4; lid.ratio.value = 12; lid.attack.value = 0.002; lid.release.value = 0.15; lid.knee.value = 2;
        out.connect(lid); lid.connect(ac.destination); beds = ac.createGain(); beds.connect(out); load();
      }
      if (ac.state !== 'running') ac.resume(); // iOS also says 'interrupted', after a call
    } catch (e) { ac = null; }
  }
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }, decode = b => new Promise((ok, no) => { const p = ac.decodeAudioData(b, ok, no); if (p && p.then) p.then(ok, no); });
  /** Small sounds first, so the first tap is not the last to be heard. */
  async function load() {
    while (!window.SOUNDS) await new Promise(r => setTimeout(r, 100)); const names = Object.keys(SOUNDS).sort((a, b) => (a in BED) - (b in BED));
    for (const n of names) { const got = []; await Promise.all(SOUNDS[n].map(async ([gain, code], k) => { try { const b = await decode(bytes(code)), d = b.getChannelData(0); let i = 0; if (!(n in BED)) while (i < d.length && Math.abs(d[i]) < 0.004) i++; got[k] = { b, gain, from: i / b.sampleRate }; } catch (e) { /* one lost take is not worth a silent game */ } })); takes[n] = got.filter(Boolean); } // a sound can be asked for only once all its takes are in
    window.SOUNDS = null; ready = true; // the text is no longer needed
  }
  /** Plays one take of a sound, never the same one twice running. more: { after, soft (0..1), side (-1..1) } */
  function play(name, more = {}) {
    const l = takes[name], k = KIND[name]; if (!ac || muted || !k || !l || !l.length || ac.state !== 'running') return false; const now = ac.currentTime + (more.after || 0); if (now - (last[name] ?? -99) < (more.gap ?? k[3])) return false; last[name] = now;
    if (!bag[name] || !bag[name].length) { const was = bag[name] ? bag[name].was : -1; bag[name] = l.map((_, i) => i).sort(() => any() - 0.5); if (l.length > 1 && bag[name][0] === was) bag[name].push(bag[name].shift()); } const i = bag[name].shift(); bag[name].was = i;
    const t = l[i], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = t.b; s.playbackRate.value = 1 + (any() * 2 - 1) * k[1]; g.gain.value = t.gain * db(k[0] + (any() * 2 - 1) * k[2]) * (more.soft ?? 1); s.connect(g);
    if (more.side && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = more.side; g.connect(p); p.connect(out); } else g.connect(out);
    s.start(now, t.from); if (DUCK[name]) duck(DUCK[name], now, name === 'crash' ? 3 : 1.2); log.push({ name, take: i + 1, at: now }); if (log.length > 500) log.shift(); return true;
  }
  function duck(d, at, len) { const g = beds.gain; g.cancelScheduledValues(at); g.setTargetAtTime(db(-d), at, 0.08); g.setTargetAtTime(1, at + len, 0.8); }
  /** The one big sound of a month, out of everything that happened. */
  function big(list, more = {}) {
    const n = RANK.find(q => list.includes(q)); if (!n) return; if (n === 'crash' && beds) { duck(26, ac.currentTime, 0.35); play('crash', { after: 0.35 }); if (more.phone) play('phone', { after: 1.4, gap: 0 }); return; } // the street goes quiet first
    play(n); if (n === 'goal' && more.staff) play('clap', { after: 0.9 }); if (n === 'end' && more.won) play('clap', { after: 0.7 });
  }
  /** Keeps a loop going by fading one play of it into the next, so there is no seam to hear. */
  function loop(name) {
    const t = takes[name] && takes[name][0]; if (!t) return; const L = loops[name] = loops[name] || { next: 0, g: null }, now = ac.currentTime, X = 2, want = name === 'bed_tense' ? storm : true, d = BED[name] - (name === 'bed_street' && storm ? 4 : 0);
    if (!L.g) { L.g = ac.createGain(); L.g.gain.value = 0; L.g.connect(beds); } if (L.want !== want + ':' + d) { L.want = want + ':' + d; L.g.gain.cancelScheduledValues(now); L.g.gain.setTargetAtTime(want ? db(d) : 0, now, (name === 'bed_tense' && !want ? 8 : 2.5) / 3); L.off = want ? Infinity : now + 24; }
    if (now > L.off || now < L.next - 1) return; const at = Math.max(now + 0.05, L.next), s = ac.createBufferSource(), g = ac.createGain(), n = t.b.duration; s.buffer = t.b; g.gain.setValueAtTime(0, at);
    for (let q = 1; q <= 8; q++) { g.gain.linearRampToValueAtTime(t.gain * Math.sin(q / 8 * Math.PI / 2), at + X * q / 8); } g.gain.setValueAtTime(t.gain, at + n - X); for (let q = 1; q <= 8; q++) g.gain.linearRampToValueAtTime(t.gain * Math.cos(q / 8 * Math.PI / 2), at + n - X + X * q / 8);
    s.connect(g); g.connect(L.g); s.start(at); L.next = at + n - X;
  }
  /** Every frame. o: { crash: a storm is on, office: the office is on screen and moving, people, eye: { x, z, across, yaw } } */
  function update(dt, o) {
    if (!ac || ac.state !== 'running') return; storm = o.crash; for (const n in BED) loop(n); if (!o.office || muted) return; if (storm) play('clock', { gap: 1 }); let typing = 0;
    for (const a of o.people) {
      if (!a.on || a.outside || a.delay > 0) continue; const q = people[a.id] = people[a.id] || { foot: 0, keys: 0, next: 0, pose: '' }, dx = a.x - o.eye.x, dz = a.z - o.eye.z, far = Math.hypot(dx, dz), soft = Math.min(1, 9 / o.eye.across) * Math.min(1, 3.5 / Math.max(1, far)); // closer to the camera is louder
      const more = { soft, side: Math.max(-0.7, Math.min(0.7, (dx * Math.cos(o.eye.yaw) - dz * Math.sin(o.eye.yaw)) / Math.max(4, o.eye.across) * 1.4)) }, foot = Math.floor(a.stride / Math.PI), pose = a.arrived && a.act ? a.act.pose : '';
      if (foot !== q.foot) { q.foot = foot; play('step', more); } if (pose === 'phone' && q.pose !== 'phone') play('phone', { ...more, gap: storm ? 8 : 25 }); q.pose = pose;
      if (pose === 'type' && a.spot && a.spot.sit && ++typing <= 2 && (q.next -= dt) <= 0) { if (q.keys > 0) { q.keys--; q.next = 0.11 + any() * 0.11; play('type', more); } else { q.keys = 3 + Math.floor(any() * 7); q.next = (1 + any() * 3) * (storm ? 0.5 : 1); } }
    }
  }
  function mute(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : v('volume') * db(4), ac.currentTime, 0.03); }
  /** Silence while the page is hidden. */
  const rest = () => { if (ac && ac.state === 'running') ac.suspend(); }, wake = () => { if (ac && ac.state !== 'running') ac.resume(); };
  /** A sound that fails must never stop a tap from doing its work. */
  const safe = f => (...a) => { try { return f(...a); } catch (e) { return false; } };
  return { start: safe(start), play: safe(play), big: safe(big), update: safe(update), mute, rest, wake, get muted() { return muted; }, get ready() { return ready; }, get storm() { return storm; }, log, takes, context: () => ac };
})();
