// ============================================================================
// RUSTFALL — companion dogs (data only).
// Each player can befriend one dog. Bond (0–100) grows by doing things
// together and unlocks what the dog can do. Breeds are pure data: a breed is
// colours and proportions for the model plus a few stats, so a new breed is
// one more entry here.
// ============================================================================
const DOG_BREEDS = {
  beagle: {
    n: 'Beagle', desc: 'A tri-colour scent hound with a nose for buried things and a voice to match.',
    // look
    coat: '#f4efe6', saddle: '#2a2420', tan: '#b8743a', nose: '#1a1410', tailTip: '#f8f4ec',
    size: 0.8, legLen: 0.22, bodyLen: 0.27, bodyR: 0.125, headR: 0.1, muzzle: 0.08, ears: 'drop', earLen: 0.17, tail: 'up',
    // stats
    speed: 6.2, hp: 70, sniff: 1.25, bite: 1,
    names: ['Biscuit', 'Copper', 'Rosie', 'Murphy', 'Daisy', 'Banjo', 'Maple', 'Scout', 'Hazel', 'Pip'],
  },
  // planned: the golden retriever (larger, gentle, a strong fetcher and swimmer)
  golden: {
    n: 'Golden Retriever', soon: true, desc: 'A big-hearted retriever that loves to fetch and never minds the cold.',
    coat: '#d9a35a', saddle: null, tan: '#c48a42', nose: '#1a1410', tailTip: '#e8bb76',
    size: 1, legLen: 0.27, bodyLen: 0.5, bodyR: 0.15, headR: 0.11, muzzle: 0.09, ears: 'drop', earLen: 0.13, tail: 'feather',
    speed: 6.4, hp: 95, sniff: 1, bite: 1.15, fetch: 1.5, warm: 1.3,
    names: ['Sunny', 'Honey', 'Bailey', 'Goldie', 'Buddy'],
  },
};
const DOG_BREED_LIST = Object.keys(DOG_BREEDS);

// what bond unlocks (shown in the dog panel)
const DOG_PERKS = [
  { at: 0,   k: 'follow', n: 'Loyal',            d: 'Follows you everywhere. Press N to send it sniffing once it trusts you more.' },
  { at: 10,  k: 'alert',  n: 'Watchdog',         d: 'Barks and points when wolves or other threats come near you.' },
  { at: 25,  k: 'sniff',  n: 'Good Nose',        d: 'N: sniffs out the nearest hidden find: caches, dens, brush piles, geode pockets.' },
  { at: 40,  k: 'fetch',  n: 'Fetch!',           d: 'Now and then trots back with something it found: bones, berries, scrap, sometimes better.' },
  { at: 50,  k: 'warm',   n: 'Warm Companion',   d: 'Curled up beside you, it keeps you warmer (+4°C nearby when you stand still).' },
  { at: 60,  k: 'fight',  n: 'Brave',            d: 'Joins your fights: bites and distracts the threat attacking you.' },
  { at: 80,  k: 'track',  n: 'Tracker',          d: 'Sniffing also picks up the trail of legendary animals.' },
  { at: 100, k: 'best',   n: 'Best Friend',      d: 'Once per night, it drags you clear when you would fall: you stay up at 1 health.' },
];
const dogHas = (bond, k) => DOG_PERKS.some(q => q.k === k && bond >= q.at);

// treats: bond gained when fed (once a minute), and how long the dog stays fed
const DOG_FOOD = {
  dog_biscuit: { bond: 2.2, fed: 1 }, meat: { bond: 1.6, fed: 1 }, rabbit: { bond: 1.6, fed: 1 }, pork: { bond: 1.6, fed: 1 },
  steak: { bond: 2, fed: 1 }, jerky: { bond: 2, fed: 1 }, bone: { bond: 1, fed: 0.5 }, fish: { bond: 1.2, fed: 1 },
};
const DOG_TRUST = 3;          // feeds needed to befriend a stray
const DOG_FED_T = 420;        // seconds a meal lasts (about 1⅓ day cycles)

// what fetch can bring back
const DOG_FETCH = [['bone', 30], ['berries', 18], ['scrap', 12], ['hide', 10], ['mushroom', 10], ['herb', 8], ['geode', 5], ['ammo', 4], ['schematic', 1.5], ['shard', 0.8]];

Object.assign(DEFS.items, {
  dog_biscuit: { n: 'Dog Biscuit', c: '#c89060', desc: 'Baked from bone meal and berries. Your dog\'s favourite: more bond per treat.' },
});
DEFS.recipes.push({ id: 'dog_biscuit', out: { dog_biscuit: 3 }, in: { bone: 2, berries: 2 }, time: 2, st: 'campfire' });
if (typeof WEIGHT !== 'undefined') WEIGHT.dog_biscuit = 0.05;
