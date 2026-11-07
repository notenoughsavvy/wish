$ErrorActionPreference = 'Stop'
$clientRoot = Split-Path -Parent $PSScriptRoot
$nodePath = (Get-Command node.exe).Source
$agentPath = Join-Path $PSScriptRoot 'agent.cjs'
Start-Process -FilePath $nodePath -ArgumentList @('"' + $agentPath + '"') -WorkingDirectory $clientRoot -Verb RunAs
