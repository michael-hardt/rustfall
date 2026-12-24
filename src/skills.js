// ============================================================================
// RUSTFALL — the learning system (data only). Replaces the old class system.
//
// Everything you can do is a skill from 0 to 100, and skills only rise by
// DOING the thing: each meaningful action has a chance to give +1 point
// ("You have become better at Mining! (34)"). Easy actions stop teaching
// you anything once your skill passes their difficulty, so to improve you
// have to take on harder rocks, deeper wrecks and tougher animals.
//
//   innate      everyone has them, no limits (Athletics, Toughness, Melee, Marksmanship)
//   trade       anyone can learn every trade to 100, no limits
//   discipline  combat powers. Restricted so nobody becomes godlike:
//               · learn at most 2 disciplines (at a lit campfire, for a price)
//               · all disciplines together are capped at 150 points
//                 (one master at 100 + one at 50, or two at 75)
//               · only 4 ability slots, changed only out of combat
//               · "fade" a discipline to shift points into another
// ============================================================================
const SKILL_MAX = 100;
const DISC_KNOWN_MAX = 2;
const DISC_CAP = 150;
const COMBAT_LOCK = 6;          // seconds after fighting before the loadout can change
const SLOT_KEYS = ['Z', 'X', 'G', 'B'];
const ABIL_KEYS = SLOT_KEYS;

