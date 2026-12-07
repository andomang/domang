// ============================================================
// XrayScanner.cs - SiteXray: 주소 하나를 받아 배포된 사이트를 점검
//   1) 안전한 접속 (XrayGuard): 공개 인터넷 주소의 80·443 포트만, 리디렉션마다 다시 검사
//      → 이 서버를 통해 내부망(공유기·DB·라즈베리파이 자신)을 찔러 보는 공격(SSRF)을 막음
//   2) 받은 응답(헤더·HTML·robots.txt·사이트맵·인증서)으로 보안·검색 노출·속도·접근성 항목을 판정
//   남의 사이트를 읽기만 함: 로그인·폼 제출·숨은 파일 찾기(/.env 등)는 하지 않음
// ============================================================
using System.Diagnostics;
using System.IO.Compression;
using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.RegularExpressions;

namespace MetaSearch.Services;

// ── 결과 모양 ──────────────────────────────────────────────
/// <summary>점검 항목 하나. Level: high(지금 고칠 것) / mid(고치면 좋음) / low(참고). Ok=true 면 통과</summary>
public record XrayCheck(string Id, string Area, bool Ok, string Level, string Title, string Evidence, string Why, string Fix);
/// <summary>점검 한 번의 결과</summary>
public record XrayReport(string Url, string FinalUrl, int Status, int Ms, int Bytes, DateTime ScannedUtc, List<string> Redirects, List<XrayCheck> Checks);

/// <summary>사용자에게 그대로 보여 줄 수 있는 점검 실패 (주소가 잘못됐거나, 막힌 주소거나, 접속이 안 됨)</summary>
public class XrayException : Exception { public XrayException(string m) : base(m) { } }

// ── 1) 안전한 접속 ─────────────────────────────────────────
public static class XrayGuard
{
    /// <summary>공개 인터넷 주소인지. 사설망·루프백·링크로컬·CGNAT·문서용·멀티캐스트 등은 false</summary>
    public static bool IsPublic(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip)) return false;
        var b = ip.GetAddressBytes();
        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            if (b[0] == 0 || b[0] == 10 || b[0] == 127 || b[0] >= 224) return false;      // 이 네트워크·사설·루프백·멀티캐스트·예약
            if (b[0] == 100 && b[1] >= 64 && b[1] <= 127) return false;                  // CGNAT (통신사 내부)
            if (b[0] == 169 && b[1] == 254) return false;                                // 링크로컬 (클라우드 메타데이터 주소 포함)
            if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return false;                   // 사설
            if (b[0] == 192 && b[1] == 168) return false;                                // 사설 (공유기 대역)
            if (b[0] == 192 && b[1] == 0 && (b[2] == 0 || b[2] == 2)) return false;      // 프로토콜 예약·문서용
            if (b[0] == 198 && (b[1] == 18 || b[1] == 19)) return false;                 // 벤치마크용
            if ((b[0] == 198 && b[1] == 51 && b[2] == 100) || (b[0] == 203 && b[1] == 0 && b[2] == 113)) return false; // 문서용
            return true;
        }
        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            if (b[0] == 0x20 && b[1] == 0x02) return false;                              // 6to4: 안에 IPv4 를 품어 사설망으로 갈 수 있음
            if (b[0] == 0x20 && b[1] == 0x01 && b[2] == 0x0d && b[3] == 0xb8) return false; // 문서용
            return (b[0] & 0xe0) == 0x20;                                                // 2000::/3 (일반 공개 주소)만 허용
        }
        return false;
    }

    /// <summary>
    /// 점검용 HttpClient. 접속하는 순간 주소를 직접 풀어 공개 주소인지 확인하고 그 IP 로만 연결
    /// (검사 뒤 DNS 답을 바꿔 내부로 보내는 'DNS 리바인딩' 도 막힘). 리디렉션은 직접 따라가며 매번 이 검사를 다시 거침
    /// </summary>
    public static HttpClient CreateClient(XrayTls tls)
    {
        var h = new SocketsHttpHandler
        {
            AllowAutoRedirect = false,                         // 리디렉션은 ScanAsync 가 직접 따라감
            AutomaticDecompression = DecompressionMethods.None, // 압축 여부를 점검해야 하므로 직접 풂
            UseCookies = false,
            UseProxy = false,
            ConnectTimeout = TimeSpan.FromSeconds(5),
            PooledConnectionLifetime = TimeSpan.FromSeconds(30),
            ConnectCallback = async (ctx, ct) =>
            {
                int port = ctx.DnsEndPoint.Port;
                if (port != 80 && port != 443) throw new XrayException("80·443 포트만 점검합니다.");
                var ips = IPAddress.TryParse(ctx.DnsEndPoint.Host, out var lit) ? new[] { lit } : await Dns.GetHostAddressesAsync(ctx.DnsEndPoint.Host, ct);
                // 하나라도 내부 주소면 거절 (섞어 놓고 내부 쪽으로 붙게 하는 수법 차단)
                if (ips.Length == 0 || !ips.All(IsPublic)) throw new XrayException("공개 인터넷 주소가 아니라 점검하지 않습니다.");
                Exception last = null;
                // 라즈베리파이 쪽 IPv6 가 안 될 수 있어 IPv4 먼저 시도
                foreach (var ip in ips.OrderBy(i => i.AddressFamily == AddressFamily.InterNetwork ? 0 : 1))
                {
                    var s = new Socket(ip.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
                    try { await s.ConnectAsync(new IPEndPoint(ip, port), ct); return new NetworkStream(s, ownsSocket: true); }
                    catch (Exception e) { s.Dispose(); last = e; }
                }
                throw last ?? new XrayException("접속할 수 없습니다.");
            },
        };
        // 인증서가 잘못돼도 연결은 이어 감 (내용을 읽기만 하므로 위험 없음) — 대신 문제를 기록해 '인증서' 항목에서 알림
        h.SslOptions.RemoteCertificateValidationCallback = (_, cert, _, errors) => { tls.Capture(cert, errors); return true; };
        return new HttpClient(h) { Timeout = TimeSpan.FromSeconds(10) };
    }

    /// <summary>자체 검사: 공개 주소 판별이 틀리면 SSRF 가 뚫리므로, 서비스가 처음 만들어질 때 대표 주소로 확인 (틀리면 시작 실패)</summary>
    public static void SelfCheck()
    {
        string[] blocked = { "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.24", "169.254.169.254", "100.64.0.1", "0.0.0.0",
                             "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:192.168.0.1", "2002:c0a8:1::1", "2001:db8::1", "64:ff9b::7f00:1" };
        string[] allowed = { "1.1.1.1", "8.8.8.8", "104.21.0.1", "172.32.0.1", "2606:4700::1111", "2404:6800:4004::200e" };
        foreach (var a in blocked) if (IsPublic(IPAddress.Parse(a))) throw new InvalidOperationException("XrayGuard 자체 검사 실패: 막아야 할 주소 " + a);
        foreach (var a in allowed) if (!IsPublic(IPAddress.Parse(a))) throw new InvalidOperationException("XrayGuard 자체 검사 실패: 허용해야 할 주소 " + a);
    }

    /// <summary>예외 안쪽까지 뒤져 사용자에게 보여 줄 XrayException 을 찾음</summary>
    public static XrayException Find(Exception e)
    {
        for (var x = e; x != null; x = x.InnerException) if (x is XrayException xe) return xe;
        return null;
    }
}

