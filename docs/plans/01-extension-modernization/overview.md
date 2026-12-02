---
type: Plan
title: Extension modernization — Vite 8, TypeScript, reference architecture
description: Migrate the prototype from dead Vite 2 tooling to a modern dual-target TypeScript extension with typed background services and shadow-DOM isolation.
tags: [plan, tooling, migration, vite, typescript, browser-extension]
timestamp: 2026-12-02T18:47:40+01:00
---

> Living, transient planning doc. Status is self-documented per phase below; update it immediately after each phase completes, before moving to the next.

# Extension Modernization

## Context

The extension no longer installs or builds on a current toolchain. `vite@2.9`, `vite-plugin-chrome-extension@0.0.7`, and a pnpm-8 lockfile are dead ends: pnpm 10 refuses the lockfile, `npm ci` rejects the stale `package-lock.json`, and a fresh resolve fails on an unpublished `@babel/helper-string-parser` version. Only `npx -y pnpm@8 install --frozen-lockfile` still works, and the manifest is Chrome-only despite the README claiming Firefox.

The runtime also carries structural debt: every context initializes its own Firebase app, the content script leaks unscoped CSS into every host page, all realtime listeners live in the MV3 worker with no restart recovery, session leave does nothing, and the content script writes remote HTML with `v-html`. The author's newer extension (`obsidian-search-for-web`) demonstrates a maintainable pattern: manifest-driven dual-target builds, typed `@webext-core` services, a storage-synced reactive store, and shadow-DOM isolation.

## Scope

**Included**

- Replace the build stack with Vite 8 + `vite-plugin-web-extension`, producing `dist/chrome` (MV3) and `dist/firefox` (MV2).
- Update all dependencies to current stable majors: Vue 3.5, Firebase 13, Tiptap 3, sass 1.108, `webextension-polyfill` 0.12.
- Convert the codebase to strict TypeScript, with every Options API component rewritten to `<script setup lang="ts">` Composition API.
- Adopt the reference architecture: `config`/`storage`/`store`, typed `@webext-core/proxy-service` background services, typed `@webext-core/messaging` push updates, `@webext-core/isolated-element` for the in-page UI.
- Fix defects that the rewrite would otherwise bake in: create/leave lifecycle, broken user link, duplicated listeners/timers, ignored update interval, unsanitized remote HTML, unscoped CSS.
- Add a Playwright smoke suite that loads the built Chrome extension and exercises a real page plus the popup.

**Excluded**

- New product features, visual redesign, Tailwind adoption, or an options page (the existing one is a stub and is removed).
- Firebase Auth, security rules, or a local emulator. The committed project remains a shared, unauthenticated backend.
- Store publishing/zipping, the `scraper/` research package, and cross-device sync semantics.
- Per-tab user identity. One profile still has one user document, so two tabs of the same browser continue to overwrite each other's cursor; changing that needs a data-model decision, not a tooling migration.

## Constraints and approach

**Build tool — `vite-plugin-web-extension` (chosen).** It matches the reference, treats `src/manifest.json` as the entrypoint, and handles `{{chrome}}`/`{{firefox}}` keys plus content-script CSS. Alternatives: WXT (more batteries, new project layout, migration cost) and CRXJS (Chrome-centric, weaker MV2 story). Neither buys enough for a prototype. Vite 8 is Rolldown-based: the plugin requires `manifest: 'src/manifest.json'`, and setting `build.rolldownOptions` alongside the plugin's `build.rollupOptions` silently breaks entrypoint resolution — leave both untouched.

**Code migration — full TypeScript in one pass (chosen).** The user wants reference parity, including replacing every Options API component with `<script setup lang="ts">`. Incremental JS-with-types was rejected: it would leave two idiomatic styles and defer the expensive part. The port is phased so the build stays shippable after every phase. TypeScript is pinned to `~5.9.3` because TypeScript 7 is the native rewrite and `vue-tsc` 3.x cannot load it.

**Realtime — background-owned Firestore service + typed tab messaging (chosen).** One Firebase app in the background, one set of `onSnapshot` listeners, commands over `@webext-core/proxy-service` 3.x (`registerService` + `createProxyService`, not the removed `defineProxyService`), updates pushed to subscribed tabs over `@webext-core/messaging` (`sendMessage(..., tabId)`). Alternative: per-tab listeners in content scripts, which is simpler and survives worker eviction but duplicates Firebase clients and diverges from the reference. Trade-off accepted: the background must track tab subscriptions, clean up on `tabs.onRemoved`, and rehydrate watchers from `storage.local` after MV3 worker eviction. Updates emitted while the worker is asleep can be missed until the next command; this is documented, not hidden.

