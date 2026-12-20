// ============================================================
// s2/maps_act1.js - 시즌 2 1막 맵: 새벽마을 → 1번 도로 → 이음시티(체육관 1)
//   * 맵 형식은 world.js 와 같음 (rows 글자 격자 + stamps 건물 + exits 출구)
//   * 범례: T 나무 / . 풀밭 / , 풀숲(야생) / = 흙길 / - 포장길 / ~ 바다 / f 꽃 / b 덤불 / R 바위 / p 꽃덤불 / s 표지판
//   * 키는 모두 S2_ 로 시작 → 시즌 1 맵·스토리 훅·온라인 방과 섞이지 않음
// ============================================================
'use strict';

// ------------------------------------------------------------
// 새벽마을 (시작 마을, 남쪽 해안의 개척 마을)
//   주인공 집·카이 집·탐사대 연구소, 아래쪽 선착장, 왼쪽 아래 "떠오를 때부터 있던" 오래된 돌기둥 (1막 복선)
// ------------------------------------------------------------
MAPS.S2_DAWN = {
  name: '새벽마을', bgm: 'HGSS 104 New Bark Town', battleBg: 'field', outdoor: true, season: 2,
  rows: [
    'TTTTTTTTTTT==TTTTTTTTTTT',
    'TTTTTTTTTTT==TTTTTTTTTTT',
    'TT.........==.........TT',
    'TT.........==.........TT',
    'TT.........==.........TT',
    'TT.........==.........TT',
    'TT.........==.........TT',
    'TT...===============..TT',
    'TT.........==.........TT',
    'TT..f......==...s.....TT',
    'TT.........==.........TT',
    'TT....................TT',
    'TT....................TT',
    'TT....................TT',
    'TT....................TT',
    'TT.........==.........TT',
    'TT..R......==......b..TT',
    'TTp........==.........TT',
    'TT......========......TT',
    '~~~~~~~~~~~==~~~~~~~~~~~',
    '~~~~~~~~~~~==~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~',
  ],
  stamps: [['house_green', 3, 3, 'S2_HOME'], ['house_blue', 15, 3, 'S2_RIVAL_HOME'], ['lab', 9, 11, 'S2_LAB']],
  exits: { north: { to: 'S2_R1', dx: 0 } },
  signs: [{ x: 16, y: 9, text: '새벽마을\n개척민이 처음 닻을 내린 바닷가 마을' }],
  npcs: [
    { id: 's2_dawn_girl', x: 6, y: 12, sprite: 'NPC 05', dir: 'down', move: 'wander', text: ['우리 할아버지는 이 대륙이 바다에서 떠오르던 날을 봤대.', '하늘이 두 번 밝아졌다나 뭐라나.'] },
    { id: 's2_dawn_boy', x: 19, y: 13, sprite: 'NPC 03', dir: 'left', move: 'look', text: ['연구소 박사님이 요즘 밤마다 돌기둥을 조사하셔.', '저 돌기둥, 가끔 혼자 빛난대!'] },
    { id: 's2_dawn_sailor', x: 12, y: 20, sprite: 'trainer_SAILOR', dir: 'up', move: 'look', text: ['개척선은 여기서 처음 닻을 내렸지.', '그날 이후로 이 바다엔 처음 보는 포켓몬이 자꾸 떠밀려 와.'] },
    // 오래된 돌기둥 (바위 칸): 말 걸면 조사 — 1막 복선
    { id: 's2_pillar', x: 4, y: 16, sprite: '', dir: 'down', move: 'still', script: 's2Pillar' },
  ],
  triggers: [
    { x: 11, y: 2, w: 2, h: 1, cond: () => !Flags.has('s2_starter'), run: 's2BlockNoStarter' },
  ],
};

