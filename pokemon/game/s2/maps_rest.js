// ============================================================
// s2/maps_rest.js - 시즌 2 2막·3막·리그 맵 (이음시티 동쪽 → 한 바퀴 → 거울 호수 → 포켓몬 리그)
//   * 길(도로)은 worldgen.js 의 defineRoute(시드 고정 → 항상 같은 맵), 마을은 defineTown 으로 만들고 사람·문·동굴만 손으로 얹음
//   * 순서 (지역 지도와 같음, 남쪽에서 시계 방향):
//       이음시티 →2번 도로→ 이끼숲 → 물결항(물) →3번 도로(메아리 동굴)→ 화강시티(바위, 광산) →4번 도로→ 별빛시티(에스퍼, 천문대)
//       →5번 도로→ 바람언덕마을(비행) →6번 도로→ 옛 수도 아스텔(고스트, 과거판) →7번 도로→ 서리마을(얼음)
//       →8번 도로(빙하 동굴)→ 모래시티(땅) →9번 도로→ 거울 호수(닻의 탑) →승리의 길→ 포켓몬 리그
//   * 다음 마을로 가는 출구는 배지·사건으로 막아 둠 (s2Gate). 막힌 이유는 막는 칸에서 대사로 알려 줌
//   * 키는 모두 S2_ 로 시작 (시즌 1 맵과 섞이지 않음)
// ============================================================
'use strict';

// ------------------------------------------------------------
// 도우미
// ------------------------------------------------------------
// 트레이너 한 명 (도로 자동 배치용: 위치는 defineRoute 가 길가에 정함)
const s2T = (sprite, cls, name, team, before, after, extra) => ({ sprite, cls, name, team, before, after, ...(extra || {}) });
// 균열단 조무래기 (시즌 2 대사)
const S2_GR_A = ['GOLBAT', 'MUK', 'WEEZING', 'MIGHTYENA', 'SKUNTANK', 'KROOKODILE', 'TOXICROAK', 'SCRAFTY', 'HONCHKROW', 'LIEPARD'];
const S2_GR_B = ['ZUBAT', 'GRIMER', 'KOFFING', 'POOCHYENA', 'STUNKY', 'SANDILE', 'CROAGUNK', 'SCRAGGY', 'MURKROW', 'PURRLOIN'];
function s2Grunt(i, lv, f) {
  const a = lv >= 30 ? S2_GR_A : S2_GR_B;   // 레벨 30 아래는 진화 전 포켓몬
  return s2T(f ? 'TEAMROCKET_F' : 'TEAMROCKET_M', '균열단 조무래기', '조무래기', [[a[i % 10], lv], [S2_GR_B[(i + 3) % 10], lv - 1]],
    ['균열 너머엔 가라앉기 전의 아스테라가 있어! 방해하지 마!', '200년 전의 번영을 되찾는 거다!', '제로스 님의 꿈을 막을 셈이냐!', '닻 따윈 다시 세울 필요 없어!'][i % 4],
    ['으윽, 과거로 도망치고 싶다...', '보스에게 혼나겠다...', '기억해 둬라, 꼬마!', '이, 이럴 수가!'][i % 4]);
}
// 출구 막기: cond() 가 거짓이면 그 출구 칸을 밟을 때 msg 를 말하고 한 칸 되돌림 (SCRIPTS.s2Gate)
function s2Gate(key, side, cond, msg) {
  const d = MAPS[key], W = d.rows[0].length, H = d.rows.length, p = d.exitPos[side];
  const at = { north: { x: p, y: 0, w: 2, h: 1 }, south: { x: p, y: H - 1, w: 2, h: 1 }, west: { x: 0, y: p, w: 1, h: 2 }, east: { x: W - 1, y: p, w: 1, h: 2 } }[side];
  (d.triggers = d.triggers || []).push({ ...at, cond: () => !cond(), run: 's2Gate', msg, back: { north: 'down', south: 'up', west: 'right', east: 'left' }[side] });
}
// 빈 칸 근처에 사람 놓기 (마을·도로 생성 맵용)
function s2Npc(key, x, y, o) {
  const [X, Y] = freeSpotNear(key, x, y);
  (MAPS[key].npcs = MAPS[key].npcs || []).push({ x: X, y: Y, dir: 'down', move: 'look', ...o });
}
// 생성 맵에 동굴 입구(3x2) 놓을 자리 찾기: (x,y) 근처에서 4x4 가 모두 평지·풀숲이고 길이 아닌 곳
function s2CaveSpot(key, x, y) {
  const d = MAPS[key], ok = (X, Y) => d.rows[Y] && '.,gwy'.includes(d.rows[Y][X]);
  for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const X = x + dx, Y = y + dy; let good = X > 2 && Y > 2;
    for (let j = 0; good && j < 4; j++) for (let i = 0; good && i < 3; i++) good = ok(X + i, Y + j);
    if (good && !(d.stamps || []).some(([st, sx, sy]) => X + 3 > sx - 1 && X < sx + STAMPS[st].w + 1 && Y + 3 > sy - 1 && Y < sy + STAMPS[st].h + 1)) return [X, Y];
  }
  return [x, y];
}
// 동굴: 실내 템플릿을 만들고 key 맵의 (근처 빈) 자리에 입구를 놓음 (landmarks.js 시즌 1 동굴과 같은 방식)
function s2Cave(c) {
  const d = MAPS[c.on], [ax, ay] = c.at ? c.at : s2CaveSpot(c.on, c.near[0], c.near[1]), g = c.ground || '.';
  for (let y = 0; y < 2; y++) setRowChars(d.rows, ay + y, ax, g.repeat(3));
  setRowChars(d.rows, ay + 2, ax, g.repeat(3));   // 입구 앞은 걸을 수 있게
  (d.stamps = d.stamps || []).push(['cave', ax, ay, c.key]);
  // 입구 자리에 먼저 놓인 아이템·트레이너는 옆 빈 칸으로 옮김 (입구 그림에 가려 줍지 못하는 일 방지)
  for (const e of [...(d.items || []), ...(d.trainers || [])]) if (e.x >= ax - 1 && e.x <= ax + 3 && e.y >= ay - 1 && e.y <= ay + 2) [e.x, e.y] = freeSpotNear(c.on, ax + 5, ay + 3);
  const tmpl = makeCaveTemplate(c.rows, c.theme || 'rock');
  window.INTERIORS['cave_' + c.key] = tmpl;
  INTERIOR_DEFS[c.key] = {
    tmpl: 'cave_' + c.key, name: c.name, bgm: c.bgm, battleBg: c.battleBg || 'cave1', cave: true, exit: tmpl.exit, season: 2,
    encounters: c.enc ? { ...c.enc, list: c.enc.list.filter(e => SPECIES[e[0]]) } : undefined,
    items: (c.items || []).filter(it => ITEMS[it[0]]).map((it, i) => ({ id: c.key + '_i' + i, x: it[2], y: it[3], item: it[0], n: it[1] })),
    trainers: (c.trainers || []).map((t, i) => ({ id: c.key + '_t' + i, sight: 4, money: t.team.reduce((a, b) => a + b[1], 0) * 25, ...t })),
    npcs: c.npcs || [],
  };
  return [ax, ay];
}
// 체육관 실내 (템플릿마다 관장·트레이너 자리가 정해져 있음 — 시즌 1 체육관과 같은 자리)
const S2_GYM_TMPL = {
  gym1: { exit: [10, 11], leader: [10, 5], spots: [[11, 7, 'left', 3]] },
  gym2: { exit: [10, 10], leader: [10, 4], spots: [[12, 7, 'left', 2]] },
  gym3: { exit: [33, 13], leader: [5, 5], spots: [[23, 5, 'left', 4], [13, 5, 'left', 4]] },
  gym_ice: { exit: [5, 19], leader: [5, 5], spots: [[6, 12, 'left', 2]] },
  hall: { exit: [15, 20], exitAlt: [[16, 20]], leader: [15, 6], spots: [[13, 14, 'right', 4], [17, 10, 'left', 4]] },
};
function s2Gym(key, tmpl, name, bgm, bg, idx, guide, trainers) {
  const T = S2_GYM_TMPL[tmpl], L = S2_GYMS[idx];
  INTERIOR_DEFS[key] = { tmpl, name, bgm, battleBg: bg, exit: T.exit, exitAlt: T.exitAlt, season: 2,
    npcs: [{ id: key + '_leader', x: T.leader[0], y: T.leader[1], sprite: 'trainer_' + L.sprite, dir: 'down', move: 'still', script: 's2GymLeader', arg: idx },
      { id: key + '_guide', x: T.exit[0] - 1, y: T.exit[1] - 3, sprite: 'NPC 15', dir: 'down', move: 'look', text: guide }],
    trainers: trainers.map((t, i) => { const s = T.spots[i]; return { id: key + '_t' + i, x: s[0], y: s[1], dir: s[2], sight: s[3], money: t.team.reduce((a, b) => a + b[1], 0) * 30, ...t }; }) };
}
// 민가 (사이드 퀘스트 주는 사람 1명 + 덧붙일 사람)
function s2House(key, tmpl, giver, more) {
  const at = tmpl === 'house1' ? [11, 7, 'down'] : [7, 6, 'right'];
  INTERIOR_DEFS[key] = { tmpl, name: '민가', bgm: null, exit: [9, 11], season: 2,
    npcs: [{ id: key + '_q', x: at[0], y: at[1], sprite: giver, dir: at[2], move: 'look', script: 's2Quest', arg: key }].concat(more || []) };
}

