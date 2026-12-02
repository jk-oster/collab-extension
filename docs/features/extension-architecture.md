---
type: Reference
title: Extension architecture
description: How the modernized collaborative browsing extension builds, runs across contexts, syncs sessions, isolates its UI, and verifies itself.
tags: [architecture, extension, vite, typescript, firebase, shadow-dom]
timestamp: 2026-12-02T22:30:00+01:00
---

# Extension architecture

## Overview

A Chrome MV3 / Firefox MV2 extension that overlays shared cursors, drawings, chat, and text-selection highlights on any http(s) page. Vue 3 renders the UI; a background service owns Firestore; content scripts talk to it through typed `@webext-core` services and messages. The build is Vite 8 + `vite-plugin-web-extension`, and the source is strict TypeScript.

## Build and targets

| Command | Output |
|---|---|
| `pnpm dev` / `pnpm dev:firefox` | watch build for Chrome / Firefox |
| `pnpm build` | both targets: `dist/chrome` (MV3), `dist/firefox` (MV2) |
| `pnpm build:chrome` / `pnpm build:firefox` | one target |
| `pnpm check-types` | `vue-tsc --noEmit` |
| `pnpm test:e2e` | builds both targets, then Playwright |

`src/manifest.json` is the entrypoint. `{{chrome}}.` / `{{firefox}}.` keys are resolved by the plugin; `vite.config.ts` injects the version from `package.json`. Output paths keep the `src/` prefix (`dist/chrome/src/content-scripts/main.js`). Do not add `build.rollupOptions` or `build.rolldownOptions` — on Vite 8 the latter silently wins over the plugin's entry configuration.

TypeScript is pinned to `~5.9.3`: the TypeScript 7 native package cannot be loaded by `vue-tsc` 3.x.

## Runtime contexts

| Context | Entry | Responsibility |
|---|---|---|
| Background | `src/background.ts` | Registers `SessionService`, owns the single Firebase app, handles subscribe/unsubscribe messages. |
| Content script | `src/content-scripts/main.ts` | Creates the open shadow host, mounts `App`, tracks cursor/selection/follow state. |
| Popup | `src/popup/popup.js` → `Popup.vue` | Settings and session actions; sends typed `ui:*` messages to the active tab. |

Each context has its own JS world and its own `store`. State crosses contexts only through `browser.storage`, typed messages, or Firestore.

## State and persistence

- `src/config.ts` — persisted defaults, `PERSISTED_KEYS`, coercion and migration.
- `src/storage.ts` — `defineExtensionStorage` over `browser.storage.sync`, `readSettings`/`writeSettings`, per-key watchers.
- `src/store.ts` — one reactive singleton, loaded by `initializeStore()`; a debounced deep watcher writes persisted keys; `storage.onChanged` applies external changes.

To add a setting: extend `PersistedSettings` and the defaults, add it to the coercion/pick helpers, and consume it from the store. Runtime-only data (`users`, `shapes`, `messages`, `url`, `selectedText`, `mouseX/Y`, `userToFollow`) is never persisted.

## Session and realtime flow

`src/background-services/session-service.ts` owns `sessions/{id}/{users|shapes|messages}`. Commands run through `@webext-core/proxy-service` 3.x (`registerService` / `createProxyService`). Snapshots are pushed with `@webext-core/messaging` (`session:users|shapes|messages`) to tabs that sent `session:subscribe`.

MV3 evicts idle workers, so the service persists `{ sessionId, tabIds }` in `browser.storage.local` and rehydrates watchers from `ensureActiveSession()` on the next command. Updates emitted while the worker is asleep can be missed until the next command; this is a known limitation, not a silent guarantee.

The content facade is `src/session.ts`. UI actions that must run in the page (create/join/leave/name/clipboard/sidebar) travel as `ui:*` messages from the popup to the active tab.

## Coordinates and page scope

Coordinates are normalized `0..1`:

- x = page/client x / `window.innerWidth`
- y = page/client y / `getWindowTotalHeight()` (full document height)

Cursors, shapes, and the follow target are filtered by exact `window.location.href`. Shapes render in a shadow-root overlay anchored at the document origin; the sidebar stays `position: fixed`. Never store pixel positions.

