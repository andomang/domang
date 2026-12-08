// ============================================================
// tilemap.js - RMXP 타일셋/오토타일 렌더링, 충돌, 맵 빌더
// ============================================================
'use strict';

// RMXP 오토타일 패턴 테이블 (48패턴 x 4 쿼터, 6x8 그리드의 16px 조각 번호)
const AUTOTILE_TABLE = [[27, 28, 33, 34], [5, 28, 33, 34], [27, 6, 33, 34], [5, 6, 33, 34], [27, 28, 33, 12], [5, 28, 33, 12], [27, 6, 33, 12], [5, 6, 33, 12], [27, 28, 11, 34], [5, 28, 11, 34], [27, 6, 11, 34], [5, 6, 11, 34], [27, 28, 11, 12], [5, 28, 11, 12], [27, 6, 11, 12], [5, 6, 11, 12], [25, 26, 31, 32], [25, 6, 31, 32], [25, 26, 31, 12], [25, 6, 31, 12], [15, 16, 21, 22], [15, 16, 21, 12], [15, 16, 11, 22], [15, 16, 11, 12], [29, 30, 35, 36], [29, 30, 11, 36], [5, 30, 35, 36], [5, 30, 11, 36], [39, 40, 45, 46], [5, 40, 45, 46], [39, 6, 45, 46], [5, 6, 45, 46], [25, 30, 31, 36], [15, 16, 45, 46], [13, 14, 19, 20], [13, 14, 19, 12], [17, 18, 23, 24], [17, 18, 11, 24], [41, 42, 47, 48], [5, 42, 47, 48], [37, 38, 43, 44], [37, 6, 43, 44], [13, 18, 19, 24], [13, 14, 43, 44], [37, 42, 43, 48], [17, 18, 47, 48], [13, 18, 43, 48], [1, 2, 7, 8]];
const AUTOTILE_LOOKUP = {};
AUTOTILE_TABLE.forEach((q, i) => { const k = q.join(','); if (AUTOTILE_LOOKUP[k] === undefined) AUTOTILE_LOOKUP[k] = i; });

// 이웃 연결 정보로 오토타일 패턴 번호 계산
function autotilePattern(same) {
  // same(dx,dy) -> bool
  // RMXP 방식: 위아래·좌우 이웃으로 3x3 테두리 그림 중 어느 칸을 쓸지 정하고, 그 칸의 네 귀퉁이(16px)를 가져옴
  //   네 귀퉁이를 따로따로 골랐더니 표(AUTOTILE_TABLE)에 없는 조합이 생겨 물가 테두리가 전부 '가운데 물'로 바뀌고
  //   계단 모서리에만 바위 점이 찍혔음 (테스터 제보 "물 깨짐")
  const L = same(-1, 0), R = same(1, 0), U = same(0, -1), D = same(0, 1);
  const pick = (a, b, d) => a && b ? 1 : (!a && b ? 0 : (a && !b ? 2 : (d ? 2 : 0)));
  const q = [];
  for (let qi = 0; qi < 4; qi++) {
    const dx = qi % 2, dy = qi >> 1;
    const sx = dx ? 1 : -1, sy = dy ? 1 : -1;
    let cx, cy;
    if (same(sx, 0) && same(0, sy) && !same(sx, sy)) { cx = 4 + dx; cy = dy; }   // 안쪽 모서리
    else { cx = pick(L, R, dx) * 2 + dx; cy = 2 + pick(U, D, dy) * 2 + dy; }
    q.push(cy * 6 + cx + 1);
  }
  const k = q.join(',');
  return AUTOTILE_LOOKUP[k] !== undefined ? AUTOTILE_LOOKUP[k] : 0;
}

