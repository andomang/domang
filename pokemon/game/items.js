// ============================================================
// 전투에서 지닌 도구 효과 (원작 9세대 규칙)
//   battle.js·moves.js·ability.js 의 전투 함수를 감싸서 도구 효과를 더함 (원래 코드는 그대로)
//   - 위력·데미지: 타입 강화 도구·플레이트·향로·주얼, 구애머리띠·안경, 생명의구슬, 달인의띠, 메트로놈, 전용 도구(전기구슬 등),
//     진화의휘석·돌격조끼, 반감 열매
//   - 맞은 뒤: 기합의띠·기합의머리띠, 울퉁불퉁멧, 약점보험, 풍선, 레드카드, 탈출버튼, 구근·충전지·빛이끼·눈덩이,
//     자보·나리 열매, 악키·타라프 열매, 의문열매, 왕의징표석, 조개껍질방울, 목스프레이
//   - 체력·상태 열매: 지니고 있으면 조건이 되는 순간 저절로 먹음 (예전엔 벌레먹음 등으로만 먹을 수 있었음)
//   - 턴 끝: 검은진흙, 맹독구슬·화염구슬, 끈적끈적바늘
//   - 순서·명중·급소: 구애스카프, 검은철구·교정깁스·파워 도구, 선제공격손톱·이카자열매, 느림꼬리·만복향로,
//     광각렌즈·초점렌즈·반짝가루·무사태평향로, 대파·럭키펀치, 속임수주사위
//   - 그 밖: 구애 도구 기술 고정, 하양허브·멘탈허브, 클리어참, 방진패드, 날씨 바위·그라운드코트, 연막탄
//   - 심판의뭉치·멀티어택·테크노버스터는 플레이트·메모리·카세트 타입으로. 레전드플레이트를 지닌 아르세우스는
//     심판의뭉치가 상대에게 가장 효과적인 타입이 되고 아르세우스 타입도 그 타입으로 바뀜 (레전드 아르세우스)
// ============================================================
(() => {
  const B = Battle.prototype;
  const ALL_TYPES = ['NORMAL', ...HP_TYPES, 'FAIRY'];
  const msgI = n => J.iga(n);
  const nm = it => itemName(it);

  // 효과가 나는 지닌 도구 (매직룸·금제·서투름이면 없는 것으로)
  B.heldItem = function (b) {
    if (!b || !b.mon || !b.mon.item) return null;
    if (this.field && this.field.magic) return null;
    if (b.v && b.v.embargo) return null;
    if (this.ab(b) === 'KLUTZ') return null;
    return b.mon.item;
  };
  // 쓰고 없어지는 도구 (열매·주얼·기합의띠 등)
  B.useUpItem = function (b) { this.consumeItem(b); if (this.ab(b) === 'UNBURDEN') b.v.unburden = true; };

  // ---------- 표 ----------
  const TYPE_ITEM = {
    SILKSCARF: 'NORMAL', BLACKBELT: 'FIGHTING', SHARPBEAK: 'FLYING', POISONBARB: 'POISON', SOFTSAND: 'GROUND', HARDSTONE: 'ROCK',
    SILVERPOWDER: 'BUG', SPELLTAG: 'GHOST', METALCOAT: 'STEEL', CHARCOAL: 'FIRE', MYSTICWATER: 'WATER', MIRACLESEED: 'GRASS',
    MAGNET: 'ELECTRIC', TWISTEDSPOON: 'PSYCHIC', NEVERMELTICE: 'ICE', DRAGONFANG: 'DRAGON', BLACKGLASSES: 'DARK', FAIRYFEATHER: 'FAIRY',
    SEAINCENSE: 'WATER', WAVEINCENSE: 'WATER', ODDINCENSE: 'PSYCHIC', ROCKINCENSE: 'ROCK', ROSEINCENSE: 'GRASS', BLANKPLATE: 'NORMAL',
  };
  const plateType = it => (typeof PLATE_TYPE !== 'undefined' && PLATE_TYPE[it]) || TYPE_ITEM[it] || null;
  // 전용 도구: [종(기본형) 목록, 강해지는 타입 목록] → 1.2배
  const SIG_ITEM = {
    ADAMANTORB: [['DIALGA'], ['DRAGON', 'STEEL']], ADAMANTCRYSTAL: [['DIALGA'], ['DRAGON', 'STEEL']],
    LUSTROUSORB: [['PALKIA'], ['DRAGON', 'WATER']], LUSTROUSGLOBE: [['PALKIA'], ['DRAGON', 'WATER']],
    GRISEOUSORB: [['GIRATINA'], ['DRAGON', 'GHOST']], GRISEOUSCORE: [['GIRATINA'], ['DRAGON', 'GHOST']],
    SOULDEW: [['LATIAS', 'LATIOS'], ['DRAGON', 'PSYCHIC']],
  };
  const MASKS = ['WELLSPRINGMASK', 'HEARTHFLAMEMASK', 'CORNERSTONEMASK'];
  // 반감 열매: 받는 효과가 굉장한 그 타입 기술 데미지 절반 (카리열매는 노말 기술이면 언제나)
  const RESIST_BERRY = {
    OCCABERRY: 'FIRE', PASSHOBERRY: 'WATER', WACANBERRY: 'ELECTRIC', RINDOBERRY: 'GRASS', YACHEBERRY: 'ICE', CHOPLEBERRY: 'FIGHTING',
    KEBIABERRY: 'POISON', SHUCABERRY: 'GROUND', COBABERRY: 'FLYING', PAYAPABERRY: 'PSYCHIC', TANGABERRY: 'BUG', CHARTIBERRY: 'ROCK',
    KASIBBERRY: 'GHOST', HABANBERRY: 'DRAGON', COLBURBERRY: 'DARK', BABIRIBERRY: 'STEEL', ROSELIBERRY: 'FAIRY', CHILANBERRY: 'NORMAL',
  };
  const CHOICE = ['CHOICEBAND', 'CHOICESPECS', 'CHOICESCARF'];
  const SLOW_ITEMS = ['IRONBALL', 'MACHOBRACE', 'POWERWEIGHT', 'POWERBRACER', 'POWERBELT', 'POWERLENS', 'POWERBAND', 'POWERANKLET'];
  const WEATHER_ROCK = { HEATROCK: 'SUN', DAMPROCK: 'RAIN', SMOOTHROCK: 'SAND', ICYROCK: ['HAIL', 'SNOW'] };
  const base = b => (typeof baseSp === 'function' ? baseSp(b.mon.species) : b.mon.species);
  const sp = b => b.mon.species;

  // ---------- 심판의뭉치·멀티어택·테크노버스터 ----------
  // 레전드플레이트: 상대에게 가장 효과적인 타입 (같으면 표 순서 앞쪽)
  const bestType = (bt, target) => {
    let best = 'NORMAL', bv = -1;
    for (const t of ALL_TYPES) { const e = typeEffect(t, bt.types(target)); if (e > bv) { bv = e; best = t; } }
    return best;
  };
  fx('TypeDependsOnUserPlate', {
    type: c => {
      const it = c.b.heldItem(c.u);
      if (it === 'LEGENDPLATE' && base(c.u) === 'ARCEUS') return (c.legend = bestType(c.b, c.t));
      return (typeof PLATE_TYPE !== 'undefined' && PLATE_TYPE[it]) || 'NORMAL';
    },
    // 레전드플레이트: 쏘기 전에 아르세우스가 그 타입 모습으로 바뀜 (전투가 끝나면 원래대로)
    before: async c => {
      if (!c.legend) return;
      const m = c.u.mon, key = typeof formByType === 'function' ? formByType('ARCEUS', c.legend) : null;
      if (c.b.types(c.u).length === 1 && c.b.types(c.u)[0] === c.legend) return;
      if (key && key !== m.species && SPECIES[key]) m.setForm(key);
      c.u.v.types = [c.legend]; c.u.v.addType = null;
      Audio2.se('Battle ability');
      await c.b.say(jEun(c.u.name) + ' ' + typeName(c.legend) + ' 타입이 되었다!');
    },
  });
  fx('TypeDependsOnUserMemory', { type: c => { const it = c.b.heldItem(c.u) || ''; const t = it.replace('MEMORY', ''); return /MEMORY$/.test(it) && TYPES[t] ? t : 'NORMAL'; } });
  fx('TypeDependsOnUserDrive', { type: c => { const it = c.b.heldItem(c.u); return (typeof DRIVE_FORM !== 'undefined' && DRIVE_FORM[it] && DRIVE_FORM[it][1]) || 'NORMAL'; } });

  // 폼을 정하는 도구(플레이트·메모리·카세트·가면·녹슨검 등)는 그 포켓몬에게서 빼앗거나 바꿀 수 없음
  const _locked = B.itemLocked;
  B.itemLocked = function (b) {
    if (_locked.call(this, b)) return true;
    const it = b.mon.item;
    if (it && typeof heldFormFor === 'function' && heldFormFor(base(b), it)) return true;
    if (it === 'LEGENDPLATE' && base(b) === 'ARCEUS') return true;
    return false;
  };

  // ---------- 데미지 ----------
  // 급소 도구 (대파: 파오리·창파나이트, 럭키펀치: 럭키) → 기합 상태처럼 급소 2단계
  const critItem = (bt, u) => { const it = bt.heldItem(u); return (it === 'LEEK' || it === 'STICK') && /^(FARFETCHD|SIRFETCHD)/.test(sp(u)) || it === 'LUCKYPUNCH' && /^CHANSEY/.test(sp(u)); };
  const _calc = B.calcDamage;
  B.calcDamage = function (user, target, md, f) {
    const boost = critItem(this, user) && !user.v.focus;
    if (boost) user.v.focus = true;
    const r = _calc.call(this, user, target, md, f);
    if (boost) user.v.focus = false;
    const c = this._c && this._c.u === user && this._c.t === target ? this._c : null;
    if (!c || c.fixed !== undefined || (c.fx && c.fx.dmg) || /^FixedDamage/.test(f || '')) return r;
    const ui = this.heldItem(user), ti = this.heldItem(target);
    const phys = md.c === 0, spec = md.c === 1, t = md.t, eff = c.eff !== undefined ? c.eff : typeEffect(t, this.types(target));
    let m = 1, gem = null, berry = null;
    // 공격하는 쪽
    if (ui) {
      if (plateType(ui) === t) m *= 1.2;
      const sg = SIG_ITEM[ui]; if (sg && sg[0].includes(base(user)) && sg[1].includes(t)) m *= 1.2;
      if (MASKS.includes(ui) && base(user) === 'OGERPON') m *= 1.2;
      if (ui === t + 'GEM' && !user.v.gemUsed) { m *= 1.3; gem = ui; }
      if (ui === 'MUSCLEBAND' && phys) m *= 1.1;
      if (ui === 'WISEGLASSES' && spec) m *= 1.1;
      if (ui === 'CHOICEBAND' && phys && !user.dyna) m *= 1.5;
      if (ui === 'CHOICESPECS' && spec && !user.dyna) m *= 1.5;
      if (ui === 'LIGHTBALL' && /^PIKACHU/.test(sp(user))) m *= 2;
      if (ui === 'THICKCLUB' && phys && /^(CUBONE|MAROWAK)/.test(sp(user))) m *= 2;
      if (ui === 'DEEPSEATOOTH' && spec && /^CLAMPERL/.test(sp(user))) m *= 2;
      if (ui === 'PUNCHINGGLOVE' && (md.fl || []).includes('Punching')) m *= 1.1;
      if (ui === 'EXPERTBELT' && eff > 1) m *= 1.2;
      if (ui === 'LIFEORB') m *= 1.3;
      if (ui === 'METRONOME' && user.v.metroN > 0) m *= 1 + 0.2 * Math.min(5, user.v.metroN);
    }
    // 맞는 쪽 (틀깨기 특성이면 무시하지 않음: 도구는 특성이 아님)
    if (ti) {
      if (ti === 'EVIOLITE' && ((SPECIES[sp(target)] || {}).evo || []).length) m /= 1.5;
      if (ti === 'ASSAULTVEST' && spec) m /= 1.5;
      if (ti === 'DEEPSEASCALE' && spec && /^CLAMPERL/.test(sp(target))) m /= 2;
      if (ti === 'METALPOWDER' && phys && /^DITTO/.test(sp(target)) && !target.v.transformed) m /= 2;
      const rb = RESIST_BERRY[ti];
      if (rb === t && (eff > 1 || t === 'NORMAL') && this.canEatBerry(target)) { m *= this.ab(target) === 'RIPEN' ? 0.25 : 0.5; berry = ti; }
    }
    if (m !== 1) r.dmg = Math.max(1, Math.floor(r.dmg * m));
    // 실제로 맞을 때(damage) 주얼·반감 열매를 씀
    this._hitCalc = { u: user, t: target, gem, berry };
    return r;
  };

  // 나무열매를 먹을 수 있는지 (긴장감·혼연일체 상대가 있으면 못 먹음)
  B.canEatBerry = function (b) {
    const o = this.foeOf(b);
    if (o && !o.mon.fainted && ['UNNERVE', 'ASONECHILLINGNEIGH', 'ASONEGRIMNEIGH'].includes(this.ab(o))) return false;
    return this.isBerry(this.heldItem(b));
  };

  const _damage = B.damage;
  B.damage = async function (b, dmg, eff = 1) {
    const L = this._hitCalc;
    let hold = null;
    if (L && L.t === b) {
      this._hitCalc = null;
      if (L.gem && L.u.mon.item === L.gem) { this.useUpItem(L.u); L.u.v.gemUsed = true; await this.say(nm(L.gem) + msgI(nm(L.gem)).slice(nm(L.gem).length) + ' ' + L.u.name + '의 기술 위력을 올렸다!'); }
      if (L.berry && b.mon.item === L.berry) { this.useUpItem(b); b.mon._ateBerry = true; await this.say(nm(L.berry) + msgI(nm(L.berry)).slice(nm(L.berry).length) + ' ' + b.name + '에게 오는 데미지를 줄였다!'); }
      // 기합의띠(체력 가득일 때)·기합의머리띠(10%): 쓰러질 공격을 1 남기고 버팀
      const it = this.heldItem(b);
      if (dmg >= b.mon.hp && b.mon.hp > 1 && !b.v.endure) {
        if (it === 'FOCUSSASH' && b.mon.hp >= b.mon.maxhp) { dmg = b.mon.hp - 1; hold = 'sash'; }
        else if (it === 'FOCUSBAND' && chance(0.1)) { dmg = b.mon.hp - 1; hold = 'band'; }
      }
    }
    const d = await _damage.call(this, b, dmg, eff);
    if (hold) {
      const it = b.mon.item;
      if (hold === 'sash') this.useUpItem(b);
      await this.say(jEun(b.name) + ' ' + nm(it) + '로 버텼다!');
    }
    if (!b.mon.fainted) await this.hpBerry(b);
    return d;
  };

  // ---------- 체력 열매 (체력이 줄면 저절로) ----------
  const HALF_HEAL = ['ORANBERRY', 'SITRUSBERRY', 'BERRYJUICE'];
  const QUARTER_HEAL = ['FIGYBERRY', 'WIKIBERRY', 'MAGOBERRY', 'AGUAVBERRY', 'IAPAPABERRY'];
  const PINCH_STAT = { LIECHIBERRY: 'atk', GANLONBERRY: 'def', PETAYABERRY: 'spa', APICOTBERRY: 'spd', SALACBERRY: 'spe' };
  B.hpBerry = async function (b) {
    const it = this.heldItem(b), m = b.mon; if (!it || m.fainted) return;
    const isB = this.isBerry(it);
    if (isB && !this.canEatBerry(b)) return;
    const q = this.ab(b) === 'GLUTTONY' ? 2 : 4;   // 먹보: 1/4 열매를 1/2 에서
    const eat = async () => { this.useUpItem(b); await this.say(jEun(b.name) + ' ' + nm(it) + J.eulreul(nm(it)).slice(nm(it).length) + ' 먹었다!'); };
    if (HALF_HEAL.includes(it) && m.hp <= m.maxhp / 2 && !b.v.healBlock) { if (isB) await eat(); else this.useUpItem(b); await this.eatBerry(b, it); return; }
    if (QUARTER_HEAL.includes(it) && m.hp <= m.maxhp / q && !b.v.healBlock) { await eat(); await this.eatBerry(b, it); return; }
    if (m.hp > m.maxhp / q) return;
    if (PINCH_STAT[it] && b.st[PINCH_STAT[it]] < 6) { await eat(); await this.changeStages(b, [PINCH_STAT[it]], this.ab(b) === 'RIPEN' ? 2 : 1); return; }
    if (it === 'STARFBERRY') { const ks = ['atk', 'def', 'spa', 'spd', 'spe'].filter(k => b.st[k] < 6); if (ks.length) { await eat(); await this.changeStages(b, [pick(ks)], 2); } return; }
    if (it === 'LANSATBERRY' && !b.v.focus) { await eat(); b.v.focus = true; await this.say(jEun(b.name) + ' 의욕이 넘친다!'); return; }
    if (it === 'MICLEBERRY' && !b.v.micle) { await eat(); b.v.micle = true; await this.say(b.name + '의 다음 기술이 맞기 쉬워졌다!'); return; }
  };
  // 상태 열매 (상태 이상·혼란이 되면 저절로)
  const STATUS_BERRY = { CHERIBERRY: ['PAR'], CHESTOBERRY: ['SLP'], PECHABERRY: ['PSN', 'TOX'], RAWSTBERRY: ['BRN'], ASPEARBERRY: ['FRZ'], LUMBERRY: ['PAR', 'SLP', 'PSN', 'TOX', 'BRN', 'FRZ', 'CONFUSE'], PERSIMBERRY: ['CONFUSE'] };
  B.statusBerry = async function (b) {
    const it = this.heldItem(b), m = b.mon; if (!it || m.fainted) return;
    const list = STATUS_BERRY[it];
    if (!list || !this.canEatBerry(b)) return;
    if (!(list.includes(m.status) || (b.v.confuse > 0 && list.includes('CONFUSE')))) return;
    this.useUpItem(b);
    await this.say(jEun(b.name) + ' ' + nm(it) + J.eulreul(nm(it)).slice(nm(it).length) + ' 먹었다!');
    if (list.includes(m.status)) { m.status = null; b.v.toxic = 0; b.v.nightmare = false; await this.say(m.name + '의 상태 이상이 나았다!'); }
    if (b.v.confuse > 0 && list.includes('CONFUSE')) { b.v.confuse = 0; await this.say(m.name + '의 혼란이 풀렸다!'); }
  };
  // 멘탈허브: 헤롱헤롱·도발·앙코르·트집·사슬묶기·회복봉인을 풂
  B.mentalHerb = async function (b) {
    if (!b || b.mon.fainted || this.heldItem(b) !== 'MENTALHERB') return;
    const v = b.v; if (!(v.attract || v.taunt || v.encore || v.torment || v.disabled || v.healBlock)) return;
    this.useUpItem(b);
    v.attract = null; v.taunt = 0; v.encore = null; v.torment = false; v.disabled = null; v.disabledT = 0; v.healBlock = 0;
    await this.say(jEun(b.name) + ' 멘탈허브로 원래대로 돌아왔다!');
  };
  const _inflict = B.inflict;
  B.inflict = async function (b, st, fromStatusMove) {
    const ok = await _inflict.call(this, b, st, fromStatusMove);
    if (ok) { if (st === 'ATTRACT') await this.mentalHerb(b); else if (st !== 'FLINCH') await this.statusBerry(b); }
    return ok;
  };

  // ---------- 능력 변화: 클리어참·하양허브 ----------
  const _stages = B.changeStages;
  B.changeStages = async function (b, stats, n, silentFail) {
    if (n < 0 && this._actor && this._actor !== b && this.heldItem(b) === 'CLEARAMULET') {
      if (!silentFail) await this.say(b.name + '의 클리어참 효과로 능력이 떨어지지 않는다!');
      return false;
    }
    const any = await _stages.call(this, b, stats, n, silentFail);
    if (any && this.heldItem(b) === 'WHITEHERB' && STAGE_KEYS.some(k => b.st[k] < 0)) {
      STAGE_KEYS.forEach(k => { if (b.st[k] < 0) b.st[k] = 0; });
      this.useUpItem(b);
      await this.say(jEun(b.name) + ' 하양허브로 떨어진 능력이 원래대로 돌아왔다!');
    }
    return any;
  };

  // ---------- 맞힌 뒤 ----------
  const _after = B.afterDamage;
  B.afterDamage = async function (user, target, md, f, dealt) {
    const c = this._c && this._c.u === user ? this._c : null;
    const subHit = !!(c && c.subHit), eff = c && c.eff !== undefined ? c.eff : 1;
    const contact = (md.fl || []).includes('Contact') && this.heldItem(user) !== 'PROTECTIVEPADS';
    const hadBalloon = this.heldItem(target) === 'AIRBALLOON';
    await _after.call(this, user, target, md, f, dealt);
    if (this.result || !(dealt > 0)) return;
    const ui = this.heldItem(user), ti = this.heldItem(target);
    // 맞은 쪽 도구 (대타가 맞았으면 없음)
    if (!subHit) {
      if (hadBalloon && target.mon.item === 'AIRBALLOON') { this.useUpItem(target); await this.say(target.name + '의 풍선이 터졌다!'); }
      if (ti === 'ROCKYHELMET' && contact && !user.mon.fainted && this.ab(user) !== 'MAGICGUARD') { await this.say(jEun(user.name) + ' 울퉁불퉁멧으로 데미지를 입었다!'); await this.damage(user, Math.max(1, Math.floor(user.mon.maxhp / 6))); }
      if (this.isBerry(ti) && this.canEatBerry(target) && !user.mon.fainted && ((ti === 'JABOCABERRY' && md.c === 0) || (ti === 'ROWAPBERRY' && md.c === 1)) && this.ab(user) !== 'MAGICGUARD') {
        this.useUpItem(target); await this.say(jEun(target.name) + ' ' + nm(ti) + J.eulreul(nm(ti)).slice(nm(ti).length) + ' 먹었다!');
        await this.say(jEun(user.name) + ' 데미지를 입었다!'); await this.damage(user, Math.max(1, Math.floor(user.mon.maxhp / 8)));
      }
      if (!target.mon.fainted) {
        if (ti === 'WEAKNESSPOLICY' && eff > 1) { this.useUpItem(target); await this.say(target.name + '의 약점보험이 발동했다!'); await this.changeStages(target, ['atk', 'spa'], 2, true); }
        const boost = { ABSORBBULB: ['WATER', 'spa'], CELLBATTERY: ['ELECTRIC', 'atk'], LUMINOUSMOSS: ['WATER', 'spd'], SNOWBALL: ['ICE', 'atk'] }[ti];
        if (boost && md.t === boost[0]) { this.useUpItem(target); await this.say(target.name + '의 ' + nm(ti) + J.iga(nm(ti)).slice(nm(ti).length) + ' 반응했다!'); await this.changeStages(target, [boost[1]], 1, true); }
        if (((ti === 'KEEBERRY' && md.c === 0) || (ti === 'MARANGABERRY' && md.c === 1)) && this.canEatBerry(target)) { this.useUpItem(target); await this.say(jEun(target.name) + ' ' + nm(ti) + J.eulreul(nm(ti)).slice(nm(ti).length) + ' 먹었다!'); await this.changeStages(target, [ti === 'KEEBERRY' ? 'def' : 'spd'], 1); }
        if (ti === 'ENIGMABERRY' && eff > 1 && this.canEatBerry(target) && !target.v.healBlock) { this.useUpItem(target); await this.say(jEun(target.name) + ' 의문열매를 먹었다!'); await this.heal(target, Math.floor(target.mon.maxhp / 4)); }
      }
    }
    // 공격한 쪽 도구
    if (!user.mon.fainted) {
      if (ui === 'LIFEORB' && this.ab(user) !== 'MAGICGUARD' && !(this.ab(user) === 'SHEERFORCE' && md.ec > 0)) { await this.damage(user, Math.max(1, Math.floor(user.mon.maxhp / 10))); await this.say(jEun(user.name) + ' 생명의구슬 때문에 체력이 줄었다!'); }
      if (ui === 'SHELLBELL' && !user.v.healBlock && user.mon.hp < user.mon.maxhp) { if (await this.heal(user, Math.max(1, Math.floor(dealt / 8)))) await this.say(jEun(user.name) + ' 조개껍질방울로 체력을 조금 회복했다!'); }
      if (ui === 'THROATSPRAY' && (md.fl || []).includes('Sound') && user.st.spa < 6) { this.useUpItem(user); await this.say(user.name + '의 목스프레이가 발동했다!'); await this.changeStages(user, ['spa'], 1, true); }
    }
    // 왕의징표석·예리한이빨: 10% 풀죽음 (원래 풀죽게 하는 기술은 제외, 먼저 움직였을 때만)
    if ((ui === 'KINGSROCK' || ui === 'RAZORFANG') && !subHit && !target.mon.fainted && !/Flinch/.test(f || '') && this.movedFirst(user) && chance(this.ab(user) === 'SERENEGRACE' ? 0.2 : 0.1)) target.v.flinch = true;
    // 레드카드: 공격한 상대를 끌어냄 / 탈출버튼: 맞은 포켓몬이 교체 (맞은 쪽이 버텼을 때)
    if (!subHit && !target.mon.fainted && !this.result) {
      if (ti === 'REDCARD' && !user.mon.fainted) { this.useUpItem(target); await this.say(jEun(target.name) + ' ' + user.name + '에게 레드카드를 내밀었다!'); await this.forceSwitch(user); }
      else if (ti === 'EJECTBUTTON' && this.benchOf(this.sideOf(target)).length && !(this.sideOf(target) === 'f' && this.wild)) { this.useUpItem(target); await this.say(jEun(target.name) + ' 탈출버튼으로 돌아온다!'); await this.pivot(target); }
    }
  };

  // 방진패드: 접촉해도 상대 특성(까칠한피부·정전기 등)이 발동하지 않음
  const _contact = B.abContact;
  B.abContact = async function (user, target, md) { if (this.heldItem(user) === 'PROTECTIVEPADS') return; return _contact.call(this, user, target, md); };

  // ---------- 턴 끝 ----------
  const _end = B.endOfTurn;
  B.endOfTurn = async function () {
    await _end.call(this);
    for (const side of ['p', 'f']) {
      const b = this[side]; if (!b || b.mon.fainted || this.result) continue;
      const it = this.heldItem(b), m = b.mon, guard = this.ab(b) === 'MAGICGUARD';
      if (it === 'BLACKSLUDGE') {
        if (this.types(b).includes('POISON')) { if (m.hp < m.maxhp && !b.v.healBlock && await this.heal(b, Math.max(1, Math.floor(m.maxhp / 16)))) await this.say(jEun(b.name) + ' 검은진흙으로 조금 회복했다.'); }
        else if (!guard) { await this.say(jEun(b.name) + ' 검은진흙으로 데미지를 입었다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 8))); }
      }
      if (it === 'STICKYBARB' && !guard && !m.fainted) { await this.say(jEun(b.name) + ' 끈적끈적바늘로 데미지를 입었다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 8))); }
      if ((it === 'TOXICORB' || it === 'FLAMEORB') && !m.fainted && !m.status) {
        const sv = this._actor; this._actor = null;
        await this.inflict(b, it === 'TOXICORB' ? 'TOX' : 'BRN');
        this._actor = sv;
      }
      await this.mentalHerb(b);
    }
  };

  // ---------- 순서 ----------
  const _speed = B.effSpeed;
  B.effSpeed = function (b) {
    let s = _speed.call(this, b);
    const it = this.heldItem(b);
    if (it === 'CHOICESCARF' && !b.dyna) s *= 1.5;
    if (SLOW_ITEMS.includes(it)) s *= 0.5;
    if (it === 'QUICKPOWDER' && /^DITTO/.test(sp(b)) && !b.v.transformed) s *= 2;
    // 선제공격손톱·이카자열매가 발동한 턴은 같은 우선도 안에서 먼저, 느림꼬리·만복향로는 나중 (트릭룸이면 반대로 뒤집히므로 미리 반대로)
    const tr = this.field && this.field.trickRoom;
    if (b.v.qc === this.turnNo) return tr ? 0.0001 : 1e9;
    if (it === 'LAGGINGTAIL' || it === 'FULLINCENSE') return tr ? 1e9 : s * 0.000001;
    return s;
  };
  const _doTurn = B.doTurn;
  B.doTurn = async function (pAct) {
    for (const side of ['p', 'f']) {
      const b = this[side]; if (!b || b.mon.fainted) continue;
      const it = this.heldItem(b);
      if (it === 'QUICKCLAW' && chance(0.2)) { b.v.qc = this.turnNo + 1; await this.say(jEun(b.name) + ' 선제공격손톱으로 행동이 빨라졌다!'); }
      else if (it === 'CUSTAPBERRY' && b.mon.hp <= b.mon.maxhp / (this.ab(b) === 'GLUTTONY' ? 2 : 4) && this.canEatBerry(b)) { this.useUpItem(b); b.v.qc = this.turnNo + 1; await this.say(jEun(b.name) + ' 이카자열매로 행동이 빨라졌다!'); }
    }
    return _doTurn.call(this, pAct);
  };
  // 속임수주사위: 연속기가 4~5번
  const _hits = B.multiHits;
  B.multiHits = function (u) { const n = _hits.call(this, u); return this.heldItem(u) === 'LOADEDDICE' && n < 4 ? 4 + rand(2) : n; };

  // ---------- 명중 ----------
  const _acc = B.accRoll;
  B.accRoll = function (c) {
    const { u, t, md } = c;
    if (c.fx.ohko || c.fx.acc || !(md.a > 0) || md.a === Infinity) return _acc.call(this, c);
    let m = 1;
    const ui = this.heldItem(u), ti = this.heldItem(t);
    if (ui === 'WIDELENS') m *= 1.1;
    if (ui === 'ZOOMLENS' && t.tt && t.tt.acted) m *= 1.2;
    if (u.v.micle) { m *= 1.2; u.v.micle = false; }
    if (ti === 'BRIGHTPOWDER' || ti === 'LAXINCENSE') m *= 0.9;
    if (m === 1) return _acc.call(this, c);
    const a = md.a; md.a = a * m;
    try { return _acc.call(this, c); } finally { md.a = a; }
  };

  // ---------- 기술 사용: 구애 고정·메트로놈 ----------
  const _select = B.selectBlock;
  B.selectBlock = function (b, id, runtime) {
    const it = this.heldItem(b);
    if (b.v.choice && (!CHOICE.includes(it) || b.dyna)) b.v.choice = null;   // 도구를 잃었거나 다이맥스면 풀림
    if (b.v.choice && id !== b.v.choice && id !== 'STRUGGLE' && b.mon.knows(b.v.choice)) return nm(it) + ' 때문에 ' + moveName(b.v.choice) + '밖에 쓸 수 없다!';
    return _select.call(this, b, id, runtime);
  };
  const _use = B.useMove;
  B.useMove = async function (user, target, moveId, slot, opt = {}) {
    if (!opt.called) {
      user.v.metroN = user.v.metroLast === moveId ? (user.v.metroN || 0) + 1 : 0;
      user.v.metroLast = moveId;
    }
    this._hitCalc = null;
    try { await _use.call(this, user, target, moveId, slot, opt); }
    finally { this._hitCalc = null; }
    if (!opt.called && moveId !== 'STRUGGLE' && CHOICE.includes(this.heldItem(user)) && !user.dyna && !user.v.choice && user.v.lastMove === moveId) user.v.choice = moveId;
    if (user.v.lastFailed) user.v.metroN = 0;
    for (const b of [user, target]) if (b && b.mon && !b.mon.fainted) await this.mentalHerb(b);
  };

  // ---------- 날씨·필드 시간 ----------
  const _weather = B.setWeather;
  B.setWeather = async function (w, turns = 5) {
    const by = this._wxBy || this._actor, it = by && this.heldItem(by), r = it && WEATHER_ROCK[it];
    if (turns === 5 && r && [].concat(r).includes(w)) turns = 8;
    return _weather.call(this, w, turns);
  };
  const _terrain = B.setTerrain;
  B.setTerrain = async function (t) {
    const ok = await _terrain.call(this, t);
    const by = this._wxBy || this._actor;
    if (ok && by && this.heldItem(by) === 'TERRAINEXTENDER') this.field.terrainT = 8;
    return ok;
  };
  const _abEntry = B.abilityEntry;
  B.abilityEntry = async function (side) {
    const sv = this._wxBy; this._wxBy = this[side];
    try { await _abEntry.call(this, side); } finally { this._wxBy = sv; }
    const b = this[side];
    if (b && !b.mon.fainted && this.heldItem(b) === 'AIRBALLOON') await this.say(jEun(b.name) + ' 풍선으로 떠 있다!');
    if (b && !b.mon.fainted) { await this.hpBerry(b); await this.statusBerry(b); }
  };

  // ---------- 연막탄: 야생 전투에서 반드시 도망 ----------
  const _run = B.tryRun;
  B.tryRun = async function () {
    if (this.p && this.heldItem(this.p) === 'SMOKEBALL') {
      this.runAttempts++;
      Audio2.se('Battle flee');
      await this.say('연막탄을 써서 무사히 도망쳤다!');
      this.result = 'run';
      return true;
    }
    return _run.call(this);
  };
})();
