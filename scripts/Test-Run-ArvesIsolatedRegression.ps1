# Offline only. Parse the runner as data; never dot-source it or call its entry point.
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$helper = Join-Path $PSScriptRoot 'ArvesRegressionSafety.ps1'
$path = Join-Path $PSScriptRoot 'Run-ArvesIsolatedRegression.ps1'
$tokens = $null
$errors = $null
$definitions = [Management.Automation.Language.Parser]::ParseFile($helper,[ref]$tokens,[ref]$errors)
if ($errors.Count -or $definitions.BeginBlock -or $definitions.ProcessBlock -or $definitions.ParamBlock -or
    @($definitions.EndBlock.Statements | Where-Object { $_ -isnot [Management.Automation.Language.FunctionDefinitionAst] }).Count) {
    throw 'Helper must contain only function declarations.'
}
. $helper
$runner = [Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors)
if ($errors.Count) { throw 'Runner syntax invalid.' }
$source = $runner.Extent.Text
$library = $definitions.Extent.Text
$passed = [Collections.Generic.List[string]]::new()
function Confirm-Case([string]$Id, [bool]$Condition) {
    if (!$Condition -or $passed.Contains($Id)) { throw "$Id FAIL" }
    $passed.Add($Id)
    Write-Output "$Id PASS"
}
function Test-Refusal([scriptblock]$Body, [string]$Expected) {
    try { & $Body | Out-Null } catch { return $_.Exception.Message -like $Expected }
    return $false
}
function Test-InOrder([string]$Text, [string[]]$Parts) {
    $offset = 0
    foreach ($part in $Parts) {
        $found = $Text.IndexOf($part,$offset,[StringComparison]::Ordinal)
        if ($found -lt 0) { return $false }
        $offset = $found + $part.Length
    }
    return $true
}

# Input and pre-write gates. No PostgreSQL client or application command is imported.
$target = New-TestTarget Existing arves_test_regression arves_test_runner localhost 5432
$app = @{Name='arves_db'; Role='application'; Port=5432}
Assert-SeparateDatabase $target $app
Confirm-Case DB-01 ($target.HostName -ceq '127.0.0.1' -and $target.Role -ceq 'arves_test_runner')
Confirm-Case DB-02 (Test-Refusal { New-TestTarget Existing arves_db arves_test_runner localhost 5432 } 'Invalid isolated database target.')
foreach ($invalid in 'postgres','template0','template1','pg_catalog') {
    if (!(Test-Refusal { New-TestTarget Existing $invalid arves_test_runner localhost 5432 } 'Invalid isolated database target.')) { throw 'DB-03 FAIL' }
}
Confirm-Case DB-03 $true
foreach ($invalid in 'arves_test_','arves_test_x?host=remote','arves_test_test/other','ARVES_TEST_REGRESSION','arves_test_arves_db','arves_test_x ',('arves_test_'+'a'*53)) {
    if (!(Test-Refusal { New-TestTarget Existing $invalid arves_test_runner localhost 5432 } 'Invalid isolated database target.')) { throw 'DB-04 FAIL' }
}
Confirm-Case DB-04 $true
Confirm-Case DB-05 ((Test-Refusal { New-TestTarget Existing '' arves_test_runner localhost 5432 } 'Invalid isolated database target.') -and
    (Test-Refusal { Assert-DatabaseIdentity $target '' } 'Database identity or privilege check failed.'))
Confirm-Case DB-06 ((Test-Refusal { New-TestTarget Existing arves_test_regression postgres localhost 5432 } 'Invalid isolated database role.') -and
    (Test-Refusal { New-TestTarget Existing arves_test_regression arves_test_admin localhost 5432 } 'Invalid isolated database role.'))
