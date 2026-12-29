// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// The game around the rules: the clock, going to an area and back, orders, saving, what each button does, taps on the office, and the loop.
// It shows only what Sim's public functions say, and never knows or hints at the next month, or at a story nobody has read.
'use strict';
const params = new URLSearchParams(location.search), STEP = 1 / 60, clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
const events = [], $ = UI.$, calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), manual = params.get('manual') === '1';

// ---- State. S is the firm and is saved; A is what is on screen now (of it, only the hints already seen and the order size are saved).
let S, scene = 'title', saved = null;
/** panel: the open area, or null for the office. dive: on the way there. open: the row open in a panel. more: what More about shows. */
const fresh = () => ({ panel: null, dive: null, more: null, tip: false, order: [], yours: false, stories: {}, all: false, sheet: null, paused: true, skip: false, acc: 0, ev: null, note: null, undo: null, arrive: null, count: null, ask: null, erase: 0, rowGuard: {}, turned: -9,
  card: null, visit: null, open: null, term: null, hit: null, listAt: 0, peek: null, peekAt: null, ctab: 'advice', said: null, touched: -99, home: true });
const A = { range: 2, peekRange: 2, outlet: 'whisper', size: 0, t: 0, guard: 0, guardMost: 0, seen: {}, ...fresh() };
const sfx = (n, more) => Sound.play(n, more), tapped = () => sfx('tap');

// ---- Saving: this browser at once; and, when the page is opened from Claude, your private copy too
const KEY = 'small-cap-institution-1';
let cloud = null, sending = false, again = false, whole = null; // whole: a new firm, to know every part a save must have
/** A save that cannot be shown and played on is no save: better a new firm than a dead title screen. */
function good(s) {
  const q = s && s.S; if (!q || !Number.isFinite(q.cash) || !Number.isInteger(q.month) || !q.h) return false;
  try {
    const t = copy(q); whole = whole || Sim.newRun(1); if (t.v !== whole.v) return false; for (const k in whole) if (!(k in t) || Array.isArray(whole[k]) && !Array.isArray(t[k])) return false;
    if (t.co.length !== whole.co.length || t.p.length !== ASSETS || t.lots.length !== ASSETS || t.offers.length !== whole.offers.length || !t.p.every(Number.isFinite) || t.desks.length < 2) return false;
    for (let i = 0; i < ASSETS; i++) if (!Sim.view(t, i).name) return false;
    for (const f of ['stories', 'people', 'clientBook', 'prospects', 'accounts', 'roomsToBuild', 'visits', 'feeDeal', 'outlets', 'hq']) Sim[f](t); if (!Number.isFinite(Sim.worth(t))) return false; if (t.phase === 'month') { Sim.nextMonth(t); if (!Number.isFinite(Sim.worth(t))) return false; } return true;
  } catch (e) { return false; }
}
function save(send) {
  if (scene !== 'play' || manual && !params.get('save')) return;
  saved = { S, seen: A.seen, size: A.size, outlet: A.outlet, sound: Sound.mode, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode: the run lasts as long as the page */ }
  if (send) push();
}
async function push() {
  if (!cloud || !saved) return; if (sending) { again = true; return; }
  sending = true; try { await cloud.set({ json: JSON.stringify(saved), at: saved.at }); } catch (e) { /* the local save stands */ }
  sending = false; if (again) { again = false; push(); }
}
function loadLocal() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (good(s)) { saved = s; Sound.set(s.sound); } } catch (e) { saved = null; } }
async function loadCloud() {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const doc = db.doc('data/users/' + id + '/small-cap-institution'), snap = await doc.get();
    if (snap.exists) { const s = JSON.parse(snap.data().json); if (scene === 'title' && good(s) && (!saved || s.at > saved.at)) { saved = s; showSaved(); } }
    cloud = doc; if (saved) push();
  } catch (e) { /* no cloud copy here */ }
}

// ---- Starting
let dirty = true;
const copy = q => JSON.parse(JSON.stringify(q));
function showSaved() { S = saved ? copy(saved.S) : Sim.newRun(1); World.reset(S); Cam.grow(World.tiles); if (scene === 'title') { Cam.home(true); Cam.drifting(true); } dirty = true; }
/** The office opens paused, a new firm and an old one alike. */
function begin(anew) {
  const old = !anew && saved; S = old ? copy(saved.S) : Sim.newRun(Number(params.get('seed')) || (Date.now() % 2147483647));
  Object.assign(A, fresh(), { outlet: old && saved.outlet || 'whisper', size: old ? saved.size || 0 : 0, seen: old ? { ...saved.seen } : {} });
  scene = 'play'; Cam.drifting(false); World.reset(S); Cam.grow(World.tiles); paint(); frame3d(true); Cam.home(); if (S.phase !== 'month') A.sheet = 'end'; dirty = true; save(true);
}

