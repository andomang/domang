// ============================================================
// s2/s1reward.js - 시즌 1 기념 보상 (시즌 2 새 게임을 시작할 때 1번)
//   * 시즌 1 기록: 시즌 2 를 연 시점의 기록만 씀 (그 뒤에 시즌 1을 새로 시작한 플레이어는 보상 없음)
//       회원: 서버가 시즌 2 배포 때 떠 둔 기록(/api/astera/s1snapshot) / 비회원: 시즌 2 를 처음 연 순간 이 브라우저 기록을 떠 둠(SNAP_KEY)
//       시즌 1 기록은 읽기만 하고 절대 쓰지 않음
//   * 모두: 칭호 "시즌 1 개척자" + 기념 포켓몬 1마리(레벨 5로, 개체값·성격·이로치·특성·지닌 도구 유지, 기술은 다시) + 기념 카드
//   * 배지 4개 이상: 기념 볼 장식(잡을 때 반짝임) / 배지 8개 또는 엔딩: 칭호 "시즌 1 챔피언" + 첫 주간 레이드 이로치·6V 확정권
//   * 한 번만: 회원은 서버가 기록(kind 's1reward', 이미 있으면 409), 비회원은 이 브라우저에 기록. 시즌 2 저장에도 플래그
// ============================================================
'use strict';

// 칭호 이름 (온라인 이름표·트레이너 카드에서 씀. 서버도 이 두 개만 받아 줌)
const TITLE_NAMES = { s1p: '시즌 1 개척자', s1c: '시즌 1 챔피언' };

// 리본: 포켓몬 저장에 rb 로 남김 (원래 Mon 클래스에 붙여야 저장에서 불러온 포켓몬에도 적용 — ability.js 의 하위 클래스 문제)
const _rbToJSON = _MonCls.prototype.toJSON;
_MonCls.prototype.toJSON = function () { const o = _rbToJSON.call(this); if (this.ribbons && this.ribbons.length) o.rb = this.ribbons.slice(); return o; };
const _rbFromJSON = Mon.fromJSON;
Mon.fromJSON = function (o) { const m = _rbFromJSON(o); m.ribbons = Array.isArray(o.rb) ? o.rb.filter(x => typeof x === 'string').slice(0, 8) : []; return m; };

