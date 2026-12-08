# 변경 기록 — 포켓몬스터 아스테라

버전 규칙: 작은 수정 `x.x.1` · 새 기능 `x.1.x` · 구조·저장 방식 변경 `1.x.x`
플레이: https://domang.org/pokemon · 이 저장소는 domang 저장소(andomang/domang)의 `pokemon/` 폴더를 그대로 옮긴 것입니다.

## 2.4.0 — 2026-12-09

- 기술별 연출: 원작 PkmnAnimations.rxdata 를 `rasp/tools/convert-astera-anims.mjs` 로 JSON 변환(에셋 폴더 `Data/anim/`, 저장소에는 없음) → `game/moveanim.js` 가 원작 재생 규칙(초당 20장, 192px 칸, 기준점 변환, 합성·색·톤, 효과음·번쩍임, 타일 배경·덮개)대로 재생. 상대 쪽 전용(OppMove) 연출 우선, 없으면 예전 타입별 연출
- 공통 연출 연결: 능력 변화(1번만), 상태이상·혼란·헤롱헤롱, 턴 끝 화상·독, 회복, 날씨, 필드
- 다듬기: 타입 색 빛(배경 overlay + 대상 위치 빛 번짐, 고스트·악은 어둡게), 명중 때 대상 번쩍임 + 2px 격자 파편 + 화면 흔들림(전투 장면만, HP 칸 제외)
- 개체값 페이지 배경 bg_3 → bg_2(노트 칸)로, 육각형은 오른쪽 노트 칸에, 왼쪽은 포켓몬 그림
- 에셋 위치: `../Pokemon Another Red_PWT_250821/` → `game/art/` (서버에서는 버전 밖 `/pokemon/game/art/`, astera-server 표시로 구분). art 의 Audio·Graphics·Fonts·Data 는 .gitignore. 기술 연출 미리 받기: 월드 시작 3초 뒤 파티, 전투 전환 중 양쪽
## 2.3.0 — 2026-12-09

- 포켓몬 정보 화면에 "개체값" 페이지 추가 (정보 → 개체값 → 능력치 → 기술). 왼쪽은 HP·공격·방어·스피드·특방·특공 순 육각형 그래프(절반 해상도에 직접 점을 찍어 2배로 키운 픽셀 그림), 오른쪽은 능력치별 개체값과 판정, 아래에 몇 V·합계. 31 은 금색
- 능력치 페이지 왼쪽 아래의 "개체값 합계" 줄은 개체값 페이지로 옮김
- 기술 이펙트가 안 보이던 문제: playAnim 이 그림을 8프레임만 기다리고 없으면 건너뜀 → 전투 시작 때 타입별 이펙트 그림 미리 받기 + 최대 60프레임 대기. 한 장당 2→3프레임으로 느리게

## 2.2.1 — 2026-12-09

- 기존 기록 대응: R8·R9 트리거 조건에 `!Flags.has('legend_KYOGRE')` / `!Flags.has('legend_GROUDON')` 추가 (균열 지대에서 잡으면 남는 플래그, 처음부터 있던 것). 그란돈 장면의 "바다의 왕에 이어"는 `kyogre_wake` 가 있을 때만

## 2.2.0 — 2026-12-09

- 스토리 전설 가이오가 (`story.js`): `LEGENDS` 의 KYOGRE 를 RIFT_SEA Lv.70(쪽빛 구슬 필요·강제 원시회귀) → R8 Lv.53(`kyogre_wake` 플래그, 그 전엔 숨김, 강제 원시회귀 없음)으로 옮김. R8 북쪽(y=3)·남쪽(y=h-4) 가로줄 트리거(배지 6개) → `SCRIPTS.kyogreWake`: 폭우 연출, 낚시꾼이 균열단과 쪽빛 구슬 이야기를 하고 떠남, 쪽빛 구슬이 있으면 반응 문구. 플래그를 먼저 세움. 균열 지대: 태고의 바다에는 이제 필드 전설이 없음
- `main.js`: 말풍선("!") 위치를 포켓몬 그림(follower·wild)의 실제 불투명한 맨 위 줄 기준으로 계산 (`opaqueTop()`, 그림 칸·방향마다 한 번 계산해 저장). 필드 그림 칸 위쪽이 투명 여백이라 예전엔 한참 위에 떴음

