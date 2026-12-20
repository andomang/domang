// ============================================================
// migrate.js - 예전 주소(domang.org/pokemon)의 비회원 저장을 새 주소(astera.domang.org)로 가져오기
//   * 브라우저 저장(localStorage)은 주소마다 따로라서, 그대로 두면 비회원은 새 주소에서 진행이 안 보임
//   * 새 주소에서 처음 열 때 한 번: 예전 주소의 game/migrate.html 을 보이지 않는 틀로 열어 'astera_' 값들을 받음
//   * 새 주소에 아직 저장이 하나도 없으면 → 받은 값으로 통째로 채우고 다시 엶 (게임이 처음부터 그 저장으로 시작)
//     이미 새 주소에 저장이 있으면 → 없는 값만 채움 (새 주소에서 한 진행을 덮어쓰지 않음)
//   * 응답이 없으면(차단·오프라인) 표시를 남기지 않아 다음에 다시 시도. 예전 주소의 저장은 지우지 않음
//   * 다른 스크립트보다 먼저 실행되도록 index.html 맨 앞에 둠
// ============================================================
'use strict';
(function () {
  const FROM = 'https://domang.org', DONE = 'astera_migrated';
  try { if (location.hostname !== 'astera.domang.org' || localStorage.getItem(DONE)) return; } catch (e) { return; }
  const fr = document.createElement('iframe');
  fr.src = FROM + '/pokemon/game/migrate.html';
  fr.style.display = 'none'; fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
  addEventListener('message', function onMsg(ev) {
    if (ev.origin !== FROM || !ev.data || ev.data.t !== 'astera-migrate') return;
    removeEventListener('message', onMsg); fr.remove();
    const src = ev.data.data;
    try {
      localStorage.setItem(DONE, '1');
      if (!src || typeof src !== 'object') return;
      const keys = Object.keys(src).filter(k => k.startsWith('astera_') && k !== DONE && typeof src[k] === 'string');
      if (!keys.length) return;
      const mine = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('astera_') && k !== DONE) mine.push(k); }
      const fresh = !mine.some(k => k.startsWith('astera_save_'));
      if (fresh) {
        // 열자마자 게임이 만든 값(시즌 1 기록 사본 'none' 등)은 지우고 예전 값으로 통째로
        mine.forEach(k => localStorage.removeItem(k));
        keys.forEach(k => localStorage.setItem(k, src[k]));
        if (keys.some(k => k.startsWith('astera_save_'))) location.reload();
      } else keys.forEach(k => { if (localStorage.getItem(k) === null) localStorage.setItem(k, src[k]); });
    } catch (e) { }   // 저장 공간이 꽉 찬 경우 등: 게임은 그대로 진행
  });
  (document.body || document.documentElement).appendChild(fr);
})();
