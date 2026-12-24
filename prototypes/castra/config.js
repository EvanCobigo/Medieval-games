// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a legion of hundreds, fed by a town you built, fun for a whole match?
// Date: 2026-12-24
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 }, // master volume
  // ---- Start and economy
  start_grain: { value: 220, min: 0, max: 2000, step: 10 }, // grain at the start
  start_wood: { value: 280, min: 0, max: 2000, step: 10 }, // wood at the start
  start_stone: { value: 120, min: 0, max: 2000, step: 10 }, // stone at the start
  start_workers: { value: 10, min: 2, max: 30, step: 1 }, // workers at the start
  start_squads: { value: 1, min: 0, max: 6, step: 1 }, // legionary squads at the start
  gather_rate: { value: 1.0, min: 0.2, max: 4, step: 0.1 }, // units gathered per second, per worker
  carry: { value: 10, min: 2, max: 40, step: 1 }, // units a worker carries
  tree_wood: { value: 110, min: 20, max: 600, step: 10 }, // wood in one tree
  rock_stone: { value: 700, min: 50, max: 4000, step: 50 }, // stone in one outcrop
  wheat_grain: { value: 350, min: 50, max: 3000, step: 50 }, // grain in one wild wheat patch
  farm_slots: { value: 5, min: 1, max: 12, step: 1 }, // workers one farm holds
  pop_forum: { value: 45, min: 10, max: 300, step: 5 }, // people the forum houses
  pop_house: { value: 25, min: 5, max: 100, step: 5 }, // people one house holds
  pop_max: { value: 260, min: 50, max: 400, step: 10 }, // most Romans at once
  // ---- The challenge: warbands
  scout_time: { value: 50, min: 5, max: 300, step: 5 }, // seconds until scouts report the first warband
  wave_first: { value: 100, min: 20, max: 600, step: 5 }, // seconds until the first warband sets out
  wave_gap: { value: 55, min: 15, max: 240, step: 5 }, // seconds between warbands
  wave_base: { value: 6, min: 1, max: 40, step: 1 }, // Gauls in the first warband
  wave_linear: { value: 3.5, min: 0, max: 15, step: 0.5 }, // extra Gauls per warband
  wave_square: { value: 0.5, min: 0, max: 2, step: 0.05 }, // extra Gauls per warband squared
  wave_great: { value: 1.5, min: 1, max: 4, step: 0.1 }, // every fourth warband is this many times bigger, on two roads
  camp_share: { value: 0.15, min: 0, max: 0.4, step: 0.05 }, // each camp burned shrinks warbands by this share
  camp_loot: { value: 400, min: 0, max: 2000, step: 50 }, // grain, wood and stone from a burned camp
  gaul_cap: { value: 220, min: 40, max: 400, step: 10 }, // most Gauls at once
  guard_camp: { value: 9, min: 0, max: 40, step: 1 }, // guards at each camp
  guard_hall: { value: 34, min: 0, max: 80, step: 1 }, // guards at the stronghold at the start
  guard_max: { value: 80, min: 0, max: 120, step: 2 }, // most guards at the stronghold
  guard_gap: { value: 16, min: 4, max: 120, step: 2 }, // seconds per new stronghold guard
  // ---- Fighting
  aggro: { value: 16, min: 4, max: 40, step: 1 }, // how far soldiers notice an enemy
  leash: { value: 22, min: 4, max: 60, step: 1 }, // how far idle soldiers chase
  counter: { value: 2.3, min: 1, max: 5, step: 0.1 }, // damage multiplier when a unit meets the kind it beats
  testudo_speed: { value: 0.5, min: 0.1, max: 1, step: 0.05 }, // testudo speed share
  testudo_arrows: { value: 0.12, min: 0, max: 1, step: 0.02 }, // share of arrow damage a testudo takes
  testudo_damage: { value: 0.6, min: 0.1, max: 1, step: 0.05 }, // testudo attack share
  general_range: { value: 13, min: 4, max: 40, step: 1 }, // reach of the general's banner
  general_bonus: { value: 1.3, min: 1, max: 3, step: 0.05 }, // attack multiplier near the general
  general_heal: { value: 1.5, min: 0, max: 10, step: 0.5 }, // health per second near the general
  forum_dmg: { value: 12, min: 0, max: 60, step: 1 }, // forum arrow damage
  tower_dmg: { value: 14, min: 0, max: 60, step: 1 }, // tower arrow damage
  tower_range: { value: 21, min: 6, max: 50, step: 1 }, // tower and forum range
  tower_cd: { value: 0.8, min: 0.2, max: 5, step: 0.1 }, // seconds between tower arrows
  // ---- Units: health, damage, seconds between blows, reach, speed per second
  worker_hp: { value: 35, min: 5, max: 4000, step: 5 }, // worker health
  worker_dmg: { value: 3, min: 0, max: 200, step: 1 }, // worker damage
  worker_cd: { value: 1.2, min: 0.2, max: 10, step: 0.1 }, // worker seconds between blows
  worker_range: { value: 1.0, min: 0.5, max: 60, step: 0.1 }, // worker reach
  worker_speed: { value: 4.8, min: 1, max: 16, step: 0.1 }, // worker speed
  legion_hp: { value: 95, min: 5, max: 4000, step: 5 }, // legion health
  legion_dmg: { value: 9, min: 0, max: 200, step: 1 }, // legion damage
  legion_cd: { value: 1.0, min: 0.2, max: 10, step: 0.1 }, // legion seconds between blows
  legion_range: { value: 1.1, min: 0.5, max: 60, step: 0.1 }, // legion reach
  legion_speed: { value: 4.5, min: 1, max: 16, step: 0.1 }, // legion speed
  spear_hp: { value: 65, min: 5, max: 4000, step: 5 }, // spear health
  spear_dmg: { value: 7, min: 0, max: 200, step: 1 }, // spear damage
  spear_cd: { value: 1.0, min: 0.2, max: 10, step: 0.1 }, // spear seconds between blows
  spear_range: { value: 1.9, min: 0.5, max: 60, step: 0.1 }, // spear reach
  spear_speed: { value: 4.8, min: 1, max: 16, step: 0.1 }, // spear speed
  archer_hp: { value: 42, min: 5, max: 4000, step: 5 }, // archer health
  archer_dmg: { value: 8, min: 0, max: 200, step: 1 }, // archer damage
  archer_cd: { value: 1.7, min: 0.2, max: 10, step: 0.1 }, // archer seconds between blows
  archer_range: { value: 17, min: 0.5, max: 60, step: 0.1 }, // archer reach
  archer_speed: { value: 4.8, min: 1, max: 16, step: 0.1 }, // archer speed
  cavalry_hp: { value: 120, min: 5, max: 4000, step: 5 }, // cavalry health
  cavalry_dmg: { value: 13, min: 0, max: 200, step: 1 }, // cavalry damage
  cavalry_cd: { value: 1.0, min: 0.2, max: 10, step: 0.1 }, // cavalry seconds between blows
  cavalry_range: { value: 1.4, min: 0.5, max: 60, step: 0.1 }, // cavalry reach
  cavalry_speed: { value: 8.5, min: 1, max: 16, step: 0.1 }, // cavalry speed
  onager_hp: { value: 150, min: 5, max: 4000, step: 5 }, // onager health
  onager_dmg: { value: 42, min: 0, max: 200, step: 1 }, // onager damage
  onager_cd: { value: 5.0, min: 0.2, max: 10, step: 0.1 }, // onager seconds between blows
  onager_range: { value: 27, min: 0.5, max: 60, step: 0.1 }, // onager reach
  onager_speed: { value: 3.2, min: 1, max: 16, step: 0.1 }, // onager speed
  elephant_hp: { value: 1000, min: 5, max: 4000, step: 5 }, // elephant health
  elephant_dmg: { value: 42, min: 0, max: 200, step: 1 }, // elephant damage
  elephant_cd: { value: 1.7, min: 0.2, max: 10, step: 0.1 }, // elephant seconds between blows
  elephant_range: { value: 2.2, min: 0.5, max: 60, step: 0.1 }, // elephant reach
  elephant_speed: { value: 4.0, min: 1, max: 16, step: 0.1 }, // elephant speed
  general_hp: { value: 900, min: 5, max: 4000, step: 5 }, // general health
  general_dmg: { value: 34, min: 0, max: 200, step: 1 }, // general damage
  general_cd: { value: 0.9, min: 0.2, max: 10, step: 0.1 }, // general seconds between blows
  general_range: { value: 1.6, min: 0.5, max: 60, step: 0.1 }, // general reach
  general_speed: { value: 6.5, min: 1, max: 16, step: 0.1 }, // general speed
  gsword_hp: { value: 66, min: 5, max: 4000, step: 5 }, // gsword health
  gsword_dmg: { value: 8, min: 0, max: 200, step: 1 }, // gsword damage
  gsword_cd: { value: 1.0, min: 0.2, max: 10, step: 0.1 }, // gsword seconds between blows
  gsword_range: { value: 1.1, min: 0.5, max: 60, step: 0.1 }, // gsword reach
  gsword_speed: { value: 4.8, min: 1, max: 16, step: 0.1 }, // gsword speed
  gspear_hp: { value: 58, min: 5, max: 4000, step: 5 }, // gspear health
  gspear_dmg: { value: 7, min: 0, max: 200, step: 1 }, // gspear damage
  gspear_cd: { value: 1.0, min: 0.2, max: 10, step: 0.1 }, // gspear seconds between blows
  gspear_range: { value: 1.9, min: 0.5, max: 60, step: 0.1 }, // gspear reach
  gspear_speed: { value: 4.7, min: 1, max: 16, step: 0.1 }, // gspear speed
  garcher_hp: { value: 36, min: 5, max: 4000, step: 5 }, // garcher health
  garcher_dmg: { value: 7, min: 0, max: 200, step: 1 }, // garcher damage
  garcher_cd: { value: 1.8, min: 0.2, max: 10, step: 0.1 }, // garcher seconds between blows
  garcher_range: { value: 16, min: 0.5, max: 60, step: 0.1 }, // garcher reach
  garcher_speed: { value: 4.7, min: 1, max: 16, step: 0.1 }, // garcher speed
  gcav_hp: { value: 100, min: 5, max: 4000, step: 5 }, // gcav health
  gcav_dmg: { value: 12, min: 0, max: 200, step: 1 }, // gcav damage
  gcav_cd: { value: 1.0, min: 0.2, max: 10, step: 0.1 }, // gcav seconds between blows
  gcav_range: { value: 1.4, min: 0.5, max: 60, step: 0.1 }, // gcav reach
  gcav_speed: { value: 8.0, min: 1, max: 16, step: 0.1 }, // gcav speed
  ram_hp: { value: 420, min: 5, max: 4000, step: 5 }, // ram health
  ram_dmg: { value: 60, min: 0, max: 200, step: 1 }, // ram damage
  ram_cd: { value: 2.5, min: 0.2, max: 10, step: 0.1 }, // ram seconds between blows
  ram_range: { value: 1.4, min: 0.5, max: 60, step: 0.1 }, // ram reach
  ram_speed: { value: 3.1, min: 1, max: 16, step: 0.1 }, // ram speed
  chief_hp: { value: 700, min: 5, max: 4000, step: 5 }, // chief health
  chief_dmg: { value: 30, min: 0, max: 200, step: 1 }, // chief damage
  chief_cd: { value: 1.1, min: 0.2, max: 10, step: 0.1 }, // chief seconds between blows
  chief_range: { value: 1.6, min: 0.5, max: 60, step: 0.1 }, // chief reach
  chief_speed: { value: 5.0, min: 1, max: 16, step: 0.1 }, // chief speed
  // ---- Training: squad size, grain, wood, stone, seconds
  worker_squad: { value: 1, min: 1, max: 30, step: 1 }, // worker per squad
  worker_grain: { value: 40, min: 0, max: 1000, step: 10 }, // worker grain
  worker_wood: { value: 0, min: 0, max: 1000, step: 10 }, // worker wood
  worker_stone: { value: 0, min: 0, max: 1000, step: 10 }, // worker stone
  worker_train: { value: 5, min: 1, max: 120, step: 1 }, // worker training seconds
  legion_squad: { value: 10, min: 1, max: 30, step: 1 }, // legion per squad
  legion_grain: { value: 110, min: 0, max: 1000, step: 10 }, // legion grain
  legion_wood: { value: 30, min: 0, max: 1000, step: 10 }, // legion wood
  legion_stone: { value: 50, min: 0, max: 1000, step: 10 }, // legion stone
  legion_train: { value: 16, min: 1, max: 120, step: 1 }, // legion training seconds
  spear_squad: { value: 10, min: 1, max: 30, step: 1 }, // spear per squad
  spear_grain: { value: 80, min: 0, max: 1000, step: 10 }, // spear grain
  spear_wood: { value: 60, min: 0, max: 1000, step: 10 }, // spear wood
  spear_stone: { value: 0, min: 0, max: 1000, step: 10 }, // spear stone
  spear_train: { value: 12, min: 1, max: 120, step: 1 }, // spear training seconds
  archer_squad: { value: 10, min: 1, max: 30, step: 1 }, // archer per squad
  archer_grain: { value: 60, min: 0, max: 1000, step: 10 }, // archer grain
  archer_wood: { value: 90, min: 0, max: 1000, step: 10 }, // archer wood
  archer_stone: { value: 0, min: 0, max: 1000, step: 10 }, // archer stone
  archer_train: { value: 13, min: 1, max: 120, step: 1 }, // archer training seconds
  cavalry_squad: { value: 6, min: 1, max: 30, step: 1 }, // cavalry per squad
  cavalry_grain: { value: 150, min: 0, max: 1000, step: 10 }, // cavalry grain
  cavalry_wood: { value: 40, min: 0, max: 1000, step: 10 }, // cavalry wood
  cavalry_stone: { value: 0, min: 0, max: 1000, step: 10 }, // cavalry stone
  cavalry_train: { value: 14, min: 1, max: 120, step: 1 }, // cavalry training seconds
  onager_squad: { value: 1, min: 1, max: 30, step: 1 }, // onager per squad
  onager_grain: { value: 0, min: 0, max: 1000, step: 10 }, // onager grain
  onager_wood: { value: 160, min: 0, max: 1000, step: 10 }, // onager wood
  onager_stone: { value: 90, min: 0, max: 1000, step: 10 }, // onager stone
  onager_train: { value: 18, min: 1, max: 120, step: 1 }, // onager training seconds
  elephant_squad: { value: 1, min: 1, max: 30, step: 1 }, // elephant per squad
  elephant_grain: { value: 260, min: 0, max: 1000, step: 10 }, // elephant grain
  elephant_wood: { value: 0, min: 0, max: 1000, step: 10 }, // elephant wood
  elephant_stone: { value: 40, min: 0, max: 1000, step: 10 }, // elephant stone
  elephant_train: { value: 24, min: 1, max: 120, step: 1 }, // elephant training seconds
  general_squad: { value: 1, min: 1, max: 30, step: 1 }, // general per squad
  general_grain: { value: 200, min: 0, max: 1000, step: 10 }, // general grain
  general_wood: { value: 0, min: 0, max: 1000, step: 10 }, // general wood
  general_stone: { value: 100, min: 0, max: 1000, step: 10 }, // general stone
  general_train: { value: 25, min: 1, max: 120, step: 1 }, // general training seconds
  // ---- Buildings: wood, stone, health, worker-seconds to build
  forum_bwood: { value: 0, min: 0, max: 1000, step: 10 }, // forum wood
  forum_bstone: { value: 0, min: 0, max: 1000, step: 1 }, // forum stone
  forum_bhp: { value: 4200, min: 50, max: 20000, step: 50 }, // forum health
  forum_btime: { value: 1, min: 1, max: 300, step: 1 }, // forum worker-seconds
  farm_bwood: { value: 60, min: 0, max: 1000, step: 10 }, // farm wood
  farm_bstone: { value: 0, min: 0, max: 1000, step: 1 }, // farm stone
  farm_bhp: { value: 300, min: 50, max: 20000, step: 50 }, // farm health
  farm_btime: { value: 12, min: 1, max: 300, step: 1 }, // farm worker-seconds
  house_bwood: { value: 60, min: 0, max: 1000, step: 10 }, // house wood
  house_bstone: { value: 0, min: 0, max: 1000, step: 1 }, // house stone
  house_bhp: { value: 450, min: 50, max: 20000, step: 50 }, // house health
  house_btime: { value: 14, min: 1, max: 300, step: 1 }, // house worker-seconds
  store_bwood: { value: 70, min: 0, max: 1000, step: 10 }, // store wood
  store_bstone: { value: 0, min: 0, max: 1000, step: 1 }, // store stone
  store_bhp: { value: 500, min: 50, max: 20000, step: 50 }, // store health
  store_btime: { value: 14, min: 1, max: 300, step: 1 }, // store worker-seconds
  barracks_bwood: { value: 150, min: 0, max: 1000, step: 10 }, // barracks wood
  barracks_bstone: { value: 0, min: 0, max: 1000, step: 1 }, // barracks stone
  barracks_bhp: { value: 1100, min: 50, max: 20000, step: 50 }, // barracks health
  barracks_btime: { value: 32, min: 1, max: 300, step: 1 }, // barracks worker-seconds
  stable_bwood: { value: 150, min: 0, max: 1000, step: 10 }, // stable wood
  stable_bstone: { value: 60, min: 0, max: 1000, step: 1 }, // stable stone
  stable_bhp: { value: 1000, min: 50, max: 20000, step: 50 }, // stable health
  stable_btime: { value: 34, min: 1, max: 300, step: 1 }, // stable worker-seconds
  workshop_bwood: { value: 200, min: 0, max: 1000, step: 10 }, // workshop wood
  workshop_bstone: { value: 120, min: 0, max: 1000, step: 1 }, // workshop stone
  workshop_bhp: { value: 1000, min: 50, max: 20000, step: 50 }, // workshop health
  workshop_btime: { value: 40, min: 1, max: 300, step: 1 }, // workshop worker-seconds
  tower_bwood: { value: 40, min: 0, max: 1000, step: 10 }, // tower wood
  tower_bstone: { value: 90, min: 0, max: 1000, step: 1 }, // tower stone
  tower_bhp: { value: 900, min: 50, max: 20000, step: 50 }, // tower health
  tower_btime: { value: 26, min: 1, max: 300, step: 1 }, // tower worker-seconds
  wall_bwood: { value: 0, min: 0, max: 1000, step: 10 }, // wall wood
  wall_bstone: { value: 6, min: 0, max: 1000, step: 1 }, // wall stone
  wall_bhp: { value: 520, min: 50, max: 20000, step: 50 }, // wall health
  wall_btime: { value: 3, min: 1, max: 300, step: 1 }, // wall worker-seconds
  gate_bwood: { value: 0, min: 0, max: 1000, step: 10 }, // gate wood
  gate_bstone: { value: 6, min: 0, max: 1000, step: 1 }, // gate stone
  gate_bhp: { value: 650, min: 50, max: 20000, step: 50 }, // gate health
  gate_btime: { value: 3, min: 1, max: 300, step: 1 }, // gate worker-seconds
  hall_bhp: { value: 5500, min: 50, max: 20000, step: 50 }, // Gallic hall health
  camp_bhp: { value: 1500, min: 50, max: 20000, step: 50 }, // Gallic camp health
  hut_bhp: { value: 450, min: 50, max: 20000, step: 50 }, // Gallic hut health
  gtower_bhp: { value: 700, min: 50, max: 20000, step: 50 }, // Gallic gtower health
  palisade_bhp: { value: 420, min: 50, max: 20000, step: 50 }, // Gallic palisade health
  // ---- Camera
  pan_speed: { value: 1.0, min: 0.2, max: 4, step: 0.1 }, // pan speed
  edge_pan: { value: 1, min: 0, max: 1, step: 1 }, // 1: the pointer at the window edge pans
};
