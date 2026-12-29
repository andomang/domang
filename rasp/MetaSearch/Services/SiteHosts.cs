namespace MetaSearch.Services;

/// <summary>
/// 사이트 주소 정리: 본 사이트(domang.org)와 게임 전용 주소(astera.domang.org)
///   광고 심사에서 사이트와 포켓몬 팬게임을 나누려고 게임을 하위 도메인으로 옮김. 같은 앱이 두 주소를 함께 받는다.
/// </summary>
public static class SiteHosts
{
    public const string Main = "domang.org";
    public const string Astera = "astera.domang.org";
    /// <summary>로그인 쿠키를 두 주소가 함께 쓰도록 붙이는 도메인</summary>
    public const string CookieDomain = ".domang.org";

    /// <summary>
    /// true 면 domang.org/pokemon · /pokeindex 를 게임 주소로 보냄.
    /// 게임 주소의 DNS·터널이 준비된 것을 확인한 뒤에 켠다 (먼저 켜면 게임에 들어갈 수 없음).
    /// </summary>
    public const bool AsteraSplit = true;

    /// <summary>아스테라(포켓몬 팬게임) 개발 노트인지: 파일 이름이 astera- 로 시작. 이 글들은 게임 주소에서만 보임 (domang.org 는 광고 심사·저작권 정책 때문에 게임 글을 싣지 않음)</summary>
    public static bool IsAsteraNote(string slug) => slug.StartsWith("astera-", StringComparison.Ordinal);

    public static bool IsAstera(string host) => host.Equals(Astera, StringComparison.OrdinalIgnoreCase);

    // 게임 주소에서 그대로 처리하는 경로 (게임 파일·게임 API·웹소켓·소개 페이지와 그 그림·글꼴)
    static readonly string[] AsteraPrefixes = { "/pokemon", "/notes", "/api/", "/ws/", "/img/", "/css/", "/js/", "/lib/", "/icons/", "/fonts/" };
    static readonly string[] AsteraExact = { "/pokeindex", "/favicon.ico", "/robots.txt", "/sitemap.xml", "/ads.txt" };

    public static bool AsteraPathAllowed(string path) =>
        AsteraExact.Any(e => path.Equals(e, StringComparison.OrdinalIgnoreCase)) ||
        AsteraPrefixes.Any(pre => path.StartsWith(pre, StringComparison.OrdinalIgnoreCase));

    /// <summary>요청 주소가 domang.org 계열이면 하위 도메인까지 공유할 쿠키 도메인, 아니면(localhost 등) null</summary>
    public static string? CookieDomainFor(HttpContext ctx)
    {
        var h = ctx.Request.Host.Host;
        return h.Equals(Main, StringComparison.OrdinalIgnoreCase) || h.EndsWith(CookieDomain, StringComparison.OrdinalIgnoreCase) ? CookieDomain : null;
    }
}
