# Template Repository Design

## Goal

Convert the current repository into a cleaner, generic-looking GitHub template without changing product behavior.

## Scope

- Replace project-specific naming and obvious brand remnants in docs and user-facing config.
- Normalize placeholder contact info, social links, and template guidance.
- Remove local runtime traces and development artifacts from the working tree.
- Tighten ignore rules so the same artifacts do not reappear in future template commits.

## Non-Goals

- No feature changes.
- No security fixes.
- No refactors to architecture, routes, auth, payment, or AI providers.
- No changes to deployment behavior beyond example/documentation placeholders.

## Approach

1. Update repository-facing and user-facing text from product-specific wording to reusable template wording.
2. Keep placeholders intentional and generic, using values such as `Your App Name`, `your-domain.com`, and `support@your-domain.com`.
3. Delete local-only runtime artifacts from the workspace and add missing ignore entries for OMX, Playwright, build output, and local database folders.
4. Verify cleanup with targeted search instead of broad behavioral testing, since the approved scope is content and hygiene only.

## Files In Scope

- `README.md`
- `.gitignore`
- `.env.example`
- `wrangler.toml.example`
- `public/sitemap.xml`
- `content/pages/privacy-policy*.mdx`
- `content/pages/terms-of-service*.mdx`
- `src/config/locale/messages/**/*`
- `progress.md`

## Verification

- Search for old branding and repo-specific leftovers.
- Confirm local artifact directories are removed or ignored.
- Inspect git status to ensure the repo is left in a template-friendly state.
