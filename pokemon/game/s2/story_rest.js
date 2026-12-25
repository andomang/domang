// ============================================================
// s2/story_rest.js - 시즌 2 2막·3막·리그·엔딩 이야기 (맵은 s2/maps_rest.js)
//   * 줄거리: 배지가 하나 모일 때마다 새벽마을 돌기둥(시간의 닻 기록)의 글자가 하나씩 빛남
//       2막: 물결항 등대 돌판 → 화강 광산의 첫 균열(균열단 간부 리나) → 별빛 천문대(박사가 닻의 정체를 밝힘, 카이와 다툼)
//       3막: 옛 수도 아스텔이 200년 전으로 겹침 → 균열단에 들어간 카이 → 과거에 갇힌 연 관장이 진실을 알려 줌
//            → 배지 8개 → 거울 호수 닻의 탑: 보스 제로스 → 돌아온 카이 → 시간의 신 디아루가 → 닻을 다시 세울지 고름
//       리그: 카이 마지막 승부 → 사천왕 → 챔피언 아리아 → 명예의 전당 → 엔딩 후(균열 지대·배틀 타워·전설)
//   * 시즌 2일 때만 보이는 맵·실내에서만 불리므로 시즌 1 진행에는 영향 없음
// ============================================================
'use strict';

// ------------------------------------------------------------
// 체육관 관장 2~8 (1번 버들은 story_act1.js)
//   req: 도전 조건 (거짓이면 reqText 로 돌려보냄) / gimmick: 관장이 쓰는 배틀 기믹 / onWin: 이긴 뒤 이야기
// ------------------------------------------------------------
S2_GYMS.push(
  { name: '해미', cls: '체육관 관장', sprite: 'LEADER_Nessa2', badge: '물결 배지', type: 'WATER', bgm: 'XY Gym Battle', money: 2200,
    team: [['FINIZEN', 19], ['ARROKUDA', 20], ['CHEWTLE', 20], ['WIGLETT', 21]], reward: 'MYSTICWATER', rewardN: 1,
    before: '어서 와! 나는 물결 체육관 관장 해미.\n대륙이 떠오르던 날, 바다는 두 번 빛났어. 그 물결처럼 쉬지 않고 밀어붙일게!',
    after: '파도에 휩쓸린 건 나였네!\n물결 배지야. 등대의 돌판도 이제 네게 반응할지 몰라.',
    rewardText: '물 타입 기술을 강하게 해 주는 신비의물방울이야.',
    again: ['등대지기 할아버지를 만나 봤어?', '배지를 가진 사람이 돌판에 손을 대면 글자가 빛난대!'] },
  { name: '단우', cls: '체육관 관장', sprite: 'LEADER_Brock2', badge: '화강 배지', type: 'ROCK', bgm: 'XY Gym Battle', money: 2800,
    team: [['NACLSTACK', 26], ['CARKOL', 26], ['BOLDORE', 27], ['LYCANROC', 29]], reward: 'HARDSTONE', rewardN: 1,
    req: () => Flags.has('s2_mine_admin'),
    reqText: ['미안하다, 지금은 도전을 받을 때가 아니야.', '광산 깊은 곳에 균열이 열리고 균열단이 들어갔다.', '광부들이 갇혀 있을지도 몰라. ...자네가 먼저 광산을 살펴봐 주겠나? 마을 오른쪽 아래 입구다.'],
    before: '광산을 구해 줘서 고맙다. 이제 정식으로 상대하지!\n나는 화강 체육관 관장 단우. 붉은 화강암처럼 단단한 승부를 보여 주마!',
    after: '훌륭하다! 바위도 결국 갈라지는군.\n화강 배지다. 4번 도로도 이제 열어 두겠다.',
    rewardText: '바위 타입 기술을 강하게 해 주는 딱딱한돌이다.',
    again: ['광산 균열이 닫힌 자리에서 오래된 포켓몬이 나타났다더군.', '별빛시티 천문대의 박사라면 그 이유를 알지도 몰라.'] },
  { name: '소리', cls: '체육관 관장', sprite: 'LEADER_Sabrina2', badge: '별빛 배지', type: 'PSYCHIC', bgm: 'XY Gym Battle', money: 3400, gimmick: 'mega',
    team: [['ESPATHRA', 33], ['KIRLIA', 32], ['MEDICHAM', 33], ['ALAKAZAM', 35, { item: 'ALAKAZITE' }]], reward: 'TWISTEDSPOON', rewardN: 1,
    req: () => Flags.has('s2_obs1'),
    reqText: ['...별이 아직 너를 모르는구나.', '먼저 천문대의 한별 박사를 만나고 오렴. 그분이 너를 기다리고 있어.'],
    before: '별이 네가 올 거라고 속삭였어.\n나는 별빛 체육관 관장 소리. 메가진화의 빛, 너도 감당할 수 있을까?',
    after: '네 별이 내 별보다 밝았구나.\n별빛 배지를 받아. 천문대에 다시 가 보렴. 별자리 "닻"의 네 번째 별이 켜졌을 테니.',
    rewardText: '에스퍼 타입 기술을 강하게 해 주는 휘어진스푼이야.',
    again: ['카이라는 아이가 천문대에서 박사님과 크게 다퉜다더라.', '과거를 지키고 싶은 마음... 나도 조금은 알 것 같아.'] },
  { name: '하늘', cls: '체육관 관장', sprite: 'LEADER_Falkner2', badge: '바람 배지', type: 'FLYING', bgm: 'XY Gym Battle', money: 4000,
    team: [['SQUAWKABILLY', 37], ['FLAMIGO', 37], ['ORICORIO', 38], ['CORVIKNIGHT', 38], ['ALTARIA', 40]], reward: 'SHARPBEAK', rewardN: 1,
    before: '바람언덕까지 올라온 걸 환영해!\n나는 하늘. 풍차를 돌리는 바람처럼 너를 날려 보내 주지!',
    after: '바람이 네 편이었구나.\n바람 배지야. 이제 포켓몬과 함께 가 본 마을로 날아갈 수 있어!',
    rewardText: '비행 타입 기술을 강하게 해 주는 예리한부리야.',
    onWin: async () => {
      Flags.set('s2_fly');
      await say(['메뉴의 "공중날기"를 쓰면 한 번 가 본 마을로 바로 날아갈 수 있어.', '서쪽 잿빛길 너머가 옛 수도 아스텔이야. 요즘 그곳 하늘이 보랏빛으로 물들어 있더라.'], { speaker: '하늘' });
    },
    again: ['공중날기는 잘 쓰고 있지?', '아스텔의 보랏빛 하늘... 연 관장이 걱정이야.'] },
  { name: '연', cls: '체육관 관장', sprite: 'LEADER_Morty2', badge: '옛빛 배지', type: 'GHOST', bgm: 'XY Gym Battle', money: 4600, gimmick: 'tera',
    team: [['BANETTE', 42], ['MIMIKYU', 42], ['HOUNDSTONE', 43], ['GENGAR', 43], ['CERULEDGE', 45, { tera: 'GHOST' }]], reward: 'SPELLTAG', rewardN: 1,
    req: () => Flags.has('s2_ast_fixed'),
    reqText: ['...'],
    before: '과거에서 나를 데려와 줘서 고마워.\n나는 아스텔 체육관 관장 연. 이번엔 지금의 아스텔을 걸고 승부하자. 테라스탈의 빛까지 보여 줄게!',
    after: '지금을 사는 사람의 힘이구나.\n옛빛 배지야. 200년 전의 빛과 지금의 빛, 둘 다 기억해 주렴.',
    rewardText: '고스트 타입 기술을 강하게 해 주는 저주의부적이야.',
    again: ['닻은 번영을 막은 게 아니라 혼란을 멈춘 거였어.', '그걸 제로스에게도 알려 줘야 해.'] },
  { name: '겨울', cls: '체육관 관장', sprite: 'LEADER_Melon2', badge: '서리 배지', type: 'ICE', bgm: 'XY Gym Battle', money: 5200, gimmick: 'dyna',
    team: [['FROSMOTH', 46], ['CETITAN', 46], ['BEARTIC', 47], ['BAXCALIBUR', 47], ['LAPRAS', 49, { gmaxF: true }]], reward: 'NEVERMELTICE', rewardN: 1,
    before: '북쪽 끝까지 잘 왔구나. 몸은 좀 녹였니?\n나는 서리 체육관 관장 겨울. 오로라 아래에서 거대해진 내 포켓몬을 보여 주마!',
    after: '얼음이 녹아 버렸네. 따뜻한 승부였어.\n서리 배지란다. 남쪽 빙하골을 지나면 모래시티야.',
    rewardText: '얼음 타입 기술을 강하게 해 주는 녹지않는얼음이란다.',
    again: ['오로라가 뜨는 밤엔 하늘에 닻 모양 별자리가 보여.', '일곱 개의 별이 밝게 빛나고 있더구나.'] },
  { name: '황토', cls: '체육관 관장', sprite: 'LEADER_Giovanni', badge: '대지 배지', type: 'GROUND', bgm: 'Battle Gym Leader', money: 6000, gimmick: 'mega',
    team: [['HIPPOWDON', 50], ['KROOKODILE', 50], ['EXCADRILL', 51], ['CLODSIRE', 51], ['GARCHOMP', 53, { item: 'GARCHOMPITE' }]], reward: 'SOFTSAND', rewardN: 1,
    before: '일곱 개의 배지라... 여기까지 온 트레이너는 오랜만이군.\n나는 모래 체육관 관장 황토. 이 땅의 가장 깊은 곳까지 흔들어 주지!',
    after: '...대지가 너를 인정했다.\n대지 배지다. 이로써 여덟 개의 빛이 모두 모였군.',
    rewardText: '땅 타입 기술을 강하게 해 주는 부드러운모래다.',
    onWin: async () => {
      Audio2.se('Battle ability');
      await Game.flash(2);
      await say(['...!', '멀리 동쪽 하늘에서 여덟 줄기 빛이 한 점으로 모이는 것이 보인다.']);
      await say(['저기가 거울 호수... 닻의 탑이 있는 곳이다.', '균열단 보스도 그 빛을 봤겠지. 서둘러라!'], { speaker: '황토' });
    },
    again: ['동쪽 모래바람길 끝이 거울 호수다.', '닻의 탑에서 무슨 일이 일어나든, 넌 혼자가 아니다.'] },
);

// 관장 대사 (2~8번): 1번(버들)은 story_act1.js 의 원래 스크립트 그대로
const _s2Gym1 = SCRIPTS.s2GymLeader;
SCRIPTS.s2GymLeader = async function (w, c, i) {
  if (!i) return _s2Gym1(w, c, i);
  const L = S2_GYMS[i], S = { speaker: L.name };
  if (Player.badges.includes(L.badge)) { await say(L.again, S); return; }
  if (L.req && !L.req()) { await say(L.reqText, S); return; }
  await say(L.before.split('\n'), S);
  const r = await startBattle({ type: 'trainer', foe: buildTeam(L.team, 20 + i), trainer: { name: L.name, cls: L.cls, sprite: L.sprite, money: L.money, leader: true, gimmick: L.gimmick, afterBattle: L.after.split('\n')[0] }, bgm: L.bgm });
  if (r !== 'win') return;
  Player.badges.push(L.badge);
  Flags.set('s2_badge' + (i + 1));
  Audio2.playME('Badge get');
  await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + L.name + '에게서 ' + J.eulreul(L.badge) + ' 받았다!');
  await say(L.after.split('\n').slice(1), S);
  if (ITEMS[L.reward]) {
    Bag.add(L.reward, L.rewardN);
    await say(['이것도 받아 둬.', L.rewardText], S);
    Audio2.playME('Item get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + itemName(L.reward) + ' ' + L.rewardN + '개를 받았다!');
  }
  await say('(멀리 새벽마을 쪽에서 돌기둥의 글자가 하나 더 빛나는 것 같다... ' + Player.badges.length + ' / 8)');
  if (L.onWin) await L.onWin(w);
};

