// ============================================================
// online.js - 다른 트레이너 보기 (같은 맵에 있는 다른 회원을 반투명으로)
//   * 서버 모드(domang.org) + 로그인했을 때만 동작. 로컬 실행이면 아무것도 안 함
//   * 0.1초마다 내 위치(맵·칸·방향)가 바뀌었으면 서버(/ws/astera)로 보냄 (서 있으면 안 보냄)
//   * 서버가 같은 맵 사람들의 위치를 보내 주면 Ghost 로 그림 (부딪히지 않고, 말을 걸 수도 없음)
//   * 설정 "다른 트레이너" 를 "숨김" 으로 하면 연결을 끊음 → 나도 남에게 안 보임
// ============================================================
'use strict';

// 다른 트레이너 그림: 보통 캐릭터와 같지만 반투명 + 머리 위 닉네임
class Ghost extends Char {
  draw(ctx, camX, camY) {
    ctx.save(); ctx.globalAlpha = 0.5;
    super.draw(ctx, camX, camY);
    ctx.restore();
    // 닉네임은 그림 맨 위(머리) 바로 위에. 그림 한 칸 높이 = 그림 높이 / 4
    const im = img(this.spritePath); if (!im) return;
    const sx = Math.round(this.x * TILE + this.px - camX + 16), sy = Math.round(this.y * TILE + this.py - camY + 32 - im.height / 4 - 12);
    text(ctx, this.nick, sx, sy, { size: 14, align: 'center', color: '#f8f8f8', shadow: '#303030' });
  }
}

const Online = {
  ws: null,
  ghosts: new Map(),   // 접속 번호 → Ghost
  last: '',            // 마지막으로 보낸 내용 (같으면 안 보냄)
  retry: 0,            // 다시 연결까지 기다릴 시간(초), 실패할수록 늘어남
  replaced: false,     // 다른 탭에서 접속해 이 탭은 밀려남 → 새로고침 전까지 다시 연결 안 함
  lastRoom: '',
  get on() { return Server.enabled && !!Account.user && !this.replaced && Player.options.others !== false; },

  // 지금 맵 이름: 포켓몬센터·마트는 모든 마을이 같은 실내 맵이라 "실내@바깥맵" 으로 구분
  room() {
    const w = Game.world;
    if (!w || !w.key) return '';   // 타이틀 화면 등 (전투·메뉴 중에는 서 있는 모습으로 보임)
    return w.isInterior(w.key) ? w.key + '@' + ((Player.returnPoint && Player.returnPoint.map) || '') : w.key;
  },

  connect() {
    if (this.ws || !this.on) return;
    const ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/astera');
    ws.onopen = () => { this.retry = 0; this.last = ''; };
    ws.onmessage = e => { try { this.recv(JSON.parse(e.data)); } catch (err) { } };
    ws.onclose = e => {
      if (this.ws !== ws) return;
      this.ws = null; this.ghosts.clear();
      if (e.code === 4000) { this.replaced = true; return; }
      // 끊기면 2초 → 4초 → … 최대 60초 뒤 다시 연결 (서버 재시작·잠깐 끊긴 인터넷)
      this.retry = Math.min(60, (this.retry || 1) * 2);
      setTimeout(() => this.connect(), this.retry * 1000);
    };
  },
  close() {
    const ws = this.ws; this.ws = null; this.ghosts.clear();
    if (ws) ws.close();
  },

  recv(j) {
    if (j.t === 'all') { this.ghosts.clear(); j.list.forEach(p => this.place(p)); }
    else if (j.t === 'pos') this.place(j);
    else if (j.t === 'leave') this.ghosts.delete(j.id);
  },
  // 위치 받기: 바로 옆 칸이면 걸어가는 모습으로, 멀면 순간 이동
  place(p) {
    const sprite = p.g === 'F' ? 'girl_run' : 'boy_run';
    let g = this.ghosts.get(p.id);
    if (!g) { this.ghosts.set(p.id, new Ghost({ x: p.x, y: p.y, dir: p.d, sprite, nick: p.n })); return; }
    g.sprite = sprite;
    const dx = p.x - g.x, dy = p.y - g.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist >= 1 && dist <= 4) {
      // 지난번 받은 뒤 걸은 칸(보통 1칸, 탭이 잠깐 멈췄다 돌아오면 여러 칸): 새 자리에 놓고, 예전 자리에서 미끄러지듯 걸어오게 픽셀 오프셋을 줌
      g.x = p.x; g.y = p.y; g.px = -dx * TILE; g.py = -dy * TILE; g.moving = true;
      // 멀수록 빨리 걸어 금방 따라잡음. 칸 크기(32)의 약수(2·4·8)여야 오프셋이 정확히 0에서 멈춤
      g.speed = dist <= 1 ? 2 : dist <= 3 ? 4 : 8;
    } else if (dist) { g.x = p.x; g.y = p.y; g.px = g.py = 0; g.moving = false; }
    g.dir = p.d;
  },

  tick() {
    if (!this.on) { if (this.ws) this.close(); return; }
    if (!this.ws) { if (!this.retry) this.connect(); return; }
    if (this.ws.readyState !== 1) return;
    const m = this.room(), p = Game.world && Game.world.player;
    if (m !== this.lastRoom) { this.lastRoom = m; this.ghosts.clear(); }   // 맵을 옮기면 예전 맵 사람은 바로 지움 (새 맵 목록은 서버가 보내 줌)
    // n = 게임 속 트레이너 이름 (머리 위에 보일 이름. 없으면 서버가 회원 닉네임을 씀)
    const msg = JSON.stringify(m && p ? { m, x: p.x, y: p.y, d: p.dir, g: Player.gender === 'F' ? 'F' : 'M', n: Player.name || '' } : { m: '' });
    if (msg === this.last) return;
    this.last = msg; this.ws.send(msg);
  },

  // World.draw 가 캐릭터 목록에 넣어 그림 (같은 맵일 때만 받으므로 그대로 다 그림)
  list(w) {
    if (!this.ws || !this.ghosts.size) return [];
    for (const g of this.ghosts.values()) g.update();
    return [...this.ghosts.values()];
  }
};

if (Server.enabled) {
  Server.ready.then(() => setInterval(() => Online.tick(), 100));
}