const S1Reward = {
  GUEST_KEY: 'astera_s1reward_guest',
  SNAP_KEY: 'astera_s1_snap_guest',   // 비회원 시즌 1 기록 사본 ('none' = 그때 기록 없음)

  // 비회원: 시즌 2 를 처음 연 순간의 시즌 1 기록을 떠 둠 (이미 떠 뒀으면 그대로). 아래 파일 끝에서 바로 부름
  snapGuest() {
    try { if (localStorage.getItem(this.SNAP_KEY) === null) localStorage.setItem(this.SNAP_KEY, localStorage.getItem(Season.s1Key('')) || 'none'); } catch (e) { }
  },

  // 시즌 1 기록 찾기 → { party, boxes, badges, seen, caught, time, champion } 또는 null
  async find() {
    let raw = null;
    try {
      if (window.Account && Account.user && window.Server && Server.enabled) {
        const r = await Server.api('/api/astera/s1snapshot');   // 시즌 2 배포 때의 시즌 1 기록 (없으면 404 = 새 플레이어)
        if (r.ok) raw = await r.json();
      } else { this.snapGuest(); const v = localStorage.getItem(this.SNAP_KEY); raw = v && v !== 'none' ? JSON.parse(v) : null; }
    } catch (e) { raw = null; }
    if (!raw || !Array.isArray(raw.party)) return null;
    const cnt = o => Object.keys(o || {}).filter(k => o[k]).length;
    return {
      party: raw.party || [], boxes: Array.isArray(raw.boxes) ? raw.boxes : [],
      badges: (raw.badges || []).length, seen: cnt(raw.seen), caught: cnt(raw.caught),
      time: raw.playTime || 0, champion: !!(raw.flags && raw.flags.champion), name: raw.name || '',
    };
  },

  // 받을 보상 구간 (배지 수·엔딩 여부)
  tier(s1) {
    const champ = s1.badges >= 8 || !!s1.champion;
    return { titles: champ ? ['s1p', 's1c'] : ['s1p'], ball: s1.badges >= 4, raid: champ };
  },

  // 시즌 1 포켓몬 기록 → 레벨 5 기념 포켓몬
  makeKeepsake(json) {
    let sp = json.s;
    // 합체한 포켓몬(큐레무·네크로즈마·버드렉스)은 합체 전 모습으로 (상대 포켓몬은 데려오지 않음)
    for (const F of Object.values(typeof FUSIONS !== 'undefined' ? FUSIONS : {})) if (Object.values(F.parts).includes(sp)) sp = F.base;
    if (!SPECIES[sp]) sp = 'EEVEE';   // 데이터에 없는 종(손상된 기록)은 이브이로
    const o = { s: sp, l: 5, iv: json.iv, na: json.na, sh: !!json.sh, g: json.g, it: json.it || null, ai: json.ai, ah: json.ah, tr: json.tr, gm: json.gm, ot: Player.name, b: json.b || 'POKEBALL', mv: [], rb: ['s1'] };
    const m = Mon.fromJSON(o);
    m.exp = expForLevel(m.data.gr, 5); m.status = null; m.happiness = 120;
    m.metMap = '시즌 1의 기억'; m.metLevel = 5; m.nickname = json.n || null;
    m.resetMoves(); m.calcStats(); m.hp = m.stats[0];
    return m;
  },

  // 서버에 "받았음" 기록 (회원). 돌려준 값: { ok, tier } / 이미 받았으면 { ok:false, dup:true }
  async claim(species) {
    if (!(window.Account && Account.user && window.Server && Server.enabled)) {
      try { if (localStorage.getItem(this.GUEST_KEY)) return { ok: false, dup: true }; localStorage.setItem(this.GUEST_KEY, String(Date.now())); } catch (e) { }
      return { ok: true, tier: null };
    }
    try {
      const r = await Server.api('/api/astera/s1reward', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ species }) });
      if (r.status === 409) return { ok: false, dup: true };
      if (!r.ok) return { ok: false };
      return { ok: true, tier: await r.json() };
    } catch (e) { return { ok: false }; }
  },

  // 보상 화면 (시즌 2 새 게임 직후). 이미 받았거나 시즌 1 기록이 없으면 아무것도 안 함
  async offer() {
    if (!Season.is2() || Flags.has('s1_reward_done')) return;
    try { if (!(window.Account && Account.user) && localStorage.getItem(this.GUEST_KEY)) return; } catch (e) { }
    const s1 = await this.find();
    if (!s1) return;
    const list = [];
    s1.party.forEach(j => list.push({ j, where: '파티' }));
    s1.boxes.forEach((b, bi) => (b || []).forEach(j => list.push({ j, where: '박스' + (bi + 1) })));
    if (!list.length) return;
    const h = Math.floor(s1.time / 3600), mi = Math.floor((s1.time % 3600) / 60);
    Audio2.playME('Key item get');
    await say(['...어? 오래된 트레이너 카드가 떨어져 있다.', '시즌 1의 기록이다!', '본 포켓몬 ' + s1.seen + '종 · 잡은 포켓몬 ' + s1.caught + '종 · 배지 ' + s1.badges + '개 · 플레이 ' + h + '시간 ' + mi + '분', '처음부터 아스테라를 함께해 준 트레이너에게 기념 선물이 있다!']);
    let pick = -1;
    while (pick < 0) {
      pick = await Game.open(new ListBox(list.map(x => '[' + x.where + '] ' + ((x.j.n) || (SPECIES[x.j.s] && SPECIES[x.j.s].name) || x.j.s) + ' Lv.' + x.j.l), { title: '시즌 2로 데려갈 포켓몬' }));
      if (pick < 0 && await yesNo('기념 포켓몬을 고르지 않고 넘어갈까요? (나중에 다시 받을 수 없어요)')) break;
    }
    const chosen = pick >= 0 ? list[pick].j : null;
    const c = await this.claim(chosen ? chosen.s : '');
    if (!c.ok) {
      if (c.dup) { Flags.set('s1_reward_done'); await say('이 계정은 이미 시즌 1 기념 선물을 받았어요.'); }
      else await say('지금은 선물을 받을 수 없어요. 인터넷 연결을 확인하고 새 게임을 다시 시작해 주세요.');
      return;
    }
    const t = c.tier || this.tier(s1);   // 회원은 서버가 시즌 1 기록으로 다시 계산한 값
    Flags.set('s1_reward_done');
    Player.titles = Array.from(new Set([...(Player.titles || []), ...(t.titles || [])].filter(x => TITLE_NAMES[x])));
    if (t.ball) Flags.set('s1ball');
    if (t.raid) Flags.set('s1raid');
    if (chosen) {
      const m = this.makeKeepsake(chosen);
      if (Player.party.length < 6) Player.party.push(m); else Storage.deposit(m);
      Player.seen[m.species] = true; Player.caught[m.species] = true;
      Audio2.playME('Pkmn get');
      await say([J.iga(m.name) + ' 시즌 2로 함께 왔다! (레벨 5부터 다시 시작해요)']);
    }
    await say(['칭호 "' + (Player.titles.map(x => TITLE_NAMES[x]).join('", "')) + '"를 얻었다!']
      .concat(t.ball ? ['시즌 1 기념 볼 장식을 얻었다! 포켓몬을 잡을 때 반짝여요.'] : [])
      .concat(t.raid ? ['시즌 2 첫 주간 레이드에서 이로치·6V 포켓몬을 확정으로 만날 수 있는 권리를 얻었다!'] : []));
    if (typeof SaveSys !== 'undefined') SaveSys.save();
  },
};
window.S1Reward = S1Reward;
if (Season.is2()) S1Reward.snapGuest();
// 시즌 1 기록은 있는데 시즌 2 기록이 없는 사람(돌아온 시즌 1 플레이어): 진행이 사라진 게 아니라고 알려 줌
if (Season.is2()) setTimeout(() => {
  try {
    const ks = Object.keys(localStorage);
    if (ks.some(k => k.startsWith('astera_save_v1')) && !ks.some(k => k.startsWith('astera_save_s2')) && typeof toast === 'function')
      toast('시즌 2 「두 개의 시간」이 열렸어요. 시즌 1 진행은 설정 패널의 "옛날 게임(시즌 1) 하기"로 이어서 할 수 있어요');
  } catch (e) { }
}, 2500);
