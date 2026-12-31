// ============================================================
// touch.js - 모바일: 가상 컨트롤러(방향패드 + 버튼), 위치 드래그 이동, 확대/축소 방지
// ============================================================
'use strict';

// 버튼 진동: 기기가 지원하고 설정에서 끄지 않았을 때만 (설정 → '버튼 진동')
//   Player 는 let 전역이라 window.Player 로는 안 보임 → typeof 로 확인
function canBuzz() { return !!navigator.vibrate && !(typeof Player !== 'undefined' && Player.options && Player.options.vibrate === false); }
const Touch = {
  isMobile: matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window,
  edit: false,
  press(k) { if (!Input.held[k]) { Input.pending[k] = true; Input.repeatT[k] = 0; } Input.held[k] = true; Audio2.unlock(); },
  release(k) { Input.held[k] = false; },
  // 위치는 세로·가로 따로 기억 (예전엔 하나만 기억해서, 가로에서 정한 위치가 세로로 돌려도 그대로 남아 패드가 위로 쏠렸음)
  orient() { return innerWidth > innerHeight ? 'land' : 'port'; },
  get posKey() { return 'astera_touchpos_' + this.orient(); },
  loadPos() { try { return JSON.parse(localStorage.getItem(this.posKey) || '{}'); } catch (e) { return {}; } },
  savePos() {
    const p = {};
    for (const id of ['tc-pad', 'tc-btns', 'tc-sys']) { const e = document.getElementById(id); p[id] = { l: e.style.left, t: e.style.top }; }
    localStorage.setItem(this.posKey, JSON.stringify(p));
  },
  // 방향패드·버튼 크기 (설정 → '컨트롤러 크기', 0.6~1.6배). 기기마다 손 크기·화면이 달라 이 기기(브라우저)에만 기억
  size() { try { return clamp(+localStorage.getItem('astera_touchsize') || 1, 0.6, 1.6); } catch (e) { return 1; } },
  setSize(v) { try { localStorage.setItem('astera_touchsize', v); } catch (e) { } this.applySize(); },
  applySize() {
    const s = this.size();
    for (const id of ['tc-pad', 'tc-btns']) {
      const e = document.getElementById(id); if (!e) continue;
      e.style.transformOrigin = '0 0'; e.style.transform = s === 1 ? '' : 'scale(' + s + ')';
      this.clampEl(e);   // 커져서 화면 밖으로 나가면 안쪽으로
    }
  },
  // 방향키 모양: 슬라이드 패드(기본) / 십자 버튼 (제보: 버튼식으로도 하고 싶음). 크기처럼 이 기기에만 기억
  dpadBtn() { try { return localStorage.getItem('astera_dpad') === 'btn'; } catch (e) { return false; } },
  setDpad(btn) { try { localStorage.setItem('astera_dpad', btn ? 'btn' : 'slide'); } catch (e) { } this.applyDpad(); },
  applyDpad() { const p = document.querySelector('#tc-pad .pad'); if (p) p.classList.toggle('btn', this.dpadBtn()); },
  init() {
    // 확대/축소 방지
    const vp = document.querySelector('meta[name=viewport]');
    if (vp) vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover';
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
    document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
    let lastTap = 0;
    document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastTap < 320 && !e.target.closest('input,select,textarea,#side,#admin,#chat')) e.preventDefault(); lastTap = now; }, { passive: false });
    document.addEventListener('dblclick', e => e.preventDefault());
    document.body.classList.toggle('mobile', this.isMobile);
    if (!this.isMobile) return;
    this.build();
  },
  build() {
    const wrap = document.createElement('div'); wrap.id = 'touch';
    wrap.innerHTML =
      '<div id="tc-pad" class="tc-group"><div class="tc-handle">⠿</div><div class="pad"><div class="knob"></div>' +
        // 버튼식 방향키(설정 → 방향키: 버튼)일 때만 보이는 십자 버튼 4개
        '<div class="arr" data-d="up">▲</div><div class="arr" data-d="left">◀</div><div class="arr" data-d="right">▶</div><div class="arr" data-d="down">▼</div></div></div>' +
      // 닌텐도 배치: 위 X(메뉴) · 오른쪽 A(결정) · 아래 B(취소, 누른 채 이동하면 달리기) · 왼쪽 Y(달리기 켜기/끄기)
      '<div id="tc-btns" class="tc-group"><div class="tc-handle">⠿</div><div class="btns">' +
        '<button data-k="menu" class="x">X<small>메뉴</small></button><button data-k="A" class="a">A<small>결정</small></button>' +
        '<button data-k="B" class="b">B<small>취소·달리기</small></button><button data-k="run" class="y tog">Y<small>달리기</small></button></div></div>' +
      '<div id="tc-sys" class="tc-group"><div class="tc-handle">⠿</div><div class="sys"><button data-k="L">L</button><button data-k="R">R</button><button id="tc-save">저장</button><button id="tc-speed">배속</button><button id="tc-edit">배치</button><button id="tc-panel">설정</button><button id="tc-bug">건의</button></div></div>';
    document.body.appendChild(wrap);
    this.place(); this.applySize(); this.applyDpad();
    this.bindPad(); this.bindButtons(); this.bindDrag();
  },
  // 지금 방향(세로/가로)에 맞는 위치: 그 방향에서 옮겨 둔 위치가 있으면 그것, 없으면 화면 크기로 기본 위치
  place() {
    this.lastOrient = this.orient();
    const W = innerWidth, H = innerHeight, saved = this.loadPos();
    const cb = Game.canvas ? Game.canvas.getBoundingClientRect().bottom : 320;
    const def = { 'tc-pad': { l: '16px', t: (H - 200) + 'px' }, 'tc-btns': { l: (W - 200) + 'px', t: (H - 214) + 'px' }, 'tc-sys': { l: Math.max(8, W / 2 - 160) + 'px', t: Math.min(H - 260, cb + 6) + 'px' } };
    for (const id in def) { const e = document.getElementById(id), p = saved[id] || def[id]; e.style.left = p.l; e.style.top = p.t; this.clampEl(e); }
  },
  clampEl(e) {
    const r = e.getBoundingClientRect();
    e.style.left = clamp(parseFloat(e.style.left) || 0, 0, Math.max(0, innerWidth - r.width)) + 'px';
    e.style.top = clamp(parseFloat(e.style.top) || 0, 0, Math.max(0, innerHeight - r.height)) + 'px';
  },
  bindPad() {
    const pad = document.querySelector('#tc-pad .pad'), knob = pad.querySelector('.knob');
    let id = null, cur = null;
    const setDir = d => {
      if (d === cur) return; if (cur) this.release(cur); cur = d;
      pad.querySelectorAll('.arr').forEach(a => a.classList.toggle('on', a.dataset.d === d));   // 버튼식: 누른 방향 버튼 밝게
      if (d) { this.press(d); if (canBuzz()) navigator.vibrate(8); }
    };
    const move = (x, y) => {
      const r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const sc = this.size();   // 크기를 바꿨으면 화면 좌표 ↔ 패드 안 좌표가 sc배 차이
      let dx = x - cx, dy = y - cy; const dist = Math.hypot(dx, dy), max = r.width / 2 - 20 * sc;
      if (dist > max) { dx = dx / dist * max; dy = dy / dist * max; }
      // 버튼식은 손잡이 없이 누른 칸의 방향만 씀 (누른 채 옆 버튼으로 밀면 그 방향으로 바뀜)
      if (!pad.classList.contains('btn')) knob.style.transform = 'translate(' + dx / sc + 'px,' + dy / sc + 'px)';
      if (dist < 14) { setDir(null); return; }
      setDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    };
    const end = () => { id = null; setDir(null); knob.style.transform = ''; };
    pad.addEventListener('pointerdown', e => { if (this.edit) return; id = e.pointerId; pad.setPointerCapture(id); move(e.clientX, e.clientY); e.preventDefault(); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === id) move(e.clientX, e.clientY); });
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  },
  bindButtons() {
    document.querySelectorAll('#touch [data-k]').forEach(b => {
      const k = b.dataset.k;
      if (b.classList.contains('tog')) { // 달리기 토글
        b.addEventListener('pointerdown', e => { if (this.edit) return; e.preventDefault(); const on = !Input.held.run; Input.held.run = on; b.classList.toggle('on', on); });
        return;
      }
      b.addEventListener('pointerdown', e => { if (this.edit) return; e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); this.press(k); if (canBuzz()) navigator.vibrate(10); });
      const up = () => { b.classList.remove('on'); this.release(k); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    });
    // 빠른 저장 (PC의 Ctrl+S 와 같음, panel.js quickSave). 메뉴를 열지 않고 바로 저장
    document.getElementById('tc-save').addEventListener('click', () => { if (!this.edit) quickSave(); });
    document.getElementById('tc-speed').addEventListener('click', () => { const l = [1, 2, 4, 8]; setSpeed(l[(l.indexOf(Game.speed) + 1) % l.length]); toast('게임 속도 ' + Game.speed + '배'); });
    document.getElementById('tc-panel').addEventListener('click', () => document.body.classList.toggle('show-side'));
    // 패널이 열린 채 게임 화면을 누르면 패널을 닫음
    const scr = document.getElementById('screen');
    if (scr) scr.addEventListener('pointerdown', () => document.body.classList.remove('show-side'));
    // 버그 건의 (모바일에서도 바로 보이게 메뉴 줄에)
    document.getElementById('tc-bug').addEventListener('click', () => { if (!this.edit) BugReport.open(); });
    document.getElementById('tc-edit').addEventListener('click', () => {
      this.edit = !this.edit; document.body.classList.toggle('tc-editing', this.edit);
      toast(this.edit ? '컨트롤러를 끌어서 위치를 옮기세요. 다시 "배치"를 누르면 저장됩니다.' : '컨트롤러 위치를 저장했습니다');
      if (!this.edit) this.savePos();
    });
  },
  bindDrag() {
    document.querySelectorAll('#touch .tc-group').forEach(g => {
      let sx, sy, ox, oy, pid = null;
      const start = e => {
        if (!this.edit && !e.target.classList.contains('tc-handle')) return;
        if (e.target.closest('button') && !this.edit) return;
        pid = e.pointerId; g.setPointerCapture(pid); sx = e.clientX; sy = e.clientY; ox = parseFloat(g.style.left); oy = parseFloat(g.style.top); e.preventDefault(); e.stopPropagation();
      };
      g.addEventListener('pointerdown', start, true);
      g.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; g.style.left = (ox + e.clientX - sx) + 'px'; g.style.top = (oy + e.clientY - sy) + 'px'; this.clampEl(g); });
      const end = e => { if (e.pointerId !== pid) return; pid = null; this.savePos(); };
      g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    });
    // 화면을 돌리면 그 방향의 위치로 다시 놓음 (게임 화면 크기가 먼저 바뀐 뒤에 계산하도록 한 박자 늦게)
    addEventListener('resize', () => setTimeout(() => {
      if (this.orient() !== this.lastOrient) this.place();
      else document.querySelectorAll('#touch .tc-group').forEach(g => this.clampEl(g));
    }, 60));
  },
};
window.addEventListener('load', () => Touch.init());