// ---- Going to an area and back
/** Tap a sign or an area: the camera glides there, then its panel comes up. */
function visit(area) {
  if (A.sheet || A.dive || A.panel === area) return; if (A.panel) shutPanel(); if (A.card) { A.card = null; A.ask = null; } A.seen.sign = true; tapped();
  const [x, z] = World.places[area]; A.visit = null; clearArea(false, true); Cam.focus(new THREE.Vector3(x, 0, z), look.focus_area); A.dive = { area, at: A.t + (calm ? 0 : look.cam_glide) }; dirty = true;
}
function openPanel(area) {
  Cam.drop(); Object.assign(A, { panel: area, dive: null, more: null, open: null, term: null, hit: null, ask: null, all: false, yours: false, listAt: 0, tip: !A.seen[area] }); A.seen[area] = true; if (!A.undo) A.note = null;
  if (area === 'trading') A.order = listOrder(); if (area === 'news') { A.known = Sim.crashKnown(S); A.stories = Object.fromEntries(Sim.outlets(S).map(o => [o.id, o.open ? Sim.stories(S, o.id) : []])); Sim.readNews(S); } if (area === 'clients') A.ctab = S.visits.length || !S.staff.clara && !S.advised.length ? 'advice' : 'book'; sfx('enter'); dirty = true; save(true);
}
/** Leaves the panel without moving the camera. Closed, it holds no text: stories live nowhere else. */
function shutPanel() { const was = A.panel; Object.assign(A, { panel: null, more: null, open: null, term: null, hit: null, ask: null, stories: {}, peek: null, peekAt: null, said: null, order: [], tip: false }); dirty = true; return was; }
function back() {
  if (!A.panel) return; if (A.more !== null) { A.more = null; A.term = null; dirty = true; paint(); const l = scroller(); if (l) l.scrollTop = A.listAt; return; }
  const was = shutPanel(); if (A.arrive) A.arrive.until = A.t + look.arrive_seconds; A.touched = A.t; paint(); frame3d(); Cam.leave(); if (A.grown) { A.grown = false; Cam.home(); } World.sync(S); const k = Sim.crashKnown(S);
  if (was === 'news' && k && !A.known && k < 3) World.react('crash', k === 1 ? 'Prices fell hard this month!' : 'Prices fell hard last month!'); // only now does the office know
}
/** A line that goes away by itself. */
const note = text => { A.note = { text, until: A.t + tune.note_seconds }; $('say').textContent = text; dirty = true; };

// ---- A month goes by: one number, and at most one pop-up. What happened out there waits at the News desk.
function turn(byHand) {
  if (S.phase !== 'month') return; if (A.card) closeCard(); const before = Sim.invested(S), ev = Sim.nextMonth(S), has = t => ev.find(e => e.type === t), e = ev.find(q => q.pop) || null;
  Object.assign(A, { acc: 0, note: null, undo: null, hit: null, paused: false, turned: A.t, count: { at: A.t }, ev: e, sheet: null }); dirty = true; for (const q of ev) events.push(q.type);
  if (e) { A.sheet = e.type === 'over' || e.type === 'done' ? 'end' : e.type === 'year' ? 'year' : 'stop'; A.skip = false; events.push('popup:' + A.sheet); }
  const fall = has('fall'), forced = has('forced'); if (fall || S.phase !== 'month') { A.paused = S.phase === 'month'; A.skip = false; }
  $('say').textContent = `${when(S.month)}. The firm made ${signed(S.made.total)}.`; if (fall || forced && !A.skip) note((fall || forced).text + '.');
  if (!A.skip) Sound.big([...(e ? [e.type === 'over' || e.type === 'done' ? 'end' : e.type] : []), ...(byHand ? ['month'] : [])]);
  if (has('div')) { World.visit('post'); World.react('div'); } arrivals(World.sync(S));
  if (has('goal')) World.react('goal', `The firm is worth ${usd(has('goal').amount)}!`); else if (!A.skip && before > 0) { const r = S.made.invest / before; if (r >= look.feel_good) World.react('good'); else if (r <= -look.feel_bad) World.react('bad'); }
  save(!A.skip);
}
/** Who or what is new in the office: one line, and the camera goes to see it when nobody is touching it. */
function arrivals(list) {
  const a = list.find(q => q.kind === 'person') || list.find(q => q.kind === 'area') || list[0]; if (!a) return; A.arrive = { text: a.text, id: a.id, kind: a.kind, pos: a.pos, until: A.t + look.arrive_seconds }; if (a.kind === 'person' || a.kind === 'area') A.visit = a; $('say').textContent = a.text; dirty = true;
}

// ---- Orders: open a row, tap once, and Undo until the next one or the next month
let answers = 0; // counts trades, so each row answers afresh
function trade(i, sell) {
  if (A.panel !== 'trading' || A.t < (A.rowGuard[i] || 0)) return; const was = copy(S), name = nameOf(i); let r, text;
  if (sell) { const q = Sim.sellPart(S, i, A.size); r = q && Sim.sell(S, i, q); if (!r) return sfx('no'); sfx('sell'); text = `Sold ${usd(r.get)} of ${name}.`; }
  else { const d = Sim.buyAmount(S, i, A.size); r = d >= 1 && (i >= ASSETS ? Sim.venture(S, i - ASSETS, d) : Sim.buy(S, i, d)); if (!r) return sfx('no'); sfx('buy'); text = `Bought ${usd(i >= ASSETS ? d : r.cost)} of ${name}.`; }
  A.hit = { i, k: ++answers }; events.push(sell ? 'sell' : i >= ASSETS ? 'venture' : 'buy'); A.rowGuard[i] = A.t + tune.tap_guard; A.undo = { S: was, text }; A.note = null; $('say').textContent = text; dirty = true; save(true);
}
function undo() { const u = A.undo, q = u && Sim.undo(S, u.S); A.undo = null; dirty = true; if (!q) return sfx('no'); S = q; A.hit = null; A.rowGuard = {}; World.sync(S); sfx('undo'); note('Undone.'); save(true); }

