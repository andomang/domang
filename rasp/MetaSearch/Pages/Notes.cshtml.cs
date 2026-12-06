using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace MetaSearch.Pages;

/// <summary>
/// 개발 노트 (/notes 목록, /notes/{slug} 글)
///   글은 Notes/{slug}.html 파일 하나씩. 맨 위 주석에 제목·요약·날짜·태그를 적고, 그 아래가 본문 HTML
///   (글은 직접 써서 배포하는 신뢰된 파일이라 본문 HTML을 그대로 출력함 — 회원 입력을 여기에 넣지 말 것)
/// </summary>
public class NotesModel : PageModel
{
    /// <summary>전체 글 (최신 날짜 먼저)</summary>
    public IReadOnlyList<Note> All => NoteStore.All;
    /// <summary>지금 보는 글 (목록 화면이면 null)</summary>
    public Note? Current { get; private set; }

    public IActionResult OnGet(string? slug)
    {
        if (string.IsNullOrEmpty(slug)) return Page();
        Current = NoteStore.Find(slug);
        return Current == null ? NotFound() : Page();
    }
}

/// <summary>노트 한 편</summary>
public record Note(string Slug, string Title, string Summary, DateTime Date, string[] Tags, string Html, int Minutes);

/// <summary>Notes 폴더의 글을 서버 시작 후 처음 쓸 때 한 번 읽어 둠 (글은 배포로만 바뀜)</summary>
public static class NoteStore
{
    // 맨 위 <!-- ... --> 머리말 / 그 안의 "키: 값" 줄
    private static readonly Regex Head = new(@"^\s*<!--(.*?)-->", RegexOptions.Singleline);
    private static readonly Regex Field = new(@"^\s*(\w+)\s*:\s*(.+?)\s*$", RegexOptions.Multiline);
    // 주소에 쓸 수 있는 글 이름 (영문 소문자·숫자·하이픈) — 이상한 주소로 파일을 찾지 않게
    private static readonly Regex SlugOk = new(@"^[a-z0-9-]{1,80}$");

    private static readonly Lazy<IReadOnlyList<Note>> _all = new(Load);
    public static IReadOnlyList<Note> All => _all.Value;

    public static Note? Find(string slug) => SlugOk.IsMatch(slug) ? All.FirstOrDefault(n => n.Slug == slug) : null;

    private static IReadOnlyList<Note> Load()
    {
        string dir = Path.Combine(AppContext.BaseDirectory, "Notes");
        if (!Directory.Exists(dir)) return Array.Empty<Note>();
        var list = new List<Note>();
        foreach (var path in Directory.GetFiles(dir, "*.html"))
        {
            string slug = Path.GetFileNameWithoutExtension(path);
            if (!SlugOk.IsMatch(slug)) continue;
            string text = File.ReadAllText(path);
            var m = Head.Match(text);
            if (!m.Success) { Console.WriteLine($"[Notes] 머리말 없음: {slug}"); continue; }
            var f = Field.Matches(m.Groups[1].Value).ToDictionary(x => x.Groups[1].Value, x => x.Groups[2].Value);
            if (!f.TryGetValue("title", out var title) || !f.TryGetValue("date", out var ds) || !DateTime.TryParse(ds, out var date))
            { Console.WriteLine($"[Notes] 제목·날짜 없음: {slug}"); continue; }
            string body = text[m.Length..].Trim();
            // 읽는 시간: 태그를 뺀 글자 수 / 분당 약 500자
            int chars = Regex.Replace(body, "<[^>]+>", "").Count(c => !char.IsWhiteSpace(c));
            var tags = f.TryGetValue("tags", out var t) ? t.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries) : Array.Empty<string>();
            list.Add(new Note(slug, title, f.GetValueOrDefault("summary", ""), date, tags, body, Math.Max(1, (int)Math.Round(chars / 500.0))));
        }
        // 최신 글 먼저. date 에 시각을 적으면(예: 2026-12-07 08:45) 같은 날 글도 쓴 순서대로 놓임 — 화면·사이트맵에는 날짜만 보임
        return list.OrderByDescending(n => n.Date).ThenBy(n => n.Slug).ToList();
    }
}
