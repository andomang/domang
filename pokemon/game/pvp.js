// ============================================================
// pvp.js - 다른 트레이너와 대전 (2단계)
//   신청: 반투명 트레이너(online.js) 앞에서 A → 상대가 수락하면 서버가 확률 시작값(seed)을 정해 둘에게 보냄
//   방식: 두 브라우저가 "같은 전투"를 같은 seed·같은 행동으로 똑같이 계산 (락스텝). 서버는 메시지만 전달
//     * 전투 안의 편: 신청한 쪽 = p(아래), 받은 쪽 = f(위). 받은 쪽 화면은 그릴 때만 위아래를 바꿈 (mirror)
//     * 결정(행동 고르기·기절 뒤 교체·유턴 교체)은 그 편 주인이 고르고 상대에게 보냄. 번호(1p, 2f…)로 짝을 맞춤
//     * 매 턴 끝에 양쪽 체력·상태·확률 상태를 비교해 다르면 "무효"로 끝냄
//   규칙: 레벨 50 고정 · 체력/PP/상태 회복 · 가방 불가 · 도망 대신 기권 · 결정마다 30초 (넘기면 자동 선택)
//     결과는 기록에 남지 않음 (전투용 복사본으로 싸우고 진짜 파티는 그대로)
// ============================================================
'use strict';

const PVP_LEVEL = 50, PVP_TURN_MS = 30000, PVP_WAIT_MS = 75000;
const PVP_TIMEOUT = Symbol('timeout'), PVP_BYE = Symbol('bye');