**CSS isolation — shadow DOM with inline CSS (chosen).** All in-page UI mounts into `createIsolatedElement` with `css: { textContent }` from `import contentCss from "@/style/content.scss?inline"`. This avoids the reference's global `content_scripts[].css` injection, which we do not need because no UI is rendered into the host page. Host-page text highlighting stays outside the shadow root by design.

**Icons — inline SVG from the existing set (chosen).** `vue-icomoon` is unmaintained since 2023 and its package `exports` hides its declarations from modern `moduleResolution`. A small typed renderer over the existing 24 KB `selection.json` removes the dependency while keeping the icon set as a plain data import.

**Store — `@vueuse/core` watchers over `chrome.storage.sync` (chosen).** Defaults live in `config.ts`, storage access in `storage.ts`, one reactive singleton in `store.ts`. The popup stops using a detached copy and consumes the same store.

## DSGVO & Security

The extension processes personal data: display name, cursor position, current page URL, selected page text, chat messages, and a persistent random user ID. All of it is written to the shared, unauthenticated Firebase project configured in source. There is no retention policy, no deletion API beyond the UI, and anyone with a session ID can read and write the session. This migration does not change that trust model; it must not silently worsen it.

Risks and mitigations in this plan:

- **Stored XSS in chat/shape text.** Remote HTML is rendered with `v-html` today. Phase 7 sanitizes with DOMPurify before rendering and keeps the URL-linkify transform on the sanitized result. This is a behavior change only for malicious input.
- **CSS/attribute injection via user color.** The selection highlighter interpolates `user.color` into a `style` attribute. Phase 8 validates colors against a hex pattern and sets styles through the DOM instead of string interpolation.
- **Host-page DOM destruction by selection highlighting.** The current highlighter rewrites `innerHTML`/`outerHTML` of arbitrary page elements every update. Phase 8 wraps text nodes with `Range` instead, so page listeners and framework state survive.
- **Clipboard and prompts.** Creating/copying a session uses `alert`/`prompt` and `navigator.clipboard`; the manifest keeps `clipboardWrite` optional. No change.
- **Data retention and authorization.** Out of scope, explicitly: adding Firebase rules, auth, or expiry is a follow-up decision with the project owner. The plan must not be read as making the backend safe for public use.

## Applicable skills

- `coding-standards` (+ `references/javascript.md`, `vue-components.md`, `vue-composables.md`, `vue-migration-options-to-composition.md`) — phases 2 and 5–8.
- `playwright-cli` — phase 9 (extension launch, persistent context, shadow-DOM assertions).
- `run-tests` — phases 9–10.
- `write-docs` — phase 11 and the overview/index/log upkeep.

## Phase status

- [Phase 1: Toolchain and dual-target build](phase-1-toolchain.md) — done
- [Phase 2: TypeScript foundation, storage and store](phase-2-foundation.md) — done
- [Phase 3: Background session service and typed messaging](phase-3-background-service.md) — done
- [Phase 4: Shadow-DOM mount and CSS isolation](phase-4-shadow-dom.md) — done
- [Phase 5: Shell and primitive components](phase-5-components.md) — done
- [Phase 6: Shapes and Tiptap editor](phase-6-shapes.md) — done
- [Phase 7: Messages and HTML sanitization](phase-7-messages.md) — done
- [Phase 8: Session, selection and follow lifecycle](phase-8-lifecycle.md) — open
- [Phase 9: Playwright smoke suite](phase-9-e2e.md) — open
- [Phase 10: Testing and verification](phase-10-testing.md) — open
- [Phase 11: Documentation and plan retirement](phase-11-docs.md) — open

## Execution graph