// ============================================================
// 2막 — 배지 2~5
// ============================================================

// 이음시티 동쪽을 2번 도로로 열기 (1막 맵을 고쳐 씀: 아래 거리 15·16행의 오른쪽 끝)
setRowChars(MAPS.S2_EUM.rows, 15, 30, '--');
setRowChars(MAPS.S2_EUM.rows, 16, 30, '..');
MAPS.S2_EUM.exitPos = { east: 15, south: 15 };
MAPS.S2_EUM.exits.east = { to: 'S2_R2' };
MAPS.S2_EUM.signs[1] = { x: 29, y: 12, text: '→ 2번 도로 · 이끼숲 · 물결항\n공사가 끝나 길이 넓어졌습니다!' };
MAPS.S2_EUM.npcs[0] = { id: 's2_eum_worker', x: 28, y: 9, sprite: 'trainer_WORKER', dir: 'left', move: 'look', text: ['길 넓히는 공사가 드디어 끝났어!', '동쪽으로 가면 이끼숲, 그 너머가 바닷가 물결항이야.'] };
MAPS.S2_EUM.triggers = (MAPS.S2_EUM.triggers || []).concat([{ x: 31, y: 15, w: 1, h: 2, cond: () => !Player.badges.includes(S2_GYMS[0].badge), run: 's2Gate', back: 'left',
  msg: ['여기서부터는 야생 포켓몬이 훨씬 강해져.', '이음 체육관의 버들 관장님께 인정받은 다음에 가는 게 좋아!'] }]);

defineRoute('S2_R2', { name: '2번 도로', bgm: 'HGSS 120 Route 30', w: 40, h: 26, seed: 2201, exits: { west: 15, east: 11 }, grass: 0.3, trees: 0.12, flowers: 0.02,
  links: { west: { to: 'S2_EUM' }, east: { to: 'S2_MOSS' } },
  enc: autoEncounters(['NORMAL', 'BUG', 'GRASS', 'FLYING'], 10, 15, 2202, 16),
  trainers: [
    s2T('BUGCATCHER', '곤충채집소년', '민재', [['SCATTERBUG', 12], ['NYMBLE', 13]], '이 길엔 벌레 포켓몬이 엄청 많아!', '내 곤충들이...'),
    s2T('PICNICKER', '피크닉걸', '보라', [['FIDOUGH', 13], ['SKIDDO', 13]], '소풍 나왔는데 승부도 좋지!', '도시락이나 먹어야지.'),
    s2T('CAMPER', '캠프보이', '도윤', [['TAROUNTULA', 12], ['LECHONK', 13], ['ROCKRUFF', 13]], '이끼숲에서 이상한 울음소리를 들었어!', '그 소리, 너도 조심해.'),
    s2T('LASS', '짧은치마', '나래', [['SPRIGATITO', 14]], '내 포켓몬 귀엽지?', '귀여움으로는 못 이기네...'),
  ],
  items: [['POTION', 2], ['GREATBALL', 2], ['REPEL'], ['ANTIDOTE', 2]] });

defineRoute('S2_MOSS', { name: '이끼숲', bgm: 'KM_ViridianForest', battleBg: 'forest', w: 44, h: 30, seed: 2301, exits: { west: 11, east: 17 }, grass: 0.4, trees: 0.3, water: 0.02, flowers: 0.01,
  links: { west: { to: 'S2_R2' }, east: { to: 'S2_MUL' } },
  enc: autoEncounters(['BUG', 'GRASS', 'POISON', 'FAIRY'], 13, 18, 2302, 18, [['SCREAMTAIL', 1], ['BRUTEBONNET', 1]]),
  trainers: [
    s2T('BUGCATCHER', '곤충채집소년', '시우', [['SPIDOPS', 16], ['LOKIX', 17]], '숲 깊은 곳엔 아무도 본 적 없는 포켓몬이 있대!', '어, 어디 갔지?'),
    s2T('AROMALADY', '아로마아가씨', '수아', [['PETILIL', 16], ['BOUNSWEET', 17]], '이끼 냄새가 참 좋지?', '향기가 흐트러졌어...'),
    s2T('POKEMANIAC', '포켓몬마니아', '석진', [['SLOWPOKE', 17], ['TOGEDEMARU', 16]], '고대 포켓몬을 찍으러 왔어!', '사진은 다음 기회에...'),
    s2Grunt(0, 17), s2Grunt(1, 17, true),
  ],
  items: [['SUPERPOTION', 2], ['MIRACLESEED'], ['ETHER'], ['GREATBALL', 3], ['BIGMUSHROOM']] });

defineTown('S2_MUL', { name: '물결항', bgm: 'KM_Vermillion', w: 36, h: 28, seed: 2401, exits: { west: 1, north: 1 }, signText: '물결항\n대륙에서 가장 먼저 배가 닿는 항구\n물결 체육관 관장: 해미',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_MUL_GYM'], ['lab', 'S2_MUL_LIGHT'], ['house_green', 'S2_MUL_H1'], ['house_small', 'S2_MUL_H2']],
  links: { west: { to: 'S2_MOSS' }, north: { to: 'S2_R3' } } });
MAPS.S2_MUL.season = 2;

