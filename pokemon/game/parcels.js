// ============================================================
// parcels.js - 이상한 소포 (포켓몬센터 배달원)
//   * 관리자가 /pokeadmin 에서 만든 소포(포켓몬·도구)를 포켓몬센터 카운터 오른쪽 배달원에게서 받음
//   * 소포마다 계정당 1번 (서버가 받은 기록을 남김). 전원 / 특정 아이디 / 기간 지정 가능
//   * 받을 소포가 있으면 배달원 머리 위에 "!" 표시
//   * 서버(domang.org)에서 동작. 비회원도 '전원' 소포는 받을 수 있고, 받은 기록은 게임 저장(Flags)에만 남음
//   server.js 다음에 불러옴 (Server, Account 사용)
// ============================================================
'use strict';

const Parcels = {
  waiting: 0,          // 받을 수 있는 소포 수 (머리 위 ! 표시용)
  _checkedAt: 0,

  online() { return !!(window.Server && Server.enabled); },
  guest() { return !Account.user; },
  // 비회원이 이미 받은 소포 (서버에 기록이 없으니 저장 파일로 거름)
  // shortcut: 다른 기기·브라우저 기록을 지우면 또 받을 수 있음, 테스터 기간이 끝나면 비회원 지급을 막을 것
  //   저장 표시만으로는 다른 마을에서 또 받는 제보가 있어서, 이 기기(브라우저)에도 따로 기록해 둘 중 하나라도 있으면 막음
  //   회원도 게임 저장 표시(Flags)를 함께 봄: 예전엔 회원이 받으면 서버에만 기록해서, 로그인이 풀려 비회원으로 이어 하거나
  //   비회원으로 받은 뒤 로그인하면 같은 소포를 또 받을 수 있었음 (제보: 한 회원이 3번 받음)
  //   기기 기록은 비회원만 봄 (같은 기기의 다른 회원 계정까지 막지 않게)
  gotLocally(id) { return Flags.has('parcel_' + id) || (this.guest() && this.deviceGot().includes(id)); },
  deviceGot() { try { return JSON.parse(localStorage.getItem('astera_parcels_got') || '[]'); } catch (e) { return []; } },
  markGot(id) {
    Flags.set('parcel_' + id);
    if (!this.guest()) return;
    try { const l = this.deviceGot(); if (!l.includes(id)) { l.push(id); localStorage.setItem('astera_parcels_got', JSON.stringify(l)); } } catch (e) { }
  },

  async list() {
    const r = await Server.api('/api/astera/parcels?season=' + Season.num());
    if (!r.ok) throw new Error('parcels ' + r.status);
    let l = await r.json();
    // 이 저장에서 이미 받은 소포는 빼고, 회원이면 서버에도 받은 것으로 기록해 둠 (머리 위 ! 표시가 다시 안 뜨게, 내용은 버림)
    const had = l.filter(p => this.gotLocally(p.id));
    if (!this.guest()) for (const p of had) Server.api('/api/astera/parcels/' + p.id + '/claim?season=' + Season.num(), { method: 'POST' }).catch(() => { });
    l = l.filter(p => !had.includes(p));
    this.waiting = l.length;
    return l;
  },

  // 포켓몬센터에 들어갈 때 확인 (너무 자주 묻지 않게 20초 간격)
  async refresh() {
    if (!this.online() || Date.now() - this._checkedAt < 20000) return;
    this._checkedAt = Date.now();
    try { await this.list(); } catch (e) { }
  },

  // 소포 내용 넣기: { mons: [포켓몬 기록...], mon: 포켓몬 기록(하나), items: { 도구ID: 개수 } }
  apply(gift) {
    const got = [];
    const mons = (gift.mons || []).concat(gift.mon ? [gift.mon] : []);
    let toBox = 0;
    for (const j of mons) {
      if (!j || !SPECIES[j.s]) continue;
      const m = Mon.fromJSON(j);
      if (!m.ot) m.ot = Player.name;
      if (!m.metMap) m.metMap = '이상한 소포';
      if (Player.party.length >= 6) toBox++;
      givePokemon(m);
      got.push((m.shiny ? '★' : '') + m.name + ' Lv.' + m.level);
    }
    for (const [id, n] of Object.entries(gift.items || {})) {
      if (!ITEMS[id] || !(n > 0)) continue;
      if (ITEMS[id].pk === 8 && Bag.count(id)) continue;   // 중요한 물건은 1개만
      Bag.add(id, n);
      got.push(itemName(id) + (n > 1 ? ' ' + n + '개' : ''));
    }
    return { got, toBox };
  }
};
window.Parcels = Parcels;

// ── 포켓몬센터 카운터 오른쪽에 배달원 (모든 마을의 포켓몬센터가 같은 방을 씀) ──
INTERIOR_DEFS.PC.npcs.push({ id: 'parcel_man', x: 12, y: 2, sprite: 'NPC 01', dir: 'down', move: 'still', fixedDir: true, script: 'mysteryGift' });

