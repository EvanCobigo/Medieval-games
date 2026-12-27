// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// Plays the page by touch on phone sizes: every button by finger, a save and reload mid-day, a
// second device picking up the cloud copy, and the office matching the game on every step.
//   node prototypes/small-cap/play_test.js
'use strict';
const { chromium } = require('playwright');
const URL = 'file://' + __dirname + '/index.html?manual=1&save=1&seed=5', OUT = __dirname + '/evidence/';
const SIZES = { 'iphone-se': [320, 568, 2], 'iphone-13-safari': [390, 664, 3], 'iphone-15': [393, 852, 3], 'iphone-pro-max': [440, 956, 3] };
let bad = 0; const need = (ok, what) => { if (!ok) { bad++; console.log('FAIL  ' + what); } return ok; };

async function run(browser, name, [width, height, deviceScaleFactor]) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true }), errors = [];
  await ctx.addInitScript(() => { // a stand-in for the private copy Claude keeps, held by the test
    window.claude = { use: async n => n === 'user' ? { id: async () => 'u1' } : n === 'db' ? { doc: path => ({
      get: async () => { const j = localStorage.getItem('mock:' + path); return { exists: !!j, data: () => JSON.parse(j) }; },
      set: async v => localStorage.setItem('mock:' + path, JSON.stringify(v)) }) } : null };
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  const step = n => p.evaluate(n => game.step(n), n), get = f => p.evaluate(f);
  const tap = async id => { const z = await p.evaluate(id => { game.step(1); const z = game.zones.find(q => q.id === id), r = document.getElementById('game').getBoundingClientRect(); return z && [r.left + (z.x + z.w / 2) * game.css, r.top + (z.y + z.h / 2) * game.css, z.w * game.css, z.h * game.css]; }, id);
    if (!need(z, `${name}: no button ${id}`)) return; need(z[2] >= 43.5 && z[3] >= 43.5, `${name}: ${id} is a small target, ${z[2]} x ${z[3]}`); await p.touchscreen.tap(z[0], z[1]); await step(2); };
  const tapAt = async f => { const [x, y] = await p.evaluate(`(${f})()`); await p.touchscreen.tap(x, y); await step(2); };
  const deskPoint = `() => { const r = document.getElementById('game').getBoundingClientRect(), d = Office.deskAt(game.state.desks[0]); return [r.left + d[0] * game.css, r.top + (d[1] + 14) * game.css]; }`;
  const shot = n => p.screenshot({ path: OUT + n + '.png' });

  await p.goto(URL); await step(30); if (name === 'iphone-15') await shot('title');
  await tap('primary'); need(await get('game.ui.sheet') === 'paper', name + ': the paper opens the day'); if (name === 'iphone-15') await shot('morning');
  await tap('primary'); need(await get('game.state.phase') === 'open', name + ': the market opens'); await step(120);
  await tapAt(deskPoint); need(await get('game.ui.screen') === 'trade', name + ': tapping a desk opens the trading screen');
  await tap('tab1'); await tap('part1'); await tap('buy'); need(await get('game.state.stocks[1].sh') > 0, name + ': buying'); await step(700); if (name === 'iphone-15') await shot('trade');
  // the news banner: clear of the tabs, opens its own stock from anywhere on it, and from the office
  const land = (i, sel, screen) => p.evaluate(([i, sel, screen]) => { game.ui.sel = sel; game.ui.screen = screen; flash('VOLQ is climbing', 'False: melting chip', 1, i); game.step(2); }, [i, sel, screen]);
  const bannerAt = share => p.evaluate(s => { const z = game.zones.find(q => q.id === 'flash'), r = document.getElementById('game').getBoundingClientRect(); return [r.left + (z.x + z.w * s) * game.css, r.top + (z.y + z.h / 2) * game.css]; }, share);
  for (const screen of ['trade', 'office']) for (const at of [0.08, 0.5, 0.93]) { await land(1, 2, screen); const [x, y] = await bannerAt(at); await p.touchscreen.tap(x, y); await step(2); need(await get('game.ui.sel') === 1 && await get('game.ui.screen') === 'trade' && await get('game.ui.flash.until') === 0, `${name}: the banner opens its stock from the ${screen}, tapped at ${at}`); }
  await land(-1, 2, 'trade'); await tap('flash'); need(await get('game.ui.sel') === 2, name + ': a market-wide story only closes');
  await land(1, 2, 'trade'); if (name === 'iphone-13-safari') await shot('trade-banner'); await tap('tab0'); need(await get('game.ui.sel') === 0, name + ': the tabs work under a banner'); await p.evaluate(() => { game.ui.flash = null; game.ui.sel = 1; });
  // sizes and selling
  await tap('sell'); need(await get('game.state.stocks[1].sh') === 0, name + ': one tap sells everything');
  await tap('part0'); await tap('buy'); const q1 = await get('game.state.stocks[1].sh'); await tap('buy'); const q2 = await get('game.state.stocks[1].sh') - q1; need(q1 > 1 && Math.abs(q1 - q2) <= 1, `${name}: two quarters are equal (${q1}, ${q2})`);
  await tap('half'); need(Math.abs(await get('game.state.stocks[1].sh') - (q1 + q2) / 2) <= 1, name + ': half sells half');
  const label = () => p.evaluate(() => { const t = [], was = Art.text, f = Art.text; Art.text = (s, ...a) => { t.push(String(s)); return f(s, ...a); }; game.step(1); Art.text = was; return t; });
  await p.evaluate(() => { const S = game.state; S.cash += 20000; Sim.buy(S, 1, Sim.canBuy(S, 1)); S.kept = S.cash; }); let l = await label(); need(l.includes('Desks full') && l.includes('Sell VOLQ first'), name + ': full desks say what to sell'); if (name === 'iphone-13-safari') await shot('trade-full');
  await p.evaluate(() => { const S = game.state; Sim.sell(S, 1, 40); S.cash = 3; }); l = await label(); need(l.includes('No cash left') && !l.includes('Desks full'), name + ': no cash is only said without cash');
  need(await p.evaluate(() => ['$15,000 of $15,000', '$10,000 of $10,000'].every(s => Art.textW('Desk room left: ' + s) <= Art.W - 12)), name + ': the desk room line fits');
  await p.evaluate(() => { const S = game.state; S.stocks[1].sh = 20; S.stocks[1].cost = 20 * S.stocks[1].p; S.cash = 7800; delete S.kept; });
  await tap('speed0'); const t0 = await get('game.state.tick'); await step(120); need(await get('game.state.tick') === t0, name + ': pause holds the market');
  await tap('speed1'); await step(260); const one = await get('game.state.tick') - t0; await tap('speed2'); const t1 = await get('game.state.tick'); await step(260); const fast = await get('game.state.tick') - t1;
  need(fast > one * 1.5, `${name}: fast is faster (${one} against ${fast})`);
  await tap('news'); if (name === 'iphone-15') await shot('news'); await tap('primary'); await tap('primary'); await step(30); if (name === 'iphone-15') await shot('office-day');

  // leave mid-day and come back
  const before = await get('JSON.stringify([game.state.cash, game.state.tick, game.state.stocks.map(s => [s.sh, s.p]), game.state.seed])');
  await p.goto(URL); await step(10); await tap('primary');
  need(await get('JSON.stringify([game.state.cash, game.state.tick, game.state.stocks.map(s => [s.sh, s.p]), game.state.seed])') === before, name + ': a reload comes back to the same moment');
  need(await get('game.ui.speed') === 0, name + ': and comes back paused');

  // to the close, then the shop
  const close = () => p.evaluate(() => { let n = 0; while (game.state.phase === 'open' && n++ < 2000) { if (!game.ui.speed) game.ui.speed = 3; game.step(10, false); } game.step(60); });
  await tap('speed2'); await close(); if (name === 'iphone-15') await shot('close');
  await tap('primary'); await tap('shop'); if (name === 'iphone-15') await shot('shop'); await tap('hire'); need(await get('!!game.state.analyst'), name + ': hiring'); await step(200);
  await tap('shop'); await tap('desk'); if (name === 'iphone-15') await shot('place'); await tap('primary'); need(await get('game.state.desks.length') === 3, name + ': placing a desk'); await step(60); if (name === 'iphone-15') await shot('office-night');
  await tap('primary'); await tap('primary'); await step(200);

  // forty more days of trades: the office always matches the game, and every screen fits
  const wrong = await p.evaluate(() => {
    const out = new Set(); let days = 0, crashed = 0;
    while (days < 40 && game.state.phase !== 'over') {
      const S = game.state, A = game.ui;
      if (A.sheet || S.phase !== 'open') { game.step(1); const z = game.zones.find(q => q.id === 'primary'); if (S.phase === 'closed' && !A.sheet) days++; z.fn(); game.step(1); continue; }
      if (!A.speed) A.speed = 3; const r = (S.tick * 7919 + S.day * 31) % 97;
      if (r < 4) { A.sel = r % 3; A.part = 0.5; game.press('KeyB'); } else if (r < 8) { A.sel = r % 3; A.part = 1; game.press('KeyS'); }
      A.screen = r % 2 ? 'trade' : 'office'; if (S.day === 9 && S.tick === 60 && !S.crash) S.crash = { at: 62, size: 0.12, on: false }; game.step(9);
      const own = Sim.holdings(S) > 0, b = Sim.blocked(S);
      for (const a of Office.staff) if (!a.gone && S.phase === 'open') {
        const k = a.want.key;
        if (S.crash && S.crash.on && !a.react && !['panic', 'calm'].includes(k)) out.add('nobody reacts to the crash'); if (S.crash && S.crash.on) crashed++;
        if (k === 'panic' && !(S.crash && S.crash.on)) out.add('panic without a crash'); if (k === 'watch' && !own) out.add('watching shares nobody owns');
        if (a.who === 'boss' && !a.react && !(S.crash && S.crash.on) && own !== (k === 'watch')) out.add('boss ignores the position: ' + k);
        if (b.has(Math.round(a.x) + ',' + Math.round(a.y))) out.add('someone stands in the furniture');
      }
      for (const n of S.news) if (NEWS[n.id][0] === A.sel && Art.wrap(storyLine(n), Art.W - 24).length > 3) out.add('story too long: ' + NEWS[n.id][4]);
      if (!Number.isFinite(Sim.worth(S))) out.add('worth is not a number');
    }
    if (!crashed) out.add('no crash was seen'); return [[...out], days];
  });
  wrong[0].forEach(w => need(false, name + ': ' + w));

  // the backers: a warning first, always, then the end
  await p.evaluate(() => { game.ui.sheet = null; S = Sim.newRun(77); Office.reset(S); S.day = 2; Sim.open(S); S.cash = 5500; }); await close();
  need(await get('game.state.phase') === 'closed' && await get('game.state.warned'), name + ': the first close under the floor is a warning'); await step(5); if (name === 'iphone-15') await shot('warning');
  await tap('primary'); await tap('primary'); await tap('primary'); await close(); need(await get('game.state.phase') === 'over' && await get('game.state.why') === 'floor', name + ': the second one ends the run'); await step(5); if (name === 'iphone-15') await shot('shut-down');
  await tap('primary'); await tap('primary');
  // the end of a run, and a new one
  await p.evaluate(() => { const S = game.state; S.stocks.forEach(s => { s.sh = 0; s.cost = 0; }); if (S.phase === 'morning') { game.press('Enter'); } S.cash = 5; }); await close(); await step(5);
  need(await get('game.state.phase') === 'over' && await get('game.ui.sheet') === 'over', name + ': unpaid bills end the run'); if (name === 'iphone-15') await shot('over');
  await tap('primary'); need(await get('game.state.day') === 1 && await get('game.state.cash') === 10000, name + ': a new firm starts fresh');
  // another device: no local save, only the private copy
  await p.evaluate(() => localStorage.removeItem('small-cap-save-1')); await p.goto(URL); await p.waitForTimeout(100); await step(5); await tap('primary'); need(await get('game.state.day') === 1 && await get('game.ui.sheet') === 'paper', name + ': the private copy loads on another device');
  // broken save
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('small-cap-save-1', '{"S":{"v":1}}'); }); await p.goto(URL); await step(5); need(await get('game.scene') === 'title', name + ': a broken save still opens the title');
  const ms = await p.evaluate(() => { game.press('Enter'); game.press('Enter'); const t = performance.now(); for (let i = 0; i < 120; i++) game.step(1); return (performance.now() - t) / 120; });
  need(!errors.length, name + ': errors: ' + errors.slice(0, 3).join(' | '));
  console.log(`${name.padEnd(18)} ${wrong[1]} days played, ${ms.toFixed(1)} ms a picture`); await ctx.close();
}
(async () => { const b = await chromium.launch(); await Promise.all(Object.entries(SIZES).map(([n, s]) => run(b, n, s).catch(e => need(false, n + ': ' + e.message)))); await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0); })();
