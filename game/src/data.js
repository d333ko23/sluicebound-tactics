// SLUICEBOUND data: 5 canal maps, 5 keeper classes with 15 abilities, 5 silt-beast kinds.
// The tide is the clock: every round the water level follows the map's tide table, low
// tiles flood, flooded tiles cost more to cross, conduct lantern flare, and bite at
// the start of a land unit's turn. Tiles that flood next round are forecast on the board.

export const GRID_W = 11;
export const GRID_H = 8;

// Terrain legend for map rows:
//   ,  low bank (elevation 0, floods first)    .  towpath (elevation 1)
//   ^  levee crest (elevation 2, stays dry)    ~  deep canal (swimmers only)
//   R  reed bed (elevation 0, cover: -1 damage taken)
//   #  crate stack (blocks movement and shots) G  the floodgate (defend it)
//   S  sluice wheel (elevation 1)
export const TERRAIN = {
  ',': { name: 'Low bank', elev: 0 },
  '.': { name: 'Towpath', elev: 1 },
  '^': { name: 'Levee crest', elev: 2 },
  '~': { name: 'Deep canal', elev: -1, deep: true },
  'R': { name: 'Reed bed', elev: 0, cover: true },
  '#': { name: 'Crate stack', elev: 1, block: true },
  'G': { name: 'Floodgate', elev: 1, gate: true },
  'S': { name: 'Sluice wheel', elev: 1 },
};

// Ability kinds the engine resolves: strike, push, pull, area, shield, heal,
// mark, slow, raiseTile, tideUp, tideDown, towAlly. `chain` arcs through floodwater.
export const KEEPERS = [
  {
    id: 'warden', name: 'Mara the Lockwarden', short: 'Warden', hp: 18, mov: 4, spd: 5,
    color: '#e8b34b', dark: '#8a5a1d', glyph: '⚓',
    blurb: 'Holds the gate line. Shoves beasts into deep water.',
    abilities: [
      { id: 'slam', name: 'Gate Slam', icon: '⚓', range: 1, dmg: 4, push: 1, target: 'enemy', desc: '4 dmg, push 1. Push into deep canal: +3 dmg.' },
      { id: 'bulwark', name: 'Bulwark', icon: '⛨', range: 0, shield: 3, area: 'selfAdj', target: 'self', cd: 2, desc: 'Shield 3 to Mara and adjacent allies.' },
      { id: 'anchor', name: 'Anchor Throw', icon: '🪝', range: 3, dmg: 3, pull: 1, target: 'enemy', cd: 2, desc: '3 dmg at range 3, drag the beast 1 tile closer.' },
    ],
  },
  {
    id: 'sluice', name: 'Piotr the Sluicewright', short: 'Sluice', hp: 14, mov: 4, spd: 6,
    color: '#4fc3c7', dark: '#1d6a70', glyph: '⚙',
    blurb: 'Works the wheels. Raises or drains the whole canal.',
    abilities: [
      { id: 'wrench', name: 'Wrench', icon: '🔧', range: 1, dmg: 3, target: 'enemy', desc: '3 dmg. Simple, honest, heavy.' },
      { id: 'open', name: 'Open Sluice', icon: '🌊', range: 0, tide: 1, target: 'self', cd: 3, desc: 'Water +1 NOW. Floods low ground under the beasts.' },
      { id: 'drain', name: 'Drain & Mend', icon: '🩹', range: 0, tide: -1, gateHeal: 3, target: 'self', cd: 3, desc: 'Water -1 and repair the floodgate +3.' },
    ],
  },
  {
    id: 'hauler', name: 'June the Chain-Hauler', short: 'Hauler', hp: 16, mov: 3, spd: 4,
    color: '#e07a4f', dark: '#8a3d1d', glyph: '⛓',
    blurb: 'Crane chains and towlines. Repositions everyone.',
    abilities: [
      { id: 'lash', name: 'Chain Lash', icon: '⛓', range: 2, dmg: 3, pull: 1, target: 'enemy', desc: '3 dmg at range 2, pull 1 toward June.' },
      { id: 'crane', name: 'Crane Swing', icon: '🏗', range: 0, dmg: 3, push: 1, area: 'adjEnemies', target: 'self', cd: 2, desc: '3 dmg and push 1 to every adjacent beast.' },
      { id: 'tow', name: 'Towline', icon: '🪢', range: 4, shield: 2, target: 'ally', cd: 2, desc: 'Drag an ally up to 3 tiles toward June, shield 2. Rescue from flood.' },
    ],
  },
  {
    id: 'lantern', name: 'Sef the Lantern-Keeper', short: 'Lantern', hp: 13, mov: 5, spd: 8,
    color: '#f2e37a', dark: '#9a8a2a', glyph: '🏮',
    blurb: 'Fastest on the towpath. Marks targets; flare arcs through floodwater.',
    abilities: [
      { id: 'flare', name: 'Flare Shot', icon: '🏮', range: 4, dmg: 2, mark: 1, chain: true, target: 'enemy', desc: '2 dmg, mark (+2 dmg taken). On flooded ground, arcs 1 dmg to adjacent flooded beasts.' },
      { id: 'signal', name: 'Signal Flare', icon: '✦', range: 3, mark: 1, area: 'radiusEnemies', target: 'tile', cd: 3, desc: 'Mark every beast within 1 tile of the target (+2 dmg taken).' },
      { id: 'guiding', name: 'Guiding Light', icon: '☀', range: 4, heal: 4, target: 'ally', cd: 2, desc: 'Heal an ally 4 at range 4.' },
    ],
  },
  {
    id: 'dredger', name: 'Odo the Dredger', short: 'Dredger', hp: 15, mov: 4, spd: 3,
    color: '#9ac74f', dark: '#4f701d', glyph: '⛏',
    blurb: 'Raises dry ground out of the flood, buries beasts in mud.',
    abilities: [
      { id: 'shovel', name: 'Shovel', icon: '⛏', range: 1, dmg: 4, target: 'enemy', desc: '4 dmg. The canal provides.' },
      { id: 'bank', name: 'Raise Bank', icon: '🧱', range: 2, raise: 1, target: 'tile', cd: 1, desc: 'Raise a tile +1 elevation: a dry refuge that stops flooding.' },
      { id: 'mud', name: 'Mud Bomb', icon: '💣', range: 3, dmg: 2, slow: 1, area: 'cross', target: 'tile', cd: 2, desc: '2 dmg in a cross at range 3, slows beasts (move -2).' },
    ],
  },
];

