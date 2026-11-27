# Cache-bust: 2026-08-03T00-00-00Z
# Ragu Code installer for Windows (PowerShell 5.1+ / pwsh 7+)
#
#   .\install.ps1
#
# Configuration (env vars, because `iex` cannot forward parameters):
#   $env:RAGU_VERSION      install a specific version (a `ragu-v<version>` release) instead of the latest
#   $env:RAGU_INSTALL_DIR  install location (default: $HOME\.ragu\bin; first $HOME\.nikcli is copied to $HOME\.ragu)
#   $env:RAGU_NO_PATH      set to 1 to skip modifying the user PATH
#   $env:RAGU_OLD_PROGRAMS programs that still write $HOME\.nikcli, comma separated, the copy waits for (default: nikcli,ade-desktop,ade-test)
#   $env:RAGU_ARCHIVE      path of a release archive on this disk: nothing is downloaded (tests, machines with no network)

# Everything runs inside one function, so that `irm <url> | iex` does not leave this script's helpers, its error preference
# or an `exit` in the session of whoever pasted it: a failure is thrown, «already installed» returns. The lines are not
# indented, because the here-string of the swap helper below ends with `"@` at the start of a line.
function Install-Ragu {
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$App = "ragu"
# The archives are `<AssetPrefix>-windows-<arch>.zip` and hold `<AssetPrefix>-windows-<arch>\bin\ragu.exe`.
$AssetPrefix = "ragu-code"
# The GitHub repository the releases come from: change it here when the repository moves.
# `ragu-release.yml` publishes `ragu-v<version>` and keeps the same assets on the fixed release `ragu-latest`.
# `releases/latest` is never used: this repository also carries the `ade-v*` releases, and GitHub may call one of them the latest.
$Repo = "SandroHub013/nikcli"

# Windows PowerShell 5.1 still defaults to TLS 1.0, which GitHub refuses.
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {
  # pwsh 7 negotiates TLS on its own and does not expose this knob.
}

function Write-Rail([string]$Glyph, [string]$Text, [string]$Color) {
  Write-Host "$Glyph  " -ForegroundColor $Color -NoNewline
  Write-Host $Text
}
function Step([string]$Text) { Write-Rail "*" $Text "Cyan" }
function Warn([string]$Text) { Write-Rail "!" $Text "Yellow" }
function Fail([string]$Text) { Write-Rail "x" $Text "Red"; throw $Text }

Write-Host ""
Write-Host "  Ragu Code installer" -ForegroundColor White
Write-Host ""

# ---------------------------------------------------------------------------
# Platform
# ---------------------------------------------------------------------------

function Get-Arch {
  # PROCESSOR_ARCHITECTURE reports the *process* architecture, so an x86 host
  # process on ARM64 would lie; ARCHITEW6432 and RuntimeInformation do not.
  $native = $env:PROCESSOR_ARCHITEW6432
  if (-not $native) { $native = $env:PROCESSOR_ARCHITECTURE }
  try {
    $os = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
    if ($os) { $native = $os }
  } catch {
    # RuntimeInformation is unavailable on Windows PowerShell 5.1 in some hosts.
  }
  switch -Regex ($native) {
    "^(ARM64|Arm64)$" { return "arm64" }
    "^(AMD64|X64|x86_64)$" { return "x64" }
    default { return $null }
  }
}

function Test-Avx2 {
  # PF_AVX2_INSTRUCTIONS_AVAILABLE == 40. Getting this wrong is not a slowdown:
  # an AVX2 build on a CPU without AVX2 dies with an illegal instruction.
  try {
    $kernel = Add-Type -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(int ProcessorFeature);' -Name "RaguKernel32" -Namespace "Win32" -PassThru
    return [bool]$kernel::IsProcessorFeaturePresent(40)
  } catch {
    return $false
  }
}

$arch = Get-Arch
if (-not $arch) { Fail "Unsupported architecture: $env:PROCESSOR_ARCHITECTURE" }

# Bun 1.4 emits one x64 build that is itself baseline (no AVX2 required), so
# releases from 1.300.0 on ship no `-baseline` asset at all; earlier releases do.
# When the CPU needs baseline we try the baseline asset first and fall back to
# the plain target: on an old release the baseline asset exists and wins, and on
# a new one the plain asset it falls back to runs everywhere. Never the reverse:
# an AVX2 build on a CPU without AVX2 dies with an illegal instruction.
$targets = @("windows-$arch")
if ($arch -eq "x64" -and -not (Test-Avx2)) {
  $targets = @("windows-$arch-baseline", "windows-$arch")
  Step "Detected: windows ($arch, no AVX2 - preferring baseline build)"
} else {
  Step "Detected: windows ($arch)"
}

# ---------------------------------------------------------------------------
# Version
# ---------------------------------------------------------------------------

$requested = $env:RAGU_VERSION
$localArchive = $env:RAGU_ARCHIVE
$urls = @()
if ($localArchive) {
  if (-not (Test-Path -LiteralPath $localArchive -PathType Leaf)) { Fail "RAGU_ARCHIVE not found: $localArchive" }
  $version = if ($requested) { $requested.TrimStart("v") } else { "local" }
  $tag = ""
  Step "Using local archive: $localArchive"
} elseif ($requested) {
  $version = $requested.TrimStart("v")
  $tag = "ragu-v$version"
  Step "Target version: $version"
} else {
  # `latest.txt` on the fixed release `ragu-latest` names the newest version, and only that: the archives are downloaded from
  # `ragu-v<version>`, a release that is public, complete and never rebuilt. (`ragu-latest` is rewritten file by file, so an
  # archive read from it could be missing for a moment, or be of the version before.) A moment of 404 on latest.txt itself
  # (GitHub replaces the file) is tried again.
  $version = $null
  $lastError = ""
  for ($try = 1; $try -le 3 -and -not $version; $try++) {
    try {
      $reply = Invoke-WebRequest -Uri "https://github.com/$Repo/releases/download/ragu-latest/latest.txt" -Headers @{ "User-Agent" = "ragu-install" } -UseBasicParsing
      $text = if ($reply.Content -is [byte[]]) { [System.Text.Encoding]::UTF8.GetString($reply.Content) } else { [string]$reply.Content }
      $version = $text.Trim().TrimStart("v")
    } catch {
      $lastError = $_.Exception.Message
      if ($try -lt 3) { Start-Sleep -Seconds 2 }
    }
  }
  if (-not $version) { Fail "Failed to fetch version information: $lastError" }
  $tag = "ragu-v$version"
  Step "Latest version: $version"
}

# Release assets come from GitHub releases.
if (-not $localArchive) {
  foreach ($candidate in $targets) {
    $candidateFile = "$AssetPrefix-$candidate.zip"
    $urls += "https://github.com/$Repo/releases/download/$tag/$candidateFile"
  }
}

# ---------------------------------------------------------------------------
# Install location
# ---------------------------------------------------------------------------

$installDir = $env:RAGU_INSTALL_DIR
if (-not $installDir) { $installDir = Join-Path $HOME ".ragu\bin" }
# A custom folder inside ~\.ragu makes ~\.ragu just the same, so it copies first too (review L5).
$inRaguHome = $false
try {
  $raguHome = [System.IO.Path]::GetFullPath((Join-Path $HOME ".ragu")).TrimEnd("\", "/")
  $full = [System.IO.Path]::GetFullPath($installDir).TrimEnd("\", "/")
  $inRaguHome = ($full -ieq $raguHome) -or $full.StartsWith($raguHome + "\", [System.StringComparison]::OrdinalIgnoreCase)
} catch { }
if ($inRaguHome) {

  # Ragu reads only ~\.ragu when both folders exist (rule B), so a ~\.ragu that held nothing but `bin` would hide the themes,
  # habits.md, remote sessions and plugin files of ~\.nikcli. Copy first, make `bin` after. A copy, never a move: a ragu.exe
  # that is running from ~\.nikcli\bin keeps running. Not copied: `bin` (this installer's own) and `node_modules` (ragu
  # installs its plugin again when it is missing). What ~\.ragu has already is kept; what ~\.nikcli has and it has not is added.
  $oldHome = Join-Path $HOME ".nikcli"
  $newHome = Join-Path $HOME ".ragu"
  # Nothing missing in ~\.ragu: nothing to copy, and nothing to wait for. Otherwise a program that still writes ~\.nikcli
  # (nikcli, ADE of before the rename) would put files there after the copy, in a folder ragu ignores: wait for it to be
  # closed. A ragu is not one of them: `ragu upgrade` runs this installer from a running ragu.
  $missing = $false
  if (Test-Path -LiteralPath $oldHome -PathType Container) {
    foreach ($entry in Get-ChildItem -LiteralPath $oldHome -Force) {
      if (@("bin", "node_modules") -contains $entry.Name) { continue }
      if (-not (Test-Path -LiteralPath (Join-Path $newHome $entry.Name))) { $missing = $true }
    }
  }
  if ($missing) {
    $names = if ($env:RAGU_OLD_PROGRAMS) { $env:RAGU_OLD_PROGRAMS -split "," } else { @("nikcli", "ade-desktop", "ade-test") }
    $running = @($names | ForEach-Object { $_.Trim() } | Where-Object { $_ } | Where-Object { Get-Process -Name $_ -ErrorAction SilentlyContinue })
    if ($running.Count -gt 0) {
      Fail "$($running -join ', ') is running and still writes ${oldHome}: close it, then run this installer again (what it writes after the copy would not be read)."
    }
  }
  if ($missing) {
    $copying = Join-Path $HOME (".ragu.copying." + [System.Guid]::NewGuid().ToString("N"))
    $copyFailed = $null
    try {
      New-Item -ItemType Directory -Path $copying -ErrorAction Stop | Out-Null
      $copied = 0
      foreach ($entry in Get-ChildItem -LiteralPath $oldHome -Force) {
        if (@("bin", "node_modules") -contains $entry.Name) { continue }
        if (Test-Path -LiteralPath (Join-Path $newHome $entry.Name)) { continue }
        Copy-Item -LiteralPath $entry.FullName -Destination (Join-Path $copying $entry.Name) -Recurse -Force -ErrorAction Stop
        $copied++
      }
      if (-not (Test-Path -LiteralPath $newHome)) {
        Move-Item -LiteralPath $copying -Destination $newHome -ErrorAction Stop
      } else {
        foreach ($entry in Get-ChildItem -LiteralPath $copying -Force) {
          Move-Item -LiteralPath $entry.FullName -Destination (Join-Path $newHome $entry.Name) -ErrorAction Stop
        }
        Remove-Item -LiteralPath $copying -Force -ErrorAction SilentlyContinue
      }
      if ($copied -gt 0) { Step "Copied $oldHome to $newHome (the old folder stays)" }
    } catch {
      $copyFailed = $_.Exception.Message
      Remove-Item -LiteralPath $copying -Recurse -Force -ErrorAction SilentlyContinue
    }
    if ($copyFailed) { Fail "Could not copy $oldHome to $newHome ($copyFailed): nothing was installed. Set RAGU_INSTALL_DIR to install somewhere else." }
  }
}
$targetExe = Join-Path $installDir "$App.exe"
$deferredInstall = $false

# Same path the bash installer uses under Git Bash, so `ragu upgrade` keeps
# detecting the standalone install method on both.
New-Item -ItemType Directory -Force -Path $installDir | Out-Null

# A locked upgrade stages the new binary next to the old one (see below) and a
# detached process swaps it in later. If that process never got to run, the
# staged copy would sit here forever, so sweep the ones nothing can be waiting
# on anymore. The window is generous: the swap waits for the ragu process to
# exit, and a TUI session can stay open for a long time.
Get-ChildItem -Path $installDir -Filter "$App.update.*.exe" -File -ErrorAction SilentlyContinue |
  Where-Object { $_.LastWriteTimeUtc -lt (Get-Date).ToUniversalTime().AddDays(-7) } |
  ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }

# The swap renames the outgoing binary aside before replacing it (a running exe
# can be renamed but not overwritten). Those leftovers are dead weight -
# hundreds of MB each - as soon as the process holding them exits, so drop the
# ones we can now delete.
Get-ChildItem -Path $installDir -Filter "$App.exe.old.*" -File -ErrorAction SilentlyContinue |
  ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }

# Apply any staged update left over from a previous upgrade that could not
# swap in place. The staged binary is left beside the running one when
# `ragu upgrade` calls us; the detached helper that should swap it in runs
# after this script exits, so if the user relaunches the installer (or another
# `ragu upgrade`) before the helper has had a chance to run, we apply the
# staged binary here instead of re-downloading it.
#
# The catch is timing: we must not overwrite a ragu.exe that is still
# running, because Windows locks the image against writes. The staged binary
# is matched to a specific upgrade PID via $env:RAGU_UPGRADE_PID that the
# previous installer ran with. If that PID is set and the process is still
# alive, we leave the staged file alone (the helper will do the swap). If it
# is not set, or the process is gone, we apply it now.
$stagedPending = Get-ChildItem -Path $installDir -Filter "$App.update.*.exe" -File -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTimeUtc -Descending |
  Select-Object -First 1
if ($stagedPending) {
  $staleByPid = $true
  if ($env:RAGU_UPGRADE_PID) {
    $staleUpgrader = 0
    [void][int]::TryParse($env:RAGU_UPGRADE_PID, [ref]$staleUpgrader)
    if ($staleUpgrader -gt 0) {
      $staleByPid = $false
      try {
        $running = Get-Process -Id $staleUpgrader -ErrorAction Stop
        if ($running -and $running.Path -eq $targetExe) {
          Step "Previous upgrade still pending (PID $staleUpgrader is running); will retry the swap"
        } else {
          $staleByPid = $true
        }
      } catch {
        # The PID was set but the process is gone: safe to apply.
        $staleByPid = $true
      }
    }
  }
  if ($staleByPid) {
    if (Test-Path $targetExe) {
      try {
        Move-Item -LiteralPath $targetExe -Destination ($targetExe + ".old." + [System.Guid]::NewGuid().ToString("N")) -Force -ErrorAction Stop
      } catch {
        # The old binary is still locked: leave the staged file in place and
        # let the next run (or the helper) try again. This is the same shape
        # the live-install path falls back to.
        Warn "Could not apply staged update: $($_.Exception.Message)"
      }
    }
    try {
      Move-Item -LiteralPath $stagedPending.FullName -Destination $targetExe -Force -ErrorAction Stop
      Step "Applied staged update from $($stagedPending.Name)"
    } catch {
      Warn "Could not apply staged update: $($_.Exception.Message)"
    }
  }
}

# A deferred swap runs after this script is gone, so its only way to report a
# failure is this log. Surface it once, then clear it.
$updateLog = Join-Path $installDir "$App.update.log"
if (Test-Path $updateLog) {
  $previousFailure = (Get-Content $updateLog -Raw -ErrorAction SilentlyContinue)
  if ($previousFailure) { Warn "Previous deferred update failed: $($previousFailure.Trim())" }
  Remove-Item $updateLog -Force -ErrorAction SilentlyContinue
}

if (Test-Path $targetExe) {
  try {
    $installed = (& $targetExe --version 2>$null | Select-Object -First 1)
    if ($installed) { $installed = $installed.Trim() }
    # `ragu --version` prints `ragu v1.2.3`: the number is what is compared.
    if ($installed -match '(\d+\.\d+\.\d+\S*)') { $installed = $Matches[1] }
    if ($installed -eq $version) {
      Step "Version $version already installed"
      Write-Host ""
      return
    }
    if ($installed) { Step "Currently installed: $installed -> $version" }
  } catch {
    # An unreadable or half-written binary just gets replaced below.
  }
}

# ---------------------------------------------------------------------------
# Download + extract
# ---------------------------------------------------------------------------

$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("ragu_install_" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

try {
  $downloaded = $false
  if ($localArchive) {
    $archive = (Resolve-Path -LiteralPath $localArchive).Path
    $filename = Split-Path -Path $archive -Leaf
    $downloaded = $true
  }
  foreach ($url in $urls) {
    $filename = Split-Path -Path $url -Leaf
    $archive = Join-Path $tmp $filename
    try {
      Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing
      if ((Test-Path $archive) -and ((Get-Item $archive).Length -gt 0)) {
        $downloaded = $true
        break
      }
    } catch {
      Remove-Item $archive -Force -ErrorAction SilentlyContinue
    }
  }
  if (-not $downloaded) { Fail "Failed to download Ragu Code for $($targets -join ' or ')" }
  if (-not $localArchive) { Step "Downloaded $filename" }

  $extract = Join-Path $tmp "extract"
  try {
    Expand-Archive -Path $archive -DestinationPath $extract -Force
  } catch {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($archive, $extract)
  }

  # Archive layout is <triplet>/bin/ragu.exe.
  $found = Get-ChildItem -Path $extract -Filter "$App.exe" -Recurse -File | Select-Object -First 1
  if (-not $found) { Fail "$App.exe not found inside $filename" }

  $installedInPlace = $true
  $writeError = ""
  try {
    Copy-Item -Path $found.FullName -Destination $targetExe -Force
  } catch {
    $installedInPlace = $false
    $writeError = $_.Exception.Message
    # Windows locks a running executable against writes but lets it be renamed.
    # Move the running binary aside and put the new one in its place right away,
    # so a background service restarted after an upgrade (auto-update) already
    # starts the new version. The leftover is swept by the next installer run.
    $aside = $targetExe + ".old." + [System.Guid]::NewGuid().ToString("N")
    try {
      Move-Item -LiteralPath $targetExe -Destination $aside -Force -ErrorAction Stop
      try {
        Copy-Item -Path $found.FullName -Destination $targetExe -Force -ErrorAction Stop
        $installedInPlace = $true
      } catch {
        Move-Item -LiteralPath $aside -Destination $targetExe -Force -ErrorAction SilentlyContinue
      }
    } catch { }
  }
  if (-not $installedInPlace) {
    $upgradePid = 0
    if ($env:RAGU_UPGRADE_PID) {
      [void][int]::TryParse($env:RAGU_UPGRADE_PID, [ref]$upgradePid)
    }
    if ($upgradePid -le 0) {
      Fail "Could not write $targetExe - close any running Ragu Code process and retry. ($writeError)"
    }

    # Windows locks a running executable. Stage the replacement beside it and
    # let a detached PowerShell process swap it in after `ragu upgrade` exits.
    $pendingExe = Join-Path $installDir ("$App.update." + [System.Guid]::NewGuid().ToString("N") + ".exe")
    try {
      Copy-Item -Path $found.FullName -Destination $pendingExe -Force
      $quotedPending = $pendingExe.Replace("'", "''")
      $quotedTarget = $targetExe.Replace("'", "''")
      $quotedLog = (Join-Path $installDir "$App.update.log").Replace("'", "''")
      # A local archive (RAGU_ARCHIVE with no RAGU_VERSION) has no version to probe for.
      $quotedVersion = if ($version -eq "local") { "" } else { $version.Replace("'", "''") }
      # Two escape hatches the previous version lacked:
      #  - a 2 minute window instead of 10s, because moving a ~160MB binary on
      #    a slow disk (or behind AV) can take longer than that;
      #  - a rename-aside fallback: Windows refuses to overwrite a running exe
      #    but does allow renaming it, so if the user relaunched ragu in the
      #    meantime we move the old file out of the way instead of giving up.
      # And on failure the staged file is kept, not deleted, so the next
      # installer run can still apply it - with the reason written to a log.
      $helperScript = @"
`$ErrorActionPreference = 'SilentlyContinue'
Wait-Process -Id $upgradePid -ErrorAction SilentlyContinue
`$lastError = ''
for (`$attempt = 0; `$attempt -lt 480; `$attempt++) {
  try {
    Move-Item -LiteralPath '$quotedPending' -Destination '$quotedTarget' -Force -ErrorAction Stop
    # Confirm the swap took effect. The expected version is interpolated
    # into the helper at build time so the probe works on PowerShell 5.1
    # (where `Start-Process -Environment` was not added until 7.x).
    # If the new binary's probe disagrees, the move may have succeeded but
    # the file is corrupted or the wrong target was downloaded. Surface a
    # mismatch so the next installer run warns about it.
    `$installed = (& '$quotedTarget' --version 2>`$null | Select-Object -First 1)
    if (`$installed) { `$installed = `$installed.Trim() }
    if (`$installed -match '(\d+\.\d+\.\d+\S*)') { `$installed = `$Matches[1] }
    if (`$installed -and '$quotedVersion' -ne '' -and (`$installed -replace '^v','') -ne ('$quotedVersion' -replace '^v','')) {
      Set-Content -LiteralPath '$quotedLog' -Value ("Swapped to $quotedTarget but probe reports '" + `$installed + "' (expected '$quotedVersion')") -ErrorAction SilentlyContinue
    }
    exit 0
  } catch {
    `$lastError = `$_.Exception.Message
    Start-Sleep -Milliseconds 250
  }
}
# Still locked: rename the running binary aside and slot the new one in. The
# leftover is swept by the next installer run.
try {
  `$aside = '$quotedTarget' + '.old.' + [System.Guid]::NewGuid().ToString('N')
  Move-Item -LiteralPath '$quotedTarget' -Destination `$aside -Force -ErrorAction Stop
  Move-Item -LiteralPath '$quotedPending' -Destination '$quotedTarget' -Force -ErrorAction Stop
  `$installed = (& '$quotedTarget' --version 2>`$null | Select-Object -First 1)
  if (`$installed) { `$installed = `$installed.Trim() }
  if (`$installed -match '(\d+\.\d+\.\d+\S*)') { `$installed = `$Matches[1] }
  if (`$installed -and '$quotedVersion' -ne '' -and (`$installed -replace '^v','') -ne ('$quotedVersion' -replace '^v','')) {
    Set-Content -LiteralPath '$quotedLog' -Value ("Swapped to $quotedTarget but probe reports '" + `$installed + "' (expected '$quotedVersion')") -ErrorAction SilentlyContinue
  }
  exit 0
} catch {
  `$lastError = `$_.Exception.Message
}
Set-Content -LiteralPath '$quotedLog' -Value ("Could not replace " + '$quotedTarget' + ": " + `$lastError + " (staged update kept at " + '$quotedPending' + ")") -ErrorAction SilentlyContinue
exit 1
"@
      $encodedHelper = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($helperScript))
      # Re-use the host running this script (powershell.exe or pwsh.exe) so the
      # swap keeps working on machines where only one of them is on PATH.
      $powershellExe = $null
      try { $powershellExe = [Diagnostics.Process]::GetCurrentProcess().MainModule.FileName } catch { }
      if (-not $powershellExe -or ($powershellExe -notmatch "(powershell|pwsh)\.exe$")) {
        $powershellExe = "powershell.exe"
      }
      Start-Process -FilePath $powershellExe -WindowStyle Hidden -ArgumentList @(
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        $encodedHelper
      ) | Out-Null
      $deferredInstall = $true
      Step "Update staged; ragu.exe will be replaced when this command exits"
    } catch {
      Remove-Item $pendingExe -Force -ErrorAction SilentlyContinue
      Fail "Could not stage the update for $targetExe. ($($_.Exception.Message))"
    }
  }
  if (-not $deferredInstall) { Step "Installed to $targetExe" }
} finally {
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}

# ---------------------------------------------------------------------------
# PATH (user scope only - never needs elevation)
# ---------------------------------------------------------------------------

if ($env:RAGU_NO_PATH -ne "1") {
  $current = [Environment]::GetEnvironmentVariable("Path", "User")
  if ($null -eq $current) { $current = "" }
  $parts = $current -split ";" | Where-Object { $_ -ne "" }
  if ($parts -notcontains $installDir) {
    # First, so that it wins over an older ragu on the PATH (an earlier ~\.nikcli\bin stays until the user cleans it up).
    [Environment]::SetEnvironmentVariable("Path", ((@($installDir) + $parts) -join ";"), "User")
    Step "Added $installDir to your user PATH"
    Warn "Open a new terminal for the PATH change to take effect"
  } else {
    Step "$installDir already on PATH"
  }
  # Make it usable immediately in this session too.
  if (($env:Path -split ";") -notcontains $installDir) {
    $env:Path = "$installDir;$env:Path"
  }
}

Write-Host ""
Write-Host "  Ragu Code $version installed" -ForegroundColor Green
Write-Host ""
Write-Host "   Next steps"
Write-Host "   cd <project>          # open your project"
Write-Host "   ragu                  # start Ragu Code"
Write-Host ""
}
Install-Ragu
