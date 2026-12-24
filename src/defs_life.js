// ============================================================================
// RUSTFALL — the long game (data only): gear tiers, wear & repair (Tinkering),
// the bounty board and camp renown, the journal, expeditions, night types,
// daytime events, action perks and balance numbers from the playtest bot.
// ============================================================================

// ---------------------------------------------------------- balance ---
// Skill-up multipliers per skill. The playtest bot measured skill-ups per
// minute of activity: cooking 1-2, fishing 2-3, scavenging 2-7, against 8-16
// for mining and 10-17 for combat. These bring the slow trades closer.
const SK_RATE = { cooking: 2.6, fishing: 2.4, scavenging: 1.6, crafting: 1.5, tinkering: 1.4 };
// Combat skills slow down when you keep fighting the same kind of enemy:
// each hit adds to a per-type "routine" that fades with a 90 s half-life.
const ROUTINE_HALF = 90, ROUTINE_K = 14;
const RESPAWN_PROTECT = 5;       // seconds of protection after respawning
DEFS.tuning.hungerRate = 0.23;    // was 0.2: food was never a worry

// ----------------------------------------------------------- items ---
Object.assign(DEFS.items, {
  // tier-2 gear: upgrades eat the hides, bone and crystals players pile up
  wolf_hood:     { n: 'Wolfskin Hood', c: '#9a9488', gear: 'head', tier2: 'fur_hat', gs: { hp: 12, armor: 0.05, warmth: 3 }, desc: 'Made from the pelts of the night wolves. Warm, and it turns a bite.' },
  plated_armor:  { n: 'Bone-Plated Armor', c: '#d8ccb0', gear: 'body', tier2: 'armor_leather', gs: { armor: 0.3, hp: 10 }, desc: 'Leather armor laced with bone and iron plates. Blocks 30% of damage.' },
  trail_boots:   { n: 'Trail Boots', c: '#4a3a2a', gear: 'feet', tier2: 'boots', gs: { speed: 0.1, carry: 20, warmth: 2 }, desc: 'Move 10% faster and carry a little more.' },
  grip_gloves:   { n: 'Steel-Grip Gloves', c: '#7a8088', gear: 'hands', tier2: 'gloves', gs: { gather: 0.3, hazard: 0.7, dmg: 0.05 }, desc: 'Gather 30% faster. Shrugs off 70% of scavenging hazards.' },
  crystal_charm: { n: 'Crystal Charm', c: '#e8c040', gear: 'charm', tier2: 'charm', gs: { meat: 0.5, regen: 0.2, hp: 10 }, desc: 'Gold set with crystal. The hunter\'s luck, and more besides.' },
  bone_talisman: { n: 'Bone Talisman', c: '#e0d8c0', gear: 'trinket', gs: { armor: 0.05, regen: 0.15, hp: 5 }, desc: 'Carved bone and crystal. A little protection, a little focus.' },
  // trail food and journal finds
  jerky:         { n: 'Smoked Jerky', c: '#7a3a22', food: 22, desc: 'Preserved over a campfire. Light to carry.' },
  glowfin:       { n: 'Glowfin', c: '#60e0d0', food: 30, heal: 25, desc: 'A pale fish that only rises on quiet nights. It glows faintly, and heals.' },
  // a building: the group's notice board
  board:         { n: 'Notice Board', c: '#a07a48', b: true },
});
Object.assign(DEFS.buildings, {
  board: { n: 'Notice Board', hp: 150, solid: true, desc: 'Group bounties: pin up jobs, turn them in together, and earn your camp renown.' },
});
DEFS.recipes.push(
  { id: 'wolf_hood',     out: { wolf_hood: 1 },     in: { fur_hat: 1, hide: 10, bone: 3, crystal: 2 }, time: 2, st: 'workbench' },
  { id: 'plated_armor',  out: { plated_armor: 1 },  in: { armor_leather: 1, bone: 10, iron_plate: 6, hide: 8 }, time: 3, st: 'workbench' },
  { id: 'trail_boots',   out: { trail_boots: 1 },   in: { boots: 1, hide: 8, alum: 3 }, time: 2, st: 'workbench' },
  { id: 'grip_gloves',   out: { grip_gloves: 1 },   in: { gloves: 1, hide: 6, steel: 2 }, time: 2, st: 'workbench' },
  { id: 'crystal_charm', out: { crystal_charm: 1 }, in: { charm: 1, crystal: 12, geode: 2 }, time: 2.5, st: 'workbench' },
  { id: 'bone_talisman', out: { bone_talisman: 1 }, in: { bone: 12, crystal: 4, hide: 2 }, time: 2, st: 'workbench' },
  { id: 'jerky',         out: { jerky: 2 },         in: { meat: 2 }, time: 3, st: 'campfire', need: { cooking: 35 } },
  { id: 'jerky_pork',    out: { jerky: 2 },         in: { pork: 2 }, time: 3, st: 'campfire', need: { cooking: 35 } },
  { id: 'board',         out: { board: 1 },         in: { wood: 10, iron_plate: 2 }, time: 1.5 },
);
// medkits were piling up (15-20 unused per hour): dearer, rarer
{ const r = DEFS.recipes.find(r => r.id === 'medkit'); if (r) r.in = { berries: 3, herb: 2, wire: 2 }; }