// ------------------------------------------------------------
// 1번 도로 (새벽마을 → 이음시티)
// ------------------------------------------------------------
MAPS.S2_R1 = {
  name: '1번 도로', bgm: 'HGSS 109 Route 29', battleBg: 'field', outdoor: true, season: 2,
  rows: [
    'TTTTTTTTTTT==TTTTTTTTTTT',
    'TTTTTTTTTTT==TTTTTTTTTTT',
    'TT.........==.........TT',
    'TT,,,,,....==....,,,,,TT',
    'TT,,,,,....==....,,,,,TT',
    'TT,,,,,....==....,,,,,TT',
    'TT.........==.........TT',
    'TTTTTT.....==.....TTTTTT',
    'TTTTTT.....==.....TTTTTT',
    'TT.....b...==...b.....TT',
    'TT..,,,,,,.==.,,,,,,..TT',
    'TT..,,,,,,.==.,,,,,,..TT',
    'TT..,,,,,,.==.,,,,,,..TT',
    'TT.........==.........TT',
    'TT.......s.==....R....TT',
    'TTTTTTT....==....TTTTTTT',
    'TTTTTTT....==....TTTTTTT',
    'TT...ff....==....,,,,.TT',
    'TT...ff....==....,,,,.TT',
    'TT.........==....,,,,.TT',
    'TT.p.......==.........TT',
    'TT.........==.........TT',
    'TTTTTTTTTTT==TTTTTTTTTTT',
    'TTTTTTTTTTT==TTTTTTTTTTT',
  ],
  exits: { south: { to: 'S2_DAWN', dx: 0 }, north: { to: 'S2_EUM', dx: 4 } },
  signs: [{ x: 9, y: 14, text: '1번 도로\n↑ 이음시티   ↓ 새벽마을' }],
  encounters: { min: 2, max: 5, list: [['STARLY', 18], ['SKWOVET', 16], ['WOOLOO', 14], ['NICKIT', 12], ['LECHONK', 12], ['BUNNELBY', 10], ['ROOKIDEE', 8], ['FLETCHLING', 6], ['PICHU', 4]] },
  trainers: [
    { id: 's2_r1_youngster', x: 14, y: 11, sprite: 'YOUNGSTER', dir: 'left', sight: 4, cls: '반바지 꼬마', name: '태오', team: [['SKWOVET', 4], ['STARLY', 4]], money: 60, before: '개척민 아이끼리 승부다!', after: '으앗, 졌다...' },
    { id: 's2_r1_lass', x: 6, y: 4, sprite: 'LASS', dir: 'right', sight: 4, cls: '짧은치마', name: '하린', team: [['WOOLOO', 5]], money: 80, before: '내 울루 털, 폭신하지?', after: '폭신함으로는 못 이기는구나.' },
    { id: 's2_r1_bug', x: 19, y: 18, sprite: 'BUGCATCHER', dir: 'left', sight: 3, cls: '곤충채집소년', name: '준호', team: [['NICKIT', 5], ['BUNNELBY', 5]], money: 70, before: '풀숲은 내 구역이야!', after: '다음엔 더 강한 애를 잡을 거야.' },
  ],
  items: [{ id: 's2_r1_potion', x: 21, y: 21, item: 'POTION' }, { id: 's2_r1_ball', x: 3, y: 3, item: 'POKEBALL', n: 2 }],
};

// ------------------------------------------------------------
// 이음시티 (체육관 1: 풀) — 대륙 남쪽 길들이 처음 만나는 마을
//   동쪽 2번 도로는 2단계에서 열림 (지금은 공사 중 표지판)
// ------------------------------------------------------------
MAPS.S2_EUM = {
  name: '이음시티', bgm: 'HGSS 113 Cherrygrove City', battleBg: 'field', outdoor: true, season: 2,
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    'TT............................TT',
    'TT............................TT',
    'TT............................TT',
    'TT............................TT',
    'TT............................TT',
    'TT............................TT',
    'TT..------------------------..TT',
    'TT..--........--..........--..TT',
    'TT..--........--..........--..TT',
    'TT..--........--..........--..TT',
    'TT..--........--..........--.sTT',
    'TT..--..ff....--..........--..TT',
    'TT..--........--..........--..TT',
    'TT..--------------------------TT',
    'TT............--..............TT',
    'TT..p.........--.....s........TT',
    'TT............--..........ff..TT',
    'TT..bb........--..........ff..TT',
    'TT............--..............TT',
    'TT............--..............TT',
    'TTTTTTTTTTTTTTT--TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTT--TTTTTTTTTTTTTTT',
  ],
  signGround: '-',
  stamps: [['pc', 5, 3, 'PC'], ['mart', 11, 4, 'MART'], ['gym', 19, 2, 'S2_EUM_GYM'], ['house_small', 7, 9, 'S2_EUM_HOUSE1'], ['house_green', 19, 10, 'S2_EUM_HOUSE2']],
  exits: { south: { to: 'S2_R1', dx: -4 } },
  signs: [
    { x: 21, y: 17, text: '이음시티\n대륙의 길이 처음 만나는 곳\n이음 체육관 관장: 버들' },
    { x: 29, y: 12, text: '→ 2번 도로 (이끼숲 방면)\n지금은 길을 넓히는 공사 중입니다.' },
  ],
  npcs: [
    { id: 's2_eum_worker', x: 28, y: 9, sprite: 'trainer_WORKER', dir: 'left', move: 'look', text: ['이 앞은 공사 중이야.', '이끼숲으로 가는 길이 넓어지면 물결항까지 금방이지!'] },
    { id: 's2_eum_girl', x: 24, y: 19, sprite: 'NPC 07', dir: 'left', move: 'wander', text: ['버들 관장님은 풀 타입 전문가야.', '불꽃이나 비행 타입 기술이 잘 통한대!'] },
    { id: 's2_eum_old', x: 9, y: 17, sprite: 'NPC 06', dir: 'down', move: 'look', text: ['이 마을 이름이 왜 "이음"인지 아니?', '떠오른 대륙에서 처음으로 길이 이어진 곳이라 그렇단다.'] },
  ],
};

