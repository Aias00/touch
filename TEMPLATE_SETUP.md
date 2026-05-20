# Template Setup Guide

Use this checklist when turning the starter into your own product.

## Replace These Placeholders

- `Your App Name`
- `your-domain.com`
- `support@your-domain.com`
- `your-org/your-repo`
- `your-handle`
- `your-community`
- `Your Company`

## Files To Review First

- `README.md`
- `.env.example`
- `wrangler.toml.example`
- `package.json`
- `src/config/locale/messages/`
- `content/pages/`
- `src/shared/services/settings.ts`
- `public/`

## Suggested Launch Sequence

1. Rename the product and repository.
2. Replace logo, preview image, social links, support email, and domain.
3. Replace pricing, showcases, testimonials, and legal copy.
4. Configure auth, email, storage, payment, and analytics providers.
5. Review the bundled Apache-2.0 license and update copyright ownership.
6. Run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.

## Template Hygiene

- Remove any demo integrations you do not plan to support.
- Replace placeholder sitemap URLs before production indexing.
- Review GitHub Actions before enabling package/image publishing.
- The bundled Docker workflow now defaults to build-only. It pushes images only when manually triggered with `push_image=true`.