class Tileset {
  constructor(id, snow) {
    const t = window.TILESETS[id];
    this.id = id;
    this.snow = !!snow;   // 눈 지역: 타일셋 그림의 초록(풀·나무)을 눈 색으로 바꿔 그림 (snowRecolor)
    this.img = 'Graphics/Tilesets/' + t.img + '.png';
    this.autos = t.auto.map(n => n ? 'Graphics/Autotiles/' + n + '.png' : null);
    this.pass = t.pass; this.prio = t.prio; this.tt = t.tt;
  }
  preloadList() { return [this.img, ...this.autos.filter(Boolean)]; }
  drawTile(ctx, id, x, y, anim) {
    if (id <= 0) return;
    if (id < 384) {
      const p = this.autos[Math.floor(id / 48) - 1];
      const im = p && (this.snow ? this.snowAuto(p) : img(p));
      if (!im) return;
      if (im.height === 32) { // 1칸짜리 애니메이션 오토타일 (꽃 등)
        const n = Math.max(1, Math.floor(im.width / 32));
        ctx.drawImage(im, (Math.floor(anim / 16) % n) * 32, 0, 32, 32, x, y, 32, 32);
        return;
      }
      const frames = Math.max(1, Math.floor(im.width / 96));
      const fx = (Math.floor(anim / 16) % frames) * 96;
      const q = AUTOTILE_TABLE[id % 48];
      for (let i = 0; i < 4; i++) {
        const s = q[i] - 1;
        ctx.drawImage(im, fx + (s % 6) * 16, Math.floor(s / 6) * 16, 16, 16, x + (i % 2) * 16, y + (i >> 1) * 16, 16, 16);
      }
    } else {
      const ch = this.chunks || this.makeChunks();
      if (!ch) return;
      const t = id - 384, sy = Math.floor(t / 8) * 32, k = Math.floor(sy / TS_CHUNK);
      ctx.drawImage(ch[k], (t % 8) * 32, sy - k * TS_CHUNK, 32, 32, x, y, 32, 32);
    }
  }
  // 눈 지역 오토타일(꽃 바탕 풀 등)도 한 번 칠해 둔 캔버스로 (불러오기 전이면 null)
  snowAuto(p) {
    const c = (this.snowAutos || (this.snowAutos = {}))[p];
    if (c) return c;
    const im = img(p);
    if (!im) return null;
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    cv.getContext('2d').drawImage(im, 0, 0);
    return (this.snowAutos[p] = snowRecolor(cv));
  }
  // 세로로 아주 긴 타일셋(실내 Indoor.png 는 38600px)을 4096px 조각 캔버스로 나눠 둠
  //   휴대폰 GPU 는 보통 한 변 8192~16384px 까지만 올릴 수 있어서, 그보다 큰 그림은 타일 하나 그릴 때마다
  //   느린 길로 빠짐 → 모바일에서 집 안에 들어가면 렉이 걸리던 원인. 한 번 나눠 두면 매 프레임은 빠름
  makeChunks() {
    const im = img(this.img);
    if (!im) return null;
    if (im.height <= TS_CHUNK && !this.snow) return (this.chunks = [im]);
    const out = [];
    for (let y = 0; y < im.height; y += TS_CHUNK) {
      const h = Math.min(TS_CHUNK, im.height - y);
      const c = document.createElement('canvas'); c.width = im.width; c.height = h;
      c.getContext('2d').drawImage(im, 0, y, im.width, h, 0, 0, im.width, h);
      if (this.snow) snowRecolor(c);
      out.push(c);
    }
    return (this.chunks = out);
  }
}
const TS_CHUNK = 4096;   // 32 의 배수라 타일 하나가 두 조각에 걸치지 않음
const TILESET_CACHE = {};
function getTileset(id, snow) { const k = snow ? id + 's' : id; return TILESET_CACHE[k] || (TILESET_CACHE[k] = new Tileset(id, snow)); }