// ------------------------------------------------------------
// 실내 (템플릿은 interiors.js 의 house1·house2·lab·gym1)
// ------------------------------------------------------------
Object.assign(INTERIOR_DEFS, {
  S2_HOME: { tmpl: 'house1', name: '우리 집', bgm: 'HGSS 104 New Bark Town', exit: [9, 11],
    npcs: [{ id: 's2_mom', x: 11, y: 7, sprite: 'NPC_MidageWoman', dir: 'down', move: 'look', script: 's2Mom' }] },
  S2_RIVAL_HOME: { tmpl: 'house2', name: '카이의 집', bgm: 'HGSS 104 New Bark Town', exit: [9, 11],
    npcs: [{ id: 's2_rival_mom', x: 7, y: 6, sprite: 'NPC 06', dir: 'right', move: 'look', text: ['카이는 새벽부터 돌기둥 사진을 찍으러 나갔단다.', '어릴 때부터 옛날이야기만 나오면 눈이 반짝였지.'] }] },
  S2_LAB: { tmpl: 'lab', name: '아스테라 탐사대 연구소', bgm: 'HGSS 158 National Park', exit: [6, 13],
    npcs: [
      { id: 's2_prof', x: 9, y: 6, sprite: 'trainer_SCIENTIST', dir: 'down', move: 'look', script: 's2Prof' },
      { id: 's2_lab_rival', x: 7, y: 6, sprite: 'trainer_COOLTRAINER_M', dir: 'down', move: 'look', cond: () => !Flags.has('s2_rival1'), script: 's2LabRival' },
      { id: 's2_lab_aide', x: 3, y: 10, sprite: 'trainer_SCIENTIST', dir: 'right', move: 'look', text: ['우리 탐사대는 대륙이 왜 떠올랐는지 조사하고 있어.', '박사님은 "시간의 닻"이라는 옛 기록을 찾고 계시지.'] },
      { id: 's2_ball_1', x: 8, y: 4, sprite: 'Object ball', dir: 'down', move: 'still', cond: () => !Flags.has('s2_starter'), script: 's2StarterBall', arg: 0 },
      { id: 's2_ball_2', x: 9, y: 4, sprite: 'Object ball', dir: 'down', move: 'still', cond: () => !Flags.has('s2_starter'), script: 's2StarterBall', arg: 1 },
      { id: 's2_ball_3', x: 10, y: 4, sprite: 'Object ball', dir: 'down', move: 'still', cond: () => !Flags.has('s2_starter'), script: 's2StarterBall', arg: 2 },
    ] },
  S2_EUM_GYM: { tmpl: 'gym1', name: '이음 체육관', bgm: 'HGSS 158 National Park', battleBg: 'gym', exit: [10, 11],
    npcs: [
      { id: 's2_gym1_leader', x: 10, y: 5, sprite: 'trainer_AROMALADY', dir: 'down', move: 'still', script: 's2GymLeader', arg: 0 },
      { id: 's2_gym1_guide', x: 9, y: 8, sprite: 'NPC 15', dir: 'down', move: 'look', text: ['어서 와, 도전자!', '버들 관장은 풀 타입! 불꽃·비행·벌레 타입 기술을 노려!'] },
    ],
    trainers: [{ id: 's2_gym1_t1', x: 11, y: 7, sprite: 'AROMALADY', dir: 'left', sight: 3, cls: '정원사', name: '솔이', team: [['HOPPIP', 9], ['SEEDOT', 10]], money: 200, before: '관장님 정원에 들어오려면 날 이겨야 해!', after: '관장님은 나보다 훨씬 강해!' }] },
  // 사이드 퀘스트 집 1: 잃어버린 몬스터볼 찾기 (1번 도로 풀숲 어딘가)
  S2_EUM_HOUSE1: { tmpl: 'house1', name: '민가', bgm: null, exit: [9, 11],
    npcs: [{ id: 's2_eh1_boy', x: 11, y: 7, sprite: 'NPC 03', dir: 'down', move: 'look', script: 's2QuestLostBall' }] },
  // 사이드 퀘스트 집 2: 고대 포켓몬 이야기를 들려주는 할머니 (도감 5마리 잡으면 선물)
  S2_EUM_HOUSE2: { tmpl: 'house2', name: '민가', bgm: null, exit: [9, 11],
    npcs: [{ id: 's2_eh2_granny', x: 7, y: 6, sprite: 'NPC 06', dir: 'right', move: 'look', script: 's2QuestGranny' }] },
});

// 1번 도로 풀숲에 떨어진 몬스터볼 (사이드 퀘스트 "잃어버린 몬스터볼") — 퀘스트를 받은 뒤에만 보임
MAPS.S2_R1.npcs = [
  { id: 's2_lostball', x: 20, y: 4, sprite: 'Object ball', dir: 'down', move: 'still', cond: () => Flags.has('s2_q_lostball') && !Flags.has('s2_q_lostball_found'), script: 's2LostBallPickup' },
];