// perk thresholds are skill points. profL() maps points to the old 1–10
// "level" scale used by the trade minigames: 0→1, 10→2 … 80–99→9, 100→10.
const SKILLS = {
  // ------------------------------------------------------------ innate ---
  athletics: { cat: 'innate', n: 'Athletics', icon: '🏃', color: '#7ad0ff',
    desc: 'Grows as you travel the wilds, faster in deep snow and storms. +0.12% move speed per point and slower hunger.',
    perks: { 25: 'Hunger drains 5% slower', 50: 'Deep snow slows you less', 75: 'Hunger drains 10% slower', 100: 'Tireless: +12% speed' } },
  toughness: { cat: 'innate', n: 'Toughness', icon: '❤', color: '#ff7070',
    desc: 'Grows when dangerous things hurt you, or when you endure the cold. +0.5 max health per point.',
    perks: { 30: 'Cold drains warmth 10% slower', 60: 'Bleed off 10% of heavy hits', 100: 'Iron Hide: +50 max health' } },
  melee: { cat: 'innate', n: 'Melee', icon: '🪓', color: '#e0a060',
    desc: 'Grows by landing axe blows on creatures that are a real threat to you. +0.6% melee damage per point.',
    perks: { 50: 'Axe swings knock foes back harder', 100: 'Woodsman: +60% melee damage' } },
  marksmanship: { cat: 'innate', n: 'Marksmanship', icon: '🎯', color: '#e0d060',
    desc: 'Grows by hitting worthy targets with the rifle. +0.5% rifle damage per point and saves ammo.',
    perks: { 40: '8% chance to not use a round', 80: '16% chance to not use a round', 100: 'Dead-eye: +50% rifle damage' } },

  // ------------------------------------------------------------ trades ---
  mining: { cat: 'trade', n: 'Mining', icon: '⛏', color: '#c0a080',
    desc: 'Break rock and ore. Harder ore teaches more: stone stops teaching at 20, coal 35, copper 45, iron 60, gold 85, quartz 100. Optional: strike the glint for crits and chain them into a vein streak.',
    perks: { 0: '+0.5% mining speed per point', 10: 'Chance of an extra ore (grows with skill)', 20: 'Wider glint window', 40: 'Double geode chance', 50: 'Rich veins: strikes can open a seam of extra ore', 60: 'Critical hits yield +1 more ore', 80: 'Vein streaks last one extra miss', 100: 'Master Miner: crits may yield elemental shards' } },
  salvage: { cat: 'trade', n: 'Salvage', icon: '🔧', color: '#a0c0d0',
    desc: 'Search wreckage. Hold to quick-search safely, or press E for a careful search: a push-your-luck minigame with a bigger haul and rare parts.',
    perks: { 0: '+0.4 pile stability per point', 20: 'See the exact strain of every part', 40: 'See which parts hide rare finds', 50: 'Quick searches find one extra part', 60: 'Bracing restores more stability', 80: 'One free brace per pile' } },
  scavenging: { cat: 'trade', n: 'Scavenging', icon: '🧺', color: '#9ad070',
    desc: 'Forage berries, mushrooms and herbs, and rummage through brush piles, hollow logs, dens and old caches. Hold to rummage, or press E to search carefully (a deduction minigame) for more finds.',
    perks: { 0: 'Chance of a double harvest (grows with skill)', 20: 'Careful search: +1 dig', 30: 'A rustle hints at one hidden find', 50: 'Spot caches and dens on the minimap', 60: 'Hazards buzz before you uncover them', 80: 'Careful search: +1 more dig', 100: 'Master Scavenger: rare finds twice as often' } },
  cooking: { cat: 'trade', n: 'Cooking', icon: '🍳', color: '#ff9a40',
    desc: 'Cook at a campfire. Discover recipes by experimenting with ingredients. Bigger, harder dishes teach more.',
    perks: { 0: 'Cook 3-ingredient meals', 10: 'Perfect window +10%', 20: 'Cookbook hints reveal one ingredient', 30: '4th pan slot (feasts!)', 40: 'Prompts give more warning', 50: '25% chance of an extra serving', 70: 'Cookbook hints reveal all ingredients', 100: 'Master Chef: gourmet buffs last twice as long' } },
  fishing: { cat: 'trade', n: 'Fishing', icon: '🎣', color: '#60b0ff',
    desc: 'Craft a rod, click on a lake, wait for a bite and reel it in. Pike teach more than trout. Rain makes fish bite.',
    perks: { 0: 'Catch trout', 10: 'Bigger reel zone', 30: 'Longer bite window', 40: 'Pike bite twice as often', 60: 'Fish fight less', 100: 'Master Angler: treasure from the lake bed' } },
  crafting: { cat: 'trade', n: 'Crafting', icon: '⚒', color: '#d0c0a0',
    desc: 'Grows by crafting things worth the effort: workbench gear and long recipes teach most. +0.5% crafting speed per point.',
    perks: { 50: '10% chance to craft twice as fast', 100: 'Master Crafter: 15% chance of a double craft' } },
  tinkering:   { cat: 'trade', n: 'Tinkering', icon: '⚙', color: '#d0b060', soon: true, desc: 'Coming soon: repair and modify gear, attach scopes, sharpen axes, socket gems and elemental shards.' },
  engineering: { cat: 'trade', n: 'Engineering', icon: '🛠', color: '#80d0a0', soon: true, desc: 'Coming soon: advanced machines, drones, a repairable snowmobile and an old logging truck.' },

  // ------------------------------------------------------- disciplines ---
  elementalism: { cat: 'disc', n: 'Elementalism', icon: '🜂', color: '#b07cff', look: 'elementalist',
    desc: 'Bind the raw forces of the wild into elemental servants. Grows by summoning and when you or your elemental fight worthy foes.',
    learn: { shard: 1 }, passive: 'Elementals have +0.8% health and +0.4% damage per point',
    perks: { 0: 'Summon Earth and Water elementals', 20: 'Fire and Air elementals answer you', 70: 'The Storm Spirit answers you' } },
  huntcraft: { cat: 'disc', n: 'Huntcraft', icon: '➶', color: '#5f9a4a', look: 'ranger',
    desc: 'The tracker\'s art: precise shots, marking prey, snares. Grows when your hunting abilities hit worthy targets.',
    learn: { hide: 4, bone: 2 }, passive: '+0.4% rifle damage per point, +1% meat from kills per point',
    perks: {} },
  guardianship: { cat: 'disc', n: 'Guardianship', icon: '⛨', color: '#a8743a', look: 'warden',
    desc: 'Hold the line for your friends. Grows when you protect them from dangerous creatures.',
    learn: { iron_plate: 8, hide: 2 }, passive: '+0.4 max health, +0.4% melee damage and −0.2% damage taken per point',
    perks: {} },
  machinist: { cat: 'disc', n: 'Machinist', icon: 'ϟ', color: '#e08a20', look: 'engineer',
    desc: 'Field repairs, overclocked machines and stored lightning. Grows when your abilities repair, power or zap something.',
    learn: { circuit: 4, wire: 6 }, passive: '+0.4% crafting and +0.3% mining speed per point',
    perks: {} },
  mending: { cat: 'disc', n: 'Mending', icon: '❦', color: '#4ab08a', look: 'herbalist',
    desc: 'Herb lore and the healing hand. Grows when you heal people who are actually hurt, or hold real threats in place.',
    learn: { herb: 6, mushroom: 3 }, passive: 'Food is 0.5% more filling per point; at 60, friends near you slowly regenerate',
    perks: {} },
};
const SKILL_LIST = Object.keys(SKILLS);
const DISC_LIST = SKILL_LIST.filter(k => SKILLS[k].cat === 'disc');
const PROF_LIST = SKILL_LIST.filter(k => SKILLS[k].cat === 'trade');
const PROFS = SKILLS;                 // the crafting module still says PROFS
const PROF_MAX = 10;
const skL = s => s >= 100 ? 10 : Math.min(9, 1 + Math.floor((s || 0) / 10));
const LOOKS = ['survivor', 'elementalist', 'ranger', 'warden', 'engineer', 'herbalist'];
const DEFAULT_DISC = 'elementalism';

