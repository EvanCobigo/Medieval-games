// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 00 roster: the two houses of the battle and the eight rivals of the
// tournament, each named for a real glaze or ware
// ============================================================================
// glaze2 and pattern paint the plates (PATTERNS in 08); crest builds the helm's
// crest (08); temper is the Brain's persona (06).
const HOUSE_BASE = {
  trimMetal: 0.85, bisque: 0xc9b896, padding: 0x8d7a5c, gamb: 0x7d6c50, leather: 0x4a3122, iron: 0x4a4a50, blade: 0xf1ede4,
  rune: 0xd6a548, glow: 0xffd38a, charge: 'sun', pattern: 'plain', crest: 'sun', rune0: 'none',
};
const HOUSES = {
  aurel: { name: 'Aurel', title: 'the Gilded', ware: 'cream slip and gold leaf', glaze: 0xeee2c8, glaze2: 0xb03226, trim: 0xe0a83a, cloth: 0xa42a20, glow: 0xffd38a, rune: 0xd6a548,
    crest: 'sun', charge: 'sun', pattern: 'plain', rune0: 'keen', temper: { aggression: 0.62, skill: 0.84, cunning: 0.45, patience: 0.5, style: 'cutter' },
    line: 'Never lost a bill. Rarely lost a bout.' },
  vesper: { name: 'Vesper', title: 'the Evening Star', ware: 'midnight blue, silver flecked', glaze: 0x3f588f, glaze2: 0xdfe8ff, trim: 0xd2d7e4, bisque: 0xa9aab0, padding: 0x5e6272, gamb: 0x565b6b, leather: 0x3b3530, blade: 0xe9ebef, cloth: 0x2d3f9a, glow: 0xaecbff, rune: 0x9fb2dd,
    crest: 'moon', charge: 'star', pattern: 'stars', rune0: 'swift', temper: { aggression: 0.5, skill: 0.88, cunning: 0.7, patience: 0.6, style: 'thruster' },
    line: 'Arrives late. Leaves with the prize.' },
  celadon: { name: 'Celadon', title: 'the Patient', ware: 'jade crackle', glaze: 0x8fc4a4, glaze2: 0x2f5f4c, trim: 0xe9dcae, cloth: 0x1f6b57, glow: 0xb8ffd9, rune: 0x7ad0a8, gamb: 0x6b7460, padding: 0x76806a,
    crest: 'lotus', charge: 'star', pattern: 'crackle', rune0: 'none', temper: { aggression: 0.34, skill: 0.93, cunning: 0.6, patience: 0.9, style: 'thruster' },
    line: 'Will wait. Has waited. Is still waiting.' },
  raku: { name: 'Raku', title: 'the Twice-Burnt', ware: 'smoked black and live ember', glaze: 0x34302f, glaze2: 0xff6a1c, trim: 0xb9764a, trimMetal: 0.9, bisque: 0x6a5548, cloth: 0xd2501a, glow: 0xff9a4a, rune: 0xff7a2a, gamb: 0x4a4038, padding: 0x584a40, leather: 0x2c2320,
    crest: 'horns', charge: 'sun', pattern: 'ember', rune0: 'keen', temper: { aggression: 0.9, skill: 0.72, cunning: 0.3, patience: 0.2, style: 'grappler' },
    line: 'Pulled from the fire too early. Still angry.' },
  majolica: { name: 'Majolica', title: 'the Loud', ware: 'tin white with painted harlequin', glaze: 0xf6f0de, glaze2: 0x1f8f8a, trim: 0xf0b429, cloth: 0xd9512c, glow: 0xffe08a, rune: 0xf0b429,
    crest: 'fan', charge: 'sun', pattern: 'chequer', rune0: 'swift', temper: { aggression: 0.72, skill: 0.76, cunning: 0.92, patience: 0.35, style: 'cutter' },
    line: 'Paid by the gasp.' },
  tenmoku: { name: 'Tenmoku', title: "Hare's-Fur", ware: 'iron brown, streaked amber', glaze: 0x4b2614, glaze2: 0xe6a050, trim: 0xf0d9a6, bisque: 0x8a6a4a, cloth: 0xc98a2a, glow: 0xffc27a, rune: 0xe0a050, leather: 0x2e1c12,
    crest: 'antlers', charge: 'star', pattern: 'fur', rune0: 'none', temper: { aggression: 0.55, skill: 0.86, cunning: 0.5, patience: 0.75, style: 'grappler' },
    line: 'Says little. Hits twice.' },
  delft: { name: 'Delft', title: 'of the Low Kilns', ware: 'white with cobalt lattice', glaze: 0xf2f5f8, glaze2: 0x1f49b0, trim: 0xc9d3e4, bisque: 0xc8c6c0, cloth: 0x1c3f9c, glow: 0xa8c8ff, rune: 0x5a86e0, gamb: 0x74788a, padding: 0x7c8296,
    crest: 'mill', charge: 'star', pattern: 'lattice', rune0: 'swift', temper: { aggression: 0.46, skill: 0.82, cunning: 0.65, patience: 0.7, style: 'cutter' },
    line: 'The windmill is load-bearing.' },
  oxblood: { name: 'Oxblood', title: 'the Uninsured', ware: 'copper red, fired to black', glaze: 0xa81f1c, glaze2: 0x1d1012, trim: 0xe8c987, bisque: 0xb08a70, cloth: 0x7a0f18, glow: 0xff8a6a, rune: 0xff5a3a, leather: 0x2a1614,
    crest: 'flame', charge: 'sun', pattern: 'scorch', rune0: 'keen', temper: { aggression: 0.96, skill: 0.7, cunning: 0.4, patience: 0.1, style: 'cutter' },
    line: 'Defends mostly by accident.' },
};
for (const k in HOUSES) { HOUSES[k] = Object.assign({ id: k }, HOUSE_BASE, HOUSES[k]); HOUSES[k].css = '#' + HOUSES[k].glaze.toString(16).padStart(6, '0'); }
const RIVALS = Object.keys(HOUSES);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// the persona a rival fights with (reaction as rollPersona derives it)
const rivalPersona = (id) => { const t = HOUSES[id].temper; return Object.assign({}, t, { reaction: Math.max(0.12, Math.min(0.27, 0.275 - 0.13 * t.skill)) }); };
