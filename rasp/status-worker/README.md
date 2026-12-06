# domang 바깥 감시자 (Cloudflare Worker)

라즈베리파이 안의 모니터는 서버가 통째로 죽으면 같이 멈춥니다.
이 Worker는 Cloudflare 서버에서 1분마다 `https://domang.org/health` 를 불러 보고,
2분 연속 응답이 없으면 텔레그램으로 알리고, 다시 살아나면 멈춘 시간과 함께 알립니다.

## 올리는 방법 (대시보드, 처음 한 번)

1. Cloudflare 대시보드 → **Workers & Pages** → **Create** → **Create Worker** → 이름 `domang-watch` → Deploy
2. **Edit code** 에서 기본 코드를 지우고 `worker.js` 내용을 붙여 넣고 Deploy
3. **Storage & Databases → KV** → Create namespace `domang-watch-state`
4. Worker → **Settings → Bindings** → Add → KV namespace, 변수 이름 `STATE`, 방금 만든 namespace 선택
5. Worker → **Settings → Variables and Secrets** → Add (종류 Secret)
   - `TELEGRAM_TOKEN` : 텔레그램 봇 토큰
   - `TELEGRAM_CHAT_ID` : 알림 받을 채팅 ID
6. Worker → **Settings → Trigger Events** → Add → Cron Triggers → `* * * * *` (1분마다)
7. Worker 주소(`https://domang-watch.<계정>.workers.dev`)를 브라우저로 열면 지금 감시 상태가 JSON으로 보입니다.

무료 플랜으로 충분합니다 (하루 1,440번 실행, KV 쓰기는 상태가 바뀔 때만).
