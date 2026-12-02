---
type: Plan
title: "Phase 10 — Testing and verification"
description: Run the full migration gate, compare code size, and prove the acceptance criteria on the built extension.
tags: [plan, phase, testing, verification]
timestamp: 2026-12-02T18:47:40+01:00
id: 10
depends_on: [9]
touches: [docs/plans/01-extension-modernization/overview.md]
---

[← Overview](overview.md)

**Status:** ⬜ open

## Goal

The migration is accepted on evidence, not on "it compiles": clean install, types, both builds, automated smoke, Firefox manifest lint, and the manual two-profile parity checks. Code size is compared against the baseline.

## Verification runs

1. **Clean install:** `rm -rf node_modules dist && pnpm install` on pnpm 10, then `pnpm check-types`.
2. **Build:** `pnpm build` (Chrome + Firefox). Validate both manifests; run `npx web-ext lint --source-dir dist/firefox` and record warnings.
3. **Automated runtime:** `pnpm test:e2e` (phase 9). Re-run once to catch order dependence.
4. **Manual parity checklist** (two browser profiles, one session):
   - create, copy id, join, rejoin after reload;
   - cursor movement and `showSelf`;
   - follow/jump/open user page, stop following;
   - draw/drag/resize/delete/text on shapes at two scroll positions;
   - chat formatting, link and XSS fixtures;
   - selection highlight on a page with inputs and a framework list; cleanup on leave;
   - leave removes the user document and the remote cursor; close-tab cleanup;
   - settings persist and the update interval is honored.
5. **Worker lifecycle:** leave the session idle for >60 s, then move the cursor; the service worker must wake, rehydrate watchers, and resume updates. Record any missed-update gap.
6. **Code size:** rerun the plan counter without `--ref` and with `--compare docs/plans/01-extension-modernization/loc-baseline.json`; paste the before/after table and a short reading into this phase and the overview.
7. **Residual risk review:** confirm every "Known issues deliberately left open" item is still accurate, and that no new console errors or manifest warnings were introduced.

## Acceptance criteria

- Every gate above passes; the only permitted failures are environment limitations (no Firefox installed, no network), explicitly recorded with the command and output.
- The TypeScript source contains no `Options API` component scripts and no `@ts-ignore` added during the port (existing `// @ts-ignore` comments are either removed or justified in the diff).
- `dist/chrome` contains no Firebase code in content-script bundles; Firestore traffic originates in the service worker.
- The Playwright suite fails when the preflight or a manifest path is broken (prove-it-works requirement).

## Demo

The phase ends with a recorded command log and the size comparison; nothing is marked done without an actual run.