// ----------------------------------------------------- wear & repair ---
// Worn gear wears down with use. Broken gear gives no stats until repaired.
// Wear per event: tool per rock strike, head/body per point of damage taken,
// hands per gathering action, feet/back per tile walked. Charms never wear.
const WEAR = {
  tool:  { pick_iron: 1 / 450, pick_steel: 1 / 800 },
  head:  1 / 900, body: 1 / 1400,         // per point of damage taken
  hands: 1 / 600,                          // per gathering action
  feet:  1 / 4500, back: 1 / 9000,         // per tile walked
};
// repair cost: a quarter of the recipe's raw inputs per 100% wear (min 1 each),
// minus the item being upgraded. Tinkering makes it cheaper.
const REPAIR_FINE = 0.15;   // fine-tuned repairs: +15% durability over the top

// ----------------------------------------------------------- camp ---
const CAMP_LV = [
  { at: 0,   n: 'Rough Camp',        perk: 'A tent, a stash and a fire.' },
  { at: 80,  n: 'Settled Camp',      perk: 'Resting at a campfire heals twice as fast. You respawn with full health.' },
  { at: 220, n: 'Outfitted Camp',    perk: 'Repairs cost 25% less. Everyone carries 20 more.' },
  { at: 450, n: 'Homestead',         perk: 'Rest at a fire to become Well Rested: +25% skill-up chance for 4 minutes.' },
  { at: 800, n: 'Legend of the North', perk: '+10% max health for everyone, and bounties pay double renown.' },
];
const campLevel = r => { let l = 0; CAMP_LV.forEach((c, i) => { if (r >= c.at) l = i; }); return l; };

