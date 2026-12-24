// ============================================================================
// RUSTFALL — character investment (data only).
//   Titles        earned by skill and deeds, worn over your name.
//   Skill marks   small visible touches on your model at skill 50.
//   Gems/sockets  cut gems at the workbench, set them in Fine+ gear.
//   Heirlooms     gear you keep using (and repairing) grows stronger.
//   Specialities  at 75, each trade forks into one of two paths.
//   Cabin         your own home: furniture adds comfort, comfort means rest.
//   Commissions   order gear from your friends through the Notice Board.
//   Leatherwork   tanning and leather gear, with the Trapper's Kit set.
// ============================================================================

// ------------------------------------------------------------- titles ---
// t: shown text; k: skill (or stat via fn); at: level. Deeds use p.deeds.
const TITLES = [
  { id: 'ironhand',   t: 'Ironhand',        how: 'Mining 75',          sk: 'mining', at: 75 },
  { id: 'wreckdiver', t: 'Wreck Diver',     how: 'Salvage 75',         sk: 'salvage', at: 75 },
  { id: 'pathfinder', t: 'Pathfinder',      how: 'Scavenging 75',      sk: 'scavenging', at: 75 },
  { id: 'campchef',   t: 'Camp Chef',       how: 'Cooking 75',         sk: 'cooking', at: 75 },
  { id: 'angler',     t: 'Angler',          how: 'Fishing 75',         sk: 'fishing', at: 75 },
  { id: 'artisan',    t: 'Artisan',         how: 'Crafting 75',        sk: 'crafting', at: 75 },
  { id: 'fixer',      t: 'the Fixer',       how: 'Tinkering 75',       sk: 'tinkering', at: 75 },
  { id: 'tanner',     t: 'Tanner',          how: 'Leatherworking 75',  sk: 'leatherworking', at: 75 },
  { id: 'trail',      t: 'Trailblazer',     how: 'Athletics 75',       sk: 'athletics', at: 75 },
  { id: 'ironhide',   t: 'Iron Hide',       how: 'Toughness 75',       sk: 'toughness', at: 75 },
  { id: 'bulwark',    t: 'the Bulwark',     how: 'Defense 75',         sk: 'defense', at: 75 },
  { id: 'axemaster',  t: 'Axe Master',      how: 'Melee 75',           sk: 'melee', at: 75 },
  { id: 'deadeye',    t: 'Dead-Eye',        how: 'Marksmanship 75',    sk: 'marksmanship', at: 75 },
  { id: 'stormcall',  t: 'Stormcaller',     how: 'Elementalism 75',    sk: 'elementalism', at: 75 },
  { id: 'greenhand',  t: 'Greenhand',       how: 'Mending 75',         sk: 'mending', at: 75 },
  { id: 'survivor',   t: 'Survivor',        how: 'Hold out 5 nights',              deed: 'nights', at: 5 },
  { id: 'warden',     t: 'Night Warden',    how: 'Hold out 15 nights',             deed: 'nights', at: 15 },
  { id: 'wolfbane',   t: 'Wolfbane',        how: 'Kill 100 wolves',                deed: 'wolves', at: 100 },
  { id: 'legend',     t: 'Legend Hunter',   how: 'Bring down a legendary animal',  deed: 'legends', at: 1 },
  { id: 'stormwalk',  t: 'Stormwalker',     how: 'Spend 10 minutes out in snowstorms', deed: 'stormS', at: 600 },
  { id: 'master',     t: 'Master Smith',    how: 'Craft a Masterwork',             deed: 'masterworks', at: 1 },
  { id: 'inventor',   t: 'Inventor',        how: 'Research 5 blueprints',          deed: 'bp', at: 5 },
  { id: 'bestfriend', t: 'Dog\'s Best Friend', how: 'Reach bond 100 with your dog', deed: 'dogBond', at: 100 },
  { id: 'patron',     t: 'Patron',          how: 'Fill 5 commissions for friends', deed: 'commissions', at: 5 },
  { id: 'homebody',   t: 'Homesteader',     how: 'Reach comfort 12 in your cabin', deed: 'comfort', at: 12 },
  { id: 'naturalist', t: 'Naturalist',      how: 'Fill 35 journal entries',        deed: 'journal', at: 35 },
];