defineRoute('S2_R3', { name: '3번 도로', bgm: 'HGSS 136 Route 34', battleBg: 'mountain', w: 30, h: 44, seed: 2501, exits: { south: 17, north: 13 }, grass: 0.26, trees: 0.08, rocks: 0.025,
  links: { south: { to: 'S2_MUL' }, north: { to: 'S2_HWA' } },
  enc: autoEncounters(['ROCK', 'GROUND', 'NORMAL', 'FIGHTING'], 17, 22, 2502, 18),
  trainers: [
    s2T('HIKER', '등산가', '태백', [['NACLI', 20], ['ROLYCOLY', 20], ['GEODUDE', 21]], '이 길은 화강시티로 이어지는 돌길이지!', '다리에 힘이 풀렸다...'),
    s2T('BLACKBELT', '태권왕', '도담', [['MAKUHITA', 21], ['MIENFOO', 21]], '하압! 몸을 단련하러 왔다!', '수련이 부족했다!'),
    s2T('PICNICKER', '피크닉걸', '하늘', [['SMOLIV', 20], ['WATTREL', 21]], '산바람이 시원해!', '바람에 졌다...'),
    s2Grunt(2, 21), s2Grunt(3, 21, true),
  ],
  items: [['SUPERPOTION', 2], ['HARDSTONE'], ['REVIVE'], ['ESCAPEROPE'], ['GREATBALL', 3]] });

// 메아리 동굴 (3번 도로 옆, 들르면 좋은 것: 아이템·트레이너·화석 복선)
s2Cave({ key: 'S2_ECHO', on: 'S2_R3', near: [4, 20], name: '메아리 동굴', bgm: 'HGSS 128 Union Cave', theme: 'rock', battleBg: 'cave1',
  enc: { min: 19, max: 24, list: [['ZUBAT', 14], ['WOOBAT', 12], ['GEODUDE', 12], ['ROGGENROLA', 12], ['NOIBAT', 10], ['DIGLETT', 8], ['NOSEPASS', 6], ['CARBINK', 4], ['TINKATINK', 6], ['GLIMMET', 6], ['MAWILE', 6], ['SABLEYE', 4]] },
  rows: [
    '########################',
    '########################',
    '###.....####.....,,,..##',
    '##..r.....##....,,,,,.##',
    '##.......,,,......,,..##',
    '###....,,,,,..o.......##',
    '####...,,,,......###..##',
    '####....##......####..##',
    '###.....##...........###',
    '##..p..........c.....###',
    '##.......~~~~.........##',
    '##......~~~~~~....r...##',
    '###......~~~~.........##',
    '####............,,,...##',
    '###...o.......,,,,,..###',
    '##.......###...,,,....##',
    '##..r....###..........##',
    '###..........p.....o..##',
    '###########.############',
    '###########X############'],
  items: [['RARECANDY', 1, 20, 3], ['HELIXFOSSIL', 1, 3, 16], ['DOMEFOSSIL', 1, 21, 16], ['ESCAPEROPE', 1, 3, 9], ['EVERSTONE', 1, 12, 5]],
  trainers: [
    { x: 6, y: 8, dir: 'right', sprite: 'HIKER', cls: '등산가', name: '울림', team: [['BOLDORE', 23], ['WOOBAT', 22]], before: '야호오~! ...메아리가 세 번 돌아오면 길을 잃은 거래!', after: '야호... 졌다...' },
    { x: 16, y: 11, dir: 'left', sprite: 'RUINMANIAC', cls: '유적마니아', name: '고석', team: [['BRONZOR', 23], ['SANDILE', 23]], before: '이 동굴 벽에도 돌기둥과 같은 글자가 있어!', after: '"닻은 여덟 빛으로 묶인다"... 그렇게 읽혀.' },
  ] });

defineTown('S2_HWA', { name: '화강시티', bgm: 'HGSS 122 Violet City', w: 36, h: 28, seed: 2601, exits: { south: 1, west: 1 }, signText: '화강시티\n붉은 화강암을 캐는 광산 도시\n화강 체육관 관장: 단우',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_HWA_GYM'], ['house_green', 'S2_HWA_H1'], ['house_blue', 'S2_HWA_H2']],
  links: { south: { to: 'S2_R3' }, west: { to: 'S2_R4' } } });
MAPS.S2_HWA.season = 2;

// 화강 광산: 첫 균열 (균열단 간부 리나 + 고대 포켓몬 위대한엄니)
s2Cave({ key: 'S2_MINE', on: 'S2_HWA', near: [26, 21], name: '화강 광산', bgm: 'HGSS 162 Burned Tower', theme: 'rock', battleBg: 'cave2',
  enc: { min: 23, max: 27, list: [['GEODUDE', 12], ['GRAVELER', 8], ['ROLYCOLY', 12], ['CARKOL', 6], ['ONIX', 8], ['DRILBUR', 10], ['NACLI', 10], ['TIMBURR', 10], ['KLAWF', 6], ['MAGNEMITE', 8], ['GREATTUSK', 1], ['IRONTREADS', 1]] },
  rows: [
    '##########################',
    '##########################',
    '####......#####.......####',
    '###...p....###...,,,...###',
    '##.....r.........,,,,...##',
    '##..,,,......o....,,....##',
    '###.,,,,..........r....###',
    '####.,,...####.........###',
    '####......####....####..##',
    '###..........c....####..##',
    '##..o..................###',
    '##.......,,,,....r.....###',
    '###....,,,,,,..........###',
    '####....,,,,......p.....##',
    '###...........###.......##',
    '##..r.........###...o...##',
    '##.......................#',
    '###########..#############',
    '############X#############'],
  items: [['HARDSTONE', 1, 20, 3], ['REVIVE', 1, 3, 10], ['NUGGET', 1, 22, 15], ['SUPERPOTION', 2, 6, 12]],
  trainers: [
    { x: 11, y: 14, dir: 'up', sprite: 'TEAMROCKET_M', cls: '균열단 조무래기', name: '조무래기', team: [['SANDILE', 24], ['ZUBAT', 23]], before: '광산 깊은 곳에 "과거"가 열렸다! 들어오지 마!', after: '간부님, 침입자예요!' },
    { x: 18, y: 9, dir: 'down', sprite: 'TEAMROCKET_F', cls: '균열단 조무래기', name: '조무래기', team: [['STUNKY', 24], ['KOFFING', 24]], before: '200년 전 포켓몬은 우리가 먼저 데려간다!', after: '으으, 리나 님께 혼나겠다...' },
  ],
  npcs: [
    // 균열단 간부 리나 (광산 안쪽) → 이기면 균열이 닫히고 그 자리에 고대 포켓몬
    { id: 's2_mine_admin', x: 12, y: 4, sprite: 'trainer_ROXIE', dir: 'down', move: 'still', cond: () => !Flags.has('s2_mine_admin'), script: 's2MineAdmin' },
    { id: 's2_mine_tusk', x: 12, y: 3, sprite: 'Graphics/Characters/Followers/GREATTUSK.png', follower: true, aura: '#ffb040', dir: 'down', move: 'still',
      cond: () => Flags.has('s2_mine_admin') && !Flags.has('s2_st_tusk'), script: 's2Static', arg: 'tusk' },
  ] });

