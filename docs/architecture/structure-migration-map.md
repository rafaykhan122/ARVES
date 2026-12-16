# Structure migration map

Migration date: 2026-12-12

The repository root is now the single active Next.js project. The original
`frontend/` application was migrated without changing public URLs or API
contracts. After source reconciliation and operator process verification, the
obsolete generated directory was removed. The root project is the only
supported command entry point.

## First-party migration rules

| Original path | Final path | Action and dependent references |
|---|---|---|
| `frontend/app/**` | `src/app/**` | Moved. Route segments, layouts, metadata, global styles, and route-local modules keep their relative behavior. |
| `frontend/app/arves-mark.tsx` | `src/components/arves-mark.tsx` | Moved as shared UI; imports now use `@/components/arves-mark`. |
| `frontend/app/theme-provider.tsx` | `src/components/theme-provider.tsx` | Moved as the application provider; root layout mounting is preserved. |
| `frontend/app/theme-toggle.tsx` | `src/components/theme-toggle.tsx` | Moved as shared UI; provider import uses the alias. |
| `frontend/app/role-routing.tsx` | `src/components/role-routing.tsx` | Moved as shared session/role UI; dashboard API import now targets `@/app/dashboard/api`. |
| `frontend/app/api-base.ts` | `src/lib/api-base.ts` | Moved as shared API configuration; callers now use `@/lib/api-base`. |
| `frontend/public/**` | `public/**` | Moved; browser-facing asset URLs remain unchanged. |
| `frontend/e2e/**` | `e2e/**` | Moved; Playwright config and capture-helper backend paths now resolve from repository root. |
| `frontend/package.json` | `package.json` | Moved to root; package name is `arves`, dependency versions/scripts preserved. |
| `frontend/package-lock.json` | `package-lock.json` | Moved to root and installed without dependency upgrades. |
| `frontend/next.config.ts` | `next.config.ts` | Moved to root; Next options preserved. |
| `frontend/tsconfig.json` | `tsconfig.json` | Moved to root; `@/*` resolves to `src/*`, generated stale E2E directories are excluded. |
| `frontend/eslint.config.mjs` | `eslint.config.mjs` | Moved to root; generated report ignores preserved. |
| `frontend/playwright.config.ts` | `playwright.config.ts` | Moved to root; `testDir` remains `./e2e`. |
| `frontend/next-env.d.ts` | `next-env.d.ts` | Moved as generated Next metadata; not manually recreated. |
| `frontend/.env.example` | `.env.example` | Moved to root; sanitized value preserved. |
| `frontend/.env.local` | `.env.local` | Relocated to root and remains ignored; contents were not printed. |
| `frontend/AGENTS.md` | `AGENTS.md` | Moved to root; browser and runner paths updated. |
| `frontend/README.md` | `README.md` | Merged into the existing root README; root README was not overwritten. |
| `frontend/.gitignore` | `.gitignore` | Merged into the existing root ignore policy; root paths are now authoritative. |
| `backend/**` | `backend/**` | Retained. FastAPI entry point, models, schemas, services, migrations, tests, and `.env` remain backend-owned. |
| `scripts/**` | `scripts/**` | Retained and updated where the isolated browser process used `frontend/`. |
| `docs/**` | `docs/**` | Retained; operational links updated to root `src/` and `e2e/` paths. |

## Generated and local resources

- Root `node_modules/`, `.next/`, `.next-e2e*/`, `playwright-report/`, and
  `test-results/` are generated/local and ignored.
- The obsolete `frontend/` directory and its generated `.next`,
  `node_modules`, `playwright-report`, and `test-results` folders were removed
  after recursive inspection confirmed no first-party files remained.
- The unique HTML Playwright report and `.last-run.json` were preserved under
  `docs/audit/runs/post-migration-20261212/` before deletion.
- `backend/.venv/`, caches, logs, and local database files remain ignored.
- Audit evidence remains under `docs/audit/`; secrets and environment values
  are not included in this manifest.

## Complete cleanup (2026-12-12)

Recursive inspection confirmed that the obsolete generated root leftovers were
`.next-e2e-3004/`, `playwright-report/`, `test-results/`,
`tsconfig.tsbuildinfo`, and the five unreferenced default Next template SVGs
under `public/`. The current Playwright report was hash-verified and preserved
under `docs/audit/runs/complete-cleanup-20261212/` before deleting the active
generated output. The empty `public/` directory was then removed because ARVES
has no current public assets.

Root `.next/` and `node_modules/` were intentionally retained as active build
and dependency resources. The empty `.pytest_cache/` could not be removed by
Windows due an access-denied filesystem lock; it was left untouched rather
than changing permissions or terminating a process. It contains no source or
user files and remains classified as generated/local.

## Final audit-artifact cleanup (2026-12-13)

Inspected and removed verified redundant/generated artifacts:

- Root `audit.zip`: 25 duplicate screenshots plus two sensitive Switch Profile
  screenshots containing account metadata; no unique required evidence retained.
- `docs/audit/runs/login-module.zip`: duplicate archive; its report and 32
  screenshot entries were already represented by the expanded `login-module/`
  evidence folder.
- `docs/audit/runs/isolated-runs/`: 168 temporary logs, errors, email captures,
  and generated run outputs with no active references.
- Root `playwright-report/` and `test-results/`: reproducible generated output;
  current evidence was preserved under `docs/audit/runs/complete-cleanup-20261212/`.

Retained audit reports, screenshots, phase checklists, architecture documents,
requirements documentation, and unresolved-issue evidence. Future disposable
isolated-run output is ignored by Git via `audit/isolated-runs/`.

## Counts

- 51 frontend source files migrated into `src/`.
- 5 public template assets migrated during the earlier refactor and later
  removed after reference inspection confirmed they were unused.
- 8 browser-test files migrated into `e2e/`.
- 10 frontend root configuration/environment files migrated to repository root.
- Backend source/configuration/tests and scripts retained in place.
- Root/docs/runner references updated for the new ownership model.