const Pvp = {
  active: false,      // 대전 준비~끝까지 true (저장·치트 막음)
  side: 'p',          // 내 편 (p = 신청한 쪽, f = 받은 쪽)
  mirror: false,      // 받은 쪽이면 화면을 위아래 바꿔 그림
  opp: null,          // { id, n: 이름, g: 성별 }
  inbox: new Map(), waits: new Map(), bye: false,
  allowUI: true,      // 내 결정 중일 때만 메뉴를 열 수 있음 (시간 초과 뒤 남은 메뉴 막기)
  asking: null,       // 신청 후 대답 기다리는 중: { to, res }

  send(o) { const ws = Online.ws; if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); },
  ns: '',             // 메시지 키 앞에 붙이는 이번 대전 번호(seed) → 지난 대전에서 늦게 온 메시지와 섞이지 않음
  put(k, v) { this.send({ t: 'b', k: this.ns + ':' + k, v }); },

  // 서버/상대에게서 온 메시지 (online.js 의 recv 가 넘겨줌)
  recv(j) {
    if (j.t === 'ch') return this.onChallenge(j);
    if (j.t === 'chno') { if (this.asking) this.asking.res({ no: j.why }); return; }
    // 신청한 사람이 취소 → 띄워 둔 "받을까요?" 창을 닫음
    if (j.t === 'chcancel') { if (this.offerFrom === j.from) { this.offerCancelled = true; Game.closeAllUI(); } return; }
    // 레이팅 결과 (대전이 끝난 뒤 서버가 보냄)
    if (j.t === 'rated') { this.rated = j; if (this.ratedRes) { this.ratedRes(j); this.ratedRes = null; } return; }
    if (j.t === 'start') {
      if (this.asking && this.asking.to === j.opp) return this.asking.res({ start: j });
      if (this.accepting === j.opp) return this.acceptRes(j);
      // 기다리지 않던 시작 (대답이 늦게 옴) → 상대에게 취소를 알리고 끝냄
      this.send({ t: 'b', k: 'cancel', v: 1 }); this.send({ t: 'end' });
      return;
    }
    if (j.t === 'b') {
      // 대전 준비(play) 전에 와도 받아 둠: 서버가 두 사람에게 시작을 알리는 사이 상대의 파티 정보가 먼저 올 수 있음
      if (j.k === 'cancel') { this.bye = true; this.waits.forEach(r => r(PVP_BYE)); this.waits.clear(); return; }
      this.inbox.set(String(j.k), j.v);
      const r = this.waits.get(String(j.k)); if (r) { this.waits.delete(String(j.k)); r(j.v); }
      return;
    }
    if (j.t === 'bye' && this.active) { this.bye = true; this.waits.forEach(r => r(PVP_BYE)); this.waits.clear(); }
  },
  // 상대가 보낸 값 기다리기 (이미 와 있으면 바로). 끊기면 PVP_BYE, 너무 오래면 PVP_TIMEOUT
  waitRemote(k, ms = PVP_WAIT_MS) {
    k = this.ns + ':' + k;
    if (this.inbox.has(k)) { const v = this.inbox.get(k); this.inbox.delete(k); return Promise.resolve(v); }
    if (this.bye) return Promise.resolve(PVP_BYE);
    return new Promise(res => {
      const t = setTimeout(() => { this.waits.delete(k); res(PVP_TIMEOUT); }, ms);
      this.waits.set(k, v => { clearTimeout(t); this.inbox.delete(k); res(v); });
    });
  },

  // ── 신청 받기: 필드에서 아무것도 안 하고 있을 때만 물어봄. 아니면 자동 거절 ──
  onChallenge(j) {
    const w = Game.world;
    // 설정에서 대전 거부 → 바로 거절 (상대에게는 "대전 신청을 받지 않고 있다")
    if (Player.options.noBattle) { this.send({ t: 'ans', to: j.from, ok: false, why: 'off' }); return; }
    const idle = w && Game.scene === w && !w.busy && !Game.ui.length && !this.active && !this.asking && Player.party.length;
    if (!idle) { this.send({ t: 'ans', to: j.from, ok: false, why: 'busy' }); return; }
    const name = String(j.n || '트레이너').slice(0, 12);
    w.runScript(async () => {
      Audio2.se && Audio2.se('Battle ball hit');
      this.offerFrom = j.from; this.offerCancelled = false;
      // 대화창 한 줄은 448px: "받을까요? (레벨 50 고정 · 가방 사용 불가)"(473px)는 넘쳐서 "불가)"가 다음 장으로 밀렸음 → 줄여서 두 줄 한 장에
      const ok = await yesNo(J.iga(name) + ' 대전을 신청했다!\n받을까요? (Lv.50 고정 · 가방 불가)');
      this.offerFrom = null;
      if (this.offerCancelled) { await say(J.iga(name) + ' 대전 신청을 취소했다.'); return; }
      if (!ok) { this.send({ t: 'ans', to: j.from, ok: false }); return; }
      // 수락 → 서버가 start 를 보내 줄 때까지 기다림 (신청한 쪽이 그사이 나갔으면 안 옴)
      const start = await new Promise(res => {
        this.accepting = j.from; this.acceptRes = res;
        this.send({ t: 'ans', to: j.from, ok: true });
        setTimeout(() => res(null), 10000);
      });
      this.accepting = null;
      if (!start) { await say('상대가 자리를 떠난 것 같다.'); return; }
      await this.play(start);
    });
  },

  // ── 신청하기: 반투명 트레이너 앞에서 A ──
  async challenge(g) {
    if (!Player.party.length) { await say('싸울 포켓몬이 없다!'); return; }
    if (!(await yesNo(g.nick + '에게 대전을 신청할까요?\n(레벨 50 고정 · 가방 사용 불가)'))) return;   // 규칙은 둘째 줄로 (한 줄에 이어 쓰면 어색하게 끊김)
    // 대답을 기다리는 동안 "신청 중..." 창. X(취소 키)를 누르면 신청 취소
    const ans = new Promise(res => {
      this.asking = { to: g.id, res };
      this.send({ t: 'ch', to: g.id });
      setTimeout(() => res({ no: g.nick + '에게서 대답이 없다...' }), 30000);   // 30초 안에 대답 없으면 포기
    });
    const win = new PvpWaitWin(g.nick);
    const r = await Promise.race([Game.open(win), ans]);
    Game.closeWin(win);
    this.asking = null;
    if (r === 'cancel') { this.send({ t: 'chcancel', to: g.id }); await say('대전 신청을 취소했다.'); return; }
    if (r.no) { await say(r.no); return; }
    await this.play(r.start);
  },

  // ── 대전 한 판: 파티 주고받기 → 같은 seed 로 양쪽 파티 만들기 → 전투 → 원래대로 ──
  async play(start) {
    const w = Game.world;
    this.active = true; this.side = start.side; this.mirror = start.side === 'f';
    this.opp = { id: start.opp, n: String(start.n || '트레이너').slice(0, 12), g: start.g === 'F' ? 'F' : 'M' };
    this.ns = String(start.seed); this.waits.clear(); this.bye = false;   // inbox 는 비우지 않음 (먼저 온 상대 파티가 있을 수 있음). 끝날 때 비움
    const saved = { party: Player.party, name: Player.name };
    let restore = null;
    try {
      const mine = { party: Player.party.slice(0, 6).map(m => m.toJSON()), name: Player.name };
      this.put('party', mine);
      toast('대전 준비 중...');
      const theirs = await this.waitRemote('party', 20000);
      if (!theirs || typeof theirs !== 'object' || !Array.isArray(theirs.party)) { await say('상대와 연결되지 않았다.'); return; }
      // 같은 seed 로 확률을 켠 뒤, 두 파티를 같은 순서(p → f)로 만듦 (포켓몬 생성에도 확률이 쓰여서 순서가 같아야 함)
      RNG.seed(start.seed);
      const pData = this.side === 'p' ? mine : theirs, fData = this.side === 'p' ? theirs : mine;
      const pParty = pvpParty(pData.party), fParty = pvpParty(fData.party);
      if (!pParty.length || !fParty.length) { await say('대전할 수 있는 포켓몬이 없다.'); return; }
      restore = pvpEnter();
      Player.party = pParty; Player.name = String(pData.name || '트레이너').slice(0, 12);   // 전투 계산 안의 p 편 이름
      const fName = String(fData.name || '트레이너').slice(0, 12);
      this.opp.n = this.side === 'p' ? fName : Player.name;
      const gF = this.side === 'p' ? this.opp.g : (Player.gender === 'F' ? 'F' : 'M');
      Audio2.playBGM('Battle trainer');
      [...pParty, ...fParty].forEach(m => MoveAnim.prefetch(m));
      await battleTransition();
      const b = new PvpBattle({ type: 'trainer', foe: fParty, bg: 'field',
        trainer: { cls: '트레이너', name: fName, sprite: gF === 'F' ? 'POKEMONTRAINER_May' : 'POKEMONTRAINER_Brendan' } });
      const pre = ['Graphics/Battlebacks/field_bg.png', 'Graphics/UI/Battle/databox_normal.png', 'Graphics/UI/Battle/databox_normal_foe.png', 'Graphics/UI/Battle/overlay_message.png', 'Graphics/UI/Battle/overlay_command.png'];
      [...pParty, ...fParty].forEach(m => { pre.push(monSpritePath('Front', m.species, m.shiny)); pre.push(monSpritePath('Back', m.species, m.shiny)); });
      await preload(pre.filter(Boolean));
      Game.scene = b;
      await Game.fade(0, 10);
      await b.run();
      await Game.fade(1, 16);
    } catch (e) {
      console.error(e);
    } finally {
      if (restore) restore();
      RNG.off();
      Player.party = saved.party; Player.name = saved.name;
      this.send({ t: 'end' });
      this.active = false; this.inbox.clear(); this.waits.clear();
      if (w) { Game.scene = w; Game.fadeA = 0; Audio2.playBGM(w.def.bgm); w.setupFollower(false); w.updateCamera(); }
    }
  }
};

