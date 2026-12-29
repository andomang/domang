// ============================================================
// s2/raid.js - 시즌 2 주간 레이드
//   * 모래시티의 붉은 둥지 하나에서 두 가지를 고름 (배지 8개부터)
//     1) 이번 주 레이드 (혼자): 매주 월요일 0시(한국 시각)에 보스가 바뀜. 이기면 그 주 보상 1번, 지면 다시 도전
//        시즌 1 엔딩 보상권(s1raid)이 있으면 처음 잡을 때 이로치·6V 확정 (잡아야 보상권이 쓰임)
//     2) 함께 레이드 (회원): 모든 회원이 같은 보스의 체력을 나눠 깎음. 한 판에 깎은 비율(0~100)을 서버에 보냄
//        다 함께 목표(RAID_GOAL)를 채우면 한 번이라도 참여한 사람은 보상 1번 (서버가 중복 수령을 막음)
//        한 사람은 한 주에 RAID_MY_CAP 까지만 쌓음 → 여러 명이 참여해야 목표가 참
//   * 주 번호는 서버(AsteraRaid.cs)와 같은 계산: 2024-01-01(월) 0시 KST 부터 지난 주 수
// ============================================================
'use strict';

const RAID_GOAL = 600;    // 서버 AsteraRaid.Goal 과 같아야 함 (화면 표시용)
const RAID_MY_CAP = 200;  // 서버 AsteraRaid.MaxDmgPerWeek 과 같아야 함: 한 사람이 한 주에 쌓을 수 있는 양 (혼자 다 채우지 못하게)
// 돌아가며 나오는 보스. type: dyna(다이맥스, gmax 가능하면 거다이맥스) / tera(테라스탈 타입)
const S2_RAID_BOSSES = [
  { sp: 'CHARIZARD', type: 'dyna' }, { sp: 'TYRANITAR', type: 'tera', tera: 'ROCK' },
  { sp: 'LAPRAS', type: 'dyna' }, { sp: 'GARCHOMP', type: 'tera', tera: 'DRAGON' },
  { sp: 'GENGAR', type: 'dyna' }, { sp: 'METAGROSS', type: 'tera', tera: 'STEEL' },
  { sp: 'TOXTRICITY', type: 'dyna' }, { sp: 'VOLCARONA', type: 'tera', tera: 'FIRE' },
  { sp: 'CORVIKNIGHT', type: 'dyna' }, { sp: 'HYDREIGON', type: 'tera', tera: 'DARK' },
  { sp: 'DRAGAPULT', type: 'dyna' }, { sp: 'KINGAMBIT', type: 'tera', tera: 'DARK' },
  { sp: 'SALAMENCE', type: 'tera', tera: 'FLYING' }, { sp: 'BAXCALIBUR', type: 'tera', tera: 'ICE' }
].filter(b => SPECIES[b.sp]);

// 이번 주 번호 (기기 시계 기준. 함께 레이드는 서버가 준 번호를 씀)
function s2Week() { return Math.floor((Date.now() + 9 * 3600e3 - Date.UTC(2024, 0, 1)) / 604800e3); }
// 주 번호 → 보스. 함께 레이드는 같은 주에 다른 보스가 나오게 7칸 밀어서 고름
function s2RaidBoss(week, coop) {
  const n = S2_RAID_BOSSES.length, b = S2_RAID_BOSSES[(((week + (coop ? 7 : 0)) % n) + n) % n];
  return { ...b, lv: coop ? 80 : 70, gmax: b.type === 'dyna' && !!FORM_INDEX.gmax[b.sp] };
}
// 다음 월요일 0시(KST)까지 남은 날 (표시용)
function s2RaidDaysLeft() { const ms = 604800e3 - ((Date.now() + 9 * 3600e3 - Date.UTC(2024, 0, 1)) % 604800e3); return Math.max(1, Math.ceil(ms / 86400e3)); }

// 보상 묶음 넣고 알려 주기
async function s2RaidReward(list, money) {
  for (const [it, n] of list) if (ITEMS[it]) Bag.add(it, n);
  Player.money += money;
  Audio2.playME('Item get');
  await say('보상으로 ' + list.filter(([it]) => ITEMS[it]).map(([it, n]) => itemName(it) + (n > 1 ? ' ' + n + '개' : '')).join(', ') + '\n그리고 상금 ' + money + '원을 받았다!');
}