// ── 대화 ──
SCRIPTS.mysteryGift = async function (w, c) {
  const S = '소포 배달원';
  if (!Parcels.online()) {
    await say(['어서 오세요! 이상한 소포 배달원입니다.', '이상한 소포는 domang.org 에서 플레이할 때 받을 수 있어요.'], { speaker: S });
    return;
  }
  let list;
  try { list = await Parcels.list(); }
  catch (e) { await say('지금은 배송 시스템에 연결할 수 없어요. 잠시 후 다시 와 주세요.', { speaker: S }); return; }
  if (!list.length) {
    c.parcelMark = false;
    await say(['어서 오세요! 이상한 소포 배달원입니다.', Player.name + '님 앞으로 도착한 소포는 지금 없어요.\n다음에 또 들러 주세요!'], { speaker: S });
    return;
  }
  await say(['어서 오세요! 이상한 소포 배달원입니다.', Player.name + '님 앞으로 이상한 소포가 ' + list.length + '개 도착해 있어요!'], { speaker: S });
  let received = 0;
  for (const p of list) {
    await say(['「' + p.title + '」'].concat(p.message ? [p.message] : []), { speaker: '소포' });
    if (!(await yesNo('이 소포를 받으시겠어요?', { speaker: S }))) { await say('알겠어요. 나중에 다시 오시면 드릴게요.', { speaker: S }); continue; }
    let res;
    if (Parcels.gotLocally(p.id)) { await say('이미 받은 소포예요.', { speaker: S }); continue; }
    if (Parcels.guest()) res = { ok: true, gift: p.gift };   // 비회원: 목록에 온 내용을 바로 받음
    else {
      try { res = await (await Server.api('/api/astera/parcels/' + p.id + '/claim?season=' + Season.num(), { method: 'POST' })).json(); }
      catch (e) { res = { ok: false, error: '배송 시스템에 연결할 수 없어요.' }; }
    }
    if (!res.ok) { await say(res.error || '이 소포는 받을 수 없어요.', { speaker: S }); continue; }
    Parcels.markGot(p.id);   // 회원·비회원 모두 게임 저장에 받은 표시
    const { got, toBox } = Parcels.apply(res.gift || {});
    received++;
    SaveSys.save();   // 받은 즉시 저장 (서버에도 받은 기록이 남아 다시 못 받음)
    Audio2.playME('Pkmn get');
    await say(got.length ? Player.name + '은(는) ' + got.join(', ') + '을(를) 받았다!' : '소포는 비어 있었다...');
    if (toBox) await say('파티가 가득 차서 포켓몬은 박스로 보냈어요.', { speaker: S });
  }
  Parcels.waiting = Math.max(0, list.length - received);
  if (!Parcels.waiting) c.parcelMark = false;
  await say('또 이용해 주세요!', { speaker: S });
};

// ── 받을 소포가 있으면 배달원 머리 위에 "!" ──
{
  const W = World.prototype;
  const _load = W.load;
  W.load = function (key, ...rest) {
    const r = _load.call(this, key, ...rest);
    if (key === 'PC') Parcels.refresh().then(() => markParcelMan(this));
    return r;
  };
  function markParcelMan(w) {
    if (Game.world !== w || w.key !== 'PC') return;
    const c = w.chars.find(x => x.id === 'parcel_man');
    if (c) c.parcelMark = Parcels.waiting > 0;
  }
  // 소포 표시: 통통 튀는 흰 말풍선 + 빨간 "!" (기본 말풍선은 어두워서 실내 벽에 묻힘)
  const _emote = Char.prototype.drawEmote;
  Char.prototype.drawEmote = function (ctx) {
    _emote.call(this, ctx);
    if (!this.parcelMark || this.emote || !this._spriteTop || !this.visible) return;
    const [x, top] = this._spriteTop;
    const y = top - 22 + Math.round(Math.abs(Math.sin(Game.tick / 12)) * -5);
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#c02020'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 11, y - 12, 22, 22, 6) : ctx.rect(x - 11, y - 12, 22, 22); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 4, y + 10); ctx.lineTo(x, y + 15); ctx.lineTo(x + 4, y + 10); ctx.closePath(); ctx.fill();   // 말풍선 꼬리
    ctx.restore();
    text(ctx, '!', x, y - 10, { size: 20, align: 'center', color: '#e02020', shadow: null });
  };
  // 스프라이트 위치 기억 (말풍선 자리 계산용)
  const _draw = Char.prototype.draw;
  Char.prototype.draw = function (ctx, camX, camY) {
    _draw.call(this, ctx, camX, camY);
    if (this.parcelMark) { const im = this.sprite ? img(this.spritePath) : null; const fh = im ? im.height / 4 : 48;
      this._spriteTop = [Math.round(this.x * TILE + this.px - camX + 16), Math.round(this.y * TILE + this.py - camY + 32 - fh)]; }
  };
}
