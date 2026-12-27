// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The rules of the flight: the clock, the gates, restarts, the wind that builds, the graded landing,
// medals and the short coaching lines. It reads the aircraft and the ground and draws nothing.
'use strict';
(function () {
  const T = IC.tune, R = IC.RUNWAY, LAST = IC.gates.length, KEY = 'island-circuit.best';
  const RZ = R.z, EAST = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
  const num = (v, d) => Number.isFinite(v) ? v : d;
  const ramp = (v, a, b) => IC.sat((v - a) / Math.max(1e-6, b - a));

  // Each gate's own axes, so an opening is tested square to the way it faces.
  const FRAMES = IC.gates.map(g => {
    const side = new THREE.Vector3().crossVectors(g.dir, UP).normalize();
    return { side, up: new THREE.Vector3().crossVectors(side, g.dir).normalize() };
  });

  // ---- What the coach says: [keyboard, gamepad]. Fixed strings, so nothing is built while flying ----
  const SAY = {
    throttle: ['Hold Shift for full throttle', 'Hold the right trigger for full throttle'],
    straight: ['Keep it straight with Q and E', 'Keep it straight with the bumpers'],
    rotate: ['Pull up: hold S', 'Pull up: left stick back'],
    rotateInv: ['Pull up: hold W', 'Pull up: left stick forward'],
    gearUp: ['Wheels up: press G', 'Wheels up: press X'],
    lineUp: ['Steer with A and D. Fly through gate 1', 'Steer with the left stick. Fly through gate 1'],
    dive: ['Gate 2 is low. Nose down: turn height into speed', 0],
    climb: ['Now spend the speed: pull up and climb to gate 3', 0],
    windLeft: ['Wind from the left. Point the nose a little left to hold your line', 0],
    windRight: ['Wind from the right. Point the nose a little right to hold your line', 0],
    canyon: ['Canyon ahead. Small moves, and stay near the middle', 0],
    climbOut: ['Full throttle and climb, up into the cloud', 0],
    descend: ['Nose down along the cliffs to gate 8', 0],
    slow: ['Slow down for landing: hold Z or Ctrl', 'Slow down for landing: hold the left trigger'],
    flaps: ['Flaps down: press F', 'Flaps down: press B'],
    gearDown: ['Wheels down: press G', 'Wheels down: press X'],
    approach: ['Line up with the runway and let it sink gently', 0],
    flare: ['Close the throttle and ease the nose up', 0],
    brake: ['Brake: hold B', 'Brake: hold A'],
    gearWarn: ['The wheels are still up. Press G', 'The wheels are still up. Press X'],
    around: ['Missed the runway. Climb, turn back and try again, or press R', 'Missed the runway. Climb, turn back and try again, or press Back'],
    offField: ['Too far from the runway. Press R to try the approach again', 'Too far from the runway. Press Back to try the approach again'],
    farOut: ['Turn back to the island', 0],
    hurry: ['30 seconds left', 0],
  };
  const stuckSay = [], missSay = [];
  for (let i = 0; i <= LAST; i++) {
    const to = i ? 'gate ' + i : 'the runway';
    stuckSay.push(['Press R to go back to ' + to, 'Press Back to go back to ' + to]);
    missSay.push(['Missed gate ' + (i + 1) + '. Turn back, or press R', 'Missed gate ' + (i + 1) + '. Turn back, or press Back']);
  }
  const CRASH = { water: 'Into the sea', tree: 'Hit a tree', building: 'Hit a building', gear: 'The landing gear broke', ground: 'Hit the ground' };

  /** 292.34 -> "4:52.3". */
  function clockText(s) { const n = Math.round(num(s, 0) * 10), m = Math.floor(n / 600), r = (n - m * 600) / 10; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }

  function readBest() {
    const b = { assisted: null, unassisted: null };
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in b) if (s && Number.isFinite(s[k]) && s[k] > 0) b[k] = s[k]; } catch (err) { /* private window */ }
    return b;
  }

  /** Builds the rules around the play state S and the aircraft fl. hooks: onGate(i), onCrash, onRespawn, onResult, onMiss. */
  function create(S, fl, hooks) {
    hooks = hooks || {};
    const fire = (name, a) => { if (hooks[name]) hooks[name](a); };
    const env = { wind: 0, turb: 0 };
    const goal = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), isRunway: false, dist: 0 };
    const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    const bests = readBest();
    const seen = {}, used = {}, learned = {}; // seconds a line has shown; coach lines finished with; stages mastered
    let clockOn = false, assisted = true, crashT = 0, sinceRespawn = 9, near = Infinity, stopT = 0, airT = 0, stillT = 0, touchedStrip = false, coach = null;
    if (bests.assisted || bests.unassisted) for (let i = 0; i <= LAST; i++) learned[i] = true; // has finished before: no lessons

    const ground = (x, z) => IC.World ? num(IC.World.height(x, z), 0) : 0;
    const onStrip = (x, z) => x >= R.x0 && x <= R.x1 && Math.abs(z - RZ) <= R.width / 2;
    const onField = (x, z) => x >= R.x0 - T.course_field_x && x <= R.x1 + T.course_field_x && Math.abs(z - RZ) <= T.course_field_z;
    const line = id => { const s = SAY[id]; return s[1] && IC.Input && IC.Input.lastDevice === 'pad' ? s[1] : s[0]; };
    const pick = s => IC.Input && IC.Input.lastDevice === 'pad' ? s[1] : s[0];
    const hold = (throttle, gear) => { if (IC.Input && IC.Input.setCommand) IC.Input.setCommand({ throttle, gear, flaps: 0 }); };

    // ---- Placing the aircraft -----------------------------------------------------------------
    function toRunway() {
      p.set(IC.START.x, R.y + 1.5, IC.START.z);
      IC.Flight.reset(fl, { pos: p, dir: EAST, speed: 0, throttle: 0, onGround: true });
      fl.surf.gear = 1; fl.surf.flaps = 0; hold(0, 1);
    }
    // Is the straight line ahead of a restart clear of land, trees and buildings?
    function clear(from, dir, dist) {
      for (let s = 0; s <= dist; s += 15) for (let w = -1; w <= 1; w++) {
        q.copy(from).addScaledVector(dir, s); q.x -= dir.z * w * 14; q.z += dir.x * w * 14;
        const g = ground(q.x, q.z);
        if (q.y < (g > 0 ? g + T.course_restart_clear : 12)) return false;
        if (!w && IC.World && IC.World.collide && IC.World.collide(q, 9)) return false;
      }
      return true;
    }
    function toGate(i) {
      const g = IC.gates[i]; p.copy(g.pos); d.copy(g.dir);
      // The gate stands on clear air, so the first look normally passes. If a hill does stand in the way,
      // point the nose up in small steps, then start higher, until there are five clear seconds ahead.
      let slope = Math.asin(IC.clamp(g.dir.y, -1, 1));
      const flat = Math.max(1e-3, Math.hypot(g.dir.x, g.dir.z)), hx = g.dir.x / flat, hz = g.dir.z / flat;
      for (let k = 0; k < 24 && !clear(p, d, T.course_restart_speed * 5); k++) {
        if (slope < 0.2) slope = Math.min(0.2, slope + 0.05); else p.y += 12;
        d.set(hx * Math.cos(slope), Math.sin(slope), hz * Math.cos(slope));
      }
      IC.Flight.reset(fl, { pos: p, dir: d, speed: T.course_restart_speed, throttle: T.course_restart_throttle, onGround: false });
      fl.surf.gear = 0; fl.surf.flaps = 0; hold(T.course_restart_throttle, 0);
    }
    function windFor(gate) { return gate < 3 ? 0 : gate === 3 ? T.course_wind_canyon * 0.75 : gate < 6 ? T.course_wind_canyon : gate < LAST ? T.course_wind_out : T.course_wind_land; }
    function turbFor(gate) { return gate < 3 ? 0 : gate === 3 ? T.course_turb_canyon * 0.6 : gate < 6 ? T.course_turb_canyon : gate < LAST ? T.course_turb_out : T.course_turb_land; }

    /** Back to the last gate passed, or the runway before gate 1. The clock keeps running. */
    function respawn() {
      if (S.phase === 'done') return;
      if (S.gate > 0) toGate(S.gate - 1); else toRunway();
      fl.crashed = false; // Flight.reset clears it too; a restart must never leave it set
      S.phase = S.gate === 0 ? 'roll' : S.gate < LAST ? 'fly' : 'land';
      S.missed = false; S.landing = null; S.prompt = '';
      crashT = stopT = airT = sinceRespawn = 0; near = Infinity; coach = null; touchedStrip = false;
      env.wind = windFor(S.gate) * 0.4; env.turb = 0; // calm air for the first moments, then it builds again
      for (const k in seen) seen[k] = 0;
      for (const c of LESSONS) if (c.stage === S.gate) used[c.id] = false;
      fire('onRespawn');
    }

    /** A fresh flight: on the runway, engine idling, clock at zero. */
    function start() {
      S.t = 0; S.time = 0; S.timeLeft = T.course_time_limit; S.phase = 'roll'; S.gate = 0; S.splits = []; S.crashes = 0;
      S.prompt = ''; S.missed = false; S.landing = null; S.result = null; S.gained = '';
      clockOn = false; assisted = !!IC.settings.assist; crashT = stopT = airT = 0; sinceRespawn = 9; near = Infinity; touchedStrip = false; coach = null;
      env.wind = env.turb = 0;
      for (const k in seen) seen[k] = 0;
      for (const k in used) used[k] = false;
      toRunway(); fl.crashed = false;
    }

    // ---- Gates --------------------------------------------------------------------------------
    function gates(dt) {
      const i = S.gate; if (i >= LAST) return;
      const g = IC.gates[i], f = FRAMES[i];
      a.copy(fl.prevPos).sub(g.pos); b.copy(fl.pos).sub(g.pos);
      const s0 = a.dot(g.dir), s1 = b.dot(g.dir);
      if (s0 <= 0 && s1 > 0 && a.distanceToSquared(b) < 1e4) { // a longer jump is a restart, not flying
        const k = -s0 / Math.max(1e-6, s1 - s0); a.lerp(b, k);
        if (Math.abs(a.dot(f.side)) <= g.half && Math.abs(a.dot(f.up)) <= g.half) {
          S.splits.push(S.time - (1 - k) * dt); S.gate = i + 1; S.missed = false; near = Infinity;
          S.phase = S.gate === LAST ? 'land' : 'fly'; learned[i] = true;
          S.gained = S.gate + ' of ' + LAST + ' gates';
          fire('onGate', i); return;
        }
      }
      const dist = b.length(); near = Math.min(near, dist);
      if (!S.missed) {
        if (s1 > T.course_miss_beyond || dist > near + T.course_miss_away) { S.missed = true; fire('onMiss'); }
      } else if (s1 < -60 && dist < T.course_miss_away * 2.5 && fl.vel.dot(b) < 0) { S.missed = false; near = dist; } // back in front of it and closing
    }

    // ---- Landing ------------------------------------------------------------------------------
    function grade(L, stoppedOff) {
      let loss = 45 * ramp(L.sink, T.course_sink_good, T.course_sink_bad) + 30 * ramp(L.offset, T.course_offset_good, T.course_offset_bad)
        + 20 * ramp(L.speed, T.course_touch_good, T.course_touch_bad) + Math.min(30, 10 * L.bounces) + (touchedStrip ? 0 : 30);
      if (stoppedOff) loss = Math.max(55, loss + 35); // a D at best
      L.grade = loss <= 15 ? 'A' : loss <= 30 ? 'B' : loss <= 50 ? 'C' : loss <= 70 ? 'D' : 'E';
      L.penalty = L.grade === 'A' ? 0 : L.grade === 'B' ? T.course_penalty_b : L.grade === 'C' ? T.course_penalty_c : L.grade === 'D' ? T.course_penalty_d : T.course_penalty_e;
    }
    function touch(sink, speed) {
      touchedStrip = onStrip(fl.pos.x, fl.pos.z);
      S.landing = { sink: Math.abs(num(sink, 0)), offset: Math.abs(fl.pos.z - RZ), speed: num(speed, fl.vel.length()), bounces: 0, grade: '', penalty: 0 };
      grade(S.landing, false);
    }
    function landing(dt, speed) {
      const w = fl.wheels, mains = w && w.length > 2 ? w[1].on || w[2].on : fl.onGround;
      for (let i = 0; i < fl.events.length; i++) {
        const e = fl.events[i];
        if (e.type !== 'touchdown' || e.wheel === 0 || e.wheel === 'nose') continue;
        if (!S.landing) touch(e.sink, e.speed);
        else if (airT > T.course_bounce_gap) { S.landing.bounces++; grade(S.landing, false); }
        airT = 0;
      }
      airT = mains ? 0 : airT + dt;
      if (S.landing && airT > 4 && num(fl.air.agl, 0) > 15) S.landing = null; // went around: the next touch is a new landing
      stopT = fl.onGround && speed < 2 ? stopT + dt : 0;
      if (stopT < 0.7 || !onField(fl.pos.x, fl.pos.z)) return;
      const on = onStrip(fl.pos.x, fl.pos.z);
      if (!S.landing) touch(0, speed);
      grade(S.landing, !on);
      finish(true, on ? 'Stopped on the runway' : 'Stopped beside the runway');
    }

    // ---- The end ------------------------------------------------------------------------------
    function finish(ok, reason) {
      const time = S.time, total = time + (ok && S.landing ? S.landing.penalty : 0), kind = assisted ? 'assisted' : 'unassisted';
      let medal = '', isBest = false;
      if (ok) {
        medal = total <= T.course_gold ? 'gold' : total <= T.course_silver ? 'silver' : total <= T.course_bronze ? 'bronze' : '';
        isBest = bests[kind] === null || total < bests[kind];
        if (isBest) { bests[kind] = total; try { localStorage.setItem(KEY, JSON.stringify(bests)); } catch (err) { /* private window */ } }
        learned[LAST] = true;
        S.gained = (medal ? medal[0].toUpperCase() + medal.slice(1) : 'Finished') + ': ' + clockText(total) + ', landing ' + S.landing.grade;
      } else S.gained = S.gate === LAST ? 'All ' + LAST + ' gates, but not home in time' : S.gate ? 'Reached gate ' + S.gate + ' of ' + LAST : 'Gate 1 still ahead';
      S.phase = 'done'; S.prompt = ''; S.missed = false;
      S.result = { ok, reason, time, total, medal, best: bests[kind], isBest };
      fire('onResult', S.result);
    }

    // ---- Coaching. One lesson at a time, each tied to what the aircraft is doing. A lesson goes when it is
    // done, or after `max` seconds, and does not return unless a restart puts the player before it again. ---
    const sea = () => fl.air.agl, air = () => !fl.onGround;
    const windSide = () => { const n = Math.hypot(fl.vel.x, fl.vel.z) || 1; return (fl.wind.z * fl.vel.x - fl.wind.x * fl.vel.z) / n; }; // + blows toward our right
    const toAim = () => R.x0 - fl.pos.x;
    const LESSONS = [
      { id: 'throttle', stage: 0, max: 1e9, when: () => fl.onGround && fl.surf.throttle < 0.85 && fl.air.ias < 25, done: () => fl.surf.throttle >= 0.85 },
      { id: 'straight', stage: 0, max: 5, when: () => fl.onGround && fl.air.ias > 8 && fl.air.ias < 22, done: () => fl.air.ias > T.course_rotate_speed - 3 },
      { id: 'rotate', stage: 0, max: 1e9, when: () => fl.onGround && fl.air.ias >= T.course_rotate_speed, done: () => air() && sea() > 3 },
      { id: 'gearUp', stage: 0, max: 9, when: () => air() && sea() > 8 && fl.air.vs > 0 && fl.surf.gear > 0.95, done: () => fl.surf.gear <= 0.95 },
      { id: 'lineUp', stage: 0, max: 6, when: () => air() && sea() > 12 && fl.surf.gear <= 0.95, done: () => false },
      { id: 'dive', stage: 1, max: 6, when: () => fl.pos.y > 45, done: () => fl.pos.y < 40 },
      { id: 'climb', stage: 2, max: 6, when: () => true, done: () => fl.pos.y > 130 },
      { id: 'windLeft', stage: 3, max: 6, when: () => windSide() > 1, done: () => windSide() < 0.4 },
      { id: 'windRight', stage: 3, max: 6, when: () => windSide() < -1 && !used.windLeft, done: () => windSide() > -0.4 },
      { id: 'canyon', stage: 3, max: 6, when: () => fl.pos.distanceTo(IC.gates[3].pos) < 750, done: () => false },
      { id: 'climbOut', stage: 5, max: 6, when: () => true, done: () => fl.pos.y > 330 },
      { id: 'descend', stage: 7, max: 6, when: () => fl.pos.y > 450, done: () => fl.pos.y < 400 },
      { id: 'slow', stage: 8, max: 12, when: () => air() && fl.air.ias > T.course_slow_speed, done: () => fl.air.ias < T.course_slow_speed || fl.surf.throttle < 0.12 },
      { id: 'flaps', stage: 8, max: 9, when: () => air() && fl.surf.flaps < 0.2 && fl.air.ias < T.course_slow_speed + 12 && toAim() < 2100, done: () => fl.surf.flaps > 0.2 },
      { id: 'gearDown', stage: 8, max: 9, when: () => air() && fl.surf.gear < 0.05 && toAim() < 2000, done: () => fl.surf.gear > 0.05 },
      { id: 'approach', stage: 8, max: 7, when: () => air() && toAim() < 1300 && toAim() > 150, done: () => toAim() < 60 },
      { id: 'flare', stage: 8, max: 7, when: () => air() && sea() < 10 && fl.pos.x > R.x0 - 60 && fl.pos.x < R.x1 && fl.surf.gear > 0.5, done: () => fl.onGround },
      { id: 'brake', stage: 8, max: 8, when: () => fl.onGround && fl.vel.length() > 5, done: () => fl.surf.brake > 0.5 || fl.vel.length() < 5 },
    ];
    // A line for a lasting state: shown for `max` seconds, then quiet until the state ends and comes back.
    function notice(id, on, max, dt) {
      if (!on) { seen[id] = 0; return false; }
      seen[id] = (seen[id] || 0) + dt; return seen[id] <= max;
    }
    function prompt(dt, speed) {
      const land = S.phase === 'land', out = Math.hypot(fl.pos.x, fl.pos.z), high = fl.pos.y - R.y;
      const past = land && air() && fl.pos.x > R.x1 + 40 && fl.vel.x > 0;
      const aimX = fl.pos.x - (R.x0 + T.course_aim_x), away = Math.hypot(aimX, fl.pos.z - RZ);
      if (land) near = Math.min(near, away);
      stillT = S.gate === 0 && fl.onGround && speed < 1 && fl.surf.throttle < 0.1 ? stillT + dt : 0;
      const lost = land && air() && (past || away > near + 900);
      const stuck = fl.onGround && speed < 2 && S.time > 4 && S.gate > 0 && !(land && onField(fl.pos.x, fl.pos.z));
      if (out > T.course_far_warn) return line('farOut');
      if (stuck) return land ? line('offField') : pick(stuckSay[S.gate]);
      if (S.missed) return pick(missSay[S.gate]);
      if (land && air() && fl.surf.gear < 0.02 && high < T.course_gear_warn && away < 3000 && num(fl.air.vs, 0) < 3) return line('gearWarn');
      if (notice('around', lost, 9, dt)) return line('around');
      if (notice('hurry', S.timeLeft < 30, 4, dt)) return line('hurry');
      if (learned[S.gate]) { coach = null; return stillT > 5 ? line('throttle') : ''; } // someone who has flown before gets help only if they sit still
      if (coach && coach.stage !== S.gate) coach = null;
      if (coach) {
        coach.shown += dt;
        if (coach.done() || coach.shown > coach.max) { used[coach.id] = true; coach = null; }
      }
      if (!coach) for (const c of LESSONS) if (c.stage === S.gate && !used[c.id] && c.when()) { coach = c; c.shown = 0; break; }
      if (!coach) return '';
      return line(coach.id === 'rotate' && IC.settings.invertPitch ? 'rotateInv' : coach.id);
    }

    /** One fixed step of the rules, after Flight.step. input: IC.Input, read only for the restart key. */
    function step(dt, input) {
      if (S.phase === 'done') return;
      const speed = num(fl.vel.length(), 0);
      sinceRespawn += dt;
      if (IC.settings.assist) assisted = true; // help at any moment makes it an assisted flight
      if (!clockOn && (speed > 2 || fl.surf.throttle > 0.05)) clockOn = true;
      if (clockOn) S.time += dt;
      S.timeLeft = Math.max(0, T.course_time_limit - S.time);

      if (S.phase !== 'crashed') {
        let hit = fl.crashed ? 'ground' : '';
        for (let i = 0; i < fl.events.length; i++) if (fl.events[i].type === 'crash') { hit = fl.events[i].reason || 'ground'; break; }
        if (hit) {
          S.phase = 'crashed'; S.crashes++; S.missed = false; S.landing = null; crashT = 0; coach = null;
          S.prompt = (CRASH[hit] || CRASH.ground) + '. Back to ' + (S.gate ? 'gate ' + S.gate : 'the runway');
          fire('onCrash');
        }
      }
      if (S.timeLeft <= 0) { finish(false, 'Out of time'); return; }
      const again = input && input.pressed && input.pressed('KeyR') && sinceRespawn > 0.3;
      if (S.phase === 'crashed') {
        crashT += dt; if (crashT >= T.course_crash_wait || (again && crashT > 0.4)) respawn();
        return;
      }
      if (again || Math.hypot(fl.pos.x, fl.pos.z) > T.course_far_end) { respawn(); return; }

      const k = 1 - Math.exp(-T.course_wind_rate * dt);
      env.wind += (windFor(S.gate) - env.wind) * k; env.turb += (turbFor(S.gate) - env.turb) * k;
      if (S.phase === 'roll' && !fl.onGround && num(fl.air.agl, 0) > 4) S.phase = 'fly';
      gates(dt);
      if (S.phase === 'land') { landing(dt, speed); if (S.phase === 'done') return; }
      S.prompt = prompt(dt, speed);
    }

    /** The next gate, or the touchdown point on the runway. One reused object: read it, do not keep it. */
    function target() {
      goal.isRunway = S.gate >= LAST;
      if (goal.isRunway) { goal.pos.set(R.x0 + T.course_aim_x, R.y, RZ); goal.dir.copy(EAST); }
      else { const g = IC.gates[S.gate || 0]; goal.pos.copy(g.pos); goal.dir.copy(g.dir); }
      goal.dist = goal.pos.distanceTo(fl.pos);
      return goal;
    }
    /** Best total in seconds, or null. Assisted and unassisted flights keep their own; default is the current setting. */
    function best(kind) { return bests[kind || (IC.settings.assist ? 'assisted' : 'unassisted')]; }
    /** The totals to beat, in seconds. */
    function medalTimes() { return { gold: T.course_gold, silver: T.course_silver, bronze: T.course_bronze, limit: T.course_time_limit }; }

    return { env, start, step, respawn, target, best, medalTimes };
  }

  IC.Course = { create, clockText };
})();