## 2.1.0 — 2026-12-09

- 풀숲에 보이는 야생 포켓몬 (`main.js`): `World.tickSyms()` 가 걸음마다 8% 확률로 플레이어 근처(3칸 이상 떨어진) 풀숲에 최대 3마리 생성. 조우 굴림은 `World.rollWild()` 로 빼서 보이지 않는 조우와 공용 (스프레이·관리자 "야생 안 나옴" 치트 적용, 전설·환상은 보이게 내보내지 않음). 풀숲 안에서만 돌아다니고, 120~240걸음 뒤 화면 밖에 있으면 사라짐. 말 걸기·부딪히기 → `symBattle()` (울음소리 + "!" + 전투, 전투 뒤 사라짐). 맵을 옮기면 비움
- 스토리 전설 그란돈 (`story.js`): `LEGENDS` 의 GROUDON 을 RIFT_SEA Lv.70(붉은 구슬 필요·강제 원시회귀) → R9 Lv.55(`groudon_wake` 플래그, 그 전엔 숨김, 강제 원시회귀 없음)로 옮김. R9 서쪽 x=3 줄 트리거(배지 7개) → `SCRIPTS.groudonWake`: 지진 연출, 균열단 조무래기가 "보스가 시원의 길에서 결정을 깨우는 여파로 대지의 왕이 깨어났다"고 알리고 도망, 붉은 구슬이 있으면 반응 문구. 플래그를 먼저 세워 도중 새로고침해도 그란돈은 남음. 레쿠쟈 조건(가이오가·그란돈 포획)은 그대로
- 이로치 야생 포켓몬은 필드 그림도 이로치, 반짝임 표시 (`shiny.js`)
- 스타팅 직후 새로고침 버그: 페이지를 벗어날 때 자동 저장은 이벤트 진행 중(`world.busy`)이면 하지 않음. 라이벌 첫 전투를 `SCRIPTS.labRivalBattle` 로 빼서, 스타팅만 있고 `rival1` 이 없는 기록은 연구소 라이벌에게 말을 걸면 이어서 진행
- `core.js img()`: 받기 실패한 그림은 5초 뒤 다시 받음 (최대 3번). 예전엔 한 번 실패하면 계속 실패로 기억해서 포켓몬 그림이 안 나왔음

## 2.0.0 — 2026-12-08

- 새 파일 `game/moves.js` (battle.js 바로 다음에 불러옴): 효과 코드별 훅 표 `MOVE_FX` (fail·charge·acc·power·type·cat·hits·dmg·mod·status·after·before·skipDamage·preTurn·lockStart·pivot·counter·ohko 등)로 509종 코드 전부 처리. 이번에 동작이 바뀐 기술은 domang 변경 기록 1.21.0 에 분류별로 적음
- Battle 의 chooseAction·foeChooseMove·doTurn·useMove·calcDamage·statusEffect·afterDamage·endOfTurn 을 moves.js 로 옮겨 다시 씀 (battle.js 에서 옛 메서드 삭제). useMove(user, target, id, slot, opt{called,bounced,pursuit}) — forms.js·evolution.js 래퍼도 opt 를 넘김
- 새 상태: `moveStateInit()` — turnNo, field(terrain·trickRoom·gravity·wonder·magic·mud·water·fairyLock·ionDeluge), sf[p/f](바닥 설치·순풍·신비의부적·흰안개·행운주문·소원·미래예지·가드류), faintTurn, itemSnap/keepItem. Battler.tt(이번 턴 기록), Battler.restore()(변신·흉내내기 되돌림)
- battle.js: inflict 에 ATTRACT(헤롱헤롱)·신비의부적·미스트/일렉트릭필드·소란, changeStages 에 흰안개·tt.statUp/statDown, damage 에 tt.hurt, checkFaints 에 faintTurn·나오자마자 함정에 쓰러지는 경우, finish 에 도구 되돌리기·고양이돈받기, 해피타임 상금 2배
- gimmick.js: onEntry 첫 단계로 entryEffects(바닥 함정·치유소원), types() 가 v.types·날개쉬기·v.addType 반영, SNOW 날씨, 다이맥스 기술 4종이 필드 설치
- ability.js: ab() 가 v.abilNull·v.abil 반영, CUTECHARM → ATTRACT, SNOWWARNING → SNOW, 눈치우기·아이스바디가 눈에서도
- 검사: 브라우저 없이 게임 스크립트를 불러 기술 920개 × (야생·트레이너·상대 사용) 3턴씩 실행, 2,763회 오류 0

