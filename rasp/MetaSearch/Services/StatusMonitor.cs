using System.Text.Json;
using Dapper;

namespace MetaSearch.Services;

/// <summary>
/// 서버 상태 모니터 (domang.org/status 의 데이터 원천)
///   1분마다 ① 서비스별 응답(정상 여부·응답 시간) ② DB 연결 ③ 라즈베리파이 상태(CPU·메모리·온도·디스크·HDD·저전압)를 재서
///   status_samples 테이블에 한 줄씩 쌓고, 문제가 생기거나 풀리면 텔레그램으로 알림.
///   이 모니터는 앱 안에서 돌기 때문에 앱·서버가 통째로 죽으면 같이 멈춤
///     → 기록이 비는 분은 '중단'으로 계산하고, 통째로 죽는 경우는 밖(Cloudflare Worker)에서 /health 로 감시
/// </summary>
public class StatusMonitor : BackgroundService
{
    // 앱이 듣는 주소 (Program.cs 마지막 app.Run 과 같아야 함). 터널을 거치지 않고 앱 자체를 잼
    private const string SelfBase = "http://127.0.0.1:5000";

    /// <summary>재는 서비스 목록: 키(저장용) · 화면 이름 · 주소. 키를 바꾸면 예전 기록과 이어지지 않으니 바꾸지 말 것</summary>
    public static readonly (string Key, string Name, string Path)[] Services =
    {
        ("home",  "포트폴리오 홈",   "/"),
        ("meta",  "Meta Search",    "/metasearch"),
        ("drive", "Cloud Drive",    "/drive"),
        ("game",  "포켓몬스터 아스테라", "/pokemon"),
        ("notes", "개발 노트",       "/notes"),
    };
    // DB 는 주소가 없어 따로 잼 (키 "db")
    public const string DbKey = "db", DbName = "데이터베이스";

    // 알림 기준: 연속 2번(2분) 실패해야 장애로 봄 — 배포 재시작·순간 지연으로 알림이 울리지 않게
    private const int FailThreshold = 2;
    private const double TempAlert = 75, DiskAlert = 90;   // 온도(℃)·디스크 사용률(%) 경고선

    private readonly DbService _db;
    private readonly VisitorNotifier _tg;
    private readonly IHttpClientFactory _http;
    private readonly ILogger<StatusMonitor> _log;

    // 서비스별 연속 실패 횟수와 장애 시작 시각 (알림 중복 방지용, 앱 재시작하면 초기화됨)
    private readonly Dictionary<string, int> _fails = new();
    private readonly Dictionary<string, DateTime> _downSince = new();
    // 서버 경고(HDD·온도·저전압·디스크)가 지금 켜져 있는지
    private readonly HashSet<string> _warnOn = new();
    // CPU 사용률 계산용 직전 /proc/stat 값
    private long _prevIdle = -1, _prevTotal = -1;

    public StatusMonitor(DbService db, VisitorNotifier tg, IHttpClientFactory http, ILogger<StatusMonitor> log)
    { _db = db; _tg = tg; _http = http; _log = log; }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        // 테이블 준비 — DB 가 늦게 뜰 수 있어 몇 번 재시도
        for (int i = 0; i < 10 && !stop.IsCancellationRequested; i++)
        {
            try { EnsureSchema(); break; }
            catch (Exception e) { _log.LogWarning("상태 테이블 준비 실패 ({n}): {m}", i + 1, e.Message); await Task.Delay(5000, stop); }
        }
        ReadCpu(out _prevIdle, out _prevTotal);   // 첫 측정의 CPU 기준점