```text
Max parallel width: 2

| Wave | Phases | Touches |
|---|---|---|
| 1 | 1 | package.json, pnpm-lock.yaml, pnpm-workspace.yaml, package-lock.json, vite.config.js, vite.config.ts, src/manifest.json, public/assets/, src/assets/*.png, src/assets/vue.svg, src/popup/popup.html, src/content-scripts/main.js, src/popup/popup.js, src/components/Shapes.vue, src/style/main.css, src/browser-polyfill.js, src/options/, src/components/Options.vue, .gitignore |
| 2 | 2, 4 | tsconfig.json, tsconfig.node.json, src/env.d.ts, src/types.ts, src/config.ts, src/storage.ts, src/store.ts, src/store.js, src/lib/id.ts, src/lib/coordinates.ts, src/lib/url.ts, src/service.js, src/background.js, src/content-scripts/main.js, src/content-scripts/main.ts, src/style/content.scss, src/components/App.vue, src/components/Messages.vue, src/components/Shapes.vue, src/components/Draggable.vue, src/components/UserCursor.vue |
| 3 | 3 | src/background.js, src/background.ts, src/firebase.js, src/background-services/, src/messaging.ts, src/session.ts, src/service.js, src/components/Shapes.vue, src/components/Messages.vue, src/components/Editor.vue |
| 4 | 5 | src/components/App.vue, src/components/Draggable.vue, src/components/Icon.vue, src/components/UserCursor.vue, src/components/UserScrollFollow.vue, src/components/Editor.vue, src/components/Popup.vue, src/popup/popup.html, src/popup/popup.css, src/lib/users.ts, src/lib/tabs.ts, package.json, pnpm-lock.yaml |
| 5 | 6, 7 | src/components/Shapes.vue, src/lib/shapes.ts, src/components/Messages.vue, src/lib/messages.ts |
| 6 | 8 | src/components/App.vue, src/session.ts, src/lib/selection.ts, src/lib/session-actions.ts, src/composables/, src/background.ts, src/background-services/session-service.ts, src/service.js |
| 7 | 9 | tests/, playwright.config.ts, package.json, pnpm-lock.yaml, .gitignore |
| 8 | 10 | docs/plans/01-extension-modernization/overview.md |
| 9 | 11 | Readme.md, AGENTS.md, docs/, package.json |
```

Wave 2 (foundation + shadow mount) and wave 5 (shapes + messages) are the parallel pairs. Phases 3 and 5 are serialized because both touch `Editor.vue`; `/implement-plan` can still split waves 2 and 5.

## Code size baseline

Measured at baseline commit `edb0740` before any migration work. Final comparison goes in phase 10 and the feature doc.

- Command: `node loc-count.mjs --ref HEAD --area src --json docs/plans/01-extension-modernization/loc-baseline.json`
- Rules: version 1; code lines exclude blank lines and comments.

| Group | Files | Lines | Code lines | Words (with comments) | Words (code only) |
|---|---:|---:|---:|---:|---:|
| src | 21 | 3777 | 2999 | 9927 | 7306 |
| all | 25 | 4106 | 3242 | 10837 | 7975 |
| scraper (excluded from migration) | 3 | 277 | 198 | 784 | 554 |

No test code exists at baseline. Expect code lines to grow in the `src` core (typed services, composables, tests) while `browser-polyfill.js` (1,269 lines), dead options code, and duplicated Firebase setup disappear; the final reading belongs in phase 10.

## Verification

- **Static:** `pnpm check-types` (vue-tsc, strict) and `pnpm build` (both targets) after every phase.
- **Manifest/file validation:** a small script or Playwright assertion checks that every file referenced by `dist/{chrome,firefox}/manifest.json` exists and that Chrome is MV3 / Firefox is MV2.
- **Runtime seam:** Playwright loads `dist/chrome` as an unpacked extension in Chromium, opens a local HTTP test page, asserts the shadow host mounts, the sidebar/popup render, creating a session reaches Firestore, and no uncaught console errors occur. This is the one seam; unit tests for pure helpers are not added in this plan (the user chose the runtime smoke seam).
- **Manual parity checks:** two browser profiles in one session; cursor, follow, shapes, messages, selection highlight; extension reload does not duplicate listeners; leave removes the user document.

## Known issues deliberately left open

- Messages are not scoped by URL, and remote cursors/shapes are filtered by exact `location.href` only.
- Inactive tabs only receive updates after subscribing; there is no catch-up fetch on activation.
- MV3 may suspend the service worker between commands; watchers rehydrate on the next command, but updates emitted during the sleep window can be missed.
- One `userId` per profile means multiple tabs overwrite one user document.
- Session IDs are bearer tokens; anyone with one can join.
- `sessions/{id}` has no cleanup/expiry policy.
