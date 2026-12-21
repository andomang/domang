// ============================================================
// battle.js - 턴제 배틀 (야생/트레이너), 포획, 경험치, 기술 효과
// ============================================================
'use strict';

const STAGE_KEYS = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'];
const STAGE_NAMES = { atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드', acc: '명중률', eva: '회피율' };
const STAT_TOKEN = { Attack: ['atk'], Atk: ['atk'], Defense: ['def'], Def: ['def'], SpAtk: ['spa'], SpDef: ['spd'], Speed: ['spe'], Spd: ['spe'], Accuracy: ['acc'], Acc: ['acc'], Evasion: ['eva'], Eva: ['eva'], MainStats: ['atk', 'def', 'spa', 'spd', 'spe'] };
const BALL_MOD = { POKEBALL: 1, GREATBALL: 1.5, ULTRABALL: 2, MASTERBALL: 255, PREMIERBALL: 1, NETBALL: 1, DUSKBALL: 1.5, QUICKBALL: 2, LUXURYBALL: 1, HEALBALL: 1 };
const ANIM_BY_TYPE = {
  NORMAL: '003-Attack01', FIGHTING: '004-Attack02', FIRE: '015-Fire01', ICE: '016-Ice01', ELECTRIC: '017-Thunder01',
  WATER: '018-Water01', DARK: '022-Darkness01', GHOST: '022-Darkness01', POISON: '022-Darkness01', PSYCHIC: '023-Burst01',
  DRAGON: '023-Burst01', FAIRY: '023-Burst01', GRASS: '003-Attack01', BUG: '003-Attack01', ROCK: '030-Explosion01',
  GROUND: '030-Explosion01', STEEL: '007-Weapon02', FLYING: '008-Weapon03', STELLAR: '023-Burst01'
};

function typeEffect(atkType, defTypes) {
  let m = 1;
  if (atkType === 'TYPELESS') return 1;
  for (const d of defTypes) {
    const t = TYPES[d]; if (!t) continue;
    if (t.i.includes(atkType)) return 0;
    if (t.w.includes(atkType)) m *= 2;
    if (t.r.includes(atkType)) m *= 0.5;
  }
  return m;
}
function stageMul(s) { return s >= 0 ? (2 + s) / 2 : 2 / (2 - s); }
function accStageMul(s) { return s >= 0 ? (3 + s) / 3 : 3 / (3 - s); }

// 발버둥: PP가 모두 떨어졌을 때 쓰는 기술. gamedata 에 없어서 예전엔 쓰는 순간 오류로 전투가 멈췄음
//   원작(6세대~): 타입 없음(어느 타입에도 보통 효과, 고스트도 맞음) · 위력 50 · 반드시 맞음 · 최대 HP의 1/4 반동
if (typeof MOVES !== 'undefined' && !MOVES.STRUGGLE) MOVES.STRUGGLE = { name: '발버둥', t: 'TYPELESS', c: 0, p: 50, a: 0, pp: 1, tg: 'NearOther', pr: 0, f: 'Struggle', ec: 0, fl: ['Contact'], d: '다른 기술을 쓸 수 없을 때 필사적으로 발버둥 친다. 자신도 데미지를 입는다.' };
// 가루·포자 기술: 원작(6세대~) 풀 타입·방진(OVERCOAT)에게는 효과 없음 (gamedata 에 가루 표시가 없어 목록으로)
const POWDER_MOVES = ['SLEEPPOWDER', 'STUNSPORE', 'POISONPOWDER', 'SPORE', 'COTTONSPORE', 'RAGEPOWDER', 'MAGICPOWDER', 'POWDER'];
// 얼어 있어도 쓰면 스스로 녹는 기술 (원작: 불꽃 타입이라고 다 녹지 않음)
const THAW_MOVES = ['FLAMEWHEEL', 'SACREDFIRE', 'FLAREBLITZ', 'SCALD', 'STEAMERUPTION', 'FUSIONFLARE', 'PYROBALL', 'BURNUP', 'SCORCHINGSANDS', 'MATCHAGOTCHA'];

class Battler {
  constructor(mon, side) { this.mon = mon; this.side = side; this.reset(); }
  // 교체·기절하면 능력 변화와 휘발 상태를 지움 (변신·흉내내기로 바뀐 기술은 원래대로: moves.js restore)
  reset() { if (this.v && this.restore) this.restore(); this.st = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }; this.v = {}; this.tt = {}; }
  get name() { return this.side === 'foe' ? (this.isWild ? '야생 ' : '상대 ') + this.mon.name : this.mon.name; }
  speed() {
    // 파워트릭·스피드스왑 등으로 덮어쓴 값(v.statOv)이 있으면 그걸 씀
    const base = this.v.statOv && this.v.statOv[5] !== undefined ? this.v.statOv[5] : this.mon.stats[5];
    let s = base * stageMul(this.st.spe);
    if (this.mon.status === 'PAR') s *= 0.5;
    return s;
  }
}

