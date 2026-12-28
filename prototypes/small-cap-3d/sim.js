// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?
// Date: 2026-12-27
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
    co('BTBY', 'Butterby Bakeries', 'Butterby', 0, 'calm', 48, 'Bread and buns on four hundred corners. Up before everyone else.'),
    co('GLUG', 'Glugwell Drinks', 'Glugwell', 0, 'hype', 27, 'Fizzy drinks in odd colors. Loved this summer, ask again next one.'),
    co('VOLQ', 'Voltquill Systems', 'Voltquill', 1, 'wild', 112, 'Computer chips in secret labs. Big ideas, bigger electric bill.'),
    co('TNKR', 'Tinkerlight Robots', 'Tinkerlight', 1, 'wild', 74, 'Robots that do chores. Most of them do the chore you asked for.'),
    co('MPUP', 'Moonpup Toys', 'Moonpup', 2, 'hype', 23, 'Plush moon puppies. Children adore them, for now.'),
    co('LOOP', 'Loopaloo Parks', 'Loopaloo', 2, 'calm', 61, 'Roller coasters and warm lemonade. Families come every year.'),
    co('SALT', 'Saltmoor Shipping', 'Saltmoor', 3, 'calm', 39, 'Slow ships full of other people\'s sofas. Rarely in the papers.'),
    co('LARK', 'Larkwing Balloons', 'Larkwing', 3, 'wild', 55, 'Balloon trips over the hills. Everything depends on the wind.'),
    co('FERN', 'Fernleaf Remedies', 'Fernleaf', 4, 'calm', 66, 'Cough syrup and foot cream. Somebody always has a cough.'),
    co('MEND', 'Mendwell Labs', 'Mendwell', 4, 'wild', 91, 'New medicines, years in the making. Some work. Some glow.'),
    co('KETL', 'Kettle & Coal', 'Kettle', 5, 'calm', 34, 'Heats half the city, as it did for your grandmother.'),
    co('GUST', 'Gustmill Power', 'Gustmill', 5, 'hype', 29, 'Windmills on every hill. People either cheer or write letters.'),
    co('PLMP', 'Plumpy Pickles', 'Plumpy', 0, 'calm', 31, 'Pickles, and only pickles. They have been asked about this.'),
    co('NIBB', 'Nibblet Games', 'Nibblet', 1, 'hype', 36, 'Little games for waiting rooms. One hit so far, and it was huge.'),
    co('KITE', 'Kitewhistle', 'Kitewhistle', 2, 'hype', 19, 'Kites that whistle a tune. Parks are split on the matter.'),
    co('TRAM', 'Tramline & Sons', 'Tramline', 3, 'calm', 44, 'Runs the trams. The sons are both over sixty.'),
    co('BRIS', 'Bristle & Bloom', 'Bristle', 4, 'hype', 25, 'Toothbrushes that look good on a shelf. Teeth come second.'),
    co('SUNP', 'Sunpocket', 'Sunpocket', 5, 'wild', 42, 'Sun panels you can fold and carry. Works best in the sun.'),
  ];
  /** The same, by key. */
  const COMPANIES = Object.fromEntries(FIRMS.map(f => [f.key, f]));
  const FIRST = 12; // slots, and so also the index of the first spare

  const OTHERS = {
    [FUND]: { key: 'FUND', name: 'Whole Basket Fund', kind: 'fund', industry: 'Fund', about: 'A small slice of fifty firms. Dull at parties, hard to beat.' },
    [GOLD]: { key: 'GOLD', name: 'Gold', kind: 'gold', industry: 'Gold', about: 'Pays nothing and does nothing. Often shines when things go wrong.' },
    [BOND]: { key: 'BOND', name: 'City Bonds', kind: 'bond', industry: 'Bonds', about: 'You lend to the city. The price stays put and it pays you a little.' },
  };

  /** Vague talk, by industry. There may be something behind it, or nothing. */
  const STORIES = {
    up: [
      ['There are queues outside {n} and nobody will say what for.', 'A new {n} recipe is going around. People ask for seconds.',
        '{n} is looking at bigger kitchens, says a man with a van.', 'A famous cook was seen humming inside {n}.', 'Shops say {n} sells out before lunch these days.'],
      ['The lights at {n} have been on all night, all week.', '{n} staff look tired and very pleased with themselves.',
        'A large crate left {n} under a blanket. It was humming.', 'Engineers keep asking {n} for a job.', 'Somebody important had two meetings at {n}.'],
      ['Children have started saying "{n}" as if it were a verb.', '{n} is painting something large behind a curtain.',
        'A teacher has banned {n} at lunch. That is often a good sign.', 'Grandparents are asking shops for {n} by name.', 'Laughing was heard through the wall at {n}.'],
      ['{n} has been seen measuring a second harbor.', 'Bookings at {n} are said to be brisk.',
        'A {n} captain bought a round for the whole inn.', '{n} is hiring people who own good maps.', 'Travelers speak warmly of {n}, even the grumpy ones.'],
      ['Doctors keep mentioning {n} at dinner.', '{n} has ordered a great many small bottles.',
        'A patient waved at the {n} building. It looked sincere.', 'The {n} lab bought a cake. Nobody says why.', 'Chemists are giving {n} a better shelf.'],
      ['{n} is digging, and will not say for what.', 'The mayor shook hands with {n} for quite a long time.',
        'Households are switching to {n}, says a neighbor.', 'New wires lead to {n}. Thick ones.', 'The {n} chief has been whistling in the hallway.'],
    ],
    down: [
      ['Someone sent their lunch back at {n}. Then someone else did.', 'The {n} kitchen closed early on Tuesday. And on Thursday.',
        'A supplier says {n} is slow to answer letters.', 'People are leaving the crusts at {n}. All of them.', 'There is a smell near {n} and several opinions about it.'],
      ['{n} has postponed a party for its new machine.', 'Two clever people left {n} with their plants in boxes.',
        'Smoke was seen at {n}. The staff called it steam.', '{n} has stopped answering one very simple question.', 'A demo at {n} ended early, with clapping from one person.'],
      ['{n} boxes are piling up in the back of the shop.', 'A child looked at a {n} gift and said thank you, flatly.',
        'The {n} mascot has been seen sitting down a lot.', 'Shops have moved {n} next to the batteries.', '{n} canceled its summer picnic.'],
      ['A {n} timetable now says "probably".', '{n} has parked a few things it used to move.',
        'Passengers at {n} have begun bringing their own tools.', 'A map was found at {n} with a question mark on it.', '{n} is rather quiet about the spring season.'],
      ['{n} has moved a meeting three times.', 'A nurse raised one eyebrow when asked about {n}.',
        'The {n} lab ordered more mops than usual.', 'Results from {n} are due "soon", for the third time.', 'A chemist now keeps {n} under the counter.'],
      ['Lamps near {n} have been flickering.', 'Neighbors of {n} have started a letter. It is long.',
        '{n} asked for more time to pay for its new shed.', 'Someone at {n} was seen kicking a machine.', 'The {n} chief has stopped whistling.'],
    ],
  };

  /** The same kind of talk, for any company. */
  const GOSSIP = {
    up: ['Two different people told us to look at {n}. They have never met.', 'There is talk about {n}. The good kind, mostly.', 'The {n} office has new curtains. Expensive ones.',
      'A rival said something nice about {n}, through his teeth.', '{n} is hiring, and the line went around the corner.', 'Someone at {n} winked at a reporter.',
      '{n} booked the big hall for an announcement.', 'The boss of {n} skipped lunch, smiling.', 'An old customer says {n} has never been better.', 'The {n} parking lot is full on Sundays.'],
    down: ['Two different people told us to forget {n}. They have never met.', 'There is talk about {n}. Mostly in low voices.', 'The {n} office has sold its good chairs.',
      'A rival asked about {n} and could not hide a grin.', 'The front desk at {n} has a new face every week.', 'Someone at {n} hung up on a reporter.',
      '{n} booked the big hall, then gave it back.', 'The boss of {n} left by the side door.', 'An old customer says {n} is not what it was.', 'The {n} parking lot is half empty.'],
  };

  /** An industry is hit or lifted. This has happened, so it says why. */
  const WAVES = {
    up: [
      ['A perfect harvest made flour and sugar cheap. Food firms keep the change.', 'The city ended its tax on lunch. Food firms are eating well.', 'Eating out is in fashion again. Every food firm has a queue.'],
      ['Every school must now own a computer. Tech firms cannot pack fast enough.', 'Copper got cheap, so gadgets cost less to make. Tech firms gain.', 'Offices threw out their old machines at once. Tech orders poured in.'],
      ['A rainy holiday kept children indoors. Toy firms sold everything.', 'More babies were born than in years. Toy firms sent flowers.', 'Grown-ups have taken up toys. Toy firms ask no questions.'],
      ['Fuel got cheap. Ships, trams and balloons all cost less to run.', 'A new holiday was added to the year. Everyone went somewhere.', 'The old bridge reopened. Travel firms save hours on every trip.'],
      ['The city now pays for checkups. Health firms are busy.', 'A mild plant cure was allowed at last. Health firms all benefit.', 'Everyone promised to get fit, and paid up front. Health firms gain.'],
      ['A long cold winter had every heater on. Energy firms sold more.', 'The city raised what it pays for power. Energy firms cheered.', 'New factories opened and plugged in. Energy firms are stretched.'],
    ],
    down: [
      ['A wet summer spoiled the wheat. Food firms pay double for flour.', 'A bad oyster made the papers. People are cooking at home.', 'Sugar got dear after a storm at sea. Food firms feel it.'],
      ['The chip sand ran short. Tech firms are waiting for parts.', 'A new law makes gadgets easier to repair. Tech firms sell fewer.', 'A bug stopped clocks all over town. Nobody is buying tech.'],
      ['Schools started a no-toys month and parents liked it.', 'A paint was found unsafe. Toy firms had to clear their shelves.', 'Children went outdoors all year. Toy firms are puzzled.'],
      ['Fuel got dear. Every ship, tram and balloon costs more to run.', 'Fog sat on the coast for weeks. Travel firms gave refunds.', 'The harbor workers walked out. Travel firms stood still.'],
      ['The city cut what it pays for medicine. Health firms earn less.', 'New safety rules mean every bottle is tested twice. Health firms pay.', 'Hardly anyone caught a cold. Health firms had a poor year.'],
      ['The mildest winter in memory. Energy firms sold far less.', 'The city capped the price of power. Energy firms must swallow it.', 'A new tax on smoke and wires hit all energy firms.'],
    ],
  };

  /** One company, one big surprise. */
  const JUMPS = {
    up: ['{n} won a court case that it had expected to lose.', 'A rival closed overnight. Its customers walked over to {n}.', 'The city signed {n} up for ten years.',
      '{n} found a forgotten warehouse, full of things people want.', 'A film used {n} in the big scene. Orders tripled.', '{n} paid off an old mistake for far less than feared.',
      '{n} raised its prices and nobody minded.', 'A royal cousin praised {n}. The phones melted.', 'A bigger firm bought a tenth of {n} in one morning.',
      '{n} opened in three new countries, and all three liked it.', 'The city dropped a rule that had held {n} back for years.', 'A clerk at {n} found a way to do it all for half the cost.',
      'Next door sold {n} its land for a song.', 'A song about {n} got stuck in everyone\'s head. Sales followed.'],
    down: ['A fire closed the main {n} building. Nobody was hurt.', '{n} lost its biggest customer to a cousin of the boss.', 'The books at {n} had a page stuck together. Costs were hidden.',
      '{n} must take back everything it sold in spring.', 'The founder of {n} left to keep bees.', 'A court told {n} to pay an old bill with interest.',
      'Thieves emptied {n} over a long weekend.', 'A flood got into {n} and stayed for a week.', 'A new rival does what {n} does, for half the price.',
      '{n} built a second factory that nobody needed.', 'A machine at {n} ate the machine next to it.', 'The city took away a license that {n} depended on.',
      'Workers walked out of {n} and took the kettle.', 'The new boss of {n} changed everything. Customers left.'],
  };

  const CRASHES = ['A big bank could not open its doors on Monday. Everyone sold at once.', 'House prices broke, and the loans behind them broke too.',
    'Trade over the sea stopped after a quarrel between two ports.', 'A famous investor turned out to have no money at all. Panic followed.',
    'Prices had climbed for no reason, and then everyone noticed together.', 'Lenders all asked for their money back in the same week.'];
  const BUSTS = ['{N} could not pay its debts and has closed for good.', '{N} has shut. The furniture is being sold on the pavement.',
    'The bank took the keys to {N}. Nothing is left for owners.', '{N} is gone. It owed more than anyone had admitted.'];
  const LISTS = ['{N} now sells its shares to anyone who asks.', '{N} has rung the bell and joined the market.'];

  /** Tiny startups: a name and one line. None says how it will end. */
  const SHOTS = [
    ['Umbrella Post', 'Letters delivered by umbrella. It needs wind, and nerve.'], ['Soup by Mail', 'Hot soup in a normal envelope. They say they solved it.'],
    ['Quiet Drums Co', 'Drums you cannot hear. Neighbors have invested heavily.'], ['Moss & Daughter', 'Living carpets for the home. Water twice a week.'],
    ['Second Shadow', 'Rents you a taller shadow for special evenings.'], ['Goat Logic', 'Trained goats that sort parcels. Two are very good.'],
    ['Cloud Tailors', 'Coats woven from fog. The samples keep drifting off.'], ['Noodle Bridge', 'Building with dried pasta. Do not visit in the rain.'],
    ['The Nap Office', 'Beds by the hour, near the station. The staff are rested.'], ['Teaspoon Mining', 'Very small mines, very small spoons, very large map.'],
    ['Left Sock Club', 'Sends you only the sock you lost. Nobody knows how.'], ['Pocket Lighthouse', 'A lighthouse for your coat. Ships are confused.'],
    ['Beekeeper Radio', 'Music picked by bees. The mornings are intense.'], ['Slow Rocket', 'A rocket that takes its time. Launch is in a few years.'],
    ['Honest Mirrors', 'Mirrors that give advice. Early buyers are thinking it over.'], ['Turnip Phone', 'A telephone that grows. Reception depends on the soil.'],
  ];
  const SHOT_ENDS = {
    sink: ['{s} sank. They were lovely people, and your money is gone.', '{s} ran out of money and left a kind note.', '{s} closed. The idea worked, but only once.'],
    meh: ['{s} was sold to a cousin. You get ${a} back.', '{s} never quite took off. You get ${a} back.'],
    good: ['{s} found its customers. You get ${a}.', '{s} was bought by a rival with deep pockets. You get ${a}.'],
    big: ['{s} is suddenly everywhere. Your share comes to ${a}!', 'Everyone wants {s}, and you were there first. You get ${a}!'],
  };

  /** What the analyst feels. A feeling, not a fact. */
  const HUNCHES = {
    up: ['I keep coming back to this one. I couldn\'t tell you why.', 'Something about it feels right. Don\'t quote me.', 'I had a good dream about them. Make of that what you will.',
      'I\'d put my own lunch money in. A small lunch.', 'They were nice on the phone. That counts for something, I think.', 'I have a warm feeling here. It may be the radiator.'],
    down: ['I don\'t love this one, but I can\'t say why.', 'It gives me a cold feeling. I checked, the window is shut.', 'Something is off. Or I skipped breakfast.',
      'I\'d keep my coat on around these people.', 'I read their letter twice. I liked it less the second time.', 'My elbow aches when I look at it. It has been wrong before.'],
  };

  /** The one person for hire in this version. */
  const ANALYST = { name: 'Odette Finch', quirk: 'Goes by feeling', quirkText: 'Gets hunches about some companies. Wrong nearly as often as right, and says so.' };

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
      v: 2, seed, h, month: 0, phase: 'month', why: null, cash: K.start_cash, clients: K.start_clients, rent: K.rent, wage: K.wage,
      co: FIRMS.slice(0, FIRST).map(f => ({ key: f.key, gone: false })), p: [], prev: [], hist: Array.from({ length: ASSETS }, () => []),
      lots: Array.from({ length: ASSETS }, () => []), offers: [null, null], ventures: [], reinvest: true,
      desks: [{ x: 3, y: 1 }, { x: 1, y: 3 }], analyst: null, worthLog: [K.start_cash], youLog: [1], fundLog: [1],
      best: K.start_cash, goals: [false, false, false, false], trades: 0, crash: 0, low: 0, news: [],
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
    S.news = S.news.slice(0, 4);
    offers(S, K, []);
    openYear(S);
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
  const clientRoom = S => S.desks.length * tune.room_desk + (S.analyst ? tune.room_analyst : 0);
  const feeNow = S => { const w = worth(S); return w > 0 ? S.clients * tune.client_fee / 12 * clamp(invested(S) / w, 0, 1) : 0; };
  const billsNow = S => S.rent + (S.analyst ? S.wage : 0);
  /** Months of bills the cash covers at today's fees. Infinity when the fees pay for everything. */
  const runway = S => { const short = billsNow(S) - feeNow(S); return short <= 0 ? Infinity : Math.floor(S.cash / short); };
  /** Average yearly return over the last n months of an index log. */
  const yearly = (log, n = log.length - 1) => n < 1 ? 0 : Math.pow(log[log.length - 1] / log[log.length - 1 - n], 12 / n) - 1;

  // ---- Orders. One price all month.
  const feeRate = i => i === BOND ? 0 : tune.trade_fee;
  /** Spend up to `dollars`, fee included. Shares can be parts of a share. */
  function quoteBuy(S, i, dollars) {
    const cost = Math.max(0, Math.min(dollars, S.cash)), p = S.p[i], f = feeRate(i);
    if (!(p > 0) || !(cost > 0)) return { shares: 0, fee: 0, cost: 0 };
    return { shares: cost / (1 + f) / p, fee: cost - cost / (1 + f), cost };
  }
  function buy(S, i, dollars) {
    const q = quoteBuy(S, i, dollars), y = S.h.y;
    if (S.phase !== 'month' || q.cost < 1) return null;
    S.cash = Math.max(0, S.cash - q.cost); S.trades++;
    S.lots[i].push([q.shares, q.cost / q.shares, S.month]);
    y.put[i] += q.cost; y.trading += q.fee;
    return q;
  }
  /** Months until (nearly) all of these shares, oldest first, count as held long. A few reinvested scraps do not matter. */
  function wait(S, i, n) {
    let left = n * 0.9;
    for (const l of S.lots[i]) { left -= l[0]; if (left <= 0) return Math.max(0, tune.tax_months - (S.month - l[2])); }
    return 0;
  }
  /** Sell a part, 0..1, oldest shares first. gain is after fees and before tax; taxLater is the tax if all were held long. */
  function quoteSell(S, i, part) {
    const all = shares(S, i), n = part >= 1 ? all : all * Math.max(0, part), p = S.p[i], f = feeRate(i), pool = S.h.loss;
    const gross = n * p, fee = gross * f;
    let left = n, quick = 0, slow = 0, loss = 0;
    for (const l of S.lots[i]) {
      if (left <= 0) break;
      const k = Math.min(left, l[0]), g = k * (p * (1 - f) - l[1]);
      left -= k;
      if (g < 0) loss -= g; else if (S.month - l[2] < tune.tax_months) quick += g; else slow += g;
    }
    const cover = pool + loss, a = Math.min(cover, quick), b = Math.min(cover - a, slow); // losses pay off the dearest gains first
    const tax = tune.tax_short * (quick - a) + tune.tax_long * (slow - b);
    return { shares: n, gross, fee, tax, get: gross - fee - tax, taxLater: tune.tax_long * Math.max(0, quick + slow - cover),
      monthsToLow: wait(S, i, n), gain: quick + slow - loss, lossLeft: cover - a - b };
  }
  /** Oldest shares first. What a gain cannot use of old losses stays for later. */
  function take(S, i, part) {
    const q = quoteSell(S, i, part), y = S.h.y, rest = [];
    let left = part >= 1 ? Infinity : q.shares;
    for (const l of S.lots[i]) {
      const k = Math.min(left, l[0]); left -= k;
      if (l[0] - k > 1e-9) rest.push([l[0] - k, l[1], l[2]]);
    }
    S.lots[i] = rest; S.h.loss = q.lossLeft; S.cash += q.get; S.trades++;
    y.got[i] += q.gross - q.fee; y.trading += q.fee; y.tax += q.tax;
    return q;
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
  function setReinvest(S, on) { S.reinvest = !!on; }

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

  function tell(S, month, e) {
    const i = e.id === undefined ? null : S.h.cs[e.id].slot;
    const n = { month, i, sector: e.sector !== undefined ? e.sector : i === null ? null : FIRMS[e.id].sector, text: e.text };
    S.news.unshift(n);
    if (S.news.length > 12) S.news.pop();
    if (e.t === 'story') S.h.cs[e.id].story = { text: e.text, month };
    return n;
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
      ev.push({ type: 'offer', text: `${s[0]} is looking for money. ${s[1]}` });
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
    const truth = coming || rnd(r, 'a') - 0.5, right = rnd(r, 'a') < K.hunch_right + K.hunch_mood * S.analyst.mood / 100;
    const list = HUNCHES[(truth > 0) === right ? 'up' : 'down'];
    h.hun[i] = list[Math.floor(rnd(r, 'a') * list.length)];
  }

  const ORDER = ['bills', 'div', 'news', 'wave', 'jump', 'crash', 'bust', 'list', 'venture', 'offer', 'forced', 'warn', 'goal', 'year', 'over', 'done'];

  /** Pay this month's bills, move one month on, set new prices. Returns the events to show, in order. */
  function nextMonth(S) {
    if (S.phase !== 'month') return [];
    const K = snapshot(), h = S.h, y = h.y, ev = [];
    // The end of the old month: interest, client fees, rent and wages. Hiring, desks and bills are not investing.
    const interest = S.cash * K.cash_rate / 12, fee = feeNow(S), due = billsNow(S);
    let grew = (worth(S) + h.firm + interest) / h.base;
    S.cash += interest + fee - due;
    y.interest += interest; y.fees += fee; y.bills += due;
    ev.push({ type: 'bills', amount: fee - due, due, fee, text: `Paid ${cash$(S.rent)} rent${S.analyst ? ` and ${cash$(S.wage)} wages` : ''}. Clients paid you ${cash$(fee)}.` });
    const before = worth(S);
    if (S.cash < 0) {
      const got = forceSell(S);
      if (got > 0) ev.push({ type: 'forced', amount: got, stop: true, text: `No cash for the bills, so ${cash$(got)} of what you own was sold.` });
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
        ev.push({ type: 'crash', text: e.text, move: move(FUND), stop: true });
      } else if (e.t === 'wave') {
        const a = [e.sector * 2, e.sector * 2 + 1];
        a.forEach(i => why[i].push(e));
        ev.push({ type: 'wave', sector: e.sector, text: e.text, stop: held(a[0]) + held(a[1]) >= K.stop_share });
      } else {
        const i = h.cs[e.id].slot;
        if (e.t === 'story') ev.push({ type: 'news', i, text: e.text });
        else if (e.t === 'jump') { why[i].unshift(e); ev.push({ type: 'jump', i, text: e.text, move: move(i), stop: held(i) >= K.stop_share && move(i) > 0 === e.up }); }
        else if (e.t === 'bust') {
          const lost = valueOf({ lots: S.lots, p: S.prev }, i);
          for (const l of S.lots[i]) h.loss += l[0] * l[1];
          why[i].unshift(e); h.hun[i] = null; S.lots[i] = []; S.co[i].gone = 0;
          ev.push({ type: 'bust', i, amount: -lost, text: e.text, stop: lost > 0 });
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

    // Your return on the month, and what it does to client money and to the analyst's mood
    const now = worth(S), r = before > 0 ? grew * now / before : 0, gone = S.phase === 'over';
    S.youLog.push(S.youLog[m - 1] * Math.max(0, r));
    S.fundLog.push(S.fundLog[m - 1] * (S.p[FUND] + (m % 3 ? 0 : payout(h, K, FUND) * (1 - K.tax_dividend))) / S.prev[FUND]);
    S.worthLog.push(now); S.best = Math.max(S.best, now);
    h.base = now; h.firm = 0;
    clientsMove(S, K, r);
    if (S.analyst) {
      const a = S.analyst;
      a.mood = Math.round(clamp(a.mood + (K.mood_home - a.mood) * K.mood_pull + K.mood_comfort * comfortSum(S, analystDesk(S)) + (r >= 1 ? 1 : -1) * K.mood_month
        - (S.crash === 1 ? K.mood_crash : 0), 0, 100));
    }
    for (let i = 0; i < FUND; i++) if ((m + i * 5) % K.hunch_months === 0) feel(S, K, i);
    y.months++; y.idle += now > 0 ? S.cash / now : 1;

    // Goals, warnings, the year's end and the run's end
    goalList().forEach((g, n) => {
      if (!S.goals[n] && now >= g && !gone) { S.goals[n] = true; ev.push({ type: 'goal', n, amount: g, stop: true, text: `You are worth ${cash$(g)}.` }); }
    });
    S.low = now < K.floor_worth ? S.low + 1 : 0;
    const togo = K.floor_months - S.low;
    if (now >= K.warn_worth) h.warned = false;
    if (S.low && togo > 0 && (S.low === 1 || togo === 6 || togo === 3 || togo === 1))
      ev.push({ type: 'warn', stop: true, text: `Under ${cash$(K.floor_worth)}. Get back over it within ${togo} month${togo > 1 ? 's' : ''} or the firm closes.` });
    else if (now < K.warn_worth && !h.warned && !S.low) ev.push({ type: 'warn', stop: true, text: `You are down to ${cash$(now)}. A year under ${cash$(K.floor_worth)} would close the firm.` });
    if (now < K.warn_worth) h.warned = true;
    if (!gone && togo <= 0) { S.phase = 'over'; S.why = 'poor'; }
    if (m % 12 === 0 && !gone) {
      h.report = buildReport(S);
      ev.push({ type: 'year', report: h.report, stop: true, text: `Year ${h.report.year} is over. You made ${signed(h.report.you)}, the fund ${signed(h.report.fund)}.` });
      openYear(S);
      S.rent = Math.round(K.rent * Math.pow(1 + K.bill_rise, m / 12)); S.wage = Math.round(K.wage * Math.pow(1 + K.bill_rise, m / 12));
    }
    if (S.phase === 'over') ev.push({ type: 'over', stop: true, text: S.why === 'bills' ? 'The bills could not be paid, and there was nothing left to sell.' : `A full year under ${cash$(K.floor_worth)}. The firm has to close.` });
    else if (m >= K.run_months) { S.phase = 'done'; ev.push({ type: 'done', stop: true, text: `Twenty years. You leave with ${cash$(now)}.` }); }
    return ev.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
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
      tell(S, S.month, e); ev.push({ type: 'list', i, text: `${e.text} ${FIRMS[id].about}` });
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
      if (!S.reinvest) S.cash += net;
      else if (i === BOND) { const l = S.lots[i][S.lots[i].length - 1]; l[0] += net / S.p[i]; } // never a gain to tax, so no new lot
      else S.lots[i].push([net / S.p[i], S.p[i], S.month]);
      if (S.reinvest) y.put[i] += net;
    }
    if (quarter && h.quarter >= 0.5) ev.push({ type: 'div', amount: h.quarter, text: `${cash$(h.quarter)} in dividends and interest, after tax. ${S.reinvest ? 'All put back to work.' : 'It is in your cash.'}` });
    if (quarter) h.quarter = 0;
  }

  function ventures(S, K, ev) {
    const h = S.h, y = h.y;
    for (let k = S.ventures.length - 1; k >= 0; k--) {
      if (S.month < h.vent[k].end) continue;
      const v = S.ventures[k], times = h.vent[k].times, back = v.put * times, gain = back - v.put;
      const used = Math.min(h.loss, Math.max(0, gain)), tax = K.tax_long * Math.max(0, gain - used), get = back - tax;
      h.loss += Math.max(0, -gain) - used;
      S.cash += get; y.tax += tax; y.shots.push({ name: v.name, gain });
      S.ventures.splice(k, 1); h.vent.splice(k, 1);
      const list = times === 0 ? 'sink' : times <= 2 ? 'meh' : times < K.shot_big ? 'good' : 'big', v2 = { s: v.name, a: Math.round(get).toLocaleString('en-US') };
      const n = Math.floor(v.month * 7 + v.name.length) % SHOT_ENDS[list].length; // the player's own event: no market randomness
      ev.push({ type: 'venture', amount: get, put: v.put, stop: true, text: SHOT_ENDS[list][n].replace(/\{(\w)\}/g, (_, c) => v2[c]) });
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
      bars: c ? c.bars.map(b => ({ year: b.year, eps: b.eps * c.k, corrected: b.corrected })) : [], owes: c && c.owed.length ? owesText(c.owed[0]) : null,
      pays: p > 0 ? rough(paid * (i === BOND ? 12 : 4) / p) : 0, lastPaid: paid, story: c && c.story ? { ...c.story } : null, hunch: c ? h.hun[i] || null : null,
      shares: n, value: n * p, cost, gain: n * p - cost, held: n ? S.month - S.lots[i][0][2] : 0, monthsToLow: n ? wait(S, i, n) : 0 };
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
      youAll: yearly(S.youLog), fundAll: yearly(S.fundLog), dividends: y.div, fees: y.fees, bills: y.bills, tax: y.tax, trading: y.trading, interest: y.interest,
      best: top && top.gain > 0 ? show(top) : null, worst: end && end.gain < 0 ? show(end) : null };
    R.why = whyText(y, gains, R, y.idle / n);
    return R;
  }
  /** One or two plain, true sentences on what made the year: the holding that mattered most, then the crash, the cash or the runner-up. */
  function whyText(y, gains, R, idle) {
    const out = [], by = gains.slice().sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
    const line = g => {
      const b = g.i >= 0 ? y.big[g.i] : null, head = `${g.name} ${g.gain >= 0 ? 'made' : 'lost'} you ${cash$(g.gain)}`;
      if (g.i < 0) return head + ', now that it is over.';
      if (!b || g.i > FUND) return head + '.';
      if (Math.abs(b.move) < 0.08) return head + ', a little at a time.';
      if (b.move > 0 !== g.gain > 0) return `${head}, even though it ${b.move > 0 ? 'rose' : 'fell'} ${pct(b.move)} in one month.`;
      if (!b.text) return b.mixed ? `${head}. Its ${b.move > 0 ? 'best' : 'worst'} month was ${b.move > 0 ? 'up' : 'down'} ${pct(b.move)}.` : `${head}. Its ${b.move > 0 ? 'best' : 'worst'} month was ${b.move > 0 ? 'up' : 'down'} ${pct(b.move)}, with no big event behind it.`;
      return `${head}. It ${b.move > 0 ? 'rose' : 'fell'} ${pct(b.move)} in one month. ${b.text}`;
    };
    if (by.length && Math.abs(by[0].gain) >= 1) out.push(line(by[0]));
    if (y.crash && !(out[0] || '').includes(y.crash.text)) out.push(`The fund fell ${pct(y.crash.move)} in the crash. ${y.crash.text}`);
    else if (idle > 0.5) out.push(`About ${pct(idle)} of your money sat in cash, which grows ${pct(tune.cash_rate)} a year.`);
    else {
      const other = by.slice(1).find(g => Math.abs(g.gain) >= 1 && g.gain > 0 !== by[0].gain > 0) || by[1];
      if (other && Math.abs(other.gain) >= 1) out.push(line(other));
    }
    if (!out.length) out.push('You owned next to nothing this year, so little happened to your money.');
    return out;
  }

  // ---- The office's effect on staff
  /** Why a desk is good or bad to work at: [{d, text}] with d the comfort it adds. */
  function comfort(S, k) {
    const d = S.desks[k], out = [];
    if (d.x <= 1) out.push({ d: 1, text: 'By the window' });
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

  function spend(S, dollars) { S.cash -= dollars; S.h.firm += dollars; S.h.y.bills += dollars; }
  function hire(S) {
    if (S.phase !== 'month' || S.analyst || S.cash < tune.hire_fee) return false;
    spend(S, tune.hire_fee); S.analyst = { mood: tune.mood_start, since: S.month };
    const K = snapshot();
    for (let i = 0; i < FUND; i++) feel(S, K, i);
    return true;
  }
  function letGo(S) { S.analyst = null; S.h.hun.fill(null); }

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
    if (S.phase !== 'month' || S.desks.length >= tune.desk_max || S.cash < tune.desk_price || !canPlace(S, x, y)) return false;
    spend(S, tune.desk_price); S.desks.push({ x, y });
    return true;
  }

  root.Sim = { COMPANIES, INDUSTRIES, HUNCHES, FUND, GOLD, BOND, ANALYST, GRID, COFFEE, FIXED, DOOR, newRun, nextMonth, info, view, quoteBuy, buy, quoteSell, sell,
    maxVenture, venture, setReinvest, worth, invested, holdings, goalNext, clientRoom, feeNow, billsNow, runway, yearReport,
    hire, letGo, buyDesk, canPlace, blocked, path, comfort, comfortSum, analystDesk };
})(typeof window === 'undefined' ? globalThis : window);
