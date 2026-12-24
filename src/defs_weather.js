// ============================================================================
// RUSTFALL — weather, temperature and seasons (data only).
// The season comes from the host's real-world date (northern hemisphere),
// and the real local hour nudges the temperature (real nights are colder).
// Weather fronts roll in every few minutes, weighted by season, with a
// warning before each change. Your body warmth follows the "feels like"
// temperature: shelter, fires and warm gear keep you safe; wet clothes and
// wind make it worse.
// ============================================================================
const SEASONS = {
  winter: { n: 'Winter', icon: '❄', base: -3, forage: 0.25, animals: 0.7, wolves: 1.25, snowCover: 1 },
  spring: { n: 'Spring', icon: '🌱', base: 6, forage: 1.5, animals: 1.3, wolves: 1, snowCover: 0 },
  summer: { n: 'Summer', icon: '☀', base: 19, forage: 1.2, animals: 1.1, wolves: 0.9, snowCover: 0 },
  autumn: { n: 'Autumn', icon: '🍂', base: 5, forage: 1.4, animals: 1, wolves: 1.05, snowCover: 0 },
};
const seasonOf = date => { const m = date.getMonth(); return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; };
// how far into the season (0..1): late winter is colder than early winter
const seasonDepth = date => { const m = date.getMonth(), start = { winter: 11, spring: 2, summer: 5, autumn: 8 }[seasonOf(date)]; return (((m - start + 12) % 12) * 30 + date.getDate()) / 90; };

// temp: change to air temperature (°C). wet: how fast you get soaked (per s,
// unsheltered). speed: movement multiplier off-road. vis: fog distance scale.
const WEATHER = {
  clear:    { n: 'Clear',     icon: '☀', temp: 0,   wet: 0,   speed: 1,    vis: 1,    w: { winter: 25, spring: 30, summer: 42, autumn: 25 } },
  cloudy:   { n: 'Overcast',  icon: '☁', temp: -2,  wet: 0,   speed: 1,    vis: 0.85, w: { winter: 22, spring: 25, summer: 18, autumn: 28 } },
  rain:     { n: 'Rain',      icon: '🌧', temp: -3,  wet: 1.6, speed: 0.95, vis: 0.6,  w: { winter: 0,  spring: 28, summer: 12, autumn: 26 } },
  storm:    { n: 'Thunderstorm', icon: '⛈', temp: -5, wet: 3, speed: 0.92, vis: 0.45, w: { winter: 0,  spring: 6,  summer: 7,  autumn: 5 } },
  fog:      { n: 'Fog',       icon: '🌫', temp: -1,  wet: 0.3, speed: 1,    vis: 0.25, w: { winter: 8,  spring: 5,  summer: 3,  autumn: 12 } },
  snow:     { n: 'Snowfall',  icon: '🌨', temp: -4,  wet: 0.25, speed: 0.9,  vis: 0.55, w: { winter: 26, spring: 3,  summer: 0,  autumn: 2 } },
  blizzard: { n: 'Blizzard',  icon: '❄', temp: -10, wet: 0.5, speed: 0.75, vis: 0.18, w: { winter: 6,  spring: 0,  summer: 0,  autumn: 0 } },
  heat:     { n: 'Heatwave',  icon: '🔥', temp: 12,  wet: 0,   speed: 0.96, vis: 0.9,  w: { winter: 0,  spring: 0,  summer: 11, autumn: 0 } },
};
const WX_LIST = Object.keys(WEATHER);
const WX_FRONT = [150, 260];      // seconds between weather changes
const WX_WARN = 30;               // forecast this long before a change

// body warmth 0..100. Below 50 you're chilly, below 25 freezing, at 0 the
// cold hurts. Above 30°C feels-like in the sun you overheat.
const WARM = {
  comfy: 5,          // feels-like °C at which warmth neither drops nor rises
  fire: 16,          // a lit campfire within 4.5 tiles
  shelter: 7,        // under a roof (lean-to, cabin, base camp)
  gear: 2.5,         // per point of gear warmth
  wet: -7,           // fully soaked
  night: -4,         // in-game night
  realNight: -1,     // the host's real clock says it's night
};

Object.assign(DEFS.items, {
  shelter:  { n: 'Lean-to Shelter', c: '#7a6040', b: true },
  fur_coat: { n: 'Fur Coat', c: '#8a6a4a', gear: 'body', gs: { armor: 0.08, warmth: 5, hp: 5 }, desc: 'Heavy, warm and windproof. The best thing to wear in a blizzard.' },
  oilskin:  { n: 'Oilskin Poncho', c: '#5a6a4a', gear: 'back', gs: { carry: 30, dry: 0.6, warmth: 1 }, desc: 'Keeps the rain off you (and your pack): you soak 60% slower. Carry 30 more.' },
});
Object.assign(DEFS.buildings, {
  shelter: { n: 'Lean-to Shelter', hp: 120, solid: false, desc: 'A roof against the weather. Stand under it to stay dry and out of the wind (+7°C). Best next to a campfire.' },
});
DEFS.recipes.push(
  { id: 'shelter',  out: { shelter: 1 },  in: { wood: 14, hide: 4 }, time: 2 },
  { id: 'fur_coat', out: { fur_coat: 1 }, in: { hide: 14, bone: 3 }, time: 2.5, st: 'workbench' },
  { id: 'oilskin',  out: { oilskin: 1 },  in: { hide: 6, fuel: 1, wire: 2 }, time: 2, st: 'workbench' },
);
// warm gear that already exists
DEFS.items.gloves.gs.warmth = 1;
DEFS.items.armor_leather.gs.warmth = 1;