// ------------------------------------------------------- skill marks ---
// bit, skill, level: drawn on your model so friends can read your history
const MARKS = [
  { b: 0,  sk: 'mining',         at: 50, n: 'a pick on your back' },
  { b: 1,  sk: 'fishing',        at: 50, n: 'a lure in your hat' },
  { b: 2,  sk: 'salvage',        at: 50, n: 'a tool belt with a wrench' },
  { b: 3,  sk: 'scavenging',     at: 50, n: 'a forager\'s satchel' },
  { b: 4,  sk: 'cooking',        at: 50, n: 'a cook\'s apron' },
  { b: 5,  sk: 'crafting',       at: 50, n: 'a hammer at your hip' },
  { b: 6,  sk: 'marksmanship',   at: 50, n: 'a bandolier' },
  { b: 7,  sk: 'melee',          at: 50, n: 'a pauldron' },
  { b: 8,  sk: 'athletics',      at: 50, n: 'a trail scarf' },
  { b: 9,  sk: 'leatherworking', at: 50, n: 'leather bracers' },
  { b: 10, sk: 'elementalism',   at: 50, n: 'an orbiting ember' },
  { b: 11, sk: 'toughness',      at: 75, n: 'battle scars' },
];

// ------------------------------------------------------------- gems ---
const GEMS = {
  gem_amber:  { n: 'Amber',     c: '#e8a030', gs: { warmth: 1.5 },  d: '+1.5 warmth' },
  gem_garnet: { n: 'Garnet',    c: '#b02838', gs: { hp: 8 },        d: '+8 max health' },
  gem_onyx:   { n: 'Onyx',      c: '#2a2a30', gs: { armor: 0.04 },  d: '+4% armor' },
  gem_jade:   { n: 'Jade',      c: '#3aa070', gs: { regen: 0.25 },  d: '+0.25 health regen' },
  gem_topaz:  { n: 'Topaz',     c: '#f0d060', gs: { gather: 0.06 }, d: '+6% gathering speed' },
  gem_quartz: { n: 'Clear Quartz', c: '#e8f0f8', gs: { mine: 0.07 }, d: '+7% mining speed' },
  gem_storm:  { n: 'Storm Opal', c: '#80b0ff', gs: { speed: 0.04 }, d: '+4% move speed' },
};
// sockets by quality (0 crude … 4 masterwork)
const SOCKETS = [0, 0, 1, 1, 2];
for (const k in GEMS) DEFS.items[k] = { n: GEMS[k].n, c: GEMS[k].c, gem: 1, desc: `A cut gem. Set it in a Fine or better piece of gear (I: click the empty socket) for ${GEMS[k].d}.` };
DEFS.recipes.push(
  { id: 'gem_amber',  out: { gem_amber: 1 },  in: { geode: 1, wood: 6 },       time: 2.5, st: 'workbench', need: { crafting: 20 } },
  { id: 'gem_garnet', out: { gem_garnet: 1 }, in: { geode: 1, iron_ore: 4 },   time: 2.5, st: 'workbench', need: { crafting: 20 } },
  { id: 'gem_onyx',   out: { gem_onyx: 1 },   in: { geode: 1, coal: 6 },       time: 2.5, st: 'workbench', need: { crafting: 25 } },
  { id: 'gem_jade',   out: { gem_jade: 1 },   in: { geode: 1, herb: 3 },       time: 2.5, st: 'workbench', need: { crafting: 25 } },
  { id: 'gem_topaz',  out: { gem_topaz: 1 },  in: { geode: 1, crystal: 2 },    time: 2.5, st: 'workbench', need: { crafting: 30 } },
  { id: 'gem_quartz', out: { gem_quartz: 1 }, in: { quartz: 2 },               time: 2.5, st: 'workbench', need: { crafting: 30 } },
  { id: 'gem_storm',  out: { gem_storm: 1 },  in: { geode: 1, shard: 1 },      time: 3,   st: 'workbench', need: { crafting: 40 } },
);

// ---------------------------------------------------------- heirlooms ---
// "use" = durability worn away (1 = one full lifetime). Repairing keeps it alive.
const HEIR = [
  { at: 1,   n: 'Seasoned', m: 0.05 },
  { at: 2.5, n: 'Veteran',  m: 0.10 },
  { at: 5,   n: 'Heirloom', m: 0.16 },
];
const heirTier = u => { let t = -1; HEIR.forEach((h, i) => { if (u >= h.at) t = i; }); return t; };

