// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does the twenty-year firm feel better as a real 3D office you can move around in?
// Date: 2026-12-28
// The game around the rules: the clock, stops, orders, sound, saving, what each button does, taps on the office, and the loop.
// It shows only what Sim's public functions say, and never knows or hints at the next month.
'use strict';
const params = new URLSearchParams(location.search), STEP = 1 / 60, clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
const events = [], $ = UI.$, calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), manual = params.get('manual') === '1';

// ---- State. S is the firm and is saved; A is what is on screen now (of it, only the hints already seen are saved).
let S, scene = 'title', saved = null;
const FAST = 2;
const fresh = () => ({ screen: 'office', back: [], tab: 0, sheet: null, speed: 0, acc: 0, queue: [], ev: null, was: 1, after: null, banners: [], bt: 0, tip: null, ghost: null, ask: false, note: null, shake: null, dcash: null, k: 0, erase: false,
  card: null, dive: null, visit: null, touched: -99, hint: null, hintGone: 0, openT: 0, returned: false, shown: {}, waitTip: false, home: true });
const A = { sel: FUND, range: 1, t: 0, wt: 0, guard: 0, seen: {}, ...fresh() };

// ---- Sound: a few chip blips, started by the first touch
let audio = null, muted = false;
function startAudio() {
  try {
    if (!audio) { const ac = window.GAME_AUDIO || new (window.AudioContext || window.webkitAudioContext)(), o = ac.createGain(); o.gain.value = muted ? 0 : tune.volume; o.connect(ac.destination); audio = { ac, out: o }; }
    if (audio.ac.state !== 'running') audio.ac.resume(); // iOS also says 'interrupted', after a call
  } catch (e) { audio = null; }
}
function setMuted(m) { muted = m; if (audio) audio.out.gain.value = m ? 0 : tune.volume; }
function notes(list, type = 'square', vol = 0.12) { // [frequency, start, length]
  if (!audio || muted) return;
  for (const [f, at, len] of list) {
    const t = audio.ac.currentTime + at, o = audio.ac.createOscillator(), g = audio.ac.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.out); o.start(t); o.stop(t + len);
  }
}
const sfx = {
  tap: () => notes([[520, 0, 0.04]], 'square', 0.05), buy: () => notes([[392, 0, 0.07], [523, 0.07, 0.1]]),
  win: () => notes([[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08], [1047, 0.24, 0.2]]), lose: () => notes([[330, 0, 0.12], [262, 0.12, 0.12], [196, 0.24, 0.25]], 'triangle', 0.25),
  bell: () => notes([[1319, 0, 0.5], [1760, 0, 0.35], [1319, 0.28, 0.6]], 'sine', 0.16), ring: () => notes([0, 0.1, 0.2, 0.45, 0.55, 0.65].map((t, i) => [i % 2 ? 1100 : 900, t, 0.09])),
  crash: () => notes([0, 0.3, 0.6, 0.9].flatMap(t => [[440, t, 0.15], [311, t + 0.15, 0.15]]), 'sawtooth', 0.12), no: () => notes([[160, 0, 0.1]], 'square', 0.08),
  page: () => notes([[660, 0, 0.03], [495, 0.04, 0.04]], 'triangle', 0.08),
  place: () => notes([[110, 0, 0.12], [660, 0.1, 0.08], [880, 0.18, 0.14]]),
};

// ---- Saving: this browser at once; and, when the page is opened from Claude, your private copy too
const KEY = 'small-cap-3d-1';
let cloud = null, sending = false, again = false;
const good = s => { const q = s && s.S; return !!q && q.v === 2 && Number.isFinite(q.cash) && Number.isInteger(q.month) && Array.isArray(q.co) && q.co.length === 12 && Array.isArray(q.p) && q.p.length === 15 && Array.isArray(q.lots) && q.lots.length === 15 && !!q.h && sound(q); };
let whole = null; // a new firm, to know every part a save must have
/** A save that cannot be shown and played on is no save: better a new firm than a dead title screen. */
function sound(q) {
  try {
    const t = JSON.parse(JSON.stringify(q)); whole = whole || Sim.newRun(1); for (const k in whole) if (!(k in t) || Array.isArray(whole[k]) && !Array.isArray(t[k])) return false; if (t.offers.length !== whole.offers.length || !t.p.every(Number.isFinite) || t.desks.length < 2) return false;
    for (let i = 0; i < 15; i++) if (!Sim.view(t, i).name) return false;
    Sim.yearReport(t); if (!Number.isFinite(Sim.worth(t))) return false; if (t.phase === 'month') { Sim.nextMonth(t); if (!Number.isFinite(Sim.worth(t))) return false; } return true;
  } catch (e) { return false; }
}
function save(send) {
  if (scene !== 'play' || manual && !params.get('save')) return;
  saved = { S, seen: A.seen, muted, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode: the run lasts as long as the page */ }
  if (send) push();
}
async function push() {
  if (!cloud || !saved) return; if (sending) { again = true; return; }
  sending = true; try { await cloud.set({ json: JSON.stringify(saved), at: saved.at }); } catch (e) { /* the local save stands */ }
  sending = false; if (again) { again = false; push(); }
}
function loadLocal() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (good(s)) { saved = s; setMuted(!!s.muted); } } catch (e) { saved = null; } }
async function loadCloud() {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const doc = db.doc('data/users/' + id + '/small-cap-3d'), snap = await doc.get();
    if (snap.exists) { const s = JSON.parse(snap.data().json); if (scene === 'title' && good(s) && (!saved || s.at > saved.at)) { saved = s; showSaved(); } }
    cloud = doc; if (saved) push();
  } catch (e) { /* no cloud copy here */ }
}

