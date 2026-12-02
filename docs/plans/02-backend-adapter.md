---
type: Plan
title: Backend adapter — Firebase and PocketBase behind one seam
description: Move all sync I/O behind a session-scoped TypeScript backend adapter after the modernization lands, keep Firestore, and add a self-hosted PocketBase backend with SSE realtime and a service-worker keepalive.
tags: [backend, pocketbase, firebase, adapter, realtime, extension]
timestamp: 2026-12-02T20:10:00+01:00
phases:
  - id: 1
    depends_on: []
    touches: [src/backends/, src/background-services/, src/types.ts]
  - id: 2
    depends_on: [1]
    touches: [src/backends/, src/background.ts, src/background-services/, src/config.ts, src/storage.ts, src/messaging.ts, src/components/Popup.vue, src/manifest.json]
  - id: 3
    depends_on: [2]
    touches: [src/backends/, pocketbase/pb_migrations/]
  - id: 4
    depends_on: [3]
    touches: [src/backends/, src/background-services/, src/messaging.ts]
  - id: 5
    depends_on: [2, 4]
    touches: [src/backends/, src/background.ts, src/content-scripts/main.ts]
  - id: 6
    depends_on: [1, 3, 4]
    touches: [tests/contract/, package.json, tsconfig.json]
  - id: 7
    depends_on: [1, 2, 3, 4, 5, 6]
    touches: [docs/, Readme.md]
---

> Living, transient planning doc. Status is self-documented per phase below; update it immediately after each phase completes, before moving to the next.

# Context

Self-hosting is the point of the request: a PocketBase instance the author (or a reviewer of the thesis) controls, without a Google account and without a third-party project. The domain is small and identical in both systems — a session with three child collections (`users`, `shapes`, `messages`), client-generated 15-character ids, whole-array watchers, no queries, no joins, no auth — which is a narrow enough seam to make a real adapter cheap.

Today that seam does not exist: one `src/firebase.js` hard-codes a Firebase config at import time and mixes SDK setup, generic Firestore helpers, session-domain operations and snapshot bookkeeping. Every context initializes its own app.

**Prerequisite:** [Extension architecture](/features/extension-architecture.md) is the output this plan builds on. It already does the expensive part of this plan's groundwork, and this plan is written against that architecture, not against today's tree. It is **not** all-or-nothing — the requirement is per phase:

| This plan's phase | Needs from modernization | Why |
|---|---|---|
| 1 | phases 1–3 (done) | the seam is extracted from `SessionService`, which only exists from phase 3 |
| 2 | 8 | phase 8 rewrites `background.ts` and `session-service.ts` and deletes `src/service.js` — the same files |
| 3 | 8 (through phase 2) | builds on the same service wiring |
| 4 | 8 + 9 | phase 8 finishes the position loop (`updateInterval` clamp); phase 9 is the Firestore regression net you want before touching realtime |
| 5 | 8 | `background.ts` is rewritten there |
| 6 | 9 and 11 | phase 9 creates `tests/` and the test scripts, phase 11 owns the final `package.json` script set |
| 7 | 11 | phase 11 rewrites `docs/`, `Readme.md`, `AGENTS.md` and deletes this plan's link target (plan 01) |

The real gate is **phase 8**, not the whole plan. Phase 1 is unblocked as soon as modernization phase 3 is in the tree.

From that plan this one uses the typed entities in `src/types.ts`, the `config`/`storage`/`store` triple, `src/lib/id.ts`, and above all `SessionService` in `src/background-services/`, which already owns every Firestore call, the tab subscription set, the `storage.local` rehydration and the push events — with Firestore itself already isolated in `src/background-services/firebase.ts` behind `setDocument`/`deleteDocument`/`watchCollection`.

So the layering after modernization is

```text
content script / popup  →  proxy-service client  →  SessionService  →  ??? remote I/O
```

and the last hop is the only thing this plan replaces. Done the other way round, every adapter would be written twice.

# Scope

**In scope**