## 1.9.1 — 2026-12-08

- Battle.parseStatCode: (Raise|Lower)(User|Target)<스탯들><숫자> 구간을 여러 번 읽어 배열로 반환하고 뒤에 붙은 다른 효과 이름은 무시. 예전엔 숫자로 끝나는 단순 코드만 읽어서 웅크리기(…CurlUpUser)·껍질깨기 등이 "공격 +1" 대체 처리로 빠졌음. applyStatCode 로 적용, IfTargetFaints(마지막 일격)·IfCanAttract(유혹)·LoseHalf/ThirdOfTotalHP(체력 소모) 조건 처리. 상태이상이 같이 붙은 뽐내기류는 기존 상태이상 분기로
- afterDamage: LowerUserDefSpDef1 를 따로 한 번 더 적용하던 줄 삭제 (인파이트 2랭크 하락)
- TwoTurnAttackOneTurnInSun: 날씨 SUN/HSUN 이면 모으는 턴 없이 발사
- CUTECHARM: Battle.oppositeGender 로 성별이 다를 때만
- places.js decorateRoom: 없는 변수 mode 참조로 ReferenceError → 실내 장식이 통째로 빠지던 문제
- 옵션 runToggle: Shift keydown 마다 Input.held.run 토글, keyup 무시 (ui.js 설정창·panel.js)
- magmaGate: 빠진 배지 목록 표시

## 1.9.0 — 2026-12-08

- 빙판 미끄러짐: onStepEnd 에서 지형 태그 12(빙판)면 World.slide() 로 같은 방향 한 칸 더 (벽·사람·문·출구·맵 끝이면 멈춤). 속도 4, Char.sliding 이면 걷는 모션 대신 0번 프레임. 미끄러지는 중엔 조우·트레이너 판정 건너뜀
- makeCaveTemplate: 폭 1칸 벽은 왼쪽 테두리 열 타일로 (가운데 열 타일은 통행 가능이라 벽 속으로 들어갈 수 있었음). 바위굴 (10,4) 벽을 2칸으로

## 1.8.0 — 2026-12-08

- 눈 지역: weather 'snow' 맵(FROST·R6)은 getTileset(id, snow) 로 타일셋·오토타일·장식·나무 그림의 초록 픽셀을 snowRecolor(밝기별 청록→눈빛 단계 색)로 칠해 그림. 픽셀 읽기가 막히면 원래 색
- 동굴: makeCaveTemplate(rows, 'rock'|'ice') 가 ASCII 지도를 Caves 타일셋(22) 실내 템플릿으로 만듦 ('#' 벽 9칸 세트, ',' 밝은 바닥/빙판, '~' 물 오토타일, 'c'/'r'/'p'/'o' 장식, 'X' 출구). landmarks.js 에서 CAVE_R5 바위굴·CAVE_R6 얼음굴을 INTERIORS/INTERIOR_DEFS 로 등록
- 동굴 입구: STAMPS.cave (ts: 22) — 다른 타일셋 조각은 m.xtiles 로 그리고 문 칸 말고는 막음
- 동굴 안(def.cave)은 terrain 과 상관없이 5% 조우. 탈출 로프는 동굴에서 exitInterior
- 소리 끄기: Audio2.setVol 이 볼륨과 함께 muted 를 걸고(모바일은 volume 무시), 저장 파일의 옵션이 기기에 저장된 최신 옵션을 덮어쓰지 않게 합침

