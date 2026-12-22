// ============================================================
// moves.js - 기술 효과 엔진 (원작 9세대 규칙 기준, 싱글 배틀)
//   battle.js 의 기술 사용·데미지·턴 진행 부분을 이 파일이 담당함
//   기술마다 gamedata 의 함수 코드(md.f)로 MOVE_FX 에서 효과를 찾음
//   - 효과 표에 없는 코드는 이름에서 능력 변화(Raise/Lower…)·상태이상(…Target)을 읽어 처리
//   - 같은 편이 있어야 하는 기술(도우미·사이드체인지 등)은 원작 싱글 배틀처럼 실패
// ============================================================
'use strict';

// ---------- 조사 도우미 ----------
const jEun = n => J.eunneun(n), jI = n => J.iga(n), jEul = n => J.eulreul(n);
const SELF_TG = ['User', 'UserSide', 'BothSides', 'UserAndAllies', 'AllAllies', 'None', 'AllBattlers', 'FoeSide'];
// 대상이 상대 한 마리가 아닌 기술 (방어에 막히지 않음)
const isSelfTarget = md => SELF_TG.includes(md.tg);
const SPREAD_TG = ['AllNearFoes', 'AllNearOthers'];

// ---------- 기술 묶음 (gamedata 에 표시가 없는 것들) ----------
// 작아지기 상태의 상대에게 반드시 맞고 위력 2배
const TRAMPLE_MOVES = ['STOMP', 'BODYSLAM', 'DRAGONRUSH', 'HEATCRASH', 'HEAVYSLAM', 'FLYINGPRESS', 'STEAMROLLER', 'MALICIOUSMOONSAULT', 'SUPERCELLSLAM'];
// 공중(공중날기·뛰어오르기)에 있는 상대도 맞히는 기술
const HIT_SKY = ['GUST', 'TWISTER', 'THUNDER', 'HURRICANE', 'SKYUPPERCUT', 'SMACKDOWN', 'THOUSANDARROWS'];
// 땅속(구멍파기)·물속(다이빙)에 있는 상대도 맞히는 기술 (위력 2배)
const HIT_UNDER = ['EARTHQUAKE', 'MAGNITUDE', 'FISSURE'];
const HIT_WATER = ['SURF', 'WHIRLPOOL'];
// 중력 상태에선 쓸 수 없는 기술
const GRAVITY_BANNED = ['FLY', 'BOUNCE', 'SKYDROP', 'JUMPKICK', 'HIGHJUMPKICK', 'SPLASH', 'MAGNETRISE', 'TELEKINESIS', 'FLYINGPRESS', 'FLOATYFALL'];
// 손가락흔들기·잠꼬대·조수로 나오지 않는 기술
const NO_CALL = ['METRONOME', 'SLEEPTALK', 'ASSIST', 'COPYCAT', 'MIRRORMOVE', 'MEFIRST', 'NATUREPOWER', 'STRUGGLE', 'CHATTER', 'COUNTER', 'MIRRORCOAT', 'METALBURST', 'PROTECT', 'DETECT', 'ENDURE', 'KINGSSHIELD', 'SPIKYSHIELD', 'BANEFULBUNKER', 'OBSTRUCT', 'SILKTRAP', 'BURNINGBULWARK', 'MAXGUARD', 'FOCUSPUNCH', 'SHELLTRAP', 'BEAKBLAST', 'TRANSFORM', 'MIMIC', 'SKETCH', 'SNATCH', 'HELPINGHAND', 'FOLLOWME', 'RAGEPOWDER', 'SPOTLIGHT', 'ALLYSWITCH', 'FEINT', 'THIEF', 'COVET', 'TRICK', 'SWITCHEROO', 'BESTOW', 'CELEBRATE', 'HOLDHANDS', 'BIDE', 'DESTINYBOND', 'INSTRUCT', 'REVIVALBLESSING'];
// 잠꼬대로 나오지 않는 기술 (2턴 기술 포함)
const NO_SLEEPTALK = NO_CALL.concat(['UPROAR', 'BIDE']);
// 회복봉인에 막히는 기술
const isHealMove = (id, f) => /^Heal(User|Target|Ally)|HealAndCure|^StartHealUser|CureTargetStatusHealUser|HealUserPositionNextTurn|HealUserByTargetAttack/.test(f || '') || ['REST', 'ROOST', 'WISH', 'SWALLOW', 'SHOREUP', 'LIFEDEW', 'PURIFY', 'STRENGTHSAP', 'JUNGLEHEALING', 'LUNARBLESSING', 'HEALPULSE', 'FLORALHEALING'].includes(id);
const isSound = md => (md.fl || []).includes('Sound');
const isContact = md => (md.fl || []).includes('Contact');
// 던지기 위력 (원작 도구별 위력 중 자주 쓰는 것, 나머지는 30)
const FLING_POWER = { IRONBALL: 130, HARDSTONE: 100, RAREBONE: 100, THICKCLUB: 90, DEEPSEATOOTH: 90, GRIPCLAW: 90, POISONBARB: 70, DRAGONFANG: 70, POWERHERB: 10, FLAMEORB: 30, TOXICORB: 30, KINGSROCK: 30, RAZORFANG: 30, LIGHTBALL: 30, MENTALHERB: 10, WHITEHERB: 10 };
const FLING_EFFECT = { FLAMEORB: 'BRN', TOXICORB: 'TOX', LIGHTBALL: 'PAR', POISONBARB: 'PSN', KINGSROCK: 'FLINCH', RAZORFANG: 'FLINCH' };
const HP_TYPES = ['FIGHTING', 'FLYING', 'POISON', 'GROUND', 'ROCK', 'BUG', 'GHOST', 'STEEL', 'FIRE', 'WATER', 'GRASS', 'ELECTRIC', 'PSYCHIC', 'ICE', 'DRAGON', 'DARK'];
const TERRAIN_NAME = { ELECTRIC: '일렉트릭필드', GRASSY: '그래스필드', MISTY: '미스트필드', PSYCHIC: '사이코필드' };
const TERRAIN_START = { ELECTRIC: '발밑에 전기가 흐르기 시작했다!', GRASSY: '발밑에 풀이 무성해졌다!', MISTY: '발밑에 안개가 자욱해졌다!', PSYCHIC: '발밑이 이상한 느낌이 되었다!' };
const TERRAIN_TYPE = { ELECTRIC: 'ELECTRIC', GRASSY: 'GRASS', MISTY: 'FAIRY', PSYCHIC: 'PSYCHIC' };
const STAT_KEYS5 = ['atk', 'def', 'spa', 'spd', 'spe'];

// 전투 장소 → 비밀의힘·자연의힘·보호색 (배경 이름으로 판단)
function battleEnv(bg) {
  bg = bg || '';
  if (/ice|snow/.test(bg)) return 'ice';
  if (/cave|mountain/.test(bg)) return 'cave';
  if (/lava|volcan|magma/.test(bg)) return 'volcano';
  if (/desert|sand/.test(bg)) return 'sand';
  if (/water|sea|beach|island|coral/.test(bg)) return 'water';
  if (/forest|grass|flower|garden/.test(bg)) return 'grass';
  return 'plain';
}
const ENV_MOVE = { ice: 'ICEBEAM', cave: 'POWERGEM', volcano: 'LAVAPLUME', sand: 'EARTHPOWER', water: 'HYDROPUMP', grass: 'ENERGYBALL', plain: 'TRIATTACK' };
const ENV_TYPE = { ice: 'ICE', cave: 'ROCK', volcano: 'FIRE', sand: 'GROUND', water: 'WATER', grass: 'GRASS', plain: 'NORMAL' };
// 비밀의힘 부가효과 [종류, 값]
const ENV_SECRET = { ice: ['st', 'FRZ'], cave: ['st', 'FLINCH'], volcano: ['st', 'BRN'], sand: ['stat', 'acc'], water: ['stat', 'atk'], grass: ['st', 'SLP'], plain: ['st', 'PAR'] };

// ---------- 함수 코드별 효과 ----------
// 훅: fail(c) 실패 조건(동기, 부작용 없음) · charge 2턴 기술 · acc(c) 명중 · power(c) 위력 · type(c) 타입 · cat(c) 분류
//     hits(c) 타수 · dmg(c) 고정 데미지 · mod(c) 데미지 배율 · status(c) 변화 기술 · after(c) 맞힌 뒤 · preTurn(b) 턴 시작
//     prio(c) 우선도 보정 · alwaysHit(c) · bypassProtect · bypassSub · crit · onFail(c) 빗나가거나 막혔을 때
const MOVE_FX = {};
const fx = (codes, h) => { for (const k of [].concat(codes)) MOVE_FX[k] = Object.assign(MOVE_FX[k] || {}, h); };
const failMsg = '그러나 실패했다!';

// --- 날씨 ---
const weatherMove = w => ({ status: async c => { const b = c.b; if (b.weather && b.weather.type === w) return false; if (b.weather && /^H/.test(b.weather.type)) return false; await b.setWeather(w, 5); return true; }, fail: c => !!(c.b.weather && (c.b.weather.type === w || /^H/.test(c.b.weather.type))) });
fx('StartSunWeather', weatherMove('SUN'));
fx('StartRainWeather', weatherMove('RAIN'));
fx('StartSandstormWeather', weatherMove('SAND'));
fx('StartHailWeather', { status: async c => { const w = c.id === 'SNOWSCAPE' ? 'SNOW' : 'HAIL', b = c.b; if (b.weather && (b.weather.type === w || /^H/.test(b.weather.type))) return false; await b.setWeather(w, 5); return true; } });
// --- 필드 ---
const terrainMove = t => ({ status: async c => c.b.setTerrain(t), fail: c => c.b.field.terrain === t });
fx('StartElectricTerrain', terrainMove('ELECTRIC'));
fx('StartGrassyTerrain', terrainMove('GRASSY'));
fx('StartMistyTerrain', terrainMove('MISTY'));
fx('StartPsychicTerrain', terrainMove('PSYCHIC'));
fx(['RemoveTerrain', 'DamageTargetRemoveTerrain'], { after: async c => { if (c.b.field.terrain) await c.b.endTerrain(); } });
fx('RemoveTerrainIceSpinner', { after: async c => { if (c.b.field.terrain && !c.u.mon.fainted) await c.b.endTerrain(); } });
fx('StartSlowerBattlersActFirst', { status: async c => { const f = c.b.field; if (f.trickRoom) { f.trickRoom = 0; await c.b.say('뒤틀린 시공이 원래대로 돌아왔다!'); } else { f.trickRoom = 5; await c.b.say(jI(c.u.name) + ' 시공을 뒤틀었다!'); } return true; } });
fx('StartSwapAllBattlersBaseDefensiveStats', { status: async c => { const f = c.b.field; if (f.wonder) { f.wonder = 0; await c.b.say('원더룸이 사라져 방어와 특수방어가 원래대로 돌아왔다!'); } else { f.wonder = 5; await c.b.say('방어와 특수방어가 뒤바뀌는 공간을 만들어 냈다!'); } return true; } });
fx('StartNegateHeldItems', { status: async c => { const f = c.b.field; if (f.magic) { f.magic = 0; await c.b.say('매직룸이 사라져 도구의 효과가 돌아왔다!'); } else { f.magic = 5; await c.b.say('서로 지닌 도구의 효과가 없어지는 공간을 만들어 냈다!'); } return true; } });
fx('StartGravity', { fail: c => c.b.field.gravity > 0, status: async c => { const b = c.b; b.field.gravity = 5; await b.say('중력이 강해졌다!'); for (const x of [b.p, b.f]) if (x && (x.v.semi === 'sky' || x.v.magnetRise || x.v.telekinesis)) { x.v.semi = null; x.v.charging = null; x.v.magnetRise = 0; x.v.telekinesis = 0; await b.say(jEun(x.name) + ' 중력 때문에 땅으로 떨어졌다!'); } return true; } });
fx('DamageTargetStartGravity', { after: async c => { if (!c.b.field.gravity) { c.b.field.gravity = 5; await c.b.say('중력이 강해졌다!'); } } });
fx('StartWeakenElectricMoves', { fail: c => c.b.field.mud > 0, status: async c => { c.b.field.mud = 5; await c.b.say('전기의 위력이 약해졌다!'); return true; } });
fx('StartWeakenFireMoves', { fail: c => c.b.field.water > 0, status: async c => { c.b.field.water = 5; await c.b.say('불꽃의 위력이 약해졌다!'); return true; } });
fx('TrapAllBattlersInBattleForOneTurn', { fail: c => c.b.field.fairyLock > 0, status: async c => { c.b.field.fairyLock = 2; await c.b.say('다음 턴에는 아무도 도망칠 수 없게 되었다!'); return true; } });
fx('NormalMovesBecomeElectric', { status: async c => { c.b.field.ionDeluge = true; await c.b.say('전자가 쏟아져 내렸다!'); return true; }, after: async c => { c.b.field.ionDeluge = true; } });
fx('TargetMovesBecomeElectric', { fail: c => c.t.tt.acted, status: async c => { c.t.v.electrify = true; await c.b.say(jI(c.t.name) + ' 일렉트릭화되었다!'); return true; } });

// --- 우리 편 바닥 효과 ---
const sideTimer = (key, turns, msg, failIf) => ({ fail: c => !!c.b.sf[c.side][key] || (failIf && failIf(c)), status: async c => { c.b.sf[c.side][key] = turns; await c.b.say((c.side === 'p' ? '우리 편' : '상대 편') + msg); return true; } });
fx('StartUserSideDoubleSpeed', sideTimer('tailwind', 4, '의 뒤에서 순풍이 불기 시작했다!'));
fx('StartUserSideImmunityToInflictedStatus', sideTimer('safeguard', 5, '은 신비의 베일에 둘러싸였다!'));
fx('StartUserSideImmunityToStatStageLowering', sideTimer('mist', 5, '은 흰안개에 둘러싸였다!'));
fx('StartPreventCriticalHitsAgainstUserSide', sideTimer('lucky', 5, '은 행운주문의 힘으로 급소에 맞지 않게 되었다!'));
fx('StartWeakenDamageAgainstUserSideIfHail', { fail: c => !!c.b.screens[c.side].veil || !c.b.isHail(), status: async c => { c.b.screens[c.side].veil = 5; await c.b.say((c.side === 'p' ? '우리 편' : '상대 편') + '은 오로라베일 덕분에 공격에 강해졌다!'); return true; } });
fx('DamageTargetStartWeakenDamageAgainstUserSide', { after: async c => { if (!c.b.screens[c.side].veil) { c.b.screens[c.side].veil = 5; await c.b.say('오로라베일이 생겼다!'); } } });
fx('RemoveScreens', { before: async c => { const s = c.b.screens[c.tside]; if (s.reflect || s.light || s.veil) { s.reflect = 0; s.light = 0; s.veil = 0; await c.b.say((c.tside === 'p' ? '우리 편' : '상대 편') + '의 벽이 깨졌다!'); } } });
fx('TypeIsUserSecondTypeRemoveScreens', { type: c => c.b.types(c.u)[1] || c.b.types(c.u)[0], before: MOVE_FX.RemoveScreens.before });
fx('TypeIsUserSecondType', { type: c => c.b.types(c.u)[1] || c.b.types(c.u)[0] });

// --- 상대 편 바닥(설치 기술) ---
const hazard = (key, max, msg) => ({ fail: c => (c.b.sf[c.tside][key] || 0) >= max, status: async c => { const s = c.b.sf[c.tside]; s[key] = (s[key] || 0) + 1; await c.b.say((c.tside === 'p' ? '우리 편' : '상대 편') + msg); return true; } });
fx('AddSpikesToFoeSide', hazard('spikes', 3, '의 발밑에 압정이 뿌려졌다!'));
fx('AddToxicSpikesToFoeSide', hazard('tspikes', 2, '의 발밑에 독압정이 뿌려졌다!'));
fx('AddStealthRocksToFoeSide', hazard('rocks', 1, '의 주위에 뾰족한 바위가 떠다니기 시작했다!'));
fx('AddStickyWebToFoeSide', hazard('web', 1, '의 발밑에 끈적끈적네트가 펼쳐졌다!'));
const hazardAfter = (key, max, msg) => async c => { const s = c.b.sf[c.tside]; if ((s[key] || 0) < max) { s[key] = (s[key] || 0) + 1; await c.b.say((c.tside === 'p' ? '우리 편' : '상대 편') + msg); } };
fx(['SplintersTargetGen8AddStealthRocksGen9', 'DamageTargetAddStealthRocksToFoeSide'], { after: hazardAfter('rocks', 1, '의 주위에 뾰족한 바위가 떠다니기 시작했다!') });
fx('SplintersTargetGen8AddSpikesGen9', { after: hazardAfter('spikes', 3, '의 발밑에 압정이 뿌려졌다!') });
fx('DamageTargetAddSteelsurgeToFoeSide', { after: hazardAfter('steel', 1, '의 주위에 뾰족한 강철이 떠다니기 시작했다!') });
// 고속스핀·스핀공격: 자기 편 설치 기술·조이기·씨뿌리기 제거
fx(['RemoveUserBindingAndEntryHazards', 'RemoveUserBindingAndEntryHazardsPoisonTarget'], { after: async c => { if (c.u.mon.fainted) return; await c.b.clearHazards(c.side, c.u); if (c.f === 'RemoveUserBindingAndEntryHazards') await c.b.changeStages(c.u, ['spe'], 1, true); else if (!c.t.mon.fainted && !c.subHit) await c.b.inflict(c.t, 'PSN'); } });
fx('RaiseUserAtkSpd1RemoveHazardsSubstitutes', { status: async c => { const b = c.b; await b.clearHazards('p'); await b.clearHazards('f'); for (const x of [b.p, b.f]) if (x && x.v.sub) { x.v.sub = 0; await b.say(x.name + '의 대타가 사라졌다!'); } await b.changeStages(c.u, ['atk', 'spe'], 1); return true; } });
// 안개제거: 상대 회피 -1 + 상대 편 벽·신비의부적·흰안개 + 양쪽 설치 기술 + 필드 제거
fx('LowerTargetEvasion1RemoveSideEffects', { status: async c => { const b = c.b; await b.changeStages(c.t, ['eva'], -1); const s = b.screens[c.tside], sf = b.sf[c.tside]; s.reflect = s.light = s.veil = 0; sf.safeguard = sf.mist = 0; await b.clearHazards('p'); await b.clearHazards('f'); if (b.field.terrain) await b.endTerrain(); return true; } });
fx('SwapSideEffects', { status: async c => { const b = c.b; [b.sf.p, b.sf.f] = [b.sf.f, b.sf.p]; [b.screens.p, b.screens.f] = [b.screens.f, b.screens.p]; await b.say('서로의 필드 효과를 맞바꿨다!'); return true; } });
fx('RemoveSideEffectsAndTerrain', { after: async c => { const b = c.b; const s = b.screens[c.tside]; s.reflect = s.light = s.veil = 0; await b.clearHazards('p'); await b.clearHazards('f'); if (b.field.terrain) await b.endTerrain(); } });

// --- 방어 계열 ---
const protect = kind => ({ fail: c => !c.b.lastToAct(c.u), status: async c => c.b.protectMove(c.u, kind) });
fx('ProtectUser', protect('normal'));
fx('ProtectUserFromDamagingMovesKingsShield', protect('kings'));
fx('ProtectUserFromTargetingMovesSpikyShield', protect('spiky'));
fx('ProtectUserBanefulBunker', protect('baneful'));
fx('ProtectUserFromDamagingMovesSilkTrap', protect('silk'));
fx('ProtectUserFromDamagingMovesObstruct', protect('obstruct'));
fx('ProtectUserBurningBulwark', protect('bulwark'));
fx('ProtectUserEvenFromDynamaxMoves', protect('max'));
fx('UserEnduresFaintingThisTurn', { fail: c => !c.b.lastToAct(c.u), status: async c => { const b = c.b, u = c.u, n = u.v.protectCount || 0; if (rnd() >= 1 / Math.pow(3, n)) { u.v.protectCount = 0; return false; } u.v.protectCount = n + 1; u.v.endure = true; await b.say(jEun(u.name) + ' 버티기 태세에 들어갔다!'); return true; } });
// 우리 편 전체를 지키는 기술 (싱글에선 사용자만)
fx('ProtectUserSideFromStatusMoves', { status: async c => { c.b.sf[c.side].crafty = true; await c.b.say((c.side === 'p' ? '우리 편' : '상대 편') + '은 트릭가드에 보호받고 있다!'); return true; } });
fx('ProtectUserSideFromPriorityMoves', { status: async c => { c.b.sf[c.side].quickGuard = true; await c.b.say((c.side === 'p' ? '우리 편' : '상대 편') + '은 퍼스트가드에 보호받고 있다!'); return true; } });
fx('ProtectUserSideFromMultiTargetDamagingMoves', { status: async c => { c.b.sf[c.side].wideGuard = true; await c.b.say((c.side === 'p' ? '우리 편' : '상대 편') + '은 와이드가드에 보호받고 있다!'); return true; } });
fx('ProtectUserSideFromDamagingMovesIfUserFirstTurn', { fail: c => !c.first, status: async c => { c.b.sf[c.side].matBlock = true; await c.b.say(jI(c.u.name) + ' 다다미를 세워 공격을 막으려 한다!'); return true; } });
// 페인트·섀도다이브 등: 방어를 무시하고 없앰
fx(['RemoveProtections', 'RemoveProtectionsBypassSubstitute', 'HoopaRemoveProtectionsBypassSubstituteLowerUserDef1', 'TwoTurnAttackInvulnerableRemoveProtections', 'IgnoreProtections'], { bypassProtect: true });
fx(['RemoveProtectionsBypassSubstitute', 'HoopaRemoveProtectionsBypassSubstituteLowerUserDef1'], { bypassSub: true });
fx('HoopaRemoveProtectionsBypassSubstituteLowerUserDef1', { fail: c => !/^HOOPA/.test(c.u.mon.species) });