$good = 'arves_test_regression|arves_test_runner|arves_test_runner|127.0.0.1|5432|safe|123'
$url = New-TestDatabaseUrl $target ([guid]::NewGuid().ToString('N') + '@:/?#%')
$fixture = @{Target=$target; Application=$app; Id=[guid]::NewGuid().ToString('N'); Created=$false; Verified=$false; Writes=0; Drops=0}
$write = { $fixture.Writes++ }
$drop = { $fixture.Drops++ }
$settings = @{DATABASE_URL=$url; ARVES_TEST_DATABASE_URL=$url}
Invoke-RunEnvironment $settings {
    $env:ARVES_TEST_DATABASE_URL = $url.Replace('regression','other')
    Confirm-Case DB-07 ((Test-Refusal { Invoke-VerifiedStep $fixture { $good } $write } 'Unexpected effective database connection.') -and $fixture.Writes -eq 0)
    $env:ARVES_TEST_DATABASE_URL = $url
    $dbProbe = @'
import os
from sqlalchemy.engine import make_url
for name in ("DATABASE_URL", "ARVES_TEST_DATABASE_URL"):
    url = make_url(os.environ[name])
    assert (url.drivername, url.host, url.port) == ("postgresql+psycopg", "127.0.0.1", 5432)
    assert (url.username, url.database) == ("arves_test_runner", "arves_test_regression")
    assert url.password.endswith("@:/?#%") and not url.query
'@
    $dbProbe | & (Join-Path $repo 'backend\.venv\Scripts\python.exe') -I -B -
    Confirm-Case DB-17 ($LASTEXITCODE -eq 0)
    foreach ($wrong in $good.Replace('regression','other'),$good.Replace('safe','unsafe'),$good.Replace('5432','5433'),$good.Replace('127.0.0.1','127.0.0.2'),$good.Replace('test_runner','other'),($good+'|extra')) {
        if (!(Test-Refusal { Invoke-VerifiedStep $fixture { $wrong } $write } 'Database identity or privilege check failed.')) { throw 'DB-08 FAIL' }
    }
    $readFailed = Test-Refusal { Invoke-VerifiedStep $fixture { throw 'no connection' } $write } 'no connection'
    Confirm-Case DB-08 ($readFailed -and !$fixture.Verified -and $fixture.Writes -eq 0)
    Invoke-VerifiedStep $fixture { $good } $write
    Confirm-Case DB-10 ($fixture.Verified -and $fixture.Writes -eq 1 -and $fixture.Oid -ceq '123')
    Confirm-Case DB-11 ((Test-Refusal { Invoke-VerifiedStep $fixture { $good.Replace('123','124') } $write } 'Database changed during run.') -and !$fixture.Verified -and $fixture.Writes -eq 1)
}
$fixture.Created=$true
Invoke-OwnedDatabaseDrop $fixture { throw 'unexpected owner read' } $drop
Confirm-Case DB-09 ($fixture.Drops -eq 0)
Confirm-Case DB-12 ((Test-Refusal { Assert-SeparateDatabase $target @{Name=$target.Name; Role='another'; Port=5432} } 'Application and test identities must be distinct.') -and
    (Test-Refusal { New-TestTarget Existing $target.Name $target.Role 'nonlocal.invalid' 5432 } 'Invalid isolated database target.') -and
    (Test-Refusal { New-TestTarget Existing $target.Name $target.Role localhost 8000 } 'Invalid isolated database target.'))
Confirm-Case DB-13 ((Test-Refusal { Read-LocalDatabaseUrl ($url+'?host=other') } 'Invalid or nonlocal database configuration.') -and
    (Test-Refusal { Assert-EffectiveDatabase $target ($url.Replace('5432','5433')) ($url.Replace('5432','5433')) } 'Unexpected effective database connection.'))
$fixture.Target = New-TestTarget Disposable ('arves_test_'+$fixture.Id) arves_test_runner localhost 5432
$fixture.Created=$false
Invoke-OwnedDatabaseDrop $fixture { '123' } $drop
$fixture.Created=$true
$fixture.CreatedOid='123'
$unverified = Test-Refusal { Invoke-OwnedDatabaseDrop $fixture { '123' } $drop } 'Cannot prove disposable database ownership.'
$fixture.Verified=$true
$replaced = Test-Refusal { Invoke-OwnedDatabaseDrop $fixture { '456' } $drop } 'Cannot prove disposable database ownership.'
Confirm-Case DB-14 ($unverified -and $replaced -and $fixture.Drops -eq 0)
Invoke-OwnedDatabaseDrop $fixture { '123' } $drop
Invoke-OwnedDatabaseDrop $fixture { '123' } $drop
Confirm-Case DB-15 ($fixture.Drops -eq 1 -and !$fixture.Created)
$fixture.Target = New-TestTarget Cluster ('arves_test_'+$fixture.Id) arves_test_user localhost 55432
$fixture.Created=$true
Invoke-OwnedDatabaseDrop $fixture { throw 'unexpected shared cleanup' } $drop
Confirm-Case DB-16 ($fixture.Drops -eq 1)

