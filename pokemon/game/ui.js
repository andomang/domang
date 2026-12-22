// ============================================================
// ui.js - 대화창, 선택지, 메뉴, 파티/요약/가방/상점/PC/도감/카드/설정
// ============================================================
'use strict';

class Win {
  update() { }
  draw(ctx) { }
  close(v) { Game.closeWin(this, v); }
}
const SKIN = () => 'Graphics/Windowskins/speech hgss ' + (Player.options.skin || 1) + '.png';
const CHOICE_SKIN = 'Graphics/Windowskins/choice dp.png';
// 스킨 중앙 밝기로 글자색 결정
const SKIN_TONE = {};
function skinIsDark(path) {
  if (SKIN_TONE[path] !== undefined) return SKIN_TONE[path];
  const im = img(path); if (!im) return false;
  try {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(im.width === 96 ? 37 : Math.floor(im.width / 2), Math.floor(im.height / 2), 1, 1).data;
    SKIN_TONE[path] = (d[0] * 0.3 + d[1] * 0.59 + d[2] * 0.11) < 128;
  } catch (e) { SKIN_TONE[path] = /speech hgss 1\.png$/.test(path); } // file:// 에서는 픽셀을 읽을 수 없으므로 미리 계산한 값 사용
  return SKIN_TONE[path];
}

// 대화창: speech 스킨(96x48) = 바깥 프레임 + 안쪽 텍스트 박스(20..54, 12..36)
function slice9(ctx, im, sx, sy, sw, sh, c, x, y, w, h) {
  const xs = [sx, sx + c, sx + sw - c], ws = [c, sw - 2 * c, c];
  const ys = [sy, sy + c, sy + sh - c], hs = [c, sh - 2 * c, c];
  const xd = [x, x + c, x + w - c], wd = [c, w - 2 * c, c];
  const yd = [y, y + c, y + h - c], hd = [c, h - 2 * c, c];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (wd[i] > 0 && hd[j] > 0) ctx.drawImage(im, xs[i], ys[j], ws[i], hs[j], xd[i], yd[j], wd[i], hd[j]);
}
function drawSpeechWindow(ctx, x, y, w, h) {
  const im = img(SKIN());
  if (!im) { drawWindow(ctx, x, y, w, h); return '#484848'; }
  const dark = skinIsDark(SKIN());
  if (im.width === 96 && im.height === 48) {
    // 바깥 프레임 (안쪽 사각형이 없는 오른쪽 부분을 이용)
    const pieces = [[0, 0, 16, 16], [60, 0, 16, 16], [80, 0, 16, 16], [0, 16, 16, 16], [60, 16, 16, 16], [80, 16, 16, 16], [0, 32, 16, 16], [60, 32, 16, 16], [80, 32, 16, 16]];
    const xd = [x, x + 16, x + w - 16], wd = [16, w - 32, 16], yd = [y, y + 16, y + h - 16], hd = [16, h - 32, 16];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const p = pieces[j * 3 + i]; ctx.drawImage(im, p[0], p[1], p[2], p[3], xd[i], yd[j], wd[i], hd[j]); }
    // 안쪽 텍스트 박스
    slice9(ctx, im, 20, 12, 34, 24, 6, x + 18, y + 12, w - 36, h - 26);
  } else {
    const c = Math.floor(Math.min(im.width, im.height) / 3);
    slice9(ctx, im, 0, 0, im.width, im.height, c, x, y, w, h);
  }
  return dark ? '#f8f8f8' : '#505058';
}

// ---------------- 대화창 ----------------
class MessageBox extends Win {
  constructor(s, opts = {}) {
    super();
    this.opts = opts;
    this.speaker = opts.speaker || null;
    this.raw = String(s);
    this.lines = null; this.page = 0; this.shown = 0; this.wait = 0;
    this.typedResolve = null;
    this.typed = new Promise(r => this.typedResolve = r);
  }
  layout(ctx) { if (!this.lines) this.lines = wrapText(ctx, this.raw, 448, 24); }
  pageText() { return this.lines.slice(this.page * 2, this.page * 2 + 2).join('\n'); }
  update() {
    const ctx = Game.ctx; this.layout(ctx);
    const pt = this.pageText();
    const speed = [1, 2, 4][Player.options.textSpeed ?? 1];
    if (this.shown < pt.length) {
      this.shown = Math.min(pt.length, this.shown + speed);
      if (Input.trig('A') || Input.trig('B')) this.shown = pt.length;
      return;
    }
    const last = (this.page + 1) * 2 >= this.lines.length;
    if (last && this.opts.stay) { if (this.typedResolve) { this.typedResolve(); this.typedResolve = null; } return; }
    if (last && this.opts.auto) { if (++this.wait > this.opts.auto) this.close(); return; }
    if (Input.trig('A') || Input.trig('B')) {
      if (last) { this.close(); return; }
      this.page++; this.shown = 0;
    }
  }
  draw(ctx) {
    this.layout(ctx);
    const y = 384 - 104;
    const col = drawSpeechWindow(ctx, 8, y, 496, 96);
    const shadowC = col === '#f8f8f8' ? '#303030' : '#d0d0c8';
    if (this.speaker) {
      drawWindow(ctx, 8, y - 40, Math.max(96, textW(ctx, this.speaker, 22) + 36), 42, CHOICE_SKIN);
      text(ctx, this.speaker, 26, y - 31, { size: 22 });
    }
    const pt = this.pageText().slice(0, this.shown).split('\n');
    pt.forEach((l, i) => text(ctx, l, 30, y + 18 + i * 34, { size: 24, color: col, shadow: shadowC }));
    const last = (this.page + 1) * 2 >= this.lines.length;
    if (this.shown >= this.pageText().length && !this.opts.stay && Math.floor(Game.tick / 16) % 2) {
      drawImg(ctx, 'Graphics/UI/pause_arrow.png', 0, 0, 16, 16, 474, y + 66, 16, 16) ||
        (ctx.fillStyle = col, ctx.beginPath(), ctx.moveTo(474, y + 68), ctx.lineTo(490, y + 68), ctx.lineTo(482, y + 78), ctx.fill());
    }
  }
}
function say(s, opts) {
  const pages = [].concat(s);
  let p = Promise.resolve();
  for (const t of pages) p = p.then(() => Game.open(new MessageBox(t, opts)));
  return p;
}
// 질문 + 선택지
async function ask(q, options = ['예', '아니오'], opt = {}) {
  const mb = new MessageBox(q, { stay: true, speaker: opt.speaker });
  Game.ui.push(mb);
  await mb.typed;
  const r = await Game.open(new ChoiceBox(options, { cancel: opt.cancel ?? options.length - 1, x: opt.x, y: opt.y }));
  Game.ui.splice(Game.ui.indexOf(mb), 1);
  return r;
}
async function yesNo(q, opt) { return (await ask(q, ['예', '아니오'], opt)) === 0; }

// ---------------- 선택지 ----------------
class ChoiceBox extends Win {
  constructor(options, opt = {}) {
    super();
    this.options = options; this.opt = opt; this.i = opt.start || 0;
    this.w = opt.w || 0;
  }
  update() {
    const n = this.options.length;
    if (Input.rep('up')) { this.i = (this.i + n - 1) % n; SE.cursor(); }
    if (Input.rep('down')) { this.i = (this.i + 1) % n; SE.cursor(); }
    if (Input.trig('A')) { SE.ok(); this.close(this.i); }
    else if (Input.trig('B') && this.opt.cancel !== undefined && this.opt.cancel !== null) { SE.cancel(); this.close(this.opt.cancel); }
  }
  draw(ctx) {
    const w = this.w || Math.max(...this.options.map(o => textW(ctx, o, 24))) + 64;
    const h = this.options.length * 34 + 28;
    const x = clamp(this.opt.x ?? (504 - w), 4, 508 - w), y = clamp(this.opt.y ?? (384 - 112 - h), 4, 380 - h);
    drawWindow(ctx, x, y, w, h, CHOICE_SKIN);
    this.options.forEach((o, i) => text(ctx, o, x + 36, y + 14 + i * 34, { size: 24 }));
    drawCursorArrow(ctx, x + 14, y + 16 + this.i * 34);
  }
}

// 수량 선택
class QuantityBox extends Win {
  constructor(max, price, opt = {}) { super(); this.max = Math.max(1, max); this.n = 1; this.price = price; this.opt = opt; }
  update() {
    if (Input.rep('up')) { this.n = this.n >= this.max ? 1 : this.n + 1; SE.cursor(); }
    if (Input.rep('down')) { this.n = this.n <= 1 ? this.max : this.n - 1; SE.cursor(); }
    if (Input.rep('right')) { this.n = Math.min(this.max, this.n + 10); SE.cursor(); }
    if (Input.rep('left')) { this.n = Math.max(1, this.n - 10); SE.cursor(); }
    if (Input.trig('A')) { SE.ok(); this.close(this.n); }
    if (Input.trig('B')) { SE.cancel(); this.close(0); }
  }
  draw(ctx) {
    const w = this.price ? 220 : 120, x = 504 - w, y = 384 - 112 - 60;
    drawWindow(ctx, x, y, w, 56, CHOICE_SKIN);
    text(ctx, 'x' + String(this.n).padStart(2, '0'), x + 20, y + 16, { size: 24 });
    if (this.price) text(ctx, (this.price * this.n) + '원', x + w - 20, y + 16, { size: 24, align: 'right' });
  }
}

// ---------------- 배틀 명령 메뉴 ----------------
class BattleCommandMenu extends Win {
  constructor(b) { super(); this.b = b; this.i = BattleCommandMenu.last || 0; }
  update() {
    const i = this.i;
    if (Input.trig('left') && i % 2 === 1) { this.i--; SE.cursor(); }
    if (Input.trig('right') && i % 2 === 0) { this.i++; SE.cursor(); }
    if (Input.trig('up') && i >= 2) { this.i -= 2; SE.cursor(); }
    if (Input.trig('down') && i < 2) { this.i += 2; SE.cursor(); }
    if (Input.trig('A')) { SE.ok(); BattleCommandMenu.last = this.i; this.close(this.i); }
  }
  draw(ctx) {
    drawImg(ctx, 'Graphics/UI/Battle/overlay_command.png', 0, 288);
    const lines = wrapText(ctx, this.b.msgText, 216, 22);
    lines.slice(0, 2).forEach((l, k) => textFit(ctx, l, 20, 306 + k * 32, 222, { size: 22, color: '#f8f8f8', shadow: '#484848' }));
    const order = [0, 1, 2, 3]; // 싸운다, 포켓몬, 가방, 도망
    for (let k = 0; k < 4; k++) {
      const x = 252 + (k % 2) * 126, y = 294 + Math.floor(k / 2) * 42;
      drawImg(ctx, 'Graphics/UI/Battle/cursor_command.png', k === this.i ? 130 : 0, order[k] * 46, 130, 46, x, y, 130, 46);
    }
  }
}
const GIMMICK_NAME = { mega: '메가진화', dyna: '다이맥스', tera: '테라스탈' };
class FightMenu extends Win {
  constructor(b) { super(); this.b = b; this.i = FightMenu.last && b.p.mon.moves[FightMenu.last] ? FightMenu.last : 0; this.gims = b.availableGimmicks(); this.g = -1; b.pendingGimmick = null; }
  update() {
    const n = this.b.p.mon.moves.length, i = this.i;
    const go = j => { if (j >= 0 && j < n && j !== this.i) { this.i = j; SE.cursor(); } };
    if (Input.trig('left') && i % 2 === 1) go(i - 1);
    if (Input.trig('right') && i % 2 === 0) go(i + 1);
    if (Input.trig('up') && i >= 2) go(i - 2);
    if (Input.trig('down') && i < 2) go(i + 2);
    if ((Input.trig('L') || Input.trig('R') || Input.trig('menu')) && this.gims.length) { this.g = this.g + 1 >= this.gims.length ? -1 : this.g + 1; Audio2.se('GUI sel decision', 0.6); }
    if (Input.trig('A')) { SE.ok(); FightMenu.last = this.i; this.b.pendingGimmick = this.g >= 0 ? this.gims[this.g] : null; this.close(this.i); }
    if (Input.trig('B')) { SE.cancel(); this.close(-1); }
  }
  draw(ctx) {
    if (this.gims.length) {
      const on = this.g >= 0, label = on ? GIMMICK_NAME[this.gims[this.g]] + ' 준비!' : (document.body.classList.contains('mobile') ? 'X: ' : 'Q: ') + this.gims.map(g => GIMMICK_NAME[g]).join('/');   // 모바일은 X 버튼(메뉴)으로 켬
      // 왼쪽은 기술 정보 창(drawMoveInfo)이 쓰므로 오른쪽, 플레이어 상자 바로 위에 놓음
      const gw = Math.max(150, textW(ctx, label, 20) + 50), gx = 508 - gw;
      drawWindow(ctx, gx, 154, gw, 40, CHOICE_SKIN);
      drawImg(ctx, 'Graphics/UI/Battle/cursor_mega.png', 0, on ? 46 : 0, 46, 46, gx + 4, 156, 36, 36);
      text(ctx, label, gx + 42, 164, { size: 20, color: on ? '#e03050' : '#484848' });
    }
    drawImg(ctx, 'Graphics/UI/Battle/overlay_fight.png', 0, 288);
    const mons = this.b.p.mon.moves;
    const dyna = this.b.p.dyna || this.gims[this.g] === 'dyna';
    mons.forEach((m, k) => {
      const zz = this.gims[this.g] === 'z' && typeof zMoveData === 'function' && zMoveData(this.b.p.mon, m.id);
      const md = dyna ? maxMoveData(this.b.p.mon, m.id) : (zz || MOVES[m.id]); if (!md) return;
      const x = 4 + (k % 2) * 188, y = 294 + Math.floor(k / 2) * 42;
      const row = TYPES[md.t] ? TYPES[md.t].icon : 0;
      drawImg(ctx, 'Graphics/UI/Battle/cursor_fight.png', k === this.i ? 192 : 0, row * 46, 192, 46, x, y, 192, 46);
      const fs = Math.max(13, Math.min(22, Math.floor(22 * 160 / Math.max(160, textW(ctx, md.name, 22)))));
      text(ctx, md.name, x + 96, y + 11 + Math.floor((22 - fs) / 2), { size: fs, align: 'center', color: '#f8f8f8', shadow: '#383838' });
    });
    const m = mons[this.i];
    if (m) {
      const md = dyna ? maxMoveData(this.b.p.mon, m.id) : MOVES[m.id];
      const col = m.pp === 0 ? '#f83818' : (m.pp <= m.max / 4 ? '#f88818' : (m.pp <= m.max / 2 ? '#f8b800' : '#484848'));
      text(ctx, 'PP: ' + m.pp + '/' + m.max, 448, 302, { size: 22, align: 'center', color: col, shadow: '#d0d0c8' });
      drawTypeIcon(ctx, md.t, 416, 336);
    }
    if (m) this.drawMoveInfo(ctx, m, dyna);
  }
  // 고른 기술 정보 (테스터 건의): 분류·위력·명중 + 설명. 플레이어 상자(오른쪽)를 가리지 않게 왼쪽 위에
  drawMoveInfo(ctx, m, dyna) {
    const base = MOVES[m.id]; if (!base) return;
    const zz = this.gims[this.g] === 'z' && typeof zMoveData === 'function' && zMoveData(this.b.p.mon, m.id);
    const md = (dyna ? maxMoveData(this.b.p.mon, m.id) : zz) || base;
    const cat = ['물리', '특수', '변화'][md.c] || '';
    const pw = md.p > 1 ? md.p : '-', acc = md.a > 0 && md.a <= 100 ? md.a : '-';
    // 설명 길이에 맞춰 창 높이를 정하고 아래(기술 버튼 위)에 붙임. 긴 설명(100자 넘음)도 7줄까지
    const lines = wrapText(ctx, md.d || base.d || '', 216, 14).slice(0, 7), h = 36 + lines.length * 17, y0 = 286 - h;
    drawWindow(ctx, 4, y0, 244, h, CHOICE_SKIN);
    text(ctx, cat + '  위력 ' + pw + '  명중 ' + acc, 18, y0 + 8, { size: 17, color: md.c === 0 ? '#c03020' : md.c === 1 ? '#3050c0' : '#606068', shadow: null });
    lines.forEach((l, i) => text(ctx, l, 18, y0 + 30 + i * 17, { size: 14, color: '#404048', shadow: null }));
  }
}

