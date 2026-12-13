# ARVES Phase 10 Audit Checklist

| Area | Evidence to collect | Status |
|---|---|---|
| Repository/environment | Routes, config, Git state, Phase 9 files | Verified |
| Authentication | Live API lifecycle, cookies, CSRF/CORS, recovery, rate limits | Verified in Phase 9 live audit |
| Route rendering | Every App Router route, navigation, loading/error/empty states | Verified for all discovered routes |
| Dashboard shell | Sidebar, mobile nav, menus, theme, logout | Verified desktop/mobile |
| Dashboard data | Summary API and populated/empty states | Verified with isolated account |
| Projects | Create, validation, persistence, populated listing | Partially verified; edit/delete not browser-exercised |
| Requirements | Create, filters, project association, stats | Partially verified; multi-project/stale-response cases pending |
| Notifications | Generated activity, unread badge, populated page | Partially verified; full read/delete lifecycle pending |
| Profile/accounts | Profile, change password, switching, isolation | API isolation verified; browser switching pending |
| Responsive/theme | 320px mobile plus desktop light/dark | Verified representative states |
| Accessibility | Semantic labels, keyboard controls, focus-visible styles | Partially verified; no full WCAG audit claimed |
| Performance/resilience | Request patterns, failures, production build behavior | Partially verified; no Lighthouse score claimed |
| Database/deployment | Alembic, schema, env examples, documentation | Verified; `alembic check` clean |
| Final validation | Lint, TypeScript, build, Python, tests, diff check | Verified |
| Screenshots | Non-sensitive desktop/mobile/light/dark evidence | Captured in this directory |
