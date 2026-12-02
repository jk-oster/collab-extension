---
type: Runbook
title: Release and CI
description: How the extension is built, tested and published from a version tag.
tags: [release, ci, github-actions, packaging]
timestamp: 2026-12-02T23:30:00+01:00
---

# Release and CI

## Continuous integration

`.github/workflows/ci.yaml` runs on every push and pull request:

1. `pnpm install --frozen-lockfile`
2. `pnpm check-types`
3. `pnpm build` (Chrome MV3 + Firefox MV2)
4. install Playwright Chromium
5. `pnpm test:e2e` (manifest checks + headless extension smoke)

The suite does not create a session and fails if it touches Firestore, so CI needs no backend secrets. The release build does need the Firebase values.

### Required repository secrets

Add these under **Settings → Secrets and variables → Actions**. They are injected into `pnpm build` as `VITE_FIREBASE_*`; missing values fail the release before building.

| Secret | Firebase web-app field |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

For local builds, `cp env.example .env.local` and fill the same values. Vite bakes them into the background bundle, so rebuild after changing them.

## Release

`.github/workflows/release.yaml` runs when a tag matching `v*.*.*` is pushed:

1. install, typecheck, build both targets
2. `pnpm zip` produces `dist-chrome.zip`, `dist-firefox.zip`, `dist.zip`
3. a GitHub release is created with those three assets
4. tags containing `-alpha`, `-beta`, or `-rc` are marked pre-release

The manifest version is injected from `package.json`, so the tag and `package.json` must agree.

### Local flow

```bash
pnpm check-types
pnpm test:e2e          # builds both targets and runs Playwright
pnpm version:patch     # or version:minor / version:major
git push --follow-tags
```

`pnpm release:artifacts` runs `build` + `zip` without tagging, for a local spot check:

```text
dist/chrome/            load unpacked
dist/firefox/           temporary add-on
dist-chrome.zip
dist-firefox.zip
dist.zip
```

### Failure checklist

| Symptom | Check |
|---|---|
| Release job cannot create the release | Workflow has `permissions: contents: write`; tag matches `v*.*.*` |
| `zip: command not found` | CI uses `ubuntu-latest`; locally install `zip` |
| Playwright cannot launch | `pnpm exec playwright install --with-deps chromium`; bundled Chromium, not snap |
| Manifest version differs from tag | Bump with `pnpm version:*`; do not edit the manifest version by hand |
| Build needs a real backend | Not for CI; release needs the six `VITE_FIREBASE_*` secrets. Local builds use `.env.local` |

Store uploads are deliberately not automated: the workflow produces signed-ready zips for manual Chrome Web Store / AMO upload.