export const BEASTS = {
  hound: { name: 'Silt Hound', short: 'Hound', hp: 6, mov: 5, spd: 7, dmg: 2, range: 1, color: '#b0563f', glyph: '🐺', blurb: 'Fast. Bites keepers, ignores the gate.' },
  stalker: { name: 'Reed Stalker', short: 'Stalker', hp: 5, mov: 3, spd: 6, dmg: 2, range: 3, color: '#7a9a4f', glyph: '🦎', blurb: 'Spits from the reeds at range 3. Cover -1 dmg.' },
  brute: { name: 'Barge Brute', short: 'Brute', hp: 12, mov: 3, spd: 2, dmg: 4, range: 1, color: '#8a5aa0', glyph: '🦏', blurb: 'Slow wall of muscle. Heads for the floodgate.' },
  eel: { name: 'Mire Eel', short: 'Eel', hp: 7, mov: 5, spd: 5, dmg: 3, range: 1, color: '#3f8ab0', glyph: '🐍', swim: true, blurb: 'Swims deep canal. +2 dmg from flooded tiles.' },
  leviathan: { name: 'The Silt Leviathan', short: 'Leviathan', hp: 30, mov: 3, spd: 3, dmg: 5, range: 1, color: '#c73f5a', glyph: '🐙', swim: true, boss: true, blurb: 'It dammed the canal with its own body. Kill it before the tide tops the levee.' },
};