// ---- The firm spends on itself: people, rooms, clients. The rows move, so the next tap waits, and there is no Undo.
function spent(done, sound, text) { if (!done) return sfx('no'); A.undo = null; A.ask = null; sfx(sound); World.queue(S.visits); arrivals(World.sync(S)); if (Cam.grow(World.tiles)) { A.grown = true; A.visit = null; } if (text) note(text); paint(); guard(tune.tap_guard); save(true); }
function hire(id) { const ok = Sim.hire(S, id); if (ok) events.push('grow'); spent(ok, 'hire', ok && `${Sim.PEOPLE.find(p => p.id === id).name} works here now.`); }
/** Two taps, and the second counts only when it is not the end of a double tap. */
function letGoOf(id) {
  if (!Sim.quoteLetGo(S, id).can) return sfx('no'); if (A.ask !== id) { tapped(); fold(() => { A.ask = id; A.open = id; }, id); A.rowGuard.ask = A.t + tune.tap_guard; return; } if (A.t < (A.rowGuard.ask || 0)) return;
  spent(Sim.letGo(S, id), 'place', `${Sim.PEOPLE.find(p => p.id === id).name} has left.`); if (A.arrive && A.arrive.id === id) A.arrive = A.visit = null;
}
function build(id) { const ok = Sim.build(S, id); if (ok) { events.push('grow'); World.visit('courier'); } spent(ok, 'place', ok && (id.startsWith('hq') ? `The firm has moved up: ${Sim.hq(S).name.toLowerCase()}.` : 'Built. There is more room for clients.')); }
/** Your suggestion to the person with this id. What they say to it stays at the top of the list until you leave. */
function advise(what) { const [id, n] = what.split('-').map(Number), k = S.visits.findIndex(c => c.id === id), r = k >= 0 && Sim.advise(S, k, n); if (r) { A.said = r; A.open = null; events.push('advise'); $('say').textContent = `${r.name}: ${r.text}`; } spent(r, r && r.fit < 2 ? 'place' : 'tap'); const l = scroller(); if (r && l) l.scrollTop = 0; }
function invite(k) { const q = Sim.prospects(S).list[k], ok = Sim.invite(S, k); if (ok) events.push('invite'); spent(ok, 'place', ok && `${q.name} is a client now.`); }

// ---- Going closer to people
const target = id => World.targets().find(t => t.id === id) || null, tall = t => t.kind === 'area' ? 0 : t.h * 0.5;
function focusOn(id) {
  const t = target(id); if (!t) return; if (t.go) return visit(t.go); if (id === 'me' && t.desk === 0) return visit('trading');
  tapped(); A.card = id; dirty = true; paint(); clearArea(); Cam.focus(t.pos, look.focus_person, { follow: true, h: tall(t) });
}
function closeCard(stay) { if (!A.card) return; A.card = null; dirty = true; paint(); clearArea(); if (!stay) Cam.leave(); }
const probe = new THREE.Vector3(), edge = new THREE.Vector3();
/** What a tap means: the thing right under the finger, else a person within a fingertip, else the area. */
function pick(x, y) {
  const id = World.hit(Cam.ray(x, y)), under = id && target(id); if (under && under.kind !== 'area') return id;
  const far = Cam.state.across > look.near_miss_far, rank = { me: 0, person: 0, pet: 1 }; let best = null, bd = 1e9;
  if (!far) for (const t of World.targets()) { if (t.go) continue; const p = Cam.project(probe.copy(t.pos).setY(tall(t))), d = Math.hypot(p.x - x, p.y - y), top = Cam.project(edge.copy(t.pos).setY(t.h)), h = Math.max(look.near_miss, Math.abs(top.y - p.y)); if (p.behind || Math.abs(p.x - x) > look.near_miss || Math.abs(p.y - y) > h) continue; const q = d + rank[t.kind] * 0.01; if (q < bd) { bd = q; best = t.id; } }
  return best || id;
}
function tapWorld(x, y) {
  if (scene !== 'play' || A.sheet || A.panel || A.dive) return; dirty = true; const id = pick(x, y), t = id && target(id);
  if (A.card && (!t || t.kind === 'area' || id === A.card)) return id === A.card ? undefined : closeCard(); if (t) focusOn(id);
}

// ---- What every button does. Numbers at the end of an id are passed along: buy3, size1
const zoomBy = d => { tapped(); Cam.zoom(d > 0 ? 1 / look.zoom_step : look.zoom_step); }, turnBy = d => { tapped(); Cam.turn(d); };
const flip = key => { tapped(); fold(() => { A.open = A.open === key ? null : key; A.ask = null; }, A.panel === 'trading' ? 'r' + key : key); };
function list(yours) { if (A.yours === yours) return; tapped(); A.yours = yours; A.order = listOrder(); A.open = null; paint(); const l = scroller(); if (l) l.scrollTop = 0; guard(tune.tap_guard); }
const DO = {
  primary() { if (scene === 'title') { begin(!(saved && saved.S.phase === 'month')); return tapped(); } if (A.sheet === 'end') { tapped(); return begin(true); } if (A.sheet) { A.sheet = null; tapped(); save(true); } },
  fresh() { if (!A.erase) { A.erase = A.t + tune.tap_guard; return tapped(); } if (A.t >= A.erase) { begin(true); tapped(); } }, look() { A.sheet = null; tapped(); }, result() { tapped(); A.sheet = 'end'; },
  worth() { visit('accounts'); }, pause() { if (S.phase !== 'month') return; tapped(); A.paused = !A.paused; if (A.paused) save(true); }, sound() { Sound.next(); tapped(); save(); }, home() { if (A.card) closeCard(true); tapped(); Cam.home(); }, zoomin() { zoomBy(1); }, zoomout() { zoomBy(-1); }, turn() { turnBy(1); },
  next() { if (A.dive) return; if (Cam.auto) Cam.leave(); turn(true); }, back() { tapped(); back(); }, shade() { if (A.panel) { tapped(); back(); } }, undo() { undo(); }, close() { tapped(); closeCard(); }, all() { list(false); }, yours() { list(true); },
  arrive() { const a = A.arrive; A.arrive = A.visit = null; if (!a) return; if (target(a.id) && !target(a.id).go) return focusOn(a.id); tapped(); Cam.focus(new THREE.Vector3(a.pos.x, 0, a.pos.z), look.focus_desk, { h: a.kind === 'plaque' ? 1.2 : 0 }); },
  buy_(i) { trade(i, false); }, sell_(i) { trade(i, true); }, size_(k) { A.size = k; tapped(); save(); }, range_(k) { A.range = k; tapped(); }, span_(k) { A.peekRange = k; tapped(); }, toHR() { visit('hr'); }, auto() { Sim.setAuto(S, !S.auto); tapped(); save(true); }, more_(i) { tapped(); A.peek = A.peekAt = null; const l = scroller(); A.listAt = l ? l.scrollTop : 0; A.more = i; A.term = null; paint(); const q = scroller(); if (q) q.scrollTop = 0; },
};
DO['all-rooms'] = () => { tapped(); A.all = !A.all; paint(); guard(tune.fold_guard); };
const WITH = { sign: visit, see: focusOn, open: flip, term: k => { tapped(); fold(() => { A.term = A.term === k ? null : k; }, 't-' + k); }, hire, letgo: letGoOf, build, advise, invite: k => invite(Number(k)), outlet(id) { if (A.outlet === id) return; tapped(); A.outlet = id; A.open = null; paint(); const l = scroller(); if (l) l.scrollTop = 0; save(); }, ctab(id) { if (A.ctab === id) return; tapped(); A.ctab = id; A.open = null; paint(); const l = scroller(); if (l) l.scrollTop = 0; } };
function act(id) {
  dirty = true; if (DO[id]) return DO[id](); const w = /^([a-z]+)-(.+)$/.exec(id); if (w && WITH[w[1]]) return WITH[w[1]](w[2]); const m = /^([a-z]+)(\d+)$/.exec(id); if (m && DO[m[1] + '_']) DO[m[1] + '_'](Number(m[2]));
}

