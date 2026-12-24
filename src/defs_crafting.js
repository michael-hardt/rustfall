// ============================================================================
// RUSTFALL — professions: cooking, fishing, mining, salvage, crafting stations.
// Loaded right after defs.js (before common.js derives lookup tables), so it
// can extend DEFS. New resource codes are appended to keep old saves valid.
// Tinkering and Engineering are declared as upcoming professions so the UI,
// save data and XP plumbing are already in place for them.
// ============================================================================
Object.assign(DEFS.items, {
  // forage, fishing and hunting
  mushroom:  { n: 'Forest Mushroom', c: '#c89a6a', food: 4, ing: 'veg', desc: 'Grows in the shade of pines. Earthy and filling when cooked.' },
  herb:      { n: 'Wild Herbs', c: '#6ab04a', food: 2, ing: 'spice', desc: 'Fragrant meadow herbs. Seasoning for many recipes.' },
  rabbit:    { n: 'Raw Hare', c: '#c06a5a', food: 4, ing: 'meat', desc: 'Lean meat from a snowshoe hare.' },
  pork:      { n: 'Raw Boar', c: '#c0505a', food: 6, ing: 'meat', desc: 'Rich, fatty boar meat. Wonderful glazed.' },
  fish:      { n: 'Lake Trout', c: '#7a9ab0', food: 5, ing: 'fish', desc: 'Caught in the lakes. Delicate — easy to overcook.' },
  pike:      { n: 'Northern Pike', c: '#5a7a50', food: 8, ing: 'fish', desc: 'A big, toothy predator fish. Prized by cooks.' },
  hide:      { n: 'Hide', c: '#9a7048', desc: 'Tanned animal hide for leather gear.' },
  bone:      { n: 'Bone & Antler', c: '#e8dcc0', desc: 'Tusks, antler and bone for charms and tools.' },
  // salvage
  scrap:     { n: 'Scrap Metal', c: '#8a8e94', desc: 'Rusted metal pulled from old wrecks and ruins. Smelts into iron plates.' },
  alum:      { n: 'Aluminium Sheet', c: '#d0d8e0', desc: 'Light, strong airframe skin. Used in advanced gear.' },
  fuel:      { n: 'Aviation Fuel', c: '#e0c040', fuel: 80, desc: 'A jerry can of avgas. Burns 4× longer than coal.' },
  radio_part:{ n: 'Radio Parts', c: '#50c0a0', desc: 'Transceiver boards from an old two-way radio. The Radio Mast needs them.' },
  ration:    { n: 'Tinned Rations', c: '#a0a8a0', food: 30, desc: 'Emergency food from the cargo hold.' },
  // mining
  quartz:    { n: 'Quartz', c: '#e8e0ff', desc: 'Clear crystal from deep veins. Lenses, foci and future gadgets.' },
  geode:     { n: 'Geode', c: '#8a7a9a', desc: 'A plain rock with a hollow heart. Crack it at a workbench.' },
  shard:     { n: 'Elemental Shard', c: '#ff60c0', desc: 'A crystal humming with raw elemental energy.' },
  // tools & gear (best one you carry is used automatically)
  rod:       { n: 'Fishing Rod', c: '#a08050', tool: true, desc: 'Click on water within 7 tiles to cast. Hold the mouse (or Space) to reel.' },
  pick_iron: { n: 'Iron Pickaxe', c: '#b8c4d0', tool: true, gear: 'pick', tier: 1, desc: 'Mines 50% faster and can break gold veins.' },
  pick_steel:{ n: 'Steel Pickaxe', c: '#7088a0', tool: true, gear: 'pick', tier: 2, desc: 'Mines 120% faster and can break quartz veins.' },
  armor_leather: { n: 'Leather Armor', c: '#8a6038', tool: true, gear: 'body', tier: 1, desc: 'Take 15% less damage.' },
  jacket:    { n: 'Bush Pilot Jacket', c: '#6a5a3a', tool: true, gear: 'body', tier: 2, desc: 'Aluminium-plated leather: take 25% less damage, +15 max health.' },
  charm:     { n: "Hunter's Charm", c: '#e8dcc0', tool: true, gear: 'charm', tier: 1, desc: '+50% meat, hide and bone from kills, +10% experience.' },
  focus:     { n: 'Elemental Focus', c: '#ff60c0', tool: true, gear: 'trinket', tier: 1, desc: '+15% damage for you and your elemental, +25% mana regeneration.' },
  // stations
  campfire:  { n: 'Campfire', c: '#e07030', b: true },
  workbench: { n: 'Workbench', c: '#9a7048', b: true },
  charred:   { n: 'Charred Remains', c: '#2a2220', food: 4, desc: 'You burnt it. Still technically food.' },
});

