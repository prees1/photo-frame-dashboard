# Puts a Cloudflare Access service token where it's needed, without echoing it.
#
#   .\tools\set-access-token.ps1 -Frame     # the frame, over USB ADB (kept in the kiosk's private settings)
#   .\tools\set-access-token.ps1 -Dev       # this PC: .access-service-token (git-ignored), used by
#                                           # `npm run dev` and the checks in SETUP.md
#   .\tools\set-access-token.ps1 -Frame -Remove   # take it off the frame
#
# Paste the Client ID and Client Secret when asked (Zero Trust → Access → Service auth).
# For -Frame, adb comes from PATH or $env:ADB.
param([switch]$Frame, [switch]$Dev, [switch]$Remove)
$ErrorActionPreference = 'Stop'
if (-not ($Frame -or $Dev)) { throw 'Say where: -Frame, -Dev, or both.' }

if ($Remove) { $id = ''; $secret = '' } else {
  $id = (Read-Host 'Client ID').Trim()
  $s = Read-Host 'Client Secret' -AsSecureString
  $secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)).Trim()
  # Accept a pasted header line too ("CF-Access-Client-Secret: ...").
  $id = $id -replace '^(?i)CF-Access-Client-Id:\s*', ''
  $secret = $secret -replace '^(?i)CF-Access-Client-Secret:\s*', ''
  if ($id -notmatch '^[A-Za-z0-9._-]+\.access$') { throw "The Client ID should end in .access (got $($id.Length) characters)." }
  if ($secret -notmatch '^[A-Za-z0-9._~+/=-]+$') { throw "The Client Secret has spaces or other characters a token doesn't have ($($secret.Length) characters). Copy it again with the copy button next to it." }
  if ($secret.Length -ne 64) { Write-Warning "The Client Secret is $($secret.Length) characters; Cloudflare's are usually 64. If it was cut short, run this again with the full secret." }
}

if ($Dev) {
  $file = Join-Path $PSScriptRoot '..\.access-service-token'
  if ($Remove) { Remove-Item $file -ErrorAction SilentlyContinue; 'Removed from this PC.' }
  else { [IO.File]::WriteAllText($file, "$id`n$secret`n", (New-Object Text.UTF8Encoding $false)); 'Saved for this PC (.access-service-token).' }
}

if ($Frame) {
  $adb = if ($env:ADB) { $env:ADB } else { (Get-Command adb -ErrorAction Stop).Source }
  if (((& $adb get-state 2>&1) -join '') -ne 'device') { throw 'No frame on ADB. Plug in the USB-A to USB-C cable.' }
  # Empty values need quotes on the device side; real values are plain letters and digits.
  $a = if ($id) { $id } else { "''" }; $b = if ($secret) { $secret } else { "''" }
  & $adb shell "am start -n com.wesbos.homehq/.MainActivity --es access_id $a --es access_secret $b" | Out-Null
  Start-Sleep 2
  $log = & $adb logcat -d -s HomeHQ 2>$null | Select-String 'Access token (saved|removed)' | Select-Object -Last 1
  if ($log) { 'Frame: ' + ($log.Line -replace '^.*HomeHQ\s*:\s*', '') } else { 'Sent to the frame, but it did not confirm. Is the new kiosk app installed?' }
}