// --- 2턴 기술 ---
const charge = (msg, extra) => ({ charge: Object.assign({ msg }, extra || {}) });
fx('TwoTurnAttackOneTurnInSun', Object.assign(charge(' 빛을 흡수했다!', { skip: c => c.b.weatherIs('SUN') }), { power: c => (c.b.weather && /RAIN|SAND|HAIL|SNOW/.test(c.b.weather.type)) ? Math.floor(c.md.p / 2) : c.md.p }));
fx('TwoTurnAttack', charge(' 주위의 공기를 소용돌이치게 했다!'));
fx('TwoTurnAttackFlinchTarget', charge(' 강렬한 빛에 휩싸였다!'));
fx('TwoTurnAttackChargeRaiseUserDefense1', charge(' 목을 움츠렸다!', { on: async c => c.b.changeStages(c.u, ['def'], 1) }));
fx('TwoTurnAttackChargeRaiseUserSpAtk1', charge(' 우주의 힘이 넘쳐흐른다!', { on: async c => c.b.changeStages(c.u, ['spa'], 1) }));
fx('TwoTurnAttackOneTurnInRainRaiseUserSpAtk1', charge(' 전기를 모았다!', { on: async c => c.b.changeStages(c.u, ['spa'], 1), skip: c => c.b.weatherIs('RAIN') }));
fx('TwoTurnAttackRaiseUserSpAtkSpDefSpd2', Object.assign(charge(' 파워를 모으고 있다!'), { status: async c => { await c.b.changeStages(c.u, ['spa', 'spd', 'spe'], 2); return true; } }));
fx('TwoTurnAttackParalyzeTarget', charge(' 차가운 빛에 휩싸였다!'));
fx('TwoTurnAttackBurnTarget', charge(' 차가운 공기에 휩싸였다!'));
fx('TwoTurnAttackInvulnerableInSky', charge(' 하늘 높이 날아올랐다!', { semi: 'sky' }));
fx('TwoTurnAttackInvulnerableInSkyParalyzeTarget', charge(' 높이 뛰어올랐다!', { semi: 'sky' }));
fx('TwoTurnAttackInvulnerableUnderground', charge(' 땅속으로 파고들었다!', { semi: 'under' }));
fx('TwoTurnAttackInvulnerableUnderwater', charge(' 물속으로 숨었다!', { semi: 'water' }));
fx('TwoTurnAttackInvulnerableRemoveProtections', charge(' 모습을 감췄다!', { semi: 'gone' }));
// 프리폴: 상대를 하늘로 데려감 (무거운 상대(200kg 이상)는 실패)
fx('TwoTurnAttackInvulnerableInSkyTargetCannotAct', Object.assign(charge(' 상대를 하늘로 데려갔다!', { semi: 'sky', on: async c => { c.t.v.skyDropped = c.u; c.t.v.semi = 'sky'; } }), {
  fail: c => !c.u.v.charging && ((c.t.mon.data.w || 0) >= 2000 || !!c.t.v.sub), type: c => 'FLYING',
  after: async c => { c.t.v.skyDropped = null; c.t.v.semi = null; }, eff: (c, e) => c.b.types(c.t).includes('FLYING') ? 0 : e,
}));

// --- 반동·자폭 ---
fx('UserLosesHalfOfTotalHP', { after: async c => c.b.selfCost(c.u, 2), onFail: async c => c.b.selfCost(c.u, 2) });
fx('UserLosesHalfOfTotalHPExplosive', { after: async c => c.b.selfCost(c.u, 2), onFail: async c => c.b.selfCost(c.u, 2) });
fx('RecoilHalfOfTotalHP', { after: async c => c.b.selfCost(c.u, 2) });
fx(['RecoilThirdOfDamageDealtBurnTarget', 'RecoilThirdOfDamageDealtParalyzeTarget'], {});   // 반동은 공통 처리, 상태이상은 이름으로
fx(['CrashDamageIfFails', 'CrashDamageIfFailsUnusableInGravity', 'CrashDamageIfFailsConfuseTarget'], { onFail: async c => { if (c.u.mon.fainted || c.b.ab(c.u) === 'MAGICGUARD') return; await c.b.say(jEun(c.u.name) + ' 기세 좋게 땅에 부딪혔다!'); await c.b.damage(c.u, Math.floor(c.u.mon.maxhp / 2)); } });
fx(['UserFaintsExplosive', 'UserFaintsPowersUpInMistyTerrainExplosive'], { selfKO: true });
fx('UserFaintsPowersUpInMistyTerrainExplosive', { power: c => c.b.field.terrain === 'MISTY' && c.b.grounded(c.u) ? Math.floor(c.md.p * 1.5) : c.md.p });
fx('UserFaintsFixedDamageUserHP', { selfKO: true, dmg: c => c.u.mon.hp });
fx('UserFaintsLowerTargetAtkSpAtk2', { status: async c => { const ok = await c.b.changeStages(c.t, ['atk', 'spa'], -2); await c.b.damage(c.u, c.u.mon.hp); return ok || true; } });
fx(['UserFaintsHealAndCureReplacement', 'UserFaintsHealAndCureReplacementRestorePP'], { fail: c => !c.b.benchOf(c.side).length, status: async c => { c.b.sf[c.side].healWish = c.f.endsWith('RestorePP') ? 'lunar' : 'heal'; await c.b.damage(c.u, c.u.mon.hp); return true; } });

// --- 고정 데미지·일격필살 ---
fx('FixedDamageUserLevelRandom', { dmg: c => Math.max(1, Math.floor(c.u.mon.level * (50 + rand(101)) / 100)) });
fx('FixedDamageThreeQuartersTargetHP', { dmg: c => Math.max(1, Math.floor(c.t.mon.hp * 3 / 4)) });
fx('LowerTargetHPToUserHP', { fail: c => c.u.mon.hp >= c.t.mon.hp, dmg: c => c.t.mon.hp - c.u.mon.hp });
fx('CannotMakeTargetFaint', { falseSwipe: true });
fx(['OHKO', 'OHKOIce', 'OHKOHitsUndergroundTarget'], { ohko: true, dmg: c => c.t.mon.hp, fail: c => c.u.mon.level < c.t.mon.level || (c.f === 'OHKOIce' && c.b.types(c.t).includes('ICE')) });