// ------------------------------------------------------------
// 체육관 실내 (템플릿 자리는 maps_rest.js 의 S2_GYM_TMPL)
// ------------------------------------------------------------
const s2GT = (sprite, cls, name, team, before, after) => ({ sprite, cls, name, team, before, after });
s2Gym('S2_MUL_GYM', 'gym2', '물결 체육관', 'HGSS 158 National Park', 'watergym', 1, ['어서 와, 도전자!', '해미 관장은 물 타입! 전기·풀 타입 기술이 잘 통해!'],
  [s2GT('SWIMMER_F', '수영팬티', '물보라', [['ARROKUDA', 17], ['FINIZEN', 18]], '관장님 수영장에 온 걸 환영해!', '물살이 거꾸로 흘렀어...')]);
s2Gym('S2_HWA_GYM', 'gym1', '화강 체육관', 'HGSS 158 National Park', 'rockgym', 2, ['어서 와, 도전자!', '단우 관장은 바위 타입! 물·풀·격투·강철·땅 타입 기술을 노려!'],
  [s2GT('HIKER', '등산가', '바위솔', [['NACLI', 24], ['ROLYCOLY', 25]], '단단한 바위 맛 좀 봐라!', '바위에 금이 갔다...')]);
s2Gym('S2_BYE_GYM', 'hall', '별빛 체육관', 'HGSS 158 National Park', 'psygym', 3, ['어서 와, 도전자!', '소리 관장은 에스퍼 타입! 벌레·고스트·악 타입 기술이 잘 통해!'],
  [s2GT('PSYCHIC_M', '초능력자', '예지', [['KADABRA', 30], ['KIRLIA', 31]], '네가 질 미래가 보인다!', '미래가 바뀌었다...'),
   s2GT('PSYCHIC_F', '초능력자', '별님', [['ESPATHRA', 31], ['GOTHORITA', 31]], '별이 네 이름을 불러.', '별이 너를 골랐구나.')]);
s2Gym('S2_BAR_GYM', 'gym1', '바람언덕 체육관', 'HGSS 158 National Park', 'cliff', 4, ['어서 와, 도전자!', '하늘 관장은 비행 타입! 전기·얼음·바위 타입 기술을 노려!'],
  [s2GT('BIRDKEEPER', '새조련사', '깃털', [['TRANQUILL', 35], ['FLETCHINDER', 36]], '관장님 바람을 타 보겠어?', '깃털이 다 빠졌다...')]);
s2Gym('S2_AST_GYM', 'hall', '아스텔 체육관', 'HGSS 158 National Park', 'tomb', 5, ['...어서 와, 도전자.', '연 관장님은 거리 한가운데 균열이 생긴 뒤로 보이지 않아요...', '돌아오시면 고스트 타입! 악·고스트 타입 기술이 잘 통해요.'],
  [s2GT('CHANNELER', '기도사', '그믐', [['HAUNTER', 40], ['SINISTEA', 40]], '관장님의 목소리가 과거에서 들려...', '목소리가 가까워졌어.'),
   s2GT('CHANNELER', '기도사', '혼불', [['DUSCLOPS', 41], ['GOLURK', 41]], '이 체육관엔 200년 된 영혼이 있어!', '영혼이 웃었어...')]);
s2Gym('S2_SEO_GYM', 'gym_ice', '서리 체육관', 'HGSS 158 National Park', 'icegym', 6, ['어서 와, 도전자!', '겨울 관장은 얼음 타입! 불꽃·격투·바위·강철 타입 기술을 노려!'],
  [s2GT('ACETRAINER2_F', '스키어', '눈꽃', [['SNEASEL', 44], ['GLALIE', 45]], '빙판에서 미끄러지지 마!', '내가 미끄러졌네...')]);
s2Gym('S2_MOR_GYM', 'gym3', '모래 체육관', 'HGSS 158 National Park', 'desert', 7, ['어서 와, 도전자!', '황토 관장은 땅 타입! 물·풀·얼음 타입 기술이 잘 통해!'],
  [s2GT('HIKER', '등산가', '모래언덕', [['DONPHAN', 48], ['PALOSSAND', 48]], '모래 폭풍 속에서 길을 찾아 봐!', '모래에 파묻혔다...'),
   s2GT('ACETRAINER_M', '엘리트트레이너', '사구', [['FLYGON', 49], ['DUGTRIO', 48]], '관장님 앞에서 마지막 시험이다!', '관장님은 나보다 훨씬 강하다.')]);
// 연 관장은 과거에서 돌아온 뒤에만 체육관에 있음
INTERIOR_DEFS.S2_AST_GYM.npcs[0].cond = () => Flags.has('s2_ast_fixed');

// ------------------------------------------------------------
// 민가 14채의 사이드 퀘스트 (자료만 적으면 s2Quest 스크립트·퀘스트 화면이 같이 씀)
//   kind: type = 그 타입 포켓몬을 파티에 데려가기 / caught = 도감 n종 / species = 그 포켓몬 잡기
// ------------------------------------------------------------
const S2_QUESTS = {
  S2_MUL_H1: { town: 'S2_MUL', sprite: 'trainer_SAILOR', who: '선원', title: '선원의 바다 친구', kind: 'type', type: 'WATER', reward: ['DIVEBALL', 5],
    ask: ['배를 탄 지 40년, 요즘은 바다에 못 나가서 심심하구먼.', '물 타입 포켓몬을 데려와 보여 주겠나? 바다 냄새가 그리워서 말이야.'],
    done: ['오오, 이 녀석 바다 냄새가 나는구먼!', '고맙네. 물속 포켓몬을 잘 잡는 다이브볼을 주지.'] },
  S2_MUL_H2: { town: 'S2_MUL', sprite: 'NPC_Schoolboy', who: '꼬마 연구원', title: '도감 15종 모으기', kind: 'caught', n: 15, reward: ['LUCKYEGG', 1],
    ask: ['나는 커서 탐사대 연구원이 될 거야!', '포켓몬을 15종 잡으면 내 보물 하나 줄게. 약속!'],
    done: ['우와, 15종이나! 진짜 연구원 같아!', '이건 행복의알이야. 지니게 하면 경험치를 더 많이 받아.'] },
  S2_HWA_H1: { town: 'S2_HWA', sprite: 'trainer_WORKER', who: '광부', title: '석탄 포켓몬', kind: 'species', sp: 'ROLYCOLY', reward: ['NUGGET', 1],
    ask: ['광산이 문을 닫아서 석탄이 모자라.', '3번 도로나 광산에 사는 탄동을 잡아 오면 금덩이를 줄게!'],
    done: ['이 녀석이 바로 탄동이지! 따끈따끈하네.', '약속한 금덩이다. 상점에 팔면 꽤 받을 거야.'] },
  S2_HWA_H2: { town: 'S2_HWA', sprite: 'NPC_MidageWoman', who: '아주머니', title: '단단한 친구', kind: 'type', type: 'ROCK', reward: ['EVIOLITE', 1],
    ask: ['우리 아들이 단우 관장님처럼 바위 타입 트레이너가 되고 싶대.', '바위 타입 포켓몬을 데려와 보여 줄 수 있겠니?'],
    done: ['어머, 정말 단단해 보이네!', '이건 진화의휘석이란다. 진화하기 전 포켓몬을 더 튼튼하게 해 줘.'] },
  S2_BYE_H1: { town: 'S2_BYE', sprite: 'NPC_YoungMan', who: '대학생', title: '도감 30종 모으기', kind: 'caught', n: 30, reward: ['LEFTOVERS', 1],
    ask: ['별빛 아카데미에서 포켓몬 생태를 공부하고 있어.', '도감에 30종이 모이면 자료로 쓰게 보여 줘. 사례는 할게.'],
    done: ['30종! 덕분에 보고서를 다 썼어.', '먹다남은음식이야. 지니게 하면 매 턴 체력을 조금씩 회복해.'] },
  S2_BYE_H2: { town: 'S2_BYE', sprite: 'NPC 12', who: '점쟁이', title: '별을 보는 포켓몬', kind: 'type', type: 'PSYCHIC', reward: ['MOONSTONE', 1],
    ask: ['내 수정구가 흐려졌어...', '에스퍼 타입 포켓몬이 곁에 있으면 다시 맑아질 거야. 데려와 주겠니?'],
    done: ['수정구가 다시 빛난다!', '네 앞날에 달빛이 비치길. 달의돌을 줄게.'] },
  S2_BAR_H1: { town: 'S2_BAR', sprite: 'NPC 10', who: '풍차지기', title: '바람을 타는 친구', kind: 'type', type: 'FLYING', reward: ['ULTRABALL', 5],
    ask: ['풍차 날개에 새 포켓몬들이 자주 앉았는데 요즘 통 안 와.', '비행 타입 포켓몬을 데려와 보여 주게. 반가울 것 같아.'],
    done: ['그래, 이 날갯짓이야!', '하이퍼볼 다섯 개를 가져가게.'] },
  S2_BAR_H2: { town: 'S2_BAR', sprite: 'NPC 16', who: '앵무새 애호가', title: '수다쟁이 앵무새', kind: 'species', sp: 'SQUAWKABILLY', reward: ['RARECANDY', 1],
    ask: ['나는 시끄러운 앵무새 포켓몬, 시비꼬를 좋아해!', '5번 도로 바람골에 산다던데 한 마리 잡아 보여 줘!'],
    done: ['꺄, 시비꼬다! 시끄러워서 너무 좋아!', '고마워! 이상한사탕을 줄게.'] },
  S2_AST_H1: { town: 'S2_AST', sprite: 'NPC 09', who: '늙은 무당', title: '떠도는 영혼', kind: 'type', type: 'GHOST', reward: ['REAPERCLOTH', 1],
    ask: ['이 도시엔 200년 동안 떠도는 영혼이 많단다.', '고스트 타입 포켓몬을 데려오면 영혼들을 달래 줄 수 있을 게야.'],
    done: ['영혼들이 조용해졌구나...', '영계의천을 주마. 어떤 포켓몬은 이걸 지니고 교환하면 진화한단다.'] },
  S2_AST_H2: { town: 'S2_AST', sprite: 'NPC_Earl', who: '역사학자', title: '도감 50종 모으기', kind: 'caught', n: 50, reward: ['ABILITYCAPSULE', 1],
    ask: ['200년 전 기록엔 지금보다 훨씬 많은 포켓몬이 나온다네.', '도감에 50종이 모이면 기록과 맞춰 보고 싶군.'],
    done: ['허허, 기록과 거의 같군! 귀한 자료야.', '특성캡슐을 주지. 포켓몬의 특성을 바꿀 수 있다네.'] },
  S2_SEO_H1: { town: 'S2_SEO', sprite: 'NPC 18', who: '눈사람 장인', title: '얼음 친구', kind: 'type', type: 'ICE', reward: ['MAXREVIVE', 2],
    ask: ['눈사람을 만들다가 손이 꽁꽁 얼었어.', '얼음 타입 포켓몬이랑 같이 만들면 금방일 텐데. 데려와 줄래?'],
    done: ['와, 순식간에 눈사람이 완성됐다!', '고마워! 기력의덩어리 두 개 줄게.'] },
  S2_SEO_H2: { town: 'S2_SEO', sprite: 'NPC 20', who: '용 연구가', title: '얼음 용의 알', kind: 'species', sp: 'FRIGIBAX', reward: ['RARECANDY', 2],
    ask: ['눈 속에 사는 용 포켓몬, 드니차를 알아?', '7번 도로나 빙하 근처에서 볼 수 있대. 잡아 오면 사례할게.'],
    done: ['드니차다! 등지느러미가 얼음처럼 반짝여!', '이상한사탕 두 개를 줄게.'] },
  S2_MOR_H1: { town: 'S2_MOR', sprite: 'NPC 22', who: '사막 안내인', title: '모래 속 친구', kind: 'type', type: 'GROUND', reward: ['PPUP', 2],
    ask: ['사막을 건너려면 땅 타입 포켓몬이 최고지.', '땅 타입 포켓몬을 데려와 봐. 사막 안내인이 인정해 주지!'],
    done: ['좋아, 사막도 무섭지 않겠군!', '포인트업 두 개야. 기술을 더 많이 쓸 수 있게 해 준다.'] },
  S2_MOR_H2: { town: 'S2_MOR', sprite: 'NPC_Kurt', who: '볼 장인', title: '도감 80종 모으기', kind: 'caught', n: 80, reward: ['ABILITYPATCH', 1],
    ask: ['평생 몬스터볼을 만들며 살았지.', '내 볼로 80종을 잡아 보게. 그런 트레이너에게 줄 물건이 있다네.'],
    done: ['80종이라니, 볼 장인으로서 영광이네!', '특성패치를 주지. 숨겨진 특성으로 바꿀 수 있다네.'] },
};
const s2Caught = () => Object.keys(Player.caught).filter(k => Player.caught[k]).length;
// 퀘스트 조건을 지금 채웠는지
function s2QuestMet(q) {
  if (q.kind === 'type') return Player.party.some(m => m.types.includes(q.type));
  if (q.kind === 'caught') return s2Caught() >= q.n;
  return !!Player.caught[q.sp];
}
// 퀘스트 화면에 보일 진행도
function s2QuestProgress(q) {
  if (q.kind === 'caught') return Math.min(q.n, s2Caught()) + ' / ' + q.n;
  if (q.kind === 'type') return typeName(q.type) + ' 타입 ' + (s2QuestMet(q) ? '데려감' : '없음');
  return SPECIES[q.sp].name + (Player.caught[q.sp] ? ' 잡음' : ' 아직');
}
for (const [key, q] of Object.entries(S2_QUESTS)) s2House(key, key.endsWith('1') ? 'house1' : 'house2', q.sprite);