## 1.7.0 — 2026-12-08

- 크레딧: README 와 엔딩 크레딧에 나무 그림 출처(InmortalKaktus, Pokemon Tree Tile Tones) 표기
- TownMapScreen.art(): 장소·길 위치로 대륙 모양(값 노이즈 해안선)과 지형별 색·장식을 4px 도트로 한 번 그려 캐시
- tilemap.js: 맵 위쪽 끝에 닿지 않은 나무 덩어리와 폭 1칸('n') 나무는 m.props 로 game/art/trees.png(32x48, "Pokemon Tree Tile Tones" by InmortalKaktus) 나무를 그림. 아래 32px 는 below, 꼭대기 16px 는 윗칸 above. TREE_PALETTE 로 지역별 한 가지 색 (색 지역은 테두리 숲까지 전부 나무 그림, 초록 지역은 0열 3행)
- autotilePattern: RMXP 방식(좌우·위아래 이웃으로 3x3 테두리 칸 선택 + 안쪽 모서리)으로 다시 작성. 예전엔 대부분 조합이 표에 없어 0(가운데 물)으로 떨어짐. 256가지 이웃 조합 모두 표에서 찾아짐을 확인
- core.js itemName: 기술머신(it.mv)은 "TM02 드래곤크루"처럼 기술 이름을 붙임
- MOVES.STRUGGLE 정의 (gamedata 에 없어 PP 0이면 오류). 타입 TYPELESS(typeEffect 1배), 위력 50, 필중, 반동 1/4
- 기절 교체를 턴 끝으로 미룸: checkFaints(defer) — 턴 중엔 쓰러짐·경험치·승패만, 교체는 endOfTurn 뒤. 기절한 상대를 노린 기술은 실패
- 벽: this.screens[side].reflect/light 5턴, 물리/특수 구분 0.5배, 교체해도 유지 (v.screen 제거)
- 대타출동: v.sub HP, 대신 맞기·변화 기술 차단·부가 효과/접촉 특성 없음 (소리 기술 제외)
- 사슬묶기: v.lastMove 기록 추가, disabledT 4턴, AI도 사슬묶인 기술 제외
- protectCount 는 방어·버티기 외 기술 사용 시 0, 버티기도 연속 성공률 감소
- 대폭발류 빗나감·방어·무효여도 사용자 기절 / 가루 기술 풀·방진 무효 / THAW_MOVES 로만 자가 해동, 불꽃 공격 맞으면 해동
- 연속기 횟수 35/35/15/15, 날씨 보정을 급소 전으로

## 1.6.0 — 2026-12-08

- Ctrl/Cmd+S 빠른 저장 (panel.js quickSave). core.js 는 Ctrl·Cmd 조합키를 게임 입력으로 받지 않음
- 모바일 tc-sys 줄에 "저장" 버튼(tc-save → quickSave), PC #hint 에 "Ctrl+S 빠른 저장" 안내
- 모바일 컨트롤러 크기 설정 (touch.js size/applySize, localStorage astera_touchsize, 0.6~1.6배)
- tilemap.js: 세로 2칸 이하 큰 나무(가운데 조각 없이 잘려 보임)는 짝 칸까지 좁은 나무('n')로 그림
- battle.js doTurn: 상대가 이 턴에 기절해 교체돼 나왔으면 상대를 노린 기술은 "그러나 기술을 받을 상대가 없었다!"로 실패

## 1.5.0 — 2026-12-08