- A session-scoped backend contract in TypeScript, two adapters (Firestore, PocketBase), and a selector the session service talks to.
- Runtime backend selection plus PocketBase connection settings, split correctly across sync and local storage.
- A PocketBase schema (collections, fields, API rules) committed as a reproducible migration.
- PocketBase realtime over SSE (fetch stream) inside the background service, plus the Chrome MV3 keepalive that makes it survive.
- One contract test suite, no new dependencies.

**Explicitly out of scope**

- Data migration between Firestore and PocketBase. The two systems stay independent; a session id is meaningless in the other backend.
- Authentication. PocketBase runs with public API rules — see DSGVO & Security for the price, and for why this is a deliberate, documented regression rather than a silent one.
- Re-running modernization work: no toolchain, store, component or messaging changes beyond the settings fields and the `backend:status` event in phase 2.
- Production hardening of PocketBase (TLS, backups, retention jobs), publishing, and the `scraper/` package.
- Per-tab user identity. One profile still has one user document, exactly as modernization leaves it.

# Constraints

- **Post-modernization toolchain.** Vite 8, Vue 3.5, Firebase 13 (modular API), TypeScript strict with `vue-tsc`, pnpm 10. `pnpm check-types` and `pnpm build` (both targets) are the project gates.
- **Two runtimes, one adapter.** Chrome MV3 runs the background as a service worker; Firefox MV2 runs it as a background page. `EventSource` exists in the Firefox page but not in the Chrome worker, so the PocketBase realtime client is a raw `fetch` stream in both — one code path, no branch on target.
- **No `pocketbase` SDK.** Its realtime needs `EventSource` and its `authStore` needs `localStorage`, neither of which exists in an MV3 worker. A raw `fetch` implementation is smaller, target-neutral, and keeps the dependency count unchanged.
- **Single background bundle.** Both adapters are statically imported by the background entry. `vite-plugin-web-extension` could emit chunks, but a dynamic import adds a chunk-loading failure mode in the MV2 background scripts for no benefit — the Firestore SDK is already in that bundle either way.
- **Id shape is load-bearing.** `getRandId()` (now `src/lib/id.ts`) yields 15 base36 characters, which is exactly the shape PocketBase accepts for an optional custom record id, so the entity `id` becomes the record id instead of a parallel column. Modernization must not change the generator; if it does (e.g. `crypto.randomUUID()`), the PocketBase adapter needs an explicit mapping and the schema a `client_id` text field with a unique index. Phase 1 asserts the shape.
- **Numeric timestamps stay numeric.** `date` remains epoch-ms `number` so `new Date(...)` and the numeric sort in the messages component keep working; PocketBase `date` fields are RFC 3399 strings and would silently reorder the chat.
- **Storage areas differ.** `backend` belongs in `storage.sync` (same choice on every device); `pocketbaseUrl` belongs in `storage.local`, because a self-hosted `http://localhost:8090` synced to another device is simply wrong. Host permissions are per-device in any case. `src/storage.ts` currently only wraps the sync area, so the local area is a small, explicit addition there — with precedent: modernization phase 8 already rehydrates the active session from `storage.local`.
- **PocketBase realtime topics cannot filter by field.** The Web API accepts `collection/*` or `collection/recordId` only, so a client subscribed to `session_users/*` receives every session's cursors and filters by the `session` field client-side. Accepted for a prototype; the session-record-presence alternative is named under risks.
- **PocketBase validates relations.** A child record cannot reference a session that does not exist. Modernization's `joinSession` is deliberately permissive (it writes the user document even when the session metadata is missing) — Firestore allows that, PocketBase does not. The PocketBase adapter therefore upserts the session record before the first child write.
- **Session deletion leaves the UI.** Modernization phase 3 replaces session deletion with `leaveSession` (delete the caller's user document). `deleteSession` survives in the contract for cleanup and tests, not because a button calls it.

## Approaches considered

**A. Two adapters behind one contract (chosen).** `src/backends/` holds `types.ts` (the contract), `firebase.ts`, `pocketbase.ts`, `sse.ts`, and a thin `index.ts` selector. `SessionService` keeps its commands, its active-session bookkeeping and its tab fan-out; only its remote I/O moves. The deletion test is positive: delete the seam and every call site re-implements config lookup, id mapping, session filtering, retry and status handling. It also gives backend parity a test surface, which the E2E suite cannot provide.

**B. Branch inside `session-service.ts`.** `if (backend === 'pocketbase')` per method. Rejected: two storage dialects in one service, no seam to test, and the Firestore path degrades with every addition.

**C. Port to PocketBase, delete Firestore.** Smallest result and the best bundle, but it throws away the working deployed path, removes the A/B comparison for the thesis evaluation, and contradicts the chosen "keep both, switchable" scope.

Trade-off taken with A: the app ships a Firestore SDK it may not use. Mitigated because only the background entry imports the adapters.

# DSGVO & Security

**Personal data touched.** Display names (freely chosen, often real names), cursor coordinates, selected text from arbitrary pages (`selectedText` is sent on every position write — page text can contain names, addresses, credentials), chat messages, and the full URL of the active tab including query strings. The last two together are a communication record plus browsing history, sent to whichever server is configured. `userId`, `sessionId` and `name` are additionally synced to the browser vendor's cloud via `storage.sync` — that predates both plans and belongs in the thesis text.

**Authorization model.** The session id is the only secret: 15 base36 characters, a pure bearer capability, no authentication anywhere. Firestore's model is "you must know the path". **PocketBase's public list rules are strictly weaker:** `GET /api/collections/session_users/records` returns every session's users, URLs and selected text to anyone who can reach the server, without knowing a session id, and a `session_users/*` subscription broadcasts every session's traffic to every connected client.

The modernization plan states that its migration "must not silently worsen" this trust model. This plan does not touch Firestore's model, but the PocketBase path would — so it is written down here, with a recommendation rather than a shrug:

| Risk | Recommendation |
|---|---|
| Public PocketBase rules make the data enumerable by anyone who can reach the instance | Keep the instance bound to localhost or a private network for the evaluation, and use synthetic data there. This is a condition of shipping the public-rule variant, not a nice-to-have. |
| Full URLs are browsing-history data | Decide it as a product trade-off, not a free win: sending `origin + pathname` shrinks the exposure but conflates query-string variants of a page, which breaks exact-href cursor filtering and page-jump for them. Either keep the exact href and treat it as browsing history in the consent text, or accept the conflation. Do not change it silently while "adding a backend". |
| Selected text is exfiltration-grade | Cap its length in the adapter and stop sending it when `syncOn` is off. The capability itself (sharing selections) is the feature; the payload just needs a bound. |
| No retention, no deletion concept | Enable cascade delete on the session relation so deleting a session removes its children, and note a scheduled cleanup for abandoned sessions. |
| The public-rule choice would need revisiting before any public exposure | Named follow-up (not this plan): an anonymous auth collection plus a `listRule` of `@request.auth.id != ""`, which is coarse but no longer world-readable. This is the same deferred "auth and rules" decision modernization hands to the project owner; do not let the PocketBase instance become the accidental answer. |
| Credentials in a bundle | The PocketBase URL lives in settings, never in source. No superuser token is ever embedded; the prototype uses anonymous public access only. |
| Third-party transfer | Self-hosting is the mitigation for the Firestore transfer. The README must state which server the data goes to and who operates it. |

Legal basis is a thesis prototype with the author's own data and invited participants; that still requires informed participation and no real third-party page content.

# Applicable skills

- `coding-standards` (+ `principles`) — TypeScript module conventions for `src/backends/`, contract design per the deep-modules principle.
- `chrome-devtools-cli` — service-worker lifetime, SSE stream, CORS and permission behaviour in a real Chrome, not by reading code.
- `run-tests` — phase 6, and keeping the modernization Playwright suite green.
- `write-docs` — phase 7 and the feature doc the plan folds into.

# Phases

- [Phase 1: Extract the sync seam](02-backend-adapter.md#phase-1--extract-the-sync-seam) — open
- [Phase 2: Backend selection, connection settings and status](02-backend-adapter.md#phase-2--backend-selection-connection-settings-and-status) — open
- [Phase 3: PocketBase collections, migration and CRUD adapter](02-backend-adapter.md#phase-3--pocketbase-collections-migration-and-crud-adapter) — open
- [Phase 4: PocketBase realtime over SSE](02-backend-adapter.md#phase-4--pocketbase-realtime-over-sse) — open
- [Phase 5: Chrome MV3 lifetime and self-healing reconnects](02-backend-adapter.md#phase-5--chrome-mv3-lifetime-and-self-healing-reconnects) — open
- [Phase 6: Contract test suite](02-backend-adapter.md#phase-6--contract-test-suite) — open
- [Phase 7: Documentation and plan retirement](02-backend-adapter.md#phase-7--documentation-and-plan-retirement) — open

# Execution graph

<!-- regenerate with: node ~/.agents/skills/plan/scripts/plan-graph.mjs docs/plans/02-backend-adapter.md -->

Max parallel width: 2

| Wave | Phases | Touches |
|---|---|---|
| 1 | 1 | src/backends/, src/background-services/, src/types.ts |
| 2 | 2 | src/backends/, src/background.ts, src/background-services/, src/config.ts, src/storage.ts, src/messaging.ts, src/components/Popup.vue, src/manifest.json |
| 3 | 3 | src/backends/, pocketbase/pb_migrations/ |
| 4 | 4 | src/backends/, src/background-services/, src/messaging.ts |
| 5 | 5, 6 | src/backends/, src/background.ts, src/content-scripts/main.ts, tests/contract/, package.json, tsconfig.json |
| 6 | 7 | docs/, Readme.md |

The graph is nearly linear because `src/backends/` is the one hotspot: every phase adds to it, so an earlier split ("prefactoring") would buy little — the contract itself has to exist before either adapter does. The single parallel opportunity is wave 5: the contract test suite (phase 6) is independent of the Chrome keepalive (phase 5) and touches only `tests/contract/`, `package.json` and `tsconfig.json`.

# Code size baseline

**Re-measure at plan start.** The numbers below describe the tree *before* modernization and are informational only: after the TypeScript migration the line counts shift by a different mechanism than this refactor, so comparing against them would attribute the modernization's growth to this plan. Phase 1 runs

```bash
node ~/.agents/skills/plan/scripts/loc-count.mjs --area src --json docs/plans/loc-baseline.json
```

at the modernization-complete commit and replaces this section with the fresh output. Phase 7 compares against that file.

Reference (pre-modernization, `edb0740`): `src` — 21 files, 3777 lines, 2999 code lines, 0 test files.

# Verification

**Project gates after every phase:** `pnpm check-types` (vue-tsc, strict) and `pnpm build` (Chrome + Firefox). The modernization Playwright smoke suite must stay green — it is the end-to-end seam and proves the Firestore path did not regress.

**Test seam (confirmed):** the adapter contract. Both adapters are factories that accept their dependencies (`fetch` + `baseUrl`, or the Firestore SDK module), so tests instantiate them with fakes and assert the same documented behaviour: id mapping, create/upsert idempotency, full-array watchers that emit on connect, session filtering, unsubscribe, and status transitions. Run with `node --test tests/contract/` — no dependency, no browser, no network. Node's type stripping reads the `.ts` sources directly (Node ≥ 22.12 per the modernized `engines`, verified on 26). This is a second seam next to Playwright on purpose: the E2E suite cannot prove that two backends behave identically across the id/delete/reconnect matrix.

**Manual gate per phase:** two browser profiles (Chromium + Firefox), one session, observe cursor, message, shape, selection and page-jump. `chrome-devtools-cli` attaches to the service worker for the SSE and lifetime checks. Each phase states the observation that would show its claim false; "it compiles" is not verification.

---

## Phase 1 — Extract the sync seam

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** none — modernization phases 1–3 are in the tree. Running it before modernization phase 8 is possible, but phase 8 then lands on top of the adapter and has to be re-read against it; the cheaper order is 8 first.

**Goal:** put a typed contract where `SessionService`'s remote I/O is, with exactly one real adapter behind it. No user-visible change.

**Changes**

- `src/backends/types.ts` — the contract every caller and adapter shares:

  ```text
  SyncBackend = {
    name: 'firebase' | 'pocketbase'
    connect(config: BackendConfig): Promise<void>
    disconnect(): Promise<void>
    onStatus(cb: (status: BackendStatus) => void): () => void
    createSession(sessionId: SessionId, meta: { createdAt: number }): Promise<void>
    deleteSession(sessionId): Promise<void>
    upsertUser({ sessionId, user: RemoteUser }): Promise<void>
    upsertShape({ sessionId, shape: Shape }): Promise<void>
    upsertMessage({ sessionId, message: Message }): Promise<void>
    deleteUser({ sessionId, userId }): Promise<void>
    deleteShape({ sessionId, shapeId }): Promise<void>
    deleteMessage({ sessionId, messageId }): Promise<void>
    watchUsers(sessionId, onChange: (users: RemoteUser[]) => void): Unsubscribe
    watchShapes(...), watchMessages(...)
  }
  ```

  Interface rules, stated once here rather than in each adapter: reuse `RemoteUser`, `Shape`, `Message`, `SessionId` from `src/types.ts` (do not redeclare them); ids come from the entity; every watcher emits the full current array once on subscribe; `onChange` receives records whose `id` is the record id; `disconnect()` cancels all watchers and streams; `BackendStatus` is `'connecting' | 'online' | 'offline' | 'error'` plus an optional message.
- `src/backends/firebase.ts` — the adapter, built on the already-isolated `src/background-services/firebase.ts` (`setDocument`, `deleteDocument`, `watchCollection`): move that module under `src/backends/` and implement the contract above on top of it, with its helpers injected (`createFirebaseBackend({ store })`) so tests can pass a fake. One unsubscribe set per adapter instance instead of fields on the service.
- `src/backends/index.ts` — selector: builds the configured adapter, re-exports the contract.
- `src/background-services/session-service.ts` — keeps commands, the active session id, the `Set<number>` of subscribed tabs, `tabs.onRemoved` cleanup and the three broadcasts; its bodies now call the adapter. This is a move, not a redesign. The service keeps generating session ids with `getRandId()` and passes them in — the adapter never invents ids, because PocketBase only accepts client ids of exactly that shape.
- Subtract what is left over: no backend import in a component or the content script, no unused helper, no `getSession`-style dead path. Assert `getRandId()` still yields 15 base36 characters (the PocketBase id constraint above) instead of re-moving it — modernization phase 2 already did that.

**Data structures:** `SyncBackend`, `BackendStatus`, `BackendConfig`; entity types stay in `src/types.ts`.

**Verification**

- `pnpm check-types` and `pnpm build` green; `rg "firebase" src/components src/content-scripts` empty.
- Playwright smoke suite green.
- Manual two-profile smoke on Firestore: join, cursor, message, shape, selection. The falsifying observation: any behaviour that differs from the modernization baseline.
- Id check: generate 1000 ids, assert `^[a-z0-9]{15}$`. If the generator changed, stop and add the mapping instead of shipping.

**Demo:** the sync layer is a module, not a fact; nothing user-visible changed.

---

## Phase 2 — Backend selection, connection settings and status

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** modernization phase 8 is done — it rewrites `src/background.ts` and `session-service.ts` and deletes `src/service.js`, the same files this phase edits.

**Goal:** make the backend a setting and make a broken connection visible instead of silent.

**Changes**

- `src/config.ts` — `backend: 'firebase'` and `pocketbaseUrl: ''` defaults; `src/storage.ts` — `backend` in the existing sync storage, `pocketbaseUrl` in a **local** area (`defineExtensionStorage<DeviceConfig>(browser.storage.local)`), both watched. Both keys are new, so they need defaults, not a migration step.
- `src/components/Popup.vue` — backend select, PocketBase URL field, "Check connection" button (`GET /api/health`), and a status line fed by the service. Saving a PocketBase URL requests the host permission from that click (`browser.permissions.request({ origins: [new URL(url).origin + '/*'] })`) — a user gesture is required, and the popup is where the gesture exists.
- `src/manifest.json` — templated optional host permissions for both targets: `{{chrome}}.optional_host_permissions` (MV3) and `{{firefox}}.optional_permissions` origins (MV2). No new required permissions; Firefox also requires the runtime grant before a background fetch is allowed.
- `src/backends/index.ts`, `src/background-services/session-service.ts`, `src/background.ts` — on startup and on change of `backend`/`pocketbaseUrl`: `disconnect()` the old adapter, build the new one, re-connect, re-arm the watchers for the active session. The status transition is a new typed event in `src/messaging.ts` (`'backend:status'`) so the popup and the content scripts reuse the existing push mechanism instead of a second channel.
- Switching backends must not silently drop the user out of a session: the stored `sessionId` stays, the other backend simply has no such session, and the status line says so.

**Data structures:** `backend: 'firebase' | 'pocketbase'`, `pocketbaseUrl: string`, `backendStatus: BackendStatus`, `backendMessage?: string`.

**Verification**

- Switching to PocketBase with an unreachable URL shows `error` with the HTTP/host message in the popup — the observation that falsifies "errors are silent".
- Switching back to Firestore restores sync without reloading the extension.
- Chrome: the permission prompt appears on save; declining leaves `error` rather than an unhandled rejection. Firefox: same, and the `moz-extension` origin is allowed by the PocketBase CORS settings (or `*`).
- `pocketbaseUrl` does not appear in `chrome.storage.sync` (inspect the extension storage) — the local-area decision is real.

**Demo:** a settings toggle decides where the data goes.

---

## Phase 3 — PocketBase collections, migration and CRUD adapter

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** phase 2 of this plan. No further modernization phase is needed.

**Goal:** read and write the session model against a real PocketBase instance, with no realtime yet.

**Changes**

- `pocketbase/pb_migrations/` — one JS migration creating four **base** collections (not `users`: that name is PocketBase's built-in auth collection):

  | collection | fields | notes |
  |---|---|---|
  | `sessions` | `createdAt` number | mirrors the `{ id, createdAt }` metadata modernization writes; id = session id |
  | `session_users` | `session` relation→sessions (max 1, cascadeDelete), `name` text, `mouseX` number, `mouseY` number, `selectedText` text, `url` text, `color` text | id = client `userId` |
  | `session_shapes` | `session` relation, `user` text, `left`/`top`/`width`/`height` number, `date` number, `url` text, `color` text | id = client shape id |
  | `session_messages` | `session` relation, `user` text, `text` text (high max — sanitized HTML from modernization phase 7), `date` number | id = client message id |

  API rules: list/view/create/update/delete = public (empty rule) on all four, per the DSGVO section. `url` and `selectedText` are `text`, not `url`/`email` fields, so `chrome://` pages and odd selections are not rejected by validation.
- `src/backends/pocketbase.ts` — `createPocketBaseBackend({ fetch, baseUrl })`, no other imports:
  - paths `/api/collections/{name}/records[...]`, filter `session = "<id>"` with escaped quotes, `perPage=200`, `sort=date` where relevant, `skipTotal=1`;
  - `createSession`: `POST` with `id`; a `400` reporting the id as taken counts as success — Firestore's `set` is idempotent, and joining re-runs on every page load;
  - `upsert*`: ensure the parent `sessions` record first (relation validation; the permissive `joinSession` cannot be ported as-is), then `PATCH` the record id with the whole object — the same overwrite semantics `setDoc` has, since the service always sends complete entities — and on `404` `POST` with the id; do not rely on `PUT .../records` upsert unless the deployed PocketBase version documents it;
  - `delete*`: `DELETE`; `404` resolves;
  - `connect`: `GET /api/health`, then one full list per collection so watchers can emit a first value.
- `src/backends/index.ts` — register the second adapter in the selector.

**Data structures:** the record mapping is a field-for-field rename plus `id`; no transformation layer, no `expand` (the app never needs the related session body).

**Verification**

- Create a session in the popup against a local PocketBase: the `sessions` row appears with the session id, a `session_users` row after joining. The observation that falsifies "upsert works": the row's `updated` changes on cursor movement and the row count stays 1.
- Join a session id that has no `sessions` record (the permissive path): the adapter creates it instead of failing with a relation error — this is the difference to Firestore that a naive port would miss.
- Two profiles, one PocketBase session: cursors and messages do not appear until reload (expected — no realtime yet); after reload both see the other's state. The first list response proves the filter.
- Deleting the session removes its children (cascade) — the observation that falsifies the schema, since Firestore did not cascade.
- Wrong URL, wrong rules (`403`) and an unreachable host each surface as `error` status, not an unhandled rejection.
- A message containing `<p>`/quotes round-trips unchanged (no double-encoding, no truncation).

**Demo:** a self-hosted PocketBase stores and returns a complete session.

---

## Phase 4 — PocketBase realtime over SSE

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** modernization phase 8 (the position loop with the `updateInterval` clamp) and phase 9 (the Playwright Firestore net) — both are what makes regressions in this phase detectable.

**Goal:** push updates instead of waiting for a reload, using the stream the worker can actually hold.

**Changes**

- `src/backends/sse.ts` — a small, dependency-free SSE reader over `fetch`: `text/event-stream`, `TextDecoder`, frames split on a blank line, `event:`/`data:` fields; yields `{ event, data }`, closes via `AbortController`. Handles frames split across chunks (the case that always breaks naive parsers).
- `src/backends/pocketbase.ts` — realtime wiring:
  - `GET /api/realtime` → wait for `PB_CONNECT` → `clientId`;
  - `POST /api/realtime { clientId, subscriptions: ['session_users/*', 'session_shapes/*', 'session_messages/*'] }`;
  - per `data` frame: parse, drop records whose `session !== currentSessionId`, update the cached array (insert/replace/delete by `id`), emit the full array;
  - on reconnect: re-fetch each collection, then emit — this is what makes a missed event harmless;
  - reconnect with capped backoff (1 s → 30 s), reset on success. Any close counts as reconnect; PocketBase also drops idle connections on its own after ~5 min.
- `src/background-services/session-service.ts` — subscribes once per session through the adapter and fans out to subscribed tabs over the existing `session:users|shapes|messages` events; no change to the command handlers. `src/messaging.ts` gains nothing unless the status event from phase 2 needs a shape change.

**Data structures:** per-adapter cache `{ users: Map<id, record>, shapes: Map, messages: Map }`, emitted as arrays sorted by `date` (messages, shapes) and unsorted for users (the app does not depend on user order).

**Verification**

- Two profiles on one PocketBase session: a cursor moves in the other profile in well under a second; a message appears without reload; a shape streams live; deleting a message removes it remotely.
- A second session's cursor does **not** appear in the first (client-side filter works) — and the worker's network trace still shows those events arriving, which is the documented limitation, not a bug.
- Stop the PocketBase server while a session is open → `offline`; restart → arrays re-sync without a reload.
- Kill the service worker from `chrome://extensions` → after phase 5 (or the next content-script message) sync resumes.
- Set `updateInterval` to 100 ms (the modernized clamp): latency stays under a second and the worker trace shows no rejected writes — the write-rate path that Firestore absorbed without thinking.
- Frame-split check: throttle the network or add a deliberate chunk boundary in the parser test (phase 6) rather than trusting the happy path.

**Demo:** live collaboration on a self-hosted backend.

---

## Phase 5 — Chrome MV3 lifetime and self-healing reconnects

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** modernization phase 8 — it rewrites `src/background.ts`, which this phase extends.

**Goal:** the stream survives the worker's lifetime rules, and nothing silently stops syncing.

**Changes**

- `src/content-scripts/main.ts` — open a named port (`browser.runtime.connect({ name: 'collab-keepalive' })`) and post a ping every ~20 s; reconnect when the port disconnects (i.e. the worker was terminated). Use the modernized messaging layer for the ping where it fits rather than inventing a second protocol.
- `src/background.ts` — track the ports, drop them on disconnect; the ping is the activity that resets the MV3 idle timer. Re-connect the adapter when the first port appears after a worker restart.
- `src/backends/index.ts` — a single `ensureConnected()` used by status, storage change, port arrival and stream close, so exactly one place owns "the worker may have just woken up".
- Record which mechanism was actually observed to keep the worker alive in Chrome, and what happens in Firefox (background page, different rules). If the keepalive proves unnecessary in the tested Chrome version, keep the port for wake-up and delete the interval — record the measurement either way.

**Data structures:** `Set<Port>`; no new persisted state.

**Verification**

- With a session open and no cursor movement for 10 minutes, the SSE stream is still subscribed (worker network trace via `chrome-devtools-cli`) and a remote message still arrives. The falsifying observation: a gap in the trace or a missing message after idle.
- Terminate the worker manually; within one ping interval the port reconnects, the adapter re-subscribes and re-emits arrays — observable in the worker console and in the UI.
- Firestore path unaffected: same smoke test as phase 1, plus the Playwright suite.

**Demo:** leave the browser untouched for 10 minutes; collaboration still works.

---

## Phase 6 — Contract test suite

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** modernization phase 9, which creates the `tests/` root and the Playwright test script; this phase adds `tests/contract/` beside it.

**Goal:** one suite both adapters must pass, so "PocketBase behaves like Firestore" is a checked claim.

**Changes**

- `tests/contract/contract.test.ts` — the shared assertions, run twice (once per adapter): create-twice is idempotent; upsert-twice leaves one record and updates it; upsert-twice leaves one record and updates it; `watchUsers` emits the current full array on subscribe and again on change; a record from another session never reaches the callback; unsubscribe stops emissions; `disconnect` cancels every watcher and stream; deleting a missing record resolves; status goes `connecting → online`, and `connecting → error` for an unreachable base URL.
- `tests/contract/pocketbase-fake.ts` — an in-memory PocketBase over a `fetch` stub: records map, `filter` on the `session` field, `PATCH` 404 handling, and an SSE stream fed by the same map, so the realtime path is exercised without a server.
- `tests/contract/firebase-fake.ts` — the minimal Firestore 13 modular surface the adapter injects (`collection`, `doc`, `setDoc`, `updateDoc`, `deleteDoc`, `onSnapshot`, `getDocs`) with the same in-memory semantics.
- `tests/contract/sse.test.ts` — frame parser: split frames, multi-line `data`, `PB_CONNECT` extraction, partial chunks across reads, clean abort.
- `package.json` — `"test:contract": "node --test tests/contract/"`. Note the name: modernization phase 9 owns `"test"` for Playwright, so this phase must not take it over. `tsconfig.json` — include `tests/contract/` so `check-types` covers it. No dependency added.

**Data structures:** the fakes are `Map<collection, Map<id, record>>`; nothing else.

**Verification**

- `pnpm test:contract` green, and each test fails when its assertion is inverted (plant one failure per fake — e.g. return a record from another session — confirm red, then revert). A suite that cannot fail is not a suite.
- `pnpm check-types` covers the tests; `pnpm build` stays green (tests live outside `src`, so they must not enter a bundle).

**Demo:** backend parity is executable.

---

## Phase 7 — Documentation and plan retirement

**Status:** ⬜ open · [overview](02-backend-adapter.md)

**Prerequisite:** modernization phase 11 — it rewrites `docs/`, `Readme.md` and `AGENTS.md`, and deletes plan 01, which this plan links to. Repoint any surviving link to the modernization feature doc.

**Goal:** fold the plan into the docs and delete it.

**Changes**

- Run `node ~/.agents/skills/plan/scripts/loc-count.mjs --area src --compare docs/plans/loc-baseline.json`; record the before → after table and a one-paragraph reading in the feature doc and the `log.md` entry.
- `docs/features/backend-adapter.md` (`type: Reference`, via `write-docs`): the contract, the two adapters, the PocketBase schema and rules, the SSE + keepalive mechanics, the layering under the session service, the known limitations (no per-session topic filtering, MV3 lifetime, public rules, relation validation), and the decisions carried over — SSE over polling, entity-derived ids, numeric `date`, no SDK, sync-vs-local storage split, public rules with the private-network condition.
- `Readme.md`: a short "Backend" setup section — Firestore as default, self-hosted PocketBase with the migration command, the CORS/host-permission requirement, and the security caveat.
- `docs/index.md` + `docs/log.md`: index entry for the feature doc; one log line for the keep-both-behind-an-adapter decision. Remove the plan entry.
- Delete this plan; keep `loc-baseline.json` next to the feature doc or drop it once the comparison is recorded.
- `node ~/.agents/skills/write-docs/scripts/okf-links.mjs check` after the deletion.

**Verification:** links check clean; the feature doc alone lets a new developer run both backends; `pnpm test:contract`, `pnpm check-types`, `pnpm build` and the Playwright suite still green.