Object.assign(DEFS.buildings, {
  campfire:  { n: 'Campfire', hp: 100, solid: false, light: 4, desc: 'Cook meals here (click it). Burns wood or coal. Resting near a lit fire heals you quickly.' },
  workbench: { n: 'Workbench', hp: 200, solid: true, desc: 'Advanced crafting: tools, armor, charms. Stand within 5 tiles to use its recipes. Cracks geodes.' },
});

// ---------------------------------------------------------------- dishes ---
// ing: multiset of ingredients (order doesn't matter). style: what the cooking
// minigame asks of you (flip = sear & flip, stir = keep stirring, season = time
// the seasoning, delicate = narrow perfect window). buff: the "Well Fed" effect.
const DISHES = {
  steak:    { n: 'Seared Venison', ing: ['meat'], c: '#8b4a2b', food: 35, heal: 15, style: ['flip'], time: 6, buff: null },
  roast_hare: { n: 'Roast Hare', ing: ['rabbit'], c: '#a0603a', food: 24, heal: 8, style: ['flip'], time: 5, buff: { k: 'swift', v: 1.1, dur: 90 } },
  grilled_fish: { n: 'Grilled Trout', ing: ['fish'], c: '#c09060', food: 26, heal: 10, style: ['delicate'], time: 5, buff: { k: 'focus', v: 1.4, dur: 120 } },
  skewer:   { n: 'Mushroom Skewers', ing: ['mushroom', 'mushroom'], c: '#a07850', food: 18, style: ['flip'], time: 5, buff: { k: 'forage', v: 1.3, dur: 150 } },
  tart:     { n: 'Wild Berry Tart', ing: ['berries', 'berries', 'berries'], c: '#6a3a9a', food: 22, heal: 10, style: ['delicate'], time: 6, buff: { k: 'swift', v: 1.18, dur: 150 } },
  stew:     { n: "Hunter's Stew", ing: ['meat', 'mushroom', 'herb'], c: '#7a4a2a', food: 60, heal: 25, style: ['stir', 'season'], time: 9, buff: { k: 'hearty', v: 1.5, dur: 240 }, serves: 2 },
  glazed:   { n: 'Berry-Glazed Boar', ing: ['pork', 'berries', 'berries'], c: '#8a2a3a', food: 50, heal: 15, style: ['flip', 'season'], time: 8, buff: { k: 'fury', v: 1.2, dur: 180 } },
  herb_trout: { n: 'Herb-Crusted Trout', ing: ['fish', 'herb', 'herb'], c: '#b0a060', food: 40, heal: 20, style: ['delicate', 'season'], time: 7, buff: { k: 'focus', v: 1.7, dur: 200 } },
  pike_chowder: { n: 'Pike Chowder', ing: ['pike', 'mushroom', 'herb'], c: '#d8c8a0', food: 55, heal: 30, style: ['stir', 'season'], time: 9, buff: { k: 'warded', v: 0.8, dur: 220 }, serves: 2 },
  hare_pie: { n: 'Hare & Mushroom Pie', ing: ['rabbit', 'mushroom', 'berries'], c: '#c08040', food: 45, heal: 15, style: ['delicate', 'stir'], time: 8, buff: { k: 'forage', v: 1.5, dur: 220 } },
  feast:    { n: 'Wilderness Feast', ing: ['meat', 'pork', 'fish', 'herb'], c: '#c06020', food: 80, heal: 40, style: ['flip', 'stir', 'season'], time: 12, buff: { k: 'feast', v: 1, dur: 300 }, serves: 4, slots: 4 },
};
const MYSTERY = { n: 'Mystery Stew', c: '#6a6a3a', food: 15, heal: 0, style: ['stir'], time: 6, buff: null };

// food buffs: one "Well Fed" effect at a time, like a classic MMO
const FOOD_BUFFS = {
  swift:  { n: 'Swift', icon: '»', desc: v => `+${Math.round((v - 1) * 100)}% move speed` },
  focus:  { n: 'Focused', icon: '◈', desc: v => `+${Math.round((v - 1) * 100)}% mana/energy regen` },
  forage: { n: 'Forager', icon: '✿', desc: v => `+${Math.round((v - 1) * 100)}% gathering & mining speed` },
  hearty: { n: 'Hearty', icon: '♥', desc: v => `+${v} health/s regen, hunger drains 40% slower` },
  fury:   { n: 'Fury', icon: '⚔', desc: v => `+${Math.round((v - 1) * 100)}% damage` },
  warded: { n: 'Warded', icon: '⛨', desc: v => `take ${Math.round((1 - v) * 100)}% less damage` },
  feast:  { n: 'Feasting', icon: '★', desc: () => 'all bonuses at once (shared with everyone nearby)' },
};

