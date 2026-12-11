
$ErrorActionPreference = 'Continue'
$root = 'C:\Users\JESUS\Desktop\MVP'
$qa   = Join-Path $root 'docs\QA'
New-Item -ItemType Directory -Force -Path $qa | Out-Null
$summary = Join-Path $qa '.gates-summary.txt'
if (Test-Path $summary) { Remove-Item $summary -Force }

function Invoke-Gate {
  param([string]$Name, [string]$Script)
  $log = Join-Path $qa (".gate-" + $Name + ".log")
  $start = Get-Date
  Write-Output ("GATE START " + $Name + " " + $start.ToString('HH:mm:ss'))
  cmd /c ($Script + " > `"" + $log + "`" 2>&1")
  $code = $LASTEXITCODE
  $secs = [int]((Get-Date) - $start).TotalSeconds
  Add-Content $summary ("GATE=" + $Name + " EXIT=" + $code + " SECONDS=" + $secs)
  Write-Output ("GATE END   " + $Name + " exit=" + $code + " " + $secs + "s")
}

Set-Location $root
Invoke-Gate 'format'    'pnpm.cmd run format:check'
Invoke-Gate 'typecheck' 'pnpm.cmd run typecheck'
Invoke-Gate 'lint'      'pnpm.cmd run lint'
Invoke-Gate 'test'      'pnpm.cmd run test'
Invoke-Gate 'build'     'pnpm.cmd run build'
Write-Output 'ALL GATES COMPLETE'