## UI and styling

The content UI mounts into `createIsolatedElement({ name: "collab-extension-ui", mode: "open", css: { textContent: contentCss } })`, with `contentCss` imported as `@/style/content.scss?inline`. The plugin therefore emits no `content_scripts[].css` and nothing leaks into host pages. Keep all in-page rules in that SCSS file under the `.col-ex-` prefix; `:host` owns the overlay positioning, `pointer-events`, and a 16px font base. Rem values are converted to em at build time so a host page's root font size cannot shrink the UI.

Icons are rendered by `Icon.vue` from `src/assets/selection.json`; `vue-icomoon` is gone. Components use `<script setup lang="ts">` only.

## Selection highlighting

`src/lib/selection.ts` walks page text nodes, wraps matches with `Range.surroundContents`, validates colors as `#rgb`/`#rrggbb`, and unwraps only the spans it created. It skips the extension host, inputs, textareas, contenteditable regions, and scripts. Selections spanning multiple elements are not highlighted (same as before).

## Security and privacy

The extension stores a display name, page URL, selected text, cursor position, shapes, and chat messages in Firestore. There is no auth, no retention policy, and anyone with a session id can read/write the session. Remote chat HTML is sanitized with DOMPurify and URLs are linkified by building DOM nodes; selection colors are validated.

**Backend status:** the project rules must allow anonymous read/write for local sessions. The original time-boxed rule (`request.time < timestamp.date(2023, 10, 8)`) expired and produced `403 PERMISSION_DENIED`; the checked-in [firestore.rules](../../firestore.rules) is the prototype rule set used to verify the live flow. Create your own Firebase project with those rules (or use the backend adapter in [the PocketBase plan](/plans/02-backend-adapter.md)) before expecting live sessions. The extension alerts on create/join failures instead of failing silently.

Firebase config is injected at build time from `VITE_FIREBASE_*` (`.env.local` locally, repository secrets in the release workflow). The values are public client identifiers but are not committed; rebuild after changing them.

A two-profile live check against the updated rules passed on 2026-12-02: create, join, remote cursor, and user list; the test sessions were removed afterwards.

## Testing and verification

- `pnpm test:e2e` runs 9 tests: manifest/file validation for both targets, plus a headless Playwright load of `dist/chrome` that asserts the open shadow host, sidebar, untouched page input/contenteditable, and popup controls.
- The runtime tests fail on Firestore requests, so the default suite does not write to the shared project.
- Use Playwright's bundled Chromium (`channel: "chromium"`); snap Chromium cannot read `/tmp`, so keep the extension path under `/home`.
- Manual two-profile session checks require a Firebase project that accepts anonymous writes.

## Decisions

- **Vite 8 + `vite-plugin-web-extension`**, not WXT/CRXJS: manifest-as-entrypoint, dual-target templating, least migration surface.
- **Full TypeScript + Composition API in one pass**: no mixed idioms; `vue-tsc` gates every change.
- **Background-owned Firestore + typed pushes**: one Firebase client; tabs subscribe; worker rehydration covers MV3 eviction.
- **Inline shadow CSS (`?inline`)**: full isolation without `web_accessible_resources`; no host-page CSS leaks.
- **Inline SVG icon renderer**: removes the unmaintained `vue-icomoon`; keeps the existing 31-icon set.
- **TipTap 3 with StarterKit parity**: Link/Underline/TrailingNode/ListKeymap disabled to match the v2 schema.
- **Build-time Firebase config**: `VITE_FIREBASE_*` env vars from `.env.local` locally and GitHub Actions secrets for releases; `src/firebase-config.ts` only maps them.

## Known limitations

- Prototype rules are open by design; live sessions require a project with anonymous access (see above).
- One user document per browser profile: two tabs overwrite each other's cursor.
- Closing a tab stops its subscription but leaves the user document until an explicit leave.
- Inactive tabs do not receive updates retroactively; there is no catch-up fetch.
- MV3 worker sleep can miss snapshots until the next command.
- Selection highlighting only handles text fully inside one text node.
- Messages are not scoped by URL.