// Five maps, one campaign: clear the beasts, keep the gate standing, move upstream.
// tide[r] is the water level in round r+1 (the last value holds). Flooded = elev < water.
export const MAPS = [
  {
    name: '1 · The Lower Lock', gateHp: 18, tide: [0, 1, 1, 2, 2, 2, 3],
    intro: 'Silt hounds test the lower lock. Low banks (pale) flood when the tide hits 1 — watch the forecast hatching.',
    rows: [
      ',,,,......^',
      ',,RR...#..^',
      ',,...~~...G',
      ',..S.~~...G',
      ',,...~~...^',
      ',,RR...#..^',
      ',,,,......^',
      ',,,,,....^^',
    ],
    keepers: [[7, 2], [7, 4], [8, 3], [8, 1], [8, 5]],
    beasts: [['hound', 1, 1], ['hound', 1, 5], ['hound', 2, 3], ['stalker', 0, 3]],
  },
  {
    name: '2 · Reedmarket', gateHp: 18, tide: [1, 1, 2, 2, 2, 3],
    intro: 'Stalkers spit from the reed beds. Reeds give cover (-1 dmg) but flood first. Mark them with Sef, finish with Mara.',
    rows: [
      'RR,,....#^^',
      'R,,,..~~..^',
      ',,RR..~~..G',
      ',,...S~~..G',
      ',,RR...~~.^',
      'R,,,..#~~.^',
      'RR,,......^',
      ',,,,....^^^',
    ],
    keepers: [[7, 3], [6, 4], [8, 2], [8, 5], [7, 6]],
    beasts: [['stalker', 1, 1], ['stalker', 1, 6], ['hound', 2, 3], ['hound', 3, 6], ['eel', 6, 1]],
  },
  {
    name: '3 · The Broken Weir', gateHp: 20, tide: [1, 2, 2, 2, 3, 3],
    intro: 'A barge brute is coming for the gate itself. Push it into the deep canal, or raise the bank and let the flood slow it.',
    rows: [
      ',,,...#...^',
      ',RR..~~...^',
      ',,...~~..#G',
      ',,.S.~~...G',
      ',,...~~...^',
      ',RR..~~.#.^',
      ',,,...~~..^',
      ',,,,......^',
    ],
    keepers: [[7, 2], [7, 4], [8, 3], [8, 0], [8, 6]],
    beasts: [['brute', 1, 3], ['hound', 2, 1], ['hound', 2, 5], ['eel', 5, 2], ['stalker', 0, 6]],
  },
  {
    name: '4 · Night Freight', gateHp: 20, tide: [2, 2, 2, 3, 3, 3],
    intro: 'The tide starts at 2: only the levee crest stays dry. Flare arcs through floodwater — bunch the beasts, then light them up.',
    rows: [
      ',,,,#.....^',
      ',RR....~~.^',
      ',,...#.~~.G',
      ',,.S...~~.G',
      ',,...#.~~.^',
      ',RR....~~.^',
      ',,,,#.....^',
      ',,,,,....^^',
    ],
    keepers: [[6, 2], [6, 4], [7, 3], [8, 1], [8, 5]],
    beasts: [['eel', 7, 1], ['eel', 7, 5], ['hound', 2, 2], ['hound', 2, 5], ['brute', 1, 3], ['stalker', 0, 0]],
  },
  {
    name: '5 · The Silt Leviathan', gateHp: 22, tide: [1, 2, 2, 3, 3, 3, 3],
    intro: 'It dammed the canal with its own body, and the tide tops the levee at 3. Every keeper, every chain, every wheel — now.',
    rows: [
      ',,,,......^',
      ',RR..~~...^',
      ',,...~~..#G',
      ',,.S.~~...G',
      ',,...~~...^',
      ',RR..~~.#.^',
      ',,,,......^',
      ',,,,,....^^',
    ],
    keepers: [[7, 2], [7, 4], [8, 3], [8, 0], [8, 6]],
    beasts: [['leviathan', 5, 3], ['eel', 5, 1], ['eel', 5, 5], ['hound', 2, 1], ['hound', 2, 5], ['stalker', 0, 3]],
  },
];

export const RULES_TEXT = [
  'Each round, every unit acts once in speed order (ribbon on top). 2 AP per turn: move, then strike — or strike twice.',
  'The tide rises on the map table. Flooded tiles cost +1 to cross, deal 1 dmg at turn start, and conduct flare.',
  'Hatched tiles flood next round. Deep canal: swimmers only; shoving a beast in deals +3.',
  'Beast intent is telegraphed above each beast and in the panel: who it will hit, for how much.',
  'Win a map by clearing every beast. Lose if the floodgate falls or every keeper is down. Five maps, one campaign.',
];