- 전설 전투(o.legend) 포획률 최소 30 (원래 3)
- #toast: 좁은 화면에서 가운데 정렬·줄바꿈 (예전엔 가운데-150px 기준이라 왼쪽이 잘림)
- FightMenu 에 기술 정보 창(drawMoveInfo): 분류·위력·명중·설명, 설명 길이에 맞춰 높이 조절. 기믹 안내 창은 오른쪽 위로 이동
- 시작 메뉴 목록을 마지막에 덮어쓰는 quests.js 에 "PC 박스" 항목이 빠져 있어 메뉴에 안 보이던 문제 수정

## 1.4.1 — 2026-12-08

- places.js 장식 배치에 고정 자리 방식(`at`) 추가. 새벽마을 우체통을 두 집 같은 자리(8,5)·(20,5)에, 왼쪽 아래 꽃(2,17)·(3,17)을 막힌 장식 꽃으로

## 1.4.0 — 2026-12-08

- 퀘스트: 메인은 진행 중 + 완료만 표시. 서브·활동은 giver NPC 대화 시 Flags `qs_<id>` 기록 후 표시 (questTalk, main.js talkTo 에서 호출)
- 가방: 배경의 원작 8칸 주머니 아이콘을 덮고 실제 주머니 4개 아이콘(icon_pocket.png)으로 다시 그림
- startBattle: 싸울 수 있는 포켓몬이 없으면 전투를 시작하지 않음 (포켓몬 없이 풀숲 조우 시 lead undefined 오류)

## 1.3.4 — 2026-12-08

- 지도(TownMapScreen) 커서를 방향 기준 가장 가까운 장소로 이동 (22곳 모두 방향키로 도달 확인), 파티 화면 위아래를 2열 배치에 맞게 한 줄씩 이동

## 1.3.3 — 2026-12-08

- 전투에서 져서 집으로 돌아오면 나갈 위치(returnPoint)를 비워 집 앞으로 나가게 하고, 돌아온 곳의 음악을 틀도록 수정

## 1.3.2 — 2026-12-07

- 터치 컨트롤러 위치를 세로(astera_touchpos_port)·가로(astera_touchpos_land) 따로 저장하고, 화면 방향이 바뀌면 다시 배치

## 1.3.1 — 2026-12-07

- 자동 저장: World.load(맵 이동)·pagehide·화면 숨김 때 저장 (전투 중·관리자 수정 재로드 중 제외). localStorage 저장 실패 시 알림
- 강제 교체 기술(SwitchOutTarget…) 트레이너 배틀 동작: 남은 포켓몬 중 무작위로 끌려 나옴, 다이맥스·흡반은 막음
- 관장을 이긴 체육관(World.gymCleared)에서는 남은 트레이너가 시선으로 싸움을 걸지 않고, 말을 걸면 패배 후 대사만

## 1.3.0 — 2026-12-07

- 시작 메뉴에 "PC 박스": 포켓몬센터 PC 와 같은 맡기기·데려가기를 어디서나 (SCRIPTS.pcBox 재사용)

## 1.2.6 — 2026-12-07

- 상점 안내 문구를 돈 창 아래 왼쪽 칸에 줄바꿈 표시 (긴 문구가 물건 목록과 겹치던 문제)
- 필드의 B 누름을 한 칸 이동 중에도 기록: 걷다가 누른 B 로도 달리고, 그 B 를 떼도 메뉴가 열리지 않음

## 1.2.5 — 2026-12-07

- 설정 패널에 "버튼 진동 (모바일)" 추가 (Player.options.vibrate, 기본 켜짐)

## 1.2.4 — 2026-12-07

- 첫 턴 전용 기술(속이기·만나자마자·마룻바닥세워막기)이 나온 뒤 두 번째 행동부터는 실패하도록 수정

## 1.2.3 — 2026-12-07

- 가방 도구 메뉴에 "지니게 한다" 추가 (예전엔 포켓몬 → 도구 → 지니게 한다 로만 가능)
- 전투 기믹 안내: 모바일에서는 "X:" 로 표시 (터치 X = menu 키)

## 1.2.2 — 2026-12-07

- 비회원 이상한 소포 중복 수령 막기: 받은 소포 번호를 게임 저장(Flags)과 기기(localStorage astera_parcels_got)에 함께 기록하고, 둘 중 하나라도 있으면 다시 주지 않음

