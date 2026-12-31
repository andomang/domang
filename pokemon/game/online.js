// ============================================================
// online.js - 다른 트레이너 보기 (같은 맵에 있는 다른 회원을 반투명으로)
//   * 서버 모드(domang.org) + 로그인했을 때만 동작. 로컬 실행이면 아무것도 안 함
//   * 0.1초마다 내 위치(맵·칸·방향)가 바뀌었으면 서버(/ws/astera)로 보냄 (서 있으면 안 보냄)
//   * 서버가 같은 맵 사람들의 위치를 보내 주면 Ghost 로 그림 (부딪히지 않고, 말을 걸 수도 없음)
//   * 설정 "다른 트레이너" 를 "숨김" 으로 하면 연결을 끊음 → 나도 남에게 안 보임
// ============================================================
'use strict';

// 다른 트레이너 그림: 보통 캐릭터와 같지만 반투명 + 머리 위 닉네임
//   움직임: 받은 칸을 줄(path)에 세워 두고 한 칸씩 이어서 걸음. 보낸 사람의 속도(걷기 2·달리기 4)를 그대로 쓰고,
//   2칸 이상 밀려 있으면 두 배로 걸어 따라잡음. 한 걸음이 끝나는 프레임에 바로 다음 걸음을 시작해 칸 사이에 멈춤이 없음
class Ghost extends Char {
  constructor(o) { super(o); this.path = []; this.face = o.dir; }
  step() {
    this.update();
    if (!this.moving && this.path.length) {
      const [tx, ty, spd] = this.path.shift(), dx = tx - this.x, dy = ty - this.y;
      if (Math.abs(dx) + Math.abs(dy) !== 1) { this.x = tx; this.y = ty; this.px = this.py = 0; }
      else this.startMove(dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up', this.path.length >= 2 ? Math.min(8, spd * 2) : spd);
    }
    if (!this.moving && !this.path.length) this.dir = this.face;   // 제자리에서 방향만 바꾼 것
  }
  draw(ctx, camX, camY) {
    ctx.save(); ctx.globalAlpha = 0.5;
    super.draw(ctx, camX, camY);
    ctx.restore();
    // 닉네임은 그림 맨 위(머리) 바로 위에. 그림 한 칸 높이 = 그림 높이 / 4
    const im = img(this.spritePath); if (!im) return;
    const sx = Math.round(this.x * TILE + this.px - camX + 16), sy = Math.round(this.y * TILE + this.py - camY + 32 - im.height / 4 - 12);
    text(ctx, this.nick, sx, sy, { size: 14, align: 'center', color: '#f8f8f8', shadow: '#303030' });
    // 칭호(시즌 1 보상 등)가 있으면 이름 위에 금색으로 (s2/s1reward.js 의 TITLE_NAMES)
    const tn = this.ti && typeof TITLE_NAMES !== 'undefined' ? TITLE_NAMES[this.ti] : '';
    if (tn) text(ctx, tn, sx, sy - 16, { size: 12, align: 'center', color: '#f8d030', shadow: '#303030' });
  }
}

const Online = {
  ws: null,
  ghosts: new Map(),   // 접속 번호 → Ghost
  last: '',            // 마지막으로 보낸 내용 (같으면 안 보냄)
  retry: 0,            // 다시 연결까지 기다릴 시간(초), 실패할수록 늘어남
  replaced: false,     // 다른 탭에서 접속해 이 탭은 밀려남 → 새로고침 전까지 다시 연결 안 함
  lastRoom: '',
  count: 0,            // 지금 접속한 사람 수 (서버가 들어오고 나갈 때마다 알려 줌)
  whoRes: null,        // 관리자 도구: 온라인 유저 목록 기다리는 중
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
      this.ws = null; this.ghosts.clear(); this.count = 0;
      if (typeof Pvp !== 'undefined' && Pvp.active) Pvp.recv({ t: 'bye' });   // 대전 중 내 연결이 끊김 → 대전 끝 (pvp.js)
      if (e.code === 4000) { this.replaced = true; return; }
      // 끊기면 2초 → 4초 → … 최대 60초 뒤 다시 연결 (서버 재시작·잠깐 끊긴 인터넷)
      this.retry = Math.min(60, (this.retry || 1) * 2);
      setTimeout(() => this.connect(), this.retry * 1000);
    };
  },
  // 관리자 도구: 온라인 유저 목록 [{id, n, m(맵), x, y}] (관리자가 아니면 서버가 대답하지 않아 3초 뒤 빈 목록)
  who() {
    if (!this.ws || this.ws.readyState !== 1) return Promise.resolve([]);
    return new Promise(res => {
      this.whoRes = res; this.ws.send(JSON.stringify({ t: 'who' }));
      setTimeout(() => { if (this.whoRes === res) { this.whoRes = null; res([]); } }, 3000);
    });
  },
  close() {
    const ws = this.ws; this.ws = null; this.ghosts.clear(); this.count = 0;
    if (ws) ws.close();
  },

  recv(j) {
    if (j.t === 'all') { this.ghosts.clear(); j.list.forEach(p => this.place(p)); }
    else if (j.t === 'pos') this.place(j);
    else if (j.t === 'leave') this.ghosts.delete(j.id);
    else if (j.t === 'cnt') this.count = j.n | 0;
    else if (j.t === 'who' && this.whoRes) { this.whoRes(j.list || []); this.whoRes = null; }
    else if (j.t === 'chat' || j.t === 'chathist' || j.t === 'chatno') { if (typeof Chat !== 'undefined') Chat.recv(j); }   // 채팅 (chat.js)
  },
  // 위치 받기: 줄의 마지막 칸에서 새 칸까지 한 칸씩 나눠 줄 세움. 너무 멀거나 너무 밀리면 순간 이동
  place(p) {
    const sprite = p.g === 'F' ? 'girl_run' : 'boy_run';
    let g = this.ghosts.get(p.id);
    // id: 대전 신청할 때 서버에 보내는 접속 번호 (예전엔 빠져 있어서 신청이 서버에서 무시되고 30초 동안 멈춘 듯 보였음)
    if (!g) { this.ghosts.set(p.id, new Ghost({ id: p.id, x: p.x, y: p.y, dir: p.d, sprite, nick: p.n, ti: p.ti })); return; }
    g.sprite = sprite; g.nick = p.n; g.ti = p.ti; g.face = p.d;
    const spd = [2, 4, 8].includes(p.s) ? p.s : 2;   // 칸 크기(32)의 약수여야 오프셋이 정확히 0에서 멈춤
    const [lx, ly] = g.path.length ? g.path[g.path.length - 1] : [g.x, g.y];
    if (Math.abs(p.x - lx) + Math.abs(p.y - ly) > 6 || g.path.length > 8) {
      g.path = []; g.x = p.x; g.y = p.y; g.px = g.py = 0; g.moving = false; g.dir = p.d; return;
    }
    let x = lx, y = ly;
    while (x !== p.x) { x += Math.sign(p.x - x); g.path.push([x, y, spd]); }
    while (y !== p.y) { y += Math.sign(p.y - y); g.path.push([x, y, spd]); }
  },

  tick() {
    if (!this.on) { if (this.ws) this.close(); return; }
    if (!this.ws) { if (!this.retry) this.connect(); return; }
    if (this.ws.readyState !== 1) return;
    const m = this.room(), p = Game.world && Game.world.player;
    if (m !== this.lastRoom) { this.lastRoom = m; this.ghosts.clear(); }   // 맵을 옮기면 예전 맵 사람은 바로 지움 (새 맵 목록은 서버가 보내 줌)
    // n = 게임 속 트레이너 이름 (머리 위에 보일 이름. 없으면 서버가 회원 닉네임을 씀)
    // s = 걷는 속도 (받는 쪽이 같은 속도로 걸음)
    const msg = JSON.stringify(m && p ? { m, x: p.x, y: p.y, d: p.dir, s: p.speed || 2, g: Player.gender === 'F' ? 'F' : 'M', n: Player.name || '', ti: Online.topTitle() } : { m: '' });
    if (msg === this.last) return;
    this.last = msg; this.ws.send(msg);
  },

  // 보여 줄 칭호 하나: 가장 높은 것 (챔피언 > 개척자). 서버도 이 두 개만 받아 줌
  topTitle() { const t = Player.titles || []; return t.includes('s1c') ? 's1c' : t.includes('s1p') ? 's1p' : ''; },

  // World.draw 가 캐릭터 목록에 넣어 그림 (같은 맵일 때만 받으므로 그대로 다 그림)
  list(w) {
    if (!this.ws || !this.ghosts.size) return [];
    return [...this.ghosts.values()];
  }
};