// 받은 파티 정보 → 전투용 복사본 (레벨 50, 회복). 값이 이상하면 고치거나 뺌 (조작 방지: 최소한의 범위 검사)
function pvpParty(arr) {
  const out = [];
  for (const o of (Array.isArray(arr) ? arr : []).slice(0, 6)) {
    if (!o || typeof o !== 'object' || !SPECIES[o.s]) continue;
    const c = { ...o };
    c.l = PVP_LEVEL; c.e = undefined; c.st = null; c.sl = 0;
    c.iv = (Array.isArray(o.iv) ? o.iv : []).slice(0, 6).map(v => clamp(v | 0, 0, 31));
    while (c.iv.length < 6) c.iv.push(0);
    c.na = clamp(o.na | 0, 0, 24);
    c.it = o.it && ITEMS[o.it] ? o.it : null;
    c.tr = o.tr && TYPES[o.tr] ? o.tr : undefined;
    // 기술: 최대 4개, 있는 기술만. PP 최대치는 포인트맥스(1.6배)까지
    c.mv = (Array.isArray(o.mv) ? o.mv : []).filter(x => x && MOVES[x.id]).slice(0, 4)
      .map(x => { const base = MOVES[x.id].pp || 10, max = clamp(x.max | 0 || base, 1, Math.floor(base * 1.6)); return { id: x.id, pp: max, max }; });
    const m = Mon.fromJSON(c);
    m.level = PVP_LEVEL; m.exp = expForLevel(m.data.gr, PVP_LEVEL); m.heal();
    out.push(m);
  }
  return out;
}