// ------------------------------------------------------------
// 시즌 2 라이벌 카이 팀 (단계별). 스타터는 플레이어에게 상성이 좋은 것
// ------------------------------------------------------------
function s2RivalTeam(stage) {
  const s = RIVAL_COUNTER[Flags.get('starterId') || 'BULBASAUR'], e = RIVAL_EVO[s];
  return {
    2: [['ROOKIDEE', 15], ['WOOLOO', 15], [e[0], 17]],
    3: [['CORVISQUIRE', 26], ['WOOLOO', 25], ['ROCKRUFF', 26], [e[0], 28]],
    4: [['CORVISQUIRE', 33], ['DUBWOOL', 33], ['LYCANROC', 34], [e[1], 36]],
    // 과거의 아스텔: 균열단 옷을 입은 카이가 200년 전 포켓몬을 데리고 나옴
    5: [['CORVIKNIGHT', 41], ['LYCANROC', 41], ['FLUTTERMANE', 42], ['ROARINGMOON', 42], [e[1], 44]],
    6: [['CORVIKNIGHT', 58], ['DUBWOOL', 57], ['LYCANROC', 58], ['LUCARIO', 59], ['GARCHOMP', 60, { tera: 'DRAGON' }], [e[1], 62, { gmaxF: true }]],
  }[stage];
}
const S2_RIVAL_TALK = {
  2: { before: ['기다렸지, ' + '{P}' + '! 이끼숲에 고대 포켓몬이 나온대.', '내가 먼저 볼 거야! 그 전에 실력 확인 좀 해 볼까?'], win: '쳇, 또 졌네...', lose: '봤냐? 이게 내 실력이다!',
    after: ['이끼숲 그 너머가 물결항이래. 등대에도 돌기둥 글자가 있다던데!', '먼저 간다!'] },
  3: { before: ['{P}! 광산 균열 봤어?', '그 너머로 200년 전 아스테라가 보였어. 엄청 번화한 도시였다고!', '...균열단 녀석들 말도 조금은 이해가 가. 아무튼 승부다!'], win: '역시 너구나...', lose: '과거의 힘이 날 도와준 걸까?',
    after: ['별빛시티 천문대에 한별 박사님이 계신대.', '돌기둥 글자의 뜻, 박사님은 알고 계실 거야.'] },
  4: { before: ['박사님 말이 맞다면... 닻을 다시 세우면 균열은 전부 닫혀.', '200년 전 사람들도, 고대 포켓몬도 영영 못 보게 된다고!', '난 그게 싫어. {P}, 네가 막을 거라면 지금 나를 이겨 봐!'], win: '...네 말이 맞는지도 모르지. 그래도 난 내 눈으로 확인할 거야.', lose: '봐, 과거를 믿는 내가 더 강하잖아.',
    after: ['난 아스텔로 간다. 거기 균열이 제일 크대.', '...따라오지 마.'] },
  5: { before: ['늦었네, {P}.', '난 균열단에 들어왔어. 여기선 200년 전 사람들이 살아 있어. 웃고, 장사하고, 노래하고...', '닻만 부수면 이 시간이 대륙 전체에 돌아와. 방해한다면 너라도 용서 못 해!'], win: '...왜 이렇게 마음이 흔들리지.', lose: '이게 과거의 힘이야!',
    after: ['...저쪽 신전에 이상한 사람이 있어. 지금 시대 옷을 입고 있더라.', '난... 조금 생각해 볼게.'] },
  6: { before: ['왔구나, {P}.', '닻의 탑에선 고마웠어. 이제 진짜 내 길을 찾았거든.', '과거를 기록하는 사람이 될 거야. 그 전에, 챔피언이 되기 전 마지막 시험이다!'], win: '가라, {P}! 챔피언 자리로!', lose: '아직 내가 한 수 위인가 보네!',
    after: ['사천왕은 넷이야. 순서대로 이겨야 챔피언에게 갈 수 있어.', '...응원할게, 친구.'] },
};
const s2Fill = a => (Array.isArray(a) ? a : [a]).map(s => s.split('{P}').join(Player.name));
async function s2RivalBattle(stage) {
  const T = S2_RIVAL_TALK[stage], S = { speaker: RIVAL_NAME };
  await say(s2Fill(T.before), S);
  const r = await startBattle({ type: 'trainer', foe: buildTeam(s2RivalTeam(stage), 10 + stage * 3), bgm: 'XY Rival', canLose: stage === 2,
    trainer: { name: RIVAL_NAME, cls: stage === 5 ? '균열단' : '라이벌', sprite: 'COOLTRAINER_M', money: stage * 900, gimmick: stage === 6 ? 'tera' : null, afterBattle: s2Fill(T.win)[0] } });
  if (r === 'win') { Flags.set('s2_rival' + stage); await say(s2Fill(T.after), S); }
  else if (r === 'lose' && stage === 2) { Flags.set('s2_rival2'); await say(s2Fill([T.lose]).concat(s2Fill(T.after)), S); }
  return r;
}

// ------------------------------------------------------------
// 특별한 야생 포켓몬 (고대 포켓몬·시간의 신): 한 번 이기거나 잡으면 사라짐
// ------------------------------------------------------------
const S2_STATICS = {
  scream: { sp: 'SCREAMTAIL', lv: 18, text: ['분홍 털의 포켓몬이 이끼 사이에서 이쪽을 노려본다!', '200년 전 기록에만 남아 있던 "고대 포켓몬"이다!'] },
  tusk: { sp: 'GREATTUSK', lv: 27, text: ['균열이 닫힌 자리에 거대한 엄니를 가진 포켓몬이 남아 있다!', '균열 너머에서 넘어온 고대 포켓몬 같다!'] },
  dialga: { sp: 'DIALGA', lv: 55, legend: true, text: ['탑 꼭대기의 시간이 멈췄다...', '시간의 신 디아루가가 깨어났다! 부서진 닻 때문에 몹시 성나 있다!'] },
};