// ---- Starting, and moving between screens
let dirty = true;
const copy = q => JSON.parse(JSON.stringify(q));
function showSaved() { S = saved ? copy(saved.S) : Sim.newRun(1); World.reset(S); dirty = true; }
function begin(anew) {
  const old = !anew && saved;
  S = old ? copy(saved.S) : Sim.newRun(Number(params.get('seed')) || (Date.now() % 2147483647));
  Object.assign(A, fresh(), { sel: FUND, speed: old ? 0 : 1, seen: old ? { ...saved.seen } : {} });
  scene = 'play'; Cam.drifting(false); World.reset(S); paint(); frame3d(true); Cam.home();
  if (S.phase !== 'month') { A.sheet = 'end'; A.speed = 0; }
  dirty = true; save(true);
}
/** Open a page; Back returns to where you were. */
function go(screen, set) {
  if (A.screen === 'office') { Cam.halt(); Cam.drop(); if (A.card) A.card = null; } A.dive = null;
  if (screen === 'market' && !A.seen.waits) { A.seen.waits = true; A.waitTip = true; } if (A.screen !== screen) A.back.push(A.screen); Object.assign(A, { screen, sheet: null, note: null }, set); dirty = true;
}
function back() { A.screen = A.back.pop() || 'office'; A.note = null; A.waitTip = false; dirty = true; if (A.screen === 'office') { A.returned = true; paint(); frame3d(); Cam.leave(); World.sync(S); } }
const openCo = i => go('company', { sel: i });
function tip(a, b, hold) { A.tip = { a, b, until: A.t + (hold || tune.tip_seconds) }; $('say').textContent = a + ': ' + b; }
function setSpeed(v) { if (S.phase !== 'month') return; A.speed = v; sfx.tap(); dirty = true; if (!v) save(true); }

// ---- A month goes by
function turn() {
  if (S.phase !== 'month') return;
  const cash = S.cash, before = Sim.invested(S), ev = Sim.nextMonth(S), fast = A.speed === FAST;
  A.acc = 0; A.note = null; A.tip = null; A.dcash = { v: S.cash - cash, until: A.t + tune.cash_seconds }; dirty = true;
  hear(ev, fast); arrivals(World.sync(S)); feel(before, ev, fast); save(!fast);
}
const RANK = { bust: 9, list: 5, div: 7, jump: 4, wave: 4, offer: 3, news: 1 };
function hear(ev, fast) {
  A.banners = A.banners.filter(b => b.type === 'arrive' && !b.showed); A.bt = 0;
  const mine = e => e.i >= 0 && S.lots[e.i].length > 0;
  for (const e of ev) {
    events.push(e.type);
    if (e.type === 'div') {
      World.visit('post'); World.coins(Math.max(2, Math.min(14, Math.round(e.amount / 8)))); World.react('div'); if (!fast) sfx.buy();
      if (!A.seen.div) { A.seen.div = true; A.queue.push({ ...e, type: 'firstdiv' }); continue; }
    }
    if (e.type === 'over' || e.type === 'done') { A.queue.push(e); continue; }
    if (e.stop) A.queue.push(e); else if (RANK[e.type]) A.banners.push({ ...e, rank: RANK[e.type] + (mine(e) ? 4 : 0) });
  }
  // a holding that moved a lot is felt, even when nobody says why
  let top = null; for (const i of Sim.holdings(S)) { const r = S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0; if (Math.abs(r) >= 0.15 && (!top || Math.abs(r) > Math.abs(top.r))) top = { i, r }; }
  if (top && !calm) A.shake = { i: top.i, until: A.t + tune.shake_seconds };
  A.banners.sort((a, b) => b.rank - a.rank); A.banners.length = Math.min(3, A.banners.length); A.bt = bannerTime();
  if (A.banners.length && !fast) $('say').textContent = A.banners[0].text;
  const last = e => e.type === 'crash' ? 1 : e.type === 'over' || e.type === 'done' ? 2 : 0; A.queue.sort((a, b) => last(a) - last(b)); // a crash comes after the year, so See market goes straight there
  if (A.queue.length && !A.sheet) { A.was = A.speed; A.speed = 0; nextStop(); }
  else if (!fast) sfx.page();
}
const bannerTime = () => A.banners.length && A.banners[0].type === 'arrive' ? look.arrive_seconds : tune.banner_seconds;
/** Who or what is new in the office: said at the top, and the camera goes to see one of them when nobody is touching it. */
function arrivals(list) {
  for (const a of list) A.banners.unshift({ type: 'arrive', who: a.kind, id: a.id, i: -1, text: a.text, pos: a.pos, rank: 20 });
  const first = list.find(a => a.kind === 'person') || list.find(a => a.kind === 'area'); if (first) A.visit = first;
  if (list.length) { A.banners.sort((a, b) => b.rank - a.rank); A.banners.length = Math.min(5, A.banners.length); A.bt = bannerTime(); if (!A.sheet) $('say').textContent = A.banners[0].text; dirty = true; }
}
/** The whole office reacts to the month that has just been. */
function feel(before, ev, fast) {
  if (ev.some(e => e.type === 'crash')) return World.react('crash'); if (fast || A.sheet || !(before > 0)) return;
  const ch = Sim.holdings(S).reduce((a, i) => { const q = S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0, w = Sim.view(S, i).value; return a + w - w / (1 + q); }, 0) / before; if (ch >= look.feel_good) World.react('good'); else if (ch <= -look.feel_bad) World.react('bad');
}
function nextStop() {
  const e = A.ev = A.queue.shift(); dirty = true; if (!e) return;
  A.sheet = e.type === 'year' ? 'year' : e.type === 'over' || e.type === 'done' ? 'end' : 'stop';
  $('say').textContent = e.text || '';
  const mv = e.i >= 0 && S.prev[e.i] > 0 ? S.p[e.i] - S.prev[e.i] : 0;
  if (e.type === 'crash') sfx.crash();
  else if (e.type === 'goal') { sfx.win(); World.react('goal', `The firm is worth ${usd(e.amount)}!`); }
  else if (e.type === 'year') sfx.bell();
  else if (e.type === 'venture') { if (e.amount > e.put) { sfx.win(); World.react('shot', { text: `A long shot paid ${usd(e.amount)}!`, win: true }); } else { sfx.lose(); World.react('shot', { text: 'A long shot did not work out.', win: false }); } }
  else if (e.type === 'jump' && mv > 0 || e.type === 'done') sfx.win();
  else if (e.type === 'firstdiv') sfx.buy(); else if (e.type === 'wave') sfx.ring(); else sfx.lose();
  if (e.type === 'bust') World.react('loss', `A company closed and took ${usd(-e.amount)} with it.`);
}
/** Closes a stop. The clock goes on at normal speed if it was running, or stays paused if you go to look at something. */
function carry(see) {
  sfx.tap(); if (see) A.after = see; A.sheet = null; dirty = true;
  if (A.queue.length) return nextStop();
  A.speed = A.was && !A.after ? 1 : 0; if (A.after) { const f = A.after; A.after = null; f(); }
  save(true);
}