class Battle {
  constructor(o) {
    this.o = o;
    this.wild = o.type === 'wild';
    this.trainer = o.trainer || null;
    this.foeParty = o.foe;
    this.bg = o.bg || 'field';
    this.tick = 0;
    this.msgText = ''; this.msgShown = 0;
    this.p = null; this.f = null;
    this.sprites = { p: { x: 0, y: 0, alpha: 1, scale: 1, visible: false, flash: false }, f: { x: 0, y: 0, alpha: 1, scale: 1, visible: false, flash: false } };
    this.disp = { p: { hp: 0, exp: 0 }, f: { hp: 0 } };
    this.trainerSlide = { p: 0, f: 0, showP: true, showF: !this.wild, pFrame: 0 };
    this.boxes = { p: false, f: false };
    this.anim = null; this.ball = null;
    this.participants = new Set();
    this.runAttempts = 0;
    this.screens = { p: { reflect: 0, light: 0 }, f: { reflect: 0, light: 0 } };   // 벽은 그 편에 5턴 (교체해도 남음)
    this.result = null;
    this.evolveQueue = [];
    this.moneyGain = 0;
    this.leaderPotion = this.trainer && this.trainer.leader ? 1 : 0;
    this.intro = 0;
    this.gimmickInit();
    this.moveStateInit();   // 필드·편 상태·턴 번호 (moves.js)
  }
  // ---------- 그리기 ----------
  update() { this.tick++; if (this.quakeT > 0) this.quakeT--; }
  draw(ctx) {
    const t = this.tick;
    // 화면 흔들림 (강한 공격이 맞을 때, moveanim.js): 전투 장면만 흔들고 HP 칸은 그대로
    ctx.save();
    if (this.quakeT > 0) { const k = this.quakeP * this.quakeT / this.quakeL; ctx.translate(Math.round((Math.random() * 2 - 1) * k), Math.round((Math.random() * 2 - 1) * k * 0.6)); }
    drawImg(ctx, 'Graphics/Battlebacks/' + this.bg + '_bg.png', 0, 0) || (ctx.fillStyle = '#8cc8f0', ctx.fillRect(0, 0, 512, 288));
    if (this.o.raid === 'dyna') { ctx.fillStyle = 'rgba(200,0,60,' + (0.12 + 0.06 * Math.sin(t / 15)) + ')'; ctx.fillRect(0, 0, 512, 288); }
    if (this.o.legend) { ctx.fillStyle = 'rgba(40,0,80,0.18)'; ctx.fillRect(0, 0, 512, 288); }
    // 바닥 그림자(베이스)
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(384, 176, 92, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(128, 300, 120, 24, 0, 0, Math.PI * 2); ctx.fill();
    this.drawAnimLayer(ctx, 0);   // 기술 연출: 포켓몬 뒤 (배경 그림 등)
    // 상대 포켓몬
    const fs = this.sprites.f;
    if (this.f && fs.visible) {
      drawMonSprite(ctx, 'Front', this.f.mon.species, this.f.mon.shiny, 384 + fs.x, 182 + fs.y + (fs.scale > 1.2 ? 28 : 0), 2 * fs.scale, t, { ground: !this.floats(this.f.mon), alpha: fs.alpha, flash: fs.flash, glow: fs.glow, bright: fs.bright, sizeMul: this.sizeMul(this.f.mon, 'Front', 2 * fs.scale, 210) });   // 다이맥스: 키 210 까지, 발을 28 내려서(기준선 210) 머리가 화면 위로 안 잘리게
    }
    // 상대 트레이너
    if (this.trainerSlide.showF && this.trainer) {
      const p = 'Graphics/Trainers/' + this.trainer.sprite + '.png';
      const im = img(p);
      if (im) { const fw = im.height; ctx.drawImage(im, 0, 0, fw, fw, 384 - fw / 2 + this.trainerSlide.f, 182 - fw - 8, fw, fw); }
    }
    // 내 포켓몬
    const ps = this.sprites.p;
    if (this.p && ps.visible) {
      drawMonSprite(ctx, 'Back', this.p.mon.species, this.p.mon.shiny, 128 + ps.x, 312 + ps.y, 2.6 * ps.scale, t, { ground: !this.floats(this.p.mon), alpha: ps.alpha, flash: ps.flash, glow: ps.glow, bright: ps.bright, sizeMul: this.sizeMul(this.p.mon, 'Back', 2.6 * ps.scale, ps.scale > 1.2 ? 270 : 250) });
    }
    // 내 트레이너 뒷모습
    if (this.trainerSlide.showP) {
      const p = 'Graphics/Trainers/' + (Player.gender === 'F' ? 'POKEMONTRAINER_May_back' : 'POKEMONTRAINER_Brendan_back') + '.png';
      const im = img(p);
      if (im) { const fw = im.height, n = Math.floor(im.width / fw); ctx.drawImage(im, (this.trainerSlide.pFrame % n) * fw, 0, fw, fw, 128 - fw / 2 + this.trainerSlide.p, 288 - fw + 8, fw, fw); }
    }
    // 몬스터볼 연출
    if (this.ball) {
      const b = this.ball;
      drawImg(ctx, 'Graphics/Items/' + b.item + '.png', 0, 0, 48, 48, b.x - 16, b.y - 16, 32, 32);
    }
    // 기술 애니메이션
    if (this.anim) {
      const a = this.anim; const im = img('Graphics/Animations/' + a.sheet + '.png');
      if (im) {
        const cols = Math.max(1, Math.floor(im.width / 192)), rows = Math.max(1, Math.floor(im.height / 192));
        const n = cols * rows, f = Math.floor(a.t / 3);
        if (f < n) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9;
          ctx.drawImage(im, (f % cols) * 192, Math.floor(f / cols) * 192, 192, 192, a.x - 96, a.y - 96, 192, 192);
          ctx.restore();
        }
      }
    }
    this.drawAnimLayer(ctx, 1);   // 기술 연출: 포켓몬 앞
    this.drawWeather(ctx);
    ctx.restore();
    // 데이터 박스
    if (this.boxes.f && this.f) this.drawFoeBox(ctx);
    if (this.boxes.p && this.p) this.drawPlayerBox(ctx);
    // 메시지창
    drawImg(ctx, 'Graphics/UI/Battle/overlay_message.png', 0, 288);
    if (this.msgText) {
      const lines = wrapText(ctx, this.msgText.slice(0, this.msgShown), 452, 24);
      lines.slice(-2).forEach((l, i) => text(ctx, l, 32, 306 + i * 32, { size: 24, color: '#505058', shadow: '#d0d0c8' }));
    }
    // 상대 파티 볼 표시(트레이너전)
    if (this.trainer && this.showLineup) {
      this.foeParty.forEach((m, i) => drawImg(ctx, 'Graphics/UI/Battle/icon_ball' + (m.fainted ? '_faint' : (m.status ? '_status' : '')) + (m.status && !m.fainted ? '.PNG' : '.png'), 0, 0, 30, 30, 20 + i * 30, 100, 30, 30));
    }
  }
  // 원래 떠 있는 포켓몬 (특성 부유): 그림의 아래 여백을 그대로 둬서 공중에 뜬 모습 유지
  floats(mon) { const d = SPECIES[mon.species] || {}; return (d.ab || []).concat(d.hab || []).includes('LEVITATE'); }
  sizeMul(mon, kind, sc = 2, cap = 210) {
    const p = monSpritePath(kind, mon.species, mon.shiny); const im = p && img(p);
    if (!im) return 1;
    return im.height * sc > cap ? cap / (im.height * sc) : 1;
  }
  drawHpBar(ctx, x, y, w, hp, max) {
    const r = clamp(hp / max, 0, 1);
    const row = r > 0.5 ? 0 : (r > 0.2 ? 1 : 2);
    const im = img('Graphics/UI/Battle/overlay_hp.png');
    const fw = Math.min(w, Math.ceil(w * r));
    if (im && fw > 0) ctx.drawImage(im, 0, row * 6, Math.min(im.width, fw), 6, x, y, fw, 6);
  }
  // 이름·성별·레벨 한 줄: 레벨은 오른쪽 끝(right)에 맞추고, 이름은 남는 폭에 맞춰 자동 축소
  drawNameRow(ctx, m, left, right, y) {
    const lv = 'Lv' + m.level;
    const lvW = textW(ctx, lv, 19);
    // 그림자(+2px)까지 상자 안에 들어가도록 2px 여유
    text(ctx, lv, right - 2, y + 1, { size: 19, align: 'right', color: '#404040', shadow: '#d8d8d0' });
    const genderW = m.gender !== 'N' ? 20 : 0;
    const nameMax = Math.max(40, right - lvW - 10 - genderW - left);
    const nw = textFit(ctx, m.name, left, y, nameMax, { size: 22, color: '#404040', shadow: '#d8d8d0' });
    if (m.gender !== 'N') text(ctx, m.gender === 'M' ? '♂' : '♀', left + nw + 3, y, { size: 20, color: m.gender === 'M' ? '#3070f0' : '#f05050', shadow: null });
  }
  drawFoeBox(ctx) {
    const m = this.f.mon, bx = -4, by = 40;
    drawImg(ctx, 'Graphics/UI/Battle/databox_normal_foe.png', bx, by);
    // 상대 상자는 오른쪽 위가 비스듬히 잘린 모양이라 흰 영역이 약 232px에서 끝남
    this.drawNameRow(ctx, m, bx + 22, bx + 228, by + 8);
    drawStatusIcon(ctx, m.status, bx + 24, by + 36);
    this.drawHpBar(ctx, bx + 118, by + 40, 96, this.disp.f.hp, m.maxhp);
    if (this.wild && Player.caught[baseOf(m.species)]) drawImg(ctx, 'Graphics/UI/Battle/icon_own.png', bx + 6, by + 36);
    this.drawMarks(ctx, this.f, bx + 196, by + 34);
    this.drawSideTurns(ctx, 'f', 8, by + 70);
  }
  drawPlayerBox(ctx) {
    const m = this.p.mon, bx = 252, by = 198;
    drawImg(ctx, 'Graphics/UI/Battle/databox_normal.png', bx, by);
    this.drawNameRow(ctx, m, bx + 42, bx + 250, by + 8);
    drawStatusIcon(ctx, m.status, bx + 42, by + 37);
    this.drawHpBar(ctx, bx + 136, by + 40, 96, this.disp.p.hp, m.maxhp);
    textFit(ctx, Math.ceil(this.disp.p.hp) + '/' + m.maxhp, bx + 150, by + 50, 82, { size: 19, color: '#404040', shadow: '#d8d8d0' });
    const im = img('Graphics/UI/Battle/overlay_exp.png');
    if (im) ctx.drawImage(im, 0, 0, im.width, im.height, bx + 40, by + 74, Math.floor(192 * clamp(this.disp.p.exp, 0, 1)), 4);
    this.drawMarks(ctx, this.p, bx + 2, by + 34);
    this.drawSideTurns(ctx, 'p', bx + 40, by - 24);
  }
  // 그 편의 벽·순풍 남은 턴 (제보: 리플렉터가 언제 사라지는지 알 수 없음). 작은 꼬리표로 "리플렉터 3"
  drawSideTurns(ctx, side, x, y) {
    const sc = this.screens && this.screens[side], sf = this.sf && this.sf[side];
    const L = [];
    if (sc) for (const [k, nm] of [['reflect', '리플렉터'], ['light', '빛의장막'], ['veil', '오로라베일']]) if (sc[k] > 0) L.push(nm + ' ' + sc[k]);
    if (sf && sf.tailwind > 0) L.push('순풍 ' + sf.tailwind);
    for (const s of L) {
      const w = textW(ctx, s, 15) + 12;
      ctx.fillStyle = 'rgba(24,32,64,0.78)'; ctx.fillRect(x, y, w, 20);
      text(ctx, s, x + 6, y + 1, { size: 15, color: '#f8f8f8', shadow: null });
      x += w + 4;
    }
  }
  drawMarks(ctx, b, x, y) {
    const m = b.mon, d = SPECIES[m.species];
    if (m.origSpecies && (d.mega || d.megamove)) drawImg(ctx, 'Graphics/UI/Battle/icon_mega.png', x, y);
    if (b.dyna) text(ctx, b.dyna > 99 ? 'MAX' : 'D' + b.dyna, x, y, { size: 16, color: '#ff4060', shadow: '#300' });
    if (m.teraOn) { ctx.fillStyle = TYPE_COLORS[m.tera] || '#fff'; ctx.beginPath(); ctx.moveTo(x + 10, y); ctx.lineTo(x + 20, y + 9); ctx.lineTo(x + 10, y + 18); ctx.lineTo(x, y + 9); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke(); }
  }
  // ---------- 연출 헬퍼 ----------
  async say(s, wait = true) {
    const all = wrapText(Game.ctx, s, 452, 24);
    if (all.length > 2) {
      for (let i = 0; i < all.length; i += 2) await this.say1(all.slice(i, i + 2).join(' '), i + 2 >= all.length ? wait : true);
      return;
    }
    return this.say1(s, wait);
  }
  async say1(s, wait = true) {
    this.msgText = s; this.msgShown = 0;
    const speed = [1, 2, 4][Player.options.textSpeed ?? 1];
    while (this.msgShown < s.length) {
      this.msgShown = Math.min(s.length, this.msgShown + speed);
      await frames(1);
      if (Input.trig('A') || Input.trig('B')) { this.msgShown = s.length; Input.consume(); }
    }
    if (wait) {
      const auto = Player.options.autoBattleText;
      let n = 0;
      while (true) {
        await frames(1); n++;
        if (Input.trig('A') || Input.trig('B') || (auto && n > 50)) { Input.consume(); break; }
      }
    } else await frames(20);
  }
  async tweenHP(side, to) {
    const d = this.disp[side];
    const from = d.hp, steps = Math.max(10, Math.min(40, Math.abs(from - to)));
    for (let i = 1; i <= steps; i++) { d.hp = from + (to - from) * i / steps; await frames(1); }
    d.hp = to;
  }
  async shake(side) {
    const s = this.sprites[side];
    for (let i = 0; i < 6; i++) { s.visible = i % 2 === 1; await frames(3); }
    s.visible = true;
  }
  // 기술 연출(playAnim)은 moveanim.js
  async sendOut(side, mon, first) {
    const b = new Battler(mon, side === 'p' ? 'player' : 'foe');
    b.isWild = this.wild && side === 'f';
    if (side === 'p') { this.p = b; this.participants.add(Player.party.indexOf(mon)); }
    else { this.f = b; this.participants = new Set(this.p ? [Player.party.indexOf(this.p.mon)] : []); Player.seen[baseOf(mon.species)] = true; }
    const s = this.sprites[side];
    this.disp[side].hp = mon.hp;
    if (side === 'p') this.disp.p.exp = mon.expProgress();
    // 볼에서 나오기
    s.visible = true; s.scale = 0.1; s.alpha = 1; s.x = 0; s.y = 0; s.flash = true;
    Audio2.se('Battle recall', 0.8);
    for (let i = 1; i <= 10; i++) { s.scale = i / 10; await frames(1); }
    s.flash = false;
    s.glow = mon.teraOn ? TYPE_COLORS[mon.tera] : null;
    Audio2.cry(mon.species);
    this.boxes[side] = true;
    await frames(20);
    await this.onEntry(side);
  }
  async recall(side) {
    const s = this.sprites[side];
    Audio2.se('Battle recall', 0.8);
    s.flash = true;
    for (let i = 10; i >= 0; i--) { s.scale = i / 10; await frames(1); }
    s.visible = false; s.flash = false; s.scale = 1;
    this.boxes[side] = false;
  }
  async faintAnim(side) {
    const s = this.sprites[side];
    if (this[side].dyna) { this[side].dyna = 0; const m = this[side].mon; if (m.dynaMul) { m.stats[0] = Math.round(m.stats[0] / m.dynaMul); m.dynaMul = 0; } s.scale = 1; }
    s.glow = null;
    Audio2.cry(this[side].mon.species, 0.8);
    await frames(25);
    Audio2.se('Pkmn faint', 0.8);
    for (let i = 0; i < 16; i++) { s.y += 8; s.alpha = 1 - i / 16; await frames(1); }
    s.visible = false; s.alpha = 1; s.y = 0;
    this.boxes[side] = false;
  }
  // ---------- 메인 흐름 ----------
  async run() {
    Player.seen = Player.seen || {};
    this.foeParty.forEach(m => m.calcStats());
    // 등장 연출
    this.trainerSlide.p = -300; this.trainerSlide.f = 300;
    const fs = this.sprites.f;
    if (this.wild) { fs.visible = true; fs.x = 300; }
    for (let i = 0; i < 30; i++) {
      this.trainerSlide.p = -300 + 300 * (i + 1) / 30;
      this.trainerSlide.f = 300 - 300 * (i + 1) / 30;
      if (this.wild) fs.x = 300 - 300 * (i + 1) / 30;
      await frames(1);
    }
    fs.x = 0;
    if (this.wild) {
      const w = this.foeParty[0];
      this.f = new Battler(w, 'foe'); this.f.isWild = true;
      this.disp.f.hp = w.hp; Player.seen[baseOf(w.species)] = true;
      Audio2.cry(w.species);
      if (w.shiny) { fs.flash = true; await frames(8); fs.flash = false; }
      this.boxes.f = true;
      if (this.o.legend) await this.say(this.o.legendText || ('전설의 포켓몬 ' + J.iga(w.name) + ' 모습을 드러냈다!'));
      else if (this.o.raid) await this.say((this.o.raid === 'dyna' ? '맥스 레이드 배틀! ' : '테라 레이드 배틀! ') + J.iga(w.name) + ' 나타났다!');
      else await this.say('앗! 야생의 ' + J.iga(w.name) + ' 튀어나왔다!' + (w.shiny ? ' (반짝반짝 빛나고 있다!)' : ''));
      await this.onEntry('f');
    } else {
      this.showLineup = true;
      await this.say(this.trainer.cls + ' ' + J.iga(this.trainer.name) + ' 승부를 걸어왔다!');
      this.showLineup = false;
      const first = this.foeParty[0];
      for (let i = 0; i < 20; i++) { this.trainerSlide.f += 12; await frames(1); }
      this.trainerSlide.showF = false;
      await this.say(this.trainer.cls + ' ' + J.eunneun(this.trainer.name) + ' ' + J.eulreul(first.name) + ' 내보냈다!', false);
      await this.sendOut('f', first);
    }
    // 내 포켓몬 내보내기
    const lead = Player.party.find(m => !m.fainted);
    for (let i = 1; i <= 4; i++) { this.trainerSlide.pFrame = i; await frames(4); }
    for (let i = 0; i < 20; i++) { this.trainerSlide.p -= 14; await frames(1); }
    this.trainerSlide.showP = false;
    await this.say('가랏! ' + lead.name + '!', false);
    await this.sendOut('p', lead);
    // 턴 루프
    while (!this.result) {
      const act = await this.chooseAction();
      if (act === null) continue;
      await this.doTurn(act);
    }
    await this.finish();
    return this.result;
  }
  async tryRun() {
    this.runAttempts++;
    const ps = this.p.mon.stats[5], fs = this.f.mon.stats[5];
    const odds = Math.floor(ps * 128 / Math.max(1, fs)) + 30 * this.runAttempts;
    if (ps >= fs || odds > rand(256)) {
      Audio2.se('Battle flee');
      await this.say('무사히 도망쳤다!');
      this.result = 'run';
      return true;
    }
    await this.say('도망칠 수 없었다!');
    return false;
  }
  // 강제 교체 (드래곤테일·배대뒤치기·울부짖기·날려버리기): 상대를 끌어들이고 남은 포켓몬 중 무작위로 끌려 나옴
  //   예전엔 야생에서 '도망쳤다'만 있고 트레이너 배틀에선 아무 일도 없었음 (테스터 제보)
  async forceSwitch(target) {
    const side = target === this.p ? 'p' : 'f';
    if (target.dyna) { await this.say(target.name + J.eunneun(target.name).slice(target.name.length) + ' 꿈쩍도 하지 않는다!'); return; }
    if (this.ab(target) === 'SUCTIONCUPS') { await this.abPop(target, target.name + J.eunneun(target.name).slice(target.name.length) + ' 흡반으로 버텼다!'); return; }
    if (side === 'f' && this.wild) { await this.say(target.name + J.eunneun(target.name).slice(target.name.length) + ' 도망쳐 버렸다!'); this.result = 'run'; return; }
    const pool = (side === 'p' ? Player.party : this.foeParty).filter(m => !m.fainted && m !== target.mon);
    if (!pool.length) return;   // 끌려 나올 포켓몬이 없으면 아무 일도 없음
    const next = pick(pool);
    if (side === 'p' && this.ab(target) === 'NATURALCURE') target.mon.status = null;
    await this.recall(side);
    target.reset();
    this[side] = null;
    await this.sendOut(side, next);
    await this.say(J.iga(next.name) + ' 끌려 나왔다!');
  }
  async playerSwitch(idx) {
    const mon = Player.party[idx];
    if (this.p.dyna) await this.endDynamax('p');
    if (this.ab(this.p) === 'NATURALCURE') this.p.mon.status = null;
    if (this.ab(this.p) === 'REGENERATOR') this.p.mon.hp = Math.min(this.p.mon.maxhp, this.p.mon.hp + Math.floor(this.p.mon.maxhp / 3));
    await this.say(this.p.mon.name + ', 돌아와!', false);
    await this.recall('p');
    this.p.reset();
    await this.say('가랏! ' + mon.name + '!', false);
    await this.sendOut('p', mon);
  }
  async useItem(a) {
    const it = ITEMS[a.item];
    if (it.fl.includes('PokeBall')) { await this.throwBall(a.item); return; }
    // 회복 아이템 (대상 a.target)
    const mon = Player.party[a.target];
    await this.say(J.eunneun(Player.name) + ' ' + J.eulreul(itemName(a.item)) + ' 사용했다!');
    const isActive = this.p.mon === mon;
    const before = mon.hp;
    const msg = applyMedicine(mon, a.item);
    Bag.remove(a.item, 1);
    if (isActive && mon.hp !== before) await this.tweenHP('p', mon.hp);
    if (msg) await this.say(msg);
  }
  async throwBall(item) {
    Bag.remove(item, 1);
    await this.say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + J.eulreul(itemName(item)) + ' 던졌다!', false);
    if (!this.wild) {
      this.ball = { item, x: 140, y: 250 }; Audio2.se('Battle throw');
      for (let i = 0; i < 20; i++) { this.ball.x += 12; this.ball.y -= 6 - i * 0.4; await frames(1); }
      this.ball = null;
      await this.say('트레이너가 볼을 쳐냈다!'); await this.say('남의 포켓몬을 뺏으면 도둑이야!');
      return;
    }
    const target = this.f.mon;
    // 포획 계산 (3세대식)
    // 전설·환상 전투(legend)는 포획률을 최소 30으로 (원래 3: 체력 1·잠듦·하이퍼볼이어도 약 5%라 테스터 건의 "너무 극악")
    //   30이면 같은 조건에서 약 47%, 체력 가득·몬스터볼이면 약 4%
    const rate = this.o.legend ? Math.max(30, SPECIES[target.species].cr) : SPECIES[target.species].cr;
    let bm = BALL_MOD[item] || 1;
    const stBonus = (target.status === 'SLP' || target.status === 'FRZ') ? 2 : (target.status ? 1.5 : 1);
    // 포획 확률 2배 (회원 건의: 시즌 1부터 "너무 안 잡힌다" — 체력 가득·몬스터볼 기준 흔한 포켓몬 33%→67%, 진화형 6%→12%)
    const a = Math.floor(((3 * target.maxhp - 2 * target.hp) * rate * bm * 2) / (3 * target.maxhp) * stBonus);
    let shakes = 0;
    if (bm >= 255 || a >= 255) shakes = 4;
    else {
      const b = Math.floor(1048560 / Math.sqrt(Math.sqrt(16711680 / Math.max(1, a))));
      for (shakes = 0; shakes < 4; shakes++) if (rand(65536) >= b) break;
    }
    // 연출: 던지기
    Audio2.se('Battle throw');
    this.ball = { item, x: 140, y: 250 };
    const sx = 140, sy = 250, ex = 384, ey = 120;
    for (let i = 1; i <= 24; i++) {
      const t = i / 24; this.ball.x = sx + (ex - sx) * t; this.ball.y = sy + (ey - sy) * t - Math.sin(t * Math.PI) * 90; await frames(1);
    }
    Audio2.se('Battle ball hit');
    const fs = this.sprites.f; fs.flash = true;
    for (let i = 10; i >= 0; i--) { fs.scale = i / 10; await frames(1); }
    fs.visible = false; fs.flash = false;
    Audio2.se('Battle jump to ball');
    for (let i = 0; i < 16; i++) { this.ball.y += 3; await frames(1); }
    Audio2.se('Battle ball drop');
    await frames(20);
    for (let s = 0; s < Math.min(3, shakes); s++) {
      Audio2.se('Battle ball shake');
      for (let i = 0; i < 12; i++) { this.ball.x = ex + Math.sin(i / 12 * Math.PI * 2) * 6; await frames(1); }
      this.ball.x = ex; await frames(24);
    }
    if (shakes >= 4) {
      Audio2.se('Battle catch click');
      await frames(20);
      this.boxes.f = false;
      Audio2.stopBGM();
      Audio2.playME('Battle capture success');
      await this.say('신난다! ' + J.eulreul(target.name) + ' 붙잡았다!');
    if (Flags.has('s1ball')) await this.say('시즌 1 개척자 볼 장식이 반짝 빛났다!');   // 시즌 1 기념 보상 (s2/s1reward.js)
      this.ball = null;
      target.revertForm(); target.ball = item; target.ot = Player.name; target.metMap = Game.world ? Game.world.def.name : '';
      target.metLevel = target.level;
      const isNew = !Player.caught[baseOf(target.species)];
      Player.caught[baseOf(target.species)] = true; Player.seen[baseOf(target.species)] = true;
      if (isNew) await this.say(target.name + '의 데이터가 포켓몬 도감에 새로 등록되었다!');
      // 경험치도 획득
      await this.awardExp(true);
      const nick = await askYesNoBattle(this, '잡은 ' + target.name + '에게 이름을 붙이겠습니까?');
      if (nick) { const n = await promptName(target.data.name + '의 이름', target.data.name); if (n && n !== target.data.name) target.nickname = n; }
      if (Player.party.length < 6) { Player.party.push(target); }
      else { const bi = Storage.deposit(target); await this.say(target.name + J.eunneun(target.name).slice(target.name.length) + ' PC의 박스 ' + (bi + 1) + '(으)로 전송되었다!'); }
      this.result = 'caught';
      return;
    }
    // 실패: 튀어나옴
    this.ball = null;
    fs.visible = true; fs.flash = true;
    Audio2.se('Battle recall');
    for (let i = 1; i <= 10; i++) { fs.scale = i / 10; await frames(1); }
    fs.flash = false;
    await this.say(['안 돼! 포켓몬이 볼에서 나와 버렸다!', '아앗! 잡았다고 생각했는데!', '아쉽다! 조금만 더하면 잡을 수 있었는데!', '젠장! 거의 잡았는데!'][Math.min(3, shakes)]);
  }
  // ---------- 기술 사용 ----------
  async damage(b, dmg, eff = 1) {
    const side = b === this.p ? 'p' : 'f';
    if (b.v.endure && dmg >= b.mon.hp) dmg = b.mon.hp - 1;
    if (this.ab(b) === 'STURDY' && b.mon.hp >= b.mon.maxhp && dmg >= b.mon.hp && b.mon.hp > 1) { dmg = b.mon.hp - 1; b.v.sturdyMsg = true; }
    dmg = Math.min(dmg, b.mon.hp);
    b.mon.hp -= dmg;
    if (dmg > 0 && b.tt) b.tt.hurt = true;   // 이번 턴 데미지를 받았는지 (리벤지·눈사태·속임수 판정용)
    Audio2.se(eff > 1 ? 'Battle damage super' : (eff < 1 ? 'Battle damage weak' : 'Battle damage normal'));
    await this.shake(side);
    await this.tweenHP(side, b.mon.hp);
    if (b.v.sturdyMsg) { b.v.sturdyMsg = false; await this.abPop(b, J.eunneun(b.name) + ' 공격을 버텼다!'); }
    return dmg;
  }
  async heal(b, amt) {
    const side = b === this.p ? 'p' : 'f';
    amt = Math.min(amt, b.mon.maxhp - b.mon.hp);
    if (amt <= 0) return 0;
    await this.playCommonAnim('HealthUp', side);   // 원작 회복 연출 (moveanim.js)
    b.mon.hp += amt;
    await this.tweenHP(side, b.mon.hp);
    return amt;
  }
  async changeStages(b, stats, n, silentFail) {
    let any = false;
    const ba = this.ab(b), fromFoe = n < 0 && this._actor && this._actor !== b;
    // 흰안개: 상대가 거는 능력 하락을 막음
    if (fromFoe && this.sf && this.sf[this.sideOf(b)].mist && !(this._actor && this.ab(this._actor) === 'INFILTRATOR')) { if (!silentFail) await this.say(jEun(b.name) + ' 흰안개에 둘러싸여 있다!'); return false; }
    if (fromFoe && ['CLEARBODY', 'WHITESMOKE', 'FULLMETALBODY'].includes(ba)) { await this.abPop(b, b.name + '의 능력은 떨어지지 않는다!'); return false; }
    if (fromFoe && ba === 'HYPERCUTTER') stats = stats.filter(s => s !== 'atk');
    if (fromFoe && ba === 'KEENEYE') stats = stats.filter(s => s !== 'acc');
    if (fromFoe && (ba === 'DEFIANT' || ba === 'COMPETITIVE')) setTimeout(() => { }, 0), b.v.defiant = ba;
    if (n > 0 && ba === 'CONTRARY') n = -n; else if (n < 0 && ba === 'CONTRARY') n = -n;
    if (ba === 'SIMPLE') n *= 2;
    let animed = false;   // 능력 변화 연출은 한 번만
    for (const k of stats) {
      const cur = b.st[k];
      const nv = clamp(cur + n, -6, 6);
      const nm = STAGE_NAMES[k];
      if (nv === cur) { if (!silentFail) await this.say(b.name + '의 ' + nm + J.eunneun(nm).slice(nm.length) + ' 더 이상 ' + (n > 0 ? '올라가지 않는다!' : '떨어지지 않는다!')); continue; }
      b.st[k] = nv; any = true;
      if (b.tt) { if (nv > cur) b.tt.statUp = true; else b.tt.statDown = true; }   // 질투의불꽃·분풀이 판정용
      if (!animed) { animed = true; await this.playCommonAnim(n > 0 ? 'StatUp' : 'StatDown', this.sideOf(b)); }
      Audio2.se(n > 0 ? 'Battle ability' : 'Battle damage weak', 0.6);
      const deg = Math.abs(n) >= 3 ? '매우 크게 ' : (Math.abs(n) === 2 ? '크게 ' : '');
      await this.say(b.name + '의 ' + J.iga(nm) + ' ' + deg + (n > 0 ? '올라갔다!' : '떨어졌다!'));
    }
    if (any && b.v.defiant) { const k = b.v.defiant === 'DEFIANT' ? 'atk' : 'spa'; b.v.defiant = null; await this.abPop(b); const sa = this._actor; this._actor = null; await this.changeStages(b, [k], 2); this._actor = sa; }
    return any;
  }
  async inflict(b, st, fromStatusMove) {
    const m = b.mon, t = m.types;
    if (m.fainted) return false;
    if (st === 'CONFUSE') {
      if (b.v.confuse > 0) { if (fromStatusMove) await this.say(b.name + J.eunneun(b.name).slice(b.name.length) + ' 이미 혼란에 빠져 있다!'); return false; }
      if (this.sf && this.sf[this.sideOf(b)].safeguard && this._actor && this._actor !== b) { if (fromStatusMove) await this.say(jEun(b.name) + ' 신비의부적에 보호받고 있다!'); return false; }
      if (this.field && this.field.terrain === 'MISTY' && this.grounded(b)) { if (fromStatusMove) await this.say(jEun(b.name) + ' 미스트필드에 보호받고 있다!'); return false; }
      b.v.confuse = 2 + rand(4); await this.playCommonAnim('Confusion', this.sideOf(b)); await this.say(b.name + J.eunneun(b.name).slice(b.name.length) + ' 혼란에 빠졌다!'); return true;
    }
    // 헤롱헤롱: 성별이 반대인 상대에게만, 둔감은 안 걸림. 건 상대가 나가 있으면 풀림 (moves.js canAct)
    if (st === 'ATTRACT') {
      const src = this._actor;
      // 실패 문구는 부른 쪽(기술이면 "그러나 실패했다!")이 냄. 둔감은 특성 문구를 냈으니 null(조용히 실패)
      if (!src || src === b || !this.oppositeGender(src, b) || b.v.attract) return false;
      if (this.ab(b) === 'OBLIVIOUS') { await this.abPop(b, b.name + '에게는 효과가 없다!'); return null; }
      b.v.attract = src;
      await this.playCommonAnim('Attract', this.sideOf(b));
      await this.say(jEun(b.name) + ' 헤롱헤롱해졌다!');
      // 빨간실: 지닌 포켓몬이 헤롱헤롱해지면 상대도 헤롱헤롱
      if (b.mon.item === 'DESTINYKNOT' && !src.v.attract && this.ab(src) !== 'OBLIVIOUS') { src.v.attract = b; await this.say(jEun(src.name) + ' 빨간실 때문에 헤롱헤롱해졌다!'); }
      return true;
    }
    const ia = this.ab(b), imm = AB_STATUS_IMMUNE[ia];
    if (imm && imm.includes(st)) { if (fromStatusMove || st !== 'FLINCH') await this.abPop(b, b.name + '에게는 효과가 없다!'); return false; }
    if (st === 'FLINCH') { b.v.flinch = true; return true; }
    if (m.status) { if (fromStatusMove) await this.say(b.name + J.eunneun(b.name).slice(b.name.length) + ' 이미 상태 이상이다!'); return false; }
    if ((st === 'PSN' || st === 'TOX') && (t.includes('POISON') || t.includes('STEEL'))) return false;
    if (st === 'BRN' && t.includes('FIRE')) return false;
    if (st === 'PAR' && t.includes('ELECTRIC')) return false;
    if (st === 'FRZ' && t.includes('ICE')) return false;
    // 신비의부적(상대가 거는 것만)·미스트필드·일렉트릭필드(잠듦)·소란(잠듦): 땅에 있는 포켓몬 보호
    const guardMsg = async msg => { if (fromStatusMove) await this.say(msg); return false; };
    if (this.sf && this.sf[this.sideOf(b)].safeguard && this._actor && this._actor !== b && this.ab(this._actor) !== 'INFILTRATOR') return guardMsg(jEun(b.name) + ' 신비의부적에 보호받고 있다!');
    if (this.field && this.field.terrain === 'MISTY' && this.grounded(b)) return guardMsg(jEun(b.name) + ' 미스트필드에 보호받고 있다!');
    if (st === 'SLP' && this.field && this.field.terrain === 'ELECTRIC' && this.grounded(b)) return guardMsg(jEun(b.name) + ' 일렉트릭필드에 보호받고 있다!');
    if (st === 'SLP' && this.uproarOn && this.uproarOn()) return guardMsg('소란 때문에 잠들 수 없다!');
    m.status = st;
    if (st === 'SLP') m.sleepTurns = 2 + rand(3);
    if (st === 'TOX') b.v.toxic = 1;
    await this.playCommonAnim({ PSN: 'Poison', TOX: 'Toxic', BRN: 'Burn', PAR: 'Paralysis', SLP: 'Sleep', FRZ: 'Frozen' }[st], this.sideOf(b));
    const msgs = { PSN: '독에 걸렸다!', TOX: '맹독을 입었다!', BRN: '화상을 입었다!', PAR: '마비되어 기술이 나오기 어려워졌다!', SLP: '잠들어 버렸다!', FRZ: '얼어붙었다!' };
    await this.say(b.name + J.eunneun(b.name).slice(b.name.length) + ' ' + msgs[st]);
    return true;
  }
  // 기절 처리. 배틀이 끝나면 true
  //   defer: 턴 도중 — 쓰러짐 연출·경험치·승패만 처리하고 다음 포켓몬은 턴이 끝난 뒤(원작 순서) 내보냄
  async checkFaints(defer) {
    if (this.f && this.f.mon.fainted && this.boxes.f !== 'gone') {
      if (this.faintTurn) this.faintTurn.f = this.turnNo;   // 원수갚기: 직전 턴에 우리 편이 쓰러졌는지
      await this.faintAnim('f');
      await this.say(this.f.name + J.eunneun(this.f.name).slice(this.f.name.length) + ' 쓰러졌다!');
      this.boxes.f = 'gone';
      if (this.p && !this.p.mon.fainted && ['MOXIE', 'CHILLINGNEIGH', 'GRIMNEIGH', 'BEASTBOOST'].includes(this.ab(this.p))) { await this.abPop(this.p); await this.changeStages(this.p, [this.ab(this.p) === 'GRIMNEIGH' ? 'spa' : 'atk'], 1, true); }
      if (this.o.raid) { await this.raidCatch(); return true; }
      await this.awardExp(false);
      if (this.result) return true;
    }
    if (this.p && this.p.mon.fainted && this.sprites.p.visible) {
      if (this.faintTurn) this.faintTurn.p = this.turnNo;
      await this.faintAnim('p');
      await this.say(this.p.mon.name + J.eunneun(this.p.mon.name).slice(this.p.mon.name.length) + ' 쓰러졌다!');
      this.participants.delete(Player.party.indexOf(this.p.mon));
      if (!Player.party.some(m => !m.fainted)) {
        await this.say(Player.name + '에게는 싸울 수 있는 포켓몬이 없다!');
        if (!this.wild) {
          // 본가(5세대~) 방식: 배지 수에 따른 기본값 × 파티 최고 레벨 (예전엔 가진 돈의 절반이라 너무 많이 잃었음)
          const base = [8, 16, 24, 36, 48, 64, 80, 100, 120][Math.min(8, Player.badges.length)];
          const lose = Math.min(Player.money, base * Math.max(...Player.party.map(m => m.level)));
          Player.money -= lose;
          await this.say(this.trainer.name + '에게 ' + lose + '원을 건네주었다...');
        }
        await this.say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 눈앞이 캄캄해졌다!');
        this.result = 'lose';
        return true;
      }
    }
    if (!defer && this.p && this.p.mon.fainted) {
      const idx = await Game.open(new PartyScreen({ mode: 'battle', battle: this, forced: true }));
      const mon = Player.party[idx];
      this.p.reset();
      await this.say('가랏! ' + mon.name + '!', false);
      await this.sendOut('p', mon);
      if (this.p.mon.fainted) return this.checkFaints(defer);   // 나오자마자 바닥 함정에 쓰러짐
    }
    if (this.boxes.f === 'gone') {
      // 다음 상대
      const next = this.foeParty.find(m => !m.fainted);
      if (!next) {
        if (this.wild) { this.result = 'win'; return true; }
        await this.trainerDefeated();
        return true;
      }
      if (defer) return false;
      // 교체 여부 질문
      if (Player.options.battleShift !== false && Player.party.filter(m => !m.fainted).length > 1) {
        const yes = await askYesNoBattle(this, this.trainer.cls + ' ' + J.eunneun(this.trainer.name) + ' ' + J.eulreul(next.name) + ' 내보내려 하고 있다. 포켓몬을 교체하겠습니까?');
        if (yes) {
          const idx = await Game.open(new PartyScreen({ mode: 'battle', battle: this }));
          if (idx >= 0) await this.playerSwitch(idx);
        }
      }
      await this.say(this.trainer.cls + ' ' + J.eunneun(this.trainer.name) + ' ' + J.eulreul(next.name) + ' 내보냈다!', false);
      if (this.f) this.f.reset();   // 변신·흉내내기로 바뀐 기술을 되돌림
      this.f = null;
      await this.sendOut('f', next);
      if (this.f && this.f.mon.fainted) return this.checkFaints(defer);   // 나오자마자 바닥 함정에 쓰러짐
    }
    return false;
  }
  async trainerDefeated() {
    Audio2.stopBGM();
    Audio2.playBGM(this.trainer.leader ? 'Battle victory leader' : 'Battle victory trainer');
    this.trainerSlide.showF = true; this.trainerSlide.f = 200;
    for (let i = 0; i < 20; i++) { this.trainerSlide.f -= 10; await frames(1); }
    await this.say(this.trainer.cls + ' ' + J.wagwa(this.trainer.name) + '의 승부에서 이겼다!');
    if (this.trainer.afterBattle) for (const l of [].concat(this.trainer.afterBattle)) await this.say(l);
    const money = (this.trainer.money || 100) * (this.happyHour ? 2 : 1);   // 해피타임: 상금 2배
    Player.money += money;
    await this.say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 상금으로 ' + money + '원을 손에 넣었다!');
    this.result = 'win';
  }
  // 경험치 분배
  async awardExp(fromCatch) {
    const foe = this.f.mon;
    const parts = [...this.participants].filter(i => Player.party[i] && !Player.party[i].fainted);
    const receivers = new Set(parts);
    Player.party.forEach((m, i) => { if (!m.fainted) receivers.add(i); }); // 모던 학습장치: 파티 전원이 경험치를 얻음
    let groupMsg = false;
    if (!receivers.size) return;
    const b = foe.data.exp, L = foe.level;
    for (const i of receivers) {
      const mon = Player.party[i];
      if (mon.level >= 100) continue;
      const isPart = parts.includes(i);
      const Lp = mon.level;
      let exp = (b * L / 5) * (this.wild ? 1 : 1.5) * Math.pow((2 * L + 10) / (L + Lp + 10), 2.5) + 1;
      if (!isPart) exp *= 0.8;
      if (mon.ot && mon.ot !== Player.name) exp *= 1.5;
      if (Player.party.length) exp *= 1;
      exp = Math.max(1, Math.floor(exp));
      if (isPart) await this.say(mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' ' + exp + ' 경험치를 얻었다!');
      else if (!groupMsg) { groupMsg = true; await this.say('함께한 포켓몬들도 경험치를 얻었다!'); }
      await this.gainExp(mon, exp);
    }
  }
  async gainExp(mon, exp) {
    const active = this.p && this.p.mon === mon;
    let remaining = exp;
    if (active) Audio2.se('Pkmn exp gain', 0.5);
    while (remaining > 0 && mon.level < 100) {
      const need = mon.expAt(mon.level + 1) - mon.exp;
      const step = Math.min(need, remaining);
      const from = mon.expProgress();
      mon.exp += step; remaining -= step;
      if (active) {
        const to = mon.exp >= mon.expAt(mon.level + 1) ? 1 : mon.expProgress();
        for (let i = 1; i <= 16; i++) { this.disp.p.exp = from + (to - from) * i / 16; await frames(1); }
      }
      if (mon.exp >= mon.expAt(mon.level + 1)) {
        const old = mon.levelUp();
        if (active) { this.disp.p.hp = mon.hp; this.disp.p.exp = 0; Audio2.se('Pkmn level up'); }
        else Audio2.se('Pkmn level up');
        await this.say(mon.name + '의 레벨이 ' + mon.level + J.ro(String(mon.level)).slice(String(mon.level).length) + ' 올랐다!');
        await Game.open(new LevelUpWindow(mon, old));
        for (const mv of mon.movesLearnedAt(mon.level)) await learnMoveFlow(mon, mv, s => this.say(s), this);
        const evo = mon.evolutionTarget('level');
        if (evo && !this.evolveQueue.some(e => e[0] === mon)) this.evolveQueue.push([mon, evo]);
      }
    }
    if (active) this.disp.p.exp = mon.expProgress();
  }
  async raidCatch() {
    await this.awardExp(false);
    const ball = ['ULTRABALL', 'GREATBALL', 'POKEBALL', 'PREMIERBALL', 'MASTERBALL'].find(b => Bag.count(b) > 0);
    const target = this.f.mon;
    if (!ball) { await this.say('몬스터볼이 없어서 잡을 수 없었다...'); this.result = 'win'; return; }
    const yes = await askYesNoBattle(this, J.eulreul(target.name) + ' 잡으시겠습니까? (' + itemName(ball) + ' 사용)');
    if (!yes) { this.result = 'win'; return; }
    Bag.remove(ball, 1);
    target.revertForm(); target.hp = target.maxhp; target.status = null; target.teraOn = false;
    this.ball = { item: ball, x: 384, y: 150 };
    Audio2.se('Battle ball shake'); await frames(30); Audio2.se('Battle catch click');
    this.ball = null; Audio2.stopBGM(); Audio2.playME('Battle capture success');
    await this.say('신난다! ' + J.eulreul(target.name) + ' 붙잡았다!');
    if (Flags.has('s1ball')) await this.say('시즌 1 개척자 볼 장식이 반짝 빛났다!');   // 시즌 1 기념 보상 (s2/s1reward.js)
    target.ball = ball; target.ot = Player.name; target.metMap = Game.world ? Game.world.def.name : ''; target.metLevel = target.level;
    Player.caught[baseOf(target.species)] = true; Player.seen[baseOf(target.species)] = true;
    if (Player.party.length < 6) Player.party.push(target); else { const bi = Storage.deposit(target); await this.say(J.eunneun(target.name) + ' 박스 ' + (bi + 1) + '(으)로 전송되었다!'); }
    this.result = 'caught';
  }
  async finish() {
    // 전투 종료 후 처리
    Player.party.forEach(m => m.revertForm());
    this.foeParty.forEach(m => m.revertForm());
    Player.party.forEach(m => { if (m.status === 'CONFUSE') m.status = null; });
    if (this.p) this.p.reset(); if (this.f) this.f.reset();   // 변신·흉내내기 되돌림
    // 탁쳐서떨구기·트릭 등으로 잃은 도구는 전투가 끝나면 돌아옴 (먹은 열매·쓴 도구·야생에게서 뺏은 도구는 그대로)
    if (this.itemSnap) for (const [m, it] of this.itemSnap) if (!this.keepItem.has(m)) m.item = it;
    if (this.payDay && this.result === 'win') { Player.money += this.payDay; await this.say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + this.payDay + '원을 주웠다!'); }
    if (this.result === 'win' && this.wild) {
      Audio2.stopBGM(); Audio2.playBGM('Battle victory wild');
      await frames(30);
    }
    if (this.result === 'win' && this.o.payDay) Player.money += this.o.payDay;
    await frames(10);
  }
}

