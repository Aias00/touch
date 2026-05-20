# Progress

## Done

- Approved the minimal-templateization scope.
- Identified template cleanup targets:
  - old branding in README and locale content
  - placeholder/legal content needing normalization
  - local runtime traces and generated directories
- Wrote the design doc and implementation plan.
- Replaced template-facing brand remnants in repository metadata, docs, and primary locale content.
- Converted the inherited license file into an explicit placeholder that requires a deliberate choice before publication.
- Removed local runtime artifacts from the working tree and added ignore coverage for OMX and Playwright output.
- Added a minimal ESLint flat config so `pnpm lint` no longer fails on missing configuration.
- Removed the remaining lint-blocking errors by fixing hook ordering issues, avoiding reserved `module` variable names, and standardizing mounted-state handling.
- Verified the repository with `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.
- Replaced remaining real-world showcase brands, sample founder/company references, and sales-style template copy with neutral reusable placeholders.
- Re-verified production build after the content pass.
- Added a dedicated `TEMPLATE_SETUP.md` onboarding guide and expanded README publication guidance.
- Normalized remaining admin setting placeholders and made the Docker workflow template-friendly by avoiding image pushes on pull requests.
- Replaced the static placeholder sitemap with a dynamic Next.js sitemap route backed by app config and local content sources.
- Rewrote the bundled release log entries so they read like generic template release notes instead of upstream product history.
- Removed the last high-signal branding fallback in runtime config and unified the repository placeholder URL convention.
- Changed the Docker workflow to build-only by default, with registry push available only as an explicit manual dispatch option.
- Implemented A2 upload hardening in the storage worktree:
  - private uploads now require authentication
  - public AI reference-image uploads use a separate route and tighter limits
  - upload keys are isolated by namespace instead of global content hash reuse
  - added helper tests for upload policy and object-key generation
- Replaced the server-mediated upload flow with direct-to-storage uploads:
  - storage providers now issue presigned PUT URLs
  - upload routes now prepare direct-upload parameters instead of receiving file bodies
  - the shared image uploader now prepares, uploads, and resolves final URLs in the browser
  - MIME canonicalization and byte-signature sniffing remain in place before prepare
- Ran browser E2E on the direct-upload branch:
  - anonymous AI reference-image upload completes successfully against R2 and resolves to the public CDN URL
  - authenticated profile avatar upload completes successfully against R2 and resolves to the user-scoped CDN URL
- Added a `complete` verification step backed by signed upload tokens and object metadata checks.
- Reduced the prepare payload to metadata plus signature bytes instead of sending the full file through the app server.
- Made upload tokens fail closed when `AUTH_SECRET` is missing or too short.
- Documented the direct-upload branch requirements and runtime checks in `README.md` for future operators.
- Re-ran browser E2E after the prepare-payload reduction and verified both anonymous public uploads and authenticated private uploads still succeed against R2.

## Failures / Issues

- `pnpm lint` still reports warnings, mostly `react-hooks/exhaustive-deps` and `no-img-element` guidance. They no longer block CI-style lint execution, but they remain worthwhile follow-up cleanup.
- One `pnpm build` attempt failed because `next/font` temporarily could not fetch Google Fonts. A rerun passed, so this appears to be an external network dependency issue rather than a template regression.
- `npx tsc --noEmit` can fail if stale `.next/dev` route types are present; removing `.next/dev` restored a clean typecheck. This looks like a local Next dev artifact issue rather than source-level breakage.
- None currently blocking in the direct-upload branch after R2 CORS was configured for local development.
- One local dev session printed Turbopack persistence warnings while shutting down (`Unable to write SST file ...`). This did not affect lint, typecheck, build, or browser E2E results.

## Next Steps

- Replace the placeholder license before publishing.
- Decide whether to keep or further clean the remaining lint warnings.
- Review whether the sample pricing matrix should stay in the template or be reduced further.
- Decide whether to keep the dynamic sitemap minimal or expand it further with more content sources and metadata.
- Decide whether to keep the release log content at all, or remove the entire updates/history section from the starter.
- Decide whether to keep the public anonymous reference-image upload route, or require sign-in for AI tools in a future security pass.
- Configure bucket CORS and lifecycle rules before relying on the direct-upload path in real environments.
- Consider adding integration tests around the `prepare -> PUT -> complete` protocol if this upload path becomes core product infrastructure.
