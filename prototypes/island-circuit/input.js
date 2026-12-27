// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// Keyboard and gamepad in, one command object out, and rumble back. Keys become a smooth stick:
// a tap is a small correction, a held key reaches full travel in about a quarter of a second.
'use strict';
(function () {
  const tune = IC.tune, clamp = IC.clamp, sat = IC.sat;
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d); // never let a bad reading into the flight model

  const down = new Set(), hit = new Set();         // held now; went down since the last step
  const cmd = { pitch: 0, roll: 0, yaw: 0, throttle: 0, flaps: 0, gear: 1, brake: 0 };
  const stick = { pitch: 0, roll: 0, yaw: 0 };      // the keys' own smoothed stick
  const heldFor = { pitch: 0, roll: 0, yaw: 0 };    // s the current direction has been held
  let lastDevice = 'keys';

  const inPlay = () => !window.game || window.game.scene === 'play';
  const held = code => down.has(code) || hit.has(code); // a tap shorter than a step still counts for one step

  // Menus: Enter and the arrows reach the menu through Hud.navigate, once, from `hit`. The menu itself stops the
  // browser's own click or scroll for those two (hud.js, on its keydown), since only it knows when an open
  // drop-down or a held slider still needs them. Tab, Space and the keypad's Enter stay the browser's own there.
  // ---- Keyboard ---------------------------------------------------------------------------------
  // Ctrl lowers the throttle, so while flying it is often held with another flight key. Those pairs
  // are ours (Ctrl+S must pull up, not save the page). Every other Ctrl pair stays the browser's.
  const FLIGHT = new Set(['KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyG', 'KeyB', 'KeyC', 'KeyH', 'KeyM', 'KeyP', 'KeyW', 'KeyZ', 'KeyX',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space']);
  const SCROLLS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);
  let ctrlDown = false; // from real key events only, for the leave-page guard

  function put(code) { if (!down.has(code)) hit.add(code); down.add(code); }

  window.addEventListener('keydown', e => {
    const play = inPlay(), isCtrl = e.code === 'ControlLeft' || e.code === 'ControlRight';
    if (isCtrl) ctrlDown = true;
    if (e.metaKey || e.altKey) return;                                    // a system shortcut; its key-up may never come
    if (e.ctrlKey && !isCtrl && !(play && FLIGHT.has(e.code))) return;    // a browser shortcut
    if (play && (SCROLLS.has(e.code) || (e.ctrlKey && FLIGHT.has(e.code)))) e.preventDefault();
    if (e.repeat) return;
    lastDevice = 'keys'; put(e.code);
  });
  window.addEventListener('keyup', e => { down.delete(e.code); if (e.code.startsWith('Control')) ctrlDown = false; });
  const letGo = () => { down.clear(); ctrlDown = false; };
  window.addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
  // No page can cancel Ctrl+W, and W is a flight key. With Ctrl held in flight the browser asks first.
  window.addEventListener('beforeunload', e => { if (ctrlDown && window.game && window.game.scene === 'play') { e.preventDefault(); e.returnValue = ''; } });
  // In full screen Chrome and Edge can hand those shortcuts to the game outright.
  document.addEventListener('fullscreenchange', () => {
    const k = navigator.keyboard; if (!k || !k.lock) return;
    try { if (document.fullscreenElement) k.lock(['KeyW', 'KeyT', 'KeyN', 'KeyS', 'KeyD']).catch(() => {}); else k.unlock(); } catch (err) { /* not offered here */ }
  });

  // A new scene starts with nothing held: a key kept down through a pause must not fly the plane after it.
  let sceneSeen = '';
  function sceneCheck() {
    const s = window.game ? window.game.scene : ''; if (s === sceneSeen) return;
    sceneSeen = s; down.clear(); for (const k in stick) { stick[k] = 0; heldFor[k] = 0; }
  }

  // ---- Gamepad, standard mapping ----------------------------------------------------------------
  // Read when the step needs it, never cached from an earlier frame: that is what keeps lag low.
  const BUTTONS = [ // button, key it stands for in play, key it stands for in a menu
    [0, 'Enter', 'Enter'], [1, 'KeyF', 'Escape'], [2, 'KeyG', ''], [3, 'KeyC', ''], [8, 'KeyR', ''], [9, 'Escape', 'Escape'],
    [12, '', 'ArrowUp'], [13, '', 'ArrowDown'], [14, '', 'ArrowLeft'], [15, '', 'ArrowRight'],
  ];
  const was = new Array(20).fill(false);
  const pad = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false };
  let gp = null, gpIndex = -1, edgesRead = false, padsOk = typeof navigator.getGamepads === 'function';

  const button = (i) => { const b = gp.buttons[i]; return b ? num(typeof b === 'object' ? b.value : b, 0) : 0; };
  const isDown = (i) => { const b = gp.buttons[i]; return !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5); };

  function findPad() {
    gp = null; if (!padsOk) return;
    let list; try { list = navigator.getGamepads(); } catch (err) { padsOk = false; return; } // refused inside some frames
    let other = null;
    for (let i = 0; i < list.length; i++) {
      const p = list[i]; if (!p || !p.connected || !p.buttons || !p.axes) continue;
      if (p.index === gpIndex) { gp = p; return; }
      if (p.mapping === 'standard' ? !other || other.mapping !== 'standard' : !other && p.buttons.length >= 10 && p.axes.length >= 2) other = p;
    }
    gp = other; gpIndex = gp ? gp.index : -1;
    // A pad that has just been plugged in: whatever is held on it already is not a new press.
    for (let i = 0; i < was.length; i++) was[i] = gp ? isDown(i) : false;
  }

  function readPad(edges) {
    findPad();
    pad.pitch = pad.roll = pad.yaw = pad.throttle = 0; pad.brake = false;
    if (!gp) return;
    if (edges) {
      const play = inPlay();
      for (let i = 0; i < BUTTONS.length; i++) {
        const b = BUTTONS[i], on = isDown(b[0]);
        if (on && !was[b[0]]) { lastDevice = 'pad'; const code = play ? b[1] : b[2]; if (code) hit.add(code); }
        was[b[0]] = on;
      }
    }
    // One round dead zone for the whole stick, so a slow diagonal does not snap to an axis.
    const x = num(gp.axes[0], 0), y = num(gp.axes[1], 0), m = Math.hypot(x, y), dead = tune.in_dead;
    if (m > dead) {
      const s = sat((m - dead) / Math.max(0.05, 0.98 - dead)), e = tune.in_expo, k = (s * (1 - e) + s * s * s * e) / m;
      pad.roll = clamp(x * k, -1, 1); pad.pitch = clamp(y * k, -1, 1); // stick back (y = +1) lifts the nose
      lastDevice = 'pad';
    }
    pad.yaw = (isDown(5) ? 1 : 0) - (isDown(4) ? 1 : 0);
    const lt = button(6), rt = button(7);
    pad.throttle = (rt > 0.05 ? rt : 0) - (lt > 0.05 ? lt : 0);
    pad.brake = isDown(0);
    if (pad.yaw || pad.throttle) lastDevice = 'pad';
  }
  function readEdges() { sceneCheck(); if (!edgesRead) { edgesRead = true; readPad(true); } }

  // ---- The command ------------------------------------------------------------------------------
  /** Moves one smoothed axis toward the way its keys point: gentle at first touch, then fast. */
  function ease(axis, dir, reach, dt) {
    let v = stick[axis];
    if (dir === 0) { heldFor[axis] = 0; const r = tune.in_release * dt; v = Math.abs(v) <= r ? 0 : v - Math.sign(v) * r; }
    else {
      if (v * dir < 0) { v += dir * tune.in_release * dt; if (v * dir > 0) v = 0; heldFor[axis] = 0; } // reversing: back to the middle first
      heldFor[axis] += dt;
      const rate = IC.lerp(tune.in_tap, tune.in_attack, sat(heldFor[axis] / Math.max(0.001, tune.in_tap_time)));
      const goal = dir * reach;
      v = Math.abs(goal - v) <= rate * dt ? goal : v + Math.sign(goal - v) * rate * dt;
    }
    stick[axis] = num(v, 0); return stick[axis];
  }

  /** One step of input. Reads the pad now, eases the keys, and returns the same command object every time. */
  function poll(dt, fl) {
    dt = num(dt, 0);
    if (!edgesRead) readEdges(); else readPad(false); // buttons once a step; the stick as late as can be
    const play = inPlay(), flip = IC.settings.invertPitch ? -1 : 1;
    const speed = num(fl && fl.air && fl.air.ias, 0);
    const reach = IC.lerp(1, tune.in_soft, IC.smooth(tune.in_soft_from, Math.max(tune.in_soft_from + 1, tune.in_soft_to), speed));
    const axis = (a, b, c, d) => (play ? (held(a) || held(b) ? 1 : 0) - (held(c) || held(d) ? 1 : 0) : 0);

    const kp = ease('pitch', axis('KeyS', 'ArrowDown', 'KeyW', 'ArrowUp') * flip, reach, dt);
    const kr = ease('roll', axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft'), reach, dt);
    const ky = ease('yaw', play ? clamp(axis('KeyE', 'KeyE', 'KeyQ', 'KeyQ') + pad.yaw, -1, 1) : 0, 1, dt);
    cmd.pitch = clamp(kp + (play ? pad.pitch * flip : 0), -1, 1);
    cmd.roll = clamp(kr + (play ? pad.roll : 0), -1, 1);
    cmd.yaw = clamp(ky, -1, 1);

    let brake = 0;
    if (play) { // power, flaps and gear stay where they were left while a menu is open
      const up = held('ShiftLeft') || held('ShiftRight') || held('KeyX') || held('PageUp');
      const less = held('ControlLeft') || held('ControlRight') || held('KeyZ') || held('PageDown');
      cmd.throttle = sat(num(cmd.throttle, 0) + clamp((up ? 1 : 0) - (less ? 1 : 0) + pad.throttle, -1, 1) * tune.in_throttle * dt);
      if (hit.has('KeyF')) cmd.flaps = cmd.flaps < 0.25 ? 0.5 : cmd.flaps < 0.75 ? 1 : 0;
      // The legs will not fold with weight on them, as on a real aircraft.
      if (hit.has('KeyG') && !(cmd.gear > 0.5 && fl && fl.onGround)) cmd.gear = cmd.gear > 0.5 ? 0 : 1;
      brake = held('KeyB') || pad.brake ? 1 : 0;
    }
    cmd.brake = sat(cmd.brake + clamp(brake - cmd.brake, -tune.in_brake * dt, tune.in_brake * dt));
    return cmd;
  }

  /** True for the one step after a key, or the pad button that stands for it, went down. */
  function pressed(code) { readEdges(); return hit.has(code); }
  /** A check taps a key: the same as going down and up again within one step. */
  function press(code) { lastDevice = 'keys'; hit.add(code); }
  /** A check holds or lets go of a key. */
  function hold(code, on) { lastDevice = 'keys'; if (on) put(code); else down.delete(code); }
  /** Call at the end of every simulation step: presses last exactly one. */
  function endStep() { sceneCheck(); hit.clear(); edgesRead = false; }
  /** Sets the levers after a start or a respawn, and centres the stick. */
  function setCommand(o) {
    if (!o) return;
    if (o.throttle !== undefined) cmd.throttle = sat(num(o.throttle, 0));
    if (o.flaps !== undefined) cmd.flaps = sat(num(o.flaps, 0));
    if (o.gear !== undefined) cmd.gear = o.gear === true ? 1 : sat(num(o.gear, 0));
    cmd.pitch = cmd.roll = cmd.yaw = cmd.brake = 0;
    for (const k in stick) { stick[k] = 0; heldFor[k] = 0; }
  }

  // ---- Rumble -----------------------------------------------------------------------------------
  // Knocks and the steady shake are mixed into one stream, sent at most 20 times a second. Real time
  // is used here because motors run in real time; nothing in play reads it.
  const now = () => (window.GAME_CLOCK ? window.GAME_CLOCK.now() : performance.now() / 1000);
  const quiet = () => {};
  let sentAt = -1, knockS = 0, knockW = 0, knockFrom = 0, knockTo = 0;

  function send(strong, weak, ms) {
    const t = now(); if (sentAt >= 0 && t - sentAt < 0.05 && t >= sentAt) return;
    if (lastDevice !== 'pad' || !gp) return;             // never buzz a pad lying on the desk
    const k = clamp(num(IC.settings.rumble, 1), 0, 1); strong = sat(strong * k); weak = sat(weak * k);
    if (strong < 0.01 && weak < 0.01) return;
    sentAt = t;
    try {
      const a = gp.vibrationActuator, h = gp.hapticActuators && gp.hapticActuators[0]; let p;
      if (a && a.playEffect) {
        const o = { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak };
        if (a.effects && a.effects.includes && a.effects.includes('trigger-rumble')) { // the triggers shake too: power on the right, trouble on the left
          o.leftTrigger = sat(strong * 0.5); o.rightTrigger = sat(weak * 0.6); p = a.playEffect('trigger-rumble', o);
        } else p = a.playEffect('dual-rumble', o);
      } else if (h && h.pulse) p = h.pulse(Math.max(strong, weak), ms);
      if (p && p.catch) p.catch(quiet);
    } catch (err) { /* a pad without motors */ }
  }

  /** One knock: strong and weak motor 0..1, for ms milliseconds. It fades out over its length. */
  function rumble(strong, weak, ms) {
    const t = now(); strong = sat(num(strong, 0)); weak = sat(num(weak, 0)); ms = clamp(num(ms, 100), 10, 2000);
    const left = t < knockTo ? (knockTo - t) / Math.max(0.001, knockTo - knockFrom) : 0;
    if (strong + weak < (knockS + knockW) * left) return; // a bigger knock is still ringing
    knockS = strong; knockW = weak; knockFrom = t; knockTo = t + ms / 1000;
    send(strong, weak, Math.min(ms, 200));
  }

  const old = { g: 1, gear: 1, ground: true, crashed: false, sink: 0, rough: 0, t: 0 };
  /** Turns the state of the flight into rumble: engine, stall shudder, rough air, wheels, gear, impacts. */
  function rumbleUpdate(dt, S, fl) {
    if (!fl || !fl.air || !(dt > 0)) return;
    const air = fl.air, surf = fl.surf || cmd, t = (old.t += dt), speed = num(fl.vel && Math.hypot(fl.vel.x, fl.vel.z), 0);
    const g = num(air.g, 1), jump = Math.min(3, Math.abs(g - old.g)); old.g = g;
    old.rough = Math.max(IC.damp(old.rough, 0, 7, dt), jump > 0.06 ? jump : 0);
    const flutter = 0.65 + 0.35 * Math.sin(t * 71) * Math.sin(t * 23.7);     // uneven, so it reads as air and not as a motor
    let strong = 0, weak = 0;
    if (!fl.crashed) {
      const power = sat(num(surf.throttle, 0));
      weak += tune.rum_engine * (0.25 + 0.75 * power) * (fl.onGround ? 1.4 : 0.7);
      const b = sat(num(air.buffet, 0)); strong += tune.rum_buffet * b * b * flutter; weak += tune.rum_buffet * 0.6 * b * flutter;
      strong += tune.rum_rough * old.rough * 0.7; weak += tune.rum_rough * old.rough;
      if (fl.onGround) { const r = tune.rum_roll * sat(speed / 40) * flutter; strong += r * 0.6; weak += r; if (surf.brake > 0.2) strong += 0.15 * surf.brake * sat(speed / 15); }
      const gear = num(surf.gear, 1), moving = Math.abs(gear - old.gear) > 1e-5;
      if (moving) { weak += 0.12; if ((gear <= 0.001 && old.gear > 0.001) || (gear >= 0.999 && old.gear < 0.999)) rumble(0.45, 0.3, 110); }
      old.gear = gear;
    }
    if (fl.onGround && !old.ground && !fl.crashed) { const k = sat(old.sink * tune.rum_touch); if (k > 0.05) rumble(k, k * 0.6, 90 + 220 * k); }
    old.sink = fl.onGround ? 0 : Math.max(IC.damp(old.sink, 0, 4, dt), -num(air.vs, 0)); old.ground = !!fl.onGround;
    if (fl.crashed && !old.crashed) rumble(1, 1, 600); old.crashed = !!fl.crashed;
    const n = now(), k = n < knockTo ? (knockTo - n) / Math.max(0.001, knockTo - knockFrom) : 0;
    send(Math.max(strong, knockS * k), Math.max(weak, knockW * k), 100);     // a little longer than the gap, so it never stutters
  }

  IC.Input = {
    down, hit, cmd, poll, pressed, press, hold, endStep, setCommand, rumble, rumbleUpdate,
    /** 'keys' or 'pad': whichever was touched last. */
    get lastDevice() { return lastDevice; },
    /** How to work the throttle, for prompts. It names Z first because Ctrl sits next to the browser's own shortcuts. */
    get throttleHint() { return lastDevice === 'pad' ? 'Right trigger adds power, left trigger takes it off' : 'Hold Shift for power, Z to take it off'; },
  };
})();
