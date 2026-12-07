// ============================================================
// SocialLogin.cs - 카카오·네이버 로그인 (OAuth 2.0 인가 코드 방식)
//   /auth/{kakao|naver}            → 그 서비스 로그인 화면으로 보냄 (?returnUrl=/돌아올곳, ?link=1 이면 지금 계정에 연결)
//   /auth/{kakao|naver}/callback   → 받은 코드로 회원 번호를 확인해 domang 회원으로 로그인
//   /api/account/social/unlink     → 연결 해제 (계정 설정 /account)
//   처음 오는 사람은 domang 계정을 바로 만들어 줌 (아이디 kakao_xxxxxxxx, 비밀번호는 아무도 모르는 난수)
//   로그인 결과는 아이디·비밀번호 로그인과 똑같이 세션의 UserID·UserName 에 넣음 → 드라이브·게임·SiteXray 그대로 동작
//   키: appsettings.json 의 Social:Kakao:ClientId/ClientSecret, Social:Naver:ClientId/ClientSecret (없으면 그 버튼은 "준비 중")
// ============================================================
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using MetaSearch.Models;
using MetaSearch.Services;

namespace MetaSearch;

public static class SocialLogin
{
    // 서비스별 주소 (공식 문서 기준)
    record Provider(string Label, string AuthUrl, string TokenUrl, string MeUrl);
    static readonly Dictionary<string, Provider> Providers = new()
    {
        ["kakao"] = new("카카오", "https://kauth.kakao.com/oauth/authorize", "https://kauth.kakao.com/oauth/token", "https://kapi.kakao.com/v2/user/me"),
        ["naver"] = new("네이버", "https://nid.naver.com/oauth2.0/authorize", "https://nid.naver.com/oauth2.0/token", "https://openapi.naver.com/v1/nid/me"),
    };

    static bool _ready;
    /// <summary>연결 표 (처음 쓸 때 만듦). origin = 이 소셜 로그인으로 처음 만든 계정인지 (마지막 연결 해제 막기용)</summary>
    static void Ensure(System.Data.IDbConnection c)
    {
        if (_ready) return;
        c.Execute(@"CREATE TABLE IF NOT EXISTS member_social (
                        provider text NOT NULL, provider_id text NOT NULL, userid varchar(50) NOT NULL,
                        origin boolean NOT NULL DEFAULT false, created timestamptz NOT NULL DEFAULT now(),
                        PRIMARY KEY (provider, provider_id));
                    CREATE UNIQUE INDEX IF NOT EXISTS member_social_user ON member_social (userid, provider);");
        _ready = true;
    }

    /// <summary>계정 설정 화면용: 연결된 서비스 목록(kakao, naver)과, 소셜 로그인으로 만들어 아직 비밀번호가 없는 계정인지</summary>
    public static (List<string> Linked, bool SocialOnly) State(DbService db, string uid)
    {
        using var c = db.OpenConnection();
        Ensure(c);
        var rows = c.Query("SELECT provider, origin FROM member_social WHERE userid = @uid", new { uid }).ToList();
        return (rows.Select(r => (string)r.provider).ToList(), rows.Any(r => (bool)r.origin));
    }

    /// <summary>소셜로 만든 계정이 비밀번호를 정함 → 이제 아이디·비밀번호로도 들어올 수 있으니 연결을 모두 해제해도 됨</summary>
    public static void PasswordSet(DbService db, string uid)
    {
        using var c = db.OpenConnection();
        Ensure(c);
        c.Execute("UPDATE member_social SET origin = false WHERE userid = @uid", new { uid });
    }

    /// <summary>탈퇴: 연결도 모두 지움 (같은 카카오·네이버로 다시 오면 새 계정)</summary>
    public static void RemoveAll(DbService db, string uid)
    {
        using var c = db.OpenConnection();
        Ensure(c);
        c.Execute("DELETE FROM member_social WHERE userid = @uid", new { uid });
    }

    /// <summary>화면 표시용 서비스 이름 (kakao → 카카오)</summary>
    public static string Label(string provider) => Providers.TryGetValue(provider, out var p) ? p.Label : provider;

    // 같은 사이트 경로만 돌아갈 곳으로 허용 (열린 리디렉션 방지, SignIn 페이지와 같은 규칙)
    static string SafeReturn(string r) =>
        !string.IsNullOrEmpty(r) && r.StartsWith('/') && !r.StartsWith("//") && !r.Contains('\\') ? r : "/";

    static string Fail(string back, string code) => "/signin?returnUrl=" + Uri.EscapeDataString(back) + "&error=" + code;

