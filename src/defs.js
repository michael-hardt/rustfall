// ============================================================================
// RUSTFALL — game data definitions (items, buildings, recipes, wildlife)
// Setting: a band of homesteaders strikes out into the remote northern wilderness.
// Tweak numbers here to rebalance the game.
// ============================================================================
const DEFS = {
  tuning: {
    W: 160,               // world is W x W tiles
    day: 210,             // seconds of daylight per cycle
    night: 110,           // seconds of night per cycle
    firstDayBonus: 150,   // extra seconds on day 1
    beltSpeed: 1.75,      // tiles / second
    drillTime: 1.6,       // seconds per ore at full power
    beaconTime: 240,      // seconds of full power to call in a supply drop
    reach: 10,            // build reach in tiles
    mineReach: 3.0,
    hungerRate: 0.2,      // hunger lost per second
    playerSpeed: 4.6,
  },

  items: {
    wood:        { n: 'Wood', c: '#a0703f', fuel: 6 },
    stone:       { n: 'Stone', c: '#9c968b' },
    coal:        { n: 'Coal', c: '#33333a', fuel: 20 },
    iron_ore:    { n: 'Iron Ore', c: '#8796a8' },
    copper_ore:  { n: 'Copper Ore', c: '#c87a45' },
    crystal:     { n: 'Gold Ore', c: '#d4af37' },
    berries:     { n: 'Wild Berries', c: '#4a50b8', food: 12 },
    meat:        { n: 'Raw Venison', c: '#b03a3a', food: 6 },
    steak:       { n: 'Cooked Venison', c: '#8b4a2b', food: 35, heal: 15 },
    iron_plate:  { n: 'Iron Plate', c: '#b8c4d0' },
    copper_plate:{ n: 'Copper Plate', c: '#e8945a' },
    steel:       { n: 'Steel', c: '#7088a0' },
    gear:        { n: 'Gear', c: '#a9b3bd' },
    wire:        { n: 'Copper Wire', c: '#f0a060' },
    circuit:     { n: 'Circuit', c: '#3fbf6f' },
    ammo:        { n: 'Rifle Ammo', c: '#c8a040' },
    medkit:      { n: 'First Aid Kit', c: '#f04848', heal: 50 },
    blaster:     { n: 'Hunting Rifle', c: '#6b5a45', tool: true },
    // building items (same key as the building)
    belt:        { n: 'Conveyor Belt', c: '#777', b: true },
    grabber:     { n: 'Grabber Arm', c: '#c9a640', b: true },
    drill:       { n: 'Drill', c: '#e0a030', b: true },
    furnace:     { n: 'Furnace', c: '#a08070', b: true },
    assembler:   { n: 'Assembler', c: '#5a8ac0', b: true },
    generator:   { n: 'Steam Generator', c: '#c05040', b: true },
    pylon:       { n: 'Power Pole', c: '#8a6a40', b: true },
    chest:       { n: 'Storage Chest', c: '#8a6038', b: true },
    wall:        { n: 'Stone Wall', c: '#8a857a', b: true },
    steel_wall:  { n: 'Steel Wall', c: '#6a7c90', b: true },
    turret:      { n: 'Sentry Gun', c: '#708060', b: true },
    tesla:       { n: 'Shock Post', c: '#60b0ff', b: true },
    lamp:        { n: 'Floodlight', c: '#ffe080', b: true },
    greenhouse:  { n: 'Greenhouse', c: '#60c080', b: true },
    beacon:      { n: 'Radio Mast', c: '#cc3333', b: true },
  },

  buildings: {
    belt:       { n: 'Conveyor Belt', hp: 60, solid: false, rot: true, desc: 'Moves items forward. Click-drag to lay a line.' },
    grabber:    { n: 'Grabber Arm', hp: 80, solid: true, rot: true, desc: 'Takes items from the building/belt behind it and puts them into the one in front. Use it to unload chests.' },
    drill:      { n: 'Drill', hp: 160, solid: true, rot: true, power: 20, poll: 2, desc: 'Place on ore, coal, stone or crystal. Pushes ore out the front. Needs power.' },
    furnace:    { n: 'Furnace', hp: 200, solid: true, rot: true, poll: 1, light: 3, desc: 'Burns wood/coal. Smelts ore into plates, cooks meat, forges 3 iron plates into steel. Outputs to the front.' },
    assembler:  { n: 'Assembler', hp: 220, solid: true, rot: true, power: 30, poll: 1.5, desc: 'Crafts a chosen recipe automatically (the only way to make circuits). Outputs to the front. Needs power.' },
    generator:  { n: 'Steam Generator', hp: 220, solid: true, out: 100, range: 6, poll: 2, light: 3, desc: 'Burns wood/coal to make 100 power for machines within 6 tiles.' },
    pylon:      { n: 'Power Pole', hp: 80, solid: false, range: 7, desc: 'Extends power 7 tiles. Connects to generators and other poles nearby.' },
    chest:      { n: 'Storage Chest', hp: 150, solid: true, desc: 'Stores up to 500 items. Belts can feed it; grabbers can unload it.' },
    wall:       { n: 'Stone Wall', hp: 400, solid: true, wall: true, desc: 'Blocks wildlife and raiders. They will break through eventually.' },
    steel_wall: { n: 'Steel Wall', hp: 1400, solid: true, wall: true, desc: 'A very tough wall.' },
    turret:     { n: 'Sentry Gun', hp: 320, solid: true, range: 8, light: 2, desc: 'Automatically shoots threats within 8 tiles. Feed it rifle ammo by hand or by belt.' },
    tesla:      { n: 'Shock Post', hp: 300, solid: true, power: 40, range: 5.5, light: 2, desc: 'High-voltage deterrent: shocks up to 3 attackers at once. Needs power, no ammo.' },
    lamp:       { n: 'Floodlight', hp: 50, solid: false, power: 4, light: 7, desc: 'Lights up the night. Needs power.' },
    greenhouse: { n: 'Greenhouse', hp: 150, solid: true, rot: true, power: 25, desc: 'Grows berries automatically. Outputs to the front. Needs power.' },
    beacon:     { n: 'Radio Mast', hp: 2000, solid: true, size: 2, power: 150, light: 8, desc: 'Raise a passing bush pilot and call in a supply drop: needs 150 power for 4 minutes per call. The noise draws every predator and raider for miles while it transmits.' },
    pod:        { n: 'Base Camp', hp: 6000, solid: true, size: 2, light: 6, desc: 'Where your group first pitched camp: a tent, a shared stash and a fire that never goes out. Everyone respawns here without a campfire of their own. Nothing out there can destroy it.' },
  },

  // hand-craftable unless machine:true (assembler only)
  recipes: [
    { id: 'gear',       out: { gear: 1 },        in: { iron_plate: 2 }, time: 0.5 },
    { id: 'wire',       out: { wire: 2 },        in: { copper_plate: 1 }, time: 0.5 },
    { id: 'circuit',    out: { circuit: 1 },     in: { iron_plate: 1, wire: 3 }, time: 2, machine: true },
    { id: 'ammo',       out: { ammo: 3 },        in: { iron_plate: 1, copper_plate: 1 }, time: 1 },
    { id: 'furnace',    out: { furnace: 1 },     in: { stone: 8 }, time: 1 },
    { id: 'chest',      out: { chest: 1 },       in: { wood: 10 }, time: 0.5 },
    { id: 'wall',       out: { wall: 2 },        in: { stone: 5 }, time: 0.5 },
    { id: 'belt',       out: { belt: 4 },        in: { iron_plate: 1, gear: 1 }, time: 0.5 },
    { id: 'grabber',    out: { grabber: 1 },     in: { iron_plate: 2, gear: 2, wire: 2 }, time: 1 },
    { id: 'drill',      out: { drill: 1 },       in: { iron_plate: 6, gear: 4, stone: 6 }, time: 2 },
    { id: 'generator',  out: { generator: 1 },   in: { iron_plate: 10, gear: 5, stone: 10 }, time: 2 },
    { id: 'pylon',      out: { pylon: 2 },       in: { wood: 2, wire: 2 }, time: 0.5 },
    { id: 'lamp',       out: { lamp: 2 },        in: { iron_plate: 1, wire: 2 }, time: 0.5 },
    { id: 'assembler',  out: { assembler: 1 },   in: { iron_plate: 10, gear: 6, wire: 8 }, time: 3 },
    { id: 'turret',     out: { turret: 1 },      in: { iron_plate: 10, gear: 6, copper_plate: 6 }, time: 3 },
    { id: 'greenhouse', out: { greenhouse: 1 },  in: { wood: 10, iron_plate: 6, wire: 6 }, time: 2 },
    { id: 'blaster',    out: { blaster: 1 },     in: { iron_plate: 10, gear: 5, wire: 10 }, time: 3 },
    { id: 'medkit',     out: { medkit: 1 },      in: { berries: 4, wire: 2 }, time: 1 },
    { id: 'steel_wall', out: { steel_wall: 2 },  in: { steel: 2, stone: 4 }, time: 1 },
    { id: 'tesla',      out: { tesla: 1 },       in: { steel: 10, circuit: 10, copper_plate: 10 }, time: 4 },
    { id: 'beacon',     out: { beacon: 1 },      in: { steel: 40, circuit: 60, crystal: 30 }, time: 10 },
  ],

  smelting: [
    { in: { iron_ore: 1 },   out: 'iron_plate',   time: 2 },
    { in: { copper_ore: 1 }, out: 'copper_plate', time: 2 },
    { in: { meat: 1 },       out: 'steak',        time: 3 },
    { in: { iron_plate: 3 }, out: 'steel',        time: 6 },
  ],

  // index + 1 = tile resource code
  resources: [
    { id: 'tree',    item: 'wood',       time: 0.8, solid: true, n: 'Tree' },
    { id: 'stone',   item: 'stone',      time: 0.9, drill: true, n: 'Stone Deposit' },
    { id: 'coal',    item: 'coal',       time: 1.0, drill: true, n: 'Coal Seam' },
    { id: 'iron',    item: 'iron_ore',   time: 1.1, drill: true, n: 'Iron Ore' },
    { id: 'copper',  item: 'copper_ore', time: 1.1, drill: true, n: 'Copper Ore' },
    { id: 'crystal', item: 'crystal',    time: 2.2, drill: true, n: 'Gold Vein' },
    { id: 'berry',   item: 'berries',    time: 0.5, n: 'Berry Bush' },
  ],

  terrain: ['Grassland', 'Meadow', 'Gravel Shore', 'Lake', 'Mountain'],

  enemies: {
    crawler: { n: 'Wolf', hp: 30, speed: 3.0, dmg: 8, rate: 1.0, r: 0.3, hostile: true, xp: 14 },
    brute:   { n: 'Grizzly Bear', hp: 190, speed: 1.35, dmg: 35, rate: 1.5, r: 0.5, hostile: true, xp: 70 },
    spitter: { n: 'Raider', hp: 45, speed: 2.0, dmg: 12, rate: 2.2, r: 0.35, hostile: true, ranged: 4.5, xp: 28 },
    stalker: { n: 'Cougar', hp: 70, speed: 3.0, dmg: 12, rate: 0.9, r: 0.35, hostile: true, xp: 45 },
    grazer:  { n: 'Deer', hp: 25, speed: 1.9, r: 0.4, hostile: false, xp: 18, meat: 2 },
    // daytime wildlife to hunt for experience. neutral = fights back when attacked
    hare:    { n: 'Snowshoe Hare', hp: 10, speed: 2.6, r: 0.2, hostile: false, xp: 6, meat: 1 },
    boar:    { n: 'Wild Boar', hp: 70, speed: 1.6, dmg: 11, rate: 1.1, r: 0.35, hostile: false, neutral: true, chargeSpeed: 4.2, xp: 35, meat: 3 },
    moose:   { n: 'Bull Moose', hp: 300, speed: 1.4, dmg: 26, rate: 1.7, r: 0.6, hostile: false, neutral: true, chargeSpeed: 3.2, xp: 95, meat: 6 },
  },

  milestones: [
    { id: 'wood',    text: 'Chop 10 wood', stat: 'harvest:wood', n: 10 },
    { id: 'ore',     text: 'Mine stone and iron ore', stat: 'harvest:iron_ore', n: 5 },
    { id: 'smelt',   text: 'Build a furnace, fuel it, and smelt iron plates', stat: 'produce:iron_plate', n: 5 },
    { id: 'drill',   text: 'Power a drill with a generator', stat: 'drill_mined', n: 1 },
    { id: 'beltf',   text: 'Belt ore straight into a furnace', stat: 'belt_to_furnace', n: 5 },
    { id: 'turret',  text: 'Build a sentry gun and load it with ammo', stat: 'turret_shots', n: 1 },
    { id: 'night',   text: 'Survive the first night', stat: 'nights', n: 1 },
    { id: 'circuit', text: 'Automate circuits with an assembler', stat: 'produce:circuit', n: 10 },
    { id: 'steel',   text: 'Forge steel (3 iron plates in a furnace)', stat: 'produce:steel', n: 5 },
    { id: 'crystal', text: 'Find gold in the far mountains', stat: 'harvest:crystal', n: 1 },
    { id: 'beacon',  text: 'Build the Radio Mast', stat: 'place:beacon', n: 1 },
    { id: 'airdrop', text: 'Call in a supply drop over the radio', stat: 'radio_drop', n: 1 },
  ],
};