        while (!stop.IsCancellationRequested)
        {
            // 매 분 0초에 맞춰 잼 → 기록 시각이 분 단위로 딱 떨어져 '빈 분' 계산이 쉬움
            var now = DateTime.UtcNow;
            var next = new DateTime(now.Year, now.Month, now.Day, now.Hour, now.Minute, 0, DateTimeKind.Utc).AddMinutes(1);
            try { await Task.Delay(next - now, stop); } catch (TaskCanceledException) { break; }
            try { await SampleOnce(next); }
            catch (Exception e) { _log.LogWarning("상태 측정 실패: {m}", e.Message); }
        }
    }

    /// <summary>테이블 만들기. services 는 {"home":{"ok":true,"ms":12}, ...} 형태의 JSON</summary>
    private void EnsureSchema()
    {
        using var c = _db.OpenConnection();
        c.Execute(@"CREATE TABLE IF NOT EXISTS status_samples (
            ts          timestamptz PRIMARY KEY,
            services    jsonb NOT NULL,
            cpu         real, mem real, temp real,
            disk_root   real, disk_hdd real,
            hdd_mounted boolean, undervolt boolean)");
    }

    /// <summary>한 번 재고 저장하고 알림 판단</summary>
    private async Task SampleOnce(DateTime ts)
    {
        // ① 서비스들은 동시에 재서 1분 안에 끝나게 (각각 최대 10초)
        var checks = await Task.WhenAll(Services.Select(s => CheckHttp(s.Path)));
        var result = new Dictionary<string, object>();
        for (int i = 0; i < Services.Length; i++) result[Services[i].Key] = new { ok = checks[i].ok, ms = checks[i].ms };
        // ② DB
        var db = CheckDb();
        result[DbKey] = new { ok = db.ok, ms = db.ms };

        // ③ 서버 상태 (리눅스 파일에서 읽음. Windows 개발 PC 에서는 null)
        double? cpu = null;
        if (ReadCpu(out var idle, out var total) && _prevTotal >= 0 && total > _prevTotal)
            cpu = Math.Round(100.0 * (1 - (double)(idle - _prevIdle) / (total - _prevTotal)), 1);
        if (total > 0) { _prevIdle = idle; _prevTotal = total; }
        var mem = ReadMem();
        var temp = ReadTemp();
        var hddMounted = IsMounted("/mnt/hdd");
        var diskRoot = DiskUse("/");
        var diskHdd = hddMounted == true ? DiskUse("/mnt/hdd") : null;
        var undervolt = ReadUndervolt();

        // 저장 — DB 가 죽었으면 저장도 실패하지만 알림은 아래에서 계속 보냄
        try
        {
            using var c = _db.OpenConnection();
            c.Execute(@"INSERT INTO status_samples (ts, services, cpu, mem, temp, disk_root, disk_hdd, hdd_mounted, undervolt)
                        VALUES (@ts, CAST(@svc AS jsonb), @cpu, @mem, @temp, @dr, @dh, @hm, @uv) ON CONFLICT (ts) DO NOTHING",
                new { ts, svc = JsonSerializer.Serialize(result), cpu, mem, temp, dr = diskRoot, dh = diskHdd, hm = hddMounted, uv = undervolt });
            // 한 시간에 한 번, 90일 지난 기록 삭제
            // shortcut: 90일 넘은 기록은 요약 없이 지움 — 장기 가동률(1년)이 필요해지면 하루 요약 테이블을 따로 둘 것
            if (ts.Minute == 0) c.Execute("DELETE FROM status_samples WHERE ts < now() - interval '91 days'");
        }
        catch (Exception e) { _log.LogWarning("상태 저장 실패: {m}", e.Message); }

        // 알림 판단: 서비스·DB
        var names = Services.ToDictionary(s => s.Key, s => s.Name);
        names[DbKey] = DbName;
        for (int i = 0; i < Services.Length; i++) await Judge(Services[i].Key, names[Services[i].Key], checks[i].ok, ts);
        await Judge(DbKey, DbName, db.ok, ts);

        // 알림 판단: 서버 경고 (켜질 때 한 번, 꺼질 때 한 번)
        await Warn("hdd", hddMounted == false, "💽 회원 드라이브용 HDD 연결이 끊겼습니다", "💽 HDD 다시 연결됨");
        await Warn("temp", temp >= TempAlert, $"🌡 CPU 온도 높음: {temp:0.0}℃", "🌡 온도 정상으로 돌아옴");
        await Warn("volt", undervolt == true, "⚡ 전원 전압 부족 감지 (어댑터·케이블 확인)", "⚡ 전압 정상으로 돌아옴");
        await Warn("disk", diskRoot >= DiskAlert || diskHdd >= DiskAlert, $"🗄 디스크 거의 참 (SSD {diskRoot:0}% · HDD {diskHdd:0}%)", "🗄 디스크 여유 회복");
    }

    /// <summary>서비스 장애 판단: 연속 실패가 기준을 넘으면 장애 알림 한 번, 다시 성공하면 복구 알림(멈춘 시간 포함)</summary>
    private async Task Judge(string key, string name, bool ok, DateTime ts)
    {
        if (ok)
        {
            _fails[key] = 0;
            if (_downSince.Remove(key, out var since))
                await _tg.SendAsync($"✅ <b>{name}</b> 복구됨 (약 {Math.Max(1, (int)Math.Round((ts - since).TotalMinutes))}분 동안 응답 없음)\nhttps://domang.org/status");
            return;
        }
        _fails[key] = _fails.GetValueOrDefault(key) + 1;
        if (_fails[key] == FailThreshold)
        {
            _downSince[key] = ts.AddMinutes(-(FailThreshold - 1));   // 첫 실패 시각부터 계산
            await _tg.SendAsync($"🚨 <b>{name}</b> 응답 없음 ({FailThreshold}분 연속)\nhttps://domang.org/status");
        }
    }

    /// <summary>서버 경고: 상태가 바뀔 때만 알림</summary>
    private async Task Warn(string key, bool on, string onMsg, string offMsg)
    {
        if (on && _warnOn.Add(key)) await _tg.SendAsync(onMsg);
        else if (!on && _warnOn.Remove(key)) await _tg.SendAsync(offMsg);
    }

    /// <summary>주소 하나를 열어 보고 (정상 여부, 응답 시간 ms). 4xx·5xx·10초 초과면 실패</summary>
    private async Task<(bool ok, int ms)> CheckHttp(string path)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        try
        {
            var c = _http.CreateClient();
            c.Timeout = TimeSpan.FromSeconds(10);
            // 'monitor' 가 들어간 이름이라 방문자 알림에서 로봇으로 빠짐
            using var req = new HttpRequestMessage(HttpMethod.Get, SelfBase + path);
            req.Headers.UserAgent.ParseAdd("domang-status-monitor/1.0");
            using var r = await c.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
            return ((int)r.StatusCode < 400, (int)sw.ElapsedMilliseconds);
        }
        catch { return (false, (int)sw.ElapsedMilliseconds); }
    }

    /// <summary>DB 에 아주 가벼운 질의 하나</summary>
    private (bool ok, int ms) CheckDb()
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        try { using var c = _db.OpenConnection(); c.ExecuteScalar<int>("SELECT 1"); return (true, (int)sw.ElapsedMilliseconds); }
        catch { return (false, (int)sw.ElapsedMilliseconds); }
    }

    // ── 라즈베리파이 상태 읽기 (파일이 없으면 null) ────────────────────────────

    /// <summary>/proc/stat 첫 줄: CPU 가 쉰 시간(idle+iowait)과 전체 시간 누적값</summary>
    private static bool ReadCpu(out long idle, out long total)
    {
        idle = total = 0;
        try
        {
            var p = File.ReadLines("/proc/stat").First().Split(' ', StringSplitOptions.RemoveEmptyEntries).Skip(1).Select(long.Parse).ToArray();
            idle = p[3] + p[4]; total = p.Sum();
            return true;
        }
        catch { return false; }
    }

    /// <summary>메모리 사용률(%) = 1 - 쓸 수 있는 양 / 전체</summary>
    private static double? ReadMem()
    {
        try
        {
            long tot = 0, avail = 0;
            foreach (var l in File.ReadLines("/proc/meminfo"))
            {
                if (l.StartsWith("MemTotal:")) tot = long.Parse(l.Split(' ', StringSplitOptions.RemoveEmptyEntries)[1]);
                else if (l.StartsWith("MemAvailable:")) avail = long.Parse(l.Split(' ', StringSplitOptions.RemoveEmptyEntries)[1]);
            }
            return tot > 0 ? Math.Round(100.0 * (1 - (double)avail / tot), 1) : null;
        }
        catch { return null; }
    }

    /// <summary>CPU 온도(℃): 커널이 1000배 값으로 줌</summary>
    private static double? ReadTemp()
    {
        try { return Math.Round(long.Parse(File.ReadAllText("/sys/class/thermal/thermal_zone0/temp").Trim()) / 1000.0, 1); }
        catch { return null; }
    }

    /// <summary>그 경로에 디스크가 붙어 있는지 (/proc/mounts 에 있으면 붙은 것)</summary>
    private static bool? IsMounted(string path)
    {
        try { return File.ReadLines("/proc/mounts").Any(l => l.Split(' ').ElementAtOrDefault(1) == path); }
        catch { return null; }
    }

    /// <summary>디스크 사용률(%)</summary>
    private static double? DiskUse(string path)
    {
        try { var d = new DriveInfo(path); return d.TotalSize > 0 ? Math.Round(100.0 * (1 - (double)d.AvailableFreeSpace / d.TotalSize), 1) : null; }
        catch { return null; }
    }

    /// <summary>라즈베리파이 저전압 경고: hwmon 중 이름이 rpi_volt 인 장치의 in0_lcrit_alarm (1 = 지금 전압 부족)</summary>
    private static bool? ReadUndervolt()
    {
        try
        {
            foreach (var dir in Directory.GetDirectories("/sys/class/hwmon"))
                if (File.ReadAllText(Path.Combine(dir, "name")).Trim() == "rpi_volt")
                    return File.ReadAllText(Path.Combine(dir, "in0_lcrit_alarm")).Trim() == "1";
        }
        catch { }
        return null;
    }

    // ── 상태 페이지용 조회 (1분 캐시: 페이지를 여러 명이 열어도 집계는 1분에 한 번) ──

    private StatusReport _cache;
    private DateTime _cacheAt;
    private readonly object _cacheLock = new();

    /// <summary>지금 상태 + 90일 일별 가동률. DB 가 죽었으면 null</summary>
    public StatusReport GetReport()
    {
        lock (_cacheLock)
        {
            if (_cache != null && DateTime.UtcNow - _cacheAt < TimeSpan.FromSeconds(60)) return _cache;
            try { _cache = BuildReport(); _cacheAt = DateTime.UtcNow; }
            catch (Exception e) { _log.LogWarning("상태 집계 실패: {m}", e.Message); }
            return _cache;
        }
    }

    private StatusReport BuildReport()
    {
        using var c = _db.OpenConnection();
        var kst = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "Korea Standard Time" : "Asia/Seoul");
        var nowUtc = DateTime.UtcNow;
        var todayKst = TimeZoneInfo.ConvertTimeFromUtc(nowUtc, kst).Date;

        // 측정 시작 시각 (그 전 날짜는 '기록 없음'으로 표시, 중단으로 치지 않음)
        var first = c.ExecuteScalar<DateTime?>("SELECT min(ts) FROM status_samples");
        var last = c.QueryFirstOrDefault("SELECT ts, services::text AS svc, cpu, mem, temp, disk_root, disk_hdd, hdd_mounted, undervolt FROM status_samples ORDER BY ts DESC LIMIT 1");

        // 날짜(KST)·서비스별: 기록 수, 정상 수, 평균 응답 시간
        var rows = c.Query<(DateTime day, string key, long ok, double? ms)>(@"
            SELECT (ts AT TIME ZONE 'Asia/Seoul')::date AS day, s.key,
                   count(*) FILTER (WHERE (s.value->>'ok')::boolean) AS ok,
                   (avg((s.value->>'ms')::int) FILTER (WHERE (s.value->>'ok')::boolean))::float8 AS ms
            FROM status_samples, jsonb_each(services) s
            WHERE ts >= now() - interval '90 days'
            GROUP BY 1, 2").ToList();

        // 하루에 '있어야 할' 측정 수: 보통 1440분, 측정 시작한 날과 오늘은 그 안의 분만
        DateTime? firstKst = first.HasValue ? TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(first.Value.ToUniversalTime(), DateTimeKind.Utc), kst) : null;
        var nowKst = TimeZoneInfo.ConvertTimeFromUtc(nowUtc, kst);
        int Expected(DateTime day)
        {
            if (firstKst == null || day < firstKst.Value.Date) return 0;
            var start = day == firstKst.Value.Date ? firstKst.Value : day;
            var end = day == todayKst ? nowKst : day.AddDays(1);
            return Math.Max(0, (int)Math.Floor((end - start).TotalMinutes));
        }

        var keys = Services.Select(s => (s.Key, s.Name)).Append((DbKey, DbName)).ToList();
        var latest = last == null ? null : JsonSerializer.Deserialize<Dictionary<string, JsonElement>>((string)last.svc);
        DateTime? lastTs = last == null ? null : DateTime.SpecifyKind(((DateTime)last.ts).ToUniversalTime(), DateTimeKind.Utc);
        bool stale = lastTs == null || nowUtc - lastTs.Value > TimeSpan.FromMinutes(3);   // 3분 넘게 기록이 없으면 측정이 멈춘 것

        var list = new List<ServiceStatus>();
        foreach (var (key, name) in keys)
        {
            var days = new List<DayStatus>();
            long okSum = 0, expSum = 0;
            for (int d = 89; d >= 0; d--)
            {
                var day = todayKst.AddDays(-d);
                var exp = Expected(day);
                var r = rows.FirstOrDefault(x => x.day == day && x.key == key);
                // 정상 수가 예상보다 많을 수 있음(분 경계·재시작) → 100% 로 자름
                double? up = exp == 0 ? null : Math.Min(1.0, (double)r.ok / exp);
                days.Add(new DayStatus(day, up, r.ms == null ? null : (int)Math.Round(r.ms.Value)));
                if (exp > 0) { okSum += Math.Min(r.ok, exp); expSum += exp; }
            }
            bool? nowOk = null; int? nowMs = null;
            if (!stale && latest != null && latest.TryGetValue(key, out var v))
            { nowOk = v.GetProperty("ok").GetBoolean(); nowMs = v.GetProperty("ms").GetInt32(); }
            list.Add(new ServiceStatus(key, name, nowOk, nowMs, expSum == 0 ? null : (double)okSum / expSum, days));
        }

        ServerStatus server = last == null ? null : new ServerStatus(
            (double?)(float?)last.cpu, (double?)(float?)last.mem, (double?)(float?)last.temp,
            (double?)(float?)last.disk_root, (double?)(float?)last.disk_hdd, (bool?)last.hdd_mounted, (bool?)last.undervolt);

        return new StatusReport(nowUtc, lastTs, stale, firstKst?.Date, list, server);
    }
}

// ── 상태 페이지에 넘기는 값 ────────────────────────────────────────────────
public record DayStatus(DateTime Day, double? Uptime, int? AvgMs);   // Uptime null = 그날은 측정 전
public record ServiceStatus(string Key, string Name, bool? Ok, int? Ms, double? Uptime90, List<DayStatus> Days);   // Ok null = 측정 멈춤
public record ServerStatus(double? Cpu, double? Mem, double? Temp, double? DiskRoot, double? DiskHdd, bool? HddMounted, bool? Undervolt);
public record StatusReport(DateTime GeneratedUtc, DateTime? LastSampleUtc, bool Stale, DateTime? Since, List<ServiceStatus> Services, ServerStatus Server);
