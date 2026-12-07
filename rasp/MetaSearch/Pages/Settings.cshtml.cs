using Dapper;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace MetaSearch.Pages;

/// <summary>
/// Meta Search 설정 — 테마·언어, 검색 통계, 엔진 점수, 검색 기록 관리.
/// 계정 항목(닉네임·이메일·비밀번호·소셜 연결·탈퇴)은 domang 계정 설정(/account, AccountModel)으로 옮김.
/// AJAX 핸들러: deleteHistory, resetScores, toggleDark, setLang.
/// </summary>
public class SettingsModel : PageModel
{
    private readonly Services.DbService _db;
    private readonly Services.MemberDao _memberDao;
    private readonly Services.SearchDao _searchDao;
    public readonly Services.Lang Lang;

    public SettingsModel(Services.DbService db, Services.MemberDao memberDao,
        Services.SearchDao searchDao, Services.Lang lang)
    {
        _db = db; _memberDao = memberDao; _searchDao = searchDao; Lang = lang;
    }

    // 뷰 데이터
    public bool IsDark { get; set; }
    public string CurrentLang { get; set; } = "ko";
    public int TotalSearches { get; set; }
    public string TopKeyword { get; set; } = "-";
    public double GooglePct { get; set; }
    public double NaverPct { get; set; }
    public double DaumPct { get; set; }
    public double BravePct { get; set; }
    public List<dynamic> RecentSearches { get; set; } = new();
    public List<dynamic> MyPosts { get; set; } = new();

    /// <summary>설정 페이지 로드</summary>
    public IActionResult OnGet(string? handler = null)
    {
        // AJAX 핸들러 분기
        if (handler != null) return HandleAjax(handler);

        string? uid = HttpContext.Session.GetString("UserID");
        if (uid == null) return Redirect("/metasearch");

        // 사용자 기본 정보
        using var conn = _db.OpenConnection();
        // PostgreSQL 소문자로 컬럼 명시 (대소문자 혼용 방지)
        var user = conn.QueryFirstOrDefault(
            "SELECT darkmode, language FROM members WHERE userid=@uid",
            new { uid });
        if (user != null)
        {
            IsDark = user.darkmode is bool b ? b : false;
            CurrentLang = ((string)(user.language ?? "ko")).Trim();
        }

        // 검색 통계
        TotalSearches = _searchDao.GetTotalSearchCount(uid);
        TopKeyword = _searchDao.GetTopKeyword(uid);

        // 엔진 점수 비율 (4엔진)
        var (g, n, d, bv) = _memberDao.GetEngineScores(uid);
        double total = g + n + d + bv;
        if (total > 0)
        {
            GooglePct = g / total * 100;
            NaverPct = n / total * 100;
            DaumPct = d / total * 100;
            BravePct = bv / total * 100;
        }
        else
        {
            GooglePct = NaverPct = DaumPct = BravePct = 25.0;
        }

        // 최근 검색어
        RecentSearches = _searchDao.GetRecentSearches(uid, 10).ToList();

        // 내 게시글
        MyPosts = _memberDao.GetMyPosts(uid, 5).ToList();

        return Page();
    }

    /// <summary>AJAX 요청 분기 처리</summary>
    private IActionResult HandleAjax(string handler)
    {
        string? uid = HttpContext.Session.GetString("UserID");
        if (uid == null) return new JsonResult(new { result = "unauthorized" });

        switch (handler)
        {
            case "DeleteHistory":
                return OnDeleteHistory(uid);
            case "ResetScores":
                return OnResetScores(uid);
            case "ToggleDark":
                return OnToggleDark(uid);
            case "SetLang":
                return OnSetLang(uid);
            default:
                return new JsonResult(new { result = "unknown" });
        }
    }

    /// <summary>기간별 검색 기록 삭제</summary>
    private IActionResult OnDeleteHistory(string uid)
    {
        string period = Request.Query["period"].ToString();
        _searchDao.DeleteSearchHistoryByPeriod(uid, period);
        return new JsonResult(new { result = "ok" });
    }

    /// <summary>엔진 점수 초기화</summary>
    private IActionResult OnResetScores(string uid)
    {
        _memberDao.ResetEngineScores(uid);
        return new JsonResult(new { result = "ok" });
    }

    /// <summary>다크모드 토글</summary>
    private IActionResult OnToggleDark(string uid)
    {
        bool current = HttpContext.Session.GetString("IsDark") == "True";
        bool newVal = !current;
        string lang = HttpContext.Session.GetString("Lang") ?? "ko";

        _memberDao.UpdateSettings(uid, newVal, lang);
        HttpContext.Session.SetString("IsDark", newVal.ToString());

        // 쿠키 동기화 (보안 옵션 포함)
        Response.Cookies.Append("DarkMode", newVal ? "1" : "0",
            new CookieOptions { Expires = DateTimeOffset.Now.AddDays(30), Secure = true, SameSite = SameSiteMode.Lax });

        return new JsonResult(new { result = "ok", isDark = newVal });
    }

    /// <summary>언어 변경</summary>
    private IActionResult OnSetLang(string uid)
    {
        string lang = Request.Query["lang"].ToString();
        if (lang != "ko" && lang != "en") lang = "ko";

        bool dm = HttpContext.Session.GetString("IsDark") == "True";
        _memberDao.UpdateSettings(uid, dm, lang);
        HttpContext.Session.SetString("Lang", lang);

        Response.Cookies.Append("Language", lang,
            new CookieOptions { Expires = DateTimeOffset.Now.AddDays(30), Secure = true, SameSite = SameSiteMode.Lax });

        return new JsonResult(new { result = "ok" });
    }
}
