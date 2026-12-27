# Phase 1C-2 only. No runner import; -Offline uses synthetic rows and never connects.
[CmdletBinding()]
param([switch]$Offline)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$python = Join-Path $repo 'backend\.venv\Scripts\python.exe'
$stage = 'local checks'
$exitCode = 2
$child = $null
$secure = $null

# Only source text (never credentials) goes in the Python command line.
$probe = @'
import sys, os, json, ast, logging
from pathlib import Path
logging.disable(logging.CRITICAL)
db, role = 'arves_test_regression', 'arves_test_runner'
expected = (db,role,role,'127.0.0.1',5432,24749,True,True,False,False,False,False,False,0,'on',True)
def source():
    parents = {}
    for path in Path('backend/migrations/versions').glob('*.py'):
        tree = ast.parse(path.read_text(encoding='utf-8-sig'))
        fields = {n.target.id:ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.AnnAssign) and n.target.id in ('revision','down_revision')}
        rev = fields['revision']
        if rev in parents or not rev.isalnum(): raise ValueError()
        parents[rev] = fields['down_revision']
    chain = []
    parent = None
    while len(chain) < len(parents):
        parent, = [r for r,p in parents.items() if p == parent and r not in chain]
        chain.append(parent)
    tables = {ast.literal_eval(n.value) for p in Path('backend/app/models').glob('*.py')
              for n in ast.walk(ast.parse(p.read_text(encoding='utf-8-sig')))
              if isinstance(n,ast.Assign) and getattr(n.targets[0],'id',None)=='__tablename__'}
    if len(tables)!=15 or len(chain)!=12 or chain[-1]!='h5i6j7k8l9m0': raise ValueError()
    return chain,tables

def identity(row):
    if row != expected: raise ValueError()
    return '|'.join(map(str,(*row[:5],'safe',row[5])))

def compare(chain, versions):
    if versions is None: return 'metadata absent'
    if not versions: return 'empty'
    if len(versions)!=1: return 'conflicting'
    if versions[0] not in chain: return 'unknown (ahead or divergent)'
    remaining = chain[chain.index(versions[0])+1:]
    return 'behind; pending=' + ','.join(remaining) if remaining else 'synchronized'