// 눈 지역 색 바꾸기: 초록 계열 픽셀(풀·풀숲·나무 잎)만 밝기에 따라 '짙은 청록 → 눈빛 흰색' 단계 색으로 바꿈
//   어두운 잎 그늘은 상록수 색으로 남고 밝은 부분은 눈이 덮인 것처럼 보임. 건물·물·길(초록 아님)은 그대로
//   (에셋에 눈 덮인 풀·나무 타일이 따로 없어서 원래 타일셋을 칠해 씀. 캔버스를 그 자리에서 바꿈)
const SNOW_STOPS = [[0, 28, 58, 62], [0.42, 70, 112, 118], [0.62, 176, 200, 212], [0.8, 236, 244, 252], [1, 250, 253, 255]];
function snowRecolor(c) {
  const g = c.getContext('2d');
  let d;
  try { d = g.getImageData(0, 0, c.width, c.height); } catch (e) { return c; }   // 픽셀 읽기가 막힌 환경(file:// 등)은 원래 색 그대로
  const a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], gr = a[i + 1], b = a[i + 2];
    if (!a[i + 3] || !(gr > r + 6 && gr >= b - 4)) continue;   // 투명·초록 아닌 픽셀은 그대로
    const l = Math.min(1, (0.3 * r + 0.55 * gr + 0.15 * b) / 255);
    let k = 1; while (k < SNOW_STOPS.length - 1 && l > SNOW_STOPS[k][0]) k++;
    const A = SNOW_STOPS[k - 1], B = SNOW_STOPS[k], t = (l - A[0]) / (B[0] - A[0]);
    a[i] = A[1] + (B[1] - A[1]) * t; a[i + 1] = A[2] + (B[2] - A[2]) * t; a[i + 2] = A[3] + (B[3] - A[3]) * t;
  }
  g.putImageData(d, 0, 0);
  return c;
}
// 눈 지역 나무 그림: trees.png 를 한 번 칠해 둔 캔버스 (불러오기 전이면 null)
let TREE_SNOW = null;
function snowTreeImg() {
  if (TREE_SNOW) return TREE_SNOW;
  if (!TREE_IMG || !TREE_IMG.complete || !TREE_IMG.naturalWidth) return null;
  const c = document.createElement('canvas'); c.width = TREE_IMG.naturalWidth; c.height = TREE_IMG.naturalHeight;
  c.getContext('2d').drawImage(TREE_IMG, 0, 0);
  return (TREE_SNOW = snowRecolor(c));
}

// 타일 번호 헬퍼: 타일셋 이미지의 (행, 열)
const T = (r, c) => 384 + r * 8 + c;
// 홀로 선 나무 그림 (32x48 15종: 5열 색 × 3행 밝기). 무료 에셋 "Pokemon Tree Tile Tones" by InmortalKaktus (README·엔딩 크레딧에 표기)
// (게임 에셋 폴더가 아니라 game/art 에 있어 img() 대신 직접 불러옴. places.js 의 장소 그림과 같은 방식)
const TREE_IMG = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: 'game/art/trees.png' }) : null;
// 지역별 나무 색: 맵 하나엔 한 가지 색만 (섞으면 어색함 — 테스터 지적)
//   여기 있는 지역은 테두리 숲까지 전부 그 색 나무 그림으로, 없는 지역(초록)은 테두리는 타일 나무 + 원래 나무와 비슷한 밝은 초록
//   값: trees.png 열 (0 초록, 1 청록, 2 노랑, 3 주황, 4 빨강). 눈 지역(FROST·R6)은 초록을 눈 덮인 색으로 칠해 씀(snowTreeImg)
const TREE_PALETTE = { EMBER: 3, MAGMA: 4, R9: 4, DUNE: 2, R7: 2, FROST: 0, R6: 0, ORIGIN: 1, RIFT_TIME: 2, PORTAL_PAST: 2 };