// 대전 동안만 바꾸는 것들: 저장 막기, 치트 끄기, 받은 쪽 화면 뒤집기용 연출 위치·이름 표시. 되돌리는 함수를 반환
function pvpEnter() {
  const saveFn = SaveSys.save, cheatOn = window.Cheats && Cheats.on, find = MoveAnim.find, open = Game.open;
  const ac = { p: ANIM_CENTER.p, f: ANIM_CENTER.f };
  SaveSys.save = function () { };   // 전투용 복사본(레벨 50)이 기록에 저장되면 안 됨
  if (window.Cheats) Cheats.on = () => false;   // 관리자 치트(무적 등)는 한쪽만 적용돼 결과가 어긋남
  // 내 결정이 아닐 때 열리려는 메뉴는 바로 취소(-1) — 시간 초과로 닫힌 메뉴 뒤에 이어지는 메뉴 막기
  Game.open = function (win) { if (!Pvp.allowUI) return Promise.resolve(-1); return open.call(this, win); };
  if (Pvp.mirror) {
    ANIM_CENTER.p = ac.f; ANIM_CENTER.f = ac.p;   // p 편(상대)이 화면 위에 있음
    MoveAnim.find = (id, side) => find.call(MoveAnim, id, side === 'p' ? 'f' : 'p');   // 상대가 쓰는 기술은 상대용 연출
  }
  return () => {
    SaveSys.save = saveFn; if (window.Cheats) Cheats.on = cheatOn; MoveAnim.find = find; Game.open = open;
    ANIM_CENTER.p = ac.p; ANIM_CENTER.f = ac.f;
  };
}

// 이름 앞 "상대": 받은 쪽 화면에서는 p 편이 상대
{
  const d = Object.getOwnPropertyDescriptor(Battler.prototype, 'name');
  Object.defineProperty(Battler.prototype, 'name', {
    configurable: true,
    get() {
      if (Pvp.active && Game.scene instanceof PvpBattle) return (this.side === (Pvp.mirror ? 'player' : 'foe') ? '상대 ' : '') + this.mon.name;
      return d.get.call(this);
    }
  });
}

class PvpBattle extends Battle {
  constructor(o) {
    super(o);
    this.seq = { p: 0, f: 0 };          // 편마다 결정 번호 (양쪽 화면에서 같은 순서로 늘어남)
    this.deadline = 0;                  // 내 결정 마감 시각 (화면에 남은 초 표시)
    this.waiting = false;
    this.gone = { p: false, f: false }; // 쓰러져서 교체를 기다리는 편
    this.disp.p.exp = 0; this.disp.f.exp = 0;
    this._sw = false;
  }
  partyOf(s) { return s === 'p' ? Player.party : this.foeParty; }
  mine(s) { return s === Pvp.side; }
  oth(s) { return s === 'p' ? 'f' : 'p'; }
  // 내보내기·불러들이기 문장: 내 편이면 "가랏!", 상대 편이면 "○○는 …를 내보냈다!"
  sendText(s, m) { return this.mine(s) ? '가랏! ' + m.name + '!' : J.eunneun(Pvp.opp.n) + ' ' + J.eulreul(m.name) + ' 내보냈다!'; }
  backText(s, m) { return this.mine(s) ? m.name + ', 돌아와!' : J.eunneun(Pvp.opp.n) + ' ' + J.eulreul(m.name) + ' 불러들였다!'; }
  firstBench(s) { const a = this[s]; return this.partyOf(s).findIndex(m => !m.fainted && (!a || m !== a.mon)); }

