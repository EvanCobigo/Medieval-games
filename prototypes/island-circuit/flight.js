// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The flight model. Each wing panel, the tail, the fin, the body and each wheel feels its own local
// air or ground, and the aircraft moves by the sum of their forces. Angles in fl.air (alpha, beta,
// bank, pitch) are radians, heading is degrees, speeds are m/s. alpha > 0: air from below;
// beta > 0: the aircraft slips to its right; bank > 0: right wing down.
'use strict';
(function () {
  const { clamp, sat, lerp, smooth } = IC, RAD = Math.PI / 180, G = 9.81, RHO0 = 1.225, SUB = 4;

  // ---- Shape: fixed by the drawn aircraft, so it is not tuning ------------------------------------
  const DIHEDRAL = 4 * RAD, WASHOUT = 1.5 * RAD, SPAN = 10, CHORD = 1.4, WING_Y = -0.35, WING_Z = -0.2;
  const PANELS = [-4.2, -2.6, -0.9, 0.9, 2.6, 4.2].map(x => ({
    x, y: WING_Y + Math.abs(x) * Math.tan(DIHEDRAL), nx: -Math.sign(x) * Math.sin(DIHEDRAL), ny: Math.cos(DIHEDRAL),
    twist: -WASHOUT * Math.abs(x) / 5, flap: Math.abs(x) < 3 ? 1.5 : 0, // the flap covers two thirds of the span
    ail: Math.abs(x) > 4 ? 1 : Math.abs(x) > 2 ? 0.35 : 0, side: Math.sign(x),
  }));
  const AIL_ARM = 4.2 + 0.35 * 2.6, ROLL_X2 = 0.81 + 6.76 + 17.64; // sums over one side, for the roll gains
  const TAIL = { area: 2.9, x: 0.9, y: 0.1, z: 4.4, slope: 3.8, power: 0.5, stall: 17 * RAD, wash: 0.4, set: 0.1 * RAD };
  const FIN = { area: 1.6, y: 0.8, z: 4.3, slope: 3.2, power: 0.55, stall: 20 * RAD };
  const WHEELS = [
    { x: 0, z: -1.55, k: 0.56, grip: 35000, brake: 0 },
    { x: -1.35, z: 0.45, k: 1, grip: 80000, brake: 1 },
    { x: 1.35, z: 0.45, k: 1, grip: 80000, brake: 1 },
  ];
  const WHEEL_Y = -1.55, TRAVEL = 0.25, WHEEL_R = 0.2;
  // Points of the airframe that can touch. kind: nose (never survives speed), belly, tip.
  const HULL = [
    { x: 0, y: 0, z: -2.9, kind: 'nose' }, { x: 0, y: -0.55, z: -1.9, kind: 'belly' }, { x: 0, y: -0.62, z: 0.1, kind: 'belly' },
    { x: 0, y: -0.42, z: 2.2, kind: 'belly' }, { x: -5, y: 0, z: 0, kind: 'tip' }, { x: 5, y: 0, z: 0, kind: 'tip' },
    { x: 0, y: -0.1, z: 4.7, kind: 'tip' }, { x: 0, y: 1.7, z: 4.5, kind: 'nose' }, { x: 0, y: 1.15, z: 0.4, kind: 'nose' },
  ];
  // Where trees and buildings are felt: body, wing middles, wingtips. [x, y, z, radius]
  const BUMPERS = [[0, 0.1, -1.6, 0.9], [0, 0.2, 1.6, 0.9], [-2.7, -0.1, 0, 0.7], [2.7, -0.1, 0, 0.7], [-4.7, 0, 0, 0.4], [4.7, 0, 0, 0.4]];

  // ---- Tuning, read from config.js once a step ---------------------------------------------------
  const P = {};
  function readTune() {
    const t = IC.tune;
    P.m = t.fl_mass; P.ix = t.fl_inertiaPitch; P.iy = t.fl_inertiaYaw; P.iz = t.fl_inertiaRoll;
    P.S = t.fl_wingArea; P.cla = t.fl_liftSlope; P.cl0 = t.fl_lift0; P.stall = t.fl_stallDeg * RAD; P.cd0 = t.fl_wingDrag;
    P.body = t.fl_bodyDrag; P.gear = t.fl_gearDrag; P.flapL = t.fl_flapLift; P.flapD = t.fl_flapDrag; P.ail = t.fl_aileronLift;
    P.elev = t.fl_elevatorDeg * RAD; P.rud = t.fl_rudderDeg * RAD; P.T0 = t.fl_thrust; P.V1 = t.fl_thrustFade; P.spool = t.fl_spool;
    P.torque = t.fl_torque; P.pf = t.fl_pFactor; P.windMax = t.fl_windMax; P.gust = t.fl_gust; P.gustSpin = t.fl_gustSpin; P.rough = t.fl_canyonRough;
    P.spring = t.fl_wheelSpring; P.damp = t.fl_wheelDamp; P.roll = t.fl_rollFriction; P.brake = t.fl_brake; P.grip = t.fl_tyreGrip; P.steer = t.fl_steerDeg * RAD;
    P.gearSink = t.fl_gearSink; P.bellySink = t.fl_bellySink; P.tipSink = t.fl_tipSink; P.scrape = t.fl_scrapeSpeed; P.rub = t.fl_bellyFriction;
    P.bank = t.fl_maxBankDeg * RAD; P.rollRate = t.fl_rollRate; P.gUp = t.fl_gUp; P.gDown = t.fl_gDown; P.aMax = t.fl_maxAlphaDeg * RAD;
    P.pitch = t.fl_maxPitchDeg * RAD; P.hold = t.fl_holdGain; P.climbOut = t.fl_climbOutDeg * RAD; P.level = t.fl_rigLevel; P.flareRate = t.fl_flareRateDeg * RAD; P.flareTop = t.fl_flareTopDeg * RAD; P.kq = t.fl_pitchDamp; P.kr = t.fl_yawDamp; P.trimV = t.fl_trimSpeed;
    P.kInd = 1 / (Math.PI * 0.8 * SPAN * SPAN / P.S); // drag from lift
  }

  // ---- The world, or a flat strip when this file is tried on its own --------------------------------
  const nrm = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const ground = (x, z) => IC.World ? IC.World.height(x, z) : IC.RUNWAY.y;
  const groundNormal = (x, z) => { if (IC.World) IC.World.normal(x, z, nrm); else nrm.set(0, 1, 0); if (!(nrm.y > 0.05)) nrm.set(0, 1, 0); return nrm; };
  const paved = (x, z) => { const r = IC.RUNWAY; return x > r.x0 - 60 && x < r.x1 + 60 && Math.abs(z - r.z) < r.width / 2 + 1; };
  const wrap = a => a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;

  // ---- Air forces --------------------------------------------------------------------------------
  // Force and moment gathered in body axes, plus what the wing reports back.
  const A = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, cl: 0, sep: 0, alpha: 0 };
  let sCL = 0, sCD = 0, sSep = 0;
  // Lift and drag of a surface at any angle. Attached flow blends smoothly into a flat plate.
  function section(al, slope, cl0, dcl, stall, cd0, kInd) {
    const s = Math.sin(al), c = Math.cos(al), a = Math.abs(al);
    const x = (a - stall + 0.06 * dcl * al / (a + 0.05)) / 0.014; // a drooped surface lets go sooner
    const on = x > 30 ? 0 : x < -30 ? 1 : 1 / (1 + Math.exp(x)), cl = cl0 + slope * al + dcl;
    sCL = on * cl + (1 - on) * (2.1 * s * c + 0.3 * dcl * c);
    sCD = cd0 + on * Math.min(cl * cl, 6) * kInd + (1 - on) * (1.8 * s * s + 0.02);
    sSep = 1 - on;
  }
  // v: body velocity through the air, w: turn rate through the air. ctl: {ail, elev, rud, flap, gear, thrust, eps, ge}.
  function airForces(vx, vy, vz, wx, wy, wz, rho, ctl) {
    let fx = 0, fy = 0, fz = 0, mx = 0, my = 0, mz = 0, clSum = 0, sepSum = 0, aMax = -9;
    const hr = 0.5 * rho, g16 = 16 * ctl.ge, phi = g16 * g16 / (1 + g16 * g16), near = ctl.ge < 1 ? 1 + 0.1 * (1 - ctl.ge) * (1 - ctl.ge) : 1;
    const area = P.S / 6;
    for (let i = 0; i < 6; i++) {
      const p = PANELS[i], ry = p.y, rx = p.x;
      const ux = vx + wy * WING_Z - wz * ry, uy = vy + wz * rx - wx * WING_Z, uz = vz + wx * ry - wy * rx;
      const un = ux * p.nx + uy * p.ny, sp = Math.sqrt(un * un + uz * uz); if (sp < 0.05) continue;
      const al = Math.atan2(-un, -uz) + p.twist, flap = ctl.flap * p.flap;
      section(al, P.cla * near, P.cl0, P.flapL * flap - P.ail * p.ail * p.side * ctl.ail, P.stall, P.cd0 + P.flapD * flap, P.kInd * phi);
      const q = hr * sp * sp * area, L = q * sCL / sp, D = q * sCD / sp, n = -uz * L - un * D, bz = un * L - uz * D, bx = n * p.nx, by = n * p.ny;
      fx += bx; fy += by; fz += bz;
      mx += ry * bz - WING_Z * by - q * CHORD * (0.04 + 0.16 * flap) * (1 - sSep); my += WING_Z * bx - rx * bz; mz += rx * by - ry * bx;
      clSum += sCL / 6; sepSum += sSep / 6; if (al > aMax) aMax = al;
    }
    // the propeller's wash reaches the tail a little
    const Vf = Math.max(0, -vz), slip = 0.22 * (Math.sqrt(Vf * Vf + 2 * Math.max(0, ctl.thrust) / (rho * 3.46)) - Vf);
    for (let s = -1; s < 2; s += 2) {
      const rx = s * TAIL.x, uy = vy + wz * rx - wx * TAIL.z, uz = vz + wx * TAIL.y - wy * rx - slip, sp = Math.sqrt(uy * uy + uz * uz); if (sp < 0.05) continue;
      section(Math.atan2(-uy, -uz) + TAIL.set - ctl.eps - TAIL.power * P.elev * ctl.elev, TAIL.slope, 0, 0, TAIL.stall, 0.009, 0.08);
      const q = hr * sp * TAIL.area / 2, by = q * (-uz * sCL - uy * sCD), bz = q * (uy * sCL - uz * sCD);
      fy += by; fz += bz; mx += TAIL.y * bz - TAIL.z * by; my -= rx * bz; mz += rx * by;
    }
    {
      const ux = vx + wy * FIN.z - wz * FIN.y, uz = vz + wx * FIN.y - slip, sp = Math.sqrt(ux * ux + uz * uz);
      if (sp > 0.05) {
        section(Math.atan2(-ux, -uz) - FIN.power * P.rud * ctl.rud, FIN.slope, 0, 0, FIN.stall, 0.01, 0.1);
        const q = hr * sp * FIN.area, bx = q * (-uz * sCL - ux * sCD), bz = q * (ux * sCL - uz * sCD);
        fx += bx; fz += bz; mx += FIN.y * bz; my += FIN.z * bx; mz -= FIN.y * bx;
      }
    }
    // body and wheels: plain drag, with more area sideways than nose-on
    const V = Math.sqrt(vx * vx + vy * vy + vz * vz), qv = hr * V;
    const bx = -qv * vx * 1.6, by = -qv * vy * 1.2, bz = -qv * vz * P.body, gz = -qv * vz * P.gear * ctl.gear, gx = -qv * vx * 0.3 * ctl.gear;
    fx += bx + gx; fy += by; fz += bz + gz; mx += 0.3 * by - 1.1 * gz; my += -0.3 * bx; mz += 1.1 * gx;
    // the engine: pull, torque reaction, and more pull from the down-going blade at an angle
    const T = ctl.thrust;
    fz -= T; my += T * P.pf * (V > 1 ? clamp(-vy / Math.max(V, 12), -0.5, 0.5) : 0); mz += T * P.torque;
    A.fx = fx; A.fy = fy; A.fz = fz; A.mx = mx; A.my = my; A.mz = mz; A.cl = clSum; A.sep = sepSum; A.alpha = aMax;
  }
  const density = y => RHO0 * Math.pow(Math.max(0.2, 1 - 2.2558e-5 * Math.max(0, y)), 4.2559);
  const maxThrust = (V, rho) => P.T0 * rho / RHO0 / Math.sqrt(1 + (V / P.V1) * (V / P.V1));
  const washOf = cl => TAIL.wash * cl / P.cla;

  // ---- Steady flight, solved: the angle, elevator and thrust that hold a straight path --------------
  const tc = { ail: 0, elev: 0, rud: 0, flap: 0, gear: 0, thrust: 0, eps: 0, ge: 9 };
  /** Solve straight flight at speed V on a path climbing gamma (rad). out: {alpha, elev, thrust}. */
  function solveTrim(V, gamma, rho, flap, gear, out) {
    let al = 0.03, el = 0; const W = P.m * G; tc.flap = flap; tc.gear = gear; tc.thrust = 0; tc.eps = 0;
    let r1 = 0, r2 = 0, drag = 0;
    const run = (a, e) => {
      const s = Math.sin(a), c = Math.cos(a); tc.elev = e;
      for (let k = 0; k < 3; k++) { airForces(0, -V * s, -V * c, 0, 0, 0, rho, tc); tc.eps = washOf(A.cl); }
      airForces(0, -V * s, -V * c, 0, 0, 0, rho, tc);
      r1 = (A.fy * c - A.fz * s - W * Math.cos(gamma)) / W; r2 = A.mx / W; drag = A.fy * s + A.fz * c + W * Math.sin(gamma);
    };
    for (let it = 0; it < 14; it++) {
      run(al, el); tc.thrust = Math.max(0, tc.thrust + drag); run(al, el);
      const a0 = r1, b0 = r2, h = 1e-3; run(al + h, el); const a1 = (r1 - a0) / h, b1 = (r2 - b0) / h; run(al, el + h); const a2 = (r1 - a0) / h, b2 = (r2 - b0) / h;
      const det = a1 * b2 - a2 * b1; if (Math.abs(det) < 1e-6) break;
      al = clamp(al - clamp((a0 * b2 - a2 * b0) / det, -0.05, 0.05), -0.2, 13 * RAD); el = clamp(el - clamp((a1 * b0 - a0 * b1) / det, -0.3, 0.3), -1, 1);
    }
    run(al, el); out.alpha = al; out.elev = el; out.thrust = tc.thrust; out.eps = tc.eps;
    return out;
  }

  // ---- Create and reset ---------------------------------------------------------------------------
  /** Make the aircraft's state. Every field of the contract is there; `_` holds this file's own memory. */
  function create() {
    const wheel = () => ({ on: false, comp: 0, slip: 0, spin: 0, x: 0, z: 0 });
    const fl = {
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), quat: new THREE.Quaternion(), om: new THREE.Vector3(),
      prevPos: new THREE.Vector3(), prevQuat: new THREE.Quaternion(),
      surf: { elevator: 0, aileron: 0, rudder: 0, flaps: 0, throttle: 0, gear: 1, brake: 0 },
      air: { ias: 0, tas: 0, alpha: 0, beta: 0, g: 1, vs: 0, heading: 90, stall: 0, buffet: 0, rpm: 700, thrust: 0, agl: 0, bank: 0, pitch: 0, energy: 0 },
      wheels: [wheel(), wheel(), wheel()], events: [], crashed: false, onGround: true, wind: new THREE.Vector3(),
      _: {
        trim: { alpha: 0, elev: 0, thrust: 0, eps: 0 }, trimKey: NaN, start: { alpha: 0, elev: 0, thrust: 0, eps: 0 },
        ctl: { ail: 0, elev: 0, rud: 0, flap: 0, gear: 1, thrust: 0, eps: 0, ge: 9 },
        w: [0, 1, 2].map(() => ({ dl: 0, ds: 0, rate: 0, air: 9 })), slow: new Float64Array(6), slow2: new Float64Array(6), fast: new Float64Array(6), fast2: new Float64Array(6),
        wind0: new THREE.Vector3(), wind1: new THREE.Vector3(), rot0: new THREE.Vector3(), rot1: new THREE.Vector3(),
      },
    };
    readTune();
    reset(fl, { pos: tmp.set(IC.START.x, IC.RUNWAY.y, IC.START.z), dir: tmp2.set(1, 0, 0), speed: 0, throttle: 0, onGround: true });
    return fl;
  }
  const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), qa = new THREE.Quaternion(), dirv = new THREE.Vector3();
  function aim(fl, dir, pitch) { // point the nose along dir's compass direction with this pitch angle
    if (dir.x * dir.x + dir.z * dir.z > 1e-6) fl._.yaw = Math.atan2(-dir.x, -dir.z);
    fl.quat.setFromAxisAngle(UP, fl._.yaw || 0).multiply(qa.setFromAxisAngle(RIGHT, pitch)).normalize();
  }
  function trimStart(fl, air) { // stand the aircraft in steady flight for this air velocity
    const s = fl._, V = Math.max(air.length(), 1), gam = Math.asin(clamp(air.y / V, -1, 1));
    solveTrim(Math.max(V, 28), clamp(gam, -0.9, 0.9), density(fl.pos.y), fl.surf.flaps, fl.surf.gear, s.start);
    aim(fl, air, gam + s.start.alpha); s.elev = fl.surf.elevator = s.start.elev; s.ctl.eps = s.start.eps; s.alphaF = s.start.alpha;
    s.iq = 0; s.join = true;
  }
  /** Put the aircraft at pos flying (or standing) along dir. speed m/s, throttle 0..1 or left out for steady flight. */
  function reset(fl, o) {
    readTune();
    const s = fl._, su = fl.surf, a = fl.air, dir = dirv.copy(o.dir || tmp2.set(1, 0, 0)); if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0); dir.normalize();
    const speed = Math.max(0, +o.speed || 0);
    fl.crashed = false; fl.events.length = 0; fl.om.set(0, 0, 0); fl.wind.set(0, 0, 0); fl.onGround = !!o.onGround;
    for (const k of ['wind0', 'wind1', 'rot0', 'rot1']) s[k].set(0, 0, 0);
    s.slow.fill(0); s.slow2.fill(0); s.fast.fill(0); s.fast2.fill(0); s.tick = 0; s.enc = 0; s.cloud = 0; s.ridge = 0; s.bellyT = 9; s.choke = 1; s.scrapeT = 0;
    s.pe = s.pa = s.pr = 0; s.nRef = 1; s.bankRef = 0; s.iq = 0; s.ip = 0; s.gamRef = 0; s.elev = s.ail = s.rud = 0; s.alphaF = 0; s.gF = 1; s.fresh = true; s.join = true;
    s.stalled = false; s.airT = fl.onGround ? 0 : 9; s.agl = 0; s.headRef = NaN; s.ctl.ge = 9; s.ctl.eps = 0; s.rest = 0;
    su.elevator = su.aileron = su.rudder = su.brake = 0;
    const key = P.trimV + P.m * 7 + P.S * 13 + P.cla * 17 + P.cl0 * 19 + P.elev * 23 + P.body * 29;
    if (key !== s.trimKey) { solveTrim(P.trimV, 0, RHO0, 0, 0, s.trim); s.trimKey = key; }
    if (o.gear !== undefined) su.gear = +o.gear ? 1 : 0; else if (fl.onGround || speed < 45) su.gear = 1; else su.gear = 0;
    su.flaps = o.flaps !== undefined ? sat(+o.flaps) : 0;
    fl.pos.copy(o.pos); fl.vel.copy(dir).multiplyScalar(speed);
    if (fl.onGround) {
      // sit where the springs carry the weight: the nose wheel takes the share the distances give it
      su.gear = 1; const nose = P.m * G * 0.45 / 2 / (P.spring * 0.56), main = P.m * G * 1.55 / 4 / P.spring, pit = (main - nose) / 2;
      dir.y = 0; aim(fl, dir, pit); fl.pos.y = ground(fl.pos.x, fl.pos.z) - WHEEL_Y - main - 0.45 * pit; fl.vel.y = 0;
    } else trimStart(fl, fl.vel);
    const rho = density(fl.pos.y);
    su.throttle = s.eng = o.throttle === undefined ? (fl.onGround ? 0 : sat(s.start.thrust / maxThrust(speed, rho))) : sat(+o.throttle || 0);
    for (let i = 0; i < 3; i++) { const w = fl.wheels[i], h = s.w[i]; h.dl = h.ds = h.rate = 0; h.air = fl.onGround ? 0 : 9; w.on = fl.onGround; w.comp = fl.onGround ? 0.34 : 0; w.slip = 0; w.spin = 0; w.x = fl.pos.x; w.z = fl.pos.z; }
    fl.prevPos.copy(fl.pos); fl.prevQuat.copy(fl.quat);
    a.g = 1; a.stall = a.buffet = 0; rotate(fl); airData(fl); report(fl);
    return fl;
  }

  // ---- Per-substep frame: rotation matrix (columns are body right, up, back) and air data ------------
  const R = { xx: 1, xy: 0, xz: 0, yx: 0, yy: 1, yz: 0, zx: 0, zy: 0, zz: 1 }, D = { vx: 0, vy: 0, vz: 0, V: 0, alpha: 0, beta: 0, bank: 0, pitch: 0, gam: 0, gs: 0, rho: RHO0 };
  function rotate(fl) {
    const q = fl.quat, x = q.x, y = q.y, z = q.z, w = q.w;
    R.xx = 1 - 2 * (y * y + z * z); R.xy = 2 * (x * y + w * z); R.xz = 2 * (x * z - w * y);
    R.yx = 2 * (x * y - w * z); R.yy = 1 - 2 * (x * x + z * z); R.yz = 2 * (y * z + w * x);
    R.zx = 2 * (x * z + w * y); R.zy = 2 * (y * z - w * x); R.zz = 1 - 2 * (x * x + y * y);
  }
  function airData(fl) {
    const v = fl.vel, w = fl.wind, x = v.x - w.x, y = v.y - w.y, z = v.z - w.z;
    D.vx = x * R.xx + y * R.xy + z * R.xz; D.vy = x * R.yx + y * R.yy + z * R.yz; D.vz = x * R.zx + y * R.zy + z * R.zz;
    D.V = Math.sqrt(x * x + y * y + z * z); const ok = sat((D.V - 2) / 5); // no meaning when parked
    D.alpha = ok * Math.atan2(-D.vy, -D.vz); D.beta = ok * Math.atan2(D.vx, Math.sqrt(D.vy * D.vy + D.vz * D.vz) + 1e-6);
    D.bank = Math.atan2(-R.xy, R.yy); D.pitch = Math.asin(clamp(-R.zy, -1, 1));
    D.gs = v.length(); D.gam = Math.asin(clamp(v.y / Math.max(D.gs, 8), -1, 1)); D.rho = density(fl.pos.y);
  }

  // ---- The pilot's helper ---------------------------------------------------------------------------
  function controls(fl, cmd, env, dt) {
    const s = fl._, om = fl.om, V = Math.max(D.V, 14), qb = 0.5 * D.rho * V * V, slow = Math.min(60 / V, 2.4);
    const cp = clamp(+cmd.pitch || 0, -1, 1), cr = clamp(+cmd.roll || 0, -1, 1), cy = clamp(+cmd.yaw || 0, -1, 1);
    const p = -om.z, q = om.x, r = -om.y, assist = env.assist !== false; // roll right, nose up, nose right
    s.alphaF += (D.alpha - s.alphaF) * Math.min(1, 15 * dt);
    let e, a, rd;
    if (!assist) {
      // Straight to the surfaces, eased so a key is not a hammer blow, and softer with speed.
      const k = Math.min(1, 9 * dt), soft = clamp(50 / V, 0.45, 1); // a held key loops when fast, still stalls when slow
      s.pe += (cp * soft - s.pe) * Math.min(1, (Math.abs(cp * soft) > Math.abs(s.pe) ? 4 : 9) * dt); s.pa += (cr - s.pa) * k; s.pr += (cy * Math.max(soft, 0.6) - s.pr) * k;
      e = s.pe + (fl.onGround ? 0 : s.trim.elev); rd = s.pr; s.join = true; s.steer = s.pr;
      // Hands off, a well-rigged aircraft drifts back toward wings level instead of winding into a spiral.
      a = s.pa - P.level * Math.sin(D.bank) * sat(1 - 3 * Math.abs(cr)) * smooth(60 * RAD, 35 * RAD, Math.abs(D.bank));
    } else if (fl.onGround) {
      // On the wheels: pitch goes to the elevator, kept short of a tail strike; heading holds itself.
      const head = Math.atan2(-R.zx, R.zz); // 0 = north, + = clockwise
      const turn = clamp(cy + 0.5 * cr, -1, 1);
      if (Math.abs(turn) > 0.03 || !(Math.abs(s.headRef) < 9) || D.gs < 1) s.headRef = head;
      const hold = Math.abs(turn) > 0.03 ? 0 : clamp(4 * wrap(s.headRef - head) - 0.8 * r, -0.6, 0.6);
      s.pe += (cp - s.pe) * Math.min(1, 9 * dt); s.pr += (turn + hold - s.pr) * Math.min(1, 14 * dt);
      e = s.pe - 1.6 * q - (s.pe > 0 ? 5 * Math.max(0, D.pitch - 9.5 * RAD) : 0);
      rd = s.pr; a = clamp(0.4 * cr - 2 * D.bank - 0.6 * p, -1, 1); s.steer = s.pr;
      s.join = true; s.bankRef = D.bank; s.gamRef = Math.max(0, D.gam); s.nRef = 1; s.climbOut = +cmd.throttle > 0.6;
    } else {
      const cb = Math.cos(D.bank) * Math.cos(D.pitch), upright = cb > 0.15, cw = Math.max(cb, 0.35), cg = Math.cos(D.gam), sb = Math.sin(D.bank), W = P.m * G;
      if (s.join) { s.bankRef = D.bank; s.nRef = clamp(s.gF, -1, 4); s.ip = 0; if (s.fresh2) { s.gamRef = D.gam; s.nRef = cg / cw; } }
      const fz = fl.surf.flaps, cl0 = P.cl0 - 0.0134 * P.cla + P.flapL * fz, slope = P.cla + 0.56, aHi = P.aMax - 1.5 * RAD * fz, aLo = -8 * RAD;
      const qs = qb * P.S / W, nHi = qs * (cl0 + slope * aHi), nLo = qs * (cl0 + slope * aLo), hands = Math.abs(cp) < 0.03;
      // Roll: a bank angle, approached at a set rate, and no steeper than the wing can carry at this speed.
      const steep = Math.min(P.bank, Math.max(38 * RAD, Math.acos(clamp(1 / Math.max(0.94 * nHi, 1), 0, 1))));
      const step = clamp((cr * steep - s.bankRef) * 6, -P.rollRate, P.rollRate); s.bankRef = clamp(s.bankRef + step * dt, -Math.PI, Math.PI);
      const err = wrap(s.bankRef - D.bank), turnRate = G * Math.tan(clamp(D.bank, -1.25, 1.25)) / V;
      const pc = clamp(step + 4 * err, -1.35 * P.rollRate, 1.35 * P.rollRate) - clamp(turnRate * Math.sin(D.pitch), -0.3, 0.3);
      const full = P.ail * AIL_ARM / (P.cla * ROLL_X2) * V; // steady roll rate of full aileron
      s.ip = clamp(s.ip + 0.5 * clamp(err, -0.2, 0.2) * dt, -0.15, 0.15);
      a = pc / full + 0.12 * slow * (pc - p) + s.ip;
      // Pitch: a load factor. Hands off, the one that keeps the climb angle, whatever the bank.
      const gdot = G / V * (s.gF * cw - cg), lvl = upright ? cg / cw : 0.8;
      // Slow with wheels and flaps down the stick is gentle: a tap rounds out a landing.
      const flare = sat(fl.surf.gear * 2 - 1) * sat(fz * 2) * smooth(58, 48, V), idle = smooth(0.55, 0.35, +cmd.throttle || 0);
      let n;
      // Leaving the runway under power, letting go early must not drop the aircraft back on it.
      if (s.climbOut && (s.agl > 45 || +cmd.throttle < 0.6 || cp < -0.05)) s.climbOut = false;
      if (hands) {
        if (s.climbOut && V > 33) s.gamRef = Math.max(s.gamRef, P.climbOut);
        n = upright ? (cg + V / G * clamp(P.hold * (s.gamRef - D.gam), -0.4, 0.4)) / cw : lvl;
        // too slow to hold this climb: let it sink toward level rather than hang there
        if (n > nHi && s.gamRef > 0) s.gamRef = Math.max(0, s.gamRef - 0.25 * dt);
        if (Math.abs(s.gamRef) < 1.2 * RAD) s.gamRef -= s.gamRef * Math.min(1, 1.5 * dt);
      } else {
        const top = Math.max(P.gUp, lvl + 0.8); n = cp > 0 ? lerp(lvl, top, cp) : lerp(lvl, P.gDown, -cp);
        if (cp > 0 && flare > 0.5 && upright) { // the pull moves the held path itself; with the throttle closed it ends in a float, not a climb
          s.gamRef = Math.min(Math.max(s.gamRef, D.gam - 0.05) + cp * P.flareRate * dt, idle > 0.5 ? Math.max(P.flareTop, D.gam - 0.02) : P.pitch);
          n = lerp(n, (cg + V / G * clamp(2 * P.hold * (s.gamRef - D.gam), -0.2, 0.25)) / cw, sat(2 * flare - 1));
        } else s.gamRef = clamp(D.gam + clamp(0.35 * gdot, -0.12, 0.12), -P.pitch, P.pitch);
      }
      n = clamp(n, Math.max(nLo, P.gDown), Math.max(nHi, 0.05)); n = Math.min(n, Math.max(P.gUp, lvl + 0.8));
      s.nRef += (n - s.nRef) * Math.min(1, 9 * dt); n = s.nRef;
      const weight = cg * Math.cos(D.bank);
      let qc = G / V * (n - weight);
      qc = Math.min(qc, G / V * (nHi - weight) + 3 * (aHi - s.alphaF)); qc = Math.max(qc, G / V * (nLo - weight) + 3 * (aLo - s.alphaF));
      // Slow aircraft may not stand on their tails: the nose limit opens up with speed.
      const cosb = Math.cos(D.bank), nose = Math.min(P.pitch, Math.max(12, 14 + 1.5 * (V - 32)) * RAD);
      if (cosb > 0.25) qc = clamp(qc, (2 * (-P.pitch - D.pitch) + r * sb) / cosb, (2 * (nose - D.pitch) + r * sb) / cosb);
      qc = clamp(qc, -1.6, 1.6);
      // The elevator that rate needs, from the shape of the aircraft, plus feedback for the rest.
      const tl = TAIL.slope * TAIL.area, cd = tl * TAIL.power * P.elev * TAIL.z, stiff = tl * TAIL.z * (1 - TAIL.wash) + 0.36 + P.S * P.cla * WING_Z;
      const ac = clamp((n / qs - cl0) / slope, aLo, aHi), ff = s.trim.elev + (stiff * (ac - s.trim.alpha) + tl * TAIL.z * TAIL.z / V * qc) / cd;
      const fb = P.kq * slow * (qc - q);
      if (s.join) { s.iq = clamp(s.elev - ff - fb, -0.5, 0.5); s.join = false; }
      const raw = ff + fb + s.iq;
      if ((raw < 1 || qc < q) && (raw > -1 || qc > q)) s.iq = clamp(s.iq + 0.9 * (qc - q) * dt, -0.6, 0.6);
      e = raw;
      // Rudder: no slip, damped nose, plus the pilot's feet.
      s.pr += (cy - s.pr) * Math.min(1, 8 * dt);
      const rt = G * sb * Math.cos(D.pitch) / V;
      rd = s.pr + 1.5 * D.beta + P.kr * slow * (rt - r) + 0.5 * r / V * 4.3 / (FIN.power * P.rud) * 0.5;
      s.steer = s.pr; s.headRef = NaN;
    }
    s.fresh2 = false;
    // Hinges take a moment to move.
    const k = Math.min(1, 25 * dt), lim = 6 * dt;
    s.elev += clamp((clamp(e, -1, 1) - s.elev) * k, -lim, lim); s.ail += clamp((clamp(a, -1, 1) - s.ail) * k, -lim, lim); s.rud += clamp((clamp(rd, -1, 1) - s.rud) * k, -lim, lim);
  }

  // ---- Wind ------------------------------------------------------------------------------------------
  function steadyWind(fl, env, out) { // from the north-west: it blows toward +x, +z
    const k = P.windMax * sat(+env.wind || 0) * (0.6 + 0.4 * smooth(0, 60, fl._.agl)) * (1 - 0.35 * fl._.enc) * 0.70711;
    return out.set(k, 0, k);
  }
  function windStep(fl, env, dt) {
    const s = fl._, turb = Math.max(0, +env.turb || 0), W = IC.World;
    if (s.tick++ % 6 === 0) { // slow things: looked up ten times a second, eased in between
      s.encT = W && W.enclosure ? sat(+W.enclosure(fl.pos) || 0) : 0; s.cloudT = IC.Sky && IC.Sky.cloudAt ? sat(+IC.Sky.cloudAt(fl.pos) || 0) : 0;
      s.ridgeT = W && W.ridgeLift ? clamp(+W.ridgeLift(fl.pos, steadyWind(fl, env, tmp)) || 0, -8, 8) : 0;
      if (s.fresh) { s.enc = s.encT; s.cloud = s.cloudT; s.ridge = s.ridgeT; }
    }
    const e = Math.min(1, 2.5 * dt); s.enc += (s.encT - s.enc) * e; s.cloud += (s.cloudT - s.cloud) * e; s.ridge += (s.ridgeT - s.ridge) * e;
    // Six streams of noise, each a slow and a fast swell, smoothed twice so the air never jumps.
    const rng = env.rng, T1 = 1.5, T2 = 0.3;
    for (let i = 0; i < 6; i++) {
      const n = rng ? (rng() - 0.5) * 3.4641 : 0, m = rng ? (rng() - 0.5) * 3.4641 : 0;
      s.slow[i] += -s.slow[i] * dt / T1 + Math.sqrt(2 * dt / T1) * n; s.slow2[i] += (s.slow[i] - s.slow2[i]) * dt / 0.4;
      s.fast[i] += -s.fast[i] * dt / T2 + Math.sqrt(2 * dt / T2) * m; s.fast2[i] += (s.fast[i] - s.fast2[i]) * dt / 0.1;
    }
    const wind = sat(+env.wind || 0), level = Math.min(2, turb * (1 + P.rough * s.enc) + 0.25 * s.cloud + 0.3 * P.rough * s.enc * wind) * smooth(-2, 25, s.agl + 4);
    const N = i => 0.95 * s.slow2[i] + 0.55 * s.fast2[i], g = P.gust * level, spin = P.gustSpin * level;
    s.wind0.copy(s.wind1); s.rot0.copy(s.rot1);
    steadyWind(fl, env, s.wind1).multiplyScalar(1 + 0.12 * clamp(s.slow2[0], -2, 2));
    s.wind1.x += g * N(0); s.wind1.z += g * N(1); s.wind1.y += 0.8 * g * N(2) + s.ridge * smooth(0, 30, s.agl);
    s.rot1.set(0.6 * spin * N(3), 0.6 * spin * N(4), 1.6 * spin * N(5));
    if (s.fresh) {
      s.wind0.copy(s.wind1); s.rot0.copy(s.rot1); fl.wind.copy(s.wind1);
      if (!fl.onGround) { trimStart(fl, tmp.copy(fl.vel).sub(s.wind1)); fl.prevQuat.copy(fl.quat); s.fresh2 = true; }
      s.fresh = false;
    }
  }

  // ---- Wheels and airframe against the ground ---------------------------------------------------------
  const F = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 }, C = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  function contactPoint(fl, x, y, z) { // world place and speed of a body point
    const o = fl.om, ux = o.y * z - o.z * y, uy = o.z * x - o.x * z, uz = o.x * y - o.y * x, p = fl.pos, v = fl.vel;
    C.x = p.x + R.xx * x + R.yx * y + R.zx * z; C.y = p.y + R.xy * x + R.yy * y + R.zy * z; C.z = p.z + R.xz * x + R.yz * y + R.zz * z;
    C.vx = v.x + R.xx * ux + R.yx * uy + R.zx * uz; C.vy = v.y + R.xy * ux + R.yy * uy + R.zy * uz; C.vz = v.z + R.xz * ux + R.yz * uy + R.zz * uz;
  }
  function push(wx, wy, wz, x, y, z) { // a world force at a body point
    const bx = wx * R.xx + wy * R.xy + wz * R.xz, by = wx * R.yx + wy * R.yy + wz * R.yz, bz = wx * R.zx + wy * R.zy + wz * R.zz;
    F.fx += bx; F.fy += by; F.fz += bz; F.mx += y * bz - z * by; F.my += z * bx - x * bz; F.mz += x * by - y * bx;
  }
  function crash(fl, reason) {
    if (fl.crashed) return; fl.crashed = true; const s = fl._;
    fl.events.push({ type: 'crash', reason, speed: fl.vel.length(), x: fl.pos.x, y: fl.pos.y, z: fl.pos.z });
    s.rest = 0; if (reason === 'tree' || reason === 'building') fl.vel.multiplyScalar(reason === 'tree' ? 0.55 : 0.25);
  }
  function wheelForces(fl, brake, dt) {
    const s = fl._; let any = false;
    for (let i = 0; i < 3; i++) {
      const g = WHEELS[i], w = fl.wheels[i], h = s.w[i], rate0 = h.rate; let comp = 0;
      if (fl.surf.gear > 0.9) {
        contactPoint(fl, g.x, WHEEL_Y, g.z); w.x = C.x; w.z = C.z; const gy = ground(C.x, C.z);
        if (C.y <= 0 && gy < 0) { crash(fl, 'water'); return any; }
        if (gy > C.y) { groundNormal(C.x, C.z); comp = (gy - C.y) * nrm.y / Math.max(0.35, R.yx * nrm.x + R.yy * nrm.y + R.yz * nrm.z); }
      }
      if (comp <= 0) { w.on = false; w.comp = 0; w.slip = 0; h.dl = h.ds = 0; h.air += dt; h.rate -= h.rate * Math.min(1, 0.4 * dt); w.spin = (w.spin + h.rate * dt) % (2 * Math.PI); continue; }
      const nx = nrm.x, ny = nrm.y, nz = nrm.z;
      contactPoint(fl, g.x, WHEEL_Y + Math.min(comp, TRAVEL), g.z);
      const vn = C.vx * nx + C.vy * ny + C.vz * nz;
      if (!w.on && h.air > 0.25) {
        const sink = -(fl.vel.x * nx + fl.vel.y * ny + fl.vel.z * nz), hit = Math.max(sink, -vn * 0.7);
        if (hit > P.gearSink) { crash(fl, ny > 0.96 ? 'gear' : 'ground'); return any; }
        fl.events.push({ type: 'touchdown', sink: Math.max(0, -fl.vel.y), speed: Math.hypot(fl.vel.x, fl.vel.z), wheel: i });
      }
      if (comp > 0.75) { crash(fl, ny > 0.96 ? 'gear' : 'ground'); return any; }
      w.on = true; w.comp = sat(comp / TRAVEL); h.air = 0; any = true;
      // Oleo: spring, a stop at the end of its travel, and a damper stiffer on the way out so it does not bounce.
      const k = P.spring * g.k, c = P.damp * (i ? 1 : 0.62) * (vn < 0 ? 1 : 1.7);
      const N = clamp(k * comp + 6 * k * Math.max(0, comp - TRAVEL * 0.9) - c * vn, 0, 60000);
      // Rolling direction on the ground plane; the nose wheel turns less the faster it goes.
      const st = i ? 0 : P.steer * clamp(s.steer || 0, -1, 1) / (1 + (D.gs / 3.5) * (D.gs / 3.5)), cs = Math.cos(st), sn = Math.sin(st);
      let ax = -R.zx * cs + R.xx * sn, ay = -R.zy * cs + R.xy * sn, az = -R.zz * cs + R.xz * sn; const an = ax * nx + ay * ny + az * nz;
      ax -= an * nx; ay -= an * ny; az -= an * nz; const al = 1 / Math.max(1e-3, Math.hypot(ax, ay, az)); ax *= al; ay *= al; az *= al;
      const bx = ay * nz - az * ny, by = az * nx - ax * nz, bz = ax * ny - ay * nx; // to the right
      const vl = C.vx * ax + C.vy * ay + C.vz * az, vs = C.vx * bx + C.vy * by + C.vz * bz;
      // Tyre as a brush: it bends, then slides. Bent rubber is what holds a parked aircraft still.
      const tar = paved(C.x, C.z), grip = P.grip * (tar ? 1 : 0.75) * N, hold = Math.min(grip, ((tar ? P.roll : P.roll * 2.5) + P.brake * g.brake * brake) * N);
      const kl = 60000, cl = 4000, ks = g.grip, csd = 2500;
      h.dl += vl * dt; let fl1 = kl * h.dl + cl * vl; const fMax = hold; if (Math.abs(fl1) > fMax) { fl1 = Math.sign(fl1) * fMax; h.dl = clamp(h.dl, -fMax / kl, fMax / kl); }
      h.ds += (vs - Math.abs(vl) * h.ds / 0.4) * dt; const room = Math.sqrt(Math.max(0, grip * grip - fl1 * fl1));
      let fs = ks * h.ds + csd * vs; const over = Math.abs(fs) / (room + 1); if (Math.abs(fs) > room) { fs = Math.sign(fs) * room; h.ds = clamp(h.ds, -room / ks, room / ks); }
      push(N * nx - fl1 * ax - fs * bx, N * ny - fl1 * ay - fs * by, N * nz - fl1 * az - fs * bz, g.x, WHEEL_Y + Math.min(comp, TRAVEL), g.z);
      h.rate += (vl / WHEEL_R - h.rate) * Math.min(1, 9 * dt); w.spin = (w.spin + h.rate * dt) % (2 * Math.PI);
      const rub = Math.abs(vl - rate0 * WHEEL_R) / Math.max(12, Math.abs(vl)), slide = sat((over - 0.6) / 0.6) * sat(Math.abs(vs) / 1.5);
      w.slip += (sat(Math.max(rub, slide)) - w.slip) * Math.min(1, 40 * dt);
    }
    return any;
  }
  function hullForces(fl, dt) {
    const s = fl._; if (s.agl > 14) return;
    for (let i = 0; i < HULL.length; i++) {
      const p = HULL[i]; contactPoint(fl, p.x, p.y, p.z); const gy = ground(C.x, C.z);
      if (C.y <= 0 && gy < 0) { crash(fl, 'water'); return; }
      const deep = gy - C.y; if (deep <= 0) continue;
      groundNormal(C.x, C.z); const nx = nrm.x, ny = nrm.y, nz = nrm.z, vn = C.vx * nx + C.vy * ny + C.vz * nz, sp = Math.hypot(C.vx, C.vy, C.vz);
      const okSink = p.kind === 'belly' ? P.bellySink : p.kind === 'tip' ? P.tipSink : 1.5, okSpeed = p.kind === 'nose' ? 8 : P.scrape;
      if (-vn > okSink || sp > okSpeed || deep > 0.8) { crash(fl, 'ground'); return; }
      const N = clamp(90000 * deep * ny - 7000 * vn, 0, 60000), tx = C.vx - vn * nx, ty = C.vy - vn * ny, tz = C.vz - vn * nz, t = Math.hypot(tx, ty, tz), f = Math.min(P.rub * N, 2500 * t) / (t + 1e-6);
      push(N * nx - f * tx, N * ny - f * ty, N * nz - f * tz, p.x, p.y, p.z);
      if (p.kind === 'belly') s.bellyT = 0; if (sp > 1.5 && s.scrapeT <= 0) { s.scrapeT = 0.1; fl.events.push({ type: 'scrape' }); }
    }
  }

  // ---- One fixed step -----------------------------------------------------------------------------------
  const dq = new THREE.Quaternion();
  function turn(fl, dt) { // rotate by the body rates
    const o = fl.om, w = Math.hypot(o.x, o.y, o.z), h = w * dt / 2, k = w > 1e-7 ? Math.sin(h) / w : dt / 2;
    fl.quat.multiply(dq.set(o.x * k, o.y * k, o.z * k, Math.cos(h))).normalize();
  }
  /** Advance the aircraft by dt seconds. cmd: pilot commands. env: {assist, wind, turb, rng, t}. */
  function step(fl, cmd, env, dt) {
    const s = fl._, su = fl.surf, a = fl.air, ctl = s.ctl;
    if (!(dt > 0)) return;
    readTune(); fl.prevPos.copy(fl.pos); fl.prevQuat.copy(fl.quat);
    s.agl = Math.max(0, fl.pos.y + WHEEL_Y - Math.max(0, ground(fl.pos.x, fl.pos.z))); s.scrapeT -= dt;
    windStep(fl, env, dt);
    if (fl.crashed) { wreck(fl, dt); rotate(fl); airData(fl); report(fl); return; }
    // levers: the aircraft follows them in its own time
    su.throttle = sat(+cmd.throttle || 0); s.eng += (su.throttle - s.eng) * Math.min(1, dt / P.spool);
    const flapT = sat(+cmd.flaps || 0) * Math.min(1, Math.pow(62 / Math.max(a.ias, 20), 2)); su.flaps += clamp(flapT - su.flaps, -dt / 2.5, dt / 2.5); // the air pushes them back when fast
    const belly = s.bellyT < 0.4; s.choke += ((belly ? 0.2 : 1) - s.choke) * Math.min(1, (belly ? 6 : 1.5) * dt); // on its belly the propeller beats itself on the ground
    const load = belly || fl.wheels[0].on || fl.wheels[1].on || fl.wheels[2].on; if (!load) su.gear = sat(su.gear + (+cmd.gear ? dt : -dt) / 2.2); // never moves under load
    su.brake += (sat(+cmd.brake || 0) - su.brake) * Math.min(1, 10 * dt);
    ctl.flap = su.flaps; ctl.gear = su.gear; ctl.ge = Math.max(0.05, (s.agl - WHEEL_Y + WING_Y) / SPAN);
    const h = dt / SUB; let gSum = 0, sep = 0, aMax = 0; s.bellyT += dt;
    for (let i = 0; i < SUB && !fl.crashed; i++) {
      const t = (i + 0.5) / SUB; fl.wind.lerpVectors(s.wind0, s.wind1, t);
      const gx = lerp(s.rot0.x, s.rot1.x, t), gy = lerp(s.rot0.y, s.rot1.y, t), gz = lerp(s.rot0.z, s.rot1.z, t), o = fl.om, v = fl.vel;
      rotate(fl); airData(fl); controls(fl, cmd, env, h);
      ctl.elev = s.elev; ctl.ail = s.ail; ctl.rud = s.rud; ctl.thrust = s.choke * (0.02 + 0.98 * s.eng) * maxThrust(Math.max(0, -D.vz), D.rho);
      airForces(D.vx, D.vy, D.vz, o.x - gx, o.y - gy, o.z - gz, D.rho, ctl);
      ctl.eps += (washOf(A.cl) - ctl.eps) * Math.min(1, h * Math.max(D.V, 5) / 4.4); // the wake takes time to reach the tail
      F.fx = A.fx; F.fy = A.fy; F.fz = A.fz; F.mx = A.mx; F.my = A.my; F.mz = A.mz;
      if (s.agl < 14) { const on = wheelForces(fl, su.brake, h); if (fl.crashed) break; s.airT = on ? 0 : s.airT + h; hullForces(fl, h); if (fl.crashed) break; }
      else { s.airT += h; for (let j = 0; j < 3; j++) { fl.wheels[j].on = false; fl.wheels[j].comp = fl.wheels[j].slip = 0; s.w[j].air += h; s.w[j].rate -= s.w[j].rate * Math.min(1, 0.4 * h); fl.wheels[j].spin = (fl.wheels[j].spin + s.w[j].rate * h) % (2 * Math.PI); } }
      gSum += F.fy / (P.m * G) / SUB; sep += A.sep / SUB; aMax += A.alpha / SUB;
      const im = 1 / P.m;
      v.x += (R.xx * F.fx + R.yx * F.fy + R.zx * F.fz) * im * h; v.y += ((R.xy * F.fx + R.yy * F.fy + R.zy * F.fz) * im - G) * h; v.z += (R.xz * F.fx + R.yz * F.fy + R.zz * F.fz) * im * h;
      // Turning: the midpoint rate carries the gyroscopic term, so a tumble gains no energy.
      const dx = (P.iy - P.iz) / P.ix, dy = (P.iz - P.ix) / P.iy, dz = (P.ix - P.iy) / P.iz;
      const mx = o.x + 0.5 * h * (F.mx / P.ix + dx * o.y * o.z), my = o.y + 0.5 * h * (F.my / P.iy + dy * o.z * o.x), mz = o.z + 0.5 * h * (F.mz / P.iz + dz * o.x * o.y);
      o.x = clamp(o.x + h * (F.mx / P.ix + dx * my * mz), -9, 9); o.y = clamp(o.y + h * (F.my / P.iy + dy * mz * mx), -9, 9); o.z = clamp(o.z + h * (F.mz / P.iz + dz * mx * my), -9, 9);
      const lim = v.length(); if (lim > 260) v.multiplyScalar(260 / lim);
      fl.pos.addScaledVector(v, h); turn(fl, h);
      const was = fl.onGround; fl.onGround = s.airT < 0.1 && su.gear > 0.9 && s.agl < 14;
      if (was && !fl.onGround) fl.events.push({ type: 'liftoff' });
      if (!Number.isFinite(fl.pos.x + fl.pos.y + fl.pos.z + v.x + v.y + v.z + o.x + o.y + o.z + fl.quat.w)) { // never expected; better a stutter than a black screen
        fl.pos.copy(fl.prevPos); fl.quat.copy(fl.prevQuat); v.set(0, 0, 0); o.set(0, 0, 0); s.elev = s.ail = s.rud = s.iq = s.ip = 0; s.pe = s.pa = s.pr = 0;
        s.wind0.set(0, 0, 0); s.wind1.set(0, 0, 0); s.rot0.set(0, 0, 0); s.rot1.set(0, 0, 0); ctl.eps = 0; break;
      }
    }
    if (!fl.crashed && IC.World && IC.World.collide && s.agl < 80) {
      rotate(fl);
      for (let i = 0; i < BUMPERS.length; i++) {
        const b = BUMPERS[i]; tmp.set(fl.pos.x + R.xx * b[0] + R.yx * b[1] + R.zx * b[2], fl.pos.y + R.xy * b[0] + R.yy * b[1] + R.zy * b[2], fl.pos.z + R.xz * b[0] + R.yz * b[1] + R.zz * b[2]);
        const hit = IC.World.collide(tmp, b[3]); if (hit) { crash(fl, hit.kind === 'tree' ? 'tree' : 'building'); break; }
      }
    }
    su.elevator = s.elev; su.aileron = s.ail; su.rudder = s.rud;
    rotate(fl); airData(fl);
    s.gF += (gSum - s.gF) * Math.min(1, 12 * dt); a.g = s.gF; a.thrust = ctl.thrust;
    const flying = sat((D.V - 12) / 10) * (fl.onGround ? 0 : 1); a.stall = sat(sep * 1.25) * flying;
    a.buffet = sat(Math.max(smooth(11.5 * RAD, 17.5 * RAD, aMax + 3 * RAD * su.flaps * 0.6) * 0.9, a.stall, smooth(98, 125, D.V))) * flying;
    if (!s.stalled && a.stall > 0.55) { s.stalled = true; fl.events.push({ type: 'stall' }); } else if (a.stall < 0.2) s.stalled = false;
    report(fl);
  }
  function report(fl) { // the numbers the rest of the game reads
    const a = fl.air, s = fl._;
    a.tas = D.V; a.ias = D.V * Math.sqrt(D.rho / RHO0); a.alpha = D.alpha; a.beta = D.beta; a.bank = D.bank; a.pitch = D.pitch; a.vs = fl.vel.y;
    if (R.zx * R.zx + R.zz * R.zz > 1e-6) a.heading = (Math.atan2(-R.zx, R.zz) / RAD + 360) % 360;
    a.agl = Math.max(0, fl.pos.y + WHEEL_Y - Math.max(0, ground(fl.pos.x, fl.pos.z))); a.energy = fl.pos.y + D.gs * D.gs / (2 * G);
    if (fl.crashed) { a.rpm *= 0.9; a.thrust = 0; a.stall = a.buffet = 0; a.g += (1 - a.g) * 0.1; if (a.rpm < 1) a.rpm = 0; }
    else a.rpm = clamp(700 + 1500 * s.eng + 6 * Math.max(0, -D.vz) * (0.35 + 0.65 * s.eng), 0, 2800);
  }

  // ---- After a crash: the wreck slides, floats and stops, nothing more --------------------------------
  const qLevel = new THREE.Quaternion(), fwd = new THREE.Vector3(), upv = new THREE.Vector3(), rt = new THREE.Vector3(), mtx = new THREE.Matrix4();
  function wreck(fl, dt) {
    const v = fl.vel, p = fl.pos, s = fl._, gy = ground(p.x, p.z), wet = gy < -0.8, floor = wet ? -0.35 : gy + 0.55;
    for (const w of fl.wheels) { w.on = false; w.comp = w.slip = 0; }
    fl.onGround = false; v.y -= G * dt; p.addScaledVector(v, dt); turn(fl, dt); fl.om.multiplyScalar(Math.exp(-1.5 * dt));
    const now = ground(p.x, p.z), under = now < -0.8 ? -0.35 : now + 0.55;
    if (p.y <= Math.max(under, floor - 40)) {
      if (now < -0.8) { upv.set(0, 1, 0); } else upv.copy(groundNormal(p.x, p.z));
      p.y = under; const vn = v.dot(upv); if (vn < 0) { v.addScaledVector(upv, -vn); if (vn < -3) { v.multiplyScalar(now < -0.8 ? 0.35 : 0.7); if (now >= -0.8) v.addScaledVector(upv, Math.min(2, -0.15 * vn)); } } // the sea swallows the blow, the ground gives a dull bounce
      const sp = v.length(), drop = (now < -0.8 ? 6 + 1.6 * sp : 6.5 + 0.5 * sp) * dt; v.multiplyScalar(sp > drop ? 1 - drop / sp : 0);
      // settle flat on whatever it lies on, keeping its heading
      fl.om.multiplyScalar(Math.exp(-6 * dt)); fwd.set(0, 0, -1).applyQuaternion(fl.quat); fwd.addScaledVector(upv, -fwd.dot(upv)); if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0).addScaledVector(upv, -upv.x);
      fwd.normalize().negate(); rt.crossVectors(upv, fwd).normalize(); qLevel.setFromRotationMatrix(mtx.makeBasis(rt, upv, fwd)); fl.quat.slerp(qLevel, 1 - Math.exp(-3 * dt)).normalize();
    }
    s.gF = 1;
  }

  IC.Flight = { create, reset, step };
})();