// --------------------------------------------------------- bounties ---
// kind: give (hand in items at the board), do (counted from stats while
// the bounty is up). skill: the trade a bounty teaches when turned in.
const BOUNTIES = [
  { id: 'hides',   kind: 'give', item: 'hide',   n: [15, 30], renown: 18, skill: 'crafting',  n_: 'Tanner\'s order',  t: 'Bring {n} hides for the camp\'s bedding.' },
  { id: 'bone',    kind: 'give', item: 'bone',   n: [10, 20], renown: 15, skill: 'crafting',  n_: 'Bone pile',        t: 'Bring {n} bone for tools and talismans.' },
  { id: 'coal',    kind: 'give', item: 'coal',   n: [30, 60], renown: 14, skill: 'mining',    n_: 'Winter fuel',      t: 'Stock {n} coal for the cold nights.' },
  { id: 'crystal', kind: 'give', item: 'crystal', n: [8, 16], renown: 22, skill: 'mining',    n_: 'Gold for the radio', t: 'Bring {n} gold to wire the camp radio.' },
  { id: 'scrap',   kind: 'give', item: 'scrap',  n: [15, 30], renown: 16, skill: 'salvage',   n_: 'Scrap drive',      t: 'Bring {n} scrap metal.' },
  { id: 'fish',    kind: 'give', item: 'fish',   n: [6, 12],  renown: 16, skill: 'fishing',   n_: 'Fish fry',         t: 'Bring {n} trout for a camp fish fry.' },
  { id: 'jerky',   kind: 'give', item: 'jerky',  n: [6, 10],  renown: 20, skill: 'cooking',   n_: 'Trail rations',    t: 'Smoke {n} jerky for the expedition.' },
  { id: 'meals',   kind: 'do',   stat: 'cooked', n: [6, 10],  renown: 20, skill: 'cooking',   n_: 'Camp kitchen',     t: 'Cook {n} meals at the campfire.' },
  { id: 'gourmet', kind: 'do',   stat: 'gourmet', n: [2, 3],  renown: 28, skill: 'cooking',   n_: 'Fine dining',      t: 'Cook {n} gourmet (3-star) dishes.' },
  { id: 'pike',    kind: 'do',   stat: 'fish:pike', n: [2, 4], renown: 26, skill: 'fishing',  n_: 'The big one',      t: 'Land {n} pike.' },
  { id: 'geodes',  kind: 'do',   stat: 'geode',  n: [3, 6],   renown: 22, skill: 'mining',    n_: 'Rock hounds',      t: 'Find {n} geodes while mining.' },
  { id: 'wrecks',  kind: 'do',   stat: 'salvClear', n: [2, 4], renown: 24, skill: 'salvage',  n_: 'Strip the wrecks', t: 'Pick {n} wrecks clean with careful searches.' },
  { id: 'dens',    kind: 'do',   stat: 'scavAll', n: [1, 3],  renown: 24, skill: 'scavenging', n_: 'Nothing left behind', t: 'Find everything in {n} careful searches.' },
  { id: 'wolves',  kind: 'do',   stat: 'kill:crawler', n: [25, 45], renown: 16, skill: 'toughness', n_: 'Thin the pack', t: 'Kill {n} night wolves.' },
  { id: 'legend',  kind: 'do',   stat: 'legend', n: [1, 1],   renown: 40, skill: 'marksmanship', n_: 'Legendary hunt', t: 'Bring down a legendary animal or an alpha.' },
  { id: 'place',   kind: 'do',   stat: 'poi',    n: [1, 1],   renown: 35, skill: 'athletics', n_: 'Into the wild',    t: 'Discover an expedition site.' },
  { id: 'repair',  kind: 'do',   stat: 'repair', n: [3, 5],   renown: 18, skill: 'tinkering', n_: 'Mend and make do', t: 'Repair {n} pieces of gear.' },
];
const BOUNTY_REWARDS = [['shard', 6], ['steel', 10], ['medkit', 14], ['radio_part', 5], ['geode', 14], ['ration', 10], ['circuit', 10], ['ammo', 12], ['quartz', 8]];

