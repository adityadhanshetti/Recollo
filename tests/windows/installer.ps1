# Installs, starts, upgrades and removes Recollo. Usage: installer.ps1 -First setup.exe -Second newer-setup.exe
param([Parameter(Mandatory)][string]$First, [Parameter(Mandatory)][string]$Second)
$folder = "$env:LOCALAPPDATA\Recollo"; $data = "$env:LOCALAPPDATA\app.recollo.desktop"
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; $entry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Recollo'
if ((Test-Path $folder) -or (Get-Process recollo -ErrorAction SilentlyContinue)) { 'Recollo is already installed or running. Nothing was changed.'; exit 2 }
$script:failures = 0
function Check($name, $ok, $note = '') { if (-not $ok) { $script:failures++ }; "$(if ($ok) {'ok  '} else {'FAIL'}) $name $note" }
function Test-Start($label) {
  $app = Start-Process "$folder\recollo.exe" -PassThru; $clock = [Diagnostics.Stopwatch]::StartNew()
  while (-not $app.MainWindowHandle -and $clock.Elapsed.TotalSeconds -lt 15) { Start-Sleep -Milliseconds 20; $app.Refresh() }
  Check "$label starts" ([bool]$app.MainWindowHandle)
  Start-Sleep 2; Check "$label keeps running" (-not $app.HasExited); $app
}
Start-Process $First '/S' -Wait
Check 'installs without admin rights' (Test-Path "$folder\recollo.exe")
Check 'start menu entry' ((Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" -Recurse -Filter 'Recollo*.lnk').Count -ge 1)
Check 'listed in Windows apps' ((Get-ItemProperty $entry).DisplayVersion -eq '0.1.0')
$results = @(Test-Start 'first version'); $app = $results[-1]; $results[0..($results.Count - 2)]
New-ItemProperty $run -Name Recollo -Value "`"$folder\recollo.exe`" --in-tray" -Force | Out-Null
$before = (Get-Item "$data\recollo.db").CreationTimeUtc
Start-Process $Second '/S' -Wait
Check 'upgrades while the old version runs' ((Get-ItemProperty $entry).DisplayVersion -eq '0.1.1')
Check 'the old version was closed' $app.HasExited
Check 'upgrade keeps the history' ((Get-Item "$data\recollo.db").CreationTimeUtc -eq $before)
Check 'upgrade keeps start with Windows' ([bool](Get-ItemProperty $run).Recollo)
$results = @(Test-Start 'new version'); $app = $results[-1]; $results[0..($results.Count - 2)]
taskkill /PID $app.Id /T /F | Out-Null; Start-Sleep 1
Start-Process "$folder\uninstall.exe" '/S' -Wait
$clock = [Diagnostics.Stopwatch]::StartNew(); while ((Test-Path "$folder\recollo.exe") -and $clock.Elapsed.TotalSeconds -lt 20) { Start-Sleep -Milliseconds 200 }; Start-Sleep 1
Check 'uninstall removes the program' (-not (Test-Path "$folder\recollo.exe"))
Check 'uninstall removes the Windows apps entry' (-not (Test-Path $entry))
Check 'uninstall removes start with Windows' (-not (Get-ItemProperty $run).Recollo)
Check 'uninstall leaves the history' (Test-Path "$data\recollo.db")
Remove-ItemProperty $run -Name Recollo -ErrorAction SilentlyContinue
"failures: $script:failures"; exit $script:failures