defineRoute('S2_R4', { name: '4번 도로', bgm: 'HGSS 173 Route 42', w: 48, h: 26, seed: 2701, exits: { east: 12, west: 13 }, grass: 0.28, trees: 0.1, water: 0.04, flowers: 0.015,
  links: { east: { to: 'S2_HWA' }, west: { to: 'S2_BYE' } },
  enc: autoEncounters(['PSYCHIC', 'NORMAL', 'ELECTRIC', 'FAIRY', 'DARK'], 24, 29, 2702, 18),
  trainers: [
    s2T('PSYCHIC_M', '초능력자', '현우', [['KADABRA', 27], ['ESPATHRA', 27]], '별빛시티의 별이 내게 말을 걸어...', '별이 조용해졌다.'),
    s2T('BEAUTY', '아가씨', '세라', [['FLITTLE', 26], ['MILCERY', 27], ['GOTHITA', 26]], '천문대 가는 길이니? 나도야!', '별 보러 가야지...'),
    s2T('SCHOOLKID', '학생', '지후', [['PAWMO', 27], ['TANDEMAUS', 26]], '별빛 아카데미 학생이다! 승부!', '수업 다시 들어야겠다.'),
    s2T('FISHERMAN', '낚시꾼', '강물', [['MAGIKARP', 22], ['FINIZEN', 27], ['ARROKUDA', 27]], '고기가 안 잡히면 포켓몬이라도!', '오늘은 허탕이구먼.'),
    s2Grunt(4, 28), s2Grunt(5, 28, true),
  ],
  items: [['HYPERPOTION'], ['TWISTEDSPOON'], ['ULTRABALL', 2], ['FULLHEAL', 2], ['TIMERBALL', 3]] });

defineTown('S2_BYE', { name: '별빛시티', bgm: 'HGSS 141 Goldenrod City', w: 42, h: 37, seed: 2801, exits: { east: 1, north: 1 }, signText: '별빛시티\n아스테라에서 가장 큰 도시 · 별빛 천문대\n별빛 체육관 관장: 소리',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_BYE_GYM'], ['lab', 'S2_OBS'], ['house_green', 'S2_BYE_TERA'], ['house_small', 'S2_BYE_H1'], ['house_blue', 'S2_BYE_H2']],
  links: { east: { to: 'S2_R4' }, north: { to: 'S2_R5' } } });
MAPS.S2_BYE.season = 2;

defineRoute('S2_R5', { name: '5번 도로 바람골', bgm: 'KM_Route11', battleBg: 'mountain', w: 30, h: 46, seed: 2901, exits: { south: 19, north: 15 }, grass: 0.3, trees: 0.08, rocks: 0.015, flowers: 0.02,
  links: { south: { to: 'S2_BYE' }, north: { to: 'S2_BAR' } },
  enc: autoEncounters(['FLYING', 'ELECTRIC', 'NORMAL', 'DRAGON'], 30, 34, 2902, 18),
  trainers: [
    s2T('BIRDKEEPER', '새조련사', '날개', [['TRANQUILL', 32], ['FLETCHINDER', 32], ['SWABLU', 31]], '바람골의 바람을 타 봐!', '바람이 등을 돌렸다...'),
    s2T('ACETRAINER_F', '엘리트트레이너', '유나', [['SLIGGOO', 33], ['BOLTUND', 33], ['FLAAFFY', 32]], '바람언덕 체육관에 가려면 날 넘어라!', '실력 좋은데?'),
    s2T('CAMPER', '캠프보이', '바람', [['NOIBAT', 32], ['SQUAWKABILLY', 32]], '연을 날리러 왔다가 승부!', '연줄이 끊어졌다!'),
    s2Grunt(6, 33), s2Grunt(7, 33, true),
  ],
  items: [['SHARPBEAK'], ['HYPERPOTION', 2], ['MAXREPEL'], ['ULTRABALL', 3], ['PPUP']] });

defineTown('S2_BAR', { name: '바람언덕마을', bgm: 'HGSS 133 Azalea Town', w: 34, h: 28, seed: 3001, exits: { south: 1, west: 1 }, signText: '바람언덕마을\n풍차가 도는 언덕 위의 마을\n바람언덕 체육관 관장: 하늘',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_BAR_GYM'], ['house_green', 'S2_BAR_DYNA'], ['house_small', 'S2_BAR_H1'], ['house_blue', 'S2_BAR_H2']],
  links: { south: { to: 'S2_R5' }, west: { to: 'S2_R6' } } });
MAPS.S2_BAR.season = 2;

// ============================================================
// 3막 — 배지 6~8, 닻의 탑
// ============================================================
defineRoute('S2_R6', { name: '6번 도로 잿빛길', bgm: 'HGSS 166 Route 38', w: 50, h: 26, seed: 3101, exits: { east: 12, west: 13 }, ground: '.', ground2: 'g', grass: 0.3, trees: 0.12, rocks: 0.01,
  links: { east: { to: 'S2_BAR' }, west: { to: 'S2_AST' } },
  enc: autoEncounters(['GHOST', 'DARK', 'POISON', 'NORMAL'], 35, 39, 3102, 18),
  trainers: [
    s2T('CHANNELER', '기도사', '어스름', [['HAUNTER', 37], ['MISDREAVUS', 37], ['SINISTEA', 36]], '아스텔 쪽에서 옛사람들의 목소리가 들려...', '목소리가 멀어졌다...'),
    s2T('RUINMANIAC', '유적마니아', '고도', [['GOLETT', 37], ['BRONZONG', 38]], '옛 수도 아스텔이 통째로 200년 전으로 돌아갔대!', '나도 과거를 보고 싶어!'),
    s2T('ACETRAINER_M', '엘리트트레이너', '한결', [['KROKOROK', 37], ['TOXTRICITY', 38], ['ARCANINE', 38]], '여기까지 온 걸 보니 강하겠군!', '역시 강했어.'),
    s2Grunt(8, 38), s2Grunt(9, 38, true), s2Grunt(1, 39),
  ],
  items: [['SPELLTAG'], ['MAXREVIVE'], ['DUSKBALL', 3], ['HYPERPOTION', 2], ['DUSKSTONE']] });

defineTown('S2_AST', { name: '옛 수도 아스텔', bgm: 'HGSS 160 Ecruteak City', w: 38, h: 28, seed: 3201, exits: { east: 1, west: 1 }, ground: 'g', signText: '옛 수도 아스텔\n가라앉기 전 아스테라의 수도였던 곳\n아스텔 체육관 관장: 연',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_AST_GYM'], ['house_green', 'S2_AST_MEGA'], ['house_small', 'S2_AST_H1'], ['house_blue', 'S2_AST_H2']],
  links: { east: { to: 'S2_R6' }, west: { to: 'S2_R7' } } });
MAPS.S2_AST.season = 2;

// 아스텔 과거판: 200년 전 번영기의 수도 (마을 한가운데 균열로 들어감, 돌아오는 균열은 같은 자리)
defineRoute('S2_AST_PAST', { name: '200년 전의 아스텔', bgm: 'SWSH Slumbering Weald Shrine', battleBg: 'past', w: 40, h: 32, seed: 3301, exits: {}, ground: 'g', grass: 0.24, trees: 0.1, water: 0.05, flowers: 0.03, weather: 'rift',
  enc: autoEncounters(['GHOST', 'PSYCHIC', 'DRAGON', 'FAIRY'], 39, 43, 3302, 18, [['FLUTTERMANE', 2], ['ROARINGMOON', 1], ['SLITHERWING', 2]]),
  trainers: [s2Grunt(0, 41), s2Grunt(2, 41, true), s2Grunt(4, 42), s2Grunt(6, 42, true)],
  items: [['RARECANDY'], ['MAXREVIVE'], ['FULLRESTORE'], ['DAWNSTONE'], ['PPMAX']] });