// 필드가 한 번 진행될 때마다(1초 60번): 다른 트레이너 걸음 진행 + 내 위치가 바뀌었으면 바로 보냄
//   (예전: 0.1초마다 확인 → 걸음 시작과 보내는 때가 최대 0.1초 어긋나고, 그림 그릴 때 움직여 기기마다 속도가 달랐음)
{
  const _update = World.prototype.update;
  World.prototype.update = function (...a) {
    const r = _update.apply(this, a);
    if (Game.world === this) { for (const g of Online.ghosts.values()) g.step(); if (Online.ws) Online.tick(); }
    return r;
  };
}

// 필드 오른쪽 위: 접속 인원 (연결돼 있을 때만, 다른 창이 없을 때)
{
  const _draw = World.prototype.draw;
  World.prototype.draw = function (ctx) {
    _draw.call(this, ctx);
    if (!Online.ws || !Online.count || Game.scene !== this || Game.ui.length) return;
    const s = '접속 ' + Online.count + '명', w = textW(ctx, s, 16) + 30;
    ctx.fillStyle = 'rgba(16,24,48,0.72)'; ctx.fillRect(SCREEN_W - 8 - w, 8, w, 24);
    ctx.fillStyle = '#58d068'; ctx.beginPath(); ctx.arc(SCREEN_W - w + 4, 20, 4, 0, Math.PI * 2); ctx.fill();   // 초록 점 = 온라인
    text(ctx, s, SCREEN_W - 14, 11, { size: 16, align: 'right', color: '#f8f8f8', shadow: '#000' });
  };
}

