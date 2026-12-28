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
. (Join-Path $PSScriptRoot 'ArvesRegressionSafety.ps1')
$repo = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $repo 'backend'
$python = Join-Path $backend '.venv\Scripts\python.exe'
$pgBin = 'C:\Program Files\PostgreSQL\17\bin'
$psql = Join-Path $pgBin 'psql.exe'

function Initialize-RunJobType {
    if ('ArvesRunJob' -as [type]) { return }
    # PS 5.1 lacks Kill(entireProcessTree). Keep a private, non-inheritable Windows job handle.
    Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.ComponentModel;
using System.Runtime.InteropServices;
public sealed class ArvesRunJob : IDisposable {
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int info, byte[] data, int size);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job, int info, [Out] byte[] data, int size, IntPtr returned);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    IntPtr handle;
    public ArvesRunJob() {
        handle = CreateJobObject(IntPtr.Zero, null);
        if (handle == IntPtr.Zero) throw new Win32Exception();
        // JOBOBJECT_EXTENDED_LIMIT_INFORMATION.BasicLimitInformation.LimitFlags
        byte[] info = new byte[IntPtr.Size == 8 ? 144 : 112];
        BitConverter.GetBytes(0x2000).CopyTo(info, 16); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (!SetInformationJobObject(handle, 9, info, info.Length)) {
            CloseHandle(handle); handle = IntPtr.Zero; throw new Win32Exception();
        }
    }
    public void Assign(Process process) {
        if (!AssignProcessToJobObject(handle, process.Handle)) throw new Win32Exception();
    }
    public bool Contains(int id) {
        if (handle == IntPtr.Zero) return false;
        using (Process process = Process.GetProcessById(id)) {
            bool member;
            return IsProcessInJob(process.Handle, handle, out member) && member && !process.HasExited;
        }
    }
    public void Dispose() {
        if (handle == IntPtr.Zero) return;
        try {
            if (!TerminateJobObject(handle, 1)) throw new Win32Exception();
            byte[] info = new byte[48]; // JOBOBJECT_BASIC_ACCOUNTING_INFORMATION.ActiveProcesses
            for (int i=0; i<100; i++) {
                if (!QueryInformationJobObject(handle, 1, info, info.Length, IntPtr.Zero)) throw new Win32Exception();
                if (BitConverter.ToUInt32(info,40) == 0) return;
                System.Threading.Thread.Sleep(50);
            }
            throw new TimeoutException();
        } finally { CloseHandle(handle); handle = IntPtr.Zero; }
    }
}
'@
}

function Start-IsolatedProcess([string]$File, [string[]]$ArgumentList, [string]$WorkingDirectory,
                               [hashtable]$State, [int]$Port=0, [hashtable]$Extra=@{}) {
    if (!$ArgumentList -or $ArgumentList -contains $null -or ![IO.File]::Exists($File)) { throw 'Missing executable or argument list.' }
    if ($Port -and (!$State.Ports.Contains($Port) -or (Test-PortOccupied $Port))) { throw 'Service port no longer available.' }
    $info = New-RunStartInfo $File $ArgumentList $WorkingDirectory $State.Work.Root $Extra
    $entry = @{Job=[ArvesRunJob]::new(); Process=$null; RunId=$State.Id; Port=$Port; Stopped=$false}
    $State.Processes.Add($entry)
    $entry.Process = [Diagnostics.Process]::Start($info)
    try {
        $entry.Job.Assign($entry.Process)
        $entry.Process.BeginOutputReadLine()
        $entry.Process.BeginErrorReadLine()
        if ($Port -and (Test-PortOccupied $Port)) { throw 'Service port no longer available.' }
        $entry.Process.StandardInput.WriteLine('start')
    } finally { $entry.Process.StandardInput.Close() }
    return $entry
}

function Confirm-Listener($Service) {
    $owners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object LocalPort -eq $Service.Port | Select-Object -ExpandProperty OwningProcess)
    Assert-ServiceOwner $Service $owners
}