// ------------------------------------------------------------
// 스크립트
// ------------------------------------------------------------
Object.assign(SCRIPTS, {
  // 막힌 출구: 이유를 말하고 한 칸 되돌림 (maps_rest.js 의 s2Gate)
  async s2Gate(w, t) {
    await say(t.msg);
    await walkSteps(w.player, t.back, 1);
  },
  // 2번 도로 입구: 카이가 뒤따라와 승부
  async s2RivalWalkIn(w, t) {
    const P = w.player;
    const rival = new Char({ id: 's2_rival_walk', x: P.x + 3, y: P.y, sprite: 'trainer_COOLTRAINER_M', dir: 'left', kind: 'npc', move: 'still' });
    w.chars.push(rival);
    await emote(rival, '!');
    P.dir = 'right';
    await s2RivalBattle(t.arg);
    await walkSteps(rival, 'right', 4, 4);
    w.chars.splice(w.chars.indexOf(rival), 1);
  },
  // 맵에 서 있는 카이에게 말 걸기 (화강시티·과거 아스텔·리그 앞)
  async s2Rival(w, c, stage) {
    const r = await s2RivalBattle(stage);
    if (r === 'win') { if (c) c.visible = false; w.refreshEvents(); }
  },
  async s2Static(w, c, id) {
    const S = S2_STATICS[id];
    if (!Player.party.some(m => !m.fainted)) { await say('싸울 수 있는 포켓몬이 없다!'); return; }
    Audio2.cry(S.sp);
    if (c) await emote(c, '!');
    await say(S.text);
    if (!(await yesNo('승부를 거시겠습니까?'))) return;
    const r = await startBattle({ type: 'wild', foe: [new Mon(S.sp, S.lv, { shiny: chance(1 / 100) })], legend: true, bgm: S.legend ? 'HGSS 143 Battle! (Gym Leader Johto)' : 'SV Battle',
      legendText: (S.legend ? '시간의 신 ' : '고대 포켓몬 ') + J.iga(SPECIES[S.sp].name) + ' 덤벼들었다!' });
    if (r === 'win' || r === 'caught') {
      Flags.set('s2_st_' + id);
      if (r === 'win') await say(J.eunneun(SPECIES[S.sp].name) + ' 빛 속으로 사라졌다...');
      if (id === 'dialga') await say(['디아루가의 울음소리가 잦아들었다.', '탑 한가운데 부서진 닻의 심장이 희미하게 빛나고 있다...']);
      w.refreshEvents();
    }
  },
  // 화강 광산 안쪽: 균열단 간부 리나
  async s2MineAdmin(w) {
    const S = { speaker: '균열단 간부 리나' };
    await say(['어머, 꼬마가 여기까지 왔네?', '나는 균열단 간부 리나. 이 광산 균열 너머엔 200년 전 고대 포켓몬이 가득해!', '보스의 꿈을 방해한다면 그냥 둘 수 없지!'], S);
    const r = await startBattle({ type: 'trainer', foe: buildTeam([['GOLBAT', 26], ['KROKOROK', 26], ['TOXICROAK', 28]], 18), bgm: 'XY Rival',
      trainer: { name: '리나', cls: '균열단 간부', sprite: 'ROXIE', money: 3000, afterBattle: '칫, 제법이잖아!' } });
    if (r !== 'win') return;
    Flags.set('s2_mine_admin');
    Audio2.se('Battle ability'); await Game.flash(1);
    await say(['아앗, 균열이 닫혀 버렸잖아!', '...뭐 상관없어. 진짜 큰 균열은 아스텔에 있으니까.', '보스가 닻을 완전히 부수는 날, 넌 후회하게 될 거야!'], S);
    await say('(리나는 서둘러 광산을 빠져나갔다. 균열이 있던 자리에 무언가가 남아 있다...)');
    w.refreshEvents();
  },
  // 물결항 등대지기: 배지 2개를 가진 사람이 돌판에 손을 대면 글자가 빛남
  async s2Lighthouse(w) {
    const S = { speaker: '등대지기' };
    if (Flags.has('s2_light')) { await say(['돌판이 말한 거울 호수는 대륙 동쪽 끝이야.', '여덟 빛이 모일 때 탑 문이 열린다... 꼭 기억해 두렴.'], S); return; }
    if (Player.badges.length < 2) { await say(['등대 꼭대기 돌판 말이냐? 내 할아버지도 못 읽었지.', '체육관 배지를 두 개 가진 사람이 손을 대면 빛난다는 옛말이 있단다.'], S); return; }
    await say(['배지가 두 개구나! 돌판에 손을 대 보렴.'], S);
    Audio2.se('Battle ability'); await Game.flash(2);
    await say(['돌판의 글자가 두 줄 빛나기 시작했다!', '"닻은 거울 호수 한가운데."', '"여덟 빛이 모일 때 탑의 문이 열린다."']);
    Flags.set('s2_light');
    const gift = ITEMS.EXPSHARE && !Bag.count('EXPSHARE') ? 'EXPSHARE' : 'LUCKYEGG';
    await say(['허허, 평생 처음 보는구나!', '이건 등대를 찾은 트레이너에게 주라고 할아버지가 남긴 거란다.'], S);
    Bag.add(gift); Audio2.playME('Key item get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + J.eulreul(itemName(gift)) + ' 받았다!');
    await say('북쪽 3번 도로 너머 화강시티 광산에서 요즘 이상한 소리가 난다더구나.', S);
  },
  // 별빛 천문대 한별 박사: 닻의 정체 (배지 3개 이하) → 배지 4개 뒤 카이와 승부
  async s2Observatory(w) {
    const S = { speaker: S2_PROF };
    if (!Flags.has('s2_obs1')) {
      await say(['오, ' + Player.name + '! 여기까지 왔구나.', '별자리 "닻"을 보렴. 여덟 개의 별로 되어 있지.', '네가 배지를 하나 받을 때마다 별 하나가 밝아지고 있단다.', '돌기둥과 등대 돌판, 그리고 이 별자리... 모두 같은 이야기를 하고 있어.', '200년 전 사람들은 "시간의 닻"을 세워 이 대륙을 바다 밑에 묶어 두었다.', '그 닻이 부서져서 대륙이 떠오르고, 과거가 겹쳐 보이는 균열이 생긴 거지.'], S);
      Flags.set('s2_obs1');
      if (!Bag.count('MEGARING')) {
        const st = { BULBASAUR: 'VENUSAURITE', CHARMANDER: 'CHARIZARDITEX', SQUIRTLE: 'BLASTOISINITE' }[Flags.get('starterId')] || 'VENUSAURITE';
        await say(['균열 근처 결정에선 메가진화의 힘도 강해진단다.', '이 메가링을 가져가렴. 탐사대가 대륙에서 처음 찾은 거란다.'], S);
        Bag.add('MEGARING'); Flags.set('megaring'); Audio2.playME('Key item get');
        await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 메가링을 손에 넣었다!');
        if (ITEMS[st]) { Bag.add(st); await say(['네 파트너가 진화하면 쓸 수 있는 메가스톤 "' + itemName(st) + '"도 주마.', '메가스톤을 지니게 하고 배틀에서 기술을 고를 때 Q키를 누르면 메가진화한단다.'], S); }
      }
      await say('소리 관장에게 도전해 보렴. 네 번째 별이 켜지면 다시 오거라.', S);
      return;
    }
    if (Player.badges.length >= 4 && !Flags.has('s2_rival4')) {
      await say(['네 번째 별이 켜졌구나! 이제 확실해졌어.', '균열은 점점 커지고 있다. 이대로면 과거와 현재가 뒤섞여 대륙이 버티지 못해.', '닻을 다시 세워야 해. 그러려면 여덟 개의 배지가 필요하단다.'], S);
      await say(['잠깐만요, 박사님!'], { speaker: RIVAL_NAME });
      const r = await s2RivalBattle(4);
      if (r === 'win') await say(['...카이 녀석, 어릴 적부터 옛날이야기를 좋아했지.', '걱정 말렴. 그 아이도 언젠가 답을 찾을 거야.', '5번 도로 바람골이 열렸단다. 바람언덕마을로 가 보렴.'], S);
      return;
    }
    if (Player.badges.length < 4) { await say('소리 관장에게 도전해 보렴. 네 번째 별이 켜지면 다시 오거라.', S); return; }
    await say(['별자리 "닻"에 ' + Player.badges.length + '개의 별이 켜져 있구나.', Player.badges.length >= 8 ? '모두 켜졌다! 거울 호수의 닻의 탑으로 가렴!' : '남은 별을 모두 밝히면 닻의 탑 문이 열린단다.'], S);
  },
  // 옛 수도 아스텔 한가운데 균열 ↔ 200년 전의 아스텔
  async s2AstRift(w) {
    if (w.key === 'S2_AST_PAST') {
      if (!(await yesNo('균열이다. 지금의 아스텔로 돌아가시겠습니까?'))) return;
      await s2Warp(w, 'S2_AST', ...s2AstRiftBack());
      return;
    }
    await say(['거리 한가운데 보랏빛 균열이 소용돌이치고 있다.', '안쪽으로 200년 전 아스텔의 거리가 보인다...']);
    if (!(await yesNo('균열 속으로 들어가시겠습니까?'))) return;
    const [x, y] = MAPS.S2_AST_PAST.spawn;
    await s2Warp(w, 'S2_AST_PAST', x, y);
    await say('...200년 전의 아스텔에 들어왔다! 사람들의 옷차림이 어딘가 낯설다.');
  },
  // 과거의 아스텔 신전: 균열에 끌려온 연 관장이 닻의 진실을 알려 줌 → 함께 돌아감
  async s2PastYeon(w) {
    const S = { speaker: '연' };
    await say(['...너, 지금 시대 사람이구나!', '나는 아스텔 체육관 관장 연. 균열을 조사하다가 여기로 끌려와 버렸어.', '이곳은 닻을 세우기 하루 전의 아스텔이야.', '사람들은 번영 때문에 닻을 세운 게 아니야.', '시간의 신의 힘이 넘쳐서 하루아침에 아이가 노인이 되고, 무너진 집이 다시 서고... 모든 시간이 뒤섞였어.', '닻은 그 혼란을 멈추려고 세운 거야. 대륙을 바다에 묶는 대가를 치르고서.', '제로스는 그 기록을 거꾸로 읽은 거야. 닻이 완전히 부서지면, 지금의 아스테라는 사라져.'], S);
    await say(['돌아가자. 이 이야기를 지금의 사람들에게 전해야 해.']);
    Flags.set('s2_ast_fixed');
    Audio2.se('warp.mp3');
    await s2Warp(w, 'S2_AST', ...s2AstRiftBack());
    await say(['...균열이 닫혔다! 아스텔의 하늘이 원래 색으로 돌아왔다.']);
    await say('체육관에서 기다릴게. 지금의 아스텔을 걸고 승부하자!', S);
  },
  // 서리마을 Z 연구소: Z링 + Z크리스탈
  async s2ZLab(w) {
    const S = { speaker: 'Z 박사' };
    if (!Bag.count('ZRING')) {
      await say(['알로라! ...아니, 여긴 아스테라였지.', '나는 Z기술을 연구하는 박사야. 오로라 아래 얼음 속에서 Z크리스탈이 나왔거든!', '이 Z링을 줄게!'], S);
      Bag.add('ZRING'); Audio2.playME('Key item get');
      await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' Z링을 손에 넣었다!');
      const st = { BULBASAUR: 'GRASSIUMZ', CHARMANDER: 'FIRIUMZ', SQUIRTLE: 'WATERIUMZ' }[Flags.get('starterId')] || 'NORMALIUMZ';
      ['NORMALIUMZ', 'ICIUMZ', st].filter(z => ITEMS[z]).forEach(z => Bag.add(z));
      await say(['Z크리스탈도 몇 개 넣어 줬어. 포켓몬에게 지니게 하고 배틀에서 Q키를 누르면 Z기술을 쓸 수 있어!', 'Z기술은 한 배틀에 한 번. 강하게 한 방을 날려!'], S);
      return;
    }
    await say(['Z기술은 잘 쓰고 있어?', '포켓몬과 마음을 맞추면 더 큰 힘이 나온단다!'], S);
  },
  // 닻의 탑 꼭대기: 균열단 보스 제로스
  async s2AnchorBoss(w) {
    const S = { speaker: '균열단 보스 제로스' };
    await say(['결국 여기까지 왔나.', '나는 균열단 보스 제로스. 이 부서진 닻을 완전히 없애러 왔다.', '200년 전 아스테라는 시간의 신이 지키는 번영의 땅이었다.', '겁쟁이들이 닻을 세워 그 시간을 바다에 가두었지.', '닻만 사라지면 그 시대가 돌아온다! 지금의 너희가 사라지더라도 말이다!'], S);
    if (Flags.has('s2_ast_fixed')) await say(['아니야! 연 관장님이 과거에서 봤어.', '닻은 번영을 막은 게 아니라, 뒤섞인 시간을 멈추려고 세운 거야!']);
    await say('...그런 기록은 믿지 않는다. 덤벼라!', S);
    const r = await startBattle({ type: 'trainer', foe: buildTeam([['HONCHKROW', 55], ['WEAVILE', 55], ['KINGAMBIT', 56], ['HYDREIGON', 57], ['TYRANITAR', 58, { item: 'TYRANITARITE' }]], 26), bgm: 'BW2 Champion',
      trainer: { name: '제로스', cls: '균열단 보스', sprite: 'ROCKETBOSS', money: 12000, leader: true, gimmick: 'mega', afterBattle: '...내가, 졌다고?' } });
    if (r !== 'win') return;
    Flags.set('s2_boss_final');
    await say(['...닻이 흔들린다.', '내가 본 건... 번영이 아니었나.', '시간의 주인이 깨어나는군. 마지막은 너희가 정해라.'], S);
    await say('(제로스는 무너지는 계단 아래로 사라졌다. 그때 계단 쪽에서 누군가 뛰어 올라온다!)');
    w.refreshEvents();
  },
  // 닻의 탑: 돌아온 카이
  async s2AnchorKai(w) {
    const S = { speaker: RIVAL_NAME };
    await say(['헉, 헉... ' + Player.name + '!', '제로스가 하려던 거... 과거로 지금을 지우는 거였어.', '우리 엄마도, 새벽마을도, 너도 전부 사라진다는 거였다고.', '...미안하다. 내가 바보였어.', '과거가 소중한 건, 지금 우리가 기억해 주기 때문이잖아.'], S);
    Flags.set('s2_kai_back');
    Audio2.se('Battle ability'); await Game.flash(2);
    await say(['...!? 탑이 흔들린다! 위에서 엄청난 기운이...!', '저건 시간의 신이야! ' + Player.name + ', 진정시켜 줘! 계단은 내가 지킬게!'], S);
    w.refreshEvents();
  },
  // 닻의 심장: 엔딩 선택
  async s2AnchorCore(w) {
    await say(['부서진 닻의 심장이 맥박치듯 빛나고 있다.', '여덟 개의 배지가 따뜻하게 반응한다... 지금이라면 닻을 다시 세울 수 있을 것 같다.']);
    const k = await ask('어떻게 할까?', ['닻을 다시 세운다', '닻을 그대로 둔다'], { cancel: null });
    Audio2.se('Battle ability'); await Game.flash(3);
    if (k === 0) {
      Flags.set('s2_end_fix');
      await say(['배지의 빛이 닻의 심장으로 흘러 들어간다...', '닻이 다시 섰다! 대륙 곳곳의 균열이 하나둘 닫혀 간다.', '디아루가가 닻을 감싸듯 날개를 펼쳤다. 이제 시간의 신이 닻을 지킬 것이다.', '대륙은 가라앉지 않았다. 바다 위에서, 지금의 시간 위에서.']);
    } else {
      Flags.set('s2_end_keep');
      await say(['닻의 심장에서 손을 뗐다.', '빛이 잦아들고, 탑의 흔들림이 멈췄다.', '균열은 사라지지 않았지만 더 커지지도 않는다. 디아루가가 두 시간 사이를 지켜보고 있다.', '과거와 지금이 함께 흐르는 대륙. 그것이 새로운 아스테라다.']);
    }
    Flags.set('s2_anchor_done');
    await say(['...해냈구나, ' + Player.name + '.', '승리의 길이 열렸어. 이제 남은 건 포켓몬 리그뿐이야.', '난 먼저 내려가서 박사님께 알릴게. 리그 앞에서 보자!'], { speaker: RIVAL_NAME });
    w.refreshEvents();
  },
  // 사천왕 (순서대로)
  async s2Elite(w, c, i) {
    const E = S2_ELITES[i], S = { speaker: E.cls + ' ' + E.name };
    if (Flags.has('s2_e4_' + i)) { await say('다음 사천왕이 기다리고 있다.', S); return; }
    if (i > 0 && !Flags.has('s2_e4_' + (i - 1))) { await say('먼저 앞의 사천왕을 쓰러뜨리고 오너라.', S); return; }
    await say(E.before, S);
    const r = await startBattle({ type: 'trainer', foe: buildTeam(E.team, 26), bgm: 'XY Champion',
      trainer: { name: E.name, cls: E.cls, sprite: E.sprite, money: 12000, leader: true, gimmick: E.gimmick, afterBattle: E.after } });
    if (r === 'win') { Flags.set('s2_e4_' + i); if (i === 3) await say('사천왕을 모두 쓰러뜨렸다! 챔피언이 기다린다!'); }
  },
  // 챔피언 아리아 → 명예의 전당 → 엔딩
  async s2Champion(w) {
    const S = { speaker: '챔피언 아리아' };
    if (Flags.has('s2_champion')) { await say(['다시 왔구나, 챔피언.', '언제든 승부라면 환영이야. 리그 밖의 균열 관측원도 너를 찾더라.'], S); return; }
    if (![0, 1, 2, 3].every(i => Flags.has('s2_e4_' + i))) { await say(['여기까지 왔구나.', '사천왕을 모두 이기고 오렴. 기다리고 있을게.'], S); return; }
    await say(['어서 와, ' + Player.name + '.', '나는 아리아. 개척선을 타고 이 대륙에 처음 내린 트레이너 중 하나야.', '닻의 탑 이야기는 들었어. 넌 이 대륙의 시간을 지켜 냈지.', '그러니 더더욱 봐주지 않을 거야. 메가진화, 다이맥스, 테라스탈... 모든 힘으로 덤벼!'], S);
    const r = await startBattle({ type: 'trainer', foe: buildTeam([['TOGEKISS', 63], ['KINGAMBIT', 63], ['GARDEVOIR', 64, { item: 'GARDEVOIRITE' }], ['BAXCALIBUR', 64], ['ROTOM', 63], ['GARCHOMP', 66, { tera: 'DRAGON' }]], 30), bgm: 'SV Champion',
      trainer: { name: '아리아', cls: '챔피언', sprite: 'CYNTHIA', money: 30000, leader: true, gimmick: 'mega', afterBattle: '...멋져. 네가 새 챔피언이야.' } });
    if (r !== 'win') { [0, 1, 2, 3].forEach(i => delete Player.flags['s2_e4_' + i]); return; }
    await say(['...후. 정말 멋진 승부였어.', '오늘부터 네가 아스테라의 챔피언이야.', '자, 명예의 전당으로 가자.'], S);
    Flags.set('s2_champion'); Flags.set('champion');
    await s2HallOfFame(w);
  },
  // 엔딩 후: 균열 관측원 (시즌 1의 균열 지대로 보냄, 돌아올 곳은 리그)
  async s2RiftGuide(w) {
    const S = { speaker: '균열 관측원' };
    await say(['챔피언이 된 걸 축하해요! 저는 균열 관측원이에요.', Flags.has('s2_end_fix') ? '닻이 다시 선 뒤에도 아주 깊은 곳의 균열 몇 개는 남아 있어요.' : '닻이 그대로 남은 덕분에 깊은 균열들이 열려 있어요.', '그곳엔 모든 시대의 전설과 환상의 포켓몬이 나타나요. 데려다 드릴까요?'], S);
    const list = RIFTS.map(r => r[1].replace('균열 지대: ', ''));
    const k = await Game.open(new ListBox(list.concat(['그만두기']), { title: '균열 지대' }));
    if (k < 0 || k >= RIFTS.length) return;
    const key = RIFTS[k][0];
    Player.riftReturn = { map: 'S2_LEAGUE', x: w.player.x, y: w.player.y };
    Audio2.se('warp.mp3');
    await s2Warp(w, key, MAPS[key].spawn[0], MAPS[key].spawn[1]);
    const here = LEGENDS.concat(S2_LEGENDS).filter(l => l.map === key);   // 시즌 2 전설(태고의 바다 가이오가·그란돈)도 함께 보여 줌
    await say('균열 지대 도착! 이곳의 전설: ' + here.map(l => (Flags.has('legend_' + l.id) ? '✓' : '') + SPECIES[l.sp].name).join(', '));
  },
  // 민가 사이드 퀘스트 (자료는 S2_QUESTS)
  async s2Quest(w, c, key) {
    const q = S2_QUESTS[key], S = { speaker: q.who }, f = 's2_q_' + key;
    if (Flags.has(f + '_done')) { await say('그때는 정말 고마웠어!', S); return; }
    if (!Flags.has(f)) { Flags.set(f); await say(q.ask, S); if (!s2QuestMet(q)) return; }
    if (!s2QuestMet(q)) { await say('아직이구나... (' + s2QuestProgress(q) + ')', S); return; }
    await say(q.done, S);
    const [it, n] = ITEMS[q.reward[0]] ? q.reward : ['RARECANDY', 1];
    Bag.add(it, n); Flags.set(f + '_done'); Audio2.playME('Item get');
    await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' ' + itemName(it) + ' ' + n + '개를 받았다!');
  },
});
// 균열 지대에서 돌아오기: 시즌 2는 포켓몬 리그로 (시즌 1은 환상의 풀숲)
const _s2RiftReturn = SCRIPTS.riftReturn;
SCRIPTS.riftReturn = async function (w) {
  if (!Season.is2()) return _s2RiftReturn(w);
  if (!(await yesNo('균열 포털이다. 포켓몬 리그로 돌아가시겠습니까?'))) return;
  const r = Player.riftReturn || { map: 'S2_LEAGUE', x: 10, y: 15 };
  Audio2.se('warp.mp3');
  await s2Warp(w, r.map, r.x, r.y + 1);
};

