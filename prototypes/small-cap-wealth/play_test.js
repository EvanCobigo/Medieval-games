// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?
// Date: 2026-12-27
// Plays the page by touch at four phone sizes, from the title to every ending, and looks at every frame it stops on:
// fingertip size, text inside the screen, inside its button and clear of other text, no errors, and the time to draw.
//   node prototypes/small-cap-wealth/play_test.js [size]     pictures go to $SHOTS
'use strict';
const { chromium } = require('playwright'), fs = require('fs');
const OUT = process.env.SHOTS || require('path').join(require('os').tmpdir(), 'small-cap-wealth-shots'), URL = 'file://' + __dirname + '/index.html?manual=1&save=1&seed=';
const SIZES = { '320x568': [320, 568, 2], '390x664': [390, 664, 3], '393x852': [393, 852, 3], '440x956': [440, 956, 3] }, TIP = 44, SLOW = 12, SEED = 5;
fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const said = new Set(), need = (ok, what) => { if (!ok && !said.has(what)) { said.add(what); bad++; console.log('FAIL  ' + what); } return ok; };

/** Runs in the page: notes where text lands. A big filled box hides what was under it. */
function spy() {
  const text = Art.text, rect = Art.rect; window.seen = [];
  Art.text = (s, x, y, c, align = 0, big = 0, shadow) => { const w = Art.textW(s, big), a = Math.round(x - (align === 1 ? w / 2 : align === 2 ? w : 0)); if (window.seen) window.seen.push([String(s), a, Math.round(y), w, +big ? 11 : 7]); return text(s, x, y, c, align, big, shadow); };
  Art.rect = (x, y, w, h, c) => { if (h >= 9 && w >= 12) window.seen = window.seen.filter(([, a, b, q, r]) => !(a + q / 2 >= x && a + q / 2 <= x + w && b + r / 2 >= y && b + r / 2 <= y + h)); return rect(x, y, w, h, c); };
  window.look = tip => {
    window.seen = []; game.step(1); const out = [], T = window.seen, W = Art.W, H = Art.H;
    for (const [s, x, y, w, h] of T) {
      if (x < 0 || y < 0 || x + w > W || y + h > H) out.push(`text outside the screen: "${s}"`);
      const z = game.zones.filter(q => q.v[3] <= 34 && q.v[2] < W - 12 && x + w / 2 > q.v[0] && x + w / 2 < q.v[0] + q.v[2] && y >= q.v[1] && y + h <= q.v[1] + q.v[3])[0]; if (z && (x < z.v[0] || x + w > z.v[0] + z.v[2])) out.push(`text wider than its button ${z.id}: "${s}"`);
    }
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const [a, ax, ay, aw, ah] = T[i], [b, bx, by, bw, bh] = T[j]; if (a !== b && a && b && ax + 1 < bx + bw && bx + 1 < ax + aw && ay + 1 < by + bh && by + 1 < ay + ah) out.push(`text over text: "${a}" and "${b}"`); }
    for (const z of game.zones) if (z.w * game.css < tip - 0.1 || z.h * game.css < tip - 0.1) out.push(`small target ${z.id}: ${(z.w * game.css).toFixed(0)} x ${(z.h * game.css).toFixed(0)}`);
    return out;
  };
}

