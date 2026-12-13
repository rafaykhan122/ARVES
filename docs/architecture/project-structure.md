# ARVES project structure

## Final layout

```text
ARVES/
├── src/
│   ├── app/              # Next.js App Router routes and route-local UI
│   ├── components/       # Shared React components
│   ├── lib/              # Shared API clients and non-UI utilities
│   └── ...               # Add hooks/providers/stores/styles/types only when needed
├── e2e/                  # Playwright scenarios, fixtures, and helpers
├── backend/              # FastAPI app, migrations, and Python tests
├── scripts/              # Operational and isolated regression runners
├── docs/                 # Architecture, requirements, and audit evidence
├── package.json          # Root Next.js application
└── .env.local            # Local frontend configuration; ignored by Git
```

## Framework conventions and project choices

Next.js requires the active App Router tree under `src/app/` when the
`src` convention is used. Route folders, `page.tsx`, `layout.tsx`, and
framework special files retain their URL and layout semantics. If ARVES adds
browser-served assets later, `public/` belongs at the application root so
browser asset URLs remain stable. It is currently absent because the previous
default template SVGs were unreferenced and removed during cleanup.

The `components/`, `hooks/`, `lib/`, `providers/`, `stores/`, `styles/`, and
`types/` folders are ARVES organization choices, not mandatory Next.js folders.
Only folders with real shared code should receive new files.

## Where to add code

- Add a page or layout under the matching route in `src/app/`.
- Add reusable UI to `src/components/`, grouped by domain when useful.
- Add shared API clients/session utilities to `src/lib/`.
- Add a genuinely reusable hook to `src/hooks/`.
- Keep route-specific components beside their route until they are reused.
- Add backend endpoints to the existing FastAPI modules under `backend/app/`;
  keep models, schemas, and services in their existing packages.
- Add browser scenarios and fixtures to `e2e/`.
- Add operational automation to `scripts/`.

## Configuration boundaries

The root `.env.local` is for the Next.js application and is ignored. Backend
configuration remains in `backend/.env` and is loaded by the FastAPI/Alembic
code from the backend directory. No backend secret is imported into client
components or exposed through `NEXT_PUBLIC_*` variables.

## Development and verification

From the repository root:

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run build
```

From `backend/`:

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The isolated regression workflow is run from the repository root:

```powershell
.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -WithBrowser
```

It uses isolated ports and databases; it must not target `arves_db`.
