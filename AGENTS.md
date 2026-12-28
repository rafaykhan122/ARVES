<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Approved ARVES workspace navigation

Preserve this Engineer sidebar structure and order unless the user explicitly approves a change:

- WORKSPACE: Overview, My Projects, Create New Project, Requirements.
- ACCOUNT: Notifications, Profile.

Create New Project is approved navigation, not redundant navigation. Keep it connected to the same project-creation workflow used by the Projects page.

## Isolated acceptance testing

Follow [Windows isolated regression](CONTRIBUTING.md#windows-isolated-regression) for prerequisites, commands and the operator-managed database restrictions. From the repository root, the default backend-only command is:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Run-ArvesIsolatedRegression.ps1
```

Use disposable mode by default. Never target production, `arves_db` or application ports 3000/8000. Only authorized operators may use `-UseExistingDatabase` with the dedicated loopback test database and restricted owner. Both modes apply migrations to the verified test target. Existing test data can change; the runner does not drop the operator-managed database. Use hidden password input only. Do not place credentials in arguments, logs, chat or version control.

The runner provides isolated API, database and SMTP capture settings. Add `-WithBrowser` only when browser acceptance is in scope. It starts a separate frontend, discovers tests under `e2e/` and uses a list reporter with screenshots, traces and video off. Browser output is temporary, not a persistent HTML report. Report actual results, skipped checks and sanitized failures. Never bypass isolation guards or manually remove resources after a failed safety check.
