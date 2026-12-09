// ============================================================
// moveanim.js - 기술 연출 재생 (원작 Another Red 의 기술별 연출 데이터)
//   데이터: 에셋 폴더 Data/anim/ (rasp/tools/convert-astera-anims.mjs 로 PkmnAnimations.rxdata 를 바꾼 것)
//     index.json  = { moves: { 기술ID: [내 쪽 연출 번호, 상대 쪽 연출 번호] }, common: { 이름: 번호 } }
//     <번호>.json = { g: 그림, h: 색조, fr: 장면[칸[]], tm: 시점 효과[] }
//   원작 재생 규칙: 초당 20장, 그림 한 칸 192×192(한 줄 5칸), 원작 편집기 기준 위치 사용자(128,224)·대상(384,96)
//   원작에 없는 다듬기: 강한 공격이 맞으면 화면 흔들림(위력·상성에 따라 세기), 연출 데이터가 없으면 예전 타입별 연출
// ============================================================
'use strict';

const MoveAnim = {
  index: null, indexP: null, data: {}, wait: {},
  // 연출 목록 (처음 한 번만 받음)
  loadIndex() {
    // 실패하면 1분 동안은 기다리지 않고 바로 넘어감 (능력 변화마다 1초씩 멈추지 않게), 그 뒤 다시 시도
    if (!this.indexP && this.failAt && performance.now() - this.failAt < 60000) return Promise.resolve(null);
    if (!this.indexP) this.indexP = fetch(assetURL('Data/anim/index.json')).then(r => r.ok ? r.json() : Promise.reject())
      .then(j => (this.index = j)).catch(() => { this.indexP = null; this.failAt = performance.now(); return null; });
    return this.indexP;
  },
  // 연출 하나 받기 + 그 연출이 쓰는 그림 미리 받기
  load(i) {
    if (this.data[i]) return Promise.resolve(this.data[i]);
    if (!this.wait[i]) this.wait[i] = fetch(assetURL('Data/anim/' + i + '.json')).then(r => r.ok ? r.json() : null).then(a => {
      if (a) { this.data[i] = a; if (a.g) img('Graphics/Animations/' + a.g + '.png'); a.tm.forEach(t => { if ((t[1] === 1 || t[1] === 3) && t[2]) img('Graphics/Animations/' + t[2] + '.png'); }); }
      delete this.wait[i]; return a;
    }).catch(() => { delete this.wait[i]; return null; });
    return this.wait[i];
  },
  // 기술 → [연출 번호, 상대 쪽 전용 연출인지]. 원작처럼 상대가 쓰면 상대 쪽 전용(OppMove)을 먼저 찾음
  find(moveId, userSide) {
    const m = this.index && this.index.moves[moveId];
    if (!m) return null;
    if (userSide === 'f' && m[1] >= 0) return [m[1], true];
    return m[0] >= 0 ? [m[0], false] : null;
  },
  // 내 포켓몬들 기술 연출을 미리 받아 둠 (전투 시작·교체 때)
  prefetch(mon) {
    if (!mon) return;
    this.loadIndex().then(() => mon.moves.forEach(mv => ['p', 'f'].forEach(s => { const a = this.find(mv.id, s); if (a) this.load(a[0]); })));
  }
};

// 원작 편집기 기준 위치
const ANIM_FOCUS = { ux: 128, uy: 224, tx: 384, ty: 96 };
// 전투 화면의 포켓몬 중심 (예전 타입별 연출과 같은 기준)
const ANIM_CENTER = { p: [128, 250], f: [384, 130] };