// register dish items + gourmet (3-star) versions
for (const k in DISHES) {
  const d = DISHES[k];
  DEFS.items[k] = Object.assign(DEFS.items[k] || {}, { n: d.n, c: d.c, food: d.food, heal: d.heal || 0, dish: k });
  DEFS.items[k + '_g'] = { n: 'Gourmet ' + d.n, c: d.c, food: Math.round(d.food * 1.25), heal: Math.round((d.heal || 0) * 1.5), dish: k, gourmet: true };
}
DEFS.items.mystery = { n: MYSTERY.n, c: MYSTERY.c, food: MYSTERY.food, dish: 'mystery' };
DEFS.items.meat.ing = 'meat'; DEFS.items.berries.ing = 'fruit';
DEFS.items.meat.desc = 'Raw venison. Cook it at a campfire (or a furnace, plainly).';
const ING_LIST = ['meat', 'rabbit', 'pork', 'fish', 'pike', 'mushroom', 'herb', 'berries'];

// ------------------------------------------------------------- resources ---
// custom: rendered by fx_crafting (not as instanced rocks)
DEFS.resources.push(
  { id: 'mushroom', item: 'mushroom', time: 0.45, n: 'Mushrooms', custom: true, forage: true, mini: [200, 160, 120] },
  { id: 'herb',     item: 'herb',     time: 0.45, n: 'Wild Herbs', custom: true, forage: true, mini: [120, 200, 90] },
  { id: 'salvage',  item: 'scrap',    time: 99,   n: 'Wreckage', custom: true, salv: true, solid: false, mini: [220, 220, 230] },
  { id: 'quartz',   item: 'quartz',   time: 2.6, drill: true, n: 'Quartz Vein', tier: 2, mini: [235, 225, 255] },
  // scavenging spots: hold to rummage, E to search carefully
  { id: 'brush', item: 'wood', time: 1.8, n: 'Brush Pile', custom: true, scav: 'brush', mini: [110, 120, 60] },
  { id: 'log',   item: 'wood', time: 2.4, n: 'Hollow Log', custom: true, scav: 'log', mini: [120, 90, 60] },
  { id: 'den',   item: 'bone', time: 3.0, n: 'Animal Den', custom: true, scav: 'den', spot: true, mini: [70, 55, 45] },
  { id: 'cache', item: 'ration', time: 3.4, n: 'Old Trapper\'s Cache', custom: true, scav: 'cache', spot: true, mini: [255, 140, 40] },
);
DEFS.resources.find(r => r.id === 'salvage').time = 3.2;   // one quick-search pull per hold
DEFS.resources.find(r => r.id === 'crystal').tier = 1;

DEFS.smelting.push({ in: { scrap: 1 }, out: 'iron_plate', time: 1.5 });
// furnaces cook plainly (no quality, no buff on venison): the campfire is where the good food is
for (const [k, o] of [['rabbit', 'roast_hare'], ['fish', 'grilled_fish'], ['pike', 'grilled_fish']]) DEFS.smelting.push({ in: { [k]: 1 }, out: o, time: 3 });
DEFS.enemies.hare.meatItem = 'rabbit'; DEFS.enemies.boar.meatItem = 'pork';

// --------------------------------------------------------------- recipes ---
DEFS.recipes.push(
  { id: 'campfire',  out: { campfire: 1 },  in: { wood: 5, stone: 4 }, time: 0.8 },
  { id: 'workbench', out: { workbench: 1 }, in: { wood: 12, stone: 6 }, time: 1.5 },
  { id: 'rod',       out: { rod: 1 },       in: { wood: 4, wire: 2 }, time: 1 },
  { id: 'pick_iron', out: { pick_iron: 1 }, in: { iron_plate: 8, wood: 4, gear: 2 }, time: 2, st: 'workbench' },
  { id: 'pick_steel',out: { pick_steel: 1 },in: { steel: 6, wood: 4, gear: 3 }, time: 3, st: 'workbench' },
  { id: 'armor_leather', out: { armor_leather: 1 }, in: { hide: 6, wire: 2 }, time: 2, st: 'workbench' },
  { id: 'jacket',    out: { jacket: 1 },    in: { hide: 5, alum: 6, scrap: 4 }, time: 3, st: 'workbench' },
  { id: 'charm',     out: { charm: 1 },     in: { bone: 4, hide: 1 }, time: 1.5, st: 'workbench' },
  { id: 'focus',     out: { focus: 1 },     in: { quartz: 4, shard: 1, crystal: 2 }, time: 3, st: 'workbench' },
  { id: 'quartz',    out: { quartz: 1 },    in: { geode: 1 }, time: 1.2, st: 'workbench', rand: 'geode' },
  { id: 'scrap_ammo',out: { ammo: 4 },      in: { scrap: 2, copper_plate: 1 }, time: 1, st: 'workbench' },
);
// the radio mast needs real radio parts, salvaged from old trucks and camps
DEFS.recipes.find(r => r.id === 'beacon').in = { steel: 40, circuit: 50, crystal: 30, radio_part: 4 };
DEFS.milestones.splice(DEFS.milestones.findIndex(m => m.id === 'crystal') + 1, 0,
  { id: 'radio', text: 'Salvage 4 Radio Parts from old wrecks and ruins', stat: 'salv:radio_part', n: 4 });