// --- 위력이 바뀌는 기술 ---
fx('PowerHigherWithUserHP', { power: c => Math.max(1, Math.floor(150 * c.u.mon.hp / c.u.mon.maxhp)) });
fx('PowerLowerWithUserHP', { power: c => { const r = Math.floor(48 * c.u.mon.hp / c.u.mon.maxhp); return r <= 1 ? 200 : r <= 4 ? 150 : r <= 9 ? 100 : r <= 16 ? 80 : r <= 32 ? 40 : 20; } });
fx('PowerHigherWithTargetWeight', { power: c => { const w = c.b.weight(c.t); return w >= 2000 ? 120 : w >= 1000 ? 100 : w >= 500 ? 80 : w >= 250 ? 60 : w >= 100 ? 40 : 20; } });
fx('PowerHigherWithUserHeavierThanTarget', { power: c => { const r = c.b.weight(c.u) / Math.max(1, c.b.weight(c.t)); return r >= 5 ? 120 : r >= 4 ? 100 : r >= 3 ? 80 : r >= 2 ? 60 : 40; } });
fx('PowerHigherWithTargetHP', { power: c => Math.max(1, Math.floor(120 * c.t.mon.hp / c.t.mon.maxhp)) });
fx('PowerHigherWithTargetHP100PowerRange', { power: c => Math.max(1, Math.floor(100 * c.t.mon.hp / c.t.mon.maxhp)) });
fx('PowerHigherWithUserHappiness', { power: c => Math.max(1, Math.floor(c.u.mon.happiness * 10 / 25)) });
fx('PowerLowerWithUserHappiness', { power: c => Math.max(1, Math.floor((255 - c.u.mon.happiness) * 10 / 25)) });
fx('PowerHigherWithUserPositiveStatStages', { power: c => 20 + 20 * c.b.posStages(c.u) });
fx('PowerHigherWithTargetPositiveStatStages', { power: c => Math.min(200, 60 + 20 * c.b.posStages(c.t)) });
fx('PowerHigherWithUserFasterThanTarget', { power: c => { const r = c.b.effSpeed(c.u) / Math.max(1, c.b.effSpeed(c.t)); return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40; } });
fx('PowerHigherWithTargetFasterThanUser', { power: c => Math.min(150, Math.floor(25 * c.b.effSpeed(c.t) / Math.max(1, c.b.effSpeed(c.u))) + 1) });
fx('PowerHigherWithLessPP', { power: c => { const m = c.u.mon.moves.find(x => x.id === c.id), pp = m ? m.pp : 0; return [200, 80, 60, 50][pp] || 40; } });
fx('PowerHigherWithConsecutiveUse', { power: c => Math.min(160, 40 * Math.pow(2, (c.u.v.furyCutter || 1) - 1)), before: async c => { c.u.v.furyCutter = Math.min(3, (c.u.v.lastMove === c.id && !c.u.v.lastFailed ? c.u.v.furyCutter || 0 : 0) + 1); } });
fx('PowerHigherWithConsecutiveUseOnUserSide', { power: c => { const e = c.b.echo; return Math.min(200, 40 * ((e && e.turn === c.b.turnNo - 1 ? e.n : 0) + 1)); }, after: async c => { const e = c.b.echo; c.b.echo = { turn: c.b.turnNo, n: e && (e.turn === c.b.turnNo - 1 || e.turn === c.b.turnNo) ? Math.min(4, e.n + (e.turn === c.b.turnNo ? 0 : 1)) : 1 }; } });
fx('DoublePowerIfUserPoisonedBurnedParalyzed', { power: c => ['PSN', 'TOX', 'BRN', 'PAR'].includes(c.u.mon.status) ? c.md.p * 2 : c.md.p, ignoreBurn: true });
fx('DoublePowerIfTargetStatusProblem', { power: c => c.t.mon.status ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetStatusProblemBurnTarget', { power: c => c.t.mon.status ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetPoisoned', { power: c => /PSN|TOX/.test(c.t.mon.status || '') ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetPoisonedPoisonTarget', { power: c => /PSN|TOX/.test(c.t.mon.status || '') ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetHPLessThanHalf', { power: c => c.t.mon.hp <= c.t.mon.maxhp / 2 ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetParalyzedCureTarget', { power: c => c.t.mon.status === 'PAR' ? c.md.p * 2 : c.md.p, after: async c => { if (c.t.mon.status === 'PAR' && !c.t.mon.fainted && !c.subHit) { c.t.mon.status = null; await c.b.say(c.t.name + '의 마비가 나았다!'); } } });
fx('DoublePowerIfTargetAsleepCureTarget', { power: c => c.t.mon.status === 'SLP' ? c.md.p * 2 : c.md.p, after: async c => { if (c.t.mon.status === 'SLP' && !c.t.mon.fainted && !c.subHit) { c.t.mon.status = null; await c.b.say(jEun(c.t.name) + ' 눈을 떴다!'); } } });
fx('DoublePowerIfUserHasNoItem', { power: c => !c.u.mon.item || c.b.field.magic ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetUnderground', { power: c => c.t.v.semi === 'under' ? c.md.p * 2 : c.md.p, mod: c => c.b.field.terrain === 'GRASSY' && c.b.grounded(c.t) ? 0.5 : 1 });
fx('LowerTargetSpeed1WeakerInGrassyTerrain', { mod: c => c.b.field.terrain === 'GRASSY' && c.b.grounded(c.t) ? 0.5 : 1 });
fx('DoublePowerIfTargetUnderwater', { power: c => c.t.v.semi === 'water' ? c.md.p * 2 : c.md.p });
fx('BindTargetDoublePowerIfTargetUnderwater', { power: c => c.t.v.semi === 'water' ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetInSky', { power: c => c.t.v.semi === 'sky' ? c.md.p * 2 : c.md.p });
fx('FlinchTargetDoublePowerIfTargetInSky', { power: c => c.t.v.semi === 'sky' ? c.md.p * 2 : c.md.p });
// 매그니튜드: 4~10 중 하나 (위력 10~150)
fx('RandomPowerDoublePowerIfTargetUnderground', { before: async c => { const r = rand(100), m = [[5, 4, 10], [15, 5, 30], [35, 6, 50], [65, 7, 70], [85, 8, 90], [95, 9, 110], [100, 10, 150]].find(x => r < x[0]); c.mag = m; await c.b.say('매그니튜드 ' + m[1] + '!'); },
  power: c => (c.t.v.semi === 'under' ? 2 : 1) * (c.mag ? c.mag[2] : 70), mod: c => c.b.field.terrain === 'GRASSY' && c.b.grounded(c.t) ? 0.5 : 1 });
fx('DoublePowerIfUserLostHPThisTurn', { power: c => c.u.v.lastDmg && c.u.v.lastDmg.turn === c.b.turnNo && c.u.v.lastDmg.by === c.t ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetLostHPThisTurn', { power: c => c.t.tt.hurt ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetActed', { power: c => c.t.tt.acted ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfTargetNotActed', { power: c => !c.t.tt.acted ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfUserLastMoveFailed', { power: c => c.u.v.lastFailed ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfUserStatsLoweredThisTurn', { power: c => c.u.tt.statDown ? c.md.p * 2 : c.md.p });
fx('DoublePowerIfAllyFaintedLastTurn', { power: c => c.b.faintTurn[c.side] === c.b.turnNo - 1 ? c.md.p * 2 : c.md.p });
fx('DoublePowerInElectricTerrain', { power: c => c.b.field.terrain === 'ELECTRIC' && c.b.grounded(c.t) ? c.md.p * 2 : c.md.p });
fx('IncreasePowerInElectricTerrain', { power: c => c.b.field.terrain === 'ELECTRIC' ? Math.floor(c.md.p * 1.5) : c.md.p });
fx('IncreasePowerInSunWeather', { power: c => c.b.weatherIs('SUN') ? Math.floor(c.md.p * 1.5) : c.md.p, noSunPenalty: true });
fx('HitsAllFoesAndPowersUpInPsychicTerrain', { power: c => c.b.field.terrain === 'PSYCHIC' && c.b.grounded(c.u) ? Math.floor(c.md.p * 1.5) : c.md.p });
fx('LowerTargetDefense1PowersUpInGravity', { power: c => c.b.field.gravity ? Math.floor(c.md.p * 1.5) : c.md.p });
fx('DoubleDamageOnDynamaxTargets', { mod: c => c.t.dyna ? 2 : 1 });
fx('DoublePowerAfterFusionFlare', { power: c => c.b.lastMoveThisTurn === 'FUSIONFLARE' ? c.md.p * 2 : c.md.p });
fx('DoublePowerAfterFusionBolt', { power: c => c.b.lastMoveThisTurn === 'FUSIONBOLT' ? c.md.p * 2 : c.md.p });
fx('IncreasePowerSuperEffective', { mod: c => c.eff > 1 ? 5461 / 4096 : 1 });
fx('RandomlyDealsDoubleDamage', { before: async c => { c.fickle = chance(0.3); if (c.fickle) await c.b.say(jEun(c.u.name) + ' 전력을 다했다!'); }, power: c => c.fickle ? c.md.p * 2 : c.md.p });
fx('IncreasePowerEachFaintedAlly', { power: c => Math.min(5050, 50 + 50 * c.b.partyOf(c.side).filter(m => m.fainted).length) });
fx('IncreasePowerEachTimeHit', { power: c => Math.min(350, 50 + 50 * (c.u.mon._rageHits || 0)) });
fx('PowerDependsOnUserStockpile', { fail: c => !c.u.v.stock, power: c => 100 * (c.u.v.stock || 1), after: async c => c.b.resetStockpile(c.u) });
fx('TypeAndPowerDependOnWeather', { type: c => { const w = c.b.weather && c.b.weather.type; return /SUN/.test(w) ? 'FIRE' : /RAIN/.test(w) ? 'WATER' : w === 'SAND' ? 'ROCK' : /HAIL|SNOW/.test(w) ? 'ICE' : 'NORMAL'; }, power: c => c.b.weather ? 100 : 50 });
fx('TypeAndPowerDependOnTerrain', { type: c => c.b.field.terrain && c.b.grounded(c.u) ? TERRAIN_TYPE[c.b.field.terrain] : 'NORMAL', power: c => c.b.field.terrain && c.b.grounded(c.u) ? 100 : 50 });
fx('TypeDependsOnUserIVs', { type: c => { const iv = c.u.mon.ivs || [0, 0, 0, 0, 0, 0], s = [0, 1, 2, 5, 3, 4].reduce((a, i, k) => a + ((iv[i] & 1) << k), 0); return HP_TYPES[Math.floor(s * 15 / 63)]; } });
fx('TypeIsUserFirstType', { type: c => c.b.types(c.u)[0] });
fx('TypeDependsOnUserMorpekoFormRaiseUserSpeed1', { type: c => /_1$/.test(c.u.mon.species) ? 'DARK' : 'ELECTRIC', fail: c => !/^MORPEKO/.test(c.u.mon.species) });
fx('TypeAndPowerDependOnUserBerry', { fail: c => !c.b.berryNG(c.u), type: c => (c.b.berryNG(c.u) || ['NORMAL'])[0], power: c => (c.b.berryNG(c.u) || [0, 1])[1], after: async c => c.b.consumeItem(c.u) });
fx('ThrowUserItemAtTarget', { fail: c => !c.u.mon.item || c.b.field.magic || !!c.u.v.embargo || (ITEMS[c.u.mon.item] && (ITEMS[c.u.mon.item].fl || []).some(x => /KeyItem|MegaStone|ZCrystal|PokeBall|Mail/.test(x))), power: c => { const it = c.u.mon.item; return FLING_POWER[it] || ((ITEMS[it] && (ITEMS[it].fl || []).includes('Berry')) ? 10 : 30); },
  before: async c => { c.flung = c.u.mon.item; await c.b.say(jEun(c.u.name) + ' ' + jEul(itemName(c.flung)) + ' 던졌다!'); },
  after: async c => { const it = c.flung; c.b.consumeItem(c.u); const st = FLING_EFFECT[it]; if (st && !c.t.mon.fainted && !c.subHit) { if (st === 'FLINCH') { if (c.b.movedFirst(c.u)) c.t.v.flinch = true; } else await c.b.inflict(c.t, st); } } });
// 집단구타: 기절·상태 이상이 없는 동료 수만큼, 동료 공격 종족값/10+5 위력
fx('HitOncePerUserTeamMember', { hits: c => Math.max(1, c.b.partyOf(c.side).filter(m => !m.fainted && !m.status).length), power: c => { const mates = c.b.partyOf(c.side).filter(m => !m.fainted && !m.status); const m = mates[c.hit] || c.u.mon; return 5 + Math.floor((m.data.bs ? m.data.bs[1] : 50) / 10); } });
// 다단 공격
fx('HitTwoTimesFlinchTarget', { hits: () => 2 });
fx('HitTwoTimesPoisonTarget', { hits: () => 2 });
fx('HitTwoTimesTargetThenTargetAlly', { hits: () => 2 });
fx('HitThreeTimes', { hits: () => 3 });
fx('HitThreeTimesAlwaysCriticalHit', { hits: () => 3, crit: true });
fx('HitThreeTimesPowersUpWithEachHit', { hits: () => 3, perHitAcc: true, power: c => c.md.p * (c.hit + 1) });
fx('HitTenTimes', { hits: c => c.b.ab(c.u) === 'SKILLLINK' ? 10 : 10, perHitAcc: true });
fx('HitTwoToFiveTimesOrThreeForAshGreninja', { hits: c => c.u.mon.species === 'GRENINJA_2' ? 3 : c.b.multiHits(c.u), power: c => c.u.mon.species === 'GRENINJA_2' ? 20 : c.md.p });
fx('HitTwoToFiveTimesRaiseUserSpd1LowerUserDef1', { hits: c => c.b.multiHits(c.u), after: async c => { if (!c.u.mon.fainted) { await c.b.changeStages(c.u, ['def'], -1, true); await c.b.changeStages(c.u, ['spe'], 1, true); } } });
fx('AlwaysCriticalHit', { crit: true });
// 공격·방어 능력치를 바꿔 쓰는 기술
fx('UseTargetAttackInsteadOfUserAttack', { atkFrom: 'target' });
fx('UseUserDefenseInsteadOfUserAttack', { atkStat: 2 });
fx('UseTargetDefenseInsteadOfTargetSpDef', { defStat: 2 });
fx(['CategoryDependsOnHigherDamageIgnoreTargetAbility', 'CategoryDependsOnHigherDamagePoisonTarget', 'TerapagosCategoryDependsOnHigherDamage'], { cat: c => c.b.statOf(c.u, 1) * stageMul(c.u.st.atk) > c.b.statOf(c.u, 3) * stageMul(c.u.st.spa) ? 0 : 1 });
fx('CategoryDependsOnHigherDamageTera', { cat: c => c.u.mon.teraOn && c.b.statOf(c.u, 1) * stageMul(c.u.st.atk) > c.b.statOf(c.u, 3) * stageMul(c.u.st.spa) ? 0 : c.md.c, type: c => c.u.mon.teraOn && c.u.mon.tera !== 'STELLAR' ? c.u.mon.tera : 'NORMAL' });
fx('TerapagosCategoryDependsOnHigherDamage', { type: c => /^TERAPAGOS/.test(c.u.mon.species) && c.u.mon.teraOn ? 'STELLAR' : 'NORMAL' });
fx(['IgnoreTargetAbility', 'CategoryDependsOnHigherDamageIgnoreTargetAbility'], { moldBreaker: true });
fx('EffectivenessIncludesFlyingType', { eff: (c, e) => e === 0 ? 0 : e * typeEffect('FLYING', c.b.types(c.t)) });
fx('FreezeTargetSuperEffectiveAgainstWater', { eff: (c, e) => { const t = c.b.types(c.t); if (!t.includes('WATER') || e === 0) return e; return e * 4; } });   // 물에 반감(0.5) 대신 2배 → ×4
fx('HitsTargetInSkyGroundsTarget', { after: async c => { if (!c.t.mon.fainted && !c.subHit && !c.b.grounded(c.t)) { c.t.v.smacked = true; c.t.v.magnetRise = 0; c.t.v.telekinesis = 0; await c.b.say(jEun(c.t.name) + ' 땅으로 떨어졌다!'); } if (c.t.v.semi === 'sky') { c.t.v.semi = null; c.t.v.charging = null; } } });
fx('FailsIfTargetHasNoItem', { fail: c => !c.t.mon.item, before: async c => c.b.say(c.t.name + '의 ' + jI(itemName(c.t.mon.item)) + ' 덮쳐 왔다!') });

// --- 조건부 실패 ---
fx('FailsIfUserDamagedThisTurn', { preTurn: async (b, u) => b.say(jEun(u.name) + ' 집중력을 높이고 있다!'), fail: c => !!(c.u.v.lastDmg && c.u.v.lastDmg.turn === c.b.turnNo) , failText: c => jEun(c.u.name) + ' 집중이 흐트러져서 기술을 쓸 수 없었다!' });
fx('UsedAfterUserTakesPhysicalDamage', { preTurn: async (b, u) => { u.v.shellTrap = true; await b.say(jEun(u.name) + ' 등껍질함정을 설치했다!'); }, fail: c => !(c.u.v.lastDmg && c.u.v.lastDmg.turn === c.b.turnNo && c.u.v.lastDmg.cat === 0), failText: c => jEun(c.u.name) + '의 등껍질함정은 작동하지 않았다!' });
fx('BurnAttackerBeforeUserActs', { preTurn: async (b, u) => { u.v.beakBlast = true; await b.say(jEun(u.name) + ' 부리를 가열하기 시작했다!'); } });
fx('FailsIfTargetActed', { fail: c => { const a = c.b.acts && c.b.acts[c.tside]; return c.t.tt.acted || !a || a.type !== 'move' || !MOVES[a.move] || MOVES[a.move].c === 2; } });
fx('FlinchTargetFailsIfTargetNotUsingPriorityMove', { fail: c => { const a = c.b.acts && c.b.acts[c.tside]; return c.t.tt.acted || !a || a.type !== 'move' || !MOVES[a.move] || MOVES[a.move].c === 2 || c.b.movePriority(c.t, a.move) <= 0; } });
fx(['FailsIfNotUserFirstTurn', 'FlinchTargetFailsIfNotUserFirstTurn'], { fail: c => !c.first });
fx('FlinchTargetFailsIfUserNotAsleep', { fail: c => c.u.mon.status !== 'SLP' && c.b.ab(c.u) !== 'COMATOSE' });
fx('FailsIfUserHasUnusedMove', { fail: c => { const ms = c.u.mon.moves.filter(m => m.id !== c.id); return !ms.length || ms.some(m => !(c.u.v.usedMoves || {})[m.id]); } });
fx('FailsIfUserNotConsumedBerry', { fail: c => !c.u.mon._ateBerry });
fx('FailsUnlessTargetSharesTypeWithUser', { fail: c => !c.b.types(c.u).some(t => c.b.types(c.t).includes(t)) });
fx('HealUserByHalfOfDamageDoneIfTargetAsleep', { fail: c => c.t.mon.status !== 'SLP' && c.b.ab(c.t) !== 'COMATOSE' });
fx('UserLosesFireType', { fail: c => !c.b.types(c.u).includes('FIRE'), after: async c => { c.u.v.types = c.b.types(c.u).filter(t => t !== 'FIRE'); if (!c.u.v.types.length) c.u.v.types = ['TYPELESS']; await c.b.say(jEun(c.u.name) + ' 불꽃을 다 태워 버렸다!'); } });
fx('UserLosesElectricType', { fail: c => !c.b.types(c.u).includes('ELECTRIC'), after: async c => { c.u.v.types = c.b.types(c.u).filter(t => t !== 'ELECTRIC'); if (!c.u.v.types.length) c.u.v.types = ['TYPELESS']; await c.b.say(jEun(c.u.name) + ' 전기를 다 써 버렸다!'); } });
fx('CantSelectConsecutiveTurns', {});
fx('UserVulnerableUntilNextAction', { after: async c => { c.u.v.glaive = true; } });
fx('PursueSwitchingFoe', { power: c => c.pursuit ? c.md.p * 2 : c.md.p });
fx(['HigherPriorityInGrassyTerrain'], { prio: c => c.b.field.terrain === 'GRASSY' && c.b.grounded(c.u) ? 1 : 0 });

// --- 아이템 ---
fx('UserTakesTargetItem', { after: async c => { const u = c.u, t = c.t; if (c.subHit || u.mon.fainted || u.mon.item || !t.mon.item || c.b.itemLocked(t)) return; u.mon.item = t.mon.item; t.mon.item = null; c.b.itemMoved(u, t); await c.b.say(jEun(u.name) + ' ' + t.name + '에게서 ' + jEul(itemName(u.mon.item)) + ' 빼앗았다!'); } });
fx('RemoveTargetItem', { power: c => c.t.mon.item && !c.b.itemLocked(c.t) ? Math.floor(c.md.p * 1.5) : c.md.p, after: async c => { const t = c.t; if (c.subHit || !t.mon.item || c.b.itemLocked(t) || c.u.mon.fainted) return; const it = t.mon.item; t.mon.item = null; c.b.itemMoved(null, t); await c.b.say(jEun(c.u.name) + ' ' + t.name + '의 ' + jEul(itemName(it)) + ' 탁 쳐서 떨어뜨렸다!'); } });
fx('CorrodeTargetItem', { fail: c => !c.t.mon.item || c.b.itemLocked(c.t), status: async c => { const it = c.t.mon.item; c.t.mon.item = null; c.b.itemMoved(null, c.t); await c.b.say(jEun(c.u.name) + ' ' + c.t.name + '의 ' + jEul(itemName(it)) + ' 녹여 버렸다!'); return true; } });
fx('UserTargetSwapItems', { fail: c => (!c.u.mon.item && !c.t.mon.item) || c.b.itemLocked(c.u) || c.b.itemLocked(c.t), status: async c => { [c.u.mon.item, c.t.mon.item] = [c.t.mon.item, c.u.mon.item]; c.b.itemMoved(c.u, c.t); c.b.itemMoved(c.t, c.u); await c.b.say(jEun(c.u.name) + ' 서로의 도구를 바꿨다!'); if (c.u.mon.item) await c.b.say(jEun(c.u.name) + ' ' + jEul(itemName(c.u.mon.item)) + ' 손에 넣었다!'); return true; } });
fx('TargetTakesUserItem', { fail: c => !c.u.mon.item || !!c.t.mon.item || c.b.itemLocked(c.u), status: async c => { c.t.mon.item = c.u.mon.item; c.u.mon.item = null; c.b.itemMoved(c.t, c.u); await c.b.say(jEun(c.t.name) + ' ' + c.u.name + '에게서 ' + jEul(itemName(c.t.mon.item)) + ' 받았다!'); return true; } });
fx('UserConsumeTargetBerry', { after: async c => { const t = c.t, it = t.mon.item; if (c.subHit || c.u.mon.fainted || !it || !c.b.isBerry(it)) return; t.mon.item = null; c.b.itemMoved(null, t); await c.b.say(jEun(c.u.name) + ' ' + jEul(itemName(it)) + ' 빼앗아 먹었다!'); await c.b.eatBerry(c.u, it); } });
fx('DestroyTargetBerryOrGem', { after: async c => { const t = c.t, it = t.mon.item; if (c.subHit || !it || !(c.b.isBerry(it) || (ITEMS[it] && (ITEMS[it].fl || []).includes('TypeGem')))) return; t.mon.item = null; c.b.itemMoved(null, t); await c.b.say(t.name + '의 ' + jI(itemName(it)) + ' 타 버렸다!'); } });
fx('RestoreUserConsumedItem', { fail: c => !!c.u.mon.item || !c.u.mon._lostItem, status: async c => { c.u.mon.item = c.u.mon._lostItem; c.u.mon._lostItem = null; await c.b.say(jEun(c.u.name) + ' ' + jEul(itemName(c.u.mon.item)) + ' 주웠다!'); return true; } });
fx('UserConsumeBerryRaiseDefense2', { fail: c => !c.b.isBerry(c.u.mon.item), status: async c => { const it = c.u.mon.item; c.b.consumeItem(c.u); await c.b.say(jEun(c.u.name) + ' ' + jEul(itemName(it)) + ' 먹었다!'); await c.b.eatBerry(c.u, it); await c.b.changeStages(c.u, ['def'], 2); return true; } });
fx('AllBattlersConsumeBerry', { fail: c => ![c.b.p, c.b.f].some(x => x && c.b.isBerry(x.mon.item)), status: async c => { for (const x of [c.b.p, c.b.f]) if (x && !x.mon.fainted && c.b.isBerry(x.mon.item)) { const it = x.mon.item; c.b.consumeItem(x); await c.b.say(jEun(x.name) + ' ' + jEul(itemName(it)) + ' 먹었다!'); await c.b.eatBerry(x, it); } return true; } });
fx('StartTargetCannotUseItem', { fail: c => !!c.t.v.embargo, status: async c => { c.t.v.embargo = 5; await c.b.say(jEun(c.t.name) + ' 도구를 쓸 수 없게 되었다!'); return true; } });
fx('AddMoneyGainedFromBattle', { after: async c => { if (c.side === 'p') { c.b.payDay = (c.b.payDay || 0) + 5 * c.u.mon.level; await c.b.say('주변에 돈이 흩어졌다!'); } } });
fx('AddMoneyGainedFromBattleLowerUserSpAtk1', { after: async c => { if (c.side === 'p') { c.b.payDay = (c.b.payDay || 0) + 5 * c.u.mon.level; await c.b.say('주변에 돈이 흩어졌다!'); } } });
fx('DoubleMoneyGainedFromBattle', { status: async c => { if (c.side === 'p') c.b.happyHour = true; await c.b.say('모두 행복한 기분에 휩싸였다!'); return true; } });

// --- 회복 ---
const healFrac = fr => ({ status: async c => c.b.healMove(c.u, Math.ceil(c.u.mon.maxhp * fr(c))) });
fx('HealUserHalfOfTotalHP', healFrac(() => 1 / 2));
fx('HealUserDependingOnWeather', healFrac(c => { const w = c.b.weather && c.b.weather.type; return !w ? 1 / 2 : /SUN/.test(w) ? 2 / 3 : 1 / 4; }));
fx('HealUserDependingOnSandstorm', healFrac(c => c.b.weatherIs('SAND') ? 2 / 3 : 1 / 2));
fx('HealUserHalfOfTotalHPLoseFlyingTypeThisTurn', { status: async c => { const ok = await c.b.healMove(c.u, Math.ceil(c.u.mon.maxhp / 2)); if (ok) c.u.v.roost = true; return ok; } });
fx(['HealUserAndAlliesQuarterOfTotalHP', 'HealUserAndAlliesQuarterOfTotalHPCureStatus'], { status: async c => { let ok = false; if (c.u.mon.hp < c.u.mon.maxhp) ok = await c.b.healMove(c.u, Math.ceil(c.u.mon.maxhp / 4)); if (/CureStatus/.test(c.f) && c.u.mon.status) { c.u.mon.status = null; await c.b.say(c.u.name + '의 상태 이상이 나았다!'); ok = true; } return ok || null; } });
fx('HealUserFullyAndFallAsleep', { fail: c => c.u.mon.hp >= c.u.mon.maxhp || c.u.mon.status === 'SLP' || ['INSOMNIA', 'VITALSPIRIT', 'SWEETVEIL', 'COMATOSE', 'PURIFYINGSALT'].includes(c.b.ab(c.u)) || c.b.uproarOn() || (c.b.field.terrain === 'ELECTRIC' && c.b.grounded(c.u)) || (c.b.field.terrain === 'MISTY' && c.b.grounded(c.u)),
  status: async c => { if (c.u.v.healBlock) return c.b.healBlocked(c.u); c.u.mon.status = 'SLP'; c.u.mon.sleepTurns = 3; c.u.v.toxic = 0; await c.b.heal(c.u, c.u.mon.maxhp); await c.b.say(jEun(c.u.name) + ' 잠들어서 건강해졌다!'); return true; } });
fx('HealTargetHalfOfTotalHP', { status: async c => c.b.healMove(c.t, Math.ceil(c.t.mon.maxhp / 2)) });
fx('HealTargetDependingOnGrassyTerrain', { status: async c => c.b.healMove(c.t, Math.ceil(c.t.mon.maxhp * (c.b.field.terrain === 'GRASSY' ? 2 / 3 : 1 / 2))) });
fx('CureTargetStatusHealUserHalfOfTotalHP', { fail: c => !c.t.mon.status, status: async c => { c.t.mon.status = null; await c.b.say(c.t.name + '의 상태 이상이 나았다!'); await c.b.healMove(c.u, Math.ceil(c.u.mon.maxhp / 2)); return true; } });
fx('HealUserByTargetAttackLowerTargetAttack1', { fail: c => c.t.st.atk <= -6, status: async c => { const amt = Math.floor(c.b.statOf(c.t, 1) * stageMul(c.t.st.atk)); await c.b.changeStages(c.t, ['atk'], -1); await c.b.healMove(c.u, amt); return true; } });
fx('UserTargetAverageHP', { status: async c => { const avg = Math.floor((c.u.mon.hp + c.t.mon.hp) / 2); for (const x of [c.u, c.t]) { const d = avg - x.mon.hp; if (d > 0) await c.b.heal(x, d); else if (d < 0) await c.b.damage(x, -d); } await c.b.say('서로의 체력을 나눠 가졌다!'); return true; } });
fx('HealUserPositionNextTurn', { fail: c => !!c.b.sf[c.side].wish, status: async c => { c.b.sf[c.side].wish = { t: 2, amt: Math.floor(c.u.mon.maxhp / 2), name: c.u.name }; await c.b.say(jEun(c.u.name) + ' 소원을 빌었다!'); return true; } });
fx('StartHealUserEachTurn', { fail: c => !!c.u.v.aquaRing, status: async c => { c.u.v.aquaRing = true; await c.b.say(jEun(c.u.name) + ' 물의 베일을 둘렀다!'); return true; } });
fx('StartHealUserEachTurnTrapUserInBattle', { fail: c => !!c.u.v.ingrain, status: async c => { c.u.v.ingrain = true; await c.b.say(jEun(c.u.name) + ' 뿌리를 뻗었다!'); return true; } });
fx('HealUserDependingOnUserStockpile', { fail: c => !c.u.v.stock, status: async c => { const n = c.u.v.stock; const ok = await c.b.healMove(c.u, Math.floor(c.u.mon.maxhp * [0, 1 / 4, 1 / 2, 1][n])); await c.b.resetStockpile(c.u); return ok; } });
// 프레젠트: 40%로 위력 40, 30%로 80, 10%로 120, 20%로 상대 체력 1/4 회복
fx('RandomlyDamageOrHealTarget', { before: async c => { const r = rand(100); c.present = r < 40 ? 40 : r < 70 ? 80 : r < 80 ? 120 : 0; }, power: c => c.present || 40,
  skipDamage: async c => { if (c.present) return false; if (c.t.mon.hp >= c.t.mon.maxhp) await c.b.say(jEun(c.t.name) + ' 체력을 회복할 수 없다!'); else { await c.b.heal(c.t, Math.floor(c.t.mon.maxhp / 4)); await c.b.say(c.t.name + '의 체력이 회복되었다!'); } return true; } });
fx('HealAllyOrDamageFoe', {});   // 싱글에선 상대를 공격
fx('RevivePokemonHalfHP', { fail: c => !c.b.partyOf(c.side).some(m => m.fainted), status: async c => { const m = c.b.partyOf(c.side).find(m => m.fainted); m.hp = Math.floor(m.maxhp / 2); m.status = null; await c.b.say(jEun(m.name) + ' 기운을 되찾았다!'); return true; } });
fx('CureUserPartyStatus', { status: async c => { c.b.partyOf(c.side).forEach(m => { if (!m.fainted) m.status = null; }); await c.b.say('동료의 상태 이상이 나았다!'); return true; } });
fx('CureUserBurnPoisonParalysis', { fail: c => !['BRN', 'PSN', 'TOX', 'PAR'].includes(c.u.mon.status), status: async c => { c.u.mon.status = null; await c.b.say(c.u.name + '의 상태가 원래대로 돌아왔다!'); return true; } });
fx('CureTargetBurn', { after: async c => { if (c.t.mon.status === 'BRN' && !c.t.mon.fainted) { c.t.mon.status = null; await c.b.say(c.t.name + '의 화상이 나았다!'); } } });
fx('RaiseUserSpAtkSpDef1CureStatus', { after2: async c => { if (c.u.mon.status) { c.u.mon.status = null; await c.b.say(c.u.name + '의 상태 이상이 나았다!'); } } });
fx('GiveUserStatusToTarget', { fail: c => !c.u.mon.status || !!c.t.mon.status, status: async c => { const st = c.u.mon.status; const ok = await c.b.inflict(c.t, st, true); if (ok) { c.u.mon.status = null; await c.b.say(c.u.name + '의 상태 이상이 나았다!'); } return ok; } });

// --- 상태이상·혼란·헤롱헤롱 ---
fx('AttractTarget', { status: async c => c.b.inflict(c.t, 'ATTRACT', true) });
fx('SleepTargetIfUserDarkrai', { fail: c => !/^DARKRAI/.test(c.u.mon.species) });
fx('SleepTargetChangeUserMeloettaForm', {});
fx('SleepTargetNextTurn', { fail: c => !!c.t.mon.status || !!c.t.v.yawn || !!c.b.sf[c.tside].safeguard || ['INSOMNIA', 'VITALSPIRIT', 'COMATOSE'].includes(c.b.ab(c.t)), status: async c => { c.t.v.yawn = 2; await c.b.say(jEun(c.u.name) + ' ' + jEul(c.t.name) + ' 졸리게 만들었다!'); return true; } });
fx('DamageTargetSleepTargetNextTurn', { after: async c => { if (!c.t.mon.status && !c.t.v.yawn && chance(0.5)) { c.t.v.yawn = 2; await c.b.say(jEun(c.t.name) + ' 졸음이 쏟아지기 시작했다!'); } } });
fx('ParalyzeBurnOrFreezeTarget', { st: () => pick(['PAR', 'BRN', 'FRZ']) });
fx('PoisonParalyzeOrSleepTarget', { st: () => pick(['PSN', 'PAR', 'SLP']) });
fx(['BurnFlinchTarget', 'ParalyzeFlinchTarget', 'FreezeFlinchTarget'], { after: async c => { if (c.t.mon.fainted || c.subHit) return; const st = { BurnFlinchTarget: 'BRN', ParalyzeFlinchTarget: 'PAR', FreezeFlinchTarget: 'FRZ' }[c.f]; const ch = c.b.effectChance(c, 0.1); if (chance(ch)) await c.b.inflict(c.t, st); if (chance(ch) && c.b.movedFirst(c.u)) c.t.v.flinch = true; }, noGeneric: true });
fx('BadPoisonTarget', { alwaysHit: c => c.md.c === 2 && c.b.types(c.u).includes('POISON') });
fx('ParalyzeTargetIfNotTypeImmune', {});
fx(['ParalyzeTargetAlwaysHitsInRainHitsTargetInSky', 'ConfuseTargetAlwaysHitsInRainHitsTargetInSky'], { acc: c => c.b.weatherIs('RAIN') ? Infinity : c.b.weatherIs('SUN') ? 50 : c.md.a });
fx(['FreezeTargetAlwaysHitsInHail'], { acc: c => c.b.isHail() ? Infinity : c.md.a });
fx(['LowerTargetSpeed1AlwaysHitsInRain', 'ParalyzeTargetAlwaysHitsInRain', 'BurnTargetAlwaysHitsInRain'], { acc: c => c.b.weatherIs('RAIN') ? Infinity : c.md.a });
fx(['BurnTargetIfTargetStatsRaisedThisTurn'], { stIf: c => !!c.t.tt.statUp, st: () => 'BRN' });
fx(['ConfuseTargetIfTargetStatsRaisedThisTurn'], { stIf: c => !!c.t.tt.statUp, st: () => 'CONFUSE' });
fx('RaiseTargetAttack2ConfuseTarget', { status: async c => { const a = await c.b.changeStages(c.t, ['atk'], 2); const b2 = await c.b.inflict(c.t, 'CONFUSE', true); return a || b2; } });
fx('RaiseTargetSpAtk1ConfuseTarget', { status: async c => { const a = await c.b.changeStages(c.t, ['spa'], 1); const b2 = await c.b.inflict(c.t, 'CONFUSE', true); return a || b2; } });
fx('PoisonTargetLowerTargetSpeed1', { status: async c => { const a = await c.b.inflict(c.t, 'PSN', true); const s = await c.b.changeStages(c.t, ['spe'], -1); return a || s; } });
fx('LowerPoisonedTargetAtkSpAtkSpd1', { fail: c => !/PSN|TOX/.test(c.t.mon.status || ''), status: async c => c.b.changeStages(c.t, ['atk', 'spa', 'spe'], -1) });
fx('StartDamageTargetEachTurnIfTargetAsleep', { fail: c => c.t.mon.status !== 'SLP' || !!c.t.v.nightmare, status: async c => { c.t.v.nightmare = true; await c.b.say(jEun(c.t.name) + ' 악몽을 꾸기 시작했다!'); return true; } });
fx('CurseTargetOrLowerUserSpd1RaiseUserAtkDef1', { status: async c => { const b = c.b; if (!b.types(c.u).includes('GHOST')) { await b.changeStages(c.u, ['spe'], -1); await b.changeStages(c.u, ['atk', 'def'], 1); return true; } if (c.t.v.cursed) return false; await b.damage(c.u, Math.floor(c.u.mon.maxhp / 2)); c.t.v.cursed = true; await b.say(jEun(c.u.name) + ' 자신의 체력을 깎아서 ' + c.t.name + '에게 저주를 걸었다!'); return true; } });
fx('StartSaltCureTarget', { after: async c => { if (!c.t.mon.fainted && !c.subHit && !c.t.v.saltCure) { c.t.v.saltCure = true; await c.b.say(jEun(c.t.name) + ' 소금에 절여졌다!'); } } });
fx('LowerTargetSpeedOverTime', { after: async c => { if (!c.t.mon.fainted && !c.subHit && !c.t.v.syrup) { c.t.v.syrup = 3; await c.b.say(jEun(c.t.name) + ' 물엿을 뒤집어썼다!'); } } });
fx('StartPerishCountsForAllBattlers', { status: async c => { let any = false; for (const x of [c.b.p, c.b.f]) if (x && !x.mon.fainted && !x.v.perish && c.b.ab(x) !== 'SOUNDPROOF') { x.v.perish = 4; any = true; } if (any) await c.b.say('멸망의노래를 들은 포켓몬은 3턴 후에 쓰러진다!'); return any; } });
fx('AttackerFaintsIfUserFaints', { fail: c => c.prevMove === c.id && !c.prevFailed, status: async c => { c.u.v.destiny = true; await c.b.say(jEun(c.u.name) + ' 상대를 길동무로 삼으려 하고 있다!'); return true; } });
fx('SetAttackerMovePPTo0IfUserFaints', { status: async c => { c.u.v.grudge = true; await c.b.say(jEun(c.u.name) + ' 상대에게 원한을 품으려 하고 있다!'); return true; } });

// --- 묶기·교체 방해 ---
fx('BindTarget', {});
fx(['TrapTargetInBattle', 'TrapTargetInBattleMainEffect'], { fail: c => c.md.c === 2 && c.b.trappedBy(c.t), status: async c => c.b.trap(c.t, c.u), after: async c => { if (!c.t.mon.fainted && !c.subHit && !c.u.mon.fainted) await c.b.trap(c.t, c.u); } });
fx('TrapUserAndTargetInBattle', { after: async c => { if (!c.t.mon.fainted && !c.u.mon.fainted && !c.subHit) { c.t.v.trapped = c.u; c.u.v.trapped = c.t; await c.b.say('서로 도망칠 수 없게 되었다!'); } } });
fx('TrapTargetInBattleLowerTargetDefSpDef1EachTurn', { fail: c => !!c.t.v.octolock, status: async c => { c.t.v.octolock = c.u; c.t.v.trapped = c.u; await c.b.say(jEun(c.t.name) + ' 문어두기 때문에 도망칠 수 없게 되었다!'); return true; } });
fx('RaiseUserMainStats1TrapUserInBattle', { fail: c => !!c.u.v.noRetreat, status: async c => { await c.b.changeStages(c.u, STAT_KEYS5, 1); c.u.v.noRetreat = true; await c.b.say(jEun(c.u.name) + ' 배수진을 쳐서 도망칠 수 없게 되었다!'); return true; } });

// --- 기술 봉인 ---
fx('DisableTargetLastMoveUsed', { fail: c => !c.t.v.lastMove || c.t.v.lastMove === 'STRUGGLE' || !!c.t.v.disabled, status: async c => { c.t.v.disabled = c.t.v.lastMove; c.t.v.disabledT = 4; await c.b.say(c.t.name + '의 ' + jEul(moveName(c.t.v.lastMove)) + ' 사슬묶기했다!'); return true; } });
fx('DisableTargetStatusMoves', { fail: c => !!c.t.v.taunt || ['OBLIVIOUS', 'AROMAVEIL'].includes(c.b.ab(c.t)), status: async c => { c.t.v.taunt = c.t.tt.acted ? 3 : 4; await c.b.say(jEun(c.t.name) + ' 도발에 넘어가 버렸다!'); return true; } });
fx('DisableTargetUsingDifferentMove', { fail: c => !c.t.v.lastMove || !!c.t.v.encore || ['ENCORE', 'STRUGGLE', 'TRANSFORM', 'MIMIC', 'SKETCH', 'SLEEPTALK', 'METRONOME', 'ASSIST', 'COPYCAT', 'MIRRORMOVE', 'MEFIRST', 'INSTRUCT'].includes(c.t.v.lastMove) || !c.t.mon.moves.some(m => m.id === c.t.v.lastMove && m.pp > 0),
  status: async c => { c.t.v.encore = { id: c.t.v.lastMove, t: 3 }; await c.b.say(jEun(c.t.name) + ' 앙코르를 받았다!'); return true; } });
fx('DisableTargetUsingSameMoveConsecutively', { fail: c => !!c.t.v.torment, status: async c => { c.t.v.torment = true; await c.b.say(jEun(c.t.name) + ' 트집을 잡혔다!'); return true; } });
fx('DisableTargetMovesKnownByUser', { fail: c => !!c.u.v.imprison, status: async c => { c.u.v.imprison = true; await c.b.say(jEun(c.u.name) + ' 상대의 기술을 봉인했다!'); return true; } });
fx('DisableTargetHealingMoves', { fail: c => !!c.t.v.healBlock, status: async c => { c.t.v.healBlock = 5; await c.b.say(jEun(c.t.name) + ' 회복을 봉인당했다!'); return true; } });
fx('DisableTargetHealingMoves2Turns', { after: async c => { if (!c.t.mon.fainted && !c.subHit && !c.t.v.healBlock) { c.t.v.healBlock = 2; await c.b.say(jEun(c.t.name) + ' 회복을 봉인당했다!'); } } });
fx('DisableTargetSoundMoves', { after: async c => { if (!c.t.mon.fainted && !c.subHit) c.t.v.throatChop = 2; } });
fx('LowerPPOfTargetLastMoveBy4', { fail: c => !c.t.v.lastMove || !c.t.mon.moves.some(m => m.id === c.t.v.lastMove && m.pp > 0), status: async c => c.b.reducePP(c.t, 4) });
fx('LowerPPOfTargetLastMoveBy3', { after: async c => { if (!c.t.mon.fainted) await c.b.reducePP(c.t, 3); } });
fx('LowerPPOfTargetSideLastMoveBy2', { after: async c => { if (!c.t.mon.fainted) await c.b.reducePP(c.t, 2); } });
fx('NegateTargetAbility', { fail: c => !!c.t.v.abilNull || ['MULTITYPE', 'STANCECHANGE', 'SCHOOLING', 'COMATOSE', 'SHIELDSDOWN', 'DISGUISE', 'RKSSYSTEM', 'BATTLEBOND', 'POWERCONSTRUCT', 'ICEFACE', 'ZEROTOHERO', 'COMMANDER'].includes(c.b.ab(c.t)), status: async c => { c.t.v.abilNull = true; await c.b.say(c.t.name + '의 특성이 효과를 잃었다!'); return true; } });
fx('NegateTargetAbilityIfTargetActed', { after: async c => { if (c.t.tt.acted && !c.t.mon.fainted && !c.subHit && !c.t.v.abilNull) { c.t.v.abilNull = true; await c.b.say(c.t.name + '의 특성이 효과를 잃었다!'); } } });

// --- 특성 바꾸기 ---
const setAbil = (who, getAb) => ({ fail: c => { const a = getAb(c); return !a || c.b.ab(c[who]) === a || ['MULTITYPE', 'STANCECHANGE', 'SCHOOLING', 'COMATOSE', 'SHIELDSDOWN', 'DISGUISE', 'RKSSYSTEM', 'BATTLEBOND', 'POWERCONSTRUCT', 'ICEFACE', 'ZEROTOHERO', 'TRUANT'].includes(c.b.ab(c[who])); },
  status: async c => { const a = getAb(c); c[who].v.abil = a; c[who].v.abilNull = false; await c.b.say(jEun(c[who].name) + ' ' + jI(abilityName(a)) + ' 되었다!'); return true; } });
fx('SetTargetAbilityToInsomnia', setAbil('t', () => 'INSOMNIA'));
fx('SetTargetAbilityToSimple', setAbil('t', () => 'SIMPLE'));
fx('SetTargetAbilityToUserAbility', setAbil('t', c => c.b.ab(c.u)));
fx('SetUserAbilityToTargetAbility', setAbil('u', c => c.b.ab(c.t)));
fx('SetUserAlliesAbilityToTargetAbility', setAbil('u', c => c.b.ab(c.t)));
fx('UserTargetSwapAbilities', { fail: c => !c.b.ab(c.u) || !c.b.ab(c.t) || ['WONDERGUARD', 'MULTITYPE', 'STANCECHANGE', 'ILLUSION'].includes(c.b.ab(c.t)), status: async c => { const a = c.b.ab(c.u), b2 = c.b.ab(c.t); c.u.v.abil = b2; c.t.v.abil = a; await c.b.say(jEun(c.u.name) + ' 서로의 특성을 바꿨다!'); return true; } });

// --- 타입 바꾸기 ---
const setTypes = (who, getT, msg) => ({ fail: c => { const t = getT(c); return !t || (c.b.types(c[who]).length === t.length && t.every(x => c.b.types(c[who]).includes(x))) || c[who].mon.teraOn; }, status: async c => { c[who].v.types = getT(c).slice(); c[who].v.addType = null; await c.b.say(jEun(c[who].name) + ' ' + c[who].v.types.map(typeName).join('·') + ' 타입이 되었다!'); return true; } });
fx('SetTargetTypesToWater', setTypes('t', () => ['WATER']));
fx('SetTargetTypesToPsychic', setTypes('t', () => ['PSYCHIC']));
fx('SetUserTypesToTargetTypes', setTypes('u', c => c.b.types(c.t).slice()));
fx('SetUserTypesBasedOnEnvironment', setTypes('u', c => [c.b.field.terrain ? TERRAIN_TYPE[c.b.field.terrain] : ENV_TYPE[battleEnv(c.b.bg)]]));
fx('SetUserTypesToUserMoveType', setTypes('u', c => { const m = c.u.mon.moves.map(x => MOVES[x.id]).find(md => md && !c.b.types(c.u).includes(md.t)); return m ? [m.t] : null; }));
fx('SetUserTypesToResistLastAttack', setTypes('u', c => { const lm = c.t.v.lastMove && MOVES[c.t.v.lastMove]; if (!lm) return null; const ok = Object.keys(TYPES).filter(k => TYPES[k] && typeEffect(lm.t, [k]) < 1 && !c.b.types(c.u).includes(k)); return ok.length ? [pick(ok)] : null; }));
const addType = t => ({ fail: c => c.b.types(c.t).includes(t), status: async c => { c.t.v.addType = t; await c.b.say(c.t.name + '에게 ' + typeName(t) + ' 타입이 추가되었다!'); return true; } });
fx('AddGhostTypeToTarget', addType('GHOST'));
fx('AddGrassTypeToTarget', addType('GRASS'));

// --- 능력 변화 특수 ---
fx('MaxUserAttackLoseHalfOfTotalHP', { fail: c => c.u.mon.hp <= Math.floor(c.u.mon.maxhp / 2) || c.u.st.atk >= 6, status: async c => { await c.b.damage(c.u, Math.floor(c.u.mon.maxhp / 2)); c.u.st.atk = 6; c.u.tt.statUp = true; await c.b.say(jEun(c.u.name) + ' 체력을 깎아서 공격을 최대로 올렸다!'); return true; } });
fx('RaiseUserAtkSpAtk1Or2InSun', { status: async c => c.b.changeStages(c.u, ['atk', 'spa'], c.b.weatherIs('SUN') ? 2 : 1) });
fx('RaiseUserDefense1CurlUpUser', { status: async c => { c.u.v.curl = true; return c.b.changeStages(c.u, ['def'], 1); } });
fx('RaiseUserEvasion2MinimizeUser', { status: async c => { c.u.v.minimized = true; return c.b.changeStages(c.u, ['eva'], 2); } });
fx('RaiseUserSpeed2LowerUserWeight', { status: async c => { const ok = await c.b.changeStages(c.u, ['spe'], 2); if (ok) { c.u.v.weightLoss = (c.u.v.weightLoss || 0) + 1000; await c.b.say(jEun(c.u.name) + ' 몸이 가벼워졌다!'); } return ok; } });
fx('RaiseUserSpDef1PowerUpElectricMove', { status: async c => { c.u.v.charge = 2; await c.b.say(jEun(c.u.name) + ' 충전했다!'); await c.b.changeStages(c.u, ['spd'], 1); return true; } });
fx('UserAddStockpileRaiseDefSpDef1', { fail: c => (c.u.v.stock || 0) >= 3, status: async c => { c.u.v.stock = (c.u.v.stock || 0) + 1; await c.b.say(jEun(c.u.name) + ' ' + c.u.v.stock + '개 비축했다!'); await c.b.changeStages(c.u, ['def', 'spd'], 1); return true; } });
fx('RaiseTargetRandomStat2', { status: async c => { const ks = STAGE_KEYS.filter(k => c.t.st[k] < 6); if (!ks.length) return false; return c.b.changeStages(c.t, [pick(ks)], 2); } });
fx('RaiseUserCriticalHitRate2', { fail: c => !!c.u.v.focus, status: async c => { c.u.v.focus = true; await c.b.say(jEun(c.u.name) + ' 기합이 들어갔다!'); return true; } });
fx('EnsureNextCriticalHit', { status: async c => { c.u.v.laser = 2; await c.b.say(jEun(c.u.name) + ' 정신을 집중했다!'); return true; } });
fx('EnsureNextMoveAlwaysHits', { status: async c => { c.u.v.lockOn = 2; await c.b.say(jEun(c.u.name) + ' ' + jEul(c.t.name) + ' 겨냥했다!'); return true; } });
fx(['StartNegateTargetEvasionStatStageAndGhostImmunity'], { status: async c => { c.t.v.foresight = true; await c.b.say(jEun(c.u.name) + ' ' + c.t.name + '의 정체를 꿰뚫어 보았다!'); return true; } });
fx('StartNegateTargetEvasionStatStageAndDarkImmunity', { status: async c => { c.t.v.miracleEye = true; await c.b.say(jEun(c.u.name) + ' ' + c.t.name + '의 정체를 꿰뚫어 보았다!'); return true; } });
fx('StartUserAirborne', { fail: c => !!c.u.v.magnetRise || !!c.u.v.ingrain || !!c.u.v.smacked || c.b.field.gravity > 0, status: async c => { c.u.v.magnetRise = 5; await c.b.say(jEun(c.u.name) + ' 전자력으로 떠올랐다!'); return true; } });
fx('StartTargetAirborneAndAlwaysHitByMoves', { fail: c => !!c.t.v.telekinesis || !!c.t.v.ingrain || !!c.t.v.smacked || c.b.field.gravity > 0 || /^(DIGLETT|DUGTRIO|SANDYGAST|PALOSSAND)/.test(c.t.mon.species), status: async c => { c.t.v.telekinesis = 3; await c.b.say(jEun(c.t.name) + ' 공중에 떠올랐다!'); return true; } });
fx('UserCopyTargetStatStages', { status: async c => { STAGE_KEYS.forEach(k => c.u.st[k] = c.t.st[k]); c.u.v.focus = c.t.v.focus; await c.b.say(jEun(c.u.name) + ' ' + c.t.name + '의 능력 변화를 복사했다!'); return true; } });
fx('UserTargetSwapStatStages', { status: async c => { [c.u.st, c.t.st] = [c.t.st, c.u.st]; await c.b.say(jEun(c.u.name) + ' 상대와 능력 변화를 바꿨다!'); return true; } });
fx('UserTargetSwapAtkSpAtkStages', { status: async c => { for (const k of ['atk', 'spa']) [c.u.st[k], c.t.st[k]] = [c.t.st[k], c.u.st[k]]; await c.b.say(jEun(c.u.name) + ' 상대와 공격·특수공격의 능력 변화를 바꿨다!'); return true; } });
fx('UserTargetSwapDefSpDefStages', { status: async c => { for (const k of ['def', 'spd']) [c.u.st[k], c.t.st[k]] = [c.t.st[k], c.u.st[k]]; await c.b.say(jEun(c.u.name) + ' 상대와 방어·특수방어의 능력 변화를 바꿨다!'); return true; } });
fx('UserTargetSwapBaseSpeed', { status: async c => { const a = c.b.statOf(c.u, 5), b2 = c.b.statOf(c.t, 5); c.b.setStatOv(c.u, 5, b2); c.b.setStatOv(c.t, 5, a); await c.b.say(jEun(c.u.name) + ' 상대와 스피드를 바꿨다!'); return true; } });
fx('UserTargetAverageBaseAtkSpAtk', { status: async c => { for (const i of [1, 3]) { const avg = Math.floor((c.b.statOf(c.u, i) + c.b.statOf(c.t, i)) / 2); c.b.setStatOv(c.u, i, avg); c.b.setStatOv(c.t, i, avg); } await c.b.say(jEun(c.u.name) + ' 상대와 파워를 나눠 가졌다!'); return true; } });
fx('UserTargetAverageBaseDefSpDef', { status: async c => { for (const i of [2, 4]) { const avg = Math.floor((c.b.statOf(c.u, i) + c.b.statOf(c.t, i)) / 2); c.b.setStatOv(c.u, i, avg); c.b.setStatOv(c.t, i, avg); } await c.b.say(jEun(c.u.name) + ' 상대와 가드를 나눠 가졌다!'); return true; } });
fx('UserSwapBaseAtkDef', { status: async c => { const a = c.b.statOf(c.u, 1), d = c.b.statOf(c.u, 2); c.b.setStatOv(c.u, 1, d); c.b.setStatOv(c.u, 2, a); await c.b.say(jEun(c.u.name) + ' 공격과 방어를 바꿨다!'); return true; } });
fx('InvertTargetStatStages', { fail: c => STAGE_KEYS.every(k => !c.t.st[k]), status: async c => { STAGE_KEYS.forEach(k => c.t.st[k] = -c.t.st[k]); await c.b.say(c.t.name + '의 능력 변화가 뒤집혔다!'); return true; } });
fx('ResetTargetStatStages', { after: async c => { if (!c.t.mon.fainted && !c.subHit && STAGE_KEYS.some(k => c.t.st[k])) { STAGE_KEYS.forEach(k => c.t.st[k] = 0); await c.b.say(c.t.name + '의 능력 변화가 원래대로 돌아왔다!'); } } });
fx('ResetAllBattlersStatStages', { status: async c => { for (const x of [c.b.p, c.b.f]) if (x) STAGE_KEYS.forEach(k => x.st[k] = 0); await c.b.say('모든 능력 변화가 원래대로 돌아왔다!'); return true; } });
fx('UserStealTargetPositiveStatStages', { before: async c => { const ks = STAGE_KEYS.filter(k => c.t.st[k] > 0); if (!ks.length) return; await c.b.say(jEun(c.u.name) + ' 상대의 능력 변화를 빼앗았다!'); for (const k of ks) { c.u.st[k] = clamp(c.u.st[k] + c.t.st[k], -6, 6); c.t.st[k] = 0; } }, bypassSub: true });
fx('RaiseTargetAtkLowerTargetDef2', { status: async c => { const a = await c.b.changeStages(c.t, ['atk'], 2); const d = await c.b.changeStages(c.t, ['def'], -2); return a || d; } });
fx('LowerTargetAttack1BypassSubstitute', { bypassSub: true });
// 같은 편 대상 기술 (싱글에선 실패)
fx(['PowerUpAllyMove', 'RedirectAllMovesToUser', 'RedirectAllMovesToTarget', 'UserSwapsPositionsWithAlly', 'DoesNothingFailsIfNoAlly', 'RaiseAlliesAtkDef1', 'RaiseAlliesCriticalHitRate1DragonTypes2', 'RaiseTargetSpDef1'], { fail: c => c.md.c === 2 });
fx(['TargetActsNext', 'TargetActsLast'], { fail: c => c.t.tt.acted, status: async c => { await c.b.say(c.f === 'TargetActsNext' ? jEun(c.t.name) + ' 상대의 호의를 받아들였다!' : jI(c.t.name) + ' 순서가 뒤로 미뤄졌다!'); return true; } });
fx('RaiseTargetAttack1', { status: async c => c.b.changeStages(c.u, ['atk'], 1) });   // 멀리짖음: 사용자(와 같은 편)
fx('RaiseTargetAtkSpAtk2', { status: async c => { const a = await c.b.changeStages(c.t, ['atk'], 2); const s = await c.b.changeStages(c.t, ['spa'], 2); return a || s; } });
fx('RaiseGrassBattlersDef1', { status: async c => { let ok = false; for (const x of [c.b.p, c.b.f]) if (x && !x.mon.fainted && c.b.types(x).includes('GRASS')) ok = (await c.b.changeStages(x, ['def'], 1)) || ok; return ok; } });
fx('RaiseGroundedGrassBattlersAtkSpAtk1', { status: async c => { let ok = false; for (const x of [c.b.p, c.b.f]) if (x && !x.mon.fainted && c.b.types(x).includes('GRASS') && c.b.grounded(x)) ok = (await c.b.changeStages(x, ['atk', 'spa'], 1)) || ok; return ok; } });
fx(['RaisePlusMinusUserAndAlliesDefSpDef1', 'RaisePlusMinusUserAndAlliesAtkSpAtk1'], { fail: c => !['PLUS', 'MINUS'].includes(c.b.ab(c.u)), status: async c => c.b.changeStages(c.u, /DefSpDef/.test(c.f) ? ['def', 'spd'] : ['atk', 'spa'], 1) });
fx('RaiseUserStat1Commander', {});
fx('UserSideCriticalBoost1', { after: async c => { c.u.v.focus = true; } });

// --- 기술을 불러 쓰는 기술 ---
// 손가락흔들기: Z기술·다이맥스 기술·부르기 금지 기술을 뺀 모든 기술 중 하나
let METRONOME_POOL = null;
fx('UseRandomMove', { status: async c => {
  if (!METRONOME_POOL) { const z = new Set(Object.values(ITEMS).filter(it => (it.fl || []).includes('ZCrystal')).map(it => it.mv)); METRONOME_POOL = Object.keys(MOVES).filter(k => !NO_CALL.includes(k) && !/^G?MAX/.test(k) && !z.has(k) && MOVES[k].f !== 'MaxMove'); }
  return c.b.callMove(c, pick(METRONOME_POOL));
} });
fx('UseRandomUserMoveIfAsleep', { fail: c => c.u.mon.status !== 'SLP' && c.b.ab(c.u) !== 'COMATOSE', status: async c => { const ms = c.u.mon.moves.map(m => m.id).filter(id => !NO_SLEEPTALK.includes(id) && !(MOVE_FX[(MOVES[id] || {}).f] || {}).charge); if (!ms.length) return false; return c.b.callMove(c, pick(ms)); } });
fx('UseRandomMoveFromUserParty', { status: async c => { const ms = []; c.b.partyOf(c.side).forEach(m => { if (m !== c.u.mon) m.moves.forEach(x => { if (!NO_CALL.includes(x.id) && !(MOVE_FX[(MOVES[x.id] || {}).f] || {}).charge) ms.push(x.id); }); }); if (!ms.length) return false; return c.b.callMove(c, pick(ms)); } });
fx('UseLastMoveUsed', { fail: c => !c.b.lastMoveUsed || NO_CALL.includes(c.b.lastMoveUsed), status: async c => c.b.callMove(c, c.b.lastMoveUsed) });
fx('UseLastMoveUsedByTarget', { fail: c => !c.t.v.lastMove || NO_CALL.includes(c.t.v.lastMove) || isSelfTarget(MOVES[c.t.v.lastMove] || {}), status: async c => c.b.callMove(c, c.t.v.lastMove) });
fx('UseMoveTargetIsAboutToUse', { fail: c => { const a = c.b.acts && c.b.acts[c.tside]; return c.t.tt.acted || !a || a.type !== 'move' || !MOVES[a.move] || MOVES[a.move].c === 2 || NO_CALL.includes(a.move); }, status: async c => { c.b._meFirst = true; try { return await c.b.callMove(c, c.b.acts[c.tside].move); } finally { c.b._meFirst = false; } } });
fx('UseMoveDependingOnEnvironment', { status: async c => { const t = c.b.field.terrain; const id = t ? { ELECTRIC: 'THUNDERBOLT', GRASSY: 'ENERGYBALL', MISTY: 'MOONBLAST', PSYCHIC: 'PSYCHIC' }[t] : ENV_MOVE[battleEnv(c.b.bg)]; await c.b.say('자연의힘은 ' + jI(moveName(id)) + ' 되었다!'); return c.b.callMove(c, id, true); } });
fx('EffectDependsOnEnvironment', { after: async c => { if (c.t.mon.fainted || c.subHit || !chance(c.b.effectChance(c, 0.3))) return; const e = c.b.field.terrain ? { ELECTRIC: ['st', 'PAR'], GRASSY: ['st', 'SLP'], MISTY: ['stat', 'spa'], PSYCHIC: ['stat', 'spe'] }[c.b.field.terrain] : ENV_SECRET[battleEnv(c.b.bg)]; if (e[0] === 'st') { if (e[1] === 'FLINCH') { if (c.b.movedFirst(c.u)) c.t.v.flinch = true; } else await c.b.inflict(c.t, e[1]); } else await c.b.changeStages(c.t, [e[1]], -1, true); }, noGeneric: true });
fx('TargetUsesItsLastUsedMoveAgain', { fail: c => !c.t.v.lastMove || NO_CALL.includes(c.t.v.lastMove) || !!(MOVE_FX[(MOVES[c.t.v.lastMove] || {}).f] || {}).charge || !c.t.mon.moves.some(m => m.id === c.t.v.lastMove && m.pp > 0), status: async c => { await c.b.say(jEun(c.t.name) + ' 지시에 따라 기술을 한 번 더 썼다!'); const m = c.t.mon.moves.find(x => x.id === c.t.v.lastMove); if (m) m.pp--; await c.b.useMove(c.t, c.u, c.t.v.lastMove, null, { called: true }); return true; } });
fx('ReplaceMoveThisBattleWithTargetLastMoveUsed', { fail: c => !c.t.v.lastMove || c.u.mon.knows(c.t.v.lastMove) || ['MIMIC', 'SKETCH', 'TRANSFORM', 'STRUGGLE', 'METRONOME'].includes(c.t.v.lastMove) || !!c.u.v.tf, status: async c => { const mv = c.u.mon.moves, i = mv.findIndex(m => m.id === c.id); if (i < 0) return false; if (!c.u.v.origMoves) c.u.v.origMoves = mv.map(m => ({ ...m })); mv[i] = { id: c.t.v.lastMove, pp: 5, max: 5 }; await c.b.say(jEun(c.u.name) + ' ' + jEul(moveName(c.t.v.lastMove)) + ' 배웠다!'); return true; } });
fx('ReplaceMoveWithTargetLastMoveUsed', { fail: c => !c.t.v.lastMove || c.u.mon.knows(c.t.v.lastMove) || ['SKETCH', 'STRUGGLE', 'CHATTER'].includes(c.t.v.lastMove) || !!c.u.v.tf, status: async c => { const mv = c.u.mon.moves, i = mv.findIndex(m => m.id === c.id); if (i < 0) return false; const md = MOVES[c.t.v.lastMove]; mv[i] = { id: c.t.v.lastMove, pp: md.pp, max: md.pp }; if (c.u.v.origMoves) c.u.v.origMoves[i] = { ...mv[i] }; await c.b.say(jEun(c.u.name) + ' ' + jEul(moveName(c.t.v.lastMove)) + ' 스케치했다!'); return true; } });
fx('TransformUserIntoTarget', { fail: c => !!c.u.v.tf || !!c.t.v.tf || !!c.t.v.sub || c.t.v.semi, status: async c => c.b.transform(c.u, c.t) });
fx('StealAndUseBeneficialStatusMove', { status: async c => { c.u.v.snatch = c.b.turnNo; await c.b.say(jEun(c.u.name) + ' 상대의 움직임을 기다리고 있다!'); return true; } });
fx('BounceBackProblemCausingStatusMoves', { status: async c => { c.u.v.magicCoat = c.b.turnNo; await c.b.say(jEun(c.u.name) + ' 매직코트로 몸을 감쌌다!'); return true; } });
fx('TargetNextFireMoveDamagesTarget', { status: async c => { c.t.v.powder = c.b.turnNo; await c.b.say(c.t.name + '에게 분진을 뿌렸다!'); return true; } });
fx('LowerTargetSpeed1MakeTargetWeakerToFire', { status: async c => { const s = await c.b.changeStages(c.t, ['spe'], -1); if (!c.t.v.tarShot && !c.t.mon.teraOn) { c.t.v.tarShot = true; await c.b.say(jEun(c.t.name) + ' 불꽃에 약해졌다!'); return true; } return s; } });
fx('StartRaiseUserAtk1WhenDamaged', { after: async c => { c.u.v.rage = true; } });

// --- 묶여서 계속 쓰는 기술 ---
fx('MultiTurnAttackConfuseUserAtEnd', { lockStart: c => ({ t: 1 + rand(2), confuse: true }) });
// 구르기·아이스볼: 5턴 동안 맞힐 때마다 위력 2배 (웅크리기를 썼으면 처음부터 2배)
fx('MultiTurnAttackPowersUpEachTurn', { lockStart: c => ({ t: 4, rollout: true }), power: c => c.md.p * Math.pow(2, c.lockN + (c.u.v.curl ? 1 : 0)) });
fx('MultiTurnAttackPreventSleeping', { lockStart: c => ({ t: 2, uproar: true }), before: async c => { if (!c.u.v.lock) await c.b.say(jEun(c.u.name) + ' 소란을 피우기 시작했다!'); for (const x of [c.b.p, c.b.f]) if (x && x.mon.status === 'SLP' && c.b.ab(x) !== 'SOUNDPROOF') { x.mon.status = null; await c.b.say(jEun(x.name) + ' 소란 때문에 눈을 떴다!'); } } });
// 참기는 데이터상 물리 기술이라 데미지 단계에서 가로채서 처리
fx('MultiTurnAttackBideThenReturnDoubleDamage', { skipDamage: async c => { if (await c.b.bide(c) === false) await c.b.say(failMsg); return true; } });
// --- 반격·미래 공격 ---
fx('CounterPhysicalDamage', { counter: 0 });
fx('CounterSpecialDamage', { counter: 1 });
fx('CounterDamagePlusHalf', { counter: 2 });
fx('AttackTwoTurnsLater', { status2: true });
// --- 교체 기술 ---
fx('SwitchOutUserDamagingMove', { pivot: true });
fx('SwitchOutUserStatusMove', { status: async c => c.b.teleport(c) });
fx('SwitchOutUserPassOnEffects', { fail: c => !c.b.benchOf(c.side).length, status: async c => c.b.pivot(c.u, { baton: true }) });
fx('UserMakeSubstituteSwitchOut', { fail: c => !c.b.benchOf(c.side).length || c.u.mon.hp <= Math.floor(c.u.mon.maxhp / 2) || !!c.u.v.sub, status: async c => { const cost = Math.ceil(c.u.mon.maxhp / 2); await c.b.damage(c.u, cost); await c.b.say(jEun(c.u.name) + ' 꼬리를 잘라 대타로 삼았다!'); return c.b.pivot(c.u, { sub: Math.floor(c.u.mon.maxhp / 4) }); } });
fx('LowerTargetAtkSpAtk1SwitchOutUser', { status: async c => { const ok = await c.b.changeStages(c.t, ['atk', 'spa'], -1); if (ok || (c.t.st.atk <= -6 && c.t.st.spa <= -6) === false) await c.b.pivot(c.u); return ok; } });
fx('SwitchOutUserStartHailWeather', { status: async c => { if (!c.b.weatherIs('SNOW')) await c.b.setWeather('SNOW', 5); await c.b.pivot(c.u); return true; } });
fx('SwitchOutTargetStatusMove', { fail: c => !!c.t.v.ingrain || c.t.dyna > 0, status: async c => { await c.b.forceSwitch(c.t); return true; } });
// --- 대타·씨뿌리기·벽 등 ---
fx('UserMakeSubstitute', { status: async c => { const u = c.u; if (u.v.sub > 0) { await c.b.say(u.name + '의 대타는 이미 나와 있다!'); return null; } const cost = Math.floor(u.mon.maxhp / 4); if (u.mon.hp <= cost) { await c.b.say('그러나 대타를 만들기에는 체력이 부족했다!'); return null; } await c.b.damage(u, cost); u.v.sub = cost; u.v.bound = 0; await c.b.say(u.name + '의 대타가 나타났다!'); return true; } });
fx('StartLeechSeedTarget', { fail: c => !!c.t.v.seeded || c.b.types(c.t).includes('GRASS'), status: async c => { c.t.v.seeded = true; await c.b.say(c.t.name + '에게 씨앗을 심었다!'); return true; } });
fx(['StartWeakenPhysicalDamageAgainstUserSide', 'StartWeakenSpecialDamageAgainstUserSide'], { status: async c => { const k = /Physical/.test(c.f) ? 'reflect' : 'light', sc = c.b.screens[c.side]; if (sc[k]) return false; sc[k] = c.u.mon.item === 'LIGHTCLAY' ? 8 : 5; await c.b.say((c.side === 'p' ? '우리 편' : '상대 편') + ' 주위에 ' + (k === 'reflect' ? '리플렉터가 생겨 물리공격에 강해졌다!' : '빛의장막이 생겨 특수공격에 강해졌다!')); return true; } });
fx('DoesNothingCongratulations', { status: async c => { await c.b.say('축하합니다! ' + Player.name + '!'); return true; } });
fx('DoesNothingUnusableInGravity', { status: async c => { await c.b.say('하지만 아무 일도 일어나지 않았다!'); return true; } });
fx('None', {});

// 다이맥스·거다이맥스 기술: gimmick.js 의 applyMaxEffect 로 처리
fx('MaxMove', {});

// ============================================================
// 배틀 확장
// ============================================================
Object.assign(Battle.prototype, {
  // ----- 상태 초기화 (Battle 생성자에서 호출) -----
  moveStateInit() {
    this.turnNo = 0;
    this.field = { terrain: null, terrainT: 0, trickRoom: 0, gravity: 0, wonder: 0, magic: 0, mud: 0, water: 0, fairyLock: 0, ionDeluge: false };
    const side = () => ({ spikes: 0, tspikes: 0, rocks: 0, web: 0, steel: 0, tailwind: 0, safeguard: 0, mist: 0, lucky: 0, wish: null, future: null, healWish: null, crafty: false, quickGuard: false, wideGuard: false, matBlock: false });
    this.sf = { p: side(), f: side() };
    this.faintTurn = { p: -9, f: -9 };
    this.itemSnap = new Map(Player.party.map(m => [m, m.item]));   // 전투가 끝나면 뺏기거나 떨어뜨린 도구를 돌려줌
    this.keepItem = new Set();
  },
  sideOf(b) { return b === this.p ? 'p' : 'f'; },
  foeOf(b) { return b === this.p ? this.f : this.p; },
  partyOf(side) { return side === 'p' ? Player.party : this.foeParty; },
  benchOf(side) { const cur = this[side] && this[side].mon; return this.partyOf(side).filter(m => !m.fainted && m !== cur); },
  weatherIs(w) { const t = this.weather && this.weather.type; return !!t && (t === w || t === 'H' + w); },
  isHail() { return this.weatherIs('HAIL') || this.weatherIs('SNOW'); },
  uproarOn() { return [this.p, this.f].some(x => x && !x.mon.fainted && x.v.lock && x.v.lock.uproar); },
  // 땅에 붙어 있는지 (땅 기술·필드·압정에 영향)
  grounded(b) {
    if (!b) return false;
    if (this.field.gravity || b.v.ingrain || b.v.smacked || (b.mon.item === 'IRONBALL' && !this.field.magic)) return true;
    if (this.types(b).includes('FLYING') || this.ab(b) === 'LEVITATE' || b.v.magnetRise || b.v.telekinesis || (b.mon.item === 'AIRBALLOON' && !this.field.magic)) return false;
    return true;
  },
  weight(b) { return Math.max(1, (b.mon.data.w || 100) - (b.v.weightLoss || 0)); },
  posStages(b) { return STAGE_KEYS.reduce((a, k) => a + Math.max(0, b.st[k]), 0); },
  // 실제 능력치 (파워트릭·파워셰어·스피드스와프 등 반영, 원더룸이면 방어↔특수방어)
  statOf(b, i) {
    if (this.field.wonder && (i === 2 || i === 4)) i = i === 2 ? 4 : 2;
    const ov = b.v.statOv; return ov && ov[i] !== undefined ? ov[i] : b.mon.stats[i];
  },
  setStatOv(b, i, val) { (b.v.statOv = b.v.statOv || {})[i] = val; },
  effSpeed(b) {
    let s = b.speed() * this.abSpeed(b);
    if (this.sf[this.sideOf(b)].tailwind) s *= 2;
    return s;
  },
  multiHits(u) { return this.ab(u) === 'SKILLLINK' ? 5 : [2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5][rand(20)]; },
  movedFirst(u) { const o = this.foeOf(u); return !o || !o.tt.acted; },
  // 이번 턴 마지막으로 움직이는지 (방어류는 마지막이면 실패)
  lastToAct(u) { const o = this.foeOf(u); if (!o || o.mon.fainted) return false; return !o.tt.acted || o.tt.acted === 'now'; },
  effectChance(c, base) { let ch = base; if (this.ab(c.u) === 'SERENEGRACE') ch *= 2; if (this.ab(c.u) === 'SHEERFORCE') ch = 0; if (this.ab(c.t) === 'SHIELDDUST') ch = 0; return ch; },
  movePriority(b, id) {
    const md = MOVES[id]; if (!md) return 0;
    let p = md.pr || 0;
    const h = MOVE_FX[md.f]; if (h && h.prio) p += h.prio({ b: this, u: b, md, id });
    if (b.dyna) p = md.c === 2 ? 4 : 0;
    return p;
  },
  isBerry(it) { return !!it && !!ITEMS[it] && (ITEMS[it].fl || []).includes('Berry'); },
  berryNG(u) { const it = u.mon.item; if (!this.isBerry(it) || this.field.magic || u.v.embargo) return null; const f = (ITEMS[it].fl || []).find(x => /^NaturalGift_/.test(x)); if (!f) return null; const [, t, p] = f.split('_'); return [t, +p]; },
  itemLocked(b) { const it = b.mon.item && ITEMS[b.mon.item]; return !!it && ((it.fl || []).some(x => /MegaStone|ZCrystal|Mail/.test(x)) || /ORB$/.test(b.mon.item) && /^(KYOGRE|GROUDON)/.test(b.mon.species)) || this.ab(b) === 'STICKYHOLD'; },
  // 도구가 옮겨짐: 내 포켓몬이 야생에게서 빼앗은 도구는 전투 뒤에도 가짐
  itemMoved(to, from) { if (to && to === this.p && this.wild && from === this.f) this.keepItem.add(to.mon); },
  consumeItem(b) { const m = b.mon; if (!m.item) return; m._lostItem = m.item; if (this.isBerry(m.item)) m._ateBerry = true; m.item = null; if (b === this.p) this.keepItem.add(m); },
  // 나무열매 효과 (회복·상태 이상 치료)
  async eatBerry(b, it) {
    const m = b.mon; b.mon._ateBerry = true;
    const heal = { ORANBERRY: 10, SITRUSBERRY: Math.floor(m.maxhp / 4), BERRYJUICE: 20, FIGYBERRY: Math.floor(m.maxhp / 3), WIKIBERRY: Math.floor(m.maxhp / 3), MAGOBERRY: Math.floor(m.maxhp / 3), AGUAVBERRY: Math.floor(m.maxhp / 3), IAPAPABERRY: Math.floor(m.maxhp / 3) }[it];
    if (heal && m.hp < m.maxhp) { await this.heal(b, heal); await this.say(m.name + '의 체력이 회복되었다!'); return; }
    const cure = { CHERIBERRY: ['PAR'], CHESTOBERRY: ['SLP'], PECHABERRY: ['PSN', 'TOX'], RAWSTBERRY: ['BRN'], ASPEARBERRY: ['FRZ'], LUMBERRY: ['PAR', 'SLP', 'PSN', 'TOX', 'BRN', 'FRZ'] }[it];
    if (cure && cure.includes(m.status)) { m.status = null; await this.say(m.name + '의 상태 이상이 나았다!'); return; }
    if (it === 'PERSIMBERRY' || it === 'LUMBERRY') { if (b.v.confuse) { b.v.confuse = 0; await this.say(m.name + '의 혼란이 풀렸다!'); } return; }
    const stat = { LIECHIBERRY: 'atk', GANLONBERRY: 'def', PETAYABERRY: 'spa', APICOTBERRY: 'spd', SALACBERRY: 'spe' }[it];
    if (stat) await this.changeStages(b, [stat], 1);
  },
  async healMove(b, amt) {
    if (b.v.healBlock) return this.healBlocked(b);
    if (b.mon.hp >= b.mon.maxhp) { await this.say(b.name + '의 체력은 이미 가득 찼다!'); return null; }
    await this.heal(b, Math.max(1, amt)); await this.say(b.name + '의 체력이 회복되었다!'); return true;
  },
  async healBlocked(b) { await this.say(jEun(b.name) + ' 회복봉인 때문에 회복할 수 없다!'); return null; },
  async selfCost(u, div) { if (u.mon.fainted || this.ab(u) === 'MAGICGUARD') return; await this.damage(u, Math.ceil(u.mon.maxhp / div)); },
  async resetStockpile(u) { const n = u.v.stock || 0; if (!n) return; u.v.stock = 0; await this.say(u.name + '의 비축 효과가 사라졌다!'); await this.changeStages(u, ['def', 'spd'], -n, true); },
  async reducePP(t, n) { const m = t.mon.moves.find(x => x.id === t.v.lastMove); if (!m || m.pp <= 0) return false; const d = Math.min(n, m.pp); m.pp -= d; await this.say(t.name + '의 ' + moveName(m.id) + J.eulreul(moveName(m.id)).slice(moveName(m.id).length) + ' ' + d + ' 줄였다!'); return true; },
  // 교체 금지 (검은눈빛·조이기·뿌리박기·배수진·페어리록·특성)
  trappedBy(b) { const s = b.v.trapped; return !!s && s === this.foeOf(b) && !s.mon.fainted; },
  trapMsg(b) {
    if (!b || this.types(b).includes('GHOST') || b.mon.item === 'SHEDSHELL') return null;
    const o = this.foeOf(b), oa = o && !o.mon.fainted ? this.ab(o) : null;
    const trapped = this.trappedBy(b) || b.v.bound > 0 || b.v.ingrain || b.v.noRetreat || this.field.fairyLock > 0 || b.v.skyDropped ||
      (oa === 'SHADOWTAG' && this.ab(b) !== 'SHADOWTAG') || (oa === 'ARENATRAP' && this.grounded(b)) || (oa === 'MAGNETPULL' && this.types(b).includes('STEEL'));
    return trapped ? jEun(b.name) + ' 교체하거나 도망칠 수 없다!' : null;
  },
  async trap(t, u) { if (this.trappedBy(t)) return false; t.v.trapped = u; await this.say(jEun(t.name) + ' 이제 도망칠 수 없다!'); return true; },
  // ----- 필드 -----
  async setTerrain(t) {
    if (this.field.terrain === t) return false;
    this.field.terrain = t; this.field.terrainT = 5;
    await this.playCommonAnim(t.charAt(0) + t.slice(1).toLowerCase() + 'Terrain', 'p');   // ElectricTerrain 등
    await this.say(TERRAIN_START[t]);
    // 일렉트릭필드·미스트필드: 땅에 있는 잠든 포켓몬은 그대로 (원작도 새로 잠들지 않게만 함)
    return true;
  },
  async endTerrain() { const t = this.field.terrain; this.field.terrain = null; this.field.terrainT = 0; await this.say((TERRAIN_NAME[t] || '필드') + J.iga(TERRAIN_NAME[t] || '필드').slice((TERRAIN_NAME[t] || '필드').length) + ' 사라졌다!'); },
  async clearHazards(side, u) {
    const s = this.sf[side]; let any = false;
    for (const k of ['spikes', 'tspikes', 'rocks', 'web', 'steel']) if (s[k]) { s[k] = 0; any = true; }
    if (any) await this.say((side === 'p' ? '우리 편' : '상대 편') + '의 발밑에 있던 설치물이 사라졌다!');
    if (u) {
      if (u.v.bound) { u.v.bound = 0; await this.say(jEun(u.name) + ' 조이기에서 풀려났다!'); }
      if (u.v.seeded) { u.v.seeded = false; await this.say(jEun(u.name) + ' 씨뿌리기에서 벗어났다!'); }
    }
  },
  // 등장할 때 설치 기술·치유소원 (gimmick.js onEntry 가 먼저 부름)
  async entryEffects(side) {
    const b = this[side], s = this.sf[side]; if (!b || b.mon.fainted) return;
    const m = b.mon;
    if (s.healWish) {
      const lunar = s.healWish === 'lunar'; s.healWish = null;
      m.hp = m.maxhp; m.status = null; this.disp[side].hp = m.hp;
      if (lunar) m.moves.forEach(x => x.pp = x.max);
      await this.say(jEun(b.name) + ' ' + (lunar ? '초승달의 신비한 빛에 감싸였다!' : '치유의 소원을 받아 건강해졌다!'));
    }
    if (m.item === 'HEAVYDUTYBOOTS' && !this.field.magic) return;
    const guard = this.ab(b) === 'MAGICGUARD';
    if (s.rocks && !guard) { const e = typeEffect('ROCK', this.types(b)); await this.damage(b, Math.max(1, Math.floor(m.maxhp * e / 8))); await this.say(b.name + '에게 뾰족한 바위가 박혔다!'); if (m.fainted) return; }
    if (s.steel && !guard) { const e = typeEffect('STEEL', this.types(b)); await this.damage(b, Math.max(1, Math.floor(m.maxhp * e / 8))); await this.say(b.name + '에게 뾰족한 강철이 박혔다!'); if (m.fainted) return; }
    if (!this.grounded(b)) return;
    if (s.spikes && !guard) { await this.damage(b, Math.max(1, Math.floor(m.maxhp / [0, 8, 6, 4][s.spikes]))); await this.say(jEun(b.name) + ' 압정을 밟았다!'); if (m.fainted) return; }
    if (s.tspikes) {
      if (this.types(b).includes('POISON')) { s.tspikes = 0; await this.say(jI(b.name) + ' 독압정을 흡수했다!'); }
      else if (!this.types(b).includes('STEEL') && !m.status && !s.safeguard) { const sv = this._actor; this._actor = null; await this.inflict(b, s.tspikes >= 2 ? 'TOX' : 'PSN'); this._actor = sv; }
    }
    if (s.web) { await this.say(jEun(b.name) + ' 끈적끈적네트에 걸렸다!'); const sv = this._actor; this._actor = this.foeOf(b); await this.changeStages(b, ['spe'], -1); this._actor = sv; }
  },
  // ----- 방어 -----
  async protectMove(u, kind) {
    const n = u.v.protectCount || 0;
    if (rnd() >= 1 / Math.pow(3, n)) { u.v.protectCount = 0; return false; }
    u.v.protect = kind; u.v.protectCount = n + 1;
    await this.say(jEun(u.name) + ' 방어 태세에 들어갔다!'); return true;
  },
  // 공격이 방어에 막혔을 때 (접촉 반격 포함). 막혔으면 true
  async checkProtect(c) {
    const { u, t, md } = c;
    if (isSelfTarget(md) || (MOVE_FX[c.f] || {}).bypassProtect) return false;
    const sf = this.sf[c.tside];
    let by = null;
    if (t.v.protect) {
      const k = t.v.protect;
      if (md.c !== 2 || ['normal', 'spiky', 'baneful', 'bulwark', 'max'].includes(k)) by = k;
      if (c.zmove || (u.dyna && md.c !== 2)) by = k === 'max' ? k : null;   // Z기술·다이맥스 기술은 일반 방어를 뚫음(데미지 1/4은 생략)
    }
    if (!by && sf.crafty && md.c === 2) by = 'crafty';
    if (!by && sf.quickGuard && this.movePriority(u, c.id) > 0) by = 'quick';
    if (!by && sf.wideGuard && SPREAD_TG.includes(md.tg) && md.c !== 2) by = 'wide';
    if (!by && sf.matBlock && md.c !== 2) by = 'mat';
    if (!by) return false;
    await this.say(jEun(t.name) + ' 공격으로부터 몸을 지켰다!');
    if (isContact(md) && md.c !== 2 && !u.mon.fainted) {
      if (by === 'spiky') { await this.say(jEun(u.name) + ' 상처를 입었다!'); await this.damage(u, Math.max(1, Math.floor(u.mon.maxhp / 8))); }
      if (by === 'kings') await this.changeStages(u, ['atk'], -1, true);
      if (by === 'obstruct') await this.changeStages(u, ['def'], -2, true);
      if (by === 'silk') await this.changeStages(u, ['spe'], -1, true);
      if (by === 'baneful') await this.inflict(u, 'PSN');
      if (by === 'bulwark') await this.inflict(u, 'BRN');
    }
    return true;
  },
  // 공중·땅속 등에 숨은 상대를 맞힐 수 있는지
  canHitSemi(c) {
    const s = c.t.v.semi; if (!s) return true;
    if (this.ab(c.u) === 'NOGUARD' || this.ab(c.t) === 'NOGUARD' || c.u.v.lockOn) return true;
    if (s === 'sky') return HIT_SKY.includes(c.id);
    if (s === 'under') return HIT_UNDER.includes(c.id);
    if (s === 'water') return HIT_WATER.includes(c.id);
    return false;
  },
  // ----- 타입 상성 (꿰뚫어보기·중력·타르샷 등 반영) -----
  effOf(c) {
    const type = c.type, t = this.types(c.t);
    if (type === 'TYPELESS' || type === 'STELLAR' && !c.t.mon.teraOn) return 1;
    let m = 1;
    for (const d of t) {
      const T = TYPES[d]; if (!T) continue;
      let x = T.i.includes(type) ? 0 : T.w.includes(type) ? 2 : T.r.includes(type) ? 0.5 : 1;
      if (x === 0) {
        if (d === 'GHOST' && (type === 'NORMAL' || type === 'FIGHTING') && (c.t.v.foresight || ['SCRAPPY', 'MINDSEYE'].includes(this.ab(c.u)))) x = 1;
        if (d === 'DARK' && type === 'PSYCHIC' && c.t.v.miracleEye) x = 1;
        if (d === 'FLYING' && type === 'GROUND' && (this.grounded(c.t) || c.f === 'HitsTargetInSkyGroundsTarget')) x = 1;
      }
      if (c.f === 'HitsTargetInSkyGroundsTarget' && d === 'FLYING' && type === 'GROUND') x = 1;
      if (d === 'FLYING' && x === 2 && this.weather && this.weather.type === 'HWIND') x = 1;   // 델타스트림 난기류: 비행 타입의 약점을 없앰
      m *= x;
    }
    if (type === 'GROUND' && m > 0 && !this.grounded(c.t) && c.f !== 'HitsTargetInSkyGroundsTarget' && this.ab(c.t) !== 'LEVITATE') m = 0;   // 전자부유·텔레키네시스·풍선
    if (type === 'FIRE' && c.t.v.tarShot) m *= 2;
    const h = c.fx; if (h.eff) m = h.eff(c, m);
    return m;
  },
  // ----- 다른 기술을 불러 씀 (손가락흔들기·잠꼬대 등) -----
  async callMove(c, id, noMsg) {
    if (!id || !MOVES[id]) return false;
    const md = MOVES[id];
    const target = isSelfTarget(md) ? c.u : c.t;
    await this.useMove(c.u, isSelfTarget(md) ? this.foeOf(c.u) || c.u : c.t, id, null, { called: true });
    return 'called';
  },
  // ----- 교체하며 빠지는 기술 (유턴·바톤터치·순간이동 등) -----
  async pivot(u, opt = {}) {
    const side = this.sideOf(u);
    if (!this.benchOf(side).length || this.result) return false;
    if (side === 'f' && this.wild) return false;
    // 바톤터치로 넘길 것
    const pass = opt.baton ? { st: { ...u.st }, v: {} } : null;
    if (pass) for (const k of ['sub', 'confuse', 'focus', 'seeded', 'cursed', 'ingrain', 'aquaRing', 'magnetRise', 'perish', 'lockOn', 'abilNull', 'embargo', 'healBlock', 'telekinesis', 'trapped', 'statOv']) if (u.v[k]) pass.v[k] = u.v[k];
    if (opt.sub) { const p2 = { st: null, v: { sub: opt.sub } }; return this.doPivot(side, u, p2); }
    return this.doPivot(side, u, pass);
  },
  async doPivot(side, u, pass) {
    if (side === 'p') {
      const idx = await Game.open(new PartyScreen({ mode: 'battle', battle: this, forced: true }));
      await this.playerSwitch(idx);
    } else {
      const next = this.benchOf('f')[0];
      await this.say(this.trainer.cls + ' ' + J.eunneun(this.trainer.name) + ' ' + jEul(u.mon.name) + ' 불러들였다!', false);
      await this.recall('f'); u.reset(); this.f = null;
      await this.say(this.trainer.cls + ' ' + J.eunneun(this.trainer.name) + ' ' + jEul(next.name) + ' 내보냈다!', false);
      await this.sendOut('f', next);
    }
    const nb = this[side];
    if (pass && nb) { if (pass.st) Object.assign(nb.st, pass.st); Object.assign(nb.v, pass.v); if (pass.v.sub) await this.say(nb.name + '에게 대타가 이어졌다!'); }
    return true;
  },
  async teleport(c) {
    if (this.wild) {
      if (c.side === 'p') { await this.say('무사히 도망쳤다!'); Audio2.se('Battle flee'); this.result = 'run'; return true; }
      await this.say(jEun(c.u.name) + ' 순간이동으로 사라졌다!'); this.result = 'run'; return true;
    }
    if (!this.benchOf(c.side).length) return false;
    return this.pivot(c.u);
  },
  // ----- 참기 -----
  async bide(c) {
    const u = c.u;
    if (!u.v.bide) { u.v.bide = { t: 2, dmg: 0, by: null }; await this.say(jEun(u.name) + ' 참기 시작했다!'); return true; }
    if (--u.v.bide.t > 0) { await this.say(jEun(u.name) + ' 참고 있다!'); return true; }
    const b = u.v.bide; u.v.bide = null;
    await this.say(jEun(u.name) + ' 참았던 힘을 해방했다!');
    const tgt = this.foeOf(u);
    if (!b.dmg || !tgt || tgt.mon.fainted) return false;
    if (typeEffect('NORMAL', this.types(tgt)) === 0 && !tgt.v.foresight) { await this.say(tgt.name + '에게는 효과가 없는 것 같다...'); return null; }
    await this.damage(tgt, b.dmg * 2); return true;
  },
  // ----- 변신 -----
  async transform(u, t) {
    const m = u.mon, nm = u.name;   // 이름은 바뀌기 전에 (변신하면 종 이름이 바뀜)
    u.v.tf = { species: m.species, stats: m.stats.slice(), moves: m.moves, abil: u.v.abil };
    m.species = t.mon.species;
    m.stats = [m.stats[0]].concat(t.mon.stats.slice(1));
    m.moves = t.mon.moves.map(x => ({ id: x.id, pp: 5, max: 5 }));
    STAGE_KEYS.forEach(k => u.st[k] = t.st[k]);
    u.v.abil = this.ab(t); u.v.types = this.types(t).slice();
    await this.say(jEun(nm) + ' ' + J.ro(t.mon.name) + ' 변신했다!');
    return true;
  },
});

// ---------- Battler: 전투에서만 바뀌는 것 되돌리기 ----------
Battler.prototype.restore = function () {
  const v = this.v || {}, m = this.mon;
  if (v.tf) { m.species = v.tf.species; m.stats = v.tf.stats; m.moves = v.tf.moves; v.tf = null; }
  else if (v.origMoves) { m.moves = v.origMoves; }
  v.origMoves = null;
};

// ============================================================
// 턴 진행·기술 사용·데미지 계산 (battle.js 에서 옮겨 와 다시 씀)
// ============================================================
const LOCK_ACTIONS = b => b.v.recharge ? { type: 'recharge' } : b.v.charging ? { type: 'move', move: b.v.charging } : b.v.lock ? { type: 'move', move: b.v.lock.id } : b.v.bide ? { type: 'move', move: 'BIDE' } : b.v.skyDropped ? { type: 'none' } : null;
// 매직코트로 되받아칠 수 없는 변화 기술 (상대 것을 복사·교환하거나 상대를 돕는 것)
const NO_BOUNCE = ['TransformUserIntoTarget', 'UseLastMoveUsedByTarget', 'UseMoveTargetIsAboutToUse', 'TargetUsesItsLastUsedMoveAgain', 'TargetActsNext', 'TargetActsLast', 'SetUserAbilityToTargetAbility', 'UserTargetSwapAbilities', 'UserCopyTargetStatStages', 'UserTargetSwapStatStages', 'UserTargetSwapAtkSpAtkStages', 'UserTargetSwapDefSpDefStages', 'UserTargetSwapBaseSpeed', 'UserTargetAverageBaseAtkSpAtk', 'UserTargetAverageBaseDefSpDef', 'UserTargetAverageHP', 'UserTargetSwapItems', 'SetUserTypesToTargetTypes', 'ReplaceMoveThisBattleWithTargetLastMoveUsed', 'ReplaceMoveWithTargetLastMoveUsed', 'EnsureNextMoveAlwaysHits', 'HealTargetHalfOfTotalHP', 'HealTargetDependingOnGrassyTerrain', 'CureTargetStatusHealUserHalfOfTotalHP', 'RaiseTargetRandomStat2', 'SetUserAlliesAbilityToTargetAbility', 'StartNegateTargetEvasionStatStageAndGhostImmunity', 'StartNegateTargetEvasionStatStageAndDarkImmunity', 'TrapTargetInBattleLowerTargetDefSpDef1EachTurn'];
const ATE = { AERILATE: 'FLYING', PIXILATE: 'FAIRY', REFRIGERATE: 'ICE', GALVANIZE: 'ELECTRIC' };

Object.assign(Battle.prototype, {
  // 기술을 고를 수 있는지. 막히면 이유 문구 (runtime: 실제로 쓰는 순간 검사 — 앙코르·트집 등 고를 때만 보는 건 뺌)
  selectBlock(b, id, runtime) {
    const md = MOVES[id]; if (!md || id === 'STRUGGLE') return null;
    const nm = moveName(id);
    if (b.v.disabled === id) return nm + J.eunneun(nm).slice(nm.length) + ' 사슬묶기 당해 있다!';
    if (b.v.taunt && md.c === 2) return jEun(b.name) + ' 도발당해서 ' + jEul(nm) + ' 쓸 수 없다!';
    const o = this.foeOf(b);
    if (o && !o.mon.fainted && o.v.imprison && o.mon.knows(id)) return jEun(b.name) + ' 봉인당해서 ' + jEul(nm) + ' 쓸 수 없다!';
    if (b.v.throatChop && isSound(md)) return jEun(b.name) + ' 지옥찌르기 때문에 소리 기술을 쓸 수 없다!';
    if (b.v.healBlock && isHealMove(id, md.f)) return jEun(b.name) + ' 회복봉인 때문에 ' + jEul(nm) + ' 쓸 수 없다!';
    if (this.field.gravity && GRAVITY_BANNED.includes(id)) return '중력 때문에 ' + jEul(nm) + ' 쓸 수 없다!';
    if (runtime) return null;
    if (b.v.encore && b.v.encore.id !== id) return jEun(b.name) + ' 앙코르를 받아서 ' + moveName(b.v.encore.id) + '밖에 쓸 수 없다!';
    if (b.v.torment && b.v.lastMove === id) return jEun(b.name) + ' 트집을 잡혀서 같은 기술을 연달아 쓸 수 없다!';
    if (md.f === 'CantSelectConsecutiveTurns' && b.v.lastMove === id && b.v.lastMoveTurn === this.turnNo) return jEul(nm) + ' 연달아 쓸 수 없다!';
    if (md.f === 'FailsIfUserNotConsumedBerry' && !b.mon._ateBerry) return '나무열매를 먹지 않으면 ' + jEul(nm) + ' 쓸 수 없다!';
    if (b.mon.item === 'ASSAULTVEST' && md.c === 2 && !this.field.magic) return '돌격조끼 때문에 변화 기술을 쓸 수 없다!';
    return null;
  },
  async chooseAction() {
    const p = this.p;
    const forced = LOCK_ACTIONS(p); if (forced) return forced;
    this.msgText = J.eunneun(p.mon.name) + ' 무엇을 할까?';
    this.msgShown = this.msgText.length;
    const cmd = await Game.open(new BattleCommandMenu(this));
    if (cmd === 0) {
      const usable = p.mon.moves.filter(m => m.pp > 0 && !this.selectBlock(p, m.id));
      if (!usable.length) { await this.say(p.mon.name + '에게는 쓸 수 있는 기술이 없다!'); return { type: 'move', move: 'STRUGGLE' }; }
      const mi = await Game.open(new FightMenu(this));
      if (mi < 0) return null;
      const mv = p.mon.moves[mi];
      if (mv.pp <= 0) { await this.say('기술의 남은 포인트가 없다!'); return null; }
      const why = this.selectBlock(p, mv.id); if (why) { await this.say(why); return null; }
      return { type: 'move', move: mv.id, slot: mi, gimmick: this.pendingGimmick || null };
    }
    if (cmd === 1) {
      const why = this.trapMsg(p); if (why) { await this.say(why); return null; }
      const idx = await Game.open(new PartyScreen({ mode: 'battle', battle: this }));
      if (idx < 0) return null;
      return { type: 'switch', idx };
    }
    if (cmd === 2) { const res = await Game.open(new BagScreen({ mode: 'battle', battle: this })); if (!res) return null; return { type: 'item', ...res }; }
    if (cmd === 3) {
      if (!this.wild) { await this.say('안 돼! 트레이너와의 승부에서 도망칠 수 없다!'); return null; }
      const why = this.trapMsg(p); if (why) { await this.say(why); return null; }
      return { type: 'run' };
    }
    return null;
  },
  foeChooseMove() {
    const f = this.f;
    const forced = LOCK_ACTIONS(f); if (forced) return forced;
    if (this.leaderPotion > 0 && f.mon.hp < f.mon.maxhp * 0.3 && f.mon.hp > 0) { this.leaderPotion--; return { type: 'foeitem' }; }
    const usable = f.mon.moves.filter(m => m.pp > 0 && MOVES[m.id] && !this.selectBlock(f, m.id));
    if (!usable.length) return { type: 'move', move: 'STRUGGLE' };
    // 다이맥스 중엔 변화 기술이 전부 다이월이 됨 → 공격 기술 위주로 (제보: 레이드 거북왕이 다이월만 씀). 가끔(1/6)만 다이월
    const atk = usable.filter(m => MOVES[m.id].c !== 2);
    if (this.wild) return { type: 'move', move: pick(f.dyna && atk.length && Math.random() < 5 / 6 ? atk : usable).id };
    let best = null, bestS = -1;
    for (const m of usable) {
      const md = MOVES[m.id], h = MOVE_FX[md.f] || {};
      let s;
      // 분명히 실패할 기술은 고르지 않음 (효과 표의 실패 조건을 그대로 씀)
      const mock = { b: this, u: f, t: this.p, md, f: md.f, id: m.id, fx: h, side: 'f', tside: 'p', first: !f.acted, prevMove: f.v.lastMove, prevFailed: f.v.lastFailed };
      let fails = false; try { fails = !!(h.fail && h.fail(mock)); } catch (e) { fails = false; }
      if (md.c !== 2) {
        const eff = typeEffect(md.t, this.types(this.p));
        s = Math.max(md.p, 40) * eff * this.stab(f, md.t) * (md.a ? md.a / 100 : 1);
        if (h.charge && !(h.charge.skip && h.charge.skip(mock))) s *= 0.6;
      } else {
        s = 15;
        if (/Sleep|Paralyze|Poison|Burn|Confuse/.test(md.f) && !this.p.mon.status) s = 45;
        if (/^Raise/.test(md.f)) s = 25;
        if (/^Heal/.test(md.f)) s = f.mon.hp < f.mon.maxhp / 2 ? 80 : 0;
        if (/^Add.*FoeSide|^Start.*Weather|^Start.*Terrain/.test(md.f)) s = 30;
      }
      if (fails) s = 0;
      if (f.dyna && md.c === 2) s = Math.min(s, 10);   // 다이월
      s *= 0.75 + Math.random() * 0.5;
      if (s > bestS) { bestS = s; best = m; }
    }
    return { type: 'move', move: best.id };
  },
  async doTurn(pAct) {
    this.turnNo++;
    for (const s of ['p', 'f']) if (this[s]) this[s].tt = {};
    this.lastMoveThisTurn = null;
    const fAct = this.foeChooseMove();
    if (pAct.gimmick) { await this.applyGimmick('p', pAct.gimmick); this.pendingGimmick = null; }
    const tg = this.trainer && this.trainer.gimmick;
    if (tg && !this.used.f[tg] && fAct.type === 'move' && this.f.mon === this.foeParty[this.foeParty.length - 1]) {
      if (tg !== 'mega' || megaFormFor(this.f.mon)) await this.applyGimmick('f', tg);
    }
    const acts = { p: pAct, f: fAct };
    this.acts = acts;
    // 턴 시작 효과: 힘껏펀치(집중)·부리캐논(가열)·트랩셸(설치)
    for (const s of ['p', 'f']) {
      const a = acts[s]; if (a.type !== 'move' || !this[s] || this[s].v.charging || this[s].v.lock) continue;
      const h = MOVE_FX[(MOVES[a.move] || {}).f]; if (h && h.preTurn) await h.preTurn(this, this[s]);
    }
    const prio = side => {
      const a = acts[side], b = this[side];
      if (a.type === 'move') return this.movePriority(b, a.move);
      if (a.type === 'recharge' || a.type === 'none') return 0;
      return 7;
    };
    const pp = prio('p'), fp = prio('f');
    let order;
    if (pp !== fp) order = pp > fp ? ['p', 'f'] : ['f', 'p'];
    else {
      let ps = this.effSpeed(this.p), fsp = this.effSpeed(this.f);
      if (this.field.trickRoom) [ps, fsp] = [fsp, ps];   // 트릭룸: 느린 쪽이 먼저
      order = ps > fsp ? ['p', 'f'] : (ps < fsp ? ['f', 'p'] : (chance(0.5) ? ['p', 'f'] : ['f', 'p']));
    }
    this.turnOrder = order;
    // 따라가때리기: 상대가 교체하면 교체 전에 2배 위력으로 먼저 때림
    if (acts.p.type === 'switch' && acts.f.type === 'move' && acts.f.move === 'PURSUIT' && this.f && !this.f.mon.fainted) {
      await this.useMove(this.f, this.p, 'PURSUIT', null, { pursuit: true });
      acts.f = { type: 'none' };
      if (await this.checkFaints(true)) return;
      if (this.p.mon.fainted) acts.p = { type: 'none' };
    }
    const chooser = { p: this.p, f: this.f };
    for (const side of order) {
      if (this.result) return;
      const me = this[side], other = this[side === 'p' ? 'f' : 'p'];
      if (!me || me.mon.fainted) continue;
      if (me !== chooser[side] && acts[side].type !== 'switch') continue;
      const a = acts[side];
      if (a.type === 'none') { me.tt.acted = true; continue; }
      if (a.type === 'run') { if (await this.tryRun()) return; continue; }
      if (a.type === 'switch') { await this.playerSwitch(a.idx, side); continue; }   // side: 대전에선 상대편(f)도 교체함 (pvp.js)
      if (a.type === 'item') { await this.useItem(a); if (this.result) return; continue; }
      if (a.type === 'foeitem') {
        await this.say(this.trainer.cls + ' ' + J.eunneun(this.trainer.name) + ' 고급상처약을 사용했다!');
        Audio2.se('Use item in party');
        const to = Math.min(me.mon.maxhp, me.mon.hp + 200); me.mon.hp = to; await this.tweenHP('f', to);
        me.tt.acted = true; continue;
      }
      if (a.type === 'recharge') { me.v.recharge = false; me.tt.acted = true; await this.say(J.eunneun(me.name) + ' 공격의 반동으로 움직일 수 없다!'); continue; }
      // 상대가 쓰러져 있으면 대상 없음. 유턴·울부짖기 등으로 바뀌어 나온 포켓몬은 그대로 맞음 (원작)
      if ((!other || other.mon.fainted) && !isSelfTarget(MOVES[a.move] || {})) {
        me.tt.acted = true;
        await this.say('그러나 기술을 받을 상대가 없었다!');
        continue;
      }
      await this.useMove(me, other || me, a.move, a.slot);
      if (await this.checkFaints(true)) return;
    }
    if (this.result) return;
    await this.endOfTurn();
    await this.checkFaints();
  },
  // 행동할 수 있는지 (잠듦·얼음·봉인·풀죽음·혼란·마비·헤롱헤롱)
  async canAct(user, moveId) {
    const m = user.mon;
    if (user.v.skyDropped) { await this.say(jEun(user.name) + ' 공중에 붙잡혀 있어 움직일 수 없다!'); return false; }
    if (m.status === 'SLP' && this.ab(user) !== 'COMATOSE') {
      m.sleepTurns -= this.ab(user) === 'EARLYBIRD' ? 2 : 1;
      if (m.sleepTurns > 0) {
        await this.say(jEun(user.name) + ' 쿨쿨 잠들어 있다.');
        if (!['SLEEPTALK', 'SNORE'].includes(moveId)) return false;
      } else { m.status = null; user.v.nightmare = false; await this.say(jEun(user.name) + ' 눈을 떴다!'); }
    }
    if (m.status === 'FRZ') {
      if (chance(0.2) || THAW_MOVES.includes(moveId)) { m.status = null; await this.say(user.name + '의 얼음이 녹았다!'); }
      else { await this.say(jEun(user.name) + ' 얼어버려서 움직일 수 없다!'); return false; }
    }
    const why = this.selectBlock(user, moveId, true);
    if (why) { await this.say(why); return false; }
    if (user.v.flinch && this.ab(user) !== 'INNERFOCUS') { user.v.flinch = false; await this.say(jEun(user.name) + ' 풀이 죽어 움직일 수 없었다!'); return false; }
    if (user.v.confuse > 0) {
      user.v.confuse--;
      if (user.v.confuse === 0) await this.say(user.name + '의 혼란이 풀렸다!');
      else {
        await this.say(jEun(user.name) + ' 혼란에 빠져 있다!');
        if (chance(1 / 3)) {
          const dmg = Math.max(1, Math.floor(Math.floor(Math.floor(2 * m.level / 5 + 2) * 40 * (this.statOf(user, 1) * stageMul(user.st.atk)) / (this.statOf(user, 2) * stageMul(user.st.def))) / 50) + 2);
          await this.say('영문도 모른 채 자신을 공격했다!');
          await this.damage(user, dmg);
          return false;
        }
      }
    }
    if (m.status === 'PAR' && chance(0.25)) { await this.say(jEun(user.name) + ' 몸이 저려서 움직일 수 없다!'); return false; }
    // 헤롱헤롱: 반하게 한 상대가 나와 있는 동안 50% 확률로 행동 못 함
    if (user.v.attract) {
      if (user.v.attract !== this.foeOf(user) || user.v.attract.mon.fainted) user.v.attract = null;
      else {
        await this.say(jEun(user.name) + ' ' + user.v.attract.name + '에게 헤롱헤롱하다!');
        if (chance(0.5)) { await this.say(jEun(user.name) + ' 헤롱헤롱해서 기술을 쓸 수 없었다!'); return false; }
      }
    }
    return true;
  },
  // 묶인 상태(역린·구르기·2턴 기술 등)가 끊김
  breakLock(u) {
    if (u.v.charging === 'SKYDROP') { const o = this.foeOf(u); if (o && o.v.skyDropped === u) { o.v.skyDropped = null; o.v.semi = null; } }
    u.v.lock = null; u.v.charging = null; u.v.semi = null;
  },
  async moveFailed(c) {
    c.u.v.lastFailed = true;
    this.breakLock(c.u);
    if (c.fx.onFail) await c.fx.onFail(c);
    if (c.fx.selfKO && !c.u.mon.fainted) await this.damage(c.u, c.u.mon.hp);
  },
  alwaysHits(c) {
    const { u, t } = c;
    if (this.ab(u) === 'NOGUARD' || this.ab(t) === 'NOGUARD' || u.v.lockOn || t.v.glaive) return true;
    if (t.v.telekinesis && !c.fx.ohko) return true;
    if (TRAMPLE_MOVES.includes(c.id) && t.v.minimized) return true;
    if (c.fx.alwaysHit && c.fx.alwaysHit(c)) return true;
    return false;
  },
  accRoll(c) {
    const { u, t, md } = c;
    let acc = c.fx.acc ? c.fx.acc(c) : md.a;
    if (c.fx.ohko) acc = (c.f === 'OHKOIce' && !this.types(u).includes('ICE') ? 20 : 30) + u.mon.level - t.mon.level;
    else if (acc !== Infinity) {
      let ev = t.st.eva;
      if (t.v.foresight || t.v.miracleEye || c.f === 'IgnoreTargetDefSpDefEvaStatStages') ev = Math.min(0, ev);
      acc *= accStageMul(clamp(u.st.acc - ev, -6, 6));
      if (this.ab(u) === 'COMPOUNDEYES') acc *= 1.3;
      if (this.ab(u) === 'HUSTLE' && md.c === 0) acc *= 0.8;
      if (this.field.gravity) acc *= 5 / 3;
    }
    return acc === Infinity || rnd() * 100 < acc;
  },
  // ---------- 기술 사용 ----------
  async useMove(user, target, moveId, slot, opt = {}) {
    const side = this.sideOf(user), tside = side === 'p' ? 'f' : 'p';
    const mon = user.mon;
    const firstTurn = !user.acted;
    user.acted = true; user.tt.acted = true;
    user.v.flinchable = true; this._actor = user;
    const prevMove = user.v.lastMove, prevFailed = user.v.lastFailed;
    user.v.glaive = false;
    if (!opt.called) {
      user.v.destiny = false; user.v.grudge = false;
      if (!(await this.canAct(user, moveId))) { this.breakLock(user); user.v.lastFailed = true; return; }
    }
    // PP 소모 (2턴째·묶여서 계속 쓰는 중·불려 나온 기술은 소모하지 않음, 상대가 프레셔면 2)
    const continuing = user.v.charging === moveId || (user.v.lock && user.v.lock.id === moveId) || (moveId === 'BIDE' && user.v.bide);
    if (moveId !== 'STRUGGLE' && !opt.called && !continuing) {
      const mv = mon.moves.find(m => m.id === moveId);
      const o = this.foeOf(user);
      if (mv) mv.pp = Math.max(0, mv.pp - (o && this.ab(o) === 'PRESSURE' ? 2 : 1));
    }
    let md = { ...(MOVES[moveId] || MOVES.STRUGGLE) };
    let f = md.f || 'None';
    if (user.dyna && moveId !== 'STRUGGLE') { md = maxMoveData(mon, moveId); f = md.f; }
    else if (user.zArm && moveId !== 'STRUGGLE') { const z = zMoveData(mon, moveId); if (z) { md = { ...z }; f = z.f; user.zArm = false; this.sprites[side].glow = mon.teraOn ? TYPE_COLORS[mon.tera] : null; Audio2.se('Battle ability'); await Game.flash(1); } }
    // 연출은 실제로 나가는 기술로 (제보: 다이맥스 거북왕이 다이월을 쓰는데 껍질깨기 연출이 나옴). 다이맥스 기술 연출이 없으면 타입 연출
    const animId = user.dyna && md.key ? md.key : moveId;
    await this.say(user.name + '의 ' + md.name + '!', false);
    if (!opt.called) { user.v.lastMove = moveId; user.v.lastMoveTurn = this.turnNo; }
    (user.v.usedMoves = user.v.usedMoves || {})[moveId] = true;
    if (moveId !== 'STRUGGLE') this.lastMoveUsed = moveId;
    if (!/^Protect|^UserEnduresFaintingThisTurn/.test(f)) user.v.protectCount = 0;
    const h = MOVE_FX[f] || {};
    const c = { b: this, u: user, t: target, id: moveId, md, f, fx: h, side, tside, first: firstTurn, opt, prevMove, prevFailed, pursuit: !!opt.pursuit, zmove: !!md.zmove };
    c.lockN = user.v.lock && user.v.lock.id === moveId ? user.v.lock.n : 0;
    this._c = c;
    // 타입·분류 확정 (웨더볼·테라버스트·일렉트릭화·○○스킨 특성)
    let type = h.type ? h.type(c) : md.t;
    if (user.v.electrify) type = 'ELECTRIC';
    else if (type === 'NORMAL' && this.field.ionDeluge) type = 'ELECTRIC';
    else if (type === 'NORMAL' && ATE[this.ab(user)] && md.c !== 2) { type = ATE[this.ab(user)]; c.ate = true; }
    else if (this.ab(user) === 'NORMALIZE' && md.c !== 2) type = 'NORMAL';
    md.t = c.type = type;
    md.c = c.cat = h.cat ? h.cat(c) : md.c;
    const selfTarget = isSelfTarget(md);
    // 2턴 기술: 첫 턴엔 모으기만 (햇살·비·파워풀허브면 바로)
    if (h.charge && user.v.charging !== moveId) {
      if (this.field.gravity && GRAVITY_BANNED.includes(moveId)) { await this.say(failMsg); await this.moveFailed(c); return; }
      let skip = !!(h.charge.skip && h.charge.skip(c));
      if (!skip && mon.item === 'POWERHERB' && !this.field.magic) { skip = true; this.consumeItem(user); await this.say(jEun(user.name) + ' 파워풀허브로 힘이 넘친다!'); }
      if (!skip) {
        if (h.fail && h.fail(c)) { await this.say(failMsg); await this.moveFailed(c); return; }
        user.v.charging = moveId; user.v.semi = h.charge.semi || null;
        await this.say(user.name + J.eunneun(user.name).slice(user.name.length) + h.charge.msg);
        if (h.charge.on) await h.charge.on(c);
        return;
      }
      if (h.charge.on && !h.charge.semi && /SpAtk/.test(f)) await h.charge.on(c);   // 메테오빔·일렉트로샷은 바로 쏴도 능력 상승
    }
    if (user.v.charging === moveId) { user.v.charging = null; user.v.semi = null; }
    // 기술별 실패 조건 (2턴 기술은 첫 턴에 이미 검사함)
    if (h.fail && !(h.charge && c.lockN === 0 && prevMove === moveId && h.charge.semi) && h.fail(c)) { await this.say(h.failText ? h.failText(c) : failMsg); await this.moveFailed(c); return; }
    // 가로채기: 상대가 쓴 자기 강화 기술을 빼앗아 씀
    const foe = this.foeOf(user);
    if (md.c === 2 && md.tg === 'User' && foe && foe !== user && foe.v.snatch === this.turnNo && !opt.called) {
      foe.v.snatch = 0;
      await this.say(jI(foe.name) + ' ' + user.name + '의 ' + jEul(md.name) + ' 가로챘다!');
      await this.useMove(foe, user, moveId, null, { called: true });
      return;
    }
    // 매직코트·매직미러: 상대를 노린 변화 기술을 되받아침
    if (md.c === 2 && !selfTarget && !opt.bounced && !NO_BOUNCE.includes(f) && (target.v.magicCoat === this.turnNo || this.ab(target) === 'MAGICBOUNCE')) {
      await this.say(jI(target.name) + ' ' + jEul(md.name) + ' 되받아쳤다!');
      await this.useMove(target, user, moveId, null, { called: true, bounced: true });
      return;
    }
    if (!selfTarget && await this.checkProtect(c)) { await this.moveFailed(c); return; }
    if (h.bypassProtect && target.v.protect && !selfTarget) { target.v.protect = null; await this.say(jEun(target.name) + ' 방어가 풀려 버렸다!'); }
    if (!selfTarget && !this.canHitSemi(c)) { await this.say('그러나 ' + target.name + '에게는 맞지 않았다!'); await this.moveFailed(c); return; }
    // 사이코필드: 땅에 있는 포켓몬은 선공 기술을 받지 않음
    if (!selfTarget && this.field.terrain === 'PSYCHIC' && this.grounded(target) && this.movePriority(user, moveId) > 0) { await this.say(jEun(target.name) + ' 사이코필드에 보호받고 있다!'); await this.moveFailed(c); return; }
    // 명중
    if (!selfTarget && md.a > 0 && !this.alwaysHits(c) && !this.accRoll(c)) {
      await this.say('그러나 ' + target.name + '에게는 맞지 않았다!');
      await this.moveFailed(c); return;
    }
    if (!selfTarget && !h.moldBreaker && await this.abilityImmune(user, target, md)) { await this.moveFailed(c); return; }
    if (!selfTarget && isSound(md) && this.ab(target) === 'SOUNDPROOF' && !h.moldBreaker) { await this.abPop(target, target.name + '에게는 효과가 없는 것 같다...'); await this.moveFailed(c); return; }
    if (POWDER_MOVES.includes(moveId) && (this.types(target).includes('GRASS') || this.ab(target) === 'OVERCOAT' || target.mon.item === 'SAFETYGOGGLES')) { await this.say(target.name + '에게는 효과가 없는 것 같다...'); await this.moveFailed(c); return; }
    // 대타: 상대를 노린 변화 기술은 막힘 (소리 기술·대타 무시 기술 제외)
    if (md.c === 2 && !selfTarget && target.v.sub > 0 && !isSound(md) && !h.bypassSub && this.ab(user) !== 'INFILTRATOR') { await this.say(failMsg); await this.moveFailed(c); return; }
    // ----- 변화 기술 -----
    if (md.c === 2) {
      await this.playAnim(md.t, selfTarget ? side : tside, 2, animId, side);
      const ok = await this.statusEffect(user, target, md, f);
      if (ok === false) { await this.say(failMsg); await this.moveFailed(c); }
      else if (ok === null) await this.moveFailed(c);
      else user.v.lastFailed = false;
      if (h.after2 && ok) await h.after2(c);
      this.lastMoveThisTurn = moveId;
      return;
    }
    // ----- 공격 기술 -----
    if (user.v.powder === this.turnNo && md.t === 'FIRE') {
      await this.say('분진이 기술에 옮겨붙어 폭발했다!');
      if (this.ab(user) !== 'MAGICGUARD') await this.damage(user, Math.max(1, Math.floor(mon.maxhp / 4)));
      await this.moveFailed(c); return;
    }
    if (this.weatherMod(md.t) === 0 && !h.noSunPenalty) { await this.say(md.t === 'FIRE' ? '강한 비에 불꽃 공격이 사그라들었다!' : '아주 강한 햇살에 물 공격이 증발했다!'); await this.moveFailed(c); return; }
    const eff = c.eff = this.effOf(c);
    if (eff === 0) { await this.say(target.name + '에게는 효과가 없는 것 같다...'); await this.moveFailed(c); return; }
    if (h.ohko && this.ab(target) === 'STURDY' && !h.moldBreaker) { await this.abPop(target, J.eunneun(target.name) + ' 공격을 버텼다!'); await this.moveFailed(c); return; }
    // 반격류 (카운터·미러코트·메탈버스트·되갚기): 이번 턴 받은 데미지로
    if (h.counter !== undefined) {
      const ld = user.v.lastDmg;
      if (!ld || ld.turn !== this.turnNo || ld.by !== target || (h.counter !== 2 && ld.cat !== h.counter)) { await this.say(failMsg); await this.moveFailed(c); return; }
      c.fixed = h.counter === 2 ? Math.floor(ld.dmg * 1.5) : ld.dmg * 2;
    }
    // 미래예지·파멸의소원: 2턴 뒤 끝에 맞음
    if (h.status2) {
      if (this.sf[tside].future) { await this.say(failMsg); await this.moveFailed(c); return; }
      const r = this.calcDamage(user, target, md, f);
      this.sf[tside].future = { t: 3, dmg: r.dmg, move: md.name };
      await this.say(jEun(user.name) + ' 미래를 내다보았다!');
      user.v.lastFailed = false; return;
    }
    if (h.before) await h.before(c);
    if (h.skipDamage && await h.skipDamage(c)) { user.v.lastFailed = false; return; }
    const hits = h.hits ? h.hits(c) : /^HitTwoTimes/.test(f) ? 2 : /^HitThreeTimes/.test(f) ? 3 : /^HitTwoToFiveTimes/.test(f) ? this.multiHits(user) : 1;
    let total = 0, hitCount = 0, subHit = false;
    const bypassSub = isSound(md) || h.bypassSub || this.ab(user) === 'INFILTRATOR';
    for (let i = 0; i < hits; i++) {
      c.hit = i;
      if (target.mon.fainted || user.mon.fainted) break;
      if (i > 0 && h.perHitAcc && !this.alwaysHits(c) && !this.accRoll(c)) break;
      await this.playAnim(md.t, tside, md.c, animId, side);
      const r = this.calcDamage(user, target, md, f);
      if (target.v.sub > 0 && !bypassSub) {
        const d = Math.min(r.dmg, target.v.sub); target.v.sub -= d; subHit = true;
        Audio2.se('Battle damage normal'); await this.shake(tside);
        await this.say('대타가 ' + target.name + ' 대신 공격을 받았다!');
        if (target.v.sub <= 0) { target.v.sub = 0; await this.say(target.name + '의 대타는 사라져 버렸다...'); }
        total += d; hitCount++;
        if (r.crit) await this.say('급소에 맞았다!');
        continue;
      }
      let dmg = r.dmg;
      if (h.falseSwipe && dmg >= target.mon.hp) dmg = target.mon.hp - 1;
      const d = await this.damage(target, dmg, eff);
      total += d; hitCount++;
      target.v.lastDmg = { dmg: d, cat: md.c, by: user, turn: this.turnNo };
      if (target.v.bide) { target.v.bide.dmg += d; target.v.bide.by = user; }
      target.mon._rageHits = (target.mon._rageHits || 0) + 1;
      if (target.v.rage && !target.mon.fainted) { await this.say(target.name + '의 분노의 불이 타올랐다!'); await this.changeStages(target, ['atk'], 1, true); }
      if (target.v.beakBlast && isContact(md) && !user.mon.fainted) await this.inflict(user, 'BRN');
      if ((md.t === 'FIRE' || THAW_MOVES.includes(moveId)) && target.mon.status === 'FRZ' && !target.mon.fainted) { target.mon.status = null; await this.say(target.name + '의 얼음이 녹았다!'); }
      if (r.crit) await this.say('급소에 맞았다!');
    }
    c.subHit = subHit; c.dealt = total;
    if (eff > 1) await this.say('효과가 굉장했다!');
    else if (eff < 1) await this.say('효과가 별로인 듯하다...');
    if (hits > 1) await this.say(hitCount + '번 맞았다!');
    if (h.ohko && target.mon.fainted) await this.say('일격필살!');
    // 길동무·원한
    if (target.mon.fainted && target.v.destiny && !user.mon.fainted) { await this.say(jEun(target.name) + ' ' + jEul(user.name) + ' 길동무로 삼았다!'); await this.damage(user, user.mon.hp); }
    if (target.mon.fainted && target.v.grudge) { const mv = mon.moves.find(m => m.id === moveId); if (mv) { mv.pp = 0; await this.say(user.name + '의 ' + J.eunneun(md.name) + ' 원한으로 PP가 0이 되었다!'); } }
    user.v.lastFailed = false;
    this.lastMoveThisTurn = moveId;
    if (f === 'MaxMove') { await this.applyMaxEffect(user, target, md.key); return; }
    await this.afterDamage(user, target, md, f, total, subHit);
    // 계속 쓰는 기술 (역린·구르기·소란)
    if (h.lockStart && !user.mon.fainted) {
      const L = user.v.lock;
      if (!L || L.id !== moveId) user.v.lock = Object.assign({ id: moveId, n: 1 }, h.lockStart(c));
      else { L.n++; L.t--; }
      const L2 = user.v.lock;
      if (L2.t <= 0) {
        user.v.lock = null;
        if (L2.uproar) await this.say(user.name + '의 소란이 잠잠해졌다!');
        if (L2.confuse && !user.v.confuse) { await this.say(jEun(user.name) + ' 지쳐서 혼란에 빠졌다!'); user.v.confuse = 2 + rand(4); }
      }
    }
    // 유턴·볼트체인지·퀵턴: 맞힌 뒤 교체 (상대가 더 없으면 그대로)
    if (h.pivot && !user.mon.fainted && !(target.mon.fainted && !this.benchOf(tside).length)) await this.pivot(user);
  },
  // ---------- 데미지 계산 ----------
  calcDamage(user, target, md, f) {
    const c = this._c && this._c.u === user && this._c.t === target ? this._c : null;
    const h = (c && c.fx) || MOVE_FX[f] || {};
    const L = user.mon.level;
    if (c && c.fixed !== undefined) return { dmg: Math.max(1, c.fixed), crit: false };
    if (c && h.dmg) return { dmg: Math.max(1, h.dmg(c)), crit: false };
    if (f === 'FixedDamageUserLevel') return { dmg: L, crit: false };
    if (f === 'FixedDamageHalfTargetHP') return { dmg: Math.max(1, Math.floor(target.mon.hp / 2)), crit: false };
    if (f === 'FixedDamage20') return { dmg: 20, crit: false };
    if (f === 'FixedDamage40') return { dmg: 40, crit: false };
    let P = c && h.power ? h.power(c) : md.p;
    if (P <= 1 && !(c && h.power)) P = 60;
    if (c) {
      if (TRAMPLE_MOVES.includes(c.id) && target.v.minimized) P *= 2;
      if (user.v.charge && md.t === 'ELECTRIC') P *= 2;
      if (this._meFirst) P = Math.floor(P * 1.5);
      if (c.ate) P = Math.floor(P * 1.2);
    }
    P = Math.floor(P * this.abAttackMod(user, target, md, P));
    if (md.t === 'ELECTRIC' && this.field.mud) P = Math.floor(P / 3);
    if (md.t === 'FIRE' && this.field.water) P = Math.floor(P / 3);
    const phys = md.c === 0;
    const critStage = ((md.fl || []).includes('HighCriticalHitRate') ? 1 : 0) + (user.v.focus ? 2 : 0) + (this.ab(user) === 'SUPERLUCK' ? 1 : 0) + (['SCOPELENS', 'RAZORCLAW'].includes(user.mon.item) ? 1 : 0);
    let crit = !!h.crit || user.v.laser > 0 || f === 'AlwaysCriticalHit' || rnd() < [1 / 24, 1 / 8, 1 / 2, 1][Math.min(3, critStage)];
    if (['BATTLEARMOR', 'SHELLARMOR'].includes(this.ab(target)) || this.sf[this.sideOf(target)].lucky) crit = false;
    // 공격·방어에 쓰는 능력치 (속임수: 상대 공격 / 바디프레스: 내 방어 / 사이코쇼크: 상대 방어)
    const src = h.atkFrom === 'target' ? target : user;
    const ai = h.atkStat || (phys ? 1 : 3), di = h.defStat || (phys ? 2 : 4);
    const SK = { 1: 'atk', 2: 'def', 3: 'spa', 4: 'spd' };
    let aS = src.st[SK[ai]], dS = target.st[SK[di]];
    if (crit) { aS = Math.max(0, aS); dS = Math.min(0, dS); }
    if (/IgnoreTargetDefSpDefEvaStatStages/.test(f)) dS = 0;
    if (this.ab(target) === 'UNAWARE') aS = 0;
    if (this.ab(user) === 'UNAWARE') dS = 0;
    const A = this.statOf(src, ai) * stageMul(aS);
    let D = this.statOf(target, di) * stageMul(dS);
    if (this.weatherIs('SAND') && di === 4 && this.types(target).includes('ROCK')) D *= 1.5;   // 모래바람: 바위 특수방어 1.5배
    if (this.weatherIs('SNOW') && di === 2 && this.types(target).includes('ICE')) D *= 1.5;    // 설경: 얼음 방어 1.5배
    let dmg = Math.floor(Math.floor(Math.floor(2 * L / 5 + 2) * P * A / Math.max(1, D)) / 50) + 2;
    // 원작 순서: 날씨 → 급소 → 난수 → 자속 → 상성 → 화상 → 벽·기타
    let wm = this.weatherMod(md.t);
    if (h.noSunPenalty && wm < 1 && md.t === 'WATER') wm = 1.5;
    dmg = Math.floor(dmg * wm);
    if (crit) dmg = Math.floor(dmg * (this.ab(user) === 'SNIPER' ? 2.25 : 1.5));
    dmg = Math.floor(dmg * (85 + rand(16)) / 100);
    dmg = Math.floor(dmg * this.stab(user, md.t));
    const eff = c ? c.eff : typeEffect(md.t, this.types(target));
    dmg = Math.floor(dmg * eff);
    if (phys && user.mon.status === 'BRN' && this.ab(user) !== 'GUTS' && !h.ignoreBurn) dmg = Math.floor(dmg / 2);
    dmg = Math.floor(dmg * this.abDefenseMod(user, target, md, eff));
    const sc = this.screens && this.screens[this.sideOf(target)];
    if (sc && !crit && this.ab(user) !== 'INFILTRATOR' && (sc.veil || (phys && sc.reflect) || (!phys && sc.light))) dmg = Math.floor(dmg / 2);
    // 필드: 땅에 있는 사용자의 같은 타입 기술 1.3배, 미스트필드는 땅에 있는 상대가 받는 드래곤 기술 절반
    const T = this.field.terrain;
    if (T && T !== 'MISTY' && this.grounded(user) && TERRAIN_TYPE[T] === md.t) dmg = Math.floor(dmg * 1.3);
    if (T === 'MISTY' && md.t === 'DRAGON' && this.grounded(target)) dmg = Math.floor(dmg / 2);
    if (target.v.glaive) dmg *= 2;
    if (c && h.mod) dmg = Math.floor(dmg * h.mod(c));
    return { dmg: Math.max(1, dmg), crit };
  },
  // ---------- 변화 기술 ----------
  statusFromCode(f) {
    if (/BadPoisonTarget/.test(f)) return 'TOX';
    if (/PoisonTarget/.test(f)) return 'PSN';
    if (/BurnTarget/.test(f)) return 'BRN';
    if (/ParalyzeTarget/.test(f)) return 'PAR';
    if (/SleepTarget/.test(f)) return 'SLP';
    if (/FreezeTarget/.test(f)) return 'FRZ';
    if (/ConfuseTarget/.test(f)) return 'CONFUSE';
    if (/FlinchTarget/.test(f)) return 'FLINCH';
    return null;
  },
  // 능력 변화 코드 해석 → [{who, stats, n}, ...] (껍질깨기처럼 여러 단계가 붙은 코드도 읽음)
  parseStatCode(f) {
    const re = /(Raise|Lower)(User|Target)|((?:MainStats|SpAtk|SpDef|Attack|Atk|Defense|Def|Speed|Spd|Accuracy|Acc|Evasion|Eva)+)(\d)/y;
    const out = []; let dir = 0, who = null, t;
    while ((t = re.exec(f))) {
      if (t[1]) { dir = t[1] === 'Raise' ? 1 : -1; who = t[2]; continue; }
      if (!who) break;
      const stats = []; const tr = /MainStats|SpAtk|SpDef|Attack|Atk|Defense|Def|Speed|Spd|Accuracy|Acc|Evasion|Eva/g; let k;
      while ((k = tr.exec(t[3]))) stats.push(...STAT_TOKEN[k[0]]);
      out.push({ who, stats, n: dir * parseInt(t[4]) });
    }
    if (!out.length) return null;
    out.ifFaint = /IfTargetFaints/.test(f); out.ifAttract = /IfCanAttract/.test(f);
    out.hpCost = /LoseHalfOfTotalHP/.test(f) ? 2 : /LoseThirdOfTotalHP/.test(f) ? 3 : 0;
    return out;
  },
  async applyStatCode(sc, user, target, silent) {
    let any = false;
    for (const s of sc) {
      const b = s.who === 'User' ? user : target;
      if (b.mon.fainted) continue;
      if (await this.changeStages(b, s.stats, s.n, silent)) any = true;
    }
    return any;
  },
  oppositeGender(a, b) { const x = a.mon.gender, y = b.mon.gender; return x !== 'N' && y !== 'N' && !!x && !!y && x !== y; },
  async statusEffect(user, target, md, f) {
    const c = this._c, h = (c && c.fx) || {};
    if (h.status) return await h.status(c);
    const sc = this.parseStatCode(f), st = h.st ? h.st(c) : this.statusFromCode(f);
    if (sc && !st) {
      if (sc.ifAttract && !this.oppositeGender(user, target)) return false;
      if (sc.hpCost) {
        const cost = Math.floor(user.mon.maxhp / sc.hpCost);
        if (user.mon.hp <= cost) return false;
        if (!(await this.applyStatCode(sc, user, target))) return false;
        await this.damage(user, cost); return true;
      }
      return await this.applyStatCode(sc, user, target);
    }
    if (st) {
      if (typeEffect(md.t, this.types(target)) === 0 && md.t !== 'NORMAL') { await this.say(target.name + '에게는 효과가 없는 것 같다...'); return null; }
      const ok = await this.inflict(target, st, true);
      if (sc && ok) await this.applyStatCode(sc, user, target);
      return ok ? true : null;
    }
    await this.say('하지만 아무 일도 일어나지 않았다!');
    return true;
  },
  // ---------- 맞힌 뒤 효과 ----------
  async afterDamage(user, target, md, f, dealt) {
    const c = this._c && this._c.u === user ? this._c : { b: this, u: user, t: target, md, f, fx: MOVE_FX[f] || {}, side: this.sideOf(user), tside: this.sideOf(target) };
    const h = c.fx, subHit = !!c.subHit;
    if (dealt > 0 && !subHit) await this.abContact(user, target, md);
    // 흡수 (회복봉인이면 못 함)
    const drain = /HealUserByHalfOfDamageDone/.test(f) ? 1 / 2 : /HealUserByThreeQuartersOfDamageDone/.test(f) ? 3 / 4 : 0;
    if (drain && dealt > 0 && !user.mon.fainted && !user.v.healBlock) { if (await this.heal(user, Math.max(1, Math.floor(dealt * drain)))) await this.say(target.name + '의 체력을 흡수했다!'); }
    // 반동
    let recoil = 0;
    if (/RecoilQuarterOfDamageDealt/.test(f)) recoil = dealt / 4;
    else if (/RecoilThirdOfDamageDealt/.test(f)) recoil = dealt / 3;
    else if (/RecoilHalfOfDamageDealt/.test(f)) recoil = dealt / 2;
    if (c.id === 'STRUGGLE') recoil = user.mon.maxhp / 4;
    if (['ROCKHEAD', 'MAGICGUARD'].includes(this.ab(user)) && c.id !== 'STRUGGLE') recoil = 0;
    if (recoil > 0 && !user.mon.fainted) { await this.say(jEun(user.name) + ' 반동으로 데미지를 입었다!'); await this.damage(user, Math.max(1, Math.floor(recoil))); }
    if (/UserFaints/.test(f) && !user.mon.fainted) await this.damage(user, user.mon.hp);
    if (f === 'AttackAndSkipNextTurn') user.v.recharge = true;
    // 조이기류: 4~5턴 동안 매 턴 1/8, 교체 불가
    if (/^BindTarget/.test(f) && !subHit && !target.mon.fainted && !target.v.bound) { target.v.bound = 4 + rand(2); target.v.boundBy = user; await this.say(jEun(target.name) + ' 조임을 당했다!'); }
    if (f === 'SwitchOutTargetDamagingMove' && dealt > 0 && !subHit && !target.mon.fainted && !user.mon.fainted) { await this.forceSwitch(target); return; }
    if (h.after) await h.after(c);
    if (h.noGeneric) return;
    // 부가 효과 (대타가 맞았으면 상대에게 거는 효과는 없음)
    if (target.mon.fainted && !/User/.test(f)) return;
    if (subHit && !/^(Raise|Lower)User/.test(f)) return;
    let ch = md.ec > 0 ? md.ec / 100 : 1;
    if (this.ab(user) === 'SERENEGRACE') ch *= 2;
    if (this.ab(user) === 'SHEERFORCE' && md.ec > 0) ch = 0;
    if (this.ab(target) === 'SHIELDDUST' && md.ec > 0) ch = 0;
    if (h.stIf && !h.stIf(c)) ch = 0;
    const st = h.st ? h.st(c) : this.statusFromCode(f);
    if (st && chance(ch)) {
      if (st === 'FLINCH') { if (this.movedFirst(user)) target.v.flinch = true; }
      else await this.inflict(target, st);
    }
    const sc = this.parseStatCode(f);
    if (sc && (!sc.ifFaint || target.mon.fainted) && chance(ch)) await this.applyStatCode(sc, user, target, true);
  },
  // ---------- 턴 끝 ----------
  async endOfTurn() {
    await this.weatherEndTurn();
    for (const side of ['p', 'f']) {
      const s = this.sf[side], b = this[side];
      // 미래예지
      if (s.future && --s.future.t <= 0) { const fu = s.future; s.future = null; if (b && !b.mon.fainted) { await this.say(jEun(b.name) + ' ' + fu.move + ' 공격을 받았다!'); await this.damage(b, fu.dmg); } }
      // 소원
      if (s.wish && --s.wish.t <= 0) { const w = s.wish; s.wish = null; if (b && !b.mon.fainted && b.mon.hp < b.mon.maxhp && !b.v.healBlock) { await this.heal(b, w.amt); await this.say(w.name + '의 소원이 이루어졌다!'); } }
    }
    for (const side of ['p', 'f']) {
      const b = this[side]; if (!b || b.mon.fainted) continue;
      const m = b.mon, guard = this.ab(b) === 'MAGICGUARD', o = this[side === 'p' ? 'f' : 'p'];
      if (b.dyna > 0 && b.dyna < 99 && --b.dyna === 0) await this.endDynamax(side);
      if (this.field.terrain === 'GRASSY' && this.grounded(b) && m.hp < m.maxhp && !b.v.healBlock) { if (await this.heal(b, Math.max(1, Math.floor(m.maxhp / 16)))) await this.say(b.name + '의 체력이 그래스필드로 회복되었다!'); }
      await this.abEndTurn(b);
      if (m.item === 'LEFTOVERS' && !this.field.magic && m.hp < m.maxhp && !b.v.healBlock) { if (await this.heal(b, Math.max(1, Math.floor(m.maxhp / 16)))) await this.say(jEun(b.name) + ' 먹다남은음식으로 조금 회복했다.'); }
      if (b.v.aquaRing && m.hp < m.maxhp && !b.v.healBlock) { if (await this.heal(b, Math.max(1, Math.floor(m.maxhp / 16)))) await this.say(b.name + '의 아쿠아링이 체력을 회복시켰다!'); }
      if (b.v.ingrain && m.hp < m.maxhp && !b.v.healBlock) { if (await this.heal(b, Math.max(1, Math.floor(m.maxhp / 16)))) await this.say(jEun(b.name) + ' 뿌리로 양분을 흡수했다!'); }
      if (!guard) {
        if (this.ab(b) === 'POISONHEAL' && (m.status === 'PSN' || m.status === 'TOX')) { if (await this.heal(b, Math.floor(m.maxhp / 8))) await this.abPop(b, '독으로 체력을 회복했다!'); }
        else if (m.status === 'BRN') { await this.playCommonAnim('Burn', this.sideOf(b)); await this.say(jEun(b.name) + ' 화상 데미지를 입었다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 16))); }
        else if (m.status === 'PSN') { await this.playCommonAnim('Poison', this.sideOf(b)); await this.say(jEun(b.name) + ' 독에 의한 데미지를 입었다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 8))); }
        else if (m.status === 'TOX') { await this.playCommonAnim('Toxic', this.sideOf(b)); b.v.toxic = (b.v.toxic || 1); await this.say(jEun(b.name) + ' 독에 의한 데미지를 입었다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp * Math.min(15, b.v.toxic) / 16))); b.v.toxic++; }
        if (m.fainted) continue;
        if (b.v.seeded && o && !o.mon.fainted) {
          const d = await this.damage(b, Math.max(1, Math.floor(m.maxhp / 8)));
          await this.say('씨뿌리기가 ' + b.name + '의 체력을 빼앗는다!');
          if (!o.v.healBlock) await this.heal(o, d);
        }
        if (m.fainted) continue;
        if (b.v.nightmare) { if (m.status !== 'SLP') b.v.nightmare = false; else { await this.say(jEun(b.name) + ' 악몽에 시달리고 있다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 4))); } }
        if (m.fainted) continue;
        if (b.v.cursed) { await this.say(jEun(b.name) + ' 저주를 받고 있다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 4))); }
        if (m.fainted) continue;
        if (b.v.bound > 0) {
          b.v.bound--;
          if (b.v.bound === 0 || (b.v.boundBy && (b.v.boundBy.mon.fainted || b.v.boundBy !== o))) { b.v.bound = 0; await this.say(jEun(b.name) + ' 조이기에서 풀려났다!'); }
          else { await this.say(jEun(b.name) + ' 조이기 데미지를 입고 있다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / 8))); }
        }
        if (m.fainted) continue;
        if (b.v.saltCure) { const big = this.types(b).some(t => t === 'WATER' || t === 'STEEL'); await this.say(jEun(b.name) + ' 소금절이 데미지를 입고 있다!'); await this.damage(b, Math.max(1, Math.floor(m.maxhp / (big ? 4 : 8)))); }
        if (m.fainted) continue;
      }
      if (b.v.octolock) { if (b.v.octolock !== o || o.mon.fainted) b.v.octolock = null; else { const sv = this._actor; this._actor = o; await this.changeStages(b, ['def', 'spd'], -1, true); this._actor = sv; } }
      if (b.v.syrup > 0) { b.v.syrup--; if (o && !o.mon.fainted) { const sv = this._actor; this._actor = o; await this.changeStages(b, ['spe'], -1, true); this._actor = sv; } }
      // 하품: 다음 턴 끝에 잠듦
      if (b.v.yawn && --b.v.yawn === 0) { const sv = this._actor; this._actor = null; await this.inflict(b, 'SLP'); this._actor = sv; }
      // 멸망의노래
      if (b.v.perish) { b.v.perish--; await this.say(b.name + '의 멸망의 카운트가 ' + ['0이', '1이', '2가', '3이'][b.v.perish] + ' 되었다!'); if (b.v.perish === 0) await this.damage(b, m.hp); }
      if (m.fainted) continue;
      // 턴 수가 정해진 효과
      const tick = async (k, msg) => { if (b.v[k] > 0 && --b.v[k] === 0 && msg) await this.say(msg); };
      await tick('taunt', b.name + '의 도발 효과가 풀렸다!');
      if (b.v.encore) { const em = m.moves.find(x => x.id === b.v.encore.id); if (--b.v.encore.t <= 0 || !em || em.pp <= 0) { b.v.encore = null; await this.say(b.name + '의 앙코르 상태가 풀렸다!'); } }
      if (b.v.disabledT && --b.v.disabledT === 0) { b.v.disabled = null; await this.say(b.name + '의 사슬묶기가 풀렸다!'); }
      await tick('healBlock', b.name + '의 회복봉인이 풀렸다!');
      await tick('embargo', jEun(b.name) + ' 다시 도구를 쓸 수 있게 되었다!');
      await tick('magnetRise', b.name + '의 전자부유가 끝났다!');
      await tick('telekinesis', jEun(b.name) + ' 텔레키네시스에서 풀려났다!');
      await tick('throatChop'); await tick('charge'); await tick('laser'); await tick('lockOn');
    }
    // 우리 편·상대 편 바닥
    for (const side of ['p', 'f']) {
      const sc = this.screens[side], s = this.sf[side], who = side === 'p' ? '우리 편' : '상대 편';
      for (const [k, nm] of [['reflect', '리플렉터'], ['light', '빛의장막'], ['veil', '오로라베일']]) if (sc[k] && --sc[k] === 0) await this.say(who + '의 ' + nm + J.iga(nm).slice(nm.length) + ' 사라졌다!');
      for (const [k, nm] of [['tailwind', '순풍'], ['safeguard', '신비의부적'], ['mist', '흰안개'], ['lucky', '행운주문']]) if (s[k] && --s[k] === 0) await this.say(who + '의 ' + nm + J.iga(nm).slice(nm.length) + ' 멈췄다!');
      s.crafty = s.quickGuard = s.wideGuard = s.matBlock = false;
      if (s.gmax) for (const k in s.gmax) {
        const g = s.gmax[k], b = this[side];
        if (b && !b.mon.fainted && g.dmg && !(g.immune || []).some(t => this.types(b).includes(t))) { await this.say(jEun(b.name) + ' ' + g.name + '에 휘말렸다!'); await this.damage(b, Math.max(1, Math.floor(b.mon.maxhp / 6))); }
        if (g.t > 0 && --g.t === 0) delete s.gmax[k];
      }
    }
    // 필드
    const F = this.field;
    if (F.terrain && --F.terrainT <= 0) await this.endTerrain();
    if (F.trickRoom && --F.trickRoom === 0) await this.say('뒤틀린 시공이 원래대로 돌아왔다!');
    if (F.gravity && --F.gravity === 0) await this.say('중력이 원래대로 돌아왔다!');
    if (F.wonder && --F.wonder === 0) await this.say('원더룸이 사라져 방어와 특수방어가 원래대로 돌아왔다!');
    if (F.magic && --F.magic === 0) await this.say('매직룸이 사라져 도구의 효과가 돌아왔다!');
    if (F.mud && --F.mud === 0) await this.say('흙놀이의 효과가 사라졌다!');
    if (F.water && --F.water === 0) await this.say('물놀이의 효과가 사라졌다!');
    if (F.fairyLock) F.fairyLock--;
    F.ionDeluge = false;
    for (const side of ['p', 'f']) {
      const b = this[side]; if (!b) continue;
      b.v.protect = null; b.v.endure = false; b.v.flinch = false; b.v.roost = false; b.v.electrify = false; b.v.shellTrap = false; b.v.beakBlast = false;
    }
  },
});