// ---- Orders
function doBuy(dollars) {
  const i = A.sel, r = Sim.buy(S, i, dollars); if (!r) return sfx.no();
  sfx.buy(); A.sheet = null; events.push('buy'); A.note = { text: `Bought ${pieces(r.shares)} for ${usd(r.cost)}. Fee ${fee(r.fee)}.` };
  World.react('buy', `Bought ${short(S, i)} for ${usd(r.cost)}.`); save(true);
}
function doSell(part) {
  const i = A.sel, r = Sim.sell(S, i, part); if (!r) return sfx.no(); const up = r.gain >= 0;
  A.sheet = null; events.push('sell'); if (r.tax > 0 || r.gain > 0) A.seen.tax = true; (up ? sfx.win : sfx.lose)();
  A.note = { text: `Sold. You got ${usd(r.get)}, ${up ? `a gain of ${usd(r.gain - r.tax)}` : `a loss of ${usd(-r.gain)}`}.`, bad: !up };
  World.react(up ? 'gain' : 'loss', `Sold ${short(S, i)} at a ${up ? 'gain' : 'loss'}.`); save(true);
}
function doShot(dollars) {
  const o = S.offers[A.k]; if (!Sim.venture(S, A.k, dollars)) return sfx.no();
  sfx.buy(); A.sheet = null; events.push('venture'); A.note = { text: `${usd(dollars)} is out at sea with ${o.name}.` }; save(true);
}