MAPS.S2_AST_PAST.spawn = MAPS.S2_AST_PAST._hub;

defineRoute('S2_R7', { name: '7번 도로 눈보라길', bgm: 'HGSS 179 Ice Path', battleBg: 'icecave', w: 50, h: 26, seed: 3401, exits: { east: 13, west: 12 }, ground: 'w', grass: 0.3, trees: 0.14, water: 0.03, weather: 'snow',
  links: { east: { to: 'S2_AST' }, west: { to: 'S2_SEO' } },
  enc: autoEncounters(['ICE', 'STEEL', 'WATER', 'NORMAL'], 40, 44, 3402, 18),
  trainers: [
    s2T('ACETRAINER2_M', '스키어', '설원', [['CETODDLE', 42], ['SNEASLER', 43], ['FRIGIBAX', 42]], '눈보라 속에서 승부다!', '눈 속에 파묻혔다...'),
    s2T('HIKER', '등산가', '빙산', [['AVALUGG', 43], ['GARGANACL', 43]], '서리마을까지는 아직 멀었어!', '발이 얼었다...'),
    s2T('ACETRAINER2_F', '엘리트트레이너', '고드름', [['FROSMOTH', 43], ['ABOMASNOW', 43], ['GLALIE', 42]], '얼음은 차갑지만 내 마음은 뜨거워!', '녹아 버렸어...'),
    s2Grunt(3, 43), s2Grunt(5, 43, true),
  ],
  items: [['NEVERMELTICE'], ['ICESTONE'], ['FULLRESTORE'], ['ULTRABALL', 3], ['MAXPOTION', 2]] });

defineTown('S2_SEO', { name: '서리마을', bgm: 'KM_Lavender', w: 34, h: 28, seed: 3501, exits: { east: 1, south: 1 }, ground: 'w', weather: 'snow', signText: '서리마을\n오로라가 춤추는 북쪽 끝 마을\n서리 체육관 관장: 겨울',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_SEO_GYM'], ['house_green', 'S2_SEO_Z'], ['house_small', 'S2_SEO_H1'], ['house_blue', 'S2_SEO_H2']],
  links: { east: { to: 'S2_R7' }, south: { to: 'S2_R8' } } });
MAPS.S2_SEO.season = 2;

defineRoute('S2_R8', { name: '8번 도로 빙하골', bgm: 'HGSS 136 Route 34', battleBg: 'mountain', w: 32, h: 48, seed: 3601, exits: { north: 15, south: 16 }, ground: '.', ground2: 'w', grass: 0.28, trees: 0.1, rocks: 0.02,
  links: { north: { to: 'S2_SEO' }, south: { to: 'S2_MOR' } },
  enc: autoEncounters(['GROUND', 'ICE', 'ROCK', 'FIGHTING'], 44, 48, 3602, 18),
  trainers: [
    s2T('BLACKBELT2', '태권왕', '얼음주먹', [['HARIYAMA', 46], ['ANNIHILAPE', 46]], '빙하 위에서 단련한 주먹이다!', '손이 시리다...'),
    s2T('HIKER', '등산가', '협곡', [['MAMOSWINE', 46], ['EXCADRILL', 46], ['GOLEM', 45]], '모래시티로 가는 지름길이지!', '길을 잘못 들었나...'),
    s2Grunt(7, 47), s2Grunt(8, 47, true),
  ],
  items: [['SOFTSAND'], ['MAXREVIVE'], ['RARECANDY'], ['ULTRABALL', 3], ['ZINC']] });

s2Cave({ key: 'S2_GLACIER', on: 'S2_R8', near: [24, 24], ground: '.', name: '빙하 동굴', bgm: 'HGSS 179 Ice Path', theme: 'ice', battleBg: 'icecave',
  enc: { min: 45, max: 49, list: [['GOLBAT', 10], ['PILOSWINE', 10], ['SNEASEL', 10], ['FROSLASS', 8], ['WALREIN', 8], ['VANILLUXE', 8], ['BEARTIC', 8], ['CRYOGONAL', 6], ['AVALUGG', 6], ['CETITAN', 6], ['IRONBUNDLE', 1]] },
  rows: [
    '########################',
    '########################',
    '####.....######....#####',
    '###..c....####..c...####',
    '###..,,,,..##.......####',
    '##..,,,,,,.....,,,....##',
    '##..,,,,,,....,,,,,...##',
    '##...,,,,....,,,,,,...##',
    '###.........r.,,,,..c.##',
    '####...##.........r...##',
    '####..####.....~~~~...##',
    '###...####....~~~~~~..##',
    '##.....##.....~~~~~...##',
    '##..c.........~~~~...###',
    '##....,,,,..........####',
    '###..,,,,,,....p.....###',
    '###...,,,,......##....##',
    '##..r..........####...##',
    '##........o....###....##',
    '###.........p.........##',
    '###########.############',
    '###########X############'],
  items: [['NEVERMELTICE', 1, 18, 4], ['MAXREVIVE', 1, 2, 17], ['ULTRABALL', 3, 21, 18], ['RARECANDY', 1, 17, 2]],
  trainers: [
    { x: 8, y: 6, dir: 'down', sprite: 'ACETRAINER2_M', cls: '엘리트트레이너', name: '빙하', team: [['BEARTIC', 47], ['GLALIE', 47], ['WALREIN', 48]], before: '빙판 위에서도 중심을 잡을 수 있겠어?', after: '미끄러졌다...' },
    { x: 19, y: 13, dir: 'left', sprite: 'PSYCHIC_F', cls: '초능력자', name: '서리', team: [['JYNX', 47], ['FROSLASS', 48]], before: '얼음 속에서 거인이 부르는 목소리가 들려...', after: '목소리가... 멈췄어.' },
  ] });

defineTown('S2_MOR', { name: '모래시티', bgm: 'HGSS 171 Cianwood City', w: 36, h: 28, seed: 3701, exits: { north: 1, east: 1 }, ground: '.', signText: '모래시티\n사막 위에 세운 개척 도시 · 화석 복원소\n모래 체육관 관장: 황토',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['gym', 'S2_MOR_GYM'], ['house_green', 'S2_MOR_FOSSIL'], ['house_small', 'S2_MOR_H1'], ['house_blue', 'S2_MOR_H2']],
  links: { north: { to: 'S2_R8' }, east: { to: 'S2_R9' } } });
MAPS.S2_MOR.season = 2;

