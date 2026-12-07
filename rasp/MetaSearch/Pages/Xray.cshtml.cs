using MetaSearch.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace MetaSearch.Pages;

/// <summary>SiteXray (/xray): 주소 입력 → 점검 → /xray/{id} 결과 화면</summary>
public class XrayModel : PageModel
{
    private readonly XrayService _xray;
    public XrayModel(XrayService xray) => _xray = xray;

    /// <summary>입력한 주소 (폼)</summary>
    [BindProperty] public string Target { get; set; }
    /// <summary>다시 점검 (true 면 10분 캐시를 건너뛰고 새로 점검)</summary>
    [BindProperty] public bool Fresh { get; set; }
    /// <summary>점검 실패 문구 (사용자에게 그대로 보임)</summary>
    public string Error { get; private set; }
    /// <summary>로그인한 회원 아이디 (없으면 null → 점검 대신 로그인 안내)</summary>
    public string Member => HttpContext.Session.GetString("UserID");
    /// <summary>결과 화면일 때의 점검 결과</summary>
    public XrayStored Result { get; private set; }

    public IActionResult OnGet(string id)
    {
        if (id == null) return Page();
        Result = _xray.Get(id);
        return Result == null ? NotFound() : Page();
    }

    public async Task<IActionResult> OnPostAsync()
    {
        // 새 점검은 회원만 (결과 링크 보기는 누구나). 로그인하면 이 화면으로 돌아옴
        if (string.IsNullOrEmpty(Member)) return Redirect("/signin?returnUrl=/xray");
        try
        {
            // 횟수 제한은 회원 기준 (IP 를 바꿔도 한 시간 5곳)
            string id = await _xray.ScanAsync(Target, "member:" + Member, Fresh, HttpContext.RequestAborted);
            return Redirect("/xray/" + id);   // 새로고침해도 다시 점검하지 않게 결과 주소로 넘김
        }
        catch (XrayException e)
        {
            Error = e.Message;
            // 결과 화면에서 다시 점검하다 실패하면 그 결과를 그대로 두고 오류만 보여 줌
            var id = RouteData.Values["id"] as string;
            if (id != null) Result = _xray.Get(id);
            return Page();
        }
    }
}