if (Server.enabled) {
  Server.ready.then(() => setInterval(() => Online.tick(), 100));
}

// ── 관리자 도구(panel.js)용: 온라인 유저의 맵 이름 / 그 사람 옆으로 순간이동 ──
// 맵 값은 "맵키" 또는 실내면 "실내키@바깥맵키" (online.js room())
function onlineMapName(room) {
  const [k, out] = String(room).split('@');
  const d = MAPS[k] || INTERIOR_DEFS[k], o = out && MAPS[out];
  return (d ? d.name : k) + (o ? ' · ' + o.name : '');
}
function onlineWarp(u) {
  const w = Game.world, [k, out] = String(u.m).split('@');
  if (!w || !(MAPS[k] || INTERIOR_DEFS[k])) return false;
  // 실내: 문을 나서면 그 사람이 있는 마을로 나오게 돌아갈 곳을 바깥 맵으로 (포켓몬센터가 있으면 그 앞, 없으면 기본 위치)
  if (INTERIOR_DEFS[k] && out && MAPS[out]) {
    const d = MAPS[out], pc = typeof flySpot === 'function' && (d.stamps || []).some(s => s[0] === 'pc');
    const [x, y] = pc ? flySpot(out) : (d.spawn || [Math.floor(d.rows[0].length / 2), Math.floor(d.rows.length / 2)]);
    Player.returnPoint = { map: out, x, y };
  }
  w.load(k, u.x, u.y, 'down');
  // 그 사람과 같은 칸이면 겹쳐 보이니 바로 옆 빈칸으로 (아래·오른쪽·왼쪽·위 순)
  const m = w.map, p = w.player;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const nx = u.x + dx, ny = u.y + dy;
    if (m.passable(nx, ny, 'down') && m.passable(nx, ny, 'up') && !w.charAt(nx, ny)) { p.x = nx; p.y = ny; p.dir = OPP[dx ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')]; break; }
  }
  Player.x = p.x; Player.y = p.y;
  w.setupFollower(true); w.updateCamera();
  return true;
}