function Wait-Tcp($Service) {
    for ($i=0; $i -lt 80; $i++) {
        if ($Service.Process.HasExited) { throw 'Service exited during startup.' }
        if (Test-PortOccupied $Service.Port) { Confirm-Listener $Service; return }
        Start-Sleep -Milliseconds 250
    }
    throw 'Service startup timed out.'
}

function Invoke-LocalHttp($Service, [string]$Path, [string]$Body) {
    Confirm-Listener $Service
    $request = [Net.HttpWebRequest]::Create("http://127.0.0.1:$($Service.Port)$Path")
    $request.Proxy = $null
    $request.AllowAutoRedirect = $false
    $request.Timeout = 15000
    if ($Body) {
        $request.Method = 'POST'
        $request.ContentType = 'application/json'
        $bytes = [Text.Encoding]::UTF8.GetBytes($Body)
        $request.ContentLength = $bytes.Length
        $stream = $request.GetRequestStream()
        try { $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
    }
    $response = $request.GetResponse()
    try {
        if ([int]$response.StatusCode -notin 200,201) { throw 'Unexpected HTTP status.' }
    } finally { $response.Dispose() }
}

function Wait-Http($Service, [string]$Path) {
    Wait-Tcp $Service
    for ($i=0; $i -lt 30; $i++) {
        try { Invoke-LocalHttp $Service $Path; return }
        catch [Net.WebException] { Start-Sleep -Milliseconds 500 }
    }
    throw 'HTTP readiness failed.'
}

function Invoke-GuardedCommand($State, [string]$File, [string[]]$ArgumentList, [string]$Directory, [hashtable]$Extra=@{}) {
    foreach ($service in $State.Required) { Confirm-Listener $service }
    Assert-RunDirectory $State.Work $repo
    $outputFile = Join-Path $State.Work.Root ('command-' + [guid]::NewGuid().ToString('N') + '.log')
    $childExtra = @{}
    foreach ($key in $Extra.Keys) { $childExtra[$key] = $Extra[$key] }
    $childExtra['ARVES_COMMAND_OUTPUT'] = $outputFile
    $command = Start-IsolatedProcess $File $ArgumentList $Directory $State -Extra $childExtra
    while (!$command.Process.WaitForExit(2000)) {
        foreach ($service in $State.Required) { Confirm-Listener $service }
    }
    if ($command.Process.ExitCode -ne 0) {
        $State.Code = $command.Process.ExitCode
        $State.CommandDiagnostic = Get-SafeCommandDiagnostic $outputFile $File $ArgumentList $command.Process.ExitCode
        throw 'Isolated command failed.'
    }
    Stop-IsolatedProcessTree $command $State.Id
    foreach ($service in $State.Required) { Confirm-Listener $service }
}

function Get-SafeCommandDiagnostic([string]$OutputFile, [string]$File, [string[]]$ArgumentList, [int]$ExitCode) {
    $command = ((@($File) + @($ArgumentList)) -join ' ')
    $command = $command -replace '(?i)(password|token|authorization|cookie)\s*[:=]\s*\S+','$1=<redacted>'
    $lines = @()
    if ([IO.File]::Exists($OutputFile)) {
        $lines = @(Get-Content -LiteralPath $OutputFile -ErrorAction SilentlyContinue |
            Where-Object { $_ -match '(?i)^\s*(x|✘|FAILED|ERROR|Error:|Expected:|Received:|Running|[0-9]+\s+(passed|failed)|Test|FAIL|PASS)|at\s+.*\.(ts|tsx|py):[0-9]+' } |
            Select-Object -First 40)
    }
    $safe = foreach ($line in $lines) {
        $line -replace '(?i)https?://\S+','<url>' -replace '(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}','<email>' -replace '(?i)(password|token|authorization|cookie)\s*[:=]\s*\S+','$1=<redacted>'
    }
    "command=$command exit=$ExitCode" + [Environment]::NewLine + $(if($safe){$safe -join [Environment]::NewLine}else{'No sanitized actionable output captured.'})
}

function Read-ApplicationDatabase {
    # Read just the endpoint and maintenance credentials. Never export the application .env.
    $lines = @(Get-Content -LiteralPath (Join-Path $backend '.env') -Encoding UTF8 |
        Where-Object { $_ -match '^\s*(export\s+)?DATABASE_URL\s*=' })
    if ($lines.Count -ne 1) { throw 'Missing or ambiguous database configuration.' }
    $value = ($lines[0] -split '=',2)[1].Trim()
    if ($value -cmatch '\A(["''])(.*)\1\z') { $value = $Matches[2] }
    return Read-LocalDatabaseUrl $value
}

function Read-TestPassword {
    $secure = Read-Host 'Dedicated test role password (hidden)' -AsSecureString
    try {
        if (!$secure.Length) { throw 'Empty credential.' }
        return [Net.NetworkCredential]::new('', $secure).Password
    } finally { $secure.Dispose() }
}

function Invoke-Pg($Connection, [string]$Database, [string]$Sql) {
    # No password in argv, no startup files, no interactive fallback, no raw stderr.
    $old = $env:PGPASSWORD
    try {
        $env:PGPASSWORD = $Connection.Password
        $rows = @($Sql | & $psql -X -w -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $Connection.Port -U $Connection.Role -d $Database -f - 2>$null)
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL operation failed.' }
        return $rows -join '|'
    } finally { $env:PGPASSWORD = $old }
}

function Confirm-Maintenance($Admin) {
    $sql = @'
SELECT current_database(), current_user, session_user, host(inet_server_addr()), inet_server_port(),
       CASE WHEN rolsuper OR rolcreatedb THEN 'create' ELSE 'restricted' END
FROM pg_roles WHERE rolname = current_user;
'@
    $row = Invoke-Pg $Admin 'postgres' $sql
    $prefix = 'postgres|{0}|{0}|127.0.0.1|{1}|' -f $Admin.Role,$Admin.Port
    if ($row -ceq ($prefix + 'create')) { return $true }
    if ($row -ceq ($prefix + 'restricted')) { return $false }
    throw 'Maintenance identity mismatch.'
}

function Read-TestIdentity {
    $sql = @'
SELECT current_database(), current_user, session_user, host(inet_server_addr()), inet_server_port(),
       CASE WHEN r.rolcanlogin AND NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole
            OR r.rolreplication OR r.rolbypassrls)
            AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = r.oid)
            THEN 'safe' ELSE 'unsafe' END, d.oid
