# Project-owned; written once by adw init. Runs a command in this project's agent
# container: .\adw.ps1 [command [args...]] (no command opens bash). See .adw/README.md.
# Works in Windows PowerShell 5.1 and PowerShell 7. No param() block, so every argument
# (including ones starting with '-') is passed through verbatim via $args.
$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot

# Per-machine settings (AGENT_CA_DIR, proxies, AGENT_IMAGE, ...). Never overrides a variable that
# is already set in the environment.
$envFile = Join-Path $root '.adw/.env'
if ((Test-Path -LiteralPath (Join-Path $root '.env.ai-dev'))) {
  Write-Warning 'adw.ps1: move .env.ai-dev to .adw/.env, or run adw upgrade; it is not read anymore.'
}
if (Test-Path -LiteralPath $envFile) {
  foreach ($raw in Get-Content -LiteralPath $envFile -Encoding UTF8) {
    $line = $raw.TrimEnd("`r")
    if ($line -eq '' -or $line.StartsWith('#')) { continue }
    if ($line.StartsWith('export ')) { $line = $line.Substring(7) }
    $eq = $line.IndexOf('=')
    if ($eq -lt 1) { continue }
    $key = $line.Substring(0, $eq)
    if ($key -notmatch '^[A-Za-z_][A-Za-z0-9_]*$') { continue }
    $value = $line.Substring($eq + 1)
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
      $value = $value.Substring(1, $value.Length - 2)
    }
    if (-not (Test-Path -LiteralPath "Env:$key")) { Set-Item -LiteralPath "Env:$key" -Value $value }
  }
}

$env:PROJECT_ROOT = $root
# Docker Desktop on Windows maps ownership itself (default 1000:1000); PowerShell 7 on
# Linux/macOS needs the host IDs like adw.sh.
if ((Test-Path Variable:IsWindows) -and -not $IsWindows) {
  if (-not $env:HOST_UID) { $env:HOST_UID = (& id -u) }
  if (-not $env:HOST_GID) { $env:HOST_GID = (& id -g) }
}

$composeArgs = @('compose', '--project-directory', $root, '-f', (Join-Path $root '.adw/compose.yml'))
if ($env:AGENT_CA_DIR) { $composeArgs += @('-f', (Join-Path $root '.adw/compose.certs.yml')) }
# Opt-in Docker daemon (AGENT_DIND=1): root-equivalent on the host, see .adw/README.md.
if ($env:AGENT_DIND -eq '1') {
  $composeArgs += @('-f', (Join-Path $root '.adw/compose.dind.yml'))
  if ($env:AGENT_CA_DIR) { $composeArgs += @('-f', (Join-Path $root '.adw/compose.dind-certs.yml')) }
}

# Opt-in host GPU for headless Chromium (AGENT_GPU=1), Linux hosts only: see .adw/README.md.
$gpu = $false
if ($env:AGENT_GPU -eq '1') {
  if (Test-Path -LiteralPath '/dev/dri') {
    $gpu = $true
    $composeArgs += @('-f', (Join-Path $root '.adw/compose.gpu.yml'))
  } else {
    Write-Warning 'adw.ps1: AGENT_GPU=1, but this host has no /dev/dri; starting without the GPU.'
  }
}

# Newest build of the configured image (AGENT_IMAGE or the default); offline, the local one starts.
# The GPU image is rebuilt on the newest base image instead, from the cache when it is unchanged.
# 'Continue': Windows PowerShell 5.1 turns compose's progress on stderr into errors when redirected.
$ErrorActionPreference = 'Continue'
if ($gpu) {
  & docker @($composeArgs + @('build', '--pull', 'ai-dev-workflow'))
  if ($LASTEXITCODE -ne 0) { & docker @($composeArgs + @('build', 'ai-dev-workflow')) }
  if ($LASTEXITCODE -ne 0) { Write-Warning 'adw.ps1: could not build the image; starting the local one.' }
} else {
  & docker @($composeArgs + @('pull', 'ai-dev-workflow'))
  if ($LASTEXITCODE -ne 0) { Write-Warning 'adw.ps1: could not pull the image; starting the local one.' }
}
$ErrorActionPreference = 'Stop'

& docker @($composeArgs + @('run', '--rm', 'ai-dev-workflow') + $args)
exit $LASTEXITCODE
