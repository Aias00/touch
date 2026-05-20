# Template Repository Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the repository look like a reusable GitHub template by cleaning names, placeholders, docs, and local runtime traces.

**Architecture:** Restrict changes to repository hygiene and user-facing text. Do not alter product logic, data flow, or route behavior. Treat placeholder normalization and artifact cleanup as separate passes so verification stays simple.

**Tech Stack:** Next.js, MDX content, JSON locale files, Git metadata, shell verification

---

### Task 1: Create tracking artifacts

**Files:**
- Create: `progress.md`
- Create: `docs/superpowers/specs/2026-05-20-template-repository-design.md`
- Create: `docs/superpowers/plans/2026-05-20-template-repository.md`

- [ ] Step 1: Write the initial progress tracker with scope, done, and next steps.
- [ ] Step 2: Save the approved design document.
- [ ] Step 3: Save this implementation plan.

### Task 2: Normalize template-facing copy

**Files:**
- Modify: `README.md`
- Modify: `.env.example`
- Modify: `wrangler.toml.example`
- Modify: `public/sitemap.xml`
- Modify: `content/pages/privacy-policy.mdx`
- Modify: `content/pages/privacy-policy.zh.mdx`
- Modify: `content/pages/terms-of-service.mdx`
- Modify: `content/pages/terms-of-service.zh.mdx`
- Modify: `src/config/locale/messages/en/common.json`
- Modify: `src/config/locale/messages/en/pages/index.json`
- Modify: `src/config/locale/messages/en/landing.json`
- Modify: `src/config/locale/messages/en/ai/chat.json`
- Modify: `src/config/locale/messages/en/admin/sidebar.json`
- Modify: `src/config/locale/messages/zh/landing.json`
- Modify: `src/config/locale/messages/zh/ai/chat.json`
- Modify: `src/config/locale/messages/zh/admin/sidebar.json`

- [ ] Step 1: Replace hard-coded project branding with generic template wording.
- [ ] Step 2: Replace social/contact placeholders with consistent reusable placeholders.
- [ ] Step 3: Keep legal and sitemap content generic and template-safe.

### Task 3: Clean local runtime traces

**Files:**
- Modify: `.gitignore`
- Delete local artifacts from working tree: `.omx/`, `.playwright-mcp/`, `.next/`, `data/`, `.env.development`

- [ ] Step 1: Add ignore entries for local automation/runtime artifacts if missing.
- [ ] Step 2: Remove local-only generated directories and files from the working tree.
- [ ] Step 3: Update `progress.md` with what was removed.

### Task 4: Verify and publish

**Files:**
- Modify: `progress.md`

- [ ] Step 1: Search for stale project-specific identifiers and confirm only intentional placeholders remain.
- [ ] Step 2: Check git status for a clean template-oriented diff.
- [ ] Step 3: Commit with a Lore-format message.
- [ ] Step 4: Push the branch to `upstream`.