Object.assign(Battle.prototype, {
  // 기술 연출: 원작 기술별 연출이 있으면 그걸, 없으면 예전 타입별 연출
  async playAnim(type, targetSide, category, moveId, userSide) {
    userSide = userSide || (targetSide === 'f' ? 'p' : 'f');
    if (type === 'MEGA') { if (await this.playCommonAnim('MegaEvolution', targetSide)) return; return this.playTypeAnim(type, targetSide, 2); }
    let ok = false;
    const md = moveId && MOVES[moveId], hit = !!md && md.c !== 2 && targetSide !== userSide;
    this._fx = md ? { type: md.t, hit } : null;   // 다듬기 효과(타입 빛)용
    try {
      if (moveId) {
        await Promise.race([MoveAnim.loadIndex(), frames(60)]);
        const f = MoveAnim.find(moveId, userSide);
        if (f) ok = await this.playAnimData(f[0], f[1] ? targetSide : userSide, f[1] ? userSide : targetSide);
      }
      if (!ok) await this.playTypeAnim(type, targetSide, category);
    } finally { this._fx = null; }
    // 다듬기: 공격이 맞는 순간 번쩍임 + 타입 색 파편 + 화면 흔들림
    if (hit) {
      const tgt = this[targetSide], eff = tgt ? typeEffect(md.t, this.types(tgt)) : 1;
      if (eff > 0) await this.impact(targetSide, md.t, md.p, eff);
    }
  },
  // 명중 연출: 대상이 하얗게 번쩍 → 픽셀 파편이 튀고 → 위력·상성에 따라 화면 흔들림
  async impact(side, type, pow, eff) {
    const [cx, cy] = ANIM_CENTER[side], col = FX_COLOR[type] || FX_COLOR.NORMAL;
    const n = Math.round(8 + Math.min(14, (pow || 40) / 8) + (eff > 1 ? 8 : 0)), sp = eff > 1 ? 1.35 : 1;
    this.parts = this.parts || [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (1.5 + Math.random() * 3) * sp, life = 16 + Math.floor(Math.random() * 14);   // 연출이라 전투 확률(rand)을 쓰지 않음 (대전 결과가 어긋나지 않게)
      this.parts.push({ x: cx + (Math.random() - 0.5) * 30, y: cy + (Math.random() - 0.5) * 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life, L: life,
        col: Math.random() < 0.3 ? [255, 255, 255] : col, s: Math.random() < 0.5 ? 4 : 2 });
    }
    if (pow >= 70 || eff > 1) this.quake(Math.min(10, 2 + (pow || 60) / 30) * (eff > 1 ? 1.5 : 1), 14);
    const s = this.sprites[side];
    if (s.visible) { s.bright = 2.2; await frames(2); s.bright = 1.5; await frames(2); s.bright = undefined; }
  },
  // 공통 연출 (능력 변화·상태이상 등). 없으면 false
  async playCommonAnim(name, side) {
    await Promise.race([MoveAnim.loadIndex(), frames(60)]);
    const i = MoveAnim.index && MoveAnim.index.common[name];
    if (i == null) return false;
    return this.playAnimData(i, side, side === 'p' ? 'f' : 'p', true);
  },
  quake(power, len) { this.quakeP = power; this.quakeT = len; this.quakeL = len; },
  // 연출 데이터 재생. slotU = 편집기의 '사용자' 자리에 놓을 쪽, slotT = '대상' 자리
  async playAnimData(i, slotU, slotT, self) {
    const a = await Promise.race([MoveAnim.load(i), frames(90).then(() => null)]);
    if (!a || !a.fr.length) return false;
    const sheet = a.g ? 'Graphics/Animations/' + a.g + '.png' : null;
    for (let w = 0; w < 60 && sheet && !imgReady(sheet); w++) await frames(1);
    if (sheet && imgFailed(sheet)) return false;
    const [ux, uy] = ANIM_CENTER[slotU], [tx, ty] = self ? ANIM_CENTER[slotU] : ANIM_CENTER[slotT];
    const st = { a, sheet, ux, uy, tx, ty, slotU, slotT: self ? slotU : slotT, frame: 0, bg: null, fg: null, flash: null, vis: { p: this.sprites.p.visible, f: this.sprites.f.visible } };
    this.animS = st;
    const saved = { p: { ...this.sprites.p }, f: { ...this.sprites.f } };
    try {
      for (let f = 0; f < a.fr.length; f++) {
        st.frame = f;
        a.tm.forEach(t => { if (t[0] === f) this.animTiming(st, t); });
        this.animBattlers(st);
        for (let k = 0; k < 3; k++) { this.animTween(st); await frames(1); }   // 초당 20장 (게임 60프레임에 3프레임씩)
      }
    } finally {
      // 포켓몬 위치·투명도·밝기를 연출 전으로 되돌림
      ['p', 'f'].forEach(s => Object.assign(this.sprites[s], { x: saved[s].x, y: saved[s].y, alpha: saved[s].alpha, visible: saved[s].visible, bright: undefined }));
      this.animS = null;
    }
    return true;
  },
  // 편집기 좌표 → 화면 좌표 (기준: 1 대상, 2 사용자, 3 사용자→대상 선, 4 화면)
  animPos(st, c) {
    const x = c[1], y = c[2];
    switch (c[12]) {
      case 1: return [x + st.tx - ANIM_FOCUS.tx, y + st.ty - ANIM_FOCUS.ty, false];
      case 2: return [x + st.ux - ANIM_FOCUS.ux, y + st.uy - ANIM_FOCUS.uy, false];
      case 3: {
        // 원작 transformPoint: 편집기의 사용자→대상 선을 실제 사용자→대상 선으로 가로·세로 따로 늘림
        const sx = (st.tx - st.ux) / (ANIM_FOCUS.tx - ANIM_FOCUS.ux), sy = (st.ty - st.uy) / (ANIM_FOCUS.ty - ANIM_FOCUS.uy);
        return [st.ux + (x - ANIM_FOCUS.ux) * sx, st.uy + (y - ANIM_FOCUS.uy) * sy, sx < 0];
      }
      default: return [x, y, false];
    }
  },
  // 0·1번 칸 = 편집기의 사용자·대상 포켓몬: 위치·투명도·밝기를 실제 포켓몬에 적용
  animBattlers(st) {
    const cels = st.a.fr[st.frame];
    [[0, st.slotU], [1, st.slotT]].forEach(([ci, side]) => {
      const c = cels.find(x => x[0] === ci), s = this.sprites[side];
      if (!c) return;
      if (st.slotU === st.slotT && ci === 1) return;   // 자기 자신 대상: 대상 칸은 무시
      const [x, y] = this.animPos(st, c), [cx, cy] = ANIM_CENTER[side];
      s.x = Math.round(x - cx); s.y = Math.round(y - cy);
      if (st.vis[side]) s.visible = !!c[8];   // 원래 보이던 포켓몬만 (쓰러져 없는 쪽을 다시 띄우지 않음)
      s.alpha = (c[10] ?? 255) / 255;
      s.bright = animBright(c[13], c[14]);
    });
  },
  // 시점 효과: 효과음 / 번쩍임 / 배경·덮개 그림
  animTiming(st, t) {
    const [, type, name, vol, pitch, fScope, fCol, fDur, bx, by, op, col, dur] = t;
    if (type === 0) {
      if (name) { const au = Audio2.se(name, vol / 100, 'SE/Anim'); if (au && pitch !== 100) { au.preservesPitch = false; au.playbackRate = Math.max(0.5, Math.min(2, pitch / 100)); } }
      if (fScope && fCol) st.flash = { scope: fScope, col: fCol, t: 0, len: Math.max(1, fDur) * 3 };
      return;
    }
    const key = type <= 2 ? 'bg' : 'fg';
    if (type === 1 || type === 3) {
      st[key] = { name, x: bx ?? 0, y: by ?? 0, op: op ?? 255, col, tw: null };
      if (name) img('Graphics/Animations/' + name + '.png');
    } else if (st[key]) {
      const L = st[key], to = { x: bx ?? L.x, y: by ?? L.y, op: op ?? L.op };
      if (dur > 0) L.tw = { from: { x: L.x, y: L.y, op: L.op }, to, t: 0, len: dur * 3 }; else Object.assign(L, to);
      if (col) L.col = col;
    }
  },
  // 배경 이동·번쩍임을 게임 프레임마다 조금씩
  animTween(st) {
    ['bg', 'fg'].forEach(k => {
      const L = st[k]; if (!L || !L.tw) return;
      const w = L.tw; w.t++; const r = Math.min(1, w.t / w.len);
      ['x', 'y', 'op'].forEach(p => L[p] = w.from[p] + (w.to[p] - w.from[p]) * r);
      if (r >= 1) L.tw = null;
    });
    if (st.flash) {
      const fl = st.flash; fl.t++;
      if (fl.scope === 1 || fl.scope === 2) {
        const s = this.sprites[fl.scope === 1 ? st.slotT : st.slotU];
        s.bright = fl.t < fl.len ? animBright([fl.col[0], fl.col[1], fl.col[2], fl.col[3] * (1 - fl.t / fl.len)], 0) : undefined;
      }
      if (fl.t >= fl.len) st.flash = null;
    }
  },
  // 그리기: layer 0 = 포켓몬 뒤(배경 그림·우선순위 0/2), 1 = 포켓몬 앞(나머지·덮개 그림·화면 번쩍임)
  drawAnimLayer(ctx, layer) {
    if (layer === 1) this.drawParts(ctx);
    const st = this.animS; if (!st) return;
    const L = layer === 0 ? st.bg : st.fg;
    if (L && L.name) {
      const im = img('Graphics/Animations/' + L.name + '.png');
      if (im && im.width && im.height) {
        // 원작은 배경·덮개를 타일(Plane)로 깔고 x·y 만큼 밀어 씀 → 화면을 채우게 이어 붙여 그림
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, L.op / 255));
        const w = im.width, h = im.height, ox = ((Math.round(L.x) % w) + w) % w - w, oy = ((Math.round(L.y) % h) + h) % h - h;
        for (let y = oy; y < 384; y += h) for (let x = ox; x < 512; x += w) ctx.drawImage(im, x, y);
        ctx.restore();
      }
      if (L.col && L.col[3] > 0) { ctx.save(); ctx.fillStyle = 'rgba(' + L.col[0] + ',' + L.col[1] + ',' + L.col[2] + ',' + (L.col[3] / 255 * L.op / 255) + ')'; ctx.fillRect(0, 0, 512, 288); ctx.restore(); }
    }
    if (layer === 0) this.drawFxLight(ctx, st, 0);
    const im = st.sheet && img(st.sheet);
    if (im) {
      const cols = Math.max(1, Math.floor(im.width / 192));
      for (const c of st.a.fr[st.frame] || []) {
        if (c[0] < 2 || !c[8] || c[9] < 0) continue;
        const back = c[11] === 0 || c[11] === 2;
        if ((layer === 0) !== back) continue;
        const [x, y, flip] = this.animPos(st, c);
        animDrawCel(ctx, im, cols, c, x, y, flip !== !!c[6], st.a.h);
      }
    }
    if (layer === 1) this.drawFxLight(ctx, st, 1);
    if (layer === 1 && st.flash && st.flash.scope === 3) {
      const f = st.flash, k = 1 - f.t / f.len;
      ctx.fillStyle = 'rgba(' + f.col[0] + ',' + f.col[1] + ',' + f.col[2] + ',' + (f.col[3] / 255 * k) + ')'; ctx.fillRect(0, 0, 512, 288);
    }
  },
  // 다듬기: 기술이 나가는 동안 타입 색 빛 (낮/밤 조명처럼). 0 = 배경에 은은한 색, 1 = 맞는 자리에 빛 번짐
  drawFxLight(ctx, st, layer) {
    const fx = this._fx; if (!fx) return;
    const n = st.a.fr.length, k = Math.min(1, (st.frame + 1) / n), env = Math.sin(Math.PI * k);
    const col = FX_COLOR[fx.type] || FX_COLOR.NORMAL, dark = fx.type === 'GHOST' || fx.type === 'DARK';
    ctx.save();
    if (layer === 0) {
      if (dark) { ctx.fillStyle = 'rgba(24,0,40,' + (0.35 * env) + ')'; ctx.fillRect(0, 0, 512, 288); }
      else { ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = 'rgba(' + col.join(',') + ',' + (0.3 * env) + ')'; ctx.fillRect(0, 0, 512, 288); }
    } else if (!dark) {
      // 빛 번짐은 기술 후반(맞는 순간)에 가장 밝게
      const g = ctx.createRadialGradient(st.tx, st.ty, 0, st.tx, st.ty, 90), a = 0.45 * env * k;
      g.addColorStop(0, 'rgba(' + col.join(',') + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col.join(',') + ',0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(st.tx - 90, st.ty - 90, 180, 180);
    }
    ctx.restore();
  },
  // 파편: 2px 격자에 맞춰 네모로 (게임 그림과 같은 도트 느낌), 수명이 다해 갈수록 투명
  drawParts(ctx) {
    if (!this.parts || !this.parts.length) return;
    ctx.save();
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life / p.L * 1.5);
      ctx.fillStyle = 'rgb(' + p.col.join(',') + ')';
      ctx.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, p.s, p.s);
    }
    ctx.restore();
  },
  // 예전 타입별 연출 (원작 연출 데이터가 없는 기술·받기 실패 때)
  async playTypeAnim(type, targetSide, category) {
    const sheet = type === 'MEGA' ? 'GEN8- MegaEvolution' : category === 2 ? '028-State01' : (ANIM_BY_TYPE[type] || '003-Attack01');
    const tgt = targetSide;
    const x = tgt === 'f' ? 384 : 128, y = tgt === 'f' ? 130 : 250;
    const att = this.sprites[tgt === 'f' ? 'p' : 'f'];
    if (category !== 2 && category !== 'mega') { for (let i = 0; i < 4; i++) { att.x += tgt === 'f' ? 6 : -6; await frames(1); } for (let i = 0; i < 4; i++) { att.x -= tgt === 'f' ? 6 : -6; await frames(1); } }
    for (let w = 0; w < 60 && !imgReady('Graphics/Animations/' + sheet + '.png'); w++) await frames(1);
    const im = img('Graphics/Animations/' + sheet + '.png');
    const n = im ? Math.min(20, Math.floor(im.width / 192) * Math.floor(im.height / 192)) : 6;
    this.anim = { sheet, x, y, t: 0 };
    for (let i = 0; i < n * 3; i++) { this.anim.t = i; await frames(1); }
    this.anim = null;
  }
});