// 레벨업 능력치 창
class LevelUpWindow extends Win {
  constructor(mon, old) { super(); this.mon = mon; this.old = old; this.page = 0; }
  update() { if (Input.trig('A') || Input.trig('B')) { if (this.page === 0) this.page = 1; else this.close(); } }
  draw(ctx) {
    const x = 296, y = 20, w = 208, h = 6 * 32 + 28;
    drawWindow(ctx, x, y, w, h, CHOICE_SKIN);
    STAT_NAMES.forEach((s, i) => {
      text(ctx, s, x + 18, y + 14 + i * 32, { size: 22 });
      const v = this.page === 0 ? '+' + (this.mon.stats[i] - this.old[i]) : String(this.mon.stats[i]);
      text(ctx, v, x + w - 18, y + 14 + i * 32, { size: 22, align: 'right' });
    });
  }
}

// ---------------- 이름 입력 (HTML 오버레이) ----------------
function promptName(title, def = '', maxLen = 8) {
  return new Promise(res => {
    const wrap = document.getElementById('name-overlay');
    const inp = document.getElementById('name-input');
    document.getElementById('name-title').textContent = title;
    inp.value = def; inp.maxLength = maxLen;
    wrap.style.display = 'flex';
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    let closed = false, enterWhileComposing = false;
    const done = () => {
      if (closed) return; closed = true;
      const v = inp.value.trim().slice(0, maxLen);
      wrap.style.display = 'none';
      inp.onkeydown = null; document.getElementById('name-ok').onclick = null;
      document.removeEventListener('keydown', onDocKey, true);
      inp.removeEventListener('compositionend', onCompEnd);
      clearInterval(poll);
      document.removeEventListener('pointerdown', onTouchA, true);
      Input.held = {}; Input.consume();
      setTimeout(() => res(v || def), 50);
    };
    // 한글 입력 중(조합 중)에 누른 Enter는 조합이 끝난 뒤 확인으로 처리 (예전엔 무시돼서 다시 눌러야 했음)
    const onCompEnd = () => { if (enterWhileComposing) { enterWhileComposing = false; setTimeout(done, 0); } };
    inp.addEventListener('compositionend', onCompEnd);
    inp.onkeydown = e => {
      e.stopPropagation();
      if (e.key !== 'Enter') return;
      if (e.isComposing || e.keyCode === 229) { enterWhileComposing = true; return; }
      done();
    };
    // 입력칸 밖(게임 화면 등)을 눌러 포커스가 빠져도 Enter / Z 로 확인되게 (예전엔 게임이 멈춘 것처럼 보였음)
    const onDocKey = e => {
      if (closed || document.activeElement === inp) return;
      if ((e.key === 'Enter' || e.code === 'KeyZ') && !e.isComposing) { e.preventDefault(); e.stopPropagation(); done(); }
    };
    document.addEventListener('keydown', onDocKey, true);
    // 모바일 가상 패드의 A 버튼으로도 확인 (버튼을 직접 감지 + 혹시 몰라 눌린 상태도 확인)
    const onTouchA = e => { if (e.target.closest && e.target.closest('#touch .a')) { e.preventDefault(); done(); } };
    document.addEventListener('pointerdown', onTouchA, true);
    const poll = setInterval(() => { if (document.activeElement !== inp && Input.held.A) done(); }, 100);
    wrap.onclick = e => { if (e.target === wrap) inp.focus(); };   // 바깥 어두운 곳을 누르면 입력칸으로 포커스
    document.getElementById('name-ok').onclick = done;
  });
}

// ---------------- 가방 데이터 ----------------
const Bag = {
  get items() { return Player.bag; },
  add(id, n = 1) { Player.bag[id] = (Player.bag[id] || 0) + n; },
  remove(id, n = 1) { if (!Player.bag[id]) return; Player.bag[id] -= n; if (Player.bag[id] <= 0) delete Player.bag[id]; },
  count(id) { return Player.bag[id] || 0; },
  // 정렬 순서는 도구 목록 순서. 예전엔 비교할 때마다 Object.keys(ITEMS)(1,700여 개)를 새로 만들고 indexOf로 찾아서,
  //   가방 화면이 매 프레임 이걸 반복하며 커서를 움직일 때마다 렉이 걸렸음 → 순서표를 한 번만 만들어 둠
  pocket(pk) {
    if (!Bag._order) { Bag._order = {}; Object.keys(ITEMS).forEach((k, i) => { Bag._order[k] = i; }); }
    const O = Bag._order;
    return Object.keys(Player.bag).filter(id => ITEMS[id] && pocketOf(id) === pk).sort((a, b) => O[a] - O[b]);
  },
};
// 4 = 기술머신 주머니 (제보: 기술머신이 도구 주머니에 섞여 찾기 힘듦 → 원작처럼 따로)
const POCKETS = [[1, '도구'], [2, '회복'], [3, '몬스터볼'], [4, '기술머신'], [8, '중요한 물건']];
function pocketOf(id) { const p = ITEMS[id].pk; return p === 2 || p === 3 || p === 4 || p === 8 ? p : 1; }
// 기술머신·기술레코드로 배울 수 있는지 (가르칠 때와 파티 화면의 "배울 수 있다" 표시가 같은 기준을 씀)
function canLearnTM(mon, mv) { return mon.data.tm.includes(mv) || mon.data.mv.some(x => x[1] === mv); }
ITEMS.LINKINGCORD && (ITEMS.LINKINGCORD.name = '연결의끈', ITEMS.LINKINGCORD.d = '신비한 힘이 담긴 끈. 통신교환으로 진화하는 포켓몬을 진화시킨다.');

// ---------------- 박스(PC) ----------------
const Storage = {
  deposit(mon) {
    for (let b = 0; b < Player.boxes.length; b++) if (Player.boxes[b].length < 30) { Player.boxes[b].push(mon); return b; }
    Player.boxes.push([mon]); return Player.boxes.length - 1;
  }
};

