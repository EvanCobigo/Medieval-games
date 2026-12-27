// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?
// Date: 2026-12-27
// Every tuning value lives here, each with value, min, max and step. The game reads them live.
window.CONFIG = {
  seed: 1, // used by checks (?seed=); a real new run picks a fresh seed
  volume: { value: 0.4, min: 0, max: 1, step: 0.05 },

  // Time
  month_seconds: { value: 15, min: 3, max: 60, step: 1 },     // one month at normal speed
  fast_seconds: { value: 1, min: 0.25, max: 5, step: 0.25 },  // one month on fast forward
  run_months: { value: 240, min: 12, max: 600, step: 12 },    // a full run
  history_months: { value: 60, min: 24, max: 120, step: 12 }, // prices you can look back on at the start
  burn_months: { value: 24, min: 0, max: 60, step: 12 },      // unseen months before that, so firms start mid-story

  // What stays on screen, in seconds
  banner_seconds: { value: 4.5, min: 1, max: 15, step: 0.5 },
  tip_seconds: { value: 5.5, min: 1, max: 20, step: 0.5 },
  shake_seconds: { value: 0.6, min: 0, max: 2, step: 0.1 },
  cash_seconds: { value: 3.75, min: 0.5, max: 10, step: 0.25 }, // the change in cash beside your cash
  hint_seconds: { value: 12, min: 3, max: 60, step: 1 },        // the hint about skipping ahead
  tap_guard: { value: 0.45, min: 0, max: 1.5, step: 0.05 },     // a new sheet ignores taps this long, so nothing is pressed by accident

  // The firm
  start_cash: { value: 10000, min: 2000, max: 50000, step: 500 },
  start_clients: { value: 40000, min: 0, max: 200000, step: 5000 },
  goal_1: { value: 25000, min: 12000, max: 100000, step: 1000 },
  goal_2: { value: 100000, min: 30000, max: 500000, step: 5000 },
  goal_3: { value: 1000000, min: 200000, max: 5000000, step: 50000 },
  goal_4: { value: 10000000, min: 2000000, max: 50000000, step: 500000 },
  rent: { value: 60, min: 0, max: 1000, step: 10 },          // $ a month in year 1
  bill_rise: { value: 0.04, min: 0, max: 0.2, step: 0.01 },  // rent and wages, each January
  floor_worth: { value: 4000, min: 0, max: 9000, step: 250 }, // a year under this ends the run
  floor_months: { value: 12, min: 1, max: 36, step: 1 },
  warn_worth: { value: 6000, min: 0, max: 10000, step: 250 }, // the first warning

  // Money rules
  trade_fee: { value: 0.005, min: 0, max: 0.03, step: 0.0005 }, // share of each order; bonds none
  tax_short: { value: 0.35, min: 0, max: 0.6, step: 0.01 },     // on gains held under tax_months
  tax_long: { value: 0.15, min: 0, max: 0.6, step: 0.01 },
  tax_months: { value: 12, min: 1, max: 60, step: 1 },
  tax_dividend: { value: 0.15, min: 0, max: 0.6, step: 0.01 },
  cash_rate: { value: 0.02, min: 0, max: 0.1, step: 0.005 },    // a year
  bond_rate: { value: 0.04, min: 0, max: 0.15, step: 0.005 },   // a year

  // Client money
  client_fee: { value: 0.02, min: 0, max: 0.05, step: 0.0025 },  // a year, on the share of your own money that is invested
  room_desk: { value: 75000, min: 0, max: 500000, step: 5000 },  // client money one desk can look after
  room_analyst: { value: 125000, min: 0, max: 500000, step: 5000 },
  client_look: { value: 36, min: 6, max: 120, step: 6 },         // clients judge you on this many months
  client_near: { value: 0.02, min: 0, max: 0.1, step: 0.005 },   // points a year that count as ahead or behind the fund
  client_far: { value: 0.04, min: 0, max: 0.2, step: 0.005 },    // points a year that count as well ahead
  client_leave: { value: 0.01, min: 0, max: 0.1, step: 0.005 },  // share that leaves each month when you are behind
  client_slow: { value: 0.01, min: 0, max: 0.1, step: 0.005 },   // share of the empty room filled each month
  client_good: { value: 0.03, min: 0, max: 0.2, step: 0.005 },
  client_great: { value: 0.05, min: 0, max: 0.2, step: 0.005 },
  client_new: { value: 0.03, min: 0, max: 0.2, step: 0.005 },    // the same, in your first year

  // Desks and decor
  desk_price: { value: 1000, min: 200, max: 10000, step: 100 },
  desk_max: { value: 3, min: 2, max: 6, step: 1 },
  decor_cooler: { value: 12000, min: 10000, max: 100000, step: 1000 }, // best net worth that brings each item
  decor_shelf: { value: 15000, min: 10000, max: 100000, step: 1000 },
  decor_lamp: { value: 20000, min: 10000, max: 100000, step: 1000 },

  // The analyst
  hire_fee: { value: 300, min: 0, max: 5000, step: 50 },
  wage: { value: 90, min: 0, max: 1000, step: 10 },               // $ a month in year 1
  hunch_right: { value: 0.8, min: 0.5, max: 0.95, step: 0.01 },  // chance the analyst senses where the firm is heading; that is right about its next year only a little over half the time
  hunch_mood: { value: 0.05, min: 0, max: 0.3, step: 0.01 },      // added at mood 100
  hunch_share: { value: 0.4, min: 0, max: 1, step: 0.05 },        // share of companies with a hunch at any time
  hunch_months: { value: 6, min: 1, max: 24, step: 1 },           // how long a hunch stays
  mood_start: { value: 65, min: 0, max: 100, step: 5 },
  mood_home: { value: 60, min: 0, max: 100, step: 5 },            // where mood settles
  mood_pull: { value: 0.15, min: 0, max: 1, step: 0.05 },
  mood_comfort: { value: 4, min: 0, max: 20, step: 1 },           // for each point of desk comfort
  mood_month: { value: 4, min: 0, max: 20, step: 1 },             // a month that made or lost money
  mood_crash: { value: 12, min: 0, max: 50, step: 1 },

  // The market as a whole
  first_calm: { value: 12, min: 0, max: 60, step: 1 },            // no crash in the first months
  crash_chance: { value: 0.016, min: 0, max: 0.1, step: 0.001 },  // a month, more when prices are high
  crash_gap: { value: 18, min: 1, max: 60, step: 1 },             // months before another can come
  crash_small: { value: 0.28, min: 0.05, max: 0.8, step: 0.01 },  // the mildest fall (log), and how much worse it can be
  crash_extra: { value: 0.24, min: 0, max: 0.6, step: 0.01 },
  crash_profit: { value: 0.04, min: 0, max: 0.3, step: 0.01 },    // lasting harm to profits
  crash_lasts: { value: 0.5, min: 0, max: 1, step: 0.05 },       // share of a crash that never comes back
  market_keep: { value: 0.95, min: 0.5, max: 0.99, step: 0.01 },  // how slowly the whole market's mood fades each month
  mood_keep: { value: 0.96, min: 0.5, max: 0.99, step: 0.01 },    // the same for the mood around one company
  mood_noise: { value: 0.02, min: 0, max: 0.15, step: 0.005 },
  boom_chance: { value: 0.008, min: 0, max: 0.05, step: 0.001 },
  boom_push: { value: 0.015, min: 0, max: 0.05, step: 0.001 },    // a month, for one to two years

  // Fund, gold, bonds
  fund_start: { value: 100, min: 10, max: 1000, step: 10 },
  fund_growth: { value: 0.09, min: 0, max: 0.15, step: 0.005 },  // profits a year; dividends come on top
  fund_noise: { value: 0.035, min: 0, max: 0.05, step: 0.005 },
  fund_pays: { value: 0.0275, min: 0, max: 0.08, step: 0.0025 },  // dividend a year at a normal price
  gold_start: { value: 180, min: 10, max: 2000, step: 10 },
  gold_growth: { value: 0.03, min: 0, max: 0.1, step: 0.005 },
  gold_noise: { value: 0.04, min: 0, max: 0.15, step: 0.005 },
  gold_crash: { value: 0.35, min: 0, max: 1, step: 0.05 },        // how much of a crash turns into a rise
  bond_price: { value: 100, min: 10, max: 1000, step: 10 },

  // Dividends follow old reports, slowly
  pay_step: { value: 0.35, min: 0, max: 1, step: 0.05 },   // how much of the way to the latest report a dividend moves
  pay_noise: { value: 0.15, min: 0, max: 0.5, step: 0.05 }, // how loosely it follows (log)

  // Companies, by kind: growth a year, how far good and bad years swing it, monthly profit wiggle, usual debt (in quarters
  // of profit), how hard the market hits, monthly price mood, share of profit paid out, usual price (years of profit), story size
  calm_growth: { value: 0.055, min: 0, max: 0.2, step: 0.005 },
  calm_swing: { value: 0.05, min: 0, max: 0.4, step: 0.01 },
  calm_wiggle: { value: 0.006, min: 0, max: 0.1, step: 0.002 },
  calm_debt: { value: 1.5, min: 0, max: 8, step: 0.5 },
  calm_beta: { value: 0.6, min: 0, max: 3, step: 0.1 },
  calm_mood: { value: 0.0375, min: 0, max: 0.2, step: 0.0025 },
  calm_payout: { value: 0.48, min: 0, max: 1, step: 0.01 },
  calm_pe: { value: 16, min: 4, max: 60, step: 1 },
  calm_news: { value: 0.015, min: 0, max: 0.1, step: 0.005 },
  wild_growth: { value: 0.095, min: 0, max: 0.2, step: 0.005 },
  wild_swing: { value: 0.13, min: 0, max: 0.4, step: 0.01 },
  wild_wiggle: { value: 0.02, min: 0, max: 0.1, step: 0.002 },
  wild_debt: { value: 2, min: 0, max: 8, step: 0.5 },
  wild_beta: { value: 1.4, min: 0, max: 3, step: 0.1 },
  wild_mood: { value: 0.0875, min: 0, max: 0.2, step: 0.0025 },
  wild_payout: { value: 0.11, min: 0, max: 1, step: 0.01 },
  wild_pe: { value: 22, min: 4, max: 60, step: 1 },
  wild_news: { value: 0.04, min: 0, max: 0.1, step: 0.005 },
  hype_growth: { value: 0.085, min: 0, max: 0.2, step: 0.005 },
  hype_swing: { value: 0.1, min: 0, max: 0.4, step: 0.01 },
  hype_wiggle: { value: 0.018, min: 0, max: 0.1, step: 0.002 },
  hype_debt: { value: 3, min: 0, max: 8, step: 0.5 },
  hype_beta: { value: 1.2, min: 0, max: 3, step: 0.1 },
  hype_mood: { value: 0.08, min: 0, max: 0.2, step: 0.0025 },
  hype_payout: { value: 0.18, min: 0, max: 1, step: 0.01 },
  hype_pe: { value: 18, min: 4, max: 60, step: 1 },
  hype_news: { value: 0.035, min: 0, max: 0.1, step: 0.005 },

  // What companies go through: 0 strong, 1 middling, 2 weak firms, and the odds their next years go up, flat, or down (the rest sink)
  strong_share: { value: 0.3, min: 0, max: 1, step: 0.05 },
  weak_share: { value: 0.25, min: 0, max: 1, step: 0.05 },
  strong_up: { value: 0.5, min: 0, max: 1, step: 0.01 },
  strong_flat: { value: 0.35, min: 0, max: 1, step: 0.01 },
  strong_down: { value: 0.13, min: 0, max: 1, step: 0.01 },
  middling_up: { value: 0.25, min: 0, max: 1, step: 0.01 },
  middling_flat: { value: 0.4, min: 0, max: 1, step: 0.01 },
  middling_down: { value: 0.28, min: 0, max: 1, step: 0.01 },
  weak_up: { value: 0.08, min: 0, max: 1, step: 0.01 },
  weak_flat: { value: 0.32, min: 0, max: 1, step: 0.01 },
  weak_down: { value: 0.4, min: 0, max: 1, step: 0.01 },
  spell_months: { value: 24, min: 6, max: 120, step: 6 },   // shortest spell of good or bad years
  spell_extra: { value: 48, min: 0, max: 120, step: 6 },    // up to this much longer
  big_size: { value: 10, min: 1, max: 50, step: 1 },         // a firm this many times its first size starts to slow down
  big_drag: { value: 0.02, min: 0, max: 0.3, step: 0.01 },  // growth a year lost for each log step beyond that
  bust_debt: { value: 8, min: 3, max: 30, step: 1 },        // quarters of profit owed that put a firm in danger
  bust_chance: { value: 0.03, min: 0, max: 0.5, step: 0.01 }, // a month, once in danger for three
  relist_months: { value: 12, min: 1, max: 60, step: 1 },   // before a new company takes an empty slot

  // News and shocks
  story_chance: { value: 0.15, min: 0, max: 1, step: 0.01 },   // a month, for each company
  story_true: { value: 0.6, min: 0, max: 1, step: 0.05 },      // how often there is something behind it
  wave_chance: { value: 0.022, min: 0, max: 0.2, step: 0.002 }, // a month, for each industry
  wave_small: { value: 0.15, min: 0, max: 0.6, step: 0.01 },   // smallest wave (log), and how much bigger it can be
  wave_extra: { value: 0.2, min: 0, max: 0.6, step: 0.01 },
  wave_keep: { value: 0.99, min: 0.5, max: 1, step: 0.01 },    // how slowly a wave fades each month
  jump_chance: { value: 0.045, min: 0, max: 0.3, step: 0.005 }, // a month, for each company
  jump_size: { value: 0.34, min: 0, max: 1, step: 0.02 },      // middle size (log)
  stop_share: { value: 0.1, min: 0, max: 1, step: 0.05 },      // a wave or jump stops the clock if this much of your worth is in it

  // Yearly reports
  report_late: { value: 6, min: 0, max: 11, step: 1 },          // months after the year ends
  report_noise: { value: 0.06, min: 0, max: 0.5, step: 0.01 },  // usual error (log)
  report_bad: { value: 0.4, min: 0, max: 1, step: 0.05 },       // share of reports that are far off
  report_bad_noise: { value: 0.3, min: 0, max: 1, step: 0.05 }, // error of those
  report_fix: { value: 0.6, min: 0, max: 1, step: 0.05 },       // share of far-off reports corrected a year later

  // Long shots
  shot_cap: { value: 0.1, min: 0, max: 1, step: 0.05 },        // most of your net worth in one offer
  shot_all: { value: 0.3, min: 0, max: 1, step: 0.05 },        // and in all of them together
  shot_offer: { value: 6, min: 1, max: 24, step: 1 },          // months an offer stays
  shot_min: { value: 36, min: 1, max: 120, step: 6 },          // months locked
  shot_max: { value: 84, min: 6, max: 240, step: 6 },
  shot_sink: { value: 0.64, min: 0, max: 1, step: 0.01 },      // lose everything
  shot_meh: { value: 0.2, min: 0, max: 1, step: 0.01 },        // half to double
  shot_good: { value: 0.09, min: 0, max: 1, step: 0.01 },      // three to six times
  shot_big: { value: 10, min: 5, max: 50, step: 1 },           // the rest pay this many times or more
  shot_huge: { value: 20, min: 5, max: 200, step: 1 },         // up to this
};