// ------------------------------------------------------ specialities ---
// chosen once a trade reaches 75; can be changed at a campfire for an Elemental Shard
const SPECS = {
  mining:         [{ k: 'prospector', n: 'Prospector', d: '20% chance of an extra ore from every ore strike.' },
                   { k: 'gemcutter',  n: 'Gemcutter',  d: 'Geodes turn up twice as often, and cutting a gem has a 30% chance to make two.' }],
  salvage:        [{ k: 'scrapper',   n: 'Scrapper',   d: '30% chance of an extra common part (scrap, wire, aluminium) from every find.' },
                   { k: 'relic',      n: 'Relic Hunter', d: '40% chance to double a rare find (radio parts, schematics, shards, first aid).' }],
  scavenging:     [{ k: 'forager',    n: 'Forager',    d: '35% chance of an extra berry, mushroom or herb when foraging.' },
                   { k: 'trapper',    n: 'Trapper',    d: 'Animals you kill drop an extra hide 40% of the time, and bone 30%.' }],
  cooking:        [{ k: 'campcook',   n: 'Camp Cook',  d: 'Friends within 6 tiles share half of any dish buff you eat.' },
                   { k: 'smokehouse', n: 'Smokehouse', d: 'Your dish buffs last 60% longer.' }],
  fishing:        [{ k: 'netter',     n: 'Netter',     d: '30% chance to land two fish at once.' },
                   { k: 'treasure',   n: 'Treasure Diver', d: 'Pike and sunken treasure bite far more often (extra pull of loot 35%).' }],
  crafting:       [{ k: 'artisan',    n: 'Artisan',    d: 'Crafted gear rolls much better quality (as if you used fine materials).' },
                   { k: 'thrifty',    n: 'Thrifty',    d: '25% chance to get one ingredient back from any craft.' }],
  tinkering:      [{ k: 'mechanic',   n: 'Mechanic',   d: 'Repairs cost 40% less.' },
                   { k: 'reforger',   n: 'Reforger',   d: 'A repair has a 12% chance to raise the item\'s quality by one grade.' }],
  leatherworking: [{ k: 'tannery',    n: 'Master Tanner', d: 'Tanning gives an extra leather 40% of the time, and leather gear wears half as fast.' },
                   { k: 'outfitter',  n: 'Outfitter',  d: 'Leather gear you make rolls better quality, and the Trapper\'s Kit needs one piece fewer.' }],
};
const SPEC_AT = 75;

// ------------------------------------------------------ leatherwork ---
Object.assign(DEFS.items, {
  leather:      { n: 'Tanned Leather', c: '#8a5a30', desc: 'Hide scraped, cured and tanned on a rack. The base of all good leather gear.' },
  tanning_rack: { n: 'Tanning Rack', c: '#7a5a38', b: true },
  leather_cap:  { n: 'Leather Cap', c: '#8a5a30', gear: 'head', gs: { armor: 0.05, warmth: 1.5 }, desc: 'A snug leather cap with ear flaps.', leather: 1 },
  trapper_coat: { n: 'Trapper\'s Coat', c: '#7a4a28', gear: 'body', gs: { armor: 0.14, warmth: 4, hp: 8 }, desc: 'A long fringed coat of tanned leather and fur. Warm and tough.', leather: 1 },
  bracers:      { n: 'Leather Bracers', c: '#8a5a30', gear: 'hands', gs: { gather: 0.08, armor: 0.03, warmth: 0.5 }, desc: 'Stiff bracers: faster gathering, a little protection.', leather: 1 },
  moccasins:    { n: 'Moccasins', c: '#9a6a40', gear: 'feet', gs: { speed: 0.07, warmth: 1 }, desc: 'Soft and silent. Move 7% faster.', leather: 1 },
  bandolier:    { n: 'Hunter\'s Bandolier', c: '#6a4a2a', gear: 'back', gs: { carry: 35, meat: 1 }, desc: 'Loops and pouches: carry 35 more, and an extra cut of meat from kills.', leather: 1 },
});
Object.assign(DEFS.buildings, {
  tanning_rack: { n: 'Tanning Rack', hp: 100, solid: true, desc: 'Stand near it to tan hides into leather (Survival menu). Teaches Leatherworking.' },
});
DEFS.recipes.push(
  { id: 'tanning_rack', out: { tanning_rack: 1 }, in: { wood: 12, stone: 4 }, time: 1.5 },
  { id: 'leather',      out: { leather: 1 },      in: { hide: 2 }, time: 3, st: 'tanning_rack', tan: 1 },
  { id: 'leather_cap',  out: { leather_cap: 1 },  in: { leather: 3, wire: 1 }, time: 2, st: 'tanning_rack', need: { leatherworking: 10 } },
  { id: 'bracers',      out: { bracers: 1 },      in: { leather: 3, bone: 2 }, time: 2, st: 'tanning_rack', need: { leatherworking: 20 } },
  { id: 'moccasins',    out: { moccasins: 1 },    in: { leather: 4, hide: 2 }, time: 2, st: 'tanning_rack', need: { leatherworking: 30 } },
  { id: 'bandolier',    out: { bandolier: 1 },    in: { leather: 5, bone: 3, wire: 2 }, time: 2.5, st: 'tanning_rack', need: { leatherworking: 40 } },
  { id: 'trapper_coat', out: { trapper_coat: 1 }, in: { leather: 8, hide: 6, bone: 2 }, time: 3, st: 'tanning_rack', need: { leatherworking: 55 } },
);
// existing hide gear is leatherwork too
for (const k of ['gloves', 'pack_hide', 'armor_leather', 'fur_coat', 'oilskin', 'fur_hat', 'wolf_hood']) if (DEFS.items[k]) DEFS.items[k].leather = 1;
// the Trapper's Kit: any 4 slots (3 with Outfitter) of these
const TRAPPER_KIT = { head: ['fur_hat', 'wolf_hood', 'leather_cap'], body: ['fur_coat', 'trapper_coat', 'armor_leather'], hands: ['gloves', 'grip_gloves', 'bracers'], feet: ['boots', 'trail_boots', 'moccasins'] };
const KIT_BONUS = { 3: { warmth: 3, d: '3 pieces: +3 warmth' }, 4: { warmth: 3, speed: 0.05, d: '4 pieces: +3 warmth, +5% speed, extra hides from kills' } };

