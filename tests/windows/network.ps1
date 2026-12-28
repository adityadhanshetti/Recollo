# Watches every process Recollo starts for connections that leave this computer.
# Usage: network.ps1 [-Exe recollo.exe] [-Seconds 40] [-FreshProfile]
param([string]$Exe = 'D:\Recollo\src-tauri\target\release\recollo.exe', [int]$Seconds = 40, [switch]$FreshProfile, [switch]$Isolated)
# -Isolated is for a copy built with its own identifier, which can run beside an installed Recollo.
if (-not $Isolated -and (Get-Process recollo -ErrorAction SilentlyContinue)) { 'Quit Recollo first'; exit 2 }
$browserProfile = "$env:LOCALAPPDATA\app.recollo.desktop\EBWebView"
if ($FreshProfile -and (Test-Path $browserProfile)) { Remove-Item -Recurse -Force $browserProfile }
$app = Start-Process $Exe -PassThru; $clock = [Diagnostics.Stopwatch]::StartNew()
$known = @{ [int]$app.Id = 'recollo' }; $found = @{}; $samples = 0; $modules = $false; $next = 0
while ($clock.Elapsed.TotalSeconds -lt $Seconds) {
  if ($clock.Elapsed.TotalSeconds -ge $next) {
    # Children appear mostly in the first seconds.
    foreach ($p in Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'") { if ($known.ContainsKey([int]$p.ParentProcessId)) { $known[[int]$p.ProcessId] = $p.Name } }
    foreach ($id in @($known.Keys)) { if ((Get-Process -Id $id -ErrorAction SilentlyContinue).Modules.ModuleName -contains 'oneauth.dll') { $modules = $true } }
    $next = $clock.Elapsed.TotalSeconds + 1
  }
  foreach ($c in Get-NetTCPConnection -ErrorAction SilentlyContinue) {
    if ($known.ContainsKey([int]$c.OwningProcess) -and $c.State -ne 'Listen' -and $c.RemoteAddress -notin '127.0.0.1', '::1', '0.0.0.0', '::') {
      $found["$($known[[int]$c.OwningProcess]) $($c.RemoteAddress):$($c.RemotePort)"] = [math]::Round($clock.Elapsed.TotalSeconds, 1) } }
  $samples++; Start-Sleep -Milliseconds 100
}
taskkill /PID $app.Id /T /F | Out-Null
"$($known.Count) processes, $samples samples in $Seconds s, account library loaded: $modules, outside connections: $($found.Count)"
$found.GetEnumerator() | ForEach-Object { "  $($_.Key) first seen at $($_.Value) s" }
exit [int]($found.Count -gt 0)
