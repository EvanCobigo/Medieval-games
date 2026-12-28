// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is one headline, one decision and two taps a better loop, with real sound?
// Date: 2026-12-28
// The market and the firm: plain data in, plain data out. No drawing and no clock, so
// balance_test.js can play thousands of runs of exactly what the page plays.
// Everything under S.h is hidden from the player. Only view() may turn it into something to show.
'use strict';
(function (root) {
  const tune = new Proxy({}, { get: (_, k) => root.CONFIG[k].value });

  const INDUSTRIES = ['Food', 'Tech', 'Toys', 'Travel', 'Health', 'Energy'];
  const KINDS = ['calm', 'wild', 'hype'];
  const FUND = 12, GOLD = 13, BOND = 14, ASSETS = 15;

  const co = (key, name, short, sector, kind, start, about) => ({ key, name, short, sector, industry: INDUSTRIES[sector], kind, start, about });
  /** The companies: the first 12 fill the slots (two per industry), the last 6 wait for an empty one. kind never shows. */
  const FIRMS = [
    co('BTBY', 'Butterby Bakeries', 'Butterby', 0, 'calm', 48, 'Bakeries on four hundred street corners. Steady sales.'),
    co('GLUG', 'Glugwell Drinks', 'Glugwell', 0, 'hype', 27, 'Soft drinks for young buyers. Sales swing with fashion.'),
    co('VOLQ', 'Voltquill Systems', 'Voltquill', 1, 'wild', 112, 'Designs computer chips. Big growth, big swings.'),
    co('TNKR', 'Tinkerlight Robots', 'Tinkerlight', 1, 'wild', 74, 'Home robots. Fast growing and expensive to run.'),
    co('MPUP', 'Moonpup Toys', 'Moonpup', 2, 'hype', 23, 'Soft toys. A hit now, but toy fashions change.'),
    co('LOOP', 'Loopaloo Parks', 'Loopaloo', 2, 'calm', 61, 'Amusement parks. Families come back every year.'),
    co('SALT', 'Saltmoor Shipping', 'Saltmoor', 3, 'calm', 39, 'Cargo ships on long contracts. Slow and steady.'),
    co('LARK', 'Larkwing Balloons', 'Larkwing', 3, 'wild', 55, 'Sightseeing flights. Good years and bad ones.'),
    co('FERN', 'Fernleaf Remedies', 'Fernleaf', 4, 'calm', 66, 'Everyday medicines. Steady demand.'),
    co('MEND', 'Mendwell Labs', 'Mendwell', 4, 'wild', 91, 'New medicines. A few big wins pay for many failures.'),
    co('KETL', 'Kettle & Coal', 'Kettle', 5, 'calm', 34, 'Heating for half the city. Steady income.'),
    co('GUST', 'Gustmill Power', 'Gustmill', 5, 'hype', 29, 'Wind power. Investors love it or leave it.'),
    co('PLMP', 'Plumpy Pickles', 'Plumpy', 0, 'calm', 31, 'Pickles and sauces. Small and steady.'),
    co('NIBB', 'Nibblet Games', 'Nibblet', 1, 'hype', 36, 'Phone games. One huge hit so far.'),
    co('KITE', 'Kitewhistle', 'Kitewhistle', 2, 'hype', 19, 'Outdoor toys. Sales swing with fashion.'),
    co('TRAM', 'Tramline & Sons', 'Tramline', 3, 'calm', 44, 'Runs the city trams. Steady income.'),
    co('BRIS', 'Bristle & Bloom', 'Bristle', 4, 'hype', 25, 'Designer toothbrushes. Popular for now.'),
    co('SUNP', 'Sunpocket', 'Sunpocket', 5, 'wild', 42, 'Folding solar panels. Big growth, big swings.'),
  ];
  /** The same, by key. */
  const COMPANIES = Object.fromEntries(FIRMS.map(f => [f.key, f]));
  const FIRST = 12; // slots, and so also the index of the first spare

  const OTHERS = {
    [FUND]: { key: 'FUND', name: 'Index Fund', kind: 'fund', industry: 'Fund', about: 'A small slice of 500 companies in one. Hard to beat over twenty years.' },
    [GOLD]: { key: 'GOLD', name: 'Gold', kind: 'gold', industry: 'Gold', about: 'Pays nothing while you hold it. Often rises when shares crash.' },
    [BOND]: { key: 'BOND', name: 'City Bonds', kind: 'bond', industry: 'Bonds', about: 'You lend to the city. The price stays the same and it pays you every month.' },
  };

  /** Rumors, by industry. There may be something behind one, or nothing. */
  const STORIES = {
    up: [
      ['{n} is close to a supermarket deal', '{n} is looking for a bigger factory', '{n} may expand into two new cities', 'Shops report strong demand for {n}', '{n} is cutting its costs'],
      ['{n} is close to a government order', 'Engineers are leaving rivals for {n}', '{n} may show a new product this year', 'Early tests at {n} go well', 'A large customer is talking to {n}'],
      ['Stores are ordering more from {n}', '{n} may license its brand for a film', '{n} is planning a second season line', 'Analysts hear of strong bookings at {n}', '{n} is hiring designers'],
      ['{n} is adding new routes', 'Bookings at {n} are strong', '{n} may win a city transport contract', '{n} is buying new equipment', 'Partners speak well of {n}'],
      ['Early trial results at {n} are good', '{n} may get approval for a new treatment', 'Hospitals are testing {n} products', '{n} is talking to a larger partner', 'Pharmacies report strong demand for {n}'],
      ['{n} is close to a long supply deal', '{n} may get permission for a new site', 'Households are switching to {n}', '{n} has found cheaper supply', 'City officials favor {n}'],
    ],
    down: [
      ['{n} has lost a supermarket order', 'Suppliers say {n} is paying late', '{n} may have to recall a product', 'Shops report slower sales at {n}', '{n} is cutting shifts'],
      ['{n} has delayed its next product', 'Two senior engineers have left {n}', 'Early tests at {n} failed', 'A large customer may be leaving {n}', '{n} is over budget'],
      ['Stores are returning stock to {n}', '{n} may cancel its next season', 'Analysts hear of weak bookings at {n}', '{n} is cutting its prices', 'A partner is unhappy with {n}'],
      ['{n} is cutting routes', 'Bookings at {n} are weak', '{n} may lose a city transport contract', '{n} has trouble with its equipment', 'Customers complain of delays at {n}'],
      ['A trial at {n} is going badly', '{n} may have to repeat a safety test', 'Hospitals are dropping {n}', '{n} has production problems', 'A regulator is looking at {n}'],
      ['{n} has lost a supply deal', 'Neighbors are fighting a new {n} site', '{n} may face higher repair costs', '{n} has asked for more time to pay', 'Inspectors are looking at {n}'],
    ],
  };

  /** The same kind of talk, for any company. */
  const GOSSIP = {
    up: ['{n} may be a takeover target', 'An investor is building a stake in {n}', '{n} is hiring again', '{n} may raise its prices', 'Insiders are buying shares in {n}',
      '{n} is ahead of its plan', '{n} may report a better year than expected', 'A rival is interested in {n}', '{n} has won new customers', 'Lenders trust {n} more'],
    down: ['The chief of {n} may be leaving', 'A large investor is selling {n}', '{n} is freezing hiring', '{n} may cut its prices to keep customers', 'Insiders are selling shares in {n}',
      '{n} is behind its plan', '{n} may report a worse year than expected', 'A rival is taking customers from {n}', '{n} has lost key staff', 'Lenders are worried about {n}'],
  };

  /** An industry is hit or lifted. This has happened, so it says why. */
  const WAVES = {
    up: [
      ['A record harvest cuts costs for food companies', 'The city ends its tax on food', 'Families are eating out more, lifting food companies'],
      ['Schools order computers in bulk, lifting tech companies', 'Chip prices fall, helping tech companies', 'Offices replace old machines, and tech orders jump'],
      ['Holiday sales break records for toy and leisure companies', 'A rise in births lifts toy companies', 'Families spend more on days out and toys'],
      ['Fuel prices fall, helping travel companies', 'A new public holiday lifts travel bookings', 'A key bridge reopens, saving travel companies hours'],
      ['The city will pay for more checkups, lifting health companies', 'Faster drug approvals help health companies', 'Health spending rises to a record'],
      ['A cold winter lifts energy sales', 'The city raises the price it pays for power', 'New factories push up demand for energy'],
    ],
    down: [
      ['A poor harvest doubles the price of flour', 'A food safety scare keeps customers away', 'Sugar prices jump, squeezing food companies'],
      ['A chip shortage slows tech companies', 'A new repair law hurts sales of new devices', 'Companies cut their spending on technology'],
      ['Holiday sales disappoint toy and leisure companies', 'A paint recall hits toy companies', 'Families cut spending on toys and days out'],
      ['Fuel prices jump, hurting travel companies', 'Weeks of storms force travel companies to cancel trips', 'A harbor strike stops travel companies'],
      ['The city cuts what it pays for medicine', 'New safety rules raise costs for health companies', 'Hospitals cut their orders'],
      ['A mild winter cuts energy sales', 'The city caps the price of power', 'A new tax hits energy companies'],
    ],
  };

  /** One company, one big surprise. */
  const JUMPS = {
    up: ['{n} wins a major court case', 'A rival closes and its customers move to {n}', '{n} wins a ten-year city contract', '{n} sells unused land at a high price', '{n} lands its biggest order ever', '{n} settles an old claim for less than feared',
      '{n} raises prices and keeps its customers', 'Profit at {n} beats all forecasts', 'A larger company buys a tenth of {n}', '{n} opens in three new countries', 'The city drops a rule that held {n} back', '{n} cuts its costs by a third',
      '{n} strikes a deal with a national chain', 'A new product from {n} sells out'],
    down: ['A fire closes the main {n} site', '{n} loses its biggest customer', 'Hidden costs found in the books at {n}', '{n} recalls everything it sold this spring', 'The founder of {n} resigns', 'A court orders {n} to pay damages',
      'A cyberattack stops work at {n}', 'A flood shuts {n} for weeks', 'A new rival undercuts {n} by half', '{n} writes off a factory it did not need', 'A failed upgrade halts production at {n}', '{n} loses a license it depends on',
      'Workers at {n} go on strike', 'Profit at {n} falls far short of forecasts'],
  };

  const CRASHES = ['A major bank fails and investors rush to sell', 'House prices collapse, taking lenders down with them', 'A trade dispute shuts two of the largest ports', 'A giant investment fund collapses, and panic spreads',
    'Share prices had run far ahead of profits, and investors rush out', 'Lenders call in their loans, all in the same week'];
  const BUSTS = ['{N} is bankrupt. Its shares are worth nothing', '{N} closes after failing to pay its debts', 'The bank takes over {N}. Shareholders get nothing', '{N} is out of business, with more debt than anyone knew'];
  const LISTS = ['{N} joins the stock market', '{N} sells its first shares to the public'];

  /** Tiny startups: a name and one line. None says how it will end. */
  const SHOTS = [
    ['Harbor Robotics', 'Robot arms for small workshops.'], ['Fresh Crate', 'Farm food delivered the same day.'], ['Quiet Motors', 'Electric engines for fishing boats.'], ['Green Roofs', 'Gardens for flat city roofs.'],
    ['Clearwater Labs', 'A cheap filter for drinking water.'], ['Loft & Beam', 'Homes built in a factory.'], ['Night Shift', 'An app that finds nurses for empty shifts.'], ['Second Wear', 'Buys and resells good used clothes.'],
    ['Coldline', 'Fridges that run without power for days.'], ['Paper Trail', 'Software for small law offices.'], ['Saltworks Energy', 'Batteries made from salt.'], ['Bright Steps', 'Shoes for people who stand all day.'],
    ['Low Orbit', 'Small satellites for farmers.'], ['Good Bread', 'Frozen dough for corner cafes.'], ['Honest Repair', 'Fixes phones at your door.'], ['Deep Root', 'Crops that need half the water.'],
  ];
  const SHOT_ENDS = {
    sink: ['{s} has failed. Your money is gone', '{s} ran out of cash and closed', '{s} closes. Investors get nothing'],
    meh: ['{s} is sold cheaply. You get ${a} back', '{s} never took off. You get ${a} back'],
    good: ['{s} finds its customers. You get ${a}', '{s} is bought by a rival. You get ${a}'],
    big: ['{s} is a hit. Your share pays ${a}', 'A giant buys {s}. You get ${a}'],
  };

  /** The one person for hire who studies companies. */
  const ANALYST = { name: 'Odette Finch' };
  /** The steps of the office, in order. Each brings room for more client money. Prices are in config.js as <id>_at, _price and _room. */
  const ROOMS = ['bram', 'posy', 'mabel', 'office', 'idris', 'meeting', 'full'];
  const SPOTS = [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 3, y: 3 }]; // where the desks stand; the first is yours

  const GRID = 6;                       // the room is GRID x GRID tiles
  const COFFEE = { x: 0, y: 2 };        // old and loud
  const FIXED = [COFFEE, { x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 1 }]; // coffee machine, cabinet, water cooler, plant
  const DOOR = { x: 0, y: 5 };

  // ---- Seeded randomness. Two streams live in the save: h.rm moves the market, h.rw picks words and long shots. Neither
  //      ever depends on the player, so a seed is one market for everyone. Hunches use their own roll, see feel().
  function rnd(h, k) {
    h[k] = (h[k] + 0x6D2B79F5) | 0;
    let t = Math.imul(h[k] ^ (h[k] >>> 15), h[k] | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const norm = h => Math.sqrt(-2 * Math.log(1 - rnd(h, 'rm'))) * Math.cos(6.283185307 * rnd(h, 'rm'));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cents = p => p >= 1 ? Math.round(p * 100) / 100 : Math.max(0.01, Math.round(p * 1e4) / 1e4);
  const cash$ = v => '$' + Math.round(Math.abs(v)).toLocaleString('en-US');
  const pct = r => Math.round(Math.abs(r) * 100) + '%';
  /** A line from a list, not one of those heard lately. */
  function say(h, list, tag, v = {}) {
    const old = h.last[tag] = h.last[tag] || [];
    let n = Math.floor(rnd(h, 'rw') * list.length);
    while (old.includes(n)) n = (n + 1) % list.length;
    old.push(n); if (old.length > list.length * 0.6) old.shift();
    return list[n].replace(/\{(\w)\}/g, (_, k) => v[k]);
  }
  /** Half the talk is about the trade, half could be about anyone. */
  function gossip(h, f, up) {
    const way = up ? 'up' : 'down', own = rnd(h, 'rw') < 0.5;
    return own ? say(h, STORIES[way][f.sector], 's' + f.sector + way, { n: f.short }) : say(h, GOSSIP[way], 'g' + way, { n: f.short });
  }
  /** All tuning values as plain numbers, read once a month: the live lookup is too slow for the inner loop. */
  function snapshot() {
    const K = {}, C = root.CONFIG;
    for (const k in C) K[k] = C[k].value;
    for (const k of KINDS) K[k] = { growth: K[k + '_growth'], swing: K[k + '_swing'], wiggle: K[k + '_wiggle'], debt: K[k + '_debt'],
      beta: K[k + '_beta'], mood: K[k + '_mood'], payout: K[k + '_payout'], pe: K[k + '_pe'], news: K[k + '_news'] };
    K.odds = ['strong', 'middling', 'weak'].map(q => [K[q + '_up'], K[q + '_flat'], K[q + '_down']]);
    return K;
  }

  // ---- The hidden market
  // A company: q firm quality 0..2, c this spell (1 rising, 0 level, -1 fading, -2 sinking), left months of it, g growth now,
  // hope the growth people expect, E profit a quarter, from E at the start, B debt, m price mood, st stories at work, k scale to dollars a share.
  function newFirm(h, K, f) {
    const T = K[f.kind], u = rnd(h, 'rm'), E = 2 + 3 * rnd(h, 'rm');
    return { q: u < K.strong_share ? 0 : u < 1 - K.weak_share ? 1 : 2, c: 0, left: 12 + Math.floor(rnd(h, 'rm') * 25), g: T.growth, hope: T.growth,
      E, from: E, div: E, B: T.debt * E, m: 0, bad: 0, st: [], k: 1, slot: -1, dead: false, paid: 0, sum: 0, real: 0, off: false, bars: [], owed: [], story: null };
  }

  /** One month for everything that has a price. Returns what happened, most of which the player never hears of. */
  function marketMonth(h, K, m) {
    const out = [], live = m > 0;
    let fall = 0;
    if (h.cool > 0) h.cool--;
    else if (rnd(h, 'rm') < K.crash_chance * clamp(1 + 8 * h.X, 0.4, 3)) {
      fall = K.crash_small + rnd(h, 'rm') * K.crash_extra; h.cool = K.crash_gap; h.hot = 6;
      out.push({ t: 'crash', up: false, text: say(h, CRASHES, 'crash') });
    }
    const harm = fall ? K.crash_profit : 0;
    if (h.boom > 0) h.boom--; else if (rnd(h, 'rm') < K.boom_chance) h.boom = 12 + Math.floor(rnd(h, 'rm') * 13);
    const scar = fall * K.crash_lasts; // this part of a crash never comes back
    h.X = clamp(K.market_keep * h.X + (h.hot-- > 0 ? 0.05 : K.mood_noise) * norm(h) + (h.boom ? K.boom_push : 0) - fall + scar, -0.7, 0.4);
    h.EF *= Math.exp(K.fund_growth / 12 + K.fund_noise * norm(h) - harm - scar);
    if (m % 3 === 0) h.fundDiv += K.pay_step * (h.EF * Math.exp(K.pay_noise * norm(h)) - h.fundDiv);
    h.G *= Math.exp(K.gold_growth / 12 + K.gold_noise * norm(h) + fall * K.gold_crash);
    for (let s = 0; s < 6; s++) {
      h.sec[s] *= K.wave_keep;
      if (rnd(h, 'rm') < K.wave_chance) {
        const up = rnd(h, 'rm') >= 0.5;
        h.sec[s] += (up ? 1 : -1) * (K.wave_small + K.wave_extra * rnd(h, 'rm'));
        out.push({ t: 'wave', sector: s, up, text: say(h, WAVES[up ? 'up' : 'down'][s], 'w' + s + up) });
      }
    }
    for (let id = 0; id < FIRMS.length; id++) {
      const c = h.cs[id], f = FIRMS[id], T = K[f.kind];
      if (c.dead) continue;
      if (--c.left <= 0) {
        let u = rnd(h, 'rm'), k = 0;
        while (k < 3 && (u -= K.odds[c.q][k]) > 0) k++;
        c.c = 1 - k; c.left = K.spell_months + Math.floor(rnd(h, 'rm') * (K.spell_extra + 1));
      }
      let shock = 0, talk = 0;
      if (rnd(h, 'rm') < K.story_chance) {
        const up = rnd(h, 'rm') < clamp(0.5 + 0.15 * c.c, 0.1, 0.9), s = (up ? 1 : -1) * (rnd(h, 'rm') < 0.5 ? 2 : 1) * (0.6 + 0.8 * rnd(h, 'rm')) * T.news;
        const months = 6 + Math.floor(rnd(h, 'rm') * 7);
        talk = s * K.story_true;
        if (rnd(h, 'rm') < K.story_true) c.st.push([s / months, months]);
        if (c.slot >= 0) out.push({ t: 'story', id, up, text: gossip(h, f, up) });
      }
      for (const s of c.st) { shock += s[0]; s[1]--; }
      if (c.st.length) c.st = c.st.filter(s => s[1] > 0);
      if (rnd(h, 'rm') < K.jump_chance) {
        const up = rnd(h, 'rm') >= 0.5, z = K.jump_size * (up ? 1 : -1) * (0.6 + 0.8 * rnd(h, 'rm'));
        shock += z; talk += z * 0.2;
        if (c.slot >= 0) out.push({ t: 'jump', id, up, text: say(h, JUMPS[up ? 'up' : 'down'], 'jump' + up, { n: f.short }) });
      }
      c.g += 0.15 * (T.growth + T.swing * c.c - K.big_drag * Math.max(0, Math.log(c.E / c.from / K.big_size)) - c.g); // giants slow down
      c.E *= Math.exp(c.g / 12 + T.wiggle * norm(h) + shock - (harm + scar) * T.beta);
      if (c.c === -2) c.B *= 1.025; else c.B += 0.03 * (T.debt * c.E - c.B);
      if (!live || c.slot < 0) c.B = Math.min(c.B, 6 * c.E); // nobody goes under before you can own them
      c.bad = c.B / c.E > K.bust_debt ? c.bad + 1 : 0;
      const u = rnd(h, 'rm');
      if (c.bad >= 3 && u < K.bust_chance) {
        c.dead = true;
        out.push({ t: 'bust', id, up: false, text: say(h, BUSTS, 'bust', { N: f.name }) });
      }
      c.hope += 0.06 * (c.g - c.hope);
      c.m = K.mood_keep * c.m + T.mood * norm(h) + talk;
      report(h, K, c, m);
    }
    return out;
  }

  /** A year's profit is known six months late, with errors. Some are corrected a year on. Debt is known just as late. */
  function report(h, K, c, m) {
    c.sum += c.E * 4 / 12;
    if (m % 12 === 0) { c.real = c.sum; c.sum = 0; }
    if (m % 3 === 0) {
      c.owed.push(c.B / c.E / 4 * Math.exp(0.15 * norm(h)));
      if (c.owed.length > 3) c.owed.shift();
    }
    if ((m - K.report_late) % 12 === 0 && c.real) {
      const far = rnd(h, 'rm') < K.report_bad, wrong = (far ? K.report_bad_noise : K.report_noise) * norm(h), fix = rnd(h, 'rm') < K.report_fix;
      const last = c.bars[c.bars.length - 1];
      if (last && c.off) { last.eps = c.was; last.corrected = true; }
      c.bars.push({ year: (m - K.report_late) / 12, eps: c.real * Math.exp(wrong), corrected: false });
      c.div += K.pay_step * (c.real * Math.exp(wrong + K.pay_noise * norm(h)) / 4 - c.div); // the board sets the dividend from its own late, imperfect books
      if (c.bars.length > 6) c.bars.shift();
      c.was = c.real; c.off = far && fix;
    }
  }

  const rawPrice = (h, K, id) => {
    const c = h.cs[id], f = FIRMS[id], T = K[f.kind];
    const feel = 2 * (c.hope - T.growth) - 0.1 * Math.max(0, c.B / c.E - 4) + T.beta * h.X + c.m + h.sec[f.sector];
    return c.E * 4 * T.pe * Math.exp(clamp(feel, -1.8, 1.4)) * c.k;
  };
  const rawFund = h => 16 * h.EF * Math.exp(h.X) * h.kf;
  /** Dividend a share this quarter, before tax. It moves slowly and follows old reports, so it says little about the price
   *  (one that followed live profits gave the hidden mood away). Firms deep in debt cut it. */
  function payout(h, K, i) {
    if (i === FUND) return 16 * h.fundDiv * h.kf * K.fund_pays / 4;
    if (i > FUND || h.at[i] < 0) return 0;
    const c = h.cs[h.at[i]], owes = (c.owed[0] || 0) * 4;
    return c.dead ? 0 : c.div * c.k * K[FIRMS[h.at[i]].kind].payout * (owes > 8 ? 0 : owes > 5 ? 0.5 : 1);
  }
  const allPrices = (h, K) => {
    const p = [];
    for (let i = 0; i < FUND; i++) p.push(h.at[i] < 0 || h.cs[h.at[i]].dead ? 0 : cents(rawPrice(h, K, h.at[i])));
    p.push(cents(rawFund(h)), cents(h.G), K.bond_price);
    return p;
  };

  /** A fresh firm: $10,000, two desks, some client money, and a market that has been running for years. */
  function newRun(seed) {
    seed = seed | 0;
    const K = snapshot(), back = K.history_months;
    const h = { rm: Math.imul(seed, 7919) + 1 | 0, rw: Math.imul(seed, 104729) + 77 | 0, last: {}, X: 0, EF: 6.25, fundDiv: 6.25, G: 100, kf: 1, cool: 0, hot: 0, boom: 0,
      sec: [0, 0, 0, 0, 0, 0], cs: [], at: [], off: [], vent: [], names: [], hun: Array(12).fill(null), loss: 0, base: K.start_cash, firm: 0, quarter: 0, paidFund: 0, report: null, warned: false };
    FIRMS.forEach((f, id) => { const c = newFirm(h, K, f); if (id < FIRST) { c.slot = id; h.at.push(id); } h.cs.push(c); });
    const S = {
      v: 3, seed, h, month: 0, phase: 'month', why: null, cash: K.start_cash, clients: K.start_clients, rent: K.rent, wage: K.wage,
      co: FIRMS.slice(0, FIRST).map(f => ({ key: f.key, gone: false })), p: [], prev: [], hist: Array.from({ length: ASSETS }, () => []),
      lots: Array.from({ length: ASSETS }, () => []), offers: [null, null], ventures: [],
      desks: SPOTS.slice(0, 2), analyst: null, worthLog: [K.start_cash], youLog: [1], fundLog: [1],
      best: K.start_cash, goals: [false, false, false, false], trades: 0, crash: 0, low: 0, rooms: [], made: null, head: null,
    };
    const raw = Array.from({ length: ASSETS }, () => []);
    for (let m = 1 - back - K.burn_months; m <= 0; m++) {
      const happened = marketMonth(h, K, m);
      if (m > -3) for (const e of happened) if (e.t === 'story') tell(S, 0, e);
      if (m < -back) continue;
      for (let i = 0; i < FUND; i++) raw[i].push(rawPrice(h, K, h.at[i]));
      raw[FUND].push(rawFund(h)); raw[GOLD].push(h.G); raw[BOND].push(K.bond_price);
      if (m % 3 === 0) { for (const c of h.cs) c.paid = 0; for (let i = 0; i < FUND; i++) h.cs[i].paid = payout(h, K, i); h.paidFund = payout(h, K, FUND); }
    }
    for (const c of h.cs) c.from = c.E;
    // Scale the whole past so that today's prices are the ones we want: no seam between the past and the run.
    for (let i = 0; i < ASSETS; i++) {
      const want = i < FUND ? FIRMS[i].start * Math.exp(0.2 * (2 * rnd(h, 'rw') - 1)) : i === FUND ? K.fund_start : i === GOLD ? K.gold_start : K.bond_price;
      const k = want / raw[i][raw[i].length - 1];
      if (i < FUND) { h.cs[i].k = k; h.cs[i].paid *= k; } else if (i === FUND) { h.kf = k; h.paidFund *= k; } else if (i === GOLD) h.G *= k;
      S.hist[i] = raw[i].map(p => cents(p * k));
    }
    h.cool = Math.max(h.cool, K.first_calm); h.hot = 0;
    S.p = S.hist.map(a => a[a.length - 1]); S.prev = S.hist.map(a => a[a.length - 2]);
    offers(S, K, []);
    openYear(S); openMonth(S);
    S.head = { type: 'first', i: FUND, up: true, text: `Your firm opens today with ${cash$(S.cash)}`, wait: true, move: null };
    return S;
  }

  // ---- What things are worth
  const shares = (S, i) => { let a = 0; for (const l of S.lots[i]) a += l[0]; return a; };
  const valueOf = (S, i) => shares(S, i) * S.p[i];
  const locked = S => S.ventures.reduce((a, v) => a + v.put, 0);
  /** Money at work: shares, gold, bonds and long shots (counted at what you put in). */
  function invested(S) { let a = locked(S); for (let i = 0; i < ASSETS; i++) if (S.lots[i].length) a += valueOf(S, i); return a; }
  const worth = S => S.cash + invested(S);
  /** What you own, biggest first. */
  const holdings = S => S.lots.map((_, i) => i).filter(i => S.lots[i].length).sort((a, b) => valueOf(S, b) - valueOf(S, a));
  const goalList = () => [tune.goal_1, tune.goal_2, tune.goal_3, tune.goal_4];
  /** The next goal to reach, null when all are done. */
  function goalNext(S) {
    const g = goalList(), n = S.goals.indexOf(false);
    return n < 0 ? null : { n, target: g[n], from: n ? g[n - 1] : 0 };
  }
  const clientRoom = S => S.desks.length * tune.room_desk + (S.analyst ? tune.room_analyst : 0) + S.rooms.reduce((a, k) => a + tune[k + '_room'], 0);
  /** The share of the full fee that clients pay: all of it once enough of your money is invested. */
  const paying = S => { const w = worth(S); return w > 0 ? clamp(invested(S) / w / tune.client_half, 0, 1) : 0; };
  const feeNow = S => { const w = worth(S); return w > 0 ? S.clients * tune.client_fee / 12 * paying(S) : 0; };
  const billsNow = S => S.rent + (S.analyst ? S.wage : 0);
  /** Average yearly return over the last n months of an index log. */
  const yearly = (log, n = log.length - 1) => n < 1 ? 0 : Math.pow(log[log.length - 1] / log[log.length - 1 - n], 12 / n) - 1;

  // ---- Orders. One price all month.
  const feeRate = i => i === BOND ? 0 : tune.trade_fee;
  /** Spend up to `dollars`, fee included. Shares can be parts of a share. */
  /** Your own money still in each thing. Dividends that bought more of it are not in here, so worth less this is what you really made. Older saves start from what the shares cost. */
  const putIn = S => S.h.own || S.lots.map(l => l.reduce((a, q) => a + q[0] * q[1], 0));
  function quoteBuy(S, i, dollars) {
    const cost = Math.max(0, Math.min(dollars, S.cash)), p = S.p[i], f = feeRate(i);
    if (!(p > 0) || !(cost > 0)) return { shares: 0, fee: 0, cost: 0 };
    return { shares: cost / (1 + f) / p, fee: cost - cost / (1 + f), cost };
  }
  function buy(S, i, dollars) {
    const q = quoteBuy(S, i, dollars), y = S.h.y;
    if (S.phase !== 'month' || q.cost < 1) return null;
    S.h.own = putIn(S); S.h.own[i] = (S.lots[i].length ? S.h.own[i] : 0) + q.cost;
    S.cash = Math.max(0, S.cash - q.cost); S.trades++;
    S.lots[i].push([q.shares, q.cost / q.shares, S.month]);
    y.put[i] += q.cost; y.trading += q.fee;
    return q;
  }
  /** Sell a part, 0..1, oldest shares first. gain is after fees and before tax. Old losses lower the tax. */
  function quoteSell(S, i, part) {
    const all = shares(S, i), n = part >= 1 ? all : all * Math.max(0, part), p = S.p[i], f = feeRate(i), pool = S.h.loss;
    const gross = n * p, fee = gross * f;
    let left = n, won = 0, loss = 0;
    for (const l of S.lots[i]) {
      if (left <= 0) break;
      const k = Math.min(left, l[0]), g = k * (p * (1 - f) - l[1]);
      left -= k; if (g < 0) loss -= g; else won += g;
    }
    const cover = Math.min(pool + loss, won), tax = tune.tax * (won - cover);
    return { shares: n, gross, fee, tax, get: gross - fee - tax, gain: won - loss, lossLeft: pool + loss - cover };
  }
  /** Oldest shares first. What a gain cannot use of old losses stays for later. */
  function take(S, i, part) {
    const q = quoteSell(S, i, part), y = S.h.y, rest = [], all = shares(S, i), own = putIn(S), out = own[i] * (all > 0 ? q.shares / all : 1); S.h.own = own; own[i] -= out;
    let left = part >= 1 ? Infinity : q.shares;
    for (const l of S.lots[i]) {
      const k = Math.min(left, l[0]); left -= k;
      if (l[0] - k > 1e-9) rest.push([l[0] - k, l[1], l[2]]);
    }
    S.lots[i] = rest; S.h.loss = q.lossLeft; S.cash += q.get; S.trades++;
    y.got[i] += q.gross - q.fee; y.trading += q.fee; y.tax += q.tax;
    return { ...q, made: q.get - out };
  }
  function sell(S, i, part) {
    if (S.phase !== 'month' || !S.lots[i].length || !(part > 0)) return null;
    return take(S, i, part);
  }
  /** Most you may put in one long shot. */
  const maxVenture = S => Math.max(0, Math.floor(Math.min(S.cash, worth(S) * tune.shot_cap, worth(S) * tune.shot_all - locked(S))));
  function venture(S, k, dollars) {
    const o = S.offers[k];
    if (S.phase !== 'month' || !o || !(dollars >= 1) || dollars > maxVenture(S)) return false;
    S.cash -= dollars; S.offers[k] = null;
    S.ventures.push({ name: o.name, put: dollars, month: S.month });
    S.h.vent.push({ end: S.month + S.h.off[k].lock, times: S.h.off[k].times });
    return true;
  }

  /** Bills came due with no cash: sell the safest things first, just enough. */
  function forceSell(S) {
    const got = S.cash, order = [BOND, GOLD, FUND, ...holdings(S).filter(i => i < FUND)];
    for (const i of order) {
      if (S.cash >= 0) break;
      if (!S.lots[i].length) continue;
      let hi = 1;
      if (quoteSell(S, i, 1).get > -S.cash) {
        let lo = 0;
        for (let n = 0; n < 24; n++) { const mid = (lo + hi) / 2; if (quoteSell(S, i, mid).get >= -S.cash) hi = mid; else lo = mid; }
      }
      take(S, i, hi);
    }
    return S.cash - got;
  }

  // ---- A month
  const openYear = S => {
    S.h.y = { from: worth(S), months: 0, div: 0, fees: 0, bills: 0, tax: 0, trading: 0, interest: 0, idle: 0, crash: null, shots: [],
      value: S.lots.map((_, i) => valueOf(S, i)), put: Array(ASSETS).fill(0), got: Array(ASSETS).fill(0), paid: Array(ASSETS).fill(0), big: Array(ASSETS).fill(null) };
  };

  const openMonth = S => { const y = S.h.y; S.h.mark = { fees: y.fees, bills: y.bills, tax: y.tax, trading: y.trading }; };
  /** What the firm made since the last month turned, in parts that add up to it. */
  function closeMonth(S, was, now, sold) {
    const y = S.h.y, q = S.h.mark, fees = y.fees - q.fees, grow = S.h.firm, bills = y.bills - q.bills - grow, tax = y.tax - q.tax + y.trading - q.trading;
    S.made = { total: now - was, invest: now - was - fees + bills + grow + tax, fees, bills, grow, tax, sold };
  }

  /** The last rumor about a company, for its page. */
  function tell(S, month, e) {
    if (e.t === 'story') S.h.cs[e.id].story = { text: e.text, month, up: e.up };
  }

  /** Two startups looking for money. What becomes of them is settled now, whatever you do. */
  function offers(S, K, ev) {
    const h = S.h;
    for (let k = 0; k < 2; k++) {
      if (h.off[k] && S.month < h.off[k].until) continue;
      const free = SHOTS.filter(s => !h.names.includes(s[0])), s = free[Math.floor(rnd(h, 'rw') * free.length)];
      h.names.push(s[0]); if (h.names.length > 10) h.names.shift();
      const until = S.month + (h.off[k] || !k ? K.shot_offer - 1 + Math.floor(rnd(h, 'rw') * 3) : Math.ceil(K.shot_offer / 2)); // the two take turns
      const u = rnd(h, 'rw'), v = rnd(h, 'rw');
      const times = u < K.shot_sink ? 0 : u < K.shot_sink + K.shot_meh ? 0.5 + 1.5 * v : u < K.shot_sink + K.shot_meh + K.shot_good ? 3 + 3 * v
        : K.shot_big * Math.pow(K.shot_huge / K.shot_big, v);
      h.off[k] = { until, times, lock: K.shot_min + Math.floor(rnd(h, 'rw') * (K.shot_max - K.shot_min + 1)) };
      S.offers[k] = { key: 'SHOT', name: s[0], text: s[1], until };
      ev.push({ type: 'offer', k, i: -1, up: true, text: `${s[0]} is raising money. ${s[1]}`, share: 0 });
    }
  }

  /** The analyst's feeling about one company. The roll depends only on the seed, the slot and the half-year, so hiring
   *  the analyst again gives the same one. It leans the way the firm is really going a little more often than not. */
  function feel(S, K, i) {
    const h = S.h, c = h.at[i] < 0 ? null : h.cs[h.at[i]], half = Math.floor((S.month + i * 5) / K.hunch_months);
    h.hun[i] = null;
    if (!S.analyst || !c || c.dead) return;
    const r = { a: Math.imul(S.seed ^ 0x5bd1e995, 31 + i) + Math.imul(half + 1, 40503) | 0 };
    if (rnd(r, 'a') >= K.hunch_share) return;
    const coming = c.c * K[FIRMS[h.at[i]].kind].swing + c.st.reduce((a, s) => a + s[0] * s[1], 0);
    const truth = coming || rnd(r, 'a') - 0.5, right = rnd(r, 'a') < K.hunch_right;
    h.hun[i] = (truth > 0) === right ? 'up' : 'down';
  }

  const ORDER = ['bills', 'div', 'news', 'wave', 'jump', 'crash', 'bust', 'list', 'venture', 'offer', 'forced', 'warn', 'goal', 'year', 'over', 'done'];

  /** Pay this month's bills, move one month on, set new prices. Returns the events to show, in order. */
  function nextMonth(S) {
    if (S.phase !== 'month') return [];
    const K = snapshot(), h = S.h, y = h.y, ev = [];
    // The end of the old month: interest, client fees, rent and wages. Hiring, desks and bills are not investing.
    const interest = S.cash * K.cash_rate / 12, fee = feeNow(S), due = billsNow(S);
    const was = h.base, spent = h.firm; let grew = (worth(S) + spent + interest) / was, sold = 0;
    S.cash += interest + fee - due;
    y.interest += interest; y.fees += fee; y.bills += due;
    ev.push({ type: 'bills', amount: fee - due, due, fee, text: `Paid ${cash$(S.rent)} rent${S.analyst ? ` and ${cash$(S.wage)} wages` : ''}. Clients paid you ${cash$(fee)}.` });
    const before = worth(S);
    if (S.cash < 0) {
      const got = forceSell(S);
      if (got > 0) { sold = got; ev.push({ type: 'forced', amount: got, big: got > K.wait_share * was, text: `${cash$(got)} of what you own was sold to pay the bills` }); }
      if (S.cash < -0.005) { S.phase = 'over'; S.why = 'bills'; }
      else S.cash = Math.max(0, S.cash);
    }

    // The new month
    const m = ++S.month, happened = marketMonth(h, K, m), why = Array.from({ length: ASSETS }, () => []), rich = Math.max(1, worth(S)), held0 = S.lots.map(l => l.length > 0);
    S.prev = S.p; S.p = allPrices(h, K);
    S.crash = S.crash && S.crash < 6 ? S.crash + 1 : 0;
    const move = i => S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0, held = i => shares(S, i) * S.prev[i] / rich;
    for (const e of happened) {
      if (e.t === 'crash') {
        S.crash = 1; y.crash = { move: move(FUND), text: e.text };
        for (let i = 0; i < GOLD; i++) why[i].push(e);
        ev.push({ type: 'crash', i: FUND, up: false, text: e.text, move: move(FUND), share: 1 });
      } else if (e.t === 'wave') {
        const a = [e.sector * 2, e.sector * 2 + 1];
        a.forEach(i => why[i].push(e));
        const i = held(a[1]) > held(a[0]) || S.co[a[0]].gone !== false ? a[1] : a[0]; // the one of the two you own most of
        ev.push({ type: 'wave', i, up: e.up, sector: e.sector, text: e.text, move: move(i), share: held(a[0]) + held(a[1]) });
      } else {
        const i = h.cs[e.id].slot;
        if (e.t === 'story') ev.push({ type: 'news', i, up: e.up, text: e.text, move: move(i), share: held(i) });
        else if (e.t === 'jump') { why[i].unshift(e); ev.push({ type: 'jump', i, up: e.up, text: e.text, move: move(i), share: held(i) }); }
        else if (e.t === 'bust') {
          const lost = valueOf({ lots: S.lots, p: S.prev }, i);
          for (const l of S.lots[i]) h.loss += l[0] * l[1];
          why[i].unshift(e); h.hun[i] = null; S.lots[i] = []; S.co[i].gone = 0;
          ev.push({ type: 'bust', i, up: false, amount: -lost, text: e.text, move: -1, share: lost / rich });
        }
      }
      tell(S, m, e);
    }
    for (let i = 0; i < ASSETS; i++) {
      // The biggest month of each thing you hold, with an event that pushed the same way, for the year's report
      const r = move(i), e = why[i].find(e => e.up === (r > 0));
      if (held0[i] && (!y.big[i] || Math.abs(r) > Math.abs(y.big[i].move))) y.big[i] = { move: r, text: e ? e.text : null, mixed: why[i].length > 0 };
    }
    slots(S, K, ev);
    for (let i = 0; i < ASSETS; i++) if (i >= FUND || !S.co[i].gone) S.hist[i].push(S.p[i]); else if (S.co[i].gone === 1) S.hist[i].push(0);

    pay(S, K, ev);
    ventures(S, K, ev);
    offers(S, K, ev);

    // Your return on the month, and what it does to client money 
    const now = worth(S), r = before > 0 ? grew * now / before : 0, gone = S.phase === 'over';
    S.youLog.push(S.youLog[m - 1] * Math.max(0, r));
    S.fundLog.push(S.fundLog[m - 1] * (S.p[FUND] + (m % 3 ? 0 : payout(h, K, FUND) * (1 - K.tax_dividend))) / S.prev[FUND]);
    S.worthLog.push(now); S.best = Math.max(S.best, now);
    closeMonth(S, was, now, sold); h.base = now; h.firm = 0;
    clientsMove(S, K, r);
    for (let i = 0; i < FUND; i++) if ((m + i * 5) % K.hunch_months === 0) feel(S, K, i);
    y.months++; y.idle += now > 0 ? S.cash / now : 1;

    // Goals, warnings, the year's end and the run's end
    goalList().forEach((g, n) => {
      if (!S.goals[n] && now >= g && !gone) { S.goals[n] = true; ev.push({ type: 'goal', n, amount: g, text: `You are worth ${cash$(g)}.` }); }
    });
    S.low = now < K.floor_worth ? S.low + 1 : 0;
    const togo = K.floor_months - S.low;
    if (now >= K.warn_worth) h.warned = false;
    if (S.low && togo > 0 && (S.low === 1 || togo === 6 || togo === 3 || togo === 1))
      ev.push({ type: 'warn', text: `Under ${cash$(K.floor_worth)}. Get back over it within ${togo} month${togo > 1 ? 's' : ''} or the firm closes.` });
    else if (now < K.warn_worth && !h.warned && !S.low) ev.push({ type: 'warn', text: `You are down to ${cash$(now)}. A year under ${cash$(K.floor_worth)} would close the firm.` });
    if (now < K.warn_worth) h.warned = true;
    if (!gone && togo <= 0) { S.phase = 'over'; S.why = 'poor'; }
    if (m % 12 === 0 && !gone) {
      h.report = buildReport(S);
      ev.push({ type: 'year', report: h.report, text: `Year ${h.report.year} is over. You made ${signed(h.report.you)}, the fund ${signed(h.report.fund)}.` });
      openYear(S);
      S.rent = Math.round(K.rent * Math.pow(1 + K.bill_rise, m / 12)); S.wage = Math.round(K.wage * Math.pow(1 + K.bill_rise, m / 12));
    }
    if (S.phase === 'over') ev.push({ type: 'over', text: S.why === 'bills' ? 'The bills could not be paid, and there was nothing left to sell.' : `A full year under ${cash$(K.floor_worth)}. The firm has to close.` });
    else if (m >= K.run_months) { S.phase = 'done'; ev.push({ type: 'done', text: `Twenty years. You leave with ${cash$(now)}.` }); }
    openMonth(S); S.head = headline(S, ev, K.wait_share);
    return ev.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  }
  /** The one headline of a month: what touches your money first, then the biggest news elsewhere. wait: the clock stands still for it. */
  function headline(S, ev, least) {
    const mine = e => e.share >= least, moved = e => e.move > 0 === e.up, order = [
      e => e.type === 'crash', e => e.type === 'bust' && e.share > 0, e => e.type === 'venture', e => e.type === 'forced' && e.big, e => e.type === 'jump' && mine(e) && moved(e), e => e.type === 'wave' && mine(e) && moved(e),
      e => e.type === 'news' && mine(e), e => e.type === 'jump', e => e.type === 'wave', e => e.type === 'news', e => e.type === 'list' || e.type === 'offer' || e.type === 'bust'];
    for (let n = 0; n < order.length; n++) {
      const l = ev.filter(order[n]).sort((a, b) => (b.share || 0) - (a.share || 0) || Math.abs(b.move || 0) - Math.abs(a.move || 0)); if (!l.length) continue; const e = l[0];
      return { type: e.type, i: e.type === 'forced' ? BOND : e.i, k: e.k === undefined ? null : e.k, key: e.i >= 0 && e.i < FUND ? S.co[e.i].key : null, up: !!e.up, text: e.text, move: e.move === undefined ? null : e.move, amount: e.amount || 0, put: e.put || 0, wait: n < 6 };
    }
    return { type: 'quiet', i: FUND, k: null, key: null, up: true, text: 'A quiet month on the market', move: S.prev[FUND] > 0 ? S.p[FUND] / S.prev[FUND] - 1 : 0, amount: 0, put: 0, wait: false };
  }
  const signed = r => (r < 0 ? '-' : '') + (Math.abs(r) * 100).toFixed(1) + '%';

  /** Empty slots: count the months, then let the industry's spare company in, once. */
  function slots(S, K, ev) {
    const h = S.h;
    for (let i = 0; i < FUND; i++) {
      if (S.co[i].gone === false) continue;
      const id = FIRST + (i >> 1), c = h.cs[id];
      if (++S.co[i].gone <= K.relist_months || c.slot >= 0 || c.dead) continue;
      h.at[i] = id; c.slot = i; c.bad = 0; c.from = c.E;
      c.k = FIRMS[id].start * Math.exp(0.2 * (2 * rnd(h, 'rw') - 1)) / rawPrice(h, K, id);
      S.co[i] = { key: FIRMS[id].key, gone: false };
      S.p[i] = cents(rawPrice(h, K, id)); S.prev[i] = S.p[i]; S.hist[i] = []; // its price history starts today
      const e = { t: 'list', id, text: say(h, LISTS, 'list', { N: FIRMS[id].name }) };
      tell(S, S.month, e); ev.push({ type: 'list', i, up: true, text: e.text, move: null, share: 0 });
      feel(S, K, i);
    }
  }

  /** Bonds pay a little every month, companies and the fund every third. All of it is taxed. One event a quarter. */
  function pay(S, K, ev) {
    const h = S.h, y = h.y, quarter = S.month % 3 === 0;
    for (let i = 0; i < ASSETS; i++) {
      const each = i === BOND ? K.bond_price * K.bond_rate / 12 : quarter ? payout(h, K, i) : 0;
      if (quarter && i < FUND && h.at[i] >= 0) h.cs[h.at[i]].paid = each;
      if (quarter && i === FUND) h.paidFund = each;
      if (!each || !S.lots[i].length) continue;
      const all = each * shares(S, i), net = all * (1 - K.tax_dividend);
      y.div += all; y.tax += all - net; y.paid[i] += net; h.quarter += net;
      if (i === BOND) { const l = S.lots[i][S.lots[i].length - 1]; l[0] += net / S.p[i]; } // never a gain to tax, so no new lot
      else S.lots[i].push([net / S.p[i], S.p[i], S.month]);
      y.put[i] += net;
    }
    if (quarter && h.quarter >= 0.5) ev.push({ type: 'div', amount: h.quarter, text: `${cash$(h.quarter)} in dividends and interest, after tax. All put back to work.` });
    if (quarter) h.quarter = 0;
  }

  function ventures(S, K, ev) {
    const h = S.h, y = h.y;
    for (let k = S.ventures.length - 1; k >= 0; k--) {
      if (S.month < h.vent[k].end) continue;
      const v = S.ventures[k], times = h.vent[k].times, back = v.put * times, gain = back - v.put;
      const used = Math.min(h.loss, Math.max(0, gain)), tax = K.tax * Math.max(0, gain - used), get = back - tax;
      h.loss += Math.max(0, -gain) - used;
      S.cash += get; y.tax += tax; y.shots.push({ name: v.name, gain });
      S.ventures.splice(k, 1); h.vent.splice(k, 1);
      const list = times === 0 ? 'sink' : times <= 2 ? 'meh' : times < K.shot_big ? 'good' : 'big', v2 = { s: v.name, a: Math.round(get).toLocaleString('en-US') };
      const n = Math.floor(v.month * 7 + v.name.length) % SHOT_ENDS[list].length; // the player's own event: no market randomness
      ev.push({ type: 'venture', i: -1, up: get > v.put, amount: get, put: v.put, share: v.put / Math.max(1, worth(S)), text: SHOT_ENDS[list][n].replace(/\{(\w)\}/g, (_, c) => v2[c]) });
    }
  }

  /** Clients share your month, then come or go by your last three years against the fund. */
  function clientsMove(S, K, r) {
    const n = Math.min(K.client_look, S.month), ahead = yearly(S.youLog, n) - yearly(S.fundLog, n), empty = clientRoom(S);
    S.clients *= Math.max(0, r);
    if (S.month > 12 && ahead < -K.client_near) { S.clients *= 1 - K.client_leave; S.clients = Math.min(S.clients, empty + (S.clients - empty) * (1 - K.client_great)); return; }
    const rate = S.month <= 12 ? K.client_new : ahead >= K.client_far ? K.client_great : ahead >= K.client_near ? K.client_good : K.client_slow;
    S.clients += (empty - S.clients) * (S.clients > empty ? K.client_great : rate); // no room, no welcome: the extra soon leaves
  }

  // ---- What the player may see
  function info(S, i) {
    if (i >= FUND) return { ...OTHERS[i], gone: false };
    const f = COMPANIES[S.co[i].key];
    return { key: f.key, name: f.name, kind: 'stock', industry: f.industry, about: f.about, gone: S.co[i].gone };
  }
  function owesText(years) {
    const mo = Math.round(years * 12);
    return mo < 1 ? 'Owed almost nothing half a year ago.' : mo < 18 ? `Owed about ${mo} month${mo > 1 ? 's' : ''} of profit half a year ago.` : `Owed about ${Math.round(years * 2) / 2} years of profit half a year ago.`;
  }
  const rough = v => Math.round(v * 100) / 100; // whole percent: decimals would tell a careful reader how the price stands
  function view(S, i) {
    const h = S.h, c = i < FUND && !S.co[i].gone ? h.cs[h.at[i]] : null, p = S.p[i], H = S.hist[i], n = shares(S, i);
    let cost = 0;
    for (const l of S.lots[i]) cost += l[0] * l[1];
    const paid = i === FUND ? h.paidFund : i === BOND ? p * tune.bond_rate / 12 : c ? c.paid : 0;
    return { ...info(S, i), p, month: S.prev[i] > 0 ? p / S.prev[i] - 1 : 0, year: H.length > 12 && H[H.length - 13] > 0 ? p / H[H.length - 13] - 1 : null, hist: H,
      bars: c ? c.bars.map(b => ({ year: b.year, eps: b.eps * c.k, corrected: b.corrected })) : [], owes: c && c.owed.length ? owesText(c.owed[0]) : null, deep: !!(c && c.owed.length && c.owed[0] > tune.deep_debt), profit: c && c.bars.length > 1 ? c.bars[c.bars.length - 1].eps / c.bars[c.bars.length - 2].eps - 1 : null,
      pays: p > 0 ? rough(paid * (i === BOND ? 12 : 4) / p) : 0, lastPaid: paid, story: c && c.story ? { ...c.story } : null, hunch: c ? h.hun[i] || null : null,
      shares: n, value: n * p, cost, gain: n * p - cost, put: n ? putIn(S)[i] : 0, made: n ? n * p - putIn(S)[i] : 0, held: n ? S.month - S.lots[i][0][2] : 0 };
  }

  /** Figures worked out from what view() already shows. Reads only: no rule, no random roll. Debt keeps the coarse steps its own words have. */
  function facts(S, i) {
    const v = view(S, i), y = v.hist.slice(-13).filter(p => p > 0), e = v.bars[v.bars.length - 1], c = i < FUND && !S.co[i].gone ? S.h.cs[S.h.at[i]] : null, w = worth(S), mo = c && c.owed.length ? Math.round(c.owed[0] * 12) : null;
    return { high: y.length ? Math.max(...y) : 0, low: y.length ? Math.min(...y) : 0, whole: v.hist.length > 12, eps: e ? e.eps : null, years: e && e.eps > 0 && v.p > 0 ? v.p / e.eps : null,
      owedMonths: mo === null ? null : mo < 18 ? mo : Math.round(c.owed[0] * 2) * 6, paid: v.shares ? v.put / v.shares : null, part: w > 0 ? v.value / w : 0 };
  }

  /** The last finished year, or the year so far when there is none or when the run just ended early. */
  const yearReport = S => S.h.report && S.phase !== 'over' ? S.h.report : buildReport(S);
  function buildReport(S) {
    const y = S.h.y, n = Math.max(1, y.months), at = S.month, gains = [];
    for (let i = 0; i < ASSETS; i++) if (y.value[i] || y.put[i]) gains.push({ i, name: info(S, i).name, gain: valueOf(S, i) - y.value[i] + y.got[i] + y.paid[i] - y.put[i] });
    for (const s of y.shots) gains.push({ i: -1, name: s.name, gain: s.gain });
    gains.sort((a, b) => b.gain - a.gain);
    const top = gains[0], end = gains[gains.length - 1], show = g => g ? { name: g.name, gain: g.gain } : null;
    const R = { year: Math.max(1, Math.ceil(at / 12)), worth: worth(S), worthFrom: y.from, you: at ? S.youLog[at] / S.youLog[Math.max(0, at - n)] - 1 : 0, fund: at ? S.fundLog[at] / S.fundLog[Math.max(0, at - n)] - 1 : 0,
      youAll: yearly(S.youLog), fundAll: yearly(S.fundLog), dividends: y.div, fees: y.fees, bills: y.bills, grow: y.grow || 0, tax: y.tax, trading: y.trading, interest: y.interest,
      best: top && top.gain > 0 ? show(top) : null, worst: end && end.gain < 0 ? show(end) : null };
    R.why = whyText(y, gains, R, y.idle / n);
    return R;
  }
  /** One or two plain, true sentences on what made the year: the holding that mattered most, then the crash, the cash or the runner-up. */
  function whyText(y, gains, R, idle) {
    const out = [], by = gains.slice().sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
    const stop = t => /[.!?]$/.test(t) ? t : t + '.', line = g => {
      const b = g.i >= 0 ? y.big[g.i] : null, head = `${g.name} ${g.gain >= 0 ? 'made' : 'lost'} you ${cash$(g.gain)}`;
      if (g.i < 0) return head + ', now that it is over.';
      if (!b || g.i > FUND) return head + '.';
      if (Math.abs(b.move) < 0.08) return head + ', a little at a time.';
      if (b.move > 0 !== g.gain > 0) return `${head}, even though it ${b.move > 0 ? 'rose' : 'fell'} ${pct(b.move)} in one month.`;
      if (!b.text) return b.mixed ? `${head}. Its ${b.move > 0 ? 'best' : 'worst'} month was ${b.move > 0 ? 'up' : 'down'} ${pct(b.move)}.` : `${head}. Its ${b.move > 0 ? 'best' : 'worst'} month was ${b.move > 0 ? 'up' : 'down'} ${pct(b.move)}, with no big event behind it.`;
      return `${head}. It ${b.move > 0 ? 'rose' : 'fell'} ${pct(b.move)} in one month. ${stop(b.text)}`;
    };
    if (by.length && Math.abs(by[0].gain) >= 1) out.push(line(by[0]));
    if (y.crash && !(out[0] || '').includes(y.crash.text)) out.push(`The fund fell ${pct(y.crash.move)} in the crash. ${stop(y.crash.text)}`);
    else if (idle > 0.5) out.unshift(`About ${pct(idle)} of your money sat in cash, which grows ${pct(tune.cash_rate)} a year.${1 - idle < tune.client_half ? ' Clients pay you less until more of it is invested.' : ''}`);
    else {
      const other = by.slice(1).find(g => Math.abs(g.gain) >= 1 && g.gain > 0 !== by[0].gain > 0) || by[1];
      if (other && Math.abs(other.gain) >= 1) out.push(line(other));
    }
    if (!out.length) out.push('You owned next to nothing this year, so little happened to your money.');
    return out;
  }

  // ---- Growing
  const analystDesk = () => 1;
  function spend(S, dollars) { S.cash -= dollars; S.h.firm += dollars; S.h.y.bills += dollars; S.h.y.grow = (S.h.y.grow || 0) + dollars; }
  function hire(S) {
    if (S.phase !== 'month' || S.analyst || S.cash < tune.hire_fee) return false;
    spend(S, tune.hire_fee); S.analyst = { since: S.month };
    const K = snapshot();
    for (let i = 0; i < FUND; i++) feel(S, K, i);
    return true;
  }
  function letGo(S) { S.analyst = null; S.h.hun.fill(null); }

  function buyDesk(S) {
    if (S.phase !== 'month' || S.desks.length >= SPOTS.length || S.cash < tune.desk_price) return false;
    spend(S, tune.desk_price); S.desks.push({ ...SPOTS[S.desks.length] });
    return true;
  }
  /** Every step of the office: what it costs, the client money it makes room for, the most that earns in a month, and whether it can be had now. */
  function steps(S) {
    const one = (id, at, price, room, done) => ({ id, at, price, room, earns: room * tune.client_fee / 12, done, open: done || S.best >= at, can: !done && S.best >= at && S.cash >= price && S.phase === 'month' });
    return [one('odette', 0, tune.hire_fee, tune.room_analyst, !!S.analyst), one('desk', 0, tune.desk_price, tune.room_desk, S.desks.length >= SPOTS.length), ...ROOMS.map(k => one(k, tune[k + '_at'], tune[k + '_price'], tune[k + '_room'], S.rooms.includes(k)))];
  }
  function buyRoom(S, id) {
    const s = steps(S).find(q => q.id === id); if (!s || !s.can) return false;
    if (id === 'odette') return hire(S); if (id === 'desk') return buyDesk(S);
    spend(S, s.price); S.rooms.push(id); return true;
  }

  // ---- One tap trades. A size is a share of the firm, as a tidy number of dollars.
  const SIZES = [['Small', 'size_small'], ['Medium', 'size_medium'], ['Large', 'size_large'], ['All', null]];
  function slice(S, size) {
    if (!SIZES[size][1]) return Infinity; const v = worth(S) * tune[SIZES[size][1]], t = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1));
    return Math.max(tune.trade_least, Math.round(v / t) * t);
  }
  /** What the Buy button of row i would spend: companies, fund, gold and bonds by their index, then the two long shots. 0 when it cannot. */
  function buyAmount(S, i, size) {
    if (S.phase !== 'month') return 0; const cash = Math.floor(S.cash);
    if (i >= ASSETS) return S.offers[i - ASSETS] ? Math.min(maxVenture(S), slice(S, size)) : 0;
    if (!(S.p[i] > 0) || cash < 1) return 0; const v = slice(S, size); return cash - v < tune.trade_least ? S.cash : v;
  }
  /** The part, 0..1, that the Sell button of row i would sell. */
  function sellPart(S, i, size) {
    if (S.phase !== 'month' || !S.lots[i] || !S.lots[i].length || !(S.p[i] > 0)) return 0; const v = valueOf(S, i), n = slice(S, size);
    return v - n < n / 2 ? 1 : n / v;
  }

    root.Sim = { COMPANIES, INDUSTRIES, FUND, GOLD, BOND, ASSETS, ANALYST, ROOMS, SIZES, GRID, COFFEE, FIXED, DOOR, newRun, nextMonth, info, view, facts, quoteBuy, buy, quoteSell, sell,
    maxVenture, venture, worth, invested, holdings, goalNext, clientRoom, paying, feeNow, billsNow, yearReport, hire, letGo, buyDesk, steps, buyRoom, slice, buyAmount, sellPart, analystDesk };
})(typeof window === 'undefined' ? globalThis : window);