// 배틀 중 예/아니오
async function askYesNoBattle(battle, q) {
  await battle.say(q, false);
  const r = await Game.open(new ChoiceBox(['예', '아니오'], { x: 380, y: 196, cancel: 1 }));
  return r === 0;
}

// 회복 아이템 적용 → 메시지 반환 (실패 시 null)
function medicineUsable(mon, item) {
  const id = item;
  if (['REVIVE', 'MAXREVIVE'].includes(id)) return mon.fainted;
  if (mon.fainted) return false;
  const hpItems = { POTION: 20, SUPERPOTION: 60, HYPERPOTION: 120, MAXPOTION: 9999, FRESHWATER: 30, SODAPOP: 50, LEMONADE: 70, MOOMOOMILK: 100, ORANBERRY: 10, SITRUSBERRY: 30 };
  if (id === 'FULLRESTORE') return mon.hp < mon.maxhp || !!mon.status;
  if (hpItems[id]) return mon.hp < mon.maxhp;
  const cure = { ANTIDOTE: ['PSN', 'TOX'], PARALYZEHEAL: ['PAR'], AWAKENING: ['SLP'], BURNHEAL: ['BRN'], ICEHEAL: ['FRZ'], FULLHEAL: ['PSN', 'TOX', 'PAR', 'SLP', 'BRN', 'FRZ'] };
  if (cure[id]) return cure[id].includes(mon.status);
  if (['ETHER', 'MAXETHER', 'ELIXIR', 'MAXELIXIR'].includes(id)) return mon.moves.some(m => m.pp < m.max);
  return false;
}
function applyMedicine(mon, id) {
  const hpItems = { POTION: 20, SUPERPOTION: 60, HYPERPOTION: 120, MAXPOTION: 9999, FRESHWATER: 30, SODAPOP: 50, LEMONADE: 70, MOOMOOMILK: 100, ORANBERRY: 10, SITRUSBERRY: 30 };
  if (id === 'REVIVE' || id === 'MAXREVIVE') {
    mon.hp = id === 'REVIVE' ? Math.floor(mon.maxhp / 2) : mon.maxhp; mon.status = null;
    return mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' 기운을 되찾았다!';
  }
  if (id === 'FULLRESTORE') { const a = mon.maxhp - mon.hp; mon.hp = mon.maxhp; mon.status = null; return mon.name + '의 체력이 ' + a + ' 회복되었다!'; }
  if (hpItems[id]) { const a = Math.min(hpItems[id], mon.maxhp - mon.hp); mon.hp += a; return mon.name + '의 체력이 ' + a + ' 회복되었다!'; }
  if (['ANTIDOTE', 'PARALYZEHEAL', 'AWAKENING', 'BURNHEAL', 'ICEHEAL', 'FULLHEAL'].includes(id)) { mon.status = null; return mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' 건강해졌다!'; }
  if (id === 'ETHER' || id === 'MAXETHER') { const m = mon.moves.find(x => x.pp < x.max); if (m) m.pp = id === 'ETHER' ? Math.min(m.max, m.pp + 10) : m.max; return moveName(m.id) + '의 PP가 회복되었다!'; }
  if (id === 'ELIXIR' || id === 'MAXELIXIR') { mon.moves.forEach(m => m.pp = id === 'ELIXIR' ? Math.min(m.max, m.pp + 10) : m.max); return mon.name + '의 PP가 회복되었다!'; }
  return null;
}