// ---- Going closer to people, desks and areas
const target = id => World.targets().find(t => t.id === id) || null, tall = t => t.kind === 'area' ? 0 : t.h * 0.5;
function focusOn(id) {
  const t = target(id); if (!t) return; sfx.tap(); A.tip = null; A.hint = null; A.seen.tap = true; dirty = true;
  if (id === 'desk0' || id === 'me' && t.desk === 0) { A.card = null; Cam.focus(t.pos, look.focus_desk, { h: 0.6 }); A.dive = A.t + (calm ? 0 : look.desk_dip); return; }
  A.card = id; paint(); clearArea(); Cam.focus(t.pos, t.kind === 'area' ? look.focus_area : t.kind === 'desk' ? look.focus_desk : look.focus_person, { follow: t.kind !== 'area' && t.kind !== 'desk', h: tall(t) });
}
function closeCard(stay) { if (!A.card) return; A.card = null; A.returned = true; dirty = true; paint(); clearArea(); if (!stay) Cam.leave(); }
function stepCard(d) { const l = World.targets().filter(t => t.kind !== 'area'), n = l.findIndex(t => t.id === A.card), i = n < 0 ? 0 : (n + d + l.length) % l.length; const t = l[i]; if (t.id === 'desk0' || t.id === 'me' && t.desk === 0) return showCard(t); focusOn(t.id); }
/** The arrows only look: your own desk gets a card here, so stepping past it never opens a page. */
function showCard(t) { sfx.tap(); A.card = t.id; dirty = true; paint(); clearArea(); Cam.focus(t.pos, t.kind === 'desk' ? look.focus_desk : look.focus_person, { follow: t.kind !== 'desk', h: tall(t) }); }
const probe = new THREE.Vector3(), edge = new THREE.Vector3();
/** What a tap means: the thing right under the finger, else the closest within a fingertip, else the area. */
function pick(x, y) {
  const id = World.hit(Cam.ray(x, y)), under = id && target(id); if (under && under.kind !== 'area') return id;
  const far = Cam.state.across > look.near_miss_far, rank = { me: 0, person: 0, pet: 1, desk: 2, area: 3 }; let best = null, bd = 1e9;
  for (const t of World.targets()) { const area = t.kind === 'area'; if (area ? id : far) continue; const p = Cam.project(probe.copy(t.pos).setY(tall(t))), d = Math.hypot(p.x - x, p.y - y), top = Cam.project(edge.copy(t.pos).setY(area ? 0 : t.h)), h = Math.max(look.near_miss, Math.abs(top.y - p.y)); if (p.behind || Math.abs(p.x - x) > look.near_miss || Math.abs(p.y - y) > h) continue; const q = d + rank[t.kind] * 0.01; if (q < bd) { bd = q; best = t.id; } }
  return best || id;
}
function tapWorld(x, y) {
  if (scene !== 'play' || A.sheet || A.screen !== 'office' || A.dive) return; A.tip = null; dirty = true;
  if (A.ghost) return putDesk(x, y); const id = pick(x, y), t = id && target(id), open = A.card && target(A.card);
  if (!t) return open ? closeCard() : undefined; if (open && (id === A.card || t.kind === 'area' && open.kind !== 'area')) return id === A.card && t.kind !== 'area' ? undefined : closeCard(); focusOn(id);
}

// ---- Placing a desk
const most = () => Sim.GRID - 2;
function nudge(x, y) { const g = A.ghost, a = Math.max(0, Math.min(most(), x)), b = Math.max(0, Math.min(most(), y)); if (a === g.x && b === g.y) return; g.x = a; g.y = b; g.ok = Sim.canPlace(S, a, b); World.ghost(S, g); dirty = true; }
function putDesk(x, y) { const f = Cam.floor(x, y); nudge(Math.floor(f.x), Math.floor(f.z)); }
function startPlacing() {
  let g = null; for (let b = Sim.GRID - 2; b >= 0 && !g; b--) for (let c = Sim.GRID - 2; c >= 0 && !g; c--) if (Sim.canPlace(S, c, b)) g = { x: c, y: b, ok: true };
  A.sheet = null; A.tip = null; A.card = null; A.screen = 'office'; A.ghost = g || { x: 3, y: 4, ok: false }; dirty = true; paint(); clearArea(); World.ghost(S, A.ghost); Cam.focus(new THREE.Vector3(3, 0, 3), look.focus_place, { out: true });
}
function endPlacing() { A.ghost = null; World.ghost(S, null); dirty = true; paint(); clearArea(); Cam.leave(); }

