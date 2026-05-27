# WeChat Export Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a first-party WeChat export module to `touch` that supports per-user QR login, account search, history sync, enhanced-data credentials, credit-charged export tasks, and stored export artifacts.

**Architecture:** Keep all user-facing UI inside the current Next.js app and place the module under `/activity/wechat-export/*` so it reuses the existing console-style account area. Reuse the fetch/parse/export logic from `/Users/aias/Work/github/wechat-article-exporter` by porting it into Node-safe local modules, then run exports through a DB-backed worker that uploads artifacts through the existing storage service and records expiry.

**Tech Stack:** Next.js 16 route handlers, React 19, Drizzle ORM, Better Auth, existing credit/settings/storage services, Node worker scripts via `tsx`, exporter-core libraries (`cheerio`, `exceljs`, `jszip`, `turndown`, plus any required DOCX helper)

---

### Task 1: Add persistence, settings, and pricing foundations

**Files:**
- Modify: `src/config/db/schema.ts`
- Modify: `src/config/db/schema.sqlite.ts`
- Modify: `src/config/db/schema.postgres.ts`
- Modify: `src/config/db/schema.mysql.ts`
- Modify: `src/shared/services/settings.ts`
- Create: `src/shared/models/wechat_user_session.ts`
- Create: `src/shared/models/wechat_bound_account.ts`
- Create: `src/shared/models/wechat_article.ts`
- Create: `src/shared/models/wechat_credentials.ts`
- Create: `src/shared/models/wechat_export_task.ts`
- Create: `src/shared/models/wechat_export_artifact.ts`
- Create: `src/shared/services/wechat/pricing.ts`
- Test: `tests/wechat-export-pricing.test.ts`

- [ ] Step 1: Write `tests/wechat-export-pricing.test.ts` covering default `7`-day retention, `1 CNY = 10 credits`, multi-format quote calculation, and minimum-task charge behavior.
- [ ] Step 2: Run `node --import tsx --test tests/wechat-export-pricing.test.ts` and confirm it fails because the WeChat pricing service does not exist yet.
- [ ] Step 3: Add the six new WeChat tables to all three schema files with indexes for `userId`, `status`, `fakeid`, `expiresAt`, and worker-lease lookups.
- [ ] Step 4: Re-export the new tables through `src/config/db/schema.ts` without changing the repository’s existing database-provider switch behavior.
- [ ] Step 5: Add model files for sessions, bound accounts, articles, credentials, export tasks, and artifacts with create/query/update helpers that follow the existing `src/shared/models/*.ts` style.
- [ ] Step 6: Add admin settings for WeChat export pricing and retention to `src/shared/services/settings.ts`: default retention days, base article cost, format costs, metadata surcharge, comment surcharge, and optional allowed retention days.
- [ ] Step 7: Reuse the existing `initial_credits_*` settings rather than creating a second onboarding-credit mechanism; document this directly in the pricing service comments.
- [ ] Step 8: Implement `src/shared/services/wechat/pricing.ts` so it reads settings, applies the approved formula, returns a stable quote object, and exposes helper functions for server routes and UI previews.
- [ ] Step 9: Run `node --import tsx --test tests/wechat-export-pricing.test.ts` and confirm all pricing tests pass.
- [ ] Step 10: Run `npx tsc --noEmit` and fix schema or type regressions before moving on.
- [ ] Step 11: Commit the foundation slice.

### Task 2: Port per-user session and enhanced-credential management

**Files:**
- Create: `src/shared/lib/wechat-crypto.ts`
- Create: `src/shared/services/wechat/gateway.ts`
- Create: `src/shared/services/wechat/session.ts`
- Create: `src/shared/services/wechat/credentials.ts`
- Create: `src/app/api/wechat-export/session/qrcode/route.ts`
- Create: `src/app/api/wechat-export/session/poll/route.ts`
- Create: `src/app/api/wechat-export/session/status/route.ts`
- Create: `src/app/api/wechat-export/session/logout/route.ts`
- Create: `src/app/api/wechat-export/credentials/route.ts`
- Test: `tests/wechat-export-session.test.ts`
- Test: `tests/wechat-export-credentials.test.ts`