// 새 기술 배우기 흐름 (전투/필드 공용)
async function learnMoveFlow(mon, mv, sayFn, battle) {
  if (mon.knows(mv)) return;
  const mn = moveName(mv);
  if (mon.moves.length < 4) {
    mon.moves.push(Mon.makeMove(mv));
    Audio2.se('Pkmn move learnt');
    await sayFn(mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' 새로 ' + J.eulreul(mn) + ' 배웠다!');
    return;
  }
  while (true) {
    await sayFn(mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' ' + J.eulreul(mn) + ' 배우고 싶어 한다...');
    await sayFn('하지만 ' + mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' 기술을 4개 알고 있다. 다른 기술을 잊게 하겠습니까?', false);
    const yn = await Game.open(new ChoiceBox(['예', '아니오'], { x: 380, y: 196, cancel: 1 }));
    if (yn === 0) {
      const idx = await Game.open(new SummaryScreen([mon], 0, { learn: mv }));
      if (idx >= 0 && idx < 4) {
        const old = moveName(mon.moves[idx].id);
        mon.moves[idx] = Mon.makeMove(mv);
        await sayFn('1, 2, 그리고... 짠! ' + mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' ' + J.eulreul(old) + ' 깨끗이 잊었다!');
        Audio2.se('Pkmn move learnt');
        await sayFn('그리고 새로 ' + J.eulreul(mn) + ' 배웠다!');
        return;
      }
    }
    await sayFn(J.eulreul(mn) + ' 배우는 것을 포기하겠습니까?', false);
    const g = await Game.open(new ChoiceBox(['예', '아니오'], { x: 380, y: 196, cancel: 1 }));
    if (g === 0) { await sayFn(mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' ' + J.eulreul(mn) + ' 배우지 않았다!'); return; }
  }
}