// ---- What every button does. Numbers at the end of an id are passed along: cell3, buy1
const shut_ = () => { A.sheet = null; A.ask = false; sfx.tap(); }, can = () => !shut(A.sel) && S.cash >= 1 && S.phase === 'month', has = () => !shut(A.sel) && S.phase === 'month' && S.lots[A.sel].length > 0;
const stepCo = d => { A.sel = (A.sel + d + 15) % 15; A.note = null; sfx.tap(); }, zoomBy = d => { sfx.tap(); A.seen.look = true; Cam.zoom(d > 0 ? 1 / look.zoom_step : look.zoom_step); }, turnBy = d => { sfx.tap(); A.seen.turn = true; Cam.turn(d); };
const DO = {
  primary() {
    if (scene === 'title') { begin(!(saved && saved.S.phase === 'month')); return sfx.tap(); }
    if (A.sheet === 'stop' || A.sheet === 'year') return carry(); if (A.sheet === 'end') return begin(true); if (A.sheet) return shut_();
    if (A.ghost) { if (!Sim.buyDesk(S, A.ghost.x, A.ghost.y)) return sfx.no(); endPlacing(); arrivals(World.sync(S)); sfx.place(); World.visit('courier'); World.react('desk', 'A new desk! Room for more clients.'); events.push('desk'); return save(true); }
    sfx.tap(); go('market', { tab: 0 });
  },
  fresh() { if (!A.erase) { A.erase = true; return sfx.tap(); } begin(true); },
  worth() { if (A.screen === 'worth') return; sfx.tap(); go('worth'); }, date() { DO.worth(); }, 'open-worth'() { sfx.tap(); go('worth'); }, 'open-market'() { sfx.tap(); go('market'); },
  mute() { setMuted(!muted); sfx.tap(); save(); }, home() { sfx.tap(); if (A.card) closeCard(true); Cam.home(); }, zoomin() { zoomBy(1); }, zoomout() { zoomBy(-1); }, turnleft() { turnBy(-1); }, turnright() { turnBy(1); },
  chip_(n) { sfx.tap(); openCo(Sim.holdings(S)[n]); }, market() { sfx.tap(); go('market'); }, grow() { sfx.tap(); if (A.card) closeCard(); A.sheet = 'grow'; A.ask = false; },
  play() { setSpeed(A.speed ? 0 : 1); }, next() { sfx.tap(); Cam.halt(); turn(); }, fast() { A.seen.fast = true; A.tip = null; A.acc = 0; if (A.card) closeCard(); setSpeed(FAST); },
  banner() {
    const e = A.banners.shift(); A.bt = bannerTime(); if (!e) return; sfx.tap();
    if (e.type === 'arrive') { A.visit = null; if (target(e.id)) return target(e.id).desk === 0 ? showCard(target(e.id)) : focusOn(e.id); return Cam.focus(new THREE.Vector3(e.pos.x, 0, e.pos.z), look.focus_desk, { h: e.who === 'plaque' ? 1.2 : 0 }); }
    if (e.type === 'offer') go('market', { tab: 2 }); else if (e.i >= 0) openCo(e.i); else if (e.type !== 'div') A.sheet = 'news';
  },
  close() { sfx.tap(); closeCard(); }, cardprev() { stepCard(-1); }, cardnext() { stepCard(1); },
  cancel() { sfx.tap(); if (A.ghost) return endPlacing(); A.sheet = null; A.ask = false; },
  back() { sfx.tap(); if (S.phase !== 'month') { A.back = []; back(); A.sheet = 'end'; return; } back(); }, news() { sfx.tap(); A.sheet = 'news'; },
  tab_(k) { A.tab = k; A.note = null; sfx.tap(); }, cell_(i) { sfx.tap(); openCo(i); }, asset_(i) { sfx.tap(); openCo(i); }, reinvest() { Sim.setReinvest(S, !S.reinvest); sfx.tap(); save(true); },
  offer_(k) { if (Sim.maxVenture(S) < 1) return sfx.no(); sfx.tap(); A.k = k; A.sheet = 'shot'; }, put_(k) { doShot(putList()[k]); },
  prev() { stepCo(-1); }, nextco() { stepCo(1); }, range_(k) { A.range = k; sfx.tap(); }, bars() { sfx.tap(); A.sheet = 'earned'; },
  buy() { if (!can()) return sfx.no(); sfx.tap(); A.sheet = 'buy'; }, sell() { if (!has()) return sfx.no(); sfx.tap(); A.sheet = 'sell'; }, buy_(k) { doBuy(buyList()[k]); }, sell_(k) { doSell(k ? 1 : 0.5); },
  see() { const e = A.ev; if (e.type === 'crash') return carry(() => go('market', { tab: 0 })); if (e.type === 'wave') { const a = [e.sector * 2, e.sector * 2 + 1].filter(i => !shut(i)), i = a.find(q => S.lots[q].length > 0) ?? a[0]; return carry(() => openCo(i)); } carry(() => openCo(e.i)); },
  books() { sfx.tap(); go('worth'); },
  hire() { if (!Sim.hire(S)) return sfx.no(); sfx.win(); events.push('hire'); A.sheet = null; arrivals(World.sync(S)); World.react('hire'); tip(ANALYST.name, 'Hello! If I get a feeling about a firm, you will find it on its page.'); save(true); },
  letgo() { if (!A.ask) { A.ask = true; return sfx.tap(); } A.ask = false; Sim.letGo(S); World.sync(S); sfx.lose(); save(true); },
  desk() { if (S.cash < tune.desk_price) return sfx.no(); sfx.tap(); startPlacing(); },
};
function act(id) {
  dirty = true; if (id.startsWith('go-')) return focusOn(id.slice(3)); if (DO[id]) return DO[id](); const m = /^([a-z]+)(\d+)$/.exec(id); if (m && DO[m[1] + '_']) DO[m[1] + '_'](Number(m[2]));
}

