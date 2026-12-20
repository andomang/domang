using System.Collections.Concurrent;
using MetaSearch.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace MetaSearch.Pages;

/// <summary>
/// 문의하기 (/contact): 양식 내용을 site_contacts 표에 남기고 운영자 텔레그램으로 알림.
///   * 같은 IP 는 10분에 3번까지, 숨김 칸(Website)이 채워져 있으면 자동 등록으로 보고 조용히 버림
///   * 입력은 길이만 제한하고 그대로 저장, 텔레그램으로 보낼 때는 HTML 이스케이프
/// </summary>
public class ContactModel : PageModel
{
    private readonly DbService _db;
    private readonly VisitorNotifier _tg;
    public ContactModel(DbService db, VisitorNotifier tg) { _db = db; _tg = tg; }

    [BindProperty] public string Kind { get; set; } = "bug";
    [BindProperty] public string? Reply { get; set; }
    [BindProperty] public string? Message { get; set; }
    [BindProperty] public string? Website { get; set; }   // 숨김 칸 (사람은 비워 둠)
    public bool Sent { get; private set; }
    public string? Error { get; private set; }

    static readonly string[] Kinds = { "bug", "idea", "biz", "etc" };
    static readonly Dictionary<string, string> KindName = new() { ["bug"] = "버그 제보", ["idea"] = "기능 제안", ["biz"] = "제휴·광고", ["etc"] = "기타" };
    // IP별 최근 보낸 시각 (10분에 3번)
    static readonly ConcurrentDictionary<string, List<DateTime>> _recent = new();
    static bool _tableReady;

    public void OnGet() { }

    public async Task<IActionResult> OnPostAsync()
    {
        if (!string.IsNullOrEmpty(Website)) { Sent = true; return Page(); }   // 자동 등록: 성공처럼 보이고 저장 안 함
        if (!Kinds.Contains(Kind)) Kind = "etc";
        string msg = (Message ?? "").Trim(), reply = (Reply ?? "").Trim();
        if (msg.Length < 10 || msg.Length > 2000) { Error = "내용은 10자 이상 2000자 이하로 적어 주세요."; return Page(); }
        if (reply.Length > 120) { Error = "연락처는 120자 이하로 적어 주세요."; return Page(); }

        string ip = HttpContext.Request.Headers["CF-Connecting-IP"].FirstOrDefault() ?? HttpContext.Connection.RemoteIpAddress?.ToString() ?? "";
        var now = DateTime.UtcNow;
        var list = _recent.GetOrAdd(ip, _ => new List<DateTime>());
        lock (list)
        {
            list.RemoveAll(t => now - t > TimeSpan.FromMinutes(10));
            if (list.Count >= 3) { Error = "잠시 뒤에 다시 보내 주세요. (10분에 3번까지)"; return Page(); }
            list.Add(now);
        }

        string? uid = HttpContext.Session.GetString("UserID");
        using (var conn = _db.OpenConnection())
        {
            if (!_tableReady)
            {
                Dapper.SqlMapper.Execute(conn, @"CREATE TABLE IF NOT EXISTS site_contacts (
                    id SERIAL PRIMARY KEY, kind VARCHAR(8) NOT NULL, reply VARCHAR(120), message TEXT NOT NULL,
                    userid VARCHAR(50), ip VARCHAR(64), created_at TIMESTAMP NOT NULL DEFAULT NOW())");
                _tableReady = true;
            }
            Dapper.SqlMapper.Execute(conn, "INSERT INTO site_contacts (kind, reply, message, userid, ip) VALUES (@Kind, @reply, @msg, @uid, @ip)",
                new { Kind, reply = reply.Length > 0 ? reply : null, msg, uid, ip });
        }
        static string E(string s) => System.Net.WebUtility.HtmlEncode(s);
        _ = _tg.SendAsync($"📮 <b>새 문의 ({KindName[Kind]})</b>\n{E(msg.Length > 600 ? msg[..600] + "…" : msg)}\n\n답장: {E(reply.Length > 0 ? reply : "없음")}{(uid != null ? "\n회원: " + E(uid) : "")}");
        Sent = true;
        return Page();
    }
}
