// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is luring shadow enemies into your own light pools, then fighting them with a lantern and sword, fun on its own?
// Date: 2026-12-06
//
// Hearthward spike: one night on a floating island. Light is the only resource:
// the Unlit can only be cut where light falls, braziers and the Hearth burn them,
// and the Wardkeeper's lantern is both his light and his health.
//
// Flags: --sim [runs]          headless balance check with an autopilot, prints outcomes
//        --shot <sec> <file>   autopilot to <sec>, save one screenshot, exit
#include "raylib.h"
#include "rlgl.h"
#include "raymath.h"
#include "config.h"
#include <vector>
#include <algorithm>
#include <random>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>

// ---------------------------------------------------------------- utils
static std::mt19937 rng(1234);
static float frand(float a, float b) { return std::uniform_real_distribution<float>(a, b)(rng); }
static Color E(Color c) { c.a = 200; return c; }  // alpha 200 = emissive in our shader
static Color mixC(Color a, Color b, float t) {
    t = Clamp(t, 0, 1);
    return {(unsigned char)(a.r + (b.r - a.r) * t), (unsigned char)(a.g + (b.g - a.g) * t),
            (unsigned char)(a.b + (b.b - a.b) * t), a.a};
}
static float flatDist(Vector3 a, Vector3 b) { return sqrtf((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z)); }
static Vector3 flatDir(Vector3 from, Vector3 to) {
    Vector3 d = {to.x - from.x, 0, to.z - from.z};
    float l = sqrtf(d.x * d.x + d.z * d.z);
    return l > 1e-4f ? Vector3{d.x / l, 0, d.z / l} : Vector3{0, 0, 0};
}
static float angleWrap(float a) { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }

// ---------------------------------------------------------------- world
struct Tile { bool on = false, path = false, edge = false; float h = 0, depth = 0; Color top{}; bool flower = false; };
enum PropKind { PINE, ROCK, COTTAGE, MENHIR };
struct Prop { PropKind k; Vector3 p; float s, rot, r; };
struct Chunk { Vector3 p; float s, rot, spin; };
struct Brazier { Vector3 p; float fuel = 1, feedT = 0, sapped = 0; };
enum UKind { CREEPER, BRUTE };
struct Unlit {
    UKind k; Vector3 p, vel{}, face{0, 0, 1};
    float hp, rise = cfg::RISE_TIME, flash = 0, anim = 0, windup = 0, slamCD = 0, lit = 0, baseY = 0;
    int lastSwing = -1; bool dead = false;
};
struct Mote { Vector3 p; float t; };
struct Particle { Vector3 p, v; float life, max, size, grav; Color c; };
enum State { PLAY, WON, LOST };

struct Input { Vector2 move{}; bool swing = false, roll = false, raise = false; };

struct Game {
    Tile grid[cfg::GRID][cfg::GRID];
    std::vector<Prop> props; std::vector<Chunk> chunks; std::vector<Vector3> edges, stars;
    Brazier braz[3];
    std::vector<Unlit> unlit; std::vector<Mote> motes; std::vector<Particle> parts;
    float hearth = cfg::HEARTH_START, time = 0, spawnT = 2.0f, hitstop = 0, shake = 0, depositT = 0;
    int bruteIdx = 0, swingId = 0, kills = 0, delivered = 0, snuffs = 0;
    State state = PLAY;
    // player
    Vector3 pp{0, 0, 2.4f}, pvel{}; float yaw = PI, lantern = cfg::LANTERN_MAX, swingT = 0, swingCD = 0,
        rollT = 0, rollCD = 0, deadT = 0, hurtT = 0, walk = 0; Vector3 rollDir{}; bool raised = false; int carry = 0;
    // camera
    float camYaw = 0, camYawT = 0, camDist = 23; Vector3 camFocus{0, 0, 2};
} G;

static Vector3 tileCenter(int gx, int gz) { float o = (cfg::GRID - 1) * 0.5f; return {(gx - o) * cfg::TILE, 0, (gz - o) * cfg::TILE}; }
static Tile* tileAt(float x, float z) {
    float o = (cfg::GRID - 1) * 0.5f;
    int gx = (int)floorf(x / cfg::TILE + o + 0.5f), gz = (int)floorf(z / cfg::TILE + o + 0.5f);
    if (gx < 0 || gz < 0 || gx >= cfg::GRID || gz >= cfg::GRID) return nullptr;
    return G.grid[gx][gz].on ? &G.grid[gx][gz] : nullptr;
}
static float groundY(float x, float z) { Tile* t = tileAt(x, z); return t ? t->h : 0; }
static float segDist(Vector3 p, Vector3 a, Vector3 b) {
    Vector3 ab = {b.x - a.x, 0, b.z - a.z}; float t = Clamp(((p.x - a.x) * ab.x + (p.z - a.z) * ab.z) / (ab.x * ab.x + ab.z * ab.z), 0, 1);
    return flatDist(p, {a.x + ab.x * t, 0, a.z + ab.z * t});
}

static float hearthR() { return Lerp(cfg::HEARTH_R_MIN, cfg::HEARTH_R_MAX, G.hearth / cfg::HEARTH_MAX); }
static float brazierR(const Brazier& b) { return b.fuel <= 0 ? 0 : cfg::BRAZIER_R * (cfg::BRAZIER_MIN_R + (1 - cfg::BRAZIER_MIN_R) * b.fuel); }
static float lanternR() {
    if (G.deadT > 0) return 0;
    return (cfg::LANTERN_R + G.carry * cfg::LANTERN_PER_MOTE_R) * (G.raised ? cfg::LANTERN_RAISED_MUL : 1) * (0.6f + 0.4f * G.lantern / cfg::LANTERN_MAX);
}