// ---- Showing it
let wasSheet = null, wasScreen = 'office', giver = null;
function paint() {
  dirty = false; const play = scene === 'play', office = play && A.screen === 'office'; A.home = Cam.atHome(); if (A.card && !target(A.card)) { A.card = null; Cam.leave(); }
  $('title').classList.toggle('open', !play); if (!play) { UI.put($('title'), titleHTML()); return; }
  if (office) { UI.put($('office'), officeHTML()); UI.put($('list'), A.ghost ? '' : listHTML()); } else UI.put($('page'), PAGES[A.screen]());
  $('page').classList.toggle('open', !office); $('cover').classList.toggle('open', !!A.sheet); $('cover').classList.toggle('over', !!A.sheet && !office); UI.put($('cover'), A.sheet ? SHEETS[A.sheet]() : '');
  if (press && press.el && press.on) { const b = find(press.id); if (b) b.classList.add('down'); }
  const off = (el, v) => { if (el.inert !== v) el.inert = v; }; off($('office'), !office || !!A.sheet); off($('list'), !office || !!A.sheet); off($('page'), office || !!A.sheet);
  if (wasSheet !== A.sheet || A.sheet && document.activeElement === document.body) { if (A.sheet) { if (!wasSheet) giver = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null; const s = $('cover').firstElementChild; if (s) s.focus({ preventScroll: true }); } else if (giver) { const b = find(giver); if (b) b.focus({ preventScroll: true }); giver = null; } wasSheet = A.sheet; }
  if (wasScreen !== A.screen) { wasScreen = A.screen; if (office && window.visualViewport && visualViewport.scale > 1.01) { const m = document.querySelector('meta[name=viewport]'), was = m.content; m.content = was + ', maximum-scale=1'; setTimeout(() => { m.content = was; }, 80); } } // a page left zoomed in must not zoom the office
}
/** Tells the camera which part of the screen is free, between the top buttons and whatever floats at the bottom. */
function clearArea(now) {
  const H = innerHeight, a = $('pills'), b = document.querySelector('.card') || $('chips'); if (scene !== 'play') return Cam.clear({ top: H * 0.24, right: 0, bottom: H * 0.2, left: 0 }, now); if (!a || !b) return;
  Cam.clear({ top: a.getBoundingClientRect().bottom + 6, right: 0, bottom: H - b.offsetTop - $('low').offsetTop + 6, left: 0 }, now);
}
function frame3d(now) { clearArea(now); Cam.place(); }
function fit() { document.documentElement.classList.toggle('large', parseFloat(getComputedStyle(document.documentElement).fontSize) >= look.large_text); const w = innerWidth, h = innerHeight; Cam.size(w, h); World.size(w, h, devicePixelRatio || 1); paint(); frame3d(true); dirty = true; }
const pool = {};
function bubbles() {
  const show = scene === 'play' && A.screen === 'office' && !A.sheet, on = new Set();
  if (show) for (const b of World.bubbles()) {
    const p = Cam.project(b.pos); if (p.behind || p.x < -40 || p.x > innerWidth + 40) continue; on.add(b.id); let q = pool[b.id];
    if (!q) { q = pool[b.id] = { el: document.createElement('div'), k: null }; $('bubbles').appendChild(q.el); } const k = b.icon + '|' + b.text; if (q.k !== k) { q.k = k; q.el.innerHTML = (b.icon ? sign(b.icon, 20) : '') + `<span>${esc(b.text)}</span>`; q.w = q.el.offsetWidth; }
    if (q.el.hidden) q.el.hidden = false; q.el.style.transform = `translate(${Math.round(p.x - q.w / 2)}px,${Math.round(p.y - 34)}px)`;
  }
  for (const id in pool) if (!on.has(id) && !pool[id].el.hidden) pool[id].el.hidden = true;
}

// ---- Loop. The month moves only on the open office: every page, sheet, glide and pause holds it.
const running = () => scene === 'play' && S.phase === 'month' && A.speed > 0 && A.screen === 'office' && !A.sheet && !A.ghost && !A.dive && !Cam.auto;
const on3d = () => scene !== 'play' || A.screen === 'office';
let live = true, slow = 0;
function update(dt) {
  A.t += dt; if (scene === 'play') helpAndHints(dt);
  const now = A.sheet ? A.sheet + A.queue.length + S.month : '', stopped = /^(stop|year)/;
  if (now !== A.face0) { if (now || stopped.test(A.face0 || '')) A.guard = A.t + tune.tap_guard; A.face0 = now; }
  if (A.dive && A.t >= A.dive) { go('market'); A.guard = A.t + tune.tap_guard; }
  const run = running(); live = scene !== 'play' || run || !!A.sheet || !!A.ghost || Cam.auto || !!A.dive || S.phase !== 'month'; if (live || A.note) A.wt += dt;
  if (run) {
    A.acc += dt / (A.speed === FAST ? tune.fast_seconds : tune.month_seconds);
    if (A.banners.length && A.speed !== FAST) { A.banners[0].showed = true; if ((A.bt -= dt) <= 0) { A.banners.shift(); A.bt = bannerTime(); dirty = true; } }
    if (A.banners.length && A.speed !== FAST && !A.seen.news && A.banners[0].type === 'news') { A.seen.news = true; tip('Only talk', 'The paper repeats what people say. It may mean something, or nothing.'); dirty = true; }
    if (!A.seen.fast && S.month >= 3 && !A.tip && (A.hinted = (A.hinted || 0) + dt) > tune.hint_seconds) A.seen.fast = true;
    if (A.acc >= 1) { if (Cam.touching) A.acc = 1; else turn(); } // the month waits for your finger to lift
  }
  if (A.tip && A.t > A.tip.until) { A.tip = null; dirty = true; }
  if (A.dcash && A.t >= A.dcash.until) { A.dcash = null; dirty = true; } if (A.shake && A.t >= A.shake.until) { A.shake = null; dirty = true; }
  if (press && press.hold && !press.held && A.t - press.t >= look.hold_after) { press.held = true; if (press.hold === 'left' || press.hold === 'right') A.seen.turn = true; else A.seen.look = true; Cam.hold(press.hold); }
  if (A.visit && scene === 'play') visitSoon();
  if (on3d()) {
    Cam.update(dt); World.update(live ? dt : 0, S, { k: scene === 'play' ? A.acc : 0.5, fast: run && A.speed === FAST, quiet: calm, real: STEP });
    const f = A.card && target(A.card), a = Cam.focused; World.view(Cam.state.yaw, f && f.kind !== 'area' ? f.pos : a && Cam.auto ? a.pos : null);
  }
}
/** Goes to see who or what is new, unless you are busy; if the news has gone by then, it stays away. */
function visitSoon() {
  if (A.screen !== 'office' || A.sheet) return; if (!A.banners.some(b => b.type === 'arrive' && b.id === A.visit.id) || A.speed === FAST && !A.banners.length) { A.visit = null; return; }
  if (A.speed === FAST || A.card || A.ghost || A.dive || Cam.touching || press || Cam.moving() || A.t - A.touched < look.glide_quiet || A.visitMonth === S.month) return;
  const a = A.visit, t = target(a.id); A.visit = null; A.visitMonth = S.month; dirty = true;
  if (a.kind === 'person' && t) Cam.glide(t.pos, look.focus_person, look.stay_person, tall(t)); else Cam.glide(new THREE.Vector3(a.pos.x, 0, a.pos.z), look.focus_area, look.stay_area, 0);
}
function helpAndHints(dt) {
  if (A.screen !== 'office' || A.sheet || A.ghost || A.card || A.dive || A.speed === FAST || A.tip) return; A.openT += dt; const s = A.seen, done = k => s[k] || A.shown[k] || (s['n' + k] || 0) > 1;
  if (A.hint) { if (s[A.hint.k] || A.t > A.hint.until) { A.shown[A.hint.k] = true; A.hint = null; A.hintGone = A.t; dirty = true; } return; }
  const k = !done('look') ? A.openT >= look.hint_wait && 'look' : !done('tap') ? A.t - A.hintGone >= look.hint_next && 'tap' : !done('turn') && A.returned && 'turn'; if (k) { A.hint = { k, until: A.t + look.hint_stay }; s['n' + k] = (s['n' + k] || 0) + 1; dirty = true; }
}
let wasHome = true, wasAuto = false;
function draw(force) {
  const h = Cam.atHome(); if (h !== wasHome || Cam.auto !== wasAuto) { wasHome = h; wasAuto = Cam.auto; dirty = true; }
  if (dirty) paint(); if (!on3d()) return; const m = $('mline'); if (m) m.style.transform = `scaleX(${A.acc.toFixed(3)})`;
  World.render(Cam.camera); bubbles();
}
let last, acc = 0, lastDraw = -1, lastText = 0, drawnSheet = null;
function tick() {
  const now = clock.now(); acc += Math.min(now - last, 0.25); last = now; let n = 0; while (acc >= STEP - look.early) { update(STEP); acc -= STEP; n++; } if (!n) return; // a refresh that comes a little early still counts, and the difference is kept
  if (now - lastText > 0.25) { lastText = now; if (on3d() && live) dirty = true; }
  if (!on3d()) { if (dirty) paint(); return; }
  if (drawnSheet !== A.sheet) { drawnSheet = A.sheet; lastDraw = now; return draw(); } // a sheet shows at once
  const gap = scene === 'play' && Cam.moving() ? 0 : A.sheet ? 1 / look.rate_sheet : live || World.busy() ? 1 / look.rate_run : Infinity;
  if (gap !== Infinity ? now - lastDraw >= gap - look.early : dirty) { lastDraw = gap && gap !== Infinity ? Math.max(lastDraw + gap, now - gap) : now; draw(); }
}
function frame() { tick(); requestAnimationFrame(frame); }