FROM pg_roles r, pg_database d WHERE r.rolname = current_user AND d.datname = current_database();
'@
    $connection = Read-LocalDatabaseUrl $env:DATABASE_URL
    return Invoke-Pg $connection $connection.Name $sql
}

function Read-OwnedDatabaseOid {
    Assert-SeparateDatabase $state.Target $state.Application
    if ($state.Target.Mode -cne 'Disposable' -or !(Confirm-Maintenance $state.Application)) { throw 'Unverified database owner.' }
    $sql = "SELECT oid FROM pg_database WHERE datname = '$($state.Target.Name)' AND pg_get_userbyid(datdba) = 'arves_test_runner';"
    return Invoke-Pg $state.Application 'postgres' $sql
}

function Initialize-DisposableDatabase {
    $state.Stage = 'database bootstrap'
    $admin = $state.Application
    $name = 'arves_test_' + $state.Id
    $state.Target = New-TestTarget Disposable $name 'arves_test_runner' '127.0.0.1' $admin.Port
    Assert-SeparateDatabase $state.Target $admin
    $canCreate = Confirm-Maintenance $admin
    if ($canCreate) {
        # Never create or change roles on the shared cluster. Require an existing restricted owner.
        $roleCheck = @'
SELECT count(*) FROM pg_roles r WHERE rolname='arves_test_runner' AND rolcanlogin
 AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
 AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member=r.oid)
 AND pg_has_role(current_user,r.oid,'SET');
'@
        $available = Invoke-Pg $admin 'postgres' $roleCheck
        if ($available -cnotin '0','1') { throw 'Unexpected owner preflight.' }
        $canCreate = $available -ceq '1'
    }
    if ($canCreate) {
        $password = Read-TestPassword
        $state.Url = New-TestDatabaseUrl $state.Target $password
        # Prove login before creating anything. A failed check is not permission to retry elsewhere.
        $login = Read-LocalDatabaseUrl $state.Url
        $row = Invoke-Pg $login 'postgres' 'SELECT current_database(),current_user,session_user,host(inet_server_addr()),inet_server_port();'
        if ($row -cne "postgres|arves_test_runner|arves_test_runner|127.0.0.1|$($admin.Port)") { throw 'Owner identity mismatch.' }
        Invoke-Pg $admin 'postgres' "CREATE DATABASE $name OWNER arves_test_runner;" | Out-Null
        $state.Created = $true
        $state.CreatedOid = Read-OwnedDatabaseOid
        if ($state.CreatedOid -cnotmatch '\A[1-9][0-9]{0,9}\z') { throw 'Could not attest database creation.' }
        return
    }

    # No shared CREATE privilege or suitable owner: bootstrap only in an owned, loopback-only cluster.
    $port = Get-IsolatedPort $state.Ports 55432 55531 ${function:Test-PortOccupied}
    $state.Target = New-TestTarget Cluster $name 'arves_test_user' '127.0.0.1' $port
    Assert-SeparateDatabase $state.Target $state.Application
    $admin = @{Role='arves_isolated_admin'; Port=$port; Password=[guid]::NewGuid().ToString('N')}
    $password = [guid]::NewGuid().ToString('N')
    $state.Url = New-TestDatabaseUrl $state.Target $password
    Assert-RunDirectory $state.Work $repo
    $data = Join-Path $state.Work.Root 'postgres-data'
    $initdb = Join-Path $pgBin 'initdb.exe'
    $pwFile = Join-Path $state.Work.Root 'bootstrap.pw'
    $stream = [IO.File]::Open($pwFile,'CreateNew','Write','None')
    try { $bytes = [Text.Encoding]::ASCII.GetBytes($admin.Password); $stream.Write($bytes,0,$bytes.Length) }
    finally { $stream.Dispose() }
    try {
        & $initdb -D $data -U $admin.Role -A scram-sha-256 "--pwfile=$pwFile" --no-locale --encoding=UTF8 *> $null
        if ($LASTEXITCODE -ne 0) { throw 'Temporary cluster initialization failed.' }
    } finally {
        Assert-RunDirectory $state.Work $repo
        Assert-PlainPath $pwFile
        [IO.File]::Delete($pwFile)
    }
    $cluster = Start-IsolatedProcess (Join-Path $pgBin 'postgres.exe') @('-D',$data,'-h','127.0.0.1','-p',"$port") $backend $state $port
    Wait-Tcp $cluster
    $state.Required.Add($cluster)
    $ready = Join-Path $pgBin 'pg_isready.exe'
    for ($attempt=0; $attempt -lt 20; $attempt++) {
        Confirm-Listener $cluster
        & $ready -q -h 127.0.0.1 -p $port -d postgres -U $admin.Role -t 1 *> $null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Milliseconds 250
    }
    if ($LASTEXITCODE -ne 0) { throw 'Temporary cluster not ready.' }
    Confirm-Listener $cluster
    if (!(Confirm-Maintenance $admin)) { throw 'Unexpected temporary cluster identity.' }
    Confirm-Listener $cluster
    Invoke-Pg $admin 'postgres' "CREATE ROLE arves_test_user LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '$password';" | Out-Null
    Confirm-Listener $cluster
    Invoke-Pg $admin 'postgres' "CREATE DATABASE $name OWNER arves_test_user;" | Out-Null
}

