// ============================================================
// s2/story_act1.js - 시즌 2 1막 이야기: 도입 → 스타터 → 카이 첫 배틀 → 1번 도로 → 이음 체육관(풀)
//   * 시즌 2일 때만 동작. 시즌 1 스크립트(SCRIPTS.professor 등)는 건드리지 않고 s2 로 시작하는 새 스크립트를 씀
//   * 'starter'·'pokedex'·'starterId' 같은 공통 플래그는 시즌 2 저장에도 그대로 씀 (메뉴·도감 등 공통 기능이 이 플래그를 봄)
//   * 설정: 200년 전 가라앉았던 대륙이 떠오른 건 "시간의 닻"이 부서졌기 때문. 곳곳에 과거가 겹쳐 보이는 균열이 생긴다
// ============================================================
'use strict';

// ------------------------------------------------------------
// 체육관 관장 (시즌 2). 형식은 world.js 의 GYM_LEADERS 와 같음
// ------------------------------------------------------------
const S2_GYMS = [
  { name: '버들', cls: '체육관 관장', sprite: 'AROMALADY', badge: '새싹 배지', type: 'GRASS', bgm: 'HGSS 143 Battle! (Gym Leader Johto)', money: 1300,
    team: [['BUDEW', 11], ['SMOLIV', 12], ['FOMANTIS', 13]], reward: 'MIRACLESEED', rewardN: 1,
    before: '어서 오렴. 나는 이음 체육관 관장 버들.\n떠오른 땅에 처음 뿌리내린 풀처럼, 내 포켓몬도 쉽게 꺾이지 않는단다.',
    after: '후후, 뿌리째 흔들렸구나.\n이 새싹 배지를 받으렴.' },
];
const S2_PROF = '한별 박사';

// ------------------------------------------------------------
// 새 게임 기본값: 시즌 2는 S2_HOME 에서 시작하고, 기절하면 집으로
// ------------------------------------------------------------
const _s2NewPlayer = newPlayer;
// eslint-disable-next-line no-global-assign
newPlayer = function () {
  const p = _s2NewPlayer();
  if (Season.is2()) { p.season = 2; p.map = 'S2_HOME'; p.lastHeal = { map: 'S2_HOME', x: 9, y: 8, ret: null }; p.titles = []; }
  return p;
};
// 실내에서 나갈 곳이 비어 있으면 시즌 2는 새벽마을 우리 집 앞으로 (시즌 1 기본값은 시즌 1 새벽마을)
const _s2ExitInterior = World.prototype.exitInterior;
World.prototype.exitInterior = function () {
  if (Season.is2() && !Player.returnPoint) Player.returnPoint = { map: 'S2_DAWN', x: 5, y: 7 };
  return _s2ExitInterior.call(this);
};

// ------------------------------------------------------------
// 도입 (이름·성별 정하기) — 시즌 2 설정으로
// ------------------------------------------------------------
const _s2IntroFlow = introFlow;
// eslint-disable-next-line no-global-assign
introFlow = async function () {
  if (!Season.is2()) return _s2IntroFlow();
  await Game.fade(1, 20);
  Player = newPlayer();
  Player.started = new Date().toLocaleDateString('ko-KR');
  const sc = new IntroScene(); Game.scene = sc;
  Audio2.playBGM('HGSS 158 National Park');
  await Game.fade(0, 20);
  const P = { speaker: S2_PROF };
  await say(['안녕! 포켓몬스터의 세계에 온 것을 환영한다!', '나는 한별. "아스테라 탐사대"를 이끄는 포켓몬 박사란다.'], P);
  sc.show = 'mon'; Audio2.cry('EEVEE');
  await say(['200년 전, 이 바다 아래로 한 대륙이 가라앉았단다.', '그리고 얼마 전... 그 대륙이 다시 떠올랐지. 그게 바로 아스테라야.', '대륙이 떠오른 뒤로 곳곳에서 이상한 일이 일어나고 있어.', '200년 전의 풍경이 잠깐씩 겹쳐 보이고, 옛날에만 살던 포켓몬이 나타나기도 하지.', '우리는 그 틈을 "균열"이라고 부른단다.'], P);
  sc.show = 'gender';
  const g = await ask('자, 너에 대해 알려 주겠니?\n너는 남자니? 여자니?', ['남자', '여자'], { speaker: S2_PROF, cancel: null });
  Player.gender = g === 1 ? 'F' : 'M';
  sc.show = 'player';
  await say('그래, 이름은 뭐라고 하니?', P);
  Player.name = await promptName('당신의 이름은?', Player.gender === 'F' ? '하나' : '레오', 7);
  await say([Player.name + '! 좋은 이름이구나!', '너는 개척민 2세대. 이 대륙에서 태어나고 자랐지.', '옆집 카이는 옛날이야기라면 사족을 못 쓰는 녀석이야. 둘은 좋은 라이벌이 될 거란다.', '이 대륙이 왜 떠올랐는지... 그 답을 함께 찾아 주겠니?', '자, ' + Player.name + '! 두 개의 시간이 겹친 대륙에서 너만의 이야기가 시작된다!'], P);
  await Game.fade(1, 30);
  const [m, x, y] = Season.startMap();
  startWorld(m, x, y, 'down');
  await Game.fade(0, 30);
  await say('...!\n(오늘은 탐사대 연구소에서 첫 포켓몬을 받기로 한 날이다!)');
  // 시즌 1 기록이 있으면 기념 보상 화면 (s2/s1reward.js)
  if (typeof S1Reward !== 'undefined') await S1Reward.offer();
};

