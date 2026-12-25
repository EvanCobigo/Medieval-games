// PROTOTYPE - NOT FOR PRODUCTION
// The mind of Slow Blade: the rules, what the two fighters decide, and the pacing. Draws nothing, moves nothing.
//
// It writes a score a little ahead of time ("at 12.34 s Ink cuts in at the head and Bone parries high") and
// SB.Motion plays it. Fighters think in phrases: the attacker has an idea, the defender has a game of his
// own, and the two collide for 4 to 8 contacts. The rules are settled on the blade that really moved:
// SB.Motion reports the measured tip speed at each contact, and when that changes something (footing gone,
// slow blade hurried) the rest of the score is cut and written anew.
//
//   d = SB.Duel.create({ seed });  SB.Duel.step(d, 1 / 120);  SB.Duel.restart(d, seed)
// step() takes game time. The page advances game time by real time * d.timeScale. Every draw comes from one
// stream, the same generator as the page's rng(), started from the seed (or from rng() if none is given).
'use strict';
window.SB = window.SB || {};
(() => {
const cfg = (k, v) => (typeof CONFIG !== 'undefined' && CONFIG[k] && typeof tune !== 'undefined' ? tune[k] : v);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let R = null; // the stream of the duel being stepped
const U = (a, b) => a + (b - a) * R();
function stream(s) { s |= 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pick(list) { let s = 0; for (const e of list) s += e[1]; if (!(s > 0)) return null; let r = R() * s; for (const e of list) { r -= e[1]; if (r <= 0) return e[0]; } return list[list.length - 1][0]; }
const pickKey = o => pick(Object.entries(o));

// ---- Techniques, as a choreographer sees them ------------------------------------------------
// side: 1 from the right inwards, -1 backhand, 0 straight. at, to: where the blade hand starts and ends, in
// the attacker's own frame (x right, y up, -1..1): a move flows when it starts where the last one ended.
const TECH = {
  thrust:     { side: 0,  at: [0.5, 0],     to: [0.15, 0],    sep: 1.02, v: 10, zones: { chest: 1, shoulderL: 0.5 } },
  highThrust: { side: 0,  at: [0.4, 0.4],   to: [0, 0.5],     sep: 1.0,  v: 10, zones: { throat: 1, head: 0.8 } },
  lowThrust:  { side: 0,  at: [0.5, -0.6],  to: [0.1, -0.6],  sep: 0.98, v: 9,  zones: { belly: 1, thigh: 0.3 } },
  cutIn:      { side: 1,  at: [1, 0.6],     to: [-1, 0],      sep: 0.95, v: 12, zones: { throat: 1, head: 0.8, shoulderL: 0.7, ribsL: 0.6 } },
  cutOut:     { side: -1, at: [-1, 0.2],    to: [1, 0.3],     sep: 0.95, v: 12, zones: { throat: 1, head: 0.7, ribsR: 0.9 } },
  riseIn:     { side: 1,  at: [0.8, -0.8],  to: [-0.8, 0.7],  sep: 0.92, v: 11, zones: { ribsL: 1, belly: 0.9 } },
  riseOut:    { side: -1, at: [-0.8, -0.7], to: [0.9, 0.8],   sep: 0.95, v: 11, zones: { ribsR: 1, belly: 0.4, wrist: 0.4 } },
  lowCutIn:   { side: 1,  at: [0.9, -0.2],  to: [-0.8, -0.7], sep: 0.95, v: 11, zones: { thigh: 1 } },
  lowCutOut:  { side: -1, at: [-0.9, -0.5], to: [0.9, -0.6],  sep: 0.95, v: 11, zones: { thigh: 1 } },
  overhand:   { side: 0,  at: [0.3, 1],     to: [-0.2, -0.8], sep: 0.9,  v: 12, zones: { head: 1, shoulderL: 0.9, throat: 0.3 } },
  wristCut:   { side: 0,  at: null,         to: null,         sep: 1.08, v: 8,  zones: { wrist: 1 } },
  hook:       { side: 1,  at: [0, 0.3],     to: [-0.6, -0.6], sep: 0.8,  v: 7,  zones: { wrist: 1 } },
  spinCut:    { side: -1, at: [0.9, 0.2],   to: [1, 0.2],     sep: 0.95, v: 13, zones: { head: 0.8, throat: 1, ribsR: 0.8 } },
  pommel:     { side: 0,  at: [0, 0.6],     to: [0, 0.5],     sep: 0.72, v: 6,  close: 1, zones: { head: 1, chest: 0.3 } },
  elbow:      { side: 1,  at: [-0.8, 0.2],  to: [0.2, 0.4],   sep: 0.65, v: 6,  close: 1, zones: { head: 1, chest: 0.5 } },
  palm:       { side: 0,  at: null,         to: null,         sep: 0.75, v: 6,  close: 1, zones: { head: 1, chest: 0.6 } },
  kneeKick:   { side: 0,  at: null,         to: null,         sep: 0.62, v: 5,  close: 1, zones: { belly: 1, thigh: 0.5 } },
  kick:       { side: 0,  at: null,         to: null,         sep: 1.05, v: 6,  zones: { belly: 1, chest: 0.4 } },
};
const LEVEL = { head: 'H', throat: 'H', shoulderL: 'M', chest: 'M', wrist: 'M', ribsL: 'M', ribsR: 'M', belly: 'L', thigh: 'L' };
// Where the blade hand is after each answer; free: made with the other hand; turn: he turns his back for a moment
const DEF = {
  parryHigh: { to: [0.2, 1] }, hang: { to: [0.4, 1] }, parryLow: { to: [0.7, -0.7] }, parryIn: { to: [-0.8, 0] }, parryOut: { to: [0.9, 0] }, sweep: { to: [0.7, 0.1] },
  check: { free: 1, to: [0.6, -0.1] }, crossCheck: { free: 1, to: [0.5, -0.2] }, jam: { free: 1, to: [0.5, 0] },
  slip: { to: [0.5, 0] }, duck: { to: [0.6, -0.7] }, duckTurn: { to: [0.8, -0.4], turn: 1 }, leanBack: { to: [0.4, 0.2] }, passBack: { to: [0.6, 0] }, spinAway: { to: [0.9, -0.5], turn: 1 },
};
const A = (steel, hand, air) => ({ steel, hand, air }), sideCutAir = { duck: 1, leanBack: 0.7, passBack: 0.5, spinAway: 0.2, duckTurn: 0.25 }, straightAir = { slip: 1, passBack: 0.6, spinAway: 0.25, leanBack: 0.2 };
const ANSWERS = {
  thrust: A({ parryIn: 0.9, parryOut: 0.8, sweep: 0.5 }, { check: 1, crossCheck: 0.4, jam: 0.2 }, straightAir),
  highThrust: A({ parryIn: 0.7, parryOut: 0.7, parryHigh: 0.7 }, { check: 0.9, crossCheck: 0.4 }, { slip: 0.9, duck: 0.6, leanBack: 0.5 }),
  lowThrust: A({ parryLow: 1, sweep: 0.8 }, { check: 0.9, crossCheck: 0.5 }, { passBack: 0.9, slip: 0.5 }),
  cutIn: A({ parryIn: 1, parryHigh: 0.4, hang: 0.4 }, { check: 1, jam: 0.4 }, sideCutAir),
  cutOut: A({ parryOut: 1, parryHigh: 0.4, hang: 0.3 }, { crossCheck: 1, jam: 0.4, check: 0.2 }, sideCutAir),
  riseIn: A({ parryLow: 0.9, parryIn: 0.5, sweep: 0.5 }, { check: 1 }, { leanBack: 0.6, passBack: 0.8 }),
  riseOut: A({ parryLow: 0.8, parryOut: 0.6 }, { crossCheck: 0.8, check: 0.3 }, { leanBack: 0.8, passBack: 0.7 }),
  lowCutIn: A({ parryLow: 1 }, { check: 0.4 }, { passBack: 1 }), lowCutOut: A({ parryLow: 1, sweep: 0.5 }, { crossCheck: 0.4 }, { passBack: 1 }),
  overhand: A({ parryHigh: 1, hang: 0.6 }, { crossCheck: 1, check: 0.5 }, { slip: 0.9, passBack: 0.8, spinAway: 0.4 }),
  wristCut: A({ parryOut: 0.7, parryIn: 0.7 }, { check: 0.4 }, { passBack: 0.7, leanBack: 0.5 }),
  hook: A({ sweep: 0.5 }, { check: 0.6 }, { passBack: 0.5 }),
  spinCut: A({ parryOut: 0.8, parryHigh: 0.5 }, { jam: 1, crossCheck: 0.6 }, { duck: 1, leanBack: 0.8, passBack: 0.8 }),
  pommel: A({}, { check: 0.8, crossCheck: 0.8 }, { leanBack: 0.8, slip: 0.6 }), elbow: A({}, { check: 0.8, crossCheck: 0.6 }, { leanBack: 0.8, duck: 0.5 }),
  palm: A({}, { check: 1, crossCheck: 0.4 }, { leanBack: 0.8, slip: 0.5 }), kneeKick: A({}, { check: 0.7, crossCheck: 0.7 }, { passBack: 1 }), kick: A({}, { crossCheck: 0.7 }, { slip: 0.8, passBack: 0.7 }),
};

// ---- The two men -------------------------------------------------------------------------------
// Capitalised traits are the entries of config.js (boneParry, inkClean ...). sure: how much of a clean parry or a
// caught wrist he makes of it; weight: how hard his blows sit on the other's footing; like, defs: his taste in moves.
const CHAR = [
  { id: 'bone', name: 'Bone', Aggro: 0.42, Parry: 0.44, Clean: 0.15, Check: 0.22, Trap: 0.18, Dodge: 0.06, Feint: 0.1, Chain: 6, Counter: 0.5, Learn: 0.5,
    sure: 0.86, weight: 0.68, bind: 0, hurry: 0.03, keen: 0.75,
    like: { thrust: 1.5, highThrust: 1.3, lowThrust: 1.1, wristCut: 1, cutOut: 0.9, cutIn: 0.5, riseOut: 0.6, riseIn: 0.35, lowCutOut: 0.3, lowCutIn: 0.2, overhand: 0.12, hook: 0.5, palm: 0.5, pommel: 0.2, elbow: 0.25, kneeKick: 0.08, kick: 0.05, spinCut: 0.02 },
    defs: { parryIn: 1.3, parryOut: 1.3, sweep: 0.9, slip: 1.6, parryHigh: 0.7, hang: 0.5, duck: 0.5, duckTurn: 1.6, spinAway: 0.1, passBack: 0.5 } },
  { id: 'ink', name: 'Ink', Aggro: 0.68, Parry: 0.38, Clean: 0.16, Check: 0.2, Trap: 0.2, Dodge: 0.11, Feint: 0.24, Chain: 8, Counter: 0.34, Learn: 0.32,
    sure: 0.32, weight: 1.75, bind: 0.05, hurry: 0.07, keen: 1,
    like: { cutIn: 1.3, cutOut: 1.2, overhand: 1.1, riseIn: 1, riseOut: 0.8, lowThrust: 0.8, thrust: 0.5, highThrust: 0.45, lowCutIn: 0.6, lowCutOut: 0.4, hook: 0.5, pommel: 0.7, elbow: 0.7, kneeKick: 0.5, kick: 0.35, palm: 0.3, wristCut: 0.35, spinCut: 1 },
    defs: { parryHigh: 1.3, hang: 1.4, crossCheck: 1.4, duck: 1.6, spinAway: 1.6, leanBack: 1.2, slip: 0.6, sweep: 0.5 } },
];
const trait = (i, k) => cfg(CHAR[i].id + k, CHAR[i][k]);
// How a mood changes a man. wait: length of the stalking before; lead: urge to go first; pace: gaps; risk: how open his attacks leave him
const MOOD = {
  calm:  { wait: 1, lead: 1, pace: 1, risk: 1 },
  sure:  { wait: 1.1, lead: 1, pace: 1, risk: 1, ideas: { spinThrough: 1.7, broken: 1.5, hunt: 1.6 } },
  cold:  { wait: 1.6, lead: 0.4, pace: 1.03, risk: 0.8, ideas: { line: 0.5 }, games: { door: 2.4, measure: 2.2 } },              // Bone after a wound: goes quiet and lays a trap
  bare:  { wait: 0.8, lead: 2.6, pace: 0.94, risk: 1.15, ideas: { cold: 6, line: 1.6, hunt: 0.6 }, games: { press: 1.8 } },       // Bone with his back to the wall: strikes first, out of stillness
  angry: { wait: 0.35, lead: 2, pace: 0.92, risk: 1.45, ideas: { storm: 2.6, hammer: 2, barge: 1.6, falseLine: 0.3, bait: 0.2, twice: 0.6 } }, // Ink after a wound: straight back in, heavier, more open
  sly:   { wait: 0.9, lead: 1, pace: 1, risk: 0.85, ideas: { falseLine: 2.2, bait: 2.4, twice: 1.6, broken: 1.8, storm: 0.45 } }, // Ink when anger has cost him: starts to think
};
const goalOf = hits => (hits >= cfg('hitsToWin', 3) - 1 ? 'throat' : hits % 2 ? 'ribs' : 'shoulder');
const ZWORD = { shoulder: 'shoulder', ribs: 'ribs', throat: 'throat' };

// ---- The attacker's ideas -----------------------------------------------------------------------
// by: weight for Bone, for Ink. run(P, a, v): a plays it against v, one hit() at a time, for as long as he keeps the initiative.
const IDEAS = {
  exchange: { by: [0.5, 0.5], words: 'trade blade for blade', run(P, a) { P.push = 0.12; P.swing = 0.25 * P.dir; P.ends = { bind: 2.4 }; while (P.on(a)) P.trade({ steel: 2 }); } },
  storm: { by: [0.02, 1.3], words: 'crowd him until his feet give', when: (P, a, v) => 0.7 + 1.6 * (1 - P.Q.bal[v]),
    run(P, a) { P.drive = a; P.push = 0.27; P.busy = 0.45; P.ends = { shove: 2, clinch: 1.4 }; let i = 0; while (P.on(a)) P.hit(a, { fool: 0.12, power: 0.7 + 0.06 * i++, avoid: 'wristCut' }); } },
  twice: { by: [0.12, 1], words: 'two on one line, then the other', device: 'twice', run(P, a, v) { // the guard follows the blows
      const show = P.goal(v) === 'ribs' ? 'H' : 'L'; P.push = 0.18; P.busy = 0.5; if (R() < 0.45) P.hit(a, {});
      if (P.on(a)) P.hit(a, { h: show, steel: 3, busy: 0.2 }); if (P.on(a)) P.hit(a, { h: show, steel: 3, busy: 0.1 });
      const L = P.beats.slice(-2); if (P.on(a) && L.length === 2 && L.every(b => b.a === a && LEVEL[b.zone] === show && b.res !== 'shield') && P.fools(a, v, 'twice', 0.95)) return P.pay(a, 'feint', { twice: show });
      if (P.on(a)) P.hit(a, { h: show === 'H' ? 'L' : 'H', fool: 0.25, gap: 'quick', cost: 1.5 }); if (P.on(a)) P.hit(a, {}); } },
  falseLine: { by: [0.12, 0.95], words: 'show one line, open another', device: 'feint', run(P, a, v) {
      const show = P.goal(v) === 'ribs' ? 'H' : 'L'; P.push = 0.16; P.hit(a, {}); if (P.on(a) && R() < 0.75) P.hit(a, {});
      if (!P.on(a)) return; const bit = P.feint(a, { h: show, device: 'feint' });
      if (bit && R() < 0.85 * P.urge) return P.pay(a, 'feint', { feint: show });
      P.hit(a, bit ? { h: show === 'H' ? 'L' : 'H', fool: 0.45, gap: 'quick', cost: 1.8 } : { gap: 'quick', risk: 2.6, steel: 1.6, busy: 1.4, seen: 'feint' });
      if (P.on(a)) P.hit(a, {}); } },
  bait: { by: [0.02, 0.7], words: 'hold out a wrist and wait for the hand', device: 'bait', run(P, a, v) {
      P.push = 0.05; P.swing = 0.3 * P.dir; P.hit(a, { tech: 'thrust', power: 0.5 }); if (!P.on(a)) return;
      const bit = P.feint(a, { tech: 'thrust', device: 'bait', grab: 1, gap: 'slow' });
      if (bit && R() < 0.8 * P.urge) return P.pay(a, 'feint', { bait: 1 });
      P.hit(a, bit ? { tech: 'wristCut|cutIn', fool: 0.4, gap: 'quick', cost: 1.5 } : { risk: 1.7, hand: 1.8, seen: 'bait' }); if (P.on(a)) P.hit(a, { tech: 'overhand|cutOut|riseIn' }); } },
  spinThrough: { by: [0, 0.8], words: 'turn through his parry', when: P => (P.turnDue ? 2.4 : 0.35), run(P, a) {
      P.push = 0.2; P.hit(a, { tech: 'cutIn|overhand|riseIn' }); if (P.on(a)) P.hit(a, { side: -1, steel: 2, busy: 0.3 }); if (P.on(a)) P.spin(a); if (P.on(a)) P.hit(a, { tech: 'cutIn|riseIn|lowThrust' }); P.ends = { slash: 1.6 }; } },
  barge: { by: [0.02, 0.7], words: 'two blows and the shoulder', run(P, a) { P.drive = a; P.push = 0.3; P.busy = 0.4; P.hit(a, { side: 1 }); for (let i = 0; i < 3 && P.on(a); i++) P.hit(a, { power: 0.9 }); P.ends = { clinch: 5, shove: 3, flow: 0.2 }; } },
  broken: { by: [0.1, 0.7], words: 'break the rhythm: two, wait, two', run(P, a) { P.push = 0.12; P.hit(a, {}); if (P.on(a)) P.hit(a, { busy: 0.3 }); if (P.on(a)) P.hit(a, { gap: 'breath', fool: 0.22, turn: 0.4 * P.dir }); if (P.on(a)) P.hit(a, { gap: 'double', fool: 0.12, cost: 1.3 }); if (P.on(a)) P.hit(a, {}); } },
  legs: { by: [0.05, 0.6], words: 'the leg first, then over the top', run(P, a) { P.push = 0.15; P.hit(a, { h: 'L' }); if (P.on(a)) P.hit(a, { h: 'H', tech: 'overhand|cutIn|cutOut|highThrust', fool: 0.12 }); if (P.on(a)) P.hit(a, { tech: 'riseIn|lowThrust|riseOut' }); if (P.on(a)) P.hit(a, { h: 'H' }); } },
  hammer: { by: [0, 0.6], words: 'beat the guard down', when: (P, a, v) => 0.6 + (1 - P.Q.bal[v]), run(P, a) { P.drive = a; P.push = 0.22; P.busy = 0.4; P.hit(a, { tech: 'overhand|cutIn', power: 0.95 }); if (P.on(a)) P.hit(a, { tech: 'riseIn|lowThrust|cutOut' }); if (P.on(a)) P.hit(a, { tech: 'overhand', power: 1.1, cost: 1.4, fool: 0.12 }); if (P.on(a)) P.hit(a, { tech: 'hook|pommel|riseOut|elbow', close: 1 }); P.ends = { bind: 1.6, shove: 1.6 }; } },
  // Bone's: short and straight
  line: { by: [1.1, 0.05], words: 'straight down the middle', run(P, a) { P.drive = a; P.push = 0.2; P.short = 1; P.hit(a, { tech: 'thrust|highThrust' }); for (let i = 0; i < 2 && P.on(a); i++) P.hit(a, { tech: 'thrust|highThrust|lowThrust', gap: i ? null : 'quick' }); if (P.on(a)) P.hit(a, { tech: 'cutOut|wristCut|hook' }); } },
  hunt: { by: [0.9, 0.05], words: 'cut at the hand that holds the knife', run(P, a) { P.push = 0.05; P.short = 1; P.swing = 0.35 * P.dir; P.hit(a, { tech: 'wristCut' }); if (P.on(a)) P.hit(a, { tech: 'thrust|lowThrust' }); if (P.on(a)) P.hit(a, { tech: 'wristCut|cutOut', gap: 'quick' }); if (P.on(a)) P.hit(a, { tech: 'highThrust|thrust' }); } },
  cold: { by: [0.08, 0], words: 'out of stillness, all at once', run(P, a) { P.drive = a; P.push = 0.32; P.how = 'leap'; P.busy = 0.5; P.hit(a, { tech: 'thrust', power: 1.05, fool: 0.25, stepA: 'lunge' }); if (P.on(a)) P.hit(a, { tech: 'cutOut|highThrust', gap: 'double', fool: 0.1 }); if (P.on(a)) P.hit(a, { tech: 'lowThrust|riseOut' }); if (P.on(a)) P.hit(a, { tech: 'highThrust|thrust', power: 1 }); } },
};
// ---- The defender's games: what he wants to make of the other's attack -----------------------------
// steel, hand, air: how much he prefers that answer; clean, trap: how good it gets; counter: how readily he strikes back
const GAMES = {
  wait:    { by: [1, 0.4], words: 'meets it and answers straight', counter: 1.15 },
  measure: { by: [0.9, 0.02], words: 'touches the wrist, then takes it', hand: 2.6, steel: 0.7, trap: P => [0.2, 0.9, 2.6, 3.2][Math.min(3, P.touch)], counter: 0.35 },
  door:    { by: [0.7, 0], words: 'leaves a door open', device: 'door', steel: 1.5, clean: P => (P.n < 3 ? 6 : 1.2), counter: 0.6, first: { tech: 'thrust|highThrust|cutIn', zone: 'chest|shoulderL|throat', risk: 1.6 } },
  pivot:   { by: [0.7, 0.05], words: 'lets him run past', turn: 0.45, air: 1.8, counter: 1.3, clean: 1.2 },
  press:   { by: [0.6, 0], words: 'pins the arm down and goes over it', steel: 1.6, counter: 1.4, reply: { tech: 'highThrust|thrust' }, pin: 1 },
  slipOut: { by: [0.02, 0.8], words: 'slips the blade and comes back round', air: 2.4, counter: 1.1 },
  smother: { by: [0.02, 0.7], words: 'steps in and smothers it', hand: 2, near: 0.18, counter: 1, ends: { clinch: 2.2, shove: 1.5 } },
  trade:   { by: [0.3, 0.9], words: 'hits back at once', steel: 1.3, counter: 1.7 },
  lure:    { by: [0.15, 0.6], words: 'gives ground, then turns on him', counter: P => (P.n < 2 ? 0.1 : 2.2), give: 1.5, reply: { fool: 0.16, power: 1 } },
};
const val = (x, P, dflt = 1) => (x === undefined ? dflt : typeof x === 'function' ? x(P) : x);

// ---- The phrase being written ----------------------------------------------------------------------
const cloneQ = Q => ({ ...Q, bal: Q.bal.slice(), hand: Q.hand.map(h => ({ ...h })), free: Q.free.slice(), C: { ...Q.C }, exp: Q.exp.map(e => ({ ...e })), lines: Q.lines.map(l => l.slice()), dodges: Q.dodges.slice() });
class Phrase {
  constructor(d, lead) {
    this.d = d; this.Q = cloneQ(d.Q); this.lead = this.ini = lead; this.beats = []; this.n = 0; this.open = null; this.depth = 0; this.touch = 0; this.landed = [0, 0];
    this.push = 0.16; this.swing = 0; this.dir = R() < 0.5 ? -1 : 1; this.drive = null; this.busy = 1; this.ends = {}; this.how = null; this.turned = false; this.doubles = 0; this.short = 0;
    this.max = clamp(Math.round(trait(lead, 'Chain') * U(0.65, 1.12)), 4, 8); this.min = 4; this.urge = d.urge; this.first = 0;
    this.turnDue = d.sinceTurn >= 2 || (d.sinceTurn === 1 && R() < 0.55) || R() < 0.12;
    const mood = MOOD[d.F[lead].mood]; this.pace = mood.pace * mix(1.05, 0.93, d.heat) / cfg('tempo', 1);
  }
  get live() { return !this.open && this.n < this.max; }
  on(a) { return this.live && this.ini === a; }
  goal(v) { return goalOf(this.d.F[v].hits); }
  read(v, dev) { return dev ? 1 - Math.exp(-trait(v, 'Learn') * (this.d.F[v].seen[dev] || 0)) : 0; }
  fools(a, v, dev, p) { return R() < clamp(p * this.urge * (1 - 0.8 * this.read(v, dev)), 0, 0.85); }
  pay(by, why, story = {}) { this.open = { by, why, story }; }

  // Which move: what he likes, what flows from where his hand is, and never the same height three times running
  choose(a, o) {
    const { Q, d } = this, hand = Q.hand[a], L = Q.lines[a], n = L.length, like = CHAR[a].like, all = [];
    let only = o.tech ? o.tech.split('|').filter(k => d.can[k]) : null; if (only && !only.length) only = null;
    const zones = o.zone && o.zone.split('|');
    for (const k in TECH) {
      if (!d.can[k] || (only ? !only.includes(k) : k === 'spinCut') || k === o.avoid) continue;
      const T = TECH[k]; if (T.close && !o.close && !only && (Q.sep > 0.88 || this.n < 2)) continue;
      let w = only ? Math.max(like[k], 0.3) : like[k];
      w *= Math.exp(-1.25 * (T.at ? Math.hypot(T.at[0] - hand.to[0], T.at[1] - hand.to[1]) : 0.6));
      if (o.side !== undefined && T.side !== o.side) w *= 0.1; if (k === hand.last) w *= 0.15; if (this.beats.some(b => b.a === a && b.tech === k)) w *= 0.5;
      for (const z in T.zones) {
        const h = LEVEL[z]; let q = w * T.zones[z]; if (zones && only && !zones.includes(z)) q *= 0.02;
        if (o.h && h !== o.h) q *= 0.03; if (h === 'L' && this.n > 1 && !this.low) q *= 2.6; if (n > 1 && L[n - 1][0] === h && L[n - 2][0] === h) q *= 0.004; if (n && L[n - 1] === h + T.side) q *= 0.12;
        all.push([[k, z], q]);
      }
    }
    return pick(all);
  }
  // When: uneven on purpose, never the last gap again, never less than the hands need
  gap(a, tech, o) {
    const { Q, d } = this, need = Q.hand[a].t + d.M.gap(a, Q.hand[a].last, tech) - Q.t; let kind = o.gap, g;
    if (!kind && this.n > 1 && this.doubles < 2 && !this.wasDouble && need < 0.175 && R() < (this.doubles ? 0.22 : 0.6)) kind = 'double';
    if (kind === 'double' && need > 0.19) kind = 'quick';
    g = { double: U(0.125, 0.16), quick: U(0.17, 0.22), slow: U(0.3, 0.37), breath: U(0.44, 0.56), turn: U(0.65, 0.78) }[kind] || U(0.195, 0.325);
    if (kind !== 'turn') g *= this.pace;
    if (Math.abs(g - Q.gap) < 0.035 && kind !== 'double') g = Q.gap + (g > Q.gap || Q.gap < 0.2 ? 1 : -1) * U(0.036, 0.06);
    this.wasDouble = kind === 'double'; if (kind === 'double') this.doubles++;
    g = Math.max(g, need * (kind === 'double' ? 1 : 1.15), 0.12); if (Math.abs(g - Q.gap) < 0.022) g += 0.036;
    return this.n || this.preset ? g : Math.max(this.first, need);
  }
  // The answer: what the defender can still reach in time, what he expects, what he is playing at
  answer(a, v, tech, zone, gap, o) {
    const { Q, d } = this, T = TECH[tech], h = LEVEL[zone], G = v === 1 - this.lead ? this.G : NOGAME, E = Q.exp[v], t = Q.t + gap, bal = Q.bal[v];
    const fam = 0.6 * (E[h] || 0) + 0.4 * (E['s' + T.side] || 0), surprise = Math.max(0, E.H || 0, E.M || 0, E.L || 0) - (E[h] || 0), tight = clamp((0.25 - gap) / 0.13, 0, 1);
    const late = this.n === 0 && this.first < 0.3 ? 0.1 : 0;
    const list = res => Object.entries(ANSWERS[tech][res]).filter(([k]) => d.can[k] && (DEF[k].free ? t > Q.free[v] + 0.2 : t > Q.hand[v].t + d.M.gap(v, Q.hand[v].last, k) * (res === 'air' ? 0.6 : 1)))
      .map(([k, w]) => [k, w * (CHAR[v].defs[k] || 1) * (Q.hand[v].last === k ? 0.35 : 1) * (DEF[k].turn ? (this.turnDue && !this.turned ? 3 : 0.1) : 1) * (h === 'H' || (k !== 'duck' && k !== 'duckTurn') ? 1 : 0)]).filter(e => e[1] > 0);
    const opt = { steel: list('steel'), hand: list('hand'), air: list('air') };
    const P = trait(v, 'Parry'), K = trait(v, 'Check'), D = trait(v, 'Dodge');
    const w = { steel: P * val(G.steel, this) * (o.steel || 1), hand: K * val(G.hand, this) * (o.hand || 1), air: D * val(G.air, this) * (o.air || 1) * (1 + (1 - bal) * 1.2) / (1 + Q.dodges[v]) };
    if (this.turnDue && !this.turned && this.n > 0 && !o.busyTurn) { const t2 = opt.air.filter(e => DEF[e[0]].turn); if (t2.length) { opt.air = t2; w.air += v ? 0.16 : 0.3; } }
    for (const k in w) if (!opt[k].length) w[k] *= 0; const sum = w.steel + w.hand + w.air;
    const miss = clamp((1 - P - K - D) * 0.85 + 0.2 * tight + 0.25 * surprise + 0.24 * (1 - bal) - 0.2 * fam + (o.fool || 0) + late, 0.03, 0.9);
    const straw = this.n < 3 && bal - cost(d, T.v, CHAR[a].weight * (o.cost || 1)) <= 0.02; // fresh from the pause he does not go down to the first blow
    if (sum < 0.02 || R() < miss * (straw ? 0.3 : 1)) return { res: 'shield', def: null };
    const res = pickKey(w), def = pick(opt[res]), ramp = [0.02, 0.15, 0.45, 1.1, 1.5, 1.7][Math.min(5, this.n)] * this.urge * CHAR[v].sure * MOOD[d.F[a].mood].risk * (o.risk || 1) * (1 + 1.1 * fam);
    const out = { res, def };
    if (res === 'steel') out.clean = R() < Math.min(0.75, trait(v, 'Clean') * ramp * val(G.clean, this) * (this.G === G && G.device ? 1 - 0.8 * this.read(a, G.device) : 1));
    if (res === 'hand' && !/kick|palm/i.test(tech)) out.trap = R() < Math.min(0.75, trait(v, 'Trap') * ramp * val(G.trap, this));
    if (res === 'air' && !DEF[def].turn) out.read = R() < clamp((cfg('dodgePunish', 0.4) * 0.55 + 0.15 * Q.dodges[v]) * [0.05, 0.3, 0.8, 1.1][Math.min(3, this.n)] * this.urge, 0, 0.8);
    return out;
  }
  // One attack and its answer; then perhaps the defender's own blade comes back at once
  hit(a, o = {}) {
    if (!this.live) return null;
    const { d, Q } = this, v = 1 - a, l = this.beats[this.beats.length - 1];
    if (a === 1 && !o.tech && !o.h && this.turnDue && !this.turned && this.n > 1 && l && l.res !== 'shield' && l.res !== 'feint' && Math.hypot(Q.hand[a].to[0] - 0.9, Q.hand[a].to[1] - 0.3) < 1 && R() < 0.65) return this.spin(a);
    if (this.n === 0 && v === 1 - this.lead && this.G.first && !this.sawDoor) o = { ...this.G.first, ...o, ...(o.tech ? {} : { tech: this.G.first.tech }) };
    let [tech, zone] = this.choose(a, o);
    if (!o.tech && !o.gap && this.n > 0 && this.doubles < 2 && !this.wasDouble && l && l.a === a && l.res !== 'feint' && R() < 0.3) { // the sudden double: a small move the hand can make without going back
      const q = this.choose(a, { ...o, tech: 'wristCut|palm|elbow|pommel|' + tech, close: 1 }); if (Q.hand[a].t + d.M.gap(a, Q.hand[a].last, q[0]) - Q.t < 0.185) { [tech, zone] = q; o = { ...o, gap: 'double' }; } }
    const T = TECH[tech]; let gap = this.gap(a, tech, o);
    const an = this.answer(a, v, tech, zone, gap, o);
    if (an.def && !DEF[an.def].free && an.res === 'steel') gap = Math.max(gap, Math.min(gap + 0.05, Q.hand[v].t + d.M.gap(v, Q.hand[v].last, an.def) * 1.1 - Q.t));
    const b = this.beat(a, tech, zone, gap, an.res, an.def, o);
    b.power = clamp((o.power || U(0.62, 0.9)) + (d.F[a].mood === 'angry' ? 0.12 : 0) + 0.1 * d.heat, 0.3, 1.15); b.cost = (o.cost || 1) * CHAR[a].weight; b.seen = o.seen;
    if (an.res === 'steel') { b.clean = !!an.clean; if (!an.clean) b.check = R() < 0.4 || this.G.pin ? +U(0.05, 0.09).toFixed(3) : 0; }
    if (an.trap) b.res = 'trap';
    this.after(b, an, o); return b;
  }
  beat(a, tech, zone, gap, res, def, o) {
    const Q = this.Q, T = TECH[tech], v = 1 - a, b = { type: 'beat', id: ++this.d.ids, t: 0, a, d: v, tech, zone, res, def, power: 0.7, stepA: null, stepD: null, flourish: null, clean: false, check: 0, k: this.n };
    Q.bal[a] = regen(Q.bal[a], gap, 1); Q.bal[v] = regen(Q.bal[v], gap, 1);
    Q.t += gap; Q.gap = gap; b.t = Q.t; b.gap = gap; if (!T.close || !/palm|knee|kick/i.test(tech)) { Q.hand[a].t = b.t; Q.hand[a].last = tech; if (T.to) Q.hand[a].to = T.to; }
    if (def) { if (DEF[def].free) Q.free[v] = b.t; else { Q.hand[v].t = b.t; Q.hand[v].last = def; } Q.hand[v].to = DEF[def].to; }
    const h = LEVEL[zone], E = Q.exp[v]; for (const k in E) E[k] *= 0.8; E[h] = Math.min(1, (E[h] || 0) + 0.4); E['s' + T.side] = Math.min(1, (E['s' + T.side] || 0) + 0.4);
    if (h === 'L' || (def && /duck/.test(def))) this.low = true; Q.lines[a].push(h + T.side); this.floor(b, o, gap); this.beats.push(b); this.n++; return b;
  }
  after(b, an, o) {
    const { Q, d } = this, a = b.a, v = b.d, story = { idea: this.idea, game: this.game, seen: o.seen && (d.F[v].seen[o.seen] || 0) > 0 ? o.seen : null };
    if (b.res === 'shield') { this.landed[a]++; Q.bal[v] -= cost(d, d.speed[b.tech] * mix(0.8, 1.15, b.power), b.cost); if (Q.bal[v] <= 0) { b.falls = true; this.open = { by: a, why: 'stagger', story }; } return; }
    if (an.clean) { this.open = { by: v, why: 'parry', story: { ...story, door: this.game === 'door' && v === 1 - this.lead && b.k < 3 } }; return; }
    if (an.trap) { this.open = { by: v, why: 'trap', story: { ...story, touch: this.touch, spin: b.tech === 'spinCut' } }; return; }
    if (b.res === 'air') { Q.dodges[v]++; if (an.read) { b.read = true; this.open = { by: a, why: 'dodge', story: { ...story, again: Q.dodges[v] > 1 } }; return; } }
    if (b.res === 'hand' && v === 1 - this.lead) this.touch++;
    if (DEF[b.def] && DEF[b.def].turn) { this.turned = true; if (this.live) { this.depth++; this.hit(v, { gap: b.def === 'duckTurn' ? 'slow' : 'turn', tech: b.def === 'duckTurn' ? 'elbow|cutOut|thrust' : 'riseOut|cutOut|cutIn', fool: 0.1 }); this.depth--; if (!this.depth) this.ini = R() < 0.5 ? a : v; } return; }
    if (!this.live) return;
    const G = v === 1 - this.lead ? this.G : NOGAME, p = trait(v, 'Counter') * val(G.counter, this) * (v === 1 - this.lead ? this.busy : 1) * (o.busy === undefined ? 1 : o.busy) * [1, 0.4, 0.15, 0][Math.min(3, this.depth)];
    if (R() >= p) return;
    this.depth++; this.hit(v, { gap: b.res === 'hand' && R() < 0.75 ? 'double' : R() < 0.5 ? 'quick' : null, ...(G.reply || {}) });
    if (this.live && R() < (v ? 0.45 : 0.18)) this.hit(v, {});
    if (!--this.depth) { const l = this.beats[this.n - 1]; this.ini = R() < (l.a === v && l.res === 'shield' ? 0.4 : 0.72) ? a : v; }
  }
  // A blow pulled short to draw the guard. True if he takes the bait.
  feint(a, o) {
    if (!this.live) return false; const v = 1 - a, [tech, zone] = this.choose(a, o), gap = this.gap(a, tech, o), E = this.Q.exp[v], known = this.read(v, o.device);
    const bite = R() < clamp(0.52 + trait(a, 'Feint') + 0.3 * (E[LEVEL[zone]] || 0) - 0.85 * known, 0.04, 0.9);
    const defs = o.grab ? { check: 1, crossCheck: 0.3 } : ANSWERS[tech].steel, def = bite ? pick(Object.entries(defs).filter(e => this.d.can[e[0]])) : null;
    const b = this.beat(a, tech, zone, gap, 'feint', def, o); b.power = 0.55; b.device = o.device; b.bite = bite; this.n--; return bite;
  }
  spin(a) {
    if (!this.live || this.turned) return null; if (!this.d.can.spinCut) return this.hit(a, {});
    this.turned = true; return this.hit(a, { tech: 'spinCut', gap: 'turn', power: 1, risk: 1.7, steel: 1.3, turn: 0.5 * this.dir });
  }
  trade(o = {}) { // nobody's plan any more: whoever has the initiative strikes
    const a = this.ini, last = this.beats[this.n - 1]; if (a === 1 && this.turnDue && !this.turned && this.n > 1 && last && last.res !== 'shield' && Math.hypot(this.Q.hand[a].to[0] - 0.9, this.Q.hand[a].to[1] - 0.3) < 0.9 && R() < 0.6) return this.spin(a);
    this.hit(a, o); if (this.live && R() < 0.4) this.ini = 1 - this.ini;
  }
  // Feet: who drives, how far, how the line between them turns, and what happens at the edge of the light
  floor(b, o, gap) {
    const { Q, d } = this, a = b.a, v = b.d, T = TECH[b.tech], span = clamp(gap / 0.25, 0.5, 1.7); let drv = this.drive === null ? this.ini : this.drive, dv = 1 - drv;
    const G = this.G; let go = (o.go === undefined ? this.push : o.go) * U(0.55, 1.35) * span * (G.give || 1) * (b.res === 'shield' ? 1.2 : 1), turn = ((o.turn === undefined ? this.swing : o.turn) + (G.turn || 0) * this.dir * (v === 1 - this.lead ? 1 : 0)) * U(0.4, 1.4) * span;
    const def = b.def && DEF[b.def]; if (b.def === 'duckTurn') turn = this.dir * U(1.5, 2.1); if (b.def === 'spinAway') { go = 0.3; drv = a; }
    const lim = cfg('ring', 3.4) - 1.05, uz = drv ? -1 : 1, test = (g, r) => { const an = Q.ang + r, cx = Q.C.x + Math.sin(Q.ang) * uz * g, cz = Q.C.z + Math.cos(Q.ang) * uz * g, s = Q.sep / 2 * (drv ? -1 : 1); return Math.hypot(cx + Math.sin(an) * s, cz + Math.cos(an) * s); };
    if (test(go, turn) > lim) { // his heels are at the edge: he steps round, and often takes the ground back
      go = 0.02; const s = test(0, 0.8) < test(0, -0.8) ? 1 : -1; turn = s * U(0.5, 0.85) * Math.min(1.2, span); b.edge = true; if (R() < 0.6) { this.drive = dv; } }
    Q.C.x += Math.sin(Q.ang) * uz * go; Q.C.z += Math.cos(Q.ang) * uz * go; Q.ang += turn;
    Q.sep = clamp(clamp((o.sep || T.sep) - (G.near || 0) + U(-0.07, 0.09), Q.sep - 1.7 * gap, Q.sep + 1.7 * gap), T.close ? 0.6 : 0.75, this.n ? 1.12 : 1.2);
    b.drive = drv; b.go = +go.toFixed(3); b.turn = +turn.toFixed(3); b.sep = +Q.sep.toFixed(3);
    const big = Math.abs(turn) > 0.3, thr = /thrust/i.test(b.tech);
    b.stepA = o.stepA || (b.tech === 'spinCut' ? 'pivotR' : drv === a ? (go > 0.28 ? 'pass' : thr && gap > 0.26 ? 'lunge' : big ? (turn > 0 ? 'sideR' : 'sideL') : 'advance') : go > 0.15 ? 'retreat' : big ? (turn > 0 ? 'sideR' : 'sideL') : 'switch');
    b.stepD = b.def === 'slip' ? (T.side < 0 ? 'sideR' : 'sideL') : b.def === 'passBack' || b.def === 'spinAway' ? 'passBack' : big ? (turn > 0 ? 'pivotL' : 'pivotR') : drv === a ? (go > 0.3 ? 'passBack' : go > 0.06 ? 'retreat' : 'hold') : go > 0.1 ? 'advance' : 'hold';
  }
  signature() { return this.beats.map(b => b.a + b.tech + b.res[0]); }
}
const NOGAME = {};
const regen = (b, dt, busy) => Math.min(1, b + cfg('balanceRegen', 0.16) * (busy ? 0.3 : 0.9) * dt);
const cost = (d, v, k) => cfg('balanceHit', 0.13) * clamp(v / 9.5, 0.5, 1.4) * k;
function distance(a, b) { // how many changes turn one phrase into the other, as a share of its length
  let p = b.map((_, j) => j + 1); p.unshift(0);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length] / Math.max(a.length, b.length, 1);
}

// ---- Writing the score --------------------------------------------------------------------------
const put = (d, it) => { d.plan.push(it); return it; };
function freshness(list, k) { const i = list.length - 1 - list.lastIndexOf(k); let w = list.includes(k) ? [0.05, 0.3, 0.6, 0.85][Math.min(i, 3)] : 1; return w / (1 + 0.25 * list.filter(x => x === k).length); }
function choosePlan(P, table, i, moodKey, other) {
  const F = P.d.F[i], m = MOOD[F.mood][moodKey] || {}, list = [];
  for (const k in table) { const I = table[k]; let w = I.by[i]; if (!w) continue; w *= (m[k] || 1) * (I.when ? I.when(P, i, 1 - i) : 1) * freshness(F.used, k) * clamp(1 + 0.3 * (F.luck[k] || 0), 0.4, 1.7) * (1 - 0.7 * P.read(1 - i, I.device)); list.push([k, w]); }
  return pick(list);
}
function writePhrase(d) {
  const Q = d.Q, near = Q.from === 'near'; let lead = Q.lead, best = null, far = -1; Q.lead = null;
  if (lead === null) { const w = i => trait(i, 'Aggro') * MOOD[d.F[i].mood].lead * CHAR[i].keen; lead = R() * (w(0) + w(1)) < w(0) ? 0 : 1; }
  for (let i = 0; i < 5; i++) { // write it, and write it again if it looks too much like a recent one
    const P = compose(d, lead, near), s = P.signature(), dist = Math.min(1, ...d.past.map(o => distance(s, o)));
    if (dist > far) { best = P; far = dist; } if (dist > 0.5) break;
  }
  const P = best, a = lead; d.Q = P.Q; d.past.push(P.signature()); if (d.past.length > 14) d.past.shift(); d.sinceTurn = P.turned ? 0 : d.sinceTurn + 1;
  d.F[a].used.push(P.idea); d.F[1 - a].used.push(P.game); for (const F of d.F) if (F.used.length > 12) F.used.shift();
  if (P.close) put(d, P.close); const no = ++d.phrases; P.no = no;
  for (const b of P.beats) { b.phrase = no; b.of = P.beats.length; put(d, b); }
  P.beats[0].idea = P.idea; P.beats[0].game = P.game; P.beats[0].leader = lead;
  settle(d, P);
}
function compose(d, lead, near) {
  const P = new Phrase(d, lead), Q = P.Q, a = lead, v = 1 - a; P.G = NOGAME;
  P.idea = choosePlan(P, IDEAS, a, 'ideas'); P.game = choosePlan(P, GAMES, v, 'games'); P.G = GAMES[P.game];
  P.sawDoor = P.G.device === 'door' && R() < P.read(a, 'door'); if (P.sawDoor && a === 1) P.idea = 'falseLine'; // he knows that open door: he knocks first
  Q.dodges = [0, 0]; Q.lines = [[], []]; const t0 = Math.max(Q.t, d.time + 0.03);
  if (near) { P.first = Math.max(0.3, d.time + 0.32 - Q.t) + U(0, 0.12); }
  else {
    const how = P.idea === 'cold' ? 'leap' : pickKey(a ? { rush: 1, leap: 0.35, creep: 0.25 } : { creep: 0.9, leap: 0.6, rush: 0.3 }), dur = clamp((Q.sep - 1) / cfg('rushSpeed', 4.4) * { rush: 1.15, leap: 1, creep: 2.2 }[how], 0.24, 0.62) * U(0.95, 1.2);
    P.close = { type: 'close', t: t0, dur, a, how }; Q.t = t0; Q.sep = 1.05; P.first = Math.max(dur, 0.3);
    if (!P.sawDoor && a === 1 && how === 'rush' && P.game !== 'door' && R() < 0.17) { P.stop = true; P.hit(v, { tech: 'thrust|highThrust', cost: 1.4, fool: 0.15, stepA: 'hold', busy: 0 }); } // Bone's stop thrust meets the rush
  }
  IDEAS[P.idea].run(P, a, v);
  if (P.short && P.n >= 3 && R() < 0.4) P.min = 3;
  let guard = 0; while (P.live && (P.n < P.min || R() < 0.3) && guard++ < 12) P.trade();
  return P;
}
// How a phrase ends: the slow blade if there is an opening, or else a bind, a clinch, a shove, a slash, a leap, or a held breath
function settle(d, P) {
  const Q = d.Q, last = P.beats[P.beats.length - 1]; if (P.open) return writeSlow(d, P.open, P);
  const a = P.ini, v = 1 - a, w = { flow: 1, bind: 0.55, clinch: 0.5, shove: 0.35, slash: 0.45, spring: 0.4, spin: 0.25 };
  for (const src of [P.ends, P.G.ends || {}]) for (const k in src) w[k] *= src[k];
  if (last.res !== 'steel') w.bind *= 0.15; if (last.res === 'shield') w.shove *= 1.6; if (d.lastEnd) w[d.lastEnd] *= 0.3; if (d.nearRun > 1) w.flow = 0; if (a === 0) { w.spin = 0; w.shove *= 0.4; }
  const end = pickKey(w); d.lastEnd = end; last.last = true; last.end = end;
  if (end === 'flow') { Q.from = 'near'; d.nearRun = (d.nearRun || 0) + 1; Q.t += U(0.08, 0.2); return; }
  d.nearRun = 0; const t = Q.t + U(0.2, 0.3);
  if (end === 'bind' || end === 'clinch') {
    const p = 0.5 + (Q.bal[a] - Q.bal[v]) * 0.3 + CHAR[a].bind - CHAR[v].bind, win = R() < p ? a : v, lose = 1 - win, clinch = end === 'clinch', dur = clinch ? U(0.6, 0.86) : U(0.42, 0.64), turn = P.dir * U(0.6, clinch ? 1.9 : 0.9);
    const open = R() < (clinch ? 0.36 : 0.46) * d.urge, exit = open ? 'throw' : pickKey(clinch ? { shove: 1.3, slash: 0.6, free: 0.6 } : { throw: 1, shove: 0.5, free: 0.4 });
    const it = put(d, { type: 'bind', id: ++d.ids, t, dur, a, d: v, win, kind: clinch ? 'clinch' : 'blade', exit, turn, phrase: P.no }); Q.t = t + dur; Q.ang += turn; Q.sep = clinch ? 0.5 : 0.8;
    for (const h of Q.hand) { h.t = Q.t; h.last = null; h.to = [0.3, 0.2]; }
    if (exit === 'shove') Q.bal[lose] -= 0.2; it.shoved = exit === 'shove';
    if (open) return writeSlow(d, { by: win, why: 'bind', story: { clinch } }, P);
    if (Q.bal[lose] <= 0) { it.falls = true; return writeSlow(d, { by: win, why: 'stagger', story: { shove: 1 } }, P); }
    if (R() < 0.35) { Q.from = 'near'; Q.lead = win; Q.sep = 1.1; return; }
    return apart(d, Q.t, win, exit === 'slash' ? 'slash' : 'spring');
  }
  if (end === 'slash') { const T = d.can.cutOut ? 'cutOut' : 'cutIn', g = Math.max(0.24, Q.hand[a].t + d.M.gap(a, Q.hand[a].last, T) * 1.15 - Q.t), P2 = P; P2.max = 99; const b = P2.beat(a, T, last.a === a && LEVEL[last.zone] === 'H' ? 'ribsR' : 'throat', g, R() < 0.5 ? 'air' : 'steel', null, { go: 0.05, sep: 1.12, turn: 0 }); b.def = b.res === 'air' ? 'leanBack' : 'parryOut'; if (!d.can[b.def]) b.def = null; b.power = 0.9; b.cost = 1; b.stepA = 'retreat'; b.stepD = 'retreat'; b.phrase = P.no; b.of = P.n; b.last = true; put(d, b); return apart(d, Q.t + 0.03, a, 'spring'); }
  if (end === 'shove') { Q.bal[v] -= 0.16 * CHAR[a].weight; const it = apart(d, t, a, 'shove'); it.shoved = true; it.lose = v; if (Q.bal[v] <= 0) { it.falls = true; it.dur = 0.2; Q.t = t; writeSlow(d, { by: a, why: 'stagger', story: { shove: 1 } }, P); } return; }
  apart(d, t - 0.1, a, end);
}
function apart(d, t, a, exit) { // both open the distance; whoever had the last word chooses how
  const Q = d.Q, dur = U(0.36, 0.5), sep = cfg('farDist', 2.05) * U(0.88, 1.08); Q.t = t + dur; Q.from = 'far'; Q.sep = sep; Q.calm = false;
  return put(d, { type: 'part', id: ++d.ids, t, dur, a, exit, sep });
}
function writePause(d) { // stalking: eyes locked, feet working. Length follows the round, the mood, and chance
  const Q = d.Q, H = d.heat, hurt = Q.hurt; Q.hurt = null; const m = hurt === null || hurt === undefined ? (MOOD[d.F[0].mood].wait + MOOD[d.F[1].mood].wait) / 2 : MOOD[d.F[hurt].mood].wait;
  let dur = U(cfg('circleMin', 0.3), cfg('circleMax', 0.95)) * mix(1.25, 0.8, H) * m + (Q.calm ? 0.3 : 0); const by = R() < 0.72 ? 1 : 0, still = R() < 0.2 + 0.15 * H;
  if (R() < 0.45) d.spin = -d.spin; const mood = hurt === 0 ? 'still' : hurt === 1 ? 'stalk' : still ? 'still' : by ? pickKey({ flourish: 1, stalk: 1 }) : 'stalk';
  if (mood === 'still') dur = Math.min(dur, 0.62); dur = Math.max(dur, 0.25); const sep = clamp(Q.sep, 1.8, 2.25), dir = d.spin;
  put(d, { type: 'circle', id: ++d.ids, t: Q.t, dur, dir, sep, mood, by: hurt === 1 ? 1 : by }); Q.t += dur; Q.ang += dir * dur * (mood === 'still' ? 0.1 : 0.55); Q.C.x *= 0.7; Q.C.z *= 0.7; Q.sep = sep; Q.from = 'ready'; Q.calm = false;
  if (hurt === undefined || hurt === null) if (dur > 0.5 && R() < 0.3) { // a false start: one twitches in, the other's guard answers, nothing comes
    const P = new Phrase(d, by); P.G = NOGAME; P.n = 1; P.preset = 1; const g = Math.max(0.3, d.time + 0.3 - (Q.t - dur)) + 0.05; if (g < dur) { const k = pick([['thrust', 1], ['cutIn', by], ['highThrust', 1 - by]].filter(e => d.can[e[0]])) || 'thrust';
      put(d, { type: 'beat', id: ++d.ids, t: Q.t - dur + g, a: by, d: 1 - by, tech: k, zone: k === 'cutIn' ? 'head' : 'chest', res: 'feint', def: null, power: 0.4, stepA: 'advance', stepD: 'hold', sep: 1.6, go: 0, turn: 0, drive: by, probe: true, k: 0, of: 1, phrase: 0, gap: g }); } }
  Q.hand.forEach(h => { h.t = Q.t - 0.3; h.last = null; h.to = [0.6, 0.1]; });
}
// The slow blade. S has an opening on V. The end is decided here; only the measured speed can still spoil it.
function writeSlow(d, O, P, depth = 0) {
  const Q = d.Q, S = O.by, V = 1 - S, hits = d.F[V].hits, zone = goalOf(hits), last = zone === 'throat', match = last && d.F[S].wins >= cfg('roundsToWin', 2) - 1, m = d.F[S].mood;
  const lead = { parry: 0.1, trap: 0.16, stagger: 0.2, feint: 0.1, bind: 0.08, dodge: 0.13, reversal: 0.05 }[O.why], ap = { shoulder: 0.15, ribs: 0.17, throat: 0.2 }[zone] * U(0.95, 1.1);
  let esc = cfg('escape', 0.46) * { shoulder: 0.64, ribs: 0.7, throat: 0.82 }[zone] - ({ dodge: 0.1, reversal: 0.1, trap: 0.05, stagger: 0.05 }[O.why] || 0); esc /= Math.max(1, d.urge * 0.9);
  const hurry = depth === 0 && R() < CHAR[S].hurry * (m === 'angry' ? 2.2 : 1) * (last ? 0.6 : 1), out = hurry ? 'hurry' : R() < esc ? (depth < 1 && R() < cfg('reversal', 0.3) ? 'turn' : 'break') : 'hit';
  const dur = cfg('pressTime', 0.66) * { shoulder: 0.82, ribs: 0.96, throat: 1.12 }[zone] * (match ? 1.18 : 1) * U(0.93, 1.07), outAt = +(out === 'hurry' ? U(0.3, 0.6) : U(0.42, 0.84)).toFixed(2);
  if (O.why === 'stagger' || O.why === 'dodge') put(d, { type: 'stagger', id: ++d.ids, t: Q.t, dur: lead + 0.25, a: S, d: V, why: O.why });
  const s = put(d, { type: 'slow', id: ++d.ids, t: Q.t + lead, ap, dur, a: S, d: V, zone, why: O.why, out, outAt, match, last, story: O.story || {}, phrase: P ? P.no : 0, idea: P && P.idea, game: P && P.game, leadBy: P && P.lead });
  const end = s.t + ap + (out === 'hit' ? 1 : outAt) * dur; d.hold = s; Q.t = end; Q.hand.forEach(h => { h.t = end; h.last = null; h.to = [0.4, 0]; }); Q.sep = 0.7; Q.free = [end, end]; Q.dodges = [0, 0]; Q.lead = null; Q.hurt = null;
  if (out === 'hit') {
    if (last) { const kd = match ? 2.0 : 1.5; put(d, { type: 'kill', id: ++d.ids, t: end, dur: kd, a: S, d: V, last: match }); put(d, { type: 'finish', id: ++d.ids, t: end + kd, dur: match ? 30 : 2, a: S, d: V, last: match }); Q.from = 'end'; }
    else { const h = put(d, { type: 'hurt', id: ++d.ids, t: end, dur: U(0.5, 0.62), a: S, d: V, zone }); Q.t = end + h.dur; Q.from = 'far'; Q.sep = 2.1; Q.calm = true; Q.hurt = V; }
  } else if (out === 'turn') writeSlow(d, { by: V, why: 'reversal', story: {} }, P, depth + 1), s.next = true, d.hold = s;
  else if (out === 'break' && R() < 0.45) { Q.from = 'near'; Q.lead = V; } // he is out, and he is angry: straight back at him
  else apart(d, end, V, out === 'hurry' ? 'shove' : R() < 0.4 ? 'shove' : 'spring');
}
function locate(d) {
  const a = d.M.F[0].pos, b = d.M.F[1].pos, Q = d.Q, C = Q.C; C.x = (a.x + b.x) / 2; C.z = (a.z + b.z) / 2; Q.ang = Math.atan2(b.x - a.x, b.z - a.z);
  for (const it of d.live.concat(d.plan)) {
    if (it.type === 'beat' && !it.done) { const u = it.drive ? -1 : 1; C.x += Math.sin(Q.ang) * u * it.go; C.z += Math.cos(Q.ang) * u * it.go; Q.ang += it.turn; }
    else if (it.type === 'circle' && it.t + it.dur > d.time) { const k = Math.min(1, (it.t + it.dur - d.time) / it.dur); Q.ang += it.dir * it.dur * k * (it.mood === 'still' ? 0.1 : 0.55); C.x *= 1 - 0.3 * k; C.z *= 1 - 0.3 * k; }
    else if (it.type === 'bind' && !it.entered) Q.ang += it.turn;
  }
}
function extend(d) {
  const Q = d.Q; locate(d); if (Q.from === 'far') writePause(d); else if (Q.from === 'ready' || Q.from === 'near') writePhrase(d);
}

// ---- What really happens -------------------------------------------------------------------------
const tag = (d, i, s) => { d.tag = { who: d.F[i].id, s, t: 0 }; };
const say = (d, type, o) => { if (d.events.length < 300) d.events.push(Object.assign({ type }, o)); };
const at = (d, i, y = 1.2) => { const p = d.M.F[i].pos; return V3(p.x, y, p.z); };
const between = (d, y) => at(d, 0, y).lerp(at(d, 1, y), 0.5);
const toward = (d, a) => at(d, 1 - a).sub(at(d, a)).setY(0).normalize();
function contact(d, it, info) { // called by SB.Motion on the step the blade arrives
  if (it.done || it.type !== 'beat') return; it.done = true;
  const S = d.F[it.a], V = d.F[it.d], v = info.tipV || 0, p = info.p ? info.p.clone() : between(d, 1.3), dir = info.dir ? info.dir.clone() : toward(d, it.a);
  if (it.device) V.seen[it.device] = (V.seen[it.device] || 0) + 1; if (it.game === 'door' && it.k === 0) S.seen.door = (S.seen.door || 0) + 1;
  if (it.probe) return; if (it.res !== 'feint') { S.stat.thrown++; S.effort = Math.min(1, S.effort + 0.13); d.strikes.push(d.time); d.lastContact = d.time; }
  if (v) d.speed[it.tech] = mix(d.speed[it.tech], clamp(v / mix(0.8, 1.15, it.power), 3, 20), 0.12);
  switch (it.res) {
    case 'steel': V.stat.parried++; say(d, 'clash', { p, dir, v: it.clean ? 1 : clamp(v / 12, 0.45, 0.9) }); if (it.clean) { tag(d, it.d, it.seen ? 'Not twice' : 'Parry'); d.dip = 0.14; } break;
    case 'hand': case 'trap': V.stat.parried++; say(d, 'slap', { p, v: it.res === 'trap' ? 0.9 : 0.6 }); if (it.res === 'trap') tag(d, it.d, 'Trap'); break;
    case 'air': V.stat.dodged++; V.effort = Math.min(1, V.effort + 0.1); if (it.read) tag(d, it.a, 'Dodge read'); break;
    case 'feint': if (it.bite) tag(d, it.a, 'Feint'); break;
    case 'shield': {
      if ((info.reach || 0) > 0.3) break;                    // the blade never got there
      if (v <= cfg('shieldSpeed', 1.6)) { if (it.falls) replan(d, null); break; } // the rule is the measured speed: too slow to bounce, and nothing holds him for a slow blade
      S.stat.bounced++; say(d, 'bounce', { p, dir, who: V.id, v: clamp(v / 10, 0.4, 1.3), speed: v }); V.s.shield.hot = 1; V.s.shield.at.copy(p); V.s.shield.age = 0; if (v > 9) d.dip = Math.max(d.dip, 0.1);
      V.balance -= cost(d, v, it.cost || 1); S.landed.push(d.time); while (S.landed[0] < d.time - 4) S.landed.shift();
      if (it.falls && V.balance < 0.07) { V.balance = 0; say(d, 'stagger', { p: at(d, it.d, 0) }); tag(d, it.a, 'Off balance'); }
      else if (it.falls) replan(d, null);                    // he should have gone down, but the blow was lighter than that
      else if (V.balance <= 0 && !d.hold) { V.balance = 0; say(d, 'stagger', { p: at(d, it.d, 0) }); tag(d, it.a, 'Off balance'); replan(d, { by: it.a, why: 'stagger', story: {} }); }
      else if (V.balance <= 0) V.balance = 0.03;
    }
  }
}
// Something changed: drop what was still to come and write on from where they stand
function replan(d, open) { d.redo = { open }; }
function rewrite(d) {
  const { open, exit, a } = d.redo; d.redo = null; const now = d.time, Q = d.Q; d.replans++; d.M.cut(now); d.plan.length = 0; d.live = d.live.filter(it => it.t <= now); d.hold = null;
  const A0 = d.M.F[0].pos, B = d.M.F[1].pos; Object.assign(Q, { t: now, from: 'near', lead: null, hurt: null }); Q.C = { x: (A0.x + B.x) / 2, z: (A0.z + B.z) / 2 }; Q.ang = Math.atan2(B.x - A0.x, B.z - A0.z); Q.sep = clamp(Math.hypot(B.x - A0.x, B.z - A0.z), 0.7, 1.15); Q.bal = d.F.map(F => F.balance);
  Q.hand.forEach(h => { h.t = now; }); Q.free = [now, now]; if (open) writeSlow(d, open, null); else if (exit) apart(d, now, a, exit);
}
function enter(d, it) { // a scene begins
  const S = it.a !== undefined ? d.F[it.a] : null, V = it.d !== undefined ? d.F[it.d] : null;
  switch (it.type) {
    case 'intro': d.phase = 'intro'; break;
    case 'circle': d.phase = 'circle'; break;
    case 'close': d.phase = 'fight'; break;
    case 'part': if (it.shoved) { const l = d.F[1 - it.a]; say(d, 'slap', { p: at(d, 1 - it.a, 1.3), v: 1 }); if (it.lose !== undefined) { l.balance -= 0.16 * CHAR[it.a].weight; if (it.falls || l.balance < 0) { l.balance = 0; say(d, 'stagger', { p: at(d, 1 - it.a, 0) }); tag(d, it.a, 'Shoved'); } } } break;
    case 'bind': { d.phase = 'fight'; const p = between(d, it.kind === 'clinch' ? 1.3 : 1.45); d.lastContact = d.time; if (it.kind === 'clinch') say(d, 'slap', { p, v: 0.8 }); else { say(d, 'clash', { p, v: 0.8, dir: toward(d, it.a) }); say(d, 'grind', { p, dur: it.dur }); } break; }
    case 'slow': d.phase = 'slow'; S.stat.slow++; it.touch = it.t + it.ap; it.over = 0; d.cur = it; say(d, 'slow', { who: S.id }); break;
    case 'kill': d.phase = 'kill'; break;
  }
}
function leaveBind(d, it) { const l = 1 - it.win; say(d, it.kind === 'clinch' ? 'slap' : 'clash', { p: between(d, 1.4), v: 1, dir: toward(d, it.win) }); if (it.shoved) d.F[l].balance = Math.max(0, d.F[l].balance - 0.2); if (it.falls) { say(d, 'stagger', { p: at(d, l, 0) }); } tag(d, it.win, it.falls || it.exit === 'shove' ? 'Shoved' : 'Bind won'); }

// The press itself: the tip is watched on every step
function press(d, dt) {
  const s = d.cur; if (!s) return; const S = d.F[s.a], V = d.F[s.d], m = d.M.F[s.a], p = clamp((d.time - s.touch) / s.dur, 0, 1);
  d.slowNow.who = S.id; d.slowNow.p.copy(m.tip); d.slowNow.progress = p; d.slow = d.slowNow; if (d.time < s.touch) return;
  const sh = V.s.shield; sh.press = Math.max(sh.press, 0.25 + 0.75 * p); sh.at.copy(m.tip); sh.age = 0; V.effort = S.effort = Math.min(1, V.effort + dt * 1.2);
  if (p > 0.08 && p < 0.97 && m.tipV > cfg('shieldSpeed', 1.6)) s.over++; else s.over = 0;
  if (s.over > 1) { // he hurried, and the shield treats it like any fast blade
    endSlow(d); sh.hot = 1; say(d, 'bounce', { p: m.tip.clone(), dir: toward(d, s.a), who: V.id, v: 0.7, speed: m.tipV }); tag(d, s.d, 'Too fast'); d.hurried++; S.luck[s.idea] = (S.luck[s.idea] || 0) - 1;
    if (s.out === 'hurry') d.hold = null; else d.redo = { exit: 'shove', a: s.d }; return;
  }
  if (s.out !== 'hit' && p >= s.outAt + (s.out === 'hurry' ? 0.12 : 0)) {
    endSlow(d); say(d, 'clash', { p: m.tip.clone(), v: 0.7, dir: toward(d, s.d) });
    if (s.out === 'turn') { tag(d, s.d, 'Reversal'); d.hold = d.plan.concat(d.live).find(x => x.type === 'slow' && x.t > s.t) || null; }
    else { tag(d, s.d, 'Broke free'); d.hold = null; S.balance = Math.max(0.2, S.balance - 0.12); }
  } else if (p >= 1) cleanHit(d, s);
}
function endSlow(d) { d.cur = null; d.slow = null; say(d, 'slowEnd', {}); d.phase = 'fight'; d.lastContact = d.time; }
const COUNT = ['', '', '', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
function caption(d, s) { // why it landed, in plain words, and only what really happened
  const S = d.F[s.a].name, V = d.F[s.d].name, o = s.story, low = goalOf(d.F[s.d].hits) === 'ribs';
  switch (s.why) {
    case 'parry': return o.seen ? `${S} had seen that feint before. One clean parry, then the slow blade.` : o.door ? `${S} left a gap on purpose. ${V} struck at it, and ${S} was ready.` : `${S} parried cleanly and went in slow before ${V} could recover.`;
    case 'trap': return o.spin ? `${V} spun. ${S} stepped inside the turn, held the arm and went in slow.` : o.touch >= 2 ? `${o.touch === 2 ? 'Twice' : 'Again and again'} ${S} touched that wrist. Then the hand closed, and the blade went in.` : `${S} caught ${V}'s wrist and held it while the blade went in.`;
    case 'dodge': return o.again ? `${V} dodged once too often. ${S} was waiting where it ended.` : `${V} dodged and landed off balance. ${S} was already there.`;
    case 'stagger': { const n = d.F[s.a].burst; return o.shove ? `${S} shoved ${V} off balance and followed with the slow blade.` : n >= 3 ? `${COUNT[Math.min(n, 10)]} fast blows broke ${V}'s footing. The slow one went in.` : `${V} let too many fast blows land and lost footing.`; }
    case 'feint': return o.bait ? `${S} held out a wrist as bait. ${V} reached for it and left the ${ZWORD[s.zone]} open.` : o.twice ? (low ? `${S} struck high twice. ${V} guarded high, and the slow blade came in below.` : `${S} went low twice. ${V}'s guard sank, and the slow blade came in over it.`) : `${S} feinted ${o.feint === 'H' ? 'high' : 'low'}. ${V} parried a blow that never came and left the ${ZWORD[s.zone]} open.`;
    case 'bind': return o.clinch ? `Chest to chest, ${S} won the struggle and worked the blade inside.` : `${S} won the bind and turned the blade inside.`;
    case 'reversal': return `${S} turned ${V}'s slow blade back on its owner.`;
  }
}
function cleanHit(d, s) {
  const S = d.F[s.a], V = d.F[s.d], text = caption(d, s); endSlow(d); d.hold = null; V.hits++; S.stat.clean++; V.s.hits = V.hits; V.s.shield.press = 1;
  const last = V.hits >= cfg('hitsToWin', 3), piece = Math.min(3, last ? 3 : V.hits); V.s.wounds.push({ zone: s.zone, age: 0 });
  d.say = { s: text, who: S.id, t: 0, last }; d.lastWhy = text; d.tag = null; say(d, 'break', { p: d.M.F[s.a].tip.clone(), dir: toward(d, s.a), who: V.id, piece, last });
  d.log.push({ t: d.time, real: d.real, by: s.a, why: s.why, zone: s.zone, idea: s.idea, round: d.round }); S.luck[s.leadBy === s.a ? s.idea : s.game] = (S.luck[s.leadBy === s.a ? s.idea : s.game] || 0) + 1; if (s.leadBy === s.d) V.luck[s.idea] = (V.luck[s.idea] || 0) - 1;
  S.balance = V.balance = 1; d.Q.bal = [1, 1]; d.heat = clamp((d.F[0].hits + d.F[1].hits) * 0.2 + 0.1 * (d.round - 1), 0, 1);
  // each takes it his own way: Bone goes quiet, then strikes first; Ink storms back, then starts to think
  V.mood = s.d === 0 ? (V.hits > 1 ? 'bare' : 'cold') : V.hits > 1 && S.hits < 2 || s.why === 'trap' && V.mood === 'angry' ? 'sly' : 'angry'; S.mood = 'sure';
  if (last) { d.phase = 'kill'; d.killT = 0; V.dead = V.s.dead = true; d.killer = s.a; d.killLast = !!s.match; }
}
function newRound(d) {
  d.F.forEach((F, i) => { F.hits = 0; F.balance = 1; F.dead = false; F.landed.length = 0; F.effort = 0.25; Object.assign(F.s, { hits: 0, balance: 1, dead: false, effort: 0.25 }); F.s.wounds.length = 0; F.s.shield.hot = F.s.shield.press = 0; F.s.shield.age = 9; if (d.round > 1) F.mood = i === d.killer ? 'sure' : i ? 'sly' : 'cold'; else F.mood = 'calm'; });
  const t = d.time, dur = d.round === 1 ? 1.6 : 1.1; d.M.reset(t); d.plan.length = 0; d.live.length = 0; Object.assign(d, { hold: null, cur: null, slow: null, redo: null, phase: 'intro', killT: -1, finish: 0, fade: 1, say: null, tag: null, heat: 0.1 * (d.round - 1), sinceTurn: 0, nearRun: 0, lastEnd: null, timeScale: 1, tsV: 0, lastContact: t });
  d.Q = { t: t + dur, from: 'far', lead: null, hurt: null, calm: false, gap: 0, sep: 2.2, C: { x: 0, z: 0 }, ang: Math.PI / 2, bal: [1, 1], free: [t, t], dodges: [0, 0], hand: [0, 1].map(() => ({ t, last: null, to: [0.6, 0.1] })), exp: [{}, {}], lines: [[], []] };
  put(d, { type: 'intro', id: ++d.ids, t, dur, round: d.round }); d.F.forEach((F, i) => { F.pose = d.M.F[i].pose || F.pose; if (F.pose && F.prev && F.prev !== F.pose) F.prev.copy(F.pose); if (F.vp && F.pose) F.vp.copy(F.pose); }); say(d, 'reset', {});
}

// ---- Time: soft curves only ------------------------------------------------------------------------
function clocks(d, dt, real) {
  let to = 1; const s = d.cur || d.live.find(x => x.type === 'slow' && !x.entered && x.t - d.time < 0.1), deep = cfg('slowTime', 0.35);
  if (d.phase === 'kill') to = d.killT < (d.killLast ? 1.5 : 0.8) ? deep * 0.85 : d.killT < (d.killLast ? 2.6 : 1.6) ? 0.7 : 1;
  else if (s) { const p = s.touch ? (d.time - s.touch) / s.dur : -1, floor = { shoulder: 1.5, ribs: 1.25, throat: 1 }[s.zone] * deep * (s.match ? 0.88 : 1); to = p < 0 ? 0.72 : p < 0.25 ? mix(0.72, floor, p * 4) : floor; }
  const w = to > d.ts ? 7 : 10, k = Math.min(real, 0.02); d.tsV += (w * w * (to - d.ts) - 2 * w * d.tsV) * k; d.ts = clamp(d.ts + d.tsV * k, 0.15, 1); // critically damped, in the viewer's time
  if (d.dip > 0 && d.dipT < 0) { d.dipT = 0; d.dipK = d.dip; d.dip = 0; } let dip = 0; // a hard impact leans on time for a tenth of a second
  if (d.dipT >= 0) { d.dipT += real; const x = d.dipT / 0.065; dip = d.dipK * x * Math.exp(1 - x); if (d.dipT > 0.45) d.dipT = -1; } else d.dip = 0;
  d.timeScale = d.ts * (1 - dip);
  if (d.say) d.say.t += real; if (d.tag) { d.tag.t += real; if (d.tag.t > 0.9) d.tag = null; }
  d.fade = Math.max(0, d.fade - real * 2.2);
  d.urge = clamp(1.02 + (d.real - 4 - 6.4 * (d.log.length + 0.5) - 3.4 * (d.round - 1)) / 12, 0.62, 2.4); // a long wait makes both bolder, a rush of hits makes both careful
  if (d.killT >= 0) {
    d.killT += real; const k = d.killT, L = d.killLast, amber = L ? 3.4 : 2.2, end = L ? 4.8 : 3.2;
    d.finish = smooth(k / 0.16) * (1 - smooth((k - amber) / 0.7)); if (!L) d.fade = Math.max(d.fade, smooth((k - end + 0.4) / 0.38));
    if (k > end) { const W = d.F[d.killer]; W.wins++; d.killT = -1; if (W.wins >= cfg('roundsToWin', 2)) { d.phase = 'over'; d.over = true; d.winner = W; d.finish = 0; } else { d.round++; newRound(d); } }
  }
}

// ---- One step ------------------------------------------------------------------------------------
function step(d, dt) {
  R = d.rnd; const real = dt / d.timeScale; d.time += dt; if (!d.over) d.real += real;
  d.F.forEach(F => { if (F.pose && F.prev) F.prev.copy(F.pose); }); clocks(d, dt, real); const now = d.time;
  let guard = 0; if (d.phase !== 'kill' && !d.over) while (!d.hold && d.Q.t < now + 1.25 && guard++ < 6) extend(d);
  d.plan.sort((a, b) => a.t - b.t); while (d.plan.length && d.plan[0].t < now + 0.95) { const it = d.plan.shift(); d.M.push(it); d.live.push(it); }
  for (const it of d.live) if (it.type !== 'beat' && !it.entered && it.t <= now) { it.entered = true; enter(d, it); }
  d.M.step(now, dt);
  for (const it of d.live) if (it.type === 'beat' && !it.done && now > it.t + 0.05) { const m = d.M.F[it.a]; d.missed++; contact(d, it, { p: m.tip, tipV: m.tipPeak || m.tipV, reach: 0 }); } // the performer never called: judge by what the blade does
  for (const it of d.live) if (it.type === 'bind' && !it.left && now >= it.t + it.dur) { it.left = true; leaveBind(d, it); }
  press(d, dt); if (d.redo) rewrite(d); while (d.live.length && d.live[0].t + (d.live[0].dur || 0) + (d.live[0].ap || 0) < now - 0.4) d.live.shift();
  while (d.strikes.length && d.strikes[0] < now - 1) d.strikes.shift(); d.peak = Math.max(d.peak, d.strikes.length);
  let next = null; for (const it of d.live) if (it.type === 'beat' && !it.done && it.t - now < 0.3) { next = it; break; }
  d.F.forEach((F, i) => {
    const m = d.M.F[i], s = F.s, fight = d.phase === 'fight'; F.pose = m.pose || F.pose; F.vel.copy(m.vel); F.tipV = m.tipV; if (!d.cur) F.balance = regen(F.balance, dt, fight);
    F.effort += ((d.phase === 'intro' ? 0.12 : 0.28) - F.effort) * Math.min(1, dt * 0.45); s.balance += (F.balance - s.balance) * Math.min(1, dt * 14); s.effort = F.effort; s.shield.hot *= Math.exp(-dt * 11); s.shield.press = Math.max(0, s.shield.press - dt * 3.2); s.shield.age += dt; for (const w of s.wounds) w.age += dt;
    if (F.landed.length) F.burst = F.landed.filter(t => t > now - 4).length; else F.burst = d.cur ? F.burst : 0;
    if (m.tipV > 6.5 && !F.air && now - F.whoosh > 0.14) { F.air = true; F.whoosh = now; say(d, 'whoosh', { p: m.tip.clone(), v: clamp(m.tipV / 11, 0.3, 1.2) }); } else if (m.tipV < 4.5) F.air = false;
    F.act = F.dead ? 'dying' : d.phase === 'kill' || d.over ? 'killer' : d.cur ? (d.cur.a === i ? 'slow' : 'held') : next ? (next.a === i ? 'attack' : next.res === 'steel' ? 'parry' : next.res === 'air' ? 'dodge' : next.def ? 'check' : 'guard') : d.live.some(x => x.type === 'bind' && x.t <= now && now < x.t + x.dur) ? 'bind' : d.live.some(x => (x.type === 'hurt' || x.type === 'stagger') && x.t <= now && now < x.t + x.dur && x.d === i) ? 'hurt' : 'guard';
  });
}

// ---- Making one, and starting again ------------------------------------------------------------------
function create(o = {}) {
  const Rig = SB.Rig, rigs = Rig ? CHAR.map(c => Rig.get(c.id)) : [null, null], M = SB.Motion.create(rigs);
  const d = { M, events: [], slowNow: { who: '', p: V3(), progress: 0 }, F: CHAR.map((c, i) => ({ i, id: c.id, name: c.name, pose: M.F[i].pose || null, prev: Rig ? new Rig.Pose(rigs[i]) : null, vp: Rig ? new Rig.Pose(rigs[i]) : null, vel: V3(), s: { hits: 0, balance: 1, effort: 0.25, dead: false, wounds: [], shield: { hot: 0, press: 0, at: V3(), age: 9 } } })) };
  M.onContact = (it, info) => contact(d, it, info || {}); M.onEvent = e => { if (e.type !== 'whoosh') { if (e.who !== undefined && typeof e.who === 'number') e.who = CHAR[e.who].id; d.events.push(e); } };
  return restart(d, o.seed);
}
function restart(d, seed) {
  if (seed === undefined || seed === null) seed = typeof rng === 'function' ? Math.floor(rng() * 4294967296) : 7;
  const names = o => (Array.isArray(o) ? o : Object.keys(o || {})), T = names(d.M.techniques || SB.Motion.techniques), D = names(d.M.defences || SB.Motion.defences); d.can = {}; // only what the performer can play
  for (const k in TECH) if (!T.length || T.includes(k)) d.can[k] = 1; for (const k in DEF) if (!D.length || D.includes(k)) d.can[k] = 1;
  R = d.rnd = stream(seed); d.events.length = 0; d.speed = {}; for (const k in TECH) d.speed[k] = d.speed[k] || TECH[k].v;
  Object.assign(d, { seed, time: 0, real: 0, round: 1, over: false, winner: null, lastWhy: '', peak: 0, finish: 0, spin: R() < 0.5 ? 1 : -1, plan: [], live: [], strikes: [], past: [], log: [], ids: 0, phrases: 0, replans: 0, missed: 0, hurried: 0, urge: 1, heat: 0, ts: 1, tsV: 0, dip: 0, dipT: -1, dipK: 0, killer: 0, killLast: false });
  for (const F of d.F) Object.assign(F, { wins: 0, hits: 0, balance: 1, effort: 0.25, dead: false, mood: 'calm', seen: {}, luck: {}, used: [], landed: [], burst: 0, whoosh: -1, air: false, tipV: 0, act: 'guard', stat: { thrown: 0, bounced: 0, parried: 0, dodged: 0, slow: 0, clean: 0 } });
  newRound(d); return d;
}
SB.Duel = { create, step, restart, IDEAS, GAMES, TECH, DEF };
})();
