// ============================================================================
// RUSTFALL — places worth the trip (data only).
//   New expedition sites: Raider Camp (boss), Ranger Station (resupply),
//   Hot Springs (rest), and the Sinkhole into the Deep Hollow (a dungeon:
//   cave rooms with fights, ore and caches, and a boss chamber).
//   Bosses telegraph their big attacks: step out or dodge-roll (Space).
// ============================================================================

// bosses are their own enemy types, drawn with an existing model at a bigger scale
Object.assign(DEFS.enemies, {
  scar:    { n: 'Old Scar', hp: 1500, speed: 1.6, dmg: 28, rate: 1.4, r: 0.85, hostile: true, xp: 400, meat: 12, boss: true, model: 'brute', scale: 1.75, col: '#5a3a26' },
  warlord: { n: 'The Warlord', hp: 820, speed: 2.1, dmg: 18, rate: 1.1, r: 0.45, hostile: true, xp: 300, boss: true, model: 'spitter', scale: 1.3, col: '#6a2a20' },
});

Object.assign(POIS, {
  raiders: { n: 'Raider Camp', r: [42, 68], col: '#e05040', guard: [['spitter', 3]], boss: 'warlord', desc: 'A ring of tents and stolen crates. Raiders, and the Warlord who leads them.',
    loot: { rolls: 3, table: [['ammo', 12, 3], ['steel', 3, 3], ['medkit', 1, 2], ['schematic', 1, 2], ['radio_part', 1, 1], ['iron_plate', 8, 2]] } },
  ranger:  { n: 'Ranger Station', r: [30, 55], col: '#70c0a0', guard: [], desc: 'A boarded-up ranger station. Its supply locker is restocked by air every couple of days.',
    restock: 480, loot: { rolls: 3, table: [['medkit', 1, 3], ['ammo', 10, 3], ['ration', 2, 3], ['schematic', 1, 1], ['wire', 6, 2], ['dog_biscuit', 3, 1]] } },
  springs: { n: 'Hot Springs', r: [28, 62], col: '#80e0ff', guard: [], desc: 'Steaming pools in the rock. Rest here to warm up, dry off and heal fast. Herbs grow thick around the edge.',
    warm: 22, heal: 2.2, loot: { rolls: 2, table: [['herb', 4, 3], ['mushroom', 3, 2], ['geode', 1, 1]] } },
  sinkhole: { n: 'The Sinkhole', r: [38, 62], col: '#b080ff', guard: [], desc: 'A rope hangs into a collapsed cave: the Deep Hollow. Stand on the rope to climb down. Go together.' },
});

// the Deep Hollow: a walled cave valley carved into a corner of the map
const HOLLOW = {
  size: 30,
  // rooms in local tiles: centre, half-size, what waits there
  rooms: [
    { id: 'entry', c: [6, 24], h: [3.5, 3],   foes: [] },
    { id: 'den',   c: [7, 11], h: [4, 4],     foes: [['crawler', 4]], ore: [['iron', 5], ['crystal', 3]], n: 'Wolf Den' },
    { id: 'vein',  c: [18, 18], h: [4, 3.5],  foes: [['stalker', 2], ['brute', 1]], ore: [['quartz', 4], ['crystal', 4]], cache: 2, n: 'Crystal Vein' },
    { id: 'lair',  c: [22, 6], h: [5.5, 4.5], foes: [], boss: 'scar', n: 'Old Scar\'s Lair' },
  ],
  halls: [[0, 1], [1, 2], [2, 3]],
  hallW: 1.6,
  reset: 900,            // rooms refill after 15 minutes with nobody inside
  bossRespawn: 1200,     // bosses come back after 20 minutes
};
const BOSS_LOOT = {
  scar:    { gear: ['fur_coat', 'trapper_coat', 'plated_armor', 'wolf_hood', 'trail_boots', 'bandolier'], extra: [['trophy', 1], ['shard', 2], ['steel', 4], ['geode', 3]], gems: 2 },
  warlord: { gear: ['jacket', 'grip_gloves', 'pack_frame', 'headlamp', 'moccasins', 'bracers'],      extra: [['ammo', 30], ['steel', 6], ['radio_part', 1], ['schematic', 2]], gems: 1 },
};
const BOSS_HP_PER_PLAYER = 0.6;
// boss moves
const SLAM = { warn: 1.25, r: 3.2, dmg: 34, every: [6.5, 4.5] };       // [normal, enraged]
const CHARGE = { warn: 0.8, speed: 9, dmg: 26, time: 0.9, every: 11 };
const MOLOTOV = { warn: 1.1, r: 2.1, burn: 4.5, dps: 9, every: [6, 4] };

TITLES.push(
  { id: 'giant',   t: 'Giant Slayer',   how: 'Defeat a boss',                 deed: 'bosses', at: 1 },
  { id: 'scarbane', t: 'Scarbane',      how: 'Defeat Old Scar in the Deep Hollow', deed: 'boss_scar', at: 1 },
  { id: 'warbane', t: 'Warlord\'s Bane', how: 'Defeat the Warlord of the Raider Camp', deed: 'boss_warlord', at: 1 },
  { id: 'veteran', t: 'Veteran',        how: 'Defeat 10 bosses',              deed: 'bosses', at: 10 },
);