defineRoute('S2_R9', { name: '9번 도로 모래바람길', bgm: 'HGSS 283 Sinto Ruins', battleBg: 'desert', w: 52, h: 28, seed: 3801, exits: { west: 13, east: 12 }, ground: 'y', grass: 0.18, trees: 0.04, rocks: 0.025, weather: 'sand', grassTile: [0, 7],
  links: { west: { to: 'S2_MOR' }, east: { to: 'S2_LAKE' } },
  enc: autoEncounters(['GROUND', 'FIRE', 'BUG', 'ROCK', 'STEEL'], 48, 52, 3802, 18, [['SANDYSHOCKS', 1], ['IRONTREADS', 1]]),
  trainers: [
    s2T('RUINMANIAC', '유적마니아', '사막여우', [['RUNERIGUS', 50], ['CLAYDOL', 50], ['SIGILYPH', 50]], '모래 속에도 닻의 글자가 있어!', '"닻은 호수 한가운데"...'),
    s2T('ACETRAINER_M', '엘리트트레이너', '태양', [['CERULEDGE', 51], ['FLYGON', 51], ['TALONFLAME', 50]], '닻의 탑에 가려고? 실력부터 보자!', '갈 자격이 있군.'),
    s2Grunt(0, 51), s2Grunt(9, 51, true), s2Grunt(2, 52),
  ],
  items: [['FULLRESTORE', 2], ['MAXREVIVE'], ['SUNSTONE'], ['PPMAX'], ['ULTRABALL', 5]] });

// 거울 호수 기슭: 가운데 닻의 탑(동굴 입구 모양 문), 남쪽은 승리의 길
defineRoute('S2_LAKE', { name: '거울 호수', bgm: 'HGSS 158 National Park', battleBg: 'island', w: 40, h: 34, seed: 3901, exits: { west: 12, south: 20 }, grass: 0.22, trees: 0.08, water: 0.16, flowers: 0.02,
  links: { west: { to: 'S2_R9' }, south: { to: 'S2_VICTORY' } },
  enc: autoEncounters(['WATER', 'PSYCHIC', 'FAIRY', 'DRAGON'], 50, 54, 3902, 18),
  trainers: [
    s2T('SWIMMER_F', '수영팬티', '물빛', [['PALAFIN', 52], ['DONDOZO', 52]], '호수 물이 거울처럼 하늘을 비춰!', '물에 빠졌다...'),
    s2T('PSYCHIC_F', '초능력자', '거울', [['GARDEVOIR', 53], ['FARIGIRAF', 52]], '탑에서 시간이 거꾸로 흐르는 게 느껴져...', '시간이 다시 흐른다.'),
    s2Grunt(4, 53), s2Grunt(6, 53, true),
  ],
  items: [['FULLRESTORE', 2], ['MAXELIXIR'], ['RARECANDY'], ['ABILITYCAPSULE']] });

// 닻의 탑: 3막 결전 (제로스 → 카이 → 시간의 전설 디아루가 → 결말 선택)
s2Cave({ key: 'S2_ANCHOR', on: 'S2_LAKE', near: [20, 12], name: '닻의 탑', bgm: 'DPPT 133 Distortion World', theme: 'rock', battleBg: 'distortion',
  enc: { min: 52, max: 56, list: [['BRONZONG', 12], ['CLAYDOL', 10], ['DUSKNOIR', 8], ['GOLURK', 10], ['SIGILYPH', 10], ['CHIMECHO', 8], ['BELDUM', 6], ['METANG', 6], ['IRONHANDS', 1], ['ROARINGMOON', 1]] },
  rows: [
    '##########################',
    '##########################',
    '########.........#########',
    '#######...........########',
    '######.....c.c.....#######',
    '######.............#######',
    '#######...........########',
    '####..####.....####..#####',
    '###....####...####....####',
    '###..p..............p..###',
    '###......,,,...,,,.....###',
    '####....,,,,,.,,,,,...####',
    '#####...,,,.....,,...#####',
    '####.......o...o......####',
    '###..r..............r..###',
    '###.....####...####....###',
    '####....####...####...####',
    '#####...................##',
    '############..############',
    '############X#############'],
  items: [['MAXREVIVE', 1, 5, 9], ['FULLRESTORE', 1, 20, 9], ['PPMAX', 1, 4, 14]],
  trainers: [
    { x: 8, y: 13, dir: 'right', sprite: 'TEAMROCKET_M', cls: '균열단 조무래기', name: '조무래기', team: [['HONCHKROW', 53], ['TOXICROAK', 53]], before: '제로스 님이 곧 닻을 완전히 부순다!', after: '보스... 죄송합니다...' },
    { x: 17, y: 13, dir: 'left', sprite: 'TEAMROCKET_F', cls: '균열단 조무래기', name: '조무래기', team: [['SKUNTANK', 53], ['LIEPARD', 54]], before: '여기서 끝이야, 꼬마!', after: '탑 위는... 시간이 멈춰 있어.' },
    { x: 12, y: 8, dir: 'down', sprite: 'TEAMROCKET_M', cls: '균열단 간부', name: '볼트', boss: true, iv: 22, team: [['KROOKODILE', 54], ['WEAVILE', 54], ['DRAPION', 55]],
      before: '나는 균열단 간부 볼트. 보스의 꿈을 막을 셈이냐?\n200년 전의 영광을 되찾는 게 그렇게 나쁜 일이냐!', after: '...보스, 마지막은 부탁드립니다.' },
  ],
  npcs: [
    { id: 's2_anchor_boss', x: 12, y: 4, sprite: 'trainer_ROCKETBOSS', dir: 'down', move: 'still', cond: () => !Flags.has('s2_boss_final'), script: 's2AnchorBoss' },
    { id: 's2_anchor_kai', x: 11, y: 5, sprite: 'trainer_COOLTRAINER_M', dir: 'down', move: 'still', cond: () => Flags.has('s2_boss_final') && !Flags.has('s2_kai_back'), script: 's2AnchorKai' },
    { id: 's2_anchor_dialga', x: 12, y: 3, sprite: 'Graphics/Characters/Followers/DIALGA.png', follower: true, aura: '#80c0ff', dir: 'down', move: 'still',
      cond: () => Flags.has('s2_kai_back') && !Flags.has('s2_st_dialga'), script: 's2Static', arg: 'dialga' },
    { id: 's2_anchor_core', x: 13, y: 4, sprite: 'Object ball', dir: 'down', move: 'still', cond: () => Flags.has('s2_st_dialga') && !Flags.has('s2_anchor_done'), script: 's2AnchorCore' },
  ] });

defineRoute('S2_VICTORY', { name: '승리의 길', bgm: 'HGSS 201 Route 26', battleBg: 'cave2', w: 34, h: 46, seed: 4001, exits: { north: 15, south: 16 }, ground: '.', ground2: 'g', grass: 0.24, trees: 0.12, rocks: 0.03,
  links: { north: { to: 'S2_LAKE' }, south: { to: 'S2_LEAGUE' } },
  enc: autoEncounters(['DRAGON', 'FIGHTING', 'STEEL', 'ROCK', 'DARK'], 53, 57, 4002, 20),
  trainers: [
    s2T('ACETRAINER_M', '엘리트트레이너', '승리', [['GARCHOMP', 56], ['METAGROSS', 56], ['TOGEKISS', 55]], '리그에 가려면 여기서 이겨야 한다!', '리그에서 너를 응원하지.'),
    s2T('ACETRAINER_F', '엘리트트레이너', '영광', [['KINGAMBIT', 56], ['DRAGAPULT', 56], ['HATTERENE', 55]], '마지막 시험이야!', '넌 챔피언감이야.'),
    s2T('BLACKBELT', '태권왕', '정상', [['LUCARIO', 55], ['CONKELDURR', 56], ['ANNIHILAPE', 56]], '정상의 문턱이다!', '문턱을 넘었구나.'),
    s2T('ACETRAINER2_M', '드래곤조련사', '용비', [['BAXCALIBUR', 57], ['NOIVERN', 56], ['GOODRA', 56]], '용의 숨결을 느껴 봐!', '이 정도면 사천왕도 놀라겠어.'),
  ],
  items: [['FULLRESTORE', 3], ['MAXREVIVE', 2], ['PPMAX'], ['RARECANDY', 2], ['MAXELIXIR']] });

