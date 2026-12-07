// ============================================================
// XrayService.cs - SiteXray 점검 요청 처리
//   주소 정리 → 같은 주소 10분 캐시 → 회수 제한 → 동시 점검 2개까지 → 점검(XrayScanner) → AI 판단 1번 → 저장(30일)
//   결과는 /xray/{id} 공유 주소로 다시 볼 수 있음
//   개인정보: 회원 아이디는 그대로 두지 않고, 서버가 켜질 때마다 새로 만드는 비밀 키로 섞은 값만 저장 (회수 제한용, 하루 뒤 지움)
// ============================================================
using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;

namespace MetaSearch.Services;

/// <summary>AI 가 본 항목 하나: Verdict = real(고쳐야 함) / maybe(상황에 따라) / fine(이 사이트에선 문제 아님)</summary>
public record XrayAiNote(string Id, string Verdict, string Note);
/// <summary>AI 판단 전체 (실패하면 저장하지 않고 화면에서 빠짐)</summary>
public record XrayAi(string Summary, List<XrayAiNote> Notes);
/// <summary>저장된 점검 한 건</summary>
public record XrayStored(string Id, DateTime CreatedUtc, XrayReport Report, XrayAi Ai);

public class XrayService
{
    public const int PerHour = 5;          // 한 회원이 한 시간에 새로 점검할 수 있는 횟수
    const int AttemptsPerHour = 15;        // 실패까지 포함한 시도 횟수 (막힌 주소를 계속 던지는 것 방지)

    private readonly DbService _db;
    private readonly ClaudeApi _ai;
    private readonly ILogger<XrayService> _log;
    private readonly XrayScanner _scanner = new();
    private static readonly SemaphoreSlim Gate = new(2);                       // 라즈베리파이 보호: 동시에 2개만 점검
    private static readonly byte[] IpKey = RandomNumberGenerator.GetBytes(32);  // 재시작하면 바뀜 → 저장된 값으로 IP 를 되찾을 수 없음
    private readonly ConcurrentDictionary<string, ConcurrentQueue<DateTime>> _attempts = new();
    private bool _ready;
    private DateTime _lastClean = DateTime.MinValue;

    public XrayService(DbService db, ClaudeApi ai, ILogger<XrayService> log)
    {
        _db = db; _ai = ai; _log = log;
        XrayGuard.SelfCheck();   // 내부 주소 차단 규칙이 깨져 있으면 여기서 멈춤
    }

    void Ensure(System.Data.IDbConnection c)
    {
        if (_ready) return;
        c.Execute(@"CREATE TABLE IF NOT EXISTS xray_scans (
                        id text PRIMARY KEY, url text NOT NULL, host text NOT NULL,
                        created timestamptz NOT NULL DEFAULT now(), ip_hash text,
                        report jsonb NOT NULL, ai jsonb);
                    CREATE INDEX IF NOT EXISTS xray_scans_url_created ON xray_scans (url, created);
                    CREATE INDEX IF NOT EXISTS xray_scans_created ON xray_scans (created);");
        _ready = true;
    }

    // 한 시간에 한 번: 30일 지난 결과 삭제, 하루 지난 IP 섞은 값 지움
    void Clean(System.Data.IDbConnection c)
    {
        if (DateTime.UtcNow - _lastClean < TimeSpan.FromHours(1)) return;
        _lastClean = DateTime.UtcNow;
        // 메모리의 시도 기록도 정리: 마지막 시도가 한 시간 넘은 사람은 지움 (안 지우면 방문자 수만큼 계속 쌓임)
        foreach (var kv in _attempts)
            if (!kv.Value.Any(t => DateTime.UtcNow - t < TimeSpan.FromHours(1))) _attempts.TryRemove(kv.Key, out _);
        c.Execute("DELETE FROM xray_scans WHERE created < now() - interval '30 days'");
        c.Execute("UPDATE xray_scans SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created < now() - interval '1 day'");
    }

    static string Hash(string v) => Convert.ToHexString(HMACSHA256.HashData(IpKey, Encoding.UTF8.GetBytes(v ?? ""))).ToLowerInvariant()[..32];