- [ ] Step 1: Write `tests/wechat-export-session.test.ts` for cookie encryption/decryption, session ownership, and QR-login state transitions.
- [ ] Step 2: Write `tests/wechat-export-credentials.test.ts` for credential encryption, `userId + fakeid` isolation, and rejection of malformed payloads.
- [ ] Step 3: Run `node --import tsx --test tests/wechat-export-session.test.ts tests/wechat-export-credentials.test.ts` and verify both test files fail for missing modules.
- [ ] Step 4: Port the exporter’s WeChat request semantics from `/Users/aias/Work/github/wechat-article-exporter/server/utils/proxy-request.ts` into `src/shared/services/wechat/gateway.ts`, but remove all global cookie-store assumptions and require a caller-provided session record.
- [ ] Step 5: Implement `src/shared/lib/wechat-crypto.ts` for authenticated encryption of cookies and enhanced credentials using a server-side secret.
- [ ] Step 6: Implement `src/shared/services/wechat/session.ts` to create QR sessions, poll login status, persist the extracted token/cookies to `wechat_user_session`, validate stored sessions, and revoke them on logout.
- [ ] Step 7: Implement `src/shared/services/wechat/credentials.ts` to upsert encrypted credentials per `userId + fakeid`, validate shape, and expose “is enhanced data available?” checks.
- [ ] Step 8: Add the session and credentials route handlers under `/api/wechat-export/*`, always reading the current user through the existing auth path and rejecting cross-user access.
- [ ] Step 9: Run `node --import tsx --test tests/wechat-export-session.test.ts tests/wechat-export-credentials.test.ts` and confirm they pass.
- [ ] Step 10: Run `npx tsc --noEmit` and fix any route-handler or auth typing issues.
- [ ] Step 11: Commit the session and credential slice.

### Task 3: Add account search, article sync, quote, and task-creation APIs

**Files:**
- Create: `src/shared/services/wechat/accounts.ts`
- Create: `src/shared/services/wechat/articles.ts`
- Create: `src/shared/services/wechat/tasks.ts`
- Create: `src/app/api/wechat-export/accounts/search/route.ts`
- Create: `src/app/api/wechat-export/accounts/bind/route.ts`
- Create: `src/app/api/wechat-export/accounts/sync/route.ts`
- Create: `src/app/api/wechat-export/articles/route.ts`
- Create: `src/app/api/wechat-export/tasks/quote/route.ts`
- Create: `src/app/api/wechat-export/tasks/route.ts`
- Create: `src/app/api/wechat-export/tasks/[id]/route.ts`
- Test: `tests/wechat-export-task-create.test.ts`
- Test: `tests/wechat-export-article-ownership.test.ts`

- [ ] Step 1: Write `tests/wechat-export-task-create.test.ts` to cover task quote persistence, credit consumption on create, and rollback on early validation failure.
- [ ] Step 2: Write `tests/wechat-export-article-ownership.test.ts` to cover “selected article IDs must belong to the current user” and “enhanced-data exports require credentials”.
- [ ] Step 3: Run `node --import tsx --test tests/wechat-export-task-create.test.ts tests/wechat-export-article-ownership.test.ts` and confirm failures.
- [ ] Step 4: Port the exporter’s account-search and article-list request shapes from `/Users/aias/Work/github/wechat-article-exporter/apis/index.ts` into server-side account/article services that read from the current user’s WeChat session.
- [ ] Step 5: Implement bound-account search/bind/sync helpers that normalize WeChat responses into `wechat_bound_account` and `wechat_article`.
- [ ] Step 6: Implement paginated article listing with filter inputs that match the planned UI: account, title, author, date range, original flag, and pay-subscribe flag.
- [ ] Step 7: Implement task quote and task-create helpers in `src/shared/services/wechat/tasks.ts`, consuming credits with the same transaction pattern already used by `src/shared/models/ai_task.ts`.
- [ ] Step 8: Add route handlers for account search, binding, syncing, article listing, quote preview, task creation, and task detail/status reads.
- [ ] Step 9: Run `node --import tsx --test tests/wechat-export-task-create.test.ts tests/wechat-export-article-ownership.test.ts` and confirm they pass.
- [ ] Step 10: Run `npx tsc --noEmit` and `pnpm lint --quiet` before leaving the API slice.
- [ ] Step 11: Commit the search/sync/task-creation slice.

### Task 4: Build the export runtime, worker, artifact upload, and cleanup lane

**Files:**
- Modify: `package.json`
- Create: `src/extensions/wechat-exporter-core/html.ts`
- Create: `src/extensions/wechat-exporter-core/renderer.ts`
- Create: `src/extensions/wechat-exporter-core/comment.ts`
- Create: `src/extensions/wechat-exporter-core/downloader.ts`
- Create: `src/extensions/wechat-exporter-core/exporter.ts`
- Create: `src/shared/services/wechat/artifacts.ts`
- Create: `src/shared/services/wechat/export-runner.ts`
- Create: `src/shared/services/wechat/worker.ts`
- Create: `scripts/wechat-export-worker.ts`
- Create: `scripts/wechat-export-cleanup.ts`
- Create: `src/app/api/wechat-export/artifacts/[id]/download/route.ts`
- Create: `tests/fixtures/wechat-export/article.html`
- Create: `tests/fixtures/wechat-export/comment.json`
- Create: `tests/fixtures/wechat-export/metadata.json`
- Test: `tests/wechat-export-worker.test.ts`
- Test: `tests/wechat-export-formats.test.ts`

