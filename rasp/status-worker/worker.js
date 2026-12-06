// ============================================================
// domang 바깥 감시자 (Cloudflare Worker, 1분마다 실행)
//   라즈베리파이 안의 모니터는 서버가 통째로 죽으면 같이 멈춤 → 밖에서 https://domang.org/health 를 불러 봄
//   - 2번 연속(2분) 실패하면 텔레그램 "서버 응답 없음" 한 번
//   - 다시 성공하면 "복구됨, 몇 분 멈췄음" 한 번
//   상태(연속 실패 수, 멈춘 시각, 알림 보냈는지)는 KV 에 저장 — 상태가 바뀔 때만 씀 (무료 한도: 쓰기 하루 1,000번)
//   필요한 설정 (Cloudflare 대시보드 → Workers → 이 Worker → Settings):
//     - 비밀값 TELEGRAM_TOKEN, TELEGRAM_CHAT_ID
//     - KV 바인딩 이름 STATE
//     - Cron Trigger "* * * * *"
// ============================================================

const TARGET = 'https://domang.org/health';
const FAIL_THRESHOLD = 2;    // 연속 실패 몇 번이면 장애로 볼지 (배포 재시작 1분은 무시)
const TIMEOUT_MS = 10000;    // 10초 안에 응답 없으면 실패

export default {
  // 1분마다 Cloudflare 가 부름
  async scheduled(event, env, ctx) {
    ctx.waitUntil(check(env));
  },
  // 브라우저로 Worker 주소를 열면 지금 감시 상태를 보여 줌 (확인용, 비밀값은 안 보임)
  async fetch(request, env) {
    const s = await loadState(env);
    return Response.json({ target: TARGET, ...s });
  },
};

async function check(env) {
  const ok = await probe();
  const s = await loadState(env);
  const now = Date.now();

  if (ok) {
    // 장애 알림을 보냈던 상태에서 살아났으면 복구 알림
    if (s.alerted) {
      const mins = Math.max(1, Math.round((now - s.downSince) / 60000));
      await telegram(env, `✅ <b>domang.org</b> 다시 응답함 (밖에서 본 중단 약 ${mins}분)\nhttps://domang.org/status`);
    }
    // 실패 기록이 있었을 때만 KV 를 씀 (평소엔 쓰지 않음)
    if (s.fails > 0 || s.alerted) await saveState(env, { fails: 0, downSince: 0, alerted: false });
    return;
  }

  // 이미 장애 알림을 보낸 뒤면 아무것도 쓰지 않음 (긴 장애 동안 매분 KV 쓰기로 무료 한도를 넘지 않게)
  if (s.alerted) return;
  const next = { fails: s.fails + 1, downSince: s.downSince || now, alerted: false };
  if (next.fails >= FAIL_THRESHOLD && !s.alerted) {
    await telegram(env, `🚨 <b>domang.org</b> 밖에서 응답 없음 (${next.fails}분 연속)\n서버·터널·전원을 확인하세요.`);
    next.alerted = true;
  }
  await saveState(env, next);
}

// /health 가 200 이고 {"ok":true} 면 정상
// 실패하면 이유(응답 코드·본문 앞부분·오류)를 로그에 남김 → 대시보드 Observability 에서 원인 확인
async function probe() {
  try {
    const r = await fetch(TARGET, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'domang-status-monitor/1.0 (cloudflare-worker)' },
      cf: { cacheTTL: 0 },   // 캐시된 응답이면 죽어도 200 이 나오므로 캐시 안 씀
    });
    const text = await r.text();
    if (r.status !== 200) { console.log('health 실패: HTTP ' + r.status + ' ' + text.slice(0, 200)); return false; }
    let ok = false;
    try { ok = JSON.parse(text).ok === true; } catch { /* JSON 이 아니면 (보안 확인 페이지 등) 실패 */ }
    if (!ok) console.log('health 실패: 200 이지만 내용이 다름 ' + text.slice(0, 200));
    return ok;
  } catch (e) {
    console.log('health 실패: ' + (e && e.message));
    return false;
  }
}

async function loadState(env) {
  const v = await env.STATE.get('state', 'json');
  return v || { fails: 0, downSince: 0, alerted: false };
}

async function saveState(env, s) {
  await env.STATE.put('state', JSON.stringify(s));
}

async function telegram(env, html) {
  if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: html, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
  } catch { /* 텔레그램이 안 되면 다음 분에 상태가 바뀔 때 다시 시도하지 않음 — 감시 자체는 계속 */ }
}
