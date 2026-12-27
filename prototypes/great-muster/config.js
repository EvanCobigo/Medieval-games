// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 7, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- Scale and pace
  army_scale: { value: 1, min: 0.3, max: 2, step: 0.1 }, // soldiers in every regiment, times this: lower it if the game runs slowly
  lethality: { value: 0.7, min: 0.2, max: 2, step: 0.05 }, // all damage, times this: lower makes longer battles
  unit_size: { value: 1.2, min: 1, max: 1.8, step: 0.05 }, // drawn size of a soldier against the land
  player_regiments: { value: 14, min: 4, max: 20, step: 1 }, // most regiments you can field
  enemy_regiments: { value: 24, min: 4, max: 30, step: 1 }, // most regiments the rival can field

  // ---- The rival's plan
  first_host: { value: 300, min: 60, max: 600, step: 10 }, // seconds until the first host marches
  host_gap: { value: 165, min: 60, max: 400, step: 5 }, // seconds from the first host to the second
  host_gap_shrink: { value: 20, min: 0, max: 60, step: 5 }, // seconds taken off each later gap
  host_gap_least: { value: 95, min: 40, max: 300, step: 5 }, // shortest gap between hosts, seconds
  host_warning: { value: 35, min: 5, max: 90, step: 5 }, // seconds of warning before a host marches
  host_size: { value: 7, min: 2, max: 20, step: 1 }, // regiments in the first host
  host_growth: { value: 3, min: 0, max: 8, step: 1 }, // regiments added to each later host
  host_village_loss: { value: 1, min: 0, max: 4, step: 1 }, // regiments a host loses for each eastern village you hold
  raid_first: { value: 85, min: 20, max: 400, step: 5 }, // seconds until the first raid on a village
  raid_gap: { value: 70, min: 20, max: 300, step: 5 }, // seconds between raids

  // ---- Coin
  start_coin: { value: 240, min: 0, max: 2000, step: 20 }, // coin at the start
  castle_income: { value: 2, min: 0, max: 10, step: 0.1 }, // coin a second from your castle
  village_income: { value: 0.8, min: 0, max: 5, step: 0.1 }, // coin a second from each village
  refit_cost: { value: 0.6, min: 0, max: 2, step: 0.1 }, // price of a replacement soldier against a new one
  refit_rate: { value: 1.4, min: 0.2, max: 10, step: 0.2 }, // replacement soldiers a second, near your castle or a village you hold
  capture_time: { value: 11, min: 2, max: 60, step: 1 }, // seconds to take an undefended village

  // ---- Morale and tiredness
  death_shock: { value: 85, min: 10, max: 200, step: 5 }, // morale lost if the whole regiment fell
  break_at: { value: 12, min: 0, max: 50, step: 1 }, // morale below this: the regiment runs
  rally_at: { value: 42, min: 10, max: 90, step: 1 }, // morale above this, with no enemy near: it rallies
  morale_regain: { value: 3, min: 0, max: 20, step: 0.5 }, // morale a second out of combat
  rout_spread: { value: 9, min: 0, max: 40, step: 1 }, // morale friends lose when a regiment near them breaks
  flank_bonus: { value: 1.35, min: 1, max: 3, step: 0.05 }, // damage from the side, times this
  rear_bonus: { value: 1.8, min: 1, max: 4, step: 0.05 }, // damage from behind, times this
  height_bonus: { value: 0.05, min: 0, max: 0.2, step: 0.01 }, // damage gained for each metre above the target
  tire_fight: { value: 1.2, min: 0, max: 10, step: 0.1 }, // tiredness a second in combat (100 is spent)
  tire_march: { value: 0.22, min: 0, max: 5, step: 0.02 }, // tiredness a second on the march
  tire_charge: { value: 3, min: 0, max: 20, step: 0.5 }, // tiredness a second at the charge
  rest: { value: 2.6, min: 0, max: 20, step: 0.2 }, // tiredness lost a second at rest

  // ---- Ranks and the charge
  ranks_close: { value: 1.5, min: 1, max: 4, step: 0.1 }, // metres between soldiers in close ranks
  ranks_open: { value: 2.8, min: 1.5, max: 6, step: 0.1 }, // metres between soldiers in open ranks
  charge_speed: { value: 1.5, min: 1, max: 3, step: 0.05 }, // speed at the charge, times this
  charge_damage: { value: 55, min: 0, max: 300, step: 5 }, // damage of a horse striking a soldier at the charge
  brace_damage: { value: 75, min: 0, max: 300, step: 5 }, // damage a charging horse takes from a spear in close ranks
  spear_vs_knight: { value: 3, min: 1, max: 6, step: 0.1 }, // spear damage against knights, times this
  knight_vs_spear: { value: 0.7, min: 0.2, max: 2, step: 0.05 }, // knight damage against spearmen, times this
  wade_speed: { value: 0.28, min: 0.1, max: 1, step: 0.02 }, // speed in the river away from a bridge or ford, times this
  wood_speed: { value: 0.75, min: 0.2, max: 1, step: 0.05 }, // speed in woods, times this (knights lose twice as much)

  // ---- Castles
  castle_hp: { value: 20000, min: 1000, max: 60000, step: 500 }, // strength of a castle
  castle_mend: { value: 40, min: 0, max: 400, step: 5 }, // strength mended a second when nobody attacks
  castle_arrow: { value: 26, min: 0, max: 200, step: 2 }, // damage of an arrow from the walls
  castle_range: { value: 85, min: 20, max: 200, step: 5 }, // reach of the archers on the walls, metres
  fire_on_castle: { value: 150, min: 0, max: 1000, step: 10 }, // damage a fireball does to a castle
  fire_radius: { value: 3.2, min: 1, max: 10, step: 0.2 }, // radius of a fireball burst, metres

  // ---- The regiments: soldiers, health, armour (share stopped), damage, seconds a blow or shot,
  // reach and range in metres, speed in metres a second, price in coin, seconds to raise

  spear_men: { value: 80, min: 4, max: 200, step: 2 }, // soldiers
  spear_hp: { value: 70, min: 10, max: 600, step: 5 }, // health each
  spear_armor: { value: 0.15, min: 0, max: 0.95, step: 0.05 }, // share of a blow or arrow stopped
  spear_damage: { value: 13, min: 1, max: 200, step: 1 }, // damage a blow or shot
  spear_cooldown: { value: 1.5, min: 0.4, max: 20, step: 0.1 }, // seconds a blow or shot
  spear_reach: { value: 2.9, min: 1, max: 6, step: 0.1 }, // metres, hand to hand
  spear_range: { value: 0, min: 0, max: 200, step: 5 }, // metres, shooting; 0 for none
  spear_speed: { value: 4.4, min: 1, max: 20, step: 0.1 }, // metres a second
  spear_cost: { value: 80, min: 0, max: 1000, step: 10 }, // coin
  spear_train: { value: 12, min: 1, max: 90, step: 1 }, // seconds to raise

  archer_men: { value: 60, min: 4, max: 200, step: 2 }, // soldiers
  archer_hp: { value: 45, min: 10, max: 600, step: 5 }, // health each
  archer_armor: { value: 0.05, min: 0, max: 0.95, step: 0.05 }, // share of a blow or arrow stopped
  archer_damage: { value: 22, min: 1, max: 200, step: 1 }, // damage a blow or shot
  archer_cooldown: { value: 4, min: 0.4, max: 20, step: 0.1 }, // seconds a blow or shot
  archer_reach: { value: 1.8, min: 1, max: 6, step: 0.1 }, // metres, hand to hand
  archer_range: { value: 95, min: 0, max: 200, step: 5 }, // metres, shooting; 0 for none
  archer_speed: { value: 4.8, min: 1, max: 20, step: 0.1 }, // metres a second
  archer_cost: { value: 110, min: 0, max: 1000, step: 10 }, // coin
  archer_train: { value: 13, min: 1, max: 90, step: 1 }, // seconds to raise

  knight_men: { value: 40, min: 4, max: 200, step: 2 }, // soldiers
  knight_hp: { value: 190, min: 10, max: 600, step: 5 }, // health each
  knight_armor: { value: 0.5, min: 0, max: 0.95, step: 0.05 }, // share of a blow or arrow stopped
  knight_damage: { value: 34, min: 1, max: 200, step: 1 }, // damage a blow or shot
  knight_cooldown: { value: 1.4, min: 0.4, max: 20, step: 0.1 }, // seconds a blow or shot
  knight_reach: { value: 2.8, min: 1, max: 6, step: 0.1 }, // metres, hand to hand
  knight_range: { value: 0, min: 0, max: 200, step: 5 }, // metres, shooting; 0 for none
  knight_speed: { value: 9.5, min: 1, max: 20, step: 0.1 }, // metres a second
  knight_cost: { value: 170, min: 0, max: 1000, step: 10 }, // coin
  knight_train: { value: 18, min: 1, max: 90, step: 1 }, // seconds to raise

  mage_men: { value: 12, min: 4, max: 200, step: 2 }, // soldiers
  mage_hp: { value: 45, min: 10, max: 600, step: 5 }, // health each
  mage_armor: { value: 0, min: 0, max: 0.95, step: 0.05 }, // share of a blow or arrow stopped
  mage_damage: { value: 26, min: 1, max: 200, step: 1 }, // damage a blow or shot
  mage_cooldown: { value: 10, min: 0.4, max: 20, step: 0.1 }, // seconds a blow or shot
  mage_reach: { value: 1.8, min: 1, max: 6, step: 0.1 }, // metres, hand to hand
  mage_range: { value: 75, min: 0, max: 200, step: 5 }, // metres, shooting; 0 for none
  mage_speed: { value: 4.2, min: 1, max: 20, step: 0.1 }, // metres a second
  mage_cost: { value: 200, min: 0, max: 1000, step: 10 }, // coin
  mage_train: { value: 20, min: 1, max: 90, step: 1 }, // seconds to raise

  brigand_men: { value: 36, min: 4, max: 200, step: 2 }, // soldiers
  brigand_hp: { value: 45, min: 10, max: 600, step: 5 }, // health each
  brigand_armor: { value: 0.05, min: 0, max: 0.95, step: 0.05 }, // share of a blow or arrow stopped
  brigand_damage: { value: 11, min: 1, max: 200, step: 1 }, // damage a blow or shot
  brigand_cooldown: { value: 1.6, min: 0.4, max: 20, step: 0.1 }, // seconds a blow or shot
  brigand_reach: { value: 2, min: 1, max: 6, step: 0.1 }, // metres, hand to hand
  brigand_range: { value: 0, min: 0, max: 200, step: 5 }, // metres, shooting; 0 for none
  brigand_speed: { value: 4.6, min: 1, max: 20, step: 0.1 }, // metres a second
  brigand_cost: { value: 40, min: 0, max: 1000, step: 10 }, // coin
  brigand_train: { value: 10, min: 1, max: 90, step: 1 }, // seconds to raise
};