class TileMap {
  constructor(w, h, tsId, layers, snow) {
    this.w = w; this.h = h; this.ts = getTileset(tsId, snow); this.snow = !!snow;
    this.layers = layers || [0, 1, 2].map(() => new Array(w * h).fill(0));
    // 타일 설정과 상관없이 막아야 하는 칸 (예: 좁은 나무 윗부분은 타일셋상 '통과 가능'이라 직접 막음)
    this.solid = new Set();
    this.xtiles = [];  // 다른 타일셋에서 가져온 칸 {x, y, ts, id} (동굴 입구 등)
    this.props = [];   // 홀로 선 나무 {x, y, c, r}: 칸에는 아랫부분, 윗칸에는 꼭대기 16px 를 캐릭터 위에 그림
  }
  get(x, y, z) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? 0 : this.layers[z][x + y * this.w]; }
  set(x, y, z, id) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.layers[z][x + y * this.w] = id; }
  // RMXP/Essentials 통행 판정. dir: down|left|right|up
  passable(x, y, dir) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    if (this.solid && this.solid.has(x + y * this.w)) return false;
    const bit = { down: 1, left: 2, right: 4, up: 8 }[dir] || 0;
    for (let z = 2; z >= 0; z--) {
      const id = this.layers[z][x + y * this.w];
      if (!id) continue;
      const p = this.ts.pass[id] || 0;
      if ((p & bit) || (p & 0x0f) === 0x0f) return false;
      if (!this.ts.prio[id]) return true;
    }
    return true;
  }
  terrain(x, y) {
    for (let z = 2; z >= 0; z--) {
      const id = this.get(x, y, z);
      if (id && this.ts.tt[id]) return this.ts.tt[id];
    }
    return 0;
  }
  // 화면에 그리기. part: 'below' (우선순위0) | 'above' (우선순위>0)
  draw(ctx, camX, camY, anim, part) {
    const x0 = Math.floor(camX / TILE), y0 = Math.floor(camY / TILE);
    const x1 = Math.ceil((camX + SCREEN_W) / TILE), y1 = Math.ceil((camY + SCREEN_H) / TILE);
    for (let z = 0; z < 3; z++) {
      for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++) {
        for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++) {
          const id = this.layers[z][x + y * this.w];
          if (!id) continue;
          // forceBelow: 못 지나가는 물체의 맨 아랫줄(바로 아래 칸에 사람이 설 수 있는 칸)은 캐릭터 밑에 그림
          //  (바위 더미 등의 밑줄이 '위에 그리기'로 되어 있어 아래에 선 캐릭터 머리를 가리던 문제)
          const pr = (this.forceBelow && this.forceBelow.has(x + y * this.w)) ? 0 : (this.ts.prio[id] || 0);
          if ((part === 'below') !== (pr === 0)) continue;
          this.ts.drawTile(ctx, id, x * TILE - camX, y * TILE - camY, anim);
        }
      }
    }
    for (const t of this.xtiles) {
      if (t.x < x0 - 1 || t.x > x1 || t.y < y0 - 1 || t.y > y1) continue;
      const xs = getTileset(t.ts);
      if ((part === 'below') !== !(xs.prio[t.id] > 0)) continue;
      xs.drawTile(ctx, t.id, t.x * TILE - camX, t.y * TILE - camY, anim);
    }
    // 홀로 선 나무: 아래 32px 는 캐릭터 밑(그 칸), 꼭대기 16px 는 캐릭터 위(윗칸 — 나무 뒤에 선 사람을 가림)
    const tim = !this.props.length ? null : this.snow ? snowTreeImg() : (TREE_IMG && TREE_IMG.complete && TREE_IMG.naturalWidth ? TREE_IMG : null);
    if (tim) for (const p of this.props) {
      if (p.x < x0 - 1 || p.x > x1 || p.y < y0 - 1 || p.y > y1 + 1) continue;
      const sx = p.c * 32, sy = p.r * 48, dx = p.x * TILE - camX, dy = p.y * TILE - camY;
      if (part === 'below') ctx.drawImage(tim, sx, sy + 16, 32, 32, dx, dy, 32, 32);
      else ctx.drawImage(tim, sx, sy, 32, 16, dx, dy - 16, 32, 16);
    }
  }
}

