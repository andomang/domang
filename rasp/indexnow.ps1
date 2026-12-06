# ============================================================
# indexnow.ps1 - 새 주소를 네이버·빙에 바로 알림 (IndexNow)
#   사이트맵(https://domang.org/sitemap.xml)에서 주소를 읽고, 아직 보낸 적 없는 주소만 보냄
#   보낸 주소는 indexnow-sent.txt 에 적어 둠 → 다음 배포 때 같은 주소를 또 보내지 않음
#   (IndexNow 는 바뀌지 않은 주소를 반복해서 보내지 말라고 권고함)
#   구글은 IndexNow 를 지원하지 않음 → 구글은 사이트맵과 서치 콘솔 'URL 검사'로만 등록
#   실행: ship.ps1 이 배포 확인 뒤 자동 실행. 직접: powershell -File indexnow.ps1 [-All]
#     -All : 보낸 기록과 상관없이 사이트맵 주소를 전부 다시 보냄 (글을 크게 고쳤을 때)
#   실패해도 배포·릴리스는 멈추지 않음 (알림은 있으면 좋은 것일 뿐)
# ============================================================
param([switch]$All)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# 확인용 키: 이 값과 같은 내용의 파일이 https://domang.org/<키>.txt 에 있어야 함 (wwwroot 에 둠)
#   검색엔진이 그 파일을 열어 "이 사이트 주인이 보낸 요청"인지 확인함. 공개해도 되는 값
$key = 'db312e2d99d51dfad7080873926ee3e8'
$hostName = 'domang.org'
$sentFile = Join-Path $PSScriptRoot 'indexnow-sent.txt'

# --- 1) 사이트맵에서 주소 목록 읽기 ---
[xml]$map = (Invoke-WebRequest "https://$hostName/sitemap.xml" -UseBasicParsing -TimeoutSec 20).Content
$urls = @($map.urlset.url | ForEach-Object { $_.loc })

# --- 2) 이미 보낸 주소 빼기 ---
$sent = @()
if ((Test-Path $sentFile) -and -not $All) { $sent = @(Get-Content $sentFile -Encoding UTF8 | Where-Object { $_ }) }
$new = @($urls | Where-Object { $sent -notcontains $_ })
if ($new.Count -eq 0) { Write-Host '[IndexNow] 새 주소 없음'; return }

# --- 3) 네이버·빙에 보내기 (한 번에 최대 10,000개라 우리 사이트는 한 번이면 충분) ---
$body = @{ host = $hostName; key = $key; keyLocation = "https://$hostName/$key.txt"; urlList = $new } | ConvertTo-Json
$bytes = [Text.Encoding]::UTF8.GetBytes($body)
$okAll = $true
foreach ($ep in @('https://searchadvisor.naver.com/indexnow', 'https://www.bing.com/indexnow')) {
    try {
        $code = (Invoke-WebRequest $ep -Method Post -Body $bytes -ContentType 'application/json; charset=utf-8' -UseBasicParsing -TimeoutSec 20).StatusCode
        Write-Host "[IndexNow] $ep -> $code ($($new.Count)개)"
    } catch {
        $okAll = $false
        Write-Host "[IndexNow] $ep 실패: $($_.Exception.Message)"
    }
}

# --- 4) 둘 다 받아 줬을 때만 '보냄'으로 기록 (실패하면 다음 배포 때 다시 보냄) ---
if ($okAll) {
    # 주의: $all 이라 쓰면 위의 -All 스위치 변수와 같은 이름(대소문자 무시)이라 오류남
    $merged = @($sent + $new | Sort-Object -Unique)
    [IO.File]::WriteAllLines($sentFile, [string[]]$merged, (New-Object Text.UTF8Encoding($false)))
}
