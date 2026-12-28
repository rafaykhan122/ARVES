# ARVES Requirements Register

## Current implementation and acceptance

This index describes the integration baseline after the theme initialization change. It is a source review, **not a new acceptance run**. See the [project roadmap](project-overview.md), [audit evidence index](audit/README.md) and [current testing instructions](../CONTRIBUTING.md#windows-isolated-regression).

| Scope | Implementation | Acceptance boundary |
| --- | --- | --- |
| Phase A, Steps 03–04 | Onboarding, shared signup and entry routing exist. | Earlier checks cover the listed flows, not all current routes. |
| Phase A, Steps 05–06 | Email verification, project invitations and workspace foundations exist. | Core scope accepted in the dated records below. Legacy profile behavior, institutional delivery and broader criteria are not covered by that verdict. |
| Phase A, Steps 07–10 | Invitation acceptance, role routing and Engineer and Client workspaces exist. | Step 07 lists verified scenarios. Later results are specific to their recorded runs. See Step 11 carry-forward items below. |
| Phase B, intake and review | Clients save drafts and submit intake with documents. Engineers review submitted work. | B1 and review references are historical evidence. There is no separate B2 acceptance verdict inferred here. |
| Phase B, B3–B4 | Human clarification and responses, notifications, activity and polling exist. | Full cross-user synchronization remains unverified by this review. Do not equate human clarification with planned AI assistance. |
| Later roadmap | Formal Client validation, AI assistance and downstream deliverables remain goals. | No acceptance claim. |

**Deferred verification:** Keep outstanding multi-tab and session scenarios, accessibility, browser coverage, large datasets and cross-user behavior open until a dated result closes each item. A draft PR or supplied patch does not establish acceptance.

## Historical records

Records below retain their original order, identifiers, limitations and verdicts. “Current”, “latest” and test totals refer to the individual record, not today's repository. Old paths, ports and commands are evidence, not setup instructions. Use the [migration map](architecture/structure-migration-map.md) for historical paths. Never reproduce an old run against a production database.

## Phase A Step 03 — Premium SaaS Public Onboarding Selection

| ID | Approved behavior | Source files | Acceptance / verification |
|---|---|---|---|
| ONB-001 | Public users can choose Requirements Engineer or Client without a preselected role. | `src/app/get-started/page.tsx` | Selection cards expose keyboard-focusable radio semantics and no selection is active initially. |
| ONB-002 | Requirements Engineer selection enables navigation to the existing Engineer-only signup flow. | `src/app/get-started/page.tsx`, `src/app/signup/page.tsx` | Continue remains disabled until Engineer is selected; selected Engineer navigates to `/signup`. |
| ONB-003 | Client selection does not create an account and explains that an invitation is required. | `src/app/get-started/page.tsx` | Client state displays invitation instructions, one shared Sign in link, and a `Back to account selection` action. |
| ONB-004 | Public signup remains server-controlled and creates only `REQUIREMENTS_ENGINEER` accounts. | `src/app/signup/page.tsx`, `backend/app/services/auth_service.py`, `backend/app/schemas/auth.py` | Signup payload contains no role; role injection remains rejected by live security tests. |
| ONB-005 | Existing authentication navigation remains available. | `src/app/login/page.tsx`, `src/app/signup/page.tsx` | Login, Forgot Password, Reset Password, direct `/signup`, and authenticated routing remain reachable. |
| ONB-006 | Onboarding supports ARVES light/dark themes, responsive layouts, visible focus, and reduced motion. | `src/app/get-started/page.tsx`, `src/app/globals.css` | Browser validation covers 320, 390, 768, 1024, 1280, 1440, and 1920 widths in both themes, including keyboard, 200% zoom, reduced-motion, compact tablet, and no-horizontal-overflow checks. |
| ONB-007 | Onboarding messaging accurately describes the approved requirements/specifications scope. | `src/app/get-started/page.tsx` | Branding copy states that ARVES brings requirements engineers and clients together from initial requirements to validated specifications. |

### Verification record

- Frontend commands: `npm.cmd run lint`, `npm.cmd exec -- tsc --noEmit`, `npm.cmd run build`.
- Backend Phase A Step 02 live regression command: `python -m unittest discover -s tests -p "test_*regressions.py" -v` with isolated `ARVES_TEST_API_URL` and `ARVES_TEST_DATABASE_URL`.
- Browser evidence: captured during Step 03 validation for default, Engineer-selected, Client-selected, responsive, dark-theme, keyboard-focus, and reduced-motion states.
- Refinement evidence: duplicate sign-in navigation removed; Client return action reads `Back to account selection`; compact form-first layout applies through tablet widths; dark-mode unselected/disabled states use explicit contrast tokens.
- Final refinement browser run: production server at `http://localhost:3001`; light and dark themes passed at 320×667, 390×844, 768×1024, 1024×768, 1280×720, 1440×900, and 1920×1080 with no horizontal overflow. Form-first ordering was observed below 1024px; desktop split layout remained at 1024px and above.
- Final interaction evidence: one sign-in link in each applicable state, Engineer selection enables signup, Client selection shows invitation instructions, `Back to account selection` restores the choices, keyboard focus remains visible, 200% zoom has no horizontal overflow, and reduced-motion computes `transition: none`.
- Responsive closure evidence: at widths up to 420px, panel/card padding and icon geometry are compacted; at 359px and below, card descriptions use a stacked full-width row to prevent narrow word-by-word wrapping. Complete viewport screenshots and measurements were captured for all required light/dark viewport sizes.
- Clipping investigation: exact `localhost:3001` production captures reported `scrollWidth === clientWidth` at every requested viewport, so the application has no right-side layout clipping. The earlier `127.0.0.1` capture reported scaled CSS widths because that browser origin retained a prior zoom level; fresh exact-origin captures were used for final evidence.
- Narrow action evidence: at 320×667, the default Engineer action bottom is y=656, fully within the viewport; the page remains naturally scrollable for the complete onboarding content.
- Remaining dependency: invitation generation, delivery, and acceptance belong to a later phase.

### Step 05 closure evidence

- Backup root cause: the SQLAlchemy `postgresql+psycopg://` URL was passed directly to the PostgreSQL CLI, which did not use the intended application credentials and fell back to the OS user. Explicit `-h`, `-p`, `-U`, `-d`, `-F c`, and `-f` arguments with a process-local password produced a valid archive.
- Verified archive: custom-format backup stored outside source control; `pg_dump` exit 0, `pg_restore --list` exit 0, and `pg_restore --no-owner` exit 0 into a separate cluster. Restored counts matched the source snapshot: 39 users, 11 projects, 4 requirements, 63 notifications, 0 memberships; migration head `c9d8e7f6b5c4`.
- Local application database migration remains pending because a service-owned backend listener could not be quiesced safely. No migration was applied to `arves_db`.
- Final closure audit: `arves_db` remains at `c9d8e7f6a5b4` with 39 users, 11 projects, 4 requirements, 63 notifications, 0 memberships, 67 refresh sessions, and 18 password-reset tokens. Port 8000 still returned HTTP 200 health and its owning process was not inspectable/stoppable from this session, so migration safety could not be established.
- Final migration closure: after service shutdown was independently confirmed, `d0e9f7a6b5c4` was applied to `arves_db`; Alembic reports `d0e9f7a6b5c4 (head)` and `alembic check` reports no new operations. Post-migration counts remain users 39, projects 11, requirements 4, notifications 63, memberships 0, refresh sessions 67, password-reset tokens 18; all 39 existing users are `legacy`.
- Step 06 migration closure: fresh `arves_db` snapshot recorded users 43, projects 11, requirements 4, notifications 63, memberships 0, refresh sessions 70, password-reset tokens 18, and email-verification tokens 7. Backup archive was 48,060 bytes and restored successfully into isolation. `d1f0a8b7c6d5` was applied non-destructively; post-migration counts are unchanged, `project_invitations` exists empty, Alembic is at head, and `alembic check` passes.
- Step 06 runtime readiness: invitation management route is included in the production build and resolves at `/dashboard/projects/invitations`; the My Projects page now exposes `Manage client invitations →`; the invitation API routes are registered; project-card deletion now uses a trash/delete icon while preserving the existing confirmation and authorization behavior.
- Approved sidebar architecture: WORKSPACE = Overview, My Projects, Create New Project, Requirements; ACCOUNT = Notifications, Profile. Create New Project remains a first-class navigation item and shares the existing project creation workflow with the Projects page.
- Overview refinement: Requirement Analysis now contains the real classification bar chart, exact total requirement count, and description `Distribution of requirements across your workspace.` Requirement Health remains a separate status/quality section; no AI or fabricated analytics were added.
- Overview visual completion: Quick Actions, Project Status, Requirement Analysis, Requirement Health, Recent Projects, and Recent Activity now share the KPI content boundaries. The status donut uses real project counts with equal-width status blocks; Quick Actions use distinct SVG icons with a solid primary Create New Project action; requirement health uses semantic 2x2 status blocks; recent records use folder/event icons and persisted timestamps. No decorative or fabricated activity was added.
- Overview alignment correction: Quick Actions now use one shared neutral action-card implementation with equal sizing and interaction states; analytics cards use shared full-height structure; Recent Projects and Recent Activity share header and row alignment; On Hold uses a pause-circle icon; vertical separation was increased without changing horizontal boundaries. Live dashboard content verification remained unavailable in the shared browser because it had no authenticated session (HTTP 401 redirect to Login).
- Dedicated project workspace integration: `/dashboard/projects/[projectId]` now provides contextual Overview, Members & Invitations, and Requirements sections. Invitation management remains project-scoped, requirements receive the persisted project ID, selected section state survives refresh via the query string, and pending invitations remain distinct from memberships.
- Workspace completion correction: the workspace header now uses a folder-open icon, My Projects breadcrumb, header edit action, and iconized tabs. Overview contains project-scoped KPI, description, progress, and collaboration sections; Members & Invitations separates active members from invitation records; Requirements uses the workspace project context and five status summary cards while preserving the global selector on the global Requirements page.
- Final acceptance execution: current services remained untouched; backend health returned HTTP 200 and frontend `/login` returned HTTP 200. Fresh backend regression collection found 17 tests, all skipped because isolated `ARVES_TEST_API_URL`, `ARVES_TEST_DATABASE_URL`, and SMTP capture configuration were not supplied. Python compilation/import, frontend ESLint, TypeScript, production build, and `git diff --check` passed. Live authenticated Step 05/06 acceptance remains unexecuted pending isolated test infrastructure and Engineer browser credentials.
- Reusable isolated runner: `scripts/Run-ArvesIsolatedRegression.ps1` now allocates non-production ports, guards `arves_db`, applies migrations, configures SMTP capture, proves an application-generated email, runs the live suites, optionally starts an isolated frontend, and cleans up owned resources. Execution on 2026-12-11 reached the fallback PostgreSQL cluster but Windows `initdb`/`pg_ctl` failed with restricted-token errors 87/3; no isolated tests ran. Step 05 and Step 06 remain unaccepted pending PostgreSQL test-cluster permissions or an operator-provided isolated database.
- Pre-created database mode: the runner now accepts `-UseExistingDatabase -TestDatabaseName arves_test_regression -TestDatabaseUser arves_test_runner -TestDatabaseHost 127.0.0.1 -TestDatabasePort 5432`, prompts for the password without logging it, verifies `current_database()|current_user`, preserves the database during cleanup, and runs migrations/tests against that identity. New executable suites collect 10 invitation tests (`INV-T01`–`INV-T10`) and 8 workspace tests (`PW-T01`–`PW-T08`); execution remains pending the operator's local password prompt.
- Runner defect correction: `Start-IsolatedProcess` previously named its parameter `$args`, colliding with PowerShell's automatic `$args` variable and yielding a null `Start-Process -ArgumentList` immediately after migrations. It now uses an explicit `$argumentList`, validates arguments, reports startup stage/source line on failure, and safely cleans up only owned processes. Contract test: `scripts/Test-Run-ArvesIsolatedRegression.ps1` passed.
- Runner HTTP 422 correction: the application-email probe used `@example.test`, which Pydantic `EmailStr` rejects as a special-use domain. The probe now uses `@example.com`; health checking and email probing have separate stages, and sanitized HTTP response-body diagnostics are emitted for future validation failures. New live fixtures also use valid non-special email domains.
- Runner SMTP correction: the backend was configured with the allocated `$smtpPort`, but the capture helper remained on its default port because `SMTP_CAPTURE_PORT` was not forwarded. The runner now sets both variables, waits for SMTP TCP readiness, and preserves sanitized backend/SMTP logs after failed runs. Independent actual `send_email_verification_email` submission to the local capture server passed on 2026-12-11; full isolated database runner execution remains pending the operator password.
- SMTP authentication correction: the isolated backend inherited a non-empty SMTP username from the dotenv environment and attempted `smtp.login()` against the unauthenticated capture server, producing `SMTPNotSupportedError`. Added backward-compatible `SMTP_AUTH_ENABLED` and `SMTP_USE_SSL` handling; the runner explicitly sets both to `false`. Configuration tests passed 3/3, and an actual email-service submission with inherited-looking credentials plus explicit auth disablement was captured successfully.
- Invitation resend regression correction: immediate resend HTTP 429 is intentional under the 60-second cooldown. `INV-T07` now asserts immediate 429, ages only its synthetic fixture in the isolated database, then verifies eligible HTTP 200 resend, token-hash rotation, accepted delivery, and a newly captured email. The runner disables pytest cache writes with `-p no:cacheprovider`.
- Operator-executed isolated acceptance evidence: `Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase` completed with 38 passed, 0 failed, and 0 skipped in 47.99 seconds against `arves_test_regression` as `arves_test_runner`. Coverage composition: 17 existing authentication/authorization/email-verification tests, 3 SMTP configuration tests, 10 INV tests, and 8 PW workspace/member/requirements tests. Migrations completed through `d1f0a8b7c6d5`; isolated backend, SMTP capture, and application-generated email probe all succeeded.
- Current verified regression baseline — 2026-12-11: the operator executed `Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -WithBrowser` successfully. Backend: 38 passed in 8.27 seconds. Playwright: 14 passed in approximately 1.6 minutes. Combined result: 52 passed, 0 failed, 0 skipped. Token length was 64, persisted token hash matched, verification API returned HTTP 200, isolated database identity and SMTP capture were verified, and the runner completed successfully. This supersedes the historical 12-passed/2-failed browser result; that result remains historical only.
- Supported runner modes: backend-only/default (`-UseExistingDatabase`), combined backend plus browser (`-UseExistingDatabase -WithBrowser`), browser-only targeted execution (`-UseExistingDatabase -BrowserOnly -BrowserGrep "E2E-07"`), targeted browser filtering (`-BrowserGrep "E2E-02|E2E-07"`), and token-only diagnostics (`-UseExistingDatabase -TokenDiagnostic`). All modes preserve the isolated database identity guard, SMTP capture, hidden password prompt, non-production ports, and owned-process cleanup.
- Acceptance mapping: the 17 legacy tests cover auth invalidation, role injection, ownership isolation, membership authorization, unverified login, token inspection/confirmation/replay, duplicate signup, resend rate limiting, and concurrent confirmation. INV-T01–T10 cover owner creation, capture, hashed storage, duplicates, validation, cross-project authorization, cooldown plus eligible resend/token rotation, revocation, no membership activation, and unauthorized listing. PW-T01–T08 cover project persistence/ID scoping, requirement isolation/CRUD/filter requests, unauthorized access, owner role/date semantics, member isolation, and invalid-token rejection.
- Historical browser blocker (superseded by the current baseline): the earlier `-WithBrowser` implementation did not execute an automated browser suite. This was resolved before the current operator run; the current 14 Playwright scenarios passed.
- Playwright E2E infrastructure: `@playwright/test`, `playwright.config.ts`, and `e2e/project-workspace.spec.ts` are now installed/configured. Chromium was installed into the local Playwright browser path; discovery reports 1 authenticated workspace test. `-WithBrowser` now propagates `NEXT_PUBLIC_API_URL`, verifies the Playwright package, and executes browser tests after backend regressions. Browser execution has not yet been run against an isolated live database, so browser acceptance remains outstanding.
- Next.js E2E isolation correction: the isolated frontend now receives `ARVES_NEXT_DIST_DIR=.next-e2e-<port>` through `next.config.ts`, while the operator frontend continues using `.next`. An independent smoke run on port 3004 returned HTTP 200 for `/login` while the existing frontend on port 3000 also returned HTTP 200; the isolated process and generated directory were then cleaned up.
- E2E locator correction: verification capture retrieval now snapshots the capture before signup, matches the exact recipient, ignores stale/unrelated messages, and parses the recipient-specific URL. Signup, login, workspace tabs, requirement dialog, theme, refresh, and responsive locators were audited and scoped; helper tests pass 2/2. Playwright discovery reports 3 tests across 2 files. Authenticated E2E execution remains pending isolated database credentials.
- E2E verification failure diagnosis: the existing trace showed signup HTTP 201 to isolated backend `127.0.0.1:8006`, then verification GET HTTP 400 with `Invalid or expired email verification link`. The capture helper had accepted a partially written, MIME line-wrapped token (36 characters instead of the full URL-safe token). It now waits for stable file content, removes quoted-printable soft breaks, matches the exact recipient, and requires a complete token. Helper tests now pass 3/3.
- Definitive token-integrity diagnosis: the 92-character token came from removing all whitespace across the entire multipart message, concatenating the real token continuation with following prose/HTML content. The diagnostic and TypeScript helper now parse the standards-decoded `text/plain` MIME part and only join a directly wrapped token continuation. The diagnostic exits nonzero on hash mismatch, invalid lifecycle, or verification API rejection.
- Authoritative parser unification: Playwright now invokes `backend/tests/verification_mime_parser.py` through the backend virtual-environment Python executable, so browser and diagnostic extraction use the same standards-compliant MIME path. The helper suite now has 5 passing tests, including real SMTP-format MIME encoding, physical line wrapping, stale-message rejection, recipient isolation, and prose-boundary protection.
- Independent E2E scenario split: Playwright now discovers 13 tests across 3 files: 4 capture-helper tests, the preserved full onboarding/workspace flow, and E2E-01 through E2E-08 for signup, verification, login, project creation, workspace navigation, members/invitations, requirements, and theme/responsive behavior. Discovery, ESLint, TypeScript, and diff checks pass; authenticated scenario execution remains pending an isolated operator run.
- Contextual requirements acceptance correction: the project-specific selector remains in the shared component DOM but is hidden by the scoped workspace rule; the global Requirements page retains its selector. Browser assertions now verify `toBeHidden()` rather than incorrectly requiring zero DOM nodes. Operator evidence recorded 12 passed and 2 failures at this assertion; the source correction preserves the approved behavior.
- Final locator correction: the Rejected assertion is now scoped to the contextual summary-card grid, and Add Requirement uses the unique contextual blue action locator after the rendered DOM exposed a CSS-generated duplicate accessible name. Subsequent requirement dialog fields and submission remain explicitly scoped. The operator's 12/2 result is recorded; corrected runtime execution remains pending.
- Historical browser locator result (superseded): 12 Playwright scenarios passed and 2 failed at the requirement submit-button locator. The corrected source was subsequently executed successfully in the current 14-scenario operator baseline.
- Manual invitation evidence: owner creation returned HTTP 201, invitation listing returned HTTP 200, duplicate active invitation returned HTTP 409, API responses contained no raw token, and the captured application email contained the recipient, project, Client role, expiration, and `/invite/accept?token=` link. These results were reproduced against isolated services.
- Runtime closure: the stale backend inherited a temporary isolated-test origin configuration and rejected the real frontend origin. Local `backend/.env` now explicitly permits only `http://localhost:3000` and `http://127.0.0.1:3000`; preflight returned 200 with matching `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`, while an unauthorized origin returned 400.
- Manual acceptance defect closure: Signup focus is no longer automatically stolen during ordinary validation edits; autofocus is limited to failed submission. Signup copy now describes validated requirements, the local SMTP failure state is explicit with resend recovery, Check your email uses a 480px verification card and session-scoped email context instead of a URL email parameter, and the served production bundle was restarted and browser-verified.
- External verification closure: read-only production-database inspection confirms the newest account is `verified`, has a verification timestamp, one consumed token, and zero active verification tokens. The user-confirmed Gmail delivery and browser verification evidence are recorded as external acceptance evidence; raw addresses and tokens are intentionally omitted.
- Final Signup regression verification: browser-tested arbitrary field editing, cursor return, text replacement, password visibility, Shift+Tab, completed password checklist, and SMTP-failure recovery on `localhost:3000/signup`; production screenshot captured after rebuilding and restarting the frontend. `devIndicators: false` is configured in `next.config.ts`.
- Final direct-browser acceptance evidence: the configurable capture service accepted an actual application-generated verification email; browser automation retrieved the link through the capture retrieval endpoint without exposing the token, navigated directly, confirmed verification, reached the Engineer Dashboard, and replayed the same link to the safe invalid state with the token removed from the URL.
- Expired-link browser recovery: expired link was rejected, resend returned the generic accepted response, replacement link was opened and explicitly confirmed successfully in the isolated workflow.
- Legacy-account closure remains blocked by an older backend process still owning the isolated port; Profile resend was observed, but no new captured message was available, so legacy browser verification is not marked passed.
- Dedicated and existing live regression suites: 17 passed, 0 failed, 0 skipped in the corrected isolated SMTP/database run.
- Remaining acceptance blockers: full browser navigation through a captured verification URL without token exposure, expired-link browser recovery, legacy-account user-facing verification, and production SMTP delivery.

### Current acceptance audit — December 11, 2026

#### Step 05 — Email Verification

- EMAIL-001 through EMAIL-007: each registered requirement has supporting implementation and execution evidence from the 38 backend tests, the token diagnostic, the captured application email, and the 14 authenticated Playwright scenarios.
- Verified: Engineer signup creates a pending account; token capture and hash integrity; explicit confirmation; verified login; invalid/replayed token protection; resend restrictions; authentication/authorization compatibility; token URL cleanup; SMTP capture and isolated delivery.
- Remaining unverified coverage: a fresh user-facing legacy-account Profile verification browser workflow, and university-domain external deliverability. Previously recorded Gmail delivery evidence remains valid and is not generalized to university recipients.
- **Verdict: Accepted for the implemented Step 05 core scope, with the legacy Profile workflow and university deliverability retained as explicit non-blocking verification gaps.**

#### Step 06 — Project Invitations and Workspace

- INV-T01–INV-T10 and PW-T01–PW-T08: verified through the 38-test backend suite, including project ownership, invitation creation/capture, hashed token persistence, duplicate prevention, cooldown/eligible resend, revocation, no membership activation, requirement CRUD/isolation, member ownership/date semantics, and unauthorized access.
- Browser evidence: all 14 Playwright scenarios passed, including Engineer onboarding, verification, login, project creation/workspace redirect, workspace tab navigation and refresh, Members & Invitations, contextual Requirements, project-scoped creation, theme, and responsive overflow checks.
- Manual invitation evidence remains recorded for recipient/project/role/expiration, resend, replacement email, revocation, and transitional invitation routing. Step 07 acceptance/registration/membership activation was not implemented or tested.
- Remaining comprehensive coverage: criteria beyond the implemented INV-T01–T10 and PW-T01–PW-T08 automated suites are retained for Phase A Step 11 audit; they are not inferred as passed from the 52-test total.
- **Verdict: Accepted for the implemented Step 06 core scope and all currently executable acceptance coverage, with comprehensive unimplemented/future audit criteria explicitly deferred to Step 11.**

#### Step 07 readiness (historical Step 06 gate)

The project is ready to begin Step 07 development: Client Invitation Acceptance and Registration. No Step 07 functionality was included in that baseline. See the Step 07 record below for later evidence. Outstanding Step 05/06 verification dependencies remain documented and must not be silently treated as Step 07 functionality.

## Phase A Step 06 — Project Invitations

Invitation persistence/API foundations were added in the current implementation pass, but the Step 06 migration, SMTP-backed browser verification, and Engineer project-interface integration remain pending acceptance. No Client acceptance or membership activation was implemented.

### Step 06 migration readiness evidence

- Fresh target snapshot: `arves_db`, Alembic `d0e9f7a6b5c4`; users 43, projects 11, requirements 4, notifications 63, memberships 0, refresh sessions 70, password-reset tokens 18, email-verification tokens 7.
- Fresh custom-format backup created outside source control: `pg_dump` exit 0, 48,060 bytes, `pg_restore --list` exit 0.
- Migration `d1f0a8b7c6d5` was not applied because the backend listener on port 8000 is supervised and respawns after targeted termination. Safe writer quiescence cannot currently be established.
- Required operator resolution: stop the supervisor/service owning backend PID 3332 and its associated backend process tree, then verify `netstat -ano | findstr :8000` produces no LISTENING entry before rerunning the migration.

## Phase A Step 04 — Shared Signup Integration and Public Entry Routing

| ID | Approved behavior | Source files | Acceptance / verification |
|---|---|---|---|
| ROUTE-001 | Unauthenticated `/` attempts existing session restoration before routing to onboarding. | `src/app/page.tsx`, `src/app/dashboard/api.ts` | Fresh browser root redirected to `/get-started`; valid refresh cookie restored an Engineer session and routed to `/dashboard`. |
| ROUTE-002 | Invalid or expired authentication routes to onboarding without redirect loops. | `src/app/page.tsx` | Invalid/revoked session reached `/get-started`; no repeated refresh loop observed. |
| ROUTE-003 | Authentication service/network failures remain recoverable. | `src/app/page.tsx`, `src/app/dashboard/api.ts` | Backend refusal displayed `Session verification unavailable` with retry and Login actions. |
| ROUTE-004 | Authenticated Clients never render the Engineer dashboard during the transitional phase. | `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/dashboard/dashboard-shell.tsx`, `src/app/dashboard/switch-profile/page.tsx` | Client login routed to a truthful access-safe notice; direct `/dashboard` showed the same notice. |
| ROUTE-005 | Onboarding has one sign-in navigation element and preserves shared signup architecture. | `src/app/get-started/page.tsx`, `src/app/signup/page.tsx` | Onboarding reads `Already have an account? Sign in`; Engineer signup remained direct and server-controlled. |
| ROUTE-006 | Shared refresh requests are deduplicated during session restoration. | `src/app/dashboard/api.ts` | Refresh is guarded by the existing in-flight promise and network failures are distinguished from invalid sessions. |

### Step 04 verification record

- Live isolated backend suite: `python -m unittest discover -s tests -p "test_*regressions.py" -v` — 11 passed, 0 failed, 0 skipped.
- UI-created Engineer persisted as `REQUIREMENTS_ENGINEER` in the isolated database, then was removed.
- Client fixture was isolated, used to verify safe root/dashboard handling, then removed.
- Temporary PostgreSQL cluster and backend were shut down and deleted; application data was not modified.

## Phase A Step 05 — Secure Email Verification System and Signup Integration

| ID | Approved behavior | Source files | Acceptance / verification |
|---|---|---|---|
| EMAIL-001 | New public Engineer accounts are created pending email verification. | `backend/app/models/user.py`, `backend/app/services/auth_service.py`, `backend/app/main.py` | New signup response requires verification; pending login returned 403. |
| EMAIL-002 | Existing accounts use an explicit `legacy` compatibility state and are not falsely marked verified. | `backend/migrations/versions/d0e9f7a6b5c4_add_email_verification.py` | Migration classifies existing rows as `legacy`; no existing rows were modified in the application database. |
| EMAIL-003 | Verification tokens are cryptographically random, hashed, expiring, single-use, and explicitly confirmed. | `backend/app/models/email_verification.py`, `backend/app/services/email_verification_service.py` | SMTP link capture, GET inspection 200 without consumption, confirm 200, replay 400. |
| EMAIL-004 | Verification email uses configured branded HTML and plain-text SMTP delivery. | `backend/app/services/email_service.py` | Local SMTP capture contained a verification link and both HTML/plain-text parts. |
| EMAIL-005 | Verification resend is rate-limited and generic. | `backend/app/main.py`, `src/app/check-email/page.tsx` | Resend endpoint and Check your email UI are implemented without account-enumerating responses. |
| EMAIL-006 | Verification states are represented by functional branded frontend routes. | `src/app/check-email/page.tsx`, `src/app/verify-email/page.tsx` | Check email and invalid-link browser states rendered in production. |
| EMAIL-007 | Signup messaging accurately describes requirements work. | `src/app/signup/page.tsx` | Signup uses “Create your Engineer account” and requirements-focused supporting copy. |

### Step 05 verification record

- Migration applied in isolated PostgreSQL database through `d0e9f7a6b5c4`.
- Local SMTP capture received a verification email without exposing the token in logs or reports.
- Unverified login: HTTP 403.
- Verification GET inspection: HTTP 200, token remained unconsumed.
- Explicit confirmation: HTTP 200.
- Token replay: HTTP 400.
- Verified login: HTTP 200.
- Remaining dependency: external production SMTP delivery was not tested; only local SMTP capture was verified.

## Phase A Step 07 — Client invitation acceptance

Baseline: retain the operator's 38 backend + 14 Playwright passes above and all previously identified Step 11 coverage gaps. Step 07 does not add a Client dashboard or change Engineer signup authorization.

| ID | Contract and acceptance evidence to check |
|---|---|
| ACC-001 | POST /api/invitations/inspect with a token in JSON returns only project name, invited email, fixed role and expiry. No mutation, account-existence flag or private project data. Unknown, stale, expired, revoked, previously accepted and deleted-project invitations are unavailable (410). |
| ACC-002 | POST /api/invitations/register accepts token, full_name and password; uses shared signup credential validation. Email, role and project overrides are rejected (422). Only explicit registration accepts the invitation (201); no automatic login. Duplicate accounts are never converted. |
| ACC-003 | POST /api/invitations/accept takes token plus the existing bearer session. Explicit matching Client acceptance returns 200; absent authentication returns 401; mismatched, inactive, pending or Engineer identity cannot accept. Shared Login returns to a fixed invitation route, never a user-supplied destination. |
| ACC-004 | Invitation inspection is not proof of membership. Acceptance, membership activation and optional new account insertion commit together. Acceptance, resend and revoke serialize on the invitation row. The database enforces unique recipient accounts and one membership per project/user. Accepted invitations cannot be resent or replayed. |
| ACC-005 | New Client email ownership is proved by possession of the still-valid secret delivered to that exact address plus explicit confirmation. No existing account's verification state is changed. Invitation proof does not issue access or refresh tokens. |
| ACC-006 | The Engineer workspace reads the persisted accepted status and active Client membership, role and join date; the overview excludes accepted invitations from pending counts. Clients remain restricted from Engineer operations and unrelated projects. |
| ACC-007 | New email links use a fragment so the browser does not send the token in the initial HTTP request. Previously mailed query links remain readable. Both forms are removed from history on capture. The secret remains only in tab memory during shared login; a full reload before acceptance requires reopening the email. Existing Client sign-in alone never accepts. |
| ACC-008 | Branded, responsive recipient page supports inspection, read-only email, password confirmation, explicit acceptance, wrong-account recovery and a truthful success state. No Step 08–11 feature is implied. |

**Source and data decisions.** Recipient routes: [invitation_acceptance.py](../backend/app/invitation_acceptance.py), mounted in [main.py](../backend/app/main.py). Request contracts: [auth.py](../backend/app/schemas/auth.py), [invitation.py](../backend/app/schemas/invitation.py). Lifecycle and delivery: [invitation_service.py](../backend/app/services/invitation_service.py), [email_service.py](../backend/app/services/email_service.py). No schema change: reused accepted_at, the membership timestamps, existing foreign keys and uniqueness constraints. No application migration or real invitation use required.

**UI integration.** [Recipient page](../src/app/invite/accept/page.tsx), [shared login return](../src/app/login/page.tsx), [Client landing notice](../src/app/page.tsx), [dashboard guard notice](../src/app/dashboard/dashboard-shell.tsx), [invitation manager](../src/app/dashboard/invitation-manager.tsx), [project progress](../src/app/dashboard/project-overview.tsx).

**Test inventory.** [API and persistence scenarios](../backend/tests/test_invitation_acceptance.py): valid inspection, override rejection, wrong role/account, simultaneous registrations with one successful commit, timestamps, replay, second project for an existing Client, denied uninvited access, expired/rotated/revoked/invalid links. [Two independent browser scenarios](../e2e/invitation-acceptance.spec.ts) use the [capture helper](../e2e/capture-helpers.ts) and [shared MIME parser](../backend/tests/verification_mime_parser.py). They exercise mailed invitations, explicit registration and existing-account consent, and refresh the owning Engineer's workspace. The [isolated runner](../scripts/Run-ArvesIsolatedRegression.ps1) now launches the fallback PostgreSQL controller independently of its output pipeline; existing-database startup is unchanged. Failure diagnostics copy only log files, not captured MIME.

**Execution notes (2026-12-11).** Both Step 07 browser scenarios executed successfully using actual captured invitation emails, including same-tab shared Login, explicit acceptance, refreshed Engineer member/invitation/progress states and the Client dashboard guard. Direct PostgreSQL/API tests also exercised inactive membership reactivation without a duplicate and inspection after project deletion. The first new browser run uncovered a shared-login selector ambiguity; the test now selects the current-password input. A subsequent combined run passed all 40 backend cases (69.76 s) and both Step 07 browser cases, but three existing browser scenarios timed out during signup/login navigation (13/16 Playwright passed). The [shared fixtures](../e2e/browser-fixtures.ts) and [workspace scenarios](../e2e/workspace-scenarios.spec.ts) now check the actual HTTP response before asserting navigation; neither the expected route nor the assertion timeout was weakened.

Operator commands from repository root (password entered at the existing hidden prompt):

~~~powershell
.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -WithBrowser
.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -BrowserOnly -BrowserGrep 'STEP07'
~~~

**Final isolated runtime result — December 11, 2026.** Executed the combined runner with -WithBrowser against disposable PostgreSQL. Backend: **40 passed in 62.90 s**. Playwright: **16 passed in 2.3 min**. Total: **56 passed, 0 failed, 0 skipped**; runner exit 0. All original 52 tests ran alongside the four new scenarios. SMTP capture and the verification-token diagnostic succeeded (length 64, stored hash match, HTTP 200). The API ran on 8009, SMTP on 8027 and frontend on 3010. No migration was introduced or applied to arves_db. ESLint, TypeScript (no emit), Python compilation, runner contract checks and git diff whitespace validation passed.

**Verdict:** Step 07 implemented and verified for the listed isolated runtime scenarios. This is not a production Gmail rerun or an exhaustive accessibility certification of the recipient form. A dedicated mobile/dark-mode recipient-page review and cross-browser testing were not executed. The historical Step 11 follow-ups remain open. No subsequent phase is implemented.
## Phase A Step 08 — Role-aware login and session routing

**Operator baseline (December 11, 2026):** the combined existing-database run completed with 40 backend passes in 62.86 seconds and 16 Playwright passes in 2.3 minutes: **56 passed, zero failures**. Both Step 07 recipient journeys passed. Step 07 is accepted for its implemented core scope; previously recorded comprehensive Step 11 items remain open.

| ID | Implemented contract | Verification source |
|---|---|---|
| ROUTE-001 | Shared login and password-authenticated Switch Profile map only backend identity roles: REQUIREMENTS_ENGINEER ? /dashboard; CLIENT ? /client/dashboard. No arbitrary return URL, form role or role from saved profiles. Unknown roles have no destination. | Shared login, role-routing and switch-profile; authenticated browser scenarios. |
| ROUTE-002 | Root, login and signup resolve the current session before displaying forms or routing. No session: root opens Get Started; protected routes require login. Existing rotating refresh and Remember Me policies remain authoritative. | Engineer root/public routes, invalid access-token recovery, Client root restoration and logout tests. |
| ROUTE-003 | Engineer shell and Client page withhold workspace content until identity is confirmed. GET /api/client/workspace is independently Client-only and returns only the authenticated identity. Existing Engineer and project authorization remains in force. | Authorization suite: anonymous 401, Engineer 403, Client 200; direct cross-role browser navigation. |
| ROUTE-004 | Shared Login returns to /invite/accept only for invitation flow with a tab-memory token. Login is not consent. Explicit acceptance remains separate; the success action leads to the Client workspace. | Extended existing-Client invitation scenario and original Step 07 API tests. |
| ROUTE-005 | Transitional Client page shows actual account name/email and sign out. No Client analytics, project workflows or Step 10 dashboard. | Browser sign-out, protected-route revisit and credentialed profile switch. |

**Changed implementation:** [routing and public session gate](../src/components/role-routing.tsx), [root](../src/app/page.tsx), [Login](../src/app/login/page.tsx), [Signup](../src/app/signup/page.tsx), [Engineer guard](../src/app/dashboard/dashboard-shell.tsx), [Client destination](../src/app/client/dashboard/page.tsx), [session API](../src/app/dashboard/api.ts), [account switching](../src/app/dashboard/switch-profile/page.tsx), [invitation return](../src/app/invite/accept/page.tsx), [Client API](../backend/app/main.py). No schema or account changes are needed.

**Test inventory:** [backend role boundary](../backend/tests/test_authorization_regressions.py), [Engineer session routing](../e2e/role-routing.spec.ts), [Client routing and explicit consent](../e2e/invitation-acceptance.spec.ts). The [runner](../scripts/Run-ArvesIsolatedRegression.ps1) uses the same loopback hostname for browser and API to exercise SameSite refresh cookies without relaxing cookie security. Deployed frontend and API must likewise support credentialed same-site cookies; mixing localhost and 127.0.0.1 does not establish that condition.

**Local loopback compatibility:** [API base resolver](../src/lib/api-base.ts) aligns only localhost/127.0.0.1 aliases with the browser hostname. Shared login, signup, switch-profile, invitation acceptance, dashboard API, [forgot password](../src/app/forgot-password/page.tsx), [reset password](../src/app/reset-password/page.tsx), [check email](../src/app/check-email/page.tsx) and [verify email](../src/app/verify-email/page.tsx) use it. Non-loopback destinations are unchanged.

**Runtime verdict:** Combined disposable-database run, 41 backend passed in 66.43 s and 17 Playwright passed in 2.7 min; **58 passed, 0 failed, 0 skipped**, exit 0. Application-generated email captured; 64-character verification token matched the persisted hash and inspection returned HTTP 200. ESLint, TypeScript and diff whitespace checks passed. Both roles restored from a refresh cookie without a usable access token; direct cross-role routes, explicit invitation consent, logout and reauthenticated Engineer-to-Client switching passed. This demonstrates cookie-based restoration within Chromium, not a physical browser restart, multi-tab rotation stress test or cross-browser certification. Unsupported-role handling was inspected, not exercised using an invalid persisted role. Earlier Step 11 items remain open.

Repeat: `.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -WithBrowser`. Targeted browser check: `.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -BrowserOnly -BrowserGrep 'STEP08|STEP07 Existing Client'`.

## Phase A Step 09 — Engineer Dashboard adaptation

**Operator Step 08 acceptance:** previous combined execution explicitly reported 41/41 backend in 62.47 s. Initial browser run: 16/17; Existing Client invitation dialog email locator failed intermittently, and a targeted rerun passed 1/1 without modification. Final combined execution reported 17/17 Playwright in 2.4 min and successful runner completion. Its pasted terminal output did **not** retain a backend summary line. Inventory: 58 tests. Step 08 accepted for core scope; keep the intermittent dialog timing issue and broader session/browser matrix in Step 11.

| ID | Functional audit classification | Evidence / limit |
|---|---|---|
| ENG-001 Overview | Existing: owner-scoped project/requirement aggregates and recipient-scoped notifications. | New live regression compares counts before creation, after creation and after deletion. Recent projects, requirement classifications and notification activity use persisted rows; no synthetic analytics added. |
| ENG-002 My Projects | Existing collection, search, filters, edit/delete confirmation, workspace-by-ID navigation. Defect: workspace Edit passed an ID the collection never used. | Resolve the edit target only against the owned list and use the existing dialog. Browser scenario selects completed status, filters and reopens the persisted project. Empty/loading/error branches inspected; no new collection creation control. |
| ENG-003 Creation | Existing form and project-only workflow. Defect: 201 was treated as success without checking SMTP submission state, and failure feedback was on an unopened tab. | Check delivery_status, retain the project, open Members for recovery, distinguish a recorded delivery failure from an uncertain creation response. Guard repeated in-flight submissions. Test uses a temporary 451 from the isolated SMTP receiver followed by a real resend, not mocked UI success. |
| ENG-004 Workspace | Existing owner, active members, joined dates, project metadata, tab scope, accepted status. Defects: first-page-only requirement count, fallback member count and misleading awaiting-acceptance text. | Shared paged retrieval, active member count and revised collaboration text. Baseline acceptance tests verify actual activation and subsequent owner reads; Step 09 checks pending invitation versus member KPIs. |
| ENG-005 Invitations | Existing owner-only creation, lifecycle, resend cooldown, revoke and token rotation. Expired pending rows were labeled pending in management. | Show effective expired label without changing database lifecycle or acceptance authority. API owns expiry enforcement. Isolated acceptance tests cover wrong identity, replay, revocation, expiry and duplicate membership protection. |
| ENG-006 Requirements | Existing shared form, project-scoped CRUD, supported search/filters. Defects: retrieval stopped at 100 and server-filtered empty results could claim no project requirements. | Follow all pages in stable creation/ID order and distinguish filtered-empty feedback. Workspace inherits ID; global page selects one owned project. A cross-project Requirements hub is outside Step 09. |
| ENG-007 Notifications/Profile | Existing recipient-owned list, unread/read/delete APIs; existing profile update, password change, verification, switching and logout. | New notification scenario checks persisted read/delete, unread KPI and another owner's rejection. Existing role/session regressions retained; complete Profile/browser state matrix not asserted. |
| ENG-008 Authorization/navigation | Existing two sidebar groups and six entries preserved. Role and membership checks remain server-side. | Role-routing, authorization, workspace and invitation suites retained. Client membership does not grant Engineer management rights. No newly required module, migration, AI or Step 10 interface. |

**Changed sources:** [project creation](../src/app/dashboard/projects/new/page.tsx), [form submit guard](../src/app/dashboard/project-form.tsx), [collection edit context](../src/app/dashboard/projects-workspace.tsx), [workspace feedback](../src/app/dashboard/projects/%5BprojectId%5D/page.tsx), [workspace summary](../src/app/dashboard/project-overview.tsx), [invitation list](../src/app/dashboard/invitation-manager.tsx), [requirements panel](../src/app/dashboard/requirements-panel.tsx), [paged requirement reader](../src/app/dashboard/project-requirements.ts), [stable backend ordering](../backend/app/services/requirement_service.py). Tests: [API/persistence](../backend/tests/test_project_workspace_regressions.py), [browser workflows](../e2e/engineer-closure.spec.ts), [test-only SMTP receiver](../backend/tests/_smtp_capture.py).

**Step 11 carry-forward:** original Step 05/06 deferred criteria; intermittent Existing Client dialog locator; comprehensive multi-tab/session, accessibility and cross-browser checks; explicit >100-row UI fixture and exhaustive loading/network-error states. Implemented branches without a dedicated runtime observation are not certified by the suite count.

**Execution evidence, December 12, 2026:** Combined disposable PostgreSQL/SMTP run: **43 backend passed in 66.88 s; 19 Playwright passed in 4.2 min; 62 passed, 0 failed, 0 skipped**, runner exit 0. No automatic retry was used to obtain either Step 09 browser result. An earlier in-progress run had started the capture service before the reject-once fixture was installed and observed accepted rather than failed delivery; a fresh isolated process exercised the actual 451, cooldown and successful resend on the original invitation and project IDs. Token hash matched and verification endpoint returned 200. Frontend ESLint, TypeScript and diff whitespace checks passed. Separately, four runtime [invitation response schema](../backend/app/schemas/invitation.py) cases verified expired/pending/accepted/revoked serialization without mutating source state. This focused schema check is not included in the 62 count.

**Decision:** Step 09 verified for the audited core scope. Ready to begin Step 10 development; no Step 10 work implemented. Keep the documented Step 11 coverage gaps open. Repeat the combined run with `.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -WithBrowser`; target the two new browser workflows with `.\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -BrowserOnly -BrowserGrep STEP09`.

## Phase A Step 10 — Client dashboard and authorized project workspace

**Step 09 operator confirmation, December 12, 2026:** 19/19 Playwright passed in 3.9 minutes, including both Step 09 scenarios and the invitation recipient journeys; isolated database identity, token integrity and successful runner completion confirmed. The pasted output did not include a backend summary. The separately recorded Codex baseline remains 43 backend + 19 browser = 62, with four additional serialization checks outside that count.

| ID | Implemented contract and acceptance criterion |
|---|---|
| CLD-001 | Shared backend identity and Client role guard; Overview and My Projects under WORKSPACE, Notifications and Profile under ACCOUNT. No Engineer management navigation. |
| CLD-002 | GET /api/client/summary returns joined projects, projects whose persisted status is active, own unread notifications, five recent accessible projects and five recent own notifications. No inferred activity. |
| CLD-003 | GET /api/client/projects lists active Client memberships only. Search name/description and filter supported statuses at /client/dashboard/projects. |
| CLD-004 | GET /api/client/projects/{id} checks the same membership on every request. Unavailable/unauthorized ID returns 404; Engineer role returns 403. Allowlist: project ID/name/description/status/dates, Engineer display name and membership creation date. No requirements, member roster, invitation or account secrets. |
| CLD-005 | /client/dashboard/projects/[projectId] shows authorized details; /client/dashboard/notifications, /profile and /switch-profile (under the Client dashboard) reuse the existing ownership-scoped services, panels and reauthentication flow. |
| CLD-006 | Explicit invitation acceptance remains the only onboarding activation. Verify persisted memberships through dashboard counts, collection, detail and removal of access after deactivation. |
| CLD-007 | Light/dark and responsive navigation, retry/empty states. Full keyboard, tablet and assistive technology matrix remains for Step 11. |

Source: backend/app/client_projects.py and router registration in backend/app/main.py; src/app/client/dashboard (layout, overview, resources, project collection/details, notifications, profile, switch-profile). No migration. Tests: backend/tests/test_authorization_regressions.py (summary/projection, notification isolation, deactivation); e2e/invitation-acceptance.spec.ts (two joined memberships, search, filters, workspace access, account controls and narrow viewport). No changes to Engineer navigation or production account/SMTP configuration.

**Executed evidence:** Final combined run before the project-card locator correction: 45/45 backend passed in 67.74 s; 19/20 browser passed in 6.2 min; no skips. The 19 include both existing invitation journeys. The new independent STEP10 scenario failed in project navigation; a diagnostic rerun identified duplicate href matches. The corrected test asserts the card's accessible Open project link and exact persisted project ID. Explicit status-label association also added. Final targeted isolated execution: 1/1 passed in 23.7 s, exit 0, SMTP capture and token integrity verified. The scenario verifies one joined membership, filter/search, authorized detail, denial of an unavailable UUID, Notifications, verified Profile, mobile overflow/theme toggle, and loss of visibility after deletion of its own synthetic fixture. Existing Client acceptance separately checks two joined projects. No assertion was satisfied by an automatic retry. Earlier overlapping development runs had timeouts during login/signup and a long combined browser journey; they are not the current results. No single post-correction 65/65 execution is claimed.

The invitation success copy in src/app/invite/accept/page.tsx now points to My Projects. ESLint and source-only TypeScript validation passed; ordinary tsc also includes incompatible generated Next route declarations from historical isolated dev directories. Full visual/accessibility matrix, offline recovery and exhaustive Client account-edit browser cases remain unverified. Repeat the combined run with .\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -WithBrowser, or use -UseExistingDatabase -BrowserOnly -BrowserGrep STEP10 for the focused scenario.

## Root Next.js migration verification (2026-12-12)

The active Next.js application was migrated from `frontend/` to the repository
root. Routes now live under `src/app/`, shared components under
`src/components/`, shared helpers under `src/lib/`, browser tests under `e2e/`,
and static assets under `public/`. The FastAPI boundary remains under
`backend/`; no API contract, migration, or backend entry point was changed.

Checks executed against the root application:

- `npm.cmd install --ignore-scripts` completed using the preserved lockfile.
- `npm.cmd run lint` passed.
- `npx.cmd tsc --noEmit` passed.
- `npm.cmd run build` passed and generated all 28 existing routes.
- `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Test-Run-ArvesIsolatedRegression.ps1` passed.
- Backend compile check passed.
- Backend `pytest -q`: 3 passed, 42 skipped. The skipped cases require the
  operator-managed PostgreSQL/SMTP integration environment and were not
  falsely reported as executed.
- `git diff --check` reported no whitespace errors; the existing CRLF warning
  for `backend/app/main.py` is line-ending normalization only.

The full isolated browser regression was not run in this migration because it
requires the secure operator database password. Use the documented root
command after supplying that password interactively.

## Collaboration synchronization

Active collaboration views now use a shared bounded polling/revalidation hook
with focus refresh, visibility pausing, exponential backoff, cancellation, and
no-overlap protection. It refreshes Client intake status, Engineer submission
management, clarification lists/details, project activity, notifications, and
role-specific unread counts. Dirty Client intake fields are not overwritten by
background responses; successful mutations still update local state immediately.

The implementation uses no new backend service, WebSocket, broker, or database
change. Polling is limited to active views (approximately 7–10 seconds), slows
after failures, pauses in hidden tabs, and refreshes when a tab regains focus.

Static verification after synchronization changes: ESLint, TypeScript,
Problems, and production build passed. Full two-browser cross-user verification
requires the existing isolated credentialed environment and remains unverified
in this turn.

## Phase B4 — Collaboration notifications and project activity

Extended the existing notification infrastructure with project-scoped links
for intake, review, and clarification events. Notification ownership remains
unchanged; links are derived from authorized project identifiers and route to
the appropriate Engineer or Client workspace.

Added a bounded `/api/projects/{project_id}/activity` endpoint backed by the
existing append-only B1 review events and B3 clarification events. Engineer
activity is limited to owned projects. Client activity is limited to their
active membership and own submitted intake/clarification events. No duplicate
activity table or general audit subsystem was introduced.

The Engineer and Client project workspaces now expose a responsive Activity
section with event filters, actors, timestamps, and truthful empty states.
Notification controls preserve unread counts, mark-read, mark-all, deletion,
loading, error, and empty behavior.

Verification:

- Backend import and compilation passed.
- Backend tests: 3 passed, 48 skipped locally; isolated credentials were not
  available for B4 integration execution.
- ESLint passed.
- TypeScript passed.
- Next production build passed with 28 routes.
- Playwright discovery reports 21 tests.
- Runner contract passed.
- Full credentialed browser/database execution remains unverified.

## Phase B3 — Engineer–Client Clarification and Responses

Implemented project-scoped clarification questions for submitted Client
intakes. Engineers can ask questions tied to an intake field, Clients can
respond, and Engineers can resolve or reopen questions with a required reason.
Questions use `OPEN → ANSWERED → RESOLVED`, with `RESOLVED → OPEN` reopening.
Every response is append-only and preserved.

Added `clarifications`, `clarification_responses`, and `clarification_events`
through migration `g4b5c6d7e8f9`. Events record real actor, timestamp, event
type, status transition, and reopen reason. Existing B1/B2 submissions and
review history remain unchanged.

Client and Engineer clarification views reuse the existing project workspace,
membership authorization, API client, notification service, and ARVES styling.
Clients cannot access another Client’s questions; Engineers must own the
project; drafts cannot receive clarifications.

Verification:

- Backend imports and compilation passed.
- Backend tests: 3 passed, 46 skipped locally; B3 integration tests are
  opt-in and require isolated API/database credentials.
- ESLint passed.
- TypeScript passed.
- Next production build passed with 28 routes.
- Playwright discovery reports 21 tests.
- Runner contract passed.
- Full credentialed browser/database execution remains unverified in this
  turn and must use the existing isolated regression command.

## Phase B1 — Client Requirements Intake

Implemented a project-scoped Client intake entity with a unique
`project_id`/`client_user_id` pair and lifecycle `DRAFT → SUBMITTED →
UNDER_REVIEW → REVIEWED`. Client drafts can be resumed and edited only while
draft; submission validates business problem, objectives, target users, and
expected features before locking content for review.

Client access requires an active accepted Client membership. Engineer review
requires ownership of the project. Cross-project, unjoined, role-reversed,
and Client review-status operations are rejected by backend authorization.

The Client project workspace now includes the Requirements Intake form. The
Engineer project workspace includes a Client Submissions tab with status
filtering, submission detail, and sequential review controls. Notifications
are created for the project owner on submission and for the Client on review
status changes, using the existing notification service.

Verification after B1 changes:

- Backend import and compilation passed.
- Backend tests: 3 passed, 46 skipped locally; the new intake regression class
  is opt-in and requires the isolated API/database environment.
- ESLint passed.
- TypeScript passed.
- Next production build passed with all 28 routes.
- Playwright discovery reports the existing 20-test inventory, including the
  extended Client workspace scenario covering intake submission and Engineer
  review.
- Runner contract passed.
- Full credentialed isolated browser/database execution remains unverified in
  this turn and must be run with the existing operator-managed command.

## Phase A Step 10 — Client visual consistency closure (2026-12-12)

The Client dashboard now uses a role-specific shell aligned with the approved
Engineer shell: ARVES branding/subtitle, responsive sidebar, active navigation
indicators, theme toggle, unread notification preview, account avatar/menu,
mobile navigation, and logout/account actions. Client navigation remains
limited to Overview, My Projects, Notifications, and Profile.

Client Overview now presents the existing `/api/client/workspace` and
`/api/client/summary` data in consistent KPI cards, quick actions, recent
authorized projects, and recent actual notifications. Client project cards and
the project detail view were visually upgraded without adding creation,
editing, deletion, invitation, private requirements, or Engineer controls.

The existing Step 10 browser scenario still discovers with the complete current
20-test Playwright inventory. Static verification after the UI changes passed:
ESLint, TypeScript, Problems, and the Next.js production build with all 28
routes. The operator-provided isolated browser result remains 20/20 passed;
this turn did not rerun the credentialed isolated workflow.