// 맵 이동 (페이드)
async function s2Warp(w, key, x, y) {
  await Game.fade(1, 20);
  w.load(key, x, y, 'down');
  await Game.fade(0, 20);
}
// 지금의 아스텔에서 균열 바로 아래 칸
function s2AstRiftBack() {
  const n = MAPS.S2_AST.npcs.find(o => o.id === 's2_ast_rift');
  return freeSpotNear('S2_AST', n.x, n.y + 1);   // 바로 아래가 막혀 있으면 가까운 빈 칸
}

// ------------------------------------------------------------
// 사천왕·명예의 전당
// ------------------------------------------------------------
const S2_ELITES = [
  { name: '흑단', cls: '사천왕', sprite: 'ELITEFOUR_Karen2', gimmick: 'tera', team: [['HONCHKROW', 58], ['ZOROARK', 58], ['MABOSSTIFF', 59], ['GRIMMSNARL', 59], ['UMBREON', 61, { tera: 'DARK' }]],
    before: ['어둠은 두 시간 사이에도 있어.', '나는 사천왕 흑단. 네 빛이 진짜인지 볼까?'], after: '빛이... 어둠을 비추는구나.' },
  { name: '무쇠', cls: '사천왕', sprite: 'ELITEFOUR_Bruno', gimmick: 'dyna', team: [['ANNIHILAPE', 59], ['HARIYAMA', 59], ['CONKELDURR', 60], ['LUCARIO', 60], ['MACHAMP', 62, { gmaxF: true }]],
    before: ['하압! 나는 사천왕 무쇠!', '개척민의 주먹은 바위도 부순다!'], after: '내 주먹보다 네 마음이 단단했다!' },
  { name: '여울', cls: '사천왕', sprite: 'ELITEFOUR_Will2', gimmick: 'mega', team: [['ESPATHRA', 60], ['GALLADE', 60], ['FARIGIRAF', 61], ['BRONZONG', 61], ['METAGROSS', 63, { item: 'METAGROSSITE' }]],
    before: ['시간은 강물처럼 흐르지.', '나는 사천왕 여울. 그 흐름을 거스를 수 있을까?'], after: '흐름이 너를 따라가는군.' },
  { name: '용린', cls: '사천왕', sprite: 'ELITEFOUR_Lance', gimmick: 'mega', team: [['DRAGAPULT', 61], ['NOIVERN', 61], ['GOODRA', 62], ['KOMMOO', 62], ['SALAMENCE', 64, { item: 'SALAMENCITE' }]],
    before: ['사천왕 최강, 용린이다.', '200년 전부터 이 대륙의 하늘을 지켜 온 용의 힘을 보여 주마!'], after: '챔피언이 기다린다. 가라.' },
];
async function s2HallOfFame(w) {
  await Game.fade(1, 30);
  const hof = new HallOfFameScene(), prev = Game.scene;
  Game.scene = hof;
  Audio2.playBGM('B2W2 214 PWT Victor!');
  await Game.fade(0, 30);
  await hof.run();
  await Game.fade(1, 40);
  Game.scene = new CreditsScene();
  await Game.fade(0, 30);
  await Game.scene.run();
  await Game.fade(1, 30);
  Game.scene = prev;
  Player.party.forEach(m => m.heal());
  const [x, y] = flySpot('S2_LEAGUE');
  Player.lastHeal = { map: 'PC', x: 7, y: 4, ret: { map: 'S2_LEAGUE', x, y } };
  Player.returnPoint = null;
  Game.world.load('S2_LEAGUE', x, y, 'down');
  await Game.fade(0, 30);
  await say(['축하합니다! 아스테라 지방의 새로운 챔피언이 탄생했습니다!']);
  await say(Flags.has('s2_end_fix')
    ? ['닻이 다시 선 대륙엔 고요한 시간이 흐르고 있단다.', '그래도 과거가 사라진 건 아니야. 네가, 카이가, 우리가 기억하니까.']
    : ['두 시간이 함께 흐르는 대륙... 탐사대가 할 일이 아주 많아졌구나!', '과거의 포켓몬과 지금의 포켓몬이 함께 사는 곳. 그게 아스테라야.'], { speaker: S2_PROF });
  await say(['리그 광장의 균열 관측원과 배틀 타워 관리인이 너를 기다린단다.', '거울 호수에는 아직 다른 시간과 공간의 기운이 남아 있다더구나.'], { speaker: S2_PROF });
  if (await yesNo('지금까지의 모험을 기록하겠습니까?')) { SaveSys.save(); Audio2.se('GUI save choice'); await say('레포트에 기록했다!'); }
}

