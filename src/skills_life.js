// ============================================================================
// Skill data tweaks for the long game (after skills.js): Tinkering goes live,
// action perks, and an earlier first Elementalism attack.
// ============================================================================
// ------------------------------------------------------ skill tweaks ---
// Tinkering is live: repairing gear teaches it.
Object.assign(SKILLS.tinkering, {
  soon: false,
  desc: 'Grows by repairing worn gear at a workbench; fine-tuning a repair teaches most. Cheaper repairs and slower wear as you improve.',
  perks: { 25: 'Repairs cost 25% less', 50: 'Gear wears 25% slower', 75: 'Repair anywhere: no workbench needed', 100: 'Every repair is fine-tuned' },
});
// perks that unlock new actions, not just numbers
Object.assign(SKILLS.scavenging.perks, { 40: 'Tracker: animals show on your minimap' });
Object.assign(SKILLS.mining.perks, { 45: 'Ore sense: hidden geode pockets sparkle in rocks near you' });
Object.assign(SKILLS.cooking.perks, { 35: 'Smoking: make jerky at a campfire (light trail food)' });
Object.assign(SKILLS.fishing.perks, { 45: 'Night angler: catch glowfin on any night' });
// the first Elementalism attack came after ~40 minutes; now it's early
ABILITIES.bolt.at = 5;

// ------------------------------------------------------------- Defense ---
SKILLS.defense = { cat: 'innate', n: 'Defense', icon: '🛡', color: '#9ab0d0',
  desc: 'Grows when real threats attack you, hit or miss. Dodge more attacks, and your armor works better.',
  perks: { 25: 'Dodge 2.5% of attacks', 50: 'Armor works 15% better', 75: 'Riposte: dodging a melee attack staggers the attacker', 100: 'Unshakable: dodge 10%, armor 30% better' } };
SKILL_LIST.splice(SKILL_LIST.indexOf('toughness') + 1, 0, 'defense');
// stronger, more noticeable innate bonuses
SKILLS.athletics.desc = 'Grows as you travel the wilds. +0.2% move speed and +0.4 carry weight per point; hunger drains slower.';
SKILLS.athletics.perks[100] = 'Tireless: +20% speed';
SKILLS.toughness.desc = 'Grows when dangerous things hurt you. +0.6 max health per point, and you recover faster out of combat.';
SKILLS.toughness.perks[100] = 'Iron Hide: +60 max health';
SKILLS.melee.desc = 'Grows by landing axe blows on real threats. +0.6% melee damage and +0.3% swing speed per point.';
SKILLS.marksmanship.desc = 'Grows by hitting worthy targets with the rifle. +0.5% rifle damage per point, saves ammo, and steadies your aim.';
// magic: granted by a worn focus, never learned at the fire
SKILLS.elementalism.magic = 'focus';
SKILLS.mending.magic = 'verdant';
SKILLS.elementalism.desc = 'Magic. Wear an Elemental Focus to attune: you bind the forces of the wild into elemental servants. Its powers only answer while you wear the focus, and new ones awaken as you use it.';
SKILLS.mending.desc = 'Magic. Wear a Verdant Charm to attune: healing hands and binding roots. Its powers only answer while you wear the charm, and grow as you heal people who are truly hurt.';
// what each innate skill does for you right now (shown in the skills panel)
const SKILL_NOW = {
  athletics: v => `+${(v * 0.2).toFixed(0)}% speed · +${Math.round(v * 0.4)} carry${v >= 25 ? ` · hunger −${v >= 75 ? 10 : 5}%` : ''}`,
  toughness: v => `+${Math.round(v * 0.6)} max health${v >= 60 ? ' · heavy hits −10%' : ''} · regen ${(0.3 + v * 0.012).toFixed(1)}/s out of combat`,
  defense: v => `dodge ${(v * 0.1).toFixed(1)}% · armor +${Math.round(v * 0.3)}%`,
  melee: v => `+${Math.round(v * 0.6)}% axe damage · +${Math.round(v * 0.3)}% swing speed${v >= 50 ? ' · knockback' : ''}`,
  marksmanship: v => `+${Math.round(v * 0.5)}% rifle damage${v >= 40 ? ` · ${v >= 80 ? 16 : 8}% ammo saved` : ''}`,
  mining: v => `+${(v * 0.5).toFixed(0)}% mining speed · extra ore ${(v / 3).toFixed(0)}%`,
  crafting: v => `+${(v * 0.5).toFixed(0)}% crafting speed · better quality gear`,
  tinkering: v => `${v >= 25 ? 'repairs −25% · ' : ''}${v >= 50 ? 'wear −25% · ' : ''}wider fine-tune window`,
};
