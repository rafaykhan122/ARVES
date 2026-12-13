# ARVES

ARVES is an AI-assisted software generation and validation system with a FastAPI backend and a Next.js frontend.

## Project layout

- `backend/` — FastAPI application, SQLAlchemy models, services, schemas, and Alembic migrations.
- `src/app/` — Next.js App Router routes, layouts, pages, and metadata.
- `src/components/` — shared React components and session routing UI.
- `src/lib/` — shared API and utility modules.
- `public/` — optional static assets; currently absent because no referenced public assets remain.
- `e2e/` — Playwright scenarios, fixtures, and capture helpers.
- `docs/` — requirements register and audit evidence.
  - `docs/requirements-register.md` — product requirements and validation notes.
  - `docs/audit/runs/` — captured audit reports and screenshots.
- `scripts/` — PowerShell regression and isolated-environment runners.

Generated browser output stays local in `playwright-report/` and
`test-results/`; both directories are ignored by Git.

## Requirements

- Python 3.14 or a compatible supported Python version.
- Node.js 24 and npm.
- PostgreSQL.

## Configuration

1. Copy `backend/.env.example` to `backend/.env` and set the database URL and a long random JWT secret.
2. Copy `.env.example` to `.env.local`.
3. Keep both environment files local; they are ignored by Git.

## Run the backend on Windows

```powershell
cd backend
.venv\Scripts\Activate.ps1
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation is available at `http://127.0.0.1:8000/docs`.

## Run the frontend on Windows

```powershell
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:3000`.

## Validation

```powershell
cd backend
.venv\Scripts\python.exe -m compileall -q app migrations
.venv\Scripts\python.exe -m alembic -c alembic.ini current

cd ..
npm.cmd install
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run build
```

The frontend build does not download Google Fonts at build time; it uses system font fallbacks so offline builds remain possible.

## Phase 9 authentication audit

Authentication uses short-lived bearer access tokens plus rotated, hashed refresh sessions in PostgreSQL. Refresh sessions are stored in an HttpOnly cookie and are session-only unless `remember_me` is selected. Password reset tokens are hashed, time-limited, single-use, and revoke existing refresh sessions after consumption.

For local password-recovery testing, run a capture SMTP service and start an audit backend with `SMTP_HOST=127.0.0.1`, `SMTP_PORT=8026`, `SMTP_USE_TLS=false`, and `SMTP_FROM_EMAIL=no-reply@arves.local`. The repository contains temporary audit helpers under `backend/tests/_smtp_capture.py` and `backend/tests/_phase9_live_audit.py`; these are intended for authorized local verification only.

Authentication abuse protection currently uses an in-process sliding-window limiter for login, refresh, forgot-password, and reset-password requests. Production deployments with multiple workers or instances must replace this with a shared store such as Redis and keep the trusted origin, secure-cookie, SMTP, and JWT settings environment-configured.