static void buildWorld() {
    rng.seed(7);  // the island is always the same
    for (int x = 0; x < cfg::GRID; x++) for (int z = 0; z < cfg::GRID; z++) {
        Tile& t = G.grid[x][z]; Vector3 c = tileCenter(x, z);
        float d = sqrtf(c.x * c.x + c.z * c.z) / cfg::TILE, a = atan2f(c.z, c.x);
        float rad = cfg::ISLAND_R + 1.0f * sinf(3 * a + 0.7f) + 0.6f * sinf(5 * a + 2.1f) + 0.35f * sinf(9 * a);
        t = Tile{}; t.on = d < rad;
        unsigned hsh = (unsigned)(x * 73856093u ^ z * 19349663u);
        t.h = d < 2.2f ? 0.0f : (hsh % 3) * 0.07f;
        t.depth = 1.2f + Clamp(1 - d / rad, 0, 1) * 4.5f + (hsh % 5) * 0.25f;
        Color greens[3] = {{58, 92, 48, 255}, {68, 104, 52, 255}, {50, 84, 46, 255}};
        t.top = greens[hsh % 3];
        t.flower = (hsh % 9) == 0;
    }
    for (int i = 0; i < 3; i++) {
        float a = (90 + 120 * i) * DEG2RAD;
        G.braz[i].p = {cosf(a) * cfg::BRAZIER_RING, 0, sinf(a) * cfg::BRAZIER_RING};
    }
    for (int x = 0; x < cfg::GRID; x++) for (int z = 0; z < cfg::GRID; z++) {
        Tile& t = G.grid[x][z]; if (!t.on) continue; Vector3 c = tileCenter(x, z);
        for (auto& b : G.braz) if (segDist(c, {0, 0, 0}, b.p) < cfg::TILE * 0.55f) { t.path = true; t.h = 0; t.top = {118, 94, 64, 255}; t.flower = false; }
        if (flatDist(c, G.braz[0].p) < 1.5f || flatDist(c, G.braz[1].p) < 1.5f || flatDist(c, G.braz[2].p) < 1.5f) t.h = 0;
        int nb[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        for (auto& n : nb) { int ax = x + n[0], az = z + n[1]; if (ax < 0 || az < 0 || ax >= cfg::GRID || az >= cfg::GRID || !G.grid[ax][az].on) t.edge = true; }
        if (t.edge) { t.depth *= 0.5f; G.edges.push_back(c); }
    }
    // standing stones around the Hearth
    for (int i = 0; i < 6; i++) { float a = (i * 60 + 30) * DEG2RAD; G.props.push_back({MENHIR, {cosf(a) * 2.9f, 0, sinf(a) * 2.9f}, 1, a, 0.35f}); }
    // cottages between the braziers
    float ca[3] = {150, 30, 270};
    for (float a : ca) { a *= DEG2RAD; Vector3 p = {cosf(a) * 5.2f, 0, sinf(a) * 5.2f}; G.props.push_back({COTTAGE, p, 1, -a + PI / 2, 1.25f}); }
    // pines and rocks
    for (int x = 0; x < cfg::GRID; x++) for (int z = 0; z < cfg::GRID; z++) {
        Tile& t = G.grid[x][z]; if (!t.on || t.path) continue; Vector3 c = tileCenter(x, z);
        float d = sqrtf(c.x * c.x + c.z * c.z);
        bool nearB = false; for (auto& b : G.braz) if (flatDist(c, b.p) < 2.6f) nearB = true;
        bool nearC = false; for (auto& p : G.props) if (p.k == COTTAGE && flatDist(c, p.p) < 2.4f) nearC = true;
        if (nearB || nearC || d < 3.8f) continue;
        Vector3 p = {c.x + frand(-0.4f, 0.4f), t.h, c.z + frand(-0.4f, 0.4f)};
        float r = frand(0, 1);
        if ((d > 11.0f || t.edge) && r < 0.5f) G.props.push_back({PINE, p, frand(0.65f, 1.05f), frand(0, 6.28f), 0.4f});
        else if (r < 0.08f) G.props.push_back({ROCK, p, frand(0.6f, 1.1f), frand(0, 6.28f), 0.45f});
    }
    // fragments of the world already lost, drifting in the void
    for (int i = 0; i < 40; i++) {
        float a = frand(0, 6.28f), d = frand(20, 48);
        G.chunks.push_back({{cosf(a) * d, frand(-22, -3), sinf(a) * d}, frand(0.5f, 2.6f), frand(0, 360), frand(-12, 12)});
    }
    for (int i = 0; i < 160; i++) {
        float a = frand(0, 6.28f), d = frand(45, 90);
        G.stars.push_back({cosf(a) * d, frand(-40, 25), sinf(a) * d});
    }
}

static void resetGame(unsigned seed) {
    Game fresh; G.unlit.clear(); G.motes.clear(); G.parts.clear();
    G.hearth = fresh.hearth; G.time = 0; G.spawnT = 2; G.hitstop = 0; G.shake = 0; G.depositT = 0;
    G.bruteIdx = 0; G.swingId = 0; G.kills = 0; G.delivered = 0; G.snuffs = 0; G.state = PLAY;
    G.pp = fresh.pp; G.pvel = {}; G.yaw = PI; G.lantern = cfg::LANTERN_MAX; G.swingT = G.swingCD = G.rollT = G.rollCD = G.deadT = G.hurtT = 0;
    G.raised = false; G.carry = 0;
    for (auto& b : G.braz) { b.fuel = 1; b.feedT = 0; b.sapped = 0; }
    rng.seed(seed);
}

// ---------------------------------------------------------------- particles
static void burst(Vector3 p, int n, Color c, float speed, float size, float life, float grav = 6, float up = 2) {
    for (int i = 0; i < n && G.parts.size() < 2000; i++)
        G.parts.push_back({p, {frand(-speed, speed), frand(0, up) + speed * 0.3f, frand(-speed, speed)}, life * frand(0.6f, 1), life, size * frand(0.6f, 1.2f), grav, c});
}

// ---------------------------------------------------------------- light queries (gameplay)
// Is a point revealed by light? shroud shrinks every light's reach (brutes). burn = fire damage/sec here.
static bool litAt(Vector3 p, float shroud, float* burn) {
    bool lit = false; float b = 0;
    if (flatDist(p, {0, 0, 0}) < hearthR() - shroud) { lit = true; b += cfg::HEARTH_BURN; }
    for (auto& z : G.braz) if (z.fuel > 0 && flatDist(p, z.p) < brazierR(z) - shroud) { lit = true; b += cfg::BRAZIER_BURN; }
    if (G.deadT <= 0 && flatDist(p, G.pp) < lanternR() - shroud) lit = true;
    if (burn) *burn = b;
    return lit;
}

// push a point out of solid things
static void collide(Vector3& p, float r) {
    auto push = [&](Vector3 c, float cr) {
        float d = flatDist(p, c); if (d < cr + r && d > 1e-4f) { Vector3 n = flatDir(c, p); p.x = c.x + n.x * (cr + r); p.z = c.z + n.z * (cr + r); }
    };
    for (auto& pr : G.props) push(pr.p, pr.r);
    for (auto& b : G.braz) push(b.p, 0.55f);
    push({0, 0, 0}, 1.25f);
}

// ---------------------------------------------------------------- update
static void hurtPlayer(float amount) {
    if (G.deadT > 0 || G.rollT > 0) return;
    G.lantern -= amount; G.hurtT = 0.15f;
}

static void spawnUnlit(UKind k) {
    if (G.edges.empty()) return;
    Vector3 c = G.edges[(size_t)(frand(0, 0.9999f) * G.edges.size())];
    Unlit u; u.k = k; u.p = {c.x, -2.5f, c.z}; u.hp = k == CREEPER ? cfg::CREEPER_HP : cfg::BRUTE_HP;
    u.baseY = groundY(c.x, c.z); u.face = flatDir(c, {0, 0, 0});
    G.unlit.push_back(u);
    burst({c.x, 0, c.z}, 8, {20, 14, 30, 255}, 1.5f, 0.18f, 0.9f, -1);
}

static void update(float dt, Input in) {
    // particles always move
    for (auto& p : G.parts) { p.p = Vector3Add(p.p, Vector3Scale(p.v, dt)); p.v.y -= p.grav * dt; p.v = Vector3Scale(p.v, 1 - 1.5f * dt); p.life -= dt; }
    for (size_t i = 0; i < G.parts.size();) { if (G.parts[i].life <= 0) { G.parts[i] = G.parts.back(); G.parts.pop_back(); } else i++; }
    G.shake = fmaxf(0, G.shake - dt * 2.5f);
    if (G.state != PLAY) return;
    if (G.hitstop > 0) { G.hitstop -= dt; return; }
    G.time += dt;

    // camera turning (Q/E) feeds movement direction
    G.camYaw += angleWrap(G.camYawT - G.camYaw) * fminf(1, dt * 10);
    Vector3 fwd = {-sinf(G.camYaw), 0, -cosf(G.camYaw)}, right = {-fwd.z, 0, fwd.x};
    Vector3 md = Vector3Add(Vector3Scale(right, in.move.x), Vector3Scale(fwd, in.move.y));
    if (Vector3Length(md) > 1) md = Vector3Normalize(md);

    // ---- Wardkeeper
    G.swingCD -= dt; G.rollCD -= dt; G.hurtT -= dt;
    if (G.deadT > 0) {
        G.deadT -= dt;
        if (G.deadT <= 0) { G.pp = {0, 0, 2.4f}; G.lantern = cfg::RESPAWN_LANTERN; burst({0, 1, 2.4f}, 30, E({255, 200, 110, 255}), 3, 0.15f, 0.8f); }
    } else {
        G.raised = in.raise && G.rollT <= 0 && G.swingT <= 0;
        if (in.roll && G.rollCD <= 0 && G.rollT <= 0) {
            G.rollT = cfg::ROLL_TIME; G.rollCD = cfg::ROLL_CD + cfg::ROLL_TIME; G.swingT = 0;
            G.rollDir = Vector3Length(md) > 0.1f ? Vector3Normalize(md) : Vector3{sinf(G.yaw), 0, cosf(G.yaw)};
        }
        if (in.swing && G.swingCD <= 0 && G.rollT <= 0) {
            G.swingT = cfg::SWING_TIME; G.swingCD = cfg::SWING_CD; G.swingId++; G.raised = false;
            // sure strike: turn toward the nearest Unlit in reach
            float best = cfg::AUTOAIM_RANGE; Unlit* tgt = nullptr;
            for (auto& u : G.unlit) if (u.rise <= 0 && !u.dead) { float d = flatDist(u.p, G.pp); if (d < best) { best = d; tgt = &u; } }
            if (tgt) { Vector3 d = flatDir(G.pp, tgt->p); G.yaw = atan2f(d.x, d.z); }
            else if (Vector3Length(md) > 0.1f) G.yaw = atan2f(md.x, md.z);
        }
        Vector3 vel;
        if (G.rollT > 0) { G.rollT -= dt; vel = Vector3Scale(G.rollDir, cfg::ROLL_SPEED); }
        else {
            float sp = cfg::MOVE_SPEED * (G.raised ? cfg::RAISED_SPEED_MUL : 1) * (G.swingT > 0 ? cfg::SWING_SLOW_MUL : 1);
            vel = Vector3Scale(md, sp);
            if (Vector3Length(md) > 0.1f && G.swingT <= 0) G.yaw += angleWrap(atan2f(md.x, md.z) - G.yaw) * fminf(1, dt * 14);
        }
        vel = Vector3Add(vel, G.pvel); G.pvel = Vector3Scale(G.pvel, expf(-8 * dt));
        G.walk += Vector3Length(vel) * dt;
        Vector3 np = G.pp; np.x += vel.x * dt; if (!tileAt(np.x, np.z)) np.x = G.pp.x;
        np.z += vel.z * dt; if (!tileAt(np.x, np.z)) np.z = G.pp.z;
        collide(np, 0.35f); if (tileAt(np.x, np.z)) G.pp = np;
        G.pp.y = groundY(G.pp.x, G.pp.z);

        // the swing
        if (G.swingT > 0) {
            G.swingT -= dt;
            float ph = 1 - G.swingT / cfg::SWING_TIME;
            if (ph > 0.2f && ph < 0.8f) {
                Vector3 f = {sinf(G.yaw), 0, cosf(G.yaw)};
                for (auto& u : G.unlit) {
                    if (u.dead || u.rise > 0 || u.lastSwing == G.swingId) continue;
                    float reach = cfg::SWING_RANGE + (u.k == BRUTE ? 0.5f : 0);
                    float d = flatDist(u.p, G.pp); if (d > reach) continue;
                    Vector3 dir = flatDir(G.pp, u.p);
                    if (d > 0.6f && acosf(Clamp(Vector3DotProduct(dir, f), -1, 1)) > cfg::SWING_ARC_DEG * 0.5f * DEG2RAD) continue;
                    u.lastSwing = G.swingId;
                    Vector3 hp = {u.p.x, u.p.y + (u.k == BRUTE ? 1.4f : 0.5f), u.p.z};
                    if (u.lit > 0) {
                        u.hp -= cfg::SWING_DMG; u.flash = 0.12f;
                        u.vel = Vector3Add(u.vel, Vector3Scale(dir, cfg::SWING_KNOCK * (u.k == BRUTE ? 0.25f : 1)));
                        G.hitstop = cfg::HITSTOP; G.shake = fmaxf(G.shake, 0.12f);
                        burst(hp, 14, E({255, 150, 60, 255}), 4, 0.12f, 0.5f);
                        burst(hp, 8, {18, 12, 26, 255}, 3, 0.2f, 0.6f);
                    } else {
                        // the blade passes through shadow: grey smoke, nothing else
                        burst(hp, 10, {70, 70, 90, 255}, 1.2f, 0.16f, 0.7f, -0.5f, 1);
                    }
                }
            }
        }

        // light heals the lantern
        if (flatDist(G.pp, {0, 0, 0}) < hearthR()) G.lantern += cfg::LANTERN_REFILL_HEARTH * dt;
        else for (auto& b : G.braz) if (b.fuel > 0 && flatDist(G.pp, b.p) < brazierR(b)) { G.lantern += cfg::LANTERN_REFILL_BRAZIER * dt; break; }
        G.lantern = fminf(G.lantern, cfg::LANTERN_MAX);

        // motes: magnet, pickup
        for (size_t i = 0; i < G.motes.size();) {
            Mote& m = G.motes[i]; m.t += dt; float d = flatDist(m.p, G.pp);
            if (d < cfg::MOTE_MAGNET_R && G.carry < cfg::MAX_MOTES && m.t > 0.4f) { Vector3 dir = flatDir(m.p, G.pp); m.p.x += dir.x * dt * 7; m.p.z += dir.z * dt * 7; }
            if (d < cfg::MOTE_PICKUP_R && G.carry < cfg::MAX_MOTES && m.t > 0.4f) { G.carry++; G.motes[i] = G.motes.back(); G.motes.pop_back(); } else i++;
        }
        // deliver
        G.depositT -= dt;
        if (G.carry > 0 && G.depositT <= 0) {
            if (flatDist(G.pp, {0, 0, 0}) < cfg::HEARTH_DEPOSIT_R) {
                G.carry--; G.delivered++; G.hearth = fminf(cfg::HEARTH_MAX, G.hearth + cfg::MOTE_HEARTH); G.depositT = 0.15f;
                burst({0, 1.4f, 0}, 16, E({255, 220, 140, 255}), 2.5f, 0.12f, 0.7f, -2);
            } else for (auto& b : G.braz) if (flatDist(G.pp, b.p) < cfg::BRAZIER_FEED_R && b.fuel < 0.95f) {
                G.carry--; b.fuel = fminf(1, b.fuel + cfg::MOTE_BRAZIER); G.depositT = 0.25f;
                burst({b.p.x, 1.2f, b.p.z}, 12, E({255, 220, 140, 255}), 2, 0.12f, 0.6f, -2); break;
            }
        }
        if (G.lantern <= 0) {
            G.lantern = 0; G.deadT = cfg::RESPAWN_TIME; G.snuffs++; G.hearth -= cfg::SNUFF_HEARTH_COST;
            for (int i = 0; i < G.carry; i++) G.motes.push_back({{G.pp.x + frand(-1, 1), 0, G.pp.z + frand(-1, 1)}, 0});
            G.carry = 0; G.shake = 0.5f;
            burst({G.pp.x, 1.5f, G.pp.z}, 40, {30, 26, 40, 255}, 3, 0.2f, 1.2f, -1);
        }
    }

    // ---- fires
    G.hearth -= cfg::HEARTH_DECAY * dt;
    for (auto& b : G.braz) { b.fuel = fmaxf(0, b.fuel - cfg::BRAZIER_DECAY * dt); b.sapped -= dt; }

    // ---- spawning
    G.spawnT -= dt;
    if (G.spawnT <= 0) {
        float t = G.time / cfg::NIGHT_LEN;
        spawnUnlit(CREEPER);
        if (G.time > cfg::PAIR_CHANCE_AFTER && frand(0, 1) < cfg::PAIR_CHANCE) spawnUnlit(CREEPER);
        G.spawnT = Lerp(cfg::CREEPER_EVERY_START, cfg::CREEPER_EVERY_END, t) * frand(0.7f, 1.3f);
    }
    const int nb = sizeof(cfg::BRUTE_TIMES) / sizeof(float);
    if (G.bruteIdx < nb && G.time >= cfg::BRUTE_TIMES[G.bruteIdx]) { spawnUnlit(BRUTE); G.bruteIdx++; }

    // ---- Unlit
    for (auto& u : G.unlit) {
        if (u.dead) continue;
        u.anim += dt; u.flash -= dt; u.slamCD -= dt;
        if (u.rise > 0) { u.rise -= dt; u.p.y = Lerp(u.baseY, -2.5f, fmaxf(0, u.rise) / cfg::RISE_TIME); continue; }
        bool creeper = u.k == CREEPER;
        // pick a target: the lantern if close, else the nearest fire
        Vector3 tgt{0, 0, 0}; float tgtR = 1.25f; int tgtKind = 0; Brazier* tb = nullptr;  // 0 hearth, 1 brazier, 2 player
        float aggro = creeper ? (G.raised ? cfg::CREEPER_AGGRO_RAISED : cfg::CREEPER_AGGRO) : cfg::BRUTE_AGGRO;
        if (G.deadT <= 0 && flatDist(u.p, G.pp) < aggro) { tgt = G.pp; tgtR = 0.35f; tgtKind = 2; }
        else {
            float best = flatDist(u.p, {0, 0, 0});
            for (auto& b : G.braz) if (b.fuel > 0) { float d = flatDist(u.p, b.p); if (d < best) { best = d; tgt = b.p; tgtR = 0.55f; tgtKind = 1; tb = &b; } }
        }
        float contact = tgtR + (creeper ? 0.45f : 0.9f);
        float d = flatDist(u.p, tgt);
        Vector3 dir = flatDir(u.p, tgt);
        if (u.windup <= 0) u.face = Vector3Lerp(u.face, dir, fminf(1, dt * 6));
        float speed = creeper ? cfg::CREEPER_SPEED : cfg::BRUTE_SPEED;
        if (u.windup > 0) speed = 0;
        if (d > contact) { u.p.x += dir.x * speed * dt; u.p.z += dir.z * speed * dt; }
        else if (creeper) {
            if (tgtKind == 0) G.hearth -= cfg::CREEPER_SAP_HEARTH * dt;
            else if (tgtKind == 1) { tb->fuel = fmaxf(0, tb->fuel - cfg::CREEPER_SAP_BRAZIER * dt); tb->sapped = 0.3f; }
            else hurtPlayer(cfg::CREEPER_SAP_LANTERN * dt);
            if (frand(0, 1) < dt * 12) burst({u.p.x + dir.x * 0.5f, 0.7f, u.p.z + dir.z * 0.5f}, 1, {40, 30, 60, 255}, 0.6f, 0.12f, 0.6f, -1.5f);
        }
        // brute slam
        if (!creeper) {
            if (u.windup <= 0 && u.slamCD <= 0 && d < contact + 0.9f) u.windup = cfg::BRUTE_WINDUP;
            if (u.windup > 0) {
                u.windup -= dt;
                if (u.windup <= 0) {
                    Vector3 sp = {u.p.x + u.face.x * 1.2f, 0, u.p.z + u.face.z * 1.2f};
                    if (flatDist(sp, G.pp) < cfg::BRUTE_SLAM_R) { hurtPlayer(cfg::BRUTE_SLAM_LANTERN); if (G.rollT <= 0) G.pvel = Vector3Scale(flatDir(sp, G.pp), 9); }
                    for (auto& b : G.braz) if (flatDist(sp, b.p) < cfg::BRUTE_SLAM_R) { b.fuel = fmaxf(0, b.fuel - cfg::BRUTE_SLAM_BRAZIER); b.sapped = 0.6f; }
                    if (flatDist(sp, {0, 0, 0}) < cfg::BRUTE_SLAM_R + 1.25f) G.hearth -= cfg::BRUTE_SLAM_HEARTH;
                    G.shake = fmaxf(G.shake, 0.45f); u.slamCD = cfg::BRUTE_SLAM_CD;
                    for (int i = 0; i < 24; i++) { float a = i / 24.0f * 2 * PI; G.parts.push_back({{sp.x, 0.15f, sp.z}, {cosf(a) * 6, 1.5f, sinf(a) * 6}, 0.5f, 0.5f, 0.22f, 4, {26, 20, 36, 255}}); }
                }
            }
        }
        // knockback, separation, collision
        u.p.x += u.vel.x * dt; u.p.z += u.vel.z * dt; u.vel = Vector3Scale(u.vel, expf(-7 * dt));
        for (auto& o : G.unlit) if (&o != &u && !o.dead && o.rise <= 0) {
            float rr = (u.k == BRUTE ? 0.8f : 0.4f) + (o.k == BRUTE ? 0.8f : 0.4f), dd = flatDist(u.p, o.p);
            if (dd < rr && dd > 1e-3f) { Vector3 n = flatDir(o.p, u.p); u.p.x += n.x * (rr - dd) * 0.5f; u.p.z += n.z * (rr - dd) * 0.5f; }
        }
        collide(u.p, creeper ? 0.3f : 0.6f);
        u.p.y = groundY(u.p.x, u.p.z);
        // light: reveal and burn
        float burn = 0; bool lit = litAt(u.p, creeper ? 0 : cfg::BRUTE_SHROUD, &burn);
        u.lit = lit ? fminf(1, u.lit + dt * 8) : fmaxf(0, u.lit - dt * 8);
        if (lit && burn > 0) {
            u.hp -= burn * dt;
            if (frand(0, 1) < dt * 18) burst({u.p.x + frand(-0.3f, 0.3f), u.p.y + (creeper ? 0.5f : 1.5f), u.p.z + frand(-0.3f, 0.3f)}, 1, E({255, 120, 40, 255}), 0.4f, 0.1f, 0.7f, -2.5f);
        }
        if (!creeper && frand(0, 1) < dt * 10) burst({u.p.x + frand(-0.8f, 0.8f), u.p.y + frand(0.2f, 2.2f), u.p.z + frand(-0.8f, 0.8f)}, 1, {14, 10, 22, 255}, 0.3f, 0.3f, 1.2f, -0.6f);
        if (u.hp <= 0) {
            u.dead = true; G.kills++;
            int n = creeper ? cfg::CREEPER_MOTES : cfg::BRUTE_MOTES;
            for (int i = 0; i < n; i++) G.motes.push_back({{u.p.x + frand(-0.7f, 0.7f), 0, u.p.z + frand(-0.7f, 0.7f)}, 0});
            burst({u.p.x, u.p.y + (creeper ? 0.4f : 1.4f), u.p.z}, creeper ? 24 : 60, {20, 14, 30, 255}, creeper ? 3.5f : 5, 0.22f, 0.9f, 3);
            burst({u.p.x, u.p.y + 0.6f, u.p.z}, 12, E({255, 230, 160, 255}), 2, 0.1f, 0.6f, -1);
            if (!creeper) G.shake = fmaxf(G.shake, 0.35f);
        }
    }
    G.unlit.erase(std::remove_if(G.unlit.begin(), G.unlit.end(), [](const Unlit& u) { return u.dead; }), G.unlit.end());

    if (G.hearth <= 0) { G.hearth = 0; G.state = LOST; burst({0, 1, 0}, 80, {30, 26, 40, 255}, 4, 0.25f, 2, -0.5f); }
    else if (G.time >= cfg::NIGHT_LEN) {
        G.state = WON;
        for (auto& u : G.unlit) burst({u.p.x, u.p.y + 0.8f, u.p.z}, 20, E({255, 200, 120, 255}), 2.5f, 0.15f, 1.2f, -2);
        G.unlit.clear();
    }
}

// ---------------------------------------------------------------- autopilot (screenshots and --sim)
static Input autopilot() {
    Input in; if (G.deadT > 0) return in;
    Vector3 goal = {0, 0, 0}; bool attack = false;
    Unlit* near = nullptr; float best = 14;
    for (auto& u : G.unlit) if (u.rise <= 0) { float d = flatDist(u.p, G.pp); if (u.k == BRUTE) d -= 3; if (d < best) { best = d; near = &u; } }
    if (G.carry >= 3 || G.lantern < 35 || (!near && G.carry > 0)) goal = {0, 0, 0};
    else if (near) { goal = near->p; attack = true; }
    else if (!G.motes.empty()) goal = G.motes[0].p;
    float d = flatDist(G.pp, goal);
    Vector3 dir = flatDir(G.pp, goal);
    if (!(attack && d < 1.4f) && d > 0.8f) {
        Vector3 fwd = {-sinf(G.camYaw), 0, -cosf(G.camYaw)}, right = {-fwd.z, 0, fwd.x};
        in.move = {Vector3DotProduct(dir, right), Vector3DotProduct(dir, fwd)};
    }
    if (attack && d < 2.0f) in.swing = true;
    if (near && near->k == BRUTE && near->windup > 0 && near->windup < 0.35f && d < 2.5f) in.roll = true;
    return in;
}

// ---------------------------------------------------------------- rendering
static const char* VS = R"(#version 330
in vec3 vertexPosition; in vec4 vertexColor;
uniform mat4 mvp;
out vec3 wp; out vec4 col;
void main(){ wp = vertexPosition; col = vertexColor; gl_Position = mvp*vec4(vertexPosition,1.0); })";
static const char* FS = R"(#version 330
in vec3 wp; in vec4 col;
uniform vec4 lpos[16]; uniform vec4 lcol[16]; uniform int lcount;
uniform vec3 ambient; uniform vec3 moonDir; uniform vec3 moonCol; uniform vec3 camPos; uniform vec3 voidCol;
out vec4 fc;
void main(){
  float under = clamp((-wp.y-0.6)/5.0, 0.0, 1.0);
  if (col.a < 0.9) { fc = vec4(mix(col.rgb, voidCol, under*0.5), 1.0); return; }   // emissive
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp)));                                     // faceted low-poly normal
  if (dot(n, camPos-wp) < 0.0) n = -n;
  vec3 light = ambient + moonCol*max(dot(n, moonDir), 0.0);
  float dark = 0.0;
  for (int i = 0; i < lcount; i++) {
    vec3 d = lpos[i].xyz - wp; float dist = length(d);
    float a = clamp(1.0 - dist/lpos[i].w, 0.0, 1.0); a *= a;
    if (lcol[i].a > 0.0) light += lcol[i].rgb*lcol[i].a*a*(max(dot(n, d/dist), 0.0)*0.6 + 0.4);
    else dark += -lcol[i].a*a;
  }
  light *= 1.0 - clamp(dark, 0.0, 0.85);
  vec3 c = col.rgb*light;
  c = mix(c, voidCol, under*0.9);
  c = c/(1.0 + c*0.3)*1.2;
  fc = vec4(c, 1.0);
})";