/// <summary>첫 TLS 연결의 인증서 정보 (만료일·발급자·오류)</summary>
public class XrayTls
{
    public bool Seen; public DateTime NotAfter; public string Issuer = ""; public SslPolicyErrors Errors;
    public void Capture(X509Certificate cert, SslPolicyErrors errors)
    {
        if (Seen || cert == null) return;   // 처음 연결한 (= 점검 대상) 사이트의 것만
        using var c2 = new X509Certificate2(cert);
        Seen = true; NotAfter = c2.NotAfter.ToUniversalTime(); Errors = errors;
        Issuer = c2.GetNameInfo(X509NameType.SimpleName, true);
    }
}

// ── 2) 점검 ────────────────────────────────────────────────
public class XrayScanner
{
    const int MaxBody = 2 * 1024 * 1024;        // 받을 최대 크기 (압축된 상태) 2MB
    const int MaxPlain = 5 * 1024 * 1024;       // 압축 푼 뒤 최대 5MB
    const string UA = "SiteXray/1.0 (+https://domang.org/xrayindex)";

    /// <summary>입력한 주소를 점검할 수 있는 모양으로 정리. 안 되면 XrayException (사용자에게 보일 문구)</summary>
    public static Uri Normalize(string input)
    {
        input = (input ?? "").Trim();
        if (input.Length == 0) throw new XrayException("점검할 주소를 입력해 주세요.");
        if (input.Length > 300) throw new XrayException("주소가 너무 깁니다.");
        if (!input.Contains("://")) input = "https://" + input;
        if (!Uri.TryCreate(input, UriKind.Absolute, out var u) || (u.Scheme != "http" && u.Scheme != "https"))
            throw new XrayException("http 또는 https 로 시작하는 웹사이트 주소를 입력해 주세요.");
        if (!string.IsNullOrEmpty(u.UserInfo)) throw new XrayException("아이디·비밀번호가 들어간 주소는 점검하지 않습니다.");
        if (!u.IsDefaultPort) throw new XrayException("기본 포트(80·443)를 쓰는 주소만 점검합니다.");
        string host = u.IdnHost.ToLowerInvariant();
        if (u.HostNameType == UriHostNameType.Dns && (!host.Contains('.') || host.EndsWith(".local") || host.EndsWith(".internal") || host.EndsWith(".localhost") || host.EndsWith(".lan") || host.EndsWith(".home.arpa")))
            throw new XrayException("인터넷에 공개된 도메인만 점검할 수 있습니다.");
        if (u.HostNameType != UriHostNameType.Dns && !(IPAddress.TryParse(u.Host.Trim('[', ']'), out var ip) && XrayGuard.IsPublic(ip)))
            throw new XrayException("공개 인터넷 주소가 아니라 점검하지 않습니다.");
        // 항상 https 부터 시도 (http 는 따로 '자동 이동' 여부만 봄). 조각(#…)은 버림
        return new UriBuilder("https", host) { Path = u.AbsolutePath, Query = u.Query.TrimStart('?') }.Uri;
    }

    // 받은 응답 하나
    class Page
    {
        public Uri Url; public int Status; public int Ms; public int RawBytes; public bool Truncated;
        public Dictionary<string, string> H = new(StringComparer.OrdinalIgnoreCase);
        public List<string> Cookies = new();
        public string Body = "";
        public string Header(string k) => H.TryGetValue(k, out var v) ? v : "";
    }