// ------------------------------------------------------------ cabin ---
Object.assign(DEFS.items, {
  cabin:      { n: 'Log Cabin', c: '#8a6a44', b: true },
  bed:        { n: 'Bunk Bed', c: '#a07850', b: true },
  rug:        { n: 'Hide Rug', c: '#b08860', b: true },
  stove:      { n: 'Iron Stove', c: '#4a4a50', b: true },
  shelf:      { n: 'Trophy Shelf', c: '#8a6a44', b: true },
  mount:      { n: 'Trophy Mount', c: '#c0a070', b: true },
  trophy:     { n: 'Legendary Trophy', c: '#e8c060', desc: 'Antlers, tusks or a pelt from a legendary animal. Hang it on a Trophy Mount near your cabin.' },
});
Object.assign(DEFS.buildings, {
  cabin: { n: 'Log Cabin', hp: 600, solid: false, size: 2, desc: 'Your own home (one each). A roof against any weather. Furniture you place within 4 tiles adds comfort; rest inside to become Well Rested for longer.' },
  bed:   { n: 'Bunk Bed', hp: 80, solid: false, comfort: 3, desc: '+3 comfort near your cabin.' },
  rug:   { n: 'Hide Rug', hp: 40, solid: false, comfort: 1, desc: '+1 comfort near your cabin.' },
  stove: { n: 'Iron Stove', hp: 160, solid: true, comfort: 3, light: 2, desc: '+3 comfort near your cabin, and it keeps the cabin toasty (+5°C).' },
  shelf: { n: 'Trophy Shelf', hp: 80, solid: true, comfort: 1, desc: '+1 comfort, +1 more for each Superior or Masterwork piece of gear you own.' },
  mount: { n: 'Trophy Mount', hp: 80, solid: true, comfort: 5, desc: 'A legendary trophy on a plaque: +5 comfort near your cabin.' },
});
DEFS.recipes.push(
  { id: 'cabin', out: { cabin: 1 }, in: { wood: 40, stone: 20, hide: 6, iron_plate: 4 }, time: 4 },
  { id: 'bed',   out: { bed: 1 },   in: { wood: 10, hide: 6 }, time: 2, st: 'workbench' },
  { id: 'rug',   out: { rug: 1 },   in: { hide: 8 }, time: 1.5, st: 'tanning_rack' },
  { id: 'stove', out: { stove: 1 }, in: { iron_plate: 8, stone: 10 }, time: 2, st: 'workbench' },
  { id: 'shelf', out: { shelf: 1 }, in: { wood: 12, iron_plate: 1 }, time: 1.5, st: 'workbench' },
  { id: 'mount', out: { mount: 1 }, in: { wood: 6, trophy: 1 }, time: 1.5, st: 'workbench' },
);
const COMFORT_R = 4;

// -------------------------------------------------------- commissions ---
const COMM_MAX = 6;             // open orders on the board
const COMM_RENOWN = 10;         // camp renown for each filled order

// ------------------------------------------------------------- combat ---
const ROLL = { cd: 1.1, iframe: 0.38, dist: 2.6, time: 0.28, hunger: 0.4 };
const HEAVY = { charge: 0.55, max: 1.2, mult: [1.9, 2.8], stun: 0.7, cd: 1.0, hunger: 0.6, arc: 1.5, reach: 1.9 };

if (typeof WEIGHT !== 'undefined') Object.assign(WEIGHT, { leather: 0.3, trophy: 1, gem_amber: 0.05, gem_garnet: 0.05, gem_onyx: 0.05, gem_jade: 0.05, gem_topaz: 0.05, gem_quartz: 0.05, gem_storm: 0.05 });