// ---------------- 파티 화면 ----------------
class PartyScreen extends Win {
  constructor(opt = {}) {
    super(); this.opt = opt; this.i = 0; this.swapFrom = -1;
    this.msg = opt.msg || (opt.mode === 'battle' ? '어느 포켓몬과 교체할까요?' : '포켓몬을 선택해 주세요.');
    this.busy = false;
  }
  get party() { return Player.party; }
  update() {
    if (this.busy) return;
    const n = this.party.length;
    const cancelIdx = n; // 취소 버튼
    const max = this.opt.forced ? n - 1 : cancelIdx;
    // 좌우: 한 칸씩. 위아래: 2열 배치라 한 줄(2칸)씩, 끝에서는 닫기 버튼으로 (예전엔 위아래도 한 칸씩이라 옆으로 갔음)
    if (Input.rep('right')) { this.i = this.i >= max ? 0 : this.i + 1; SE.cursor(); }
    if (Input.rep('left')) { this.i = this.i <= 0 ? max : this.i - 1; SE.cursor(); }
    const lastInCol = c => (n - 1) - ((n - 1 - c) % 2 + 2) % 2;   // c 열(0·1)의 맨 아래 포켓몬 번호
    if (Input.rep('down')) {
      if (this.i === cancelIdx) this.i = 0;
      else if (this.i + 2 < n) this.i += 2;
      else this.i = this.opt.forced ? this.i % 2 : cancelIdx;
      SE.cursor();
    }
    if (Input.rep('up')) {
      if (this.i === cancelIdx) this.i = n - 1;
      else if (this.i - 2 >= 0) this.i -= 2;
      else this.i = this.opt.forced ? Math.max(0, Math.min(n - 1, lastInCol(this.i % 2))) : cancelIdx;
      SE.cursor();
    }
    if (Input.trig('B')) {
      if (this.swapFrom >= 0) { this.swapFrom = -1; SE.cancel(); return; }
      if (!this.opt.forced) { SE.cancel(); this.close(-1); }
      return;
    }
    if (Input.trig('A')) {
      if (this.i === cancelIdx) { SE.cancel(); this.close(-1); return; }
      SE.ok();
      this.busy = true;
      this.select(this.i).finally(() => { this.busy = false; });
    }
  }
  async select(i) {
    const mon = this.party[i];
    const mode = this.opt.mode || 'field';
    if (this.swapFrom >= 0) {
      const a = this.swapFrom; this.swapFrom = -1;
      if (a !== i) { [this.party[a], this.party[i]] = [this.party[i], this.party[a]]; Audio2.se('GUI party switch'); }
      return;
    }
    if (mode === 'select' || mode === 'item') { this.close(i); return; }
    if (mode === 'battle') {
      const r = await this.subMenu(['교체한다', '상태를 본다', '그만둔다']);
      if (r === 0) {
        if (mon.fainted) { await this.note(mon.name + '에게는 싸울 기력이 없다!'); return; }
        if (this.opt.battle.p && this.opt.battle.p.mon === mon) { await this.note(mon.name + J.eunneun(mon.name).slice(mon.name.length) + ' 이미 나와 있다!'); return; }
        this.close(i); return;
      }
      if (r === 1) await Game.open(new SummaryScreen(this.party, i, { noSort: true }));   // 전투 중엔 기술 순서 바꾸기 막음 (전투가 기술 번호를 기억함)
      return;
    }
    // 필드
    const opts = ['상태를 본다', '순서를 바꾼다', '도구'];
    if (this.party.length <= 1) opts.splice(1, 1);
    opts.push('그만둔다');
    const r = await this.subMenu(opts);
    if (opts[r] === '상태를 본다') { const k = await Game.open(new SummaryScreen(this.party, i)); }
    else if (opts[r] === '순서를 바꾼다') { this.swapFrom = i; this.msg = '어디로 옮길까요?'; }
    else if (opts[r] === '도구') {
      const o2 = ['지니게 한다', '맡는다', '그만둔다'];
      const r2 = await this.subMenu(o2);
      if (r2 === 0) {
        const id = await Game.open(new BagScreen({ mode: 'give' }));
        if (id) {
          if (mon.item) Bag.add(mon.item);
          Bag.remove(id); mon.item = id;
          await this.note(J.eunneun(mon.name) + ' ' + J.eulreul(itemName(id)) + ' 지니게 되었다.');
          if (Game.world) Game.world.setupFollower(false);
        }
      } else if (r2 === 1) {
        if (!mon.item) await this.note(J.eunneun(mon.name) + ' 아무것도 지니고 있지 않다.');
        else { Bag.add(mon.item); await this.note(mon.name + '에게서 ' + J.eulreul(itemName(mon.item)) + ' 받았다.'); mon.item = null; }
      }
    }
  }
  async subMenu(opts) { return await Game.open(new ChoiceBox(opts, { cancel: opts.length - 1, x: 296, y: 384 - (opts.length * 34 + 28) - 4, w: 208 })); }
  async note(s) { const old = this.msg; this.msg = s; await waitA(); this.msg = old; }
  draw(ctx) {
    drawImg(ctx, 'Graphics/UI/Party/bg.png', 0, 0) || (ctx.fillStyle = '#3aa', ctx.fillRect(0, 0, 512, 384));
    this.party.forEach((m, k) => {
      const x = (k % 2) * 256, y = 16 * (k % 2) + 96 * Math.floor(k / 2);
      const sel = k === this.i, sw = this.swapFrom === k;
      const shape = k === 0 ? 'round' : 'rect';
      let name = 'panel_' + shape + (m.fainted ? '_faint' : '') + (sw ? '_swap' : '') + (sel ? '_sel' : '');
      if (sw && sel) name = 'panel_' + shape + '_swap_sel2';
      if (!drawImg(ctx, 'Graphics/UI/Party/' + name + '.png', x, y)) drawImg(ctx, 'Graphics/UI/Party/panel_' + shape + (sel ? '_sel' : '') + '.png', x, y);
      drawImg(ctx, 'Graphics/UI/Party/icon_ball' + (sel ? '_sel' : '') + '.png', x + 10, y);
      const bob = sel && !m.fainted ? (Math.floor(Game.tick / 8) % 2) * -4 : 0;
      drawMonIcon(ctx, m.species, m.shiny, x + 28, y + 8 + bob, Game.tick, m.fainted);
      textFit(ctx, m.name, x + 96, y + 18, 120, { size: 22, ...WHITE_TEXT });
      if (m.gender !== 'N') text(ctx, m.gender === 'M' ? '♂' : '♀', x + 236, y + 18, { size: 22, align: 'right', color: m.gender === 'M' ? '#68b0f8' : '#f88888', shadow: '#383838' });
      drawImg(ctx, 'Graphics/UI/Party/overlay_lv.png', x + 20, y + 70);
      text(ctx, String(m.level), x + 42, y + 64, { size: 20, ...WHITE_TEXT });
      drawImg(ctx, 'Graphics/UI/Party/overlay_hp_back.png', x + 96, y + 50);
      const r = m.hp / m.maxhp, row = r > 0.5 ? 0 : (r > 0.2 ? 1 : 2);
      if (m.hp > 0) drawImg(ctx, 'Graphics/UI/Party/overlay_hp.png', 0, row * 8, Math.ceil(96 * r), 8, x + 128, y + 52, Math.ceil(96 * r), 8);
      text(ctx, m.hp + '/' + m.maxhp, x + 226, y + 64, { size: 20, align: 'right', ...WHITE_TEXT });
      drawStatusIcon(ctx, m.fainted ? 'FNT' : m.status, x + 78, y + 68);
      if (m.item) drawImg(ctx, 'Graphics/UI/Party/icon_item.png', x + 62, y + 48);
      if (this.opt.mode === 'item' && this.opt.item) {
        const ok = medicineUsable(m, this.opt.item) || (ITEMS[this.opt.item].fl.includes('EvolutionStone') && m.evolutionTarget('item', this.opt.item));
        if (ITEMS[this.opt.item].fl.includes('EvolutionStone') || this.opt.item === 'LINKINGCORD') text(ctx, m.evolutionTarget('item', this.opt.item) ? '가능!' : '불가능', x + 236, y + 64, { size: 18, align: 'right', color: ok ? '#f8f800' : '#c0c0c0', shadow: '#383838' });
        // 기술머신: 누가 배울 수 있는지 (제보: 가르칠 때 배울 수 있는 포켓몬이 표시되지 않음). HP 숫자 자리에 덮어 씀
        const it = ITEMS[this.opt.item];
        if (it.mv && !(it.fl || []).includes('ZCrystal')) {
          const st = m.knows(it.mv) ? ['이미 배움', '#c0c0c0'] : canLearnTM(m, it.mv) ? ['배울 수 있다!', '#f8f800'] : ['배울 수 없다', '#c0c0c0'];
          ctx.fillStyle = 'rgba(40,40,40,0.75)'; ctx.fillRect(x + 128, y + 62, 104, 24);
          text(ctx, st[0], x + 230, y + 64, { size: 18, align: 'right', color: st[1], shadow: '#383838' });
        }
      }
    });
    if (!this.opt.forced) { drawImg(ctx, 'Graphics/UI/Party/icon_cancel' + (this.i === this.party.length ? '_sel' : '') + '.png', 398, 328); text(ctx, '닫기', 454, 340, { size: 22, align: 'center', ...WHITE_TEXT }); }
    // 고른 포켓몬이 지닌 도구 이름 (제보: 누가 무슨 도구를 가졌는지 알기 어려움. 패널엔 작은 가방 아이콘만 있었음)
    const sm = this.party[this.i];
    if (sm && sm.item && ITEMS[sm.item]) text(ctx, '지닌 도구: ' + itemName(sm.item), 12, 306, { size: 18, ...WHITE_TEXT });
    drawWindow(ctx, 4, 334, 388, 46, CHOICE_SKIN);
    text(ctx, this.msg, 20, 346, { size: 22 });
  }
}
function waitA() {
  return new Promise(res => { const w = new Win(); w.update = () => { if (Input.trig('A') || Input.trig('B')) w.close(); }; Game.open(w).then(res); });
}

// ---------------- 포켓몬 요약 ----------------
// 정보 화면 왼쪽 그림을 바꿔 그리는 자리: summaryArt(ctx, mon, cx, 바닥y) 가 있고 그렸으면 true (배포 때만 붙는 파일에서 정의)
const summaryArtAt = (ctx, m, cx, by) => typeof summaryArt === 'function' && summaryArt(ctx, m, cx, by);

