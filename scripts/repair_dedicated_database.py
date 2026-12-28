"""R3 only: verified local backup, guarded Alembic upgrade, transactional schema check."""
import getpass
import hashlib
import io
import json
import logging
import os
from pathlib import Path
import subprocess
import sys
import uuid

import sqlalchemy as sa
from alembic.config import Config
from alembic.runtime.environment import EnvironmentContext
from alembic.script import ScriptDirectory

ROOT = Path(__file__).resolve().parents[1]
BIN = Path(r"C:\Program Files\PostgreSQL\17\bin")
DB, ROLE = "arves_test_regression", "arves_test_runner"
BASE, HEAD = "d1f0a8b7c6d5", "h5i6j7k8l9m0"
# PostgreSQL 17 public-catalog fingerprint of the verified application head, not row data.
REFERENCE = "8ae6198821c9ee52dbde30ba1001fe350b14b34f761a9e953e44ba9c3f61c3d6"
REVIEWED = {
    "e2f3a4b5c6d7": "4b66a02263b8b3fe44b2c34aa5c0bd4812c48298abab4be68995c73f48bf8bd2",
    "f3a4b5c6d7e8": "9009380cb8cc0af07d2974dbd9237442665366c78b4d2b4e120a20bdec25c39d",
    "g4b5c6d7e8f9": "0bd3f798927f5c0221aa98ff93cc1033d69fe80f8bb561619086997447cd18ab",
    HEAD: "24e4c34b66f935cb07bd27c8b6f33a89d7adceda9c78f729dbf324d1d0a4683f",
}
OLD = set("alembic_version email_verification_tokens notifications password_reset_tokens project_invitations project_memberships projects refresh_sessions requirements users".split())
NEW = set("client_submissions client_submission_review_events clarifications clarification_events clarification_responses client_submission_documents".split())
stage = "preflight"


def require(condition):
    if not condition:
        raise RuntimeError("guard")


def sanitized_error(exc):
    """Return only stable exception type and PostgreSQL SQLSTATE metadata."""
    sqlstate = connection_sqlstate(exc)
    return f"{type(exc).__name__} sqlstate={sqlstate or 'unavailable'}"


def connection_sqlstate(exc):
    """Find SQLSTATE without exposing exception text or connection details."""
    seen = set()
    pending = [exc]
    while pending:
        current = pending.pop(0)
        if current is None or id(current) in seen:
            continue
        seen.add(id(current))
        direct = (getattr(current, "sqlstate", None)
                  or getattr(current, "pgcode", None))
        if direct:
            return str(direct)
        diag = getattr(current, "diag", None)
        if diag is not None and getattr(diag, "sqlstate", None):
            return str(diag.sqlstate)
        for attr in ("orig", "__cause__", "__context__"):
            nested = getattr(current, attr, None)
            if nested is not None:
                pending.append(nested)
    return None


def connection_failure_category(exc):
    """Classify a connection failure without returning raw driver text."""
    state = connection_sqlstate(exc)
    if state == "28P01":
        return "authentication rejected"
    if state == "28000":
        return "authentication rule rejected"
    if state == "3D000":
        return "database does not exist"
    if state and state.startswith("08"):
        return "connection or transport failure"
    if state and state.startswith("28"):
        return "authorization failure"
    text = " ".join(str(current) for current in (exc, getattr(exc, "orig", None))).lower()
    if "password authentication failed" in text or "authentication failed" in text:
        return "authentication rejected (client-side SQLSTATE unavailable)"
    if "ssl" in text or "tls" in text:
        return "SSL/TLS negotiation failure"
    if "could not connect" in text or "connection refused" in text or "timeout" in text:
        return "endpoint unreachable or timed out"
    if "database" in text and "does not exist" in text:
        return "database does not exist (client-side SQLSTATE unavailable)"
    return "unclassified driver connection failure"


def diagnose_connection(password):
    """Perform one read-only connection diagnostic; never migrates or backs up."""
    import psycopg

    print("PASS interpreter: isolated backend virtual environment", flush=True)
    print(f"PASS SQLAlchemy={sa.__version__} psycopg={psycopg.__version__}", flush=True)
    print("PASS target: arves_test_regression / arves_test_runner / 127.0.0.1:5432", flush=True)
    url = sa.URL.create('postgresql+psycopg', ROLE, password, '127.0.0.1', 5432, DB)
    engine = sa.create_engine(
        url, poolclass=sa.pool.NullPool, hide_parameters=True,
        connect_args={'hostaddr': '127.0.0.1', 'connect_timeout': 5,
                      'options': '-c default_transaction_read_only=on '
                                 '-c statement_timeout=5000 '
                                 '-c lock_timeout=1000 '
                                 '-c search_path=pg_catalog'})
    try:
        with engine.connect() as conn:
            row = conn.exec_driver_sql("""
                SELECT current_database(), current_user, session_user,
                       host(inet_server_addr()), inet_server_port(),
                       COALESCE((SELECT ssl::text FROM pg_stat_ssl
                                 WHERE pid=pg_backend_pid()), 'unavailable')
            """).fetchone()
            require(row[:5] == (DB, ROLE, ROLE, '127.0.0.1', 5432))
            print(f"PASS authenticated dedicated target; SSL={row[5]}", flush=True)
    except Exception as exc:
        print(f"FAIL category={connection_failure_category(exc)} "
              f"sqlstate={connection_sqlstate(exc) or 'unavailable'}", flush=True)
        return 1
    finally:
        engine.dispose()
    return 0


