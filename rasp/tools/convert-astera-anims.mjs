// ============================================================
// convert-astera-anims.mjs - 원본(Another Red) 기술 연출 데이터를 게임이 읽는 JSON 으로 변환
//   입력: <에셋>/Data/PkmnAnimations.rxdata, move2anim.dat (Ruby Marshal 4.8)
//   출력: <에셋>/Data/anim/index.json (기술·공통 연출 → 번호) + <번호>.json (연출 하나씩, 필요할 때만 받음)
//   변환 결과는 원본 에셋 폴더에만 두고 저장소에는 올리지 않음 (서버의 에셋 폴더로 따로 복사)
//   사용: node rasp/tools/convert-astera-anims.mjs [에셋 폴더]
// ============================================================
import fs from 'fs';
import path from 'path';

// Ruby Marshal 4.8 최소 해석기 (PBAnimations·move2anim 용)
export function load(buf) {
  let p = 2; const syms = [], objs = [];
  const byte = () => buf[p++];
  const int = () => {
    let c = (byte() << 24) >> 24;
    if (c === 0) return 0;
    if (c >= 5) return c - 5; if (c <= -5) return c + 5;
    let n = 0;
    if (c > 0) { for (let i = 0; i < c; i++) n |= byte() << (8 * i); return n >>> 0; }
    c = -c; for (let i = 0; i < c; i++) n |= byte() << (8 * i); n |= -1 << (8 * c); return n;
  };
  const bytes = () => { const n = int(); const s = buf.slice(p, p + n); p += n; return s; };
  const r = () => {
    const t = String.fromCharCode(byte());
    switch (t) {
      case '0': return null; case 'T': return true; case 'F': return false;
      case 'i': return int();
      case ':': { const s = bytes().toString('latin1'); syms.push(s); return s; }
      case ';': return syms[int()];
      case '@': return objs[int()];
      case '"': { const o = { str: bytes().toString('utf8') }; objs.push(o); return o.str; }
      case 'I': { const v = r(); const n = int(); const iv = {}; for (let i = 0; i < n; i++) { const k = r(); iv[k] = r(); }
        if (v && typeof v === 'object' && v.__class) Object.assign(v.ivars, iv); return v; }
      case '[': { const a = []; objs.push(a); const n = int(); for (let i = 0; i < n; i++) a.push(r()); return a; }
      case '{': { const h = {}; objs.push(h); const n = int(); for (let i = 0; i < n; i++) { const k = r(); h[k] = r(); } return h; }
      case 'f': { const s = bytes().toString(); const o = parseFloat(s); objs.push(o); return o; }
      case 'l': { byte(); const n = int(); let v = 0; for (let i = 0; i < n * 2; i++) v += byte() * 2 ** (8 * i); objs.push(v); return v; }
      case 'o': { const o = { __class: r(), ivars: {} }; objs.push(o); const n = int(); for (let i = 0; i < n; i++) { const k = r(); o.ivars[k] = r(); } return o; }
      case 'C': { const cls = r(); const v = r(); return { __class: cls, base: v, ivars: {} }; }
      case 'u': { const cls = r(); return { __class: cls, data: bytes() }; }
      case 'e': { r(); return r(); }
      default: throw new Error('type ' + t + ' at ' + (p - 1));
    }
  };
  return r();
}


// Ruby Color(4개 double: r,g,b,a) → [r,g,b,a] 정수
const color = c => {
  if (!c || !c.data) return null;
  const b = Buffer.from(c.data), v = [0, 1, 2, 3].map(i => Math.round(b.readDoubleLE(i * 8)));
  return v[3] > 0 ? v : null;
};
const iv = (o, k) => o && o.ivars ? o.ivars['@' + k] : undefined;
const noExt = s => (s || '').replace(/\.(png|jpg|jpeg|bmp)$/i, '');

