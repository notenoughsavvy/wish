param(
  [string]$WorkspaceRoot = 'C:\Users\ADMIN\Wish',
  [string]$OutputDirectory = 'C:\Users\ADMIN\Wish\client\public\wallpapers'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

$routePath = Join-Path $WorkspaceRoot 'server\routes\gaming.js'
$mapJson = & node -e "process.stdout.write(JSON.stringify(require('./server/routes/gaming').wallpaperTitles))" 2>$null
if ($LASTEXITCODE -ne 0 -or -not $mapJson) { throw 'Could not read wallpaper title search terms from the app.' }
$queries = ConvertFrom-Json -InputObject $mapJson
$manifest = [ordered]@{ themes = [ordered]@{} }
$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.MaxConnectionsPerServer = 64
$http = [System.Net.Http.HttpClient]::new($handler)
$http.Timeout = [TimeSpan]::FromSeconds(45)
$encoder = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg' | Select-Object -First 1
$encoderParams = [System.Drawing.Imaging.EncoderParameters]::new(1)
$encoderParams.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]84)

function Save-OptimizedWallpaper([byte[]]$Bytes, [string]$Destination) {
  $stream = [System.IO.MemoryStream]::new($Bytes)
  $source = [System.Drawing.Image]::FromStream($stream)
  $bitmap = [System.Drawing.Bitmap]::new(1600, 900)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $scale = [Math]::Max(1600 / [double]$source.Width, 900 / [double]$source.Height)
    $cropWidth = 1600 / $scale
    $cropHeight = 900 / $scale
    $cropX = ([double]$source.Width - $cropWidth) / 2
    $cropY = ([double]$source.Height - $cropHeight) / 2
    $graphics.DrawImage($source, [System.Drawing.Rectangle]::new(0, 0, 1600, 900), [System.Drawing.Rectangle]::new([int]$cropX, [int]$cropY, [int]$cropWidth, [int]$cropHeight), [System.Drawing.GraphicsUnit]::Pixel)
    $bitmap.Save($Destination, $encoder, $encoderParams)
  } finally {
    $graphics.Dispose(); $bitmap.Dispose(); $source.Dispose(); $stream.Dispose()
  }
}

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$temporaryDirectory = Join-Path $env:TEMP 'wish-wallpaper-downloads'
New-Item -ItemType Directory -Path $temporaryDirectory -Force | Out-Null
$queryCount = 0
$themeEntries = @($queries.PSObject.Properties)
$downloadPlan = [System.Collections.Generic.List[object]]::new()
$themeIndex = 0

foreach ($entry in $themeEntries) {
  $themeId = $entry.Name
  $query = [string]$entry.Value
  $category = if ($query -match '(?i)anime') { '010' } else { '111' }
  $searchQuery = $query -replace '(?i)\s+(wallpaper|game|anime)\s*$', ''
  $found = [System.Collections.Generic.List[object]]::new()
  $seen = [System.Collections.Generic.HashSet[string]]::new()

  for ($page = 1; $page -le 3 -and $found.Count -lt 10; $page++) {
    $parameters = [ordered]@{ q = $searchQuery; categories = $category; purity = '100'; sorting = 'relevance'; atleast = '1920x1080'; page = [string]$page }
    $queryString = ($parameters.GetEnumerator() | ForEach-Object { [Uri]::EscapeDataString($_.Key) + '=' + [Uri]::EscapeDataString([string]$_.Value) }) -join '&'
    $response = Invoke-RestMethod -Uri "https://wallhaven.cc/api/v1/search?$queryString" -TimeoutSec 35
    foreach ($item in $response.data) {
      if ($item.path -and $seen.Add([string]$item.id)) { $found.Add($item) }
      if ($found.Count -ge 10) { break }
    }
    $queryCount++
    Start-Sleep -Milliseconds 1500
    if ($response.meta.current_page -ge $response.meta.last_page) { break }
  }

  if ($found.Count -lt 10) { throw "Wallhaven returned only $($found.Count) title-matched results for '$themeId'; stopping to avoid adding generated or unrelated images." }
  $selected = @($found | Select-Object -First 10)
  for ($index = 0; $index -lt $selected.Count; $index++) {
    $downloadPlan.Add([pscustomobject]@{ themeId = $themeId; index = $index; item = $selected[$index] })
  }
  $themeIndex++
  Write-Output "Found title results $themeIndex/$($themeEntries.Count): $themeId"
}