async function run(browser, name, [width, height, deviceScaleFactor]) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true }), errors = [], p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  const get = f => p.evaluate(f), step = n => p.evaluate(n => game.step(n), n), ok = (v, what) => need(v, `${name}: ${what}`), shot = n => p.screenshot({ path: `${OUT}/${name}-${n}.png` });
  const look = async (where, pic) => { for (const q of await p.evaluate(t => look(t), TIP)) ok(false, `${where}: ${q}`); if (pic) await shot(pic); };
  const point = id => p.evaluate(id => { game.step(1); const z = game.zones.find(q => q.id === id), r = document.getElementById('game').getBoundingClientRect(); return z && [r.left + (z.v[0] + z.v[2] / 2) * game.css, r.top + (z.v[1] + z.v[3] / 2) * game.css]; }, id);
  const tap = async id => { if (await get('game.ui.guard > game.ui.t')) await step(30); const q = await point(id); if (!ok(q, 'no button ' + id)) return false; await p.touchscreen.tap(q[0], q[1]); await step(2); return true; };
  const ui = k => p.evaluate(k => game.ui[k], k), month = () => get('game.state.month'), open = async seed => { await p.goto(URL + (seed || SEED)); await get(spy); await step(20); };
  const stops = {}, clear = async () => { for (let n = 0; n < 12 && await ui('sheet'); n++) { const t = await get('game.ui.sheet === "stop" ? game.ui.ev.type : game.ui.sheet'); if (t === 'end') return; if (!stops[t]) { stops[t] = await month(); await look(t + ' sheet', 'sheet-' + t); } await tap('primary'); } };
  const next = async () => { await clear(); if (await ui('screen') !== 'office') return ok(false, 'expected the office'); const m = await month(); await tap('next'); ok(await month() === m + 1, 'Next month moves one month'); };

  await open(); await look('title', 'title'); await tap('primary'); ok(await get('game.scene') === 'play' && await month() === 0, 'a new firm opens'); await look('first office', 'office-first');
  // every tab, every page
  await tap('primary'); ok(await ui('screen') === 'market', 'the big button opens the market');
  for (const t of [0, 1, 2]) { await tap('tab' + t); await look('market tab ' + t, 'market-' + t); }
  await tap('news'); await look('news', 'news'); await tap('primary'); await tap('tab0'); await tap('cell0');
  for (let i = 0; i < 15; i++) { ok(await ui('sel') === i, 'pages in order'); await look('page ' + i, i < 1 || i > 11 ? 'page-' + i : ''); await tap('chart'); await look('page ' + i + ' other chart'); if (i < 12) { await tap('bars'); await look('earned ' + i, i ? '' : 'earned'); await tap('primary'); } await tap('nextco'); }
  // the clock waits on a page
  await step(60 * 20); ok(await month() === 0, 'time waits while a page is open');
  // first investment: half in the fund, some in a firm
  for (let k = 0; k < 12; k++) await tap('nextco'); await tap('buy'); await look('buy', 'buy'); const c0 = await get('game.state.cash'); await tap('buy1');
  ok(Math.abs(await get('game.state.cash') - c0 / 2) < 1 && await get('game.state.lots[12].length') === 1, 'half the cash buys the fund'); await look('bought', 'bought');
  for (let k = 0; k < 9; k++) await tap('prev'); await tap('buy'); await tap('buy0'); ok(await get('game.state.lots[3].length') === 1, 'a second holding');
  await tap('back'); await tap('back'); ok(await ui('screen') === 'office', 'back to the office'); await look('office', 'office');
  await step(60 * 15 + 30); ok(await month() === 1, 'a month takes about 15 seconds'); await clear(); await look('month 1', 'month-1');
  await next(); await next(); ok(await get('game.ui.ev && game.ui.ev.type') === 'firstdiv' || stops.firstdiv, 'the first dividend is explained at month 3'); await clear();
  // a sale pays what the button said
  await tap('chip0'); await tap('sell'); await p.evaluate(() => { window.seen = []; game.step(1); }); const quote = await get(`window.seen.filter(t => t[0].startsWith('You get')).pop()[0]`), c1 = await get('game.state.cash'); await look('sell', 'sell'); await tap('sell1');
  const got = await get('game.state.cash') - c1; ok(quote === 'You get $' + Math.round(got).toLocaleString('en-US'), `sold for ${got}, the button said "${quote}"`); await look('sold', 'sold'); await tap('back');
  // staff, a desk, a long shot
  await tap('grow'); await look('grow', 'grow'); await tap('hire'); ok(await get('!!game.state.analyst'), 'Odette is hired'); await tap('grow'); await look('grow with Odette', 'grow-odette'); await tap('letgo'); ok(await get('!!game.state.analyst'), 'letting go asks twice');
  await tap('desk'); await look('placing', 'placing'); await tap('primary'); ok(await get('game.state.desks.length') === 3, 'a desk is placed'); await look('three desks', 'desks'); await tap('grow'); await look('grow, full'); await tap('primary');
  await tap('market'); await tap('tab2'); const free = await get('game.state.offers.findIndex(o => o)'); await tap('offer' + free); await look('long shot', 'shot'); const cap = await get('Sim.maxVenture(game.state)'); await tap('put2'); ok(await get('game.state.ventures[0].put') === cap, 'the most goes in a long shot'); await look('long shot out', 'shot-out'); await tap('back');
  // fast forward: a tap stops it and does nothing else; a stop event stops it too
  await clear(); if (!await ui('speed')) await tap('play'); let m = await month(); await tap('fast'); ok(await ui('speed') === 2, 'fast forward runs'); await step(62); ok(await month() === m + 1, 'a month a second'); await look('skipping', 'fast');
  if (await ui('speed') === 2) { const q = await point('market'); await p.touchscreen.tap(q[0], q[1]); await step(1); ok(await ui('speed') === 0 && await ui('screen') === 'office', 'any tap only stops the rush'); }
  await clear(); await tap('fast'); for (let k = 0; k < 40 && await ui('speed') === 2; k++) await step(30); ok(await ui('sheet'), 'fast forward stops at an event');
  // put the money back, then play on
  await clear(); await tap('market'); await tap('tab1'); await tap('asset12'); await tap('buy'); await tap('buy1'); await tap('back'); await tap('back');
  while (await month() < 14) await next(); await clear(); ok(stops.year, 'a year sheet at month 12'); await look('second year', 'year-2');
  const before = await get('JSON.stringify(game.state)'); await p.reload(); await get(spy); await step(5); await look('title with a save', 'continue'); await tap('primary'); ok(await get('JSON.stringify(game.state)') === before, 'a reload goes on from the same place'); ok(await ui('speed') === 0, 'paused after a reload'); await look('after reload', 'reload');
  await tap('worth'); await look('worth', 'worth'); await tap('back');
  // a sheet that has only just opened ignores the finger that opened it
  await tap('chip0'); await step(30); const own = await get('JSON.stringify(game.state.lots)'), sellAt = await point('sell'); await p.touchscreen.tap(sellAt[0], sellAt[1]); await step(6); await p.touchscreen.tap(sellAt[0], sellAt[1]); await step(6);
  ok(await ui('sheet') === 'sell' && await get('JSON.stringify(game.state.lots)') === own, 'a double tap on Sell sells nothing'); await step(40); await p.evaluate(() => { game.ui.sheet = null; }); await step(40); await tap('back');
  // the rest of the twenty years; every new kind of stop is looked at
  const costs = []; for (let guard = 0; guard < 300 && await get('game.state.phase') === 'month'; guard++) { await clear(); await p.evaluate(() => { for (let k = 0; k < 12 && !game.ui.sheet && game.state.phase === 'month'; k++) game.press('KeyN'); }); const l = await month(); if (l > 60 && !costs.length || l > 200 && costs.length === 1) { await clear(); for (const w of ['office', 'market']) { if (w === 'market') await tap('market'); await look(`${w}, month ${l}`, `${w}-late${costs.length}`); if (w === 'market') { for (const t of [1, 2]) { await tap('tab' + t); await look('late tab ' + t); } await tap('tab0'); await tap('cell3'); await look('late page', 'page-late' + costs.length); await tap('back'); await tap('back'); } } costs.push(1); } }
  await clear(); ok(stops.crash, 'a crash is seen'); await look('the end', 'end-done'); ok(await get('game.state.phase') === 'done' && await month() === 240, 'the run ends at month 240'); await tap('books'); await look('looking back', 'end-worth'); await tap('back'); ok(await ui('sheet') === 'end', 'back to the end sheet');
  await tap('primary'); ok(await month() === 0 && await get('game.state.trades') === 0, 'a new firm');
  // the two bad ends, and the warning
  await p.evaluate(() => { Object.assign(game.state, { cash: 5000 }); }); await tap('next'); await clear(); await p.evaluate(() => { Object.assign(game.state, { cash: 3500 }); }); await tap('next'); ok(stops.warn, 'a warning under $6,000'); await clear(); await look('in danger', 'danger');
  for (let k = 0; k < 14 && await get('game.state.phase') === 'month'; k++) { await clear(); await p.evaluate(() => { game.state.cash = Math.max(game.state.cash, 1500); }); await tap('next'); } await clear(); ok(await get('game.state.why') === 'poor', 'a year under $4,000 ends it'); await look('end, poor', 'end-poor'); await tap('primary');
  await p.evaluate(() => { Object.assign(game.state, { cash: 20 }); }); await tap('next'); await clear(); ok(await get('game.state.why') === 'bills', 'unpaid bills end it'); await look('end, bills', 'end-bills'); await tap('primary');
  for (const [w, go] of [['office', 0], ['company page', 1]]) { if (go) { await tap('primary'); await tap('cell2'); } const ms = await p.evaluate(() => { const t = performance.now(); for (let k = 0; k < 60; k++) game.step(1); return (performance.now() - t) / 60; }); ok(ms < SLOW, `${w} draws in ${ms.toFixed(1)} ms`); console.log(`      ${name}: ${w} ${ms.toFixed(1)} ms a picture`); }
  // a damaged save opens as a new firm, never as a dead title
  const KEYS = await get("Object.keys(localStorage).find(k => k.startsWith('small-cap-wealth'))"), kept = await p.evaluate(k => localStorage.getItem(k), KEYS);
  for (const [what, hurt] of [['null price', s => { s.S.p[3] = null; }], ['no desks', s => { delete s.S.desks; }], ['unknown company', s => { s.S.co[2].key = 'ZZZZ'; }], ['empty market', s => { s.S.h = {}; }]]) {
    const s = JSON.parse(kept); hurt(s); await p.evaluate(([k, v]) => { window.onpagehide = null; localStorage.setItem(k, v); }, [KEYS, JSON.stringify(s)]);
    const q = await ctx.newPage(); q.on('pageerror', e => errors.push(what + ': ' + e.message)); await q.goto(URL + SEED); await q.evaluate(() => game.step(20)); ok(await q.evaluate(() => game.zones.map(z => z.id).join()) === 'primary', `a save with ${what} opens as a new firm`); await q.close();
  }
  ok(!errors.length, 'page errors: ' + errors.slice(0, 3).join(' / ')); console.log(`      ${name}: stops first seen at ${JSON.stringify(stops)}`); await ctx.close();
}
(async () => {
  const t0 = Date.now(), browser = await chromium.launch(); await Promise.all(Object.entries(SIZES).filter(([n]) => !process.argv[2] || n === process.argv[2]).map(([n, s]) => run(browser, n, s).catch(e => need(false, `${n}: stopped, ${e.message.split('\n')[0]}`))));
  await browser.close(); console.log(`${bad ? bad + ' checks failed' : 'All checks passed'} in ${((Date.now() - t0) / 1e3).toFixed(0)} s`); process.exit(bad ? 1 : 0);
})();