def guard(c):
    row = c.execute("""
        SELECT current_database(), current_user, session_user, host(inet_server_addr()), inet_server_port(),
               d.oid, d.datdba=r.oid, r.rolcanlogin, r.rolsuper, r.rolcreatedb, r.rolcreaterole,
               r.rolreplication, r.rolbypassrls, (SELECT count(*) FROM pg_auth_members WHERE member=r.oid),
               EXISTS(SELECT 1 FROM pg_database WHERE datname='arves_db' AND oid=24577 AND datdba<>r.oid),
               current_schema(), has_schema_privilege('public','CREATE'), current_setting('server_version_num')::int / 10000
        FROM pg_roles r, pg_database d WHERE r.rolname=current_user AND d.datname=current_database()
    """).fetchone()
    require(row == (DB, ROLE, ROLE, '127.0.0.1', 5432, 24749, True, True, False, False,
                    False, False, False, 0, True, 'public', True, 17))


def inventory(c):
    rows = c.execute("""
        SELECT relname,relkind,pg_get_userbyid(relowner)=current_user FROM pg_class
        WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','S','i','I','f','v','m')
    """).fetchall()
    require(all(owned for _, _, owned in rows))
    tables = {name for name, kind, _ in rows if kind in ('r','p')}
    require('alembic_version' in tables)
    revision, = c.execute("SELECT version_num FROM ONLY public.alembic_version LIMIT 2").fetchall()
    return revision[0], tables


def schema(c):
    queries = [
        """SELECT t.relname,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,
                  pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated
           FROM pg_class t JOIN pg_attribute a ON a.attrelid=t.oid
           LEFT JOIN pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
           WHERE t.relnamespace='public'::regnamespace AND t.relkind IN ('r','p')
           AND a.attnum>0 AND NOT a.attisdropped""",
        """SELECT t.relname,k.contype,k.conname,pg_get_constraintdef(k.oid),k.convalidated
           FROM pg_constraint k JOIN pg_class t ON k.conrelid=t.oid
           WHERE t.relnamespace='public'::regnamespace""",
        """SELECT t.relname,pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready
           FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid
           WHERE t.relnamespace='public'::regnamespace"""
    ]
    parts = [sorted(c.execute(sql).fetchall()) for sql in queries]
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest(), [len(p) for p in parts]


