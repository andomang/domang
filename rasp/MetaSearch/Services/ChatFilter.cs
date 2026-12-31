// ============================================================
// ChatFilter.cs - 채팅 욕설 가리기·링크 막기 (포켓몬스터 아스테라 채팅, AsteraChat.cs 에서 씀)
//   * 욕설: 띄어쓰기·숫자·기호를 뺀 글자만 모아서 단어 목록과 비교 → 걸린 부분을 원문에서 * 로 바꿈
//     ("시 발", "시1발", "씨.발" 처럼 사이에 끼워 넣어 피하는 것도 걸림)
//     shortcut: 단어 목록 방식이라 새로운 변형(초성 섞기 등)은 못 거름. 걸리지 않는 욕이 보이면 Bad 에 추가
//   * 오탐 방지: "시발점"처럼 욕이 들어 있지만 평범한 낱말은 Allow 로 빼 줌
//   * 링크: 주소(http, www, .com 등)가 보이면 보내기 자체를 막음 (광고·피싱 스팸)
// ============================================================
using System.Text;
using System.Text.RegularExpressions;

namespace MetaSearch.Services;

public static class ChatFilter
{
    // 가릴 말 (소문자, 띄어쓰기 없이). 짧은 말일수록 평범한 낱말에 섞일 수 있어 조심해서 넣음
    //   예: "세끼"(하루 세끼), "보지"(보지 마), "자지"(자지 마), "미친"(미친 듯이) 은 일부러 뺌
    static readonly string[] Bad =
    {
        "시발", "씨발", "씨바", "씨빨", "시빨", "씨팔", "시팔", "쉬발", "쉬바", "슈발", "싀발", "씹",
        "ㅅㅂ", "ㅆㅂ", "ㅅㅍ", "ㅆㅍ", "ㅂㅅ", "ㅄ", "병신", "븅신", "빙신", "병쉰",
        "좆", "좃", "존나", "졸라", "존니", "ㅈㄴ", "조까", "ㅈㄹ", "지랄", "염병", "엠창",
        "개새", "개색", "개세끼", "개쌔", "새끼", "쌔끼", "색기", "섀끼", "ㅅㄲ",
        "미친놈", "미친년", "미친새", "미친개", "ㅁㅊ",
        "니애미", "니엄마", "니어미", "느금", "느개비", "애미뒤", "애비뒤",
        "썅", "쌍년", "쌍놈", "걸레년", "창녀", "화냥",
        "한남충", "김치녀", "틀딱", "급식충", "장애새", "섹스", "야동",
        "fuck", "fuk", "shit", "bitch", "asshole", "pussy", "nigger", "니거",
    };
    // 욕이 들어 있지만 평범한 낱말 (이 안에 걸린 부분은 가리지 않음)
    static readonly string[] Allow = { "시발점", "시발역" };

    // 주소처럼 보이는 것: http(s)://, www., discord.gg, 흔한 도메인 끝
    static readonly Regex Link = new(
        @"(https?://|www\.|discord\.gg|[a-z0-9-]+\.(com|net|org|kr|io|gg|me|xyz|ly|co|site|shop|link|app|tv)\b)",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>주소가 들어 있으면 true (띄어쓰기로 쪼갠 "www. abc. com" 도 봄)</summary>
    public static bool HasLink(string s) => Link.IsMatch(s) || Link.IsMatch(s.Replace(" ", ""));

    /// <summary>욕설 부분을 * 로 바꾼 글. 하나라도 걸리면 hit = true</summary>
    public static string Mask(string s, out bool hit)
    {
        // 비교용 글자만 모음: 띄어쓰기·숫자·문장부호·기호는 빼고, 각 글자가 원문 몇 번째였는지 기억
        var norm = new StringBuilder(s.Length);
        var pos = new List<int>(s.Length);
        for (int i = 0; i < s.Length; i++)
        {
            char c = char.ToLowerInvariant(s[i]);
            if (char.IsWhiteSpace(c) || char.IsDigit(c) || char.IsPunctuation(c) || char.IsSymbol(c)) continue;
            norm.Append(c); pos.Add(i);
        }
        string n = norm.ToString();
        var cover = new bool[s.Length];
        hit = false;
        foreach (var bad in Bad)
        {
            for (int at = n.IndexOf(bad, StringComparison.Ordinal); at >= 0; at = n.IndexOf(bad, at + 1, StringComparison.Ordinal))
            {
                if (Allowed(n, at)) continue;
                // 걸린 첫 글자 ~ 끝 글자 사이의 원문 전체(끼워 넣은 숫자·기호 포함)를 가림
                for (int k = pos[at]; k <= pos[at + bad.Length - 1]; k++) cover[k] = true;
                hit = true;
            }
        }
        if (!hit) return s;
        var outp = s.ToCharArray();
        for (int k = 0; k < outp.Length; k++) if (cover[k] && !char.IsWhiteSpace(outp[k])) outp[k] = '*';
        return new string(outp);
    }

    // n 의 at 번째 글자가 Allow 낱말 안에 있으면 true
    static bool Allowed(string n, int at)
    {
        foreach (var a in Allow)
            for (int j = n.IndexOf(a, StringComparison.Ordinal); j >= 0; j = n.IndexOf(a, j + 1, StringComparison.Ordinal))
                if (j <= at && at < j + a.Length) return true;
        return false;
    }
}
