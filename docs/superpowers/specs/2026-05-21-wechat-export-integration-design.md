# WeChat Export Integration Design

## Goal

Integrate the core capabilities from `/Users/aias/Work/github/wechat-article-exporter` into the current `touch` product as a first-party module that uses the existing Next.js UI, auth, credit, task, and storage systems.

The first phase must support:

- QR-code login to WeChat Official Account backend
- account search
- historical article sync and filtering
- bulk export
- comments, comment replies, read count, like/share metadata
- export artifacts stored in platform storage for repeat download

## Approved Constraints

- Reuse the exporter's fetching, parsing, and export logic first, then refactor selectively.
- Keep UI in the current repository and do not embed the Nuxt frontend.
- Use a per-user isolation model: each user owns their login session, credentials, tasks, and files.
- Charge credits when an export task is created.
- Pricing depends on article count, export format, and whether comments or metadata are included.
- Keep login bindings long-lived.
- Default exported-file retention is `7` days, with `30` days available as a later configurable option.
- Ship on Node runtime first and leave clear boundaries for later Edge adaptation.
- Phase 1 export formats: `html`, `json`, `excel`, `txt`, `markdown`, `docx`.
- `pdf` is explicitly out of scope for phase 1.
- It is acceptable to add exporter-core dependencies required for the approved formats.

## Non-Goals

- No Nuxt page embedding or iframe bridge.
- No Cloudflare-first or Edge-first implementation in phase 1.
- No anonymous or public export flow.
- No shared session pool across users.
- No attempt to normalize the entire exporter codebase before the feature ships.

## Product Shape

Phase 1 should ship as an authenticated tool surface inside the current app with four primary pages:

- `wechat-export/session`: QR login status, re-login, logout, credentials guidance
- `wechat-export/accounts`: account search, bind account, sync history
- `wechat-export/articles`: article list, filters, bulk selection, export configuration
- `wechat-export/tasks`: task history, progress, artifact downloads, expiry visibility

The user-facing flow is:

1. Sign in to `touch`
2. Bind a WeChat backend login session by scanning a QR code
3. Search and bind target public accounts
4. Sync historical articles into platform-managed storage
5. Provide enhanced-data credentials for accounts that need comments and read metrics
6. Select articles and create an export task
7. Credits are quoted, consumed, and tied to the task
8. A Node worker executes the task, uploads artifacts to object storage, and records expiry
9. The user returns to task history to download artifacts until they expire

## Architecture

### UI Layer

The UI remains in the current Next.js app and reuses the existing authenticated page and dashboard patterns. The exporter's Vue/Nuxt UI is not migrated.

### Service Layer

The integration should introduce a dedicated WeChat export domain in the current repository:

- `wechat-session-service`: manage per-user QR login state, token extraction, cookie persistence, logout
- `wechat-gateway-service`: proxy WeChat backend requests and normalize exporter request logic
- `wechat-account-service`: search accounts, bind accounts, sync article history
- `wechat-credential-service`: store and validate enhanced-data credentials per user and target account
- `wechat-export-pricing-service`: quote task cost before creation
- `wechat-export-task-service`: create, claim, run, retry, and finalize export tasks
- `wechat-export-artifact-service`: upload artifacts through the existing storage manager and record expiry

### Runtime Model

Phase 1 should not run long exports inside the Next.js request lifecycle.

Use a database-backed task queue with a dedicated Node worker process in the same repository:

- the web app creates tasks and reads status
- a worker script polls queued tasks, claims them with a lease, runs the export, and writes progress
- a second lightweight cleanup loop removes expired artifacts from object storage

This keeps phase 1 compatible with current Node deployment while avoiding a Redis or external queue dependency.

## Data Model

Phase 1 should add the following first-class tables instead of overloading `ai_task`.

### `wechat_user_session`

Stores the current user's WeChat backend login state.

- `id`
- `userId`
- `status`
- `token`
- `cookiesEncrypted`
- `cookieVersion`
- `loginAccountName`
- `lastValidatedAt`
- `expiresAt`
- `createdAt`
- `updatedAt`

Notes:

- The raw WeChat cookie payload must stay server-side only.
- Encryption should use a server secret, not browser storage.

### `wechat_bound_account`

Stores accounts the user has searched, bound, or synced.