// 레이드 배틀 한 판 (보스 Mon 을 돌려줘서 남은 체력을 볼 수 있게)
async function s2RaidBattle(b, mon, coop) {
  if (b.type === 'dyna' && !Bag.count('DYNAMAXBAND')) await say('(다이맥스 밴드가 있으면 이쪽도 다이맥스로 맞설 수 있다.)');
  if (b.type === 'tera' && !Bag.count('TERAORB')) await say('(테라스탈 오브가 있으면 이쪽도 테라스탈로 맞설 수 있다.)');
  return await startBattle({ type: 'wild', foe: [mon], raid: b.type, coop, bgm: b.type === 'dyna' ? 'SWSH Battle' : 'SV Battle', bg: b.type === 'dyna' ? 'cave2' : undefined });
}

Object.assign(SCRIPTS, {
  async s2Raid(w, c) {
    const wk = s2Week();
    const solo = s2RaidBoss(wk, false), co = s2RaidBoss(wk, true);
    await say('둥지 깊은 곳에서 강한 빛이 솟구치고 있다!\n(보스는 매주 월요일에 바뀐다. 다음 교체까지 ' + s2RaidDaysLeft() + '일)');
    const k = await ask('어느 레이드에 도전할까?', ['이번 주 레이드 (혼자)', '함께 레이드 (모두 함께)', '그만두기']);
    if (k === 0) await SCRIPTS.s2RaidSolo(w, c, wk, solo);
    else if (k === 1) await SCRIPTS.s2RaidCoop(w, c, co);
  },

  // ── 혼자 하는 주간 레이드 ──
  async s2RaidSolo(w, c, wk, b) {
    const d = SPECIES[b.sp];
    if (Flags.get('s2wr') === wk) { await say('이번 주 레이드는 이미 이겼다.\n다음 주 월요일에 새로운 포켓몬이 나타난다!'); return; }
    const ticket = Flags.has('s1raid') && !Flags.has('s1raid_used');
    await say((b.type === 'dyna' ? '붉은 빛 속에 거대한 ' : typeName(b.tera) + ' 결정으로 빛나는 ') + J.iga(d.name) + ' 보인다! (Lv.' + b.lv + ')'
      + (ticket ? '\n(시즌 1 챔피언 보상권: 이번에 잡으면 이로치·6V로 확정!)' : ''));
    if (!(await yesNo('레이드 배틀에 도전하시겠습니까?'))) return;
    const mon = new Mon(b.sp, b.lv, { gmax: b.gmax, tera: b.tera, shiny: ticket || chance(1 / 100), ivs: ticket ? [31, 31, 31, 31, 31, 31] : undefined });
    const r = await s2RaidBattle(b, mon, false);
    if (r !== 'win' && r !== 'caught') { await say('레이드 보스는 아직 둥지에 있다.\n준비를 다시 하고 도전하자!'); return; }
    Flags.set('s2wr', wk);
    if (ticket && r === 'caught') Flags.set('s1raid_used');
    await s2RaidReward([['EXPCANDYXL', 3], ['BOTTLECAP', 1], ['PPMAX', 1]], 5000);
  },

  // ── 모든 회원이 함께 하는 레이드 ──
  async s2RaidCoop(w, c, b0) {
    if (!Server.enabled || !Account.user) { await say('함께 레이드는 domang.org 에 로그인한 트레이너만 참여할 수 있다.\n(설정 패널에서 로그인)'); return; }
    let st = await s2RaidApi('');
    if (!st) { await say('지금은 함께 레이드 소식을 받을 수 없다...\n(인터넷 연결을 확인하고 다시 말을 걸어 주세요)'); return; }
    const b = s2RaidBoss(st.week, true), d = SPECIES[b.sp];
    const line = s => '모두 함께 깎은 체력: ' + Math.min(s.total, s.goal) + ' / ' + s.goal + ' (참여 ' + s.players + '명)\n내가 깎은 체력: ' + (s.me ? s.me.dmg : 0) + ' / ' + RAID_MY_CAP;
    if (st.total >= st.goal) { await say(['이번 주 함께 레이드의 ' + J.eunneun(d.name) + ' 모두의 힘으로 쓰러졌다!', line(st)]); await SCRIPTS.s2RaidClaim(st); return; }
    // 이번 주 내 몫을 다 채웠으면 싸우기 전에 알려 줌 (싸워도 서버가 더 받지 않음)
    if (st.me && st.me.dmg >= RAID_MY_CAP) { await say(['함께 레이드: ' + d.name + ' (Lv.' + b.lv + ')', line(st), '이번 주에 내가 깎을 수 있는 만큼은 다 깎았다!\n목표를 채우면 다시 말을 걸어 보상을 받자.']); return; }
    await say(['함께 레이드: ' + (b.type === 'dyna' ? '거대한 ' : typeName(b.tera) + ' 테라스탈 ') + d.name + ' (Lv.' + b.lv + ')', line(st), '쓰러뜨리지 못해도 깎은 만큼 모두의 기록에 더해진다. (한 사람이 한 주에 ' + RAID_MY_CAP + '까지)\n함께 레이드 보스는 잡을 수 없다.']);
    if (!(await yesNo('함께 레이드에 도전하시겠습니까?'))) return;
    const mon = new Mon(b.sp, b.lv, { gmax: b.gmax, tera: b.tera, shiny: false });
    const r = await s2RaidBattle(b, mon, true);
    // 깎은 비율: 이기면 100, 아니면 남은 체력으로 계산 (다이맥스로 늘어난 체력도 비율이라 그대로)
    const pct = r === 'win' ? 100 : Math.max(0, Math.min(99, Math.round((1 - mon.hp / Math.max(1, mon.maxhp)) * 100)));
    if (pct <= 0) { await say('보스에게 흠집도 내지 못했다...'); return; }
    const res = await s2RaidApi('/hit', { pct });
    if (!res) { await say('기록을 보내지 못했다... (인터넷 연결 확인)'); return; }
    if (res.error) { await say(res.error); return; }
    st = res;
    await say([J.eunneun(d.name) + '의 체력을 ' + pct + ' 깎아 모두의 기록에 더했다!', line(st)]);
    if (st.total >= st.goal) await SCRIPTS.s2RaidClaim(st);
  },
  // 목표를 채웠으면 보상 받기 (참여한 사람만, 주 1번)
  async s2RaidClaim(st) {
    if (!st.me || st.me.dmg <= 0) { await say('이번 주에는 참여하지 않아서 보상을 받을 수 없다.\n다음 주 보스에 도전해 보자!'); return; }
    if (st.me.claimed) { await say('이번 주 함께 레이드 보상은 이미 받았다.'); return; }
    const res = await s2RaidApi('/claim', {});
    if (!res || !res.ok) { await say((res && res.error) || '보상을 받지 못했다... 잠시 후 다시 말을 걸어 주세요.'); return; }
    await say('모두의 힘으로 이긴 보상이 도착했다!');
    await s2RaidReward([['GOLDBOTTLECAP', 1], ['ABILITYPATCH', 1], ['RARECANDY', 5]], 10000);
  }
});