// 타입 색 (다듬기 효과용)
const FX_COLOR = {
  NORMAL: [255, 255, 240], FIRE: [255, 140, 40], WATER: [60, 140, 255], ELECTRIC: [255, 230, 60], GRASS: [90, 220, 90], ICE: [150, 230, 255],
  FIGHTING: [235, 90, 50], POISON: [190, 80, 220], GROUND: [210, 165, 80], FLYING: [170, 200, 255], PSYCHIC: [255, 90, 180], BUG: [170, 210, 40],
  ROCK: [190, 170, 110], GHOST: [130, 90, 210], DRAGON: [120, 90, 255], DARK: [110, 80, 110], STEEL: [205, 215, 235], FAIRY: [255, 160, 220], STELLAR: [255, 255, 255]
};

// 파편 움직임: 게임 프레임마다 (중력·공기 저항)
const _updAnim = Battle.prototype.update;
Battle.prototype.update = function () {
  _updAnim.call(this);
  if (this.parts && this.parts.length) {
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.22; p.vx *= 0.95; p.life--; }
    this.parts = this.parts.filter(p => p.life > 0);
  }
};

// 포켓몬이 나올 때 그 포켓몬 기술 연출을 미리 받아 둠
const _sendOutAnim = Battle.prototype.sendOut;
Battle.prototype.sendOut = function (side, mon, first) { MoveAnim.prefetch(mon); return _sendOutAnim.call(this, side, mon, first); };

