// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is luring shadow enemies into your own light pools, then fighting them with a lantern and sword, fun on its own?
// Date: 2026-12-06
// Every tuning value lives here. Distances are world units (one tile = TILE), times are seconds.
#pragma once

namespace cfg {
// --- World ---
constexpr int   GRID          = 21;    // tiles per side of the map grid
constexpr float TILE          = 1.6f;  // tile width
constexpr float ISLAND_R      = 9.0f;  // island radius, in tiles (edge is wobbled)
constexpr float BRAZIER_RING  = 7.0f;  // distance of the 3 braziers from the Hearth

// --- The night ---
constexpr float NIGHT_LEN          = 150.0f; // survive this long and dawn comes
constexpr float CREEPER_EVERY_START = 4.0f;  // seconds between creepers at dusk
constexpr float CREEPER_EVERY_END   = 1.3f;  // ...and just before dawn
constexpr float PAIR_CHANCE_AFTER   = 60.0f; // after this, creepers can come in pairs
constexpr float PAIR_CHANCE         = 0.35f;
constexpr float BRUTE_TIMES[]       = {30.0f, 65.0f, 92.0f, 112.0f, 130.0f};

// --- Wardkeeper (player) ---
constexpr float MOVE_SPEED        = 5.4f;
constexpr float RAISED_SPEED_MUL  = 0.55f; // walking with the lantern held high
constexpr float SWING_SLOW_MUL    = 0.35f;
constexpr float ROLL_TIME         = 0.32f;
constexpr float ROLL_SPEED        = 12.5f;
constexpr float ROLL_CD           = 0.55f;
constexpr float SWING_TIME        = 0.24f;
constexpr float SWING_CD          = 0.30f;
constexpr float SWING_RANGE       = 2.2f;
constexpr float SWING_ARC_DEG     = 140.0f;
constexpr float SWING_DMG         = 1.5f;
constexpr float SWING_KNOCK       = 7.0f;
constexpr float AUTOAIM_RANGE     = 3.2f;  // a swing turns toward the nearest Unlit this close
constexpr float HITSTOP           = 0.05f;

// --- Lantern: the Wardkeeper's light AND health ---
constexpr float LANTERN_MAX         = 100.0f;
constexpr float LANTERN_R           = 2.4f;  // reveal radius: Unlit inside it can be cut
constexpr float LANTERN_RAISED_MUL  = 1.7f;
constexpr float LANTERN_PER_MOTE_R  = 0.3f;  // each carried mote makes the lantern brighter
constexpr float LANTERN_REFILL_HEARTH  = 22.0f; // per second, standing in the Hearth's light
constexpr float LANTERN_REFILL_BRAZIER = 6.0f;
constexpr float RESPAWN_TIME        = 3.0f;
constexpr float RESPAWN_LANTERN     = 60.0f;
constexpr float SNUFF_HEARTH_COST   = 10.0f; // the Hearth relights you, at a price
constexpr int   MAX_MOTES           = 5;
constexpr float MOTE_PICKUP_R       = 1.3f;
constexpr float MOTE_MAGNET_R       = 2.8f;

// --- The Great Hearth ---
constexpr float HEARTH_MAX     = 100.0f;
constexpr float HEARTH_START   = 80.0f;
constexpr float HEARTH_DECAY   = 0.12f;  // per second, always
constexpr float HEARTH_R_MIN   = 2.6f;   // light radius at 0..MAX
constexpr float HEARTH_R_MAX   = 5.6f;
constexpr float HEARTH_BURN    = 1.0f;   // damage per second to Unlit in its light
constexpr float HEARTH_DEPOSIT_R = 2.6f;
constexpr float MOTE_HEARTH    = 5.0f;   // light per mote delivered

// --- Braziers ---
constexpr float BRAZIER_R      = 4.4f;   // light radius at full fuel
constexpr float BRAZIER_MIN_R  = 0.35f;  // fraction of radius left at near-empty fuel
constexpr float BRAZIER_DECAY  = 0.0035f;// fuel per second
constexpr float BRAZIER_BURN   = 0.7f;
constexpr float BRAZIER_FEED_R = 1.7f;
constexpr float MOTE_BRAZIER   = 0.25f;  // fuel per mote

// --- Unlit: creeper (fast, snuffs fires) ---
constexpr float CREEPER_SPEED     = 4.6f;
constexpr float CREEPER_HP        = 2.5f;
constexpr float CREEPER_SAP_BRAZIER = 0.10f;
constexpr float CREEPER_SAP_HEARTH  = 2.5f;
constexpr float CREEPER_SAP_LANTERN = 14.0f;
constexpr float CREEPER_AGGRO       = 5.0f;  // drawn to the lantern this close...
constexpr float CREEPER_AGGRO_RAISED = 11.0f; // ...or this close when it is held high
constexpr int   CREEPER_MOTES       = 1;

// --- Unlit: brute (slow, shrouds light, slams) ---
constexpr float BRUTE_SPEED       = 2.0f;
constexpr float BRUTE_HP          = 11.0f;
constexpr float BRUTE_SHROUD      = 2.0f;  // light must reach this far past it to reveal it
constexpr float BRUTE_AGGRO       = 8.0f;
constexpr float BRUTE_WINDUP      = 0.8f;
constexpr float BRUTE_SLAM_R      = 2.3f;
constexpr float BRUTE_SLAM_CD     = 1.8f;
constexpr float BRUTE_SLAM_LANTERN = 30.0f;
constexpr float BRUTE_SLAM_BRAZIER = 0.35f;
constexpr float BRUTE_SLAM_HEARTH  = 8.0f;
constexpr int   BRUTE_MOTES        = 3;

// --- Rise from the void ---
constexpr float RISE_TIME = 1.0f;
}
