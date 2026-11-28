# Windows entry for the Commune.town stack.
# macOS and Linux use scripts/stack.sh. Both call scripts/stack.mjs.
#   powershell -ExecutionPolicy Bypass -File scripts\stack.ps1 up
#   powershell -ExecutionPolicy Bypass -File scripts\stack.ps1 down
#   powershell -ExecutionPolicy Bypass -File scripts\stack.ps1 status
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet("up", "down", "status", "config", "smoke-newsletters")]
  [string]$Command = "up"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js 20 or newer is required."
  exit 1
}

& node (Join-Path $PSScriptRoot "stack.mjs") $Command
exit $LASTEXITCODE
