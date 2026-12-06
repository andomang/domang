# 서버 상태 (server-status)

라즈베리파이 한 대에서 도는 domang.org의 서비스 여섯 곳을 1분마다 점검해 기록하고 공개하는 모니터링입니다. 2분 연속 응답이 없으면 텔레그램으로 알립니다.

**[지금 상태 보기](https://domang.org/status)** · [소개 페이지](https://domang.org/statusindex)

## 기능

- 1분마다(매분 정각) 포트폴리오 홈·Meta Search·Cloud Drive·게임·개발 노트·데이터베이스의 응답 여부와 응답 시간을 기록
- 라즈베리파이 CPU·메모리 사용률, CPU 온도, SSD·HDD 사용량, HDD 연결, 전원 전압 부족도 함께 기록
- 최근 90일 가동률: 기록이 없는 분은 중단으로 셈 (서버가 꺼진 시간이 가동률에서 빠지지 않게)
- 알림: 2분 연속 실패하면 텔레그램, 복구되면 멈춘 시간과 함께 다시 알림. 온도·디스크·전압 경고는 상태가 바뀔 때만
- 두 겹 감시: 서버 안의 점검 작업 + 서버 밖 Cloudflare Workers (서버가 통째로 멈춰도 알 수 있게)

## 파일

| 파일 | 내용 |
|---|---|
| `MetaSearch/Services/StatusMonitor.cs` | 1분마다 점검·기록·알림, 90일 집계 (ASP.NET Core BackgroundService) |
| `MetaSearch/Pages/Status.cshtml` | 공개 상태 페이지 (/status) |
| `MetaSearch/Pages/StatusIndex.cshtml` | 소개 페이지 (/statusindex) |
| `status-worker/worker.js` | 서버 밖 감시자 (Cloudflare Workers, Cron 1분) — 설정 방법은 `status-worker/README.md` |

이 저장소는 domang.org 서버(ASP.NET Core 8) 중 상태 점검 부분만 옮긴 것이라 단독으로는 빌드되지 않습니다. 텔레그램 전송(`VisitorNotifier`)과 확인 주소(`/health`)는 전체 서버 [andomang/domang](https://github.com/andomang/domang) 에 있습니다.
