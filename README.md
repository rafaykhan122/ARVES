# ARVES

ARVES helps Requirements Engineers turn a Client's business needs into structured requirements. Engineers create projects, invite Clients and review submissions. Clients join by invitation, submit information and documents, and answer clarification questions. The backend checks ownership or active membership on protected operations.

This academic project is under active development. The collaboration workflow is implemented in part; proposed AI assistance and formal validation are not release claims. See the [requirements register](docs/requirements-register.md) for dated evidence and gaps.

[Project overview and roadmap](docs/project-overview.md) · [Contributing](CONTRIBUTING.md) · [Audit evidence](docs/audit/README.md)

## Where to start

| Area | Entry point |
| --- | --- |
| Web | Next.js App Router, React, TypeScript and Tailwind CSS in [src](src/) |
| API | FastAPI, SQLAlchemy and PostgreSQL in [backend/app](backend/app/); [Alembic migrations](backend/migrations/) |
| Checks | [Backend tests](backend/tests/), [Playwright scenarios](e2e/) and [isolated runner](scripts/Run-ArvesIsolatedRegression.ps1) |
| Design | [Project structure and code placement](docs/architecture/project-structure.md) |

For isolated tests, see [Windows isolated regression](CONTRIBUTING.md#windows-isolated-regression).

## Windows development setup

Use PowerShell, Git, Node.js 24 with npm, Python 3.14 with the Windows Python launcher, and a local PostgreSQL server. The Windows regression runner expects PostgreSQL 17 tools in the standard installation directory. Start from a clean checkout of the current `develop` branch. The repository root is the Next.js project.

### 1. Install dependencies

Run from the repository root. Use a fresh environment; `npm ci` replaces an existing dependency installation and uses the committed [lockfile](package-lock.json).

```powershell
npm.cmd ci
py -3.14 -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
```

[Development dependencies](backend/requirements-dev.txt) include the [runtime requirements](backend/requirements.txt), pytest and local SMTP capture. For runtime only, replace the last command with:

```powershell
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### 2. Configure local services

Create missing local files only. Never replace existing configuration with a template.

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
```

- **Database:** In PostgreSQL, create an empty development database and a dedicated login that owns it and can create schema objects. Do not use a superuser, a shared production database or the regression role. Set `DATABASE_URL` in the backend file using the `postgresql+psycopg` driver, a loopback host and the correct port and database. URL-encode reserved characters in credentials.
- **Authentication:** Replace the [backend template](backend/.env.example) signing value with a unique, randomly generated `JWT_SECRET_KEY` of at least 32 characters. Use secure cookies in HTTPS deployments. Never commit credentials or put them in frontend variables.
- **Web:** Set `NEXT_PUBLIC_API_URL` in the [frontend configuration](.env.example) to `http://127.0.0.1:8000`. Use `http://127.0.0.1:3000` for `FRONTEND_BASE_URL` and include that exact origin in `ALLOWED_ORIGINS`. Restart services after configuration changes.
- **Email:** For signup verification, invitations and recovery, configure a development SMTP service, its port, sender, TLS and any required authentication. Use a local capture service for synthetic accounts. A successful server start does not establish email delivery.

### 3. Initialize and run the API

In terminal A, verify the effective database target, including any inherited environment override, before using Alembic. Stop if the host, database or owner is uncertain. Back up any nonempty development database before applying migrations. The upgrade changes the configured database.

```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Check [API health](http://127.0.0.1:8000/health) and [interactive API documentation](http://127.0.0.1:8000/docs).

### 4. Run the web app

In terminal B at the repository root:

```powershell
npm.cmd run dev
```

Open [ARVES](http://127.0.0.1:3000). The [development script](package.json) binds to loopback. If a port is occupied, check the actual origin before diagnosing login or email links.

## Basic checks

From the root, use a separate terminal for lint and type checks. Stop the development server before building in the same checkout.

```powershell
npm.cmd run lint
npx.cmd --no-install next typegen
npx.cmd --no-install tsc --noEmit --incremental false
npm.cmd run build
```

These checks do not validate authentication or database behavior. The [Phase 9 live audit helper](backend/tests/_phase9_live_audit.py) predates the current email verification flow and assumes immediate login. It is historical, not an acceptance procedure. The [SMTP capture helper](backend/tests/_smtp_capture.py) is still used by the isolated runner.

## Session and deployment notes

Access tokens are short-lived. PostgreSQL stores hashed, rotating refresh sessions; the browser receives an HttpOnly cookie. Remember Me affects cookie persistence. Password reset consumes a time-limited token and revokes refresh sessions; this is not a guarantee of immediate access-token invalidation. The in-process request limiter is not shared across workers. Review distributed rate limiting, permitted origins, cookie policy and email configuration before deployment.