// ------------------------------------------------------------
// 시즌 2 전설 (길가 빈 자리에 서 있음, story.js 의 legend 스크립트를 그대로 씀)
//   id 는 's2_종' (시즌 1 전설과 섞이지 않게)
// ------------------------------------------------------------
const S2_LEGENDS = [
  { sp: 'ZAPDOS', lv: 38, map: 'S2_R5', cond: () => Player.badges.length >= 5, hint: '바람골 위로 번개가 친다... (배지 5개 이상)' },
  { sp: 'ARTICUNO', lv: 45, map: 'S2_R7', cond: () => Player.badges.length >= 6, hint: '눈보라 속에서 푸른 날개가 보인다... (배지 6개 이상)' },
  { sp: 'REGICE', lv: 47, map: 'S2_R8', cond: () => leadType('ICE'), hint: '고대 비석: "얼음의 마음을 가진 자가 선두에 설 때 거인은 깨어난다" (얼음 타입을 선두로)' },
  { sp: 'MOLTRES', lv: 50, map: 'S2_R9', cond: () => Player.badges.length >= 8, hint: '모래바람 너머로 불꽃 날개가 맴돈다... (배지 8개)' },
  { sp: 'REGIROCK', lv: 50, map: 'S2_R9', cond: () => leadType('ROCK'), hint: '고대 비석: "바위의 마음을 가진 자가 선두에 설 때 거인은 깨어난다" (바위 타입을 선두로)' },
  { sp: 'REGISTEEL', lv: 55, map: 'S2_VICTORY', cond: () => leadType('STEEL'), hint: '고대 비석: "강철의 마음을 가진 자가 선두에 설 때 거인은 깨어난다" (강철 타입을 선두로)' },
  { sp: 'CELEBI', lv: 50, map: 'S2_MOSS', mythical: true, cond: () => true, hideIf: () => !Flags.has('s2_end_fix') },
  // 시즌 2엔 시즌 1의 8·9번도로(가이오가·그란돈 자리)가 없어 균열 지대 태고의 바다로 (회원 건의: 레쿠쟈·테오키스 조건을 못 채움)
  { sp: 'KYOGRE', lv: 70, map: 'RIFT_SEA', cond: () => true, hideIf: () => !Season.is2() || !Flags.has('s2_champion') },
  { sp: 'GROUDON', lv: 70, map: 'RIFT_SEA', cond: () => true, hideIf: () => !Season.is2() || !Flags.has('s2_champion') },
  { sp: 'DIALGA', lv: 70, map: 'S2_LAKE', cond: () => true, hideIf: () => !Flags.has('s2_champion') || !!Player.caught.DIALGA },
  { sp: 'PALKIA', lv: 70, map: 'S2_LAKE', cond: () => true, hideIf: () => !Flags.has('s2_champion') },
  { sp: 'GIRATINA', lv: 72, map: 'S2_LAKE', cond: () => caughtAll('DIALGA', 'PALKIA'), hint: '호수 아래에서 뒤집힌 세계의 기운이 느껴진다... (디아루가·펄기아 포획)', hideIf: () => !Flags.has('s2_champion') },
];
{
  let n = 0;
  for (const L of S2_LEGENDS) {
    const d = MAPS[L.map]; if (!d || !SPECIES[L.sp]) continue;
    L.id = 's2_' + L.sp; LEGEND_BY_ID[L.id] = L;
    const sp = (d._spots || []).filter(p => !occupied(d, p.x, p.y));
    const s = sp[(++n * 7 + 3) % Math.max(1, sp.length)];
    [L.x, L.y] = s ? [s.x, s.y] : freeSpotNear(L.map, 6, 6);
    (d.specials = d.specials || []).push({ id: 'lg_' + L.id, x: L.x, y: L.y, sprite: 'Graphics/Characters/Followers/' + L.sp + '.png', follower: true, dir: 'down',
      aura: L.mythical ? '#ff80e0' : '#ffe060', script: 'legend', arg: L.id, cond: () => !Flags.has('legend_' + L.id) && !(L.hideIf && L.hideIf()) });
  }
}

// ------------------------------------------------------------
// 새벽마을 돌기둥·박사: 진행에 맞춰 대사가 바뀜
// ------------------------------------------------------------
const _s2Pillar = SCRIPTS.s2Pillar;
SCRIPTS.s2Pillar = async function (w) {
  const n = Player.badges.length;
  if (n < 2) return _s2Pillar(w);
  Flags.set('s2_pillar_glow');
  if (Flags.has('s2_anchor_done')) { await say(['돌기둥의 글자가 모두 은은하게 빛나고 있다.', '"닻은 다시 시간을 묶었다. 기억하는 자가 있는 한, 과거는 사라지지 않는다."']); return; }
  await say(['돌기둥의 글자 ' + n + '개가 빛나고 있다.', n >= 8 ? '"여덟 빛이 모였다. 닻의 탑으로."' : '"...닻... 여덟 빛... 거울 호수..."']);
};
const _s2Prof = SCRIPTS.s2Prof;
SCRIPTS.s2Prof = async function (w) {
  if (!Flags.has('s2_rival1') || Player.badges.length < 2) return _s2Prof(w);
  const S = { speaker: S2_PROF }, n = s2Caught();
  if (Flags.has('s2_champion')) { await say(['챔피언이 됐다니, 정말 자랑스럽구나!', '도감은 ' + n + '종... 이 대륙엔 아직 만날 포켓몬이 많단다.'], S); return; }
  if (Flags.has('s2_anchor_done')) { await say(['닻의 탑 일은 들었단다. 고맙다, ' + Player.name + '.', '이제 리그로 가렴. 승리의 길이 열렸어.'], S); return; }
  await say(['도감은 ' + n + '종이구나!', '배지가 ' + Player.badges.length + '개... 돌기둥의 빛도 그만큼 늘었지.', '퀘스트 수첩을 보면 다음에 갈 곳이 적혀 있단다.'], S);
};

// ------------------------------------------------------------
// 퀘스트 화면: 시즌 2 전체 줄거리 + 민가 사이드 퀘스트
// ------------------------------------------------------------
const s2Bd = i => () => Player.badges.includes(S2_GYMS[i].badge);
const _s2MainAct1 = mainQuests, _s2SideAct1 = sideQuests;
// eslint-disable-next-line no-global-assign
mainQuests = function () {
  if (!Season.is2()) return _s2MainAct1();
  const a = _s2MainAct1().filter(q => q.id !== 's2_next');
  // 돌기둥 조사는 곁가지라, 다음 배지를 받으면 끝난 것으로 침 (새벽마을에 안 돌아가도 다음 목표가 보이게)
  const pl = a.find(q => q.id === 's2_pillar'); if (pl) { const d = pl.done; pl.done = () => d() || Player.badges.length >= 2; }
  return a.concat([
    { id: 's2_r2', title: '2번 도로의 카이', where: 'S2_R2', desc: '이음시티 동쪽 2번 도로로 가자. 카이가 기다리고 있는 것 같다.', done: () => Flags.has('s2_rival2') },
    { id: 's2_gym2', title: '2번째 체육관: 물결항', where: 'S2_MUL', desc: '이끼숲을 지나 물결항의 해미 관장(물 타입)에게 이기자.', done: s2Bd(1) },
    { id: 's2_light', title: '등대의 돌판', where: 'S2_MUL', desc: '물결항 등대지기를 찾아가 배지 두 개로 돌판을 읽어 보자.', done: () => Flags.has('s2_light') },
    { id: 's2_mine', title: '화강 광산의 균열', where: 'S2_HWA', desc: '3번 도로를 지나 화강시티로. 광산 안쪽의 균열단을 막자.', done: () => Flags.has('s2_mine_admin') },
    { id: 's2_gym3', title: '3번째 체육관: 화강시티', where: 'S2_HWA', desc: '화강시티 단우 관장(바위 타입)에게 이기자.', done: s2Bd(2) },
    { id: 's2_obs', title: '별빛 천문대', where: 'S2_BYE', desc: '4번 도로를 지나 별빛시티 천문대의 한별 박사를 만나자.', done: () => Flags.has('s2_obs1') },
    { id: 's2_gym4', title: '4번째 체육관: 별빛시티', where: 'S2_BYE', desc: '별빛시티 소리 관장(에스퍼 타입)에게 이기자.', done: s2Bd(3) },
    { id: 's2_rival4', title: '천문대의 다툼', where: 'S2_BYE', desc: '배지 네 개를 들고 천문대의 박사에게 돌아가자.', done: () => Flags.has('s2_rival4') },
    { id: 's2_gym5', title: '5번째 체육관: 바람언덕마을', where: 'S2_BAR', desc: '5번 도로 바람골을 지나 하늘 관장(비행 타입)에게 이기자. 이기면 공중날기를 쓸 수 있다.', done: s2Bd(4) },
    { id: 's2_past', title: '200년 전의 아스텔', where: 'S2_AST', desc: '옛 수도 아스텔 한가운데 균열로 들어가 사라진 연 관장을 찾자.', done: () => Flags.has('s2_ast_fixed') },
    { id: 's2_gym6', title: '6번째 체육관: 아스텔', where: 'S2_AST', desc: '돌아온 연 관장(고스트 타입)에게 이기자.', done: s2Bd(5) },
    { id: 's2_gym7', title: '7번째 체육관: 서리마을', where: 'S2_SEO', desc: '7번 도로 눈보라길을 지나 겨울 관장(얼음 타입)에게 이기자.', done: s2Bd(6) },
    { id: 's2_gym8', title: '8번째 체육관: 모래시티', where: 'S2_MOR', desc: '8번 도로 빙하골을 지나 황토 관장(땅 타입)에게 이기자.', done: s2Bd(7) },
    { id: 's2_anchor', title: '닻의 탑', where: 'S2_LAKE', desc: '9번 도로 끝 거울 호수의 닻의 탑에 올라 균열단 보스 제로스를 막자.', done: () => Flags.has('s2_anchor_done') },
    { id: 's2_rival6', title: '리그 앞의 카이', where: 'S2_LEAGUE', desc: '승리의 길을 지나 포켓몬 리그 앞에서 카이와 마지막 승부를 하자.', done: () => Flags.has('s2_rival6') },
    { id: 's2_champion', title: '챔피언 되기', where: 'S2_LEAGUE', desc: '사천왕 네 명과 챔피언 아리아를 이기자.', done: () => Flags.has('s2_champion') },
    { id: 's2_post', title: '시간과 공간의 신', where: 'S2_LAKE', desc: '거울 호수에 나타난 디아루가·펄기아·기라티나를 만나자. 리그 광장에서는 균열 지대와 배틀 타워도 열린다.', done: () => caughtAll('DIALGA', 'PALKIA', 'GIRATINA') },
  ]);
};
// eslint-disable-next-line no-global-assign
sideQuests = function () {
  if (!Season.is2()) return _s2SideAct1();
  return _s2SideAct1().concat(Object.entries(S2_QUESTS).map(([key, q]) => ({
    id: 's2q_' + key, giver: [['s2Quest', key]], title: q.title, where: q.town, reward: itemName(ITEMS[q.reward[0]] ? q.reward[0] : 'RARECANDY') + ' ' + q.reward[1] + '개',
    desc: MAPS[q.town].name + ' ' + q.who + '의 부탁: ' + q.ask[q.ask.length - 1], progress: () => s2QuestProgress(q),
    avail: () => Flags.has('s2v_' + q.town), done: () => Flags.has('s2_q_' + key + '_done'),
  })));
};

