$ErrorActionPreference = 'Stop'
$companionPath = Join-Path $PSScriptRoot 'Mainstream-Gaming-Companion.exe'
if (Test-Path -LiteralPath $companionPath) {
  Start-Process -FilePath $companionPath -WorkingDirectory $PSScriptRoot -Verb RunAs
  exit 0
}
$clientRoot = Split-Path -Parent $PSScriptRoot
$nodePath = (Get-Command node.exe).Source
$agentPath = Join-Path $PSScriptRoot 'agent.cjs'
Start-Process -FilePath $nodePath -ArgumentList @('"' + $agentPath + '"') -WorkingDirectory $clientRoot -Verb RunAs