// how hard each creature is to fight: they stop teaching combat skills once you pass this
const EN_DIF = { hare: 12, grazer: 22, crawler: 40, boar: 45, spitter: 55, stalker: 72, moose: 80, brute: 95 };

// ------------------------------------------------------------- abilities ---
// d: discipline, at: skill points needed, key: preferred slot when auto-equipped
const ABILITIES = {
  summon:  { d: 'elementalism', at: 0,   key: 'G', n: 'Summon Elemental', icon: '✦', cost: 35, cd: 6, desc: 'Open the summoning circle and bind an elemental. Channel 3s.' },
  bolt:    { d: 'elementalism', at: 20,  key: 'Z', n: 'Elemental Bolt', icon: '☄', cost: 9, cd: 0.7, fx: 'bolt', dmg: 16, range: 14, desc: 'Hurl a bolt of your bound element (arcane if none). Uses your elemental\'s affinities.' },
  bond:    { d: 'elementalism', at: 45,  key: 'X', n: 'Elemental Bond', icon: '❖', cost: 30, cd: 18, fx: 'bond', desc: 'Heal your elemental for 50% and empower it: +60% damage and speed for 8s.' },
  avatar:  { d: 'elementalism', at: 100, key: 'B', ult: true, n: 'Elemental Avatar', icon: '♛', cost: 60, cd: 60, fx: 'avatar', dur: 12, desc: 'MASTERY: your elemental swells into a towering avatar for 12s: full heal, double damage, specials recharge 3× faster.' },

  aimed:   { d: 'huntcraft', at: 0,   key: 'Z', n: 'Aimed Shot', icon: '◎', cost: 30, cd: 4, fx: 'line', dmg: 55, range: 18, desc: 'A piercing shot that hits everything in a line. No ammo needed.' },
  mark:    { d: 'huntcraft', at: 25,  key: 'X', n: 'Hunter\'s Mark', icon: '⌖', cost: 35, cd: 16, fx: 'mark', radius: 4, dur: 10, desc: 'Mark all foes near the target: they take +40% damage from everyone for 10s.' },
  snare:   { d: 'huntcraft', at: 50,  key: 'G', n: 'Snare Volley', icon: '⋔', cost: 40, cd: 14, fx: 'aoe', dmg: 22, radius: 2.8, slow: 3, desc: 'Rain bolas on the target area: damage and slow for 3s.' },
  rain:    { d: 'huntcraft', at: 100, key: 'B', ult: true, n: 'Arrow Storm', icon: '☔', cost: 60, cd: 45, fx: 'aoe', dmg: 75, radius: 4, slow: 2, range: 16, desc: 'MASTERY: a storm of arrows blankets a wide area: 75 damage and slow.' },

  bash:    { d: 'guardianship', at: 0,   key: 'Z', n: 'Shield Bash', icon: '✊', cost: 25, cd: 3, fx: 'cone', dmg: 30, radius: 2.4, knock: 1.6, stun: 1, desc: 'Smash everything in front of you: damage, knockback and a 1s stun.' },
  warcry:  { d: 'guardianship', at: 25,  key: 'X', n: 'War Cry', icon: '📯', cost: 40, cd: 20, fx: 'taunt', radius: 9, dur: 6, armor: 0.5, desc: 'Every attacker within 9 tiles turns on you. You take 50% less damage for 6s.' },
  wind:    { d: 'guardianship', at: 50,  key: 'G', n: 'Second Wind', icon: '✚', cost: 50, cd: 30, fx: 'heal', heal: 55, radius: 0, desc: 'Catch your breath: heal 55 health instantly.' },
  unbreak: { d: 'guardianship', at: 100, key: 'B', ult: true, n: 'Unbreakable', icon: '🛡', cost: 60, cd: 50, fx: 'taunt', radius: 12, dur: 8, armor: 0.25, desc: 'MASTERY: everything within 12 tiles must fight you, and you take 75% less damage for 8s.' },

  repair:  { d: 'machinist', at: 0,   key: 'Z', n: 'Repair Pulse', icon: '🔧', cost: 35, cd: 8, fx: 'repair', heal: 160, radius: 6, desc: 'Repair every building within 6 tiles by 160.' },
  arc:     { d: 'machinist', at: 25,  key: 'X', n: 'Arc Discharge', icon: 'ϟ', cost: 40, cd: 10, fx: 'chain', dmg: 30, range: 8, jumps: 4, desc: 'Lightning jumps between up to 4 foes near you.' },
  overclock:{ d: 'machinist', at: 50, key: 'G', n: 'Overclock', icon: '⏩', cost: 45, cd: 25, fx: 'overclock', radius: 8, dur: 15, desc: 'Machines within 8 tiles run twice as fast for 15s.' },
  overload:{ d: 'machinist', at: 100, key: 'B', ult: true, n: 'Tesla Overload', icon: '⚡', cost: 60, cd: 40, fx: 'chain', dmg: 55, range: 10, jumps: 9, desc: 'MASTERY: a massive discharge leaps between up to 9 foes.' },

  salve:   { d: 'mending', at: 0,   key: 'Z', n: 'Healing Salve', icon: '✚', cost: 30, cd: 5, fx: 'heal', heal: 35, radius: 6, desc: 'Heal yourself and all friends within 6 tiles for 35.' },
  grasp:   { d: 'mending', at: 25,  key: 'X', n: 'Nature\'s Grasp', icon: '♣', cost: 40, cd: 15, fx: 'aoe', dmg: 10, radius: 3, root: 4, desc: 'Roots burst from the ground: all foes in the area are held for 4s.' },
  rejuv:   { d: 'mending', at: 50,  key: 'G', n: 'Rejuvenate', icon: '❀', cost: 45, cd: 20, fx: 'buff', radius: 7, dur: 10, buff: { regen: 5, speed: 1.2 }, desc: 'Friends within 7 tiles regenerate 5/s and move 20% faster for 10s.' },
  bloom:   { d: 'mending', at: 100, key: 'B', ult: true, n: 'Wild Bloom', icon: '✿', cost: 70, cd: 50, fx: 'heal', heal: 80, radius: 10, desc: 'MASTERY: the forest floor blooms, healing everyone within 10 tiles for 80.' },
};
const ABIL_LIST = Object.keys(ABILITIES);
const discAbils = d => ABIL_LIST.filter(k => ABILITIES[k].d === d);
const EL_AT = { earth: 0, water: 0, fire: 20, air: 20, storm: 70 };

