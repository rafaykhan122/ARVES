$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot 'Run-ArvesIsolatedRegression.ps1'
$source = Get-Content -LiteralPath $path -Raw
if ($source -match 'function Start-IsolatedProcess\(\[string\]\$file, \[string\[\]\]\$args') { throw 'Start-IsolatedProcess still uses the PowerShell automatic $args variable.' }
if ($source -notmatch '\[string\[\]\]\$argumentList') { throw 'Start-IsolatedProcess does not declare an explicit argumentList parameter.' }
if ($source -notmatch 'ArgumentList \$argumentList') { throw 'Start-Process does not receive the explicit argumentList.' }
if ($source -notmatch "stage = 'SMTP capture startup'") { throw 'SMTP startup stage diagnostic is missing.' }
if ($source -notmatch "stage = 'isolated backend startup'") { throw 'Backend startup stage diagnostic is missing.' }
if ($source -notmatch "stage = 'backend health check'") { throw 'Backend health stage diagnostic is missing.' }
if ($source -notmatch "stage = 'application-generated email probe'") { throw 'Application probe stage diagnostic is missing.' }
if ($source -notmatch 'infrastructure-probe-.*@example\.com') { throw 'Synthetic probe must use a valid non-special email domain.' }
if ($source -notmatch 'Get-SafeResponseBody') { throw 'Sanitized HTTP response diagnostics are missing.' }
if ($source -notmatch 'SMTP_CAPTURE_PORT') { throw 'SMTP capture port forwarding is missing.' }
if ($source -notmatch "SMTP_AUTH_ENABLED = 'false'") { throw 'Explicit isolated SMTP authentication disablement is missing.' }
if ($source -notmatch "SMTP_USE_SSL = 'false'") { throw 'Explicit isolated SMTP SSL disablement is missing.' }
if ($source -notmatch 'Wait-Tcp') { throw 'SMTP readiness check is missing.' }
if ($source -notmatch 'Preserve-SanitizedLogs') { throw 'Failure diagnostics preservation is missing.' }
if ($source -notmatch 'Stop-IsolatedProcessTree') { throw 'Race-safe isolated process cleanup is missing.' }
if ($source -notmatch 'UseExistingDatabase') { throw 'Existing-database mode is missing.' }
if ($source -notmatch '(?s)\$stage = ''regression test execution''.*Push-Location \$backend.*pytest -q -p no:cacheprovider tests.*finally.*Pop-Location') { throw 'Regression tests are not location-safe or do not discover backend/tests.' }
if ($source -notmatch 'no:cacheprovider') { throw 'Pytest cache provider is not disabled for isolated runs.' }
if ($source -notmatch 'NEXT_PUBLIC_API_URL') { throw 'Isolated frontend API configuration is missing.' }
if ($source -notmatch 'ARVES_NEXT_DIST_DIR') { throw 'Isolated Next.js distDir configuration is missing.' }
if ($source -notmatch "'playwright', 'test'") { throw 'Browser acceptance execution is missing from -WithBrowser mode.' }
if ($source -notmatch 'BrowserGrep') { throw 'Targeted Playwright grep support is missing.' }
Write-Output 'Run-ArvesIsolatedRegression.ps1 argument-contract checks passed.'
