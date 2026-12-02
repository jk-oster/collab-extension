# AGENTS.md

Chrome MV3 extension prototype from a bachelor thesis: Vue 3 content-script UI, Firebase Firestore sync, Vite build. Not production-ready. There are **no tests, lint, typecheck, or CI** — `vite build` is the only automated check.

## Setup and build (verified)

Use the pnpm version the lockfile was written with:

```bash
npx -y pnpm@8 install --frozen-lockfile
npx -y pnpm@8 build        # or: npx -y pnpm@8 dev  (watch build)
```

- Current pnpm 10 fails with `ERR_PNPM_LOCKFILE_BREAKING_CHANGE` (lockfile is v6). `--no-frozen-lockfile` (and `npm install`) currently fail because `@vue/compiler-sfc@^3.3.4` resolves to a release whose `@babel/helper-string-parser@^7.29.17` does not exist on npm. Last resort only: temporarily add an override `"@babel/types": "7.29.15"`.
- `package-lock.json` is stale (still version `0.1.0`, missing `sass`) and `npm ci` rejects it. Use `pnpm-lock.yaml`.
- The toolchain is pinned to Vite 2.9, `@vitejs/plugin-vue` 1.x, and `vite-plugin-chrome-extension` 0.0.7. Do not add Vite 4/5-only APIs or plugins.
- `dev` is only `vite build --watch`; there is no dev server or HMR. After a build, reload the extension at `chrome://extensions` and refresh the page (content scripts are not re-injected).
- `start:firefox` is aspirational: `web-ext` is not a dependency and `src/manifest.json` uses the Chrome-only `background.service_worker`.

## Layout and execution flow

- `src/manifest.json` is the rollup input and the source of truth for entrypoints. Its paths must match generated files: `background.js`, `content-scripts/main.js`, `popup/popup.html`, `options/options.html`.
- `src/background.js` is the MV3 service worker: registers `action` handlers that call Firestore helpers in `src/firebase.js`.
- `src/content-scripts/main.js` mounts `App.vue` into a `#collab-extension` div appended to `document.body` and exposes `window.collabExtension` for debugging in the page console.
- `src/popup/popup.js` → `Popup.vue` is the real settings UI. `src/options/options.js` → `Options.vue` is a stub ("Hallo Options"); don't put settings there.
- `src/store.js` is one Vue `reactive` store; `src/service.js` holds messaging, cursor, selection, and scroll-follow logic.
- Background, content script, popup, and options are separate JS contexts with separate `store` instances. State only crosses via runtime messages, `browser.storage.sync`, or Firestore.
- `src/browser-polyfill.js` is an unused vendored copy; import the npm `webextension-polyfill` package like the rest of the code.

## Conventions that matter

- Keep the Vue **Options API** with explicit imports and `components: {}` registration. Don't introduce `<script setup>` or Pinia unless asked.
- Messages are `{ action, data }` over `browser.runtime.sendMessage`; the content script also re-dispatches them as window `CustomEvent`s. A new synced feature needs: (1) a Firestore helper in `firebase.js`, (2) `addExtensionMessageListener('<action>', handler)` plus the Firebase call in `background.js`, (3) a sender (`sendToRuntime`/`sendToCurrentContentScript`) and a listener that updates the store.
- Persisted settings must be added in **all three** places in `store.js`: the defaults, `loadAllFromExtStorageTo`, and `saveToExtStorageFrom`. Persist writes with `saveToExtStorageAnd(store, key, value)`, otherwise store and storage drift apart.
- Cursor/shape coordinates are normalized `0..1`: `x / window.innerWidth`, `y / getWindowTotalHeight()` (full scroll height, not viewport). Shapes and messages are filtered by exact `window.location.href`. Never store pixels.
- The version is duplicated in `package.json` and `src/manifest.json`; bump both.
- Firestore layout is `sessions/{sessionId}/{users|messages|shapes}`. There is no emulator or auth, so local testing writes to the shared remote Firebase project configured in `firebase.js`.
- `src/style/main.css` is empty; styles live in component style blocks. The ones in `App.vue`, `Messages.vue`, and `Shapes.vue` are unscoped and get injected into every host page, so keep the `.col-ex-` prefix. Utility-looking classes (`.translate-x-0`) are hand-written, not Tailwind.
- `src/assets/selection.json` is the Icomoon icon set used by `Icon.vue` (`<icon name="...">`). Add icons by replacing that export, not by editing `Icon.vue`.
- `deleteSession()` in `firebase.js` targets `session/<id>` (singular) while everything else uses `sessions/...`; that looks like a bug — don't copy the pattern.
- Commit subjects use `[TASK]`, `[BUGFIX]`, and `[RELEASE]` prefixes (see `git log`), not Conventional Commits.

## Scraper (separate package)

`scraper/` is a standalone ESM package (Selenium, needs a local Chrome) used for thesis research. Run it from that directory with `node .`; it has its own lockfile and is not part of the extension build. Don't merge its dependencies into the root package.

## Modernization reference

The author's newer extension, <https://github.com/jk-oster/obsidian-search-for-web>, shows the current pattern: Vite 5 + `vite-plugin-web-extension`, TypeScript, per-target builds via `TARGET=chrome|firefox` with manifest templating, shadow-DOM isolation for content-script CSS (`@webext-core/isolated-element`), and `@webext-core/proxy-service` instead of hand-rolled message actions. It is a reference, not a drop-in: a migration means replacing `vite-plugin-chrome-extension`, adding per-browser manifests, and introducing TypeScript. Don't mix its APIs into this repo piecemeal.