- `id`
- `userId`
- `fakeid`
- `nickname`
- `alias`
- `avatar`
- `description`
- `isActive`
- `lastSyncedAt`
- `createdAt`
- `updatedAt`

Unique key: `userId + fakeid`

### `wechat_article`

Stores synced article metadata for browsing, filtering, and task input.

- `id`
- `userId`
- `fakeid`
- `title`
- `author`
- `link`
- `cover`
- `digest`
- `publishAt`
- `isOriginal`
- `isPaySubscribe`
- `articleStatus`
- `metadataJson`
- `createdAt`
- `updatedAt`

Unique key: `userId + link`

### `wechat_credentials`

Stores the credentials needed for comments and read metrics.

- `id`
- `userId`
- `fakeid`
- `credentialsEncrypted`
- `status`
- `source`
- `capturedAt`
- `lastValidatedAt`
- `createdAt`
- `updatedAt`

Notes:

- Store the full credential payload as encrypted JSON to preserve upstream flexibility.
- Phase 1 can accept manual paste or file import of the exporter-compatible credential payload.

### `wechat_export_task`

Stores export jobs and their billing state.

- `id`
- `userId`
- `status`
- `taskType`
- `selectedArticleCount`
- `successfulArticleCount`
- `failedArticleCount`
- `formatsJson`
- `includeComments`
- `includeMetadata`
- `payloadJson`
- `resultManifestJson`
- `errorMessage`
- `workerLeaseUntil`
- `costCredits`
- `creditId`
- `retentionDays`
- `expiresAt`
- `createdAt`
- `updatedAt`

Suggested statuses:

- `queued`
- `running`
- `uploading`
- `completed`
- `completed_with_errors`
- `failed`
- `cancelled`

### `wechat_export_artifact`

Stores downloadable export outputs.

- `id`
- `taskId`
- `userId`
- `format`
- `storageProvider`
- `storageKey`
- `downloadUrl`
- `fileName`
- `fileSize`
- `checksum`
- `expiresAt`
- `deletedAt`
- `createdAt`
- `updatedAt`

## Integration Boundary With `wechat-article-exporter`

The current repository should reuse logic from these exporter areas first:

- WeChat proxy/request flow from `server/utils/proxy-request.ts`
- article and metadata download orchestration from `utils/download/Downloader.ts`
- format conversion and packaging from `utils/download/Exporter.ts`
- account/article request shapes from `apis/index.ts`

The following browser-only parts should not be carried over directly:

- Dexie and IndexedDB caches
- `localStorage`-based credentials/session storage
- `FileSystemDirectoryHandle`
- Nuxt pages, composables, and dashboard UI

Phase 1 must wrap the exporter core behind server-safe adapters:

- replace browser caches with database rows and temporary worker files
- replace local file writes with `os.tmpdir()` workspaces plus storage upload
- replace local credentials/session state with encrypted server persistence

## Task Flow

### Session Flow

1. User requests a QR code
2. Server starts a WeChat login handshake
3. Polling confirms login and extracts the backend token and cookies
4. Session metadata is persisted under the current user only

### Article Sync Flow

1. User searches accounts through the server proxy
2. User binds one or more target accounts
3. Sync endpoint pulls article lists page by page and writes normalized rows into `wechat_article`
4. Filters operate on the synced article table plus incremental refresh

### Enhanced Data Flow

1. User imports or pastes credentials for a target account
2. Server stores them encrypted and validates shape
3. Task creation rejects comment or metadata exports when required credentials are missing or invalid

### Export Flow

1. User selects article rows and export options
2. Client requests a quote from the pricing service
3. Server validates session, credentials, and article ownership
4. Credits are consumed inside the task creation transaction
5. Worker claims the task and downloads content, metadata, comments, and assets
6. Worker generates each requested output format
7. Worker uploads artifacts through the existing storage service
8. Task is finalized with status, manifest, artifact rows, and expiry timestamps

## Pricing Model

Phase 1 pricing should be configurable and computed at task creation time.

The model should support these inputs:

- base cost per article
- format add-on or multiplier
- comment export surcharge
- read-metric surcharge

Recommended default credit-pack rule:

