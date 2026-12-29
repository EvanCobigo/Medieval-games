// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// Speed check at iPhone size. Run: node perf_test.js   Prints numbers, and exits 1 when a budget is broken.
// Drawing commands are counted and then thrown away, so script time is measured without the software graphics here.
// Nothing here says how fast a phone's graphics chip is. The clock and the frame loop are stepped by hand, so counts repeat.
'use strict';
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const URL0 = 'file://' + path.join(__dirname, 'index.html'), SLOW = 4;
const LIMIT = { calls: 100, triangles: 90000, script: 4, page: 0, paused: 0, run: [28, 31], sheet: [13, 16], move: 60, heapMB: 1, nodes: 50, clock: 0.02 };

/** Runs in the page before the game: counts graphics commands and takes over the clock and the frame loop. */
function hook(byHand) {
  const G = window.__g = { stub: true, calls: 0, tris: 0, shadowCalls: 0, shadowTris: 0, shadowPasses: 0, links: 0, texUploads: 0, listeners: 0, fb: null }, P = WebGL2RenderingContext.prototype;
  const tri = (m, n) => m === 4 ? n / 3 : 0, count = (m, n, k) => { G.calls++; G.tris += tri(m, n) * k; if (G.fb) { G.shadowCalls++; G.shadowTris += tri(m, n) * k; } };
  const wrap = (name, f) => { const old = P[name]; P[name] = function (...a) { if (f(...a) !== false) return old.apply(this, a); }; };
  wrap('drawElements', (m, n) => { count(m, n, 1); return !G.stub; }); wrap('drawArrays', (m, s, n) => { count(m, n, 1); return !G.stub; });
  wrap('drawElementsInstanced', (m, n, t, o, k) => { count(m, n, k); return !G.stub; }); wrap('drawArraysInstanced', (m, s, n, k) => { count(m, n, k); return !G.stub; });
  wrap('bindFramebuffer', (t, f) => { if (f && !G.fb) G.shadowPasses++; G.fb = f; }); wrap('linkProgram', () => { G.links++; });
  for (const n of ['texImage2D', 'texSubImage2D']) wrap(n, () => { G.texUploads++; });
  let W; Object.defineProperty(window, 'World', { configurable: true, get: () => W, set(w) {
    W = w; G.draws = 0; G.initMs = 0; const init = w.init, render = w.render;
    w.init = c => { const t = performance.now(); init(c); G.initMs = performance.now() - t; };
    w.render = c => { const t = performance.now(); render(c); G.draws++; if (G.draws === 1) { G.first = performance.now(); G.firstDrawMs = G.first - t; } };
  } });
  if (!byHand) return; const real = performance.now.bind(performance); let t = 100, cb = null, offset = null; window.GAME_CLOCK = { now: () => t };
  /* world.js reads performance.now itself, so it must follow the same clock */ G.takeClock = () => { offset = real() - t * 1000; performance.now = () => t * 1000 + offset; }; window.requestAnimationFrame = f => { cb = f; return 1; };
  /** One screen refresh, dt seconds after the last. Returns its script time in ms. */
  G.tick = (dt = 1 / 60) => { if (offset === null) G.takeClock(); t += dt; const a = real(); if (cb) cb(); return real() - a; }; G.time = () => t;
  /** Runs n refreshes; each(i) is called before each. Splits times into refreshes that drew and those that did not. */
  G.run = (n, each, dt) => { const all = [], drawn = [], d0 = G.draws; for (let i = 0; i < n; i++) { if (each) each(i); const d = G.draws, ms = G.tick(dt); all.push(ms); if (G.draws > d) drawn.push(ms); } const at = (l, q) => { const s = [...l].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(2) : 0; };
    return { mid: at(drawn, 0.5), p99: at(drawn, 0.99), max: at(drawn, 1), allMid: at(all, 0.5), draws: G.draws - d0, perSec: +((G.draws - d0) / (n * (dt || 1 / 60))).toFixed(1) }; };
  /** The finished office: everyone in it, every desk and room. */
  G.full = () => { const S = game.state; S.cash = 80000; S.best = 80000; S.goals = S.goals.map(() => true); for (let n = 0; n < 30; n++) { const a = Sim.people(S).find(p => p.can), b = Sim.roomsToBuild(S).find(p => p.can); if (!a && !b) break; if (a) Sim.hire(S, a.id); else Sim.build(S, b.id); S.cash = 80000; } if (!Sim.people(S).every(p => p.hired) || Sim.roomsToBuild(S).some(p => p.can)) throw new Error('the office is not full'); World.reset(S); quiet(); };
  const quiet = G.quiet = () => { const A = game.ui; A.sheet = null; A.card = null; A.dive = null; A.panel = null; A.more = null; A.open = null; A.acc = 0; A.paused = false; Cam.home(true); game.press('F0'); };
  /** One finger on the world, by script. */
  G.finger = (type, x, y, id = 1) => document.getElementById('world').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: id === 1 }));
}