// ----------------------------------------------------------- journal ---
// Every entry is a first discovery. cat -> list of [key, label]
const JOURNAL = {
  fish:     { n: 'Catches', icon: '🐟', list: [['fish', 'Trout'], ['pike', 'Pike'], ['glowfin', 'Glowfin'], ['junk', 'A boot (or worse)'], ['treasure', 'Sunken treasure']] },
  wildlife: { n: 'Wildlife', icon: '🦌', list: [['hare', 'Snowshoe Hare'], ['grazer', 'Deer'], ['boar', 'Wild Boar'], ['moose', 'Bull Moose'], ['crawler', 'Night Wolf'], ['brute', 'Bear'], ['spitter', 'Raider'], ['stalker', 'Wolverine'], ['legend', 'A legendary animal'], ['alpha', 'An alpha of the pack']] },
  geology:  { n: 'Geology', icon: '💎', list: [['stone', 'Granite'], ['coal', 'Coal seam'], ['copper_ore', 'Copper'], ['iron_ore', 'Iron'], ['crystal', 'Gold'], ['quartz', 'Quartz'], ['geode', 'A geode'], ['shard', 'Elemental Shard'], ['rich', 'A rich vein'], ['pocket', 'A geode pocket']] },
  finds:    { n: 'Finds', icon: '🧰', list: [['radio_part', 'Radio Parts'], ['circuit', 'Circuit board'], ['charm', 'A hunter\'s charm'], ['rod', 'An old fishing rod'], ['steel', 'Steel stock'], ['medkit', 'First aid kit'], ['den', 'An animal den, emptied'], ['cache', 'A trapper\'s cache, emptied']] },
  places:   { n: 'Places', icon: '🗺', list: [['crash2', 'Abandoned Logging Camp'], ['tower', 'Fire Lookout'], ['shaft', 'Old Mine Shaft'], ['hunter', 'Hunter\'s Camp']] },
  nights:   { n: 'Nights', icon: '🌙', list: [['wave', 'A wolf night'], ['quiet', 'A quiet night'], ['alpha', 'An alpha night'], ['fog', 'A fog night']] },
};
const JOURNAL_TOTAL = Object.values(JOURNAL).reduce((a, c) => a + c.list.length, 0);
const JOURNAL_MILESTONES = [[10, { geode: 2, medkit: 2 }], [20, { shard: 1, steel: 2 }], [30, { radio_part: 1, shard: 1 }], [JOURNAL_TOTAL, { shard: 2, radio_part: 1 }]];

// ------------------------------------------------------- expeditions ---
// Far-off places, each with something worth the walk and something guarding it.
const POIS = {
  crash2: { n: 'Abandoned Logging Camp', r: [55, 75], col: '#ff8040', guard: [['stalker', 3]], desc: 'A logging outfit walked away from this camp years ago. Rusted trucks, a radio part in the old bunkhouse set, and wolverines.' },
  tower:  { n: 'Fire Lookout', r: [40, 60], col: '#80c0ff', guard: [], desc: 'Climb it to see for miles: every expedition site and every den and cache nearby shows on your map.' },
  shaft:  { n: 'Old Mine Shaft', r: [45, 70], col: '#c0a070', guard: [['brute', 1, true]], desc: 'An abandoned mine: rich gold, quartz and iron, and a bear that moved in.' },
  hunter: { n: 'Hunter\'s Camp', r: [35, 60], col: '#a0d060', guard: [], desc: 'An old hunting camp with a stocked cache. The animals around here grow big.' },
};

// -------------------------------------------------- nights & events ---
const NIGHT_TYPES = {
  wave:  { w: 50, n: 'Wolf night',  toast: 'Night {n} falls. Wolves are howling in the dark…' },
  quiet: { w: 18, n: 'Quiet night', toast: 'Night {n} is still and quiet. Glowfin are rising in the lakes.' },
  alpha: { w: 16, n: 'Alpha night', toast: 'Night {n}: a great alpha leads the pack. Bring it down together!' },
  fog:   { w: 16, n: 'Fog night',   toast: 'Night {n}: thick fog rolls in. The wolves will be on you before you see them.' },
};
const DAY_EVENTS = {
  drop:   { w: 40, n: 'Supply drop', toast: 'A passing bush pilot dropped supplies to the {dir}! (crate on your map)' },
  herd:   { w: 30, n: 'Migration',   toast: 'A deer herd is migrating through, to the {dir}. Good hunting.' },
  meteor: { w: 30, n: 'Meteor shower', toast: 'Meteors streak across the sky! Fresh rock landed to the {dir}.' },
};


// ------------------------------------------------------ loot balance ---
// medkits and rations were piling up; halve how often they turn up
for (const K of [...Object.values(SALV_KINDS), ...Object.values(SCAV_KINDS)]) for (const e of K.loot) { if (e[0] === 'medkit') e[1] = Math.max(1, Math.round(e[1] / 2)); if (e[0] === 'ration') e[1] = Math.max(1, Math.round(e[1] * 0.55)); }
// a daytime supply drop: a crate dropped by a passing bush pilot
SALV_KINDS.drop = { n: 'Supply Drop', dif: 50, size: 7, guaranteed: 'medkit', loot: [['ammo', 20], ['ration', 14], ['wire', 14], ['circuit', 12], ['steel', 10], ['fuel', 10], ['shard', 3], ['radio_part', 3], ['quartz', 8]] };