## 1.2.1 — 2026-12-07

- 실내에서도 "못 지나가는 물체의 맨 아랫줄은 캐릭터 밑에 그리기" 규칙 적용: 포켓몬센터 카운터 등 앞에 선 캐릭터 머리가 가려지던 문제 수정

## 1.2.0 — 2026-12-07

- 비회원도 이상한 소포를 받을 수 있음: 대상이 "전원"인 소포만, 받은 기록은 이 기기의 게임 저장에 남음 (아이디 지정 소포는 회원만)
- 기술 순서 바꾸기: 포켓몬 정보 "기술" 화면에서 A로 들어가 두 기술을 골라 자리 바꿈 (전투 중에는 막음)
- 방향키 여러 개를 함께 누르면 나중에 누른 방향을 따름 (예전엔 위·아래가 항상 우선)
- 별빛·모래빛 체육관 순간이동 발판 동작: 관장을 이기면 입구 앞으로
- 세로로 아주 긴 타일셋(실내 38600px)을 4096px 조각으로 나눠 그림: 모바일에서 실내 렉 개선

## 1.1.1 — 2026-12-07

- 휴대폰을 세로로 들면 게임 화면 오른쪽이 잘리던 문제 수정: 화면이 1배(512px)보다 작아지지 않게 막혀 있던 것을 풀어 화면 폭에 맞춰 줄어듦
- 분재와 빈 항아리가 같은 대사 묶음을 무작위로 써서 분재를 "화분", 항아리를 "분재"라고 부르던 문제 수정
- 모바일 설정 패널 맨 위에 "닫기" 버튼 추가, 게임 화면을 눌러도 닫힘

## 1.1.0 — 2026-12-07

- "버그·불편한 점 건의하기": 오른쪽 설정 패널 맨 위 버튼, 모바일은 아래 메뉴 줄의 "건의" 버튼. 로그인 없이도 보낼 수 있고 장소·진행 상황(배지, 플레이 시간)이 함께 전달됨
- 모바일 버튼을 닌텐도 배치 A·B·X·Y로: X 메뉴, A 결정, B 취소, Y 달리기 켜기/끄기. 필드에서 B(PC는 X)를 누른 채 걸으면 달리고, 걷지 않고 떼면 지금처럼 메뉴가 열림

## 1.0.1 — 2026-12-07

- 가방의 변신 도구(유전자쐐기, 네크로플러스솔·루나, 굴레의고삐, 그라시데아꽃, 비추는거울, 굴레의항아리, 운석, 로토무 카탈로그, 지가르데큐브)에 "사용한다"가 나오지 않아 큐레무·네크로즈마 합체 등을 할 수 없던 문제 수정
- 꽃꿀(춤추새 스타일 변경)도 가방에서 바로 쓸 수 있음

## 1.0.0 — 2026-11-25

첫 단독 저장소 버전.

- 오리지널 스토리(체육관 8곳, 균열단, 사천왕·챔피언, 엔딩 후 균열 지대·배틀 타워)
- 배틀 기믹: 메가진화, 다이맥스·거다이맥스, 테라스탈, Z기술, 원시회귀, 울트라버스트, 무한다이맥스
- 변신 폼 전부: 유전자쐐기·녹슨 검/방패·그라시데아꽃·비추는거울 등 도구, 전투 중 자동 변신 특성
- 시공 포탈(배지 3개부터)과 과거·미래 패러독스 포켓몬, 고대활성·쿼크차지·부스트에너지
- 시간대 빛 연출(햇살·노을·밤 불빛·숲 안개·반딧불)
- 필드·실내 상호작용: 나무 박치기, 낚시, 바위 깨기, 덤불, 마을 소품, 집 안 가구, 숨겨진 도구
- 고침: 쓰러진 포켓몬의 기술을 새로 나온 포켓몬이 쓰던 문제, 가방 렉과 목록 넘침, 지역 이름 표지판 크기
