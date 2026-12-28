# Contributing to ARVES

Start with the [development setup](README.md). Use the [architecture guide](docs/architecture/project-structure.md) for code placement and the [requirements register](docs/requirements-register.md) for scope. Coordinate overlapping work before editing.

## Choose the base and branch

`main` is the stable release branch. `develop` is the integration branch. Create short-lived task branches from current `origin/develop`, not from an old feature branch or a draft PR unless a dependency has been agreed.

| Branch prefix | Use | Typical commit type |
| --- | --- | --- |
| `feature/` | New user behavior | `feat` |
| `fix/` | Defect correction | `fix` |
| `perf/` | Performance improvements | `perf` |
| `refactor/` | Structural changes without intended behavior changes | `refactor` |
| `test/` | Regression coverage | `test` |
| `chore/` | Maintenance or configuration | `chore` |
| `docs/` | Documentation | `docs` |

Use a lowercase, hyphenated task name. The following examples use a hypothetical documentation branch. Inspect your checkout first:

```powershell
git status --short --branch
git worktree list
git branch -avv
git config --get user.name
git config --get user.email
git fetch --no-prune origin
git rev-parse origin/develop
```

Check the configured author locally; do not post personal contact details in PRs. If work is pending, keep it intact. Use another clean checkout or a dedicated worktree rather than overwriting it. Check for an existing local or published task branch, including other contributors' work. If one exists, coordinate continuation instead of recreating it.

In a clean checkout with no existing task branch:

```powershell
git switch --no-track -c docs/setup-notes origin/develop
```

This starts at the fetched tip without changing local `develop`. To refresh local `develop` separately, use `git merge --ff-only origin/develop` **only while on a clean local develop branch**. Stop on divergence. Never reset a shared branch to make it match.

## Make a reviewable commit

Use `type(scope): imperative summary`. Choose a scope readers can locate, such as `auth`, `projects`, `intake`, `activity` or `testing`. Explain why in the body when the decision is not obvious.

- `feat(requirements): open the creation dialog from dashboard quick actions`
- `fix(activity): show newest events first without changing API order`
- `perf(projects): coalesce concurrent workspace refreshes`
- `refactor(ui): share the page heading style across panels`
- `test(auth): cover configured request origins`
- `chore(dev): bind the development server to loopback`
- `docs(setup): explain local email configuration`

A commit should implement one understandable change. Include necessary imports, callers and regression coverage together. Do not separate a guard from the routes that depend on it. Split unrelated formatting or dependency changes; never split work to meet a commit count. Review new files separately because ordinary diffs omit untracked content.

```powershell
git status --short
git diff --stat
git diff
git diff --check
git add -p -- README.md
git diff --cached --stat
git diff --cached
git diff --cached --check
```

Use explicit paths for whole files, for example `git add -- README.md`. Inspect the staged result again after edits. Do not commit local environments, credentials, uploaded files, database exports, personal data, unredacted evidence or generated output.

### Authorship and supplied work

Use your own verified Git identity. Preserve existing commits and known original authorship. Do not recreate a merged change under another name. Git author and committer fields describe recorded identities, not proof of every implementation role. Label owner-reported identity mappings as such and leave uncertain provenance unverified.

For supplied patches, confirm the source, checksum, agreed base and application order. Check each patch before applying it; stop on mismatches or rejects. In the PR, distinguish the supplied implementation from your own modifications, review and validation. Credit genuine co-authors with their agreement. Review alone is not original implementation. Disclose AI assistance and human verification as required by the academic project. There are no contribution quotas.

## Validate the change

These are **team practices**, not required GitHub CI checks. Report what actually ran, the outcome and any skipped or deferred checks.

