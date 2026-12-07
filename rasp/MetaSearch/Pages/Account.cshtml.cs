using System.Text.RegularExpressions;
using Dapper;
using MetaSearch.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace MetaSearch.Pages;

/// <summary>
/// domang 계정 설정 (/account): 닉네임·이름, 이메일(인증 후 변경), 비밀번호, 카카오·네이버 연결, 탈퇴.
/// 모든 서비스(Meta Search·드라이브·게임·SiteXray)가 같은 계정을 쓰므로 계정 항목은 여기 한곳에서만 바꿈.
/// 각 저장은 폼 POST (Razor Pages 가 위조 방지 토큰을 자동 검사) → 처리 뒤 결과 문구와 함께 다시 이 화면으로.
/// </summary>
public class AccountModel : PageModel
{
    private readonly DbService _db;
    private readonly MemberDao _dao;
    public AccountModel(DbService db, MemberDao dao) { _db = db; _dao = dao; }

    public string UserId { get; private set; }
    public string Nick { get; private set; } = "";
    public string Name { get; private set; } = "";
    public string Email { get; private set; } = "";
    /// <summary>연결된 소셜 로그인 (kakao, naver)</summary>
    public List<string> Linked { get; private set; } = new();
    /// <summary>카카오·네이버로 가입해 아직 비밀번호가 없는 계정 → 비밀번호 '정하기'</summary>
    public bool SocialOnly { get; private set; }
    /// <summary>처리 결과 문구 (저장 뒤 다시 불러온 화면 위쪽에 표시)</summary>
    [TempData] public string Msg { get; set; }
    [TempData] public string Err { get; set; }

    string Uid => HttpContext.Session.GetString("UserID");

    public IActionResult OnGet(string social)
    {
        if (Uid == null) return Redirect("/signin?returnUrl=/account");
        // 카카오·네이버 연결에서 돌아왔을 때의 결과
        string s = social switch
        {
            "linked" => "연결했습니다. 다음부터 그 버튼으로 로그인할 수 있습니다.",
            "taken" => "그 계정은 이미 다른 domang 계정에 연결되어 있습니다.",
            "already" => "이미 같은 서비스의 다른 계정이 연결되어 있습니다. 먼저 해제해 주세요.",
            "cancel" => "연결을 취소했습니다.",
            "fail" => "연결 정보를 받아 오지 못했습니다. 잠시 후 다시 시도해 주세요.",
            _ => null,
        };
        if (s != null) { if (social == "linked") Msg = s; else Err = s; }
        return Load() ? Page() : Redirect("/signin?returnUrl=/account");
    }

    // 화면에 쓸 회원 정보 (탈퇴했거나 없는 계정이면 false)
    bool Load()
    {
        UserId = Uid;
        using var c = _db.OpenConnection();
        var u = c.QueryFirstOrDefault("SELECT nickname, name, email FROM members WHERE userid = @uid AND TRIM(status) IN ('true','1')", new { uid = UserId });
        if (u == null) { HttpContext.Session.Clear(); return false; }
        Nick = ((string)(u.nickname ?? "")).Trim();
        Name = ((string)(u.name ?? "")).Trim();
        Email = ((string)(u.email ?? "")).Trim();
        (Linked, SocialOnly) = SocialLogin.State(_db, UserId);
        return true;
    }

    // 결과 문구를 남기고 이 화면으로 (새로고침해도 다시 보내지지 않게)
    IActionResult Done(string ok, string err = null) { Msg = ok; Err = err; return Redirect("/account"); }

    static string Clean(string s) => Regex.Replace(s ?? "", "<[^>]*>|[\\p{C}]", "").Trim();