// ------------------------------------------------------------
// 야외 맵 빌더: ASCII 레이아웃 + 건물 스탬프 → 타일 레이어
// ------------------------------------------------------------
// 건물/오브젝트 스탬프 (Outside 타일셋 기준: 시작행, 시작열, 너비, 높이, 문 위치)
const STAMPS = {
  house_green: { r: 167, c: 0, w: 5, h: 4, door: [2, 3] },
  house_blue: { r: 171, c: 0, w: 5, h: 4, door: [2, 3] },
  house_small: { r: 281, c: 0, w: 5, h: 4, door: [2, 3] },
  lab: { r: 285, c: 0, w: 6, h: 4, door: [2, 3] },
  pc: { r: 326, c: 0, w: 5, h: 5, door: [2, 4] },
  mart: { r: 331, c: 0, w: 4, h: 4, door: [2, 3] },
  gym: { r: 343, c: 0, w: 7, h: 6, door: [3, 5] },
  league: { r: 350, c: 0, w: 7, h: 5, door: [3, 4] },
  tree: { r: 55, c: 0, w: 3, h: 3 },
  tree2: { r: 52, c: 4, w: 2, h: 3 },
  fountain: { r: 180, c: 5, w: 3, h: 2 },
  cave: { r: 23, c: 5, w: 3, h: 2, door: [1, 1], ts: 22 },   // 동굴 입구 (Caves 타일셋 바위 굴)
};
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// 9-패치 지형 세트(길/포장도로): 시작 행 r
function terrainSetTile(r, n, s, w, e, nw, ne, sw, se) {
  if (n && s && w && e) {
    if (!se) return T(r, 4);
    if (!sw) return T(r, 5);
    if (!ne) return T(r + 1, 4);
    if (!nw) return T(r + 1, 5);
    return T(r + 1, 2);
  }
  if (!n && !s) { // 가로 1칸 줄
    if (!w && !e) return T(r + 3, 0);
    if (!w) return T(r + 3, 1);
    if (!e) return T(r + 3, 3);
    return T(r + 3, 2);
  }
  if (!w && !e) { // 세로 1칸 줄
    if (!n) return T(r, 0);
    if (!s) return T(r + 2, 0);
    return T(r + 1, 0);
  }
  const row = !n ? r : (!s ? r + 2 : r + 1);
  const col = !w ? 1 : (!e ? 3 : 2);
  return T(row, col);
}