- **Documentation:** inspect links, paths, examples, formatting, staged scope and sensitive content.
- **Frontend:** use the [basic checks](README.md#basic-checks) as relevant. Focus lint on the changed paths, for example `npx.cmd --no-install eslint src/app/dashboard/page.tsx`. Run the relevant regression scenarios available on your branch.
- **Backend:** run applicable offline checks and use the isolated workflow for integration tests. A direct pytest invocation can skip suites if their isolated services and environment variables are missing.
- **Cross-cutting changes:** check both affected layers. A passing patch check is not functional validation.

### Windows isolated regression

Use the [runner](scripts/Run-ArvesIsolatedRegression.ps1) from the repository root after installing development dependencies. It expects the backend virtual environment, local backend configuration and PostgreSQL 17 tools under `C:\Program Files\PostgreSQL\17\bin`. Never point the runner at production. It reads the configured application connection for isolation checks and maintenance preflight; use only a local development environment.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Run-ArvesIsolatedRegression.ps1
```

The default mode creates an owned disposable database using an eligible restricted owner or starts a temporary loopback cluster when appropriate. It verifies the target before migrations, captures SMTP locally and runs the backend suites. It allocates separate service ports, not 3000 or 8000. Never target `arves_db`. The runner manages its own processes and temporary resources; stop and report a failed guard or cleanup instead of manually dropping a database.

**Dedicated mode is for an authorized operator only.** It requires a pre-created, separate `arves_test_*` database on loopback with the restricted owner. The runner applies migrations and tests can mutate data. The existing database is not disposable and is not dropped. For the designated target only:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Run-ArvesIsolatedRegression.ps1 -UseExistingDatabase -TestDatabaseName arves_test_regression -TestDatabaseUser arves_test_runner -TestDatabaseHost 127.0.0.1 -TestDatabasePort 5432
```

Use the hidden password prompt when requested. Never supply passwords in commands, chat, screenshots or logs. The [safety checks](scripts/ArvesRegressionSafety.ps1) are not optional. Dedicated maintenance and repair tools are not onboarding steps.

**Browser acceptance is separate.** When authorized, install Chromium in the same PowerShell environment used for the run, then append `-WithBrowser` to the appropriate runner command:

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = '0'
npm.cmd exec -- playwright install chromium
```

The runner uses an isolated frontend, supplies the test URLs and discovers scenarios under [e2e](e2e/). It overrides the [ordinary Playwright configuration](playwright.config.ts): list output, no screenshots, traces or video, and temporary browser results cleaned up by the runner. Do not expect a persistent HTML report. Refer only to sanitized failure diagnostics when available.

## Publish and review

After reviewing the staged diff and appropriate checks, an example publication is:

```powershell
git commit -m "docs(setup): explain local email configuration"
git push --set-upstream origin docs/setup-notes
```

Open a PR targeting `develop` using the [PR template](.github/PULL_REQUEST_TEMPLATE.md). Use draft status while work is incomplete. State dependencies, test results, known limitations and provenance. Request a teammate who did not author the PR.

### GitHub enforcement

The [main ruleset](https://github.com/rafaykhan122/ARVES/rules/30739130) and [develop ruleset](https://github.com/rafaykhan122/ARVES/rules/30739292) require PRs, one approving review, dismissal of stale approvals after new commits, resolution of review conversations, and **merge commits only**. The additional approval rule for unattributed changes is enabled. Deletion and force pushes are blocked. No required CI status checks are configured. Do not treat a green local check as approval.

### Conflicts, release and retirement

Fetch the latest base and coordinate with the authors of overlapping work. On a clean task branch, integrate the updated base without rewriting published history. Resolve by responsibility, not by replacing whole mixed-purpose files. If intent is unclear, stop and ask. Recheck affected behavior, explain the resolution and obtain fresh approval. Never force-push to resolve a conflict.

After integration and release validation, open a separate reviewed PR from `develop` to `main`. Record the tested revision and outstanding limitations. Use a merge commit to retain original commit IDs.

Before retiring a task branch, verify the merged PR, the exact published tip and its ancestry in the intended permanent branch. Check every worktree, upstream, open PR and dependent task. Confirm with contributors that no unpublished work depends on it. Preserve recovery evidence and obtain authorization. Stop if the tip changes or work remains; never retire a permanent branch.