struct Lighting { Shader sh; int lpos, lcol, lcount, ambient, moonDir, moonCol, camPos, voidCol; } L;
static void initLighting() {
    L.sh = LoadShaderFromMemory(VS, FS);
    L.lpos = GetShaderLocation(L.sh, "lpos"); L.lcol = GetShaderLocation(L.sh, "lcol"); L.lcount = GetShaderLocation(L.sh, "lcount");
    L.ambient = GetShaderLocation(L.sh, "ambient"); L.moonDir = GetShaderLocation(L.sh, "moonDir"); L.moonCol = GetShaderLocation(L.sh, "moonCol");
    L.camPos = GetShaderLocation(L.sh, "camPos"); L.voidCol = GetShaderLocation(L.sh, "voidCol");
}

static void box(Vector3 c, Vector3 s, Color col) { DrawCubeV(c, s, col); }
static void rbox(Vector3 c, Vector3 s, float yawDeg, Color col) {
    rlPushMatrix(); rlTranslatef(c.x, c.y, c.z); rlRotatef(yawDeg, 0, 1, 0); DrawCubeV({0, 0, 0}, s, col); rlPopMatrix();
}
static void cone(Vector3 base, float r, float h, int sides, Color col) { DrawCylinderEx(base, {base.x, base.y + h, base.z}, r, 0.0f, sides, col); }
static void cyl(Vector3 a, Vector3 b, float r, int sides, Color col) { DrawCylinderEx(a, b, r, r, sides, col); }
static void flame(Vector3 p, float s, float t) {
    float f1 = 1 + 0.12f * sinf(t * 17) + 0.08f * sinf(t * 29), f2 = 1 + 0.15f * sinf(t * 23 + 1);
    cone(p, 0.6f * s, 1.5f * s * f1, 6, E({235, 100, 30, 255}));
    cone({p.x, p.y + 0.05f, p.z}, 0.4f * s, 1.15f * s * f2, 5, E({255, 170, 50, 255}));
    cone({p.x, p.y + 0.1f, p.z}, 0.2f * s, 0.75f * s * f1, 4, E({255, 238, 170, 255}));
}

