// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// The market and the firm: plain data in, plain data out. No drawing and no clock, so
// balance_test.js can play thousands of runs of exactly what the page plays. Rules: design/RULES.md.
// Everything under S.h is hidden from the player. S.news and S.head hold story text: a screen never reads
// them, it calls stories(), and only while the News desk is open. S.crash is the raw truth too: use crashKnown().
//
// ---- Calls for the screens. All money is in dollars, all moves are parts (0.03 is +3%). Those marked * change S.
// Run      newRun(seed) -> S    nextMonth(S)* -> [{type, text, amount?, pop?, also?}] with type bills, div, fall, forced, warn, goal, year, over or done.
//          No story is in there. pop: true sits on the one pop-up of the month, also: [text] are lesser ones it pushed aside. fall: pause the clock.
//          when(month) -> 'March, year 2'    undo(S, was) -> S to go on with, or null when it is too late. was: a JSON copy from before the order
// News     unread(S) -> n    readNews(S)* -> how many were unread    crashKnown(S) -> 0, or 1..6 months since a crash whose story was read
//          stories(S) -> newest first [{n, type, kind, month, when, text, note, moves: [{key, name, move}], unread, checked}]. checked: true, false, or null
//          when nobody checked. Take the list first, then call readNews, so the dots show.
// HR       people(S) -> [{id, name, job, does, about, hired, since, open, opensAt, price, pay, room, earns, can, why}]    hire(S, id)* -> bool
//          quoteLetGo(S, id) -> {id, can, cost, room, over, text, why}. over: client money above the room that would be left    letGo(S, id)* -> bool
// Clients  prospects(S) -> {left, most, next, list: [{k, name, trade, kind, label, brings, cost, pays, waits, about, invited, can, why}]}    invite(S, k)* -> bool
//          clientBook(S) -> {money, room, free, pays, note, small, list: [{name, trade, kind, label, money, pays, behind, waits, about}], left: [text]}
// Accounts accounts(S) -> {worth, goal: {n, target, from} | null, month, year}    monthLines(S), yearLines(S) -> {total, lines: [{id, label, amount}] x 5}
//          The five amounts add up to total.    yearHoldings(S) -> null without Mabel, else A to Z [{i, name, made}]    yearReport(S) -> last year
//          roomsToBuild(S) -> [{id, name, price, room, earns, about, open, opensAt, built, can, why}]    build(S, id)* -> bool
// Advice   visits(S) -> {list: [{k, name, trade, money, says, goal, years, risk, leaves}], results: [...], auto, handled}    plans() -> [{id, name, mix, about}]
//          advise(S, k, plan)* -> {fit: 0 good | 1 fair | 2 poor, text, joined, fee}    setAuto(S, on)*
// Fees     feeDeal(S) -> {tier, rate, base, high, now, tiers: [...], next}. Clients pay a yearly fee and, each quarter, a share of new profit above the high-water mark
// Outlets  outlets(S) -> [{id, name, about, open, who, record: {right, all}}]    stories(S, outlet)    timeline(S, i) -> {start, events} for the price chart
// Offices  hq(S) -> {level, name, size, next}. hq1 to hq3 are built like rooms, in order
// Trading  rows(S, yours) -> A to Z [{i, name, startup, closed}], startups then closed last. i goes into view, facts, buyAmount, sellPart, quoteBuy, quoteSell
//          and buy*, sell*; a startup is i - ASSETS for venture*.
// why is '' when it can be done, else the words for the gray button. S.staff = {id: {since}}. S.rooms: ids of built rooms, and of people whose furniture came.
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
    [FUND]: { key: 'FUND', name: 'Index Fund', kind: 'fund', industry: 'Fund', about: 'A small slice of 500 companies.' },
    [GOLD]: { key: 'GOLD', name: 'Gold', kind: 'gold', industry: 'Gold', about: 'Pays nothing while you hold it. It has often risen when shares fell.' },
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

  /** The people for hire, in order. Prices, pay and room are in config.js as <id>_at, _price, _wage and _room. */
  const PEOPLE = [['odette', 'Odette Finch', 'analyst'], ['bram', 'Bram Tulley', 'front desk'], ['posy', 'Posy Lindqvist', 'office help'], ['mabel', 'Mabel Okoro', 'bookkeeper'], ['idris', 'Idris Vane', 'computers'],
    ['clara', 'Clara Reyes', 'junior adviser', 'advice'], ['dev', 'Dev Malhotra', 'adviser', 'advice', 1], ['helena', 'Helena Strand', 'senior adviser', 'advice', 2],
    ['nora', 'Nora Whitlock', 'news correspondent', 'news'], ['soren', 'Soren Adeyemi', 'senior correspondent', 'news', 1]]
    .map(([id, name, job, team = 'office', needs = 0]) => ({ id, name, job, team, needs }));
  /** The three outlets, from least to most reliable. who: the correspondent it takes to get it. Odds of printing are in config.js as <id>_true and _false. */
  const OUTLETS = [['whisper', 'The Street Whisper', 'Free. Prints almost everything it hears.', null], ['courier', 'The Market Courier', 'Daily business paper. Two sources for most stories.', 'nora'], ['review', 'The Meridian Review', 'Checks filings and three sources before it prints.', 'soren']]
    .map(([id, name, about, who], n) => ({ id, name, about, who, bit: 1 << n }));
  /** What an adviser can suggest: the share held in stocks, the rest in bonds. */
  const PLANS = [['safe', 'Capital preservation', 0.1], ['income', 'Income', 0.3], ['balanced', 'Balanced', 0.55], ['growth', 'Growth', 0.8], ['bold', 'Aggressive growth', 1]].map(([id, name, stocks]) => ({ id, name, stocks }));
  /** What people say when they come in. risk 0 low, 1 medium, 2 high. The plan that fits follows from years and risk, never from the wording alone. */
  const CASES = [
    ['A house deposit', [1, 2], 0, 'I am buying a house soon. This money has to be there.'], ['A wedding', [1, 2], 0, 'The wedding is booked. I cannot come up short.'], ['Tax bill', [1, 1], 0, 'I sold my shop and owe tax on it next year.'],
    ['Retirement income', [8, 12], 0, 'I have retired. I need it to pay me something every year.'], ['Care costs', [4, 7], 0, 'It is for my mother\'s care. I sleep badly when markets fall.'], ['A new van', [3, 4], 1, 'I will need a new van in a few years. Some ups and downs are fine.'],
    ['School fees', [5, 8], 1, 'My daughter starts college before long. I can take a few bumps.'], ['A bakery of my own', [6, 9], 1, 'I want to open my own place one day. I can wait for a good moment.'], ['Early retirement', [12, 18], 1, 'I want to stop working early, but I do not want wild swings.'],
    ['Retirement', [20, 30], 1, 'I am in my thirties and this is for when I am old.'], ['A long-term nest egg', [15, 25], 2, 'I will not touch it for decades. A bad year does not scare me.'], ['An inheritance', [10, 16], 2, 'My aunt left me this. I live on my salary and I can ride out a crash.'],
    ['For the grandchildren', [18, 25], 2, 'It is for my grandchildren. They have all the time in the world.'], ['Extra savings', [7, 10], 2, 'I have savings elsewhere. I want this part to work hard.']];
  const FIRST_NAMES = ['Anna', 'Ben', 'Carla', 'David', 'Elena', 'Frank', 'Grace', 'Henry', 'Irene', 'James', 'Karen', 'Louis', 'Maria', 'Nathan', 'Olive', 'Peter', 'Ruth', 'Simon', 'Teresa', 'Victor'];
  const LAST_NAMES = ['Abbott', 'Barnes', 'Castillo', 'Dahl', 'Eriksen', 'Fontaine', 'Grant', 'Haddad', 'Ito', 'Jensen', 'Kowalski', 'Lambert', 'Mercer', 'Novak', 'Osei', 'Patel', 'Quinn', 'Rossi', 'Sharma', 'Turner'];
  const TRADES = ['teacher', 'nurse', 'electrician', 'shop owner', 'engineer', 'retired judge', 'driver', 'architect', 'chef', 'librarian', 'surgeon', 'carpenter'];
  /** The offices, from the first to the last. */
  const HQ = [['Storefront office', 1550], ['Regional office', 3500], ['Corporate headquarters', 6200], ['Financial institution', 12400]].map(([name, size]) => ({ name, size }));
  /** What can be built, in order: config.js has <id>_price and _room, and _at for all but the desk. */
  const ROOMS = [['desk', 'Third desk'], ['office', 'My office'], ['meeting', 'Meeting room'], ['full', 'Finished trading floor'], ['hq1', 'Regional office'], ['hq2', 'Corporate headquarters'], ['hq3', 'Financial institution']].map(([id, name]) => ({ id, name }));
  /** Clients with a name. Their order is shuffled once a run. */
  const NAMES = [['Agnes Pell', 'baker'], ['Tom Harrow', 'farmer'], ['Rosa Lund', 'dentist'], ['Otto Brandt', 'clockmaker'], ['Ines Moreau', 'florist'], ['Walt Pike', 'plumber'],
    ['Greta Holm', 'teacher'], ['Sam Oduya', 'tailor'], ['Nell Fairley', 'vet'], ['Hugo Stein', 'printer'], ['Mina Sato', 'potter'], ['Carl Voss', 'butcher']];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SPOTS = [{ x: 3, y: 1 }, { x: 1, y: 3 }, { x: 3, y: 3 }]; // where the desks stand; the first is yours

  const GRID = 6;                       // the room is GRID x GRID tiles
  const COFFEE = { x: 0, y: 2 };        // old and loud
  const FIXED = [COFFEE, { x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 1 }]; // coffee machine, cabinet, water cooler, plant
  const DOOR = { x: 0, y: 5 };

  // ---- Seeded randomness. Two streams live in the save: h.rm moves the market, h.rw picks words and long shots. Neither
  //      ever depends on the player, so a seed is one market for everyone. h.ro decides which outlets print a story, h.rv who walks in. h.rc shuffles the clients' names, once.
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
      E, from: E, div: E, B: T.debt * E, m: 0, bad: 0, st: [], k: 1, slot: -1, dead: false, paid: 0, sum: 0, real: 0, off: false, bars: [], owed: [] };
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
        const up = rnd(h, 'rm') < clamp(0.5 + K.story_lean * c.c, 0.1, 0.9), s = (up ? 1 : -1) * (rnd(h, 'rm') < 0.5 ? 2 : 1) * (0.6 + 0.8 * rnd(h, 'rm')) * T.news;
        const months = 6 + Math.floor(rnd(h, 'rm') * 7);
        talk = s * K.story_true;
        const real = rnd(h, 'rm') < K.story_true; if (real) c.st.push([s / months, months]);
        if (c.slot >= 0) out.push({ t: 'story', id, up, real, text: gossip(h, f, up) });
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
      sec: [0, 0, 0, 0, 0, 0], cs: [], at: [], off: [], vent: [], names: [], loss: 0, base: K.start_cash, firm: 0, step: 0, real: {}, rc: Math.imul(seed, 15485863) + 5 | 0, queue: NAMES.map((_, i) => i), quarter: 0, paidFund: 0, ro: Math.imul(seed, 32452843) + 11 | 0, rv: Math.imul(seed, 49979687) + 23 | 0, report: null, warned: false };
    FIRMS.forEach((f, id) => { const c = newFirm(h, K, f); if (id < FIRST) { c.slot = id; h.at.push(id); } h.cs.push(c); });
    const S = {
      v: 5, seed, h, month: 0, phase: 'month', why: null, cash: K.start_cash, clients: K.start_clients, walk: K.start_clients, book: [], left: [], asks: [], invited: 0, news: [], seen: 0, rent: K.rent,
      co: FIRMS.slice(0, FIRST).map(f => ({ key: f.key, gone: false })), p: [], prev: [], hist: Array.from({ length: ASSETS }, () => []),
      lots: Array.from({ length: ASSETS }, () => []), offers: [null, null], ventures: [],
      desks: SPOTS.slice(0, 2), staff: {}, worthLog: [K.start_cash], youLog: [1], fundLog: [1],
      best: K.start_cash, goals: [false, false, false, false], trades: 0, crash: 0, low: 0, rooms: [], past: [], unit: 1, high: 1, tier: 0, visits: [], advised: [], results: [], auto: true, trust: 0, made: null, head: null,
    };
    const lately = [], raw = Array.from({ length: ASSETS }, () => []);
    for (let m = 1 - back - K.burn_months; m <= 0; m++) {
      const happened = marketMonth(h, K, m);
      if (m >= -back) for (const e of happened) lately.push([m, e]);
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
    for (let i = NAMES.length - 1; i > 0; i--) { const j = Math.floor(rnd(h, 'rc') * (i + 1)); [h.queue[i], h.queue[j]] = [h.queue[j], h.queue[i]]; }
    callers(S);
    for (const [m, e] of lately) { // the last three months, as the papers told them; anything older goes to the archive behind the price charts
      if (e.id !== undefined && h.cs[e.id].slot < 0) continue;
      const at = S.hist[0].length - 1 + m, move = i => S.hist[i][at] / S.hist[i][at - 1] - 1, on = e.t === 'crash' ? [FUND] : e.t === 'wave' ? [e.sector * 2, e.sector * 2 + 1] : [h.cs[e.id].slot];
      print(S, m, { type: e.t === 'story' ? 'news' : e.t, up: e.up, text: e.text, real: e.real, ...told(S, on, move) }, m <= -3);
    }
    print(S, 0, { type: 'first', up: true, text: 'Your firm opens today', keys: [], moves: [], amount: K.start_cash });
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
  /** Client money the office can look after: desks, people now on the staff, rooms built. Furniture left behind counts for nothing. */
  const clientRoom = S => S.desks.length * tune.room_desk + PEOPLE.reduce((a, q) => a + (S.staff[q.id] ? tune[q.id + '_room'] : 0), 0) + ROOMS.reduce((a, q) => a + (q.id !== 'desk' && S.rooms.includes(q.id) ? tune[q.id + '_room'] : 0), 0);
  /** The share of the full fee that clients pay: all of it once enough of your money is invested. */
  const paying = S => { const w = worth(S); return w > 0 ? clamp(invested(S) / w / tune.client_half, 0, 1) : 0; };
  const feeNow = S => { const w = worth(S); return w > 0 ? S.clients * tune.client_fee / 12 * paying(S) : 0; };
  /** A person's pay a month. It rises each January, like the rent. */
  const wageOf = (S, id) => Math.round(tune[id + '_wage'] * Math.pow(1 + tune.bill_rise, Math.floor(S.month / 12)));
  const pays = S => PEOPLE.reduce((a, q) => a + (S.staff[q.id] ? wageOf(S, q.id) : 0), 0);
  const billsNow = S => S.rent + pays(S);
  /** Average yearly return over the last n months of an index log. */
  const yearly = (log, n = log.length - 1) => n < 1 ? 0 : Math.pow(log[log.length - 1] / log[log.length - 1 - n], 12 / n) - 1;

  // ---- Orders. One price all month.
  const feeRate = (S, i) => i === BOND ? 0 : S.staff.idris ? tune.idris_fee : tune.trade_fee;
  /** Spend up to `dollars`, fee included. Shares can be parts of a share. */
  /** Your own money still in each thing. Dividends that bought more of it are not in here, so worth less this is what you really made. Older saves start from what the shares cost. */
  const putIn = S => S.h.own || S.lots.map(l => l.reduce((a, q) => a + q[0] * q[1], 0));
  function quoteBuy(S, i, dollars) {
    const cost = Math.max(0, Math.min(dollars, S.cash)), p = S.p[i], f = feeRate(S, i);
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
    const all = shares(S, i), n = part >= 1 ? all : all * Math.max(0, part), p = S.p[i], f = feeRate(S, i), pool = S.h.loss;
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
    S.h.y = { from: worth(S), months: 0, div: 0, share: 0, fees: 0, bills: 0, tax: 0, trading: 0, interest: 0, idle: 0, shots: [],
      value: S.lots.map((_, i) => valueOf(S, i)), put: Array(ASSETS).fill(0), got: Array(ASSETS).fill(0), paid: Array(ASSETS).fill(0), big: Array(ASSETS).fill(null) };
  };

  const openMonth = S => { const y = S.h.y; S.h.mark = { fees: y.fees, share: y.share, bills: y.bills, tax: y.tax, trading: y.trading }; };
  /** What the firm made since the last month turned, in parts that add up to it. */
  function closeMonth(S, was, now, sold) {
    const y = S.h.y, q = S.h.mark, fees = y.fees - q.fees, share = y.share - q.share, grow = S.h.firm, bills = y.bills - q.bills - grow, tax = y.tax - q.tax + y.trading - q.trading;
    S.made = { total: now - was, invest: now - was - fees - share + bills + grow + tax, fees, share, bills, grow, tax, sold };
  }

  // ---- News
  const KIND = { crash: 'Market', jump: 'Company', wave: 'Industry', news: 'Rumor', list: 'New', bust: 'Closed', venture: 'Startup', first: 'New' };
  const keyAt = (S, i) => i < FUND ? S.co[i].key : OTHERS[i].key, nameOf = key => key === 'FUND' ? 'Whole market' : COMPANIES[key].name;
  /** Who a story is about and how far each price moved that month. */
  const told = (S, on, move) => ({ keys: on.map(i => keyAt(S, i)), moves: on.map(move) });
  /** Put one story on the News desk and throw out the old ones. Whether a rumor had something behind it goes to S.h.real, never to S.news. */
  function print(S, month, e, old) {
    const h = S.h, n = h.n = (h.n || 0) + 1; let by = 7;
    if (e.type === 'news') { by = 0; for (const o of OUTLETS) if (rnd(h, 'ro') < tune[o.id + (e.real ? '_true' : '_false')]) by |= o.bit; }
    (old ? S.past : S.news).push({ by,  n, month, type: e.type, keys: e.keys || [], up: !!e.up, moves: e.moves || [], text: e.text, put: e.put || 0, amount: e.amount || 0 });
    if (e.type === 'news') h.real[n] = !!e.real;
  }
  /** Old stories leave the News desk for the archive, which the price charts read. */
  function tidy(S, K) { while (S.news.length && S.month - S.news[0].month >= K.news_keep) { const e = S.news.shift(); if (e.keys.length) S.past.push(e); } }
  /** The outlets the firm gets, as bits. */
  const reads = S => OUTLETS.reduce((a, o) => a | (!o.who || S.staff[o.who] ? o.bit : 0), 0);
  /** The three outlets. record: of the rumors each printed that are old enough to judge, how many were true. */
  function outlets(S) {
    const got = reads(S), all = [...S.past, ...S.news].filter(e => e.type === 'news' && S.month - e.month >= tune.rumor_check);
    return OUTLETS.map(o => { const l = all.filter(e => e.by & o.bit); return { id: o.id, name: o.name, about: o.about, who: o.who, open: !!(got & o.bit), record: { right: l.filter(e => S.h.real[e.n]).length, all: l.length } }; });
  }
  /** 'March, year 2'. Months before the first one are from before the run. */
  const when = m => MONTHS[(m % 12 + 12) % 12] + (m < 0 ? ', before you opened' : `, year ${Math.floor(m / 12) + 1}`);
  /** Stories newer than the last visit to the News desk. */
  const unread = S => { const got = reads(S); return S.news.reduce((a, e) => a + (e.n > S.seen && e.by & got ? 1 : 0), 0); };
  /** The player has the News desk open: all stories count as read. The only thing that moves S.seen. */
  function readNews(S) { const n = unread(S); if (n) S.seen = S.news[S.news.length - 1].n; return n; }
  /** Months since a crash, 1..6, once its story has been read. 0 otherwise, so nothing can give it away. */
  const crashKnown = S => S.crash && S.news.some(e => e.type === 'crash' && S.month - e.month === S.crash - 1 && e.n <= S.seen) ? S.crash : 0;
  const SOURCE = { whisper: 'One unnamed source. Nobody has confirmed this.', courier: 'Two people close to the company say so. The company would not comment.', review: 'Checked with three sources and the company\'s own filings.' };
  function noteOf(e, checked, outlet) {
    if (e.type === 'news') return checked === null ? SOURCE[outlet] || 'Nobody has confirmed this. It may be wrong.' : checked ? 'Odette checked. This was true.' : 'Odette checked. Nothing came of it.';
    return { crash: 'Nobody knows how long a fall lasts.', jump: 'This has happened. The price already moved.', wave: 'This has happened. The prices already moved.', list: 'You can now trade its shares.', bust: 'Its shares are worth nothing.',
      venture: `You put in ${cash$(e.put)} and got back ${cash$(e.amount)}.`, first: `You start with ${cash$(e.amount)}.` }[e.type];
  }
  /** Every story still kept, newest first. A rumor's result is there only with Odette on the staff and once it is old enough. */
  function stories(S, outlet) {
    const wait = tune.rumor_check, o = OUTLETS.find(q => q.id === outlet), got = o ? o.bit & reads(S) : reads(S);
    return S.news.filter(e => e.by & got).map(e => {
      const checked = e.type === 'news' && S.staff.odette && S.month - e.month >= wait ? S.h.real[e.n] : null;
      return { n: e.n, type: e.type, kind: KIND[e.type], month: e.month, when: when(e.month), text: e.text, note: noteOf(e, checked, outlet), detail: detail(S, e, outlet), moves: e.keys.map((key, k) => ({ key, name: nameOf(key), move: e.moves[k] })), unread: e.n > S.seen, checked };
    }).reverse();
  }

  /** The better outlets add figures the company has published. Nothing here is a forecast. */
  function detail(S, e, outlet) {
    const i = e.keys.length === 1 ? S.co.findIndex(c => c.key === e.keys[0] && c.gone === false) : -1; if (i < 0 || !outlet || outlet === 'whisper') return [];
    const v = view(S, i), out = []; if (v.year !== null) out.push(`Its shares are ${v.year < 0 ? 'down' : 'up'} ${pct(v.year)} over twelve months.`);
    if (outlet === 'review') { if (v.profit !== null) out.push(`Its last yearly profit was ${v.profit < 0 ? 'down' : 'up'} ${pct(v.profit)}.`); if (v.owes) out.push(v.owes); }
    return out;
  }
  /** Everything the firm's outlets printed about thing i since its price history starts, oldest first. start: the month of the first price. */
  function timeline(S, i) {
    const got = reads(S), start = S.month - S.hist[i].length + 1, key = i === GOLD ? 'FUND' : keyAt(S, i); if (i === BOND) return { start, events: [] };
    const all = [...S.past, ...S.news].filter(e => e.month > start && e.by & got && e.keys.includes(key));
    return { start, events: all.map(e => ({ n: e.n, month: e.month, when: when(e.month), type: e.type, kind: KIND[e.type], up: e.up, text: e.text, by: OUTLETS.filter(o => o.bit & e.by & got).map(o => o.name),
      checked: e.type === 'news' && S.staff.odette && S.month - e.month >= tune.rumor_check ? S.h.real[e.n] : null })) };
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

  const ORDER = ['bills', 'share', 'div', 'fall', 'forced', 'warn', 'goal', 'year', 'over', 'done'], POPS = ['done', 'over', 'year', 'warn', 'goal'];

  /** Pay this month's bills, move one month on, set new prices. Returns what the office may show, in order. Stories go to the News desk instead. */
  function nextMonth(S) {
    if (S.phase !== 'month') return [];
    const K = snapshot(), h = S.h, y = h.y, ev = [];
    // The end of the old month: interest, client fees, rent and wages. Hiring, desks and bills are not investing.
    const interest = S.cash * K.cash_rate / 12, fee = feeNow(S), due = billsNow(S);
    const was = h.base, spent = h.firm; let grew = (worth(S) + spent + interest) / was, sold = 0;
    S.cash += interest + fee - due;
    y.interest += interest; y.fees += fee; y.bills += due;
    ev.push({ type: 'bills', amount: fee - due, due, fee, text: `Paid ${cash$(S.rent)} rent${pays(S) ? ` and ${cash$(pays(S))} pay` : ''}. Clients paid you ${cash$(fee)}.` });
    const before = worth(S);
    if (S.cash < 0) {
      const got = forceSell(S);
      if (got > 0) { sold = got; ev.push({ type: 'forced', amount: got, big: got > K.wait_share * was, text: `${cash$(got)} of what you own was sold to pay the bills` }); }
      if (S.cash < -0.005) { S.phase = 'over'; S.why = 'bills'; }
      else S.cash = Math.max(0, S.cash);
    }

    // The new month
    const m = ++S.month, happened = marketMonth(h, K, m), rich = Math.max(1, worth(S)), held0 = S.lots.map(l => l.length > 0);
    S.prev = S.p; S.p = allPrices(h, K);
    S.crash = S.crash && S.crash < 6 ? S.crash + 1 : 0;
    const move = i => S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0, held = i => shares(S, i) * S.prev[i] / rich;
    for (const e of happened) {
      if (e.t === 'crash') {
        S.crash = 1;
        ev.push({ type: 'crash', i: FUND, up: false, text: e.text, move: move(FUND), share: 1, ...told(S, [FUND], move) });
      } else if (e.t === 'wave') {
        const a = [e.sector * 2, e.sector * 2 + 1];
        const i = held(a[1]) > held(a[0]) || S.co[a[0]].gone !== false ? a[1] : a[0]; // the one of the two you own most of
        ev.push({ type: 'wave', i, up: e.up, sector: e.sector, text: e.text, move: move(i), share: held(a[0]) + held(a[1]), ...told(S, a.filter(i => S.co[i].gone === false), move) });
      } else {
        const i = h.cs[e.id].slot;
        if (e.t === 'story') ev.push({ type: 'news', i, up: e.up, text: e.text, real: e.real, move: move(i), share: held(i), ...told(S, [i], move) });
        else if (e.t === 'jump') ev.push({ type: 'jump', i, up: e.up, text: e.text, move: move(i), share: held(i), ...told(S, [i], move) });
        else if (e.t === 'bust') {
          const lost = valueOf({ lots: S.lots, p: S.prev }, i);
          for (const l of S.lots[i]) h.loss += l[0] * l[1];
          S.lots[i] = []; S.co[i].gone = 0;
          ev.push({ type: 'bust', i, up: false, amount: -lost, text: e.text, move: -1, share: lost / rich, ...told(S, [i], () => -1) });
        }
      }
    }
    for (let i = 0; i < ASSETS; i++) {
      // The biggest month of each thing you hold, for the year's report
      const r = move(i);
      if (held0[i] && (!y.big[i] || Math.abs(r) > Math.abs(y.big[i].move))) y.big[i] = { move: r };
    }
    slots(S, K, ev);
    for (let i = 0; i < ASSETS; i++) if (i >= FUND || !S.co[i].gone) S.hist[i].push(S.p[i]); else if (S.co[i].gone === 1) S.hist[i].push(0);

    pay(S, K, ev);
    ventures(S, K, ev);
    offers(S, K, ev);

    // Your return on the month, and what it does to client money 
    const r = before > 0 ? grew * worth(S) / before : 0, gone = S.phase === 'over';
    S.youLog.push(S.youLog[m - 1] * Math.max(0, r));
    S.fundLog.push(S.fundLog[m - 1] * (S.p[FUND] + (m % 3 ? 0 : payout(h, K, FUND) * (1 - K.tax_dividend))) / S.prev[FUND]);
    advisedMove(S); clientsMove(S, K, r);
    if (!gone && m % 3 === 0) { const share = profitShare(S); if (share >= 0.5) ev.push({ type: 'share', amount: share, text: `Clients paid you ${cash$(share)}, your share of their profit this quarter.` }); review(S); }
    if (!gone) walkIns(S, K);
    const now = worth(S);
    S.worthLog.push(now); S.best = Math.max(S.best, now);
    closeMonth(S, was, now, sold); h.base = now; h.firm = 0;
    if (m % 3 === 0) callers(S);
    if (!gone && S.made.invest <= -K.pause_fall * was) ev.push({ type: 'fall', amount: S.made.invest, text: `Your investments fell by ${cash$(S.made.invest)} this month` });
    y.months++; y.idle += now > 0 ? S.cash / now : 1;

    // Goals, warnings, the year's end and the run's end
    goalList().forEach((g, n) => {
      if (!S.goals[n] && now >= g && !gone) { S.goals[n] = true; ev.push({ type: 'goal', n, amount: g, text: `Goal reached: ${cash$(g)}.${goalNext(S) ? ` Next: ${cash$(goalNext(S).target)}.` : ''}` }); }
    });
    S.low = now < K.floor_worth ? S.low + 1 : 0;
    const togo = K.floor_months - S.low;
    if (now >= K.warn_worth) h.warned = false;
    if (S.low && togo > 0 && (S.low === 1 || togo === 6 || togo === 3 || togo === 1))
      ev.push({ type: 'warn', text: `The firm is worth ${cash$(now)}. Get back over ${cash$(K.floor_worth)} within ${togo} month${togo > 1 ? 's' : ''} or it closes.` });
    else if (now < K.warn_worth && !h.warned && !S.low) ev.push({ type: 'warn', text: `The firm is worth ${cash$(now)}. A year under ${cash$(K.floor_worth)} would close it.` });
    if (now < K.warn_worth) h.warned = true;
    if (!gone && togo <= 0) { S.phase = 'over'; S.why = 'poor'; }
    if (m % 12 === 0 && !gone) {
      h.report = buildReport(S);
      ev.push({ type: 'year', report: h.report, text: `Year ${h.report.year} is over. You: ${signed(h.report.you)}. Whole market: ${signed(h.report.fund)}.` });
      openYear(S);
      S.rent = Math.round(K.rent * Math.pow(1 + K.bill_rise, m / 12));
    }
    if (S.phase === 'over') ev.push({ type: 'over', text: S.why === 'bills' ? 'The bills could not be paid, and there was nothing left to sell.' : `A full year under ${cash$(K.floor_worth)}. The firm has to close.` });
    else if (m >= K.run_months) { S.phase = 'done'; ev.push({ type: 'done', text: `Twenty years. You leave with ${cash$(now)}.` }); }
    openMonth(S); S.head = headline(S, ev, K.wait_share);
    for (const e of ev) if (KIND[e.type]) print(S, m, e);
    tidy(S, K);
    const show = ev.filter(e => ORDER.includes(e.type)).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
    const pops = show.filter(e => POPS.includes(e.type)).sort((a, b) => POPS.indexOf(a.type) - POPS.indexOf(b.type));
    if (pops.length) { pops[0].pop = true; pops[0].also = pops.slice(1).map(e => e.text); }
    return show;
  }
  /** For balance_test.js only, never for a screen. The one headline of a month: what touches your money first, then the biggest news elsewhere. wait: the clock stands still for it. */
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
  const signed = r => (r < 0 ? '-' : '+') + (Math.abs(r) * 100).toFixed(1) + '%';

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
      ev.push({ type: 'list', i, up: true, text: e.text, move: null, share: 0, keys: [], moves: [] });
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

  // ---- Clients
  const booked = S => S.book.reduce((a, q) => a + q.money, 0), inPlans = S => S.advised.reduce((a, q) => a + q.money, 0), sumClients = S => { S.clients = S.walk + booked(S) + inPlans(S); };
  /** What a deal asks for: months in business, return a year, and points a year ahead of the fund. */
  const tierOf = n => ({ n, rate: tune['share_' + n], months: tune[`share_${n}_months`], back: tune[`share_${n}_back`], ahead: tune[`share_${n}_ahead`] }), TIERS = ['Starting terms', 'Proven', 'Established', 'Preferred', 'Premier', 'Elite'];
  const record = S => { const n = Math.min(tune.client_look, S.month); return { n, back: yearly(S.youLog, n), ahead: yearly(S.youLog, n) - yearly(S.fundLog, n) }; };
  const earns = (S, n) => { const t = tierOf(n), q = record(S); return n === 0 || S.month >= t.months && q.back >= t.back && q.ahead >= t.ahead; };
  /** Once a quarter: one step up when the record earns the next deal. Once a year: one step down when it no longer earns this one. */
  function review(S) { if (S.tier < 5 && earns(S, S.tier + 1)) S.tier++; else if (S.month % 12 === 0 && S.tier > 0 && !earns(S, S.tier)) S.tier--; }
  /** Your share of what clients made above their best level so far. A loss has to be earned back first, so nobody pays twice for the same gain. */
  function profitShare(S) {
    const rate = tierOf(S.tier).rate; let got = 0;
    if (S.unit > S.high) { const f = rate * (1 - S.high / S.unit); got += (S.walk + booked(S)) * f; S.walk *= 1 - f; for (const q of S.book) q.money *= 1 - f; S.unit *= 1 - f; S.high = S.unit; }
    for (const q of S.advised) if (q.unit > q.high) { const f = rate * (1 - q.high / q.unit); got += q.money * f; q.money *= 1 - f; q.unit *= 1 - f; q.high = q.unit; }
    sumClients(S); S.cash += got; S.h.y.share += got; return got;
  }
  /** The deal your clients give you now, and what the next one takes. */
  function feeDeal(S) {
    const q = record(S), tiers = TIERS.map((name, n) => ({ ...tierOf(n), name, met: earns(S, n) })), own = S.walk + booked(S);
    const due = tiers[S.tier].rate * (Math.max(0, 1 - S.high / S.unit) * own + S.advised.reduce((a, c) => a + Math.max(0, 1 - c.high / c.unit) * c.money, 0));
    return { tier: S.tier, name: TIERS[S.tier], rate: tiers[S.tier].rate, base: tune.client_fee, below: S.unit < S.high ? S.high / S.unit - 1 : 0, due, months: q.n, back: q.back, ahead: q.ahead, tiers, next: tiers[S.tier + 1] || null };
  }

  // ---- People who walk in for advice
  /** The plan that fits: how long the money can stay, and how much of a fall the person can take. */
  const fitting = c => c.years <= 2 ? 0 : clamp((c.years <= 5 ? 1 : c.years <= 11 ? 2 : 3) + (c.risk === 0 ? -1 : c.risk === 2 ? 1 : 0), c.risk === 0 ? 1 : 0, 4);
  const RISK = ['Low. Could not bear to lose a tenth.', 'Medium. Could sit through a fall of a fifth.', 'High. Could sit through a fall of a third.'];
  const hqLevel = S => S.rooms.includes('hq3') ? 3 : S.rooms.includes('hq2') ? 2 : S.rooms.includes('hq1') ? 1 : 0, advisers = S => PEOPLE.filter(q => q.team === 'advice' && S.staff[q.id]);
  const roomLeft = S => Math.max(0, clientRoom(S) - S.clients);
  function walkIns(S, K) {
    const h = S.h; S.results = S.results.filter(q => S.month - q.month < 3);
    if (S.auto) for (const a of advisers(S)) for (let n = 0; n < tune[a.id + '_cases'] && S.visits.length; n++) { // the staff take the people who were already waiting
      const c = S.visits[0], right = fitting(c), good = rnd(h, 'rv') < tune[a.id + '_skill'], off = rnd(h, 'rv') < 0.5 ? -1 : 1; settle(S, 0, good ? right : right + off < 0 || right + off > 4 ? right - off : right + off, a.name.split(' ')[0]);
    }
    S.visits = S.visits.filter(c => S.month < c.until);
    const most = K.visit_most + advisers(S).reduce((a, q) => a + tune[q.id + '_cases'], 0); let hope = K.visit_chance + K.visit_adviser * advisers(S).length + K.visit_hq * hqLevel(S);
    for (; hope > 0 && S.visits.length < most; hope--) {
      if (rnd(h, 'rv') >= hope) continue;
      const q = CASES[Math.floor(rnd(h, 'rv') * CASES.length)], name = FIRST_NAMES[Math.floor(rnd(h, 'rv') * 20)] + ' ' + LAST_NAMES[Math.floor(rnd(h, 'rv') * 20)], trade = TRADES[Math.floor(rnd(h, 'rv') * TRADES.length)];
      const years = q[1][0] + Math.floor(rnd(h, 'rv') * (q[1][1] - q[1][0] + 1)), money = Math.round(clientRoom(S) * (K.visit_small + (K.visit_big - K.visit_small) * rnd(h, 'rv') ** 2) / 100) * 100;
      S.visits.push({ id: h.v = (h.v || 0) + 1, name, trade, goal: q[0], says: q[3], years, risk: q[2], money, until: S.month + K.visit_wait });
    }
  }
  const plans = () => PLANS.map(q => ({ ...q, mix: `${Math.round(q.stocks * 100)}% stocks, ${Math.round(100 - q.stocks * 100)}% bonds` }));
  function visits(S) { return { auto: S.auto, advisers: advisers(S).length, handled: advisers(S).reduce((a, q) => a + tune[q.id + '_cases'], 0), accounts: S.advised.length, money: inPlans(S), results: S.results.slice().reverse(), list: S.visits.map((c, k) => ({ k, id: c.id, name: c.name, trade: c.trade, goal: c.goal, says: c.says, years: c.years, risk: RISK[c.risk], money: c.money, fee: c.money * tune.advice_fee, leaves: c.until - S.month })) }; }
  /** Give case k a plan, by you or by one of the staff. A good fit brings all the money, a fair one half, a poor one none. */
  function settle(S, k, plan, who) {
    const c = S.visits[k], right = fitting(c), off = plan - right, fit = Math.min(2, Math.abs(off)), fee = c.money * tune.advice_fee, room = roomLeft(S), want = fit === 0 ? c.money : fit === 1 ? c.money / 2 : 0, joined = Math.min(want, room) >= 500 ? Math.min(want, room) : 0;
    S.visits.splice(k, 1); S.cash += fee; S.h.y.fees += fee; if (!who) S.h.step++;
    if (joined) S.advised.push({ id: c.id, name: c.name, trade: c.trade, goal: c.goal, plan, risky: Math.max(0, off), limit: [0.1, 0.2, 0.35][c.risk], money: joined, unit: 1, high: 1, top: 1, since: S.month });
    sumClients(S);
    const why = fit === 0 ? 'The plan suits the goal.' : off > 0 ? c.years <= 5 ? 'Too risky for money needed that soon.' : 'Riskier than this person can live with.' : c.years > 11 ? 'Too cautious for money with that long to grow.' : 'A little too cautious for the goal.';
    const text = `${['Good fit', 'Fair fit', 'Poor fit'][fit]}. ${why} ${joined ? `${cash$(joined)} joins the firm.` : want ? 'You have no room for the money.' : 'No money joins.'}`;
    const out = { name: c.name, goal: c.goal, plan: PLANS[plan].name, fit, text, joined, fee, who: who || null, month: S.month }; S.results.push(out); return out;
  }
  /** Your own suggestion to person k of visits(S). plan: 0 to 4, see plans(). */
  function advise(S, k, plan) { if (S.phase !== 'month' || !S.visits[k] || !PLANS[plan]) return null; return settle(S, k, plan, null); }
  function setAuto(S, on) { S.auto = !!on; }
  /** Money in a plan follows the plan: stocks like the fund, the rest like bonds. A plan too risky for its owner ends badly in a fall. */
  function advisedMove(S) {
    const fund = S.prev[FUND] > 0 ? S.p[FUND] / S.prev[FUND] - 1 + tune.fund_pays / 12 : 0, bond = tune.bond_rate / 12;
    S.advised = S.advised.filter(q => {
      const k = 1 + PLANS[q.plan].stocks * fund + (1 - PLANS[q.plan].stocks) * bond; q.money *= k; q.unit *= k; q.top = Math.max(q.top, q.unit); if (!q.risky || q.unit > q.top * (1 - q.limit)) return true;
      S.left.push({ name: q.name, month: S.month, months: 0, why: `The ${PLANS[q.plan].name.toLowerCase()} plan fell further than ${q.name.split(' ')[0]} could take.` }); return false;
    });
  }
  const waitOf = (S, kind) => tune[kind + '_wait'] + (S.staff.posy ? tune.posy_wait : 0);
  /** All client money shares your month. Then people come or go by your last three years against the fund: small clients bit by bit, invited ones whole. */
  function clientsMove(S, K, r) {
    const n = Math.min(K.client_look, S.month), ahead = yearly(S.youLog, n) - yearly(S.fundLog, n), room = clientRoom(S), behind = S.month > 12 && ahead < -K.client_near, k = Math.max(0, r);
    S.left = S.left.filter(q => S.month - q.month < 3);
    S.walk *= k; for (const q of S.book) { q.money *= k; q.behind = behind ? q.behind + 1 : 0; }
    if (behind) {
      S.walk *= 1 - K.client_leave;
      S.book = S.book.filter(q => { if (q.behind < waitOf(S, q.kind)) return true; S.left.push({ name: q.name, month: S.month, months: q.behind }); return false; });
    }
    sumClients(S); const over = S.clients - room, own = S.walk + booked(S);
    if (over > 0) { const f = 1 - Math.min(1, K.client_great * over / Math.max(1, own)); S.walk *= f; for (const q of S.book) q.money *= f; } // no room: the extra soon leaves
    else if (!behind) S.walk -= over * (S.month <= 12 ? K.client_new : ahead >= K.client_far ? K.client_great : ahead >= K.client_near ? K.client_good : K.client_slow);
    sumClients(S);
  }
  /** A new quarter: the next two people who are not clients yet, one patient and one demanding. */
  function callers(S) {
    const q = S.h.queue, next = [];
    for (let n = 0; n < NAMES.length && next.length < 2; n++) { const id = q.shift(); q.push(id); if (!S.book.some(b => b.name === NAMES[id][0])) next.push(id); }
    S.asks = next.map((id, k) => ({ name: NAMES[id][0], trade: NAMES[id][1], kind: k ? 'demanding' : 'patient', invited: false })); S.invited = 0;
  }
  const LABEL = { patient: 'Patient', demanding: 'Demanding' }, most = S => S.staff.bram ? tune.bram_invites : tune.invites, perMonth = money => money * tune.client_fee / 12;
  const leaves = (S, kind) => `Leaves after ${waitOf(S, kind)} months behind the market.`;
  /** Who would like to be a client this quarter, and what it takes. */
  function prospects(S) {
    const room = clientRoom(S), left = Math.max(0, most(S) - S.invited), next = MONTHS[(Math.floor(S.month / 3) * 3 + 3) % 12];
    return { left, most: most(S), next, list: S.asks.map((a, k) => {
      const brings = Math.round(room * tune['reach_' + a.kind] * (S.rooms.includes('meeting') ? tune.reach_meeting : 1)), cost = Math.round(brings * tune.reach_cost);
      const why = S.phase !== 'month' ? 'Closed' : a.invited ? 'Invited' : S.book.length >= tune.reach_most ? 'Client book is full' : !left ? `More in ${next}` : S.clients + brings > room ? `Needs ${cash$(brings)} of room` : S.cash < cost ? `Needs ${cash$(cost)}` : '';
      return { k, name: a.name, trade: a.trade, kind: a.kind, label: LABEL[a.kind], brings, cost, pays: perMonth(brings), waits: waitOf(S, a.kind), about: `Pays up to ${cash$(perMonth(brings))} a month. ${leaves(S, a.kind)}`, invited: a.invited, can: !why, why };
    }) };
  }
  /** Invite person k of prospects(S). */
  function invite(S, k) {
    const q = prospects(S).list[k]; if (!q || !q.can) return false;
    spend(S, q.cost); S.asks[k].invited = true; S.invited++; S.book.push({ name: q.name, trade: q.trade, kind: q.kind, money: q.brings, behind: 0 }); sumClients(S);
    return true;
  }
  /** Everyone whose money you look after. */
  function clientBook(S) {
    const room = clientRoom(S), share = paying(S), some = n => `${n} month${n === 1 ? '' : 's'}`;
    return { money: S.clients, room, free: Math.max(0, room - S.clients), pays: feeNow(S), small: S.walk, note: share < 1 ? `Clients pay in full once ${tune.client_half === 0.5 ? 'half' : pct(tune.client_half)} of your money is invested.` : '',
      list: S.book.map(q => ({ name: q.name, trade: q.trade, kind: q.kind, label: LABEL[q.kind], money: q.money, pays: perMonth(q.money) * share, behind: q.behind, waits: waitOf(S, q.kind),
        about: `Pays up to ${cash$(perMonth(q.money))} a month. ${q.behind ? `You are ${some(q.behind)} behind the market. ` : ''}${leaves(S, q.kind)}` })),
      plans: { count: S.advised.length, money: inPlans(S) }, left: S.left.map(q => q.why ? `${q.name} left. ${q.why}` : `${q.name} left. You were behind the market for ${some(q.months)}.`) };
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
      pays: p > 0 ? rough(paid * (i === BOND ? 12 : 4) / p) : 0, lastPaid: paid,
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
  /** What each thing held since January made, after its fees and before tax on sales. */
  function madeBy(S) {
    const y = S.h.y, out = [];
    for (let i = 0; i < ASSETS; i++) if (y.value[i] || y.put[i]) out.push({ i, name: info(S, i).name, gain: valueOf(S, i) - y.value[i] + y.got[i] + y.paid[i] - y.put[i] });
    return out;
  }
  function buildReport(S) {
    const y = S.h.y, n = Math.max(1, y.months), at = S.month, gains = madeBy(S);
    for (const s of y.shots) gains.push({ i: -1, name: s.name, gain: s.gain });
    gains.sort((a, b) => b.gain - a.gain);
    const top = gains[0], end = gains[gains.length - 1], show = g => g ? { name: g.name, gain: g.gain } : null;
    const R = { year: Math.max(1, Math.ceil(at / 12)), worth: worth(S), worthFrom: y.from, you: at ? S.youLog[at] / S.youLog[Math.max(0, at - n)] - 1 : 0, fund: at ? S.fundLog[at] / S.fundLog[Math.max(0, at - n)] - 1 : 0,
      youAll: yearly(S.youLog), fundAll: yearly(S.fundLog), dividends: y.div, fees: y.fees, share: y.share, bills: y.bills, grow: y.grow || 0, tax: y.tax, trading: y.trading, interest: y.interest,
      best: top && top.gain > 0 ? show(top) : null, worst: end && end.gain < 0 ? show(end) : null };
    R.why = whyText(y, gains, R, y.idle / n);
    return R;
  }
  /** One or two plain, true sentences on what made the year: the holding that mattered most, then the cash or the runner-up. It never tells of an event: those wait at the News desk. */
  function whyText(y, gains, R, idle) {
    const out = [], by = gains.slice().sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
    const line = g => {
      const b = g.i >= 0 ? y.big[g.i] : null, head = `${g.name} ${g.gain >= 0 ? 'made' : 'lost'} you ${cash$(g.gain)}`;
      if (g.i < 0) return head + ', now that it is over.';
      if (!b || g.i > FUND) return head + '.';
      if (Math.abs(b.move) < 0.08) return head + ', a little at a time.';
      if (b.move > 0 !== g.gain > 0) return `${head}, even though it ${b.move > 0 ? 'rose' : 'fell'} ${pct(b.move)} in one month.`;
      return `${head}. Its ${b.move > 0 ? 'best' : 'worst'} month was ${b.move > 0 ? 'up' : 'down'} ${pct(b.move)}.`;
    };
    if (by.length && Math.abs(by[0].gain) >= 1) out.push(line(by[0]));
    if (idle > 0.5) out.unshift(`About ${pct(idle)} of your money sat in cash, which grows ${pct(tune.cash_rate)} a year.`);
    else {
      const other = by.slice(1).find(g => Math.abs(g.gain) >= 1 && g.gain > 0 !== by[0].gain > 0) || by[1];
      if (other && Math.abs(other.gain) >= 1) out.push(line(other));
    }
    if (!out.length) out.push('You owned next to nothing this year, so little happened to your money.');
    return out;
  }

  // ---- Accounts
  const five = (total, invest, clients, share, bills, tax) => ({ total, lines: [['invest', 'Investments', invest], ['clients', 'Client fees', clients], ['share', 'Share of client profit', share], ['bills', 'Rent, pay, growth', 0 - bills], ['tax', 'Tax and fees', 0 - tax]].map(([id, label, amount]) => ({ id, label, amount })) });
  /** What the last month made, in five lines that add up to total. All zero before the first month. */
  const monthLines = S => { const q = S.made; return q ? five(q.total, q.invest, q.fees, q.share, q.bills + q.grow, q.tax) : five(0, 0, 0, 0, 0, 0); };
  /** The same five lines since January. */
  const yearLines = S => { const y = S.h.y, total = worth(S) - y.from, tax = y.tax + y.trading; return five(total, total - y.fees - y.share + y.bills + tax, y.fees, y.share, y.bills, tax); };
  /** What each holding made since January, A to Z. Mabel keeps this list, so null without her. */
  const yearHoldings = S => S.staff.mabel ? madeBy(S).map(q => ({ i: q.i, name: q.name, made: q.gain })).sort(byName) : null;
  const accounts = S => ({ worth: worth(S), goal: goalNext(S), month: monthLines(S), year: yearLines(S) });

  // ---- Growing
  const analystDesk = () => 1;
  /** Money the firm spends on itself. It counts as growth, not as investing, and ends the time to undo an order. */
  function spend(S, dollars) { S.cash = Math.max(0, S.cash - dollars); S.h.firm += dollars; S.h.step++; S.h.y.bills += dollars; S.h.y.grow = (S.h.y.grow || 0) + dollars; }
  const makes = room => `Makes room for ${cash$(room)} of client money, worth up to ${cash$(perMonth(room))} a month.`;
  /** What stops a purchase, in the words for its button. '' when nothing does. */
  const stops = (S, at, price, needs = 0) => S.phase !== 'month' ? 'Closed' : hqLevel(S) < needs ? `Needs the ${HQ[needs].name.toLowerCase()}` : S.best < at ? `Opens when the firm is worth ${cash$(at)}` : S.cash < price ? S.cash < 1 ? 'No cash' : `Needs ${cash$(price)}` : '';
  const DOES = { odette: () => `Checks rumors ${tune.rumor_check === 12 ? 'a year' : tune.rumor_check + ' months'} later.`, bram: () => `Lets you invite ${tune.bram_invites === 2 ? 'two people' : tune.bram_invites} a quarter.`,
    posy: () => `Invited clients wait ${tune.posy_wait} months longer before leaving.`, mabel: () => 'Shows what each holding made this year.', idris: () => `Cuts the trading fee to ${Math.round(tune.idris_fee * 1e4) / 100}%.`,
    nora: () => 'Gets you The Market Courier.', soren: () => 'Gets you The Meridian Review.' };
  for (const id of ['clara', 'dev', 'helena']) DOES[id] = () => `Advises ${tune[id + '_cases'] === 1 ? 'one person' : tune[id + '_cases'] + ' people'} a month. ${Math.round(tune[id + '_skill'] * 100)}% good fits.`;
  /** Everyone who works here or could. */
  function people(S) {
    return PEOPLE.map(({ id, name, job, team, needs }) => {
      const on = S.staff[id], at = tune[id + '_at'], price = tune[id + '_price'], room = tune[id + '_room'], why = on ? 'Works here' : stops(S, at, price, needs);
      return { id, name, job, team, shut: !on && hqLevel(S) < needs ? why : '', does: DOES[id](), about: room ? makes(room) : 'Brings news, not room for clients.', hired: !!on, since: on ? on.since : null, open: !!on || S.best >= at && hqLevel(S) >= needs, opensAt: at, price, pay: wageOf(S, id), room, earns: perMonth(room), can: !why, why };
    });
  }
  function hire(S, id) {
    const q = people(S).find(p => p.id === id); if (!q || !q.can) return false;
    spend(S, q.price); S.staff[id] = { since: S.month }; if (id !== 'odette' && !S.rooms.includes(id)) S.rooms.push(id); // their furniture comes once and stays
    return true;
  }
  /** What letting someone go costs: a month's pay, their room, and in time the client money above the room that is left. */
  function quoteLetGo(S, id) {
    const on = !!S.staff[id], cost = on ? wageOf(S, id) : 0, room = on ? tune[id + '_room'] : 0, why = !on || S.phase !== 'month' ? 'Closed' : S.cash < cost ? `Needs ${cash$(cost)}` : '';
    return { id, can: !why, cost, room, over: on ? Math.max(0, S.clients - clientRoom(S) + room) : 0, text: on ? `Sure? Costs ${cash$(cost)}` : '', why };
  }
  function letGo(S, id) { const q = quoteLetGo(S, id); if (!q.can) return false; spend(S, q.cost); delete S.staff[id]; return true; }

  /** What can be built, and what stands. */
  function roomsToBuild(S) {
    return ROOMS.map(({ id, name }) => {
      const built = id === 'desk' ? S.desks.length >= SPOTS.length : S.rooms.includes(id), at = id === 'desk' ? 0 : tune[id + '_at'], price = tune[id + '_price'], room = tune[id === 'desk' ? 'room_desk' : id + '_room'], last = /^hq[23]$/.test(id) ? Number(id[2]) - 1 : 0, why = built ? 'Built' : stops(S, at, price, last);
      return { id, name, hq: id.startsWith('hq') ? Number(id[2]) : 0, price, room, earns: perMonth(room), about: makes(room) + (id === 'meeting' ? ` Invited clients bring ${pct(tune.reach_meeting - 1)} more.` : ''), open: built || S.best >= at && hqLevel(S) >= last, shut: !built && hqLevel(S) < last ? why : '', opensAt: at, built, can: !why, why };
    });
  }
  /** Where the firm is now, and the next address. */
  const hq = S => { const n = hqLevel(S); return { level: n, ...HQ[n], next: HQ[n + 1] ? roomsToBuild(S).find(q => q.hq === n + 1) : null }; };
  function build(S, id) {
    const q = roomsToBuild(S).find(r => r.id === id); if (!q || !q.can) return false;
    spend(S, q.price); if (id === 'desk') S.desks.push({ ...SPOTS[S.desks.length] }); else S.rooms.push(id);
    return true;
  }

  /** Back to a copy taken before an order. Null once the month has turned or the firm spent money on itself since. News read since then stays read. */
  function undo(S, was) {
    if (!was || was.seed !== S.seed || was.month !== S.month || was.h.step !== S.h.step || S.phase !== 'month') return null;
    return { ...was, seen: Math.max(was.seen, S.seen) };
  }

  // ---- One tap trades. A size is a share of the firm, as a tidy number of dollars.
  const SIZES = [['Small', 'size_small'], ['Medium', 'size_medium'], ['Large', 'size_large'], ['All', null]];
  function slice(S, size) {
    if (!SIZES[size][1]) return Infinity; const v = worth(S) * tune[SIZES[size][1]], t = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1));
    return Math.max(tune.trade_least, Math.round(v / t) * t);
  }
  const byName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  /** The trading list, always in the same order: by name, then startups, whose money is locked, then closed companies. yours: only what you own. */
  function rows(S, yours) {
    const all = []; for (let i = 0; i < ASSETS; i++) { const q = info(S, i); if (!yours || S.lots[i].length) all.push({ i, name: q.name, startup: false, closed: q.gone !== false }); }
    const shots = yours ? [] : S.offers.map((o, k) => o && { i: ASSETS + k, name: o.name, startup: true, closed: false }).filter(Boolean);
    return [...all.filter(q => !q.closed).sort(byName), ...shots.sort(byName), ...all.filter(q => q.closed).sort(byName)];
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

  root.Sim = { visits, plans, advise, setAuto, feeDeal, outlets, timeline, hq, hqLevel, OUTLETS, COMPANIES, INDUSTRIES, PEOPLE, ROOMS, FUND, GOLD, BOND, ASSETS, SIZES, GRID, COFFEE, FIXED, DOOR, newRun, nextMonth, when, undo, unread, stories, readNews, crashKnown, people, hire, quoteLetGo, letGo, wageOf,
    prospects, invite, clientBook, accounts, monthLines, yearLines, yearHoldings, yearReport, roomsToBuild, build, rows, info, view, facts, slice, buyAmount, sellPart, quoteBuy, buy, quoteSell, sell, maxVenture, venture,
    worth, invested, holdings, goalNext, clientRoom, paying, feeNow, billsNow, analystDesk };
})(typeof window === 'undefined' ? globalThis : window);