// 장면 칸(cel) 한 개 → [칸번호, x, y, 가로%, 세로%, 각도, 좌우반전, 합성, 보임, 그림번호, 불투명도, 우선순위, 기준, 색(r,g,b,a)|0, 톤(r,g,b,회색)|0]
//   원본 칸 배열 번호: X0 Y1 ZOOMX2 ANGLE3 MIRROR4 BLEND5 VISIBLE6 PATTERN7 OPACITY8 ZOOMY11 COLOR12-15 TONE16-19 PRIORITY25 FOCUS26
function cel(c, i) {
  const col = c[15] ? [c[12], c[13], c[14], c[15]] : 0;
  const tone = (c[16] || c[17] || c[18] || c[19]) ? [c[16], c[17], c[18], c[19]] : 0;
  return [i, c[0], c[1], c[2] ?? 100, c[11] ?? c[2] ?? 100, c[3] || 0, c[4] ? 1 : 0, c[5] || 0, c[6] ? 1 : 0, c[7], c[8] ?? 255, c[25] ?? 1, c[26] ?? 1, col, tone];
}

function convert(a) {
  const frames = (iv(a, 'array') || []).map(fr => (fr || []).map((c, i) => c ? cel(c, i) : null)
    .filter(c => c && (c[0] < 2 || c[8])));                 // 안 보이는 그림 칸은 뺌 (0·1번 = 사용자·대상 포켓몬은 늘 남김)
  // 시점 효과: [장면, 종류(0 효과음·1 배경·2 배경 이동·3 덮개·4 덮개 이동), 이름, 음량, 음높이, 번쩍임 범위, 번쩍임 색, 번쩍임 길이, x, y, 불투명도, 색, 길이]
  const tm = (iv(a, 'timing') || []).map(t => {
    const v = t.ivars;
    const cr = v['@colorAlpha'] != null ? [v['@colorRed'] || 0, v['@colorGreen'] || 0, v['@colorBlue'] || 0, v['@colorAlpha']] : null;
    return [v['@frame'], v['@timingType'], noExt(v['@name']) || (v['@name'] || ''), v['@volume'] ?? 100, v['@pitch'] ?? 100,
      v['@flashScope'] || 0, color(v['@flashColor']), v['@flashDuration'] || 0,
      v['@bgX'] ?? null, v['@bgY'] ?? null, v['@opacity'] ?? null, cr, v['@duration'] || 0];
  });
  // 효과음 이름은 확장자를 남김 (Anim 폴더에 wav·ogg·mp3 가 섞여 있음)
  (iv(a, 'timing') || []).forEach((t, k) => { if (tm[k][1] === 0) tm[k][2] = t.ivars['@name'] || ''; });
  return { g: noExt(iv(a, 'graphic')), h: iv(a, 'hue') || 0, fr: frames, tm };
}

const root = process.argv[2] || 'C:/2026/meta/pokemon/game/art';
const D = path.join(root, 'Data'), out = path.join(D, 'anim');
const all = load(fs.readFileSync(path.join(D, 'PkmnAnimations.rxdata'))).ivars['@array'];
const [mv, opp] = load(fs.readFileSync(path.join(D, 'move2anim.dat')));
fs.mkdirSync(out, { recursive: true });
const used = new Set(), index = { moves: {}, common: {} };
for (const id of new Set([...Object.keys(mv), ...Object.keys(opp)])) { index.moves[id] = [mv[id] ?? -1, opp[id] ?? -1]; used.add(mv[id]); used.add(opp[id]); }
all.forEach((a, i) => { const n = iv(a, 'name') || ''; if (n.startsWith('Common:')) { index.common[n.slice(7)] = i; used.add(i); } });
let bytes = 0, n = 0;
for (const i of used) {
  if (i == null || i < 0 || !all[i]) continue;
  const s = JSON.stringify(convert(all[i]));
  fs.writeFileSync(path.join(out, i + '.json'), s); bytes += s.length; n++;
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index));
console.log('[연출] 기술 ' + Object.keys(index.moves).length + '개 · 공통 ' + Object.keys(index.common).length + '개 · 파일 ' + n + '개 · ' + Math.round(bytes / 1024) + 'KB');