static void drawIsland(float t) {
    Color dirt = {92, 64, 42, 255}, rock = {70, 64, 74, 255};
    for (int x = 0; x < cfg::GRID; x++) for (int z = 0; z < cfg::GRID; z++) {
        Tile& tl = G.grid[x][z]; if (!tl.on) continue; Vector3 c = tileCenter(x, z);
        box({c.x, tl.h - 0.15f, c.z}, {cfg::TILE, 0.3f, cfg::TILE}, tl.top);
        box({c.x, tl.h - 0.65f, c.z}, {cfg::TILE * 0.98f, 0.7f, cfg::TILE * 0.98f}, dirt);
        box({c.x, -1.0f - tl.depth * 0.5f, c.z}, {cfg::TILE * 0.84f, tl.depth, cfg::TILE * 0.84f}, rock);
        if (tl.edge) box({c.x, -1.0f - tl.depth - 0.4f, c.z}, {cfg::TILE * 0.5f, 0.8f, cfg::TILE * 0.5f}, rock);
        if (tl.flower) { box({c.x + 0.3f, tl.h + 0.06f, c.z - 0.2f}, {0.12f, 0.12f, 0.12f}, {220, 200, 120, 255}); box({c.x - 0.25f, tl.h + 0.06f, c.z + 0.3f}, {0.1f, 0.1f, 0.1f}, {200, 120, 150, 255}); }
    }
    for (auto& ch : G.chunks) {
        rlPushMatrix(); rlTranslatef(ch.p.x, ch.p.y + sinf(t * 0.3f + ch.rot) * 0.4f, ch.p.z); rlRotatef(ch.rot + t * ch.spin, 0.3f, 1, 0.2f);
        DrawCubeV({0, 0, 0}, {ch.s, ch.s * 0.6f, ch.s}, rock); DrawCubeV({0, ch.s * 0.4f, 0}, {ch.s * 0.9f, ch.s * 0.2f, ch.s * 0.9f}, {58, 92, 48, 255});
        rlPopMatrix();
    }
    for (auto& s : G.stars) box(s, {0.18f, 0.18f, 0.18f}, E({70, 70, 110, 255}));
}