def inspect(c,chain,tables):
    c.execute('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    row = c.execute('''
        SELECT current_database(),current_user,session_user,host(inet_server_addr()),inet_server_port(),
               d.oid,d.datdba=r.oid,r.rolcanlogin,r.rolsuper,r.rolcreatedb,r.rolcreaterole,
               r.rolreplication,r.rolbypassrls,(SELECT count(*) FROM pg_auth_members WHERE member=r.oid),
               current_setting('transaction_read_only'),
               EXISTS(SELECT 1 FROM pg_database a WHERE a.datname='arves_db' AND a.oid=24577 AND a.datdba<>r.oid)
        FROM pg_database d,pg_roles r WHERE d.datname=current_database() AND r.rolname=current_user
    ''').fetchone()
    print(identity(row),flush=True)
    if sys.stdin.readline().strip()!='approved': raise ValueError()
    other = c.execute('''
        SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('public','information_schema')
        AND left(nspname,3)<>'pg_' AND has_schema_privilege(oid,'USAGE')
    ''').fetchone()[0]
    print('Other accessible non-system schemas (names withheld):',other)
    schema = c.execute('''
        SELECT CASE WHEN pg_get_userbyid(nspowner)=current_user THEN 'test role'
                    WHEN pg_get_userbyid(nspowner)='pg_database_owner' THEN 'pg_database_owner' ELSE 'other' END,
               has_schema_privilege(oid,'USAGE'),has_schema_privilege(oid,'CREATE')
        FROM pg_namespace WHERE nspname='public'
    ''').fetchone()
    if not schema: print('FAIL public schema missing'); return 4
    owner,usage,create = schema
    print('public owner=%s USAGE=%s CREATE=%s' % schema)
    rows = c.execute('''
        SELECT relname,relkind,pg_get_userbyid(relowner)=current_user
        FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','S','v','m','f')
    ''').fetchall()
    known = tables | {'alembic_version'}
    present = {name for name,kind,_ in rows if kind in ('r','p') and name in known}
    sequences = [owned for _,kind,owned in rows if kind=='S']
    foreign = [name for name,kind,owned in rows if name in known and not owned]
    print('Managed tables:',','.join(sorted(present)) or 'none')
    print('PASS' if tables<=present else 'FAIL','missing model tables:',','.join(sorted(tables-present)) or 'none')
    print('Managed relations not owned:',','.join(sorted(foreign)) or 'none')
    print('Sequences owned/total: %d/%d' % (sum(sequences),len(sequences)))
    ok = usage and create and not foreign and all(sequences)
    print('PASS' if ok else 'FAIL','schema and ownership prerequisites (metadata only)')
    if any(name=='alembic_version' and kind!='r' for name,kind,_ in rows):
        print('FAIL unexpected migration relation type'); return 4
    versions = None
    if 'alembic_version' in present:
        count = c.execute('SELECT count(*) FROM ONLY public.alembic_version').fetchone()[0]
        versions = [v for v, in c.execute('SELECT version_num FROM ONLY public.alembic_version LIMIT 2')]
        print('Recorded revisions:',count,'known revision:',versions[0] if count==1 and versions[0] in chain else 'none or unknown')
    status = compare(chain,versions)
    print('PASS' if status=='synchronized' else 'FAIL','migration:',status)
    return 0 if ok and status=='synchronized' and tables<=present else 4

def main():
    chain,tables = source()
    if sys.argv[1]=='offline':
        for i in range(len(expected)):
            bad = list(expected)
            bad[i] = None
            try: identity(tuple(bad))
            except ValueError: continue
            raise AssertionError()
        assert compare(chain, [chain[-1]])=='synchronized'
        assert compare(chain, [chain[-2]])=='behind; pending='+chain[-1]
        assert compare(chain, None)=='metadata absent' and compare(chain,[])=='empty'
        assert compare(chain, chain[:2])=='conflicting' and compare(chain,['unknown']).startswith('unknown')
        print(identity(expected),flush=True)
        if sys.stdin.readline().strip()!='approved': return 3
        print('PASS offline only: 16 identity mismatches, 6 revision cases, 12 revisions, 15 models')
        return 0
    if sys.argv[1]!='live': return 2
    import psycopg
    password = sys.stdin.buffer.readline().rstrip(b'\r\n').decode('utf-8')
    if not password: return 2
    try:
        c = psycopg.connect(host='127.0.0.1',hostaddr='127.0.0.1',port=5432,dbname=db,user=role,
            password=password,connect_timeout=5,autocommit=True,
            options='-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000 -c idle_in_transaction_session_timeout=15000 -c search_path=pg_catalog')
    except psycopg.Error: return 3
    try: return inspect(c,chain,tables)
    finally: c.close()  # implicit rollback, including on rejection
try: sys.exit(main())
except Exception: sys.exit(5)
'@

try {
    # Import only the named pure validators from the reviewed, definitions-only helper.
    $helper = Join-Path $PSScriptRoot 'ArvesRegressionSafety.ps1'
    if ((Get-FileHash -LiteralPath $helper).Hash -ne 'C0D5BB33C3F4C1D7420ABA61316678C71AEF87302AC6ACD336EAF84BD8236C76') { throw 'Review helper' }
    $errors = $null
    $ast = [Management.Automation.Language.Parser]::ParseFile($helper,[ref]$null,[ref]$errors)
    if ($errors.Count) { throw 'Syntax' }
    foreach ($fn in $ast.EndBlock.Statements) {
        if ($fn.Name -in 'Assert-TestTarget','New-TestTarget','Assert-DatabaseIdentity') {
            . ([scriptblock]::Create($fn.Extent.Text))
        }
    }
    $target = New-TestTarget Existing arves_test_regression arves_test_runner 127.0.0.1 5432
    $mode = 'offline'
    if (!$Offline) {
        if ([Console]::IsInputRedirected) { throw 'Interactive console required' }
        $secure = Read-Host 'Password for arves_test_runner (hidden)' -AsSecureString
        if (!$secure.Length) { throw 'Empty input' }
        $mode = 'live'
    }
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $python
    $info.WorkingDirectory = $repo
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    foreach ($key in @($info.EnvironmentVariables.Keys)) {
        if ($key -match '^(PG|DATABASE_URL|ARVES_|OPENAI_|SMTP_|JWT_)') { $info.EnvironmentVariables.Remove($key) }
    }
    if ($probe.Contains('"')) { throw 'Invalid probe quoting' }
    $info.Arguments = '-I -B -c "' + $probe + '" ' + $mode
    $child = [Diagnostics.Process]::Start($info)
    $child.BeginErrorReadLine()
    $pipe = $child.StandardInput.BaseStream
    if (!$Offline) {
        $bytes = [Text.Encoding]::UTF8.GetBytes([Net.NetworkCredential]::new('', $secure).Password)
        try {
            if ($bytes -contains 10 -or $bytes -contains 13 -or $bytes -contains 0) { throw 'Invalid input' }
            $pipe.Write($bytes,0,$bytes.Length)
            $pipe.WriteByte(10)
            $pipe.Flush()
        } finally { [Array]::Clear($bytes,0,$bytes.Length) }
    }
    $stage = 'identity, ownership or read-only verification'
    $exitCode = 5
    $identity = $child.StandardOutput.ReadLine()
    if (!$identity) {
        if ($child.WaitForExit(2000) -and $child.ExitCode -eq 3) { $stage='dedicated connection or authentication'; $exitCode=3 }
        throw 'No identity'
    }
    $oid = Assert-DatabaseIdentity $target $identity
    if ($oid -cne '24749') { throw 'Unexpected OID' }
    if (!$Offline) {
        Write-Output 'PASS dedicated identity: arves_test_regression OID 24749; current/session/owner arves_test_runner; 127.0.0.1:5432'
        Write-Output 'PASS transaction read-only; restricted login; zero memberships; application identity distinct'
    }
    $stage = 'metadata inspection'
    $ack = [Text.Encoding]::ASCII.GetBytes("approved" + [char]10)
    $pipe.Write($ack,0,$ack.Length)
    $pipe.Flush()
    $child.StandardInput.Close()
    $report = $child.StandardOutput.ReadToEnd()
    $child.WaitForExit()
    if ($child.ExitCode -notin 0,4) { throw 'Metadata unavailable' }
    Write-Output $report.TrimEnd()
    $exitCode = $child.ExitCode
} catch {
    if ($exitCode -eq 3) { Write-Output "BLOCKED $stage" } else { Write-Output "FAIL $stage" }
} finally {
    if ($secure) { $secure.Dispose() }
    if ($child) {
        try { $child.StandardInput.Close() } catch {}
        $child.Dispose()
    }
}
exit $exitCode