  // 받은 쪽(f) 결정 메뉴를 열 때와 화면 그릴 때: p↔f 를 통째로 바꿔서 기존 메뉴·그리기 코드를 그대로 씀
  swap() {
    const t = o => { const x = o.p; o.p = o.f; o.f = x; };
    t(this); t(this.sprites); t(this.disp); t(this.boxes); t(this.used); t(this.screens);
    const pp = Player.party; Player.party = this.foeParty; this.foeParty = pp;
    this._sw = !this._sw;
  }
  async asSide(s, fn) {
    if (s === 'p') return fn();
    this.swap();
    try { return await fn(); } finally { this.swap(); }
  }
  draw(ctx) {
    const flip = Pvp.mirror !== this._sw;
    if (flip) this.swap();
    try { super.draw(ctx); } finally { if (flip) this.swap(); }
    // 남은 시간 / 기다리는 중
    if (this.deadline) {
      const s = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000));
      text(ctx, '남은 시간 ' + s + '초', 500, 8, { size: 20, align: 'right', color: s <= 10 ? '#f04040' : '#f8f8f8', shadow: '#303030' });
    } else if (this.waiting) {
      text(ctx, Pvp.opp.n + '의 선택을 기다리는 중' + '...'.slice(0, 1 + (Math.floor(Game.tick / 30) % 3)), 500, 8, { size: 18, align: 'right', color: '#f8f8f8', shadow: '#303030' });
    }
  }
  // 대전 메시지는 버튼을 안 눌러도 넘어감 (한쪽이 버튼을 안 눌러 상대를 붙잡아 두지 못하게)
  async say1(s, wait = true) {
    this.msgText = s; this.msgShown = 0;
    const speed = [1, 2, 4][Player.options.textSpeed ?? 1];
    while (this.msgShown < s.length) {
      this.msgShown = Math.min(s.length, this.msgShown + speed);
      await frames(1);
      if (Input.trig('A') || Input.trig('B')) { this.msgShown = s.length; Input.consume(); }
    }
    if (!wait) { await frames(20); return; }
    for (let n = 0; n < 45; n++) { await frames(1); if (Input.trig('A') || Input.trig('B')) { Input.consume(); break; } }
  }

  // ── 결정 하나: 내 편이면 30초 안에 고르고 보냄, 상대 편이면 받을 때까지 기다림 ──
  async decide(s, kind, localFn) {
    const key = (++this.seq[s]) + s;
    let v;
    if (this.mine(s)) {
      v = await this.runLocal(localFn, () => this.auto(s, kind));
      v = this.check(s, kind, v);
      Pvp.put(key, v);
    } else {
      this.waiting = true;
      const r = await Pvp.waitRemote(key);
      this.waiting = false;
      if (r === PVP_BYE || r === PVP_TIMEOUT) { this.result = r === PVP_BYE ? 'left' : 'slow'; v = this.auto(s, kind); }
      else v = this.check(s, kind, r);
    }
    return v;
  }
  // 내 메뉴: 30초가 지나면 열린 메뉴를 닫고 자동 선택
  async runLocal(fn, auto) {
    this.deadline = Date.now() + PVP_TURN_MS; this.pendingGimmick = null;
    let timer;
    const timeout = new Promise(r => { timer = setInterval(() => { if (Date.now() >= this.deadline) r(PVP_TIMEOUT); }, 200); });
    let v = null;
    try {
      while (v == null) {
        Pvp.allowUI = true;
        const run = fn();
        v = await Promise.race([run, timeout]);
        if (v === PVP_TIMEOUT) {
          Pvp.allowUI = false;
          while (Game.ui.length) Game.closeWin(Game.ui[Game.ui.length - 1], -1);
          await run.catch(() => { });   // 닫힌 메뉴 뒤 처리가 끝나야(편 바꾸기 되돌림) 다음으로
          v = auto(); break;
        }
      }
    } finally { clearInterval(timer); Pvp.allowUI = true; this.deadline = 0; this.pendingGimmick = null; }
    return v;
  }
  // 자동 선택: 행동 = 처음으로 쓸 수 있는 기술, 교체 = 남은 포켓몬 중 첫 번째
  auto(s, kind) {
    if (kind === 'switch') return this.firstBench(s);
    const b = this[s], i = b.mon.moves.findIndex(m => m.pp > 0 && MOVES[m.id] && !this.selectBlock(b, m.id));
    return i < 0 ? { type: 'move', move: 'STRUGGLE' } : { type: 'move', move: b.mon.moves[i].id, slot: i };
  }
  // 받은 값 검사 (양쪽이 같은 규칙으로 고치므로 결과가 어긋나지 않음). 이상하면 자동 선택으로
  check(s, kind, v) {
    if (kind === 'switch') {
      const m = Number.isInteger(v) && this.partyOf(s)[v];
      return m && !m.fainted && (!this[s] || m !== this[s].mon) ? v : this.firstBench(s);
    }
    const b = this[s];
    if (!v || typeof v !== 'object') return this.auto(s, kind);
    if (v.type === 'forfeit') return { type: 'forfeit' };
    if (v.type === 'switch') {
      const m = Number.isInteger(v.idx) && this.partyOf(s)[v.idx];
      return m && !m.fainted && m !== b.mon ? { type: 'switch', idx: v.idx } : this.auto(s, kind);
    }
    if (v.type === 'move') {
      if (v.move === 'STRUGGLE') return b.mon.moves.some(m => m.pp > 0 && !this.selectBlock(b, m.id)) ? this.auto(s, kind) : { type: 'move', move: 'STRUGGLE' };
      const mv = Number.isInteger(v.slot) && b.mon.moves[v.slot];
      if (!mv || mv.id !== v.move || mv.pp <= 0) return this.auto(s, kind);
      const g = typeof v.gimmick === 'string' && GIMMICK_NAME[v.gimmick] && !this.used[s][v.gimmick] ? v.gimmick : null;
      return { type: 'move', move: mv.id, slot: v.slot, gimmick: g };
    }
    return this.auto(s, kind);
  }
  // 내 편 행동 메뉴 (기존 chooseAction 과 같고, 가방 막기·도망 → 기권만 다름). asSide 안에서 불려 this.p 가 내 포켓몬
  async chooseLocal() {
    const p = this.p;
    this.msgText = J.eunneun(p.mon.name) + ' 무엇을 할까?'; this.msgShown = this.msgText.length;
    const cmd = await Game.open(new BattleCommandMenu(this));
    if (cmd === 0) {
      const usable = p.mon.moves.filter(m => m.pp > 0 && !this.selectBlock(p, m.id));
      if (!usable.length) return { type: 'move', move: 'STRUGGLE' };
      const mi = await Game.open(new FightMenu(this));
      if (!(mi >= 0)) return null;
      const mv = p.mon.moves[mi];
      if (mv.pp <= 0) { await this.say('기술의 남은 포인트가 없다!'); return null; }
      const why = this.selectBlock(p, mv.id); if (why) { await this.say(why); return null; }
      return { type: 'move', move: mv.id, slot: mi, gimmick: this.pendingGimmick || null };
    }
    if (cmd === 1) {
      const why = this.trapMsg(p); if (why) { await this.say(why); return null; }
      const idx = await Game.open(new PartyScreen({ mode: 'battle', battle: this }));
      return idx >= 0 ? { type: 'switch', idx } : null;
    }
    if (cmd === 2) { await this.say('대전에서는 가방을 쓸 수 없다!'); return null; }
    if (cmd === 3) return (await askYesNoBattle(this, '기권하시겠습니까? (패배로 끝납니다)')) ? { type: 'forfeit' } : null;
    return null;
  }

  // ── 흐름 ──
  async run() {
    Player.seen = Player.seen || {};
    this.trainerSlide.showP = this.trainerSlide.showF = false;
    await this.say(J.wagwa(Pvp.opp.n) + '의 대전이 시작됐다! (레벨 ' + PVP_LEVEL + ')');
    // 내보내기 순서는 양쪽 화면이 같아야 함: f → p (보통 트레이너전과 같은 순서)
    await this.say(this.sendText('f', this.foeParty[0]), false);
    await this.sendOut('f', this.foeParty[0]);
    await this.say(this.sendText('p', Player.party[0]), false);
    await this.sendOut('p', Player.party[0]);
    while (!this.result) {
      const acts = {};
      for (const s of [Pvp.side, this.oth(Pvp.side)]) {   // 내 것 먼저 고르고(그동안 상대도 고름) 상대 것을 기다림
        acts[s] = LOCK_ACTIONS(this[s]) || await this.decide(s, 'act', () => this.asSide(s, () => this.chooseLocal()));
      }
      if (this.result) break;
      this._fAct = acts.f;
      await this.doTurn(acts.p);
      if (this.result) break;
      // 결과가 같은지 확인 (다르면 무효)
      const h = this.hash();
      Pvp.put('h' + this.turnNo, h);
      this.waiting = true;
      const o = await Pvp.waitRemote('h' + this.turnNo);
      this.waiting = false;
      if (o === PVP_BYE) this.result = 'left';
      else if (o === PVP_TIMEOUT) this.result = 'slow';
      else if (o !== h) this.result = 'void';
    }
    await this.finish();
    return this.result;
  }
  foeChooseMove() { return this._fAct; }
  async doTurn(pAct) {
    const fAct = this._fAct;
    if (pAct.type === 'forfeit' || fAct.type === 'forfeit') {
      for (const s of ['p', 'f']) if ((s === 'p' ? pAct : fAct).type === 'forfeit') await this.say((this.mine(s) ? '당신은' : J.eunneun(Pvp.opp.n)) + ' 기권했다.');
      this.result = pAct.type === 'forfeit' && fAct.type === 'forfeit' ? 'draw' : pAct.type === 'forfeit' ? 'fwin' : 'pwin';
      return;
    }
    if (fAct.gimmick && !this.used.f[fAct.gimmick]) await this.applyGimmick('f', fAct.gimmick);   // p 편 기믹은 원래 doTurn 이 씀
    return super.doTurn(pAct);
  }
  // 교체 (기존 playerSwitch 를 양쪽 편에 쓸 수 있게. forms.js 의 돌핀맨·무한다이맥스 처리 포함)
  async playerSwitch(idx, s = 'p') {
    const b = this[s], mon = this.partyOf(s)[idx];
    if (b.etmax) await this.endEternamax(s);
    if (this.ab(b) === 'ZEROTOHERO' && b.mon.species === 'PALAFIN') b.mon._hero = true;
    if (b.dyna) await this.endDynamax(s);
    if (this.ab(b) === 'NATURALCURE') b.mon.status = null;
    if (this.ab(b) === 'REGENERATOR') b.mon.hp = Math.min(b.mon.maxhp, b.mon.hp + Math.floor(b.mon.maxhp / 3));
    await this.say(this.backText(s, b.mon), false);
    await this.recall(s);
    b.reset();
    if (s === 'f') this.f = null;
    await this.say(this.sendText(s, mon), false);
    await this.sendOut(s, mon);
  }
  // 유턴·바톤터치 등: 그 편 주인이 다음 포켓몬을 고름
  async doPivot(s, u, pass) {
    const idx = await this.decide(s, 'switch', () => this.asSide(s, () => Game.open(new PartyScreen({ mode: 'battle', battle: this, forced: true }))));
    if (this.result || idx < 0) return false;
    await this.playerSwitch(idx, s);
    const nb = this[s];
    if (pass && nb) { if (pass.st) Object.assign(nb.st, pass.st); Object.assign(nb.v, pass.v); if (pass.v.sub) await this.say(nb.name + '에게 대타가 이어졌다!'); }
    return true;
  }
  // 쓰러짐 처리: 양쪽 똑같이 (경험치·돈 없음). 한쪽이 다 쓰러지면 끝, 아니면 각자 다음 포켓몬을 고름
  async checkFaints(defer) {
    for (const s of ['p', 'f']) {
      const b = this[s];
      if (!b || !b.mon.fainted || this.gone[s]) continue;
      if (this.faintTurn) this.faintTurn[s] = this.turnNo;
      await this.faintAnim(s);
      await this.say(b.name + J.eunneun(b.name).slice(b.name.length) + ' 쓰러졌다!');
      this.gone[s] = true;
      const o = this[this.oth(s)];
      if (o && !o.mon.fainted && ['MOXIE', 'CHILLINGNEIGH', 'GRIMNEIGH', 'BEASTBOOST'].includes(this.ab(o))) { await this.abPop(o); await this.changeStages(o, [this.ab(o) === 'GRIMNEIGH' ? 'spa' : 'atk'], 1, true); }
    }
    const pLeft = Player.party.some(m => !m.fainted), fLeft = this.foeParty.some(m => !m.fainted);
    if (!pLeft || !fLeft) { this.result = !pLeft && !fLeft ? 'draw' : pLeft ? 'pwin' : 'fwin'; return true; }
    if (defer) return false;
    const pick = {};
    for (const s of ['p', 'f']) if (this.gone[s]) pick[s] = await this.decide(s, 'switch', () => this.asSide(s, () => Game.open(new PartyScreen({ mode: 'battle', battle: this, forced: true }))));
    if (this.result) return true;
    for (const s of ['p', 'f']) {
      if (!this.gone[s]) continue;
      const mon = this.partyOf(s)[pick[s]];
      this[s].reset();
      if (s === 'f') this.f = null;
      this.gone[s] = false;
      await this.say(this.sendText(s, mon), false);
      await this.sendOut(s, mon);
    }
    if ((this.p && this.p.mon.fainted) || (this.f && this.f.mon.fainted)) return this.checkFaints(defer);   // 나오자마자 함정에 쓰러짐
    return false;
  }
  // 양쪽 화면의 결과가 같은지 비교할 값: 모든 포켓몬의 체력·상태 + 확률 상태
  hash() {
    let h = RNG.s | 0;
    for (const m of [...Player.party, ...this.foeParty]) for (const c of m.species + m.hp + (m.status || '')) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    return h;
  }
  async finish() {
    const me = Pvp.side, r = this.result, n = Pvp.opp.n;
    let msg;
    if (r === 'pwin' || r === 'fwin') msg = (r === (me === 'p' ? 'pwin' : 'fwin')) ? n + '에게 이겼다!' : n + '에게 졌다...';
    else if (r === 'draw') msg = '무승부!';
    else if (r === 'left') msg = J.wagwa(n) + '의 연결이 끊겼다. 당신의 승리!';
    else if (r === 'slow') msg = n + '에게서 응답이 없다. 당신의 승리!';
    else msg = '두 화면의 결과가 어긋나 이번 대전은 무효가 됐다.';   // void
    this.msgText = '';
    // 레이팅: 승패·무승부는 서버에 내 결과를 보고 (상대 보고와 맞으면 기록). 상대가 나간 경우는 서버가 알아서 기록
    Pvp.rated = null;
    const wait = new Promise(res => { Pvp.ratedRes = res; setTimeout(() => res(Pvp.rated), 5000); });
    // 무효·응답 없음·상대 나감은 none (서버가 이 판을 닫아, 나중에 누가 접속을 끊어도 패배로 기록하지 않게)
    Pvp.send({ t: 'res', r: r === 'draw' ? 'draw' : r === 'pwin' || r === 'fwin' ? (r === (me === 'p' ? 'pwin' : 'fwin') ? 'win' : 'lose') : 'none' });
    await this.say(msg);
    if (r === 'pwin' || r === 'fwin' || r === 'draw' || r === 'left') {
      const rt = await wait; Pvp.ratedRes = null;
      if (rt && rt.no) await this.say(rt.no);
      else if (rt) await this.say('레이팅 ' + rt.from + ' → ' + (rt.from + rt.d) + ' (' + (rt.d >= 0 ? '+' : '') + rt.d + ')');
    }
    await this.say('(경험치·돈·도구는 바뀌지 않습니다)');
  }
}