static void drawProps(float t) {
    for (auto& p : G.props) {
        switch (p.k) {
        case PINE: {
            cyl(p.p, {p.p.x, p.p.y + 0.6f * p.s, p.p.z}, 0.13f * p.s, 5, {84, 58, 40, 255});
            Color g[3] = {{34, 66, 44, 255}, {40, 76, 48, 255}, {48, 88, 54, 255}};
            for (int i = 0; i < 3; i++) cone({p.p.x, p.p.y + (0.45f + i * 0.55f) * p.s, p.p.z}, (0.95f - i * 0.25f) * p.s, 1.0f * p.s, 6, g[i]);
        } break;
        case ROCK:
            rbox({p.p.x, p.p.y + 0.25f * p.s, p.p.z}, {0.9f * p.s, 0.55f * p.s, 0.75f * p.s}, p.rot * RAD2DEG, {112, 108, 116, 255});
            rbox({p.p.x + 0.1f, p.p.y + 0.6f * p.s, p.p.z}, {0.5f * p.s, 0.3f * p.s, 0.45f * p.s}, p.rot * RAD2DEG + 30, {128, 124, 130, 255});
            break;
        case COTTAGE: {
            rlPushMatrix(); rlTranslatef(p.p.x, p.p.y, p.p.z); rlRotatef(p.rot * RAD2DEG, 0, 1, 0);
            DrawCubeV({0, 0.12f, 0}, {2.0f, 0.24f, 1.6f}, {96, 90, 92, 255});
            DrawCubeV({0, 0.75f, 0}, {1.8f, 1.1f, 1.4f}, {196, 180, 148, 255});
            for (float x : {-0.9f, 0.9f}) DrawCubeV({x, 0.75f, 0}, {0.12f, 1.12f, 1.44f}, {86, 58, 38, 255});
            DrawCubeV({0, 1.3f, 0}, {1.84f, 0.1f, 1.44f}, {86, 58, 38, 255});
            rlPushMatrix(); rlTranslatef(0, 1.32f, 0); rlRotatef(45, 0, 1, 0);
            DrawCylinderEx({0, 0, 0}, {0, 1.05f, 0}, 1.55f, 0.0f, 4, {128, 52, 40, 255}); rlPopMatrix();
            DrawCubeV({0.55f, 2.0f, -0.3f}, {0.28f, 0.7f, 0.28f}, {96, 90, 92, 255});
            DrawCubeV({-0.35f, 0.5f, 0.71f}, {0.4f, 0.75f, 0.04f}, {70, 44, 28, 255});
            float w = 0.85f + 0.15f * sinf(t * 3 + p.p.x);
            DrawCubeV({0.45f, 0.85f, 0.71f}, {0.36f, 0.32f, 0.04f}, E(mixC({120, 70, 20, 255}, {255, 190, 90, 255}, w)));
            rlPopMatrix();
        } break;
        case MENHIR: {
            rlPushMatrix(); rlTranslatef(p.p.x, p.p.y, p.p.z); rlRotatef(-p.rot * RAD2DEG, 0, 1, 0); rlRotatef(4, 1, 0, 0);
            DrawCubeV({0, 0.75f, 0}, {0.45f, 1.5f, 0.35f}, {104, 100, 108, 255});
            DrawCubeV({0, 1.55f, 0}, {0.34f, 0.2f, 0.28f}, {116, 112, 118, 255});
            float glow = G.hearth / cfg::HEARTH_MAX;
            DrawCubeV({-0.18f, 0.9f, 0}, {0.1f, 0.5f, 0.12f}, E(mixC({40, 30, 30, 255}, {255, 170, 70, 255}, glow)));  // rune facing the fire
            rlPopMatrix();
        } break;
        }
    }
}

static void drawHearth(float t) {
    for (int i = 0; i < 10; i++) { float a = i / 10.0f * 2 * PI; rbox({cosf(a) * 1.0f, 0.18f, sinf(a) * 1.0f}, {0.45f, 0.36f, 0.32f}, -a * RAD2DEG, {118, 110, 104, 255}); }
    rbox({0, 0.15f, 0}, {1.3f, 0.18f, 0.22f}, 30, {80, 52, 34, 255}); rbox({0, 0.22f, 0}, {1.3f, 0.18f, 0.22f}, -40, {72, 48, 30, 255});
    float s = 0.45f + 0.9f * G.hearth / cfg::HEARTH_MAX;
    if (G.hearth > 0) flame({0, 0.2f, 0}, s, t);
}

static void drawBrazier(Brazier& b, float t) {
    Vector3 p = b.p;
    for (int i = 0; i < 3; i++) { float a = i * 2.094f; cyl({p.x + cosf(a) * 0.4f, 0, p.z + sinf(a) * 0.4f}, {p.x + cosf(a) * 0.2f, 0.75f, p.z + sinf(a) * 0.2f}, 0.06f, 4, {48, 44, 48, 255}); }
    DrawCylinderEx({p.x, 0.7f, p.z}, {p.x, 1.0f, p.z}, 0.35f, 0.55f, 7, {62, 56, 60, 255});
    float hot = b.sapped > 0 ? 0.5f + 0.5f * sinf(t * 40) : 1;
    if (b.fuel > 0) {
        DrawCylinderEx({p.x, 0.98f, p.z}, {p.x, 1.02f, p.z}, 0.5f, 0.5f, 7, E(mixC({120, 40, 10, 255}, {255, 140, 50, 255}, hot)));
        flame({p.x, 1.0f, p.z}, 0.25f + 0.55f * b.fuel, t + p.x);
    } else box({p.x, 1.0f, p.z}, {0.5f, 0.06f, 0.5f}, {40, 36, 40, 255});
}

