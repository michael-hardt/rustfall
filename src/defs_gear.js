// ============================================================================
// RUSTFALL — character gear & carrying (data only).
// Worn gear sits in one of eight slots and gives stats and capabilities.
// Everything you carry has weight; go over your capacity and you slow down.
//
// gs (gear stats): hp, armor (fraction of damage blocked), speed, carry,
//   mine (gathering speed for rock/ore), gather (all gathering), dmg, regen
//   (energy regen), meat, hazard (less harm from scavenging hazards),
//   light (headlamp), reveal (dens & caches on the minimap), warmth (weather).
// ============================================================================
const GEAR_SLOTS = ['head', 'body', 'hands', 'feet', 'back', 'tool', 'trinket', 'charm'];
const SLOT_N = { head: 'Head', body: 'Body', hands: 'Hands', feet: 'Feet', back: 'Back', tool: 'Tool', trinket: 'Trinket', charm: 'Charm' };
const SLOT_ICON = { head: '🧢', body: '🧥', hands: '🧤', feet: '🥾', back: '🎒', tool: '⛏', trinket: '🔮', charm: '🦷' };
const CARRY_BASE = 100;

Object.assign(DEFS.items, {
  fur_hat:    { n: 'Fur Trapper Hat', c: '#8a6a48', gear: 'head', gs: { hp: 5, warmth: 2 }, desc: 'Warm and surprisingly stylish.' },
  headlamp:   { n: 'Headlamp', c: '#e0e060', gear: 'head', gs: { light: 1 }, desc: 'Lights your way at night and makes ore glints easier to catch.' },
  gloves:     { n: 'Work Gloves', c: '#a08058', gear: 'hands', gs: { gather: 0.15, hazard: 0.5 }, desc: 'Gather 15% faster. Halves harm from hornets, traps and teeth when scavenging.' },
  boots:      { n: 'Hiking Boots', c: '#5a4430', gear: 'feet', gs: { speed: 0.06, warmth: 1 }, desc: 'Move 6% faster.' },
  pack_hide:  { n: 'Hide Rucksack', c: '#8a6a40', gear: 'back', gs: { carry: 60 }, desc: 'Carry 60 more weight.' },
  pack_frame: { n: 'Frame Pack', c: '#c0c8d0', gear: 'back', gs: { carry: 130, speed: -0.02 }, desc: 'An aluminium frame pack: carry 130 more weight. Slightly bulky.' },
  compass:    { n: 'Trapper\'s Compass', c: '#d0a040', gear: 'trinket', gs: { reveal: 1 }, desc: 'Points to hidden things: dens and caches show on your minimap.' },
});
// existing gear joins the slot system
Object.assign(DEFS.items.pick_iron, { gear: 'tool', gs: { mine: 0.5 } });
Object.assign(DEFS.items.pick_steel, { gear: 'tool', gs: { mine: 1.2 } });
Object.assign(DEFS.items.armor_leather, { gs: { armor: 0.15 } });
Object.assign(DEFS.items.jacket, { gs: { armor: 0.25, hp: 15, warmth: 3 } });
Object.assign(DEFS.items.charm, { gear: 'charm', gs: { meat: 0.5 } });
Object.assign(DEFS.items.focus, { gear: 'trinket', gs: { dmg: 0.15, regen: 0.25 } });
for (const k in DEFS.items) { const it = DEFS.items[k]; if (it.gear) delete it.tool; }

DEFS.recipes.push(
  { id: 'fur_hat',    out: { fur_hat: 1 },    in: { hide: 3, bone: 1 }, time: 1.5, st: 'workbench' },
  { id: 'headlamp',   out: { headlamp: 1 },   in: { wire: 4, quartz: 1, copper_plate: 2 }, time: 2, st: 'workbench' },
  { id: 'gloves',     out: { gloves: 1 },     in: { hide: 2, wire: 1 }, time: 1.2, st: 'workbench' },
  { id: 'boots',      out: { boots: 1 },      in: { hide: 3, scrap: 2 }, time: 1.5, st: 'workbench' },
  { id: 'pack_hide',  out: { pack_hide: 1 },  in: { hide: 5, bone: 2 }, time: 2, st: 'workbench' },
  { id: 'pack_frame', out: { pack_frame: 1 }, in: { alum: 6, hide: 4, wire: 4 }, time: 3, st: 'workbench' },
  { id: 'compass',    out: { compass: 1 },    in: { quartz: 1, copper_plate: 2, wire: 1 }, time: 2, st: 'workbench' },
);
// a dropped satchel: a tile that holds items until someone picks it up
DEFS.resources.push({ id: 'satchel', item: 'wood', time: 0.4, n: 'Dropped Satchel', custom: true, bag: true, mini: [220, 160, 90] });

// weight per item. Unlisted items weigh 0.1.
const WEIGHT = {
  wood: 0.2, stone: 0.3, coal: 0.25, iron_ore: 0.4, copper_ore: 0.4, crystal: 0.5, quartz: 0.4, geode: 0.5,
  iron_plate: 0.3, copper_plate: 0.3, steel: 0.5, gear: 0.2, scrap: 0.3, alum: 0.2, hide: 0.3, bone: 0.2,
  wire: 0.05, circuit: 0.05, ammo: 0.03, fuel: 1, ration: 0.3, medkit: 0.3, berries: 0.05, mushroom: 0.05, herb: 0.03,
  meat: 0.2, rabbit: 0.2, pork: 0.25, fish: 0.2, pike: 0.4, rod: 1, blaster: 2,
};
const itemWeight = k => { const it = DEFS.items[k]; if (!it) return 0.1; if (WEIGHT[k] != null) return WEIGHT[k]; if (it.b) return 2; if (it.gear) return 1.5; if (it.dish || it.food) return 0.25; return 0.1; };
