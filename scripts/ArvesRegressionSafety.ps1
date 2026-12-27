# Windows PowerShell 5.1. Definitions only: loading this file must never start a run.
function Assert-TestTarget($Target) {
    if ($null -eq $Target -or $Target.Name -cnotmatch '\Aarves_test_[a-z0-9][a-z0-9_]{0,51}\z' -or
        $Target.Name -match 'arves_db' -or $Target.HostName -cne '127.0.0.1' -or
        $Target.Port -isnot [int] -or $Target.Port -lt 1 -or $Target.Port -gt 65535 -or
        $Target.Port -in 3000,8000 -or $Target.Mode -cnotin 'Existing','Disposable','Cluster') {
        throw 'Invalid isolated database target.'
    }
    $role = if ($Target.Mode -ceq 'Cluster') { 'arves_test_user' } else { 'arves_test_runner' }
    if ($Target.Role -cne $role) { throw 'Invalid isolated database role.' }
    if ($Target.Mode -cne 'Existing' -and $Target.Name -cnotmatch '\Aarves_test_[a-f0-9]{32}\z') {
        throw 'Invalid disposable database name.'
    }
}

function New-TestTarget([string]$Mode, [string]$Name, [string]$Role, [string]$HostName, [int]$Port) {
    if ($HostName -ieq 'localhost') { $HostName = '127.0.0.1' }
    $target = @{Mode=$Mode; Name=$Name; Role=$Role; HostName=$HostName; Port=$Port}
    Assert-TestTarget $target
    return $target
}

function Read-LocalDatabaseUrl([string]$Value) {
    # Do not preserve URL options: libpq host, service, dbname or options can override the authority.
    $pattern = '\Apostgresql(?:\+psycopg)?://(?<user>[a-z_][a-z0-9_]{0,62}):(?<pw>(?:%[0-9A-Fa-f]{2}|[^%/@?#\s])+?)@(?<server>localhost|127\.0\.0\.1)(?::(?<port>[1-9][0-9]{0,4}))?/(?<db>[a-z_][a-z0-9_]{0,62})\z'
    if ($Value -cnotmatch $pattern) { throw 'Invalid or nonlocal database configuration.' }
    $port = if ($Matches.port) { [int]$Matches.port } else { 5432 }
    $result = @{Name=$Matches.db; Role=$Matches.user; HostName='127.0.0.1'; Port=$port; Password=[Uri]::UnescapeDataString($Matches.pw)}
    if ($port -gt 65535 -or $port -in 3000,8000 -or $result.Password -match '[\x00-\x1f]') { throw 'Invalid connection parameters.' }
    return $result
}

function Assert-SeparateDatabase($Target, $Application) {
    Assert-TestTarget $Target
    if (!$Application.Name -or !$Application.Role -or !$Application.Port -or
        $Target.Name -ieq $Application.Name -or
        ($Target.Port -eq $Application.Port -and $Target.Role -ieq $Application.Role)) {
        throw 'Application and test identities must be distinct.'
    }
}

function New-TestDatabaseUrl($Target, [string]$Password) {
    Assert-TestTarget $Target
    if ([string]::IsNullOrWhiteSpace($Password) -or $Password -match '[\x00-\x1f]') { throw 'Test credential required.' }
    return 'postgresql+psycopg://{0}:{1}@127.0.0.1:{2}/{3}' -f $Target.Role,[Uri]::EscapeDataString($Password),$Target.Port,$Target.Name
}

function Assert-EffectiveDatabase($Target, [string]$Url, [string]$TestUrl) {
    Assert-TestTarget $Target
    $effective = Read-LocalDatabaseUrl $Url
    if ($Url -cne $TestUrl -or $Url -cne (New-TestDatabaseUrl $Target $effective.Password)) {
        throw 'Unexpected effective database connection.'
    }
}

