$ErrorActionPreference = 'Continue'
$root = 'C:\Users\JESUS\Desktop\MVP'
$qa   = Join-Path $root 'docs\QA'
Set-Location $root

function Invoke-Gate {
  param([string]$Name, [string]$Script)
  $log = Join-Path $qa ('.gate-' + $Name + '.log')
  $start = Get-Date
  cmd /c ($Script + ' > "' + $log + '" 2>&1')
  $code = $LASTEXITCODE
  $secs = [int]((Get-Date) - $start).TotalSeconds
  Add-Content (Join-Path $qa '.gates-summary.txt') ('GATE-FORCED=' + $Name + ' EXIT=' + $code + ' SECONDS=' + $secs)
  Write-Output ('GATE END ' + $Name + ' exit=' + $code + ' ' + $secs + 's')
}

Invoke-Gate 'typecheck-forced' 'pnpm.cmd exec turbo run typecheck --force'
Invoke-Gate 'lint-forced' 'pnpm.cmd exec turbo run lint --force'
Write-Output 'FORCED GATES COMPLETE'