// ---- Opening a row in place. What is under the finger stays there, what is below makes room, and the next tap waits until it has.
const scroller = () => document.querySelector(big() ? '#page .panel' : '#page .scroll'), restful = () => calm || document.documentElement.classList.contains('still');
let sliding = [];
/** change() opens or closes something. The thing with this data-key keeps its place, and is scrolled up only as far as it needs to be seen whole. */
function fold(change, key) {
  const all = () => [...$('page').querySelectorAll('.in > *,.fact')], own = () => $('page').querySelector(`[data-key="${key}"]`), was = new Map(all().map(e => [e, e.getBoundingClientRect().top])), o = own(), top = o && o.getBoundingClientRect().top;
  const shut = o && !restful() && o.querySelector(':scope > .fold'), ghost = shut && shut.cloneNode(true); change(); paint(); guard(tune.fold_guard); const l = scroller(), now = own(); if (!l) return; for (const a of sliding) a.cancel(); sliding = [];
  if (o && now && l.contains(now)) { l.scrollTop += now.getBoundingClientRect().top - top; const a = l.getBoundingClientRect(), more = now.getBoundingClientRect().bottom + 10 - a.bottom, room = now.getBoundingClientRect().top - a.top - 8; if (more > 0 && room > 0) l.scrollTop += Math.min(more, room); }
  if (ghost && now && !now.querySelector(':scope > .fold')) { // what closes fades where it stood; it is only a picture, so no tap can reach it
    for (const e of [ghost, ...ghost.querySelectorAll('*')]) for (const a of ['id', 'data-id', 'data-key']) e.removeAttribute(a); ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.className = 'fold ghost'; ghost.style.cssText = `top:${now.offsetTop + now.offsetHeight}px;left:${now.offsetLeft}px;width:${now.offsetWidth}px`; now.parentElement.append(ghost);
    const gone = () => ghost.remove(); ghost.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-10px)' }], { duration: look.fold_time * 600, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' }).finished.then(gone, gone);
  }
  if (restful()) return; const went = new Map(), H = innerHeight;
  for (const e of all()) {
    if (!was.has(e) || e.classList.contains('ghost')) continue; const t = e.getBoundingClientRect().top, d = was.get(e) - t; went.set(e, d); let p = e.parentElement; while (p && !went.has(p)) p = p.parentElement; const by = d - (p ? went.get(p) : 0);
    if (Math.abs(by) >= 1 && (t < H || was.get(e) < H)) sliding.push(e.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: look.fold_time * 1000, easing: 'cubic-bezier(.3, 0, .2, 1)' }));
  }
}
/** What has just left the screen eases out where it stood. It is only a picture by then: no tap can reach it. */
const face0 = () => A.panel ? A.panel + (A.more === null ? '' : '+') : null;
function leaving() {
  if (restful() || wasSheet === A.sheet && wasFace === face0() && (A.card || !document.querySelector('#low > .card'))) return () => {}; const l = [...document.querySelectorAll('#cover > .sheet, #low > .card, #page > .panel')].map(el => ({ el, r: el.getBoundingClientRect(), px: getComputedStyle(el).fontSize, at: [...el.querySelectorAll('[data-scroll]')].map(q => q.scrollTop) }));
  return () => { for (const { el, r, px, at } of l) { if (el.isConnected) continue; const w = document.createElement('div'); w.className = 'gone-by'; w.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;font-size:${px}`; w.appendChild(el); $('ghosts').appendChild(w); [...el.querySelectorAll('[data-scroll]')].forEach((q, k) => { q.scrollTop = at[k]; }); setTimeout(() => w.remove(), look.panel_out * 1000); } };
}
let freshEnd = 0;
/** Which way a panel comes in, and the rows one after another, but only when it opens. */
function entrance() {
  const p = $('page'); p.classList.remove('rise', 'deeper', 'nearer', 'fresh'); clearTimeout(freshEnd); if (!A.panel) return; const inside = wasFace && wasFace.replace('+', '') === A.panel; p.classList.add(!inside ? 'rise' : A.more !== null ? 'deeper' : 'nearer');
  if (!inside && !restful()) { p.classList.add('fresh'); freshEnd = setTimeout(() => p.classList.remove('fresh'), (look.row_in + look.row_gap * look.row_most) * 1000 + 60); }
}

// ---- Showing it
let wasSheet = null, wasFace = null, giver = null, field = null;
function paint() {
  dirty = false; const play = scene === 'play'; if (A.card && !target(A.card)) { A.card = null; Cam.leave(); } const gone = leaving(), moved = wasFace !== face0(), office = play && !A.panel; A.home = Cam.atHome();
  $('title').classList.toggle('open', !play); if (!play) { UI.put($('title'), titleHTML()); return; }
  if (moved) entrance(); if (office) { let q = UI.put($('signs'), signsHTML()); q = UI.put($('low'), lowHTML()) || q; q = UI.put($('pills'), pillsHTML()) || q; q = UI.put($('side'), sideHTML()) || q; UI.put($('list'), listHTML()); if (q || !field) measure(); placeSigns(); } UI.put($('page'), A.panel ? PANELS[A.panel]() : ''); showPeek();
  for (const id of ['office', 'bubbles']) $(id).classList.toggle('away', !office); $('shade').classList.toggle('open', !office); $('page').classList.toggle('open', !office); $('cover').classList.toggle('open', !!A.sheet); UI.put($('cover'), A.sheet ? SHEETS[A.sheet]() : ''); gone();
  if (press && press.el && press.on) { const b = find(press.id); if (b) b.classList.add('down'); }
  const off = (el, v) => { if (el.inert !== v) el.inert = v; }; off($('office'), !office || !!A.sheet); off($('list'), !office || !!A.sheet); off($('page'), office || !!A.sheet); off($('peek'), office || !!A.sheet);
  if (wasSheet !== A.sheet) { if (A.sheet) { if (!wasSheet) giver = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null; const s = $('cover').firstElementChild; if (s) s.focus({ preventScroll: true }); } else if (giver) { const b = find(giver); if (b) b.focus({ preventScroll: true }); giver = null; } wasSheet = A.sheet; }
  if (moved) { // the focus goes to the title of the panel, and home again to its sign
    const was = wasFace; wasFace = face0(); const b = A.panel ? (was === A.panel + '+' && A.open !== null && find('more' + A.open)) || $('page').querySelector('h2') : was && find('sign-' + was.replace('+', '')); if (b) b.focus({ preventScroll: true });
    if (office && window.visualViewport && visualViewport.scale > 1.01) { const m = document.querySelector('meta[name=viewport]'), c = m.content; m.content = c + ', maximum-scale=1'; setTimeout(() => { m.content = c; }, 80); } // a panel left zoomed in must not zoom the office
  }
}
// ---- The quote card, and the label on a chart. The label lives outside the page, so following the pointer never redraws a panel
let onChart = null;
function showPeek() {
  if (UI.put($('peek'), peekHTML())) { const c = $('peek').firstElementChild; if (c) { const row = $('page').querySelector(`[data-key="r${A.peek}"]`), r = row && row.getBoundingClientRect(), h = c.offsetHeight; c.style.top = Math.max(16, Math.min(innerHeight - h - 16, (r ? r.top + r.height / 2 : innerHeight / 2) - h / 2)) + 'px'; } }
  if (onChart && !onChart.el.isConnected) onChart = null; label();
}
function label() {
  const show = onChart && !A.sheet; $('cross').hidden = $('tipbox').hidden = !show; if (!show) return; const { el, x } = onChart, r = el.getBoundingClientRect(), k = r.width / Number(el.getAttribute('width')), q = readChart(el, (x - r.left) / k), t = $('tipbox'), c = $('cross');
  UI.put(t, q.html); c.classList.toggle('quiet', !q.news); const cx = r.left + q.x * k, w = t.offsetWidth, h = t.offsetHeight; c.style.height = q.foot * k + 'px'; c.style.transform = `translate(${Math.round(cx)}px,${Math.round(r.top)}px)`;
  const below = r.bottom + 6 + h < innerHeight - 6; t.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)))}px,${Math.round(below ? r.bottom + 6 : Math.max(6, r.top - h - 6))}px)`;
}
/** Which row wants its card: at once when one is open already, else after a short rest. Leaving gives time to reach the card itself. */
function wantPeek(i, wait) { if (A.peekAt && A.peekAt.i === i) return; if (i === A.peek) { A.peekAt = null; return; } A.peekAt = { i, at: A.t + wait }; }
function hover(e) {
  if (scene !== 'play') return; const el = e.target.closest ? e.target.closest('svg.live') : null; onChart = el ? { el, x: e.clientX } : null; label(); if (e.pointerType === 'touch' || !A.panel || !wide()) return;
  const row = e.target.closest && e.target.closest('#page .row[data-key^="r"]'), key = row && Number(row.dataset.key.slice(1)); if (row && A.panel === 'trading' && A.more === null && kindOf(key) === 'open') wantPeek(key, A.peek === null ? look.peek_wait : look.peek_wait / 2); else if (e.target.closest && e.target.closest('#peek')) A.peekAt = null; else if (A.peek !== null || A.peekAt) wantPeek(null, look.peek_stay);
}
addEventListener('pointermove', hover); addEventListener('pointerdown', hover); addEventListener('pointerup', e => { if (e.pointerType === 'touch') { onChart = onChart && onChart.el.isConnected ? onChart : null; } });
document.documentElement.addEventListener('pointerleave', () => { onChart = null; label(); if (A.peek !== null) wantPeek(null, look.peek_stay); });
document.addEventListener('focusin', e => { const row = e.target.matches && e.target.matches('.who:focus-visible') && e.target.closest('#page .row[data-key^="r"]'); if (row && A.panel === 'trading' && wide()) wantPeek(Number(row.dataset.key.slice(1)), look.peek_wait); });
document.addEventListener('scroll', () => { if (onChart) { onChart = null; label(); } }, true);

// ---- The five signs. Each stands over its place, or as near to it as there is room: never over another sign, a button or the edge
function measure() {
  const g = look.sign_gap, r = e => { const q = e.getBoundingClientRect(); return { l: q.left - g, t: q.top - g, r: q.right + g, b: q.bottom + g }; };
  field = { size: AREAS.map(k => { const e = $('signs').querySelector(`[data-id="sign-${k}"]`); return { el: e, w: e.offsetWidth, h: e.offsetHeight }; }), walls: [...document.querySelectorAll('#pills > *, #side > *, #low > *')].filter(e => e.offsetWidth && e.offsetHeight).map(r) };
}
const spots = {}; // for a check: where each sign wants to be, and where it is
function placeSigns() {
  if (!field) return; const g = look.sign_gap, m = look.sign_edge, W = innerWidth, H = innerHeight, walls = field.walls.slice();
  AREAS.forEach((k, n) => {
    const { el, w, h } = field.size[n], [px, pz] = World.places[k], p = Cam.project(probe.set(px, look.sign_high, pz)), wantX = p.behind ? W / 2 - w / 2 : p.x - w / 2, wantY = p.behind ? H : p.y - h / 2, clampX = v => Math.max(m, Math.min(W - m - w, v)), clampY = v => Math.max(m, Math.min(H - m - h, v));
    const free = (x, y) => { for (const q of walls) if (x < q.r && x + w > q.l && y < q.b && y + h > q.t) return false; return true; }; let x = clampX(wantX), y = clampY(wantY);
    if (!free(x, y)) { let best = 1e9; const xs = [x, m, W - m - w], ys = [y, m, H - m - h], x0 = x, y0 = y; for (const q of walls) { xs.push(clampX(q.l - w), clampX(q.r)); ys.push(clampY(q.t - h), clampY(q.b)); } for (const a of xs) for (const b of ys) { const d = Math.hypot(a - x0, b - y0); if (d < best && free(a, b)) { best = d; x = a; y = b; } } }
    x = Math.round(x); y = Math.round(y); walls.push({ l: x - g, t: y - g, r: x + w + g, b: y + h + g }); const t = `translate(${x}px,${y}px)`; if (el.style.transform !== t) el.style.transform = t; const far = Math.hypot(x - wantX, y - wantY) > look.sign_pin; if (el.classList.contains('far') !== far) el.classList.toggle('far', far); spots[k] = { x, y, w, h, far };
  });
}
/** Tells the camera which part of the screen is free. diving: a panel is about to stand on the right. */
function clearArea(now, diving) {
  const H = innerHeight, a = $('pills'), b = document.querySelector('#low .card') || document.querySelector('[data-id=next]') || document.querySelector('[data-id=result]'); if (scene !== 'play') return Cam.clear({ top: H * 0.24, right: 0, bottom: H * 0.2, left: 0 }, now);
  if (diving) return Cam.clear((wide() || flat()) && !big() ? { top: 0, right: panelW(), bottom: 0, left: 0 } : { top: 0, right: 0, bottom: H * look.panel_peek, left: 0 }, now); if (!b || !field) return; Cam.clear({ top: a.getBoundingClientRect().bottom + 6, right: 0, bottom: flat() ? 10 : H - b.getBoundingClientRect().top + 6, left: 0 }, now);
}
function frame3d(now) { clearArea(now); Cam.place(); }
function fit() { document.documentElement.classList.toggle('large', parseFloat(getComputedStyle(document.documentElement).fontSize) >= look.large_text); const w = innerWidth, h = innerHeight; Cam.size(w, h); World.size(w, h, devicePixelRatio || 1); field = null; paint(); if (A.panel) clearArea(true, true); else clearArea(true); Cam.place(); dirty = true; }
const pool = {};
function bubbles() {
  const show = scene === 'play' && !A.panel && !A.sheet, on = new Set();
  if (show) for (const b of World.bubbles()) {
    const p = Cam.project(b.pos); if (p.behind || p.x < -40 || p.x > innerWidth + 40) continue; on.add(b.id); let q = pool[b.id];
    if (!q) { q = pool[b.id] = { el: document.createElement('div'), k: null }; $('bubbles').appendChild(q.el); } const k = b.icon + '|' + b.text; if (q.k !== k) { q.k = k; q.el.innerHTML = (b.icon ? sign(b.icon, 20) : '') + `<span>${esc(b.text)}</span>`; q.w = q.el.offsetWidth; }
    if (q.el.hidden) q.el.hidden = false; q.el.style.transform = `translate(${Math.round(p.x - q.w / 2)}px,${Math.round(p.y - 34)}px)`;
  }
  for (const id in pool) if (!on.has(id) && !pool[id].el.hidden) pool[id].el.hidden = true;
}

// ---- Loop. The month moves only on the open office: every panel, pop-up, person, glide and pause holds it.
const free = () => scene === 'play' && S.phase === 'month' && !A.panel && !A.sheet && !A.card && !A.dive && !Cam.auto, running = () => free() && !A.paused;
const on3d = () => scene !== 'play' || !A.panel;
let live = true;
/** Something new is on screen: taps wait a moment, so a finger already on its way presses nothing it has not seen. */
function guard(seconds) { A.guard = Math.max(A.guard, A.t + seconds); A.guardMost = A.t + tune.guard_most; }
/** True for a tap too soon after something changed under it. A hurried tap on something new waits a little more, up to a limit. */
function early(id) {
  if (scene !== 'play') return false; if (A.t < A.guard) { A.guard = Math.max(A.guard, Math.min(A.t + tune.tap_guard, A.guardMost)); return true; }
  return id === 'next' && A.t - A.turned < tune.turn_guard;
}
function update(dt) {
  A.t += dt; if (scene === 'play' && !A.panel && Cam.atHome() !== A.home) dirty = true; // the Start view button comes and goes
  const now = A.sheet ? A.sheet + S.month : face0(); if (now !== A.face0) { guard(/^(stop|year|end)/.test(now) || /^(stop|year|end)/.test(A.face0) ? tune.tap_guard : tune.turn_guard); A.face0 = now; }
  if (A.peekAt && A.t >= A.peekAt.at) { A.peek = A.peekAt.i !== null && A.panel === 'trading' && A.more === null ? A.peekAt.i : null; A.peekAt = null; dirty = true; }
  if (A.dive && A.t >= A.dive.at) { openPanel(A.dive.area); paint(); guard(tune.turn_guard); A.face0 = face0(); }
  if (press && press.hold && !press.held && A.t - press.t >= look.hold_after) { if (press.hold === 'skip') { if (scene === 'play' && S.phase === 'month') { press.held = true; A.skip = true; A.acc = 1; A.paused = false; dirty = true; } } else { press.held = true; Cam.hold(press.hold); } }
  if (A.skip && (!press || !press.held)) A.skip = false; const skip = A.skip && free(), run = skip || running(); live = !(scene === 'play' && A.paused) || Cam.auto;
  if (run) { A.acc += dt / (skip ? tune.fast_seconds : tune.month_seconds); if (A.acc >= 1) { if (Cam.touching && !skip) A.acc = 1; else turn(); } } // the month waits for your finger to lift
  if (A.note && A.t > A.note.until) { A.note = null; dirty = true; } if (A.arrive && A.t > A.arrive.until && !A.sheet && !A.panel) { A.arrive = null; dirty = true; }
  if (A.visit && scene === 'play') visitSoon();
  if (on3d()) { Cam.update(dt); World.update(live ? dt : 0, S, { k: scene === 'play' ? A.acc : 0.5, fast: skip, quiet: calm, real: STEP }); const f = A.card && target(A.card), a = Cam.focused; World.view(Cam.state.yaw, f ? f.pos : a && Cam.auto ? a.pos : null); }
  Sound.update(dt, { rain: scene === 'play' && S.phase === 'month' && Sim.crashKnown(S) > 0, office: on3d() && live && !A.skip && !A.sheet, people: World.inside.people, eye: Cam.state });
}
/** Goes to see who or what is new, unless you are busy; if the line has gone by then, it stays away. */
function visitSoon() {
  if (A.panel || A.sheet) return; if (!A.arrive) { A.visit = null; return; } if (A.skip || A.card || A.dive || Cam.touching || press || Cam.moving() || A.t - A.touched < look.glide_quiet) return;
  const a = A.visit, t = target(a.id); A.visit = null; dirty = true; if (a.kind === 'person' && t) Cam.glide(t.pos, look.focus_person, look.stay_person, tall(t)); else Cam.glide(new THREE.Vector3(a.pos.x, 0, a.pos.z), look.focus_area, look.stay_area, 0);
}
let wasHome = true, wasAuto = false;
function draw() {
  const h = Cam.atHome(); if (h !== wasHome || Cam.auto !== wasAuto) { wasHome = h; wasAuto = Cam.auto; dirty = true; }
  if (dirty) paint(); if (!on3d()) return; const m = $('mline'); if (m) m.style.transform = `scaleX(${A.acc.toFixed(3)})`; counting(); World.render(Cam.camera); if (scene === 'play') placeSigns(); bubbles();
}
/** This month's number runs up from nothing while you watch. */
function counting() {
  const c = A.count, el = c && $('made'); if (!el) return; const k = calm || A.skip ? 1 : Math.min(1, (A.t - c.at) / Math.max(0.01, tune.count_seconds)), text = signed(S.made.total * (1 - (1 - k) ** 3)), q = el.lastChild; if (q.data !== text) q.data = text; if (k === 1) A.count = null;
}
let last, acc = 0, lastDraw = -1, lastText = 0, drawnSheet = null;
function tick() {
  const now = clock.now(); acc += Math.min(now - last, 0.25); last = now; let n = 0; while (acc >= STEP - look.early) { update(STEP); acc -= STEP; n++; } if (!n) return; // a refresh that comes a little early still counts, and the difference is kept
  if (now - lastText > 0.25) { lastText = now; if (on3d() && live) dirty = true; }
  if (!on3d()) { if (dirty) paint(); return; }
  if (drawnSheet !== A.sheet) { drawnSheet = A.sheet; lastDraw = now; return draw(); } // a pop-up shows at once
  const gap = scene === 'play' && Cam.moving() ? 0 : A.sheet ? 1 / look.rate_sheet : live || World.busy() ? 1 / look.rate_run : Infinity;
  if (gap !== Infinity ? now - lastDraw >= gap - look.early : dirty) { lastDraw = gap && gap !== Infinity ? Math.max(lastDraw + gap, now - gap) : now; draw(); }
}
function frame() { tick(); requestAnimationFrame(frame); }

// ---- Touch on the buttons. A button lets go when the finger slips off it, or when a panel starts to scroll.
let press = null, lastUp = -1e9;
const find = id => { const l = document.querySelectorAll(`[data-id="${id}"]`); for (const b of l) if (!b.closest('[inert]') && b.getClientRects().length) return b; return null; }, HOLD = { zoomin: 'in', zoomout: 'out', turn: 'right', next: 'skip' };
/** Every touch anywhere: wakes the sound. A touch on the office stops a glide there; a button sends the camera back to where you had it. */
function touched(button) { Sound.start(); A.touched = A.t; if (Cam.auto) { if (button) Cam.leave(); else Cam.halt(); dirty = true; } return false; }
function letGo() { if (!press) return; if (press.el) press.el.classList.remove('down'); document.querySelectorAll('.down').forEach(b => b.classList.remove('down')); if (press.held) { if (press.hold === 'skip') { A.skip = false; dirty = true; } else Cam.hold(null); } press = null; }
$('ui').addEventListener('pointerdown', e => {
  if (press) return; touched(true); const b = e.target.closest('[data-id]');
  if (!b || e.button) return void early(); const id = b.dataset.id, soon = early(id); if (soon && !(HOLD[id] && !A.panel && !A.sheet)) return; press = { id, soon, el: b, on: true, pid: e.pointerId, t: A.t, hold: HOLD[id], r: b.getBoundingClientRect() }; b.classList.add('down');
  try { b.releasePointerCapture(e.pointerId); } catch (q) { /* it was not held */ }
});
const slip = (e, r) => { const d = look.button_slip; return e.clientX < r.left - d || e.clientX > r.right + d || e.clientY < r.top - d || e.clientY > r.bottom + d; };
addEventListener('pointermove', e => { if (press && e.pointerId === press.pid && slip(e, press.r)) letGo(); });
addEventListener('pointerup', e => { lastUp = performance.now(); if (scene === 'play') A.touched = A.t; if (!press || e.pointerId !== press.pid) return; const p = press, ok = !slip(e, p.r) && !p.held && !p.soon; /* too soon for a tap, but holding still works */ letGo(); if (ok && find(p.id)) act(p.id); }, true);
addEventListener('pointercancel', e => { lastUp = performance.now(); if (press && e.pointerId === press.pid) letGo(); }, true);
$('ui').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b || performance.now() - lastUp < 700) return; touched(true); if (early(b.dataset.id)) return; act(b.dataset.id); }); // a keyboard or a screen reader
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => { if (on3d()) e.preventDefault(); }, { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault());