// ------------------------------------------------------------
// 스크립트
// ------------------------------------------------------------
Object.assign(SCRIPTS, {
  async s2BlockNoStarter(w) {
    await say('잠깐! 포켓몬 없이 풀숲에 들어가면 위험해!\n바닷가 쪽 탐사대 연구소에 먼저 들러 보렴!', { speaker: '마을 사람' });
    await walkSteps(w.player, 'down', 1);
  },
  async s2Mom(w) {
    if (!Flags.has('s2_starter')) {
      await say(['일어났구나, ' + Player.name + '!', '오늘 한별 박사님이 연구소로 오라고 하셨지?\n선착장 바로 위 큰 건물이 연구소란다.', '카이는 벌써 나갔더라. 서두르렴!'], { speaker: '엄마' });
      return;
    }
    await say('어머, 돌아왔구나! 조금 쉬었다 가렴.', { speaker: '엄마' });
    await Game.fade(1, 12);
    Player.party.forEach(m => m.heal());
    await Audio2.playME('Pkmn healing');
    await Game.fade(0, 12);
    await say('포켓몬들이 모두 건강해졌어! 힘내렴, ' + Player.name + '!', { speaker: '엄마' });
  },
  async s2Prof(w) {
    if (!Flags.has('s2_starter')) {
      if (!Flags.has('s2_met_prof')) {
        Flags.set('s2_met_prof');
        await say(['오, ' + Player.name + '! 기다리고 있었단다.', '마을 아래쪽 돌기둥 봤지? 대륙이 떠오를 때부터 저기 서 있던 거란다.', '거기 새겨진 글자를 겨우 조금 읽었는데... "시간의 닻"이라는 말이 있더구나.', '이 대륙을 바다 밑에 붙잡아 두던 무언가일지도 몰라.', '그걸 알아내려면 대륙 구석구석을 다닐 트레이너가 필요하단다.', '저기 테이블 위 몬스터볼 중에서 한 마리를 골라 보렴!'], { speaker: S2_PROF });
      } else await say('테이블 위의 몬스터볼에서 한 마리를 골라 보렴!', { speaker: S2_PROF });
      return;
    }
    if (!Flags.has('s2_rival1')) { await SCRIPTS.s2LabRivalBattle(w); return; }
    const n = Object.keys(Player.caught).length;
    if (Player.badges.includes(S2_GYMS[0].badge)) await say(['새싹 배지를 받았구나! 대단하다.', '돌기둥이 반응했다고? ...역시 배지와 관계가 있었군.', '2번 도로 공사가 끝나면 물결항으로 가 보렴. 그곳 등대에도 같은 글자가 있다는구나.'], { speaker: S2_PROF });
    else await say(['도감은 잘 채우고 있니? 지금 ' + n + '마리를 잡았구나!', '이음시티의 버들 관장에게 도전해 보렴. 1번 도로를 따라 북쪽이란다.'], { speaker: S2_PROF });
  },
  async s2LabRival(w) {
    if (!Flags.has('s2_starter')) await say(['왔냐, ' + Player.name + '? 늦었잖아!', '나 오늘 새벽에 돌기둥 사진 찍었다? 글자가 살짝 빛났다니까!', '아무튼 박사님이 포켓몬 주신대. 먼저 골라.'], { speaker: RIVAL_NAME });
    else if (!Flags.has('s2_rival1')) await SCRIPTS.s2LabRivalBattle(w);   // 스타터만 받고 새로고침한 기록
    else await say('흥, 다음엔 꼭 이긴다!', { speaker: RIVAL_NAME });
  },
  async s2StarterBall(w, c, i) {
    const sp = STARTERS[i], d = SPECIES[sp];
    const viewer = new MonViewer(sp);
    Game.ui.push(viewer);
    Audio2.cry(sp);
    const yes = await yesNo(d.t.map(typeName).join('/') + ' 타입의 ' + J.eulreul(d.name) + ' 고르겠니?', { speaker: S2_PROF });
    Game.ui.splice(Game.ui.indexOf(viewer), 1);
    if (!yes) return;
    const mon = new Mon(sp, 5, { ot: Player.name, metMap: '탐사대 연구소', shiny: false });
    mon.ot = Player.name;
    Player.party.push(mon);
    Player.seen[sp] = true; Player.caught[sp] = true;
    Flags.set('s2_starter'); Flags.set('starter'); Flags.set('starterId', sp);
    Audio2.playME('Pkmn get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 한별 박사에게서 ' + J.eulreul(d.name) + ' 받았다!');
    if (await yesNo(d.name + '에게 이름을 붙여 주겠니?')) { const n = await promptName(d.name + '의 이름', d.name); if (n && n !== d.name) mon.nickname = n; }
    w.refreshEvents(); w.setupFollower(true);
    await SCRIPTS.s2LabRivalBattle(w);
  },
  // 카이 첫 배틀 → 도감·몬스터볼
  async s2LabRivalBattle(w) {
    const rival = w.chars.find(x => x.id === 's2_lab_rival');
    const rs = RIVAL_COUNTER[Flags.get('starterId') || 'BULBASAUR'];
    await say('그럼 난 이 녀석! ' + SPECIES[rs].name + ', 너로 정했다!', { speaker: RIVAL_NAME });
    await say(['잠깐, ' + Player.name + '!', '옛날 트레이너들은 포켓몬을 받으면 바로 승부했대. 우리도 해 보자!'], { speaker: RIVAL_NAME });
    if (rival) rival.dir = 'right';
    const foe = rivalTeam(1).map(([s, l]) => makeTrainerMon(s, l, 5));
    const r = await startBattle({ type: 'trainer', foe, trainer: { name: RIVAL_NAME, cls: '라이벌', sprite: 'COOLTRAINER_M', money: 300, afterBattle: '쳇, 제법인데?' }, bgm: 'XY Rival', canLose: true });
    if (r === 'win') await say('쳇... 처음이니까 봐준 거야!', { speaker: RIVAL_NAME });
    else await say('하하! 역시 내가 더 강하지!', { speaker: RIVAL_NAME });
    Player.party.forEach(m => m.heal());
    await say(['난 돌기둥 글자를 다 읽어 낼 거야. 옛날 사람들이 뭘 남겼는지 궁금하거든.', '먼저 간다, ' + Player.name + '!'], { speaker: RIVAL_NAME });
    if (rival) { await walkTo(w, rival, rival.x, rival.y + 1); await walkTo(w, rival, 6, rival.y); await walkTo(w, rival, 6, 12); rival.visible = false; }
    Flags.set('s2_rival1');
    w.refreshEvents();
    await say(['좋은 승부였단다!', '그럼 이걸 받으렴. 탐사대용 포켓몬 도감이야!'], { speaker: S2_PROF });
    Audio2.playME('Key item get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 포켓몬 도감을 받았다!');
    Flags.set('pokedex');
    Bag.add('POKEBALL', 5);
    await say(['몬스터볼 5개도 줄게.', '1번 도로를 따라 북쪽으로 가면 이음시티가 있단다.', '그곳 체육관의 버들 관장은 개척 1세대라 옛 기록을 많이 알고 있단다. 돌기둥 이야기도 알지 모르지.'], { speaker: S2_PROF });
  },
  // 새벽마을 돌기둥: 배지 1개를 얻으면 처음으로 빛남 (1막 복선)
  async s2Pillar(w) {
    if (Player.badges.includes(S2_GYMS[0].badge)) {
      if (!Flags.has('s2_pillar_glow')) {
        Flags.set('s2_pillar_glow');
        Audio2.se('Battle ability');
        await Game.flash(2);
        await say(['...!', '돌기둥의 글자 하나가 새싹 배지에 반응해 희미하게 빛나기 시작했다!', '"...닻... 여덟... 다시..."', '읽을 수 있는 건 여기까지다.']);
      } else await say('돌기둥의 글자 하나가 희미하게 빛나고 있다. 나머지 글자는 아직 어둡다.');
      return;
    }
    await say(['오래된 돌기둥이다.', '알 수 없는 글자가 빼곡히 새겨져 있다. 바닷물에 닳은 흔적이 있다.']);
  },
  // 이음 체육관 (형식은 main.js gymLeader 와 같고, 관장 표만 S2_GYMS)
  async s2GymLeader(w, c, i) {
    const L = S2_GYMS[i];
    if (Player.badges.includes(L.badge)) { await say(['다시 보니 반갑구나.', '새벽마을 돌기둥 말이니? ...내가 어릴 적에도 그 돌은 빛난 적이 없었단다.'], { speaker: L.name }); return; }
    await say(L.before.split('\n'), { speaker: L.name });
    const foe = buildTeam(L.team, 20);
    const r = await startBattle({ type: 'trainer', foe, trainer: { name: L.name, cls: L.cls, sprite: L.sprite, money: L.money, leader: true, afterBattle: L.after.split('\n')[0] }, bgm: L.bgm });
    if (r !== 'win') return;
    Player.badges.push(L.badge);
    Flags.set('s2_badge' + (i + 1));
    Audio2.playME('Badge get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + L.name + '에게서 ' + J.eulreul(L.badge) + ' 받았다!');
    if (ITEMS[L.reward]) {
      Bag.add(L.reward, L.rewardN);
      await say(L.after.split('\n').slice(1).concat(['이것도 받아 두렴. 풀 타입 기술을 강하게 해 준단다.']), { speaker: L.name });
      Audio2.playME('Item get');
      await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + itemName(L.reward) + ' ' + L.rewardN + '개를 받았다!');
    }
    await say(['그런데 말이야... 네가 배지를 받는 순간, 저 멀리 바닷가 쪽 하늘이 잠깐 밝아지더구나.', '새벽마을 돌기둥에 한번 가 보렴. 평생 이 땅에서 산 나도 처음 보는 일이란다.'], { speaker: L.name });
  },
  // ── 사이드 퀘스트: 잃어버린 몬스터볼 ──
  async s2QuestLostBall(w) {
    const S = '소년';
    if (Flags.has('s2_q_lostball_done')) { await say('할아버지 몬스터볼, 이젠 절대 안 잃어버릴 거야!', { speaker: S }); return; }
    if (Flags.has('s2_q_lostball_found')) {
      await say(['그거! 할아버지가 개척선에서 쓰시던 몬스터볼이야!', '정말 고마워! 이거 받아.'], { speaker: S });
      Flags.set('s2_q_lostball_done');
      Bag.add('GREATBALL', 3); Audio2.playME('Item get');
      await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 슈퍼볼 3개를 받았다!');
      return;
    }
    if (!Flags.has('s2_q_lostball')) {
      Flags.set('s2_q_lostball');
      await say(['흑... 할아버지가 주신 몬스터볼을 잃어버렸어.', '1번 도로 북쪽 풀숲에서 놀다가 떨어뜨린 것 같아.', '찾아 주면 정말 고마울 거야!'], { speaker: S });
      w.refreshEvents && w.refreshEvents();
      return;
    }
    await say('1번 도로 북쪽 풀숲 어딘가에 있을 거야...', { speaker: S });
  },
  async s2LostBallPickup(w, c) {
    Flags.set('s2_q_lostball_found');
    Audio2.playME('Item get');
    await say(['낡은 몬스터볼을 주웠다!', '"개척선 7호"라고 새겨져 있다. 이음시티 소년의 것 같다.']);
    w.refreshEvents();
  },
  // ── 사이드 퀘스트: 할머니의 옛이야기 (포켓몬 5종을 잡아 오면 선물) ──
  async s2QuestGranny(w) {
    const S = '할머니', n = Object.keys(Player.caught).filter(k => Player.caught[k]).length;
    if (Flags.has('s2_q_granny_done')) { await say(['옛날 아스테라엔 하늘을 가르는 커다란 포켓몬이 살았다고 하지.', '언젠가 네가 보게 될지도 모르겠구나.'], { speaker: S }); return; }
    if (!Flags.has('s2_q_granny')) {
      Flags.set('s2_q_granny');
      await say(['우리 할머니의 할머니는 가라앉기 전의 아스테라에서 살았단다.', '그때는 지금 없는 포켓몬이 아주 많았다더구나.', '이 늙은이에게 포켓몬을 5종 잡아서 보여 주겠니? 옛이야기 하나 더 해 주마.'], { speaker: S });
      return;
    }
    if (n < 5) { await say('지금 ' + n + '종이구나. 5종을 모으면 다시 오렴.', { speaker: S }); return; }
    await say(['오오, 벌써 5종이나! 장하구나.', '옛 기록엔 "시간의 닻은 여덟 개의 빛으로 묶여 있다"고 적혀 있었단다.', '체육관 배지가 여덟 개인 것도 우연이 아닐지 몰라.', '이건 내가 아끼던 거란다. 받으렴.'], { speaker: S });
    Flags.set('s2_q_granny_done');
    Bag.add('RARECANDY', 1); Audio2.playME('Item get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 이상한사탕을 받았다!');
  },
});

