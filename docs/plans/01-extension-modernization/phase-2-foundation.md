---
type: Plan
title: "Phase 2 — TypeScript foundation, storage and store"
description: Add strict TypeScript, typed domain models, defaults/migration, and a single reactive store synced to chrome.storage.sync.
tags: [plan, phase, typescript, storage, vue]
timestamp: 2026-12-02T18:47:40+01:00
id: 2
depends_on: [1]
touches: [tsconfig.json, tsconfig.node.json, src/env.d.ts, src/types.ts, src/config.ts, src/storage.ts, src/store.ts, src/store.js, src/lib/id.ts, src/lib/coordinates.ts, src/lib/url.ts, src/service.js, src/background.js]
---

[← Overview](overview.md)

**Status:** ⬜ open

## Goal

Strict typechecking is on, defaults and migrations are explicit, and every context reads the same settings contract. Existing JS consumers keep working through a thin compatibility layer.

## Changes

- `tsconfig.json`: `strict`, `moduleResolution: "Bundler"`, `noEmit`, `resolveJsonModule`, `lib: ["ESNext", "DOM"]`, `types: ["chrome"]`, and `paths: { "@/*": ["src/*"] }`. `tsconfig.node.json` for `vite.config.ts`. Add `src/env.d.ts` with `vite/client`, the `*.vue` shim, and `*?inline` module declarations.
- `src/types.ts`: `RemoteUser`, `Shape`, `Message`, `SessionId`, `PositionType`, and the persisted-settings interface. Firestore document shapes match the current field names exactly.
- `src/config.ts`: `ExtensionConfig` defaults and `MIGRATION`. Drop dead keys (`created`, `menuLeft`, `menuTop`) and never persist `shapes`. Keep every key the popup/sidebar actually uses.
- `src/storage.ts`: `defineExtensionStorage<ExtensionConfig>(browser.storage.sync as unknown as chrome.storage.StorageArea)` (the polyfill area type is not assignable to `chrome.storage.StorageArea`), `migrate(defaults)` that merges defaults + current, removes obsolete keys, and writes only known keys, plus `watchExtensionValue`. `getItem` returns `T | null`, never `undefined`.
- `src/store.ts` (delete `store.js`): reactive singleton seeded from defaults, `initializeStore()` that loads `browser.storage.sync.get(defaults)` and coerces types, a debounced deep `watch` that writes the plain object, and per-key `storage.onChange` listeners. Export `storeInitialized` so features wait for the first load. Keep `saveToExtStorageAnd(store, key, value)` as a compatibility function that only mutates the store — the watcher persists it — so component call sites can migrate in their own phases.
- `src/lib/id.ts` (`getRandId`), `src/lib/coordinates.ts` (`getWindowTotalHeight`, normalize/denormalize, same-URL check), `src/lib/url.ts` (exact-Href comparison and SPA URL listeners used later).
- `service.js`/`background.js`: replace `loadAllFromExtStorageTo` + `initStorageListeners` with `initializeStore()`; remove the per-key storage writes.

## Data structures

```ts
interface ExtensionConfig { sessionId: string; userId: string; name: string; color: string; syncOn: boolean; updateInterval: number; /* … */ }
interface RemoteUser { id: string; name: string; url: string; mouseX: number; mouseY: number; selectedText: string; color: string }
type PositionType = 'page' | 'client' | 'screen'
```

Coordinates stay normalized `0..1` exactly as today; the pure helpers make the asymmetry (X relative to viewport width, Y relative to document height) explicit instead of accidental.

## Verification

- `pnpm check-types` is green with `strict`, and `pnpm build` still succeeds for both targets.
- Change a popup setting, reload a page: the value persists and reaches the content script through `storage.onChanged`.
- Clear `chrome.storage.sync`: defaults come back, and no obsolete key is re-written.
- Failure check: remove `syncOn` from the defaults; typecheck must fail at every consumer, proving the contract is enforced.

## Demo

A single typed store definition drives popup, sidebar, and background; the old stringly storage helpers are gone.