    static async Task<Page> GetAsync(HttpClient c, Uri u, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, u);
        req.Headers.UserAgent.ParseAdd(UA);
        req.Headers.TryAddWithoutValidation("Accept", "text/html,application/xhtml+xml,*/*;q=0.8");
        req.Headers.TryAddWithoutValidation("Accept-Encoding", "gzip, br");
        req.Headers.TryAddWithoutValidation("Accept-Language", "ko,en;q=0.8");
        var sw = Stopwatch.StartNew();
        using var r = await c.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        var p = new Page { Url = u, Status = (int)r.StatusCode, Ms = (int)sw.ElapsedMilliseconds };
        // NonValidated: .NET 이 다시 조립하지 않은 원래 헤더 글자 그대로 (예: Server: Apache/2.4.68 (Unix))
        foreach (var h in r.Headers.NonValidated) p.H[h.Key] = string.Join(", ", h.Value);
        foreach (var h in r.Content.Headers.NonValidated) p.H[h.Key] = string.Join(", ", h.Value);
        if (r.Headers.NonValidated.TryGetValues("Set-Cookie", out var sc)) p.Cookies = sc.ToList();
        // 본문: 최대 크기까지만 읽고 끊음 (거대한 파일로 서버를 괴롭히는 것 방지)
        using var s = await r.Content.ReadAsStreamAsync(ct);
        var raw = await ReadCapped(s, MaxBody, ct);
        p.RawBytes = raw.Length; p.Truncated = raw.Length >= MaxBody;
        string enc = p.Header("Content-Encoding").ToLowerInvariant();
        byte[] plain = raw;
        try
        {
            if (enc.Contains("br")) plain = await ReadCapped(new BrotliStream(new MemoryStream(raw), CompressionMode.Decompress), MaxPlain, ct);
            else if (enc.Contains("gzip")) plain = await ReadCapped(new GZipStream(new MemoryStream(raw), CompressionMode.Decompress), MaxPlain, ct);
        }
        catch { plain = Array.Empty<byte>(); }   // 잘린 압축 본문 등 → 내용 점검만 건너뜀
        // shortcut: 글자 인코딩은 UTF-8 로 가정 (요즘 사이트 대부분), EUC-KR 사이트가 많이 들어오면 charset 읽기 추가
        p.Body = Encoding.UTF8.GetString(plain);
        p.Ms = Math.Max(p.Ms, 1);
        return p;
    }

    static async Task<byte[]> ReadCapped(Stream s, int max, CancellationToken ct)
    {
        using var ms = new MemoryStream();
        var buf = new byte[16384];
        int n;
        while (ms.Length < max && (n = await s.ReadAsync(buf.AsMemory(0, (int)Math.Min(buf.Length, max - ms.Length)), ct)) > 0)
            ms.Write(buf, 0, n);
        return ms.ToArray();
    }

    /// <summary>리디렉션을 최대 5번 따라가며 최종 페이지를 받음 (매 단계 접속 검사는 XrayGuard 가 함)</summary>
    static async Task<(Page page, List<string> hops)> FollowAsync(HttpClient c, Uri start, CancellationToken ct)
    {
        var hops = new List<string>();
        var cur = start;
        for (int i = 0; ; i++)
        {
            var p = await GetAsync(c, cur, ct);
            string loc = p.Header("Location");
            if (p.Status < 300 || p.Status >= 400 || loc == "") return (p, hops);
            if (i == 5) throw new XrayException("다른 주소로 넘기는 단계가 너무 많습니다 (5번 초과).");
            if (!Uri.TryCreate(cur, loc, out var next) || (next.Scheme != "http" && next.Scheme != "https"))
                throw new XrayException("웹 주소가 아닌 곳으로 넘깁니다.");
            hops.Add($"{p.Status} {cur} → {next}");
            cur = next;
        }
    }

    public async Task<XrayReport> ScanAsync(Uri target, CancellationToken ct)
    {
        var tls = new XrayTls();
        using var c = XrayGuard.CreateClient(tls);
        var httpUri = new UriBuilder(target) { Scheme = "http", Port = -1 }.Uri;

        // 1) 본 페이지: https 로, 안 되면 http 로
        Page main; List<string> hops; bool httpsWorks = true;
        try { (main, hops) = await FollowAsync(c, target, ct); }
        catch (Exception e) when (XrayGuard.Find(e) == null && !ct.IsCancellationRequested)   // 시간 초과 포함, 단 막힌 주소는 그대로 올림
        {
            httpsWorks = false;
            try { (main, hops) = await FollowAsync(c, httpUri, ct); }
            catch (Exception e2) when (XrayGuard.Find(e2) == null && !ct.IsCancellationRequested)
            { throw new XrayException("사이트에 접속할 수 없습니다. 주소가 맞는지, 사이트가 열려 있는지 확인해 주세요."); }
        }
        var final = main.Url;

        // 2) http 로 들어오면 https 로 넘기는지 (https 가 될 때만 의미 있음)
        Page plainHttp = null;
        // 부가 점검이라 실패해도 계속 (아래 robots·사이트맵도 같음)
        if (httpsWorks) { try { plainHttp = await GetAsync(c, httpUri, ct); } catch (Exception) when (!ct.IsCancellationRequested) { } }

        // 3) robots.txt · 사이트맵 (최종 주소의 사이트 기준)
        var root = new Uri(final.GetLeftPart(UriPartial.Authority) + "/");
        Page robots = null, sitemap = null;
        try { robots = await GetAsync(c, new Uri(root, "/robots.txt"), ct); } catch (Exception) when (!ct.IsCancellationRequested) { }
        string robotsTxt = robots is { Status: 200 } ? robots.Body : "";
        var smLine = Regex.Match(robotsTxt, @"(?im)^\s*sitemap\s*:\s*(\S+)");
        Uri smUri = smLine.Success && Uri.TryCreate(smLine.Groups[1].Value, UriKind.Absolute, out var su) && su.Host == root.Host ? su : new Uri(root, "/sitemap.xml");
        try { sitemap = await GetAsync(c, smUri, ct); } catch (Exception) when (!ct.IsCancellationRequested) { }

        var checks = new List<XrayCheck>();
        var html = new Html(main.Body);
        bool isHtml = main.Header("Content-Type").Contains("html", StringComparison.OrdinalIgnoreCase) || html.Tags.Count > 0;
        CheckSecurity(checks, main, final, httpsWorks, plainHttp, tls, html);
        if (isHtml) CheckSeo(checks, main, html, robotsTxt, robots, sitemap);
        CheckSpeed(checks, main, html, isHtml);
        if (isHtml) CheckA11y(checks, html);
        return new XrayReport(target.ToString(), final.ToString(), main.Status, main.Ms, main.RawBytes, DateTime.UtcNow, hops, checks);
    }

    // ── 판정 도우미 ──
    static void Add(List<XrayCheck> l, string id, string area, bool ok, string level, string title, string evidence, string why, string fix)
        => l.Add(new XrayCheck(id, area, ok, ok ? "pass" : level, title, evidence, why, fix));

    static string Cut(string s, int n) => s.Length <= n ? s : s[..n] + "…";

    // 보안
    static void CheckSecurity(List<XrayCheck> l, Page p, Uri final, bool httpsWorks, Page plainHttp, XrayTls tls, Html html)
    {
        const string A = "보안";
        bool okStatus = p.Status is >= 200 and < 300;
        Add(l, "status", "보안", okStatus, "high", "페이지가 정상으로 열림",
            okStatus ? $"HTTP {p.Status}" : $"HTTP {p.Status} 로 응답했습니다. 아래 결과는 이 오류 페이지를 점검한 것입니다.",
            "방문자와 검색엔진이 내용을 볼 수 없습니다. 403 이면 점검기(해외·봇 차단 규칙)만 막혔을 수도 있습니다.",
            "브라우저로 열어 보고, 잘 열리면 방화벽·봇 차단 규칙이 점검 요청을 막는지 확인하세요.");
        bool https = final.Scheme == "https";
        Add(l, "https", A, https, "high", "HTTPS 로 접속됨",
            https ? "최종 주소가 https 입니다." : (httpsWorks ? "https 로 들어가도 http 주소로 넘깁니다." : "https 로 접속할 수 없습니다."),
            "http 는 오가는 내용이 암호화되지 않아, 같은 와이파이에 있는 사람이 로그인 정보나 입력값을 볼 수 있습니다.",
            "인증서를 설치해 https 를 켜세요. Cloudflare 나 Let's Encrypt 를 쓰면 무료입니다.");

        if (httpsWorks && plainHttp != null)
        {
            string loc = plainHttp.Header("Location");
            bool redirects = plainHttp.Status is 301 or 302 or 307 or 308 && loc.StartsWith("https://", StringComparison.OrdinalIgnoreCase);
            Add(l, "http-redirect", A, redirects, "mid", "http 로 들어오면 https 로 넘김",
                redirects ? $"http 요청에 {plainHttp.Status} 로 https 주소를 돌려줍니다." : $"http 요청에 {plainHttp.Status} 로 응답하고 https 로 넘기지 않습니다.",
                "주소창에 도메인만 치거나 옛 링크로 들어온 방문자는 암호화되지 않은 http 로 사이트를 쓰게 됩니다.",
                "http 요청을 https 주소로 301 리디렉션하세요. Cloudflare 는 'Always Use HTTPS' 를 켜면 됩니다.");
        }

        if (tls.Seen)
        {
            int days = (int)Math.Floor((tls.NotAfter - DateTime.UtcNow).TotalDays);
            bool valid = tls.Errors == SslPolicyErrors.None;
            Add(l, "cert", A, valid && days >= 14, days < 0 || !valid ? "high" : "mid", "인증서가 올바르고 만료가 멀었음",
                valid ? $"{tls.Issuer} 발급, {days}일 뒤 만료 ({tls.NotAfter:yyyy-MM-dd})" : $"브라우저가 믿지 않는 인증서입니다 ({tls.Errors}).",
                "인증서가 만료되거나 잘못되면 방문자 화면에 '안전하지 않음' 경고가 뜨고 대부분 그대로 나갑니다.",
                valid ? "자동 갱신이 켜져 있는지 확인하세요." : "도메인 이름과 맞는, 공인 기관이 발급한 인증서로 바꾸세요.");
        }

        if (https)
        {
            var hsts = Regex.Match(p.Header("Strict-Transport-Security"), @"max-age\s*=\s*(\d+)", RegexOptions.IgnoreCase);
            long age = hsts.Success ? long.Parse(hsts.Groups[1].Value) : 0;
            Add(l, "hsts", A, age >= 15552000, "mid", "HSTS 로 https 만 쓰게 함",
                hsts.Success ? $"max-age={age} ({age / 86400}일)" : "Strict-Transport-Security 헤더가 없습니다.",
                "없으면 처음 접속하는 순간 http 로 가로채여 가짜 사이트로 넘어갈 수 있습니다.",
                "응답 헤더에 Strict-Transport-Security: max-age=31536000 을 넣으세요 (180일 이상 권장).");
        }

        string csp = p.Header("Content-Security-Policy");
        Add(l, "csp", A, csp != "", "mid", "콘텐츠 보안 정책(CSP) 있음",
            csp != "" ? Cut(csp, 160) : "Content-Security-Policy 헤더가 없습니다.",
            "CSP 가 없으면 어딘가에 악성 스크립트가 끼어들었을 때 브라우저가 막아 주지 못합니다.",
            "Content-Security-Policy 헤더로 스크립트를 불러올 수 있는 곳을 정하세요. 처음엔 Content-Security-Policy-Report-Only 로 시험해 보면 안전합니다.");

        bool frameOk = p.Header("X-Frame-Options") != "" || csp.Contains("frame-ancestors", StringComparison.OrdinalIgnoreCase);
        Add(l, "clickjack", A, frameOk, "mid", "다른 사이트가 이 페이지를 몰래 끼워 넣지 못함",
            frameOk ? "X-Frame-Options 또는 CSP frame-ancestors 가 있습니다." : "X-Frame-Options 와 CSP frame-ancestors 가 모두 없습니다.",
            "공격 사이트가 이 페이지를 투명하게 덮어 씌워, 방문자가 모르는 사이 버튼을 누르게 만들 수 있습니다(클릭재킹).",
            "X-Frame-Options: SAMEORIGIN 또는 CSP 에 frame-ancestors 'self' 를 넣으세요.");

        bool nosniff = p.Header("X-Content-Type-Options").Contains("nosniff", StringComparison.OrdinalIgnoreCase);
        Add(l, "nosniff", A, nosniff, "low", "파일 종류 추측 막기(nosniff)",
            nosniff ? "X-Content-Type-Options: nosniff" : "X-Content-Type-Options 헤더가 없습니다.",
            "브라우저가 파일 종류를 멋대로 추측해, 올린 그림 파일을 스크립트로 실행하는 일이 생길 수 있습니다.",
            "X-Content-Type-Options: nosniff 헤더를 넣으세요.");

        string rp = p.Header("Referrer-Policy");
        bool rpLeaks = rp.Contains("unsafe-url", StringComparison.OrdinalIgnoreCase);
        Add(l, "referrer", A, rp != "" && !rpLeaks, "low", "다른 사이트로 넘길 주소 정보 제한",
            rp == "" ? "Referrer-Policy 헤더가 없습니다 (브라우저 기본값을 따름)." : rpLeaks ? "Referrer-Policy: " + rp + " — 전체 주소를 다른 사이트에 그대로 넘깁니다." : "Referrer-Policy: " + rp,
            "링크를 누를 때 지금 페이지의 전체 주소(검색어·토큰 포함)가 상대 사이트에 넘어갈 수 있습니다.",
            "Referrer-Policy: strict-origin-when-cross-origin 을 넣으세요.");

        string sv = (p.Header("Server") + " " + p.Header("X-Powered-By")).Trim();
        bool leaks = Regex.IsMatch(sv, @"\d+\.\d+");
        Add(l, "server-version", A, !leaks, "low", "서버 프로그램 버전을 숨김",
            leaks ? "응답 헤더에 버전이 보입니다: " + Cut(sv, 80) : (sv == "" ? "버전 정보가 없습니다." : "이름만 보이고 버전은 없습니다: " + Cut(sv, 80)),
            "버전이 보이면 그 버전에 알려진 취약점을 노리는 자동 공격의 목표가 되기 쉽습니다.",
            "웹 서버 설정에서 버전 표시를 끄세요 (nginx: server_tokens off, IIS·ASP.NET: X-Powered-By 제거).");

        if (p.Cookies.Count > 0)
        {
            var bad = new List<string>();
            foreach (var ck in p.Cookies)
            {
                string name = ck.Split('=')[0].Trim();
                var miss = new List<string>();
                if (https && !Regex.IsMatch(ck, @";\s*secure\b", RegexOptions.IgnoreCase)) miss.Add("Secure");
                if (!Regex.IsMatch(ck, @";\s*httponly\b", RegexOptions.IgnoreCase)) miss.Add("HttpOnly");
                if (!Regex.IsMatch(ck, @";\s*samesite\s*=", RegexOptions.IgnoreCase)) miss.Add("SameSite");
                if (miss.Count > 0) bad.Add($"{Cut(name, 40)} ({string.Join("·", miss)} 없음)");
            }
            Add(l, "cookies", A, bad.Count == 0, "mid", "쿠키 보안 설정",
                bad.Count == 0 ? $"쿠키 {p.Cookies.Count}개 모두 Secure·HttpOnly·SameSite 가 있습니다." : string.Join(", ", bad.Take(5)),
                "HttpOnly 가 없으면 끼어든 스크립트가 로그인 쿠키를 훔칠 수 있고, Secure 가 없으면 http 로 새어 나갑니다. 다만 화면 설정처럼 자바스크립트가 읽어야 하는 쿠키는 HttpOnly 가 없어도 괜찮습니다.",
                "로그인·세션 쿠키에는 Secure; HttpOnly; SameSite=Lax 를 붙이세요.");
        }

        if (https && html.Tags.Count > 0)
        {
            var mixed = html.Tags.Where(t => t.Name is "script" or "img" or "iframe" or "audio" or "video" or "source" or "embed" && t.Attr("src").StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                                          || t.Name == "link" && t.Attr("rel").Contains("stylesheet", StringComparison.OrdinalIgnoreCase) && t.Attr("href").StartsWith("http://", StringComparison.OrdinalIgnoreCase))
                                 .Select(t => t.Attr("src") != "" ? t.Attr("src") : t.Attr("href")).Distinct().ToList();
            bool scriptMixed = html.Tags.Any(t => t.Name == "script" && t.Attr("src").StartsWith("http://", StringComparison.OrdinalIgnoreCase));
            Add(l, "mixed", A, mixed.Count == 0, scriptMixed ? "high" : "mid", "https 페이지가 http 자료를 부르지 않음",
                mixed.Count == 0 ? "http 로 불러오는 자료가 없습니다." : $"{mixed.Count}개: " + string.Join(", ", mixed.Take(3).Select(x => Cut(x, 70))),
                "https 페이지 안에서 http 로 스크립트를 부르면 중간에서 바꿔치기할 수 있습니다. 브라우저는 대부분 이런 자료를 막아 화면이 깨집니다.",
                "자료 주소를 https 로 바꾸세요. 그 서버가 https 를 지원하지 않으면 파일을 내 서버로 옮기세요.");
        }
    }

    // 검색 노출
    static void CheckSeo(List<XrayCheck> l, Page p, Html h, string robotsTxt, Page robots, Page sitemap)
    {
        const string A = "검색 노출";
        string title = h.Title;
        Add(l, "title", A, title.Length is >= 10 and <= 60, "mid", "페이지 제목이 알맞은 길이",
            title == "" ? "<title> 이 없습니다." : $"{title.Length}자: {Cut(title, 80)}",
            "검색 결과와 브라우저 탭에 보이는 이름입니다. 너무 짧으면 무슨 사이트인지 모르고, 60자가 넘으면 잘립니다.",
            "사이트 이름과 핵심 내용을 담아 10~60자로 쓰세요.");

        string desc = h.Meta("description");
        Add(l, "description", A, desc.Length is >= 50 and <= 160, "low", "검색 결과 설명(meta description)",
            desc == "" ? "meta description 이 없습니다." : $"{desc.Length}자: {Cut(desc, 100)}",
            "없으면 검색엔진이 본문에서 아무 문장이나 골라 설명으로 보여 줍니다.",
            "페이지 내용을 50~160자로 요약한 <meta name=\"description\"> 을 넣으세요.");

        string canon = h.Tags.FirstOrDefault(t => t.Name == "link" && t.Attr("rel").Equals("canonical", StringComparison.OrdinalIgnoreCase))?.Attr("href") ?? "";
        Add(l, "canonical", A, canon != "", "low", "대표 주소(canonical) 지정",
            canon != "" ? Cut(canon, 100) : "<link rel=\"canonical\"> 이 없습니다.",
            "같은 페이지가 여러 주소(www 유무, 끝 / 유무, 추적용 꼬리표)로 열리면 검색 점수가 나뉩니다.",
            "<link rel=\"canonical\" href=\"대표 주소\"> 를 넣으세요.");

        string ogTitle = h.Meta("og:title"), ogImage = h.Meta("og:image");
        Add(l, "og", A, ogTitle != "" && ogImage != "", "low", "공유 미리보기(Open Graph)",
            $"og:title {(ogTitle != "" ? "있음" : "없음")}, og:image {(ogImage != "" ? "있음" : "없음")}",
            "카카오톡·페이스북 등에 링크를 붙였을 때 제목과 그림 없이 밋밋하게 나옵니다.",
            "og:title, og:description, og:image(1200×630 권장) 를 넣으세요.");

        string robotsMeta = (h.Meta("robots") + " " + p.Header("X-Robots-Tag")).ToLowerInvariant();
        bool noindex = robotsMeta.Contains("noindex");
        Add(l, "noindex", A, !noindex, "mid", "검색 결과에 나올 수 있음 (noindex 없음)",
            noindex ? "noindex 가 걸려 있습니다: " + Cut(robotsMeta.Trim(), 80) : "noindex 가 없습니다.",
            "noindex 가 있으면 검색엔진이 이 페이지를 결과에서 뺍니다. 로그인·관리 화면이라면 일부러 건 것이니 괜찮습니다.",
            "검색에 나와야 하는 페이지라면 meta robots 와 X-Robots-Tag 에서 noindex 를 지우세요.");

        bool hasRobots = robots is { Status: 200 } && !robots.Header("Content-Type").Contains("html", StringComparison.OrdinalIgnoreCase);
        // 모든 검색엔진(User-agent: *) 묶음에 Disallow: / 가 있는지, 그 묶음에 Allow 예외가 있는지
        var star = Regex.Match(robotsTxt, @"(?ims)^\s*user-agent\s*:\s*\*\s*$((?:(?!^\s*user-agent).)*)");
        bool blocksAll = star.Success && Regex.IsMatch(star.Groups[1].Value, @"(?im)^\s*disallow\s*:\s*/\s*$");
        var allows = star.Success ? Regex.Matches(star.Groups[1].Value, @"(?im)^\s*allow\s*:\s*(\S+)").Select(m => m.Groups[1].Value).ToList() : new List<string>();
        Add(l, "robots", A, hasRobots && !blocksAll, blocksAll && allows.Count == 0 ? "high" : blocksAll ? "mid" : "low", "robots.txt 가 있고 사이트를 막지 않음",
            !hasRobots ? "robots.txt 가 없습니다." : blocksAll && allows.Count == 0 ? "모든 검색엔진에 Disallow: / (사이트 전체 차단) 입니다."
                : blocksAll ? $"기본은 전체 차단(Disallow: /)이고 일부만 허용합니다: {string.Join(", ", allows.Take(4))}" : "robots.txt 가 있습니다.",
            blocksAll ? "사이트 전체가 검색엔진에 막혀 있어 검색 결과에 나오지 않습니다." : "없어도 수집은 되지만, 사이트맵 위치를 알려 주고 수집하지 말 곳을 정할 수 없습니다.",
            blocksAll ? "공개 사이트라면 Disallow: / 를 지우세요." : "사이트 맨 위에 robots.txt 를 두고 Sitemap: 줄로 사이트맵 주소를 적으세요.");

        bool hasMap = sitemap is { Status: 200 } && (sitemap.Body.Contains("<urlset", StringComparison.OrdinalIgnoreCase) || sitemap.Body.Contains("<sitemapindex", StringComparison.OrdinalIgnoreCase));
        int urls = hasMap ? Regex.Matches(sitemap.Body, "<loc>", RegexOptions.IgnoreCase).Count : 0;
        Add(l, "sitemap", A, hasMap, "low", "사이트맵 있음",
            hasMap ? $"{sitemap.Url} (주소 {urls}개)" : "사이트맵을 찾지 못했습니다 (robots.txt 의 Sitemap 줄과 /sitemap.xml 확인).",
            "검색엔진이 새 페이지를 늦게 찾거나 아예 못 찾을 수 있습니다.",
            "공개 페이지 주소를 모은 sitemap.xml 을 만들고 robots.txt 와 검색엔진 웹마스터 도구에 등록하세요.");

        int h1 = h.Tags.Count(t => t.Name == "h1");
        Add(l, "h1", A, h1 == 1, "low", "큰 제목(h1)이 하나",
            $"h1 이 {h1}개 있습니다.",
            "h1 은 페이지의 주제를 알려 주는 제목입니다. 없거나 여러 개면 검색엔진과 화면 낭독기가 주제를 헷갈립니다.",
            "페이지마다 주제를 담은 h1 을 하나만 두세요.");
    }

    // 속도
    static void CheckSpeed(List<XrayCheck> l, Page p, Html h, bool isHtml)
    {
        const string A = "속도";
        Add(l, "ttfb", A, p.Ms <= 600, p.Ms > 1500 ? "mid" : "low", "서버 응답이 빠름",
            $"첫 응답까지 {p.Ms}ms (점검 서버는 한국에 있음)",
            "서버 응답이 늦으면 화면이 그려지기 시작하는 시간도 그만큼 늦어집니다. 1초가 넘으면 이탈이 크게 늘어납니다.",
            "자주 바뀌지 않는 페이지는 캐시하고, 느린 데이터베이스 조회나 외부 API 호출을 줄이세요.");

        int kb = p.Body.Length / 1024;
        if (isHtml)
            Add(l, "html-size", A, kb <= 300, "low", "HTML 크기가 적당함",
                $"압축 풀었을 때 약 {kb}KB" + (p.Truncated ? " (2MB 에서 끊음)" : ""),
                "HTML 이 크면 휴대폰 데이터로 받을 때 느리고, 화면이 늦게 나옵니다.",
                "페이지에 넣은 큰 데이터·인라인 그림(base64)을 별도 파일로 빼세요.");

        string enc = p.Header("Content-Encoding").ToLowerInvariant();
        bool compressed = enc.Contains("gzip") || enc.Contains("br");
        if (p.Body.Length > 1024)
            Add(l, "compression", A, compressed, "mid", "전송할 때 압축함",
                compressed ? $"{enc} 압축 ({p.RawBytes / 1024}KB 로 전송)" : $"압축 없이 {p.RawBytes / 1024}KB 를 그대로 보냅니다.",
                "글자 위주의 HTML·CSS·JS 는 압축하면 크기가 70~90% 줄어듭니다.",
                "웹 서버에서 gzip 또는 brotli 압축을 켜세요. Cloudflare 를 쓰면 자동입니다.");

        if (isHtml)
        {
            // <head> 안에서 async·defer 없이 불러오는 외부 스크립트 = 화면 그리기를 멈춤
            var blocking = h.HeadTags.Where(t => t.Name == "script" && t.Attr("src") != "" && !t.Has("async") && !t.Has("defer") && !t.Attr("type").Equals("module", StringComparison.OrdinalIgnoreCase)).ToList();
            Add(l, "render-blocking", A, blocking.Count <= 2, "low", "화면 그리기를 막는 스크립트가 적음",
                $"<head> 에서 async·defer 없이 부르는 스크립트 {blocking.Count}개" + (blocking.Count > 0 ? ": " + string.Join(", ", blocking.Take(3).Select(t => Cut(t.Attr("src"), 50))) : ""),
                "브라우저는 이 스크립트를 다 받을 때까지 화면을 그리지 않고 기다립니다.",
                "화면에 꼭 먼저 필요하지 않은 스크립트에는 defer 를 붙이세요.");

            var imgs = h.Tags.Where(t => t.Name == "img").ToList();
            if (imgs.Count >= 6)
            {
                int lazy = imgs.Count(t => t.Attr("loading").Equals("lazy", StringComparison.OrdinalIgnoreCase));
                Add(l, "lazy-img", A, lazy > 0, "low", "아래쪽 그림은 나중에 불러옴",
                    $"그림 {imgs.Count}개 중 loading=\"lazy\" {lazy}개",
                    "첫 화면에 보이지 않는 그림까지 한꺼번에 받으면 첫 화면이 늦게 뜹니다.",
                    "첫 화면 아래에 있는 <img> 에 loading=\"lazy\" 를 붙이세요.");
            }
        }
    }

    // 접근성
    static void CheckA11y(List<XrayCheck> l, Html h)
    {
        const string A = "접근성";
        var html = h.Tags.FirstOrDefault(t => t.Name == "html");
        string lang = html?.Attr("lang") ?? "";
        Add(l, "lang", A, lang != "", "mid", "페이지 언어 지정",
            lang != "" ? $"lang=\"{Cut(lang, 20)}\"" : "<html> 에 lang 이 없습니다.",
            "화면 낭독기가 한국어 글을 영어 발음으로 읽는 등 엉뚱하게 읽습니다. 번역 기능도 언어를 잘못 짚습니다.",
            "<html lang=\"ko\"> 처럼 언어를 적으세요.");

        string vp = h.Meta("viewport");
        bool viewport = vp.Contains("device-width", StringComparison.OrdinalIgnoreCase);
        Add(l, "viewport", A, viewport, "mid", "휴대폰 화면 맞춤(viewport)",
            vp == "" ? "<meta name=\"viewport\"> 가 없습니다." : viewport ? "viewport: " + Cut(vp, 80) : $"viewport: {Cut(vp, 60)} — 화면 폭에 맞추지 않고 고정 폭으로 그립니다.",
            "없으면 휴대폰에서 PC 화면을 작게 줄여 보여 줘서 글자를 읽으려면 확대해야 합니다.",
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> 을 넣으세요.");

        var imgs = h.Tags.Where(t => t.Name == "img").ToList();
        if (imgs.Count > 0)
        {
            var noAlt = imgs.Where(t => !t.Has("alt") && t.Attr("role") != "presentation" && t.Attr("aria-hidden") != "true").ToList();
            Add(l, "img-alt", A, noAlt.Count == 0, "mid", "그림에 대체 문구(alt)",
                noAlt.Count == 0 ? $"그림 {imgs.Count}개 모두 alt 가 있습니다." : $"그림 {imgs.Count}개 중 {noAlt.Count}개에 alt 가 없습니다: " + string.Join(", ", noAlt.Take(3).Select(t => Cut(t.Attr("src"), 50))),
                "앞이 보이지 않는 사용자는 그림 내용을 알 수 없고, 화면 낭독기가 파일 이름을 그대로 읽습니다.",
                "뜻이 있는 그림은 내용을 alt 로 적고, 꾸밈용 그림은 alt=\"\" 로 비워 두세요.");
        }

        var unlabeled = h.UnlabeledInputs;
        if (h.InputCount > 0)
            Add(l, "labels", A, unlabeled.Count == 0, "mid", "입력칸마다 이름표",
                unlabeled.Count == 0 ? $"입력칸 {h.InputCount}개 모두 이름표가 있습니다." : $"입력칸 {h.InputCount}개 중 {unlabeled.Count}개에 이름표가 없습니다: " + string.Join(", ", unlabeled.Take(3)),
                "화면 낭독기는 '편집 가능한 글자'라고만 읽어 무엇을 넣는 칸인지 알 수 없습니다. placeholder 는 이름표를 대신하지 못합니다.",
                "<label for=\"칸의 id\"> 로 이름을 붙이거나, 보이는 이름표가 없다면 aria-label 을 넣으세요.");

        var levels = h.Tags.Where(t => t.Name.Length == 2 && t.Name[0] == 'h' && char.IsDigit(t.Name[1])).Select(t => t.Name[1] - '0').ToList();
        string skip = null;
        for (int i = 1; i < levels.Count; i++) if (levels[i] > levels[i - 1] + 1) { skip = $"h{levels[i - 1]} 다음에 h{levels[i]}"; break; }
        if (levels.Count > 1)
            Add(l, "heading-order", A, skip == null, "low", "제목 단계를 건너뛰지 않음",
                skip == null ? $"제목 {levels.Count}개가 순서대로 이어집니다." : skip + " 이 옵니다.",
                "화면 낭독기 사용자는 제목 목록으로 페이지를 훑습니다. 단계가 빠지면 내용 구조를 잘못 이해합니다.",
                "글자 크기는 CSS 로 바꾸고, 제목 단계는 h1→h2→h3 순서를 지키세요.");
    }
}