// ------------------------------------------------------------
// 퀘스트 화면: 시즌 2 목록
// ------------------------------------------------------------
const _s2Main = mainQuests, _s2Side = sideQuests, _s2Act = activities;
// eslint-disable-next-line no-global-assign
mainQuests = function () {
  if (!Season.is2()) return _s2Main();
  return [
    { id: 's2_starter', title: '첫 포켓몬 받기', where: 'S2_DAWN', desc: '새벽마을 선착장 위 탐사대 연구소에서 한별 박사에게 첫 파트너 포켓몬을 받자.', done: () => Flags.has('s2_starter') },
    { id: 's2_rival1', title: '카이와 첫 승부', where: 'S2_DAWN', desc: '연구소에서 카이와 첫 승부를 하고 포켓몬 도감을 받자.', done: () => Flags.has('s2_rival1') },
    { id: 's2_gym1', title: '1번째 체육관: 이음시티', where: 'S2_EUM', desc: '1번 도로를 지나 이음시티 체육관 관장 버들(풀 타입)에게 이겨 새싹 배지를 받자.', done: () => Player.badges.includes(S2_GYMS[0].badge) },
    { id: 's2_pillar', title: '빛나는 돌기둥', where: 'S2_DAWN', desc: '버들 관장이 본 빛의 정체는? 새벽마을의 오래된 돌기둥을 조사하자.', done: () => Flags.has('s2_pillar_glow') },
    { id: 's2_next', title: '다음 이야기 준비 중', where: 'S2_EUM', desc: '2번 도로 공사가 끝나면 물결항으로 갈 수 있다. (시즌 2 다음 업데이트)', done: () => false },
  ];
};
// eslint-disable-next-line no-global-assign
sideQuests = function () {
  if (!Season.is2()) return _s2Side();
  return [
    { id: 's2_lostball', giver: ['s2QuestLostBall'], title: '잃어버린 몬스터볼', where: 'S2_EUM', reward: '슈퍼볼 3개',
      desc: '이음시티 소년이 1번 도로 북쪽 풀숲에 떨어뜨린 할아버지의 몬스터볼을 찾아 주자.', avail: () => true, done: () => Flags.has('s2_q_lostball_done') },
    { id: 's2_granny', giver: ['s2QuestGranny'], title: '할머니의 옛이야기', where: 'S2_EUM', reward: '이상한사탕',
      desc: '이음시티 할머니에게 포켓몬 5종을 잡아 보여 드리고 가라앉기 전의 아스테라 이야기를 듣자.',
      progress: () => Object.keys(Player.caught).filter(k => Player.caught[k]).length + ' / 5', avail: () => true, done: () => Flags.has('s2_q_granny_done') },
  ];
};
// eslint-disable-next-line no-global-assign
activities = function () { return Season.is2() ? [] : _s2Act(); };