// 칸의 색(덧칠)·톤 → 포켓몬 밝기 배율 (포켓몬 그림은 밝기 필터로만 흉내)
function animBright(col, tone) {
  let b = 1;
  if (tone) b += (tone[0] + tone[1] + tone[2]) / 3 / 255;
  if (col && col[3] > 0) { const lum = (col[0] + col[1] + col[2]) / 3 / 255; b += col[3] / 255 * (lum - 0.4) * 2; }
  return Math.abs(b - 1) < 0.02 ? undefined : Math.max(0, Math.min(3, b));
}

// 그림 칸 하나 그리기: 크기·회전·좌우반전·불투명도·합성(1 더하기, 2 빼기)·덧칠 색·톤
const _animTmp = [];
function animTmp(k) { return _animTmp[k] || (_animTmp[k] = Object.assign(document.createElement('canvas'), { width: 192, height: 192 })); }
function animDrawCel(ctx, im, cols, c, x, y, mirror, hue) {
  const p = c[9], sx = (p % cols) * 192, sy = Math.floor(p / cols) * 192;
  if (sy >= im.height) return;
  let src = im, ox = sx, oy = sy;
  const col = c[13], tone = c[14];
  if (col || tone) {
    // 덧칠·톤은 임시 캔버스에서 그림 모양 안에만 입힘
    const A = animTmp(0), a = A.getContext('2d'), B = animTmp(1), b = B.getContext('2d');
    a.globalCompositeOperation = 'source-over'; a.clearRect(0, 0, 192, 192); a.drawImage(im, sx, sy, 192, 192, 0, 0, 192, 192);
    const layer = (fill, op) => {
      b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, 192, 192); b.fillStyle = fill; b.fillRect(0, 0, 192, 192);
      b.globalCompositeOperation = 'destination-in'; b.drawImage(A, 0, 0);
      a.globalCompositeOperation = op; a.drawImage(B, 0, 0); a.globalCompositeOperation = 'source-over';
    };
    if (tone) {
      const neg = tone.slice(0, 3).map(v => 255 + Math.min(0, v)), pos = tone.slice(0, 3).map(v => Math.max(0, v));
      if (neg.some(v => v < 255)) layer('rgb(' + neg.join(',') + ')', 'multiply');
      if (pos.some(v => v > 0)) layer('rgb(' + pos.join(',') + ')', 'lighter');
    }
    if (col) layer('rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + col[3] / 255 + ')', 'source-atop');
    src = A; ox = 0; oy = 0;
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, c[10] / 255));
  if (c[7] === 1) ctx.globalCompositeOperation = 'lighter';
  else if (c[7] === 2) { ctx.globalCompositeOperation = 'multiply'; ctx.filter = 'invert(1)'; }   // 빼기 합성 흉내: 어둡게
  if (hue) ctx.filter = (ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : '') + 'hue-rotate(' + hue + 'deg)';
  ctx.translate(Math.round(x), Math.round(y));
  if (c[5]) ctx.rotate(-c[5] * Math.PI / 180);
  ctx.scale((mirror ? -1 : 1) * c[3] / 100, c[4] / 100);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, ox, oy, 192, 192, -96, -96, 192, 192);
  ctx.restore();
}
