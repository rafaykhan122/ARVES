# Audit evidence

These [reports and screenshots](runs/) record past verification, not current acceptance or instructions to run commands. Use the [requirements register](../requirements-register.md) for the scope of each verdict and the [contribution guide](../../CONTRIBUTING.md#windows-isolated-regression) for current testing procedures.

## Reading historical paths

The web application now runs from the repository root. Older `frontend/app/` references generally correspond to [src/app](../../src/app/); shared code may have moved to [components](../../src/components/) or [lib](../../src/lib/). The [backend](../../backend/) remains separate. See the [migration map](../architecture/structure-migration-map.md) for exceptions. Older screenshot references may use `audit/` rather than the current runs directory.

## Evidence index

- Authentication: [login](runs/login-module/report.md), [signup](runs/signup-final/report.md), [password recovery](runs/forgot-password-final/report.md), [follow-up corrections](runs/forgot-password-final-correction/report.md) and [reset](runs/reset-password-final/report.md).
- Workspace: [Phase 10 checklist](runs/phase10-checklist.md) and [Phase 10.1 visual review](runs/phase10.1-report.md). A checklist is not a pass record.
- [Post-migration](runs/post-migration-20261212/README.md) and [cleanup](runs/complete-cleanup-20261212/README.md) notes describe historical HTML reports and run-result JSON. Those artifacts are not in the current tracked archive. Do not infer a current result from their absence or from an old filename.
- The recovery correction image named `mobile-confirmation.png` and the earlier `network-failure.png` have identical content in this snapshot. Treat them as one artifact, not independent proof of two states.

## Privacy and retention

The existing screenshots have **not** been individually verified for privacy in this documentation review. Historical statements about redaction describe their own runs only. Review before redistribution.

Use synthetic fixtures. Inspect screenshots, browser chrome, account menus, URLs and metadata before sharing. Remove identifying details, credentials, tokens, email content and private documents. Keep raw captures, traces, logs, backups and generated reports out of Git. If sensitive material is suspected, stop sharing it and notify the repository owner privately.

Retain only approved, sanitized milestone evidence with a date, revision, scenario and limitations. Preserve dated reports; add a new correction or index note rather than rewriting the original result.