def backup(c, password):
    folder = Path(os.environ['LOCALAPPDATA']) / 'ARVES-Backups' / uuid.uuid4().hex
    require(folder.is_absolute() and not folder.resolve().is_relative_to(ROOT))
    folder.mkdir(parents=True, exist_ok=False)
    archive = folder / 'dedicated.dump'
    snapshot = c.execute('SELECT pg_export_snapshot()').fetchone()[0]
    env = dict(os.environ, PGPASSWORD=password, PGCONNECT_TIMEOUT='5',
               PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=120000')
    subprocess.run([BIN/'pg_dump.exe', '-w', '-h', '127.0.0.1', '-p', '5432', '-U', ROLE,
                    '-d', DB, '-Fc', '--snapshot', snapshot, '--file', archive],
                   env=env, check=True, timeout=240, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    restore = BIN/'pg_restore.exe'
    toc = subprocess.check_output([restore, '--list', archive], stderr=subprocess.DEVNULL, timeout=30)
    for table in OLD:
        for kind in ('TABLE', 'TABLE DATA'):
            require(f' {kind} public {table} {ROLE}'.encode() in toc)
    # Decode every archive section to the null device; no restore connection.
    subprocess.run([restore, '--file', '-', archive], check=True, timeout=240,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with archive.open('rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    archive.with_suffix('.sha256').write_text(digest + '  dedicated.dump\n', encoding='ascii')
    print('PASS backup:', archive, 'SHA256:', digest, flush=True)


def migrate(config, scripts, connection=None):
    # Use the Alembic upgrade planner on the already guarded connection, never env.py's engine.
    buf = io.StringIO()
    def steps(revs, context):
        require(tuple(revs) == (BASE,))
        return scripts._upgrade_revs(HEAD, revs)
    offline = connection is None
    with EnvironmentContext(config, scripts, fn=steps, as_sql=offline,
                            starting_rev=BASE if offline else None, destination_rev=HEAD) as env:
        env.configure(connection=connection, dialect_name='postgresql', output_buffer=buf,
                      version_table_schema='public', transactional_ddl=True)
        env.run_migrations()
    if offline:
        sql = buf.getvalue()
        require(sql.count('CREATE TABLE ') == 6 and sql.count('CREATE INDEX ') == 9)
        # Foreign keys intentionally contain ``ON DELETE CASCADE``. Reject only
        # standalone destructive DDL/DML statements, not referential actions.
        destructive = ('DROP', 'TRUNCATE', 'DELETE', 'ALTER')
        statements = (line.strip().upper() for line in sql.splitlines())
        require(not any(any(statement.startswith(word + ' ') or statement.startswith(word + '\n')
                             for word in destructive) for statement in statements))


def verify(c):
    guard(c)
    require(inventory(c) == (HEAD, OLD | NEW))
    digest, counts = schema(c)
    require(digest == REFERENCE and counts == [140, 64, 58])


def main():
    global stage
    logging.disable(logging.CRITICAL)
    config = Config()
    scripts = ScriptDirectory(str(ROOT / 'backend' / 'migrations'))
    require(scripts.get_heads() == [HEAD])
    revisions = list(reversed(list(scripts.iterate_revisions(HEAD, BASE))))
    require([r.revision for r in revisions] == list(REVIEWED))
    for r in revisions:
        require(hashlib.sha256(Path(r.path).read_bytes()).hexdigest() == REVIEWED[r.revision])
    args = sys.argv[1:]
    require(args in (['--offline'], ['--apply'], ['--diagnose']))
    if args == ['--offline']:
        migrate(config, scripts)
        print('PASS offline: four reviewed Alembic upgrades, six tables, nine indexes; no connection')
        return
    require(sys.stdin.isatty())
    for key in list(os.environ):
        if key.upper().startswith('PG') or key in ('DATABASE_URL', 'ARVES_TEST_DATABASE_URL'):
            del os.environ[key]
    if args == ['--diagnose']:
        stage = 'dedicated diagnostic authentication'
        password = getpass.getpass('Password for arves_test_runner (hidden): ')
        require(password and '\x00' not in password)
        return diagnose_connection(password)
    require(args == ['--apply'])
    stage = 'dedicated authentication'
    password = getpass.getpass('Password for arves_test_runner (hidden): ')
    require(password and '\x00' not in password)
    url = sa.URL.create('postgresql+psycopg', ROLE, password, '127.0.0.1', 5432, DB)
    engine = sa.create_engine(url, poolclass=sa.pool.NullPool, hide_parameters=True,
        connect_args={'hostaddr':'127.0.0.1', 'connect_timeout':5,
                      'options':'-c search_path=public -c lock_timeout=5000 -c statement_timeout=30000'})
    with engine.begin() as conn:
        conn.exec_driver_sql('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
        c = conn.connection.driver_connection
        stage = 'target identity, role or ownership'
        guard(c)
        stage = 'revision or unexpected table inventory'
        rev, tables = inventory(c)
        if rev == HEAD:
            verify(c)
            print('PASS already at', HEAD, 'schema verified; no migration')
            return
        require((rev,tables) == (BASE,OLD))
        print('PASS dedicated OID 24749, owner and restrictions; before:', BASE, flush=True)
        stage = 'backup or archive verification'
        backup(c,password)
        stage = 'migration guard'
        guard(c)
        conn.exec_driver_sql('LOCK TABLE public.alembic_version IN SHARE ROW EXCLUSIVE MODE')
        require(inventory(c) == (BASE,OLD))
        stage = 'Alembic upgrade'
        migrate(config,scripts,conn)
        stage = 'precommit schema comparison'
        verify(c)
        stage = 'commit'
    stage = 'postcommit verification'
    with engine.connect() as conn:
        conn.exec_driver_sql('SET TRANSACTION READ ONLY')
        verify(conn.connection.driver_connection)
    print('PASS committed and rechecked:', HEAD, '16 tables including Alembic, 140 columns, 64 constraints including FKs, 58 indexes; ownership verified')


if __name__ == '__main__':
    try:
        main()
    except (Exception, KeyboardInterrupt) as exc:
        print('FAIL', stage, sanitized_error(exc), 'Do not retry until reviewed.')
        sys.exit(1)