function key(code) {
  const hit = id => { const b = find(id); if (b) act(id); return !!b; }, office = !A.panel; dirty = true; if (code === 'KeyM') { Sound.next(); tapped(); save(); return; }
  if (code === 'Enter') return hit('primary') || office && hit('next'); if (scene !== 'play') return; if (A.sheet) return; const n = /^(?:Digit|Numpad)([1-5])$/.exec(code); if (n) return visit(AREAS[n[1] - 1]);
  if (code === 'Escape') { if (A.card) closeCard(); else hit('back'); return; } if (code === 'KeyU') return hit('undo'); if (!office) return;
  if (code === 'Space') DO.pause(); else if (code === 'KeyN') hit('next');
  else { const s = look.key_slide, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[code]; if (d) { if (A.card) closeCard(true); return Cam.slide(d[0], d[1]); } if (code === 'Equal' || code === 'NumpadAdd') zoomBy(1); else if (code === 'Minus' || code === 'NumpadSubtract') zoomBy(-1); else if (code === 'KeyQ') turnBy(-1); else if (code === 'KeyE') turnBy(1); else if (code === 'Digit0' || code === 'Numpad0') DO.home(); }
}
/** Tab stays inside an open panel or pop-up: everything else is inert. */
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.code === 'Tab') return; const f = document.activeElement, own = f && f.matches && f.matches('button:focus-visible') && (e.code === 'Enter' || e.code === 'Space'), arrow = e.code.startsWith('Arrow'); Sound.start(); if (own) return;
  if (e.repeat && !(arrow && !A.panel && !A.sheet)) return; if (e.code === 'Space' || arrow && !A.panel && !A.sheet) e.preventDefault();
  if (Cam.auto) Cam.leave(); if (e.code === 'Enter') e.preventDefault(); if (scene === 'play' && A.t < A.guard && (e.code === 'Enter' || e.code === 'KeyN')) return; key(e.code);
});
const away = () => { Cam.drop(); letGo(); Sound.rest(); if (scene === 'play') { if (S.phase === 'month') A.paused = true; dirty = true; save(true); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else { Sound.wake(); if (!on3d()) World.render(Cam.camera); } });
addEventListener('pagehide', away); addEventListener('resize', () => { fit(); draw(); if (!on3d()) World.render(Cam.camera); }); // a new size empties the picture behind the panel, so it is drawn once more

