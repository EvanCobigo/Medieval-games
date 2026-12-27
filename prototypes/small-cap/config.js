// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// Every tuning value lives here, each with value, min, max and step. The game reads them live.
window.CONFIG = {
  seed: 1, // used by checks (?seed=); a real new run picks a fresh seed
  volume: { value: 0.4, min: 0, max: 1, step: 0.05 },

  // The day
  day_seconds: { value: 78, min: 30, max: 180, step: 1 },     // market hours at 1x; reading and closing add the rest of ~90 s
  ticks_per_day: { value: 180, min: 60, max: 360, step: 10 }, // price updates in one day
  fast_speed: { value: 3, min: 2, max: 6, step: 1 },          // the fast button

  // The firm
  start_cash: { value: 10000, min: 2000, max: 50000, step: 500 },
  goal_worth: { value: 15000, min: 12000, max: 100000, step: 1000 }, // the target of this first version
  rent: { value: 80, min: 0, max: 1000, step: 10 },          // $ a day
  rent_rise: { value: 0.25, min: 0, max: 1, step: 0.05 },      // share added at each rise
  rent_every: { value: 5, min: 1, max: 20, step: 1 },         // days between rises
  trade_fee: { value: 0.002, min: 0, max: 0.02, step: 0.0005 }, // share of each order
  fire_sale: { value: 0.03, min: 0, max: 0.2, step: 0.01 },   // lost when shares are force-sold for bills

  floor_worth: { value: 6000, min: 0, max: 9000, step: 250 }, // closing under this, once warned, ends the run
  warn_worth: { value: 7500, min: 0, max: 10000, step: 250 }, // the backers' warning starts under this

  // Desks
  desk_limit: { value: 5000, min: 1000, max: 20000, step: 500 }, // $ of stock (at cost) each desk can look after
  desk_price: { value: 1000, min: 200, max: 10000, step: 100 },

  // The analyst
  hire_fee: { value: 400, min: 0, max: 5000, step: 50 },
  wage: { value: 60, min: 0, max: 1000, step: 10 },          // $ a day
  accuracy_base: { value: 0.7, min: 0.5, max: 0.95, step: 0.01 },  // chance a call is right at mood 0
  accuracy_mood: { value: 0.2, min: 0, max: 0.4, step: 0.01 },     // added at mood 100
  quirk_rumor: { value: 0.04, min: 0, max: 0.2, step: 0.01 },      // the rumor hound: better on rumors
  quirk_report: { value: -0.04, min: -0.2, max: 0, step: 0.01 },   // and careless with reports

  // News
  report_true: { value: 0.78, min: 0.5, max: 1, step: 0.01 }, // how often a printed report is right
  rumor_true: { value: 0.45, min: 0.1, max: 0.9, step: 0.01 }, // how often a rumor is right
  rumor_share: { value: 0.5, min: 0, max: 1, step: 0.05 },    // share of headlines that are rumors
  false_snap: { value: 1, min: 0, max: 1.5, step: 0.05 },  // how hard a false story snaps back, of its full size
  news_power: { value: 1, min: 0.2, max: 3, step: 0.05 },     // scales every news move

  // Market
  noise: { value: 1, min: 0.2, max: 3, step: 0.05 },          // scales every random wiggle
  base_drift: { value: 0.006, min: -0.01, max: 0.02, step: 0.001 },  // market drift a day in any mood
  boom_drift: { value: 0.013, min: 0, max: 0.05, step: 0.001 },   // market drift a day in a boom
  slump_drift: { value: -0.013, min: -0.05, max: 0, step: 0.001 },
  crash_chance: { value: 0.05, min: 0, max: 0.5, step: 0.01 },    // a day, once past the first days
  crash_boom: { value: 0.12, min: 0, max: 0.5, step: 0.01 },      // the same, in a boom
  crash_size: { value: 0.1, min: 0.02, max: 0.4, step: 0.01 },    // fall of a stock with beta 1
  pull: { value: 0.03, min: 0, max: 0.3, step: 0.01 },            // overnight pull back to fair value
};