// ------------------------------------------------------------
// 가 본 마을 기억 (공중날기·지도용)
// ------------------------------------------------------------
const S2_TOWNS = ['S2_DAWN', 'S2_EUM', 'S2_MUL', 'S2_HWA', 'S2_BYE', 'S2_BAR', 'S2_AST', 'S2_SEO', 'S2_MOR', 'S2_LEAGUE'];
{
  const _load = World.prototype.load;
  World.prototype.load = function (key, ...rest) {
    const r = _load.call(this, key, ...rest);
    if (Season.is2() && S2_TOWNS.includes(key)) Flags.set('s2v_' + key);
    return r;
  };
}

// ------------------------------------------------------------
// 지역 지도 + 공중날기: 원작 지도 화면(테두리·커서·주인공 얼굴 그림)에 아스테라 지형을 픽셀로 그림
//   방향키로 마을을 둘러보고(가 본 곳은 이름·소개), 공중날기에선 가 본 마을로 날아감
// ------------------------------------------------------------
// 지도 좌표는 지도 그림(480x272, 원작 지도와 같은 크기) 위의 점. 화면에는 (MAP_X, MAP_Y) 만큼 옮겨 그림
//   그림은 240x136 픽셀로 그린 뒤 2배로 키움 (원작처럼 또렷한 픽셀)
const S2_MAP_X = 16, S2_MAP_Y = 34;
const S2_NODES = {
  // 이웃한 마을끼리 x 나 y 를 맞춰서 길이 곧은 일자로 이어지게 함 (호수→리그 길만 한 번 꺾임)
  S2_DAWN: [240, 236], S2_EUM: [240, 188], S2_MUL: [352, 188], S2_HWA: [352, 124], S2_BYE: [280, 124], S2_BAR: [280, 44],
  S2_AST: [200, 44], S2_SEO: [80, 44], S2_MOR: [80, 116], S2_LAKE: [192, 116], S2_LEAGUE: [120, 212],
};
// 마을 한 줄 소개 (가 본 곳만 보여 줌)
const S2_NODE_INFO = {
  S2_DAWN: '모험이 시작되는 작은 마을', S2_EUM: '길과 사람이 모이는 도시 · 새싹 체육관', S2_MUL: '바닷바람이 부는 항구 · 물결 체육관 · 등대',
  S2_HWA: '광산의 도시 · 화강 체육관', S2_BYE: '아스테라에서 가장 큰 도시 · 별빛 체육관 · 천문대', S2_BAR: '풍차가 도는 언덕 마을 · 바람 체육관',
  S2_AST: '200년 전의 옛 수도 · 옛빛 체육관', S2_SEO: '오로라가 뜨는 눈의 마을 · 서리 체육관', S2_MOR: '모래바람의 도시 · 대지 체육관 · 주간 레이드',
  S2_LAKE: '거울 호수 한가운데 닻의 탑', S2_LEAGUE: '여덟 배지를 모은 트레이너가 오르는 곳',
};
// 길(도로·숲·동굴)은 양 끝 마을 사이 어디쯤인지
const S2_EDGES = { S2_R1: ['S2_DAWN', 'S2_EUM'], S2_R2: ['S2_EUM', 'S2_MUL', 0.3], S2_MOSS: ['S2_EUM', 'S2_MUL', 0.7], S2_R3: ['S2_MUL', 'S2_HWA'], S2_ECHO: ['S2_MUL', 'S2_HWA'],
  S2_MINE: ['S2_HWA', 'S2_HWA'], S2_R4: ['S2_HWA', 'S2_BYE'], S2_R5: ['S2_BYE', 'S2_BAR'], S2_R6: ['S2_BAR', 'S2_AST'], S2_AST_PAST: ['S2_AST', 'S2_AST'], S2_R7: ['S2_AST', 'S2_SEO'],
  S2_R8: ['S2_SEO', 'S2_MOR'], S2_GLACIER: ['S2_SEO', 'S2_MOR'], S2_R9: ['S2_MOR', 'S2_LAKE'], S2_ANCHOR: ['S2_LAKE', 'S2_LAKE'], S2_VICTORY: ['S2_LAKE', 'S2_LEAGUE'] };
const S2_PATH = ['S2_DAWN', 'S2_EUM', 'S2_MUL', 'S2_HWA', 'S2_BYE', 'S2_BAR', 'S2_AST', 'S2_SEO', 'S2_MOR', 'S2_LAKE', 'S2_LEAGUE'];
// 두 마을 사이 길: 세로로 갔다가 가로로 꺾는 선. 꺾이는 점 = [a.x, b.y] (x·y 가 같은 마을끼리는 그냥 일자)
function s2Bend(a, b) { return [a[0], b[1]]; }
// 길 위의 t(0~1) 지점 (꺾인 선 전체 길이 기준)
function s2AlongPath(a, b, t) {
  const c = s2Bend(a, b), l1 = Math.abs(c[1] - a[1]), l2 = Math.abs(b[0] - c[0]), d = (l1 + l2) * t;
  if (d <= l1) return [a[0], a[1] + Math.sign(c[1] - a[1]) * d];
  return [c[0] + Math.sign(b[0] - c[0]) * (d - l1), c[1]];
}
// 지금 있는 곳 → 지도 그림 위 [x, y] (실내면 들어온 바깥 맵 기준)
function s2Here() {
  const w = Game.world; if (!w) return null;
  // 바깥 맵·동굴(S2_EDGES 에 있음)은 그 자리, 그 밖의 실내는 들어온 바깥 맵
  const k2 = MAPS[w.key] || S2_EDGES[w.key] ? w.key : (Player.returnPoint && Player.returnPoint.map);
  if (S2_NODES[k2]) return S2_NODES[k2];
  const e = S2_EDGES[k2]; if (!e) return null;
  return s2AlongPath(S2_NODES[e[0]], S2_NODES[e[1]], e[2] === undefined ? 0.5 : e[2]);
}
// 지도에서 이름이 보이는 곳 (새벽마을은 처음부터, 닻의 탑은 모래시티에 가 본 뒤부터)
function s2NodeSeen(k) { return k === 'S2_DAWN' || (k === 'S2_LAKE' ? Flags.has('s2v_S2_MOR') : Flags.has('s2v_' + k)); }
// 지금 있는 곳 → 가장 가까운 지도 점 이름 (커서 처음 자리)
function s2HereKey() {
  const h = s2Here(); if (!h) return 'S2_DAWN';
  let best = 'S2_DAWN', bd = 1e9;
  for (const [k, p] of Object.entries(S2_NODES)) { const d = Math.hypot(p[0] - h[0], p[1] - h[1]); if (d < bd) { bd = d; best = k; } }
  return best;
}