function Assert-DatabaseIdentity($Target, [string]$Identity) {
    Assert-TestTarget $Target
    # One row, including the actual endpoint, both identities, role safety and database OID.
    $expected = '{0}|{1}|{1}|127.0.0.1|{2}|safe|' -f $Target.Name,$Target.Role,$Target.Port
    if (!$Identity -or !$Identity.StartsWith($expected, [StringComparison]::Ordinal) -or
        $Identity.Substring($expected.Length) -cnotmatch '\A[1-9][0-9]{0,9}\z') {
        throw 'Database identity or privilege check failed.'
    }
    return $Identity.Substring($expected.Length)
}

function Invoke-VerifiedStep($State, [scriptblock]$ReadIdentity, [scriptblock]$Action) {
    $State.Verified = $false
    Assert-SeparateDatabase $State.Target $State.Application
    Assert-EffectiveDatabase $State.Target $env:DATABASE_URL $env:ARVES_TEST_DATABASE_URL
    $oid = Assert-DatabaseIdentity $State.Target (& $ReadIdentity)
    if ($State.Oid -and $State.Oid -cne $oid) { throw 'Database changed during run.' }
    Assert-EffectiveDatabase $State.Target $env:DATABASE_URL $env:ARVES_TEST_DATABASE_URL
    if ($State.Created -and $State.CreatedOid -cne $oid) { throw 'Created database identity mismatch.' }
    $State.Oid = $oid
    $State.Verified = $true
    & $Action
}

function Invoke-OwnedDatabaseDrop($State, [scriptblock]$ReadOwner, [scriptblock]$Drop) {
    if (!$State.Created -or $State.Target.Mode -cne 'Disposable') { return }
    Assert-SeparateDatabase $State.Target $State.Application
    if (!$State.Verified -or !$State.Oid -or $State.Target.Name -cne ('arves_test_' + $State.Id) -or
        $State.Target.Port -ne $State.Application.Port -or $State.CreatedOid -cne $State.Oid -or
        (& $ReadOwner) -cne $State.Oid) { throw 'Cannot prove disposable database ownership.' }
    & $Drop
    $State.Created = $false
}

