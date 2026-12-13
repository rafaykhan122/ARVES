[CmdletBinding()]
param(
    [switch]$WithBrowser,
    [switch]$BrowserOnly,
    [switch]$TokenDiagnostic,
    [string]$BrowserGrep,
    [switch]$UseExistingDatabase,
    [string]$TestDatabaseName = 'arves_test_regression',
    [string]$TestDatabaseUser = 'arves_test_runner',
    [string]$TestDatabaseHost = '127.0.0.1',
    [int]$TestDatabasePort = 5432
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $repo 'backend'
$python = Join-Path $backend '.venv\Scripts\python.exe'
$psql = 'C:\Program Files\PostgreSQL\17\bin\psql.exe'
$pgCtl = 'C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe'
$initdb = 'C:\Program Files\PostgreSQL\17\bin\initdb.exe'
$createdProcesses = @()
$testDatabase = $null
$temporaryPostgres = $false
$postgresData = $null
$stage = 'initialization'
$pushedLocation = $false
$workflowSucceeded = $false
$testRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("arves-isolated-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $testRoot | Out-Null

function Get-FreePort([int]$start) {
    for ($port = $start; $port -lt ($start + 100); $port++) {
        $occupied = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
        if (-not $occupied) { return $port }
    }
    throw "No free port found in range $start-$($start + 99)."
}

function Start-IsolatedProcess([string]$file, [string[]]$argumentList, [string]$workingDirectory, [string]$logName) {
    if (-not $argumentList -or @($argumentList).Count -eq 0 -or @($argumentList) -contains $null) {
        throw "Startup argument construction produced an empty/null argument list for $file."
    }
    $log = Join-Path $testRoot $logName
    $process = Start-Process -FilePath $file -ArgumentList $argumentList -WorkingDirectory $workingDirectory -RedirectStandardOutput $log -RedirectStandardError (Join-Path $testRoot "$logName.err") -WindowStyle Hidden -PassThru
    $script:createdProcesses += $process
    return $process
}

function Wait-Http([string]$uri, [int]$attempts = 30) {
    for ($attempt = 0; $attempt -lt $attempts; $attempt++) {
        try { $response = Invoke-WebRequest -UseBasicParsing -Uri $uri -TimeoutSec 3; if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) { return } } catch { Start-Sleep -Milliseconds 500 }
    }
    throw "Service did not become ready: $uri"
}

function Wait-Tcp([string]$hostName, [int]$port, [int]$attempts = 30) {
    for ($attempt = 0; $attempt -lt $attempts; $attempt++) {
        if (Test-NetConnection -ComputerName $hostName -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue) { return }
        Start-Sleep -Milliseconds 300
    }
    throw "TCP service did not become ready: ${hostName}:$port"
}

function Preserve-SanitizedLogs {
    $destination = Join-Path $repo ("audit\isolated-runs\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    Get-ChildItem -LiteralPath $testRoot -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '\.log(?:\.err)?$' } | ForEach-Object {
        $content = Get-Content -LiteralPath $_.FullName -Raw -ErrorAction SilentlyContinue
        $content = $content -replace '(?i)(token=)[^&\s]+', '$1[REDACTED]'
        $content = $content -replace '(?i)(password|secret|authorization)\s*[:=]\s*[^\s,;]+', '$1=[REDACTED]'
        Set-Content -LiteralPath (Join-Path $destination $_.Name) -Value $content -Encoding UTF8
    }
    Write-Output "Sanitized isolated diagnostics preserved at $destination"
}

function Stop-IsolatedProcessTree($process) {
    if (-not $process) { return }
    try { Get-Process -Id $process.Id -ErrorAction Stop | Out-Null } catch { return }
    try { & taskkill.exe /PID $process.Id /T /F *> $null } catch { }
}

function Get-SafeResponseBody([System.Net.WebException]$exception) {
    if (-not $exception.Response) { return $exception.Message }
    $reader = [System.IO.StreamReader]::new($exception.Response.GetResponseStream())
    try { $body = $reader.ReadToEnd() } finally { $reader.Dispose() }
    return ($body -replace '(?i)(password|token|secret|authorization)"?\s*:\s*"[^"]*"', '$1:"[REDACTED]"')
}

try {
    if (-not (Test-Path -LiteralPath $python)) { throw "Backend virtual environment not found: $python" }
    if (-not (Test-Path -LiteralPath $psql)) { throw "PostgreSQL client not found: $psql" }

    $envFile = Join-Path $backend '.env'
    if (-not (Test-Path -LiteralPath $envFile)) { throw 'backend/.env is required to derive the PostgreSQL server connection; no secrets are printed.' }
    foreach ($line in Get-Content -LiteralPath $envFile) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
            $value = $Matches[2].Trim().Trim('"').Trim("'")
            [Environment]::SetEnvironmentVariable($Matches[1], $value, 'Process')
        }
    }
    $applicationDatabaseUrl = $env:DATABASE_URL
    if (-not $applicationDatabaseUrl) { throw 'DATABASE_URL is missing from backend/.env.' }
    if ($applicationDatabaseUrl -match '/arves_db(?:\?|$)' -and -not $UseExistingDatabase) { Write-Output 'Application database detected as arves_db; only the PostgreSQL maintenance database will be used to create a new isolated database.' }
    if ($UseExistingDatabase) { Write-Output "Using pre-created isolated database '$TestDatabaseName'; no database or cluster creation will be attempted." }

    $databaseUri = [Uri]($applicationDatabaseUrl -replace '^postgresql\+psycopg', 'postgresql')
    $credentials = $databaseUri.UserInfo.Split(':', 2)
    $dbUser = [Uri]::UnescapeDataString($credentials[0])
    $dbPassword = if ($credentials.Count -gt 1) { [Uri]::UnescapeDataString($credentials[1]) } else { $null }
    $dbHost = $databaseUri.Host
    $dbPort = if ($databaseUri.Port -gt 0) { $databaseUri.Port } else { 5432 }
    if ($UseExistingDatabase) {
        if ($TestDatabaseName -match '(?i)arves_db' -or $TestDatabaseUser -eq 'postgres') { throw 'Refusing existing database mode: unsafe database or administrative role.' }
        $securePassword = Read-Host "Enter the password for $TestDatabaseUser@$TestDatabaseHost (input is hidden)" -AsSecureString
        $dbPassword = [System.Net.NetworkCredential]::new('', $securePassword).Password
        $dbHost = $TestDatabaseHost; $dbPort = $TestDatabasePort; $dbUser = $TestDatabaseUser; $testDatabase = $TestDatabaseName
        $env:PGPASSWORD = $dbPassword
        $escapedUser = [Uri]::EscapeDataString($dbUser); $escapedPassword = [Uri]::EscapeDataString($dbPassword)
        $testDatabaseUrl = "postgresql+psycopg://${escapedUser}:${escapedPassword}@${dbHost}:${dbPort}/${testDatabase}"
        $identity = (& $psql -h $dbHost -p $dbPort -U $dbUser -d $testDatabase -Atc "SELECT current_database() || '|' || current_user").Trim()
        if ($LASTEXITCODE -ne 0 -or $identity -ne "$testDatabase|$dbUser") { throw "Isolated database identity check failed; expected $testDatabase|$dbUser." }
        Write-Output "Verified isolated database identity: $identity"
    } else {
        $env:PGPASSWORD = $dbPassword
        $testDatabase = 'arves_test_' + (Get-Date -Format 'yyyyMMddHHmmss') + '_' + (Get-Random -Minimum 1000 -Maximum 9999)
        if ($testDatabase -match 'arves_db') { throw 'Generated test database failed the safety guard.' }
        & $psql -h $dbHost -p $dbPort -U $dbUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE `"$testDatabase`"" | Out-Null
        if ($LASTEXITCODE -eq 0) {
            $testDatabaseUrl = $applicationDatabaseUrl -replace '/[^/?]+(?=\?|$)', "/$testDatabase"
        } else {
        if (-not (Test-Path -LiteralPath $initdb) -or -not (Test-Path -LiteralPath $pgCtl)) { throw 'Application DB user cannot create databases and no local PostgreSQL cluster tools are available.' }
        $temporaryPostgres = $true
        $postgresData = Join-Path $testRoot 'postgres-data'
        $dbPort = Get-FreePort 55432
        & $initdb -D $postgresData -U arves_test_user -A trust --no-locale --encoding=UTF8 | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Temporary isolated PostgreSQL cluster initialization failed.' }
        $control = Start-Process -FilePath $pgCtl -ArgumentList @('-D', ('"{0}"' -f $postgresData), '-l', ('"{0}"' -f (Join-Path $testRoot 'postgres.log')), '-o', ('"-h 127.0.0.1 -p {0}"' -f $dbPort), '-w', 'start') -WindowStyle Hidden -PassThru
        $control.WaitForExit()
        if ($control.ExitCode -ne 0) { throw 'Temporary isolated PostgreSQL cluster startup failed.' }
        $dbHost = '127.0.0.1'; $dbUser = 'arves_test_user'; $dbPassword = ''
        & $psql -h $dbHost -p $dbPort -U $dbUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE `"$testDatabase`"" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Dedicated database creation in temporary isolated cluster failed.' }
        $testDatabaseUrl = "postgresql+psycopg://arves_test_user@127.0.0.1:$dbPort/$testDatabase"
        }
    }
    $smtpPort = Get-FreePort 8026
    $backendPort = Get-FreePort 8005
    $frontendPort = Get-FreePort 3004
    $captureFile = Join-Path $testRoot 'latest.eml'

    $env:ARVES_TEST_API_URL = "http://127.0.0.1:$backendPort"
    $env:ARVES_TEST_DATABASE_URL = $testDatabaseUrl
    $env:ARVES_SMTP_CAPTURE_FILE = $captureFile
    $env:DATABASE_URL = $testDatabaseUrl
    $env:SMTP_HOST = '127.0.0.1'
    $env:SMTP_PORT = "$smtpPort"
    $env:SMTP_CAPTURE_HOST = '127.0.0.1'
    $env:SMTP_CAPTURE_PORT = "$smtpPort"
    $env:SMTP_USERNAME = ''
    $env:SMTP_PASSWORD = ''
    $env:SMTP_AUTH_ENABLED = 'false'
    $env:SMTP_FROM_EMAIL = 'arves@example.test'
    $env:SMTP_FROM_NAME = 'ARVES'
    $env:SMTP_USE_TLS = 'false'
    $env:SMTP_USE_SSL = 'false'
    $env:FRONTEND_BASE_URL = "http://localhost:$frontendPort"
    $env:ALLOWED_ORIGINS = "http://localhost:$frontendPort,http://127.0.0.1:$frontendPort"
    $env:NEXT_PUBLIC_API_URL = "http://localhost:$backendPort"
    $env:ARVES_TEST_FRONTEND_URL = "http://localhost:$frontendPort"
    $env:ARVES_NEXT_DIST_DIR = ".next-e2e-$frontendPort"

    $stage = 'Alembic migration'
    Push-Location $backend
    $pushedLocation = $true
    try {
        & $python -m alembic upgrade head
        if ($LASTEXITCODE -ne 0) { throw 'Alembic upgrade failed for isolated database.' }
    } finally {
        Pop-Location
        $pushedLocation = $false
    }

    $stage = 'SMTP capture startup'
    $smtp = Start-IsolatedProcess $python @('-m', 'tests._smtp_capture') $backend 'smtp.log'
    $stage = 'SMTP capture readiness'
    Wait-Tcp '127.0.0.1' $smtpPort
    $stage = 'isolated backend startup'
    $backendProcess = Start-IsolatedProcess $python @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$backendPort") $backend 'backend.log'
    $stage = 'backend health check'
    Wait-Http "$($env:ARVES_TEST_API_URL)/health"

    $stage = 'application-generated email probe'
    $probeEmail = "infrastructure-probe-$([guid]::NewGuid().ToString('N').Substring(0, 10))@example.com"
    $probeBody = @{ full_name = 'Isolated Infrastructure Probe'; email = $probeEmail; password = 'ArvesInfrastructure!2026' } | ConvertTo-Json
    try {
        Invoke-RestMethod -Method Post -Uri "$($env:ARVES_TEST_API_URL)/api/auth/signup" -ContentType 'application/json' -Body $probeBody | Out-Null
    } catch [System.Net.WebException] {
        $statusCode = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
        throw "Application email probe HTTP $statusCode response: $(Get-SafeResponseBody $_.Exception)"
    }
    for ($attempt = 0; $attempt -lt 20 -and -not (Test-Path -LiteralPath $captureFile); $attempt++) { Start-Sleep -Milliseconds 250 }
    if (-not (Test-Path -LiteralPath $captureFile)) { throw 'Actual application-generated signup email was not captured.' }
    $env:ARVES_DIAGNOSTIC_EMAIL = $probeEmail
    $stage = 'verification token integrity diagnostic'
    Push-Location $backend
    $pushedLocation = $true
    try {
        & $python -c "import runpy; runpy.run_path('tests/verification_token_diagnostic.py', run_name='__main__')"
        $diagnosticExit = $LASTEXITCODE
    } finally {
        Pop-Location
        $pushedLocation = $false
    }
    if ($diagnosticExit -ne 0) { throw "Verification token diagnostic failed with exit code $diagnosticExit." }
    if ($TokenDiagnostic) { $workflowSucceeded = $true; Write-Output 'Token diagnostic completed successfully.'; return }
    Write-Output "Isolated services ready: API=$($env:ARVES_TEST_API_URL); SMTP=127.0.0.1:$smtpPort; DB=$testDatabase; capture=verified"

    $stage = 'regression test execution'
    $testExit = 0
    Push-Location $backend
    $pushedLocation = $true
    try {
    if (-not $BrowserOnly) { & $python -m pytest -q -p no:cacheprovider tests }
        $testExit = $LASTEXITCODE
    } finally {
        Pop-Location
        $pushedLocation = $false
    }
    if ($testExit -ne 0) { throw "Regression suite failed with exit code $testExit." }
    if ($WithBrowser -or $BrowserOnly) {
        if (-not (Test-Path -LiteralPath (Join-Path $repo 'node_modules\@playwright\test'))) { throw 'Playwright is not installed. Run npm.cmd install from the repository root, then npm.cmd exec -- playwright install chromium.' }
        $stage = 'isolated frontend startup'
        $frontendProcess = Start-IsolatedProcess 'npm.cmd' @('run', 'dev', '--', '-p', "$frontendPort") $repo 'frontend.log'
        Wait-Http "http://localhost:$frontendPort/login"
        $stage = 'authenticated browser acceptance'
        Push-Location $repo
        $pushedLocation = $true
        try {
            $playwrightArguments = @('exec', '--', 'playwright', 'test', '--config=playwright.config.ts')
            if ($BrowserGrep) { $playwrightArguments += @('--grep', $BrowserGrep) }
            & npm.cmd @playwrightArguments
            $browserExit = $LASTEXITCODE
        } finally {
            Pop-Location
            $pushedLocation = $false
        }
        if ($browserExit -ne 0) { throw "Browser acceptance suite failed with exit code $browserExit." }
    }
    $workflowSucceeded = $true
    Write-Output 'Isolated regression suite completed successfully.'
}
catch {
    $failureLine = $_.InvocationInfo.ScriptLineNumber
    Write-Error "Isolated workflow failed during '$stage' at Run-ArvesIsolatedRegression.ps1 line ${failureLine}: $($_.Exception.Message)"
    throw
}
finally {
    if ($pushedLocation) { Pop-Location -ErrorAction SilentlyContinue }
    foreach ($process in $createdProcesses) {
        Stop-IsolatedProcessTree $process
    }
    if ($testDatabase -and $testDatabase -notmatch '^arves_test_') { throw 'Refusing cleanup: generated database name failed guard.' }
    if ($temporaryPostgres -and $postgresData -and (Test-Path -LiteralPath $pgCtl)) {
        & $pgCtl -D $postgresData -m fast -w stop | Out-Null
    } elseif ($testDatabase -and -not $UseExistingDatabase -and (Test-Path -LiteralPath $psql)) {
        & $psql -h $dbHost -p $dbPort -U $dbUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS `"$testDatabase`"" | Out-Null
    }
    if (-not $workflowSucceeded) { Preserve-SanitizedLogs }
    Remove-Item -LiteralPath $testRoot -Recurse -Force -ErrorAction SilentlyContinue
}