// 지도 바탕 그림 (한 번만 만듦): 바다·해안·지형·길을 240x136 픽셀로 그림
function s2MapArt() {
  if (s2MapArt.c) return s2MapArt.c;
  const W = 240, H = 136;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  s2MapArt.c = c;
  if (!g || typeof g.fillRect !== 'function') return c;
  const hsh = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // 부드러운 잡음 (해안선이 울퉁불퉁하게)
  const vn = (x, y, s) => { const X = Math.floor(x / s), Y = Math.floor(y / s), fx = x / s - X, fy = y / s - Y;
    const a = hsh(X, Y), b = hsh(X + 1, Y), cc = hsh(X, Y + 1), d = hsh(X + 1, Y + 1), u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v; };
  const N = Object.fromEntries(Object.entries(S2_NODES).map(([k, [x, y]]) => [k, [x / 2, y / 2]]));
  // 땅: 마을마다 둥근 땅 + 잡음. 1 이상이면 땅
  const land = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let f = 0;
    for (const [k, [nx, ny]] of Object.entries(N)) f = Math.max(f, 1 - Math.hypot(x - nx, (y - ny) * 1.1) / (k === 'S2_LAKE' ? 34 : 29));
    f += (vn(x, y, 14) - 0.5) * 0.5 + (vn(x, y, 5) - 0.5) * 0.12;
    land[y * W + x] = f > 0.12 && x > 3 && y > 2 && x < W - 4 && y < H - 3 ? 1 : 0;
  }
  // 바다에서 떨어진 거리 (해안 띠를 그리려고)
  const dist = new Uint8Array(W * H).fill(255), q = [];
  for (let i = 0; i < W * H; i++) if (!land[i]) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; q.push(j); } } }
  // 지형: 가장 가까운 마을에 따라 색
  // 지형은 마을 둘레(반지름 약 22)까지만, 경계는 잡음으로 들쭉날쭉하게. 그 밖은 풀밭
  const near = (x, y) => { let best = null, bd = 1e9; for (const [k, [nx, ny]] of Object.entries(N)) { const d = Math.hypot(x - nx, y - ny) + (vn(x, y, 6) - 0.5) * 14 + (hsh(x, y) - 0.5) * 3; if (d < bd) { bd = d; best = k; } } return bd < 22 ? best : null; };
  const BIOME = { S2_SEO: ['#e8f0f8', '#c8d8ec'], S2_MOR: ['#e8c878', '#d4ae5c'], S2_HWA: ['#c8a878', '#b49064'], S2_AST: ['#98b88c', '#86a87c'], S2_BAR: ['#8cd48c', '#7cc47c'] };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let col;
    if (!land[i]) {
      // 바다: 원작처럼 밝은 하늘색 + 가끔 물결 점, 해안 가까이는 얕은 물
      let dl = 9; for (let r = 1; r <= 2 && dl === 9; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (land[(y + dy) * W + x + dx]) dl = r;
      col = dl === 1 ? '#8cd8f0' : (y % 6 === 0 && (x + y * 3) % 13 < 3 ? '#78c8ec' : '#58b8e0');
    } else if (dist[i] === 1) col = '#a07840';          // 해안선
    else if (dist[i] === 2) col = '#e8d8a0';            // 모래사장
    else { const b = BIOME[near(x, y)] || ['#6cc28c', '#5cb07c']; col = (x + y) % 2 === 0 && hsh(x, y) < 0.35 ? b[1] : b[0]; }
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
  // 장식: 나무(작은 숲), 산, 눈 덮인 산, 모래 언덕, 호수와 닻의 탑
  const tree = (x, y) => { px(x - 1, y - 3, 3, 3, '#2f7a44'); px(x - 1, y - 3, 1, 1, '#58b070'); px(x, y, 1, 1, '#6a4a2a'); };
  const mount = (x, y, snow) => { for (let r = 0; r < 5; r++) { px(x - r, y - 4 + r, r * 2 + 1, 1, r < 2 && snow ? '#ffffff' : (r < 2 ? '#c8c0b0' : '#8c8478')); } px(x - 4, y + 1, 4, 1, '#6c6458'); };
  const onLand = (x, y) => land[(y | 0) * W + (x | 0)] && dist[(y | 0) * W + (x | 0)] > 3;
  const scatter = (cx, cy, rx, ry, n, f, seed) => { for (let i = 0; i < n; i++) { const x = Math.round(cx + (hsh(seed, i) - 0.5) * rx * 2), y = Math.round(cy + (hsh(i, seed) - 0.5) * ry * 2); if (onLand(x, y)) f(x, y); } };
  const mid = (a, b, t) => { const p = s2AlongPath(S2_NODES[a], S2_NODES[b], t); return [p[0] / 2, p[1] / 2]; };
  { const [x, y] = mid('S2_EUM', 'S2_MUL', 0.7); scatter(x, y + 8, 14, 7, 22, tree, 3); }   // 이끼숲
  scatter(N.S2_DAWN[0] - 18, N.S2_DAWN[1] - 4, 8, 6, 8, tree, 5);
  scatter(N.S2_AST[0] + 16, N.S2_AST[1] + 14, 10, 6, 8, tree, 7);
  scatter(N.S2_HWA[0] + 14, N.S2_HWA[1] - 10, 10, 8, 6, (x, y) => mount(x, y, false), 11);   // 광산
  scatter(N.S2_SEO[0] + 4, N.S2_SEO[1] + 22, 16, 6, 6, (x, y) => mount(x, y, true), 13);     // 빙하골
  scatter(N.S2_MOR[0] - 4, N.S2_MOR[1] + 14, 12, 6, 6, (x, y) => { px(x - 3, y, 7, 1, '#c09848'); px(x - 2, y - 1, 5, 1, '#f0d890'); }, 17);   // 모래 언덕
  // 길: 회색 테두리 → 흰 선 (호수보다 먼저 그려서 탑을 가리지 않음)
  const seg = (a, b, w, col) => { const x0 = Math.min(a[0], b[0]) / 2, y0 = Math.min(a[1], b[1]) / 2; px(x0 - w, y0 - w, Math.abs(a[0] - b[0]) / 2 + w * 2 + 1, Math.abs(a[1] - b[1]) / 2 + w * 2 + 1, col); };
  for (const [w, col] of [[1, '#68707c'], [0, '#f8f8f8']]) for (let i = 0; i < S2_PATH.length - 1; i++) {
    const a = S2_NODES[S2_PATH[i]], b = S2_NODES[S2_PATH[i + 1]], c2 = s2Bend(a, b);
    seg(a, c2, w, col); seg(c2, b, w, col);
  }
  // 거울 호수 + 닻의 탑
  const [lx, ly] = N.S2_LAKE;
  for (let y = -10; y <= 10; y++) for (let x = -14; x <= 14; x++) { const d = Math.hypot(x / 14, y / 10); if (d <= 1) px(lx + x, ly + y, 1, 1, d > 0.82 ? '#3878b8' : (d > 0.7 && (x + y) % 3 === 0 ? '#80c8f0' : '#4898d8')); }
  px(lx - 1, ly - 9, 3, 9, '#e8e0f8'); px(lx - 1, ly - 9, 1, 9, '#b8a8e0'); px(lx - 2, ly - 1, 5, 2, '#9080c0'); px(lx, ly - 11, 1, 2, '#f8d030');
  return c;
}

class S2RegionMap2 extends Win {
  // fly: 공중날기 모드 (가 본 마을만 고를 수 있고 A 로 날아감). 보기 모드: 모든 곳을 방향키로 둘러봄
  constructor(fly) {
    super(); this.fly = fly; this.t = 0;
    this.list = fly ? S2_TOWNS.filter(k => k === 'S2_DAWN' || Flags.has('s2v_' + k)) : Object.keys(S2_NODES);
    const cur = Game.world && Game.world.key, hk = S2_NODES[cur] ? cur : s2HereKey();
    this.k = this.list.includes(hk) ? hk : this.list[0];
  }
  // 누른 방향 쪽에서 가장 가까운 곳으로 커서 이동 (방향에서 많이 벗어난 곳은 덜 가깝게 침)
  move(dir) {
    const [dx, dy] = DIRS[dir], [x0, y0] = S2_NODES[this.k];
    let best = null, bs = 1e9;
    for (const k of this.list) {
      if (k === this.k) continue;
      const [x, y] = S2_NODES[k], ax = x - x0, ay = y - y0, fwd = ax * dx + ay * dy;
      if (fwd <= 0) continue;
      const s = fwd + Math.abs(ax * dy - ay * dx) * 2;
      if (s < bs) { bs = s; best = k; }
    }
    if (best) { this.k = best; SE.cursor(); }
  }
  update() {
    this.t++;
    for (const d of ['up', 'down', 'left', 'right']) if (Input.rep(d)) this.move(d);
    if (this.fly) {
      if (Input.trig('A')) { SE.ok(); this.close(this.k); }
      if (Input.trig('B')) { SE.cancel(); this.close(null); }
    } else if (Input.trig('B') || Input.trig('A')) { SE.cancel(); this.close(); }
  }
  draw(ctx) {
    const X = S2_MAP_X, Y = S2_MAP_Y;
    drawImg(ctx, 'Graphics/UI/Town Map/bg.png', 0, 0) || (ctx.fillStyle = '#383848', ctx.fillRect(0, 0, SCREEN_W, SCREEN_H));
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(s2MapArt(), X, Y, 480, 272);
    ctx.restore();
    // 마을: 원작처럼 빨간 네모 (안 가 본 곳은 회색). 큰 도시는 가로로 김
    for (const [k, [x, y]] of Object.entries(S2_NODES)) {
      if (k === 'S2_LAKE') continue;   // 닻의 탑은 그림에 있음
      const seen = s2NodeSeen(k), wide = k === 'S2_BYE' || k === 'S2_LEAGUE';
      const w = wide ? 24 : 16, h = 14, l = X + x - w / 2, t = Y + y - h / 2;
      ctx.fillStyle = '#382830'; ctx.fillRect(l, t, w, h);
      ctx.fillStyle = seen ? '#e04850' : '#9098a8'; ctx.fillRect(l + 2, t + 2, w - 4, h - 4);
      ctx.fillStyle = seen ? '#f89098' : '#c0c8d0'; ctx.fillRect(l + 2, t + 2, w - 4, 2);
      ctx.fillStyle = seen ? '#a02838' : '#687080'; ctx.fillRect(l + 2, t + h - 4, w - 4, 2);
    }
    // 지금 있는 곳: 주인공 얼굴 (깜빡임)
    const here = s2Here();
    if (here && Math.floor(this.t / 20) % 4 !== 3) {
      const hx = X + here[0], hy = Y + here[1];
      drawImg(ctx, 'Graphics/UI/Town Map/player_POKEMONTRAINER_' + (Player.gender === 'F' ? 'Leaf' : 'Red') + '.png', 0, 0, 32, 32, hx - 12, hy - 12, 24, 24) || (ctx.fillStyle = '#f33', ctx.fillRect(hx - 4, hy - 4, 8, 8));
    }
    // 커서 (원작 커서 그림, 두 장면을 번갈아)
    const [cx, cy] = S2_NODES[this.k], f = Math.floor(this.t / 16) % 2;
    drawImg(ctx, 'Graphics/UI/Town Map/cursor.png', f * 32, 0, 32, 32, X + cx - 16, Y + cy - 16, 32, 32) || (ctx.strokeStyle = '#6ff', ctx.strokeRect(X + cx - 12, Y + cy - 12, 24, 24));
    // 위: 지방 이름 · 아래: 고른 곳 이름과 소개
    text(ctx, this.fly ? '공중날기' : '아스테라 지방', 20, 6, { size: 20, ...WHITE_TEXT });
    text(ctx, '배지 ' + Player.badges.length + ' / 8', 492, 6, { size: 18, align: 'right', ...WHITE_TEXT });
    const seen = s2NodeSeen(this.k), name = seen ? (this.k === 'S2_LAKE' ? '거울 호수 · 닻의 탑' : MAPS[this.k].name) : '???';
    const isHere = s2HereKey() === this.k && S2_NODES[Game.world && Game.world.key];
    textFit(ctx, name + (isHere ? '   ◀ 현재 위치' : ''), 24, 312, 464, { size: 20, ...WHITE_TEXT });
    const sub = this.fly ? '방향키 고르기 · A 날아가기 · B 취소' : (seen ? S2_NODE_INFO[this.k] : '아직 가 보지 않은 곳') + '   (B 닫기)';
    textFit(ctx, sub, 24, 336, 464, { size: 15, color: '#c8d0e8', shadow: '#202030' });
  }
}
{
  const _run = StartMenu.prototype.run;
  StartMenu.prototype.run = async function (k) {
    if (Season.is2() && k === 'map') { await Game.open(new S2RegionMap2(false)); return; }
    if (Season.is2() && k === 'fly') {
      if (!Flags.has('s2_fly')) { await say('바람언덕마을 하늘 관장에게 배지를 받으면 공중날기를 쓸 수 있다!'); return; }
      if (!Game.world || !Game.world.def.outdoor) { await say('여기서는 날 수 없다!'); return; }
      const dest = await Game.open(new S2RegionMap2(true));
      if (!dest) return;
      this.close(); Game.world.busy = true;
      try {
        Audio2.se('Fly');
        Player.returnPoint = null;
        await s2Warp(Game.world, dest, ...(dest === 'S2_DAWN' ? [5, 7] : flySpot(dest)));
      } finally { Game.world.busy = false; }
      return;
    }
    return _run.call(this, k);
  };
}
