# AGENTS.md

Chrome MV3 + Firefox MV2 collaborative browsing extension. Vue 3 Composition API + strict TypeScript, Vite 8, `vite-plugin-web-extension`, Firebase in the background, shadow-DOM content UI. Prototype, not production.

## Commands

```bash
pnpm install                 # pnpm 10; Node >= 22.12
pnpm check-types             # vue-tsc --noEmit
pnpm build                   # dist/chrome (MV3) + dist/firefox (MV2)
pnpm build:chrome            # one target
pnpm test:e2e                # builds both, runs Playwright
pnpm release:artifacts       # build both + all three zips
pnpm dev / pnpm dev:firefox  # watch build (no HMR; reload extension + page)
```

Toolchain constraints:

- TypeScript is pinned to `~5.9.3`; TypeScript 7 breaks `vue-tsc` 3.x.
- Vite 8 is Rolldown-based. Leave `build.rollupOptions` and `build.rolldownOptions` unset; the plugin owns entry configuration and a sibling `rolldownOptions` silently breaks it.
- `src/manifest.json` is the entrypoint. `{{chrome}}`/`{{firefox}}` keys are resolved by the plugin; the version comes from `package.json`. Output keeps the `src/` prefix (`dist/chrome/src/content-scripts/main.js`).

## Layout

- `src/background.ts` + `src/background-services/` — one Firebase app, `SessionService`, `onSnapshot` watchers, tab subscriptions, MV3 rehydration from `storage.local`.
- `src/session.ts` — content-side proxy facade and `session:*` push listeners.
- `src/session-contract.ts` / `src/messaging.ts` — types-only service contract and the typed messaging protocol.
- `src/config.ts`, `src/storage.ts`, `src/store.ts` — persisted defaults/migration, `storage.sync` access, reactive singleton.
- `src/content-scripts/main.ts` — open shadow host + overlay, mounts `App`.
- `src/style/content.scss` — every in-page style; imported with `?inline`, inlined into the shadow root. No `content_scripts[].css`, no host-page leakage.
- `src/components/` — `<script setup lang="ts">` only; icons come from `selection.json` via `Icon.vue`.
- `src/lib/` + `src/composables/` — pure helpers and lifecycle (selection ranges, coordinates, shapes, messages, follow, session).
- `scraper/` — standalone Selenium research package; never merge its deps into the root.

## Conventions that matter

- Add a persisted setting in `PersistedSettings` (`src/types.ts`), the defaults + coercion/pick helpers (`src/config.ts`), and consume it from `src/store.ts`. Runtime-only state is not persisted.
- Commands go through `createProxyService`/`registerService` (`@webext-core/proxy-service` 3.x); background snapshots are pushed with `sendMessage('session:*', data, tabId)`. Popup page actions are `ui:*` messages to the active tab.
- Coordinates are normalized `0..1`: x / `innerWidth`, y / `getWindowTotalHeight()`. Never store pixels. Shapes/cursors filter by exact `window.location.href`.
- Keep all in-page selectors in `content.scss` under `.col-ex-`; the overlay host is `position:absolute` at the document origin and shapes teleport inside the shadow root. `:host` sets a 16px base and the build converts rem to em, so host root font sizes do not shrink the UI.
- Do not reintroduce `service.js`, `sendToRuntime`, `addExtensionMessageListener`, Options API components, `vue-icomoon`, or `console.log`.
- Chat HTML is sanitized with DOMPurify and linkified by DOM construction; never pass remote HTML to `v-html` directly.
- Tests use Playwright's bundled Chromium (`channel: "chromium"`), headless, with the extension path under `/home`. Snap Chromium cannot read `/tmp`.
- Commit subjects use `[TASK]`, `[BUGFIX]`, `[RELEASE]` prefixes (see `git log`), not Conventional Commits.

## Backend and config

`src/firebase-config.ts` maps `VITE_FIREBASE_*` env vars at build time. For local builds copy `env.example` to `.env.local` and fill it; release builds read the same names from GitHub Actions secrets. Never commit `.env.local`. Firestore layout: `sessions/{id}/{users|shapes|messages}`. The checked-in [firestore.rules](firestore.rules) is the anonymous prototype rule set; the original time-boxed rule expired in 2023 and caused `403 PERMISSION_DENIED`. Live sessions require your own project/rules or the PocketBase adapter in [docs/plans/02-backend-adapter.md](docs/plans/02-backend-adapter.md).

Architecture and decisions: [docs/features/extension-architecture.md](docs/features/extension-architecture.md).