// ---- What a check can read and drive (?manual=1 stops the loop; players never see it)
window.game = {
  get scene() { return scene; }, get state() { return S; }, get ui() { return A; }, get events() { return events; }, get cam() { return Cam; }, get world() { return World; }, get signs() { return spots; },
  press(code) { key(code); }, hold() {},
  step(n = 1, picture = true) { for (let i = 0; i < n; i++) update(STEP); if (picture) { dirty = true; paint(); draw(); } },
  /** Everything that can be tapped now, in css px. */
  buttons() { if (dirty) paint(); const out = []; for (const b of document.querySelectorAll('[data-id]')) { if (b.id === 'shade' || b.classList.contains('tabto') || b.closest('[inert]')) continue; const r = b.getBoundingClientRect(); if (!r.width) continue; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!top || !b.contains(top)) continue; out.push({ id: b.dataset.id, x: r.left, y: r.top, w: r.width, h: r.height, text: b.textContent.trim() || b.getAttribute('aria-label') || '' }); } return out; },
};

$('ui').innerHTML = '<div id="bubbles"></div><div id="office"><div id="signs"></div><div id="low"></div><div id="pills"></div><div id="side"></div></div><nav id="list"></nav><div id="shade" data-id="shade"></div><div id="page"></div><div id="peek"></div><div id="ghosts" inert aria-hidden="true"></div><div id="cover"></div><div id="title"></div><div id="cross" hidden></div><div id="tipbox" role="status" hidden></div>';
for (const k of LOOK.MOTION) document.documentElement.style.setProperty('--' + k.replace('_', '-'), look[k] + 's'); for (const k of ['wide_panel', 'side_panel']) document.documentElement.style.setProperty('--' + k.replace('_', '-'), look[k] + 'px');
if (manual) document.documentElement.classList.add('still'); World.init($('world')); loadLocal(); showSaved();
Cam.init($('world'), {
  down: () => touched(), tap: tapWorld, placing: () => false, put() {},
  moved() { if (scene !== 'play') return; if (A.dive) A.dive = null; dirty = true; if (A.card) closeCard(true); },
});
fit(); Cam.drifting(true); Cam.home(true); Cam.drifting(true); loadCloud(); if (document.fonts) document.fonts.ready.then(() => { field = null; dirty = true; });
if (params.get('scene') === 'play') begin(true);
last = clock.now(); for (let i = 0; i < 2; i++) update(STEP); dirty = true; draw();
if (!manual) { requestAnimationFrame(frame); setInterval(() => { if (!document.hidden && clock.now() - last > 0.1) tick(); }, 50); }