// ============================================================ magic gear ===
// Magic is special: it isn't learned from a book at the fire. Wearing a
// magic focus attunes you to its discipline, and its powers grow with use.
Object.assign(DEFS.items, {
  verdant:   { n: 'Verdant Charm', c: '#5ad08a', gear: 'charm', gs: { regen: 0.15, hp: 5 }, magic: 'mending', desc: 'A living charm of moss and gold. Wear it to attune to Mending, the healing magic.' },
  schematic: { n: 'Schematic Scrap', c: '#8ab0e0', desc: 'A torn page of plans. Use it while researching a blueprint to reveal one material.' },
});
DEFS.items.focus.magic = 'elementalism';
DEFS.items.focus.desc = 'A shard of elemental power set in gold. Wear it to attune to Elementalism. +15% damage, +25% energy regeneration.';
DEFS.recipes.push({ id: 'verdant', out: { verdant: 1 }, in: { herb: 8, mushroom: 4, crystal: 2, berries: 6 }, time: 2.5, st: 'workbench' });
// schematic scraps turn up in wrecks and caches
for (const id of ['cockpit', 'cargo', 'plane', 'drop']) if (SALV_KINDS[id]) SALV_KINDS[id].loot.push(['schematic', 6]);
for (const id of ['cache', 'den']) if (SCAV_KINDS[id]) SCAV_KINDS[id].loot.push(['schematic', 5]);
SALV_RARE.add('schematic'); SCAV_RARE.add('schematic');
WEIGHT.schematic = 0.01;

// ========================================================== blueprints ===
// These recipes start unknown. Research them at a workbench by testing
// materials: each test uses one of every material you try, and tells you
// which are right, which need more or less, and which don't belong.
const BP_LOCKED = ['headlamp', 'compass', 'pack_frame', 'pick_steel', 'jacket', 'focus', 'verdant',
  'wolf_hood', 'plated_armor', 'trail_boots', 'grip_gloves', 'crystal_charm', 'bone_talisman'];

// ============================================================= quality ===
// Crafted gear comes out Crude, Standard, Fine, Superior or Masterwork. Your
// Crafting skill against the recipe's difficulty, fine materials you add,
// and the quality of the item you're upgrading all count.
const QUALITY = [
  { n: 'Crude',      m: 0.75, c: '#a09080' },
  { n: 'Standard',   m: 1,    c: '#d8d8d8' },
  { n: 'Fine',       m: 1.2,  c: '#7fe39a' },
  { n: 'Superior',   m: 1.4,  c: '#6ab0ff' },
  { n: 'Masterwork', m: 1.65, c: '#ffa040' },
];
const FINE_MATS = [['shard', 1.6], ['steel', 1.1], ['quartz', 0.9], ['crystal', 0.6]];
// every gear item gets quality variants: key~0 (crude) … key~4 (masterwork); the plain key is Standard
const qKey = (k, q) => q === 1 ? k : `${k}~${q}`;
const qBase = k => { const it = DEFS.items[k]; return it && it.base || k; };
const qOf = k => { const it = DEFS.items[k]; return it && it.q != null ? it.q : 1; };
for (const k of Object.keys(DEFS.items)) {
  const it = DEFS.items[k]; if (!it.gear) continue;
  it.q = 1;
  for (const q of [0, 2, 3, 4]) {
    const Q = QUALITY[q], gs = {};
    for (const s in it.gs || {}) { const v = it.gs[s]; gs[s] = s === 'light' || s === 'reveal' ? v : Math.round(v * (v > 0 ? Q.m : 1) * 1000) / 1000; }
    DEFS.items[qKey(k, q)] = Object.assign({}, it, { n: `${Q.n} ${it.n}`, base: k, q, gs });
  }
}
for (const k in WEIGHT) if (DEFS.items[k] && DEFS.items[k].gear) for (const q of [0, 2, 3, 4]) WEIGHT[qKey(k, q)] = WEIGHT[k];