function Assert-PlainAttributes([IO.FileAttributes]$Attributes) {
    if ($Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Redirected path refused.' }
}

function Assert-PlainPath([string]$Path) {
    if ($Path -notmatch '\A[A-Za-z]:\\' -or [IO.Path]::GetFullPath($Path) -ine $Path) { throw 'Expected an absolute local path.' }
    for ($part = $Path; $part; $part = [IO.Path]::GetDirectoryName($part)) {
        Assert-PlainAttributes ([IO.File]::GetAttributes($part))
    }
}

function Get-RunPath([string]$Repo, [string]$Id, [string]$Kind) {
    if ($Id -cnotmatch '\A[a-f0-9]{32}\z') { throw 'Invalid run identifier.' }
    $base = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
    $repoPath = [IO.Path]::GetFullPath($Repo).TrimEnd('\')
    if (!$Repo -or $repoPath.Length -le 3 -or $base.Length -le 3 -or
        ($base + '\').StartsWith($repoPath + '\', [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Unsafe temporary location.'
    }
    if ($Kind -ceq 'Work') { return [IO.Path]::Combine($base, "arves-isolated-$Id") }
    if ($Kind -ceq 'Frontend') { return [IO.Path]::Combine($repoPath, ".next-e2e-$Id") }
    throw 'Unknown workspace kind.'
}

function New-RunDirectory([string]$Repo, [string]$Id, [string]$Kind) {
    $root = Get-RunPath $Repo $Id $Kind
    Assert-PlainPath ([IO.Path]::GetDirectoryName($root))
    # No -Force: a collision never conveys ownership. Empty partial initialization is left alone.
    New-Item -ItemType Directory -Path $root -ErrorAction Stop | Out-Null
    Assert-PlainPath $root
    $key = [guid]::NewGuid().ToString('N')
    $marker = [IO.Path]::Combine($root,'.arves-owner')
    $stream = [IO.File]::Open($marker, 'CreateNew', 'Write', 'None')
    try { $bytes = [Text.Encoding]::ASCII.GetBytes($key); $stream.Write($bytes,0,$bytes.Length) }
    finally { $stream.Dispose() }
    return @{Root=$root; Id=$Id; Key=$key; Kind=$Kind; Removed=$false}
}

function Assert-RunDirectory($Run, [string]$Repo) {
    if (!$Run -or !$Run.Root -or $Run.Removed -or $Run.Key -cnotmatch '\A[a-f0-9]{32}\z' -or
        $Run.Root -cne (Get-RunPath $Repo $Run.Id $Run.Kind)) { throw 'Unowned workspace.' }
    Assert-PlainPath $Run.Root
    $marker = [IO.Path]::Combine($Run.Root,'.arves-owner')
    Assert-PlainPath $marker
    if ([IO.File]::ReadAllText($marker) -cne $Run.Key) { throw 'Invalid ownership marker.' }
}

function New-DocumentDirectory($Run, [string]$Repo) {
    Assert-RunDirectory $Run $Repo
    if ($Run.Kind -cne 'Work') { throw 'Invalid document workspace.' }
    $path = [IO.Path]::Combine($Run.Root,'documents')
    New-Item -ItemType Directory -Path $path -ErrorAction Stop | Out-Null
    Assert-PlainPath $path
    return $path
}

function Assert-PlainTree([string]$Path) {
    Assert-PlainPath $Path
    foreach ($entry in [IO.Directory]::EnumerateFileSystemEntries($Path)) {
        $attributes = [IO.File]::GetAttributes($entry)
        Assert-PlainAttributes $attributes
        if ($attributes -band [IO.FileAttributes]::Directory) { Assert-PlainTree $entry }
    }
}

function Remove-RunDirectory($Run, [string]$Repo) {
    if ($null -eq $Run -or $Run.Removed) { return }
    Assert-RunDirectory $Run $Repo
    Assert-PlainTree $Run.Root
    Assert-RunDirectory $Run $Repo
    [IO.Directory]::Delete($Run.Root, $true)
    $Run.Removed = $true
}

function Get-IsolatedPort($Selected, [int]$First, [int]$Last, [scriptblock]$IsOccupied) {
    if ($First -lt 1024 -or $Last -gt 65535 -or $First -gt $Last) { throw 'Invalid isolated port range.' }
    for ($port=$First; $port -le $Last; $port++) {
        if ($port -in 3000,8000,5432 -or $Selected.Contains($port)) { continue }
        $occupied = & $IsOccupied $port
        if ($occupied -isnot [bool]) { throw 'Port availability unknown.' }
        if ($occupied) { continue }
        if ($Selected.Add($port)) { return $port }
    }
    throw 'Isolated port range exhausted.'
}

function Test-PortOccupied([int]$Port) {
    $net = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties()
    return $Port -in $net.GetActiveTcpListeners().Port
}

function Assert-ServiceOwner($Service, $Owners) {
    if (!$Service -or !$Service.Process -or !$Service.Job -or $Service.Stopped -or $Service.Process.HasExited -or !@($Owners).Count) {
        throw 'Owned service unavailable.'
    }
    foreach ($owner in $Owners) {
        if (!$owner -or !$Service.Job.Contains([int]$owner)) { throw 'Foreign listener refused.' }
    }
}

function Stop-IsolatedProcessTree($Service, [string]$RunId) {
    if (!$Service -or $Service.Stopped) { return }
    if ($RunId -cnotmatch '\A[a-f0-9]{32}\z' -or $Service.RunId -cne $RunId -or !$Service.Job) { throw 'Unowned process group.' }
    # The kernel job, not a numeric PID or parent snapshot, owns all descendants.
    if ($Service.CleanupUncertain) { throw 'Process termination was not confirmed.' }
    try { $Service.Job.Dispose() } catch { $Service.CleanupUncertain = $true; throw }
    $Service.Stopped = $true
    if ($Service.Process) { $Service.Process.Dispose() }
}

function Get-IsolatedSettings($Run, [string]$Repo, [int]$ApiPort, [int]$WebPort, [int]$MailPort) {
    Assert-RunDirectory $Run $Repo
    $documents = [IO.Path]::Combine($Run.Root,'documents')
    Assert-PlainPath $documents
    if ($Run.Kind -cne 'Work' -or $ApiPort -notin (8005..8025) -or $MailPort -notin (8026..8125) -or
        $WebPort -notin (3004..3103)) { throw 'Invalid service settings.' }
    return @{
        PYTHON_DOTENV_DISABLED='1'; PYTHONDONTWRITEBYTECODE='1'; PYTHONNOUSERSITE='1'
        ARVES_DOCUMENT_STORAGE_DIR=$documents; ARVES_AI_PROVIDER='offline'
        OPENAI_API_KEY=$null; OPENAI_MODEL=$null; OPENAI_BASE_URL=$null
        SMTP_HOST='127.0.0.1'; SMTP_PORT="$MailPort"; SMTP_CAPTURE_HOST='127.0.0.1'; SMTP_CAPTURE_PORT="$MailPort"
        SMTP_USERNAME=$null; SMTP_PASSWORD=$null; SMTP_AUTH_ENABLED='false'; SMTP_USE_TLS='false'; SMTP_USE_SSL='false'
        SMTP_FROM_EMAIL='arves@example.test'; SMTP_FROM_NAME='ARVES'
        ARVES_SMTP_CAPTURE_FILE=[IO.Path]::Combine($Run.Root,'latest.eml')
        ARVES_TEST_API_URL="http://127.0.0.1:$ApiPort"; NEXT_PUBLIC_API_URL="http://127.0.0.1:$ApiPort"
        FRONTEND_BASE_URL="http://127.0.0.1:$WebPort"; ARVES_TEST_FRONTEND_URL="http://127.0.0.1:$WebPort"
        ALLOWED_ORIGINS="http://127.0.0.1:$WebPort,http://localhost:$WebPort"
        ARVES_NEXT_DIST_DIR=".next-e2e-$WebPort"; NEXT_TELEMETRY_DISABLED='1'
        NO_PROXY='localhost,127.0.0.1'
    }
}

function Invoke-RunEnvironment([hashtable]$Settings, [scriptblock]$Body) {
    $saved = @{}
    $pattern = '^(PG|ARVES_|SMTP_|OPENAI_|JWT_|DATABASE_URL$|FRONTEND_BASE_URL$|ALLOWED_ORIGINS$|COOKIE_SECURE$|PYTHON|PYTEST_|NODE_OPTIONS$|NEXT_PUBLIC_|(?:HTTP|HTTPS|ALL)_PROXY$|PLAYWRIGHT_HTML_|PWDEBUG$|PROJECT_INVITATION_|EMAIL_VERIFICATION_|ACCESS_TOKEN_|SESSION_MAX_|REMEMBER_ME_|PASSWORD_RESET_)'
    $names = @([Environment]::GetEnvironmentVariables().Keys | Where-Object { $_ -match $pattern }) + @($Settings.Keys)
    try {
        foreach ($name in $names) {
            if ($saved.ContainsKey($name)) { continue }
            $saved[$name] = [Environment]::GetEnvironmentVariable($name)
            [Environment]::SetEnvironmentVariable($name,$Settings[$name],'Process')
        }
        & $Body
    } finally {
        foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name,$saved[$name],'Process') }
    }
}

function Get-SafeDiagnostic([string]$Stage, [int]$Line, [int]$ExitCode) {
    # No free-form data: stdout, exception messages, HTTP bodies and emails are never copied.
    $allowed = @('initialization','port allocation','port range exhausted','port conflict','database preflight','database bootstrap','Alembic migration',
        'SMTP capture startup','SMTP capture readiness','isolated backend startup','backend health check',
        'application-generated email probe','verification token integrity diagnostic','regression test execution',
        'isolated frontend startup','authenticated browser acceptance','cleanup')
    if ($Stage -cnotin $allowed) { $Stage = 'unknown' }
    return "Isolated workflow failed: stage=$Stage line=$Line code=$ExitCode"
}

function Invoke-RunCleanup($Result, [scriptblock]$Cleanup) {
    try { & $Cleanup }
    catch {
        $Result.CleanupFailed = $true
        if (!$Result.Failure) { $Result.Failure = Get-SafeDiagnostic 'cleanup' $_.InvocationInfo.ScriptLineNumber -1 }
    }
}

function New-RunStartInfo([string]$File, [string[]]$ArgumentList, [string]$WorkingDirectory, [string]$TempRoot, [hashtable]$Extra=@{}) {
    # The wrapper cannot fork until assigned. No user-controlled text is interpreted as shell source.
    $gate = @'
if ([Console]::ReadLine() -cne 'start') { exit 1 };
[string[]]$argv = ConvertFrom-Json -InputObject $env:ARVES_GATE_ARGS;
$exe = $env:ARVES_GATE_FILE;
$output = $env:ARVES_COMMAND_OUTPUT;
Remove-Item Env:ARVES_GATE_ARGS,Env:ARVES_GATE_FILE,Env:ARVES_COMMAND_OUTPUT;
if ($output) { & $exe @argv *> $output } else { & $exe @argv *> $null };
if ($null -eq $LASTEXITCODE) { exit 1 };
exit $LASTEXITCODE
'@
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = Join-Path $PSHOME 'powershell.exe'
    $info.Arguments = '-NoProfile -NonInteractive -Command "' + $gate.Replace([Environment]::NewLine," ").Replace([char]10,[char]32) + '"'
    $info.WorkingDirectory = $WorkingDirectory
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    foreach ($variable in 'TEMP','TMP','TMPDIR') { $info.EnvironmentVariables[$variable] = $TempRoot }
    foreach ($key in $Extra.Keys) {
        if ($key -notin 'ARVES_DIAGNOSTIC_EMAIL','ARVES_COMMAND_OUTPUT') { throw 'Unexpected child environment override.' }
        $info.EnvironmentVariables[$key] = $Extra[$key]
    }
    $info.EnvironmentVariables['ARVES_GATE_FILE'] = $File
    $info.EnvironmentVariables['ARVES_GATE_ARGS'] = ConvertTo-Json -InputObject $ArgumentList -Compress
    return $info
}

function Save-RunDiagnostic([string]$Repo, [string]$Id, [string]$Stage, [int]$Line, [int]$Code, [string]$Details=$null) {
    if ($Id -cnotmatch '\A[a-f0-9]{32}\z') { throw 'Invalid diagnostic identifier.' }
    $destination = $Repo
    Assert-PlainPath $destination
    foreach ($part in 'audit','isolated-runs',$Id) {
        $destination = [IO.Path]::Combine($destination,$part)
        if ($part -eq $Id -or ![IO.Directory]::Exists($destination)) {
            New-Item -ItemType Directory -Path $destination -ErrorAction Stop | Out-Null
        }
        Assert-PlainPath $destination
    }
    $message = Get-SafeDiagnostic $Stage $Line $Code
    if ($Details) { $message += [Environment]::NewLine + $Details }
    $file = [IO.File]::Open([IO.Path]::Combine($destination,'failure.log'),'CreateNew','Write','None')
    try { $bytes = [Text.Encoding]::UTF8.GetBytes($message); $file.Write($bytes,0,$bytes.Length) }
    finally { $file.Dispose() }
}
