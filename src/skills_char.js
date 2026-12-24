// ============================================================================
// Skills: Leatherworking (a new trade), and specialities text on trade cards.
// ============================================================================
SKILLS.leatherworking = { cat: 'trade', n: 'Leatherworking', icon: '🧵', color: '#b07a48',
  desc: 'Grows by tanning hides on a Tanning Rack and making leather gear. Leather gear quality uses this skill instead of Crafting.',
  perks: { 25: 'Tanning sometimes yields an extra leather (15%)', 50: 'Skinning: an extra hide from animal kills 25% of the time', 75: 'Choose a speciality', 100: 'Master of Hides: leather gear rolls a grade better more often' } };
SKILL_LIST.splice(SKILL_LIST.indexOf('crafting') + 1, 0, 'leatherworking');
for (const k in SPECS) if (SKILLS[k]) { const P_ = SKILLS[k].perks = SKILLS[k].perks || {}, t = 'Choose a speciality: ' + SPECS[k].map(x => x.n).join(' or '); P_[75] = P_[75] && !/speciality/.test(P_[75]) ? P_[75] + ' · ' + t : t; }
if (typeof SKILL_NOW !== 'undefined') SKILL_NOW.leatherworking = s => `${s >= 25 ? '15% extra leather when tanning' : 'tanning teaches you'}${s >= 50 ? ' · +1 hide 25% from kills' : ''}`;
