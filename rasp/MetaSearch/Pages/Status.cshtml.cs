using MetaSearch.Services;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace MetaSearch.Pages;

/// <summary>서버 상태 페이지 (/status): StatusMonitor 가 1분마다 쌓은 기록을 보여 줌</summary>
public class StatusModel : PageModel
{
    private readonly StatusMonitor _monitor;
    public StatusModel(StatusMonitor monitor) => _monitor = monitor;

    /// <summary>집계 결과. DB 를 못 읽으면 null → 화면에 '기록을 불러오지 못함' 표시</summary>
    public StatusReport Report { get; private set; }

    public void OnGet()
    {
        // 집계는 모니터가 1분 캐시하므로 여기서는 브라우저·Cloudflare 가 저장하지 않게만 함
        Response.Headers.CacheControl = "no-cache";
        Report = _monitor.GetReport();
    }
}