function Invoke-BackendStep([scriptblock]$Operation) {
    foreach ($required in $state.Required) { Confirm-Listener $required }
    Invoke-RunEnvironment $state.BackendSettings {
        Assert-RunDirectory $state.Work $repo
        Assert-PlainPath $env:ARVES_DOCUMENT_STORAGE_DIR
        Invoke-VerifiedStep $state ${function:Read-TestIdentity} $Operation
    }
}

function Get-FileBytesHash([byte[]]$Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

function Assert-MaterializableSource([string]$Path, [string]$Repo) {
    $full = [IO.Path]::GetFullPath($Path)
    $root = [IO.Path]::GetFullPath($Repo).TrimEnd('\') + '\'
    if (!$full.StartsWith($root,[StringComparison]::OrdinalIgnoreCase) -or ![IO.File]::Exists($full)) {
        throw 'Unexpected frontend source.'
    }
    Assert-PlainPath ([IO.Path]::GetDirectoryName($full))
    $attributes = [IO.File]::GetAttributes($full)
    if (!($attributes -band [IO.FileAttributes]::ReparsePoint)) { return }
    $tagLine = @(& fsutil.exe reparsepoint query $full 2>$null | Select-String 'Reparse Tag Value' | Select-Object -First 1)
    $tag = if ($tagLine) { (($tagLine[0].ToString() -replace '.*0x','0x').ToLowerInvariant()) } else { '' }
    if ($tag -notin @('0x9000201a','0x9000a01a')) {
        throw 'Redirected frontend source refused.'
    }
}

function Copy-VerifiedSourceFile([string]$Source, [string]$Destination, [string]$Repo, [string]$DestinationRoot) {
    Assert-MaterializableSource $Source $Repo
    $destFull = [IO.Path]::GetFullPath($Destination)
    $destRoot = [IO.Path]::GetFullPath($DestinationRoot).TrimEnd('\') + '\'
    if (!$destFull.StartsWith($destRoot,[StringComparison]::OrdinalIgnoreCase) -or [IO.File]::Exists($destFull)) {
        throw 'Unsafe frontend destination.'
    }
    $before = (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash.ToLowerInvariant()
    $bytes = [IO.File]::ReadAllBytes($Source)
    $after = (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($before -cne $after -or $before -cne (Get-FileBytesHash $bytes)) { throw 'Frontend source changed during materialization.' }
    [IO.File]::WriteAllBytes($destFull,$bytes)
    $copied = (Get-FileHash -LiteralPath $destFull -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($copied -cne $before) { throw 'Frontend materialization hash mismatch.' }
}

function New-FrontendCopy {
    # Next dev writes tsconfig/next-env even with a custom distDir. Use an owned source copy
    # beneath the repo so installed modules and the parent lockfile resolve without junctions.
    # Windows Cloud Files placeholders are materialized only into this owned copy. Arbitrary
    # reparse points remain refused by the safety boundary.
    $state.Frontend = New-RunDirectory $repo $state.Id 'Frontend'
    $paths = @('package.json','next.config.ts','tsconfig.json')
    $srcRoot = Join-Path $repo 'src'
    Assert-PlainPath $srcRoot
    if (![IO.File]::Exists((Join-Path $srcRoot 'app\layout.tsx'))) { throw 'Frontend inventory failed.' }
    $paths += @(Get-ChildItem -LiteralPath $srcRoot -File -Recurse | ForEach-Object {
        $_.FullName.Substring($repo.Length + 1).Replace('\','/')
    })
    $e2eRoot = Join-Path $repo 'e2e'
    Assert-PlainPath $e2eRoot
    $paths += @(Get-ChildItem -LiteralPath $e2eRoot -File -Recurse | ForEach-Object {
        $_.FullName.Substring($repo.Length + 1).Replace('\','/')
    })
    $copied = 0
    foreach ($relative in $paths) {
        if ($relative -notin 'package.json','next.config.ts','tsconfig.json' -and
            $relative -notmatch '\A(?:src/[\w./\[\]-]+\.(tsx?|css|svg|ico)|e2e/[\w./\[\]-]+\.ts)\z') { throw 'Unexpected frontend file.' }
        $source = [IO.Path]::GetFullPath([IO.Path]::Combine($repo,$relative))
        $dest = [IO.Path]::GetFullPath([IO.Path]::Combine($state.Frontend.Root,$relative))
        if (!$dest.StartsWith($state.Frontend.Root + '\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe frontend destination.' }
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
        Copy-VerifiedSourceFile $source $dest $repo $state.Frontend.Root
        $copied++
    }
    Write-Output "PASS isolated frontend materialization: $copied files hash-verified"
}

function Invoke-Workflow {
    if (!$UseExistingDatabase) { Initialize-DisposableDatabase }
    $state.BackendSettings = $state.Settings.Clone()
    $state.BackendSettings.DATABASE_URL = $state.Url
    $state.BackendSettings.ARVES_TEST_DATABASE_URL = $state.Url
    $state.BackendSettings.JWT_SECRET_KEY = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    $state.Stage = 'database preflight'
    Invoke-BackendStep {
        $state.Stage = 'Alembic migration'
        Invoke-GuardedCommand $state $python @('-m','alembic','upgrade','head') $backend
    }

    $state.Stage = 'SMTP capture startup'
    $smtp = Start-IsolatedProcess $python @('-m','tests._smtp_capture') $backend $state $smtpPort
    $state.Stage = 'SMTP capture readiness'
    Wait-Tcp $smtp
    $state.Required.Add($smtp)
    $state.Stage = 'isolated backend startup'
    Invoke-BackendStep {
        $state.Api = Start-IsolatedProcess $python @('-m','uvicorn','app.main:app','--host','127.0.0.1','--port',"$backendPort") $backend $state $backendPort
    }
    $state.Stage = 'backend health check'
    Wait-Http $state.Api '/health'
    $state.Required.Add($state.Api)

    $state.Stage = 'application-generated email probe'
    $probeEmail = "infrastructure-probe-$($state.Id)@example.com"
    $probeBody = @{full_name='Isolated Infrastructure Probe'; email=$probeEmail; password=('Aa1!' + [guid]::NewGuid().ToString('N'))} | ConvertTo-Json
    Invoke-BackendStep {
        Confirm-Listener $smtp
        Invoke-LocalHttp $state.Api '/api/auth/signup' $probeBody
    }
    $captureFile = $env:ARVES_SMTP_CAPTURE_FILE
    for ($attempt=0; $attempt -lt 20 -and ![IO.File]::Exists($captureFile); $attempt++) { Start-Sleep -Milliseconds 250 }
    if (![IO.File]::Exists($captureFile)) { throw 'Signup email not captured.' }
    Assert-PlainPath $captureFile
    $state.Stage = 'verification token integrity diagnostic'
    Invoke-BackendStep {
        Invoke-GuardedCommand $state $python @('-m','tests.verification_token_diagnostic') $backend @{ARVES_DIAGNOSTIC_EMAIL=$probeEmail}
    }
    if ($TokenDiagnostic) { return }

    if (!$BrowserOnly) {
        $state.Stage = 'regression test execution'
        Invoke-BackendStep {
            Invoke-GuardedCommand $state $python @('-m','pytest','-q','-p','no:cacheprovider','tests') $backend
        }
    }
    if ($WithBrowser -or $BrowserOnly) {
        $state.Stage = 'isolated frontend startup'
        $node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
        $next = Join-Path $repo 'node_modules\next\dist\bin\next'
        $playwright = Join-Path $repo 'node_modules\@playwright\test\cli.js'
        if (![IO.File]::Exists($next) -or ![IO.File]::Exists($playwright)) { throw 'Missing local browser tools.' }
        New-FrontendCopy
        # No persistent HTML/traces or collisions with the operator's previous test output.
        $config = Join-Path $state.Frontend.Root 'playwright.isolated.config.ts'
        $testConfig = @'
import base from '../playwright.config';
export default {
  ...base, testDir: './e2e', reporter: 'list',
  use: { ...base.use, screenshot: 'off', trace: 'off', video: 'off' },
};
'@
        Assert-RunDirectory $state.Frontend $repo
        New-Item -ItemType File -Path $config -Value $testConfig -ErrorAction Stop | Out-Null
        $web = Start-IsolatedProcess $node @($next,'dev','-H','127.0.0.1','-p',"$frontendPort") $state.Frontend.Root $state $frontendPort
        Wait-Http $web '/login'
        $state.Required.Add($web)
        $state.Stage = 'authenticated browser acceptance'
        $arguments = @($playwright,'test','--config',$config,'--output',(Join-Path $state.Work.Root 'browser-results'))
        if ($BrowserGrep) { $arguments += @('--grep',$BrowserGrep) }
        Invoke-BackendStep { } # attest again, but do not pass DB credentials to Node
        Invoke-GuardedCommand $state $node $arguments $repo
    }
}

$state = @{
    Id=[guid]::NewGuid().ToString('N'); Stage='initialization'; Code=-1; Failure=$null; CleanupFailed=$false
    Processes=[Collections.Generic.List[object]]::new(); Required=[Collections.Generic.List[object]]::new()
    Ports=[Collections.Generic.HashSet[int]]::new(); Created=$false; Verified=$false
}
try {
    if (!$UseExistingDatabase -and @($PSBoundParameters.Keys | Where-Object { $_ -like 'TestDatabase*' }).Count) {
        throw 'Explicit test database arguments require existing-database mode.'
    }
    if ($BrowserGrep -match '["\x00-\x1f]') { throw 'Unsupported Windows CLI filter quoting.' }
    if ($UseExistingDatabase) {
        $state.Target = New-TestTarget Existing $TestDatabaseName $TestDatabaseUser $TestDatabaseHost $TestDatabasePort
    }
    if (![IO.File]::Exists($python) -or ![IO.File]::Exists($psql)) { throw 'Missing required tools.' }
    $state.Application = Read-ApplicationDatabase
    [void]$state.Ports.Add($state.Application.Port)
    if ($UseExistingDatabase) {
        Assert-SeparateDatabase $state.Target $state.Application
        [void]$state.Ports.Add($state.Target.Port)
        $state.Url = New-TestDatabaseUrl $state.Target (Read-TestPassword)
    }
    $state.Stage = 'port allocation'
    $frontendPort = Get-IsolatedPort $state.Ports 3004 3103 ${function:Test-PortOccupied}
    $backendPort = Get-IsolatedPort $state.Ports 8005 8025 ${function:Test-PortOccupied}
    $smtpPort = Get-IsolatedPort $state.Ports 8026 8125 ${function:Test-PortOccupied}
    $state.Stage = 'initialization'
    Initialize-RunJobType
    $state.Work = New-RunDirectory $repo $state.Id 'Work'
    New-DocumentDirectory $state.Work $repo | Out-Null
    $state.Settings = Get-IsolatedSettings $state.Work $repo $backendPort $frontendPort $smtpPort
    Invoke-RunEnvironment $state.Settings { Invoke-Workflow }
} catch {
    if ($_.FullyQualifiedErrorId -ceq 'Isolated port range exhausted.') { $state.Stage = 'port range exhausted' }
    if ($_.FullyQualifiedErrorId -cin 'Service port no longer available.','Foreign listener refused.') { $state.Stage = 'port conflict' }
    $state.Line = $_.InvocationInfo.ScriptLineNumber
    $state.Failure = Get-SafeDiagnostic $state.Stage $state.Line $state.Code
} finally {
    # Stop in reverse launch order. Never drop a DB or delete files while a child might still use them.
    for ($i=$state.Processes.Count-1; $i -ge 0; $i--) {
        Invoke-RunCleanup $state { Stop-IsolatedProcessTree $state.Processes[$i] $state.Id }
    }
    if (!$state.CleanupFailed) {
        Invoke-RunCleanup $state {
            if ($state.Created) {
                Invoke-RunEnvironment $state.Settings {
                    Invoke-OwnedDatabaseDrop $state ${function:Read-OwnedDatabaseOid} {
                        Invoke-Pg $state.Application 'postgres' "DROP DATABASE $($state.Target.Name);" | Out-Null
                    }
                }
            }
        }
        Invoke-RunCleanup $state { Remove-RunDirectory $state.Frontend $repo }
        Invoke-RunCleanup $state { Remove-RunDirectory $state.Work $repo }
    }
    if ($state.Failure -and $state.Work) {
        if (!$state.Line) { $state.Stage='cleanup'; $state.Code=-1 }
        Invoke-RunCleanup $state { Save-RunDiagnostic $repo $state.Id $state.Stage $state.Line $state.Code $state.CommandDiagnostic }
    }
}
if ($state.CleanupFailed) { Write-Warning 'Cleanup incomplete; inspect owned resources before retrying.' }
if ($state.Failure) { throw $state.Failure }
if ($TokenDiagnostic) { Write-Output 'Token diagnostic completed successfully.' }
else { Write-Output 'Isolated regression suite completed successfully.' }