    public static void MapSocialLogin(this WebApplication app)
    {
        var cfg = app.Configuration;
        string Id(string p) => cfg[$"Social:{Cap(p)}:ClientId"] ?? "";
        string Secret(string p) => cfg[$"Social:{Cap(p)}:ClientSecret"] ?? "";
        string Callback(string p) => (cfg["Social:BaseUrl"] ?? "https://domang.org") + "/auth/" + p + "/callback";

        // ── 1단계: 로그인 화면으로 보내기 ──
        app.MapGet("/auth/{provider}", (HttpContext ctx, string provider, string returnUrl, string link) =>
        {
            if (!Providers.TryGetValue(provider, out var pv)) return Results.NotFound();
            bool linking = link == "1";
            string back = linking ? "/account" : SafeReturn(returnUrl);
            if (Id(provider) == "") return Results.Redirect(Fail(back, "social_off"));
            if (linking && ctx.Session.GetString("UserID") == null) return Results.Redirect("/signin?returnUrl=/account");

            // state: 다른 사이트가 남의 코드를 우리 콜백에 밀어 넣는 것(CSRF) 방지용 1회용 값
            string state = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
            ctx.Session.SetString("OAuthState", provider + ":" + state);
            ctx.Session.SetString("OAuthBack", back);
            ctx.Session.SetString("OAuthLink", linking ? "1" : "0");
            string url = pv.AuthUrl + "?response_type=code&client_id=" + Uri.EscapeDataString(Id(provider)) +
                         "&redirect_uri=" + Uri.EscapeDataString(Callback(provider)) + "&state=" + state;
            return Results.Redirect(url);
        });

        // ── 2단계: 돌아온 코드로 회원 확인 → 로그인 ──
        app.MapGet("/auth/{provider}/callback", async (HttpContext ctx, string provider, string code, string state, string error,
                                                      IHttpClientFactory http, DbService db, MemberDao dao, ILogger<Provider> log) =>
        {
            if (!Providers.TryGetValue(provider, out var pv)) return Results.NotFound();
            string saved = ctx.Session.GetString("OAuthState");
            string back = ctx.Session.GetString("OAuthBack") ?? "/";
            bool linking = ctx.Session.GetString("OAuthLink") == "1";
            ctx.Session.Remove("OAuthState");   // 한 번만 쓸 수 있게 바로 지움
            if (saved == null || state == null || !CryptographicOperations.FixedTimeEquals(
                    System.Text.Encoding.UTF8.GetBytes(saved), System.Text.Encoding.UTF8.GetBytes(provider + ":" + state)))
                return Results.Redirect(Fail(back, "social_expired"));
            if (!string.IsNullOrEmpty(error) || string.IsNullOrEmpty(code))
                return Results.Redirect(linking ? "/account?social=cancel" : Fail(back, "social_cancel"));

            // 코드 → 토큰 → 회원 번호·닉네임
            (string pid, string nick) me;
            try { me = await FetchProfile(http, pv, provider, Id(provider), Secret(provider), Callback(provider), code, state); }
            catch (Exception e) { log.LogWarning("{p} 로그인 실패: {m}", provider, e.Message); me = (null, null); }
            if (string.IsNullOrEmpty(me.pid))
                return Results.Redirect(linking ? "/account?social=fail" : Fail(back, "social_fail"));

            using var c = db.OpenConnection();
            Ensure(c);
            var row = c.QueryFirstOrDefault(
                @"SELECT s.userid, m.nickname, (TRIM(m.status) IN ('true','1')) AS active
                  FROM member_social s LEFT JOIN members m ON m.userid = s.userid
                  WHERE s.provider = @provider AND s.provider_id = @pid", new { provider, pid = me.pid });
            // 탈퇴했거나 지워진 계정에 남은 연결은 버림 (다시 오면 새 계정)
            if (row != null && !(row.active ?? false))
            {
                c.Execute("DELETE FROM member_social WHERE provider = @provider AND provider_id = @pid", new { provider, pid = me.pid });
                row = null;
            }

            // 지금 로그인한 계정에 연결
            if (linking)
            {
                string uid = ctx.Session.GetString("UserID");
                if (uid == null) return Results.Redirect("/signin?returnUrl=/account");
                if (row != null) return Results.Redirect(row.userid == uid ? "/account?social=linked" : "/account?social=taken");
                int n = c.Execute(@"INSERT INTO member_social (provider, provider_id, userid) VALUES (@provider, @pid, @uid)
                                    ON CONFLICT DO NOTHING", new { provider, pid = me.pid, uid });
                return Results.Redirect(n == 1 ? "/account?social=linked" : "/account?social=already");
            }

            string userId, nickname;
            if (row != null) { userId = row.userid; nickname = ((string)(row.nickname ?? "")).Trim(); }
            else
            {
                // 처음 온 사람: domang 계정을 바로 만듦
                nickname = CleanNick(me.nick, pv.Label);
                userId = NewUserId(c, provider);
                string pw = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));   // 아무도 모르는 비밀번호 (아이디·비번 로그인 불가)
                if (dao.RegisterUser(new MemberDo { Userid = userId, Passwd = pw, Name = nickname, Nickname = nickname, Email = "" }) != 1)
                    return Results.Redirect(Fail(back, "social_fail"));
                c.Execute("INSERT INTO member_social (provider, provider_id, userid, origin) VALUES (@provider, @pid, @userId, true)",
                    new { provider, pid = me.pid, userId });
            }
            ctx.Session.SetString("UserID", userId);
            ctx.Session.SetString("UserName", nickname);
            AutoLogin.Issue(ctx, userId);   // 로그인 유지 (30일). 예전엔 카카오·네이버 로그인은 세션만 있어서 금방 풀렸음
            return Results.Redirect(SafeReturn(back));
        });

        // ── 연결 해제 (설정 화면) ──
        app.MapPost("/api/account/social/unlink", async (HttpContext ctx, DbService db) =>
        {
            string uid = ctx.Session.GetString("UserID");
            if (uid == null) return Results.Json(new { ok = false, error = "로그인이 필요합니다." }, statusCode: 401);
            JsonElement body;
            try { body = await JsonSerializer.DeserializeAsync<JsonElement>(ctx.Request.Body); }
            catch (JsonException) { return Results.BadRequest(); }
            string provider = body.TryGetProperty("provider", out var p) ? p.GetString() : null;
            if (provider == null || !Providers.ContainsKey(provider)) return Results.BadRequest();

            using var c = db.OpenConnection();
            Ensure(c);
            // 소셜 로그인으로 만든 계정은 비밀번호를 모르므로, 마지막 연결을 끊으면 다시 들어올 방법이 없음
            var st = c.QueryFirst("SELECT count(*) AS n, bool_or(origin) AS social FROM member_social WHERE userid = @uid", new { uid });
            if ((st.social ?? false) && st.n <= 1)
                return Results.Json(new { ok = false, error = "이 계정은 소셜 로그인으로 만들어 마지막 연결은 해제할 수 없습니다." });
            c.Execute("DELETE FROM member_social WHERE userid = @uid AND provider = @provider", new { uid, provider });
            return Results.Json(new { ok = true });
        });
    }

