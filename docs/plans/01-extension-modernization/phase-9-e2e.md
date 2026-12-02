---
type: Plan
title: "Phase 9 — Playwright smoke suite"
description: Add a headless Playwright suite that validates both build outputs and loads the Chrome extension for a real runtime smoke test.
tags: [plan, phase, playwright, e2e, verification]
timestamp: 2026-12-02T18:47:40+01:00
id: 9
depends_on: [8]
touches: [tests/, playwright.config.ts, package.json, pnpm-lock.yaml, .gitignore]
---

[← Overview](overview.md)

**Status:** ⬜ open

## Goal

One runtime seam proves the built extension works: both manifests are valid and complete, the content UI mounts in its shadow root on a real page, and the popup renders. The suite is deterministic and does not write to the shared Firestore project.

## Changes

- Add `@playwright/test` (1.65.x) and `playwright.config.ts`: `testDir: "tests"`, serial execution, one worker, trace/screenshot on failure, 30 s timeout. Add `test:e2e` (`pnpm build:chrome && playwright test`) and document `pnpm exec playwright install chromium` once.
- **Build validation test** (`tests/manifest.spec.ts`):
  - Preflight `fs.existsSync(dist/chrome/manifest.json)` and `dist/firefox/manifest.json`; fail with a clear message if the build is missing.
  - Assert Chrome `manifest_version: 3`, `action`, `background.service_worker`; Firefox `2`, `browser_action`, `background.scripts`, `browser_specific_settings.gecko`.
  - Walk every path referenced by `icons`, `action.default_icon`, `browser_action.default_icon`, `background`, `content_scripts.js`, and the popup HTML; every file must exist.
  - Assert no `content_scripts[].css` entry (the `?inline` shadow CSS must not leak) and that the manifest version equals `package.json.version`.
- **Runtime smoke** (`tests/extension.spec.ts`):
  - Launch `chromium.launchPersistentContext("", { channel: "chromium", headless: true, args: [--disable-extensions-except=<abs dist/chrome>, --load-extension=<abs>] })`. Use the bundled Playwright Chromium, not `channel: "chrome"`; the repo path is under `/home`, never `/tmp` (snap Chromium cannot read `/tmp`).
  - Get the extension id from the service-worker URL (`ctx.serviceWorkers()` / `waitForEvent("serviceworker")`).
  - Serve a fake page with `page.route("https://example.com/**", …)` and `goto`; assert the open shadow host `collab-extension-ui` exists and that `.popup-container` renders inside it. Playwright pierces open shadow roots for locators.
  - Open `chrome-extension://<id>/<popup path from the manifest>` and assert the settings controls and action buttons render.
  - Collect `pageerror`/`console` errors and fail on uncaught exceptions. Do not call create/join: the default smoke run must not write to Firestore.
- Add `test-results/` and `playwright-report/` to `.gitignore`.
- An optional `tests/session.spec.ts` guarded by `E2E_FIREBASE=1` may create and join a random session; it is not part of the default gate because it writes to the shared project and depends on network.

## Data structures

No app data. Test fixtures: `ExtensionPaths` (dist dir, manifest, popup path, extension id) and a `launchExtension()` helper shared by specs.

## Verification

- `pnpm test:e2e` green from a clean build; the runtime test runs headless with no X server.
- Plant a failure: delete `dist/chrome/manifest.json` (preflight must fail), then point the popup at a missing file (path validation must fail). Revert both.
- Confirm the tests run without joining a session: Firestore network requests stay at zero and no new documents appear.

## Demo

A single command proves the built extension mounts and the popup works, without manual browser steps.
