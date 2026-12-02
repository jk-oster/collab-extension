---
type: Plan
title: "Phase 1 — Toolchain and dual-target build"
description: Replace the dead Vite 2 stack with Vite 8 and vite-plugin-web-extension, producing Chrome MV3 and Firefox MV2 builds of the existing app.
tags: [plan, phase, tooling, vite, manifest]
timestamp: 2026-12-02T18:47:40+01:00
id: 1
depends_on: []
touches: [package.json, pnpm-lock.yaml, pnpm-workspace.yaml, package-lock.json, vite.config.js, vite.config.ts, src/manifest.json, public/assets/, src/assets/16x16.png, src/assets/32x32.png, src/assets/48x48.png, src/assets/128x128.png, src/assets/512x512.png, src/assets/vue.svg, src/popup/popup.html, src/content-scripts/main.js, src/popup/popup.js, src/components/Shapes.vue, src/style/main.css, src/browser-polyfill.js, src/options/, src/components/Options.vue, .gitignore]
---

[← Overview](overview.md)

**Status:** ⬜ open

## Goal

A clean install on the current toolchain, and `dist/chrome` / `dist/firefox` both load in their browser with the existing feature set. No TypeScript yet — this phase swaps the build and removes dead surface.

## Changes

- `package.json`: set `"type": "module"`, `engines.node >= 22.12`, `packageManager` pnpm 10; scripts `dev`, `dev:firefox`, `build`, `build:chrome`, `build:firefox` (`TARGET=firefox` via `cross-env`), `check-types` placeholder. Add the full target dependency set now — Vite 8.4, `@vitejs/plugin-vue` 6.1, `vite-plugin-web-extension` 4.5, Vue 3.5, Firebase 13, Tiptap 3.35, sass, `webextension-polyfill` 0.12, `@webext-core/{storage,proxy-service,messaging,isolated-element}`, `@vueuse/core`, `dompurify`, `cross-env`, and the type packages. **Pin `typescript` to `~5.9.3`**: TypeScript 7.0 is the native rewrite and `vue-tsc` 3.x cannot load it (`ERR_PACKAGE_PATH_NOT_EXPORTED`). Use the newest `vue-tsc` that supports 5.9.
- Remove `vite-plugin-chrome-extension`, `vite-plugin-components`, `vite-plugin-icons`, `vite-require`, `@iconify/json`, `autoprefixer`, `@asigloo/prettier-config`, `@vue/compiler-sfc`. Delete `package-lock.json` and regenerate `pnpm-lock.yaml` with pnpm 10. No dependency requires a build-script approval; optionally declare the four no-op scripts (`@firebase/util`, `protobufjs`, `@parcel/watcher`, `spawn-sync`) in `pnpm-workspace.yaml` `allowBuilds` to silence pnpm.
- New `vite.config.ts` (delete `.js`): `TARGET=chrome|firefox`, alias `@ -> src`, `outDir dist/${target}`, `webExtension({ browser, manifest: generateManifest, watchFilePaths: ['package.json', 'src/manifest.json'] })`, and `webExtConfig.chromiumBinary` auto-detected from `CHROME_BINARY` or `/usr/bin/chromium-browser`. **Do not set `build.rollupOptions` or `build.rolldownOptions`**: on Vite 8 the plugin writes `rollupOptions`, and a parallel `rolldownOptions` silently wins and breaks entrypoint resolution. Drop the old `assetFileNames`/`main.css` rename hack.
- `manifest: generateManifest` reads `src/manifest.json` and injects `version` from `package.json`; if the plugin types reject a function, fall back to the literal path and add an explicit version step.
- `src/manifest.json`: `{{chrome}}.manifest_version: 3` with `action` + `background.service_worker`; `{{firefox}}.manifest_version: 2` with `browser_action` + `background.scripts` + `browser_specific_settings.gecko`; source paths (`src/background.js`, `src/content-scripts/main.js`, `src/popup/popup.html`); no `options_ui`; drop the non-standard `action.default_width/height/top/left` keys.
- Move icon PNGs and `vue.svg` to `public/assets/`; update HTML favicon. Keep `src/assets/selection.json`.
- Delete `src/options/*` and `Options.vue`, the unused `src/browser-polyfill.js`, the empty `src/style/main.css`, and its imports in `main.js`/`popup.js`.
- Make popup/options script tags `type="module"`; without it Vite leaves `popup.js` untransformed. Drop the dead options entry.
- `Shapes.vue` is the one file relying on `vite-plugin-components` auto-import for `<icon>`; add `import Icon from "@/components/Icon.vue"` and register it. Without that, every icon in the shape toolbar silently disappears when the plugin is removed.
- Keep all other JS entrypoints unchanged.

## Data structures

None introduced. The manifest template keys are the only new schema:

```text
"{{chrome}}.manifest_version": 3, "{{firefox}}.manifest_version": 2
"background.{{chrome}}.service_worker", "background.{{firefox}}.scripts"
```

## Verification

- `pnpm install` from a clean tree succeeds on pnpm 10 (no lockfile conversion error, no unpublished-Babel error).
- `pnpm build` creates both manifests; assert Chrome `manifest_version: 3` with `action`/`service_worker`, Firefox `2` with `browser_action`/`scripts`, and every referenced icon/HTML/JS file exists.
- Load `dist/chrome` unpacked; the sidebar, popup, cursors, and a create/join round-trip still work. Run `npx web-ext lint --source-dir dist/firefox` and report warnings instead of hiding them.
- Failure check: a manifest pointing at a removed options page must fail the validation, proving the check is real.

## Demo

Both browser packages build from one source tree and load; the app behaves as before with no global stylesheet yet removed.