# Real filesystem operations are restricted to unique new synthetic workspaces.
$first=$null
$second=$null
try {
    $first = New-RunDirectory $repo ([guid]::NewGuid().ToString('N')) Work
    $second = New-RunDirectory $repo ([guid]::NewGuid().ToString('N')) Work
    $one = New-DocumentDirectory $first $repo
    $two = New-DocumentDirectory $second $repo
    $sentinel = [IO.Path]::Combine($two,'sentinel.txt')
    [IO.File]::WriteAllText($sentinel,'unchanged')
    [IO.File]::WriteAllText([IO.Path]::Combine($one,'synthetic.txt'),'disposable')
    Confirm-Case STORAGE-01 ($one -cne $two -and [IO.Path]::IsPathRooted($one) -and [IO.Directory]::Exists($one))
    $isolated = Get-IsolatedSettings $first $repo 8005 3004 8026
    $inherited = @{ARVES_DOCUMENT_STORAGE_DIR=$two; ARVES_AI_PROVIDER='openai'; OPENAI_API_KEY='synthetic'; OPENAI_MODEL='synthetic'
        OPENAI_BASE_URL='https://invalid.example'; SMTP_HOST='nonlocal.invalid'; SMTP_USERNAME='synthetic'; SMTP_PASSWORD='synthetic'
        SMTP_PORT='25'; SMTP_AUTH_ENABLED='true'; SMTP_USE_TLS='true'; SMTP_USE_SSL='true'; SMTP_CAPTURE_HTTP_PORT='8030'
        ARVES_SMTP_CAPTURE_DIR=$two; PGSERVICE='synthetic'; PGOPTIONS='synthetic'; DATABASE_URL='untrusted'; PYTHON_DOTENV_DISABLED='0'}
    Invoke-RunEnvironment $inherited {
        Invoke-RunEnvironment $isolated {
            Assert-RunDirectory $first $repo
            Confirm-Case STORAGE-02 ($env:ARVES_DOCUMENT_STORAGE_DIR -ceq $one -and !$one.StartsWith($repo+'\',[StringComparison]::OrdinalIgnoreCase))
            Confirm-Case AI-01 ($env:PYTHON_DOTENV_DISABLED -ceq '1' -and $env:ARVES_AI_PROVIDER -ceq 'offline' -and
                !$env:OPENAI_API_KEY -and !$env:OPENAI_MODEL -and !$env:OPENAI_BASE_URL)
            $activated = $env:OPENAI_API_KEY -and $env:ARVES_AI_PROVIDER -in 'openai','openai-compatible'
            $extractor = Get-Content -LiteralPath (Join-Path $repo 'backend/app/services/document_extraction_service.py') -Raw
            Confirm-Case AI-02 (!$activated -and (Test-InOrder $extractor @('if not api_key or provider not in','return {}, list(REQUIRED_FIELDS), "AI_UNAVAILABLE"','urlopen(')))
            Confirm-Case SMTP-01 ($env:SMTP_HOST -ceq '127.0.0.1' -and $env:SMTP_CAPTURE_HOST -ceq $env:SMTP_HOST -and
                $env:SMTP_PORT -eq '8026' -and $env:SMTP_CAPTURE_PORT -eq $env:SMTP_PORT -and !$env:SMTP_USERNAME -and !$env:SMTP_PASSWORD -and
                $env:SMTP_USE_TLS -ceq 'false' -and $env:SMTP_USE_SSL -ceq 'false' -and $env:SMTP_AUTH_ENABLED -ceq 'false' -and
                !$env:SMTP_CAPTURE_HTTP_PORT -and !$env:ARVES_SMTP_CAPTURE_DIR -and $env:ARVES_SMTP_CAPTURE_FILE -ceq (Join-Path $first.Root 'latest.eml'))
            # Run only the named service functions, not app startup or database imports.
            # No network transport is allowed, even if production provider logic later changes.
            $python = Join-Path $repo 'backend\.venv\Scripts\python.exe'
            $services = Join-Path $repo 'backend\app\services'
            $probe = @'
import ast, io, os, sys, smtplib, urllib.request
from pathlib import Path
from email.message import EmailMessage
from unittest.mock import patch
from dotenv import load_dotenv

def deny_network(event, args):
    if event.startswith(("socket.", "subprocess.")):
        raise AssertionError("offline check")
sys.addaudithook(deny_network)
load_dotenv(stream=io.StringIO("OPENAI_API_KEY=mock\nSMTP_USERNAME=mock\nARVES_AI_PROVIDER=openai\n"))
assert not os.getenv("OPENAI_API_KEY") and not os.getenv("SMTP_USERNAME")
assert os.getenv("ARVES_AI_PROVIDER") == "offline"

def include(file, names):
    tree = ast.parse((Path(sys.argv[1]) / file).read_text(encoding="utf-8-sig"))
    tree.body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
    exec(compile(tree, file, "exec"), globals())

include("document_extraction_service.py", {"analyze_intake_text"})
REQUIRED_FIELDS = ("synthetic",)
with patch.object(urllib.request, "urlopen") as request:
    assert analyze_intake_text("synthetic") == ({}, ["synthetic"], "AI_UNAVAILABLE")
    request.assert_not_called()
include("email_service.py", {"_send_message", "_smtp_auth_enabled"})
message = EmailMessage()
message["From"] = "probe@example.com"
message["To"] = "test@example.com"
with patch.object(smtplib, "SMTP", side_effect=ConnectionRefusedError) as mail, patch.object(smtplib, "SMTP_SSL") as tls:
    try:
        _send_message(message)
    except ConnectionRefusedError:
        pass
    else:
        raise AssertionError("capture failure not propagated")
    mail.assert_called_once_with("127.0.0.1", 8026, timeout=10)
    tls.assert_not_called()
'@
            $probe | & $python -I -B - $services
            Confirm-Case OFFLINE-01 ($LASTEXITCODE -eq 0)
            $arguments = @('test','--grep','STEP08|STEP07 Existing Client')
            $info = New-RunStartInfo $python $arguments $repo $first.Root
            $roundTrip = ConvertFrom-Json -InputObject $info.EnvironmentVariables['ARVES_GATE_ARGS']
            $gate = $info.Arguments.Substring($info.Arguments.IndexOf('"')+1).TrimEnd('"')
            $parseErrors = $null
            [void][Management.Automation.Language.Parser]::ParseInput($gate,[ref]$null,[ref]$parseErrors)
            Confirm-Case PROC-01 (!$parseErrors.Count -and $roundTrip.Count -eq 3 -and $roundTrip[2] -ceq $arguments[2] -and
                $info.WorkingDirectory -ceq $repo -and !$info.UseShellExecute -and $info.RedirectStandardInput -and
                $info.EnvironmentVariables['TEMP'] -ceq $first.Root -and $info.EnvironmentVariables['ARVES_DOCUMENT_STORAGE_DIR'] -ceq $one -and
                $info.EnvironmentVariables['SMTP_HOST'] -ceq '127.0.0.1' -and !$info.EnvironmentVariables['OPENAI_API_KEY'])
            Confirm-Case PROC-02 (Test-Refusal { New-RunStartInfo $python $arguments $repo $first.Root @{SMTP_HOST='foreign.invalid'} } 'Unexpected child environment override.')
            Confirm-Case ENV-01 (!$env:PGOPTIONS -and !$env:PGSERVICE -and !$env:DATABASE_URL)
        }
        $failed = Test-Refusal { Invoke-RunEnvironment $isolated { throw 'synthetic failure' } } 'synthetic failure'
        Confirm-Case ENV-02 ($failed -and $env:SMTP_HOST -ceq 'nonlocal.invalid' -and $env:ARVES_AI_PROVIDER -ceq 'openai' -and $env:DATABASE_URL -ceq 'untrusted')
    }
    foreach ($badRoot in '',$second.Root,$one,([IO.Path]::GetDirectoryName($first.Root)),($first.Root+'\..')) {
        $bad = $first.Clone()
        $bad.Root=$badRoot
        if (!(Test-Refusal { Remove-RunDirectory $bad $repo } 'Unowned workspace.')) { throw 'STORAGE-03 FAIL' }
    }
    Confirm-Case STORAGE-03 $true
    $bad = $first.Clone()
    $bad.Key=[guid]::NewGuid().ToString('N')
    Confirm-Case CLEANUP-01 ((Test-Refusal { Remove-RunDirectory $bad $repo } 'Invalid ownership marker.') -and [IO.Directory]::Exists($one))
    Confirm-Case STORAGE-05 (Test-Refusal { Get-RunPath $first.Root '..' Work } 'Invalid run identifier.')
    Confirm-Case STORAGE-06 (Test-Refusal { Assert-PlainAttributes ([IO.FileAttributes]::ReparsePoint -bor [IO.FileAttributes]::Directory) } 'Redirected path refused.')
    $fake = 'password=mock jwt.mock.value refresh_token=mock verification=mock invitation=mock smtp=mock provider=mock person@example.invalid document-text'
    $message = Get-SafeDiagnostic $fake 7 1
    Save-RunDiagnostic $second.Root $second.Id $fake 7 1
    $saved = [IO.File]::ReadAllText((Join-Path $second.Root "audit\isolated-runs\$($second.Id)\failure.log"))
    Confirm-Case DIAG-03 ($message -ceq 'Isolated workflow failed: stage=unknown line=7 code=1' -and $message -ceq $saved)
    Remove-RunDirectory $first $repo
    Confirm-Case STORAGE-04 (![IO.Directory]::Exists($one) -and [IO.File]::ReadAllText($sentinel) -ceq 'unchanged')
    Remove-RunDirectory $first $repo
    Confirm-Case CLEANUP-03 ($first.Removed -and [IO.File]::Exists($sentinel))
} finally {
    Remove-RunDirectory $first $repo
    Remove-RunDirectory $second $repo
}

$ports = [Collections.Generic.HashSet[int]]::new()
$free = { param($number) return $false }
$busy = { param($number) return $number -eq 8026 }
$a = Get-IsolatedPort $ports 8026 8029 $busy
$b = Get-IsolatedPort $ports 8026 8029 $busy
Confirm-Case PORT-01 ($a -ne $b -and $ports.Count -eq 2)
Confirm-Case PORT-02 ($a -eq 8027 -and $b -eq 8028 -and (Get-IsolatedPort $ports 8000 8001 $free) -eq 8001)
Confirm-Case PORT-03 (Test-Refusal { Get-IsolatedPort $ports 8026 8028 $busy } 'Isolated port range exhausted.')
Confirm-Case PORT-08 (Test-Refusal { Get-IsolatedPort $ports 3100 3101 { return $null } } 'Port availability unknown.')
Confirm-Case PORT-04 (Test-Refusal { Get-IsolatedPort $ports 65535 65536 $free } 'Invalid isolated port range.')

# Mock job handles only. Never create, signal, query or terminate any OS process here.
$job = [pscustomobject]@{Members=@(100,101); Stops=0}
$job | Add-Member ScriptMethod Contains { param($number) return $number -in $this.Members }
$job | Add-Member ScriptMethod Dispose { $this.Stops++ }
$process = [pscustomobject]@{HasExited=$false; Disposed=$false}
$process | Add-Member ScriptMethod Dispose { $this.Disposed=$true }
$mock = @{Job=$job; Process=$process; RunId=$fixture.Id; Stopped=$false}
Assert-ServiceOwner $mock @(100,101)
Confirm-Case SMTP-02 (Test-Refusal { Assert-ServiceOwner $mock @() } 'Owned service unavailable.')
Confirm-Case PORT-05 (Test-Refusal { Assert-ServiceOwner $mock @(101,999) } 'Foreign listener refused.')
$job.Members=@(101)
Confirm-Case PORT-06 (Test-Refusal { Assert-ServiceOwner $mock @(100) } 'Foreign listener refused.')
Confirm-Case CLEANUP-05 ((Test-Refusal { Stop-IsolatedProcessTree $mock ([guid]::NewGuid().ToString('N')) } 'Unowned process group.') -and $job.Stops -eq 0)
$process.HasExited=$true
Confirm-Case PORT-07 (Test-Refusal { Assert-ServiceOwner $mock @(101) } 'Owned service unavailable.')
Stop-IsolatedProcessTree $mock $fixture.Id
Stop-IsolatedProcessTree $mock $fixture.Id
Confirm-Case CLEANUP-06 ($process.Disposed -and $job.Stops -eq 1)
$mock.Process=$null
$mock.Stopped=$false
Remove-RunDirectory $null $repo
Stop-IsolatedProcessTree $mock $fixture.Id
Confirm-Case CLEANUP-02 ($mock.Stopped -and $job.Stops -eq 2)
$badJob = [pscustomobject]@{Id=123}
$badJob | Add-Member ScriptMethod Dispose { throw 'simulated termination failure' }
$failedGroup = @{Job=$badJob; RunId=$fixture.Id; Stopped=$false}
$failureState = @{}
Invoke-RunCleanup $failureState { Stop-IsolatedProcessTree $failedGroup $fixture.Id }
Confirm-Case CLEANUP-08 ($failureState.CleanupFailed -and $failedGroup.CleanupUncertain -and (Test-Refusal { Stop-IsolatedProcessTree $failedGroup $fixture.Id } 'Process termination was not confirmed.'))
$result = @{Failure='initial failure'; CleanupFailed=$false}
Invoke-RunCleanup $result { throw 'secondary failure' }
Confirm-Case CLEANUP-04 ($result.Failure -ceq 'initial failure' -and $result.CleanupFailed)
$result = @{Failure=$null}
Invoke-RunCleanup $result { throw 'mock private details' }
Confirm-Case CLEANUP-07 ($result.Failure -like 'Isolated workflow failed: stage=cleanup*' -and $result.Failure -notlike '*private*')

foreach ($leaf in 'test.log','test.log.err','test.log.out','failure.json','nested\child\result.txt') {
    & git -C $repo check-ignore -q -- "audit/isolated-runs/synthetic/$leaf"
    if ($LASTEXITCODE -ne 0) { throw 'DIAG-01 FAIL' }
}
Confirm-Case DIAG-01 $true
foreach ($file in 'docs/audit/README.md','docs/audit/runs/phase10-checklist.md','audit/keep.md') {
    & git -C $repo check-ignore --no-index -q -- $file
    if ($LASTEXITCODE -ne 1) { throw 'DIAG-02 FAIL' }
}
Confirm-Case DIAG-02 $true

# Static wiring checks supplement (not replace) the behavioral checks above.
Confirm-Case WIRE-01 ((Test-InOrder $source @('function Start-IsolatedProcess','[string[]]$ArgumentList','New-RunStartInfo $File $ArgumentList','.Job.Assign(','.StandardInput.WriteLine(')) -and
    $source -notmatch 'Start-IsolatedProcess\([^)]*\$args\b' -and $source -match 'IsProcessInJob' -and $source -notmatch 'taskkill')
Confirm-Case WIRE-02 (Test-InOrder $source @('function Invoke-BackendStep','Invoke-VerifiedStep','function Invoke-Workflow','Invoke-BackendStep {',"'Alembic migration'","'alembic','upgrade','head'",
    "'SMTP capture startup'","'tests._smtp_capture'","'SMTP capture readiness'",'Wait-Tcp $smtp',"'isolated backend startup'",'Invoke-BackendStep {',"'uvicorn','app.main:app'",
    "'backend health check'",'Wait-Http $state.Api',"'application-generated email probe'",'Invoke-BackendStep {','Confirm-Listener $smtp',"'/api/auth/signup'","'verification token integrity diagnostic'","'tests.verification_token_diagnostic'"))
Confirm-Case WIRE-03 ($source -match 'infrastructure-probe-.*@example\.com' -and $source -match 'UseExistingDatabase' -and
    $source -match 'Get-SafeDiagnostic' -and $source -match 'Save-RunDiagnostic' -and $source -notmatch '\.Exception\.Message|GetResponseStream|ReadToEnd\(')
Confirm-Case WIRE-04 (Test-InOrder $source @('if (!$BrowserOnly)',"'regression test execution'",'Invoke-BackendStep {',"'pytest','-q','-p','no:cacheprovider','tests') "+'$backend',
    'if ($WithBrowser -or $BrowserOnly)','@playwright\test\cli.js','Wait-Http $web','@($playwright,','--config','--grep','Invoke-GuardedCommand $state $node $arguments $repo'))
Confirm-Case WIRE-05 ($library -match 'NEXT_PUBLIC_API_URL' -and $library -match 'ARVES_NEXT_DIST_DIR' -and
    $library -match 'WorkingDirectory = \$WorkingDirectory' -and $source -match 'Invoke-RunEnvironment \$state.Settings' -and
    $source -match 'Invoke-OwnedDatabaseDrop' -and $source -match 'Stop-IsolatedProcessTree' -and $source -notmatch 'taskkill|DROP DATABASE IF EXISTS')
Confirm-Case WIRE-06 (Test-InOrder $source @('New-TestTarget Existing','Read-ApplicationDatabase','Assert-SeparateDatabase $state.Target $state.Application','Read-TestPassword','New-RunDirectory $repo','Invoke-RunEnvironment $state.Settings { Invoke-Workflow }'))
Confirm-Case WIRE-07 ($source -match 'current_database\(\), current_user, session_user' -and $source -match 'rolsuper OR r.rolcreatedb' -and
    $source -match 'pg_auth_members' -and $source -match 'inet_server_port' -and $source -match 'CreatedOid = Read-OwnedDatabaseOid')
Confirm-Case WIRE-08 (Test-InOrder $source @('New-FrontendCopy',"import base from '../playwright.config'","testDir: './e2e'","screenshot: 'off', trace: 'off', video: 'off'",'--output','browser-results') -and $source -match 'Copy-VerifiedSourceFile')
Write-Output "$($passed.Count) offline contracts PASS"