- author product credits against a CNY baseline
- default ratio: `1 CNY = 10 credits`
- non-CNY storefront products should still store an explicit `creditsAmount`; do not rely on live FX conversion at checkout time
- reuse the existing new-user gift-credit mechanism already present in the repository:
  - `src/shared/services/settings.ts` provides `initial_credits_enabled`, `initial_credits_amount`, `initial_credits_valid_days`, and `initial_credits_description`
  - `src/core/auth/config.ts` already calls `grantCreditsForNewUser`
  - phase 1 does not need a second onboarding-credit system for WeChat export

Recommended default task quote formula:

- `quoteCredits = max(10, ceil(articleCount * perArticleCost))`
- `perArticleCost = 1 + formatCost + metadataCost + commentCost`
- `formatCost` is the sum of selected format add-ons per article:
  - `txt = 0`
  - `json = 0.5`
  - `markdown = 1`
  - `excel = 1`
  - `html = 2`
  - `docx = 2`
- `metadataCost = 1` when read count / like / share metadata is enabled, otherwise `0`
- `commentCost = 2` when comments and replies are enabled, otherwise `0`

Worked examples:

- `20` articles, `markdown`, no metadata, no comments:
  - `max(10, ceil(20 * (1 + 1))) = 40`
- `20` articles, `html`, metadata, comments:
  - `max(10, ceil(20 * (1 + 2 + 1 + 2))) = 120`
- `50` articles, `json + excel`, metadata, no comments:
  - `max(10, ceil(50 * (1 + 0.5 + 1 + 1))) = 175`

Implementation rule:

- credits are consumed once, when the task is created
- if the task fails before any artifact is produced, credits are revoked using the same rollback pattern as `ai_task`
- `creditId` must stay attached to the export task for later audit and reversal

Recommended initial implementation:

- keep pricing rules in settings, not hard-coded in UI
- persist the resolved `costCredits` on the task so later settings changes do not rewrite history
- store the default ratio and format-cost table in admin settings so phase 1 can tune pricing without schema changes

## Storage And Retention

Artifacts should be uploaded with the current storage manager in `src/shared/services/storage.ts`.

Retention rules:

- store `retentionDays` on each task and artifact row
- derive `expiresAt` when the task completes
- cleanup worker deletes object storage keys and marks rows deleted after expiry

Phase 1 should support only `7` and `30` day retention windows, with `7` days as the default.

## Security And Isolation

- All WeChat sessions, credentials, article rows, tasks, and artifacts are scoped by `userId`.
- The browser never receives raw WeChat cookies or stored credential payloads.
- Export downloads must verify artifact ownership before redirecting or streaming.
- Task creation must reject article IDs not owned by the current user.
- Logs must not print raw cookies, tokens, or credentials.
- Session and credential encryption should use a dedicated server secret or a secret derived from existing server configuration.

## Operational Notes

- Phase 1 is Node-only by design.
- Edge adaptation later should target the gateway boundary and worker boundary, not the UI.
- Keep worker code inside a separate module so it can move to another runtime without rewriting page logic.

## Milestones

1. Add the WeChat export domain model and persistent storage for sessions, accounts, articles, credentials, tasks, and artifacts.
2. Port the WeChat proxy and account/article sync flows into Node-safe server services.
3. Build the authenticated Next.js UI for session binding, account sync, article selection, and task history.
4. Implement the Node worker, artifact uploads, retention cleanup, and credit charging or rollback.
5. Verify end-to-end behavior, harden multi-user isolation, and then simplify the imported exporter core where it creates friction.

## Verification

- Unit tests for pricing, task state transitions, and credit rollback
- Unit tests for session and credential ownership enforcement
- Fixture-based regression tests for `html`, `json`, `excel`, `txt`, `markdown`, and `docx` export output
- Integration tests for task creation, worker execution, artifact upload, and artifact expiry handling
- Manual end-to-end validation:
  - QR login
  - account search
  - history sync
  - credential import
  - export task creation
  - repeated artifact download before expiry
  - access denial across users

## Risks And Follow-Up Decisions

- The current repository does not yet expose a general-purpose background job runner, so phase 1 needs a small DB-backed worker lane.
- Some exporter dependencies used for HTML parsing, archive generation, Excel export, and DOCX export may need to be added explicitly to this repository before implementation.
- The recommended phase 1 pricing constants may still need tuning after the first batch of real export tasks.