// ------------------------------------------------------------
// 지도·공중날기: 시즌 2는 아스테라 전체 지도 그림을 보여 주고, 공중날기는 다음 업데이트까지 막음
// ------------------------------------------------------------
class S2RegionMap extends Win {
  constructor() { super(); this.img = new Image(); this.img.src = 'game/s2/region.png'; }
  update() { if (Input.trig('A') || Input.trig('B')) { SE.cancel(); this.close(); } }
  draw(ctx) {
    ctx.fillStyle = '#1d5a80'; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    // 1400x1000 그림을 화면 너비에 맞춰 줄임 (512x366)
    if (this.img.complete && this.img.naturalWidth) ctx.drawImage(this.img, 0, 9, SCREEN_W, Math.round(SCREEN_W * 1000 / 1400));
    const here = Game.world && Game.world.def && Game.world.def.name;
    if (here) text(ctx, '현재 위치: ' + here, 8, SCREEN_H - 22, { size: 16, ...WHITE_TEXT });
  }
}
const _s2SmRun = StartMenu.prototype.run;
StartMenu.prototype.run = async function (k) {
  if (Season.is2() && k === 'map') { await Game.open(new S2RegionMap()); return; }
  if (Season.is2() && k === 'fly') { await say('시즌 2의 공중날기는 다음 업데이트에서 열립니다!'); return; }
  return _s2SmRun.call(this, k);
};