DEFS.milestones.splice(1, 0, { id: 'cook', text: 'Build a campfire and cook a meal', stat: 'cooked', n: 1 });

// ---------------------------------------------------------- salvage loot ---
// Each wreck tile holds a pile of parts. You pull parts one at a time; every
// pull strains the pile. Stop while you're ahead or it collapses.
const SALV_KINDS = {
  debris:  { n: 'Scrap Heap', dif: 30, size: 6, loot: [['scrap', 40], ['alum', 22], ['wire', 18], ['gear', 10], ['fuel', 6], ['circuit', 4]] },
  cockpit: { n: 'Rusted Pickup', dif: 75, size: 8, guaranteed: 'radio_part', loot: [['wire', 25], ['circuit', 20], ['alum', 15], ['scrap', 20], ['medkit', 8], ['radio_part', 4], ['fuel', 8]] },
  cargo:   { n: 'Freight Crate', dif: 45, size: 7, loot: [['ration', 25], ['ammo', 18], ['medkit', 12], ['fuel', 12], ['wire', 13], ['rod', 3], ['hide', 10], ['radio_part', 2], ['shard', 1]] },
  plane:   { n: 'Old Logging Truck', dif: 100, size: 9, guaranteed: 'radio_part', loot: [['scrap', 25], ['alum', 25], ['wire', 15], ['circuit', 12], ['fuel', 12], ['radio_part', 6], ['steel', 5]] },
  cabin:   { n: 'Trapper Cabin', dif: 60, size: 7, loot: [['hide', 20], ['bone', 12], ['ration', 14], ['wood', 15], ['ammo', 10], ['rod', 5], ['medkit', 8], ['geode', 8], ['charm', 2], ['shard', 2]] },
};
const SALV_LIST = Object.keys(SALV_KINDS);
const SALV_RARE = new Set(['radio_part', 'shard', 'charm', 'rod', 'circuit', 'steel', 'medkit']);

// professions now live in skills.js (SKILLS, cat: 'trade')

// ------------------------------------------------------------ scavenging ---
// finds: how many things are hidden in the spot. hz: hazards in the careful-search grid.
const SCAV_KINDS = {
  brush: { n: 'Brush Pile', dif: 20, finds: 3, hz: 0, hzN: '', loot: [['wood', 40], ['berries', 18], ['mushroom', 14], ['herb', 16], ['bone', 7], ['scrap', 5]] },
  log:   { n: 'Hollow Log', dif: 40, finds: 3, hz: 1, hzN: 'a nest of hornets', loot: [['wood', 26], ['mushroom', 30], ['herb', 10], ['bone', 12], ['geode', 6], ['hide', 6], ['ration', 4], ['shard', 1]] },
  den:   { n: 'Animal Den', dif: 60, finds: 4, hz: 2, hzN: 'a furious wolverine', loot: [['bone', 34], ['hide', 30], ['meat', 14], ['geode', 9], ['charm', 4], ['shard', 3], ['radio_part', 1]] },
  cache: { n: 'Old Trapper\'s Cache', dif: 80, finds: 5, hz: 2, hzN: 'a rusted leg-hold trap', loot: [['ammo', 18], ['ration', 18], ['wire', 10], ['medkit', 10], ['fuel', 10], ['alum', 8], ['circuit', 9], ['rod', 5], ['radio_part', 6], ['steel', 4], ['shard', 2]] },
};
const SCAV_RARE = new Set(['geode', 'charm', 'shard', 'radio_part', 'medkit', 'rod', 'circuit', 'steel']);
const SCAV_TARGET = { brush: 70, log: 40, den: 12, cache: 9 };
const lootCount = item => ({ scrap: [2, 3], alum: [1, 3], wire: [2, 3], ammo: [3, 4], ration: [1, 2], wood: [3, 4], hide: [1, 2], gear: [1, 2], bone: [1, 2], berries: [2, 3], mushroom: [1, 2], herb: [1, 2], meat: [1, 2] }[item] || [1, 1]);
const MINE_DIF = { stone: 20, coal: 35, copper: 45, iron: 60, crystal: 85, quartz: 100 };
const FORAGE_DIF = { berry: 15, mushroom: 30, herb: 45 };
