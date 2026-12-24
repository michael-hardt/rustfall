// ============================================================================
// Client side of classes: ability input, pet mirror, class events -> FX/SFX.
// ============================================================================
Object.assign(Client.prototype, {
  onClass(m) {
    const changed = JSON.stringify(this.load) !== JSON.stringify(m.load);
    this.mp = m.mp; this.mpMax = m.mpMax; this.maxhp = m.maxhp; this.load = m.load;
    this.cds = m.cd; this.myPet = m.pet; this.spd = m.spd; this.mineMul = m.mine; this.sumCd = m.sumCd; this.inCombat = !!m.combat;
    this.casting = m.cast > 0;
    if (changed || !this.cls) { this.cls = 1; UI.classChanged(this); }
  },
  sk(k) { return (this.skills && this.skills[k]) || 0; },
  canUse(id) { const A = ABILITIES[id]; return !!A && (this.disc || []).includes(A.d) && this.sk(A.d) >= A.at; },
  classKey(code) {
    const key = { KeyZ: 'Z', KeyX: 'X', KeyG: 'G', KeyB: 'B' }[code];
    if (key) { this.useAbility(key); return true; }
    if (code === 'KeyT' && this.canUse('summon')) { this.petCommand(); return true; }
    if (code === 'Space' && Render.cine) { Render.skipCine(); return true; }
    return false;
  },
  useAbility(key) {
    const id = this.load && this.load[key], A = id && ABILITIES[id];
    if (this.dead) return;
    if (!A) return UI.toast(`Nothing in the ${key} slot. Learn a discipline at a campfire and slot its abilities (K).`);
    if (id === 'summon') { UI.toggleSummon(); return; }
    if (this.casting) return UI.toast('You are channelling a summon…');
    if (this.cds && this.cds[key] > 0) return UI.toast(`${A.n} is recharging (${this.cds[key].toFixed(1)}s)`);
    if (this.mp < A.cost) return UI.toast(`Not enough energy for ${A.n}.`, 'bad');
    if ((id === 'bond' || id === 'avatar') && !this.myPet) return UI.toast('You have no elemental bound. Summon one first.', 'bad');
    this.send({ t: 'ability', k: key, a: this.aim, x: this.mx, y: this.my });
    this.cds[key] = A.cd; this.mp -= A.cost;
    this.castT = performance.now();
    UI.abilityFlash(key);
  },
  summon(el) {
    const A = ABILITIES.summon;
    if (this.dead) return;
    if (this.sk('elementalism') < EL_AT[el]) return UI.toast(`The ${ELEMENTS[el].n} will not answer yet (Elementalism ${EL_AT[el]}).`, 'bad');
    if (this.casting) return UI.toast('Already channelling!');
    if (this.sumCd > 0) return UI.toast(`The circle is still recharging (${this.sumCd.toFixed(1)}s)`);
    if (this.mp < A.cost) return UI.toast(`Summoning needs ${A.cost} energy.`, 'bad');
    this.send({ t: 'summon', el });
    UI.toggle('summon', false);
  },
  dismissPet() { if (this.myPet) this.send({ t: 'dismiss' }); UI.toggle('summon', false); },
  petCommand() {
    if (!this.myPet) return UI.toast('No elemental bound. Press G to summon one.');
    let e = this.targetE;
    if (!e) { let bd = 1.6; for (const o of this.enemies.values()) { const d = dist(o.x, o.y, this.mx, this.my); if (d < bd) { bd = d; e = o; } } }
    this.send({ t: 'petcmd', id: e ? e.id : 0 });
    const pt = this.pets.get(this.myPet);
    UI.toast(e ? `${ELEMENTS[pt ? pt.el : 'earth'].short} elemental: attacking the ${EN[e.type].n.toLowerCase()}` : 'Elemental: returning to your side');
  },
  onPets(list, now) {
    const seen = new Set();
    for (const [id, owner, ei, x, y, hp, a, fl] of list) {
      seen.add(id);
      let pt = this.pets.get(id);
      if (!pt) { pt = mkInterp({ id, owner, el: EL_LIST[ei], born: now, hp }, x / 100, y / 100); this.pets.set(id, pt); }
      else setInterp(pt, x / 100, y / 100, now);
      if (hp < pt.hp) pt.hitT = now;
      pt.hp = hp; pt.a = a / 100; pt.emp = !!(fl & 1); pt.fighting = !!(fl & 2); pt.avatar = !!(fl & 4);
    }
    for (const id of this.pets.keys()) if (!seen.has(id)) this.pets.delete(id);
  },
  onClassEvent(e, now) {
    const me = this.me, R = v => v / 100;
    switch (e[0]) {
      case 'sum': {
        const el = EL_LIST[e[2]], x = R(e[3]), y = R(e[4]);
        Render.startSummon(e[1], el, x, y, e[1] === me);
        if (e[1] === me) { UI.cinematic(el); SFX.play('summon'); }
        else { const v = this.vol(x, y); if (v > 0) SFX.play('summon', v * 0.7); }
        break;
      }
      case 'sumE': {
        const el = EL_LIST[e[2]], x = R(e[3]), y = R(e[4]);
        Render.finishSummon(e[1], el, x, y, e[5]);
        const v = e[1] === me ? 1 : this.vol(x, y);
        if (v > 0) SFX.play('el_' + el, v);
        if (e[1] === me) UI.cinematicReveal(el);
        else { const p = this.players.get(e[1]); if (p && v > 0.2) UI.toast(`${p.name} summoned a ${ELEMENTS[el].n}!`); }
        break;
      }
      case 'sumX': Render.cancelSummon(e[1]); if (e[1] === me) UI.cinematicEnd(); break;
      case 'pd': Render.petGone(e[1], EL_LIST[e[3]], R(e[4]), R(e[5]), e[2]); { const v = this.vol(R(e[4]), R(e[5])); if (v > 0) SFX.play(e[2] ? 'pick' : 'boom', v * 0.8); } break;
      case 'pa': {
        const pt = this.pets.get(e[1]); if (!pt) break;
        Render.petAttack(pt, e.slice(2));
        const v = this.vol(pt.x, pt.y); if (v > 0) SFX.play('pa_' + pt.el, v * 0.8);
        break;
      }
      case 'ps': {
        const pt = this.pets.get(e[1]); if (!pt) break;
        Render.petSpecial(pt, R(e[2]), R(e[3]));
        const v = this.vol(pt.x, pt.y); if (v > 0) SFX.play('ps_' + pt.el, v);
        break;
      }
      case 'skup': {
        // ['skup', pid, skill, value, x, y, perk]
        const x = R(e[4]), y = R(e[5]);
        if (e[1] === me) { if (this.skills) this.skills[e[2]] = e[3]; UI.skillUp(e[2], e[3], e[6]); SFX.play(e[6] || e[3] % 25 === 0 ? 'win' : 'ding', e[6] ? 0.7 : 0.35); if (e[6] || e[3] % 25 === 0) Render.levelUp(x, y); }
        else if (e[6] && this.vol(x, y) > 0) { Render.levelUp(x, y); SFX.play('mile', this.vol(x, y) * 0.6); }
        break;
      }
      case 'learn': { const x = R(e[3]), y = R(e[4]); Render.levelUp(x, y); if (e[1] === me) { SFX.play('win', 0.8); UI.learned(e[2]); } break; }
      case 'dn': UI.dmgNum(R(e[1]), R(e[2]), e[3], e[4] >= 0 ? ELEMENTS[EL_LIST[e[4]]].glow : '#ffffff'); break;
      case 'res': Render.resonance(R(e[1]), R(e[2]), EL_LIST[e[3]]); { const v = this.vol(R(e[1]), R(e[2])); if (v > 0) SFX.play('res', v); } break;
      case 'pcmd': { const pt = this.pets.get(e[1]); if (pt) Render.marker(R(e[2]), R(e[3]), ELEMENTS[pt.el].color); break; }
      case 'ab': {
        Render.abilityFx(e[1], e[2], e.slice(3));
        const x = R(e[3]), y = R(e[4]), v = e[1] === me ? 1 : this.vol(x, y);
        if (v > 0) SFX.play('ab_' + e[2], v);
        if (e[1] !== me) { const p = this.players.get(e[1]); if (p) p.castT = now; }
        break;
      }
    }
  },
});
