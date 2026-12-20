using Microsoft.AspNetCore.DataProtection;

namespace MetaSearch.Services;

/// <summary>
/// 로그인 유지 쿠키 (UserID). 아이디를 서명해서 넣고, 세션이 끊겨도 이 쿠키로 다시 로그인시킴.
///   * 사이트 로그인 화면(Login.cshtml.cs)·_Layout.cshtml 과 같은 서명 이름("AutoLogin")을 써서 서로 호환
///   * 게임 로그인·가입·카카오/네이버 로그인도 이 쿠키를 만들고, 게임은 /api/pokemon/me 에서 복원
///     (예전엔 사이트 로그인 화면에서만 만들고 사이트 페이지에서만 복원해서, 게임은 1시간 지나면 매번 다시 로그인해야 했음)
/// </summary>
public static class AutoLogin
{
    const string Purpose = "AutoLogin";
    const int Days = 30;

    static IDataProtector Protector(HttpContext ctx) =>
        ctx.RequestServices.GetRequiredService<IDataProtectionProvider>().CreateProtector(Purpose);

    /// <summary>로그인 성공 시 쿠키 발급 (30일, HTTPS·HttpOnly)</summary>
    public static void Issue(HttpContext ctx, string uid)
    {
        ctx.Response.Cookies.Append("UserID", Protector(ctx).Protect(uid), new CookieOptions
        {
            Expires = DateTimeOffset.Now.AddDays(Days),
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Lax,
            IsEssential = true,
            Domain = SiteHosts.CookieDomainFor(ctx)   // 게임 주소(astera.domang.org)에서도 같은 로그인
        });
    }

    /// <summary>로그인 유지 쿠키 삭제: 하위 도메인 공유 쿠키와 예전 방식(domang.org 전용) 쿠키를 둘 다 지움</summary>
    public static void Clear(HttpContext ctx)
    {
        ctx.Response.Cookies.Delete("UserID");
        var d = SiteHosts.CookieDomainFor(ctx);
        if (d != null) ctx.Response.Cookies.Delete("UserID", new CookieOptions { Domain = d, Secure = true, SameSite = SameSiteMode.Lax });
    }

    /// <summary>
    /// 세션이 없고 쿠키가 있으면 서명을 확인해 다시 로그인. 활성 회원이 아니면 쿠키 삭제.
    /// 복원하면 쿠키 기간을 다시 30일로 늘림 (자주 오는 사람은 계속 유지). 로그인된 아이디(없으면 null)를 돌려줌
    /// </summary>
    public static string? Restore(HttpContext ctx, DbService db, MemberDao dao)
    {
        string? uid = ctx.Session.GetString("UserID");
        if (uid != null || !ctx.Request.Cookies.TryGetValue("UserID", out var raw)) return uid;
        string cookieUid = "";
        try { cookieUid = Protector(ctx).Unprotect(raw ?? "").Trim().ToLowerInvariant(); }
        catch (System.Security.Cryptography.CryptographicException) { }   // 위조·예전 형식 → 아래에서 삭제
        string? exists = null;
        if (cookieUid.Length > 0)
        {
            using var conn = db.OpenConnection();
            exists = Dapper.SqlMapper.QueryFirstOrDefault<string>(conn,
                "SELECT userid FROM members WHERE LOWER(userid)=@cookieUid AND (TRIM(status)='true' OR TRIM(status)='1')",
                new { cookieUid });
        }
        if (exists == null) { Clear(ctx); return null; }
        ctx.Session.SetString("UserID", cookieUid);
        ctx.Session.SetString("UserName", dao.GetNickname(cookieUid));
        Issue(ctx, cookieUid);
        return cookieUid;
    }
}