// ---- Touch on the buttons. A button lets go when the finger slips off it, or when a page starts to scroll.
let press = null, lastUp = -1e9;
const find = id => { const l = document.querySelectorAll(`[data-id="${id}"]`); for (const b of l) if (!b.closest('[inert]') && b.getClientRects().length) return b; return null; }, HOLD = { zoomin: 'in', zoomout: 'out', turnleft: 'left', turnright: 'right' };
/** Every touch anywhere: wakes the sound, stops a glide or a rush. True when it must do nothing more. */
function touched() { startAudio(); A.touched = A.t; if (Cam.auto) { Cam.halt(); dirty = true; } if (scene === 'play' && A.speed === FAST) { setSpeed(0); return true; } return false; }
function letGo() { if (!press) return; if (press.el) press.el.classList.remove('down'); document.querySelectorAll('.down').forEach(b => b.classList.remove('down')); if (press.held) Cam.hold(null); press = null; }
$('ui').addEventListener('pointerdown', e => {
  if (press) return; const stop = touched(), b = e.target.closest('[data-id]');
  if (scene === 'play' && A.t < A.guard) { A.guard = A.t + tune.tap_guard; return; } // hurried taps never press what has only just appeared
  if (stop || !b || e.button) return; const id = b.dataset.id; press = { id, el: b, on: true, pid: e.pointerId, t: A.t, hold: HOLD[id], r: b.getBoundingClientRect() }; b.classList.add('down');
  try { b.releasePointerCapture(e.pointerId); } catch (q) { /* it was not held */ }
});
const slip = (e, r) => { const d = look.button_slip; return e.clientX < r.left - d || e.clientX > r.right + d || e.clientY < r.top - d || e.clientY > r.bottom + d; };
addEventListener('pointermove', e => { if (press && e.pointerId === press.pid && slip(e, press.r)) letGo(); });
addEventListener('pointerup', e => { lastUp = performance.now(); if (scene === 'play') A.touched = A.t; if (!press || e.pointerId !== press.pid) return; const p = press, ok = !slip(e, p.r) && !p.held; letGo(); if (ok && find(p.id)) act(p.id); }, true);
addEventListener('pointercancel', e => { lastUp = performance.now(); if (press && e.pointerId === press.pid) letGo(); }, true);
$('ui').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b || performance.now() - lastUp < 700) return; if (touched()) return; if (scene === 'play' && A.t < A.guard) return; act(b.dataset.id); }); // a keyboard or a screen reader
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => { if (on3d()) e.preventDefault(); }, { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault());