async function open(browser, { byHand = true, slow = 1, query = '?scene=play&seed=7' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable'); if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await page.addInitScript(hook, byHand); await page.goto(URL0 + query); return { ctx, page, cdp, errors };
}
async function memory(o) {
  for (let i = 0; i < 3; i++) await o.cdp.send('HeapProfiler.collectGarbage'); const m = {}; for (const x of (await o.cdp.send('Performance.getMetrics')).metrics) m[x.name] = x.value;
  return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2), nodes: m.Nodes, listeners: m.JSEventListeners, ...(await o.page.evaluate(() => ({ geometries: World.renderer.info.memory.geometries, textures: World.renderer.info.memory.textures, programs: World.renderer.info.programs.length, dom: document.querySelectorAll('*').length }))) };
}
module.exports = { hook, open, memory, SLOW };

async function main() {
  const began = Date.now(), browser = await chromium.launch(), fails = [], show = (k, v) => console.log(k.padEnd(34) + (typeof v === 'string' ? v : JSON.stringify(v))), must = (ok, text) => { if (!ok) fails.push(text); };
  // ---- 1. Script time a frame, with this machine slowed 4 times
  let o = await open(browser, { slow: SLOW }); const load = await o.page.evaluate(() => ({ init: Math.round(__g.initMs), firstDraw: Math.round(__g.firstDrawMs), firstPicture: Math.round(__g.first) }));
  show('Load, slowed 4x, ms', load); show('Sounds, loaded after the first picture', fs.statSync(path.join(__dirname, 'assets/sounds.js')).size + ''); show('Bytes the page loads', fs.readdirSync(__dirname).filter(f => ['index.html', 'style.css', 'config.js', 'look.js', 'sim.js', 'models.js', 'world.js', 'camera.js', 'icons.js', 'sound.js', 'ui.js', 'game.js'].includes(f)).reduce((a, f) => a + fs.statSync(path.join(__dirname, f)).size, fs.statSync(path.join(__dirname, 'vendor/three.min.js')).size) + '');
  const script = await o.page.evaluate(() => {
    const G = __g, R = {}, A = game.ui; G.quiet(); G.run(120); R['day one, running'] = G.run(600); G.full(); G.run(120); R['full office, running'] = G.run(600, () => { if (A.sheet) G.quiet(); });
    G.quiet(); G.finger('pointerdown', 200, 400); R['full, dragging'] = G.run(600, i => G.finger('pointermove', 200 + 120 * Math.sin(i / 25), 400 + 120 * Math.cos(i / 40))); G.finger('pointerup', 200, 400);
    G.quiet(); Cam.hold('right'); R['full, turning'] = G.run(480); Cam.hold(null); G.quiet(); let c = 0; R['full, skipping ahead'] = G.run(900, i => { if (A.sheet) { G.quiet(); c++; } if (i % 60 === 0) game.press('KeyN'); });
    G.quiet(); const known = Sim.crashKnown; Sim.crashKnown = () => 1; World.sync(game.state); World.react('crash', 'Prices fell hard this month!'); R['full, crash reaction'] = G.run(240); Sim.crashKnown = known; G.full(); return R;
  });
  console.log('\nScript ms for each refresh that draws, slowed 4x (middle / worst 1% / worst); all refreshes, middle; pictures a second');
  for (const [k, r] of Object.entries(script)) { show('  ' + k, `${r.mid} / ${r.p99} / ${r.max}; ${r.allMid}; ${r.perSec}`); must(r.mid / SLOW < LIMIT.script, `script ${k}: ${(r.mid / SLOW).toFixed(2)} ms at full speed`); }
  // ---- 2. What is drawn
  const drawn = await o.page.evaluate(() => {
    const G = __g, out = {}, gl = World.renderer.getContext(), one = () => { for (const k of ['calls', 'tris', 'shadowCalls', 'shadowTris', 'shadowPasses']) G[k] = 0; const d = G.draws; let n = 0; while (G.draws < d + 60 && n++ < 400) G.tick(); const c = G.draws - d; return { drawn: c, callsWithShadow: G.shadowPasses ? Math.round((G.calls - G.shadowCalls) / c + G.shadowCalls / G.shadowPasses) : G.calls / c, trisWithShadow: G.shadowPasses ? Math.round((G.tris - G.shadowTris) / c + G.shadowTris / G.shadowPasses) : Math.round(G.tris / c), trisPicture: Math.round((G.tris - G.shadowTris) / c), shadowRedrawsPerPicture: +(G.shadowPasses / c).toFixed(2) }; };
    G.quiet(); out.full = one(); Cam.zoom(9); G.run(60); out.fullZoomedOut = one(); G.quiet(); game.press('F0'); game.ui.paused = true; out.canvas = [gl.drawingBufferWidth, gl.drawingBufferHeight, gl.getParameter(gl.SAMPLES)]; out.shadowMap = World.scene.children.filter(x => x.isLight && x.shadow).map(x => x.shadow.map && x.shadow.map.width); out.programs = World.renderer.info.programs.length; out.textures = World.renderer.info.memory.textures; return out;
  });
  console.log(''); for (const [k, r] of Object.entries(drawn)) show('Drawn: ' + k, r);
  for (const k of ['full', 'fullZoomedOut']) { must(drawn[k].callsWithShadow < LIMIT.calls, `${k}: ${drawn[k].callsWithShadow} draw calls`); must(drawn[k].trisWithShadow < LIMIT.triangles, `${k}: ${drawn[k].trisWithShadow} triangles with shadows`); }
  // ---- 5. Pictures drawn a second, by the rules in CONTROLS.md 7, and the clock
  const rate = await o.page.evaluate(() => {
    const G = __g, A = game.ui, R = {}, per = (n, f) => G.run(n || 300, f).perSec; G.quiet(); R.running = per(300, () => { if (A.sheet) G.quiet(); });
    G.quiet(); Cam.hold('right'); R.turning = per(); Cam.hold(null); G.quiet(); A.sheet = 'year'; A.ev = { type: 'year', year: 1, report: Sim.yearReport(game.state) }; game.press('F0'); G.run(30); R.sheet = per();
    G.quiet(); A.paused = true; game.press('F0'); G.run(180); G.run(30); R.paused = per(); game.press('KeyN'); G.quiet(); A.paused = true; game.press('F0'); G.run(600); R.pausedAfterAMonth = per();
    G.quiet(); A.paused = true; A.card = 'me'; game.press('F0'); G.run(180); R.pausedWithCard = per();
    for (const s of ['trading', 'news', 'clients', 'hr', 'accounts']) { G.quiet(); G.run(30); document.querySelector(`[data-id=sign-${s}]`).click(); G.run(90); if (A.panel !== s) throw new Error(s + ' did not open'); R['panel ' + s] = per(); } G.quiet(); return R;
  });
  const clocks = await o.page.evaluate(() => { const G = __g, A = game.ui, R = {}; for (const ms of [16.67, 33.3, 50, 100, 200, 240, 300, 600]) { G.quiet(); const a = A.t, t = G.time(); G.run(40, () => { if (A.sheet) G.quiet(); }, ms / 1000); R[ms + 'ms'] = +((A.t - a) / (G.time() - t)).toFixed(3); }
    /* Safari's clock counts whole milliseconds: does the loop still draw every refresh while the camera moves? */ const now = GAME_CLOCK.now; GAME_CLOCK.now = () => Math.floor(now() * 1000) / 1000; G.quiet(); G.tick(); Cam.hold('right'); const d = G.draws; G.run(600, null, 1 / 60); R.wholeMsClockDrawn = (G.draws - d) / 600; Cam.hold(null); GAME_CLOCK.now = now; return R; });
  console.log(''); show('Pictures a second', rate); show('Game time / real time, by gap', clocks);
  for (const k of ['paused', 'pausedAfterAMonth', 'pausedWithCard', 'panel trading', 'panel news', 'panel clients', 'panel hr', 'panel accounts']) must(rate[k] === 0, `${k}: ${rate[k]} pictures a second, should be 0`); must(rate.running >= LIMIT.run[0] && rate.running <= LIMIT.run[1], `running: ${rate.running} a second`); must(rate.sheet >= LIMIT.sheet[0] && rate.sheet <= LIMIT.sheet[1], `sheet: ${rate.sheet} a second`); must(rate.turning <= LIMIT.move + 0.5, `moving: ${rate.turning} a second`);
  for (const k of ['33.3ms', '50ms', '100ms', '200ms']) must(Math.abs(clocks[k] - 1) < LIMIT.clock, `clock at ${k}: ${clocks[k]}`);
  must(!o.errors.length, 'errors: ' + o.errors.join('; ')); await o.ctx.close();
  // ---- 3. Memory: ten minutes in the full office, after five to warm up, then a whole 240-month run
  o = await open(browser, { query: '?scene=play&seed=7&manual=1' }); await o.page.evaluate(() => { __g.full(); for (let i = 0; i < 20; i++) game.step(30); __g.pin = () => { const A = game.ui; if (A.sheet || A.panel || A.paused) __g.quiet(); if (A.acc > 0.95) A.acc = 0; }; });
  const mins = async n => { for (let q = 0; q < n; q++) await o.page.evaluate(() => { for (let i = 0; i < 900; i++) { __g.pin(); game.step(4); } }); }; await mins(5); const m0 = await memory(o);
  await mins(10); const m1 = await memory(o);
  const end = await o.page.evaluate(() => { __g.quiet(); let n = 0; while (game.state.phase === 'month' && n++ < 60000) { const A = game.ui; if (A.sheet === 'end') break; game.press(A.sheet ? 'Enter' : 'KeyN'); game.step(32, n % 3 === 0); } return { month: game.state.month, phase: game.state.phase, loops: n }; }), m2 = await memory(o);
  console.log(''); show('Memory at the start', m0); show('  after 10 minutes', m1); show('  after 240 months', m2); show('  run ended', end);
  must(m1.heapMB - m0.heapMB < LIMIT.heapMB, `heap grew ${(m1.heapMB - m0.heapMB).toFixed(2)} MB in ten minutes`); must(m1.nodes - m0.nodes < LIMIT.nodes, `page nodes grew by ${m1.nodes - m0.nodes}`); must(m1.geometries <= m0.geometries && m2.geometries <= m0.geometries + 1, 'geometries grew'); must(m2.textures <= m0.textures, 'textures grew'); must(m2.listeners <= m0.listeners + 5, 'listeners grew'); must(!o.errors.length, 'errors: ' + o.errors.join('; '));
  await browser.close(); console.log(`\n${fails.length ? 'OVER BUDGET\n  ' + fails.join('\n  ') : 'ALL WITHIN BUDGET'}\n${Math.round((Date.now() - began) / 1000)} s`); process.exit(fails.length ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