// ── HTML 에서 필요한 태그만 뽑는 작은 파서 ───────────────────
// shortcut: 정규식으로 여는 태그만 읽음 (완전한 HTML 파서 아님). 점검 항목이 늘어 구조 분석이 필요해지면 AngleSharp 도입
public class Html
{
    public class Tag
    {
        public string Name; public Dictionary<string, string> A = new(StringComparer.OrdinalIgnoreCase);
        public string Attr(string k) => A.TryGetValue(k, out var v) ? v : "";
        public bool Has(string k) => A.ContainsKey(k);
    }
    static readonly Regex TagRx = new(@"<([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>""']|""[^""]*""|'[^']*')*)>|</([a-zA-Z][a-zA-Z0-9]*)\s*>", RegexOptions.Compiled);
    static readonly Regex AttrRx = new(@"([^\s=/>""']+)(?:\s*=\s*(?:""([^""]*)""|'([^']*)'|([^\s>]+)))?", RegexOptions.Compiled);
    static readonly Regex Noise = new(@"<!--.*?-->|(<(script|style|template|textarea)\b[^>]*>).*?(</\2\s*>)", RegexOptions.Compiled | RegexOptions.Singleline | RegexOptions.IgnoreCase);

    public List<Tag> Tags = new();       // 모든 여는 태그 (문서 순서)
    public List<Tag> HeadTags = new();   // </head> 전까지
    public string Title = "";
    public int InputCount;
    public List<string> UnlabeledInputs = new();

