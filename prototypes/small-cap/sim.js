// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// The market and the firm: plain data in, plain data out. No drawing and no clock, so
// balance_test.js can play thousands of runs of exactly what the page plays.
'use strict';
(function (root) {
  const tune = new Proxy({}, { get: (_, k) => root.CONFIG[k].value });

  /** The companies. vol: random wiggle a day; beta: how hard market mood hits; news: size of a strength-1 story. */
  const STOCKS = [
    { id: 'BTBY', name: 'Butterby Bakeries', sector: 'Food', trait: 'Steady', start: 48, vol: 0.018, beta: 0.5, news: 0.032, over: 0 },
    { id: 'VOLQ', name: 'Voltquill Systems', sector: 'Tech', trait: 'Wild', start: 112, vol: 0.045, beta: 1.25, news: 0.055, over: 0.1 },
    { id: 'MPUP', name: 'Moonpup Toys', sector: 'Toys', trait: 'Hype', start: 23, vol: 0.038, beta: 1, news: 0.06, over: 0.4 },
  ];

  /** Headlines: [stock (-1: everyone), direction, strength, rumor?, text, topic for the follow-up]. */
  const NEWS = [
    [0, 1, 1, 0, 'Butterby opens forty new corner bakeries this week', 'new bakeries'],
    [0, 1, 2, 0, 'Butterby wins the contract to feed every city school', 'school contract'],
    [0, 1, 1, 0, 'Flour prices drop. Butterby keeps the difference', 'cheap flour'],
    [0, -1, 1, 0, 'Butterby ovens recalled after a week of burnt loaves', 'oven recall'],
    [0, -1, 2, 0, 'Bakers walk out at three Butterby plants', 'bakers\' strike'],
    [0, -1, 1, 0, 'Butter shortage squeezes Butterby margins', 'butter shortage'],
    [0, 1, 1, 1, 'Someone saw Butterby tasting a secret croissant', 'secret croissant'],
    [0, 1, 2, 1, 'A big hotel chain may put Butterby on every breakfast tray', 'hotel deal'],
    [0, -1, 1, 1, 'A baker says the famous rye recipe was lost', 'lost recipe'],
    [0, -1, 2, 1, 'Inspectors were spotted outside Butterby\'s main kitchen', 'kitchen inspection'],
    [1, 1, 1, 0, 'Voltquill chips run cooler than promised in lab tests', 'lab tests'],
    [1, 1, 2, 0, 'The rail network picks Voltquill to run every train', 'rail contract'],
    [1, 1, 1, 0, 'Voltquill hires two hundred engineers', 'hiring spree'],
    [1, -1, 1, 0, 'Voltquill delays its new chip to next season', 'chip delay'],
    [1, -1, 2, 0, 'A factory fire stops Voltquill\'s main line', 'factory fire'],
    [1, -1, 1, 0, 'Voltquill loses its patent case in court', 'patent case'],
    [1, 1, 2, 1, 'A giant buyer is said to be circling Voltquill', 'buyout talk'],
    [1, 1, 1, 1, 'Leaked photo shows a tiny new Voltquill gadget', 'leaked gadget'],
    [1, -1, 1, 1, 'Voltquill\'s founder may be packing up the corner office', 'founder leaving'],
    [1, -1, 2, 1, 'Forum posts claim the new chip melts in sunlight', 'melting chip'],
    [2, 1, 1, 0, 'Moonpup plush sells out in under an hour', 'plush sell-out'],
    [2, 1, 2, 0, 'Moonpup signs a Saturday morning cartoon', 'cartoon deal'],
    [2, 1, 1, 0, 'Kids queue overnight for the glow-in-the-dark Moonpup', 'glow pup queue'],
    [2, -1, 1, 0, 'Moonpup warehouses are full of last year\'s toys', 'unsold toys'],
    [2, -1, 2, 0, 'Moonpup pulls its best seller over loose buttons', 'loose buttons'],
    [2, -1, 1, 0, 'Shops cut Moonpup shelf space in half', 'less shelf space'],
    [2, 1, 1, 1, 'A film star was seen carrying a Moonpup', 'film star sighting'],
    [2, 1, 2, 1, 'Word is a Moonpup theme park is on the drawing board', 'theme park'],
    [2, -1, 1, 1, 'Playgrounds say Moonpups are over. Yo-yos are in', 'yo-yo craze'],
    [2, -1, 2, 1, 'An ex-employee says the glow paint is not safe', 'glow paint scare'],
    [-1, 1, 1, 0, 'The central bank trims interest rates', 'rate cut'],
    [-1, -1, 1, 0, 'Fuel prices jump across the country', 'fuel jump'],
    [-1, 1, 1, 1, 'Talk of a tax holiday for every firm in town', 'tax holiday'],
    [-1, -1, 1, 1, 'Whispers of a bad jobs report due today', 'jobs report'],
  ];

  /** The one person for hire in this version. */
  const ANALYST = { name: 'Odette Finch', quirk: 'Rumor hound', quirkText: 'Sharp on rumors, careless with printed reports.' };

  const GRID = 6;                       // the room is GRID x GRID tiles
  const COFFEE = { x: 0, y: 2 };        // old and loud
  const FIXED = [COFFEE, { x: 0, y: 0 }, { x: 5, y: 0 }]; // coffee machine, cabinet, plant
  const DOOR = { x: 0, y: 5 };

  // ---- Seeded randomness: the seed lives in the save, so a reload continues the same run
  function rnd(S) {
    S.seed = (S.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(S.seed ^ (S.seed >>> 15), S.seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const norm = S => Math.sqrt(-2 * Math.log(1 - rnd(S))) * Math.cos(6.283185307 * rnd(S));
  const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** A fresh firm: $10,000, one room, two desks, an old coffee machine. */
  function newRun(seed) {
    const S = {
      v: 1, seed: seed | 0, day: 0, phase: 'morning', tick: 0,
      cash: tune.start_cash, rent: tune.rent, market: { kind: 'calm', left: 3 },
      stocks: STOCKS.map(s => ({ p: s.start, open: s.start, trend: 0, today: [], days: [s.start], sh: 0, cost: 0, made: 0 })),
      desks: [{ x: 3, y: 1 }, { x: 1, y: 3 }], analyst: null, news: [], used: [], crash: null,
      worthOpen: tune.start_cash, best: tune.start_cash, ledger: null, goal: false, trades: 0,
    };
    startDay(S);
    return S;
  }

  const price = (S, i) => S.stocks[i].p;
  const holdings = S => S.stocks.reduce((a, s) => a + s.sh * s.p, 0);
  const invested = S => S.stocks.reduce((a, s) => a + s.cost, 0);
  const worth = S => S.cash + holdings(S);
  const limit = S => S.desks.length * tune.desk_limit;

  // ---- The office's effect on staff
  /** Why a desk is good or bad to work at: [{d, text}] with d the comfort it adds. */
  function comfort(S, k) {
    const d = S.desks[k], out = [];
    if (d.x === 0 || d.y <= 1) out.push({ d: 1, text: 'By the window' });
    if (Math.abs(d.x - COFFEE.x) <= 1 && Math.abs(d.y - COFFEE.y) <= 1) out.push({ d: -1, text: 'Next to the loud coffee machine' });
    if (S.desks.some((o, j) => j !== k && Math.abs(o.x - d.x) <= 2 && Math.abs(o.y - d.y) <= 1)) out.push({ d: -1, text: 'Elbow to elbow with another desk' });
    if (S.desks.length > 2) out.push({ d: 1, text: 'Room to spread out papers' });
    return out;
  }
  const comfortSum = (S, k) => comfort(S, k).reduce((a, c) => a + c.d, 0);
  /** The analyst takes the most comfortable desk that is not yours (desk 0). */
  function analystDesk(S) {
    let best = 1;
    for (let k = 2; k < S.desks.length; k++) if (comfortSum(S, k) > comfortSum(S, best)) best = k;
    return best;
  }
  /** Chance that the analyst's call on a story is right. */
  function accuracy(S, rumor) {
    if (!S.analyst) return 0;
    return clamp(tune.accuracy_base + tune.accuracy_mood * S.analyst.mood / 100 + (rumor ? tune.quirk_rumor : tune.quirk_report), 0.5, 0.97);
  }

  // ---- A day
  /** Morning: market mood moves on, prices gap overnight, the headlines and the analyst's calls arrive. */
  function startDay(S) {
    S.day++; S.phase = 'morning'; S.tick = 0; S.ledger = null; S.crash = null;
    if (--S.market.left <= 0) {
      const r = rnd(S), was = S.market.kind;
      const kind = was === 'calm' ? (r < 0.5 ? 'boom' : r < 0.85 ? 'slump' : 'calm') : (r < 0.7 ? 'calm' : was === 'boom' ? 'slump' : 'boom');
      S.market = { kind, left: 2 + Math.floor(rnd(S) * 4) };
    }
    S.stocks.forEach((s, i) => {
      const c = STOCKS[i];
      s.trend = s.trend * 0.7 + norm(S) * c.vol * 0.3;
      if (S.day > 1) s.p *= Math.exp(norm(S) * c.vol * 0.35 + tune.pull * Math.log(c.start / s.p));
      s.open = s.p; s.today = [s.p]; s.made = 0;
    });
    const chance = S.market.kind === 'boom' ? tune.crash_boom : tune.crash_chance;
    if (S.day > 4 && rnd(S) < chance) S.crash = { at: 45 + Math.floor(rnd(S) * 80), size: tune.crash_size * (0.75 + rnd(S) * 0.6), on: false };
    makeNews(S);
    S.worthOpen = worth(S);
  }

  function makeNews(S) {
    const n = rnd(S) < 0.5 ? 2 : 3, taken = new Set();
    S.news = [];
    for (let guard = 0; S.news.length < n && guard < 200; guard++) {
      const rumor = rnd(S) < tune.rumor_share ? 1 : 0;
      // Day one opens on a printed good story, so there is something to try.
      const first = S.day === 1 && S.news.length === 0;
      const pool = NEWS.map((h, id) => id).filter(id => {
        const h = NEWS[id];
        return !S.used.includes(id) && !taken.has(h[0]) && (first ? !h[3] && h[1] > 0 && h[0] > 0 : h[3] === rumor)
          && (h[0] >= 0 || (S.day > 2 && !first));
      });
      if (!pool.length) { S.used = S.used.slice(-8); continue; }
      const id = pick(S, pool), h = NEWS[id];
      taken.add(h[0]); S.used.push(id);
      const real = rnd(S) < (h[3] ? tune.rumor_true : tune.report_true);
      const item = { id, real, at: 30 + Math.floor(rnd(S) * 105), size: h[2] * (0.6 + rnd(S) * 0.8), shown: false, call: null };
      if (S.analyst) item.call = rnd(S) < accuracy(S, h[3]) ? real : !real;
      S.news.push(item);
    }
    if (S.used.length > 22) S.used = S.used.slice(-14);
  }

  function open(S) { S.phase = 'open'; }

  /** How a story pushes one stock on one tick: a leak before the truth is out, then a jump, then a drift. */
  function newsPush(S, i, t) {
    let r = 0;
    for (const n of S.news) {
      const h = NEWS[n.id];
      if (h[0] !== -1 && h[0] !== i) continue;
      const c = STOCKS[i], full = h[1] * n.size * (h[0] === -1 ? 0.032 * c.beta : c.news) * tune.news_power;
      const leak = 0.25, k = t - n.at;
      if (k < 0) { r += full * leak / n.at; continue; }
      if (n.real) {
        if (k < 4) r += full * 0.3 / 4;
        else if (k < 34) r += full * (0.45 + c.over) / 30;
        else if (k < 60) r -= full * c.over / 26; // hype overshoots, then cools
      } else if (k < 12) r -= full * (leak + tune.false_snap) * (k < 2 ? 0.3 : 0.04); // most of the snap comes before anyone can react
    }
    return r;
  }

  /** One price update. Returns what happened: {type:'news', n}, {type:'crash'}, {type:'close'}. */
  function tick(S) {
    if (S.phase !== 'open') return [];
    const T = tune.ticks_per_day, ev = [];
    const mood = S.market.kind === 'boom' ? tune.boom_drift : S.market.kind === 'slump' ? tune.slump_drift : 0;
    const t = S.tick * 180 / T; // stories are timed on a 180-tick day
    let shock = 0;
    if (S.crash) {
      const k = t - S.crash.at;
      if (k >= 0 && !S.crash.on && !S.crash.done) { S.crash.on = true; ev.push({ type: 'crash' }); }
      if (k >= 0 && k < 22) shock = -S.crash.size / 22;
      else if (k >= 22) { if (S.crash.on) { S.crash.on = false; S.crash.done = true; } if (k < 60) shock = S.crash.size * 0.25 / 38; }
    }
    const wave = norm(S) * 0.006 * tune.noise / Math.sqrt(T); // everyone moves a little together
    S.stocks.forEach((s, i) => {
      const c = STOCKS[i];
      const r = ((mood + tune.base_drift) * c.beta + s.trend) / T + (newsPush(S, i, t) + shock * c.beta) * 180 / T
        + wave * c.beta + norm(S) * c.vol * tune.noise / Math.sqrt(T);
      s.p = Math.max(0.5, s.p * Math.exp(r));
      s.today.push(Math.round(s.p * 100) / 100);
    });
    S.tick++;
    for (const n of S.news) if (!n.shown && S.tick * 180 / T >= n.at + 2) {
      n.shown = true;
      if (n.call !== null && S.analyst) { S.analyst.calls++; if (n.call === n.real) S.analyst.right++; }
      ev.push({ type: 'news', n });
    }
    if (S.tick >= T) { closeDay(S); ev.push({ type: 'close' }); }
    return ev;
  }

  // ---- Orders
  /** Most shares you could buy now: cash, fees and the desks' limit. part: 0..1 of that. */
  function canBuy(S, i, part = 1) {
    const p = S.stocks[i].p, room = Math.max(0, limit(S) - invested(S));
    return Math.max(0, Math.floor(Math.min(S.cash / (1 + tune.trade_fee), room) * part / p));
  }
  /** Shares in one order: part of the desks' whole limit, so equal sizes are equal money, capped by room and cash. */
  const lot = (S, i, part) => Math.min(canBuy(S, i), Math.floor(limit(S) * part / S.stocks[i].p));
  function buy(S, i, n) {
    const s = S.stocks[i];
    n = Math.min(n | 0, canBuy(S, i));
    if (S.phase !== 'open' || n < 1) return null;
    const cost = n * s.p, fee = cost * tune.trade_fee;
    S.cash -= cost + fee; s.sh += n; s.cost += cost; s.made -= fee; S.trades++;
    return { n, cost, fee };
  }
  function sell(S, i, n) {
    const s = S.stocks[i];
    n = Math.min(n | 0, s.sh);
    if (S.phase !== 'open' || n < 1) return null;
    return { n, ...takeOut(S, i, n, tune.trade_fee) };
  }
  function takeOut(S, i, n, cut) {
    const s = S.stocks[i], got = n * s.p * (1 - cut), basis = s.cost * n / s.sh;
    S.cash += got; s.cost -= basis; s.sh -= n; s.made += got - basis; S.trades++;
    if (!s.sh) s.cost = 0;
    return { got, gain: got - basis };
  }

  /** The close: the day's result, then rent and wages. Bills you cannot cover sell your shares; still short ends the
   *  run. So does closing under the floor, but only after an evening's warning: the backers never leave without one. */
  function closeDay(S) {
    S.phase = 'closed';
    const wages = S.analyst ? tune.wage : 0, before = worth(S);
    const L = { day: S.day, trading: before - S.worthOpen, rent: S.rent, wages, forced: 0, rise: 0,
      stocks: S.stocks.map(s => (s.p / s.open - 1)) };
    S.cash -= S.rent + wages;
    for (let i = 0; i < S.stocks.length && S.cash < 0; i++) {
      const s = S.stocks[i];
      if (!s.sh) continue;
      const n = Math.min(s.sh, Math.ceil(-S.cash / (s.p * (1 - tune.fire_sale))));
      takeOut(S, i, n, tune.fire_sale); L.forced += n;
    }
    S.stocks.forEach(s => { s.days.push(Math.round(s.p * 100) / 100); if (s.days.length > 60) s.days.shift(); });
    L.net = worth(S) - S.worthOpen; L.worth = worth(S);
    S.best = Math.max(S.best, L.worth);
    if (S.day % tune.rent_every === 0) { L.rise = Math.round(S.rent * tune.rent_rise / 5) * 5; S.rent += L.rise; }
    if (S.analyst) {
      const a = S.analyst, was = a.mood;
      a.mood += (60 - a.mood) * 0.15 + 4 * comfortSum(S, analystDesk(S)) + (L.trading > 0 ? 6 : L.trading < 0 ? -6 : 0) - (S.crash && S.crash.done ? 12 : 0);
      a.mood = Math.round(clamp(a.mood, 0, 100)); a.shift = a.mood - was;
    }
    S.ledger = L;
    if (S.cash < 0) { S.phase = 'over'; S.why = 'bills'; }
    else if (L.worth < tune.floor_worth && S.warned) { S.phase = 'over'; S.why = 'floor'; }
    S.warned = L.worth < tune.warn_worth;
    return L;
  }

  // ---- The shop: after the close
  function hire(S) {
    if (S.phase !== 'closed' || S.analyst || S.cash < tune.hire_fee) return false;
    S.cash -= tune.hire_fee; S.analyst = { mood: 65, calls: 0, right: 0, shift: 0, since: S.day };
    return true;
  }
  function letGo(S) { S.analyst = null; }

  /** Tiles nobody can walk through. */
  function blocked(S, extra) {
    const b = new Set(FIXED.map(f => f.x + ',' + f.y));
    for (const d of extra ? [...S.desks, extra] : S.desks) { b.add(d.x + ',' + d.y); b.add((d.x + 1) + ',' + d.y); }
    return b;
  }
  /** Shortest walk between tiles, [] when there is none. */
  function path(b, from, to) {
    const key = p => p.x + ',' + p.y, prev = { [key(from)]: null }, q = [from];
    while (q.length) {
      const c = q.shift();
      if (c.x === to.x && c.y === to.y) { const out = []; for (let k = c; k; k = prev[key(k)]) out.unshift(k); return out; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { x: c.x + dx, y: c.y + dy };
        if (n.x < 0 || n.y < 0 || n.x >= GRID || n.y >= GRID || b.has(key(n)) || key(n) in prev) continue;
        prev[key(n)] = c; q.push(n);
      }
    }
    return [];
  }
  /** A desk is two tiles wide with its chair in front of the left one; everyone must still reach every chair. */
  function canPlace(S, x, y) {
    if (x < 0 || y < 0 || x + 1 >= GRID || y + 1 >= GRID) return false;
    const b = blocked(S), d = { x, y }, k = (a, c) => a + ',' + c;
    if (b.has(k(x, y)) || b.has(k(x + 1, y)) || b.has(k(x, y + 1))) return false;
    if ((x === DOOR.x && y === DOOR.y)) return false;
    const all = [...S.desks, d], nb = blocked(S, d);
    if (all.some(o => nb.has(k(o.x, o.y + 1)))) return false;
    return all.every(o => path(nb, DOOR, { x: o.x, y: o.y + 1 }).length) && path(nb, DOOR, { x: COFFEE.x + 1, y: COFFEE.y }).length > 0;
  }
  function buyDesk(S, x, y) {
    if (S.phase !== 'closed' || S.desks.length > 2 || S.cash < tune.desk_price || !canPlace(S, x, y)) return false;
    S.cash -= tune.desk_price; S.desks.push({ x, y });
    return true;
  }

  root.Sim = { STOCKS, NEWS, ANALYST, GRID, COFFEE, FIXED, DOOR, newRun, startDay, open, tick, closeDay, buy, sell, canBuy, lot, price,
    holdings, invested, worth, limit, comfort, comfortSum, analystDesk, accuracy, hire, letGo, blocked, path, canPlace, buyDesk };
})(typeof window === 'undefined' ? globalThis : window);