// 신청하고 대답을 기다리는 창: "○○에게 대전 신청 중..." + X 로 취소
class PvpWaitWin extends Win {
  constructor(nick) { super(); this.nick = nick; this.t = 0; }
  update() { this.t++; if (Input.trig('B')) { SE.cancel(); this.close('cancel'); } }
  draw(ctx) {
    drawWindow(ctx, 56, 128, 400, 104, CHOICE_SKIN);
    text(ctx, this.nick + '에게 대전 신청 중' + '...'.slice(0, 1 + Math.floor(this.t / 20) % 3), 256, 150, { size: 22, align: 'center' });
    text(ctx, 'X: 취소', 256, 190, { size: 18, align: 'center', color: '#808080' });
  }
}

// 대전 랭킹 (포켓몬센터 랭킹 안내원): 상위 10명 + 내 순위. 레이팅 = 엘로 점수 (처음 1000)
class PvpRankWin extends Win {
  constructor(data) { super(); this.d = data; }
  update() { if (Input.trig('A') || Input.trig('B')) { SE.cancel(); this.close(); } }
  draw(ctx) {
    if (Game.world) Game.world.draw(ctx);
    drawWindow(ctx, 16, 16, 480, 352, CHOICE_SKIN);
    text(ctx, '대전 랭킹', 40, 30, { size: 26 });
    text(ctx, '레이팅 · 승 · 패', 472, 36, { size: 18, align: 'right', color: '#808080' });
    const top = (this.d && this.d.top) || [];
    if (!top.length) text(ctx, '아직 기록이 없다. 첫 번째 주인공이 되어 보자!', 40, 90, { size: 20 });
    top.forEach((u, i) => {
      const y = 70 + i * 25, c = i === 0 ? '#c08000' : '#404040';
      text(ctx, (i + 1) + '.', 64, y, { size: 20, align: 'right', color: c });
      textFit(ctx, u.n || '트레이너', 76, y, 200, { size: 20, color: c });
      text(ctx, String(u.r), 340, y, { size: 20, align: 'right', color: c });
      text(ctx, u.w + '승 ' + u.l + '패', 464, y, { size: 20, align: 'right', color: '#606060' });
    });
    const me = this.d && this.d.me;
    text(ctx, me ? '나: ' + me.rank + '위 · ' + me.r + '점 · ' + me.w + '승 ' + me.l + '패' : '나: 아직 대전 기록이 없다', 40, 330, { size: 20, color: '#3060c0' });
  }
}
// 포켓몬센터(모든 마을 같은 실내 맵) 왼쪽 위 빈칸에 랭킹 안내원
INTERIOR_DEFS.PC.npcs.push({ id: 'pvp_rank', x: 2, y: 2, sprite: 'trainer_COOLTRAINER_M', dir: 'down', move: 'still', fixedDir: true, script: 'pvpRank' });
SCRIPTS.pvpRank = async function () {
  await say('다른 트레이너와의 대전 랭킹이야! 반투명하게 보이는 트레이너에게 말을 걸면 대전을 신청할 수 있어.', { speaker: '랭킹 안내원' });
  let d = null;
  try { const r = await Server.api('/api/astera/pvp/rank'); if (r.ok) d = await r.json(); } catch (e) { }
  if (!d) { await say('지금은 랭킹을 불러올 수 없다.'); return; }
  await Game.open(new PvpRankWin(d));
};

// ── 필드: 반투명 트레이너 앞에서 A → 대전 신청 ──
{
  const _interact = World.prototype.interact;
  World.prototype.interact = function () {
    if (typeof Online !== 'undefined' && Online.ws && Online.ws.readyState === 1 && !Pvp.active) {
      const p = this.player, [dx, dy] = DIRS[p.dir];
      const g = [...Online.ghosts.values()].find(c => c.x === p.x + dx && c.y === p.y + dy && !c.moving);
      if (g) { this.runScript(() => Pvp.challenge(g)); return; }
    }
    return _interact.call(this);
  };
  // online.js 가 모르는 메시지(대전)는 여기로
  const _recv = Online.recv;
  Online.recv = function (j) { if (['ch', 'chno', 'chcancel', 'start', 'b', 'bye', 'rated'].includes(j.t)) return Pvp.recv(j); return _recv.call(this, j); };
}