class SummaryScreen extends Win {
  constructor(list, idx, opt = {}) {
    super(); this.list = list; this.idx = idx; this.opt = opt;
    this.page = opt.learn ? 2 : 0; this.mi = 0;
    this.sortMode = false; this.sortFrom = -1;   // 기술 화면에서 A → 기술 고르기, A 두 번으로 두 기술 자리 바꾸기
    Audio2.cry(this.mon.species, 0.6);
  }
  get mon() { return this.list[this.idx]; }
  update() {
    if (this.opt.learn) {
      const n = this.mon.moves.length + 1;
      if (Input.rep('up')) { this.mi = (this.mi + n - 1) % n; SE.cursor(); }
      if (Input.rep('down')) { this.mi = (this.mi + 1) % n; SE.cursor(); }
      if (Input.trig('A')) { SE.ok(); this.close(this.mi); }
      if (Input.trig('B')) { SE.cancel(); this.close(-1); }
      return;
    }
    if (this.sortMode) { this.updateSort(); return; }
    // 기술 화면에서 A: 기술 순서 바꾸기로 들어감 (예전엔 A 도 닫기라 순서를 바꿀 방법이 없었음)
    if (this.page === 2 && Input.trig('A') && !this.opt.noSort && this.mon.moves.length > 1) { SE.ok(); this.sortMode = true; this.mi = 0; this.sortFrom = -1; return; }
    // 페이지 순서: 정보(0) → 개체값(3) → 능력치(1) → 기술(2). 개체값은 나중에 넣은 페이지라 번호만 3
    const ord = SummaryScreen.ORDER, at = ord.indexOf(this.page);
    if (Input.trig('left') && at > 0) { this.page = ord[at - 1]; Audio2.se('GUI summary change page', 0.7); }
    if (Input.trig('right') && at < ord.length - 1) { this.page = ord[at + 1]; Audio2.se('GUI summary change page', 0.7); }
    if (Input.trig('up') && this.list.length > 1) { this.idx = (this.idx + this.list.length - 1) % this.list.length; Audio2.cry(this.mon.species, 0.6); }
    if (Input.trig('down') && this.list.length > 1) { this.idx = (this.idx + 1) % this.list.length; Audio2.cry(this.mon.species, 0.6); }
    if (Input.trig('B') || Input.trig('A')) { SE.cancel(); this.close(-1); }
  }
  // 개체값 육각형: 꼭짓점 순서는 위에서 시계 방향으로 HP·공격·방어·스피드·특방·특공 (원작 판정 화면과 같은 배치)
  //   31(최고)인 능력치는 금색, 가운데에 31 개수(1V~6V)
  drawIvHex(ctx, m) {
    const cx = 367, cy = 196, R = 72, order = [0, 1, 2, 5, 4, 3];
    const pt = (k, r) => { const a = -Math.PI / 2 + k * Math.PI / 3; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    // 게임 그림(2배 확대 픽셀)에 맞게: 절반 해상도 버퍼에 안티에일리어싱 없이 점을 찍고 2배로 키워 그림
    const X0 = 228, Y0 = 76, W = 139, H = 147;   // 오른쪽 노트 칸(bg_2) 크기의 절반
    const c = this._ivc || (this._ivc = Object.assign(document.createElement('canvas'), { width: W, height: H }));
    const g = c.getContext('2d'), id = g.createImageData(W, H), px = id.data;
    const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const put = (x, y, col) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255; };
    const hp = r => order.map((_, k) => { const [x, y] = pt(k, typeof r === 'function' ? r(k) : r); return [(x - X0) / 2, (y - Y0) / 2]; });
    // 다각형 채우기: 픽셀 가운데(y+0.5)를 지나는 가로줄마다 변과 만나는 점 사이를 칠함
    const fill = (P, col) => {
      col = rgb(col);
      for (let y = 0; y < H; y++) {
        const yc = y + 0.5, xs = [];
        P.forEach((a, n) => { const b = P[(n + 1) % P.length]; if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
        xs.sort((p, q) => p - q);
        for (let n = 0; n + 1 < xs.length; n += 2) for (let x = Math.round(xs[n]); x < Math.round(xs[n + 1]); x++) put(x, y, col);
      }
    };
    // 테두리: 브레젠험 직선 (1픽셀 = 화면 2px)
    const edge = (P, col) => {
      col = rgb(col);
      P.forEach((a, n) => {
        const b = P[(n + 1) % P.length];
        let x0 = Math.round(a[0] - 0.5), y0 = Math.round(a[1] - 0.5); const x1 = Math.round(b[0] - 0.5), y1 = Math.round(b[1] - 0.5);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
        for (;;) { put(x0, y0, col); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
      });
    };
    fill(hp(R), '#e0e0d8'); edge(hp(R / 2), '#c8c8c0');                   // 바깥 칸 + 절반 눈금
    const ivP = hp(k => R * Math.max(2, m.ivs[order[k]]) / 31);           // 개체값 모양 (0 이어도 점이 안 되게 최소 2)
    fill(ivP, '#78b0f8'); edge(hp(R), '#a0a098'); edge(ivP, '#3070d0');
    g.putImageData(id, 0, 0);
    const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, X0, Y0, W * 2, H * 2); ctx.imageSmoothingEnabled = sm;
    const NAMES = ['HP', '공격', '방어', '특공', '특방', '스피드'];
    order.forEach((si, k) => {
      const [x, y] = pt(k, R + 26), iv = m.ivs[si], best = iv === 31;
      text(ctx, NAMES[si], x, y - 18, { size: 16, align: 'center', color: '#404040', shadow: '#c0c0c0' });
      text(ctx, String(iv), x, y, { size: 18, align: 'center', color: best ? '#d89000' : '#404040', shadow: best ? '#f8e080' : '#c0c0c0' });
    });
  }
  // 기술 순서 바꾸기: 위아래로 고르고 A → 옮길 기술 표시, 다른 기술에서 A → 두 자리 바꿈. B 는 표시 취소 → 한 번 더 B 면 나감
  updateSort() {
    const n = this.mon.moves.length;
    if (Input.rep('up')) { this.mi = (this.mi + n - 1) % n; SE.cursor(); }
    if (Input.rep('down')) { this.mi = (this.mi + 1) % n; SE.cursor(); }
    if (Input.trig('A')) {
      if (this.sortFrom < 0) { this.sortFrom = this.mi; SE.ok(); }
      else {
        const mv = this.mon.moves;
        if (this.sortFrom !== this.mi) { [mv[this.sortFrom], mv[this.mi]] = [mv[this.mi], mv[this.sortFrom]]; Audio2.se('GUI party switch'); }
        this.sortFrom = -1;
      }
    }
    if (Input.trig('B')) { SE.cancel(); if (this.sortFrom >= 0) this.sortFrom = -1; else this.sortMode = false; }
  }
  // 기술 배우기 화면 전용 배치 (bg_learnmove.png 칸 위치에 맞춤)
  //   오른쪽: 기존 기술 4칸(위 22px부터 64px 간격) + 아래 따로 떨어진 새 기술 칸(294px)
  //   왼쪽: 회색 3줄(120/152/184px)에 분류·위력·명중, 그 아래 32px 줄무늬에 설명
  drawLearn(ctx, m) {
    const ink = { color: '#404040', shadow: '#c0c0c0' };
    const moves = m.moves.map(x => x.id).concat([this.opt.learn]);
    moves.forEach((id, i) => {
      const md = MOVES[id]; if (!md) return;
      const top = i < 4 ? 22 + i * 64 : 294;          // 칸의 윗선
      const mv = m.moves[i];
      drawTypeIcon(ctx, md.t, 248, top + 6);
      textFit(ctx, md.name, 318, top + 6, 166, { size: 22, ...ink });
      const pp = mv ? mv.pp + '/' + mv.max : md.pp + '/' + md.pp;
      text(ctx, 'PP', 342, top + 36, { size: 20, ...ink });
      text(ctx, pp, 478, top + 36, { size: 20, align: 'right', ...ink });
      if (i === this.mi) { ctx.strokeStyle = '#f83030'; ctx.lineWidth = 4; ctx.strokeRect(246, top + 2, 240, 62); }
    });
    // 새 기술 칸 위 작은 표시
    text(ctx, 'NEW', 488, 274, { size: 16, align: 'right', color: '#f8f8f8', shadow: '#a03030' });
    // 선택한 기술 정보
    const md = MOVES[moves[this.mi]];
    if (!md) return;
    const W = { color: '#f8f8f8', shadow: '#404040' };
    const rows = [['분류', ['물리', '특수', '변화'][md.c]], ['위력', md.p > 1 ? String(md.p) : '---'], ['명중', md.a > 0 ? String(md.a) : '---']];
    rows.forEach(([a, v], i) => {
      text(ctx, a, 14, 124 + i * 32, { size: 20, ...W });
      text(ctx, v, 197, 124 + i * 32, { size: 20, align: 'center', ...ink });
    });
    wrapText(ctx, md.d, 214, 18).slice(0, 5).forEach((l, i) => text(ctx, l, 10, 222 + i * 32, { size: 18, ...ink }));
  }
  draw(ctx) {
    const m = this.mon, d = m.data;
    const bg = this.opt.learn ? 'bg_learnmove' : ['bg_1', 'bg_3', 'bg_4', 'bg_2'][this.page];
    drawImg(ctx, 'Graphics/UI/Summary/' + bg + '.png', 0, 0) || (ctx.fillStyle = '#ddd', ctx.fillRect(0, 0, 512, 384));
    const titles = ['포켓몬 정보', '능력치', '기술', '개체값'];
    text(ctx, this.opt.learn ? '기술 배우기' : titles[this.page], 10, 8, { size: 24, ...WHITE_TEXT });
    // 왼쪽 공통: 이름, 레벨, 스프라이트
    drawImg(ctx, 'Graphics/UI/Summary/icon_ball_' + (m.ball || 'POKEBALL') + '.png', 14, 60);
    text(ctx, m.name, 46, 62, { size: 22, ...WHITE_TEXT });
    text(ctx, String(m.level), 46, 94, { size: 22, color: '#404040', shadow: '#c0c0c0' });
    if (m.gender !== 'N') text(ctx, m.gender === 'M' ? '♂' : '♀', this.opt.learn ? 128 : 178, 62, { size: 22, color: m.gender === 'M' ? '#68b0f8' : '#f88888', shadow: '#383838' });
    // 바꿔 그린 그림 (기술 탭은 기술 설명을 보는 순서 바꾸기 중에는 원래대로)
    const art = !this.opt.learn && !(this.page === 2 && this.sortMode) && summaryArtAt(ctx, m, 104, 274);
    if (this.opt.learn) {
      // 기술 배우기 배경(bg_learnmove)은 이름 칸 오른쪽에 빈자리가 있음 → 아이콘을 그곳에 (아래 분류/위력 칸을 가리지 않게)
      drawMonIcon(ctx, m.species, m.shiny, 150, 50, Game.tick);
    } else if (art) {
    } else if (this.page === 2) {
      drawMonIcon(ctx, m.species, m.shiny, 46, 120, Game.tick);
    } else drawMonSprite(ctx, 'Front', m.species, m.shiny, 104, 270, 2, Game.tick, { sizeMul: 0.85 });
    if (m.shiny) drawImg(ctx, 'Graphics/UI/shiny.png', 2, 134);
    if (!this.opt.learn) drawStatusIcon(ctx, m.fainted ? 'FNT' : m.status, 124, 100);
    if (this.opt.learn) { this.drawLearn(ctx, m); return; }
    if (this.opt.learn || this.page === 2) {
      // 기술 목록
      const moves = m.moves.map(x => x.id);
      if (this.opt.learn) moves.push(this.opt.learn);
      moves.forEach((id, i) => {
        const md = MOVES[id]; const y = 98 + i * 64 - (this.opt.learn ? 0 : 0);
        const mv = m.moves[i];
        drawTypeIcon(ctx, md.t, 246, y - 2);
        textFit(ctx, md.name, 318, y - 1, 170, { size: 22, color: '#404040', shadow: '#c0c0c0' });
        const pp = mv ? mv.pp + '/' + mv.max : md.pp + '/' + md.pp;
        text(ctx, 'PP', 342, y + 30, { size: 20, color: '#404040', shadow: '#c0c0c0' });
        text(ctx, pp, 460, y + 30, { size: 20, align: 'right', color: '#404040', shadow: '#c0c0c0' });
        if (this.sortMode && i === this.sortFrom) { ctx.strokeStyle = '#3080f8'; ctx.lineWidth = 4; ctx.strokeRect(236, y - 14, 262, 68); }   // 옮길 기술 (파랑)
        if ((this.opt.learn || this.sortMode) && i === this.mi) { ctx.strokeStyle = '#f83030'; ctx.lineWidth = 4; ctx.strokeRect(240, y - 10, 254, 60); }
      });
      // 선택 기술 설명
      const sel = this.opt.learn || this.sortMode ? moves[this.mi] : null;
      if (sel) {
        const md = MOVES[sel];
        text(ctx, '분류 ' + ['물리', '특수', '변화'][md.c], 16, 156, { size: 20, color: '#404040', shadow: '#c0c0c0' });
        text(ctx, '위력 ' + (md.p > 1 ? md.p : '---'), 16, 184, { size: 20, color: '#404040', shadow: '#c0c0c0' });
        text(ctx, '명중 ' + (md.a > 0 ? md.a : '---'), 16, 212, { size: 20, color: '#404040', shadow: '#c0c0c0' });
        wrapText(ctx, md.d, 210, 18).slice(0, 5).forEach((l, i) => text(ctx, l, 12, 248 + i * 24, { size: 18, color: '#404040', shadow: '#c0c0c0' }));
      } else {
        // 그림이 왼쪽 칸을 차지하면 안내 글은 아래 칸으로
        const ty = art ? 322 : 200, hy = art ? 356 : 236, tx = art ? 64 : 12;
        text(ctx, '종류: ' + d.t.map(typeName).join('/'), tx, ty, { size: art ? 16 : 20, color: '#404040', shadow: '#c0c0c0' });
        if (!this.opt.noSort && m.moves.length > 1) text(ctx, art ? 'A: 순서 바꾸기' : 'A: 기술 순서 바꾸기', tx, hy, { size: art ? 16 : 18, color: '#404040', shadow: '#c0c0c0' });
      }
      return;
    }
    if (this.page === 0) {
      const rows = [['도감 No.', String(d.n).padStart(4, '0')], ['이름', d.name], ['타입', ''], ['어버이', m.ot || '-'], ['성격', NATURES[m.nature]]];
      rows.forEach(([a, b], i) => {
        text(ctx, a, 238, 80 + i * 32, { size: 22, ...WHITE_TEXT });
        if (b) text(ctx, b, 435, 80 + i * 32, { size: 22, align: 'center', color: '#404040', shadow: '#c0c0c0' });
      });
      d.t.forEach((t, i) => drawTypeIcon(ctx, t, d.t.length === 1 ? 403 : 370 + i * 66, 144));
      text(ctx, '도구: ' + (m.item ? itemName(m.item) : '없음'), 12, 300, { size: 18, color: '#404040', shadow: '#c0c0c0' });
      text(ctx, '테라: ' + typeName(m.tera) + (m.gmaxF ? '  ★거다이맥스' : ''), 12, 324, { size: 18, color: '#404040', shadow: '#c0c0c0' });
      text(ctx, '경험치', 238, 240, { size: 22, ...WHITE_TEXT });
      text(ctx, String(m.exp), 488, 272, { size: 22, align: 'right', color: '#404040', shadow: '#c0c0c0' });
      text(ctx, '다음 레벨까지', 238, 304, { size: 22, ...WHITE_TEXT });
      text(ctx, m.level >= 100 ? '0' : String(m.expAt(m.level + 1) - m.exp), 488, 334, { size: 22, align: 'right', color: '#404040', shadow: '#c0c0c0' });
      const im = img('Graphics/UI/Summary/overlay_exp.png');
      if (im) ctx.drawImage(im, 0, 0, im.width, im.height, 362, 372, Math.floor(128 * m.expProgress()), im.height);
      if (m.metMap) text(ctx, m.metMap + ' (Lv.' + m.metLevel + ')', 12, 352, { size: 16, color: '#404040', shadow: '#c0c0c0' });
    } else if (this.page === 3) {
      // 개체값 (테스터 건의: 능력치별 개체값과 몇 V 인지). 두 번째 탭(노트 칸 배경)에 육각형 + 아래 줄에 V 수·합계
      this.drawIvHex(ctx, m);
      const v = m.ivs.filter(x => x === 31).length;
      text(ctx, v + 'V', 240, 334, { size: 22, color: v ? '#d89000' : '#404040', shadow: v ? '#f8e080' : '#c0c0c0' });
      text(ctx, '합계 ' + m.ivs.reduce((a, b) => a + b, 0) + ' / 186', 494, 336, { size: 20, align: 'right', color: '#404040', shadow: '#c0c0c0' });
    } else {
      // 능력치
      const ys = [82, 126, 158, 190, 222, 254];
      STAT_NAMES.forEach((s, i) => {
        const nm = natureMod(m.nature, i);
        const col = nm > 1 ? '#e04848' : nm < 1 ? '#4878e0' : null;
        text(ctx, s, 248, ys[i], { size: 22, ...(col ? { color: '#f8f8f8', shadow: col } : WHITE_TEXT) });
        const v = i === 0 ? m.hp + '/' + m.maxhp : String(m.stats[i]);
        text(ctx, v, 456, ys[i], { size: 22, align: 'right', color: '#404040', shadow: '#c0c0c0' });
      });
      const r = m.hp / m.maxhp, row = r > 0.5 ? 0 : (r > 0.2 ? 1 : 2);
      drawImg(ctx, 'Graphics/UI/Summary/overlay_hp.png', 0, row * 6, Math.ceil(96 * r), 6, 360, 110, Math.ceil(96 * r), 6);
      text(ctx, '특성: ' + abilityName(m.ability) + (m.abHidden ? ' (숨겨진 특성)' : ''), 224, 290, { size: 20, ...WHITE_TEXT });
      wrapText(ctx, (ABILITIES[m.ability] || {}).d || '', 270, 18).slice(0, 2).forEach((l, i) => text(ctx, l, 224, 324 + i * 24, { size: 18, color: '#404040', shadow: '#c0c0c0' }));
    }
  }
}
SummaryScreen.ORDER = [0, 3, 1, 2];

// ---------------- 가방 ----------------
class BagScreen extends Win {
  constructor(opt = {}) {
    super(); this.opt = opt;
    this.pockets = POCKETS;
    this.pi = BagScreen.lastPocket || 0;
    if (opt.mode === 'battle' && BagScreen.lastPocket === undefined) this.pi = 1;
    this.ii = 0; this.top = 0; this.busy = false;
  }
  // 같은 프레임 안(update·draw)에서는 한 번만 계산 (가방 내용이 바뀌면 다음 프레임에 다시 계산)
  get list() { if (this._lt !== Game.tick || this._lp !== this.pi) { this._lt = Game.tick; this._lp = this.pi; this._list = Bag.pocket(this.pockets[this.pi][0]); } return this._list; }
  update() {
    if (this.busy) return;
    const L = this.list;
    if (Input.trig('left')) { this.pi = (this.pi + this.pockets.length - 1) % this.pockets.length; this.ii = 0; this.top = 0; SE.cursor(); }
    if (Input.trig('right')) { this.pi = (this.pi + 1) % this.pockets.length; this.ii = 0; this.top = 0; SE.cursor(); }
    const n = L.length + 1; // 마지막은 닫기
    if (Input.rep('up')) { this.ii = (this.ii + n - 1) % n; SE.cursor(); }
    if (Input.rep('down')) { this.ii = (this.ii + 1) % n; SE.cursor(); }
    if (this.ii < this.top) this.top = this.ii;
    // 목록 칸에는 6줄이 들어감 (예전엔 7줄이라 마지막 줄이 아래 설명 칸까지 내려가 그려졌음)
    if (this.ii >= this.top + 6) this.top = this.ii - 5;
    if (Input.trig('B')) { SE.cancel(); BagScreen.lastPocket = this.pi; this.close(null); return; }
    if (Input.trig('A')) {
      if (this.ii >= L.length) { SE.cancel(); BagScreen.lastPocket = this.pi; this.close(null); return; }
      SE.ok(); this.busy = true;
      this.choose(L[this.ii]).finally(() => this.busy = false);
    }
  }
  async choose(id) {
    BagScreen.lastPocket = this.pi;
    const it = ITEMS[id], mode = this.opt.mode || 'field';
    if (mode === 'sell' || mode === 'give') {
      if (mode === 'give' && (pocketOf(id) === 8 || pocketOf(id) === 4)) { await this.note('그건 지니게 할 수 없다.'); return; }
      this.close(id); return;
    }
    if (mode === 'battle') {
      if (it.fl.includes('PokeBall')) {
        if (!this.opt.battle.wild) { await this.note('그건 여기서 쓸 수 없다!'); return; }
        if (Player.party.length >= 6 && Player.boxes.every(b => b.length >= 30)) { await this.note('더 이상 포켓몬을 가질 수 없다!'); return; }
        this.close({ item: id }); return;
      }
      if (pocketOf(id) === 2) {
        const t = await Game.open(new PartyScreen({ mode: 'item', item: id, msg: '누구에게 사용할까요?' }));
        if (t < 0) return;
        if (!medicineUsable(Player.party[t], id)) { await this.note('효과가 없을 것 같다.'); return; }
        this.close({ item: id, target: t }); return;
      }
      await this.note('지금은 사용할 수 없다!'); return;
    }
    // 필드
    const opts = [];
    // FORM_FIELD(forms.js): 유전자쐐기·네크로플러스·그라시데아꽃 등 변신 도구도 '사용한다' (예전엔 빠져 있어 쓸 수 없었음)
    const usable = !!FORM_FIELD[id] || id === 'ABILITYCAPSULE' || id === 'ABILITYPATCH' || pocketOf(id) === 2 || it.fl.includes('EvolutionStone') || !!it.mv || ['RARECANDY', 'REPEL', 'SUPERREPEL', 'MAXREPEL', 'ESCAPEROPE', 'LINKINGCORD'].includes(id) || /TERASHARD$/.test(id);
    if (usable) opts.push('사용한다');
    // 가방에서 바로 지니게 하기 (예전엔 포켓몬 → 도구 → 지니게 한다 로만 돼서 메가스톤·구슬을 못 지니게 하는 줄 아는 분이 많았음)
    if (pocketOf(id) !== 8) opts.push(...(pocketOf(id) === 4 ? [] : ['지니게 한다']), '버린다');   // 기술머신은 지닐 수 없음 (원작과 같음)
    opts.push('그만둔다');
    const r = await Game.open(new ChoiceBox(opts, { cancel: opts.length - 1, x: 280, y: 384 - (opts.length * 34 + 28) - 50, w: 200 }));
    if (opts[r] === '사용한다') await useItemField(id, s => this.note(s), this);
    else if (opts[r] === '지니게 한다') {
      const t = await Game.open(new PartyScreen({ mode: 'select', msg: '누구에게 지니게 할까요?' }));
      const mon = t >= 0 ? Player.party[t] : null;
      if (!mon) return;
      if (mon.item) { Bag.add(mon.item); await this.note(mon.name + '에게서 ' + J.eulreul(itemName(mon.item)) + ' 받았다.'); }
      Bag.remove(id); mon.item = id;
      await this.note(J.eunneun(mon.name) + ' ' + J.eulreul(itemName(id)) + ' 지니게 되었다.');
      if (Game.world) Game.world.setupFollower(false);
    }
    else if (opts[r] === '버린다') {
      const q = await Game.open(new QuantityBox(Bag.count(id)));
      if (q > 0) { Bag.remove(id, q); await this.note(J.eulreul(itemName(id)) + ' ' + q + '개 버렸다.'); }
    }
  }
  async note(s) { this.noteText = s; await waitA(); this.noteText = null; }
  draw(ctx) {
    const pk = this.pockets[this.pi][0];
    drawImg(ctx, 'Graphics/UI/Bag/bg_' + pk + '.png', 0, 0) || (ctx.fillStyle = '#e88', ctx.fillRect(0, 0, 512, 384));
    drawImg(ctx, 'Graphics/UI/Bag/bag_' + pk + (Player.gender === 'F' ? '_f' : '') + '.png', 30, 20);
    text(ctx, this.pockets[this.pi][1], 94, 182, { size: 22, align: 'center', color: '#404040', shadow: '#c0c0c0' });
    // 주머니 아이콘: 배경 그림엔 원작 주머니 8칸이 그려져 있어서 덮고, 실제 쓰는 주머니(4개)만 다시 그림. 고른 주머니는 색 아이콘
    //   icon_pocket.png: 위 줄 = 색 아이콘 28×28 (주머니 번호 순), 아래 줄(y 28) = 회색 아이콘 20×20
    ctx.fillStyle = '#b8b8b8'; ctx.fillRect(5, 230, 178, 21);
    const cw = 178 / this.pockets.length;
    this.pockets.forEach(([p], k) => {
      const cx = Math.round(5 + cw * k + cw / 2);
      if (k === this.pi) drawImg(ctx, 'Graphics/UI/Bag/icon_pocket.png', (p - 1) * 28, 0, 28, 28, cx - 14, 226, 28, 28);
      else drawImg(ctx, 'Graphics/UI/Bag/icon_pocket.png', (p - 1) * 20, 28, 20, 20, cx - 10, 230, 20, 20);
    });
    text(ctx, '◀', 6, 182, { size: 18, ...WHITE_TEXT }); text(ctx, '▶', 166, 182, { size: 18, ...WHITE_TEXT });
    const L = this.list;
    for (let k = 0; k < 6; k++) {
      const i = this.top + k; if (i > L.length) break;
      const y = 16 + k * 46;
      if (i === this.ii) drawImg(ctx, 'Graphics/UI/Bag/cursor.png', 178, y - 22) || (ctx.fillStyle = 'rgba(255,120,80,0.35)', ctx.fillRect(186, y - 4, 270, 34));
      if (i === L.length) { text(ctx, '가방 닫기', 210, y, { size: 22, color: '#404040', shadow: '#c0c0c0' }); continue; }
      const id = L[i];
      textFit(ctx, itemName(id), 210, y, 190, { size: 22, color: '#404040', shadow: '#c0c0c0' });
      if (pocketOf(id) !== 8) text(ctx, 'x' + Bag.count(id), 450, y, { size: 22, align: 'right', color: '#404040', shadow: '#c0c0c0' });
    }
    const sel = L[this.ii];
    if (sel) {
      drawImg(ctx, 'Graphics/Items/' + sel + '.png', 0, 0, 48, 48, 24, 312, 48, 48);
      wrapText(ctx, this.noteText || ITEMS[sel].d || '', 420, 20).slice(0, 2).forEach((l, i) => text(ctx, l, 84, 316 + i * 28, { size: 20, ...WHITE_TEXT }));
    } else if (this.noteText) text(ctx, this.noteText, 84, 316, { size: 20, ...WHITE_TEXT });
    if (this.opt.mode === 'sell') text(ctx, '팔 물건을 고르세요', 84, 350, { size: 18, ...WHITE_TEXT });
  }
}

// 필드에서 아이템 사용
async function useItemField(id, noteFn, bagScreen) {
  const it = ITEMS[id];
  if (id === 'REPEL' || id === 'SUPERREPEL' || id === 'MAXREPEL') {
    if (Player.repel > 0) { await noteFn('이전에 사용한 스프레이의 효과가 남아 있다.'); return; }
    Player.repel = { REPEL: 100, SUPERREPEL: 200, MAXREPEL: 250 }[id]; Bag.remove(id); Audio2.se('Repel');
    await noteFn(J.eulreul(itemName(id)) + ' 뿌렸다! 약한 야생 포켓몬이 나오지 않는다.'); return;
  }
  if (id === 'ESCAPEROPE') {
    const cave = Game.world && Game.world.def.cave;   // 동굴 안: 원작처럼 들어온 입구 앞으로
    if (!Game.world || !(Game.world.def.outdoor || cave)) { await noteFn('여기서는 쓸 수 없다!'); return; }
    Bag.remove(id); if (bagScreen) bagScreen.close(null);
    Game.closeAllUI();
    if (cave) await Game.world.exitInterior(); else await Game.world.warpToHeal();
    return;
  }
  // 테라피스는 50개가 있어야 고를 수 있음 (포켓몬을 고르기 전에 확인)
  if (/TERASHARD$/.test(id) && Bag.count(id) < 50) { await noteFn('테라피스가 50개 필요하다! (현재 ' + Bag.count(id) + '개)'); return; }
  // 포켓몬은 여기서 한 번만 고름 (제보: 기술머신·특성캡슐·테라피스는 아래에서 또 골라 두 번 선택해야 했음)
  const isTM = it.mv && !(it.fl || []).includes('ZCrystal');
  const t = await Game.open(new PartyScreen({ mode: 'item', item: id, msg: isTM ? moveName(it.mv) + '을(를) 누구에게?' : '누구에게 사용할까요?' }));
  if (t < 0) return;
  const mon = Player.party[t];
  if (it.fl.includes('EvolutionStone') || id === 'LINKINGCORD') {
    const evo = mon.evolutionTarget('item', id);
    if (!evo) { await noteFn('효과가 없을 것 같다.'); return; }
    Bag.remove(id);
    await Game.open(new EvolutionScene(mon, evo));
    return;
  }
  if (id === 'ABILITYCAPSULE' || id === 'ABILITYPATCH') {
    const d = mon.data;
    if (id === 'ABILITYCAPSULE') {
      if (mon.abHidden || (d.ab || []).length < 2) { await noteFn('효과가 없을 것 같다.'); return; }
      const nx = d.ab[((mon.abIdx || 0) + 1) % d.ab.length];
      if (!(await yesNo(mon.name + '의 특성을 ' + J.ro(abilityName(nx)) + ' 바꾸겠습니까?'))) return;
      mon.abIdx = ((mon.abIdx || 0) + 1) % d.ab.length;
    } else {
      if (mon.abHidden || !(d.hab || []).length) { await noteFn('효과가 없을 것 같다.'); return; }
      if (!(await yesNo(mon.name + '의 특성을 숨겨진 특성 ' + J.ro(abilityName(d.hab[0])) + ' 바꾸겠습니까?'))) return;
      mon.abHidden = true;
    }
    Bag.remove(id); Audio2.se('Pkmn level up');
    await noteFn(mon.name + '의 특성이 ' + J.ro(abilityName(mon.ability)) + ' 바뀌었다!');
    return;
  }
  if (isTM) {
    if (!canLearnTM(mon, it.mv)) { await noteFn(J.eunneun(mon.name) + ' ' + J.eulreul(moveName(it.mv)) + ' 배울 수 없다!'); return; }
    if (mon.knows(it.mv)) { await noteFn(J.eunneun(mon.name) + ' 이미 그 기술을 알고 있다!'); return; }
    await learnMoveFlow(mon, it.mv, s => say(s));
    return;
  }
  if (/TERASHARD$/.test(id)) {
    const ty = id.replace('TERASHARD', '');
    Bag.remove(id, 50); Player.party[t].tera = ty;
    await noteFn(Player.party[t].name + '의 테라스탈 타입이 ' + typeName(ty) + J.ro(typeName(ty)).slice(typeName(ty).length) + ' 바뀌었다!');
    return;
  }
  if (id === 'RARECANDY') {
    if (mon.level >= 100 || mon.fainted) { await noteFn('효과가 없을 것 같다.'); return; }
    Bag.remove(id);
    mon.exp = mon.expAt(mon.level + 1);
    const old = mon.levelUp(); Audio2.se('Pkmn level up');
    await say(mon.name + '의 레벨이 ' + mon.level + J.ro(String(mon.level)).slice(String(mon.level).length) + ' 올랐다!');
    await Game.open(new LevelUpWindow(mon, old));
    for (const mv of mon.movesLearnedAt(mon.level)) await learnMoveFlow(mon, mv, s => say(s));
    const evo = mon.evolutionTarget('level');
    if (evo) await Game.open(new EvolutionScene(mon, evo));
    return;
  }
  if (!medicineUsable(mon, id)) { await noteFn('효과가 없을 것 같다.'); return; }
  const msg = applyMedicine(mon, id);
  Bag.remove(id); Audio2.se('Use item in party');
  await noteFn(msg);
}

// ---------------- 진화 연출 ----------------
class EvolutionScene extends Win {
  constructor(mon, target) {
    super(); this.mon = mon; this.target = target; this.t = 0; this.phase = 0; this.cancel = false;
    this.oldName = mon.name; this.oldSpecies = mon.species;
    this.run();
  }
  async run() {
    this.prevBGM = Audio2.bgmName;
    Audio2.stopBGM();
    this.msg = '어라...!? ' + this.oldName + '의 모습이...!';
    Audio2.cry(this.oldSpecies);
    await sleep(1500);
    Audio2.playME('Evolution start');
    await sleep(400);
    Audio2.playBGM('Evolution');
    this.phase = 1;
    const t0 = Game.tick;
    while (Game.tick - t0 < 360) {
      await frames(1);
      if (Input.trig('B')) { this.cancel = true; break; }
    }
    this.phase = 2;
    Audio2.stopBGM();
    if (this.cancel) {
      this.msg = '어라...? ' + this.oldName + '의 변화가 멈췄다!';
      await waitA();
    } else {
      const oldName = this.oldName;
      const hadNick = !!this.mon.nickname;
      this.mon.evolve(this.target);
      this.phase = 3;
      Audio2.cry(this.target);
      await Audio2.playME('Evolution success');
      this.msg = '축하합니다! ' + J.eunneun(oldName) + ' ' + J.ro(SPECIES[this.target].name) + ' 진화했다!';
      Player.seen[this.target] = true; Player.caught[this.target] = true;
      await waitA();
      // 진화 후 배우는 기술 (레벨 0 = 진화 시 습득)
      for (const mv of this.mon.movesLearnedAt(0)) { this.msg = ''; await learnMoveFlow(this.mon, mv, s => say(s)); }
      for (const mv of this.mon.movesLearnedAt(this.mon.level)) await learnMoveFlow(this.mon, mv, s => say(s));
    }
    if (this.prevBGM) Audio2.playBGM(this.prevBGM);
    this.close();
  }
  // 진화 중 배경 연출: 어두운 막 + 천천히 도는 빛줄기 + 아래에서 떠오르는 빛 알갱이
  drawEvoAura(ctx, t, e) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,16,40,' + (0.35 + e * 0.25).toFixed(2) + ')'; ctx.fillRect(0, 0, 512, 384);
    ctx.translate(256, 200); ctx.rotate(t / 240);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      ctx.rotate(Math.PI / 5);
      ctx.fillStyle = 'rgba(120,190,255,' + (0.04 + e * 0.06).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, -300); ctx.lineTo(18, -300); ctx.closePath(); ctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const n = 14 + Math.floor(e * 20);
    for (let i = 0; i < n; i++) {
      const sx = (i * 97) % 300 + 106, life = ((t * (1 + i % 3) + i * 53) % 160) / 160;
      const x = sx + Math.sin(t / 20 + i) * 8, y = 270 - life * 220, r = 1.5 + (i % 3);
      ctx.fillStyle = 'rgba(200,240,255,' + (Math.sin(life * Math.PI) * 0.9).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // 진화 완료 빛 고리 (k: 0→1)
  drawEvoBurst(ctx, k) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const a = (1 - k);
    ctx.strokeStyle = 'rgba(170,225,255,' + (a * 0.9).toFixed(2) + ')'; ctx.lineWidth = 6 * a + 1;
    ctx.beginPath(); ctx.arc(256, 190, 30 + k * 220, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const ang = i * Math.PI / 8, d = 40 + k * 170;
      ctx.fillStyle = 'rgba(255,245,200,' + (a * 0.9).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(256 + Math.cos(ang) * d, 190 + Math.sin(ang) * d * 0.8, 3 * a + 1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  draw(ctx) {
    drawImg(ctx, 'Graphics/UI/evolution_bg.png', 0, 0) || (ctx.fillStyle = '#000', ctx.fillRect(0, 0, 512, 384));
    const t = Game.tick;
    if (this.phase === 1) {
      // 진화 중: 하얗게 번쩍이던 실루엣 대신, 은은한 푸른 빛을 두른 채 옛 모습↔새 모습이 작아졌다 커지며 바뀜 (점점 빨라짐)
      if (this.t1 === undefined) this.t1 = t;
      const e = Math.min(1, (t - this.t1) / 360);           // 진행도 0→1
      this.drawEvoAura(ctx, t, e);
      const ph = (t - this.t1) * (0.05 + e * 0.35);          // 바뀌는 속도
      const sn = Math.sin(ph);
      const glow = 'rgba(150,220,255,' + (0.6 + e * 0.4).toFixed(2) + ')';
      drawMonSprite(ctx, 'Front', sn > 0 ? this.oldSpecies : this.target, this.mon.shiny, 256, 250, 2, t, {
        still: true, sizeMul: 0.72 + 0.28 * Math.abs(sn), ground: true,
        filter: 'brightness(' + (1.15 + e * 0.35).toFixed(2) + ') saturate(' + (1 - e * 0.5).toFixed(2) + ') drop-shadow(0 0 6px ' + glow + ') drop-shadow(0 0 14px ' + glow + ')'
      });
    } else {
      if (this.phase === 3 && this.t3 === undefined) this.t3 = t;
      const b = this.t3 !== undefined ? t - this.t3 : 99;
      // 진화 완료 순간: 하얀 화면 대신 빛 고리가 퍼지고 반짝이가 흩어짐 (약 0.8초)
      if (b < 48) this.drawEvoBurst(ctx, b / 48);
      drawMonSprite(ctx, 'Front', this.phase === 3 ? this.target : this.oldSpecies, this.mon.shiny, 256, 250, 2, t, { ground: true, sizeMul: b < 12 ? 1.08 - b * 0.0067 : 1 });
    }
    if (this.msg) {
      const col = drawSpeechWindow(ctx, 8, 280, 496, 96);
      wrapText(ctx, this.msg, 448, 24).slice(0, 2).forEach((l, i) => text(ctx, l, 30, 298 + i * 34, { size: 24, color: col, shadow: col === '#f8f8f8' ? '#303030' : '#d0d0c8' }));
    }
  }
}

// ---------------- 상점 ----------------
class ShopScreen extends Win {
  // 가방 주머니 순서로 묶어서 보여 줌: 볼 → 회복약 → 도구(스프레이·진화의 돌 등) → 기술머신 → 중요한 물건 (회원 건의, 같은 종류 안에서는 원래 순서)
  constructor(stock) { super(); const O = { 3: 0, 2: 1, 1: 2, 4: 3, 8: 4 }; this.stock = [...stock].sort((x, y) => O[pocketOf(x)] - O[pocketOf(y)]); this.i = 0; this.top = 0; this.busy = false; this.msg = '무엇을 사시겠어요?'; }
  update() {
    if (this.busy) return;
    const n = this.stock.length + 1;
    if (Input.rep('up')) { this.i = (this.i + n - 1) % n; SE.cursor(); }
    if (Input.rep('down')) { this.i = (this.i + 1) % n; SE.cursor(); }
    if (this.i < this.top) this.top = this.i;
    if (this.i >= this.top + 6) this.top = this.i - 5;
    if (Input.trig('B')) { SE.cancel(); this.close(); return; }
    if (Input.trig('A')) {
      if (this.i === this.stock.length) { SE.cancel(); this.close(); return; }
      SE.ok(); this.busy = true; this.buy(this.stock[this.i]).finally(() => this.busy = false);
    }
  }
  async buy(id) {
    const price = ITEMS[id].pr;
    const max = Math.min(99, Math.floor(Player.money / Math.max(1, price)));
    if (max < 1) { this.msg = '돈이 부족하네요.'; await waitA(); this.msg = '무엇을 사시겠어요?'; return; }
    this.msg = J.eulreul(itemName(id)) + ' 몇 개 사시겠어요?';
    const q = await Game.open(new QuantityBox(max, price));
    if (q > 0) {
      this.msg = itemName(id) + ' ' + q + '개는 ' + (price * q) + '원입니다. 괜찮으세요?';
      const ok = await Game.open(new ChoiceBox(['예', '아니오'], { cancel: 1, x: 400, y: 200 }));
      if (ok === 0) {
        Player.money -= price * q; Bag.add(id, q); Audio2.se('Mart buy item');
        this.msg = '감사합니다!';
        if (id === 'POKEBALL' && q >= 10) { Bag.add('PREMIERBALL', Math.floor(q / 10)); this.msg = '덤으로 프리미어볼도 드릴게요!'; }
        await waitA();
      }
    }
    this.msg = '무엇을 사시겠어요?';
  }
  draw(ctx) {
    if (Game.world) Game.world.draw(ctx);
    drawImg(ctx, 'Graphics/UI/Mart/bg.png', 0, 0);
    drawWindow(ctx, 4, 4, 196, 56, CHOICE_SKIN);
    text(ctx, Player.money + '원', 184, 18, { size: 22, align: 'right' });
    for (let k = 0; k < 6; k++) {
      const i = this.top + k; if (i > this.stock.length) break;
      const y = 22 + k * 32;
      if (i === this.i) drawCursorArrow(ctx, 202, y);
      if (i === this.stock.length) { text(ctx, '그만둔다', 222, y, { size: 22 }); continue; }
      const id = this.stock[i];
      textFit(ctx, itemName(id), 222, y, 170, { size: 22 });
      text(ctx, ITEMS[id].pr + '원', 484, y, { size: 22, align: 'right' });
    }
    const sel = this.stock[this.i];
    if (sel) {
      drawImg(ctx, 'Graphics/Items/' + sel + '.png', 0, 0, 48, 48, 16, 300, 48, 48);
      wrapText(ctx, ITEMS[sel].d || '', 410, 20).slice(0, 3).forEach((l, i) => text(ctx, l, 84, 290 + i * 28, { size: 20, ...WHITE_TEXT }));
      text(ctx, '가방에 ' + Bag.count(sel) + '개', 16, 250, { size: 18, ...WHITE_TEXT });
    }
    // 안내 문구: 돈 창 아래 왼쪽 빈 칸에 줄바꿈해서 (예전엔 폭 300 한 줄이라 "…원입니다. 괜찮으세요?" 가 오른쪽 물건 목록 위로 넘쳐 겹쳐 보였음)
    const ml = wrapText(ctx, this.msg, 160, 18).slice(0, 5);
    drawWindow(ctx, 4, 66, 186, 20 + ml.length * 24, CHOICE_SKIN);
    ml.forEach((l, i) => text(ctx, l, 16, 76 + i * 24, { size: 18 }));
  }
}

// ---------------- PC 박스 ----------------
// 파티와 박스를 한 화면에서 정리 (제보: 순서대로 들어가기만 해서 불편, 본가처럼 자유롭게 옮기고 싶음)
//   * 커서 자리 3곳: 박스 칸(0~29) · 왼쪽 파티 칸(0~5) · 위쪽 박스 이름(◀▶ 로 박스 넘기기, 제보: 양 끝에서 넘어가는 게 불편)
//   * A: 포켓몬 메뉴(옮긴다·상태·놓아준다) / 손에 들고 있으면 그 칸에 놓음(포켓몬이 있으면 서로 바꿈)
//   * 박스에서 파티로 오면 예전 "데려가기"처럼 회복
//   shortcut: 박스는 빈칸 없이 앞에서부터 채움(저장·관리자 도구·서버 집계가 그 형식). 빈칸에 놓으면 그 박스 끝으로 감, 빈칸을 남기려면 저장 형식부터 바꿀 것
const PARTY_SLOT = [[18, 2], [90, 18], [18, 66], [90, 82], [18, 130], [90, 146]];   // 파티 그림(overlay_party) 안의 칸 위치
class BoxScreen extends Win {
  constructor() {
    super(); this.box = Math.min(BoxScreen.lastBox || 0, Player.boxes.length - 1); this.area = 'box'; this.i = 0; this.held = null; this.busy = false; this.msg = '';
    // 예전 버그(바꾼 뒤 B)로 파티가 7마리 이상이 된 저장 복구: 넘친 포켓몬은 빈자리 있는 박스로
    while (Player.party.length > 6) { const b = Player.boxes.find(x => x.length < 30); if (!b) break; b.push(Player.party.pop()); }
  }
  // 목록 최대 칸 수 (파티 6, 박스 30)
  static cap(list) { return list === Player.party ? 6 : 30; }
  get list() { return this.area === 'party' ? Player.party : this.area === 'box' ? Player.boxes[this.box] : null; }
  turnBox(d) { this.box = (this.box + d + Player.boxes.length) % Player.boxes.length; BoxScreen.lastBox = this.box; SE.cursor(); }
  update() {
    if (this.busy) return;
    if (Input.trig('L')) this.turnBox(-1);
    if (Input.trig('R')) this.turnBox(1);
    const i = this.i, col = i % 6, row = Math.floor(i / 6);
    const mv = (area, k) => { this.area = area; this.i = k; SE.cursor(); };
    // 박스 줄(0~4) ↔ 파티 줄(0~2)
    const toParty = (r, c) => mv('party', Math.min(2, Math.floor(r * 3 / 5)) * 2 + c);
    const toBox = (pi, c) => mv('box', Math.min(4, Math.round(Math.floor(pi / 2) * 5 / 3)) * 6 + c);
    if (this.area === 'head') {
      if (Input.rep('left')) this.turnBox(-1);
      if (Input.rep('right')) this.turnBox(1);
      if (Input.rep('down')) mv('box', this.i % 6);
      if (Input.rep('up')) mv('box', 24 + this.i % 6);
    } else if (this.area === 'box') {
      if (Input.rep('left')) { if (col === 0) toParty(row, 1); else mv('box', i - 1); }
      if (Input.rep('right')) { if (col === 5) toParty(row, 0); else mv('box', i + 1); }
      if (Input.rep('up')) { if (row === 0) mv('head', col); else mv('box', i - 6); }
      if (Input.rep('down')) { if (row === 4) mv('head', col); else mv('box', i + 6); }
    } else {
      if (Input.rep('left')) { if (i % 2) mv('party', i - 1); else toBox(i, 5); }
      if (Input.rep('right')) { if (i % 2) toBox(i, 0); else mv('party', i + 1); }
      if (Input.rep('up')) mv('party', (i + 4) % 6);
      if (Input.rep('down')) mv('party', (i + 2) % 6);
    }
    if (Input.trig('B')) {
      SE.cancel();
      if (this.held) { this.putBack(); return; }
      this.close(); return;
    }
    if (Input.trig('A') && this.area !== 'head') {
      if (!this.held && !this.list[this.i]) return;
      SE.ok(); this.busy = true; this.act().finally(() => this.busy = false);
    }
  }
  // 이 파티에서 mon 을 빼도 싸울 수 있는 포켓몬이 남는지
  partyOkWithout(mon) { return Player.party.some(m => m !== mon && !m.fainted); }
  async act() {
    const list = this.list, k = this.i, mon = list[k];
    if (this.held) { this.place(list, k, mon); return; }
    const inParty = this.area === 'party';
    const r = await Game.open(new ChoiceBox(['옮긴다', '상태를 본다', '놓아준다', '그만둔다'], { cancel: 3, x: 330, y: 200 }));
    if (r === 0) {
      if (inParty && !this.partyOkWithout(mon)) { this.msg = '싸울 수 있는 포켓몬이 남지 않게 돼요!'; return; }
      list.splice(k, 1); this.held = mon; this.from = { list, k, party: inParty };
      Audio2.se('GUI storage pick up'); this.msg = J.eulreul(mon.name) + ' 들었다. 놓을 곳에서 A';
    } else if (r === 1) await Game.open(new SummaryScreen(list, k));
    else if (r === 2) {
      if (inParty && !this.partyOkWithout(mon)) { this.msg = '싸울 수 있는 포켓몬이 남지 않게 돼요!'; return; }
      const ok = await Game.open(new ChoiceBox(['예', '아니오'], { cancel: 1, x: 400, y: 200 }));
      if (ok === 0) { list.splice(k, 1); this.msg = J.eulreul(mon.name) + ' 놓아주었다. 잘 가!'; }
    }
  }
  // 들고 있는 포켓몬 놓기: 빈칸이면 그 목록 끝에, 포켓몬이 있으면 서로 바꿔 그 포켓몬을 듦
  place(list, k, mon) {
    const h = this.held, toParty = list === Player.party;
    if (toParty && !this.from.party) h.heal();   // 박스에서 파티로 = 데려가기 (예전과 같이 회복)
    if (mon) {
      // 파티의 포켓몬을 박스 포켓몬과 바꿀 때도 싸울 수 있는 포켓몬이 남아야 함
      if (toParty && h.fainted && !Player.party.some(m => m !== mon && !m.fainted)) { this.msg = '싸울 수 있는 포켓몬이 남지 않게 돼요!'; return; }
      list[k] = h; this.held = mon; this.from = { list, k, party: toParty };
      this.msg = J.wagwa(h.name) + ' ' + J.eulreul(mon.name) + ' 바꿨다.';
    } else { list.push(h); this.held = null; this.msg = J.eulreul(h.name) + ' 놓았다.'; }
    Audio2.se('GUI storage put down');
  }
  // B: 들고 있던 포켓몬을 원래 자리로
  // 바꾼 뒤에는 원래 자리에 다른 포켓몬이 들어가 있어 그 목록이 꽉 찼을 수 있음 → 그땐 넣지 않고 빈칸을 고르게 함
  putBack() {
    const f = this.from;
    if (f.list.length >= BoxScreen.cap(f.list)) { SE.buzz(); this.msg = '원래 자리가 찼어요. 빈칸이나 다른 포켓몬 위에 놓아 주세요.'; return; }
    f.list.splice(Math.min(f.k, f.list.length), 0, this.held); this.held = null; this.msg = '';
  }
  // 지금 커서가 가리키는 아이콘 자리
  slotXY(area, k) {
    if (area === 'party') return [6 + PARTY_SLOT[k][0], 18 + PARTY_SLOT[k][1]];
    if (area === 'head') return [314, -26];
    return [184 + 2 + (k % 6) * 48, 18 + 46 + Math.floor(k / 6) * 48];
  }
  draw(ctx) {
    drawImg(ctx, 'Graphics/UI/Storage/bg.png', 0, 0) || (ctx.fillStyle = '#9bd', ctx.fillRect(0, 0, 512, 384));
    drawImg(ctx, 'Graphics/UI/Storage/box_' + (this.box % 40) + '.png', 184, 18);
    const head = this.area === 'head';
    text(ctx, '박스 ' + (this.box + 1), 346, 30, { size: 24, align: 'center', ...WHITE_TEXT });
    // 박스 이름 양옆 ◀▶ (박스 이름에 커서가 있으면 깜빡이며 강조)
    const blink = head && Math.floor(Game.tick / 20) % 2 === 0;
    text(ctx, '◀', 238, 30, { size: 22, ...WHITE_TEXT, color: head ? (blink ? '#f8f800' : '#ffffff') : '#c8d8f0' });
    text(ctx, '▶', 438, 30, { size: 22, ...WHITE_TEXT, color: head ? (blink ? '#f8f800' : '#ffffff') : '#c8d8f0' });
    const list = Player.boxes[this.box];
    for (let k = 0; k < 30; k++) {
      const m = list[k]; if (!m) continue;
      const [x, y] = this.slotXY('box', k);
      drawMonIcon(ctx, m.species, m.shiny, x, y, Game.tick, !(this.area === 'box' && k === this.i));
    }
    // 왼쪽 파티 (그림의 아래 "닫기" 버튼 부분은 잘라 냄)
    drawImg(ctx, 'Graphics/UI/Storage/overlay_party.png', 0, 0, 172, 214, 6, 18, 172, 214) || (ctx.fillStyle = '#ddd', ctx.fillRect(6, 18, 172, 214));
    text(ctx, '파티', 92, 236, { size: 18, align: 'center', ...WHITE_TEXT });
    Player.party.forEach((m, k) => { const [x, y] = this.slotXY('party', k); drawMonIcon(ctx, m.species, m.shiny, x, y, Game.tick, m.fainted || !(this.area === 'party' && k === this.i)); });
    // 커서 (손에 든 포켓몬은 커서 바로 아래에)
    const [cx, cy] = this.slotXY(this.area, this.i);
    if (this.held) drawMonIcon(ctx, this.held.species, this.held.shiny, cx, cy - 16, Game.tick, false);
    if (!head || this.held) drawImg(ctx, 'Graphics/UI/Storage/' + (this.held ? 'cursor_grab' : 'cursor_point_1') + '.png', cx + 8, cy - 24);
    // 고른 포켓몬 정보 (들고 있으면 그 포켓몬)
    const sel = this.held || (this.list && this.list[this.i]);
    if (sel) {
      textFit(ctx, sel.name + '  Lv.' + sel.level, 10, 262, 168, { size: 20, ...WHITE_TEXT });
      sel.types.forEach((t, k) => drawTypeIcon(ctx, t, 10 + k * 68, 290));
      if (sel.item && ITEMS[sel.item]) textFit(ctx, '도구: ' + itemName(sel.item), 10, 312, 168, { size: 16, ...WHITE_TEXT });
    }
    drawWindow(ctx, 4, 334, 504, 46, CHOICE_SKIN);
    textFit(ctx, this.msg || (head ? '◀▶: 박스 넘기기   아래: 박스로' : 'A: 선택·놓기   B: ' + (this.held ? '제자리에 두기' : '닫기') + '   위쪽 박스 이름에서 ◀▶'), 18, 346, 476, { size: 20 });
  }
}

// ---------------- 포켓몬 도감 ----------------
class DexScreen extends Win {
  constructor() {
    super();
    this.i = 0; this.top = 0; this.detail = false; this.busy = false;
    this.list = SPECIES_LIST;
    const firstUnseen = this.list.findIndex(s => !Player.seen[s]);
    this.maxShown = Math.max(151, this.list.length);
  }
  update() {
    if (this.detail) {
      if (Input.trig('B') || Input.trig('A')) { SE.cancel(); this.detail = false; }
      if (Input.trig('up')) this.move(-1, true);
      if (Input.trig('down')) this.move(1, true);
      return;
    }
    if (Input.rep('up')) this.move(-1);
    if (Input.rep('down')) this.move(1);
    if (Input.rep('left')) this.move(-8);
    if (Input.rep('right')) this.move(8);
    if (Input.trig('A')) {
      const s = this.list[this.i];
      if (Player.seen[s]) { SE.ok(); this.detail = true; Audio2.cry(s, 0.7); } else SE.buzz();
    }
    if (Input.trig('B')) { SE.cancel(); this.close(); }
  }
  move(d, seenOnly) {
    let j = this.i;
    do { j = clamp(j + d, 0, this.list.length - 1); } while (seenOnly && !Player.seen[this.list[j]] && j > 0 && j < this.list.length - 1);
    if (j !== this.i) { this.i = j; SE.cursor(); if (seenOnly) Audio2.cry(this.list[j], 0.7); }
    if (this.i < this.top) this.top = this.i;
    if (this.i >= this.top + 9) this.top = this.i - 8;
  }
  draw(ctx) {
    const seen = Object.keys(Player.seen).filter(k => Player.seen[k]).length, caught = Object.keys(Player.caught).filter(k => Player.caught[k]).length;
    const s = this.list[this.i], d = SPECIES[s];
    if (this.detail) {
      drawImg(ctx, 'Graphics/UI/Pokedex/bg_info.png', 0, 0) || (ctx.fillStyle = '#e33', ctx.fillRect(0, 0, 512, 384));
      drawMonSprite(ctx, 'Front', s, false, 104, 240, 2, Game.tick, { sizeMul: 0.8 });
      text(ctx, 'No.' + String(d.n).padStart(4, '0') + '  ' + d.name, 246, 48, { size: 24, color: '#404040', shadow: '#c0c0c0' });
      text(ctx, d.cat + ' 포켓몬', 246, 80, { size: 22, color: '#404040', shadow: '#c0c0c0' });
      if (Player.caught[s]) {
        d.t.forEach((t, i) => drawTypeIcon(ctx, t, 296 + i * 70, 120));
        text(ctx, '키 ' + (d.h / 10).toFixed(1) + 'm', 314, 162, { size: 22, color: '#404040', shadow: '#c0c0c0' });
        text(ctx, '몸무게 ' + (d.w / 10).toFixed(1) + 'kg', 314, 194, { size: 22, color: '#404040', shadow: '#c0c0c0' });
        wrapText(ctx, d.dex, 460, 20).slice(0, 4).forEach((l, i) => text(ctx, l, 26, 264 + i * 28, { size: 20, color: '#404040', shadow: '#c0c0c0' }));
      } else {
        text(ctx, '아직 잡지 않은 포켓몬이다.', 26, 264, { size: 20, color: '#404040', shadow: '#c0c0c0' });
      }
      return;
    }
    drawImg(ctx, 'Graphics/UI/Pokedex/bg_list.png', 0, 0) || (ctx.fillStyle = '#e33', ctx.fillRect(0, 0, 512, 384));
    text(ctx, '포켓몬 도감', 128, 8, { size: 24, align: 'center', ...WHITE_TEXT });
    text(ctx, '발견 ' + seen, 40, 302, { size: 22, color: '#404040', shadow: '#c0c0c0' });
    text(ctx, '포획 ' + caught, 40, 330, { size: 22, color: '#404040', shadow: '#c0c0c0' });
    if (Player.seen[s]) drawMonSprite(ctx, 'Front', s, false, 112, 250, 2, Game.tick, { sizeMul: 0.75 });
    text(ctx, Player.seen[s] ? d.name : '?????', 112, 58, { size: 22, align: 'center', color: '#404040', shadow: '#c0c0c0' });
    for (let k = 0; k < 9; k++) {
      const i = this.top + k; if (i >= this.list.length) break;
      const sp = this.list[i], y = 66 + k * 34;
      if (i === this.i) drawImg(ctx, 'Graphics/UI/Pokedex/cursor_list.png', 236, y - 8);
      if (Player.caught[sp]) drawImg(ctx, 'Graphics/UI/Pokedex/icon_own.png', 252, y);
      else if (Player.seen[sp]) drawImg(ctx, 'Graphics/UI/Pokedex/icon_seen.png', 252, y);
      text(ctx, String(SPECIES[sp].n).padStart(4, '0'), 278, y, { size: 20, color: '#404040', shadow: '#c0c0c0' });
      text(ctx, Player.seen[sp] ? SPECIES[sp].name : '-----', 336, y, { size: 20, color: '#404040', shadow: '#c0c0c0' });
    }
  }
}

// ---------------- 트레이너 카드 ----------------
class TrainerCard extends Win {
  update() { if (Input.trig('A') || Input.trig('B')) { SE.cancel(); this.close(); } }
  draw(ctx) {
    drawImg(ctx, 'Graphics/UI/Trainer Card/bg.png', 0, 0);
    drawImg(ctx, 'Graphics/UI/Trainer Card/card' + (Player.gender === 'F' ? '_f' : '') + '.png', 0, 0);
    const c = WHITE_TEXT;
    text(ctx, '이름', 34, 64, { size: 22, ...c }); text(ctx, Player.name, 302, 64, { size: 22, align: 'right', ...c });
    text(ctx, 'ID No.', 332, 64, { size: 22, ...c }); text(ctx, String(Player.id).padStart(5, '0'), 468, 64, { size: 22, align: 'right', ...c });
    text(ctx, '용돈', 34, 112, { size: 22, ...c }); text(ctx, Player.money + '원', 302, 112, { size: 22, align: 'right', ...c });
    text(ctx, '도감', 34, 160, { size: 22, ...c }); text(ctx, Object.keys(Player.caught).length + '마리', 302, 160, { size: 22, align: 'right', ...c });
    const t = Math.floor(Player.playTime / 60);
    text(ctx, '플레이 시간', 34, 208, { size: 22, ...c }); text(ctx, Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), 302, 208, { size: 22, align: 'right', ...c });
    text(ctx, '모험 시작', 34, 256, { size: 22, ...c }); text(ctx, Player.started || '-', 302, 256, { size: 22, align: 'right', ...c });
    const tr = 'Graphics/Trainers/' + (Player.gender === 'F' ? 'POKEMONTRAINER_May' : 'POKEMONTRAINER_Brendan') + '.png';
    const im = img(tr); if (im) ctx.drawImage(im, 0, 0, im.height, im.height, 336, 100, 128, 128);
    // 칭호 (시즌 1 보상 등, s2/s1reward.js): 트레이너 그림 아래에 금색으로
    const tn = typeof TITLE_NAMES !== 'undefined' ? TITLE_NAMES[Online.topTitle()] : '';
    if (tn) text(ctx, tn, 400, 240, { size: 16, align: 'center', color: '#f8d030', shadow: '#303030' });
    Player.badges.forEach((b, i) => drawImg(ctx, 'Graphics/UI/Trainer Card/icon_badges.png', i * 32, 0, 32, 32, 72 + i * 48, 310, 32, 32));
  }
}

// ---------------- 설정 ----------------
class OptionsScreen extends Win {
  constructor() { super(); this.i = 0; }
  get rows() {
    const o = Player.options;
    return [
      ['텍스트 속도', ['느림', '보통', '빠름'][o.textSpeed ?? 1], d => o.textSpeed = clamp((o.textSpeed ?? 1) + d, 0, 2)],
      ['대화창 모양', String(o.skin || 1), d => o.skin = ((o.skin || 1) - 1 + d + 20) % 20 + 1],
      ['달리기 키', o.runToggle ? '눌러서 켜고 끄기' : '누르는 동안', d => { o.runToggle = !o.runToggle; Input.held.run = false; }],
      ['동료 포켓몬', o.follower !== false ? '함께 걷기' : '끄기', d => o.follower = !(o.follower !== false)],
      ['배경 음악', Math.round(Audio2.vol * 10) + '', d => { Audio2.setVol(clamp(Math.round(Audio2.vol * 10 + d) / 10, 0, 1)); o.bgmVol = Audio2.vol; }],
      ['효과음', Math.round(Audio2.seVol * 10) + '', d => { Audio2.seVol = clamp(Math.round(Audio2.seVol * 10 + d) / 10, 0, 1); o.seVol = Audio2.seVol; SE.cursor(); }],
      ['교체 질문', o.battleShift !== false ? '묻기' : '안 묻기', d => o.battleShift = !(o.battleShift !== false)],
      ['전투 메시지', o.autoBattleText ? '자동 넘김' : '버튼 넘김', d => o.autoBattleText = !o.autoBattleText],
      // 테스터 건의: 풀숲을 지나가기만 해도 전투가 되지 않고, 보이는 포켓몬과만 전투 (동굴은 예전처럼)
      ['풀숲 조우', o.symOnly ? '보이는 포켓몬만' : '모두', d => o.symOnly = !o.symOnly],
      // 같은 맵의 다른 회원을 반투명으로 보기 (online.js). 숨김이면 연결을 끊어 나도 남에게 안 보임
      ['다른 트레이너', o.others !== false ? '보기' : '숨김', d => o.others = !(o.others !== false)],
      // 대전 거부: 다른 트레이너의 대전 신청을 자동으로 거절 (pvp.js)
      ['대전 신청', o.noBattle ? '거부' : '받기', d => o.noBattle = !o.noBattle],
    ];
  }
  update() {
    const n = this.rows.length;
    if (Input.rep('up')) { this.i = (this.i + n - 1) % n; SE.cursor(); }
    if (Input.rep('down')) { this.i = (this.i + 1) % n; SE.cursor(); }
    if (Input.rep('left')) { this.rows[this.i][2](-1); SE.cursor(); }
    if (Input.rep('right')) { this.rows[this.i][2](1); SE.cursor(); }
    if (Input.trig('B') || Input.trig('A')) { SE.cancel(); this.close(); }
  }
  draw(ctx) {
    if (Game.world) Game.world.draw(ctx);
    drawWindow(ctx, 16, 16, 480, 352, CHOICE_SKIN);
    text(ctx, '설정', 40, 34, { size: 26 });
    this.rows.forEach((r, i) => {
      const y = 68 + i * 21;   // 11줄이 아래 미리보기 창에 겹치지 않게
      if (i === this.i) drawCursorArrow(ctx, 36, y + 2);
      text(ctx, r[0], 60, y, { size: 20 });
      text(ctx, '◀ ' + r[1] + ' ▶', 440, y, { size: 20, align: 'right', color: i === this.i ? '#e05030' : '#484848' });
    });
    const pc = drawSpeechWindow(ctx, 30, 306, 452, 54);
    text(ctx, '대화창 모양 미리보기', 52, 322, { size: 20, color: pc, shadow: pc === '#f8f8f8' ? '#303030' : '#d0d0c8' });
  }
}

// ---------------- 포켓기어: 이 지역의 야생 포켓몬 ----------------
//   지금 맵의 encounters 목록을 나오는 비율 높은 순으로 2열(최대 18마리) 표시. 본 적 없는 포켓몬은 이름을 가림
class GearScreen extends Win {
  constructor() {
    super();
    const w = Game.world, e = w && w.def.encounters;
    this.name = w ? w.def.name : '';
    this.enc = e;
    if (e && e.list) {
      const tot = e.list.reduce((a, b) => a + b[1], 0);
      this.rows = [...e.list].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([s, n]) => [s, Math.max(1, Math.round(n / tot * 100))]);
    }
  }
  update() { if (Input.trig('B') || Input.trig('A')) { SE.cancel(); this.close(); } }
  draw(ctx) {
    if (Game.world) Game.world.draw(ctx);
    drawWindow(ctx, 16, 16, 480, 352, CHOICE_SKIN);
    text(ctx, '포켓기어', 40, 30, { size: 26 });
    text(ctx, this.name, 472, 34, { size: 20, align: 'right', color: '#606060' });
    const e = this.enc;
    if (!e) { text(ctx, '이 근처에는 야생 포켓몬이 없는 것 같다.', 40, 90, { size: 22 }); return; }
    text(ctx, '야생 포켓몬  Lv.' + e.min + '~' + e.max, 40, 64, { size: 20, color: '#606060' });
    if (!this.rows) { text(ctx, '이곳에선 어떤 포켓몬이든 나타날 수 있다!', 40, 110, { size: 22 }); return; }
    this.rows.forEach(([s, pc], i) => {
      const x = i < 9 ? 34 : 262, y = 94 + (i % 9) * 29, seen = Player.seen[s];
      // 아이콘은 64px 라 반으로 줄여 그림. 본 적 없으면 검은 그림자
      ctx.save(); ctx.translate(x, y - 6); ctx.scale(0.5, 0.5);
      if (!seen) ctx.filter = 'brightness(0)';
      drawMonIcon(ctx, s, false, 0, 0, Game.tick, true);
      ctx.restore();
      text(ctx, seen ? SPECIES[s].name : '?????', x + 36, y, { size: 20, color: seen ? '#383838' : '#909090' });
      if (Player.caught[s]) drawImg(ctx, 'Graphics/UI/Pokedex/icon_own.png', x + 168, y + 2);
      text(ctx, pc + '%', x + 216, y, { size: 20, align: 'right', color: '#606060' });
    });
  }
}

// ---------------- 시작 메뉴 ----------------
class StartMenu extends Win {
  constructor() { super(); this.i = StartMenu.last || 0; this.busy = false; }
  get items() {
    const a = [];
    if (Flags.has('pokedex')) a.push(['포켓몬 도감', 'dex']);
    if (Player.party.length) a.push(['포켓몬', 'party']);
    // 어디서나 PC 박스 (테스터 건의: 잡은 포켓몬을 센터까지 가지 않고 맡기기·데려오기). 포켓몬센터 PC 와 같은 기능
    if (Player.party.length) a.push(['PC 박스', 'pc']);
    // 포켓기어: 지금 있는 곳에 나오는 야생 포켓몬 목록 (테스터 건의)
    a.push(['가방', 'bag'], ['포켓기어', 'gear'], [Player.name, 'card'], ['저장', 'save'], ['설정', 'options'], ['닫기', 'close']);
    return a;
  }
  update() {
    if (this.busy) return;
    const n = this.items.length;
    if (Input.rep('up')) { this.i = (this.i + n - 1) % n; SE.cursor(); }
    if (Input.rep('down')) { this.i = (this.i + 1) % n; SE.cursor(); }
    if (Input.trig('B') || Input.trig('menu')) { SE.cancel(); this.close(); return; }
    if (Input.trig('A')) {
      StartMenu.last = this.i; SE.ok();
      const k = this.items[this.i][1];
      if (k === 'close') { this.close(); return; }
      this.busy = true;
      this.run(k).finally(() => this.busy = false);
    }
  }
  async run(k) {
    if (k === 'dex') await Game.open(new DexScreen());
    if (k === 'party') await Game.open(new PartyScreen({ mode: 'field' }));
    if (k === 'bag') await Game.open(new BagScreen({ mode: 'field' }));
    if (k === 'pc' && Game.world) await SCRIPTS.pcBox(Game.world);
    if (k === 'gear') await Game.open(new GearScreen());
    if (k === 'card') { Audio2.se('GUI trainer card open'); await Game.open(new TrainerCard()); }
    if (k === 'options') { await Game.open(new OptionsScreen()); SaveSys.saveOptions(); }
    if (k === 'save') {
      const ok = await yesNo('지금까지의 모험을 기록하겠습니까?');
      if (ok) { SaveSys.save(); Audio2.se('GUI save choice'); await say(Player.name + J.eunneun(Player.name).slice(Player.name.length) + ' 레포트에 확실히 기록했다!'); }
    }
  }
  draw(ctx) {
    const it = this.items, sp = Math.min(36, Math.floor(340 / it.length)), w = 200, h = it.length * sp + 28, x = 512 - w - 4, y = 4;
    drawWindow(ctx, x, y, w, h, CHOICE_SKIN);
    it.forEach((o, i) => text(ctx, o[0], x + 40, y + 14 + i * sp, { size: sp < 34 ? 22 : 24 }));
    drawCursorArrow(ctx, x + 16, y + 14 + this.i * sp);
    // 하단 정보
    drawWindow(ctx, 4, 4, 210, 50, CHOICE_SKIN);
    text(ctx, (Game.world ? Game.world.def.name : ''), 20, 16, { size: 20 });
  }
}