defineTown('S2_LEAGUE', { name: '포켓몬 리그', bgm: 'HGSS 184 Bell Tower', w: 30, h: 22, seed: 4101, exits: { north: 1 }, signText: '아스테라 포켓몬 리그\n여덟 개의 배지를 모은 트레이너만이 오를 수 있는 곳',
  buildings: [['pc', 'PC'], ['mart', 'MART'], ['league', 'S2_CHAMP']],
  links: { north: { to: 'S2_VICTORY' } } });
MAPS.S2_LEAGUE.season = 2;

// ============================================================
// 출구 막기 (배지·사건)
// ============================================================
const s2Badges = n => Player.badges.length >= n;
s2Gate('S2_MUL', 'north', () => s2Badges(2), ['북쪽 3번 도로는 돌이 많이 굴러 떨어져 위험해.', '물결 체육관 해미 관장에게 인정받으면 통행증을 줄게!']);
s2Gate('S2_HWA', 'west', () => s2Badges(3), ['4번 도로는 광산 사고 때문에 막혀 있어.', '광산 일이 해결되고 단우 관장님께 배지를 받으면 열어 줄게.']);
s2Gate('S2_BYE', 'north', () => s2Badges(4) && Flags.has('s2_rival4'), ['5번 도로 바람골은 지금 바람이 너무 세.', '별빛 체육관 배지를 받은 뒤 천문대의 한별 박사님을 만나 보렴. (카이도 거기 있었어)']);
s2Gate('S2_BAR', 'west', () => s2Badges(5), ['서쪽 잿빛길은 옛 수도 아스텔로 가는 길이야.', '하늘 관장님께 배지를 받은 트레이너만 지나갈 수 있어.']);
s2Gate('S2_AST', 'west', () => s2Badges(6), ['이 너머는 눈보라길이야.', '아스텔의 시간이 돌아오고 연 관장님께 배지를 받으면 지나가렴.']);
s2Gate('S2_SEO', 'south', () => s2Badges(7), ['남쪽 빙하골은 얼음이 깨지기 쉬워.', '겨울 관장님께 인정받은 트레이너만 보내 줄게.']);
s2Gate('S2_MOR', 'east', () => s2Badges(8), ['동쪽 모래바람길 끝엔 거울 호수와 닻의 탑이 있어.', '배지 여덟 개를 모은 트레이너만 갈 수 있어.']);
s2Gate('S2_LAKE', 'south', () => Flags.has('s2_anchor_done'), ['승리의 길은 닻의 탑에서 시간이 흔들리는 동안 닫혀 있어.', '탑 위의 일을 먼저 끝내 줘!']);

// ============================================================
// 마을 사람·특별한 것들
// ============================================================
const s2Mid = key => [Math.floor(MAPS[key].rows[0].length / 2), MAPS[key].rows.length - 6];
// 2번 도로 들어서자마자 카이가 따라와 승부 (밟으면 시작)
MAPS.S2_R2.triggers = (MAPS.S2_R2.triggers || []).concat([{ x: 2, y: MAPS.S2_R2.exitPos.west, w: 2, h: 2, cond: () => !Flags.has('s2_rival2'), run: 's2RivalWalkIn', arg: 2 }]);
s2Npc('S2_MOSS', 22, 14, { id: 's2_moss_shadow', sprite: 'Graphics/Characters/Followers/SCREAMTAIL.png', follower: true, aura: '#ff80e0', move: 'still', cond: () => !Flags.has('s2_st_scream'), script: 's2Static', arg: 'scream' });
s2Npc('S2_MOSS', 10, 8, { id: 's2_moss_ranger', sprite: 'trainer_POKEMONRANGER_F', text: ['요즘 이끼숲에 처음 보는 분홍 포켓몬이 나타나.', '200년 전 기록에만 있던 "고대 포켓몬"이래!'] });

s2Npc('S2_MUL', 6, 21, { id: 's2_mul_sailor', sprite: 'trainer_SAILOR', text: ['대륙이 떠오른 날, 바다가 두 번 빛났어.', '등대 꼭대기 돌판에 같은 글자가 있다던데... 등대지기에게 물어봐.'] });
s2Npc('S2_MUL', 26, 21, { id: 's2_mul_girl', sprite: 'NPC 07', move: 'wander', text: ['해미 관장님은 물 타입! 전기나 풀 기술이 잘 통해!'] });
s2Npc('S2_HWA', 8, 21, { id: 's2_hwa_miner', sprite: 'trainer_WORKER', text: ['광산 깊은 곳에서 검은 균열이 열렸어!', '균열단이라는 녀석들이 들어가서 아직 안 나왔어. 체육관도 문을 닫았지.'] });
s2Npc('S2_HWA', 28, 12, { id: 's2_hwa_kai', sprite: 'trainer_COOLTRAINER_M', dir: 'left', move: 'still', cond: () => Flags.has('s2_mine_admin') && !Flags.has('s2_rival3'), script: 's2Rival', arg: 3 });
s2Npc('S2_BYE', 10, 30, { id: 's2_bye_kid', sprite: 'NPC 03', move: 'wander', text: ['천문대 박사님이 그러는데, 별자리랑 닻의 글자가 똑같대!'] });
s2Npc('S2_BYE', 30, 30, { id: 's2_bye_rem', sprite: 'NPC_YoungWoman', script: 'moveReminder' });
s2Npc('S2_BAR', 8, 21, { id: 's2_bar_old', sprite: 'NPC_MidageMan', text: ['풍차 바람이 그러는데, 하늘 관장님 배지를 받으면', '포켓몬을 타고 가 본 마을로 날아갈 수 있대! (메뉴 → 공중날기)'] });
s2Npc('S2_AST', ...s2Mid('S2_AST'), { id: 's2_ast_rift', sprite: 'Graphics/Characters/Followers/' + (SPECIES.PORYGONZ ? 'PORYGONZ' : 'PORYGON') + '.png', follower: true, aura: '#c060ff', move: 'still', cond: () => !Flags.has('s2_ast_fixed'), script: 's2AstRift' });
s2Npc('S2_AST', 8, 12, { id: 's2_ast_ghost', sprite: 'NPC 09', move: 'wander', cond: () => !Flags.has('s2_ast_fixed'), text: ['...어? 방금 그 집, 200년 전 모습이었지?', '거리 한가운데 균열이 생긴 뒤로 연 관장님이 사라졌어.'] });
s2Npc('S2_SEO', 8, 21, { id: 's2_seo_girl', sprite: 'NPC 05', move: 'wander', text: ['오로라가 뜨는 밤엔 하늘에 닻 모양 별자리가 보여.'] });
s2Npc('S2_MOR', 8, 21, { id: 's2_mor_old', sprite: 'NPC_MidageMan', text: ['모래 아래 묻힌 화석은 200년 전보다 더 오래된 시간이야.', '화석 복원소에 가져가 보게나.'] });
s2Npc('S2_LAKE', 6, 10, { id: 's2_lake_prof', sprite: 'trainer_SCIENTIST', dir: 'right', move: 'still', text: ['(한별 박사) 저 탑이 바로 닻의 탑이다.', '여덟 배지의 빛이 모였으니... 탑 문이 열릴 거야. 조심하렴!'] });
s2Npc('S2_LEAGUE', 6, 14, { id: 's2_lg_rift', sprite: 'trainer_SCIENTIST', move: 'still', cond: () => Flags.has('s2_champion'), script: 's2RiftGuide' });
s2Npc('S2_LEAGUE', 22, 14, { id: 's2_lg_tower', sprite: 'trainer_GENTLEMAN', move: 'still', cond: () => Flags.has('s2_champion'), script: 'tower' });
// 리그 문 바로 앞에 카이 (말을 걸어 마지막 라이벌전을 해야 들어갈 수 있음)
{ const L = MAPS.S2_LEAGUE.stamps.find(s => s[0] === 'league');
  MAPS.S2_LEAGUE.npcs.push({ id: 's2_lg_kai', x: L[1] + STAMPS.league.door[0], y: L[2] + STAMPS.league.door[1] + 1, sprite: 'trainer_COOLTRAINER_M', dir: 'down', move: 'still', cond: () => !Flags.has('s2_rival6'), script: 's2Rival', arg: 6 }); }
