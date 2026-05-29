# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev                        # start dev server (Turbopack)
pnpm build                      # production build
pnpm lint                       # ESLint
pnpm format                     # Prettier
npx tsc --noEmit                # typecheck (clear .next/dev first: rm -rf .next/dev)

# database
pnpm db:push                    # push schema to local DB (no migration file)
pnpm db:generate                # generate migration files
pnpm db:migrate                 # apply migrations
pnpm db:studio                  # Drizzle Studio UI

# run specific tests (Node built-in test runner, no jest/vitest)
node --import tsx --test tests/<file>.test.ts
node --import tsx --test tests/upload-policy.test.ts tests/upload-token.test.ts

# hot feed
pnpm hot:seed                   # seed 19 RSS hot sources
pnpm hot:worker:once            # run hot-feed collector once (fetch RSS)
pnpm hot:export-worker:once     # run hot HTML export worker once

# wechat export
pnpm wechat-export:worker:once  # run wechat export worker once

# admin setup
pnpm rbac:init                  # seed default roles and permissions
pnpm rbac:assign                # assign a role to a user
```

## Architecture

This is a Next.js 16 AI SaaS template deployed as the "touch" product — a hotspot tracker + WeChat article exporter. `src/config/index.ts` is the single env config surface; all env vars funnel through `envConfigs`.

### Layer structure

| Layer | Path | Purpose |
|---|---|---|
| App (routes) | `src/app/[locale]/` | Next.js route groups: `(landing)`, `(admin)`, `(auth)`, `(chat)`, `(docs)` |
| API routes | `src/app/api/` | REST handlers; call services/models |
| Services | `src/shared/services/` | Business logic (pricing, payment, RBAC, hot feed, wechat) |
| Models | `src/shared/models/` | DB query functions, one file per table |
| Extensions | `src/extensions/` | Pluggable providers: payment, email, storage, AI, analytics |
| Core | `src/core/` | Auth (better-auth), DB, RBAC, i18n |
| Shared blocks | `src/shared/blocks/` | Page-level composed components |
| Themes | `src/themes/default/` | Landing page layout blocks |
| Config/schema | `src/config/db/schema.postgres.ts` | Drizzle schema (PostgreSQL only) |

### Database

`src/core/db/index.ts` exports `db()` which returns a `drizzle-orm/postgres-js` instance. `src/config/db/schema.ts` re-exports `schema.postgres.ts`. The only supported backend is PostgreSQL.

### Auth

`better-auth` with a 5-minute cached instance — `getAuth()` in `src/core/auth/index.ts` caches the `betterAuth()` instance in `globalThis` and rebuilds it (including a DB config re-read) only on TTL expiry. RBAC is role+permission based; roles and permissions live in the DB; `src/core/rbac/permission.ts` defines the `PERMISSIONS` constant map.

### Settings system

All runtime-tunable settings (auth providers, payment keys, AI keys, etc.) are stored in a `config` DB table and loaded by `getAllConfigs()`. `src/shared/services/settings.ts` defines the schema and groups. A public whitelist (`publicSettingNames`) controls which settings are safe to expose to the browser.

### Hot feed

A trending-content aggregation feature. Sources are defined in the DB; 19 RSS sources seeded via `pnpm hot:seed`. The local worker (`scripts/hot-collect-worker.ts`) fetches RSS feeds via `src/shared/services/hot-collector/adapters/rss.ts` and imports items into `hotItem`. Landing page at `/hot` with login-gated preview (5 items for guests, full content for logged-in users). HTML export via `src/extensions/hot-exporter/exporter.ts` — async task+artifact pipeline under `/api/hot/export/`, processed by `scripts/hot-export-worker.ts`. Admin UI at `/admin/hot`.

Proxy support: set `HTTPS_PROXY`/`HTTP_PROXY` in `.env.development` for RSS feeds behind GFW.

### WeChat export

The core product. Full pipeline: QR login → credential capture → article sync → export tasks. Key services under `src/shared/services/wechat/`. Export formats: txt, json, markdown, excel, html, docx. Tasks are processed by a persistent worker (`scripts/wechat-export-worker.ts`) and cost credits. Pricing is DB-configurable per-format and per-data-type.

### i18n

`next-intl` with `en` and `zh` locales. Messages live in `src/config/locale/messages/{en,zh}/`. All pages are under `src/app/[locale]/`. Default locale is set by `NEXT_PUBLIC_DEFAULT_LOCALE`.

### Extensions pattern

Each provider type (payment, email, storage, AI, analytics) has an `index.ts` that selects the active implementation based on DB config. Add a new provider by creating a new file in the relevant `src/extensions/` subdirectory and wiring it into the index.

## Deploy targets

- **Vercel**: default, `output: 'standalone'` disabled when `VERCEL=true`
- **Docker**: standalone build, `Dockerfile` in root

## Key env vars

See `.env.example` for the full list. Minimum to run locally:
- `DATABASE_URL` — PostgreSQL connection string
- `AUTH_SECRET` — required, ≥16 chars (`openssl rand -base64 32`)
- `NEXT_PUBLIC_APP_URL` — used by auth callbacks