function buildOutdoorMap(def) {
  const rows = def.rows;
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const m = new TileMap(w, h, def.tileset || 6, undefined, def.weather === 'snow');   // 눈 오는 맵은 눈 색 타일셋
  const ch = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : (rows[y][x] || '.');
  const isC = (c, set) => c !== null && set.includes(c);
  const edgeSame = (x, y, set) => { const c = ch(x, y); return c === null ? true : set.includes(c); };
  const GRASS = T(0, 1);
  const grassVar = (x, y) => { const r = hash2(x, y); return r < 0.86 ? GRASS : T(0, 2 + Math.floor((r - 0.86) / 0.035) % 4); };

  // 나무(2칸 폭) 짝 맞추기: 맵 좌표의 짝/홀이 아니라 가로로 이어진 T 덩어리 단위로 2칸씩 짝지음
  //  - 오른쪽 맵 끝에 붙은 덩어리는 오른쪽 끝부터 짝지음 → 테두리 숲 열이 위아래 줄과 항상 맞음
  //  - 그 외에는 왼쪽부터 짝지음 (왼쪽 테두리 숲도 위아래와 맞음)
  //  - 폭이 홀수라 1칸이 남으면 반쪽 나무 대신 1칸짜리 좁은 나무('n')를 안쪽 끝에 둠
  const treeCol = rows.map(() => new Array(w).fill(null)); // 0=왼쪽 반, 1=오른쪽 반, 'n'=좁은 나무
  const treePair = rows.map(() => new Array(w).fill(0));   // 몇 번째 나무인지 (중간 줄 무늬 교차용)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w;) {
      if (ch(x, y) !== 'T') { x++; continue; }
      let e = x;
      while (e + 1 < w && ch(e + 1, y) === 'T') e++;
      const len = e - x + 1, odd = len % 2 === 1;
      const fromRight = e === w - 1 && x !== 0;
      for (let i = 0; i < len; i++) {
        const cx = x + i;
        // 오른쪽부터 짝지을 때는 남는 칸이 맨 왼쪽(안쪽), 왼쪽부터면 맨 오른쪽(안쪽)
        if (odd && (fromRight ? i === 0 : i === len - 1)) { treeCol[y][cx] = 'n'; continue; }
        const k = fromRight ? (odd ? i - 1 : i) : i;
        treeCol[y][cx] = k % 2;
        // 중간 줄 무늬는 맵 기준 나무 번호로 (테두리 열끼리 무늬가 이어지게)
        treePair[y][cx] = Math.floor((cx - (k % 2)) / 2);
      }
      x = e + 1;
    }
  }
  // 홀로 선 나무 그림(trees.png, 32x48 · 무료 에셋)으로 그릴 칸 (x + y * w)
  //   - 폭 1칸 나무('n')와, 맵 위쪽 끝에 닿지 않은 나무 덩어리 전부 (테스터 제보 "나무가 깨져요", "윗부분이 잘려요")
  const propCells = new Set();
  const mapKey = typeof MAPS !== 'undefined' ? Object.keys(MAPS).find(k => MAPS[k] === def) : null;
  const tone = TREE_PALETTE[mapKey], allProps = tone !== undefined;   // 색 있는 지역은 모든 나무를 그림으로
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const col = treeCol[y][x];
    if (col === 'n' || allProps) { propCells.add(x + y * w); continue; }
    if (col !== 0 && col !== 1) continue;
    let t = y, b = y;
    while (t > 0 && isC(ch(x, t - 1), 'T')) t--;
    while (b < h - 1 && isC(ch(x, b + 1), 'T')) b++;
    // 맵 위쪽 끝에 붙은 숲(밑동이 보여 자연스러움)만 타일셋 나무로 둠. 나머지는 모두 나무 그림:
    //   맵 안쪽 덩어리는 맨 윗줄 조각에 '위 나무 그림자'가 잘린 채 남고,
    //   맵 아래쪽 테두리는 나무 윗부분만 한 줄로 늘어서 잘려 보였음 (테스터 제보)
    if (t === 0) continue;
    const px = x + (col === 0 ? 1 : -1);
    let pt = y; while (pt > 0 && isC(ch(px, pt - 1), 'T')) pt--;
    if (pt === 0) continue;   // 짝 칸이 위쪽 끝 숲이면 둘 다 타일 그대로 (반쪽 나무가 남지 않게)
    propCells.add(x + y * w); propCells.add(px + y * w);
  }
  // 세로로 이어진 T 칸 수 (좁은 나무 높이 고르기용)
  // 좁은 나무('n') 칸끼리만 세로로 이어 셈 (옆 큰 나무 칸까지 세면 높이가 틀어져 나무가 잘려 보임)
  const treeHeightAt = (x, y) => {
    let top = y, bot = y;
    while (top > 0 && treeCol[top - 1][x] === 'n') top--;
    while (bot < h - 1 && treeCol[bot + 1][x] === 'n') bot++;
    return { top, bot, len: bot - top + 1 };
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = ch(x, y);
    const N = (dx, dy, set) => edgeSame(x + dx, y + dy, set);
    switch (c) {
      case ',': m.set(x, y, 0, def.grassTile ? T(def.grassTile[0], def.grassTile[1]) : T(0, 6)); break; // 풀숲
      case 'y': case 'g': case 'w': {
        const r = c === 'y' ? 19 : c === 'g' ? 26 : 33;
        m.set(x, y, 0, terrainSetTile(r, N(0, -1, c), N(0, 1, c), N(-1, 0, c), N(1, 0, c), N(-1, -1, c), N(1, -1, c), N(-1, 1, c), N(1, 1, c)));
        break;
      }
      case '=': case '-': {
        const set = c === '=' ? '=' : '-'; const r = c === '=' ? 12 : 33;
        m.set(x, y, 0, terrainSetTile(r, N(0, -1, set), N(0, 1, set), N(-1, 0, set), N(1, 0, set), N(-1, -1, set), N(1, -1, set), N(-1, 1, set), N(1, 1, set)));
        break;
      }
      case '~': {
        m.set(x, y, 0, 48 + autotilePattern((dx, dy) => edgeSame(x + dx, y + dy, '~')));
        break;
      }
      case 'f': m.set(x, y, 0, GRASS); m.set(x, y, 1, 48 * 5); break; // 꽃(애니메이션)
      case 'T': {
        m.set(x, y, 0, GRASS);
        if (propCells.has(x + y * w)) {
          // 초록 지역: 원래 타일 나무와 가장 비슷한 밝은 초록(0열 3행) 하나. 색 지역: 그 색의 가운데 밝기(2행) 하나
          m.props.push({ x, y, c: allProps ? tone : 0, r: 2 });
          m.solid.add(x + y * w);
          break;
        }
        const up = isC(ch(x, y - 1), 'T') || ch(x, y - 1) === null;
        const down = isC(ch(x, y + 1), 'T') || ch(x, y + 1) === null;
        const col = treeCol[y][x];
        let tile;
        if (col === 'n') {
          // 1칸 폭 좁은 나무 (Outside 타일셋 실제 그림 위치)
          //  - 높이 1칸: 덤불(59행 3열)
          //  - 높이 2칸: 작은 나무 한 그루(62~63행 6열: 윗부분/밑동)
          //  - 높이 3칸 이상: 세로로 이어지는 나무 줄(60행 7열=꼭대기, 61·62행 7열=반복 몸통, 63행 7열=밑동)
          //  (예전에는 59행 7열(빈 칸)·58~60행 6열 몸통 반복을 써서 나무가 잘리거나 1.5그루처럼 보였음)
          const v = treeHeightAt(x, y);
          if (v.len === 1) tile = T(59, 3);
          else if (v.len === 2) tile = y === v.top ? T(62, 6) : T(63, 6);
          else if (y === v.top) tile = T(60, 7);
          else if (y === v.bot) tile = T(63, 7);
          else tile = T(61 + ((y - v.top - 1) % 2), 7);
          // 원래 나무 칸이었으므로 그림과 상관없이 막음
          m.solid.add(x + y * w);
        } else if (!down) tile = T(54, col);
        else if (!up) tile = T(52, 2 + col);
        else tile = T(52 + (((treePair[y][x] + y) % 2) + 2) % 2, col);
        m.set(x, y, 1, tile);
        break;
      }
      case 'b': m.set(x, y, 0, GRASS); m.set(x, y, 1, T(59, 3)); break; // 작은 덤불
      case 'R': m.set(x, y, 0, GRASS); m.set(x, y, 1, T(118, 1)); break; // 바위
      case 'p': m.set(x, y, 0, GRASS); m.set(x, y, 1, T(119, 4)); break; // 꽃덤불
      case 's': m.set(x, y, 0, def.signGround === '-' ? T(34, 2) : GRASS); m.set(x, y, 1, T(119, 1)); break; // 표지판
      default: m.set(x, y, 0, grassVar(x, y));
    }
    // 바닥 지형 위에 놓인 오브젝트는 바닥 지형을 깔아준다
    if (def.ground && def.ground !== '.' && 'TbRpsf'.includes(c)) {
      const base = def.ground, r = base === 'y' ? 19 : base === 'g' ? 26 : 33;
      m.set(x, y, 0, T(r + 1, 2));
    }
  }
  // 스탬프 배치
  for (const st of def.stamps || []) {
    const s = STAMPS[st[0]]; const ox = st[1], oy = st[2];
    if (s.ts) {   // 다른 타일셋 조각(동굴 입구 등): 따로 그리고, 문 칸 말고는 막음
      for (let dy = 0; dy < s.h; dy++) for (let dx = 0; dx < s.w; dx++) {
        m.xtiles.push({ x: ox + dx, y: oy + dy, ts: s.ts, id: T(s.r + dy, s.c + dx) });
        if (!(s.door && dx === s.door[0] && dy === s.door[1])) m.solid.add(ox + dx + (oy + dy) * w);
      }
      continue;
    }
    for (let dy = 0; dy < s.h; dy++) for (let dx = 0; dx < s.w; dx++) {
      const id = T(s.r + dy, s.c + dx);
      const z = m.get(ox + dx, oy + dy, 1) ? 2 : 1;
      m.set(ox + dx, oy + dy, z, id);
    }
  }
  m.props.sort((p, q) => p.y - q.y);   // 뒤(위쪽) 나무부터 그려 앞 나무가 덮게
  return m;
}

