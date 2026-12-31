// ============================================================
// chat.js - 실시간 채팅 + 접속자 목록 (왼쪽 위 대화창)
//   * online.js 의 웹소켓(/ws/astera)을 같이 씀 → 로그인하고 "다른 트레이너 보기"가 켜져 있을 때만 보임
//   * 자리: 게임 화면(캔버스) 안 왼쪽 위. 평소에는 최근 대화 몇 줄이 반투명하게 떠 있고, 누르면 열림
//   * 열면 탭: 전체(모든 접속자) / 이 맵(같은 맵 사람만) / 접속자(이름 · 있는 곳 · 배틀하기)
//   * 서버(AsteraChat.cs)가 100자·3초 간격·링크 금지·욕설 가리기를 하고, 거절 이유(chatno)를 보내 줌
//   * 글은 모두 textContent 로 넣음 (다른 사람 글에 든 HTML 이 실행되지 않게)
//   * 입력칸에 글을 쓰는 동안은 게임 키가 먹지 않음 (core.js 가 INPUT 포커스면 키를 무시)
// ============================================================
'use strict';

const Chat = {
  el: null, open: false, tab: 'all',
  lines: [],          // 받은 채팅 [{ch, n, m, at, ti, sys}] (최근 100줄)
  MINI: 5,            // 닫혀 있을 때 반투명으로 보여 줄 최근 줄 수

  // 대화창 만들기 (한 번만)
  init() {
    if (this.el) return;
    const el = this.el = document.createElement('div');
    el.id = 'chat';
    el.innerHTML =
      '<div id="chat-box" role="dialog" aria-label="채팅">' +
        '<div class="chat-tabs"><button data-tab="all" type="button">전체</button><button data-tab="map" type="button">이 맵</button>' +
        '<button data-tab="who" type="button">접속자</button><button id="chat-x" type="button" aria-label="채팅 닫기">✕</button></div>' +
        '<div id="chat-log" aria-live="polite"></div>' +
        '<form id="chat-form"><input id="chat-input" maxlength="100" autocomplete="off" enterkeyhint="send" placeholder="메시지 (100자)"><button type="submit">보내기</button></form>' +
      '</div>';
    document.body.appendChild(el);
    const $ = id => document.getElementById(id);
    // 닫혀 있을 때 반투명 대화를 누르면 열림
    $('chat-log').addEventListener('click', () => { if (!this.open) this.toggle(true); });
    $('chat-x').addEventListener('click', () => this.toggle(false));
    el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.render(); }));
    $('chat-form').addEventListener('submit', e => { e.preventDefault(); this.send(); });
    // Esc: 입력칸에서 나가기 (게임으로 돌아감)
    $('chat-input').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.blur(); this.toggle(false); } });
    // 연결이 있을 때만 보여 줌 (로그인 안 함·다른 트레이너 숨김이면 안 보임). 화면 크기가 바뀌면 자리도 다시 맞춤
    setInterval(() => {
      const on = typeof Online !== 'undefined' && Online.ws && Online.ws.readyState === 1;
      el.style.display = on ? '' : 'none';
      if (!on && this.open) this.toggle(false);
      if (on) this.place();
    }, 1000);
    addEventListener('resize', () => this.place());
    this.place(); this.render();
  },

  // 게임 화면(캔버스) 왼쪽 위에 붙임. 캔버스는 창 크기에 맞춰 늘어나고 가운데로 오므로 위치를 직접 계산
  place() {
    const c = document.getElementById('screen');
    if (!c || !this.el) return;
    const r = c.getBoundingClientRect();
    this.el.style.left = Math.round(r.left + 8) + 'px';
    this.el.style.top = Math.round(r.top + 8) + 'px';
    // 닫혀 있을 땐 화면 폭의 45%까지, 열면 입력하기 편하게 340px(좁은 화면은 화면 폭)까지
    this.el.style.width = Math.round(this.open ? Math.min(340, innerWidth - r.left - 16) : Math.min(340, r.width * 0.45)) + 'px';
  },

  toggle(open) {
    this.open = open;
    this.el.classList.toggle('open', open);
    if (!open) { const i = document.getElementById('chat-input'); i && i.blur(); }
    this.place(); this.render();
  },

  // 서버에서 온 채팅 메시지 (online.js recv 가 넘겨줌)
  recv(j) {
    if (j.t === 'chathist') { this.lines = (j.list || []).map(x => ({ ...x })); this.render(); return; }
    if (j.t === 'chatno') { this.add({ sys: true, m: String(j.why || '보내지 못했다.') }); return; }
    if (j.t === 'chat') this.add(j);
  },
  add(line) {
    this.lines.push(line);
    if (this.lines.length > 100) this.lines.shift();
    this.render();
  },

  send() {
    const i = document.getElementById('chat-input'), m = i.value.trim();
    if (!m || !Online.ws || Online.ws.readyState !== 1) return;
    Online.ws.send(JSON.stringify({ t: 'chat', ch: this.tab === 'map' ? 'map' : 'all', m }));
    i.value = '';
  },

  render() {
    if (!this.el) return;
    // 닫혀 있으면 탭과 상관없이 전체 대화의 마지막 몇 줄만 (반투명)
    const tab = this.open ? this.tab : 'all';
    this.el.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const log = document.getElementById('chat-log'), form = document.getElementById('chat-form');
    form.style.display = tab === 'who' ? 'none' : '';
    log.textContent = '';
    if (tab === 'who') { this.renderWho(log); return; }
    // 전체 탭: 모든 줄 (이 맵 채팅은 [이 맵] 표시), 이 맵 탭: 이 맵 채팅 + 안내만
    let list = this.lines.filter(l => tab === 'all' || l.sys || l.ch === 'map');
    if (!this.open) list = list.slice(-this.MINI);
    if (!list.length) { const d = document.createElement('div'); d.className = 'chat-sys'; d.textContent = !this.open ? '💬 눌러서 채팅하기' : tab === 'map' ? '같은 맵에 있는 트레이너에게만 보입니다.' : '접속한 모든 트레이너에게 보입니다. 욕설은 가려지고, 링크는 보낼 수 없어요.'; log.appendChild(d); }
    else if (!this.open) { const d = document.createElement('div'); d.className = 'chat-sys chat-hint'; d.textContent = '💬 눌러서 채팅하기'; log.appendChild(d); }
    for (const l of list) {
      const d = document.createElement('div');
      if (l.sys) { d.className = 'chat-sys'; d.textContent = l.m; log.appendChild(d); continue; }
      const t = new Date(l.at || Date.now());
      const tm = document.createElement('span'); tm.className = 'chat-tm'; tm.textContent = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') + ' ';
      d.appendChild(tm);
      if (l.ch === 'map' && tab === 'all') { const s = document.createElement('span'); s.className = 'chat-ch'; s.textContent = '[이 맵] '; d.appendChild(s); }
      const tn = l.ti && typeof TITLE_NAMES !== 'undefined' ? TITLE_NAMES[l.ti] : '';
      const n = document.createElement('b'); n.textContent = (tn ? '〔' + tn + '〕 ' : '') + (l.n || '트레이너') + ': '; d.appendChild(n);
      d.appendChild(document.createTextNode(l.m || ''));
      log.appendChild(d);
    }
    log.scrollTop = log.scrollHeight;
  },

  // 접속자 탭: 서버에 목록을 물어봄 → 이름 · 있는 곳 · 배틀하기
  async renderWho(log) {
    const wait = document.createElement('div'); wait.className = 'chat-sys'; wait.textContent = '불러오는 중...'; log.appendChild(wait);
    const list = await Online.who();
    if (this.tab !== 'who' || !this.open) return;   // 그 사이 다른 탭으로 옮김
    log.textContent = '';
    const head = document.createElement('div'); head.className = 'chat-sys';
    head.textContent = list.length ? '지금 맵에 있는 트레이너 ' + list.length + '명' : '나 말고 맵에 있는 트레이너가 없어요.';
    log.appendChild(head);
    for (const u of list) {
      const row = document.createElement('div'); row.className = 'chat-who';
      const t = document.createElement('span'); t.textContent = (u.n || '트레이너') + ' · ' + onlineMapName(u.m); row.appendChild(t);
      if (u.id) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = '배틀하기';
        b.addEventListener('click', () => this.battle(u));
        row.appendChild(b);
      }
      log.appendChild(row);
    }
    const re = document.createElement('button'); re.type = 'button'; re.className = 'chat-re'; re.textContent = '새로고침';
    re.addEventListener('click', () => this.render()); log.appendChild(re);
  },

  // 목록에서 대전 신청: 필드에 서 있을 때만 (대화·메뉴·전투 중이면 안내). 신청 과정은 pvp.js 그대로
  battle(u) {
    const w = Game.world;
    if (!w || Game.scene !== w || Game.ui.length || w.busy || (typeof Pvp !== 'undefined' && Pvp.active)) { toast('필드에 서 있을 때 신청할 수 있어요'); return; }
    this.toggle(false);
    w.runScript(() => Pvp.challenge({ id: u.id, nick: String(u.n || '트레이너').slice(0, 12) }));
  }
};

if (Server.enabled) Server.ready.then(() => Chat.init());