static void ring(Vector3 c, float r, Color col) {
    if (r <= 0.2f) return;
    const int n = 48; for (int i = 0; i < n; i++) {
        if (i % 2) continue;  // dashed
        float a0 = i / (float)n * 2 * PI, a1 = (i + 1) / (float)n * 2 * PI;
        Vector3 p0 = {c.x + cosf(a0) * r, groundY(c.x + cosf(a0) * r, c.z + sinf(a0) * r) + 0.04f, c.z + sinf(a0) * r};
        Vector3 p1 = {c.x + cosf(a1) * r, p0.y, c.z + sinf(a1) * r};
        Vector3 mid = Vector3Lerp(p0, p1, 0.5f); float len = Vector3Distance(p0, p1);
        rbox(mid, {0.07f, 0.03f, len}, -(a0 + a1) * 0.5f * RAD2DEG, col);
    }
}

static void drawPlayer(float t) {
    if (G.deadT > 0) {  // the snuffed lantern on the ground
        box({G.pp.x, 0.15f, G.pp.z}, {0.3f, 0.3f, 0.3f}, {40, 36, 40, 255});
        return;
    }
    bool hurt = G.hurtT > 0;
    auto C = [&](Color c) { return hurt ? mixC(c, {255, 255, 255, 255}, 0.6f) : c; };
    rlPushMatrix(); rlTranslatef(G.pp.x, G.pp.y, G.pp.z); rlRotatef(G.yaw * RAD2DEG, 0, 1, 0);
    if (G.rollT > 0) { float ph = 1 - G.rollT / cfg::ROLL_TIME; rlTranslatef(0, 0.45f, 0); rlRotatef(ph * 360, 1, 0, 0); rlTranslatef(0, -0.45f, 0); }
    float step = sinf(G.walk * 3.2f) * 0.14f;
    DrawCubeV({-0.15f, 0.22f, step}, {0.2f, 0.44f, 0.22f}, C({58, 44, 36, 255}));
    DrawCubeV({0.15f, 0.22f, -step}, {0.2f, 0.44f, 0.22f}, C({58, 44, 36, 255}));
    DrawCubeV({0, 0.76f, 0}, {0.64f, 0.62f, 0.42f}, C({44, 72, 140, 255}));
    DrawCubeV({0, 0.78f, 0.215f}, {0.14f, 0.6f, 0.02f}, C({214, 172, 70, 255}));
    DrawCubeV({0, 0.5f, 0}, {0.66f, 0.09f, 0.44f}, C({90, 60, 36, 255}));
    DrawCubeV({0, 1.12f, 0}, {0.7f, 0.12f, 0.46f}, C({140, 146, 158, 255}));  // pauldrons
    DrawCubeV({0, 1.28f, 0}, {0.36f, 0.32f, 0.34f}, C({214, 170, 132, 255}));
    DrawCubeV({0, 1.47f, 0}, {0.42f, 0.18f, 0.4f}, C({150, 156, 168, 255}));
    DrawCubeV({0, 1.32f, 0.18f}, {0.06f, 0.2f, 0.04f}, C({150, 156, 168, 255}));
    DrawCylinderEx({0, 1.55f, -0.05f}, {0, 1.62f, -0.35f}, 0.09f, 0.02f, 4, C({170, 40, 40, 255}));
    // sword arm
    float swingA = 0;
    if (G.swingT > 0) { float ph = 1 - G.swingT / cfg::SWING_TIME; swingA = Lerp(80, -80, Clamp(ph * 1.4f - 0.1f, 0, 1)); }
    rlPushMatrix(); rlTranslatef(0.4f, 0.85f, 0.05f); rlRotatef(swingA, 0, 1, 0); if (G.swingT <= 0) rlRotatef(-25, 1, 0, 0);
    DrawCubeV({0, 0, 0.12f}, {0.16f, 0.16f, 0.3f}, C({44, 72, 140, 255}));
    DrawCubeV({0, 0, 0.3f}, {0.26f, 0.06f, 0.06f}, C({120, 100, 60, 255}));
    DrawCubeV({0, 0, 0.78f}, {0.09f, 0.04f, 0.9f}, C({200, 206, 216, 255}));
    rlPopMatrix();
    // lantern pole
    float lh = G.raised ? 2.7f : 1.85f;
    DrawCylinderEx({-0.42f, 0.6f, 0.15f}, {-0.42f, lh + 0.25f, 0.2f}, 0.04f, 0.04f, 4, C({100, 72, 44, 255}));
    DrawCubeV({-0.42f, lh + 0.25f, 0.35f}, {0.05f, 0.05f, 0.35f}, C({100, 72, 44, 255}));
    float sw = sinf(t * 2.5f + G.walk) * 0.05f;
    float lv = 0.5f + 0.5f * G.lantern / cfg::LANTERN_MAX;
    DrawCubeV({-0.42f + sw, lh - 0.05f, 0.52f}, {0.26f, 0.06f, 0.26f}, {40, 36, 40, 255});
    DrawCubeV({-0.42f + sw, lh + 0.2f, 0.52f}, {0.26f, 0.06f, 0.26f}, {40, 36, 40, 255});
    DrawCubeV({-0.42f + sw, lh + 0.08f, 0.52f}, {0.2f, 0.2f, 0.2f}, E(mixC({120, 70, 30, 255}, {255, 214, 130, 255}, lv)));
    rlPopMatrix();
    // carried motes orbit the lantern
    for (int i = 0; i < G.carry; i++) {
        float a = t * 2.2f + i * 2 * PI / G.carry;
        Vector3 c = {G.pp.x + cosf(a) * 0.7f, G.pp.y + 1.9f + sinf(t * 3 + i) * 0.1f, G.pp.z + sinf(a) * 0.7f};
        DrawCylinderEx(c, {c.x, c.y + 0.16f, c.z}, 0.1f, 0.0f, 4, E({255, 236, 180, 255}));
        DrawCylinderEx(c, {c.x, c.y - 0.16f, c.z}, 0.1f, 0.0f, 4, E({255, 236, 180, 255}));
    }
    // sword trail
    if (G.swingT > 0) {
        float ph = 1 - G.swingT / cfg::SWING_TIME;
        if (ph > 0.15f && ph < 0.85f) for (int i = 0; i < 8; i++) {
            float a = G.yaw + Lerp(1.2f, -1.2f, i / 7.0f) * Clamp(ph * 1.6f, 0, 1);
            Vector3 c = {G.pp.x + sinf(a) * 1.6f, G.pp.y + 0.85f, G.pp.z + cosf(a) * 1.6f};
            rbox(c, {0.05f, 0.05f, 0.5f}, a * RAD2DEG + 90, E({240, 236, 220, 255}));
        }
    }
}