// 200년 전 아스텔: 돌아가는 균열 · 균열단이 된 카이 · 과거의 연 관장
{ const [hx, hy] = MAPS.S2_AST_PAST._hub;
  s2Npc('S2_AST_PAST', hx + 1, hy - 1, { id: 's2_past_rift', sprite: 'Graphics/Characters/Followers/' + (SPECIES.PORYGONZ ? 'PORYGONZ' : 'PORYGON') + '.png', follower: true, aura: '#c060ff', move: 'still', script: 's2AstRift' });
  s2Npc('S2_AST_PAST', hx + 4, hy, { id: 's2_past_kai', sprite: 'trainer_COOLTRAINER_M', dir: 'left', move: 'still', cond: () => !Flags.has('s2_rival5'), script: 's2Rival', arg: 5 });
  s2Npc('S2_AST_PAST', hx + 6, hy - 4, { id: 's2_past_yeon', sprite: 'trainer_LEADER_Morty2', dir: 'down', move: 'still', cond: () => Flags.has('s2_rival5') && !Flags.has('s2_ast_fixed'), script: 's2PastYeon' }); }

// ============================================================
// 실내
// ============================================================
Object.assign(INTERIOR_DEFS, {
  // 물결항 등대: 돌판 글자 (2막 사건), 등대지기
  S2_MUL_LIGHT: { tmpl: 'lab', name: '물결항 등대', bgm: 'KM_Vermillion', exit: [6, 13], season: 2,
    npcs: [{ id: 's2_light_keeper', x: 9, y: 6, sprite: 'trainer_SAILOR', dir: 'down', move: 'look', script: 's2Lighthouse' },
      { id: 's2_light_aide', x: 3, y: 10, sprite: 'trainer_SCIENTIST', dir: 'right', move: 'look', text: ['저는 탐사대 연구원이에요.', '등대 돌판과 새벽마을 돌기둥은 같은 시대에 만들어졌대요.'] }] },
  // 별빛 천문대: 시간의 닻 이야기 + 메가링 (2막 핵심)
  S2_OBS: { tmpl: 'lab', name: '별빛 천문대', bgm: 'HGSS 158 National Park', exit: [6, 13], season: 2,
    npcs: [{ id: 's2_obs_prof', x: 9, y: 6, sprite: 'trainer_SCIENTIST', dir: 'down', move: 'look', script: 's2Observatory' },
      { id: 's2_obs_astro', x: 4, y: 7, sprite: 'trainer_PSYCHIC_M', dir: 'right', move: 'look', text: ['별자리 "닻"은 여덟 개의 별로 되어 있어.', '그 별 하나하나가 체육관 배지와 같은 빛을 낸단다.'] }] },
  S2_BYE_TERA: { tmpl: 'house1', name: '테라스탈 연구소', bgm: null, exit: [9, 11], season: 2, npcs: [{ id: 's2_tera', x: 11, y: 7, sprite: 'trainer_SCIENTIST', dir: 'down', move: 'look', script: 'teraLab' }] },
  S2_BAR_DYNA: { tmpl: 'house1', name: '다이맥스 연구소', bgm: null, exit: [9, 11], season: 2, npcs: [{ id: 's2_dyna', x: 11, y: 7, sprite: 'trainer_SCIENTIST', dir: 'down', move: 'look', script: 'dynaLab' }] },
  S2_AST_MEGA: { tmpl: 'house1', name: '메가진화 연구소', bgm: null, exit: [9, 11], season: 2,
    npcs: [{ id: 's2_mega', x: 11, y: 7, sprite: 'trainer_GENTLEMAN', dir: 'down', move: 'look', script: 'megaLab' }, { id: 's2_megashop', x: 7, y: 7, sprite: 'NPC 19', dir: 'right', move: 'still', script: 'megaShop' }] },
  S2_SEO_Z: { tmpl: 'house1', name: 'Z 연구소', bgm: null, exit: [9, 11], season: 2, npcs: [{ id: 's2_zlab', x: 11, y: 7, sprite: 'trainer_KUKUI', dir: 'down', move: 'look', script: 's2ZLab' }] },
  S2_MOR_FOSSIL: { tmpl: 'house2', name: '화석 복원소', bgm: null, exit: [9, 11], season: 2, npcs: [{ id: 's2_fossil', x: 7, y: 6, sprite: 'trainer_SCIENTIST', dir: 'right', move: 'look', script: 'fossil' }] },
  // 리그: 사천왕(왼쪽 아래 → 오른쪽 아래 → 왼쪽 위 → 오른쪽 위) → 챔피언 (시즌 1 챔피언 방과 같은 템플릿·자리)
  S2_CHAMP: { tmpl: 'hall', name: '아스테라 포켓몬 리그', bgm: 'HGSS 184 Bell Tower', battleBg: 'champion', exit: [15, 20], exitAlt: [[16, 20]], season: 2,
    npcs: [
      { id: 's2_champ', x: 15, y: 6, sprite: 'trainer_CYNTHIA', dir: 'down', move: 'still', script: 's2Champion' },
      { id: 's2_e4_1', x: 11, y: 16, sprite: 'trainer_ELITEFOUR_Karen2', dir: 'right', move: 'still', script: 's2Elite', arg: 0 },
      { id: 's2_e4_2', x: 19, y: 16, sprite: 'trainer_ELITEFOUR_Bruno', dir: 'left', move: 'still', script: 's2Elite', arg: 1 },
      { id: 's2_e4_3', x: 11, y: 11, sprite: 'trainer_ELITEFOUR_Will2', dir: 'right', move: 'still', script: 's2Elite', arg: 2 },
      { id: 's2_e4_4', x: 19, y: 11, sprite: 'trainer_ELITEFOUR_Lance', dir: 'left', move: 'still', script: 's2Elite', arg: 3 },
      { id: 's2_champ_guide', x: 12, y: 17, sprite: 'NPC 15', dir: 'right', move: 'still', text: ['아스테라 포켓몬 리그에 오신 것을 환영합니다!', '사천왕 네 명을 순서대로(왼쪽 아래 → 오른쪽 아래 → 왼쪽 위 → 오른쪽 위) 쓰러뜨리면 챔피언에게 도전할 수 있습니다.'] },
    ] },
});
