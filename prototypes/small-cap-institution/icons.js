// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// Original flat drawings: a quiet two-letter mark for every company and thing you can own, initials for people, and one set of line icons (24 x 24).
window.Icons = (() => {
  const TONES = ['#1F3A5F', '#2B5C6B', '#4A4E69', '#3C5A4C', '#6B4B4B', '#4D5B75', '#5A5340', '#374A67'], SPECIAL = { FUND: ['IX', '#12355B'], GOLD: ['Au', '#8A6A1F'], BOND: ['Bd', '#3F4B5C'], SHOT: ['VC', '#4A3F63'] };
  const code = key => { let k = 5; for (const c of key) k = (k * 33 + c.charCodeAt(0)) % 9973; return k; };
  const mark = (cls, size, r, bg, fg, text, px, line = '') => `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><rect x=".5" y=".5" width="47" height="47" rx="${r}" fill="${bg}"${line}/><text x="24" y="${24 + px * 0.36}" text-anchor="middle" font-size="${px}" font-weight="650" fill="${fg}">${text}</text></svg>`;
  const s = (d, w = 1.75) => `<path fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`, f = d => `<path fill="currentColor" d="${d}"/>`;
  const speaker = s('M4 9.5H7.5L12 5.5V18.5L7.500 14.5H4Z');
  const SIGN = {
    plus: s('M12 5.5V18.5M5.5 12H18.5'), minus: s('M5.500 12H18.500'), turnr: s('M19 12A7 7 0 1 1 16.500 6.700M16.900 3.200V7H13'), home: s('M4.500 11L12 4.800L19.500 11M6.500 9.800V19H17.500V9.800M10.200 19V13.500H13.800V19'),
    pause: f('M7.500 5.500H10V18.500H7.500ZM14 5.500H16.500V18.500H14Z'), play: f('M8 5.200L18.500 12L8 18.800Z'), sound: speaker + s('M15.300 9.200Q17.300 12 15.300 14.800M18 6.800Q21.300 12 18 17.200'), soft: speaker + s('M15.300 9.200Q17.300 12 15.300 14.800'), mute: speaker + s('M16 9.700L20.500 14.300M20.500 9.700L16 14.300'),
    up: f('M12 6L19.500 18H4.500Z'), down: f('M12 18L4.500 6H19.500Z'), left: s('M14.500 6L8.500 12L14.500 18'), right: s('M9.500 6L15.500 12L9.500 18'), close: s('M6.500 6.500L17.500 17.500M17.500 6.500L6.500 17.500'), tick: s('M5.500 12.500L10 17L18.500 7.500'), lock: s('M6 11H18V19.500H6ZM8.500 11V8A3.500 3.500 0 0 1 15.500 8V11'),
    trading: s('M4 19.500H20M7 16V9M7 9V6.500M12 16V11M12 8V5M17 14V8M17 5.500V4') + s('M5.300 9H8.700V14.500H5.300ZM10.300 8H13.700V13H10.300ZM15.300 5.800H18.700V11.500H15.300Z', 1.5), news: s('M4.500 5H16.500V19H6A1.500 1.500 0 0 1 4.500 17.500ZM16.500 9H19.500V17.500A1.500 1.500 0 0 1 16.500 17.500M7.500 8.500H13.500M7.500 12H13.500M7.500 15.500H11.500'),
    clients: s('M9 11.500A3.200 3.200 0 1 0 9 5.100A3.200 3.200 0 0 0 9 11.500ZM3.200 19C3.200 15.800 5.700 14 9 14S14.800 15.800 14.800 19M15.500 5.500A3 3 0 0 1 15.500 11.200M17.200 14.300C19.400 14.900 20.800 16.600 20.800 19'), hr: s('M4 8H20V19H4ZM9 8V5H15V8M4 12.500H20M12 11.500V13.500'),
    accounts: s('M5.500 4H18.500V20H5.500ZM8.500 7H15.500V10H8.500Z') + s('M8.700 13.500H8.800M12 13.500H12.100M15.200 13.500H15.300M8.700 16.700H8.800M12 16.700H12.100M15.200 16.700H15.300', 2.2), desk: s('M3.500 10H20.500M5 10V19M19 10V19M12.500 10V15H19M8 10V6H13V10'), building: s('M4 20H20M5.500 20V9L12 5L18.500 9V20M9 20V12.500M12 20V12.500M15 20V12.500M5.500 9H18.500'),
    coin: s('M12 20A8 8 0 1 0 12 4A8 8 0 0 0 12 20ZM14.500 9.300C13.800 8.300 9.700 7.900 9.700 10.200S14.600 11.700 14.600 13.900S10 15.900 9.300 14.600M12 7V17'), letter: s('M4 6.500H20V17.500H4ZM4.500 7L12 13L19.500 7'), phone: s('M6 4.500H9L10.500 8.500L8.500 10C9.500 12.300 11.500 14.400 14 15.500L15.500 13.500L19.500 15V18C19.500 19 18.700 19.600 17.700 19.500C10.500 18.800 5.200 13.500 4.500 6.300C4.400 5.300 5 4.500 6 4.500Z'),
    cup: s('M5.500 9H16V15A4 4 0 0 1 12 19H9.500A4 4 0 0 1 5.500 15ZM16 10.500H17.500A2 2 0 0 1 17.500 15H16M9 5V6.500M12.500 5V6.500'), box: s('M4.500 8L12 4.500L19.500 8V16L12 19.500L4.500 16ZM4.500 8L12 11.500L19.500 8M12 11.500V19.500'), leaf: s('M5 19C4.500 10 10 5 19 5C19 14 14.500 18.500 7.500 17M5 19L13 11'), zzz: s('M5 13H10.500L5 19H10.500M13 5H19.500L13 12H19.500'),
    alert: s('M12 4.500L20.500 19H3.500ZM12 10V14') + s('M12 16.500H12.100', 2.2), people: s('M12 11.500A3.500 3.500 0 1 0 12 4.500A3.500 3.500 0 0 0 12 11.500ZM5.500 19.500C5.500 16 8.300 14 12 14S18.500 16 18.500 19.500'),
  };
  return {
    logo: (key, size = 32) => { const q = SPECIAL[key]; return mark('logo', size, 7, q ? q[1] : TONES[code(key) % TONES.length], '#fff', q ? q[0] : key.slice(0, 2), 19); },
    /** Initials. who is a name, or the id of somebody on the staff. */
    face: (who, size = 40) => { const p = Sim.PEOPLE.find(q => q.id === who), n = (p ? p.name : who).split(' '); return mark('face', size, 23.5, '#E9EDF2', '#23364D', n[0][0] + (n[1] ? n[1][0] : ''), 17, ' stroke="#CBD3DD"'); },
    sign: (key, size = 24) => `<svg class="sign" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${SIGN[key] || ''}</svg>`,
  };
})();