// ------------------------------------------------------------------ pets ---
// mult: damage multipliers vs creature types (strong >1, weak <1).
const ELEMENTS = {
  earth: {
    n: 'Earth Elemental', short: 'Earth', icon: '⛰', color: '#c08a4a', glow: '#ff9a30',
    title: 'Colossus of the Deep Stone', hp: 420, speed: 2.4, r: 0.55,
    attack: { n: 'Seismic Slam', range: 1.9, rate: 1.9, dmg: 24, radius: 2.0, stun: 0.9 },
    special: { n: 'Stoneskin Taunt', rate: 5, desc: 'Enemies within 5 tiles are forced to attack it.' },
    bonus: 'You take 25% less damage while it lives.',
    weak: 'Slow, and cannot cross open water. Agile cougars dodge its blows.',
    mult: { spitter: 1.6, crawler: 1.2, brute: 1.0, stalker: 0.6, grazer: 1 },
  },
  fire: {
    n: 'Fire Elemental', short: 'Fire', icon: '🔥', color: '#ff6a20', glow: '#ffb040',
    title: 'Wrath of the Wildfire', hp: 150, speed: 4.0, r: 0.4, fly: true,
    attack: { n: 'Fireball', range: 7, rate: 1.1, dmg: 12, burn: 3, burnDps: 5 },
    special: { n: 'Flame Nova', rate: 8, dmg: 22, radius: 2.6, desc: 'Erupts in a ring of fire every 8s.' },
    bonus: 'A walking hearth: keeps you warm and hunger drains 40% slower.',
    weak: 'Fragile. Hurt by lakes, rain and snow. Thick-hided bears shrug off flames.',
    mult: { crawler: 1.5, stalker: 1.3, grazer: 1.5, brute: 0.7, spitter: 1.0 },
  },
  water: {
    n: 'Water Elemental', short: 'Water', icon: '🌊', color: '#3a9adf', glow: '#80d0ff',
    title: 'Tide of the Northern Lakes', hp: 230, speed: 3.6, r: 0.45,
    attack: { n: 'Tidal Jet', range: 6, rate: 1.0, dmg: 9, slow: 2 },
    special: { n: 'Healing Tide', rate: 1, heal: 3.5, radius: 5, desc: 'Heals you, your friends and itself 3.5 health per second.' },
    bonus: 'A walking spring: constant healing for the whole group. Stronger in the rain.',
    weak: 'Low damage. Sluggish in the cold of night and freezes solid in hard frost.',
    mult: { brute: 1.4, spitter: 1.2, crawler: 0.8, stalker: 1.0, grazer: 1 },
  },
  air: {
    n: 'Air Elemental', short: 'Air', icon: '🌪', color: '#d8ecf0', glow: '#ffffff',
    title: 'Howl of the Mountain Winds', hp: 120, speed: 6.2, r: 0.4, fly: true,
    attack: { n: 'Gale Strike', range: 2.3, rate: 0.55, dmg: 8, knock: 0.7 },
    special: { n: 'Cyclone', rate: 7, dmg: 16, radius: 3.2, knock: 2.2, desc: 'Spins up a cyclone that throws back everything nearby.' },
    bonus: 'Tailwind: you move 20% faster. Gusts make it stronger.',
    weak: 'Very fragile. Grizzly bears are too heavy to push and take half damage.',
    mult: { stalker: 1.5, spitter: 1.3, crawler: 1.1, brute: 0.5, grazer: 1 },
  },
  storm: {
    n: 'Storm Spirit', short: 'Storm', icon: '⚡', color: '#8a7aff', glow: '#b0e0ff',
    title: 'Fury of the Thunderhead', hp: 140, speed: 4.6, r: 0.45, fly: true,
    attack: { n: 'Chain Lightning', range: 7.5, rate: 1.4, dmg: 18, jumps: 2, jumpR: 3.2 },
    special: { n: 'Thunderclap', rate: 10, dmg: 40, radius: 2.2, desc: 'Calls down a lightning strike every 10s.' },
    bonus: 'Highest damage of any elemental. Feeds on thunderstorms (no upkeep).',
    weak: 'Unstable: drains 1.4 energy per second and is dismissed when you run dry.',
    upkeep: 1.4,
    mult: { spitter: 1.5, brute: 1.2, crawler: 0.9, stalker: 1.0, grazer: 1 },
  },
};
const EL_LIST = Object.keys(ELEMENTS);
const PET_COLORS = Object.fromEntries(EL_LIST.map(k => [k, ELEMENTS[k].color]));
const SUMMON_TIME = 3.2;
// rare legendary versions of wildlife: much tougher, extra loot, great teachers
const ELITE_NAMES = { grazer: 'White Stag', boar: 'Old Tusk', moose: 'Ironhorn', hare: 'Moonhare', crawler: 'Alpha Wolf', brute: 'Scarback', stalker: 'Ghost Cat' };