    static string Cap(string p) => char.ToUpperInvariant(p[0]) + p[1..];

    /// <summary>인가 코드 → 접근 토큰 → 회원 번호·닉네임 (실패하면 예외)</summary>
    static async Task<(string, string)> FetchProfile(IHttpClientFactory http, Provider pv, string provider,
        string id, string secret, string callback, string code, string state)
    {
        var client = http.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(10);
        var form = new Dictionary<string, string>
        {
            ["grant_type"] = "authorization_code", ["client_id"] = id, ["redirect_uri"] = callback, ["code"] = code,
        };
        if (secret != "") form["client_secret"] = secret;
        if (provider == "naver") form["state"] = state;   // 네이버는 state 도 함께 보내야 함
        var tr = await client.PostAsync(pv.TokenUrl, new FormUrlEncodedContent(form));
        using var tok = JsonDocument.Parse(await tr.Content.ReadAsStringAsync());
        if (!tok.RootElement.TryGetProperty("access_token", out var at)) throw new Exception("토큰 없음 (HTTP " + (int)tr.StatusCode + ")");

        var req = new HttpRequestMessage(HttpMethod.Get, pv.MeUrl);
        req.Headers.Authorization = new("Bearer", at.GetString());
        var mr = await client.SendAsync(req);
        using var me = JsonDocument.Parse(await mr.Content.ReadAsStringAsync());
        var r = me.RootElement;
        if (provider == "kakao")
        {
            // { id: 123, properties: { nickname }, kakao_account: { profile: { nickname } } }
            string pid = r.TryGetProperty("id", out var x) ? x.GetRawText() : null;
            string nick = Str(r, "kakao_account", "profile", "nickname") ?? Str(r, "properties", "nickname");
            return (pid, nick);
        }
        // 네이버: { resultcode: "00", response: { id, nickname, name } }
        return (Str(r, "response", "id"), Str(r, "response", "nickname") ?? Str(r, "response", "name"));
    }

    // 중첩 JSON 에서 글자 하나 꺼내기 (없으면 null)
    static string Str(JsonElement e, params string[] path)
    {
        foreach (var k in path)
            if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty(k, out e)) return null;
        return e.ValueKind == JsonValueKind.String ? e.GetString() : null;
    }

    /// <summary>닉네임 정리: 태그·제어문자 제거, 20자 이내, 없으면 "카카오 회원"</summary>
    internal static string CleanNick(string nick, string label)
    {
        string s = Regex.Replace(nick ?? "", "<[^>]*>|[\\p{C}]", "").Trim();
        if (s.Length > 20) s = s[..20];
        return s.Length == 0 ? label + " 회원" : s;
    }

    // 새 아이디: kakao_ + 영문 소문자·숫자 8자 (가입 규칙 3~20자 안), 겹치면 다시
    static string NewUserId(System.Data.IDbConnection c, string provider)
    {
        const string abc = "abcdefghijkmnpqrstuvwxyz23456789";
        while (true)
        {
            string id = provider + "_" + new string(RandomNumberGenerator.GetBytes(8).Select(b => abc[b % abc.Length]).ToArray());
            if (c.ExecuteScalar<int>("SELECT count(*) FROM members WHERE LOWER(userid) = @id", new { id }) == 0) return id;
        }
    }
}