// ------------------------------------------------------------
// 동굴 맵 빌더: ASCII 레이아웃 → Caves 타일셋(22) 실내 템플릿 {ts, w, h, data, exit}
//   만든 결과를 window.INTERIORS 에 넣으면 집·체육관처럼 buildInteriorMap 으로 불러짐 (통행은 타일셋 설정 그대로)
//   '#' 암벽  '.' 바닥  ',' 밝은 바닥(얼음 동굴은 빙판)  '~' 물  'c' 수정  'r' 바위  'p' 자갈(지나감)  'o' 큰 바위
//   'X' 출구(맨 아랫줄, 밟으면 밖으로)
// ------------------------------------------------------------
const CAVE_THEMES = {
  // 갈색 바위 동굴: 암벽 24~26행 0~2열 9칸 세트, 밝은 바닥 27~29행 1~3열, 물 = 오토타일 2(Land2)
  rock: { wall: [24, 0], patch: [27, 1], floor: [[24, 3], [24, 4], [25, 3], [26, 3]], water: 2,
    c: [[11, 0]], r: [[11, 3]], p: [[11, 2]], o: [[27, 6], [27, 7], [28, 6], [28, 7]] },
  // 얼음 동굴: 암벽 97~99행 0~2열, 빙판 87~89행 3~5열, 물 = 오토타일 3(Cavewater)
  //   'c' 는 2칸 높이 얼음 수정(99행 6열 + 윗칸 98행 6열), 'o' 는 얼음 바위 1칸
  ice: { wall: [97, 0], patch: [87, 3], floor: [[92, 3], [92, 4], [93, 3], [93, 4], [88, 6], [88, 7], [89, 6], [89, 7]], water: 3,
    c: [[99, 6, 98, 6]], r: [[103, 6], [103, 5]], p: [[103, 7]], o: [[101, 7]] },
};
function makeCaveTemplate(rows, theme) {
  const th = CAVE_THEMES[theme] || CAVE_THEMES.rock;
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const ch = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? '#' : (rows[y][x] || '#');
  const L = [0, 1, 2].map(() => new Array(w * h).fill(0));
  const put = (x, y, z, id) => { if (x >= 0 && y >= 0 && x < w && y < h) L[z][x + y * w] = id; };
  // 9칸 세트 고르기 (위·아래·왼·오른쪽이 같은 종류인지). 1칸 두께는 위 테두리 / 왼쪽 열로
  const nine = (r, c, x, y, set) => {
    const S = (dx, dy) => set.includes(ch(x + dx, y + dy));
    const n = S(0, -1), s = S(0, 1), we = S(-1, 0), e = S(1, 0);
    const row = !n ? r : (!s ? r + 2 : r + 1);
    // 폭 1칸 벽은 왼쪽 테두리 열로 (가운데 열 타일은 통행 가능이라 벽 속을 걸어 들어가게 됨)
    const col = (!we && !e) ? c : (!we ? c : (!e ? c + 2 : c + 1));
    return T(row, col);
  };
  let exit = null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = ch(x, y);
    const f = th.floor[Math.floor(hash2(x * 3 + 7, y * 5 + 1) * th.floor.length)];
    // 모든 칸에 바닥을 먼저 깔고 벽·빙판·물은 한 층 위에 (테두리 그림의 투명한 귀퉁이가 검게 비지 않게)
    put(x, y, 0, T(f[0], f[1]));
    if (k === '#') { put(x, y, 1, nine(th.wall[0], th.wall[1], x, y, '#')); continue; }
    if (k === ',') put(x, y, 1, nine(th.patch[0], th.patch[1], x, y, ','));
    else if (k === '~') put(x, y, 1, th.water * 48 + autotilePattern((dx, dy) => ch(x + dx, y + dy) === '~'));
    else if (k === 'X') exit = [x, y];
    else if ('crpo'.includes(k)) {
      const v = th[k][Math.floor(hash2(x, y) * th[k].length)];
      if (k === 'o' && th.o.length === 4) {   // 2x2 큰 바위: 'o' 는 왼쪽 위 칸
        th.o.forEach((t, i) => put(x + (i % 2), y + (i >> 1), 1, T(t[0], t[1])));
      } else {
        put(x, y, 1, T(v[0], v[1]));
        if (v.length === 4) put(x, y - 1, 2, T(v[2], v[3]));   // 윗칸에 걸치는 부분 (캐릭터 위에 그림)   // 윗칸에 걸치는 부분 (캐릭터 위에 그림)
      }
    }
  }
  return { ts: 22, w, h, data: [].concat(L[0], L[1], L[2]), exit };
}

function buildInteriorMap(key) {
  const d = window.INTERIORS[key];
  const n = d.w * d.h;
  const layers = [0, 1, 2].map(z => d.data.slice(z * n, (z + 1) * n));
  return new TileMap(d.w, d.h, d.ts, layers);
}