$batchSize = 64
$batchCount = [Math]::Ceiling($downloadPlan.Count / [double]$batchSize)
for ($batchStart = 0; $batchStart -lt $downloadPlan.Count; $batchStart += $batchSize) {
  $batchEnd = [Math]::Min($batchStart + $batchSize, $downloadPlan.Count)
  $batchTasks = @()
  $batchPlanIndices = @()
  for ($planIndex = $batchStart; $planIndex -lt $batchEnd; $planIndex++) {
    $planItem = $downloadPlan[$planIndex]
    $existingPath = Join-Path (Join-Path $OutputDirectory ([string]$planItem.themeId)) ('{0:D2}.jpg' -f ([int]$planItem.index + 1))
    if (-not (Test-Path -LiteralPath $existingPath)) {
      $batchPlanIndices += $planIndex
      $batchTasks += $http.GetByteArrayAsync([string]$planItem.item.path)
    }
  }
  try { [System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]$batchTasks) } catch { }

  for ($offset = 0; $offset -lt $batchTasks.Count; $offset++) {
    $planIndex = $batchPlanIndices[$offset]
    $planItem = $downloadPlan[$planIndex]
    $task = $batchTasks[$offset]
    for ($retry = 0; ($task.IsFaulted -or $task.IsCanceled) -and $retry -lt 3; $retry++) {
      Start-Sleep -Milliseconds (1000 * ($retry + 1))
      $task = $http.GetByteArrayAsync([string]$planItem.item.path)
      try { $task.Wait() } catch { }
    }
    if ($task.IsFaulted -or $task.IsCanceled) {
      $reason = if ($task.Exception) { $task.Exception.GetBaseException().Message } else { 'request canceled by the image host' }
      throw "Image download failed for $($planItem.item.id): $reason"
    }

    $themeId = [string]$planItem.themeId
    $themeDirectory = Join-Path $OutputDirectory $themeId
    New-Item -ItemType Directory -Path $themeDirectory -Force | Out-Null
    $fileName = '{0:D2}.jpg' -f ([int]$planItem.index + 1)
    $filePath = Join-Path $themeDirectory $fileName
    Save-OptimizedWallpaper -Bytes $task.Result -Destination $filePath
  }

  for ($planIndex = $batchStart; $planIndex -lt $batchEnd; $planIndex++) {
    $planItem = $downloadPlan[$planIndex]
    $themeId = [string]$planItem.themeId
    $fileName = '{0:D2}.jpg' -f ([int]$planItem.index + 1)
    if (-not $manifest.themes.Contains($themeId)) { $manifest.themes[$themeId] = @() }
    $manifest.themes[$themeId] += [ordered]@{
      id = "wallhaven-$($planItem.item.id)"
      name = "Wallpaper $([int]$planItem.index + 1)"
      image = "/wallpapers/$themeId/$fileName"
      thumbnail = "/wallpapers/$themeId/$fileName"
      source = [string]$planItem.item.url
    }
  }
  Write-Output "Saved image batch $([Math]::Floor($batchStart / $batchSize) + 1)/$batchCount"
}

$manifestPath = Join-Path (Split-Path $OutputDirectory -Parent) 'wallpaper-manifest.json'
$manifest | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $manifestPath -Encoding utf8
$packPath = Join-Path $WorkspaceRoot 'wallpaper-pack.zip'
if (Test-Path -LiteralPath $packPath) { Remove-Item -LiteralPath $packPath -Force }
Compress-Archive -Path $OutputDirectory, $manifestPath -DestinationPath $packPath -CompressionLevel Fastest
$http.Dispose()
[pscustomobject]@{ themes = $manifest.themes.Count; images = ($manifest.themes.Values | ForEach-Object Count | Measure-Object -Sum).Sum; pack = $packPath; manifest = $manifestPath; apiSearches = $queryCount } | ConvertTo-Json -Compress