    public Html(string src)
    {
        // 주석은 지우고, script·style 등은 내용만 지움 (태그의 src 같은 속성은 남김)
        string s = Noise.Replace(src ?? "", m => m.Groups[1].Success ? m.Groups[1].Value + m.Groups[3].Value : "");
        var t = Regex.Match(s, @"<title[^>]*>(.*?)</title>", RegexOptions.Singleline | RegexOptions.IgnoreCase);
        if (t.Success) Title = WebUtility.HtmlDecode(Regex.Replace(t.Groups[1].Value, @"\s+", " ")).Trim();

        bool inHead = true; int labelDepth = 0;
        var labelFor = new HashSet<string>(StringComparer.Ordinal);
        var inputs = new List<(Tag tag, bool wrapped)>();
        foreach (Match m in TagRx.Matches(s))
        {
            if (m.Groups[3].Success)   // 닫는 태그
            {
                string close = m.Groups[3].Value.ToLowerInvariant();
                if (close == "head") inHead = false;
                if (close == "label" && labelDepth > 0) labelDepth--;
                continue;
            }
            var tag = new Tag { Name = m.Groups[1].Value.ToLowerInvariant() };
            foreach (Match a in AttrRx.Matches(m.Groups[2].Value))
            {
                string v = a.Groups[2].Success ? a.Groups[2].Value : a.Groups[3].Success ? a.Groups[3].Value : a.Groups[4].Value;
                tag.A.TryAdd(a.Groups[1].Value, WebUtility.HtmlDecode(v).Trim());
            }
            if (tag.Name == "body") inHead = false;
            Tags.Add(tag);
            if (inHead) HeadTags.Add(tag);
            if (tag.Name == "label") { labelDepth++; if (tag.Attr("for") != "") labelFor.Add(tag.Attr("for")); }
            bool field = tag.Name is "select" or "textarea" || tag.Name == "input" && !(tag.Attr("type").ToLowerInvariant() is "hidden" or "submit" or "button" or "image" or "reset");
            if (field) inputs.Add((tag, labelDepth > 0));
            if (Tags.Count > 20000) break;   // 비정상적으로 큰 문서 방어
        }
        InputCount = inputs.Count;
        foreach (var (tag, wrapped) in inputs)
        {
            bool ok = wrapped || tag.Attr("aria-label") != "" || tag.Attr("aria-labelledby") != "" || tag.Attr("title") != ""
                      || (tag.Attr("id") != "" && labelFor.Contains(tag.Attr("id")));
            if (!ok) UnlabeledInputs.Add(tag.Attr("name") != "" ? $"name=\"{tag.Attr("name")}\"" : tag.Attr("placeholder") != "" ? $"\"{tag.Attr("placeholder")}\"" : "<" + tag.Name + ">");
        }
    }

    /// <summary>&lt;meta name|property="key" content&gt; 의 content</summary>
    public string Meta(string key) =>
        Tags.FirstOrDefault(t => t.Name == "meta" && (t.Attr("name").Equals(key, StringComparison.OrdinalIgnoreCase) || t.Attr("property").Equals(key, StringComparison.OrdinalIgnoreCase)))?.Attr("content") ?? "";
}