static void drawUnlit(Unlit& u, float t) {
    float yaw = atan2f(u.face.x, u.face.z) * RAD2DEG;
    Color body = {30, 22, 46, 255}, ember = {150, 54, 24, 255};
    float burnGlow = u.lit * (0.5f + 0.25f * sinf(t * 20 + u.p.x));
    Color bc = mixC(body, ember, burnGlow);
    if (u.flash > 0) bc = {240, 230, 220, 255};
    Color eye = u.lit > 0.5f ? E({255, 150, 60, 255}) : E({110, 230, 255, 255});
    rlPushMatrix(); rlTranslatef(u.p.x, u.p.y, u.p.z); rlRotatef(yaw, 0, 1, 0);
    if (u.k == CREEPER) {
        float sc = 1.0f; rlScalef(sc, sc, sc);
        for (int i = 0; i < 6; i++) {
            float side = i < 3 ? -1 : 1; float z = ((i % 3) - 1) * 0.3f; float lift = sinf(u.anim * 18 + i * 1.7f) * 0.08f;
            DrawCylinderEx({side * 0.22f, 0.4f, z}, {side * 0.6f, 0.0f + lift, z + 0.05f}, 0.05f, 0.02f, 4, bc);
        }
        DrawCubeV({0, 0.42f + sinf(u.anim * 18) * 0.03f, 0}, {0.55f, 0.3f, 0.85f}, bc);
        DrawCubeV({0, 0.48f, 0.5f}, {0.4f, 0.24f, 0.32f}, bc);
        for (int i = 0; i < 3; i++) DrawCylinderEx({0, 0.55f, -0.25f + i * 0.22f}, {0, 0.85f, -0.35f + i * 0.22f}, 0.09f, 0.0f, 4, bc);
        DrawCubeV({-0.1f, 0.53f, 0.67f}, {0.08f, 0.06f, 0.02f}, eye); DrawCubeV({0.1f, 0.53f, 0.67f}, {0.08f, 0.06f, 0.02f}, eye);
    } else {
        float lean = 12 + (u.windup > 0 ? -18 : 0);
        DrawCubeV({-0.35f, 0.45f, 0}, {0.4f, 0.9f, 0.45f}, bc); DrawCubeV({0.35f, 0.45f, 0}, {0.4f, 0.9f, 0.45f}, bc);
        rlPushMatrix(); rlTranslatef(0, 0.9f, 0); rlRotatef(lean, 1, 0, 0);
        DrawCubeV({0, 0.65f, 0}, {1.25f, 1.2f, 0.85f}, bc);
        DrawCubeV({0, 1.35f, 0.25f}, {0.55f, 0.45f, 0.55f}, bc);
        DrawCylinderEx({-0.25f, 1.5f, 0.25f}, {-0.6f, 2.05f, 0.1f}, 0.12f, 0.0f, 4, bc);
        DrawCylinderEx({0.25f, 1.5f, 0.25f}, {0.6f, 2.05f, 0.1f}, 0.12f, 0.0f, 4, bc);
        DrawCubeV({-0.13f, 1.4f, 0.53f}, {0.12f, 0.08f, 0.02f}, eye); DrawCubeV({0.13f, 1.4f, 0.53f}, {0.12f, 0.08f, 0.02f}, eye);
        float armA = u.windup > 0 ? Lerp(-160, -10, u.windup / cfg::BRUTE_WINDUP) : -10 + sinf(u.anim * 3) * 8;
        for (float sx : {-0.78f, 0.78f}) {
            rlPushMatrix(); rlTranslatef(sx, 1.05f, 0.1f); rlRotatef(armA, 1, 0, 0);
            DrawCubeV({0, -0.6f, 0}, {0.36f, 1.2f, 0.38f}, bc); DrawCubeV({0, -1.25f, 0}, {0.48f, 0.35f, 0.48f}, bc);
            rlPopMatrix();
        }
        rlPopMatrix();
        if (u.windup > 0) {  // telegraph: where the slam lands
            Vector3 sp = {u.face.x * 1.2f, 0, u.face.z * 1.2f};
            rlPopMatrix();
            ring({u.p.x + sp.x, 0, u.p.z + sp.z}, cfg::BRUTE_SLAM_R * (1 - u.windup / cfg::BRUTE_WINDUP), E({120, 200, 255, 255}));
            return;
        }
    }
    rlPopMatrix();
}

static void drawWorld(Camera3D& cam, float t) {
    // lights
    Vector4 pos[16], col[16]; int n = 0;
    auto add = [&](Vector3 p, float r, Vector3 c, float k) { if (n < 16 && r > 0) { pos[n] = {p.x, p.y, p.z, r}; col[n] = {c.x, c.y, c.z, k}; n++; } };
    float fl = 1 + 0.06f * sinf(t * 13) + 0.04f * sinf(t * 31);
    if (G.hearth > 0) add({0, 1.4f, 0}, hearthR() * 1.35f * fl, {1.0f, 0.58f, 0.24f}, 2.6f);
    for (auto& b : G.braz) add({b.p.x, 1.6f, b.p.z}, brazierR(b) * 1.3f * fl, {1.0f, 0.55f, 0.22f}, 2.2f);
    if (G.deadT <= 0) add({G.pp.x, G.pp.y + (G.raised ? 2.8f : 1.9f), G.pp.z}, lanternR() * 1.45f, {1.0f, 0.78f, 0.45f}, 1.4f);
    for (auto& u : G.unlit) if (u.k == BRUTE && u.rise <= 0) add({u.p.x, 1.2f, u.p.z}, cfg::BRUTE_SHROUD + 1.5f, {0, 0, 0}, -0.8f);
    for (auto& m : G.motes) add({m.p.x, 0.8f, m.p.z}, 1.6f, {1.0f, 0.9f, 0.6f}, 0.6f);
    float dawn = Clamp((G.time - (cfg::NIGHT_LEN - 20)) / 20, 0, 1); if (G.state == WON) dawn = 1;
    Vector3 amb = Vector3Lerp({0.09f, 0.10f, 0.20f}, {0.55f, 0.42f, 0.40f}, dawn);
    Vector3 moon = Vector3Lerp({0.16f, 0.20f, 0.36f}, {0.70f, 0.50f, 0.32f}, dawn);
    Vector3 md = Vector3Normalize({0.4f, 0.8f, 0.45f}), vc = Vector3Lerp({0.04f, 0.04f, 0.09f}, {0.25f, 0.16f, 0.2f}, dawn);
    SetShaderValueV(L.sh, L.lpos, pos, SHADER_UNIFORM_VEC4, n); SetShaderValueV(L.sh, L.lcol, col, SHADER_UNIFORM_VEC4, n);
    SetShaderValue(L.sh, L.lcount, &n, SHADER_UNIFORM_INT);
    SetShaderValue(L.sh, L.ambient, &amb, SHADER_UNIFORM_VEC3); SetShaderValue(L.sh, L.moonDir, &md, SHADER_UNIFORM_VEC3);
    SetShaderValue(L.sh, L.moonCol, &moon, SHADER_UNIFORM_VEC3); SetShaderValue(L.sh, L.camPos, &cam.position, SHADER_UNIFORM_VEC3);
    SetShaderValue(L.sh, L.voidCol, &vc, SHADER_UNIFORM_VEC3);

    BeginMode3D(cam); BeginShaderMode(L.sh);
    drawIsland(t); drawProps(t); drawHearth(t);
    for (auto& b : G.braz) drawBrazier(b, t);
    // where the light can cut: dashed rings (brute must be deeper inside)
    ring({0, 0, 0}, hearthR(), E({150, 96, 40, 255}));
    for (auto& b : G.braz) ring(b.p, brazierR(b), E({150, 96, 40, 255}));
    if (G.deadT <= 0) ring(G.pp, lanternR(), E({120, 90, 50, 255}));
    for (auto& m : G.motes) {
        float y = 0.6f + sinf(t * 3 + m.p.x) * 0.15f;
        DrawCylinderEx({m.p.x, y, m.p.z}, {m.p.x, y + 0.2f, m.p.z}, 0.13f, 0.0f, 4, E({255, 236, 180, 255}));
        DrawCylinderEx({m.p.x, y, m.p.z}, {m.p.x, y - 0.2f, m.p.z}, 0.13f, 0.0f, 4, E({255, 236, 180, 255}));
    }
    for (auto& u : G.unlit) drawUnlit(u, t);
    drawPlayer(t);
    for (auto& p : G.parts) { float s = p.size * Clamp(p.life / p.max * 1.5f, 0, 1); box(p.p, {s, s, s}, p.c); }
    EndShaderMode(); EndMode3D();
}

static void bar(int x, int y, int w, int h, float f, Color c, Color back) {
    DrawRectangle(x - 2, y - 2, w + 4, h + 4, {10, 8, 14, 220}); DrawRectangle(x, y, w, h, back);
    DrawRectangle(x, y, (int)(w * Clamp(f, 0, 1)), h, c);
}
static void flameIcon(int x, int y, int s, Color c) {
    DrawTriangle({(float)x, (float)y - s}, {(float)x - s * 0.55f, (float)y + s * 0.4f}, {(float)x + s * 0.55f, (float)y + s * 0.4f}, c);
    DrawTriangle({(float)x - s * 0.55f, (float)y + s * 0.4f}, {(float)x, (float)y + s * 0.8f}, {(float)x + s * 0.55f, (float)y + s * 0.4f}, c);
}
static void diamond(int x, int y, int s, Color c) {
    DrawTriangle({(float)x, (float)y - s}, {(float)x - s * 0.6f, (float)y}, {(float)x + s * 0.6f, (float)y}, c);
    DrawTriangle({(float)x - s * 0.6f, (float)y}, {(float)x, (float)y + s}, {(float)x + s * 0.6f, (float)y}, c);
}