- [ ] Step 1: Write `tests/wechat-export-formats.test.ts` to lock output expectations for `html`, `json`, `excel`, `txt`, `markdown`, and `docx` using local fixture inputs.
- [ ] Step 2: Write `tests/wechat-export-worker.test.ts` to cover queue claiming, lease renewal, artifact upload bookkeeping, and credit rollback when no artifact is produced.
- [ ] Step 3: Run `node --import tsx --test tests/wechat-export-formats.test.ts tests/wechat-export-worker.test.ts` and confirm failures for missing runtime modules.
- [ ] Step 4: Add the exporter-core dependencies to `package.json` and install only the packages needed for the approved formats.
- [ ] Step 5: Port the reusable parser/renderer/comment/export code from the exporter repository into `src/extensions/wechat-exporter-core/*`, removing all browser-only state, IndexedDB access, and `FileSystemDirectoryHandle` writes.
- [ ] Step 6: Implement `src/shared/services/wechat/export-runner.ts` to create a per-task temp workspace, download article HTML/assets/comments/metadata, generate all requested output formats, and return a manifest of local files.
- [ ] Step 7: Implement `src/shared/services/wechat/artifacts.ts` to upload generated files through `src/shared/services/storage.ts`, create `wechat_export_artifact` rows, and set `expiresAt` using the task’s retention days.
- [ ] Step 8: Implement `src/shared/services/wechat/worker.ts` with DB-backed claim/lease/finalize helpers and wire it to `scripts/wechat-export-worker.ts`.
- [ ] Step 9: Implement `scripts/wechat-export-cleanup.ts` to delete expired storage objects and mark artifacts deleted without touching live tasks.
- [ ] Step 10: Add the artifact download route that verifies ownership and either streams or redirects to the stored file URL.
- [ ] Step 11: Run `node --import tsx --test tests/wechat-export-formats.test.ts tests/wechat-export-worker.test.ts` and confirm the runtime passes against fixtures.
- [ ] Step 12: Run `npx tsc --noEmit`, `pnpm lint --quiet`, and a manual worker dry-run command against a seeded queued task.
- [ ] Step 13: Commit the runtime and worker slice.

### Task 5: Build the `/activity/wechat-export/*` UI and run end-to-end verification

**Files:**
- Modify: `src/config/locale/index.ts`
- Modify: `src/config/locale/messages/en/activity/sidebar.json`
- Modify: `src/config/locale/messages/zh/activity/sidebar.json`
- Create: `src/config/locale/messages/en/activity/wechat-export.json`
- Create: `src/config/locale/messages/zh/activity/wechat-export.json`
- Create: `src/app/[locale]/(landing)/activity/wechat-export/layout.tsx`
- Create: `src/app/[locale]/(landing)/activity/wechat-export/page.tsx`
- Create: `src/app/[locale]/(landing)/activity/wechat-export/session/page.tsx`
- Create: `src/app/[locale]/(landing)/activity/wechat-export/accounts/page.tsx`
- Create: `src/app/[locale]/(landing)/activity/wechat-export/articles/page.tsx`
- Create: `src/app/[locale]/(landing)/activity/wechat-export/tasks/page.tsx`
- Create: `src/shared/blocks/wechat-export/session-panel.tsx`
- Create: `src/shared/blocks/wechat-export/account-search.tsx`
- Create: `src/shared/blocks/wechat-export/article-table.tsx`
- Create: `src/shared/blocks/wechat-export/credential-form.tsx`
- Create: `src/shared/blocks/wechat-export/export-task-dialog.tsx`
- Create: `src/shared/blocks/wechat-export/task-table.tsx`
- Test: `tests/wechat-export-page-contract.test.ts`

- [ ] Step 1: Write `tests/wechat-export-page-contract.test.ts` to lock the server-page contract for session, accounts, articles, and tasks pages: auth required, translation namespace present, and expected data loader shape.
- [ ] Step 2: Run `node --import tsx --test tests/wechat-export-page-contract.test.ts` and confirm failure before the pages exist.
- [ ] Step 3: Add the new locale namespace to `src/config/locale/index.ts` and create the English and Chinese strings for module nav, page titles, filters, task statuses, quote labels, and credential guidance.
- [ ] Step 4: Add a single “WeChat Export” entry to `activity/sidebar.json`, linking to `/activity/wechat-export`, then build a nested layout under `activity/wechat-export/layout.tsx` with the four internal tabs.
- [ ] Step 5: Build the session page with QR login status, poll/retry/logout actions, and enhanced-credential instructions.
- [ ] Step 6: Build the accounts page with search, bind, and sync actions that call the new API routes.
- [ ] Step 7: Build the articles page with filters, bulk selection, quote preview, retention display, and export-task submission dialog.
- [ ] Step 8: Build the tasks page with task status, cost, retention expiry, artifact download actions, and failure visibility.
- [ ] Step 9: Run `node --import tsx --test tests/wechat-export-page-contract.test.ts` and confirm the page contract passes.
- [ ] Step 10: Run `npx tsc --noEmit`, `pnpm lint --quiet`, and `pnpm build`.
- [ ] Step 11: Manually verify the full flow: sign in, QR login, bind account, sync history, import credentials, create task, run worker, download artifact, and confirm a second user cannot access the first user’s task or file.
- [ ] Step 12: Commit the UI and end-to-end verification slice.

