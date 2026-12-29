// ============================================================
// AsteraRaid.cs - 포켓몬스터 아스테라 시즌 2 "함께 레이드" (모든 회원이 같은 보스를 나눠 깎음)
//   * 주 번호: 2024-01-01(월) 0시 한국 시각부터 지난 주 수. 게임(game/s2/raid.js s2Week)과 같은 계산
//     보스가 누구인지는 게임이 주 번호로 정함 (서버는 깎은 양만 셈)
//   * 한 판에 깎은 비율 pct(1~100)를 보냄 → 주마다 회원별로 더함. 모두 합쳐 Goal 을 채우면 참여자 보상 1번
//   * 막는 것: 비회원, 범위를 벗어난 값, 45초 안에 다시 보내기, 한 주 40판 넘게 보내기, 한 사람이 한 주 200 넘게 쌓기, 보상 두 번 받기
//     shortcut: 깎은 양은 게임이 보낸 값을 믿음 (전투를 서버가 다시 계산하지 않음). 한 판 100·주 40판 상한으로 피해를 줄임
// Program.cs 에서 app.MapAsteraRaid() 한 줄로 등록 (세션이 필요해서 UseSession 뒤)
// ============================================================
using MetaSearch.Services;

namespace MetaSearch;

public static class AsteraRaid
{
    public const int Goal = 600;           // 모두 합쳐 채울 양 (게임 RAID_GOAL 과 같아야 함). 100 = 보스 한 번 쓰러뜨림
    public const int MaxDmgPerWeek = 200;  // 회원 한 명이 한 주에 쌓을 수 있는 양 (게임 RAID_MY_CAP 과 같아야 함). 한 사람이 혼자 목표를 다 채우지 못하게 함
    const int MaxHitsPerWeek = 40;         // 회원 한 명이 한 주에 보낼 수 있는 판 수
    static readonly DateTime Epoch = new(2024, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    // 이번 주 번호 (한국 시각 기준)
    static int Week() => (int)Math.Floor((DateTime.UtcNow.AddHours(9) - Epoch).TotalDays / 7);

    public record HitBody(int pct);

    public static void MapAsteraRaid(this WebApplication app)
    {
        var db = app.Services.GetRequiredService<DbService>();
        try
        {
            using var conn = db.OpenConnection();
            Dapper.SqlMapper.Execute(conn, @"
                CREATE TABLE IF NOT EXISTS astera_raid (
                    week INT NOT NULL, userid VARCHAR(50) NOT NULL,
                    dmg INT NOT NULL DEFAULT 0, hits INT NOT NULL DEFAULT 0,
                    last_at TIMESTAMP NOT NULL DEFAULT NOW(), claimed BOOLEAN NOT NULL DEFAULT FALSE,
                    PRIMARY KEY (week, userid));");
        }
        catch (Exception ex) { Console.Error.WriteLine("[AsteraRaid] 테이블 만들기 실패: " + ex.Message); }

        // 이번 주 현황: 모두 합친 양·참여자 수·내 기록 (비회원은 me = null)
        app.MapGet("/api/astera/raid", (HttpContext ctx) =>
        {
            ctx.Response.Headers.CacheControl = "no-store";
            using var conn = db.OpenConnection();
            return Results.Json(State(conn, Week(), ctx.Session.GetString("UserID")));
        });

        // 한 판 결과 보내기
        app.MapPost("/api/astera/raid/hit", (HitBody body, HttpContext ctx) =>
        {
            string? uid = ctx.Session.GetString("UserID");
            if (uid == null) return Results.Unauthorized();
            if (body.pct < 1 || body.pct > 100) return Results.BadRequest();
            int week = Week();
            using var conn = db.OpenConnection();
            // 이미 목표를 채운 주에는 더 받지 않음 (보상만 받으면 됨)
            var now = State(conn, week, uid);
            if (now.total >= Goal) return Results.Json(now);
            // 넣기/더하기를 한 문장으로: 45초가 안 지났거나, 판 수를 넘었거나, 이번 주 내 몫(200)을 다 채웠으면 0줄 바뀜 → 거절
            //   마지막 판은 몫을 넘는 만큼 잘라서 더함 (LEAST)
            int n = Dapper.SqlMapper.Execute(conn, @"
                INSERT INTO astera_raid (week, userid, dmg, hits, last_at) VALUES (@week, @uid, LEAST(@pct, @cap), 1, NOW())
                ON CONFLICT (week, userid) DO UPDATE SET dmg = LEAST(astera_raid.dmg + EXCLUDED.dmg, @cap), hits = astera_raid.hits + 1, last_at = NOW()
                WHERE astera_raid.last_at < NOW() - INTERVAL '45 seconds' AND astera_raid.hits < @max AND astera_raid.dmg < @cap",
                new { week, uid, pct = body.pct, max = MaxHitsPerWeek, cap = MaxDmgPerWeek });
            if (n == 0)
            {
                return Results.Json(new { error = now.me != null && now.me.dmg >= MaxDmgPerWeek
                    ? "이번 주에 내가 깎을 수 있는 만큼(" + MaxDmgPerWeek + ")은 다 깎았다!\n나머지는 다른 트레이너들에게 맡기자."
                    : now.me != null && now.me.hits >= MaxHitsPerWeek
                    ? "이번 주에는 더 도전할 수 없다. (한 주 " + MaxHitsPerWeek + "판까지)"
                    : "포켓몬들이 숨을 고르고 있다... 잠시 후 다시 도전하자. (45초)" }, statusCode: 429);
            }
            return Results.Json(State(conn, week, uid));
        });

        // 보상 받기: 목표를 채운 주 + 참여한 회원 + 아직 안 받음 → 받음으로 바꾼 줄이 1이면 성공
        app.MapPost("/api/astera/raid/claim", (HttpContext ctx) =>
        {
            string? uid = ctx.Session.GetString("UserID");
            if (uid == null) return Results.Unauthorized();
            int week = Week();
            using var conn = db.OpenConnection();
            if (State(conn, week, uid).total < Goal) return Results.Json(new { ok = false, error = "아직 모두의 목표를 채우지 못했다." });
            int n = Dapper.SqlMapper.Execute(conn,
                "UPDATE astera_raid SET claimed = TRUE WHERE week = @week AND userid = @uid AND dmg > 0 AND claimed = FALSE", new { week, uid });
            return Results.Json(n == 1 ? new { ok = true, error = (string?)null } : new { ok = false, error = (string?)"이미 받았거나 이번 주에 참여하지 않았다." });
        });
    }

    public record Me(int dmg, int hits, bool claimed);
    public record RaidState(int week, int goal, long total, long players, Me? me);

    static RaidState State(System.Data.IDbConnection conn, int week, string? uid)
    {
        var sum = Dapper.SqlMapper.QueryFirst(conn,
            "SELECT COALESCE(SUM(dmg), 0) AS total, COUNT(*) AS players FROM astera_raid WHERE week = @week", new { week });
        Me? me = null;
        if (uid != null)
            me = Dapper.SqlMapper.QueryFirstOrDefault<Me>(conn,
                "SELECT dmg, hits, claimed FROM astera_raid WHERE week = @week AND userid = @uid", new { week, uid })
                ?? new Me(0, 0, false);
        return new RaidState(week, Goal, (long)sum.total, (long)sum.players, me);
    }
}