// 함께 레이드 서버 호출. body 가 있으면 POST. 실패하면 null
async function s2RaidApi(path, body) {
  try {
    const r = await Server.api('/api/astera/raid' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    if (!r.ok && r.status !== 429) return null;
    return await r.json();
  } catch (e) { return null; }
}

// 함께 레이드 보스는 볼로 잡을 수 없음 (이기면 경험치만 받고 끝)
{
  const P = Battle.prototype;
  const _throw = P.throwBall;
  P.throwBall = async function (item) {
    if (this.o.coop) { await this.say('함께 레이드 보스에게는 볼이 통하지 않는다!'); return; }
    return _throw.call(this, item);
  };
  const _catch = P.raidCatch;
  P.raidCatch = async function () {
    if (this.o.coop) { await this.awardExp(false); this.result = 'win'; return; }
    return _catch.call(this);
  };
}

// 둥지: 모래시티 (배지 8개부터). 둥지 그림은 이번 주 혼자 레이드 보스
s2Npc('S2_MOR', 26, 20, { id: 's2_raid', sprite: 'Graphics/Characters/Object ball.png', follower: true, move: 'still', cond: () => s2Badges(8), script: 's2Raid' });
{
  const _be = World.prototype.buildEvents;
  World.prototype.buildEvents = function () {
    _be.call(this);
    const c = this.chars.find(c => c.id === 's2_raid');
    if (c) { const b = s2RaidBoss(s2Week(), false); c.sprite = monSpritePath('Followers', b.sp, false) || c.sprite; c.aura = b.type === 'dyna' ? '#ff2050' : (TYPE_COLORS[b.tera] || '#fff'); }
  };
}