    /// <summary>닉네임·이름 저장</summary>
    public IActionResult OnPostProfile(string nick, string name)
    {
        if (Uid == null) return Redirect("/signin?returnUrl=/account");
        nick = Clean(nick); name = Clean(name);
        if (nick.Length == 0 || name.Length == 0) return Done(null, "닉네임과 이름을 모두 입력해 주세요.");
        if (nick.Length > 20 || name.Length > 20) return Done(null, "닉네임과 이름은 20자 이내로 입력해 주세요.");
        using var c = _db.OpenConnection();
        c.Execute("UPDATE members SET nickname = @nick, name = @name WHERE userid = @uid", new { nick, name, uid = Uid });
        HttpContext.Session.SetString("UserName", nick);   // 메인 상단 '닉네임 님' 도 바로 바뀌게
        return Done("저장했습니다.");
    }

    /// <summary>이메일 변경: 새 주소로 받은 인증코드를 이 화면에서 확인한 뒤에만 (인증은 기존 /api/email/* 가 세션에 기록)</summary>
    public IActionResult OnPostEmail(string email)
    {
        if (Uid == null) return Redirect("/signin?returnUrl=/account");
        email = (email ?? "").Trim().ToLowerInvariant();
        string verified = HttpContext.Session.GetString("EmailVerified");
        if (email.Length == 0 || verified != email) return Done(null, "새 이메일로 받은 인증코드를 먼저 확인해 주세요.");
        using var c = _db.OpenConnection();
        // 인증 뒤 그사이 다른 계정이 같은 주소로 가입했을 수 있어 한 번 더 확인
        if (c.ExecuteScalar<int>("SELECT count(*) FROM members WHERE LOWER(email) = @email AND userid <> @uid AND TRIM(status) IN ('true','1')", new { email, uid = Uid }) > 0)
            return Done(null, "이미 다른 계정이 쓰는 이메일입니다.");
        c.Execute("UPDATE members SET email = @email WHERE userid = @uid", new { email, uid = Uid });
        HttpContext.Session.Remove("EmailVerified");   // 인증 기록은 한 번만
        return Done("이메일을 바꿨습니다. 아이디·비밀번호 찾기는 이제 이 주소로 합니다.");
    }

    /// <summary>비밀번호 변경. 소셜로 가입해 비밀번호가 없는 계정은 현재 비밀번호 없이 '정하기'</summary>
    public IActionResult OnPostPassword(string oldPw, string newPw, string newPw2)
    {
        if (Uid == null) return Redirect("/signin?returnUrl=/account");
        newPw ??= "";
        if (newPw != newPw2) return Done(null, "새 비밀번호가 서로 다릅니다.");
        // 가입과 같은 규칙: 8자 이상, 영문·숫자·특수문자
        if (newPw.Length < 8 || !Regex.IsMatch(newPw, "[A-Za-z]") || !Regex.IsMatch(newPw, "[0-9]") || !Regex.IsMatch(newPw, "[^A-Za-z0-9]"))
            return Done(null, "비밀번호는 8자 이상, 영문·숫자·특수문자를 모두 넣어 주세요.");
        if (SocialLogin.State(_db, Uid).SocialOnly)
        {
            using var c = _db.OpenConnection();
            c.Execute("UPDATE members SET passwd = @h WHERE userid = @uid", new { h = BCrypt.Net.BCrypt.HashPassword(newPw, workFactor: 11), uid = Uid });
            SocialLogin.PasswordSet(_db, Uid);
            return Done("비밀번호를 정했습니다. 이제 아이디 " + Uid + " 와 이 비밀번호로도 로그인할 수 있습니다.");
        }
        return _dao.ChangePassword(Uid, oldPw ?? "", newPw) ? Done("비밀번호를 바꿨습니다.") : Done(null, "현재 비밀번호가 맞지 않습니다.");
    }

    /// <summary>회원 탈퇴: 실수 방지로 아이디를 직접 입력해야 함</summary>
    public IActionResult OnPostWithdraw(string confirm)
    {
        if (Uid == null) return Redirect("/signin?returnUrl=/account");
        if (!string.Equals((confirm ?? "").Trim(), Uid, StringComparison.OrdinalIgnoreCase))
            return Done(null, "탈퇴하려면 아이디를 정확히 입력해 주세요.");
        _dao.Withdraw(Uid);
        SocialLogin.RemoveAll(_db, Uid);
        HttpContext.Session.Clear();
        return Redirect("/");
    }
}
