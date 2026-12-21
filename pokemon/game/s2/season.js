// ============================================================
// s2/season.js - 시즌 판별 (시즌 1 / 시즌 2)
//   * 기본은 시즌 2 (테스트 버전). 설정 패널의 "옛날 게임(시즌 1) 하기" 버튼이나 ?s1=1 로 시즌 1, ?s2=1 로 다시 시즌 2
//   * 고른 시즌은 이 브라우저가 기억함
//   * 시즌 2 저장은 시즌 1 저장과 완전히 따로 둠 (시즌 1 기록은 읽기만 함)
// ============================================================
'use strict';
const Season = {
  _v: null,
  // 지금 시즌이 2인지 (처음 부를 때 주소·기억값을 보고 정함)
  is2() {
    if (this._v !== null) return this._v === 2;
    let v = 2;
    try {
      const q = new URLSearchParams(location.search);
      if (q.get('s2') === '1') localStorage.setItem('astera_season', '2');
      if (q.get('s1') === '1') localStorage.setItem('astera_season', '1');
      v = localStorage.getItem('astera_season') === '1' ? 1 : 2;
    } catch (e) { }
    this._v = v;
    return v === 2;
  },
  // 시즌 바꾸기: 지금 진행을 저장하고 고른 시즌으로 다시 엶 (설정 패널 버튼)
  switchTo(n) {
    try { if (Game.world && typeof SaveSys !== 'undefined') SaveSys.save(); } catch (e) { }
    try { localStorage.setItem('astera_season', String(n)); } catch (e) { }
    location.href = location.pathname + '?s' + n + '=1';
  },
  // 시즌 1 저장 키 (보상 화면이 읽을 때만 씀)
  s1Key(user) { return 'astera_save_v1' + (user ? '_' + user : ''); },
  // 지금 시즌의 저장 키
  saveKey(user) { return (this.is2() ? 'astera_save_s2' : 'astera_save_v1') + (user ? '_' + user : ''); },
  // 서버 데이터 종류: 시즌 2 저장은 's2save' (시즌 1 'save' 를 덮어쓰지 않게)
  // 서버에 보내는 시즌 번호 (소포·관리자 선물·주기 확인 ?season=)
  num() { return this.is2() ? 2 : 1; },
  serverKind(kind) { return kind === 'save' && this.is2() ? 's2save' : kind; },
  // 새 게임을 시작하는 맵
  startMap() { return this.is2() ? ['S2_HOME', 10, 6] : ['HOME', 10, 6]; },
};
window.Season = Season;
