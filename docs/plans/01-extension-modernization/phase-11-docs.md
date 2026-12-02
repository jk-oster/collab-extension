---
type: Plan
title: "Phase 11 — Documentation and plan retirement"
description: Fold the migration into a feature reference, rewrite README and AGENTS.md for the new toolchain, and remove the transient plan.
tags: [plan, phase, docs, retirement]
timestamp: 2026-12-02T18:47:40+01:00
id: 11
depends_on: [10]
touches: [Readme.md, AGENTS.md, docs/, package.json]
---

[← Overview](overview.md)

**Status:** ⬜ open

## Goal

A new developer or agent can install, build, test, and extend the extension from the repo docs alone, and the plan stops existing as a second source of truth.

## Changes

- **Feature reference** `docs/features/extension-architecture.md` (`type: Reference`): entrypoints and contexts, manifest templating/build targets, store/storage contract, `SessionService`/proxy-service and push messaging, shadow-DOM mount and CSS rules, coordinate model, session lifecycle, security boundaries, and the test seam. Include a short **Decisions** list: Vite 8 + `vite-plugin-web-extension` (why not WXT/CRXJS), TypeScript 5.9 pin, proxy-service 3.x API, background watchers with SW rehydration, inline shadow CSS, TipTap 3 parity config, inline SVG icons, Playwright + bundled Chromium.
- **README:** replace the stale Vite 2/Firebase-config instructions with pnpm 10 setup, `pnpm dev`/`dev:firefox`, `pnpm build` → `dist/chrome|firefox`, `pnpm check-types`, `pnpm test:e2e`, load-unpacked steps, Firebase backend caveat, permissions, and the current known limitations. Remove the "paste your Firebase config" step and the dead `npm run` options.
- **AGENTS.md:** rewrite for the new tree (`src/background.ts`, `background-services/`, `session.ts`, `messaging.ts`, `config/storage/store`, `lib/`, `composables/`, `content-scripts/main.ts`), the build/test commands, the proxy-service/messaging conventions, the `?inline` CSS rule, coordinate invariants, and the TypeScript 5.9 / Vite 8 constraints. Keep the scraper section.
- **Index/log:** add the feature doc, remove the plan entry, add a one-line log entry pointing at the feature doc. Keep the separate [backend adapter plan](/plans/02-backend-adapter.md) listed and update its modernization link to the feature doc.
- **Retire:** run `okf-links.mjs inbound` on the plan, delete `docs/plans/01-extension-modernization/`, remove the obsolete `docs/plans/loc-baseline.json`, then run `okf-links.mjs check`. Partial implementation keeps the plan live.
- Bump `package.json`/manifest version to `0.2.0` (breaking architecture change) as part of the release notes in the feature doc; the build injects it from `package.json`.

## Data structures

None.

## Verification

- Follow the README from a clean clone in a scratch directory: `pnpm install`, `pnpm check-types`, `pnpm build`, `pnpm test:e2e` all work without undocumented steps.
- `okf-links.mjs check` is clean; no link to the deleted plan remains.
- `rg -n "defineComponent|export default \\{" src/components` returns no Options API component definitions (only `<script setup>`), and `rg -n "vue-icomoon|vite-plugin-chrome-extension|vite-plugin-components|vite-require" src package.json` is empty.
- The feature doc names every decision above and links to the code paths it describes.

## Demo

The repo is self-describing: a new session can build and test from README + AGENTS.md without reading the deleted plan.