static void drawHUD(Camera3D& cam, float t) {
    int W = GetScreenWidth(), H = GetScreenHeight();
    // braziers: fuel above each
    for (auto& b : G.braz) {
        Vector2 s = GetWorldToScreen({b.p.x, 2.6f, b.p.z}, cam);
        Color c = b.sapped > 0 ? Color{255, 90, 60, 255} : Color{255, 170, 70, 255};
        bar((int)s.x - 30, (int)s.y, 60, 7, b.fuel, c, {40, 30, 30, 255});
    }
    // Hearth
    flameIcon(34, 38, 16, {255, 150, 50, 255});
    bar(58, 28, 260, 18, G.hearth / cfg::HEARTH_MAX, {255, 150, 50, 255}, {50, 30, 20, 255});
    DrawText(TextFormat("THE HEARTH  %d", (int)ceilf(G.hearth)), 62, 52, 18, {240, 220, 190, 255});
    // night progress: moon to sun
    float f = G.time / cfg::NIGHT_LEN;
    int nx = W / 2 - 200, ny = 32;
    bar(nx, ny, 400, 8, f, {160, 170, 220, 255}, {30, 30, 50, 255});
    DrawCircle(nx - 18, ny + 4, 10, {200, 210, 240, 255}); DrawCircle(nx - 13, ny + 1, 9, {10, 8, 14, 255});
    DrawPoly({(float)nx + 418, (float)ny + 4}, 8, 11, t * 20, {255, 200, 90, 255});
    int left = (int)fmaxf(0, cfg::NIGHT_LEN - G.time);
    const char* nt = TextFormat("%d:%02d until dawn", left / 60, left % 60);
    DrawText(nt, W / 2 - MeasureText(nt, 18) / 2, ny + 16, 18, {200, 205, 230, 255});
    // lantern + motes
    int ly = H - 70;
    DrawRectangle(28, ly - 6, 14, 20, {255, 214, 130, 255}); DrawRectangle(26, ly - 10, 18, 4, {60, 56, 60, 255});
    bar(58, ly - 4, 200, 14, G.lantern / cfg::LANTERN_MAX, {255, 214, 130, 255}, {50, 40, 30, 255});
    DrawText("LANTERN", 62, ly + 16, 16, {230, 215, 180, 255});
    for (int i = 0; i < cfg::MAX_MOTES; i++) diamond(290 + i * 24, ly + 3, 9, i < G.carry ? Color{255, 236, 180, 255} : Color{60, 56, 70, 255});
    if (G.carry > 0) DrawText("carry motes to the Hearth or a low brazier", 290, ly + 18, 14, {200, 190, 160, 255});
    DrawText("WASD move   SPACE/LMB swing   SHIFT/RMB roll   hold F raise lantern   Q/E turn view   wheel zoom",
             W - MeasureText("WASD move   SPACE/LMB swing   SHIFT/RMB roll   hold F raise lantern   Q/E turn view   wheel zoom", 14) - 20, H - 26, 14, {150, 150, 175, 255});
    // tips, taught as the night goes
    const char* tip = nullptr;
    if (G.time < 12) tip = "The Unlit are shadow. Your blade only bites where light falls.";
    else if (G.time < 24) tip = "Lead them into the fire. Braziers and the Hearth burn them.";
    else if (G.time > 28 && G.time < 40) tip = "A brute swallows light. Fight it deep inside a fire, never by lantern alone.";
    if (G.deadT > 0) tip = "Your lantern is snuffed. The Hearth relights it, at a cost.";
    if (tip && G.state == PLAY) { int w = MeasureText(tip, 22); DrawRectangle(W / 2 - w / 2 - 14, 78, w + 28, 36, {10, 8, 14, 170}); DrawText(tip, W / 2 - w / 2, 86, 22, {245, 230, 200, 255}); }
    if (G.state != PLAY) {
        DrawRectangle(0, 0, W, H, G.state == WON ? Color{60, 30, 10, 120} : Color{0, 0, 0, 170});
        const char* h = G.state == WON ? "DAWN. THE HEARTH HOLDS." : "THE LAST LIGHT IS GONE.";
        DrawText(h, W / 2 - MeasureText(h, 48) / 2, H / 2 - 70, 48, G.state == WON ? Color{255, 220, 150, 255} : Color{180, 180, 210, 255});
        const char* s = TextFormat("Unlit burned: %d    Motes carried home: %d    Times snuffed: %d    Hearth: %d", G.kills, G.delivered, G.snuffs, (int)G.hearth);
        DrawText(s, W / 2 - MeasureText(s, 20) / 2, H / 2, 20, {230, 220, 200, 255});
        DrawText("R to face the night again", W / 2 - MeasureText("R to face the night again", 20) / 2, H / 2 + 40, 20, {200, 190, 170, 255});
    }
}

static Camera3D updateCamera(float dt) {
    Vector3 focus = {G.pp.x * 0.85f, 0, G.pp.z * 0.85f};  // pulls slightly toward the Hearth
    G.camFocus = Vector3Lerp(G.camFocus, focus, fminf(1, dt * 5));
    Camera3D cam{};
    float pitch = 60 * DEG2RAD;
    cam.target = G.camFocus;
    cam.position = {G.camFocus.x + sinf(G.camYaw) * cosf(pitch) * G.camDist, sinf(pitch) * G.camDist, G.camFocus.z + cosf(G.camYaw) * cosf(pitch) * G.camDist};
    if (G.shake > 0) { cam.position.x += frand(-1, 1) * G.shake * 0.4f; cam.position.y += frand(-1, 1) * G.shake * 0.4f; }
    cam.up = {0, 1, 0}; cam.fovy = 40; cam.projection = CAMERA_PERSPECTIVE;
    return cam;
}

// ---------------------------------------------------------------- main
int main(int argc, char** argv) {
    buildWorld();
    if (argc > 1 && !strcmp(argv[1], "--sim")) {
        int runs = argc > 2 ? atoi(argv[2]) : 10, wins = 0;
        for (int r = 0; r < runs; r++) {
            resetGame(100 + r); float lowest = G.hearth;
            while (G.state == PLAY) { update(1 / 60.0f, autopilot()); lowest = fminf(lowest, G.hearth); }
            wins += G.state == WON;
            printf("run %2d: %s at %5.1fs  hearth %5.1f (low %5.1f)  kills %3d  delivered %3d  snuffed %d  braziers %.2f %.2f %.2f\n", r,
                   G.state == WON ? "WON " : "LOST", G.time, G.hearth, lowest, G.kills, G.delivered, G.snuffs, G.braz[0].fuel, G.braz[1].fuel, G.braz[2].fuel);
        }
        printf("autopilot won %d of %d\n", wins, runs);
        return 0;
    }
    float shotAt = -1; const char* shotFile = nullptr;
    if (argc > 3 && !strcmp(argv[1], "--shot")) { shotAt = (float)atof(argv[2]); shotFile = argv[3]; }

    SetConfigFlags(FLAG_MSAA_4X_HINT | FLAG_WINDOW_RESIZABLE | (shotFile ? 0 : FLAG_VSYNC_HINT));
    InitWindow(1280, 720, "Hearthward - night fight spike");
    SetTargetFPS(60);
    initLighting();
    resetGame(1);
    float t = 0;
    if (shotFile) {
        while (G.time < shotAt && G.state == PLAY) { update(1 / 60.0f, autopilot()); t += 1 / 60.0f; updateCamera(1 / 60.0f); }
    }
    while (!WindowShouldClose()) {
        float dt = fminf(GetFrameTime(), 1 / 30.0f); t += dt;
        Input in;
        if (!shotFile) {
            in.move.x = (IsKeyDown(KEY_D) || IsKeyDown(KEY_RIGHT)) - (IsKeyDown(KEY_A) || IsKeyDown(KEY_LEFT));
            in.move.y = (IsKeyDown(KEY_W) || IsKeyDown(KEY_UP)) - (IsKeyDown(KEY_S) || IsKeyDown(KEY_DOWN));
            in.swing = IsKeyPressed(KEY_SPACE) || IsKeyPressed(KEY_J) || IsMouseButtonPressed(MOUSE_BUTTON_LEFT);
            in.roll = IsKeyPressed(KEY_LEFT_SHIFT) || IsKeyPressed(KEY_K) || IsMouseButtonPressed(MOUSE_BUTTON_RIGHT);
            in.raise = IsKeyDown(KEY_F) || IsKeyDown(KEY_L);
            if (IsKeyPressed(KEY_Q)) G.camYawT -= PI / 4;
            if (IsKeyPressed(KEY_E)) G.camYawT += PI / 4;
            G.camDist = Clamp(G.camDist - GetMouseWheelMove() * 1.5f, 10, 36);
            if (IsKeyPressed(KEY_R)) resetGame((unsigned)GetTime() * 1000 + 1);
        } else { in = autopilot(); dt = 1 / 60.0f; }
        update(dt, in);
        Camera3D cam = updateCamera(dt);
        BeginDrawing();
        float dawn = Clamp((G.time - (cfg::NIGHT_LEN - 20)) / 20, 0, 1); if (G.state == WON) dawn = 1;
        ClearBackground(mixC({8, 8, 18, 255}, {70, 44, 56, 255}, dawn));
        drawWorld(cam, t);
        drawHUD(cam, t);
        EndDrawing();
        if (shotFile) {
            static int frames = 0;
            if (++frames == 3) { Image img = LoadImageFromScreen(); ExportImage(img, shotFile); UnloadImage(img); break; }
        }
    }
    CloseWindow();
    return 0;
}