    // 공유 주소용 번호: 헷갈리는 글자(0 o 1 l i)를 뺀 8자리
    static string NewId()
    {
        const string abc = "abcdefghjkmnpqrstuvwxyz23456789";
        var b = RandomNumberGenerator.GetBytes(8);
        return new string(b.Select(x => abc[x % abc.Length]).ToArray());
    }

    static readonly Regex IdRx = new("^[a-z2-9]{8}$");

    /// <summary>저장된 결과 읽기. 없거나 이상한 번호면 null</summary>
    public XrayStored Get(string id)
    {
        if (id == null || !IdRx.IsMatch(id)) return null;
        using var c = _db.OpenConnection();
        Ensure(c);
        var row = c.QueryFirstOrDefault("SELECT created, report::text AS report, ai::text AS ai FROM xray_scans WHERE id = @id", new { id });
        if (row == null) return null;
        var rep = JsonSerializer.Deserialize<XrayReport>((string)row.report);
        var ai = row.ai == null ? null : JsonSerializer.Deserialize<XrayAi>((string)row.ai);
        return new XrayStored(id, DateTime.SpecifyKind(((DateTime)row.created).ToUniversalTime(), DateTimeKind.Utc), rep, ai);
    }

    /// <summary>점검하고 결과 번호를 돌려줌. 사용자에게 보일 실패는 XrayException</summary>
    public async Task<string> ScanAsync(string input, string who, bool fresh, CancellationToken ct)
    {
        string ih = Hash(who);   // who = 회수 제한 기준 (회원 아이디)
        // 시도 횟수 (실패 포함) — 메모리에만, 한 시간 지난 기록은 버림
        var q = _attempts.GetOrAdd(ih, _ => new ConcurrentQueue<DateTime>());
        while (q.TryPeek(out var t) && DateTime.UtcNow - t > TimeSpan.FromHours(1)) q.TryDequeue(out _);
        if (q.Count >= AttemptsPerHour) throw new XrayException("점검 요청이 너무 많습니다. 잠시 뒤 다시 해 주세요.");
        q.Enqueue(DateTime.UtcNow);

        var uri = XrayScanner.Normalize(input);
        string url = uri.ToString();

        using (var c = _db.OpenConnection())
        {
            Ensure(c); Clean(c);
            // 같은 주소를 10분 안에 누가 점검했으면 그 결과를 그대로 보여 줌 (대상 사이트·이 서버 부담 줄임)
            // 단, '다시 점검'(fresh)은 고친 결과를 보려는 것이라 캐시를 쓰지 않음 (대신 한 시간 횟수에 들어감)
            var cached = fresh ? null : c.ExecuteScalar<string>("SELECT id FROM xray_scans WHERE url = @url AND created > now() - interval '10 minutes' ORDER BY created DESC LIMIT 1", new { url });
            if (cached != null) return cached;
            int n = c.ExecuteScalar<int>("SELECT count(*) FROM xray_scans WHERE ip_hash = @ih AND created > now() - interval '1 hour'", new { ih });
            if (n >= PerHour) throw new XrayException($"한 시간에 {PerHour}곳까지 새로 점검할 수 있습니다. 잠시 뒤 다시 해 주세요.");
        }

        if (!await Gate.WaitAsync(TimeSpan.FromSeconds(20), ct)) throw new XrayException("지금 점검이 몰려 있습니다. 잠시 뒤 다시 해 주세요.");
        XrayReport rep;
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(45));   // 점검 전체 시간 상한
            try { rep = await _scanner.ScanAsync(uri, cts.Token); }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new XrayException("사이트가 너무 늦게 응답해 점검을 마치지 못했습니다."); }
            catch (Exception e) when (XrayGuard.Find(e) is { } xe) { throw xe; }
        }
        finally { Gate.Release(); }

        var ai = await ExplainAsync(rep);
        string id = NewId();
        using (var c = _db.OpenConnection())
            c.Execute("INSERT INTO xray_scans (id, url, host, ip_hash, report, ai) VALUES (@id, @url, @host, @ih, CAST(@rep AS jsonb), CAST(@ai AS jsonb))",
                new { id, url, host = uri.Host, ih, rep = JsonSerializer.Serialize(rep), ai = ai == null ? null : JsonSerializer.Serialize(ai) });
        return id;
    }

    // ── AI 판단: 점검 한 번에 한 번만 부름. 규칙 결과는 바꾸지 않고 '진짜 문제인지' 의견과 요약만 붙임 ──
    async Task<XrayAi> ExplainAsync(XrayReport rep)
    {
        var fails = rep.Checks.Where(c => !c.Ok).ToList();
        if (fails.Count == 0) return null;
        string system =
            "너는 웹사이트 보안·검색 노출·속도·접근성 점검 결과를 검토하는 전문가다. " +
            "규칙 기반 점검기가 찾은 문제 목록을 받는다. 사이트를 직접 볼 수 없으니 주어진 주소와 근거만으로 판단한다. " +
            "각 문제가 이 사이트에서 실제로 고칠 가치가 있는지 판정하라: real(고쳐야 함), maybe(사이트 성격에 따라 다름), fine(이 사이트에서는 문제가 아님, 예: 로그인 화면의 noindex, 화면 설정용 쿠키의 HttpOnly 없음). " +
            "확실하지 않으면 maybe 로 하고, 없는 사실을 지어내지 마라. 쉬운 한국어로, 전문 용어는 풀어서 쓴다. " +
            "출력은 JSON 하나만, 다른 글 없이: {\"summary\":\"이 사이트에서 가장 먼저 할 일을 포함한 2~3문장\",\"notes\":[{\"id\":\"항목 id\",\"verdict\":\"real|maybe|fine\",\"note\":\"이 사이트에 맞춘 한 문장\"}]}";
        var sb = new StringBuilder();
        sb.AppendLine($"점검한 주소: {rep.Url}");
        sb.AppendLine($"최종 주소: {rep.FinalUrl} (HTTP {rep.Status})");
        sb.AppendLine($"통과한 항목 {rep.Checks.Count(c => c.Ok)}개. 문제 항목 (id | 중요도 | 항목 | 근거):");
        foreach (var f in fails) sb.AppendLine($"{f.Id} | {f.Level} | {f.Title} | {f.Evidence}");
        try
        {
            // 무료 API 가 늦으면 기다리지 않음 (점검 결과는 AI 없이도 보여 줌)
            var call = _ai.AskAsync(system, sb.ToString(), 1500);
            if (await Task.WhenAny(call, Task.Delay(TimeSpan.FromSeconds(25))) != call) return null;
            return ParseAi(await call, fails.Select(f => f.Id).ToHashSet());
        }
        catch (Exception e) { _log.LogWarning("SiteXray AI 판단 실패: {m}", e.Message); return null; }
    }

    /// <summary>AI 답에서 JSON 만 꺼내 검사 (모르는 항목 id·이상한 판정은 버리고, 글 길이 제한)</summary>
    internal static XrayAi ParseAi(string text, HashSet<string> ids)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        int a = text.IndexOf('{'), b = text.LastIndexOf('}');
        if (a < 0 || b <= a) return null;
        try
        {
            using var doc = JsonDocument.Parse(text[a..(b + 1)]);
            var root = doc.RootElement;
            string summary = root.TryGetProperty("summary", out var s) && s.ValueKind == JsonValueKind.String ? s.GetString().Trim() : "";
            var notes = new List<XrayAiNote>();
            if (root.TryGetProperty("notes", out var arr) && arr.ValueKind == JsonValueKind.Array)
                foreach (var n in arr.EnumerateArray())
                {
                    string id = n.TryGetProperty("id", out var x) ? x.GetString() : null;
                    string v = n.TryGetProperty("verdict", out var y) ? y.GetString() : null;
                    string note = n.TryGetProperty("note", out var z) ? z.GetString() : "";
                    if (id == null || !ids.Contains(id) || v is not ("real" or "maybe" or "fine") || notes.Any(o => o.Id == id)) continue;
                    notes.Add(new XrayAiNote(id, v, Clip(note, 200)));
                }
            if (summary == "" && notes.Count == 0) return null;
            return new XrayAi(Clip(summary, 500), notes);
        }
        catch { return null; }
    }

    static string Clip(string s, int n) { s = (s ?? "").Trim(); return s.Length <= n ? s : s[..n] + "…"; }
}