function key(code) {
  const hit = id => { const b = find(id); if (b) act(id); return !!b; };
  dirty = true; if (code === 'KeyM') { setMuted(!muted); return; }
  if (scene === 'play' && A.speed === FAST) { setSpeed(0); return; }
  if (code === 'Enter') return hit('primary') || hit('buy0') || hit('next') || hit('back');
  if (scene !== 'play') return;
  if (code === 'Escape') { if (A.ghost) endPlacing(); else if (A.card) closeCard(); else if (!hit('cancel') && !A.sheet) hit('back'); else if (['grow', 'news', 'earned'].includes(A.sheet)) shut_(); return; }
  if (A.ghost) { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code]; if (d) nudge(A.ghost.x + d[0], A.ghost.y + d[1]); return; }
  if (A.sheet) return; const office = A.screen === 'office';
  if (code === 'Space') { if (office) setSpeed(A.speed ? 0 : 1); } else if (code === 'KeyT') { if (A.screen === 'market') back(); else go('market'); }
  else if (code === 'KeyN') hit('next'); else if (code === 'KeyF') hit('fast'); else if (code === 'KeyG') hit('grow'); else if (code === 'KeyB') hit('buy'); else if (code === 'KeyS') hit('sell'); else if (code === 'KeyC') { if (A.screen !== 'company') openCo(A.sel); }
  else if (A.screen === 'company' && (code === 'ArrowLeft' || code === 'ArrowRight')) hit(code === 'ArrowLeft' ? 'prev' : 'nextco');
  else if (office) {
    const s = look.key_slide, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[code]; if (d) { if (A.card) closeCard(true); A.seen.look = true; return Cam.slide(d[0], d[1]); }
    if (code === 'Equal' || code === 'NumpadAdd') zoomBy(1); else if (code === 'Minus' || code === 'NumpadSubtract') zoomBy(-1); else if (code === 'KeyQ') turnBy(-1); else if (code === 'KeyE') turnBy(1); else if (code === 'Digit0' || code === 'Numpad0') DO.home();
  }
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.code === 'Tab') return; const f = document.activeElement, own = f && f.matches && f.matches('button:focus-visible') && (e.code === 'Enter' || e.code === 'Space'), arrow = e.code.startsWith('Arrow'); startAudio(); if (own) return;
  if (e.repeat && !(arrow && A.screen === 'office' && !A.sheet)) return; if (e.code === 'Space' || arrow && (A.screen === 'office' && !A.sheet || A.screen === 'company' && /Left|Right/.test(e.code))) e.preventDefault();
  if (Cam.auto) Cam.halt(); if (e.code === 'Enter') e.preventDefault(); if (scene === 'play' && A.t < A.guard && e.code === 'Enter') return; key(e.code);
});
const away = () => { Cam.drop(); letGo(); if (scene === 'play') { if (A.sheet) A.was = 0; else A.speed = 0; dirty = true; save(true); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else if (audio && audio.ac.state !== 'running') audio.ac.resume(); });
addEventListener('pagehide', away); addEventListener('resize', () => { fit(); draw(); });

// ---- What a check can read and drive (?manual=1 stops the loop; players never see it)
window.game = {
  get scene() { return scene; }, get state() { return S; }, get ui() { return A; }, get events() { return events; }, get cam() { return Cam; }, get world() { return World; },
  press(code) { key(code); }, hold() {},
  step(n = 1, picture = true) { for (let i = 0; i < n; i++) update(STEP); if (picture) { dirty = true; paint(); draw(); } },
  /** Everything that can be tapped now, in css px. */
  buttons() { if (dirty) paint(); const out = []; for (const b of document.querySelectorAll('[data-id]')) { if (b.classList.contains('tabto') || b.closest('[inert]')) continue; const r = b.getBoundingClientRect(); if (!r.width) continue; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!top || !b.contains(top)) continue; out.push({ id: b.dataset.id, x: r.left, y: r.top, w: r.width, h: r.height, text: b.textContent.trim() || b.getAttribute('aria-label') || '' }); } return out; },
};

$('ui').innerHTML = '<div id="bubbles"></div><div id="office"></div><nav id="list"></nav><div id="page"></div><div id="cover"></div><div id="title"></div>';
if (manual) document.documentElement.classList.add('still'); World.init($('world')); loadLocal(); showSaved();
Cam.init($('world'), {
  down: () => touched(), tap: tapWorld, placing: () => !!A.ghost && scene === 'play', put: putDesk,
  moved(how) { if (scene !== 'play') return; A.seen.look = true; if (how === 'turn') A.seen.turn = true; A.dive = null; dirty = true; if (A.card) closeCard(true); },
});
fit(); Cam.drifting(true); Cam.home(true); Cam.drifting(true); loadCloud();
if (params.get('scene') === 'play') begin(true);
last = clock.now(); for (let i = 0; i < 2; i++) update(STEP); dirty = true; draw();
if (!manual) { requestAnimationFrame(frame); setInterval(() => { if (!document.hidden && clock.now() - last > 0.1) tick(); }, 50); }
